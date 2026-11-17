const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const Submission = require('../models/Submission');

const router = express.Router();

// GET /api/orsp/submissions - List all submissions newest first (with optional ?status= filter)
router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.status ? { status: req.query.status } : {};
    const submissions = await Submission.find(filter)
      .populate({ path: 'submittedBy', model: 'GrantWriter', select: 'name email organization' })
      .populate({ path: 'lastEditedBy', model: 'ORSP', select: 'name email' })
      .sort({ updatedAt: -1 });

    res.json(submissions);
  } catch (error) {
    next(error);
  }
});

// GET /api/orsp/submissions/:id/download - Download any submitted or regenerated .docx
router.get('/:id/download', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid submission ID' });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    // Resolve path cleanly across both relative paths ('uploads/submissions/...') and absolute paths
    const rawPath = submission.generatedFilePath || submission.filePath;
    const fullPath = path.isAbsolute(rawPath)
      ? rawPath
      : path.join(__dirname, '..', rawPath);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File is missing from the server' });
    }

    const downloadName = submission.generatedFileName || submission.originalName || 'submission.docx';
    return res.download(fullPath, downloadName);
  } catch (error) {
    next(error);
  }
});

module.exports = router;