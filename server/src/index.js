const path = require('path');
const fs = require('fs');
const express = require('express');
const { db, ensureAdmin, ensureSeedPost } = require('./db');
const { login, requireAuth, verify } = require('./auth');

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(express.json({ limit: '2mb' }));

/* 开发期允许 Vite dev server 跨域访问接口 */
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

ensureAdmin();
ensureSeedPost();

/* ---------- 工具 ---------- */
function nowISO() {
  return new Date().toISOString();
}

function slugify(input, fallback) {
  const base = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/['"“”‘’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || fallback || `post-${Date.now()}`;
}

function uniqueSlug(slug, excludeId = 0) {
  let candidate = slug;
  let i = 1;
  while (true) {
    const row = db.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').get(candidate, excludeId);
    if (!row) return candidate;
    i += 1;
    candidate = `${slug}-${i}`;
  }
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) {
    return tags.map((t) => String(t).trim()).filter(Boolean).join(',');
  }
  return String(tags || '')
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .join(',');
}

function toListItem(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    cover: row.cover,
    tags: row.tags ? row.tags.split(',') : [],
    status: row.status,
    views: row.views,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDetail(row) {
  return { ...toListItem(row), content: row.content };
}

/* ---------- 健康检查 ---------- */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: nowISO() });
});

/* ---------- 登录 ---------- */
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: '用户名和密码不能为空' });
  const result = login(String(username), String(password));
  if (!result) return res.status(401).json({ error: '用户名或密码不正确' });
  res.json(result);
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.uid, username: req.user.name } });
});

/* ---------- 公开：文章列表 ---------- */
app.get('/api/posts', (req, res) => {
  const { tag = '', q = '', page = '1', pageSize = '10' } = req.query;
  const limit = Math.min(Math.max(Number(pageSize) || 10, 1), 50);
  const current = Math.max(Number(page) || 1, 1);
  const offset = (current - 1) * limit;

  const where = ["status = 'published'"];
  const params = [];
  if (tag) {
    where.push('tags LIKE ?');
    params.push(`%${tag}%`);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ? OR content LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const clause = where.join(' AND ');

  const total = db.prepare(`SELECT COUNT(*) AS n FROM posts WHERE ${clause}`).get(...params).n;
  const rows = db
    .prepare(`SELECT * FROM posts WHERE ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  res.json({ total, page: current, pageSize: limit, items: rows.map(toListItem) });
});

/* ---------- 公开：标签 ---------- */
app.get('/api/tags', (req, res) => {
  const rows = db.prepare("SELECT tags FROM posts WHERE status = 'published' AND tags != ''").all();
  const counter = new Map();
  rows.forEach((r) => {
    r.tags.split(',').forEach((t) => {
      const key = t.trim();
      if (key) counter.set(key, (counter.get(key) || 0) + 1);
    });
  });
  res.json({
    items: [...counter.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  });
});

/* ---------- 公开：文章详情（阅读量 +1） ---------- */
app.get('/api/posts/:slug', (req, res) => {
  const row = db.prepare("SELECT * FROM posts WHERE slug = ? AND status = 'published'").get(req.params.slug);
  if (!row) return res.status(404).json({ error: '文章不存在或未发布' });
  db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(row.id);
  res.json(toDetail({ ...row, views: row.views + 1 }));
});

/* ---------- 后台：列表 ---------- */
app.get('/api/admin/posts', requireAuth, (req, res) => {
  const { status = '', q = '' } = req.query;
  const where = ['1 = 1'];
  const params = [];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const rows = db
    .prepare(`SELECT * FROM posts WHERE ${where.join(' AND ')} ORDER BY updated_at DESC`)
    .all(...params);
  res.json({ items: rows.map(toListItem) });
});

/* ---------- 后台：详情 ---------- */
app.get('/api/admin/posts/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: '文章不存在' });
  res.json(toDetail(row));
});

/* ---------- 后台：新建 ---------- */
app.post('/api/admin/posts', requireAuth, (req, res) => {
  const { title, summary = '', content = '', cover = '', tags = '', status = 'draft', slug = '' } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: '标题不能为空' });
  const finalStatus = status === 'published' ? 'published' : 'draft';
  const finalSlug = uniqueSlug(slugify(slug || title));
  const ts = nowISO();

  const info = db
    .prepare(`INSERT INTO posts (slug, title, summary, content, cover, tags, status, views, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
    .run(
      finalSlug,
      String(title).trim(),
      String(summary),
      String(content),
      String(cover),
      normalizeTags(tags),
      finalStatus,
      ts,
      ts
    );

  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json(toDetail(row));
});

/* ---------- 后台：更新 ---------- */
app.put('/api/admin/posts/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '文章不存在' });

  const {
    title = row.title,
    summary = row.summary,
    content = row.content,
    cover = row.cover,
    tags = row.tags,
    status = row.status,
    slug = row.slug,
  } = req.body || {};

  if (!String(title).trim()) return res.status(400).json({ error: '标题不能为空' });
  const finalStatus = status === 'published' ? 'published' : 'draft';
  const finalSlug = uniqueSlug(slugify(slug || title, row.slug), id);

  db.prepare(`UPDATE posts SET slug = ?, title = ?, summary = ?, content = ?, cover = ?, tags = ?, status = ?, updated_at = ?
              WHERE id = ?`).run(
    finalSlug,
    String(title).trim(),
    String(summary),
    String(content),
    String(cover),
    normalizeTags(tags),
    finalStatus,
    nowISO(),
    id
  );

  res.json(toDetail(db.prepare('SELECT * FROM posts WHERE id = ?').get(id)));
});

/* ---------- 后台：删除 ---------- */
app.delete('/api/admin/posts/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM posts WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: '文章不存在' });
  res.json({ ok: true });
});

/* ---------- 后台：改密码 ---------- */
app.post('/api/admin/password', requireAuth, (req, res) => {
  const { password } = req.body || {};
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: '新密码至少 6 位' });
  }
  const { hashPassword } = require('./db');
  const { salt, hash } = hashPassword(String(password));
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, req.user.uid);
  res.json({ ok: true });
});

/* ---------- 前端静态资源（构建产物） ---------- */
const distDir = path.join(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  博客服务已启动：http://localhost:${PORT}`);
  console.log(`  前台： /          后台： /admin\n`);
});
