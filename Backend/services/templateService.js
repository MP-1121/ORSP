// services/templateService.js
// Everything about the 5 fillable templates in one place:
// which Word file they use, their default values, building the Word file,
// and building an HTML preview where the user's edits are highlighted.

const mammoth = require('mammoth');
const PizZip = require('pizzip');
const fs = require('fs');
const path = require('path');
const { generateDocument } = require('./docxService');
const D = require('../constants/templateDefaults');

const TEMPLATES = {
  'nsf-facilities': { name: 'NSF Facilities', file: 'NSF_Facilities_Template.docx', defaults: D.NSF_FACILITIES_DEFAULTS },
  'institutional-equipment': { name: 'Institutional Equipment', file: 'Institutional_Equipment_Template.docx', defaults: D.EQUIPMENT_BOILERPLATE_DEFAULTS },
  'institutional-boilerplate': { name: 'TAMIU Institutional Boilerplate', file: 'TAMIU_Institutional_Boilerplate_Template.docx', defaults: D.INSTITUTIONAL_BOILERPLATE_DEFAULTS },
  'demographics-webb-county': { name: 'Demographics - Webb County', file: 'Demographics_Webb_County_Template.docx', defaults: D.DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS },
  'nasa-biosketch': { name: 'NASA Biosketch', file: 'NASA_Biosketch_Template.docx', defaults: D.NASA_BIOSKETCH_DEFAULTS }
};

// Andy's Submission model saves the template as 'NSF-Facilities', etc.
// This turns that name into our key ('nsf-facilities').
function slugFromTemplateType(templateType) {
  if (!templateType) return null;
  const slug = String(templateType).toLowerCase();
  return TEMPLATES[slug] ? slug : null;
}
const ENUM_TO_SLUG = slugFromTemplateType;

const START = '[[HL]]';
const END = '[[/HL]]';

// Remove empty text fields so the default wording is used for them
function cleanAnswers(answers) {
  return Object.fromEntries(
    Object.entries(answers || {}).filter(([, v]) => !(typeof v === 'string' && v.trim() === ''))
  );
}

// Wrap a value in markers only if it is different from the default,
// so the preview highlights exactly what the user edited
function markEdits(value, defaultValue) {
  if (Array.isArray(value)) {
    return value.map((item, i) => markEdits(item, Array.isArray(defaultValue) ? defaultValue[i] : undefined));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) {
      out[key] = markEdits(value[key], defaultValue && typeof defaultValue === 'object' ? defaultValue[key] : undefined);
    }
    return out;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value);
    if (text.trim() === '') return text;
    if (defaultValue !== undefined && String(defaultValue) === text) return text;
    return START + text + END;
  }
  return value; // true/false values stay the same
}

// Defaults + answers (+ NASA: signature name comes from the PI name)
function buildData(type, answers, highlight) {
  const template = TEMPLATES[type];
  const body = cleanAnswers(answers);
  const values = highlight ? markEdits(body, template.defaults) : body;
  const data = { ...template.defaults, ...values };

  if (type === 'nasa-biosketch' && !body.signatureName && body.piName) {
    data.signatureName = highlight ? markEdits(body.piName, template.defaults.signatureName) : body.piName;
  }
  return data;
}

// The filled Word file
function buildDocx(type, answers) {
  const template = TEMPLATES[type];
  if (!template) throw new Error('Unknown template type');
  return generateDocument(template.file, buildData(type, answers, false));
}

// Get the XML of the parts of a Word file whose names match the pattern
function wordParts(zip, pattern) {
  return Object.keys(zip.files)
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => zip.file(name).asText());
}

const BODY_PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/;
const HEADER_PARTS = /^word\/header\d*\.xml$/;
const FOOTER_PARTS = /^word\/footer\d*\.xml$/;
const TAG = /\{\s*[#^/]?\s*([A-Za-z0-9_]+)\s*\}/g;

// Which {tags} does a template really use? Fields the Word file never uses are hidden
const usedTagsCache = {};
function usedTags(templateFile) {
  if (usedTagsCache[templateFile]) return usedTagsCache[templateFile];

  const content = fs.readFileSync(path.resolve(__dirname, '../templates', templateFile), 'binary');
  const text = wordParts(new PizZip(content), BODY_PARTS)
    .map((xml) => xml.replace(/<[^>]+>/g, ''))
    .join(' ');

  const tags = new Set();
  for (const match of text.matchAll(TAG)) tags.add(match[1]);
  usedTagsCache[templateFile] = tags;
  return tags;
}

// List of templates with only the fields the Word file uses
function listTemplates() {
  return Object.entries(TEMPLATES).map(([type, t]) => {
    const tags = usedTags(t.file);
    const defaults = Object.fromEntries(Object.entries(t.defaults).filter(([key]) => tags.has(key)));
    if (type === 'nasa-biosketch' && 'piName' in t.defaults && !('piName' in defaults)) {
      defaults.piName = t.defaults.piName;
    }
    return { type, name: t.name, defaults };
  });
}

// mammoth does not show headers and footers, so we add their text ourselves
function headerFooterHtml(buffer, pattern, cssClass) {
  const lines = [];
  wordParts(new PizZip(buffer), pattern).forEach((xml) => {
    xml.split('</w:p>').forEach((paragraph) => {
      const text = paragraph.replace(/<[^>]+>/g, '').trim(); // XML text is already HTML-safe
      if (text && !lines.includes(text)) lines.push(text);
    });
  });
  if (lines.length === 0) return '';
  return '<div class="' + cssClass + '">' + lines.map((line) => '<p>' + line + '</p>').join('') + '</div>';
}

// Turn any Word file buffer into HTML (with header and footer text)
async function docxToHtml(buffer) {
  const result = await mammoth.convertToHtml({ buffer });
  return headerFooterHtml(buffer, HEADER_PARTS, 'doc-header') +
    result.value +
    headerFooterHtml(buffer, FOOTER_PARTS, 'doc-footer');
}

// HTML preview of a filled template, with the edited parts in <mark>
async function buildPreviewHtml(type, answers) {
  const template = TEMPLATES[type];
  if (!template) throw new Error('Unknown template type');
  const buffer = generateDocument(template.file, buildData(type, answers, true));
  const html = await docxToHtml(buffer);
  return html.split(START).join('<mark>').split(END).join('</mark>');
}

module.exports = { TEMPLATES, listTemplates, buildPreviewHtml, docxToHtml, slugFromTemplateType, ENUM_TO_SLUG };
