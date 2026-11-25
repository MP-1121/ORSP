// MODELS/FILE.JS
// DEFINE WHAT MONGODB STORES ABOUT EACH UPLOADED FILE
// THE FILE ITSELF IS SAVED IN THE BACKEND/UPLOADS FOLDER
// THIS MODEL ONLY STORES METADATA ABOUT THE FILE
const mongoose = require('mongoose');

const FileSchema = new mongoose.Schema({
    originalName: { type: String, required: true },
    storedName:   { type: String, required: true, unique: true },
    mimeType:     { type: String, required: true },
    size:         { type: Number, required: true },
    category: {
        type: String,
        enum: [
            'Facilities',
            'Equipment',
            'Institutional & Demographics',
            'Personnel & Biosketches',
            'Compliance, Budgets & Plans',
            'Other Resources'
        ],
        required: true
    },
    description: { type: String },
    uploadedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP' }
},
{
    timestamps: true
});

module.exports = mongoose.model('File', FileSchema);