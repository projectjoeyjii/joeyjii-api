from pathlib import Path
p = Path(r'C:\Users\jeen9\Desktop\JoeyJiGhostHunters\Backend\sever.js')
s = p.read_text(encoding='utf-8-sig')
old = """const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});"""
new = old + """

// Ensure every user owns the starter character Miguel (character_id = 1).
async function ensureMiguelForAllUsers() {
    await db.query(`
        INSERT INTO user_characters (user_id, character_id, level, exp, star, is_equipped)
        SELECT u.user_id, 1, 1, 0, 1, true
        FROM users u
        WHERE NOT EXISTS (
            SELECT 1 FROM user_characters uc
            WHERE uc.user_id = u.user_id AND uc.character_id = 1
        )
    `);
    console.log('Starter Miguel ensured for all users');
}
"""
assert old in s
s = s.replace(old, new, 1)
old2 = """        await db.query(
            'INSERT INTO users (username, email, password_hash, coin, gem, xp, level) VALUES ($1, $2, $3, 0, 0, 0, 1)',
            [username, email, hash]
        );"""
new2 = old2 + """

        // Every new user starts with Miguel (character_id = 1).
        const newUser = await db.query(
            'SELECT user_id FROM users WHERE email = $1',
            [email]
        );
        await db.query(
            `INSERT INTO user_characters
             (user_id, character_id, level, exp, star, is_equipped)
             SELECT $1, 1, 1, 0, 1, true
             WHERE NOT EXISTS (
                 SELECT 1 FROM user_characters WHERE user_id=$1 AND character_id=1
             )`,
            [newUser.rows[0].user_id]
        );
"""
assert old2 in s
s = s.replace(old2, new2, 1)
old3 = """(async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('Database Connected:', result.rows[0]);
    } catch (err) {"""
new3 = """(async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('Database Connected:', result.rows[0]);
        await ensureMiguelForAllUsers();
    } catch (err) {"""
assert old3 in s
s = s.replace(old3, new3, 1)
p.write_text(s, encoding='utf-8', newline='')
print('PATCHED')
