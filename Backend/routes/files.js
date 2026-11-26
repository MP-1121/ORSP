//route/file.js
//All THE ROUTES FOR UPLOADED FILES: UPLOADE LITS, DOWNLOAD, 
//UPDATE THE FILE'S INFORMATION, AND DELETE



const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const File = require('../models/File');  // SCHEMA WE CREATED
const upload = require('../middleware/upload'); //THE MULTER SETUP WE CREATED


//ONLY ORSP OFFICERS CAN UPLOAD, EDIT, OR DELETE BOILERPLATE FILES
//(SERVER.JS ALREADY CHECKED THE LOGIN AND PUT THE USER IN REQ.USER)
const requireORSP = (req, res, next) => {
    if (!req.user || req.user.role !== 'ORSPMember') {
        return res.status(403).json({ error: 'Only ORSP Officers can change boilerplate files' });
    }
    next();
};
//A ROUTER IS A SAMALL GROUP OF ROUTES THAT SERRVER.JS CAN PLUG IN
//IT WORKS LIKE "APP". BUT ONLY FO THIS FILE'S ROUTES
const router = express.Router();


//THE SAME FOLDER MULTER SAVES FIILES INOT (BACKEND/UPLOADS)
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

//CRATE: UPLOAD A FILE
//POST /API/FILE
//THE FILE GOES IN A FORM FILE NAMED "FILE"
//EXTRA TEXT FIELD: CATEGORY() RQUIRED), DECRIPTION UPLOADBY

router.post('/', requireORSP, (req, res, next) => {
    upload.single('file')(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ error: err.message }); //WRONG TYPE OR TO BIG
        }
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        try {
            const newFile = await File.create({
                originalName: req.file.originalname,
                storedName: req.file.filename,
                mimeType: req.file.mimetype,
                size: req.file.size,
                category: req.body.category,
                description: req.body.description,
                uploadedBy: req.user.id, //THE LOGGED-IN ORSP OFFICER (FROM THE TOKEN)
            });
            console.log(`Uploaded file: ${newFile.originalName}`);
            res.status(201).json(newFile);
        } catch (error) {
            fs.unlink(req.file.path, () => { });
            next(error);  //SEND ERROR HANDDLER
        }
    });
});

//READ LIST ALL FILES (INFORMATION, ONLY, NOT THE FILES THEMSELVES)
//GET //API/FILES
//OPTIONAL FILERT: GET /API/FILES?CATEGORY=EQUIPTMENT
router.get('/', async (req, res, next) => {
    try {
        const filter = {};
        if (req.query.category) {
            filter.category = req.query.category;
        }
        const files = await File.find(filter).sort({ createdAt: -1 })
        res.json(files);
    } catch (error) {
        next(error);
    }
});

//READ: DOWNLOAD ONE FILE
router.get('/:id/download', async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid file ID' });
        }
        const file = await File.findById(req.params.id);
        if (!file) {
            return res.status(404).json({ error: 'File not found' });
        }
        //WHRE THE FILES IN ON DISK
        const filePath = path.join(uploadDir, file.storedName);
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'File is missing from the server' });
        }

        //RES.DOWNLOAD SEND THE FIEL AND TELLS THE BROWSER TO SAVE IT
        //WITH ITS ORIGINAL NAME (NOT THE LONG STORED NAME)
        res.download(filePath, file.originalName);
    } catch (error) {
        next(error);
    }
});

//UPDAT: CHANGE A FILE'S INFORMATION
//PUT /api/files/:id
//only category and description can change
//(TO REPALCE THE FILLE ITSELF, UPLOAS A NEW ONE AN DELETE THE OLD ONE)


router.put('/:id', requireORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid file ID' });
        }
        //COPY ONLY THE FIELDS THAT ARE ALLOWED
        const updates = {};
        if (req.body.category !== undefined) updates.category = req.body.category;
        if (req.body.description !== undefined) updates.description = req.body.description;

        const updatedFile = await File.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true } //RETURN THE NEW VERSION AND CHECK THE ENUM
        );
        if (!updatedFile) {
            return res.status(404).json({ error: 'File not found' });
        }
        console.log(`Update file info: ${updatedFile.originalName}`);
        res.json(updatedFile);
    } catch (error) {
        next(error);
    }
});

//DELETE REMOVE A FILE
//DELETE /api/files/:id
//DELETE BOTH THE RECORD IN MONGODB AND THE FILE ON DISK

router.delete('/:id', requireORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid file ID' });
        }
        const deletedFile = await File.findByIdAndDelete(req.params.id);
        if (!deletedFile) {
            return res.status(404).json({ error: 'File not found' });
        }
        //REMOVE THE FIEL FORM THE UPLOADS FOLDER TOO
        const diskPath = path.join(uploadDir, deletedFile.storedName);
        if (fs.existsSync(diskPath)) {
            fs.unlinkSync(diskPath);
        }

        console.log(`Deleted file: ${deletedFile.originalName}`);
        res.json({ message: 'File deleted successfully' });
    } catch (error) {
        next(error);
    }
});


module.exports = router;