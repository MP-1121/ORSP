// models/DynamicTemplate.js
// Milestone 5: a fillable template that an ORSP officer uploaded as a .docx with {tags}.
// Once published (isActive), it works like the 5 built-in templates.
const mongoose = require('mongoose');

const detectedFieldSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, default: '' },
  fieldType: { type: String, enum: ['text', 'textarea', 'boolean', 'table'], default: 'text' },
  columns: { type: [String], default: [] },
  defaultValue: { type: mongoose.Schema.Types.Mixed, default: '' }
}, { _id: false });

const dynamicTemplateSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  label: { type: String, required: true, trim: true },
  category: { type: String, default: 'Other Resources' },
  description: { type: String, default: '' },
  // Relative to Backend/templates, e.g. 'custom/1700000000000-Lab_Plan.docx'
  filePath: { type: String, required: true },
  originalName: { type: String, default: '' },
  detectedFields: { type: [detectedFieldSchema], default: [] },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP', default: null },
  // false = uploaded but not confirmed yet; true = Grant Writers can fill it out
  isActive: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('DynamicTemplate', dynamicTemplateSchema);
