/**
 * 组装 Netlify Drop 可直接拖拽上传的目录：netlify-drop/
 * 产物已预打包，Netlify 不需要再跑构建。
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');           // blog/netlify
const repo = path.resolve(root, '..');                // blog
const out = path.resolve(repo, 'netlify-drop');
const dist = path.resolve(repo, 'web/dist');
const fnOut = path.join(out, 'netlify/functions');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(fnOut, { recursive: true });

// 1. 前端构建产物
fs.cpSync(dist, out, { recursive: true });

// 2. 打包函数（把依赖内联，拖上去即可运行）
await build({
  entryPoints: [path.join(root, 'functions/api.mjs')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: path.join(fnOut, 'api.mjs'),
  external: ['node:*', 'pg', '@netlify/blobs'],
  banner: { js: '// bundled for Netlify Functions' },
  logLevel: 'warning',
});

// 3. netlify.toml
fs.writeFileSync(
  path.join(out, 'netlify.toml'),
  `[build]
  publish = "."
  functions = "netlify/functions"

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/api/:splat"
  status = 200
  force = true

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
`,
  'utf8'
);

// 4. 说明文件
fs.writeFileSync(
  path.join(out, '_DROP_README.txt'),
  `把整个 netlify-drop 文件夹拖到 https://app.netlify.com/drop 即可。

默认管理员：admin / admin123
想改默认账号，在 Netlify 站点设置里加环境变量后重新部署：
  BLOG_ADMIN_USER / BLOG_ADMIN_PASSWORD
（只在数据库为空、首次写入时生效）

数据存在 Netlify Blobs，属于该站点，删站点数据一并消失。
`,
  'utf8'
);

const size = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, e) => {
    const p = path.join(dir, e.name);
    return sum + (e.isDirectory() ? size(p) : fs.statSync(p).size);
  }, 0);

console.log('netlify-drop 已生成');
console.log('  函数：', path.relative(repo, path.join(fnOut, 'api.mjs')));
console.log('  总大小：', (size(out) / 1024).toFixed(0), 'KB');
