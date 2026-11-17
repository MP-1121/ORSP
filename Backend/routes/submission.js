const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const Submission = require('../models/Submission');
const upload = require('../middleware/upload');

// GET /api/submissions/my - List all submissions for the logged-in Grant Writer
router.get('/my', async (req, res, next) => {
  try {
    const submitterId = req.user && (req.user.id || req.user._id);
    const submissions = await Submission.find({ submittedBy: submitterId })
      .sort({ updatedAt: -1 });
    return res.json(submissions);
  } catch (error) {
    next(error);
  }
});

// POST /api/submissions/upload - Upload a pre-filled document directly to ORSP
router.post('/upload', (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const submitterId = req.user && (req.user.id || req.user._id);
    if (!submitterId) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Grant Writer ID is required to submit.' });
    }

    try {
      const relativePath = path.relative(path.join(__dirname, '..'), req.file.path);

      const newSubmission = await Submission.create({
        title: req.body.title || req.file.originalname,
        templateType: 'Uploaded-Document',
        generatedFileName: req.file.originalname,
        generatedFilePath: relativePath,
        submittedBy: submitterId,
        status: 'SUBMITTED_TO_ORSP',
        formData: {},
        fundingAgency: req.body.fundingAgency || '',
        description: req.body.description || '',
        orspNotes: req.body.notes || ''
      });

      return res.status(201).json({
        message: 'Document submitted to ORSP for review!',
        submission: newSubmission
      });
    } catch (error) {
      fs.unlink(req.file.path, () => {});
      next(error);
    }
  });
});

module.exports = router;