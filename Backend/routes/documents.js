const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const multer = require('multer');
const PizZip = require('pizzip');
const { generateDocument, extractDocxPlaceholders } = require('../services/docxService');
const { docxToHtml } = require('../services/templateService');
const registry = require('../services/dynamicTemplateRegistry');
const { sendSubmissionFile } = require('../utils/submissionFile');
const Submission = require('../models/Submission');
const DynamicTemplate = require('../models/DynamicTemplate');
const { buildOrspEmail } = require('../utils/mailer');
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

// Built-in template first, then a custom template ORSP uploaded (Milestone 5)
function getConfig(typeKey) {
  if (!typeKey) return null;
  const key = String(typeKey).toLowerCase();
  return TEMPLATE_CONFIG[key] || registry.get(key) || null;
}

// What to show in tables for a template type
function templateLabelFor(templateType) {
  const config = getConfig(templateType);
  if (config) return config.label;
  return templateType === 'Uploaded-Document' ? 'Uploaded file' : templateType;
}

// ===== Milestone 4 helpers: revision history =====
const ACTIVE_STATUSES = ['SUBMITTED_TO_ORSP', 'UNDER_REVIEW', 'REVISION_REQUESTED'];

function snapshot(data) {
  return JSON.parse(JSON.stringify(data || {}));
}

// Which keys are different between two formData objects
function diffFields(prev = {}, next = {}) {
  const keys = new Set([...Object.keys(prev || {}), ...Object.keys(next || {})]);
  return [...keys].filter((k) => JSON.stringify(prev?.[k] ?? '') !== JSON.stringify(next?.[k] ?? ''));
}

function pushRevision(submission, entry) {
  submission.revisions.push({
    version: submission.revisions.length + 1,
    status: submission.status,
    formDataSnapshot: snapshot(submission.formData),
    createdAt: new Date(),
    ...entry
  });
  submission.markModified('revisions');
}

// ===== Milestone 6 helpers: sponsor deadlines =====
// '' or null clears the deadline; anything else must be a real date
function parseDeadline(value) {
  if (value === undefined) return { skip: true };
  if (value === null || String(value).trim() === '') return { value: null };
  const text = String(value).trim();
  // "2026-12-15" from <input type="date"> -> end of that day (local time)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T23:59:00`) : new Date(text);
  if (Number.isNaN(date.getTime())) return { error: `Sponsor deadline "${value}" is not a valid date.` };
  return { value: date };
}

// Lower number = more urgent. Only open submissions with a deadline count as urgent.
function deadlineRank(submission) {
  if (!submission.sponsorDeadline || !ACTIVE_STATUSES.includes(submission.status)) return Infinity;
  return new Date(submission.sponsorDeadline).getTime();
}

// Where to save a submission's regenerated Word file. Older submissions may have no
// path saved; give them a new one so saving doesn't crash.
function submissionFilePath(submission) {
  if (!submission.generatedFilePath) {
    const filename = `${submission.templateType}_${Date.now()}.docx`;
    submission.generatedFilePath = path.join('uploads', 'submissions', filename);
    submission.generatedFileName = submission.generatedFileName || filename;
  }
  return path.isAbsolute(submission.generatedFilePath)
    ? submission.generatedFilePath
    : path.join(__dirname, '..', submission.generatedFilePath);
}

// Older submissions may have no Word file (or no path saved). Rebuild it from the answers,
// so the record is complete again and saving it passes validation.
function ensureSubmissionFile(submission) {
  const hasFile = submission.generatedFilePath &&
    fs.existsSync(path.isAbsolute(submission.generatedFilePath)
      ? submission.generatedFilePath
      : path.join(__dirname, '..', submission.generatedFilePath));
  if (hasFile) return;
  const config = getConfig(submission.templateType);
  if (!config) return;
  try {
    const fullPath = submissionFilePath(submission);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, generateDocument(config.file, buildMergedData(submission.templateType, submission.formData || {})));
  } catch (error) {
    // Keep going: opening or reviewing the submission matters more than this file
    console.error('Could not rebuild the Word file for submission', String(submission._id), '-', error.message);
  }
  if (!submission.generatedFileName) submission.generatedFileName = `${submission.templateType}.docx`;
}

function safeFileName(text, fallback = 'file') {
  const clean = String(text || '').replace(/[^A-Za-z0-9._ -]+/g, '').trim().replace(/\s+/g, '_');
  return (clean || fallback).slice(0, 80);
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

function decodeXmlText(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function encodeXmlText(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Turns non-empty paragraphs in an untagged .docx into {section_1}, {section_2}, ...
function convertDocxParagraphsToEditableFields(docxBuffer) {
  const zip = new PizZip(docxBuffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) throw new Error('Invalid .docx file: missing word/document.xml');

  let xml = docXmlFile.asText();
  const detectedFields = [];
  let index = 0;

  xml = xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragraphXml) => {
    const textChunks = [...paragraphXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) =>
      decodeXmlText(m[1])
    );
    const fullText = textChunks.join('').trim();
    if (!fullText) return paragraphXml;

    index += 1;
    const key = `section_${index}`;
    detectedFields.push({
      key,
      label: `Section ${index}`,
      fieldType: 'textarea',
      defaultValue: fullText
    });

    const pPrMatch = paragraphXml.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : '';
    return `<w:p>${pPr}<w:r><w:t xml:space="preserve">{${encodeXmlText(key)}}</w:t></w:r></w:p>`;
  });

  if (detectedFields.length === 0) return null;
  zip.file('word/document.xml', xml);
  return {
    detectedFields,
    updatedBuffer: zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' })
  };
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

  // Name of the logged-in user (for the audit trail)
  async function userName(user) {
    try {
      const Model = user.role === 'ORSPMember' ? ORSP : GrantWriter;
      const doc = Model ? await Model.findById(user.id).select('name firstName lastName') : null;
      return doc ? (doc.name || `${doc.firstName || ''} ${doc.lastName || ''}`.trim()) : '';
    } catch {
      return '';
    }
  }

  // Submissions made before Milestone 4 have no history. Save how they looked
  // before the first change, so there is always a version to go back to.
  async function ensureBaseline(submission) {
    if (submission.revisions && submission.revisions.length > 0) return;
    let writerName = '';
    try {
      const writer = GrantWriter ? await GrantWriter.findById(submission.submittedBy).select('name') : null;
      writerName = writer?.name || '';
    } catch { /* name is optional */ }
    submission.revisions = [{
      version: 1,
      action: submission.status === 'DRAFT' ? 'DRAFT_SAVED' : 'CREATED',
      role: 'GrantWriter',
      editedBy: submission.submittedBy,
      editedByName: writerName,
      status: submission.status,
      changedFields: [],
      formDataSnapshot: snapshot(submission.formData),
      note: 'Original version',
      createdAt: submission.createdAt || new Date()
    }];
    submission.markModified('revisions');
  }

  // Make sure custom templates are loaded before any route runs
  router.use(async (req, res, next) => {
    await registry.whenLoaded();
    next();
  });

  async function sendWorkflowEmail({ to, subject, emailOptions }) {
    if (!transporter || !to || (Array.isArray(to) && to.length === 0)) return;
    if (process.env.DISABLE_EMAILS === 'true') return; // e.g. while running stress-test.js
    try {
      const mailContent = buildOrspEmail(emailOptions);
      await transporter.sendMail({
        to,
        subject,
        ...mailContent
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
    // Milestone 5: custom templates published by ORSP
    registry.listActive().forEach((cfg) => {
      list.push({
        type: cfg.slug,
        name: cfg.label,
        defaults: cfg.defaults,
        custom: true,
        labels: cfg.labels,
        fieldTypes: cfg.fieldTypes,
        description: cfg.description,
        category: cfg.category
      });
    });
    return res.json(list);
  });

  router.get('/templates', (req, res) => {
    const list = Object.entries(TEMPLATE_CONFIG).map(([slug, cfg]) => ({
      slug,
      enumValue: cfg.enumValue,
      label: cfg.label
    }));
    registry.listActive().forEach((cfg) => {
      list.push({ slug: cfg.slug, enumValue: cfg.enumValue, label: cfg.label, custom: true });
    });
    return res.json(list);
  });

  router.get('/defaults/:templateType', (req, res) => {
    const config = getConfig(req.params.templateType);
    if (!config) return res.status(404).json({ error: 'Unknown template type' });
    return res.json(config.defaults);
  });

  // 3. HTML review preview (exact field-level highlighting via Docxtemplater markers + inline PDF support)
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

      const ext = path.extname(fullPath).toLowerCase() || path.extname(submission.generatedFileName || '').toLowerCase();
      if (ext === '.pdf') {
        return res.json({
          html: null,
          highlighted: false,
          pdfUrl: `/api/documents/download/${submission._id}`
        });
      }
      if (ext !== '.docx') {
        return res.json({
          html: null,
          highlighted: false,
          message: `Preview is only rendered in-browser for .docx and .pdf files. Use Download to view "${submission.generatedFileName || path.basename(fullPath)}".`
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
        .select('-revisions')
        .populate('lastEditedBy', 'firstName lastName name email')
        .sort({ project: 1, updatedAt: -1 })
        .lean();
      return res.json(submissions.map((s) => ({ ...s, templateLabel: templateLabelFor(s.templateType) })));
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 5. ORSP DASHBOARD: List all submissions grouped by project
  router.get('/orsp/all', authenticateORSP, async (req, res) => {
    try {
      const filter = req.query.status ? { status: req.query.status } : {};
      const submissions = await Submission.find(filter)
        .select('-revisions')
        .populate('submittedBy', 'firstName lastName name email department college')
        .populate('lastEditedBy', 'firstName lastName name email')
        .sort({ project: 1, updatedAt: -1 })
        .lean();

      // Milestone 6: open submissions with the closest sponsor deadline come first
      submissions.sort((a, b) => {
        const rankA = deadlineRank(a);
        const rankB = deadlineRank(b);
        if (rankA !== rankB) return rankA - rankB;
        const byProject = (a.project || 'General').localeCompare(b.project || 'General');
        if (byProject !== 0) return byProject;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });

      return res.json(submissions.map((s) => ({ ...s, templateLabel: templateLabelFor(s.templateType) })));
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 6. SUBMIT NEW TEMPLATE TO ORSP (or save as DRAFT)
  router.post('/submit/:templateType', authenticateGrantWriter, async (req, res) => {
    try {
      const config = getConfig(req.params.templateType);
      if (!config) return res.status(400).json({ error: 'Invalid template type' });

      const { project, title, fundingAgency, description, sponsorDeadline, status: requestedStatus, ...templateAnswers } = req.body || {};
      const isDraft = requestedStatus === 'DRAFT';

      const deadline = parseDeadline(sponsorDeadline);
      if (deadline.error) return res.status(400).json({ error: deadline.error });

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

      const status = isDraft ? 'DRAFT' : 'SUBMITTED_TO_ORSP';
      const submission = await Submission.create({
        submittedBy: req.user.id,
        templateType: config.enumValue,
        project: (project && project.trim()) || 'General',
        title: (title && title.trim()) || mergedData.projectTitle || `${config.label} - ${mergedData.piName || 'Submission'}`,
        fundingAgency: fundingAgency || '',
        description: description || '',
        sponsorDeadline: deadline.skip ? null : deadline.value,
        status,
        formData: mergedData,
        generatedFilePath: relativePath,
        generatedFileName: filename,
        revisions: [{
          version: 1,
          action: isDraft ? 'DRAFT_SAVED' : 'CREATED',
          role: 'GrantWriter',
          editedBy: req.user.id,
          editedByName: await userName(req.user),
          status,
          changedFields: Object.keys(templateAnswers),
          formDataSnapshot: snapshot(mergedData),
          note: isDraft ? 'Draft saved' : 'Submitted to ORSP'
        }]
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
          emailOptions: {
            recipientName: 'ORSP Review Team',
            title: 'New Boilerplate Submission Ready for Review',
            badgeText: 'New Submission',
            badgeColor: '#1d4ed8',
            intro: 'A Grant Writer has submitted a new boilerplate document to the Office of Research and Sponsored Projects for review.',
            details: [
              { label: 'Project', value: submission.project },
              { label: 'Submission Title', value: submission.title },
              { label: 'Template Type', value: config.label },
              { label: 'Funding Agency', value: submission.fundingAgency },
              { label: 'Submitted By', value: `${writer?.name || 'Grant Writer'} (${writer?.department || 'TAMIU'})` }
            ],
            ctaText: 'Review Submission in ORSP Dashboard',
            ctaUrl: `${frontendUrl}/dashboardORSP.html`
          }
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

      const deadline = parseDeadline(req.body.sponsorDeadline);
      if (deadline.error) return res.status(400).json({ error: deadline.error });

      ensureSubmissionFile(submission);
      await ensureBaseline(submission);
      const previousStatus = submission.status;
      const prevSnapshot = snapshot(submission.formData);

      const config = getConfig(submission.templateType);
      const updatedFormData = buildMergedData(submission.templateType, {
        ...submission.formData,
        ...(req.body.formData || {})
      }) || { ...submission.formData, ...(req.body.formData || {}) };

      if (config) {
        const docBuffer = generateDocument(config.file, updatedFormData);
        const fullPath = submissionFilePath(submission);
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
      if (req.body.fundingAgency !== undefined) submission.fundingAgency = req.body.fundingAgency;
      if (req.body.description !== undefined) submission.description = req.body.description;
      const changedFields = diffFields(prevSnapshot, updatedFormData);
      if (!deadline.skip && String(submission.sponsorDeadline || '') !== String(deadline.value || '')) {
        submission.sponsorDeadline = deadline.value;
        changedFields.push('sponsorDeadline');
      }
      submission.status = 'SUBMITTED_TO_ORSP';

      pushRevision(submission, {
        action: 'RESUBMITTED',
        role: 'GrantWriter',
        editedBy: req.user.id,
        editedByName: await userName(req.user),
        changedFields,
        note: previousStatus === 'DRAFT' ? 'Draft sent to ORSP' : 'Fixed and resubmitted after ORSP feedback'
      });

      await submission.save({ validateModifiedOnly: true });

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
          emailOptions: {
            recipientName: 'ORSP Review Team',
            title: 'Revised Boilerplate Resubmitted for Review',
            badgeText: 'Resubmitted',
            badgeColor: '#b45309',
            intro: 'A Grant Writer has updated and resubmitted a boilerplate document following ORSP review feedback.',
            details: [
              { label: 'Project', value: submission.project },
              { label: 'Submission Title', value: submission.title },
              { label: 'Template Type', value: config?.label || submission.templateType },
              { label: 'Resubmitted By', value: `${writer?.name || 'Grant Writer'} (${writer?.department || 'TAMIU'})` }
            ],
            ctaText: 'Review Submission in ORSP Dashboard',
            ctaUrl: `${frontendUrl}/dashboardORSP.html`
          }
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

      // Saved file, or rebuilt from the answers if it's missing (older submissions)
      return sendSubmissionFile(res, submission);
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

      const deadline = parseDeadline(req.body.sponsorDeadline);
      if (deadline.error) return res.status(400).json({ error: deadline.error });

      ensureSubmissionFile(submission);
      await ensureBaseline(submission);
      const previousStatus = submission.status;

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
        const fullPath = submissionFilePath(submission);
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

      const auditFields = [...changedKeys];
      if (!deadline.skip && String(submission.sponsorDeadline || '') !== String(deadline.value || '')) {
        submission.sponsorDeadline = deadline.value;
        auditFields.push('sponsorDeadline');
      }

      const statusChanged = submission.status !== previousStatus;
      if (auditFields.length > 0 || statusChanged) {
        const statusNote = statusChanged ? `Status: ${previousStatus} → ${submission.status}` : '';
        const notes = statusChanged && ['APPROVED', 'REVISION_REQUESTED'].includes(submission.status) && submission.orspNotes
          ? `ORSP notes: ${submission.orspNotes}`
          : '';
        pushRevision(submission, {
          action: auditFields.length > 0 ? 'ORSP_EDIT' : 'STATUS_CHANGE',
          role: 'ORSPMember',
          editedBy: req.user.id,
          editedByName: await userName(req.user),
          changedFields: auditFields,
          note: [statusNote, notes].filter(Boolean).join(' • ')
        });
      }

      console.log('[PATCH orsp-edit] orspEditedFields:', submission.orspEditedFields);
      await submission.save({ validateModifiedOnly: true });

      const isFinalDecision = ['APPROVED', 'REVISION_REQUESTED'].includes(submission.status);
      const hasInlineEdits = changedKeys.length > 0;

      if ((isFinalDecision || hasInlineEdits) && GrantWriter) {
        const writer = await GrantWriter.findById(submission.submittedBy).select('name email');
        const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';

        let emailSubject = `[TAMIU ORSP] Submission Updated: ${submission.title}`;
        let emailOptions = {
          recipientName: writer?.name || 'Grant Writer',
          title: 'ORSP Updated Your Boilerplate Submission',
          badgeText: 'Fields Updated',
          badgeColor: '#1d4ed8',
          intro: 'An ORSP Officer made inline updates to your boilerplate document. You can inspect the highlighted changes and download the regenerated Word file from your Submission History.',
          details: [
            { label: 'Project', value: submission.project },
            { label: 'Submission Title', value: submission.title },
            { label: 'Template Type', value: config?.label || submission.templateType },
            { label: 'Updated Fields', value: changedKeys.join(', ') }
          ],
          ctaText: 'View Changes in Submission History',
          ctaUrl: `${frontendUrl}/submissiongw.html`
        };

        if (submission.status === 'APPROVED') {
          emailSubject = `[TAMIU ORSP] Submission Approved: ${submission.title}`;
          emailOptions = {
            recipientName: writer?.name || 'Grant Writer',
            title: 'Boilerplate Submission Accepted',
            badgeText: 'Approved',
            badgeColor: '#15803d',
            intro: 'Your grant boilerplate submission has been reviewed and approved by the Office of Research and Sponsored Projects. You may download the final approved Word document from your Submission History.',
            details: [
              { label: 'Project', value: submission.project },
              { label: 'Submission Title', value: submission.title },
              { label: 'Template Type', value: config?.label || submission.templateType },
              { label: 'Reviewer Notes', value: submission.orspNotes }
            ],
            ctaText: 'Download Approved Document',
            ctaUrl: `${frontendUrl}/submissiongw.html`
          };
        } else if (submission.status === 'REVISION_REQUESTED') {
          emailSubject = `[TAMIU ORSP] Revisions Requested: ${submission.title}`;
          emailOptions = {
            recipientName: writer?.name || 'Grant Writer',
            title: 'Revisions Requested on Your Submission',
            badgeText: 'Revisions Requested',
            badgeColor: '#b91c1c',
            intro: 'The Office of Research and Sponsored Projects has reviewed your boilerplate submission and requested revisions before approval. Please review the notes below and resubmit your updated document.',
            details: [
              { label: 'Project', value: submission.project },
              { label: 'Submission Title', value: submission.title },
              { label: 'Template Type', value: config?.label || submission.templateType },
              { label: 'ORSP Feedback', value: submission.orspNotes }
            ],
            ctaText: 'Fix & Resubmit in Portal',
            ctaUrl: `${frontendUrl}/submissiongw.html`
          };
        }

        await sendWorkflowEmail({
          to: writer?.email,
          subject: emailSubject,
          emailOptions
        });
      }

      return res.json({
        message: 'Submission edited and Word document regenerated successfully.',
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      console.error('ORSP Edit Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // ==========================================================
  // MILESTONE 4: REVISION HISTORY & AUDIT TRAIL
  // ==========================================================

  async function loadAccessibleSubmission(req, res) {
    const { submissionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
      res.status(400).json({ error: 'Invalid submission ID' });
      return null;
    }
    const submission = await Submission.findById(submissionId);
    if (!submission) {
      res.status(404).json({ error: 'Submission not found' });
      return null;
    }
    if (req.user.role === 'GrantWriter' && String(submission.submittedBy) !== req.user.id) {
      res.status(403).json({ error: 'Access denied.' });
      return null;
    }
    return submission;
  }

  // 13. GET /api/documents/:submissionId/revisions -> chronological audit trail
  router.get('/:submissionId/revisions', authenticateAnyUser, async (req, res) => {
    try {
      const submission = await loadAccessibleSubmission(req, res);
      if (!submission) return;

      await ensureBaseline(submission);
      const revisions = submission.revisions
        .map((r) => (r.toObject ? r.toObject() : r))
        .sort((a, b) => a.version - b.version);

      return res.json({
        submissionId: submission._id,
        title: submission.title,
        templateType: submission.templateType,
        currentVersion: revisions.length,
        canRestore: req.user.role === 'ORSPMember' && Boolean(getConfig(submission.templateType)),
        revisions
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 14. GET /api/documents/:submissionId/revisions/:version/preview -> HTML of that snapshot
  router.get('/:submissionId/revisions/:version/preview', authenticateAnyUser, async (req, res) => {
    try {
      const submission = await loadAccessibleSubmission(req, res);
      if (!submission) return;
      await ensureBaseline(submission);

      const version = Number(req.params.version);
      const revision = submission.revisions.find((r) => r.version === version);
      if (!revision) return res.status(404).json({ error: `Version ${req.params.version} not found` });

      const config = getConfig(submission.templateType);
      if (!config) {
        return res.json({ html: null, version, message: 'Uploaded files have no field snapshot to preview.' });
      }

      const data = buildMergedData(submission.templateType, revision.formDataSnapshot || {});
      const html = await docxToHtml(generateDocument(config.file, data));
      return res.json({ html, version, revision });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 15. POST /api/documents/:submissionId/restore/:version (ORSP only)
  router.post('/:submissionId/restore/:version', authenticateORSP, async (req, res) => {
    try {
      const submission = await loadAccessibleSubmission(req, res);
      if (!submission) return;

      const config = getConfig(submission.templateType);
      if (!config) return res.status(400).json({ error: 'Only fillable templates can be restored.' });

      await ensureBaseline(submission);
      const version = Number(req.params.version);
      const revision = submission.revisions.find((r) => r.version === version);
      if (!revision) return res.status(404).json({ error: `Version ${req.params.version} not found` });

      const prevSnapshot = snapshot(submission.formData);
      const restoredData = buildMergedData(submission.templateType, snapshot(revision.formDataSnapshot));
      const changedFields = diffFields(prevSnapshot, restoredData);
      if (changedFields.length === 0) {
        return res.status(400).json({ error: `The document already matches version ${version}.` });
      }

      const docBuffer = generateDocument(config.file, restoredData);
      const fullPath = submissionFilePath(submission);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, docBuffer);

      submission.formData = restoredData;
      submission.markModified('formData');
      submission.orspEditedFields = [...new Set([...(submission.orspEditedFields || []), ...changedFields])];
      submission.markModified('orspEditedFields');
      submission.lastEditedBy = req.user.id;

      pushRevision(submission, {
        action: 'RESTORED',
        role: 'ORSPMember',
        editedBy: req.user.id,
        editedByName: await userName(req.user),
        changedFields,
        note: `Restored from version ${version}`
      });
      await submission.save({ validateModifiedOnly: true });

      return res.json({
        message: `Version ${version} restored. The Word document was regenerated.`,
        currentVersion: submission.revisions.length,
        submission
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // ==========================================================
  // MILESTONE 5: DYNAMIC BOILERPLATE UPLOAD & TAG AUTO-DETECTION
  // ==========================================================
  const customTemplateDir = path.join(__dirname, '..', 'templates', 'custom');
  fs.mkdirSync(customTemplateDir, { recursive: true });

  const templateUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, customTemplateDir),
      filename: (req, file, cb) => cb(null, `${Date.now()}-${safeFileName(file.originalname, 'template.docx')}`)
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (path.extname(file.originalname).toLowerCase() === '.docx') cb(null, true);
      else cb(new Error('Fillable templates must be Word .docx files.'));
    }
  });

  async function uniqueSlug(label) {
    const base = `custom-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'template'}`;
    let slug = base;
    let n = 2;
    while (await DynamicTemplate.exists({ slug })) slug = `${base}-${n++}`;
    return slug;
  }

  // 16. POST /api/documents/templates/upload (ORSP) -> save .docx, detect {tags} (or convert paragraphs if untagged)
  router.post('/templates/upload', authenticateORSP, (req, res) => {
    templateUpload.single('file')(req, res, async (uploadError) => {
      if (uploadError) return res.status(400).json({ error: uploadError.message });
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

      const removeUpload = () => fs.unlink(req.file.path, () => {});
      try {
        let fileBuffer = fs.readFileSync(req.file.path);
        let detectedFields;
        try {
          detectedFields = extractDocxPlaceholders(fileBuffer);
        } catch (parseError) {
          removeUpload();
          return res.status(400).json({ error: parseError.message });
        }

        if (detectedFields.length === 0) {
          const converted = convertDocxParagraphsToEditableFields(fileBuffer);
          if (!converted || converted.detectedFields.length === 0) {
            removeUpload();
            return res.status(400).json({
              error: 'No editable text or {placeholder} tags were found in this Word file.'
            });
          }
          detectedFields = converted.detectedFields;
          fileBuffer = converted.updatedBuffer;
          fs.writeFileSync(req.file.path, fileBuffer);
        }

        const label = (req.body.label || '').trim() ||
          path.parse(req.file.originalname).name.replace(/[_-]+/g, ' ').trim();

        const template = await DynamicTemplate.create({
          slug: await uniqueSlug(label),
          label,
          category: req.body.category || 'Other Resources',
          description: (req.body.description || '').trim(),
          filePath: `custom/${req.file.filename}`,
          originalName: req.file.originalname,
          detectedFields,
          uploadedBy: req.user.id,
          isActive: String(req.body.publish) === 'true'
        });
        await registry.refresh();

        return res.status(201).json({
          message: template.isActive
            ? `"${label}" is now a fillable template for Grant Writers.`
            : `Found ${detectedFields.length} field(s). Check the labels, then publish.`,
          template
        });
      } catch (error) {
        removeUpload();
        return res.status(500).json({ error: error.message });
      }
    });
  });

  // 17. GET /api/documents/templates/custom (ORSP) -> all uploaded fillable templates
  router.get('/templates/custom', authenticateORSP, async (req, res) => {
    try {
      const templates = await DynamicTemplate.find().sort({ createdAt: -1 });
      return res.json(templates);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 18. PATCH /api/documents/templates/custom/:id (ORSP) -> confirm labels, publish/unpublish
  router.patch('/templates/custom/:id', authenticateORSP, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid template ID' });
      const template = await DynamicTemplate.findById(req.params.id);
      if (!template) return res.status(404).json({ error: 'Template not found' });

      const { label, category, description, isActive, fields } = req.body || {};
      if (label !== undefined && String(label).trim()) template.label = String(label).trim();
      if (category !== undefined) template.category = category;
      if (description !== undefined) template.description = String(description).trim();
      if (isActive !== undefined) template.isActive = Boolean(isActive);

      if (Array.isArray(fields)) {
        const updates = new Map(fields.map((f) => [f.key, f]));
        template.detectedFields.forEach((field) => {
          const update = updates.get(field.key);
          if (!update) return;
          if (update.label && String(update.label).trim()) field.label = String(update.label).trim();
          if (['text', 'textarea'].includes(field.fieldType) && ['text', 'textarea'].includes(update.fieldType)) {
            field.fieldType = update.fieldType;
          }
        });
        template.markModified('detectedFields');
      }

      await template.save();
      await registry.refresh();
      return res.json({
        message: template.isActive ? `"${template.label}" is published.` : `"${template.label}" is saved (not published).`,
        template
      });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 19. DELETE /api/documents/templates/custom/:id (ORSP)
  router.delete('/templates/custom/:id', authenticateORSP, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid template ID' });
      const template = await DynamicTemplate.findById(req.params.id);
      if (!template) return res.status(404).json({ error: 'Template not found' });

      const inUse = await Submission.countDocuments({ templateType: template.slug });
      if (inUse > 0) {
        template.isActive = false;
        await template.save();
        await registry.refresh();
        return res.json({
          message: `"${template.label}" was unpublished. It is kept because ${inUse} submission(s) use it.`,
          unpublished: true
        });
      }

      const filePath = path.join(__dirname, '..', 'templates', template.filePath);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      await DynamicTemplate.findByIdAndDelete(template._id);
      await registry.refresh();
      return res.json({ message: `"${template.label}" was deleted.`, deleted: true });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // ==========================================================
  // MILESTONE 6: PROJECT PACKAGE (.zip) EXPORT
  // ==========================================================

  router.get('/export-project-zip', authenticateAnyUser, async (req, res) => {
    try {
      const project = String(req.query.project || '').trim();
      if (!project) return res.status(400).json({ error: 'Please choose a project to export.' });
      const approvedOnly = ['true', '1', 'yes'].includes(String(req.query.approvedOnly || '').toLowerCase());

      const filter = { project };
      if (req.user.role === 'GrantWriter') filter.submittedBy = req.user.id;
      if (approvedOnly) filter.status = 'APPROVED';

      const submissions = await Submission.find(filter)
        .select('-revisions')
        .populate('submittedBy', 'name firstName lastName email department')
        .sort({ createdAt: 1 });

      if (submissions.length === 0) {
        return res.status(404).json({
          error: approvedOnly
            ? `No approved documents in project "${project}" yet.`
            : `No documents found in project "${project}".`
        });
      }

      const zip = new PizZip();
      const usedNames = new Set();
      const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
      const lines = [];
      let included = 0;

      submissions.forEach((s, i) => {
        const rawPath = s.generatedFilePath || '';
        const fullPath = path.isAbsolute(rawPath) ? rawPath : path.join(__dirname, '..', rawPath);
        let fileName = 'MISSING (file not found on server)';

        if (rawPath && fs.existsSync(fullPath)) {
          const ext = path.extname(s.generatedFileName || rawPath) || '.docx';
          let name = `${String(i + 1).padStart(2, '0')}_${safeFileName(s.title, 'Document')}${ext}`;
          let n = 2;
          while (usedNames.has(name)) name = name.replace(ext, `_${n++}${ext}`);
          usedNames.add(name);
          zip.file(name, fs.readFileSync(fullPath));
          fileName = name;
          included++;
        }

        const writer = s.submittedBy?.name ||
          `${s.submittedBy?.firstName || ''} ${s.submittedBy?.lastName || ''}`.trim() || 'Grant Writer';
        lines.push(
          `${i + 1}. ${s.title}`,
          `   Template:         ${templateLabelFor(s.templateType)}`,
          `   Status:           ${s.status}`,
          `   Submitted by:     ${writer}${s.submittedBy?.department ? ` (${s.submittedBy.department})` : ''}`,
          `   Funding agency:   ${s.fundingAgency || '—'}`,
          `   Sponsor deadline: ${fmtDate(s.sponsorDeadline)}`,
          `   Last updated:     ${fmtDate(s.updatedAt)}`,
          `   File:             ${fileName}`,
          ''
        );
      });

      if (included === 0) {
        return res.status(404).json({ error: 'The Word files for this project are missing on the server.' });
      }

      const deadlines = submissions.map((s) => s.sponsorDeadline).filter(Boolean).map((d) => new Date(d));
      const earliest = deadlines.length ? new Date(Math.min(...deadlines)) : null;
      const manifest = [
        'TAMIU ORSP Grant Portal - Project Package',
        '=========================================',
        `Project:            ${project}`,
        `Generated:          ${new Date().toLocaleString('en-US')}`,
        `Generated by:       ${(await userName(req.user)) || req.user.role} (${req.user.role === 'ORSPMember' ? 'ORSP Officer' : 'Grant Writer'})`,
        `Contents:           ${approvedOnly ? 'Approved documents only' : 'All documents in the project'}`,
        `Documents included: ${included} of ${submissions.length}`,
        `Earliest deadline:  ${fmtDate(earliest)}`,
        '',
        'DOCUMENTS',
        '---------',
        ...lines
      ].join('\r\n');
      zip.file('Project_Summary.txt', manifest);

      const zipBuffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
      const zipName = `${safeFileName(project, 'Project')}_Package.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
      return res.send(zipBuffer);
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

  // 20. GRANT WRITER DIRECT UPLOAD (for large / multi-page .docx, .doc, or .pdf files)
  const directSubmissionDir = path.join(__dirname, '..', 'uploads', 'submissions');
  fs.mkdirSync(directSubmissionDir, { recursive: true });

  const directSubmissionUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, directSubmissionDir),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.docx';
        const base = safeFileName(path.parse(file.originalname).name, 'Uploaded_Document');
        cb(null, `Uploaded-Document_${Date.now()}_${base}${ext}`);
      }
    }),
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (['.docx', '.doc', '.pdf'].includes(ext)) cb(null, true);
      else cb(new Error('Only Word (.docx, .doc) or PDF (.pdf) files are supported.'));
    }
  });

  router.post('/upload-submission', authenticateGrantWriter, (req, res) => {
    directSubmissionUpload.single('file')(req, res, async (uploadError) => {
      if (uploadError) return res.status(400).json({ error: uploadError.message });
      if (!req.file) return res.status(400).json({ error: 'Please select a .docx, .doc, or .pdf file to upload.' });

      const removeUploadedFile = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          fs.unlink(req.file.path, () => {});
        }
      };

      try {
        const title = String(req.body.title || '').trim();
        if (!title) {
          removeUploadedFile();
          return res.status(400).json({ error: 'Please provide a submission title.' });
        }

        const project = String(req.body.project || '').trim() || 'General';
        const fundingAgency = String(req.body.fundingAgency || '').trim();
        const description = String(req.body.description || '').trim();

        const deadline = parseDeadline(req.body.sponsorDeadline);
        if (deadline.error) {
          removeUploadedFile();
          return res.status(400).json({ error: deadline.error });
        }

        const relativePath = path.join('uploads', 'submissions', req.file.filename);
        const editorName = await userName(req.user);

        const submission = await Submission.create({
          submittedBy: req.user.id,
          templateType: 'Uploaded-Document',
          project,
          title,
          fundingAgency,
          description,
          sponsorDeadline: deadline.skip ? null : deadline.value,
          status: 'SUBMITTED_TO_ORSP',
          formData: {},
          generatedFilePath: relativePath,
          generatedFileName: req.file.originalname,
          revisions: [{
            version: 1,
            action: 'CREATED',
            role: 'GrantWriter',
            editedBy: req.user.id,
            editedByName: editorName,
            status: 'SUBMITTED_TO_ORSP',
            changedFields: [],
            formDataSnapshot: snapshot({}),
            note: `Uploaded file: ${req.file.originalname}`
          }]
        });

        if (ORSP && GrantWriter) {
          const [writer, officers] = await Promise.all([
            GrantWriter.findById(req.user.id).select('name email department'),
            ORSP.find({ status: 'approved' }).select('email')
          ]);
          const officerEmails = officers.map((o) => o.email).filter(Boolean);
          const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
          await sendWorkflowEmail({
            to: officerEmails,
            subject: `[TAMIU ORSP] New Document Uploaded for Review: ${submission.title}`,
            emailOptions: {
              recipientName: 'ORSP Review Team',
              title: 'New Uploaded Document Ready for Review',
              badgeText: 'Uploaded File',
              badgeColor: '#1d4ed8',
              intro: 'A Grant Writer has uploaded a completed document to the Office of Research and Sponsored Projects for review.',
              details: [
                { label: 'Project', value: submission.project },
                { label: 'Submission Title', value: submission.title },
                { label: 'File Name', value: req.file.originalname },
                { label: 'Funding Agency', value: submission.fundingAgency },
                { label: 'Submitted By', value: `${writer?.name || editorName || 'Grant Writer'} (${writer?.department || 'TAMIU'})` }
              ],
              ctaText: 'Review Submission in ORSP Dashboard',
              ctaUrl: `${frontendUrl}/dashboardORSP.html`
            }
          });
        }

        return res.status(201).json({
          message: `"${title}" uploaded and sent to ORSP for review.`,
          submissionId: submission._id,
          downloadUrl: `/api/documents/download/${submission._id}`,
          submission
        });
      } catch (error) {
        removeUploadedFile();
        console.error('Direct upload submission error:', error.message);
        return res.status(500).json({ error: error.message });
      }
    });
  });

  return router;
};