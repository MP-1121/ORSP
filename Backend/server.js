const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config();
const morgan = require('morgan');
const winston = require('winston');
const fileRoutes = require('./routes/files');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const submissionRoutes = require('./routes/submission');
const orspSubmissionRoutes = require('./routes/orspSubmissions');

const app = express();

const nodemailer = require('nodemailer');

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
    .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/GrantWriterDB')
    .then(() => { console.log('Connected to MongoDB'); })
    .catch((err) => { console.error('Error connecting to MongoDB:', err); });

// WINSTON LOGGER SETUP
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

app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));

// CUSTOM API LOGGER MIDDLEWARE (redacts password fields from logs)
const apiLogger = (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        const safeBody = req.method !== 'GET' && req.body ? { ...req.body } : undefined;
        if (safeBody) {
            if (safeBody.password) safeBody.password = '[REDACTED]';
            if (safeBody.currentPassword) safeBody.currentPassword = '[REDACTED]';
            if (safeBody.newPassword) safeBody.newPassword = '[REDACTED]';
        }
        logger.info({
            method: req.method,
            path: req.path,
            status: res.statusCode,
            duration: `${duration}ms`,
            params: req.params,
            query: req.query,
            body: safeBody
        });
    });
    next();
};

app.use(apiLogger);

// SCHEMAS FOR ORSP AND GRANTWRITER
const ORSPSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    id: { type: String, required: true, unique: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
}, { timestamps: true });

ORSPSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

const ORSP = mongoose.model('ORSP', ORSPSchema);



const GrantWriterSchema = new mongoose.Schema({

    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    organization: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'approved', 'denied'], default: 'pending' },
    reviewedAt: { type: Date },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP' },
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
}, { timestamps: true });

GrantWriterSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

const GrantWriter = mongoose.model('GrantWriter', GrantWriterSchema);

// AUTHENTICATION MIDDLEWARES
const authenticateGrantWriter = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }
    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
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
    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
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

// GRANT WRITER ROUTES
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
        const writer = await GrantWriter.findOne({ email: email.trim().toLowerCase() });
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
        const token = jwt.sign(
            { id: writer._id, role: 'GrantWriter' },
            process.env.JWT_SECRET || 'default_secret',
            { expiresIn: '3h' }
        );
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: writer._id,
                name: writer.name,
                email: writer.email,
                phone: writer.phone,
                organization: writer.organization,
                status: writer.status,
                role: 'GrantWriter'
            }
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
        res.json({ user: writer });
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

app.post('/api/GrantWriter', async (req, res, next) => {
    try {
        const newGrantWriter = await GrantWriter.create({
            ...req.body,
            status: 'pending',
            reviewedAt: null,
            reviewedBy: null
        });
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
            return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        }
        if (!['approved', 'denied'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status. Must be either "approved" or "denied"' });
        }
        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy: reviewerId, reviewedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password');

        if (!updatedGrantWriter) {
            return res.status(404).json({ error: 'Grant Writer not found' });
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
        return res.json({ message: `Grant Writer account ${status}`, grantWriter: updatedGrantWriter, notificationSent });
    } catch (error) {
        next(error);
    }
});

// ORSP OFFICER ROUTES
app.post('/api/ORSP/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        const ORSPMember = await ORSP.findOne({ email: email.trim().toLowerCase() });
        if (!ORSPMember) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const isMatch = await bcrypt.compare(password, ORSPMember.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const token = jwt.sign(
            { id: ORSPMember._id, role: 'ORSPMember', email: ORSPMember.email },
            process.env.JWT_SECRET || 'default_secret',
            { expiresIn: '3h' }
        );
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

app.post('/api/ORSP', async (req, res, next) => {
    try {
        const newORSP = await ORSP.create(req.body);
        logger.info('Created new ORSP Officer successfully');
        const orspObject = newORSP.toObject();
        delete orspObject.password;
        res.status(201).json(orspObject);
    } catch (error) {
        next(error);
    }
});

// ==========================================
// PASSWORD RESET, CHANGE PASSWORD & LOGOUT
// ==========================================

async function findAccountByEmail(email) {
    const normalizedEmail = email.trim().toLowerCase();
    let user = await GrantWriter.findOne({ email: normalizedEmail });
    if (user) return { user, role: 'GrantWriter' };

    user = await ORSP.findOne({ email: normalizedEmail });
    if (user) return { user, role: 'ORSPMember' };

    return null;
}

// 1. FORGOT PASSWORD (POST /api/auth/forgot-password)
app.post('/api/auth/forgot-password', async (req, res, next) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const account = await findAccountByEmail(email);
        if (!account) {
            return res.json({
                message: 'If an account with that email exists, a password reset link has been sent.'
            });
        }

        const { user } = account;
        const rawToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

        user.resetPasswordToken = hashedToken;
        user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await user.save();

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
        const resetLink = `${frontendUrl}/reset-password?token=${rawToken}`;

        await transporter.sendMail({
            from: process.env.SMTP_USER,
            to: user.email,
            subject: 'ORSP Portal - Password Reset Request',
            text: `Hello ${user.name},\n\nYou requested a password reset for your TAMIU ORSP Portal account.\nClick the link below to set a new password (valid for 1 hour):\n\n${resetLink}\n\nIf you did not request this, please ignore this email.`
        });

        logger.info(`Password reset email sent to ${user.email}`);
        return res.json({
            message: 'If an account with that email exists, a password reset link has been sent.'
        });
    } catch (error) {
        next(error);
    }
});

// 2. RESET PASSWORD (POST /api/auth/reset-password/:token)
app.post('/api/auth/reset-password/:token', async (req, res, next) => {
    try {
        const { password } = req.body;
        if (!password || password.length < 8) {
            return res.status(400).json({ error: 'New password must be at least 8 characters long' });
        }

        const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');
        const query = {
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: new Date() }
        };

        const user = (await GrantWriter.findOne(query)) || (await ORSP.findOne(query));
        if (!user) {
            return res.status(400).json({ error: 'Password reset token is invalid or has expired' });
        }

        user.password = password;
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        await user.save();

        logger.info(`Password reset completed for ${user.email}`);
        return res.json({ message: 'Password has been reset successfully. You may now log in.' });
    } catch (error) {
        next(error);
    }
});

// 3. CHANGE PASSWORD (PATCH /api/auth/change-password)
app.patch('/api/auth/change-password', authenticateAnyUser, async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required' });
        }
        if (newPassword.length < 8) {
            return res.status(400).json({ error: 'New password must be at least 8 characters long' });
        }

        const Model = req.user.role === 'GrantWriter' ? GrantWriter : ORSP;
        const user = await Model.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }

        user.password = newPassword;
        await user.save();

        logger.info(`Password changed for ${user.email} (${req.user.role})`);
        return res.json({ message: 'Password updated successfully.' });
    } catch (error) {
        next(error);
    }
});

// 4. LOGOUT (POST /api/auth/logout)
app.post('/api/auth/logout', authenticateAnyUser, (req, res) => {
    logger.info(`User logged out: ${req.user.id} (${req.user.role})`);
    return res.status(200).json({
        message: 'Logged out successfully. Please remove the token from client storage.'
    });
});

// FEATURE ROUTERS
const documentRoutes = require('./routes/documents')({
    authenticateGrantWriter,
    authenticateORSP,
    authenticateAnyUser
});
app.use('/api/documents', documentRoutes);
// any logged-in user can list/download; files.js limits upload/edit/delete to ORSP
app.use('/api/files', authenticateAnyUser, fileRoutes);
app.use('/api/submissions', authenticateGrantWriter, submissionRoutes);
app.use('/api/orsp/submissions', authenticateORSP, orspSubmissionRoutes);

// ERROR HANDLING MIDDLEWARE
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
    if (err.name === 'ValidationError' || err.code === 11000) {
        return res.status(400).json({ error: err.message });
    }

    res.status(500).json({ error: 'Internal Server Error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
