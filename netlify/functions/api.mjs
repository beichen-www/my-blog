import {
  loadDb,
  saveDb,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  storageInfo,
} from './_db.mjs';

const TTL_MS = 1000 * 60 * 60 * 12;
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
};

const ok = (data, statusCode = 200) => ({ statusCode, headers: JSON_HEADERS, body: JSON.stringify(data) });
const fail = (message, statusCode = 400) => ({ statusCode, headers: JSON_HEADERS, body: JSON.stringify({ error: message }) });

const nowISO = () => new Date().toISOString();

function slugify(input, fallback) {
  const base = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/['"“”‘’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || fallback;
}

function uniqueSlug(posts, slug, excludeId = 0) {
  let candidate = slug;
  let i = 1;
  while (posts.some((p) => p.slug === candidate && p.id !== excludeId)) {
    i += 1;
    candidate = `${slug}-${i}`;
  }
  return candidate;
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean).join(',');
  return String(tags || '')
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .join(',');
}

const listItem = (p) => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  summary: p.summary,
  cover: p.cover,
  tags: p.tags ? p.tags.split(',') : [],
  status: p.status,
  views: p.views,
  createdAt: p.created_at,
  updatedAt: p.updated_at,
});

const detail = (p) => ({ ...listItem(p), content: p.content });

function authUser(event, db) {
  const header = event.headers?.authorization || event.headers?.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return verifyToken(token, db.secret);
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** 把 /.netlify/functions/api/posts 或 /api/posts 统一成 /posts */
function routePath(event) {
  let p = event.path || '/';
  p = p.replace(/^\/\.netlify\/functions\/api/, '');
  p = p.replace(/^\/api/, '');
  if (!p) p = '/';
  return p.replace(/\/+$/, '') || '/';
}

export const handler = async (event) => {
  const method = (event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') return { statusCode: 204, headers: JSON_HEADERS, body: '' };

  const path = routePath(event);
  const q = event.queryStringParameters || {};
  const db = await loadDb();

  /* ---------- 健康检查 ---------- */
  if (path === '/health' && method === 'GET') {
    return ok({ ok: true, time: nowISO(), storage: await storageInfo() });
  }

  /* ---------- 登录 ---------- */
  if (path === '/auth/login' && method === 'POST') {
    const { username, password } = parseBody(event);
    if (!username || !password) return fail('用户名和密码不能为空');
    const user = db.users.find((u) => u.username === String(username));
    if (!user || !verifyPassword(String(password), user.salt, user.password_hash)) {
      return fail('用户名或密码不正确', 401);
    }
    return ok({
      token: signToken({ uid: user.id, name: user.username, exp: Date.now() + TTL_MS }, db.secret),
      user: { id: user.id, username: user.username },
      expiresIn: TTL_MS,
    });
  }

  if (path === '/auth/me' && method === 'GET') {
    const auth = authUser(event, db);
    if (!auth) return fail('未登录或登录已过期', 401);
    return ok({ user: { id: auth.uid, username: auth.name } });
  }

  /* ---------- 公开：列表 ---------- */
  if (path === '/posts' && method === 'GET') {
    const tag = q.tag || '';
    const keyword = q.q || '';
    const pageSize = Math.min(Math.max(Number(q.pageSize) || 10, 1), 50);
    const page = Math.max(Number(q.page) || 1, 1);

    let items = db.posts.filter((p) => p.status === 'published');
    if (tag) items = items.filter((p) => p.tags && p.tags.split(',').includes(tag));
    if (keyword) {
      const k = keyword.toLowerCase();
      items = items.filter(
        (p) =>
          String(p.title).toLowerCase().includes(k) ||
          String(p.summary).toLowerCase().includes(k) ||
          String(p.content).toLowerCase().includes(k)
      );
    }
    items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

    const total = items.length;
    const start = (page - 1) * pageSize;
    return ok({
      total,
      page,
      pageSize,
      items: items.slice(start, start + pageSize).map(listItem),
    });
  }

  /* ---------- 公开：标签 ---------- */
  if (path === '/tags' && method === 'GET') {
    const counter = new Map();
    db.posts
      .filter((p) => p.status === 'published' && p.tags)
      .forEach((p) => {
        p.tags.split(',').forEach((t) => {
          const key = t.trim();
          if (key) counter.set(key, (counter.get(key) || 0) + 1);
        });
      });
    return ok({
      items: [...counter.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    });
  }

  /* ---------- 公开：详情 ---------- */
  const publicMatch = path.match(/^\/posts\/(.+)$/);
  if (publicMatch && method === 'GET') {
    const slug = decodeURIComponent(publicMatch[1]);
    const post = db.posts.find((p) => p.slug === slug && p.status === 'published');
    if (!post) return fail('文章不存在或未发布', 404);
    post.views = (post.views || 0) + 1;
    await saveDb(db);
    return ok(detail(post));
  }

  /* ---------- 以下都需要登录 ---------- */
  if (path.startsWith('/admin')) {
    const auth = authUser(event, db);
    if (!auth) return fail('未登录或登录已过期', 401);

    if (path === '/admin/password' && method === 'POST') {
      const { password } = parseBody(event);
      if (!password || String(password).length < 6) return fail('新密码至少 6 位');
      const user = db.users.find((u) => u.id === auth.uid);
      if (!user) return fail('账号不存在', 404);
      const { salt, hash } = hashPassword(String(password));
      user.salt = salt;
      user.password_hash = hash;
      await saveDb(db);
      return ok({ ok: true });
    }

    if (path === '/admin/posts' && method === 'GET') {
      let items = [...db.posts];
      if (q.status) items = items.filter((p) => p.status === q.status);
      if (q.q) {
        const k = q.q.toLowerCase();
        items = items.filter(
          (p) => String(p.title).toLowerCase().includes(k) || String(p.summary).toLowerCase().includes(k)
        );
      }
      items.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
      return ok({ items: items.map(listItem) });
    }

    const idMatch = path.match(/^\/admin\/posts\/(\d+)$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      const index = db.posts.findIndex((p) => p.id === id);
      if (index === -1) return fail('文章不存在', 404);

      if (method === 'GET') return ok(detail(db.posts[index]));

      if (method === 'PUT') {
        const body = parseBody(event);
        const post = db.posts[index];
        if (body.title !== undefined && !String(body.title).trim()) return fail('标题不能为空');
        const title = body.title !== undefined ? String(body.title).trim() : post.title;
        const slugSource = body.slug !== undefined && String(body.slug).trim() ? body.slug : post.slug || title;

        post.title = title;
        post.slug = uniqueSlug(db.posts, slugify(slugSource, post.slug) || post.slug, id);
        if (body.summary !== undefined) post.summary = String(body.summary);
        if (body.content !== undefined) post.content = String(body.content);
        if (body.cover !== undefined) post.cover = String(body.cover);
        if (body.tags !== undefined) post.tags = normalizeTags(body.tags);
        if (body.status !== undefined) post.status = body.status === 'published' ? 'published' : 'draft';
        post.updated_at = nowISO();

        await saveDb(db);
        return ok(detail(post));
      }

      if (method === 'DELETE') {
        db.posts.splice(index, 1);
        await saveDb(db);
        return ok({ ok: true });
      }
    }

    if (path === '/admin/posts' && method === 'POST') {
      const body = parseBody(event);
      if (!body.title || !String(body.title).trim()) return fail('标题不能为空');
      const ts = nowISO();
      db.seq = (db.seq || 0) + 1;
      const post = {
        id: db.seq,
        slug: uniqueSlug(db.posts, slugify(body.slug || body.title, `post-${db.seq}`)),
        title: String(body.title).trim(),
        summary: String(body.summary || ''),
        content: String(body.content || ''),
        cover: String(body.cover || ''),
        tags: normalizeTags(body.tags),
        status: body.status === 'published' ? 'published' : 'draft',
        views: 0,
        created_at: ts,
        updated_at: ts,
      };
      db.posts.push(post);
      await saveDb(db);
      return ok(detail(post), 201);
    }

    return fail('接口不存在', 404);
  }

  return fail('接口不存在', 404);
};
