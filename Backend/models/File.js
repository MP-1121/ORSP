//MODELS/FILE.JS 
//DEFINE WHAT MONGODV STORE ABAOUT EACH UPLOADED FILE
//THE PDF ITSELF IS SAVED IN THE BACK END/UPLOAD FOLDER
//THIS FOLDER ONLY SOTRES INFORMATION ABOUT THE FILE
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const FileSchema = new mongoose.Schema({
    originalName: { type: String, required: true,}, //NAME THE USER UPLOADED 
    storedName:   { type: String, required: true, unique: true }, //UNIQUE NAME SAVED ON DISK
    mimeType:    { type: String, required: true},  //FILE TYPE (PDF)
    size:       { type: Number, required: true},  //FILE SIZE IN BYTES
    category:   { type: String, enum: ['Facilities', 'Equipment', 'Other Resources'], required: true}, //CATEGORY OF FILE
    description: {type: String},
    uploadedBy: {type: mongoose.Schema.Types.ObjectId, ref: 'ORSP'}, //USER WHO UPLOADED THE FILE
},
{
    timestamps: true //MONGOSE ACUTOMATICALLY ADD TWO FILDS TO EVERY RECORD CREATED AT AND UPDATED AT

});
module.exports = mongoose.model('File', FileSchema);