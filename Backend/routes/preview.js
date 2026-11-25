// routes/preview.js
// Template preview: shows a filled template as HTML with the edited parts highlighted.
// Used by the Fill Out Template page and by ORSP when reviewing a submission.
const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const Submission = require('../models/Submission');
const { TEMPLATES, listTemplates, buildPreviewHtml, docxToHtml, slugFromTemplateType } = require('../services/templateService');

module.exports = ({ authenticateAnyUser }) => {
  const router = express.Router();

  // GET /api/documents/template-fields -> templates and the fields their Word file uses
  router.get('/template-fields', (req, res) => {
    try {
      res.json(listTemplates());
    } catch (error) {
      console.error('Template List Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/documents/preview/:type -> { html } with the user's edits highlighted
  router.post('/preview/:type', async (req, res) => {
    if (!TEMPLATES[req.params.type]) return res.status(404).json({ error: 'Unknown template type' });

    try {
      const html = await buildPreviewHtml(req.params.type, req.body);
      return res.json({ html });
    } catch (error) {
      console.error('Preview Route Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  // GET /api/documents/review-preview/:submissionId -> preview of a saved submission
  // (ORSP officers: any submission. Grant Writers: only their own.)
  router.get('/review-preview/:submissionId', authenticateAnyUser, async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.submissionId)) {
        return res.status(400).json({ error: 'Invalid submission ID' });
      }

      const submission = await Submission.findById(req.params.submissionId);
      if (!submission) return res.status(404).json({ error: 'Submission not found' });

      if (req.user.role === 'GrantWriter' && String(submission.submittedBy) !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      // Filled out on the website: highlight what is different from the default wording
      const slug = slugFromTemplateType(submission.templateType);
      if (slug) {
        const html = await buildPreviewHtml(slug, submission.formData || {}, submission.orspEditedFields || []);
        return res.json({ html, highlighted: true });
      }

      // Uploaded Word file: show it as it is
      const rawPath = submission.generatedFilePath || '';
      const fullPath = path.isAbsolute(rawPath) ? rawPath : path.join(__dirname, '..', rawPath);
      if (/\.docx$/i.test(rawPath) && fs.existsSync(fullPath)) {
        const html = await docxToHtml(fs.readFileSync(fullPath));
        return res.json({ html, highlighted: false });
      }

      return res.json({ html: null, message: 'This file type cannot be previewed. Please download it to review.' });
    } catch (error) {
      console.error('Review Preview Error:', error.message);
      return res.status(500).json({ error: error.message });
    }
  });

  return router;
};
