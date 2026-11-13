//middleware/upload.js
//MULTER SETUP: DECIDE WHERE UPLOADED FILES ARE SAVED, WHAT NAME THEY GET,
//WHICH FILES ARE ACCEPTED (PDF AND WORD, MAX 10MB)
//ROUTES LOAD IT WITH: const upload = require('../middleware/upload');

const multer = require('multer'); // RECEIVES UPLOADED FILES FROM THE BROWSER
const path = require('path');     // BUILDS FILE PATH THAT WORKS ON MAC AND WINDOWS
const fs = require('fs');         // WORKS WITH FOLDERS AND FILES ON THE SERVER

const uploadDir = path.join(__dirname, '../uploads'); //UPLOADS FOLDER IN BACKEND

if(!fs.existsSync(uploadDir)) { // CREATE THE UPLOADS FOLDER THE FIRST TIME, IF IT DOESN'T EXIST YET
  fs.mkdirSync(uploadDir);
}


//THE FILE TYPE WE ACCEPT, BY EXTENSION
const allowedExtensions = ['.pdf', '.docx', '.doc'];

//DISKSTORAGE: TELL MULTER TO SAVE THE FILE ON THE COMPUTER'S DISK
const storage = multer.diskStorage ({

    //WHERE TO SAVE EACH FILE. CB = "CALLBACK": CB(ERROR, VALUE)
    //CB(NULL, uploadDir) MEANS "no error, save it in uploadDir")
    destination: (req, file, cb) => cb(null, uploadDir),


    //WHAT NAME TO GIVE THE SAVED FILE. 
    //TIME + RANDOM NUMBER + ORIGINAL NAME,
    //SO TWO FILE WITH THE SAME NAME NEVER OVERWRITE EACH OTHER
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname}`;
        cb(null, uniqueName);
    },
});

//PUT EVERYTHING TOGETHER INTO THE "UPLOAD" TOOL 

const upload = multer({
    storage,

    //MAXIMUM SIZE: 10 MB (10 * 1024 * 1024 BYTES). BIGGER FILE ARE REJECTED
    limits: {fileSize: 10 * 1024 * 1024 },

    fileFilter: (req, file, cb) => {
        //GET THE EXTENSION FROM THE ORIGINAL FILE NAME     
        const extension = path.extname(file.originalname).toLowerCase();
        
        if(allowedExtensions.includes(extension)){
            cb(null, true); //  ACCEPT THE FILE
        }else {
            cb(new Error('Only PDF and Word (.docx) files are allowed'));
        }
    },

});

module.exports = upload;