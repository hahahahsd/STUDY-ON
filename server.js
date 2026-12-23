const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 4173;
const databaseUrl = process.env.DATABASE_URL || '';
let db;

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(session({
  name: 'studyon.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

function pgSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function initDatabase() {
  if (databaseUrl) {
    const { Pool } = require('pg');
    db = new Pool({
      connectionString: databaseUrl,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
    });
    await db.query(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, nickname TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
      created_at TIMESTAMP NOT NULL DEFAULT NOW())`);
    await db.query(`CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      author TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]',
      likes INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0,
      solved BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP NOT NULL DEFAULT NOW())`);
    await db.query(`CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id), author TEXT NOT NULL,
      body TEXT NOT NULL, accepted BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW())`);
  } else {
    db = require('sqlite3').verbose();
    db = new db.Database(path.join(__dirname, 'studyon.sqlite'));
    const run = sql => new Promise((resolve, reject) => db.run(sql, err => err ? reject(err) : resolve()));
    await run(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, nickname TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await run(`CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, author TEXT NOT NULL,
      category TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]', likes INTEGER NOT NULL DEFAULT 0,
      views INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await run(`CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY, post_id TEXT NOT NULL, user_id TEXT NOT NULL,
      author TEXT NOT NULL, body TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  }
}

function query(sql, params = []) {
  if (databaseUrl) return db.query(pgSql(sql), params);
  return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve({ rows })));
}

function execute(sql, params = []) {
  if (databaseUrl) return db.query(pgSql(sql), params);
  return new Promise((resolve, reject) => db.run(sql, params, function (err) {
    if (err) reject(err);
    else resolve({ rowCount: this.changes });
  }));
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: '로그인이 필요합니다.' });
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/me', (req, res) => res.json({ user: req.session.user || null }));

app.post('/api/auth/register', async (req, res) => {
  const nickname = String(req.body.nickname || '').trim();
  const password = String(req.body.password || '');
  if (!/^[가-힣a-zA-Z0-9_]{2,20}$/.test(nickname)) return res.status(400).json({ error: '닉네임은 2~20자 한글, 영문, 숫자, 밑줄만 사용할 수 있습니다.' });
  if (password.length < 8) return res.status(400).json({ error: '비밀번호는 8자 이상이어야 합니다.' });
  try {
    const exists = await query('SELECT id FROM users WHERE nickname = ?', [nickname]);
    if (exists.rows.length) return res.status(409).json({ error: '이미 사용 중인 닉네임입니다.' });
    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    await execute('INSERT INTO users (id, nickname, password_hash) VALUES (?, ?, ?)', [id, nickname, passwordHash]);
    req.session.user = { id, nickname, role: 'student' };
    res.status(201).json({ user: req.session.user });
  } catch (error) {
    console.error('Register failed:', error);
    res.status(500).json({ error: '회원가입에 실패했습니다.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const nickname = String(req.body.nickname || '').trim();
  const password = String(req.body.password || '');
  try {
    const result = await query('SELECT * FROM users WHERE nickname = ?', [nickname]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: '닉네임 또는 비밀번호가 올바르지 않습니다.' });
    req.session.user = { id: user.id, nickname: user.nickname, role: user.role };
    res.json({ user: req.session.user });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: '로그인에 실패했습니다.' });
  }
});

app.post('/api/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get('/api/posts', async (_req, res) => {
  try {
    const postRows = await query(`SELECT p.*, u.nickname AS owner_nickname,
      (SELECT COUNT(*) FROM answers a WHERE a.post_id = p.id) AS answer_count
      FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC`);
    const answerRows = await query(`SELECT * FROM answers ORDER BY created_at ASC`);
    const posts = postRows.rows.map(row => ({
      id: row.id,
      category: row.category,
      title: row.title,
      body: row.body,
      author: row.author,
      authorId: row.user_id,
      tags: JSON.parse(row.tags || '[]'),
      likes: row.likes,
      views: row.views,
      comments: Number(row.answer_count || 0),
      solved: Boolean(row.solved),
      answers: answerRows.rows.filter(a => a.post_id === row.id).map(a => ({
        id: a.id, author: a.author, body: a.body,
        accepted: Boolean(a.accepted),
        createdAt: new Date(a.created_at).toISOString()
      }))
    }));
    res.json({ posts });
  } catch (error) {
    console.error('Post list failed:', error);
    res.status(500).json({ error: '게시글을 불러오지 못했습니다.' });
  }
});

app.post('/api/posts', requireAuth, async (req, res) => {
  const category = String(req.body.category || '').trim();
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  const tags = Array.isArray(req.body.tags) ? req.body.tags : [];
  if (!category || title.length < 2 || body.length < 5) return res.status(400).json({ error: '카테고리, 제목, 질문 내용을 확인해 주세요.' });
  try {
    const id = crypto.randomUUID();
    await execute('INSERT INTO posts (id, user_id, author, category, title, body, tags) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, req.session.user.id, req.session.user.nickname, category, title, body, JSON.stringify(tags.slice(0, 10))]);
    res.status(201).json({ id });
  } catch (error) {
    console.error('Post create failed:', error);
    res.status(500).json({ error: '게시글 작성에 실패했습니다.' });
  }
});

app.delete('/api/posts/:id', requireAuth, async (req, res) => {
  try {
    const post = await query('SELECT user_id FROM posts WHERE id = ?', [req.params.id]);
    if (!post.rows.length) return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    if (post.rows[0].user_id !== req.session.user.id && req.session.user.role !== 'admin') return res.status(403).json({ error: '삭제 권한이 없습니다.' });
    await execute('DELETE FROM posts WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    console.error('Post delete failed:', error);
    res.status(500).json({ error: '게시글 삭제에 실패했습니다.' });
  }
});

app.post('/api/posts/:id/answers', requireAuth, async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (body.length < 2) return res.status(400).json({ error: '답변 내용을 입력해 주세요.' });
  try {
    const post = await query('SELECT id FROM posts WHERE id = ?', [req.params.id]);
    if (!post.rows.length) return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    const id = crypto.randomUUID();
    await execute('INSERT INTO answers (id, post_id, user_id, author, body) VALUES (?, ?, ?, ?, ?)',
      [id, req.params.id, req.session.user.id, req.session.user.nickname, body]);
    res.status(201).json({ id });
  } catch (error) {
    console.error('Answer create failed:', error);
    res.status(500).json({ error: '답변 등록에 실패했습니다.' });
  }
});

app.post('/api/posts/:postId/answers/:answerId/accept', requireAuth, async (req, res) => {
  try {
    const post = await query('SELECT user_id FROM posts WHERE id = ?', [req.params.postId]);
    if (!post.rows.length) return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    if (post.rows[0].user_id !== req.session.user.id) return res.status(403).json({ error: '게시글 작성자만 답변을 채택할 수 있습니다.' });
    await execute('UPDATE answers SET accepted = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE post_id = ?', [req.params.answerId, req.params.postId]);
    await execute('UPDATE posts SET solved = 1 WHERE id = ?', [req.params.postId]);
    res.json({ ok: true });
  } catch (error) {
    console.error('Answer accept failed:', error);
    res.status(500).json({ error: '답변 채택에 실패했습니다.' });
  }
});

app.use(express.static(__dirname));
app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => console.log(`STUDY:ON listening on port ${PORT}`));
}).catch(error => {
  console.error('Database initialization failed:', error);
  process.exit(1);
});
