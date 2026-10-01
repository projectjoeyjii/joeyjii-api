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

app.get("/smtp-test", async (req, res) => {
    try {
        await transporter.verify();
        res.json({ ok: true });
    } catch (e) {
        res.json({
            ok: false,
            code: e.code,
            response: e.response,
            message: e.message
        });
    }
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

        const newUser = await db.query(
            'INSERT INTO users (username, email, password_hash, coin, gem, xp, level) VALUES ($1, $2, $3, 0, 0, 0, 1) RETURNING user_id',
            [username, email, hash]
        );

        // Every new user starts with Miguel (character_id = 1).
        await db.query(
            `INSERT INTO user_characters
             (user_id, character_id, level, exp, star, is_equipped)
             SELECT $1, 1, 1, 0, 1, true
             WHERE NOT EXISTS (
                 SELECT 1 FROM user_characters
                 WHERE user_id = $1 AND character_id = 1
             )`,
            [newUser.rows[0].user_id]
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
            xp: Number(user.xp || 0),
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
            'SELECT user_id, username, coin, gem, xp, level FROM users WHERE user_id = $1',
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

app.post('/verify-otp', async (req, res) => {
    try {
        let { email, otp } = req.body;

        email = email.trim().toLowerCase();
        otp = otp.trim();

        console.log("Email:", JSON.stringify(email));
        console.log("OTP:", JSON.stringify(otp));

        const result = await db.query(
            `SELECT *
             FROM users
             WHERE email = $1
             AND otp_code = $2
             AND otp_expire > NOW()`,
            [email, otp]
        );

        console.log("Rows:", result.rows);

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
        console.error(err);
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
            `SELECT *
             FROM users
             WHERE email = $1
             AND otp_code = 'VERIFIED'`,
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
             SET password_hash = $1,
                 otp_code = NULL,
                 otp_expire = NULL
             WHERE email = $2`,
            [hash, email]
        );

        res.json({
            success: true,
            message: "Password Changed"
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
// Start Server
// ======================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server Running Port ${PORT}`);
});

// ======================
// Gacha + Character Upgrade
// ======================
function pickWeighted(rows) {
    const total = rows.reduce((sum, row) => sum + Number(row.drop_rate || 0), 0);
    if (total <= 0) return null;
    let roll = Math.random() * total;
    for (const row of rows) {
        roll -= Number(row.drop_rate || 0);
        if (roll <= 0) return row;
    }
    return rows[rows.length - 1];
}

async function getGachaLogLabels(client) {
    const q = await client.query(
        `SELECT e.enumlabel FROM pg_attribute a
         JOIN pg_class c ON c.oid=a.attrelid
         JOIN pg_type t ON t.oid=a.atttypid
         JOIN pg_enum e ON e.enumtypid=t.oid
         WHERE c.relname='gacha_logs' AND a.attname='result'
         ORDER BY e.enumsortorder`
    );
    const labels = q.rows.map(r => r.enumlabel);
    if (!labels.length) throw new Error('gacha_logs.result enum has no values');
    return {
        normal: labels.find(x => /new|normal|success|obtained/i.test(x)) || labels[0],
        duplicate: labels.find(x => /duplicate|dupe|repeat/i.test(x)) || labels[0]
    };
}

app.post('/gacha/roll', async (req, res) => {
    const client = await db.connect();
    try {
        const { user_id, banner_id, gachaType, amount } = req.body;
        const userId = Number(user_id);
        const bannerId = Number(banner_id);
        const count = Number(amount);
        if (!Number.isInteger(userId) || !Number.isInteger(bannerId) || ![1, 10].includes(count)) {
            return res.status(400).json({ success: false, message: 'Invalid Gacha request' });
        }
        if (gachaType !== 'character') {
            return res.status(400).json({ success: false, message: 'Spirit Gacha will be enabled after the Spirit tables are created.' });
        }

        const cost = count === 1 ? 100 : 1000;
        await client.query('BEGIN');
        const userQ = await client.query(
            'SELECT user_id, username, coin, gem, level FROM users WHERE user_id=$1 FOR UPDATE',
            [userId]
        );
        if (!userQ.rows.length) throw new Error('User not found');
        const user = userQ.rows[0];
        if (Number(user.gem) < cost) throw new Error('Not enough Gem');

        const bannerQ = await client.query(
            'SELECT banner_id, banner_name, is_active FROM gacha_banners WHERE banner_id=$1',
            [bannerId]
        );
        if (!bannerQ.rows.length || !bannerQ.rows[0].is_active) throw new Error('Gacha banner is not active');

        const poolQ = await client.query(`
            SELECT gbc.character_id, gbc.drop_rate, c.name, c.rarity
            FROM gacha_banner_characters gbc
            JOIN characters c ON c.character_id=gbc.character_id
            WHERE gbc.banner_id=$1 AND COALESCE(gbc.drop_rate,0)>0
        `, [bannerId]);
        if (!poolQ.rows.length) throw new Error('Gacha banner has no characters');

        const labels = await getGachaLogLabels(client);
        const results = [];
        let duplicateCoins = 0;
        const upgraded = [];

        for (let i = 0; i < count; i++) {
            const picked = pickWeighted(poolQ.rows);
            if (!picked) throw new Error('Invalid drop rates');

            const ownedQ = await client.query(`
                SELECT user_character_id, level
                FROM user_characters
                WHERE user_id=$1 AND character_id=$2
                LIMIT 1
                FOR UPDATE
            `, [userId, picked.character_id]);

            let isDuplicate = false;
            let upgradedFrom = null;
            let upgradedTo = null;
            let duplicateCoinReward = 0;

            if (!ownedQ.rows.length) {
                await client.query(`
                    INSERT INTO user_characters
                    (user_id, character_id, level, exp, star, is_equipped)
                    VALUES ($1,$2,1,0,1,false)
                `, [userId, picked.character_id]);
            } else {
                isDuplicate = true;
                const oldLevel = Number(ownedQ.rows[0].level || 1);
                if (oldLevel < 8) {
                    upgradedFrom = oldLevel;
                    upgradedTo = oldLevel + 1;
                    await client.query(
                        'UPDATE user_characters SET level=$1 WHERE user_character_id=$2',
                        [upgradedTo, ownedQ.rows[0].user_character_id]
                    );
                    upgraded.push({ character_id: picked.character_id, from_level: upgradedFrom, to_level: upgradedTo });
                } else {
                    duplicateCoinReward = 1000;
                    duplicateCoins += 1000;
                }
            }

            const logLabel = isDuplicate ? labels.duplicate : labels.normal;
            await client.query(
                'INSERT INTO gacha_logs (user_id, character_id, result) VALUES ($1,$2,$3)',
                [userId, picked.character_id, logLabel]
            );

            results.push({
                character_id: picked.character_id,
                name: picked.name,
                rarity: picked.rarity,
                isDuplicate,
                upgradedFrom,
                upgradedTo,
                duplicateCoinReward
            });
        }

        await client.query(
            'UPDATE users SET gem=gem-$1, coin=coin+$2 WHERE user_id=$3',
            [cost, duplicateCoins, userId]
        );
        const updatedQ = await client.query(
            'SELECT user_id, username, coin, gem, level FROM users WHERE user_id=$1',
            [userId]
        );
        await client.query('COMMIT');
        return res.json({ success: true, message: 'Gacha Success', user: updatedQ.rows[0], results });
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('Gacha Error:', err);
        return res.status(400).json({ success: false, message: err.message });
    } finally {
        client.release();
    }
});

app.post('/character/upgrade', async (req, res) => {
    const client = await db.connect();
    try {
        const userId = Number(req.body.user_id);
        const characterId = Number(req.body.character_id);
        if (!Number.isInteger(userId) || !Number.isInteger(characterId)) {
            return res.status(400).json({ success: false, message: 'Invalid upgrade request' });
        }

        await client.query('BEGIN');
        const userQ = await client.query(
            'SELECT user_id, username, coin, gem FROM users WHERE user_id=$1 FOR UPDATE',
            [userId]
        );
        if (!userQ.rows.length) throw new Error('User not found');
        const user = userQ.rows[0];

        const charQ = await client.query(`
            SELECT uc.user_character_id, uc.level, c.character_id, c.name, c.rarity
            FROM user_characters uc
            JOIN characters c ON c.character_id=uc.character_id
            WHERE uc.user_id=$1 AND uc.character_id=$2
            LIMIT 1
            FOR UPDATE
        `, [userId, characterId]);
        if (!charQ.rows.length) throw new Error('Character is not unlocked');

        const currentLevel = Number(charQ.rows[0].level || 1);
        if (currentLevel >= 8) throw new Error('Character is already Level 8');
        const costQ = await client.query(
            'SELECT coin_cost FROM character_upgrade_levels WHERE level=$1',
            [currentLevel]
        );
        if (!costQ.rows.length) throw new Error('Upgrade cost is not configured');
        const cost = Number(costQ.rows[0].coin_cost);
        if (Number(user.coin) < cost) throw new Error('Not enough Coin');

        const newLevel = currentLevel + 1;
        await client.query(
            'UPDATE user_characters SET level=$1 WHERE user_character_id=$2',
            [newLevel, charQ.rows[0].user_character_id]
        );
        await client.query(
            'UPDATE users SET coin=coin-$1 WHERE user_id=$2',
            [cost, userId]
        );

        const hpQ = await client.query(`
            SELECT max_hp
            FROM character_hp_levels
            WHERE rarity=$1 AND level=$2
        `, [charQ.rows[0].rarity, newLevel]);
        if (!hpQ.rows.length) throw new Error('HP balance is not configured');

        const skillQ = await client.query(`
            SELECT cs.skill_id, s.name, s.type, s.effect_type, s.description,
                   sul.effect_value
            FROM character_skills cs
            JOIN skills s ON s.skill_id=cs.skill_id
            LEFT JOIN skill_upgrade_levels sul
              ON sul.skill_id=cs.skill_id AND sul.level=$2
            WHERE cs.character_id=$1
            ORDER BY cs.skill_id
        `, [characterId, newLevel]);

        const updatedUserQ = await client.query(
            'SELECT user_id, username, coin, gem FROM users WHERE user_id=$1',
            [userId]
        );
        await client.query('COMMIT');
        return res.json({
            success: true,
            message: 'Character Upgrade Success',
            user: updatedUserQ.rows[0],
            character: {
                character_id: characterId,
                name: charQ.rows[0].name,
                rarity: charQ.rows[0].rarity,
                level: newLevel,
                max_hp: Number(hpQ.rows[0].max_hp),
                speed_level_scaling: false,
                skills: skillQ.rows
            },
            upgrade: { from_level: currentLevel, to_level: newLevel, coin_cost: cost }
        });
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('Character Upgrade Error:', err);
        return res.status(400).json({ success: false, message: err.message });
    } finally {
        client.release();
    }
});

app.post('/run/submit', async (req, res) => {
    const client = await db.connect();
    try {
        const userId = Number(req.body.user_id);
        const score = Number(req.body.score);
        const surviveTime = Number(req.body.survive_time);
        const characterId = Number(req.body.character_id);
        // Spirit is optional. Empty, null, 0, or invalid values mean "no Spirit".
        const rawSpiritId = req.body.spirit_id;
        const parsedSpiritId = Number(rawSpiritId);
        const spiritId = rawSpiritId == null || rawSpiritId === '' || !Number.isInteger(parsedSpiritId) || parsedSpiritId <= 0
            ? null
            : parsedSpiritId;
        console.log('[RUN SUBMIT] user=%s character=%s spirit=%s', userId, characterId, spiritId);
        if (!Number.isInteger(userId) || !Number.isInteger(score) || score < 0 ||
            !Number.isFinite(surviveTime) || surviveTime < 0 || !Number.isInteger(characterId)) {
            return res.status(400).json({ success: false, message: 'Invalid run submission' });
        }
        if (surviveTime > 86400) return res.status(400).json({ success: false, message: 'Invalid survive time' });

        await client.query('BEGIN');
        const userQ = await client.query('SELECT user_id, coin, best_score, COALESCE(xp, 0) AS xp FROM users WHERE user_id=$1 FOR UPDATE', [userId]);
        if (!userQ.rows.length) throw new Error('User not found');
        const charQ = await client.query('SELECT character_id FROM characters WHERE character_id=$1', [characterId]);
        if (!charQ.rows.length) throw new Error('Character not found');
        const ownedQ = await client.query('SELECT 1 FROM user_characters WHERE user_id=$1 AND character_id=$2 LIMIT 1', [userId, characterId]);
        if (!ownedQ.rows.length) throw new Error('Character is not unlocked');

        // Server-authoritative rewards:
        // Score = survive time (seconds) * 10
        // Coin = floor(Score / 15)
        // Player XP = floor(Score / 5)
        const calculatedScore = Math.floor(surviveTime * 10);
        if (score !== calculatedScore) throw new Error('Score does not match survive time');
        const coinEarned = Math.floor(calculatedScore / 15);
        const xpEarned = Math.floor(calculatedScore / 5);
        await client.query(`INSERT INTO runs (user_id, score, survive_time, character_id, spirit_id, coin_earned)
            VALUES ($1,$2,$3,$4,$5,$6)`, [userId, calculatedScore, surviveTime, characterId, spiritId, coinEarned]);
        const bestScore = Math.max(Number(userQ.rows[0].best_score || 0), calculatedScore);
        const newXp = Number(userQ.rows[0].xp || 0) + xpEarned;
        await client.query('UPDATE users SET coin=coin+$1, xp=$2, best_score=$3 WHERE user_id=$4', [coinEarned, newXp, bestScore, userId]);

        // Keep one current best entry for this user when the table supports the standard schema.
        await client.query(`DELETE FROM leaderboard WHERE user_id=$1`, [userId]);
        await client.query(`INSERT INTO leaderboard (user_id, score, survive_time, character_id)
            VALUES ($1,$2,$3,$4)`, [userId, calculatedScore, surviveTime, characterId]);

        const rankQ = await client.query(`SELECT COUNT(*) + 1 AS rank FROM leaderboard WHERE score > $1`, [calculatedScore]);
        const updatedQ = await client.query('SELECT user_id, coin, xp, best_score FROM users WHERE user_id=$1', [userId]);
        await client.query('COMMIT');
        return res.json({ success: true, score: calculatedScore, survive_time: surviveTime,
            coin_earned: coinEarned, xp_earned: xpEarned,
            best_score: Number(updatedQ.rows[0].best_score || 0), rank: Number(rankQ.rows[0].rank), user: updatedQ.rows[0] });
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('Run Submit Error:', err);
        return res.status(400).json({ success: false, message: err.message });
    } finally { client.release(); }
});

app.get('/leaderboard', async (req, res) => {
    try {
        const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
        const q = await db.query(`SELECT l.user_id, u.username, l.score, l.survive_time, l.character_id,
            c.name AS character_name, ROW_NUMBER() OVER (ORDER BY l.score DESC, l.created_at ASC) AS rank
            FROM leaderboard l JOIN users u ON u.user_id=l.user_id
            LEFT JOIN characters c ON c.character_id=l.character_id
            ORDER BY l.score DESC, l.created_at ASC LIMIT $1`, [limit]);
        return res.json({ success: true, leaderboard: q.rows });
    } catch (err) {
        console.error('Leaderboard Error:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

app.get('/characters/:userId', async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        if (!Number.isInteger(userId)) return res.status(400).json({ success: false, message: 'Invalid user ID' });
        const q = await db.query(`
            SELECT c.character_id, c.name, c.rarity, c.base_hp, c.base_speed,
                   uc.user_character_id, COALESCE(uc.level, 0) AS level,
                   COALESCE(uc.exp, 0) AS exp, COALESCE(uc.star, 1) AS star,
                   COALESCE(uc.is_equipped, false) AS is_equipped,
                   CASE WHEN uc.user_character_id IS NULL THEN false ELSE true END AS unlocked
            FROM characters c
            LEFT JOIN user_characters uc
              ON uc.character_id=c.character_id AND uc.user_id=$1
            ORDER BY c.character_id
        `, [userId]);
        return res.json({ success: true, characters: q.rows });
    } catch (err) {
        console.error('Characters Error:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// ======================
// Character State (server-authoritative)
// ======================
app.get('/character/state/:userId/:characterId', async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        const characterId = Number(req.params.characterId);
        if (!Number.isInteger(userId) || !Number.isInteger(characterId)) {
            return res.status(400).json({ success: false, message: 'Invalid character state request' });
        }

        const q = await db.query(`
            SELECT c.character_id, c.name, c.rarity, c.base_hp, c.base_speed,
                   uc.level,
                   hp.max_hp,
                   cs.skill_id, s.name AS skill_name, s.type, s.effect_type,
                   s.description, COALESCE(sul.effect_value, s.effect_value) AS effect_value
            FROM user_characters uc
            JOIN characters c ON c.character_id=uc.character_id
            LEFT JOIN character_hp_levels hp
              ON hp.rarity=c.rarity AND hp.level=uc.level
            LEFT JOIN character_skills cs
              ON cs.character_id=c.character_id
            LEFT JOIN skills s
              ON s.skill_id=cs.skill_id
            LEFT JOIN skill_upgrade_levels sul
              ON sul.skill_id=cs.skill_id AND sul.level=uc.level
            WHERE uc.user_id=$1 AND uc.character_id=$2
            ORDER BY cs.skill_id
        `, [userId, characterId]);

        if (!q.rows.length) {
            return res.status(404).json({ success: false, message: 'Character is not unlocked' });
        }

        const first = q.rows[0];
        const skills = q.rows.filter(r => r.skill_id != null).map(r => ({
            skill_id: Number(r.skill_id),
            name: r.skill_name,
            type: r.type,
            effect_type: r.effect_type,
            description: r.description,
            effect_value: Number(r.effect_value)
        }));

        return res.json({
            success: true,
            character: {
                character_id: Number(first.character_id),
                name: first.name,
                rarity: first.rarity,
                level: Number(first.level),
                max_hp: Number(first.max_hp || first.base_hp || 100),
                base_speed: Number(first.base_speed || 1),
                speed_level_scaling: false,
                skills
            }
        });
    } catch (err) {
        console.error('Character State Error:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});
