const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const cors = require('cors');
const nodemailer = require("nodemailer");
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

console.log(process.env.SMTP_HOST);
console.log(process.env.SMTP_PORT);
console.log(process.env.SMTP_USER);
console.log(process.env.SMTP_PASS ? "SMTP PASS OK" : "SMTP PASS MISSING");

const dns = require("dns");
const net = require("net");

app.get("/smtp-test", (req, res) => {
    const socket = net.connect(587, "smtp-relay.brevo.com");

    socket.setTimeout(5000);

    socket.on("connect", () => {
        res.send("SMTP Connected");
        socket.destroy();
    });

    socket.on("timeout", () => {
        res.send("Timeout");
        socket.destroy();
    });

    socket.on("error", (err) => {
        res.json(err);
    });
});

app.get("/test-dns", (req, res) => {
    dns.lookup("smtp-relay.brevo.com", (err, address, family) => {
        res.json({
            err,
            address,
            family
        });
    });
});

const transporter = nodemailer.createTransport({
    host: "smtp-relay.brevo.com",
    port: 2525,
    secure: false,
    requireTLS: true,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    },
    connectionTimeout: 30000,
    greetingTimeout: 30000,
    socketTimeout: 30000
});
transporter.verify((err, success) => {
    console.log(err || "SMTP Ready");
});

function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

// ======================
// PostgreSQL (Supabase)
// ======================
const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

// ทดสอบการเชื่อมต่อ
(async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('Database Connected:', result.rows[0]);
    } catch (err) {
        console.error('Database Connection Failed:', err);
    }
})();

// ======================
// Test API
// ======================
app.get('/', (req, res) => {
    res.send('JoeyJii API Online');
});

// ======================
// Register
// ======================
app.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields'
            });
        }

        const exist = await db.query(
            'SELECT user_id FROM users WHERE email = $1',
            [email]
        );

        if (exist.rows.length > 0) {
            return res.json({
                success: false,
                message: 'Email has been used'
            });
        }

        const hash = await bcrypt.hash(password, 10);

        await db.query(
            'INSERT INTO users (username, email, password_hash, coin, gem, level) VALUES ($1, $2, $3, 0, 0, 1)',
            [username, email, hash]
        );

        res.json({
            success: true,
            message: 'Register Success'
        });

    } catch (err) {
        console.error('Register Error:', err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
});

// ======================
// Login
// ======================
app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const result = await db.query(
            'SELECT * FROM users WHERE email = $1',
            [email]
        );

        if (result.rows.length === 0) {
            return res.json({
                success: false,
                message: 'Account not found'
            });
        }

        const user = result.rows[0];

        const valid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!valid) {
            return res.json({
                success: false,
                message: 'Password incorrect'
            });
        }

        res.json({
            success: true,
            user_id: user.user_id,
            username: user.username,
            coin: user.coin,
            gem: user.gem,
            level: user.level
        });

    } catch (err) {
        console.error('Login Error:', err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
});

// ======================
// Get Player Data
// ======================
app.get('/player/:id', async (req, res) => {
    try {
        const result = await db.query(
            'SELECT user_id, username, coin, gem, level FROM users WHERE user_id = $1',
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.json({
                success: false,
                message: 'User not found'
            });
        }

        res.json({
            success: true,
            user: result.rows[0]
        });

    } catch (err) {
        console.error('Player Error:', err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
});

// ======================
// Forgot Password
// ======================
app.post('/forgot-password', async (req, res) => {
    try {

        const { email } = req.body;

        const result = await db.query(
            'SELECT * FROM users WHERE email=$1',
            [email]
        );

        if (result.rows.length == 0) {
            return res.json({
                success: false,
                message: 'Email not found'
            });
        }

        const otp = generateOTP();

        await db.query(
            `UPDATE users
             SET otp_code=$1,
                 otp_expire=NOW()+INTERVAL '5 minute'
             WHERE email=$2`,
            [otp, email]
        );

        console.log("Sending OTP to:", email);

        const info = await transporter.sendMail({
            from: `"JoeyJii" <${process.env.EMAIL}>`,
            to: email,
            subject: "OTP Reset Password",
            html: `
        <h2>OTP Reset Password</h2>
        <p>Your OTP is</p>
        <h1>${otp}</h1>
        <p>This OTP expires in 5 minutes.</p>
    `
        });

        console.log("Mail sent:", info.messageId);

        res.json({
            success: true,
            message: 'OTP sent'
        });

    } catch (err) {

        console.log(err);

        res.json({
            success: false,
            message: err.message
        });
    }
});

// ======================
// verify-otp
// ======================
app.post('/verify-otp', async (req, res) => {
    try {

        const { email, otp } = req.body;

        const result = await db.query(
            `SELECT *
             FROM users
             WHERE email=$1
             AND otp_code=$2
             AND otp_expire > NOW()`,
            [email, otp]
        );

        if (result.rows.length === 0) {
            return res.json({
                success: false,
                message: "OTP Incorrect"
            });
        }

        await db.query(
            `UPDATE users
             SET otp_code='VERIFIED'
             WHERE email=$1`,
            [email]
        );

        res.json({
            success: true,
            message: "OTP Correct"
        });

    } catch (err) {

        res.json({
            success: false,
            message: err.message
        });

    }
});

// ======================
// ChangePassword
// ======================
app.post('/change-password', async (req, res) => {
    try {
        const { email, password } = req.body;

        // ตรวจสอบว่า OTP ผ่านแล้ว
        const check = await db.query(
            `SELECT * FROM users
             WHERE email=$1
             AND otp_code='VERIFIED'`,
            [email]
        );

        if (check.rows.length === 0) {
            return res.json({
                success: false,
                message: "OTP not verified"
            });
        }

        const hash = await bcrypt.hash(password, 10);

        await db.query(
            `UPDATE users
             SET password_hash=$1,
                 otp_code=NULL,
                 otp_expire=NULL
             WHERE email=$2`,
            [hash, email]
        );

        res.json({
            success: true,
            message: "Password Changed"
        });

    } catch (err) {
        res.json({
            success: false,
            message: err.message
        });
    }
});

// ======================
// Start Server
// ======================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server Running Port ${PORT}`);
});