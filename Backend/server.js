const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();
const morgan = require('morgan');
const winston = require('winston');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

mongoose
.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/GrantWriterDB', )
.then(() => {console.log('Connected to MongoDB');})
.catch((err) => {console.error('Error connecting to MongoDB:', err);});

//WINSTON LOGGER SETUP
const logger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    ),
    transports: [
        new winston.transports.File({ filename: 'error.log', level: 'error' }),
        new winston.transports.File({ filename: 'combined.log' }),
        new winston.transports.Console({
            format: winston.format.combine( 
            winston.format.simple(),
            winston.format.colorize()
        )
    })
]

});


app.use(
    morgan(":method :url :status :res[content-length] - :response-time ms")
);

//CUSTOM API LOGGER MIDDLEWARE
const apiLogger = (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.info({
            method: req.method,
            path: req.path,
            status: res.statusCode,
            duration: `${duration}ms`,
            params: req.params,
            query: req.query,
            body: req.method !== 'GET' ? req.body : undefined
        });
    });
    next();
};

app.use(apiLogger);




//schemas for ORSP and GrantWriter(schema is a blueprint for the data structure in MongoDB)
const ORSPSchema = new mongoose.Schema({

    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    id: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
},
{
    timestamps: true,
});

const ORSP = mongoose.model('ORSP', ORSPSchema);



const GrantWriterSchema = new mongoose.Schema({

    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    organization: { type: String, required: true, unique: true },
    status: { type : String, enum: ['pending', 'approved', 'denied'], default: 'pending' },
    reviewedAt: { type: Date},
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP' },
},
{
    timestamps: true,
});

const GrantWriter = mongoose.model('GrantWriter', GrantWriterSchema);

//Routes for backend API to communicate with frontend

app.get('/api/GrantWriter', async (req, res, next) => {
    try {
        const GrantWriters = await GrantWriter.find().sort({ name: 1 });
        logger.info('Retrieved all Grant Writers information successfully');
        res.json(GrantWriters);
    } catch (error) {
        next(error);
    }
});

//UPDATE GRANT WRITER STATUS
app.put('/api/GrantWriter/:id', async (req, res, next) => {
    try {
       if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        }

        const updates = { ...req.body };
        delete updates.status;
        delete updates.reviewedAt;
        delete updates.reviewedBy;

        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        );

        if (!updatedGrantWriter) {
            return res.status(404).json({ error: 'Grant Writer not found' });
        }

        logger.info('Updated Grant Writer profile successfully');
        res.json(updatedGrantWriter);
    } catch (error) {
        next(error);
    }
});

//DELETE A GRANT WRITER BY ID
app.delete('/api/GrantWriter/:id', async (req, res, next) => {
    try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        }

        const deletedWriter = await GrantWriter.findByIdAndDelete(req.params.id);
        if (!deletedWriter) {
            return res.status(404).json({ error: 'Grant Writer not found' });
        }

        logger.info('Deleted Grant Writer successfully');
        res.json({ message: 'Grant Writer deleted successfully' });
    } catch (error) {
        next(error);
    }
});

//CREATE A NEW GRANT WRITER
app.post('/api/GrantWriter', async (req, res, next) => {
    try {
        const newGrantWriter = await GrantWriter.create(req.body);
        logger.info('Created new Grant Writer successfully');
        res.status(201).json(newGrantWriter);
    } catch (error) {
        next(error);
    }
});

app.patch('/api/GrantWriter/:id/status', async (req, res, next) => {
    try {
        const { status, reviewedBy } = req.body;
        if(!mongoose.Types.ObjectId.isValid(req.params.id)){
            return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        }
        if(!['approved', 'denied'].includes(status)){
            return res.status(400).json({ error: 'Invalid status. Must be either "approved" or "denied"' });
        }
        if(reviewedBy && !mongoose.Types.ObjectId.isValid(reviewedBy)){
            return res.status(400).json({ error: 'Invalid ORSP ID' });
        }
        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy, reviewedAt: new Date() },
            { new: true, runValidators: true }
        );
        if(!updatedGrantWriter){
            return res.status(404).json({ error: 'Grant Writer not found' });
        }
        logger.info(`Grant Writer status updated to ${status} by ORSP ID: ${reviewedBy}`);
        res.json(updatedGrantWriter);
    } catch (error) {
        next(error);
    }
});

app.get('/api/ORSP', async (req, res, next) => {
    try {
        const ORSPs = await ORSP.find().sort({ name: 1 });
        logger.info('Retrieved all ORSP Officers successfully');
        res.json(ORSPs);
    } catch (error) {
        next(error);
    }
});

//UPDATE ORSP STATUS
app.put('/api/ORSP/:id', async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid ORSP ID' });
        }

        const updatedORSP = await ORSP.findByIdAndUpdate(
            req.params.id, 
            req.body, 
            { new: true, runValidators: true }
        );

        if (!updatedORSP) {
            return res.status(404).json({ error: 'ORSP member not found' });
        }

        logger.info('Updated ORSP Officer status successfully');
        res.json(updatedORSP);
    } catch (error) {
        next(error);
    }  
});

//DELETE ORSP BY ID
app.delete('/api/ORSP/:id', async (req, res, next) => {
    try {
       if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid ORSP ID' });
        }

        const deletedORSP = await ORSP.findByIdAndDelete(req.params.id);
        if (!deletedORSP) {
            return res.status(404).json({ error: 'ORSP member not found' });
        }

        logger.info('Deleted ORSP member successfully');
        res.json({ message: 'ORSP member deleted successfully' });
    } catch (error) {
        next(error);
    }
});

//CREATE AN ORSP
app.post('/api/ORSP', async (req, res, next) => {
    try {
        const newORSP = await ORSP.create(req.body);
        logger.info('Created new ORSP Officer successfully');
        res.status(201).json(newORSP);
    } catch (error) {
        next(error);
    }
});

//ERROR HANDLING MIDDLEWARE
app.use((err, req, res, next) => {
    logger.error({
        message: err.message,
        stack: err.stack,
        method: req.method,
        path: req.path,
        params: req.params,
        query: req.query,
        body: req.method !== 'GET' ? req.body : undefined
    });
    if (err.name === 'ValidationError'|| err.code === 11000) {
        return res.status(400).json({ error: err.message });
    }

    res.status(500).json({ error: 'Internal Server Error' });
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));