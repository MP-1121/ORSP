// utils/submissionFile.js
// Finds the Word file of a submission for downloads and the Word layout preview.
// Some older submissions have no saved file path (or the file was deleted), which used
// to crash the download routes. For fillable templates we can rebuild the file from the
// saved answers, so the officer still sees the document.
const fs = require('fs');
const path = require('path');
const { slugFromTemplateType, buildDocx } = require('../services/templateService');
const registry = require('../services/dynamicTemplateRegistry');

const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * @returns {Promise<{ filePath, name } | { buffer, name } | null>}
 *   filePath -> the saved file exists; buffer -> rebuilt from the answers; null -> nothing available
 */
async function getSubmissionFile(submission) {
  const name = submission.generatedFileName || submission.get?.('originalName') || 'submission.docx';

  // 1. The saved file, if the path exists on this computer
  const rawPath = submission.generatedFilePath || submission.get?.('filePath') || '';
  if (rawPath) {
    const fullPath = path.isAbsolute(rawPath) ? rawPath : path.join(__dirname, '..', rawPath);
    if (fs.existsSync(fullPath)) return { filePath: fullPath, name };
  }

  // 2. A fillable template: build the Word file again from the saved answers
  await registry.whenLoaded(); // custom templates ORSP uploaded
  const slug = slugFromTemplateType(submission.templateType);
  if (slug) {
    const buffer = buildDocx(slug, submission.formData || {});
    const rebuiltName = /\.docx$/i.test(name) ? name : `${submission.templateType}.docx`;
    return { buffer, name: rebuiltName };
  }

  return null;
}

// Send the file, or a clear 404 message
async function sendSubmissionFile(res, submission) {
  const file = await getSubmissionFile(submission);
  if (!file) {
    return res.status(404).json({ error: 'The file for this submission is missing from the server.' });
  }
  if (file.filePath) return res.download(file.filePath, file.name);

  res.setHeader('Content-Type', DOCX_TYPE);
  res.setHeader('Content-Disposition', `attachment; filename="${file.name.replace(/"/g, '')}"`);
  return res.send(file.buffer);
}

module.exports = { getSubmissionFile, sendSubmissionFile };
