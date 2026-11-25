const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const { generateDocument } = require('../services/docxService');
const Submission = require('../models/Submission');
const {
  NSF_FACILITIES_DEFAULTS,
  EQUIPMENT_BOILERPLATE_DEFAULTS,
  INSTITUTIONAL_BOILERPLATE_DEFAULTS,
  DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS,
  NASA_BIOSKETCH_DEFAULTS
} = require('../constants/templateDefaults');

const TEMPLATE_CONFIG = {
  'nsf-facilities': {
    enumValue: 'NSF-Facilities',
    file: 'NSF_Facilities_Template.docx',
    defaults: NSF_FACILITIES_DEFAULTS,
    label: 'NSF Facilities'
  },
  'institutional-equipment': {
    enumValue: 'Institutional-Equipment',
    file: 'Institutional_Equipment_Template.docx',
    defaults: EQUIPMENT_BOILERPLATE_DEFAULTS,
    label: 'Institutional Equipment'
  },
  'institutional-boilerplate': {
    enumValue: 'Institutional-Boilerplate',
    file: 'TAMIU_Institutional_Boilerplate_Template.docx',
    defaults: INSTITUTIONAL_BOILERPLATE_DEFAULTS,
    label: 'Institutional Boilerplate'
  },
  'demographics-webb-county': {
    enumValue: 'Demographics-Webb-County',
    file: 'Demographics_Webb_County_Template.docx',
    defaults: DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS,
    label: 'Webb County Demographics'
  },
  'nasa-biosketch': {
    enumValue: 'NASA-Biosketch',
    file: 'NASA_Biosketch_Template.docx',
    defaults: NASA_BIOSKETCH_DEFAULTS,
    label: 'NASA Biosketch'
  }
};

function getConfig(typeKey) {
  if (!typeKey) return null;
  return TEMPLATE_CONFIG[typeKey.toLowerCase()] || null;
}

function buildMergedData(typeKey, body = {}) {
  const config = getConfig(typeKey);
  if (!config) return null;

  const merged = { ...config.defaults, ...body };
  if (config.enumValue === 'NASA-Biosketch') {
    merged.signatureName = body.signatureName || body.piName || config.defaults.signatureName;
  }
  return merged;
}

function cleanMammothHtml(html) {
  return html.replace(/(<img\b[^>]*src="([^"]+)"[^>]*>)\s*(?:<\/p>\s*<p>)?\s*<img\b[^>]*src="\2"[^>]*>/gi, '$1');
}

function convertDiffMarkersToHtml(html) {
  return html
    .replace(/\[\[MARK\]\]/g, '<mark class="changed-field">')
    .replace(/\[\[\/MARK\]\]/g, '</mark>')
    .replace(/\[\[ORSP\]\]/g, '<mark class="orsp-changed-field">')
    .replace(/\[\[\/ORSP\]\]/g, '</mark>');
}

module.exports = ({ authenticateGrantWriter, authenticateORSP, authenticateAnyUser, transporter, GrantWriter, ORSP }) => {
  const router = express.Router();

  function validateTemplatePayload(enumValue, data = {}) {
    if (enumValue === 'NASA-Biosketch' && data.orcidId) {
      const orcid = String(data.orcidId).trim();
      if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(orcid)) {
        return 'ORCID iD must match format 0000-0000-0000-0000.';
      }
    }
    for (const [key, val] of Object.entries(data)) {
      if (key.endsWith('Pct') && val !== '' && val !== null && val !== undefined) {
        const num = Number(String(val).replace('%', '').trim());
        if (Number.isNaN(num) || num < 0 || num > 100) {
          return `Percentage field "${key}" must be between 0 and 100 (got "${val}").`;
        }
      }
    }
    return null;
  }

  async function sendWorkflowEmail({ to, subject, html }) {
    if (!transporter || !to || (Array.isArray(to) && to.length === 0)) return;
    try {
      await transporter.sendMail({
        from: process.env.SMTP_USER,
        to,
        subject,
        html
      });
    } catch (err) {
      console.error('Workflow email error:', err.message);
    }
  }

  // 1. GET template metadata + defaults
  router.get('/template-fields', (req, res) => {
    const list = Object.entries(TEMPLATE_CONFIG).map(([slug, cfg]) => ({
      type: slug,
      name: cfg.label,
      defaults: cfg.defaults
    }));
    return res.json(list);
  });

  router.get('/templates', (req, res) => {
    const list = Object.entries(TEMPLATE_CONFIG).map(([slug, cfg]) => ({
      slug,
      enumValue: cfg.enumValue,
      label: cfg.label
    }));
    return res.json(list);
  });

  router.get('/defaults/:templateType', (req, res) => {
    const config = getConfig(req.params.templateType);
    if (!config) return res.status(404).json({ error: 'Unknown template type' });
    return res.json(config.defaults);
  });

  // 3. HTML review preview (exact field-level highlighting via Docxtemplater markers)
  router.get('/review-preview/:submissionId', authenticateAnyUser, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      if (req.user.role === 'GrantWriter' && submission.submittedBy.toString() !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const config = getConfig(submission.templateType);

      if (config && submission.formData) {
        const defaults = config.defaults || {};
        const orspSet = new Set(submission.orspEditedFields || []);
        const markedData = { ...defaults, ...submission.formData };
        let hasChanges = false;
        let hasOrspChanges = false;

        Object.keys(markedData).forEach((key) => {
          const val = markedData[key];
          const defVal = defaults[key];
          const isOrsp = orspSet.has(key);
          const openTag = isOrsp ? '[[ORSP]]' : '[[MARK]]';
          const closeTag = isOrsp ? '[[/ORSP]]' : '[[/MARK]]';

          if ((typeof val === 'string' || typeof val === 'number') && String(val).trim() !== '') {
            if (isOrsp || String(val).trim() !== String(defVal ?? '').trim()) {
              markedData[key] = `${openTag}${val}${closeTag}`;
              if (isOrsp) hasOrspChanges = true;
              else hasChanges = true;
            }
          } else if (Array.isArray(val) && (isOrsp || JSON.stringify(val) !== JSON.stringify(defVal || []))) {
            markedData[key] = val.map((row) => {
              const markedRow = {};
              Object.entries(row || {}).forEach(([col, cellVal]) => {
                markedRow[col] = String(cellVal ?? '').trim() !== '' ? `${openTag}${cellVal}${closeTag}` : cellVal;
              });
              return markedRow;
            });
            if (isOrsp) hasOrspChanges = true;
            else hasChanges = true;
          }
        });

        const docBuffer = generateDocument(config.file, markedData);
        const result = await mammoth.convertToHtml({ buffer: docBuffer });
        const html = convertDiffMarkersToHtml(cleanMammothHtml(result.value));

        const markPreview = html.match(/<mark[^>]*>.*?<\/mark>/g) || [];
        console.log('[GET review-preview]', {
          templateType: submission.templateType,
          orspSet: Array.from(orspSet),
          markCount: markPreview.length,
          sampleMarks: markPreview.slice(0, 6)
        });

        return res.json({ html, highlighted: hasChanges || hasOrspChanges, hasOrspChanges });
      }

      const fullPath = submission.generatedFilePath
        ? (path.isAbsolute(submission.generatedFilePath)
            ? submission.generatedFilePath
            : path.join(__dirname, '..', submission.generatedFilePath))
        : null;

      if (!fullPath || !fs.existsSync(fullPath)) {
        return res.json({
          html: null,
          highlighted: false,
          message: 'No preview available for this file. Use the Download button to inspect it.'
        });
      }

      const result = await mammoth.convertToHtml({ path: fullPath });
      return res.json({ html: cleanMammothHtml(result.value), highlighted: false });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 4. GRANT WRITER DASHBOARD: List logged-in Grant Writer's submissions grouped by project
  router.get('/my-submissions', authenticateGrantWriter, async (req, res) => {
    try {
      const submissions = await Submission.find({ submittedBy: req.user.id })
        .populate('lastEditedBy', 'firstName lastName name email')
        .sort({ project: 1, updatedAt: -1 });
      return res.json(submissions);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 5. ORSP DASHBOARD: List all submissions grouped by project
  router.get('/orsp/all', authenticateORSP, async (req, res) => {
    try {
      const filter = req.query.status ? { status: req.query.status } : {};
      const submissions = await Submission.find(filter)
        .populate('submittedBy', 'firstName lastName name email department college')
        .populate('lastEditedBy', 'firstName lastName name email')
        .sort({ project: 1, updatedAt: -1 });
      return res.json(submissions);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 6. SUBMIT NEW TEMPLATE TO ORSP (or save as DRAFT)
  router.post('/submit/:templateType', authenticateGrantWriter, async (req, res) => {
    try {
      const config = getConfig(req.params.templateType);
      if (!config) return res.status(400).json({ error: 'Invalid template type' });

      const { project, title, fundingAgency, description, status: requestedStatus, ...templateAnswers } = req.body || {};
      const isDraft = requestedStatus === 'DRAFT';

      const mergedData = buildMergedData(req.params.templateType, templateAnswers);

      if (!isDraft) {
        const validationError = validateTemplatePayload(config.enumValue, mergedData);
        if (validationError) return res.status(400).json({ error: validationError });
      }

      const docBuffer = generateDocument(config.file, mergedData);

      const uploadDir = path.join(__dirname, '..', 'uploads', 'submissions');
      fs.mkdirSync(uploadDir, { recursive: true });

      const filename = `${config.enumValue}_${Date.now()}.docx`;
      const relativePath = path.join('uploads', 'submissions', filename);
      fs.writeFileSync(path.join(__dirname, '..', relativePath), docBuffer);

      const submission = await Submission.create({
        submittedBy: req.user.id,
        templateType: config.enumValue,
        project: (project && project.trim()) || 'General',
        title: (title && title.trim()) || mergedData.projectTitle || `${config.label} - ${mergedData.piName || 'Submission'}`,
        fundingAgency: fundingAgency || '',
        description: description || '',
        status: isDraft ? 'DRAFT' : 'SUBMITTED_TO_ORSP',
        formData: mergedData,
        generatedFilePath: relativePath,
        generatedFileName: filename
      });

      if (!isDraft && ORSP && GrantWriter) {
        const [writer, officers] = await Promise.all([
          GrantWriter.findById(req.user.id).select('name email department'),
          ORSP.find({ status: 'approved' }).select('email')
        ]);
        const officerEmails = officers.map((o) => o.email).filter(Boolean);
        const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
        await sendWorkflowEmail({
          to: officerEmails,
          subject: `[TAMIU ORSP] New Grant Template Submitted: ${submission.title}`,
          html: `
            <p>A new grant boilerplate submission is ready for ORSP review:</p>
            <ul>
              <li><strong>Project:</strong> ${submission.project}</li>
              <li><strong>Title:</strong> ${submission.title}</li>
              <li><strong>Template:</strong> ${config.label}</li>
              <li><strong>Submitted By:</strong> ${writer?.name || 'Grant Writer'} (${writer?.department || 'TAMIU'})</li>
            </ul>
            <p><a href="${frontendUrl}/dashboardORSP.html">Open ORSP Officer Dashboard</a></p>
          `
        });
      }

      return res.status(201).json({
        message: isDraft ? 'Draft saved to your History.' : 'Form saved and submitted to ORSP.',
        submissionId: submission._id,
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      console.error('Submit Document Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 7. GRANT WRITER RESUBMISSION
  router.put('/resubmit/:submissionId', authenticateGrantWriter, async (req, res) => {
    try {
      const { submissionId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      if (submission.submittedBy.toString() !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. You do not own this submission.' });
      }

      if (!['REVISION_REQUESTED', 'DRAFT'].includes(submission.status)) {
        return res.status(400).json({
          error: `Cannot resubmit a document with status "${submission.status}".`
        });
      }

      const config = getConfig(submission.templateType);
      const updatedFormData = buildMergedData(submission.templateType, {
        ...submission.formData,
        ...(req.body.formData || {})
      });

      if (config) {
        const docBuffer = generateDocument(config.file, updatedFormData);
        const fullPath = path.join(__dirname, '..', submission.generatedFilePath);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, docBuffer);
      }

      if (req.body.formData && Array.isArray(submission.orspEditedFields)) {
        const prevData = submission.formData || {};
        submission.orspEditedFields = submission.orspEditedFields.filter(
          (k) => String(req.body.formData[k] ?? '') === String(prevData[k] ?? '')
        );
        submission.markModified('orspEditedFields');
      }

      submission.formData = updatedFormData;
      submission.markModified('formData');
      if (req.body.project && req.body.project.trim()) submission.project = req.body.project.trim();
      if (req.body.title) submission.title = req.body.title;
      submission.status = 'SUBMITTED_TO_ORSP';

      await submission.save();

      if (ORSP && GrantWriter) {
        const [writer, officers] = await Promise.all([
          GrantWriter.findById(req.user.id).select('name email department'),
          ORSP.find({ status: 'approved' }).select('email')
        ]);
        const officerEmails = officers.map((o) => o.email).filter(Boolean);
        const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
        await sendWorkflowEmail({
          to: officerEmails,
          subject: `[TAMIU ORSP] Revised Submission Resubmitted: ${submission.title}`,
          html: `
            <p>A revised grant boilerplate submission has been resubmitted for ORSP review:</p>
            <ul>
              <li><strong>Project:</strong> ${submission.project}</li>
              <li><strong>Title:</strong> ${submission.title}</li>
              <li><strong>Resubmitted By:</strong> ${writer?.name || 'Grant Writer'} (${writer?.department || 'TAMIU'})</li>
            </ul>
            <p><a href="${frontendUrl}/dashboardORSP.html">Open ORSP Officer Dashboard</a></p>
          `
        });
      }

      return res.json({
        message: 'Revision saved, document regenerated, and resubmitted to ORSP.',
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      console.error('Resubmit Document Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 8. DOWNLOAD SAVED SUBMISSION
  router.get('/download/:submissionId', async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      const fullPath = path.join(__dirname, '..', submission.generatedFilePath);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ error: 'Generated file missing on server' });
      }

      return res.download(fullPath, submission.generatedFileName);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 9. GENERATE & DOWNLOAD DRAFT COPY
  router.post('/generate/:templateType', (req, res) => {
    try {
      const config = getConfig(req.params.templateType);
      if (!config) return res.status(400).json({ error: 'Invalid template type' });

      const mergedData = buildMergedData(req.params.templateType, req.body);
      const docBuffer = generateDocument(config.file, mergedData);

      const filename = `${config.enumValue}_Draft_${Date.now()}.docx`;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(docBuffer);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 10. FETCH SINGLE SUBMISSION
  router.get('/submission/:submissionId', authenticateAnyUser, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId)
        .populate('submittedBy', 'firstName lastName name email department college');
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      if (req.user.role === 'GrantWriter' && submission.submittedBy._id.toString() !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      return res.json(submission);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 11. ORSP OFFICER EDIT
  router.patch('/orsp-edit/:submissionId', authenticateORSP, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      const config = getConfig(submission.templateType);
      const changedKeys = [];

      if (config && req.body.formData) {
        const incomingEdits = req.body.formData || {};
        const prevData = submission.formData || {};
        const editedSet = new Set(submission.orspEditedFields || []);

        Object.keys(incomingEdits).forEach((key) => {
          const nextVal = incomingEdits[key];
          const prevVal = prevData[key];
          const changed =
            typeof nextVal === 'object' && nextVal !== null
              ? JSON.stringify(nextVal) !== JSON.stringify(prevVal)
              : String(nextVal ?? '') !== String(prevVal ?? '');

          if (changed) {
            editedSet.add(key);
            changedKeys.push(key);
          }
        });

        const updatedFormData = buildMergedData(submission.templateType, {
          ...prevData,
          ...incomingEdits
        });

        const docBuffer = generateDocument(config.file, updatedFormData);
        const fullPath = path.join(__dirname, '..', submission.generatedFilePath);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, docBuffer);

        submission.formData = updatedFormData;
        submission.orspEditedFields = Array.from(editedSet);
        submission.markModified('formData');
        submission.markModified('orspEditedFields');
      }

      if (req.body.project) submission.project = req.body.project;
      if (req.body.title) submission.title = req.body.title;
      if (req.body.status) {
        submission.status = req.body.status;
        if (['APPROVED', 'REVISION_REQUESTED'].includes(req.body.status)) {
          submission.reviewedAt = new Date();
        }
      }
      if (req.body.orspNotes !== undefined) submission.orspNotes = req.body.orspNotes;
      submission.lastEditedBy = req.user.id;

      console.log('[PATCH orsp-edit] orspEditedFields:', submission.orspEditedFields);
      await submission.save();

      if (['APPROVED', 'REVISION_REQUESTED'].includes(submission.status) && GrantWriter) {
        const writer = await GrantWriter.findById(submission.submittedBy).select('name email');
        const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
        await sendWorkflowEmail({
          to: writer?.email,
          subject: `[TAMIU ORSP] ORSP Updated Fields on: ${submission.title}`,
          html: `
            <p>Hello ${writer?.name || 'Grant Writer'},</p>
            <p>An ORSP Officer made inline edits to your submission <strong>${submission.title}</strong> (Project: <em>${submission.project}</em>).</p>
            <p><strong>Updated fields:</strong> ${changedKeys.join(', ') || 'Template content'}</p>
            <p><a href="${frontendUrl}/submissiongw.html">Review Changes in Grant Writer History</a></p>
          `
        });
      }

      return res.json({
        message: 'Submission edited and Word document regenerated successfully.',
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 12. DELETE SUBMISSION
  router.delete('/:submissionId', authenticateAnyUser, async (req, res) => {
    try {
      const { submissionId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      if (req.user.role === 'GrantWriter') {
        if (submission.submittedBy.toString() !== req.user.id) {
          return res.status(403).json({ error: 'Access denied.' });
        }
        if (submission.status === 'APPROVED') {
          return res.status(400).json({ error: 'Approved submissions cannot be deleted by a Grant Writer.' });
        }
      }

      if (submission.generatedFilePath) {
        const fullPath = path.isAbsolute(submission.generatedFilePath)
          ? submission.generatedFilePath
          : path.join(__dirname, '..', submission.generatedFilePath);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }

      await Submission.findByIdAndDelete(submissionId);
      return res.json({ message: 'Submission deleted successfully.', deletedId: submissionId });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  return router;
};