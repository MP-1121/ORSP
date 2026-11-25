const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema({
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'GrantWriter', required: true },
  templateType: {
    type: String,
    enum: [
      'NSF-Facilities',
      'Institutional-Equipment',
      'Institutional-Boilerplate',
      'Demographics-Webb-County',
      'NASA-Biosketch',
      'Uploaded-Document'
    ],
    required: true
  },
  project: { type: String, trim: true, default: 'General' },
  title: { type: String, required: true },
  status: {
    type: String,
    enum: ['DRAFT', 'SUBMITTED_TO_ORSP', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'APPROVED'],
    default: 'SUBMITTED_TO_ORSP'
  },
  formData: { type: mongoose.Schema.Types.Mixed, default: {} },
  orspEditedFields: { type: [String], default: [] },
  generatedFilePath: { type: String, required: true },
  generatedFileName: { type: String, required: true },
  fundingAgency: { type: String, default: '' },
  description: { type: String, default: '' },
  orspNotes: { type: String, default: '' },
  lastEditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP', default: null },
  reviewedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Submission', submissionSchema);