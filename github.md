# Yang的读书日记 · 多版本防伪电子书分享平台

基于 **Cloudflare Workers + D1 + R2 + GitHub Actions** 构建的无服务器电子书分享与数字版权追踪系统，支持生成 **通用版、Kindle 版、Kobo 版、多看版** 四种优化 EPUB 格式，并提供独立下载次数配额控制与开发者后台管理。

## 目录结构

```text
├── .github/workflows/watermark-pipeline.yml  # GitHub Actions 自动化打标与自检流水线
├── watermark_epub.py                         # Python 2D-DCT 图像盲水印与多版本 EPUB 打包引擎
├── requirements.txt                          # Python 运行依赖
├── worker.js                                 # Cloudflare Workers 边缘鉴权、配额控制与任务调度 API
├── schema.sql                                # Cloudflare D1 数据库初始化建表脚本
├── wrangler.toml                             # Cloudflare Workers / D1 / R2 资源绑定配置
├── package.json                              # Wrangler 部署脚本
└── index.html                                # 水色日系前端页面（适配手机 / iPad / 电脑）
```

## 快速导入 GitHub 并验证运行

### 第一步：导入仓库并测试 GitHub Actions
1. 将本仓库全部文件推送到您的 GitHub 仓库。
2. 打开仓库的 **Actions** -> **EPUB DCT Watermark Pipeline**，点击右侧 **Run workflow**（默认开启自检模式 `dry_run = true`），即可在云端完成 Python 环境安装、内置示例 EPUB 生成、2D-DCT 频域盲水印嵌入与自提取校验。
3. 如需连接真实存储桶，请在仓库 **Settings -> Secrets and variables -> Actions** 中添加以下 5 个 Secret：
   - `R2_ENDPOINT_URL`（例如：`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`）
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET_NAME`（例如：`yang-ebooks`）
   - `WEBHOOK_SECRET`（自定义随机高强度密钥）

### 第二步：部署 Cloudflare D1 + R2 + Workers
1. 创建 D1 数据库并更新 `wrangler.toml` 中的 `database_id`：
   ```bash
   npx wrangler d1 create yang-reading-db
   npm run db:init
   ```
2. 创建 R2 存储桶：
   ```bash
   npx wrangler r2 bucket create yang-ebooks
   ```
3. 配置 Worker 敏感环境变量：
   ```bash
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put WEBHOOK_SECRET
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put GITHUB_REPO
   npx wrangler secret put RESEND_API_KEY
   ```
   > 说明：`GITHUB_REPO` 格式为 `你的用户名/仓库名`，`GITHUB_TOKEN` 需具备仓库 `Contents: Read and write`（或 `repo`）权限以触发 `repository_dispatch`。
4. 部署 Worker：
   ```bash
   npm run deploy
   ```

### 第三步：连接前端页面
1. 打开 `index.html`，将 `CUSTOM_WORKER_URL` 修改为您部署后的 Worker 地址（例如 `https://yang-reading-diary.xxx.workers.dev`）。
2. 将 `index.html` 部署到 **Cloudflare Pages** 或 **GitHub Pages** 即可在线使用。开发者后台登录密码默认为 `Yangang@520`。