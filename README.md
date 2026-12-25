# 日常笔记 · 博客系统

后端 Node + Express + SQLite（Node 内置 `node:sqlite`，零原生依赖），前端 Vue 3 + Vite。
前台可匿名访问文章，后台登录后可新建 / 编辑 / 删除 / 发布文章。

## 目录结构

```
blog/
├── server/                 后端
│   ├── src/db.js           SQLite 建表、密码哈希、初始化管理员与示例文章
│   ├── src/auth.js         登录签发 token（HMAC 签名，12 小时有效）
│   ├── src/index.js        Express 路由：公开接口 + 后台接口 + 前端静态托管
│   └── data/blog.db        运行时自动生成（首次启动建库）
└── web/                    前端
    ├── src/views/          Home / PostView / Login / Admin / Editor
    ├── src/api.js          接口封装 + token 存取
    ├── src/markdown.js     轻量 Markdown 渲染（标题/列表/引用/代码块/链接）
    └── dist/               构建产物，由后端直接托管
```

## 启动

要求 Node ≥ 22.5（用到内置 `node:sqlite`）。

```bash
# 1. 装依赖
cd blog/server && npm install
cd ../web && npm install

# 2. 构建前端
cd ../web && npm run build

# 3. 启动后端（同时托管前端页面）
cd ../server && npm start
```

打开 http://localhost:4000 ，后台入口 `/admin`。

**默认账号：`admin` / `admin123`**。可用环境变量覆盖首次初始化：

```bash
BLOG_ADMIN_USER=me BLOG_ADMIN_PASSWORD=你的密码 PORT=4000 npm start
```

> 密码只在数据库为空时写入，之后改环境变量不会影响已有账号。已登录状态下可调用 `POST /api/admin/password` 改密码。

## 开发模式（前端热更新）

```bash
cd blog/server && npm run dev     # 接口跑在 4000
cd blog/web && npm run dev        # 页面跑在 5175，/api 已代理到 4000
```

## 接口一览

公开：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/login` | 登录，返回 token |
| GET | `/api/posts?tag=&q=&page=&pageSize=` | 已发布文章列表（支持标签、关键词、分页） |
| GET | `/api/posts/:slug` | 文章详情，阅读量 +1 |
| GET | `/api/tags` | 标签及文章数 |

后台（需 `Authorization: Bearer <token>`）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/posts?status=&q=` | 全部文章（含草稿） |
| GET | `/api/admin/posts/:id` | 文章详情 |
| POST | `/api/admin/posts` | 新建 |
| PUT | `/api/admin/posts/:id` | 更新 |
| DELETE | `/api/admin/posts/:id` | 删除 |
| POST | `/api/admin/password` | 修改密码 |

示例：

```bash
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).token")

curl -X POST http://localhost:4000/api/admin/posts \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"标题","content":"# 正文","status":"published"}'
```

## 已实现

- 文章增删改查、草稿 / 发布状态、标签、摘要、封面、阅读量
- 前台列表：标签筛选 + 关键词搜索 + 分页接口
- 文章详情 Markdown 渲染（标题、列表、引用、代码块、链接、图片）
- 后台登录（scrypt 密码哈希 + HMAC 签名 token）、路由守卫、退出登录
- 编辑器 Markdown 实时预览、Ctrl/Cmd+S 存草稿
- 响应式布局，手机端可用

## 已知边界

- **单管理员**，没有多用户注册、角色权限、评论系统。
- 封面图填的是 URL，**没有做图片上传接口**；如需本地图片，把文件放到 `web/public/uploads/` 后填 `/uploads/xxx.jpg`。
- 数据存在 `server/data/blog.db`，**换机器要连这个文件一起带走**，删掉就会重新初始化。
- `node:sqlite` 在 Node 22 里是实验特性，启动时会打印一行 ExperimentalWarning，属正常现象。
- 公网访问需要你自己有公网服务器或内网穿透，本机启动只保证 `localhost` / 局域网可访问。

---

## 部署到 Netlify（Serverless 版）

`server/` 是可以在自己服务器上跑的完整 Node 服务；如果要放到 Netlify，用下面这套 Serverless 实现。

```
netlify/
├── functions/api.mjs        单个 Function，处理 /api/* 全部路由
├── functions/_db.mjs        存储层：Netlify→Blobs / DATABASE_URL→Postgres / 其他→SQLite
├── netlify.toml             路由：/api/* → Function，其余 → SPA
└── tools/
    ├── build.mjs            组装 netlify-drop/（前端产物 + 预打包函数）
    └── dev.mjs              本地以普通 http 跑同一份 handler
```

生成可上传目录：

```bash
cd blog/web && npm run build
cd ../netlify && npm install && npm run build   # 产出 blog/netlify-drop/
```

**部署方式一（Netlify Drop）**：把 `netlify-drop` 整个文件夹拖到 https://app.netlify.com/drop 。
函数已用 esbuild 预打包（依赖内联），Netlify 不需要再跑构建。

**部署方式二（CLI）**：

```bash
npx netlify-cli login
npx netlify-cli deploy --dir=blog/netlify-drop --prod
```

### 数据存哪

Netlify 版用 **Netlify Blobs**（站点自带的键值存储，无需另开数据库），键名 `blog/db.json`，
读写整份文档。删掉站点，数据一并消失。

默认管理员仍是 `admin` / `admin123`；要换默认账号，在 Netlify 站点设置里加环境变量
`BLOG_ADMIN_USER` / `BLOG_ADMIN_PASSWORD`，**只在数据为空、首次写入时生效**。

## 部署到 Render（常驻 Node，方案 A）

不想用 Serverless 就把后端跑在 Render 免费实例上，前端静态文件由同一个进程托管：

```bash
cd blog && npm install && npm run build:web && npm start   # http://localhost:10000
```

- 入口 `render/server.mjs`（express），`/api/*` 原样交给 `netlify/functions/api.mjs`，逻辑与 Netlify 版完全一致
- 存储按环境变量自动切换：`DATABASE_URL` → Postgres，否则 SQLite 文件
- Render 免费实例磁盘是临时的，**必须配 `DATABASE_URL`**（Neon / Supabase 免费库）才能持久

完整的建库、建服务、环境变量、冷启动说明见 **[DEPLOY-RENDER.md](./DEPLOY-RENDER.md)**。

### 各版本差异

| | `server/`（Express+SQLite） | `netlify/functions`（Serverless） | `render/`（常驻 Node） |
| --- | --- | --- |
| 运行方式 | 一个常驻 Node 进程 | 每次请求拉起函数实例 | 一个常驻 Node 进程 |
| 存储 | 本地 SQLite 文件 | Netlify Blobs | Postgres（配了 DATABASE_URL）/ SQLite |
| 适用 | 自己的服务器 / VPS | Netlify 等 Serverless 平台 | Render 免费档 / 容器平台 |
| 接口 | 完全一致 | 完全一致 | 完全一致（复用同一份 handler） |

> 注意：Serverless 版每次写操作都是「读整份文档 → 修改 → 写回」，单管理员场景够用；
> 多人同时编辑可能出现覆盖，需要更强一致性时应换 Postgres / Supabase 并加事务。
