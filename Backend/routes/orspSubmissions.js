// routes/orspSubmissions.js
// ORSP OFFICERS: SEE AND DOWNLOAD WHAT GRANT WRITERS SUBMITTED

const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const Submission = require('../models/Submission');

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

module.exports = router;
