# FocusFlow

一个轻量的全栈习惯追踪项目：创建习惯、每日打卡、查看连胜。

## 技术栈
- 前端：React + Vite
- 后端：Express + SQLite（better-sqlite3）

## 本地运行

### 1）启动后端
```bash
cd FocusFlow/server
npm run dev
```

### 2）启动前端
```bash
cd FocusFlow/client
npm run dev
```

打开地址：http://localhost:5173

## 一键部署（GitHub Pages + Render）
1. 把代码推到 GitHub（默认分支 `main`）。
2. Render → New → Blueprint → 选择该仓库，一键创建后端服务（已提供 `render.yaml`）。
3. 部署完成后，复制后端地址（例如 `https://xxx.onrender.com`）。
4. GitHub 仓库 → Settings → Actions → Variables 新增：
   - `VITE_API_BASE=https://你的后端域名/api`
5. GitHub 仓库 → Settings → Pages → Source 选择 **GitHub Actions**，等待自动部署完成。

## 线上部署（前端静态托管 + 后端云服务）

### 1）部署后端（Render 示例）
1. 在 Render 新建 Web Service，选择本仓库，Root Directory 设为 `server`。
2. Build Command：`npm install`，Start Command：`npm run start`。
3. 添加环境变量（参考 `server/.env.example`）：
   - `DB_PATH=/var/data/focusflow.db`
   - `CORS_ORIGIN=https://你的前端域名`
4. 添加 Persistent Disk，挂载路径 `/var/data`，保证 SQLite 数据持久化。

### 2）部署前端（Vercel / Netlify）
前端部署目录为 `client`，构建产物为 `dist`。

- Vercel：
  - Root Directory：`client`
  - Build Command：`npm run build`
  - Output Directory：`dist`
  - 环境变量：`VITE_API_BASE=https://你的后端域名/api`

- Netlify：
  - Base directory：`client`
  - Build command：`npm run build`
  - Publish directory：`client/dist`
  - 环境变量：`VITE_API_BASE=https://你的后端域名/api`

### 3）验证
访问前端域名，确认可以正常创建习惯、打卡与保存数据。

## 说明
- 后端监听端口 `5174`，数据文件写入 `server/focusflow.db`。
- 如果 `better-sqlite3` 编译失败，请先安装 Xcode Command Line Tools。

## 接口一览
- `GET /api/habits`
- `POST /api/habits` `{ name, color }`
- `PATCH /api/habits/:id` `{ name?, color?, archived? }`
- `DELETE /api/habits/:id`
- `GET /api/checkins?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `POST /api/checkins` `{ habitId, date?, note? }`
- `DELETE /api/checkins?habitId=...&date=YYYY-MM-DD`
