const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const fs = require('fs');
const path = require('path');

/**
 * Strips internal template highlights and Word review comments from a compiled .docx zip
 * while preserving table cell fills (like header row shading).
 */
function stripHighlightsAndComments(outZip) {
  Object.keys(outZip.files).forEach((fileName) => {
    if (/^word\/comments.*\.xml$/i.test(fileName)) {
      outZip.remove(fileName);
    }
  });

  if (outZip.files['word/_rels/document.xml.rels']) {
    let rels = outZip.file('word/_rels/document.xml.rels').asText();
    rels = rels.replace(/<Relationship[^>]*Type="[^"]*\/comments[^"]*"[^>]*\/>/g, '');
    outZip.file('word/_rels/document.xml.rels', rels);
  }

  Object.keys(outZip.files).forEach((fileName) => {
    if (/^word\/(document|header\d*|footer\d*)\.xml$/.test(fileName)) {
      let xml = outZip.file(fileName).asText();
      // Remove Word text highlight color (<w:highlight w:val="yellow"/>)
      xml = xml.replace(/<w:highlight\b[^>]*\/>/g, '');
      // Remove yellow/colored run-level text shading inside <w:rPr> (preserves table cell <w:tcPr> shading)
      xml = xml.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, (rPr) =>
        rPr.replace(/<w:shd\b[^>]*\/>/g, '')
      );
      // Remove Word comment range anchors and references
      xml = xml.replace(/<w:commentRangeStart\b[^>]*\/>/g, '');
      xml = xml.replace(/<w:commentRangeEnd\b[^>]*\/>/g, '');
      xml = xml.replace(/<w:commentReference\b[^>]*\/>/g, '');
      outZip.file(fileName, xml);
    }
  });
}

/**
 * Loads a .docx template, merges data, handles loops and conditionals,
 * and compiles a clean populated .docx buffer.
 *
 * @param {string} templateFileName - Name of file in Backend/templates/
 * @param {Object} data - Key/value object matching the template's tags
 * @returns {Buffer} Output binary buffer
 */
function generateDocument(templateFileName, data) {
  const templatePath = path.resolve(__dirname, '../templates', templateFileName);

  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template not found at: ${templatePath}`);
  }

  const content = fs.readFileSync(templatePath, 'binary');
  const zip = new PizZip(content);

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '' // Prevents "undefined" from rendering if a tag is omitted
  });

  try {
    doc.render(data);
  } catch (error) {
    if (error.properties && Array.isArray(error.properties.errors)) {
      const detailedErrors = error.properties.errors
        .map(e => `${e.name}: ${e.message} (Tag: ${e.properties?.tag || 'unknown'})`)
        .join('\n');
      throw new Error(`Docxtemplater Render Errors:\n${detailedErrors}`);
    }
    throw error;
  }

  const outZip = doc.getZip();
  stripHighlightsAndComments(outZip);

  return outZip.generate({
    type: 'nodebuffer',
    compression: 'DEFLATE'
  });
}

// ===== Milestone 5: find the {tags} inside an uploaded .docx template =====

// Keys that usually hold a paragraph of text get a bigger box
const LONG_TEXT_KEY = /(description|narrative|summary|statement|overview|abstract|details|notes|bio|biography|history|justification|plan|paragraph)s?$/i;
// Sections named like these are on/off switches, not tables
const BOOLEAN_SECTION_KEY = /^(has|include|is|show|use|enable|add)[A-Z0-9_]/;

// "piName" / "pi_name" -> "Pi Name"
function keyToLabel(key) {
  return String(key)
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Reads word/document.xml plus headers and footers and lists the fields a Grant Writer must fill.
 *   {tagName}                       -> text (or textarea for long-text keys)
 *   {#tableRows}{col1}{col2}{/tableRows} -> table with columns col1, col2
 *   {#includeX}...{/includeX} or {^x} -> boolean (checkbox)
 * Throws an Error with a readable message if the template has broken tags.
 *
 * @param {Buffer} buffer - The .docx file
 * @returns {Array<{key,label,fieldType,columns,defaultValue}>}
 */
function extractDocxPlaceholders(buffer) {
  let zip;
  try {
    zip = new PizZip(buffer);
  } catch (err) {
    throw new Error('This file is not a valid .docx Word document.');
  }

  // Let Docxtemplater check the tags first (unclosed {#loop}, stray braces, ...)
  try {
    new Docxtemplater(new PizZip(buffer), { paragraphLoop: true, linebreaks: true });
  } catch (error) {
    if (error.properties && Array.isArray(error.properties.errors)) {
      const details = error.properties.errors
        .map((e) => `${e.properties?.explanation || e.message}`)
        .join(' ');
      throw new Error(`The template has tag errors: ${details}`);
    }
    throw new Error(`The template could not be read: ${error.message}`);
  }

  const parts = Object.keys(zip.files)
    .filter((name) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(name))
    .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));

  // Word splits text into many <w:t> runs, so remove the XML to see the tags whole
  const text = parts
    .map((name) => zip.file(name).asText().replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''))
    .join('\n');

  const TAG = /\{\s*([#^/]?)\s*([A-Za-z0-9_]+)\s*\}/g;
  const fields = new Map(); // key -> field (keeps first-seen order)
  const stack = [];         // open sections: { key, inverted, innerTags: [] }

  const addField = (key, field) => {
    if (!fields.has(key)) fields.set(key, { key, label: keyToLabel(key), columns: [], ...field });
  };

  for (const match of text.matchAll(TAG)) {
    const [, prefix, key] = match;

    if (prefix === '#' || prefix === '^') {
      stack.push({ key, inverted: prefix === '^', innerTags: [] });
      continue;
    }

    if (prefix === '/') {
      // Close the matching section (Docxtemplater already checked the pairs)
      const idx = stack.map((s) => s.key).lastIndexOf(key);
      if (idx === -1) continue;
      const section = stack.splice(idx)[0];
      const innerTags = [...new Set(section.innerTags)];
      const isBoolean = section.inverted || innerTags.length === 0 || BOOLEAN_SECTION_KEY.test(section.key);

      if (isBoolean) {
        addField(section.key, { fieldType: 'boolean', defaultValue: false });
        // Tags inside an on/off section are normal fields
        const parent = stack[stack.length - 1];
        innerTags.forEach((t) => {
          if (parent) parent.innerTags.push(t);
          else addField(t, LONG_TEXT_KEY.test(t)
            ? { fieldType: 'textarea', defaultValue: '' }
            : { fieldType: 'text', defaultValue: '' });
        });
      } else {
        const emptyRow = Object.fromEntries(innerTags.map((c) => [c, '']));
        addField(section.key, { fieldType: 'table', columns: innerTags, defaultValue: [emptyRow] });
      }
      continue;
    }

    // Plain {tag}
    if (stack.length > 0) {
      stack[stack.length - 1].innerTags.push(key);
    } else {
      addField(key, LONG_TEXT_KEY.test(key)
        ? { fieldType: 'textarea', defaultValue: '' }
        : { fieldType: 'text', defaultValue: '' });
    }
  }

  return [...fields.values()];
}

// { key: defaultValue } object, the same shape as constants/templateDefaults.js
function defaultsFromFields(detectedFields = []) {
  return Object.fromEntries(detectedFields.map((f) => [f.key, f.defaultValue]));
}

module.exports = { generateDocument, extractDocxPlaceholders, defaultsFromFields, keyToLabel };