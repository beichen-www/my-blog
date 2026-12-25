# 部署到 Render 免费档（方案 A：后端跑在 Node 托管上）

整套东西已经是「一个仓库、一份 Dockerfile、一条命令」的形态：
前端 Vue3 构建成静态文件，后端是同一份 API 代码，由 `render/server.mjs` 常驻进程托管，存储按环境变量自动切换。

```
浏览器 ──→ Render 上的 Node 进程（express）
             ├─ /api/*  → netlify/functions/api.mjs（和 Netlify 版同一份代码）
             ├─ 其余    → web/dist 里的 Vue 单页
             └─ 数据    → DATABASE_URL 有值走 Postgres，没有就落 SQLite 文件
```

## 一、把代码推到 GitHub（一次性）

在本机（项目根目录，也就是这个 `blog` 文件夹）执行：

```bash
git init
git add .
git commit -m "blog: vue3 + node api"
git branch -M main
git remote add origin https://github.com/<你的账号>/<仓库名>.git
git push -u origin main
```

`node_modules`、`web/dist`、`*.zip` 已经被 `.gitignore` 排除，不用清。
仓库可以是 **Public 也可以是 Private**，Render 授权后私有仓库同样能拉。

## 二、先拿一个免费 Postgres（关键，别跳过）

Render 免费 Web 实例的磁盘是 **临时的**：重启、重新部署、闲置回收都会把本地文件清掉。
所以要么用 Postgres，要么接受「隔天数据归零」。

推荐 **Neon**（免费、不要信用卡、不会 30 天到期）：

1. 打开 https://neon.tech 用 GitHub 登录
2. 新建 Project，区域选 `Singapore`（离得近，延迟低）
3. 复制 **Connection string**，形如
   `postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`

备选：Supabase（免费 500MB）、Render 自带的 Postgres（免费档 **30 天后会过期**，不推荐长期用）。

> 没有 DATABASE_URL 也能先跑起来看效果，只是数据不持久。

## 三、在 Render 建服务

1. 打开 https://render.com ，用 GitHub 登录（免费档不需要绑卡）
2. 右上 **New +** → **Blueprint**
3. 选中刚推的仓库，Render 读到根目录的 `render.yaml`，会创建一个 `my-blog` Web 服务
   - 如果不想用 Blueprint：**New +** → **Web Service** → 选仓库 → Language 选 **Docker** → Dockerfile Path 填 `./Dockerfile`
4. 在环境变量里填两项（`render.yaml` 里标了 `sync: false` 的）：

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | 第二步 Neon 拿到的连接串（整串，别删参数） |
   | `BLOG_ADMIN_PASSWORD` | 你自己定的管理员密码 |

   `BLOG_ADMIN_USER` 默认 `admin`，想换就一起改。
5. 点 **Deploy**，第一次构建约 3–6 分钟（拉镜像、`npm install`、`vite build`）
6. 构建完会给你一个 `https://my-blog-xxxx.onrender.com` 域名，`/api/health` 应返回：

   ```json
   {"ok":true,"time":"...","storage":"postgres"}
   ```

   看到 `"storage":"postgres"` 就说明数据已经进数据库了。

## 四、登录后台

- 站点首页：`https://my-blog-xxxx.onrender.com/`
- 后台：`https://my-blog-xxxx.onrender.com/admin`（用 `admin` + 你设的密码）
- 首次启动会自动建表，并写入一篇示例文章「第一篇博客：从这里开始」。

管理员账号只在数据为空时写入一次，之后再改 `BLOG_ADMIN_*` 不会覆盖已有账号 —— 要改密码走后台的「修改密码」。

## 五、要知道的两个免费档特性

1. **冷启动**：15 分钟没人访问会休眠，下一次请求要等 10 秒左右才响应（页面会白一下，属正常）。
2. **750 实例小时/月**：一个服务一天 24 小时全算满也就 744 小时，单服务够用；别在同一账号下开多个常驻服务。

想彻底避免冷启动：把 `plan` 改成 `starter`（$7/月），或者加一个定时请求（UptimeRobot 免费监控每 5 分钟打一次 `/api/health`，能显著减少休眠，但会吃掉 750 小时额度里的全部时间）。

## 六、自己机器上先跑一遍（可选）

```bash
# 后端 + 前端产物（依赖装在仓库根，render/ 与 netlify/functions/ 共用）
cd blog && npm install && npm run build:web && npm start
# 默认 http://localhost:10000

# 前端改代码时用开发模式（热更新），另开一个终端
cd blog/web && npm install && npm run dev   # http://localhost:5175，/api 代理到 4000
```

只想本地改后端接口调试：

```bash
cd blog/netlify/functions && node ../tools/dev.mjs   # http://localhost:4000
```

## 七、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 部署成功但打开是 503 `前端未构建` | Docker 构建阶段 `vite build` 失败，看 Build Logs 里 `npm run build` 的报错 |
| `/api/health` 的 storage 是 `sqlite` | `DATABASE_URL` 没生效（拼写、没保存后重启），或连接串带了引号 |
| 后台登录 401 | 密码用了 `BLOG_ADMIN_PASSWORD` 之外的值；账号只在空库时写入，改完需要重置库或走后台改密 |
| 每次重新部署文章都没了 | 还在用 SQLite，按第二步配 Postgres |
| 图片不显示 | 封面只支持填外链 URL，没有上传接口 |
