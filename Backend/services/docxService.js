const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const fs = require('fs');
const path = require('path');

/**
 * Loads a .docx template, merges data, handles loops and conditionals,
 * and compiles a populated .docx buffer.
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

  return doc.getZip().generate({
    type: 'nodebuffer',
    compression: 'DEFLATE'
  });
}

module.exports = { generateDocument };