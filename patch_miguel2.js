const fs = require('fs');
const p = 'C:\\Users\\jeen9\\Desktop\\JoeyJiGhostHunters\\Backend\\sever.js';
let s = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');

const dbStart = s.indexOf('const db = new Pool({');
if (dbStart < 0) throw new Error('Pool block not found');
const dbEnd = s.indexOf('});', dbStart) + 3;
const helper = `

// Ensure every user owns starter Miguel (character_id = 1).
async function ensureMiguelForAllUsers() {
    await db.query(\`
        INSERT INTO user_characters (user_id, character_id, level, exp, star, is_equipped)
        SELECT u.user_id, 1, 1, 0, 1, true
        FROM users u
        WHERE NOT EXISTS (
            SELECT 1 FROM user_characters uc
            WHERE uc.user_id = u.user_id AND uc.character_id = 1
        )
    \`);
    console.log('Starter Miguel ensured for all users');
}`;
if (!s.includes('async function ensureMiguelForAllUsers')) {
    s = s.slice(0, dbEnd) + helper + s.slice(dbEnd);
}

const regMarker = "'INSERT INTO users (username, email, password_hash";
const regStart = s.indexOf(regMarker);
if (regStart < 0) throw new Error('Register insert not found');
const regEnd = s.indexOf('        );', regStart) + '        );'.length;
const regAdd = `

        // Every new user starts with Miguel (character_id = 1).
        const newUser = await db.query(
            'SELECT user_id FROM users WHERE email = $1',
            [email]
        );
        await db.query(
            \`INSERT INTO user_characters
             (user_id, character_id, level, exp, star, is_equipped)
             SELECT $1, 1, 1, 0, 1, true
             WHERE NOT EXISTS (
                 SELECT 1 FROM user_characters WHERE user_id=$1 AND character_id=1
             )\`,
            [newUser.rows[0].user_id]
        );`;
if (!s.includes('// Every new user starts with Miguel')) {
    s = s.slice(0, regEnd) + regAdd + s.slice(regEnd);
}

const startup = "console.log('Database Connected:', result.rows[0]);";
if (!s.includes('await ensureMiguelForAllUsers();')) {
    const pos = s.indexOf(startup);
    if (pos < 0) throw new Error('Startup log not found');
    const end = pos + startup.length;
    s = s.slice(0, end) + "\n        await ensureMiguelForAllUsers();" + s.slice(end);
}

fs.writeFileSync(p, s, 'utf8');
console.log('PATCHED MIGUEL');
