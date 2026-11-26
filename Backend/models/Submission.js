const mongoose = require('mongoose');

const BUILT_IN_TYPES = [
  'NSF-Facilities',
  'Institutional-Equipment',
  'Institutional-Boilerplate',
  'Demographics-Webb-County',
  'NASA-Biosketch',
  'Uploaded-Document'
];

// Milestone 4: one entry per change, so the submission has a full audit trail
const revisionSchema = new mongoose.Schema({
  version: { type: Number, required: true },
  action: {
    type: String,
    enum: ['CREATED', 'DRAFT_SAVED', 'RESUBMITTED', 'ORSP_EDIT', 'STATUS_CHANGE', 'RESTORED'],
    required: true
  },
  role: { type: String, enum: ['GrantWriter', 'ORSPMember'], required: true },
  editedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  editedByName: { type: String, default: '' },
  status: { type: String, default: '' },
  changedFields: { type: [String], default: [] },
  formDataSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  note: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const submissionSchema = new mongoose.Schema({
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'GrantWriter', required: true },
  // The 5 built-in templates, an uploaded file, or a custom template ORSP uploaded
  // (custom ones are saved with their slug, e.g. 'custom-lab-safety-plan')
  templateType: {
    type: String,
    required: true,
    validate: {
      validator: (v) => BUILT_IN_TYPES.includes(v) || /^custom-[a-z0-9-]+$/.test(v),
      message: (props) => `"${props.value}" is not a valid template type`
    }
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
  reviewedAt: { type: Date, default: null },
  // Milestone 6: the sponsor's due date for this grant document
  sponsorDeadline: { type: Date, default: null },
  // Milestone 4: revision history / audit trail (oldest first)
  revisions: { type: [revisionSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model('Submission', submissionSchema);