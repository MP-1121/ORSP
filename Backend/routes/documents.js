const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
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

module.exports = ({ authenticateGrantWriter, authenticateORSP, authenticateAnyUser }) => {
  const router = express.Router();

  // 1. GET template metadata list for frontend dropdowns
  router.get('/templates', (req, res) => {
    const list = Object.entries(TEMPLATE_CONFIG).map(([slug, cfg]) => ({
      slug,
      enumValue: cfg.enumValue,
      label: cfg.label
    }));
    return res.json(list);
  });

  // 2. GET form schema/defaults for dynamic frontend rendering
  router.get('/defaults/:templateType', (req, res) => {
    const config = getConfig(req.params.templateType);
    if (!config) return res.status(404).json({ error: 'Unknown template type' });
    return res.json(config.defaults);
  });

  // 3. GRANT WRITER DASHBOARD: List logged-in Grant Writer's submissions
  router.get('/my-submissions', authenticateGrantWriter, async (req, res) => {
    try {
      const submissions = await Submission.find({ submittedBy: req.user.id })
        .populate('lastEditedBy', 'name email')
        .sort({ updatedAt: -1 });
      return res.json(submissions);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 4. ORSP DASHBOARD: List all submissions (with optional ?status= filter)
  router.get('/orsp/all', authenticateORSP, async (req, res) => {
    try {
      const filter = req.query.status ? { status: req.query.status } : {};
      const submissions = await Submission.find(filter)
        .populate('submittedBy', 'name email organization')
        .populate('lastEditedBy', 'name email')
        .sort({ updatedAt: -1 });
      return res.json(submissions);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  // 5. PRIMARY FUNCTION: Save form data, generate .docx on server, and submit to ORSP
  router.post('/submit/:templateType', authenticateGrantWriter, async (req, res) => {
    try {
      const config = getConfig(req.params.templateType);
      if (!config) return res.status(400).json({ error: 'Invalid template type' });

      // Submission details typed on the "Send to ORSP" form (not part of the template)
      const { title, fundingAgency, description, ...templateAnswers } = req.body || {};

      const mergedData = buildMergedData(req.params.templateType, templateAnswers);
      const docBuffer = generateDocument(config.file, mergedData);

      const uploadDir = path.join(__dirname, '..', 'uploads', 'submissions');
      fs.mkdirSync(uploadDir, { recursive: true });

      const filename = `${config.enumValue}_${Date.now()}.docx`;
      const relativePath = path.join('uploads', 'submissions', filename);
      fs.writeFileSync(path.join(__dirname, '..', relativePath), docBuffer);

      const submission = await Submission.create({
        submittedBy: req.user.id,
        templateType: config.enumValue,
        title: (title && title.trim()) || mergedData.projectTitle || `${config.label} - ${mergedData.piName || 'Submission'}`,
        fundingAgency: fundingAgency || '',
        description: description || '',
        status: 'SUBMITTED_TO_ORSP',
        formData: mergedData,
        generatedFilePath: relativePath,
        generatedFileName: filename
      });

      return res.status(201).json({
        message: 'Form saved and submitted to ORSP.',
        submissionId: submission._id,
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      console.error('Submit Document Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 6. GRANT WRITER REVISION RESUBMISSION: Update formData when returned for revision & regenerate .docx
  router.put('/resubmit/:submissionId', authenticateGrantWriter, async (req, res) => {
    try {
      const { submissionId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(submissionId);
      if (!submission) {
        return res.status(404).json({ error: 'Submission not found' });
      }

      // Ensure only the original Grant Writer can resubmit
      if (submission.submittedBy.toString() !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. You do not own this submission.' });
      }

      // Allow resubmission only if ORSP requested revisions or it is still a draft
      if (!['REVISION_REQUESTED', 'DRAFT'].includes(submission.status)) {
        return res.status(400).json({
          error: `Cannot resubmit a document with status "${submission.status}". Only DRAFT or REVISION_REQUESTED submissions can be edited by the Grant Writer.`
        });
      }

      const config = getConfig(submission.templateType);
      if (!config) {
        return res.status(400).json({ error: `Unsupported template type: ${submission.templateType}` });
      }

      const incomingEdits = req.body.formData || req.body || {};
      const updatedFormData = buildMergedData(submission.templateType, {
        ...submission.formData,
        ...incomingEdits
      });

      const docBuffer = generateDocument(config.file, updatedFormData);

      const fullPath = path.join(__dirname, '..', submission.generatedFilePath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, docBuffer);

      submission.formData = updatedFormData;
      if (req.body.title) submission.title = req.body.title;
      submission.status = 'SUBMITTED_TO_ORSP';

      await submission.save();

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

  // 7. SECONDARY FUNCTION A: Download a saved submission (.docx) by ID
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
      console.error('Download Submission Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 8. SECONDARY FUNCTION B: Generate & download draft copy immediately without saving to DB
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
      console.error('Generate Draft Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 9. FETCH SINGLE SUBMISSION: Pre-populate edit form with saved formData (Writer or ORSP)
  router.get(
    '/submission/:submissionId', 
    authenticateAnyUser,
    async (req, res) => {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
          return res.status(400).json({ error: 'Invalid submission ID' });
        }

        const submission = await Submission.findById(req.params.submissionId)
          .populate('submittedBy', 'name email organization');
        if (!submission) return res.status(404).json({ error: 'Submission not found' });

        // Grant Writers can only view their own submissions
        if (req.user.role === 'GrantWriter' && submission.submittedBy._id.toString() !== req.user.id) {
          return res.status(403).json({ error: 'Access denied.' });
        }

        return res.json(submission);
      } catch (error) {
        console.error('Fetch Submission Error:', error.message);
        return res.status(500).json({ error: error.message });
      }
    }
  );

  // 10. ORSP OFFICER EDIT: Update saved formData and regenerate the .docx file in place
  router.patch('/orsp-edit/:submissionId', authenticateORSP, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      const config = getConfig(submission.templateType);

      // Only regenerate the Word file for templates filled out on the website
      // (uploaded documents have no template data)
      if (config) {
        const incomingEdits = req.body.formData || {};
        const updatedFormData = buildMergedData(submission.templateType, {
          ...submission.formData,
          ...incomingEdits
        });

        const docBuffer = generateDocument(config.file, updatedFormData);

        const fullPath = path.join(__dirname, '..', submission.generatedFilePath);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, docBuffer);

        submission.formData = updatedFormData;
      }

      if (req.body.title) submission.title = req.body.title;
      if (req.body.status) submission.status = req.body.status;
      if (req.body.orspNotes !== undefined) submission.orspNotes = req.body.orspNotes;
      submission.lastEditedBy = req.user.id;

      await submission.save();

      return res.json({
        message: 'Submission edited and Word document regenerated successfully.',
        downloadUrl: `/api/documents/download/${submission._id}`,
        submission
      });
    } catch (error) {
      console.error('ORSP Edit & Regenerate Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // 11. DELETE SUBMISSION: Remove MongoDB record and delete the .docx file from disk
  router.delete(
    '/:submissionId',
    authenticateAnyUser,
    async (req, res) => {
      try {
        const { submissionId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(submissionId)) {
          return res.status(400).json({ error: 'Invalid submission ID' });
        }

        const submission = await Submission.findById(submissionId);
        if (!submission) {
          return res.status(404).json({ error: 'Submission not found' });
        }

        // Grant Writers can only delete their own unapproved submissions
        if (req.user.role === 'GrantWriter') {
          if (submission.submittedBy.toString() !== req.user.id) {
            return res.status(403).json({ error: 'Access denied. You do not own this submission.' });
          }
          if (submission.status === 'APPROVED') {
            return res.status(400).json({ error: 'Approved submissions cannot be deleted by a Grant Writer.' });
          }
        }

        // Delete the physical .docx file on disk if it exists
        if (submission.generatedFilePath) {
          const fullPath = path.isAbsolute(submission.generatedFilePath)
            ? submission.generatedFilePath
            : path.join(__dirname, '..', submission.generatedFilePath);

          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
          }
        }

        await Submission.findByIdAndDelete(submissionId);

        return res.json({
          message: 'Submission and associated document file deleted successfully.',
          deletedId: submissionId
        });
      } catch (error) {
        console.error('Delete Submission Error:', error.message);
        return res.status(500).json({ error: error.message });
      }
    }
  );

  return router;
};