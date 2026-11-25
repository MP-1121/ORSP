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

module.exports = { generateDocument };