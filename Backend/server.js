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
.connect(
    process.env.MONGODB_URI || 'mongodb://localhost:27017/ORSP',
    {
        useNewUrlParser: true,
        useUnifiedTopology: true,
    }
)
.then(() => {console.log('Connected to MongoDB');})
.catch((err) => {console.error('Error connecting to MongoDB:', err);});

//WINSTON LOGGER SETUP
const logger = winston.createLogger({
    Level: 'info',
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

const ORSPSchema = new mongoose.Schema({
    
})
