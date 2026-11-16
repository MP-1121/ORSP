// routes/orspSubmissions.js
// ORSP OFFICERS: SEE AND DOWNLOAD WHAT GRANT WRITERS SUBMITTED

const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const Submission = require('../models/Submission');
const { buildPreviewHtml, docxToHtml } = require('../services/templateService');

const router = express.Router();

// SAME FOLDER WHERE SUBMISSIONS ARE SAVED (BACKEND/UPLOADS)
const uploadDir = path.resolve(__dirname, '..', 'uploads');

// READ: LIST ALL SUBMISSIONS, NEWEST FIRST
// GET /api/orsp/submissions
router.get('/', async (req, res, next) => {
  try {
    let query = Submission.find().sort({ _id: -1 });

    // IF THE GRANTWRITER MODEL EXISTS, SWAP THE ID FOR THE WRITER'S NAME AND EMAIL
    if (mongoose.models.GrantWriter) {
      query = query.populate({ path: 'submittedBy', model: 'GrantWriter', select: 'name email' });
    }

    const submissions = await query;
    res.json(submissions);
  } catch (error) {
    next(error);
  }
});

// READ: DOWNLOAD ONE SUBMITTED DOCUMENT
// GET /api/orsp/submissions/:id/download
router.get('/:id/download', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission ID' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const filePath = path.join(uploadDir, submission.storedName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File is missing from the server' });
    }

    res.download(filePath, submission.originalName);
  } catch (error) {
    next(error);
  }
});

// READ: PREVIEW A SUBMISSION IN THE BROWSER
// GET /api/orsp/submissions/:id/preview
// Templates filled out on the website show the writer's edits highlighted.
// Uploaded Word files are shown as they are. PDFs can only be downloaded.
router.get('/:id/preview', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission ID' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    if (submission.templateType) {
      const html = await buildPreviewHtml(submission.templateType, submission.answers || {});
      return res.json({ html, highlighted: true });
    }

    const filePath = path.join(uploadDir, submission.storedName);
    if (/\.docx$/i.test(submission.originalName) && fs.existsSync(filePath)) {
      const html = await docxToHtml(fs.readFileSync(filePath));
      return res.json({ html, highlighted: false });
    }

    return res.json({
      html: null,
      message: 'This file type cannot be previewed. Please download it to review.'
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE: SET THE REVIEW STATUS AND FEEDBACK OF A SUBMISSION
// PATCH /api/orsp/submissions/:id/review
const REVIEW_STATUSES = ['submitted', 'in_review', 'approved', 'revisions_requested', 'rejected'];

router.patch('/:id/review', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission ID' });
    }

    const { reviewStatus, feedback } = req.body;
    if (!REVIEW_STATUSES.includes(reviewStatus)) {
      return res.status(400).json({ error: 'Invalid review status' });
    }
    // A rejection must explain what is wrong
    if (reviewStatus === 'rejected' && !(typeof feedback === 'string' && feedback.trim())) {
      return res.status(400).json({ error: 'Please write feedback explaining why it was rejected' });
    }

    const submission = await Submission.findByIdAndUpdate(
      req.params.id,
      {
        reviewStatus,
        feedback: typeof feedback === 'string' ? feedback.trim() : '',
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
        seenByWriter: false // the Grant Writer gets a notification
      },
      { new: true, runValidators: true }
    );

    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    res.json({ message: 'Review saved', submission });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
