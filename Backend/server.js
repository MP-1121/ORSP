const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();
const morgan = require('morgan');
const winston = require('winston');
const fileRoutes = require('./routes/files');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const submissionRoutes = require('./routes/submission');
const orspSubmissionRoutes = require('./routes/orspSubmissions');

const app = express();


const nodemailer = require('nodemailer');   // Import nodemailer for sending emails
const crypto = require('crypto');           // For password reset tokens

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

transporter.verify((error, success) => {
    if (error) {
        console.error('Nodemailer SMTP Configuration Error:', error.message);
    } else {
        console.log('Nodemailer SMTP is ready to send emails');
    }
});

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
    // Officers who sign up on the website must be approved by another officer.
    // Existing officers have no status saved, so they count as approved.
    status: { type: String, enum: ['pending', 'approved', 'denied'], default: 'approved' },
    reviewedAt: { type: Date },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP' },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
},
{
    timestamps: true,
});

ORSPSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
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
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
},
{
    timestamps: true,
});

GrantWriterSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

const GrantWriter = mongoose.model('GrantWriter', GrantWriterSchema);

//authentication route for Grant Writers
const authenticateGrantWriter = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }
    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', async (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token' });
        }
        if (decoded.role !== 'GrantWriter') {
            return res.status(403).json({ error: 'Access denied. Not a Grant Writer' });
        }
        req.user = decoded;
        next();
    });
};

//authentication middleware for ORSP members
const authenticateORSP = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }

    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', async (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token' });
        }
        if (decoded.role !== 'ORSPMember') {
            return res.status(403).json({ error: 'Access denied. Not an ORSP member' });
        }
        req.user = decoded;
        next();
    });
};


//authentication middleware for any logged-in user (Grant Writer or ORSP)
const authenticateAnyUser = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }
    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired token' });
        }
        if (!['GrantWriter', 'ORSPMember'].includes(decoded.role)) {
            return res.status(403).json({ error: 'Access denied' });
        }
        req.user = decoded;
        next();
    });
};

//Routes for backend API to communicate with frontend

app.get('/api/GrantWriter', authenticateORSP, async (req, res, next) => {
    try {
        const GrantWriters = await GrantWriter.find().sort({ name: 1 }).select('-password');
        logger.info('Retrieved all Grant Writers information successfully');
        res.json(GrantWriters);
    } catch (error) {
        next(error);
    }
});

app.post('/api/GrantWriter/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        const writer = await GrantWriter.findOne({ email });
        if (!writer) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const isMatch = await bcrypt.compare(password, writer.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (writer.status === 'pending') {
            return res.status(403).json({ error: 'Your account is still pending approval' });
        }
        if (writer.status === 'denied') {
            return res.status(403).json({ error: 'Your account has been denied' });
        }
        const token = jwt.sign({ id: writer._id, role: 'GrantWriter' }, process.env.JWT_SECRET || 'default_secret', { expiresIn: '3h' });
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: writer._id,
                name: writer.name,
                email: writer.email,
                phone: writer.phone,
                organization: writer.organization,
                status: writer.status            }
        });
    } catch (error) {
        next(error);
    }
});

app.get('/api/auth/me', authenticateGrantWriter, async (req, res, next) => {
    try {
        const writer = await GrantWriter.findById(req.user.id).select('-password');
        if (!writer) {
            return res.status(404).json({ error: 'Grant Writer not found' });
        }
        if (writer.status !== 'approved') {
            return res.status(403).json({ error: 'Grant Writer not approved' });
        }
        res.json({user: writer});
    } catch (error) {
        next(error);
    }
});

//UPDATE GRANT WRITER STATUS
app.put('/api/GrantWriter/:id', authenticateGrantWriter, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        }

        if (req.user.id !== req.params.id) {
            return res.status(403).json({ error: 'Unauthorized to update this profile' });
        }

        const updates = { ...req.body };
        delete updates.status;
        delete updates.reviewedAt;
        delete updates.reviewedBy;
        delete updates.password;
        delete updates.resetPasswordToken;
        delete updates.resetPasswordExpires;

        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        ).select('-password');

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
app.delete('/api/GrantWriter/:id', authenticateORSP, async (req, res, next) => {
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
        const newGrantWriter = await GrantWriter.create({ ...req.body, status: 'pending', reviewedAt: null, reviewedBy: null });
        logger.info('Created new Grant Writer successfully');
        const writerObject = newGrantWriter.toObject();
        delete writerObject.password;
        res.status(201).json(writerObject);
    } catch (error) {
        next(error);
    }
});


app.patch('/api/GrantWriter/:id/status', authenticateORSP, async (req, res, next) => {
    try {
        const { status } = req.body;
        const reviewerId = req.user.id;
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({error: 'Invalid Grant Writer ID'});
        }
        if (!['approved', 'denied'].includes(status)) {
            return res.status(400).json({error: 'Invalid status. Must be either "approved" or "denied"'});
        }
        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            {status, reviewedBy: reviewerId, reviewedAt: new Date()},
            { new: true, runValidators: true }
        ).select('-password');
        if (!updatedGrantWriter) {
            return res.status(404).json({error: 'Grant Writer not found'});
        }
        logger.info(`Grant Writer status updated to ${status} by ORSP ID: ${reviewerId}`);

        let notificationSent = false;
        try {
            const approved = status === 'approved';

            await transporter.sendMail({
                from: process.env.SMTP_USER,
                to: updatedGrantWriter.email,

                subject: approved
                    ? 'Your Grant Writer Account Has Been Approved'
                    : 'Update on Your Grant Writer Account',

                text: approved
                    ? `Hello ${updatedGrantWriter.name}, Your Grant Writer account has been approved by the Office of Research and Sponsored Projects (ORSP). You can now log in to the platform. Thank you.`
                    : `Hello ${updatedGrantWriter.name}, Your Grant Writer account has not been approved by the Office of Research and Sponsored Projects (ORSP). Please contact the ORSP office if you have questions. Thank you.`
            });
            notificationSent = true;
            logger.info(`Status notification email sent to ${updatedGrantWriter.email}`);
        } catch (emailError) {
            logger.error(`Failed to send status notification email: ${emailError.message}`);
        }
        return res.json({message: `Grant Writer account ${status}`, grantWriter: updatedGrantWriter, notificationSent});
    } catch (error) {
        next(error);
    }
});

//LOGIN FOR ORSP
app.post('/api/ORSP/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        const ORSPMember = await ORSP.findOne({ email });
        if (!ORSPMember) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const isMatch = await bcrypt.compare(password, ORSPMember.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (ORSPMember.status === 'pending') {
            return res.status(403).json({ error: 'Your account is still pending approval' });
        }
        if (ORSPMember.status === 'denied') {
            return res.status(403).json({ error: 'Your account has been denied' });
        }
        const token = jwt.sign({ id: ORSPMember._id, role: 'ORSPMember', email: ORSPMember.email }, process.env.JWT_SECRET || 'default_secret', { expiresIn: '3h' });
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: ORSPMember._id,
                name: ORSPMember.name,
                email: ORSPMember.email,
                phone: ORSPMember.phone,
                role: 'ORSPMember'
            }
        });
    } catch (error) {
        next(error);
    }
});

//orsp access verification route

app.get('/api/auth/ORSP/me', authenticateORSP, async (req, res, next) => {
    try {
        const ORSPMember = await ORSP.findById(req.user.id).select('-password');
        if (!ORSPMember) {
            return res.status(404).json({ error: 'ORSP member not found' });
        }
        res.json({ user: ORSPMember });
    } catch (error) {
        next(error);
    }
});

app.get('/api/ORSP', authenticateORSP, async (req, res, next) => {
    try {
        const ORSPs = await ORSP.find().sort({ name: 1 }).select('-password');
        logger.info('Retrieved all ORSP Officers successfully');
        res.json(ORSPs);
    } catch (error) {
        next(error);
    }
});

//UPDATE ORSP STATUS
app.put('/api/ORSP/:id', authenticateORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid ORSP ID' });
        }
        
        if (req.user.id !== req.params.id) {
            return res.status(403).json({ error: 'Unauthorized to update this profile' });
        }

        const updates = { ...req.body };
        delete updates.password;
        delete updates.id;
        delete updates.status;
        delete updates.reviewedAt;
        delete updates.reviewedBy;
        delete updates.resetPasswordToken;
        delete updates.resetPasswordExpires;

        const updatedORSP = await ORSP.findByIdAndUpdate(
            req.params.id, 
            updates, 
            { new: true, runValidators: true }
        ).select('-password');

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
app.delete('/api/ORSP/:id', authenticateORSP, async (req, res, next) => {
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
        const data = { ...req.body };
        delete data.reviewedAt;
        delete data.reviewedBy;
        delete data.resetPasswordToken;
        delete data.resetPasswordExpires;

        // Who can create an approved officer account?
        // 1) The very first officer (so the system can be set up)
        // 2) An officer who is already logged in
        // Everyone else (sign-up on the website) starts as "pending"
        let createdByOfficer = false;
        const token = req.headers['authorization']?.split(' ')[1];
        if (token) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default_secret');
                createdByOfficer = decoded.role === 'ORSPMember';
            } catch (err) {
                createdByOfficer = false;
            }
        }
        const isFirstOfficer = (await ORSP.countDocuments()) === 0;
        data.status = (isFirstOfficer || createdByOfficer) ? 'approved' : 'pending';

        const newORSP = await ORSP.create(data);
        logger.info('Created new ORSP Officer successfully');
        const orspObject = newORSP.toObject();
        delete orspObject.password;
        res.status(201).json(orspObject);
    } catch (error) {
        next(error);
    }
});
//CHANGE PASSWORD (Grant Writer or ORSP) - the current password must be correct
function changePasswordRoute(Model) {
    return async (req, res, next) => {
        try {
            if (req.user.id !== req.params.id) {
                return res.status(403).json({ error: 'Unauthorized to change this password' });
            }
            const { currentPassword, newPassword } = req.body;
            if (!currentPassword || !newPassword) {
                return res.status(400).json({ error: 'Current and new password are required' });
            }
            if (newPassword.length < 6) {
                return res.status(400).json({ error: 'New password must be at least 6 characters' });
            }
            const account = await Model.findById(req.params.id);
            if (!account) {
                return res.status(404).json({ error: 'Account not found' });
            }
            const isMatch = await bcrypt.compare(currentPassword, account.password);
            if (!isMatch) {
                return res.status(401).json({ error: 'Current password is incorrect' });
            }
            account.password = newPassword; // hashed by the pre('save') hook
            await account.save();
            logger.info('Password changed successfully');
            res.json({ message: 'Password updated successfully' });
        } catch (error) {
            next(error);
        }
    };
}
app.put('/api/GrantWriter/:id/password', authenticateGrantWriter, changePasswordRoute(GrantWriter));
app.put('/api/ORSP/:id/password', authenticateORSP, changePasswordRoute(ORSP));

//APPROVE OR DENY AN ORSP OFFICER ACCOUNT
app.patch('/api/ORSP/:id/status', authenticateORSP, async (req, res, next) => {
    try {
        const { status } = req.body;
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid ORSP ID' });
        }
        if (!['approved', 'denied'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status. Must be either "approved" or "denied"' });
        }
        if (req.user.id === req.params.id) {
            return res.status(403).json({ error: 'You cannot review your own account' });
        }
        const officer = await ORSP.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy: req.user.id, reviewedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password');
        if (!officer) {
            return res.status(404).json({ error: 'ORSP member not found' });
        }
        logger.info(`ORSP Officer status updated to ${status} by ORSP ID: ${req.user.id}`);

        let notificationSent = false;
        try {
            await transporter.sendMail({
                from: process.env.SMTP_USER,
                to: officer.email,
                subject: status === 'approved'
                    ? 'Your ORSP Officer Account Has Been Approved'
                    : 'Update on Your ORSP Officer Account',
                text: status === 'approved'
                    ? `Hello ${officer.name}, your ORSP Officer account has been approved. You can now log in to the platform.`
                    : `Hello ${officer.name}, your ORSP Officer account was not approved. Please contact the ORSP office if you have questions.`
            });
            notificationSent = true;
        } catch (emailError) {
            logger.error(`Failed to send ORSP status email: ${emailError.message}`);
        }
        res.json({ message: `ORSP Officer account ${status}`, officer, notificationSent });
    } catch (error) {
        next(error);
    }
});

//FORGOT PASSWORD: email a reset link that works for 1 hour
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';

function accountModelForRole(role) {
    if (role === 'ORSP Officer') return ORSP;
    if (role === 'Grant Writer') return GrantWriter;
    return null;
}

app.post('/api/auth/forgot-password', async (req, res, next) => {
    try {
        const { email, role } = req.body;
        const Model = accountModelForRole(role);
        if (!email || !Model) {
            return res.status(400).json({ error: 'Email and role are required' });
        }

        // Same answer whether the email exists or not, so nobody can check who has an account
        const genericMessage = 'If that email has an account, a password reset link has been sent.';

        const account = await Model.findOne({ email: email.trim() });
        if (!account) {
            return res.json({ message: genericMessage });
        }

        const token = crypto.randomBytes(32).toString('hex');
        account.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
        account.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
        await account.save();

        const link = `${FRONTEND_URL}/reset-password.html?token=${token}&role=${encodeURIComponent(role)}`;

        try {
            await transporter.sendMail({
                from: process.env.SMTP_USER,
                to: account.email,
                subject: 'Reset Your ORSP Portal Password',
                text: `Hello ${account.name}, click this link to reset your password (it expires in 1 hour): ${link} If you did not ask for this, you can ignore this email.`
            });
            logger.info(`Password reset email sent to ${account.email}`);
        } catch (emailError) {
            logger.error(`Failed to send password reset email: ${emailError.message}`);
            // While testing on your own computer, print the link so you can still use it
            if (process.env.NODE_ENV !== 'production') {
                console.log(`Password reset link (email failed): ${link}`);
            }
        }

        res.json({ message: genericMessage });
    } catch (error) {
        next(error);
    }
});

//RESET PASSWORD: use the token from the email to set a new password
app.post('/api/auth/reset-password', async (req, res, next) => {
    try {
        const { token, role, newPassword } = req.body;
        const Model = accountModelForRole(role);
        if (!token || !Model || !newPassword) {
            return res.status(400).json({ error: 'Token, role and new password are required' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters' });
        }

        const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
        const account = await Model.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: new Date() }
        }).select('+resetPasswordToken +resetPasswordExpires');

        if (!account) {
            return res.status(400).json({ error: 'This reset link is invalid or has expired. Please ask for a new one.' });
        }

        account.password = newPassword; // hashed by the pre('save') hook
        account.resetPasswordToken = undefined;
        account.resetPasswordExpires = undefined;
        await account.save();

        logger.info('Password reset successfully');
        res.json({ message: 'Your password has been reset. You can now log in.' });
    } catch (error) {
        next(error);
    }
});

// Template preview (highlighted edits) - separate from the submission system
const previewRoutes = require('./routes/preview')({ authenticateAnyUser });
app.use('/api/documents', previewRoutes);

// Andy's document + submission system
const documentRoutes = require('./routes/documents')({
    authenticateGrantWriter,
    authenticateORSP,
    authenticateAnyUser
});
app.use('/api/documents', documentRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/submissions', authenticateGrantWriter, submissionRoutes);
   app.use('/api/orsp/submissions', authenticateORSP, orspSubmissionRoutes);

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
