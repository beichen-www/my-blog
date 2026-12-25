/**
 * Render / VPS 用的常驻 Node 服务：
 * 复用同一份 API handler（netlify/functions/api.mjs），外面套 Express 做静态托管。
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { handler } from '../netlify/functions/api.mjs';
import { storageInfo } from '../netlify/functions/_db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../web/dist');
const PORT = Number(process.env.PORT || 10000);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

/* /api/* 全部交给同一份 serverless handler，保证两条链路行为一致 */
app.all(/^\/api(\/.*)?$/, async (req, res) => {
  try {
    const result = await handler({
      httpMethod: req.method,
      path: req.originalUrl.split('?')[0],
      queryStringParameters: req.query || {},
      headers: req.headers,
      body: req.body && Object.keys(req.body).length ? JSON.stringify(req.body) : null,
      isBase64Encoded: false,
    });
    res.status(result.statusCode || 200);
    Object.entries(result.headers || {}).forEach(([k, v]) => res.setHeader(k, v));
    res.end(result.body || '');
  } catch (e) {
    console.error('[api error]', e);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: 'index.html', maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('*', (req, res) =>
    res
      .status(503)
      .type('text/plain')
      .send('前端未构建：先执行 cd blog/web && npm run build')
  );
}

app.listen(PORT, '0.0.0.0', async () => {
  const kind = await storageInfo().catch(() => 'unknown');
  console.log(`博客服务已启动 http://0.0.0.0:${PORT}  存储=${kind}`);
  if (kind === 'sqlite' && (process.env.RENDER || process.env.NODE_ENV === 'production')) {
    console.warn(
      '[警告] 当前用 SQLite 落本地磁盘。Render 免费实例的磁盘是临时的，重启/重新部署会清空数据；' +
        '请在环境变量里配置 DATABASE_URL（Neon / Supabase / Render Postgres）切到 Postgres。'
    );
  }
});
