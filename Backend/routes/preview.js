const express = require('express');
const router = express.Router();
const { TEMPLATES, listTemplates, buildPreviewHtml } = require('../services/templateService');

// GET /api/documents/templates -> list of templates and the fields they use
router.get('/templates', (req, res) => {
  try {
    res.json(listTemplates());
  } catch (error) {
    console.error('Template List Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/preview/:type -> returns { html } with the user's edits highlighted
router.post('/preview/:type', async (req, res) => {
  if (!TEMPLATES[req.params.type]) return res.status(404).json({ error: 'Unknown template type' });

  try {
    const html = await buildPreviewHtml(req.params.type, req.body);
    return res.json({ html });
  } catch (error) {
    console.error('Preview Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
