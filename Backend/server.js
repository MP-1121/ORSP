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
},
{
    timestamps: true,
});

const ORSP = mongoose.model('ORSP', ORSPSchema);



const GrantWriterSchema = new mongoose.Schema({

    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    organization: { type: String, required: true, unique: true },
    status: { type : String, enum: ['pending', 'approved', 'denied'], default: 'pending' },
},
{
    reviewedAt: Date,
    reviewedBy: mongoose.Schema.Types.ObjectId
})

const GrantWriter = mongoose.model('GrantWriter', GrantWriterSchema);

//Routes for backend API to communicate with frontend

app.get('/api/GrantWriter', async (req, res) => {
    try {
        const GrantWriters = await GrantWriter.find().sort({ name: 1 });
        logger.info('Retrieved all Grant Writers information successfully');
        res.json(GrantWriters);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//UPDATE GRANT WRITER STATUS
app.put('/api/GrantWriter/:id', async (req, res) => {
    try {
        const uptatedGrantWriter = await GrantWriter.findByIdAndUpdate(req.params.id, req.body, { new: true });
        logger.info('Updated Grant Writer status successfully');
        res.json(uptatedGrantWriter);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//DELETE A GRANT WRITER BY ID
app.delete('/api/GrantWriter/:id', async (req, res) => {
    try {
        await GrantWriter.findByIdAndDelete(req.params.id);
        logger.info('Deleted Grant Writer successfully');
        res.json({ message: 'Grant Writer deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//CREATE A NEW GRANT WRITER
app.post('/api/GrantWriter', async (req, res) => {
    try {
        const newGrantWriter = await GrantWriter.create(req.body);
        logger.info('Created new Grant Writer successfully');
        res.status(201).json(newGrantWriter);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

app.get('/api/ORSP', async (req, res) => {
    try {
        const ORSPs = await ORSP.find().sort({ name: 1 });
        logger.info('Retrieved all ORSP Officers successfully');
        res.json(ORSPs);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//UPDATE ORSP STATUS
app.put('/api/ORSP/:id', async (req, res) => {
    try {
        const uptatedORSP = await ORSP.findByIdAndUpdate(req.params.id, req.body, { new: true });
        logger.info('Updated ORSP Officer status successfully');
        res.json(uptatedORSP);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//DELETE ORSP BY ID
app.delete('/api/ORSP/:id', async (req, res) => {
    try {
        await ORSP.findByIdAndDelete(req.params.id);
        logger.info('Deleted ORSP successfully');
        res.json({ message: 'ORSP Officer deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

//CREATE AN ORSP
app.post('/api/ORSP', async (req, res) => {
    try {
        const newORSP = await ORSP.create(req.body);
        logger.info('Created new ORSP Officer successfully');
        res.status(201).json(newORSP);
    } catch (error) {
        res.status(400).json({ error: error.message });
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

    res.status(500).json({ error: 'Internal Server Error' });
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
