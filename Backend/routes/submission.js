// routes/submission.js
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');


const Submission = require('../models/Submission');
const upload = require('../middleware/upload'); // same Multer setup as the file routes
const { TEMPLATES, buildDocx, cleanAnswers } = require('../services/templateService');
// Paths to templates and uploads directories
const templatePath = path.resolve(__dirname, '..', 'templates', 'NSF_Facilities_Template.docx');
const uploadDir = path.resolve(__dirname, '..', 'uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 1. GENERATE & DOWNLOAD DOCX (Grant Writer)
// POST /api/submissions/generate-facilities
router.post('/generate-facilities', async (req, res, next) => {
  try {
    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({ error: 'Base template file not found on server.' });
    }

    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    const piName = req.body.piName || (req.user && req.user.name) || 'Research Faculty';

    const templateData = {
      department: req.body.department || 'Department of Biology and Chemistry',
      piName: piName,
      buildingName: req.body.buildingName || 'Lamar Bruni Vergara Science Center (LBV)',
      majorLabEquipment: req.body.majorLabEquipment || 'standard biological safety cabinets and analytical benches',
      fieldOfStudy: req.body.fieldOfStudy || 'cellular and molecular biology',
      smallerEquipment: req.body.smallerEquipment || 'microcentrifuges, vortex mixers, and calibrated micropipettes',
      videoBehavioralEquipment: req.body.videoBehavioralEquipment || 'high-definition digital video capture and tracking software',
      commonUseResources: req.body.commonUseResources || 'walk-in 4°C cold room, -80°C ultra-low freezers, and ice makers',
      clinicalStatus: req.body.clinicalStatus || 'Not applicable.',
      animalStatus: req.body.animalStatus || 'Not applicable.',
      officeLocation: req.body.officeLocation || 'across the hall from research laboratory',
      officeComputerInfo: req.body.officeComputerInfo || 'Dell Precision Workstations running Windows 11 with SPSS and MATLAB',
      piMajorEquipment: req.body.piMajorEquipment || 'inverted fluorescence microscopy workstation',
      collaboratingFaculty: req.body.collaboratingFaculty || 'departmental faculty researchers',
      numHighSchoolStudents: req.body.numHighSchoolStudents || '0',
      numUndergraduateStudents: req.body.numUndergraduateStudents || '3',
      numGraduateStudents: req.body.numGraduateStudents || '2',
      primaryConference: req.body.primaryConference || 'the annual national symposium in the discipline',
    };

    doc.render(templateData);

    const buf = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    const filename = `NSF_Facilities_${piName.replace(/\s+/g, '_')}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buf);
  } catch (error) {
    next(error);
  }
});

// 2. SUBMIT FORM TO ORSP (Grant Writer)
// POST /api/submissions/submit-facilities
router.post('/submit-facilities', async (req, res, next) => {
  try {
    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({ error: 'Base template file not found on server.' });
    }

    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    const piName = req.body.piName || (req.user && req.user.name) || 'Research Faculty';

    // Use req.body fields matching the template variables
    doc.render({
      department: req.body.department || 'Department of Biology and Chemistry',
      piName: piName,
      buildingName: req.body.buildingName || 'Lamar Bruni Vergara Science Center (LBV)',
      majorLabEquipment: req.body.majorLabEquipment || 'Standard analytical equipment',
      fieldOfStudy: req.body.fieldOfStudy || 'Scientific Research',
      smallerEquipment: req.body.smallerEquipment || 'Benchtop equipment and vortexers',
      videoBehavioralEquipment: req.body.videoBehavioralEquipment || 'Digital video recording setup',
      commonUseResources: req.body.commonUseResources || 'Cold rooms and ultra-low freezers',
      clinicalStatus: req.body.clinicalStatus || 'Not applicable.',
      animalStatus: req.body.animalStatus || 'Not applicable.',
      officeLocation: req.body.officeLocation || 'Research wing',
      officeComputerInfo: req.body.officeComputerInfo || 'Department workstations',
      piMajorEquipment: req.body.piMajorEquipment || 'PI dedicated research instruments',
      collaboratingFaculty: req.body.collaboratingFaculty || 'Faculty collaborators',
      numHighSchoolStudents: req.body.numHighSchoolStudents || '0',
      numUndergraduateStudents: req.body.numUndergraduateStudents || '0',
      numGraduateStudents: req.body.numGraduateStudents || '0',
      primaryConference: req.body.primaryConference || 'Discipline Annual Conference',
    });

    const buffer = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

       // CHECK WHO IS SUBMITTING FIRST, BEFORE SAVING ANYTHING TO DISK
    const submitterId = (req.user && (req.user.id || req.user._id)) || req.body.submittedBy;
    if (!submitterId) {
      return res.status(400).json({ error: 'Grant Writer ID is required to submit.' });
    }

    const originalName = `NSF_Facilities_${piName.replace(/\s+/g, '_')}.docx`;
    const storedName = `${Date.now()}-${Math.round(Math.random() * 1e9)}-${originalName}`;
    const destinationPath = path.join(uploadDir, storedName);

    fs.writeFileSync(destinationPath, buffer);

const newSubmission = await Submission.create({
      title: `${piName} - NSF Facilities Section`,
      templateUsed: 'NSF Facilities & Other Resources',
      originalName,
      storedName,
      filePath: destinationPath,
      submittedBy: submitterId,
      reviewStatus: 'submitted',
    });

    res.status(201).json({
      message: 'Template submitted successfully to ORSP for review!',
      submission: newSubmission,
    });
  } catch (error) {
    next(error);
  }
});

// 3. UPLOAD A FILLED BOILERPLATE DOCUMENT (Grant Writer)
// POST /api/submissions/upload
router.post('/upload', (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message }); // wrong type or too big
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // authenticateGrantWriter (in server.js) puts the logged-in user in req.user
    const submitterId = req.user && (req.user.id || req.user._id);
    if (!submitterId) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Grant Writer ID is required to submit.' });
    }

    try {
      const newSubmission = await Submission.create({
        title: req.body.title || req.file.originalname,
        templateUsed: 'Uploaded document',
        originalName: req.file.originalname,
        storedName: req.file.filename,
        filePath: req.file.path,
        submittedBy: submitterId,
        reviewStatus: 'submitted',
        fundingAgency: req.body.fundingAgency,
        description: req.body.description,
        notes: req.body.notes,
      });

      res.status(201).json({
        message: 'Document submitted to ORSP for review!',
        submission: newSubmission,
      });
    } catch (error) {
      fs.unlink(req.file.path, () => {}); // don't keep the file if saving failed
      next(error);
    }
  });
});


// POST /api/submissions/template -> send a template filled out on the website to ORSP
router.post('/template', async (req, res, next) => {
  try {
    const submitterId = req.user && (req.user.id || req.user._id);
    const { templateType, title, fundingAgency, notes } = req.body;
    const template = TEMPLATES[templateType];

    if (!template) {
      return res.status(400).json({ error: 'Unknown template type' });
    }
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Please give your submission a title' });
    }

    const answers = cleanAnswers(req.body.answers);

    // Save the filled Word file so ORSP can also download it
    const buffer = buildDocx(templateType, answers);
    const storedName = `${Date.now()}-${templateType}.docx`;
    const filePath = path.join(uploadDir, storedName);
    fs.writeFileSync(filePath, buffer);

    const submission = await Submission.create({
      title: title.trim(),
      fundingAgency,
      notes,
      templateUsed: template.name,
      templateType,
      answers,
      originalName: `${template.name.replace(/[^A-Za-z0-9]+/g, '_')}.docx`,
      storedName,
      filePath,
      submittedBy: submitterId,
      reviewStatus: 'submitted'
    });

    res.status(201).json({ message: 'Your template was sent to ORSP for review!', submission });
  } catch (error) {
    next(error);
  }
});

// GET /api/submissions/mine -> the logged-in Grant Writer's submissions and their review status
router.get('/mine', async (req, res, next) => {
  try {
    const submitterId = req.user && (req.user.id || req.user._id);
    const submissions = await Submission.find({ submittedBy: submitterId })
      .sort({ _id: -1 })
      .select('title fundingAgency originalName templateUsed reviewStatus feedback seenByWriter createdAt reviewedAt');
    res.json(submissions);
  } catch (error) {
    next(error);
  }
});

// PATCH /api/submissions/mine/seen -> mark all notifications as read
router.patch('/mine/seen', async (req, res, next) => {
  try {
    const submitterId = req.user && (req.user.id || req.user._id);
    await Submission.updateMany({ submittedBy: submitterId, seenByWriter: false }, { seenByWriter: true });
    res.json({ message: 'Notifications marked as read' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;