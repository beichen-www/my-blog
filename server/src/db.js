const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'blog.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
`);

/* ---------- 基础工具 ---------- */
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  const test = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(test, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- 签名密钥（首次启动生成并落库） ---------- */
function getSecret() {
  const row = db.prepare('SELECT v FROM meta WHERE k = ?').get('token_secret');
  if (row) return row.v;
  const secret = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO meta (k, v) VALUES (?, ?)').run('token_secret', secret);
  return secret;
}

/* ---------- 初始化管理员 ---------- */
function ensureAdmin() {
  const exists = db.prepare('SELECT id FROM users LIMIT 1').get();
  if (exists) return;
  const username = process.env.BLOG_ADMIN_USER || 'admin';
  const password = process.env.BLOG_ADMIN_PASSWORD || 'admin123';
  const { salt, hash } = hashPassword(password);
  db.prepare('INSERT INTO users (username, password_hash, salt, created_at) VALUES (?, ?, ?, ?)')
    .run(username, hash, salt, new Date().toISOString());
  console.log(`[init] 已创建管理员账号：${username} / ${password}（请尽快修改）`);
}

/* ---------- 首次启动写一篇示例文章 ---------- */
function ensureSeedPost() {
  const row = db.prepare('SELECT COUNT(*) AS n FROM posts').get();
  if (row.n > 0) return;
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO posts (slug, title, summary, content, cover, tags, status, views, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'hello-world',
    '第一篇博客：从这里开始',
    '这是系统自带的示例文章，登录后台可以编辑或删除它。',
    [
      '# 你好，世界',
      '',
      '这是一个用 **Node + Express + SQLite** 提供接口、**Vue3 + Vite** 渲染页面的博客系统。',
      '',
      '## 它能做什么',
      '',
      '- 后台登录后可以新建、编辑、删除文章',
      '- 文章支持草稿与发布两种状态，草稿不会出现在公开页面',
      '- 支持标签、摘要、封面图、阅读量统计',
      '- 前台支持按标签筛选和关键词搜索',
      '',
      '## 代码块示例',
      '',
      '```js',
      "app.get('/api/posts', (req, res) => res.json({ items: [] }))",
      '```',
      '',
      '> 登录后台的默认账号是 admin / admin123，记得改掉。',
    ].join('\n'),
    '',
    '开始,示例',
    'published',
    0,
    now,
    now
  );
}

module.exports = { db, hashPassword, verifyPassword, getSecret, ensureAdmin, ensureSeedPost };
