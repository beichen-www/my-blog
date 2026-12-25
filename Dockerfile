# 多阶段构建：先构建 Vue 前端，再装后端依赖，运行时只有一层 slim 镜像
FROM node:22-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json* ./
RUN npm ci || npm install
COPY web/ ./
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production \
    PORT=10000
WORKDIR /app

# 后端依赖装到 /app/node_modules：render/ 与 netlify/functions/ 都能解析
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

# 服务与共享的 API 实现
COPY render ./render
COPY netlify/functions ./netlify/functions

# 前端产物
COPY --from=web /app/web/dist ./web/dist

EXPOSE 10000
CMD ["node", "render/server.mjs"]
