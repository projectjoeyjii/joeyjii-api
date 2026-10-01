const fs = require('fs');
const p = 'C:\\Users\\jeen9\\Desktop\\JoeyJiGhostHunters\\Backend\\sever.js';
let s = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const old = `const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});`;
const add = `

// Ensure every user owns the starter character Miguel (character_id = 1).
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
if (!s.includes(old)) throw new Error('DB block not found');
s = s.replace(old, old + add);
const old2 = `        await db.query(
            'INSERT INTO users (username, email, password_hash, coin, gem, xp, level) VALUES ($1, $2, $3, 0, 0, 0, 1)',
            [username, email, hash]
        );`;
const add2 = `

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
if (!s.includes(old2)) throw new Error('Register block not found');
s = s.replace(old2, old2 + add2);
const old3 = `(async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('Database Connected:', result.rows[0]);
    } catch (err) {`;
const new3 = `(async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('Database Connected:', result.rows[0]);
        await ensureMiguelForAllUsers();
    } catch (err) {`;
if (!s.includes(old3)) throw new Error('Startup block not found');
s = s.replace(old3, new3);
fs.writeFileSync(p, s, 'utf8');
console.log('PATCHED MIGUEL');
