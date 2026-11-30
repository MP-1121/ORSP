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
const { buildOrspEmail } = require('./utils/mailer');
const app = express();
const nodemailer = require('nodemailer');

const MIN_PASSWORD_LENGTH = 6;
const PASSWORD_LENGTH_ERROR = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;

function isValidPassword(password) {
    return typeof password === 'string' && password.length >= MIN_PASSWORD_LENGTH;
}

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

transporter.verify((error) => {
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

const logger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    transports: [
        new winston.transports.File({ filename: 'error.log', level: 'error' }),
        new winston.transports.File({ filename: 'combined.log' }),
        new winston.transports.Console({
            format: winston.format.combine(winston.format.simple(), winston.format.colorize())
        })
    ]
});

app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));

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

// ==========================================
// SCHEMAS FOR ORSP AND GRANTWRITER
// ==========================================
const ORSPSchema = new mongoose.Schema({
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    name: { type: String, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'denied'], default: 'pending' },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP', default: null },
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
}, { timestamps: true });

ORSPSchema.pre('validate', function () {
    if (this.firstName || this.lastName) {
        this.name = `${this.firstName || ''} ${this.lastName || ''}`.trim();
    }
});

ORSPSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

const ORSP = mongoose.model('ORSP', ORSPSchema);

const GrantWriterSchema = new mongoose.Schema({
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    name: { type: String, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    department: { type: String, required: true, trim: true },
    college: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'denied'], default: 'pending' },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ORSP', default: null },
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
}, { timestamps: true });

GrantWriterSchema.pre('validate', function () {
    if (this.firstName || this.lastName) {
        this.name = `${this.firstName || ''} ${this.lastName || ''}`.trim();
    }
});

GrantWriterSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

const GrantWriter = mongoose.model('GrantWriter', GrantWriterSchema);

// ==========================================
// AUTHENTICATION MIDDLEWARES
// ==========================================
const authenticateGrantWriter = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        if (decoded.role !== 'GrantWriter') return res.status(403).json({ error: 'Access denied. Not a Grant Writer' });
        req.user = decoded;
        next();
    });
};

const authenticateORSP = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        if (decoded.role !== 'ORSPMember') return res.status(403).json({ error: 'Access denied. Not an ORSP member' });
        req.user = decoded;
        next();
    });
};

const authenticateAnyUser = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    jwt.verify(token, process.env.JWT_SECRET || 'default_secret', (err, decoded) => {
        if (err) return res.status(403).json({ error: 'Invalid or expired token' });
        if (!['GrantWriter', 'ORSPMember'].includes(decoded.role)) return res.status(403).json({ error: 'Access denied' });
        req.user = decoded;
        next();
    });
};

// ==========================================
// GRANT WRITER ROUTES
// ==========================================
app.get('/api/GrantWriter', authenticateORSP, async (req, res, next) => {
    try {
        const GrantWriters = await GrantWriter.find().sort({ lastName: 1, firstName: 1 }).select('-password');
        res.json(GrantWriters);
    } catch (error) {
        next(error);
    }
});

app.post('/api/GrantWriter/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

        const writer = await GrantWriter.findOne({ email: email.trim().toLowerCase() });
        if (!writer || !(await bcrypt.compare(password, writer.password))) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (writer.status === 'pending') return res.status(403).json({ error: 'Your account is still pending approval' });
        if (writer.status === 'denied') return res.status(403).json({ error: 'Your account has been denied' });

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
                firstName: writer.firstName,
                lastName: writer.lastName,
                name: writer.name || `${writer.firstName} ${writer.lastName}`.trim(),
                email: writer.email,
                phone: writer.phone,
                department: writer.department,
                college: writer.college,
                status: writer.status
            }
        });
    } catch (error) {
        next(error);
    }
});

app.get('/api/auth/me', authenticateGrantWriter, async (req, res, next) => {
    try {
        const writer = await GrantWriter.findById(req.user.id).select('-password');
        if (!writer) return res.status(404).json({ error: 'Grant Writer not found' });
        if (writer.status !== 'approved') return res.status(403).json({ error: 'Grant Writer not approved' });
        res.json({ user: writer });
    } catch (error) {
        next(error);
    }
});

app.put('/api/GrantWriter/:id', authenticateGrantWriter, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        if (req.user.id !== req.params.id) return res.status(403).json({ error: 'Unauthorized to update this profile' });

        const updates = { ...req.body };
        delete updates.status;
        delete updates.reviewedAt;
        delete updates.reviewedBy;
        delete updates.password;
        if (updates.firstName || updates.lastName) {
            updates.name = `${updates.firstName || ''} ${updates.lastName || ''}`.trim();
        }

        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        ).select('-password');

        if (!updatedGrantWriter) return res.status(404).json({ error: 'Grant Writer not found' });
        res.json(updatedGrantWriter);
    } catch (error) {
        next(error);
    }
});

app.put('/api/GrantWriter/:id/password', authenticateGrantWriter, async (req, res, next) => {
    try {
        if (req.user.id !== req.params.id) return res.status(403).json({ error: 'Unauthorized to change this password' });
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Current password and new password are required' });
        if (!isValidPassword(newPassword)) return res.status(400).json({ error: PASSWORD_LENGTH_ERROR });

        const writer = await GrantWriter.findById(req.params.id);
        if (!writer) return res.status(404).json({ error: 'Grant Writer not found' });
        if (!(await bcrypt.compare(currentPassword, writer.password))) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }
        writer.password = newPassword;
        await writer.save();
        res.json({ message: 'Password updated successfully.' });
    } catch (error) {
        next(error);
    }
});

app.delete('/api/GrantWriter/:id', authenticateORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        const deletedWriter = await GrantWriter.findByIdAndDelete(req.params.id);
        if (!deletedWriter) return res.status(404).json({ error: 'Grant Writer not found' });
        res.json({ message: 'Grant Writer deleted successfully' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/GrantWriter', async (req, res, next) => {
    try {
        const { firstName, lastName, email, phone, password, department, college } = req.body;
        if (!isValidPassword(password)) {
            return res.status(400).json({ error: PASSWORD_LENGTH_ERROR });
        }

        const newGrantWriter = await GrantWriter.create({
            firstName,
            lastName,
            name: `${firstName || ''} ${lastName || ''}`.trim(),
            email,
            phone,
            password,
            department,
            college,
            status: 'pending',
            reviewedAt: null,
            reviewedBy: null
        });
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
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid Grant Writer ID' });
        if (!['approved', 'denied'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

        const updatedGrantWriter = await GrantWriter.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy: reviewerId, reviewedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password');

        if (!updatedGrantWriter) return res.status(404).json({ error: 'Grant Writer not found' });

        let notificationSent = false;
        try {
            const approved = status === 'approved';
            const mailContent = buildOrspEmail({
                recipientName: updatedGrantWriter.name,
                title: approved ? 'Grant Writer Account Approved' : 'Grant Writer Account Status Update',
                badgeText: approved ? 'Account Approved' : 'Account Denied',
                badgeColor: approved ? '#15803d' : '#b91c1c',
                intro: approved
                    ? 'Your Grant Writer account request has been reviewed and approved by the Office of Research and Sponsored Projects (ORSP). You now have full access to prepare, preview, and submit grant boilerplate templates.'
                    : 'Your Grant Writer account request was not approved at this time. Please contact the Office of Research and Sponsored Projects directly if you believe this was made in error or need additional information.',
                details: [
                    { label: 'Account Role', value: 'Grant Writer' },
                    { label: 'Email', value: updatedGrantWriter.email },
                    { label: 'Department', value: updatedGrantWriter.department }
                ],
                ctaText: approved ? 'Sign In to Portal' : 'Visit ORSP Portal'
            });

            await transporter.sendMail({
                to: updatedGrantWriter.email,
                subject: approved
                    ? '[TAMIU ORSP] Grant Writer Account Approved'
                    : '[TAMIU ORSP] Grant Writer Account Status Update',
                ...mailContent
            });
            notificationSent = true;
        } catch (emailError) {
            logger.error(`Failed to send status notification email: ${emailError.message}`);
        }
        return res.json({ message: `Grant Writer account ${status}`, grantWriter: updatedGrantWriter, notificationSent });
    } catch (error) {
        next(error);
    }
});

// ==========================================
// ORSP OFFICER ROUTES
// ==========================================
app.post('/api/ORSP/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

        const ORSPMember = await ORSP.findOne({ email: email.trim().toLowerCase() });
        if (!ORSPMember || !(await bcrypt.compare(password, ORSPMember.password))) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (ORSPMember.status === 'pending') return res.status(403).json({ error: 'Your ORSP account is still pending approval' });
        if (ORSPMember.status === 'denied') return res.status(403).json({ error: 'Your ORSP account has been denied' });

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
                firstName: ORSPMember.firstName,
                lastName: ORSPMember.lastName,
                name: ORSPMember.name || `${ORSPMember.firstName} ${ORSPMember.lastName}`.trim(),
                email: ORSPMember.email,
                phone: ORSPMember.phone,
                role: 'ORSPMember',
                status: ORSPMember.status
            }
        });
    } catch (error) {
        next(error);
    }
});


// LOGIN FOR EITHER ROLE: the user only types email + password,
// and the server finds out whether they are a Grant Writer or an ORSP Officer
app.post('/api/auth/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

        const normalizedEmail = email.trim().toLowerCase();
        let account = null;
        let role = null;

        // 1. Is it a Grant Writer with this password?
        const writer = await GrantWriter.findOne({ email: normalizedEmail });
        if (writer && await bcrypt.compare(password, writer.password)) {
            account = writer;
            role = 'GrantWriter';
        } else {
            // 2. Otherwise, is it an ORSP Officer with this password?
            const officer = await ORSP.findOne({ email: normalizedEmail });
            if (officer && await bcrypt.compare(password, officer.password)) {
                account = officer;
                role = 'ORSPMember';
            }
        }

        if (!account) return res.status(401).json({ error: 'Invalid email or password' });
        if (account.status === 'pending') return res.status(403).json({ error: 'Your account is still pending approval' });
        if (account.status === 'denied') return res.status(403).json({ error: 'Your account has been denied' });

        const token = jwt.sign(
            { id: account._id, role, email: account.email },
            process.env.JWT_SECRET || 'default_secret',
            { expiresIn: '3h' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: account._id,
                firstName: account.firstName,
                lastName: account.lastName,
                name: account.name || `${account.firstName} ${account.lastName}`.trim(),
                email: account.email,
                phone: account.phone,
                department: account.department,
                college: account.college,
                role,
                status: account.status
            }
        });
    } catch (error) {
        next(error);
    }
});


app.get('/api/auth/ORSP/me', authenticateORSP, async (req, res, next) => {
    try {
        const ORSPMember = await ORSP.findById(req.user.id).select('-password');
        if (!ORSPMember) return res.status(404).json({ error: 'ORSP member not found' });
        res.json({ user: ORSPMember });
    } catch (error) {
        next(error);
    }
});

app.get('/api/ORSP', authenticateORSP, async (req, res, next) => {
    try {
        const ORSPs = await ORSP.find().sort({ lastName: 1, firstName: 1 }).select('-password');
        res.json(ORSPs);
    } catch (error) {
        next(error);
    }
});

app.put('/api/ORSP/:id', authenticateORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ORSP ID' });
        if (req.user.id !== req.params.id) return res.status(403).json({ error: 'Unauthorized to update this profile' });

        const updates = { ...req.body };
        delete updates.password;
        delete updates.status;
        delete updates.reviewedAt;
        delete updates.reviewedBy;
        if (updates.firstName || updates.lastName) {
            updates.name = `${updates.firstName || ''} ${updates.lastName || ''}`.trim();
        }

        const updatedORSP = await ORSP.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        ).select('-password');

        if (!updatedORSP) return res.status(404).json({ error: 'ORSP member not found' });
        res.json(updatedORSP);
    } catch (error) {
        next(error);
    }
});

app.put('/api/ORSP/:id/password', authenticateORSP, async (req, res, next) => {
    try {
        if (req.user.id !== req.params.id) return res.status(403).json({ error: 'Unauthorized to change this password' });
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Current password and new password are required' });
        if (!isValidPassword(newPassword)) return res.status(400).json({ error: PASSWORD_LENGTH_ERROR });

        const member = await ORSP.findById(req.params.id);
        if (!member) return res.status(404).json({ error: 'ORSP member not found' });
        if (!(await bcrypt.compare(currentPassword, member.password))) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }
        member.password = newPassword;
        await member.save();
        res.json({ message: 'Password updated successfully.' });
    } catch (error) {
        next(error);
    }
});

app.delete('/api/ORSP/:id', authenticateORSP, async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ORSP ID' });
        const deletedORSP = await ORSP.findByIdAndDelete(req.params.id);
        if (!deletedORSP) return res.status(404).json({ error: 'ORSP member not found' });
        res.json({ message: 'ORSP member deleted successfully' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/ORSP', async (req, res, next) => {
    try {
        const { firstName, lastName, email, phone, password } = req.body;
        if (!isValidPassword(password)) {
            return res.status(400).json({ error: PASSWORD_LENGTH_ERROR });
        }

        const existingCount = await ORSP.countDocuments();
        const initialStatus = existingCount === 0 ? 'approved' : 'pending';

        const newORSP = await ORSP.create({
            firstName,
            lastName,
            name: `${firstName || ''} ${lastName || ''}`.trim(),
            email,
            phone,
            password,
            status: initialStatus,
            reviewedAt: existingCount === 0 ? new Date() : null,
            reviewedBy: null
        });
        const orspObject = newORSP.toObject();
        delete orspObject.password;
        res.status(201).json(orspObject);
    } catch (error) {
        next(error);
    }
});

app.patch('/api/ORSP/:id/status', authenticateORSP, async (req, res, next) => {
    try {
        const { status } = req.body;
        const reviewerId = req.user.id;
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ORSP ID' });
        if (!['approved', 'denied'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

        const updatedORSP = await ORSP.findByIdAndUpdate(
            req.params.id,
            { status, reviewedBy: reviewerId, reviewedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password');

        if (!updatedORSP) return res.status(404).json({ error: 'ORSP member not found' });

        let notificationSent = false;
        try {
            const approved = status === 'approved';
            const mailContent = buildOrspEmail({
                recipientName: updatedORSP.name,
                title: approved ? 'ORSP Officer Account Approved' : 'ORSP Officer Account Status Update',
                badgeText: approved ? 'Account Approved' : 'Account Denied',
                badgeColor: approved ? '#15803d' : '#b91c1c',
                intro: approved
                    ? 'Your ORSP Officer account has been approved. You may now sign in to manage institutional boilerplate templates, review Grant Writer submissions, and approve user accounts.'
                    : 'Your ORSP Officer account request was not approved. Please contact the ORSP office directly if you have questions regarding access.',
                details: [
                    { label: 'Account Role', value: 'ORSP Officer' },
                    { label: 'Email', value: updatedORSP.email }
                ],
                ctaText: approved ? 'Sign In to ORSP Dashboard' : 'Visit ORSP Portal'
            });

            await transporter.sendMail({
                to: updatedORSP.email,
                subject: approved
                    ? '[TAMIU ORSP] ORSP Officer Account Approved'
                    : '[TAMIU ORSP] ORSP Officer Account Status Update',
                ...mailContent
            });
            notificationSent = true;
        } catch (emailError) {
            logger.error(`Failed to send ORSP status notification email: ${emailError.message}`);
        }
        return res.json({ message: `ORSP Officer account ${status}`, orsp: updatedORSP, notificationSent });
    } catch (error) {
        next(error);
    }
});

// ==========================================
// PASSWORD RESET & LOGOUT
// ==========================================
async function findAccountByRoleAndEmail(email, role) {
    const normalizedEmail = email.trim().toLowerCase();
    if (role === 'ORSP Officer') {
        const user = await ORSP.findOne({ email: normalizedEmail });
        return user ? { user, roleLabel: 'ORSP Officer' } : null;
    }
    if (role === 'Grant Writer') {
        const user = await GrantWriter.findOne({ email: normalizedEmail });
        return user ? { user, roleLabel: 'Grant Writer' } : null;
    }
    let user = await ORSP.findOne({ email: normalizedEmail });
    if (user) return { user, roleLabel: 'ORSP Officer' };
    user = await GrantWriter.findOne({ email: normalizedEmail });
    if (user) return { user, roleLabel: 'Grant Writer' };
    return null;
}

app.post('/api/auth/forgot-password', async (req, res, next) => {
    try {
        const { email, role } = req.body;
        if (!email) return res.status(400).json({ error: 'Email is required' });

        const account = await findAccountByRoleAndEmail(email, role);
        if (!account) {
            return res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
        }

        const { user, roleLabel } = account;
        const rawToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

       const Model = roleLabel === 'ORSP Officer' ? ORSP : GrantWriter;
        await Model.findByIdAndUpdate(user._id, {
            resetPasswordToken: hashedToken,
            resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000)
        });

        const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
        const resetLink = `${frontendUrl}/reset-password.html?token=${rawToken}&role=${encodeURIComponent(roleLabel)}`;

        const mailContent = buildOrspEmail({
            recipientName: user.name,
            title: 'Password Reset Request',
            badgeText: 'Security Notice',
            badgeColor: '#1d4ed8',
            intro: 'We received a request to reset the password associated with your TAMIU ORSP Portal account. Use the button below to set a new password. This link will expire in 1 hour.',
            details: [
                { label: 'Account Role', value: roleLabel },
                { label: 'Email', value: user.email },
                { label: 'Link Expiration', value: '60 minutes' }
            ],
            ctaText: 'Reset Password',
            ctaUrl: resetLink
        });

        await transporter.sendMail({
            to: user.email,
            subject: '[TAMIU ORSP] Password Reset Request',
            ...mailContent
        });

        return res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/reset-password', async (req, res, next) => {
    try {
        const { token, role, newPassword } = req.body;
        if (!token || !newPassword) return res.status(400).json({ error: 'Reset token and new password are required' });
        if (!isValidPassword(newPassword)) return res.status(400).json({ error: PASSWORD_LENGTH_ERROR });

        const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
        const query = { resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: new Date() } };

        let user = null;
        if (role === 'ORSP Officer') user = await ORSP.findOne(query);
        else if (role === 'Grant Writer') user = await GrantWriter.findOne(query);
        else user = (await GrantWriter.findOne(query)) || (await ORSP.findOne(query));

        if (!user) return res.status(400).json({ error: 'Password reset token is invalid or has expired' });

        user.password = newPassword;
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        await user.save();

        return res.json({ message: 'Password has been reset successfully. You may now log in.' });
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/logout', authenticateAnyUser, (req, res) => {
    return res.status(200).json({ message: 'Logged out successfully.' });
});

// ==========================================
// FEATURE ROUTERS
// ==========================================
const documentRoutes = require('./routes/documents')({
    authenticateGrantWriter,
    authenticateORSP,
    authenticateAnyUser,
    transporter,
    GrantWriter,
    ORSP
});

const previewRoutes = require('./routes/preview')({
    authenticateGrantWriter,
    authenticateORSP,
    authenticateAnyUser
});

app.use('/api/documents', documentRoutes);
app.use('/api/documents', previewRoutes);

// any logged-in user can list/download; files.js limits upload/edit/delete to ORSP
app.use('/api/files', authenticateAnyUser, fileRoutes);
app.use('/api/submissions', authenticateGrantWriter, submissionRoutes);
app.use('/api/orsp/submissions', authenticateORSP, orspSubmissionRoutes);

app.use((err, req, res, next) => {
    logger.error({ message: err.message, stack: err.stack, method: req.method, path: req.path });
    if (err.code === 11000) {
        const duplicateField = Object.keys(err.keyPattern || {})[0];
        let message = 'An account with those details already exists.';
        if (duplicateField === 'email') {
            message = 'An account with that email address already exists.';
        } else if (duplicateField === 'phone') {
            message = 'An account with that phone number already exists.';
        }
        return res.status(400).json({ error: message });
    }
    if (err.name === 'ValidationError') {
        return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Internal Server Error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`ORSP Grant Submission Portal is running on port ${PORT}`));