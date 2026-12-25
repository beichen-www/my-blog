/**
 * 存储层：一份 JSON 文档，按环境自动选择后端
 *   1. Netlify      → Netlify Blobs
 *   2. DATABASE_URL → Postgres（Render / Neon / Supabase 都行）
 *   3. 其他         → SQLite 文件（Node 内置 node:sqlite）
 *   4. 强制 file    → 临时文件（本地调试，BLOG_STORE=file）
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const KEY = 'db.json';
const EMPTY = { seq: 0, secret: '', users: [], posts: [] };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let backendPromise = null;

function resolveKind() {
  const forced = process.env.BLOG_STORE;
  if (forced) return forced;
  if (process.env.NETLIFY || process.env.SITE_ID || process.env.NETLIFY_BLOBS_CONTEXT) return 'blobs';
  if (process.env.DATABASE_URL) return 'postgres';
  return 'sqlite';
}

async function createBackend() {
  const kind = resolveKind();

  if (kind === 'blobs') {
    const { getStore } = await import('@netlify/blobs');
    const store = getStore({ name: 'blog', consistency: 'strong' });
    return {
      kind,
      async get() {
        return (await store.get(KEY, { type: 'json' })) || null;
      },
      async set(data) {
        await store.setJSON(KEY, data);
      },
    };
  }

  if (kind === 'postgres') {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PG_NO_SSL ? false : { rejectUnauthorized: false },
      max: 3,
    });
    await pool.query(
      'CREATE TABLE IF NOT EXISTS app_state (id integer PRIMARY KEY, doc jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())'
    );
    return {
      kind,
      async get() {
        const r = await pool.query('SELECT doc FROM app_state WHERE id = 1');
        return r.rows[0] ? r.rows[0].doc : null;
      },
      async set(data) {
        await pool.query(
          `INSERT INTO app_state (id, doc, updated_at) VALUES (1, $1, now())
           ON CONFLICT (id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()`,
          [JSON.stringify(data)]
        );
      },
    };
  }

  if (kind === 'sqlite') {
    const { DatabaseSync } = await import('node:sqlite');
    const dir = process.env.BLOG_DATA_DIR || path.join(__dirname, '..', 'data');
    await fs.mkdir(dir, { recursive: true }).catch(() => {});
    const db = new DatabaseSync(path.join(dir, 'blog.db'));
    db.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, doc TEXT NOT NULL)');
    const read = db.prepare('SELECT doc FROM state WHERE id = 1');
    const write = db.prepare(
      'INSERT INTO state (id, doc) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET doc = excluded.doc'
    );
    return {
      kind,
      async get() {
        const row = read.get();
        if (!row) return null;
        try {
          return JSON.parse(row.doc);
        } catch {
          return null;
        }
      },
      async set(data) {
        write.run(JSON.stringify(data));
      },
    };
  }

  // file（本地调试）
  const file = process.env.BLOG_DB_FILE || path.join(os.tmpdir(), 'blog-db.json');
  return {
    kind: 'file',
    async get() {
      try {
        return JSON.parse(await fs.readFile(file, 'utf8'));
      } catch {
        return null;
      }
    },
    async set(data) {
      await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
    },
  };
}

function getBackend() {
  if (!backendPromise) backendPromise = createBackend();
  return backendPromise;
}

/* ---------- 密码 ---------- */
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString('hex') };
}

export function verifyPassword(password, salt, hash) {
  const test = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(test, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- 签名 ---------- */
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (str) => Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function signToken(payload, secret) {
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expect = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  if (sig !== expect) return null;
  try {
    const payload = JSON.parse(unb64url(body).toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/* ---------- 读写整库 ---------- */
export async function loadDb() {
  const backend = await getBackend();
  let data = await backend.get();

  if (!data) data = await initDb(backend);

  data.posts ||= [];
  data.users ||= [];
  data.seq ||= 0;
  if (!data.secret) {
    data.secret = crypto.randomBytes(32).toString('hex');
    await backend.set(data);
  }
  return data;
}

export async function saveDb(data) {
  const backend = await getBackend();
  await backend.set(data);
  return data;
}

export async function storageInfo() {
  const backend = await getBackend();
  return backend.kind;
}

function nowISOStr() {
  return new Date().toISOString();
}

async function initDb(backend) {
  const now = nowISOStr();
  const username = process.env.BLOG_ADMIN_USER || 'admin';
  const password = process.env.BLOG_ADMIN_PASSWORD || 'admin123';
  const { salt, hash } = hashPassword(password);

  const seed = {
    ...EMPTY,
    secret: crypto.randomBytes(32).toString('hex'),
    seq: 1,
    users: [{ id: 1, username, password_hash: hash, salt, created_at: now }],
    posts: [
      {
        id: 1,
        slug: 'hello-world',
        title: '第一篇博客：从这里开始',
        summary: '这是系统自带的示例文章，登录后台可以编辑或删除它。',
        content: [
          '# 你好，世界',
          '',
          '这是一个 **Node + Express** 提供接口、**Vue 3** 渲染页面的博客，数据存在数据库里。',
          '',
          '## 它能做什么',
          '',
          '- 后台登录后可以新建、编辑、删除文章',
          '- 草稿不会出现在公开页面',
          '- 支持标签、摘要、封面图、阅读量统计',
          '',
          '> 默认账号 admin / admin123，部署后记得改。',
        ].join('\n'),
        cover: '',
        tags: '开始,示例',
        status: 'published',
        views: 0,
        created_at: now,
        updated_at: now,
      },
    ],
  };

  await backend.set(seed);
  return seed;
}
