// models/Submission.js
// This file defines the Mongoose schema for a submission, which represents a grant section submitted by a grant writer.
const mongoose = require('mongoose');

const SubmissionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    fundingAgency: { type: String },
    description: { type: String },
    notes: { type: String },
    templateUsed: { type: String, default: 'NSF Facilities & Other Resources' },
    // For templates filled out on the website: which template and what the writer typed
    templateType: { type: String },
    answers: { type: mongoose.Schema.Types.Mixed },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    filePath: { type: String, required: true },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GrantWriter',
      required: true,
    },
    // Allows ORSP officers to review the submitted grant section
    reviewStatus: {
      type: String,
      enum: ['submitted', 'in_review', 'approved', 'revisions_requested', 'rejected'],
      default: 'submitted',
    },
    feedback: { type: String, default: '' },
    // false = the Grant Writer has a new notification about this submission
    seenByWriter: { type: Boolean, default: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP' },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Submission', SubmissionSchema);