const express = require('express');
const router = express.Router();
const { generateDocument } = require('../services/docxService');
const {
  NSF_FACILITIES_DEFAULTS,
  EQUIPMENT_BOILERPLATE_DEFAULTS,
  INSTITUTIONAL_BOILERPLATE_DEFAULTS,
  DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS,
  NASA_BIOSKETCH_DEFAULTS
} = require('../constants/templateDefaults');

// POST /api/documents/generate/nsf-facilities
router.post('/generate/nsf-facilities', (req, res) => {
  try {
    const mergedData = { ...NSF_FACILITIES_DEFAULTS, ...(req.body || {}) };
    const docBuffer = generateDocument('NSF_Facilities_Template.docx', mergedData);

    const filename = `NSF_Facilities_${Date.now()}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docBuffer);
  } catch (error) {
    console.error('NSF Facilities Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/generate/institutional-equipment
router.post('/generate/institutional-equipment', (req, res) => {
  try {
    const mergedData = { ...EQUIPMENT_BOILERPLATE_DEFAULTS, ...(req.body || {}) };
    const docBuffer = generateDocument('Institutional_Equipment_Template.docx', mergedData);

    const filename = `TAMIU_Institutional_Equipment_${Date.now()}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docBuffer);
  } catch (error) {
    console.error('Equipment Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/generate/institutional-boilerplate
router.post('/generate/institutional-boilerplate', (req, res) => {
  try {
    const mergedData = { ...INSTITUTIONAL_BOILERPLATE_DEFAULTS, ...(req.body || {}) };
    const docBuffer = generateDocument('TAMIU_Institutional_Boilerplate_Template.docx', mergedData);

    const filename = `TAMIU_Institutional_Boilerplate_${Date.now()}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docBuffer);
  } catch (error) {
    console.error('Boilerplate Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/generate/demographics-webb-county
router.post('/generate/demographics-webb-county', (req, res) => {
  try {
    const mergedData = { ...DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS, ...(req.body || {}) };
    const docBuffer = generateDocument('Demographics_Webb_County_Template.docx', mergedData);

    const filename = `Webb_County_Demographics_${Date.now()}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docBuffer);
  } catch (error) {
    console.error('Demographics Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/documents/generate/nasa-biosketch
router.post('/generate/nasa-biosketch', (req, res) => {
  try {
    const body = req.body || {};
    const mergedData = {
      ...NASA_BIOSKETCH_DEFAULTS,
      ...body,
      signatureName: body.signatureName || body.piName || NASA_BIOSKETCH_DEFAULTS.signatureName
    };
    const docBuffer = generateDocument('NASA_Biosketch_Template.docx', mergedData);

    const filename = `NASA_Biosketch_${Date.now()}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docBuffer);
  } catch (error) {
    console.error('NASA Biosketch Route Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

router.use(require('./preview'));

module.exports = router;