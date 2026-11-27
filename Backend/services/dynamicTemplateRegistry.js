// services/dynamicTemplateRegistry.js
// Milestone 5: keeps the custom templates ORSP uploaded in memory, so the existing
// routes (preview, generate, submit, review-preview, orsp-edit) can find them by slug
// just like the 5 built-in templates.
const DynamicTemplate = require('../models/DynamicTemplate');
const { defaultsFromFields } = require('./docxService');
const { TEMPLATES } = require('./templateService');

let cache = new Map(); // slug -> config
let loading = null;

function toConfig(doc) {
  const fields = doc.detectedFields || [];
  const defaults = { ...defaultsFromFields(fields) };
  fields.forEach((f) => {
    if (f.defaultValue !== undefined && f.defaultValue !== null) {
      defaults[f.key] = f.defaultValue;
    }
  });

  return {
    slug: doc.slug,
    enumValue: doc.slug,
    label: doc.label,
    name: doc.label,
    file: doc.filePath,
    category: doc.category,
    description: doc.description,
    isActive: doc.isActive,
    defaults,
    labels: Object.fromEntries(fields.map((f) => [f.key, f.label || f.key])),
    fieldTypes: Object.fromEntries(fields.map((f) => [f.key, f.fieldType])),
    custom: true
  };
}

// Reload everything from MongoDB (call after upload / publish / unpublish)
async function refresh() {
  const docs = await DynamicTemplate.find().lean();
  const next = new Map();
  docs.forEach((doc) => next.set(doc.slug, toConfig(doc)));
  cache = next;

  // Keep templateService (used by POST /preview/:type) in sync
  Object.keys(TEMPLATES).filter((k) => k.startsWith('custom-')).forEach((k) => delete TEMPLATES[k]);
  cache.forEach((cfg, slug) => { TEMPLATES[slug] = cfg; });
  return cache;
}

// Load once when the server starts; routes wait for this before running
function whenLoaded() {
  if (!loading) {
    loading = refresh().catch((err) => {
      console.error('Custom template load error:', err.message);
      loading = null; // try again on the next request
    });
  }
  return loading;
}

// Every custom template (including unpublished ones, so old submissions still work)
function get(slug) {
  if (!slug) return null;
  return cache.get(String(slug).toLowerCase()) || null;
}

// Only the ones Grant Writers can fill out
function listActive() {
  return [...cache.values()].filter((cfg) => cfg.isActive);
}

module.exports = { refresh, whenLoaded, get, listActive };