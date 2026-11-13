// routes/submission.js
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

const mongoose = require('mongoose'); 
const nodemailer = require('nodemailer');

const Submission = require('../models/Submission');
const upload = require('../middleware/upload'); // same Multer setup as the file routes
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

    // Send confirmation email (Added by Nat)
const notificationSent = await sendSubmissionConfirmation(
  submitterId,
  newSubmission
);

    res.status(201).json({
      message: 'Template submitted successfully to ORSP for review!',
      submission: newSubmission,
       notificationSent,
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
      
      // Send confirmation email (Added by Nat)
const notificationSent = await sendSubmissionConfirmation(
  submitterId,
  newSubmission
);
      
      res.status(201).json({
        message: 'Document submitted to ORSP for review!',
        submission: newSubmission,
        notificationSent,
      });
    } catch (error) {
      fs.unlink(req.file.path, () => {}); // don't keep the file if saving failed
      next(error);
    }
  });
});

// Email configuration for submission confirmations
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Send confirmation email after a successful submission
const sendSubmissionConfirmation = async (submitterId, submission) => {
  try {
    const GrantWriter = mongoose.model('GrantWriter');

    const writer = await GrantWriter.findById(submitterId);

    if (!writer || !writer.email) {
      console.error('Grant Writer email not found.');
      return false;
    }

    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: writer.email,
      subject: 'Your Grant Form Has Been Successfully Submitted',
      text: `Hello ${writer.name},

Your grant form has been successfully submitted to the Office of Research and Sponsored Projects (ORSP).

Submission Details:
Form: ${submission.title}
Submission Date: ${new Date(submission.createdAt).toLocaleString()}

Your submission has been received and is awaiting review.

Thank you,
ORSP Team`
    });

    console.log(`Submission confirmation sent to ${writer.email}`);
    return true;

  } catch (error) {
    console.error('Failed to send submission confirmation:', error.message);
    return false;
  }
};


module.exports = router;
