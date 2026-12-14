# Yang的读书日记 · GitHub 网站搭建与部署指南

基于 **GitHub Pages + GitHub Actions**（可选对接 **Cloudflare Workers + D1 + R2**）构建的专属防伪电子书分享网站。支持水色日系多端自适应界面（手机 / iPad / 电脑）、**白名单 QQ 号 + 首次个人设置密码免验证码登录**、**忘记密码申请与开发者后台一键重置密码**、网站顶部多公告轮播、登录后首页顶端图片展示、**通用版 / Kindle 版 / Kobo 版 / 多看版** 四版本 EPUB 定制生成与独立次数配额控制。

## 一、 完整项目文件清单（共 11 个文件）

1. `index.html`：网站主页面（水色日系排版、白名单 QQ 首次设密免验证码登录、忘记密码重置申请、四版本 EPUB 提取下载与开发者后台）
2. `.nojekyll`：GitHub Pages 静态发布标识文件（跳过 Jekyll 构建，避免 `/docs` 目录报错）
3. `.github/workflows/watermark-pipeline.yml`：GitHub Actions 自动化 2D-DCT 打标与自检流水线
4. `watermark_epub.py`：Python 2D-DCT 图像盲水印嵌入与四版本 EPUB 打包引擎
5. `requirements.txt`：Python 运行环境依赖清单
6. `worker.js`：Cloudflare Workers 边缘后端 API（白名单校验、密码鉴权、重置密码、配额控制与 R2 文件调度）
7. `schema.sql`：Cloudflare D1 关系型数据库初始化建表脚本
8. `wrangler.toml`：Cloudflare Workers / D1 / R2 资源绑定配置
9. `package.json`：Wrangler 部署与数据库初始化快捷脚本
10. `.gitignore`：Git 版本控制忽略规则
11. `README.md`：本部署与使用说明文档

## 二、 网页端一键搭建网站（零命令行）

1. 登录 GitHub 新建一个空仓库（**不要勾选** `Add a README file`）。
2. 将压缩包内 `yang-reading-diary/` 文件夹里的全部 **11 个文件**（注意包含 `.nojekyll`、`.gitignore` 与 `.github` 目录）拖入仓库并点击 **Commit changes**。
3. 进入仓库 **Settings → Pages**，在 **Branch** 下选择 `main` 和 `/ (root)` 并点击 **Save**。
4. 仓库根目录已内置 `.nojekyll`，GitHub Pages 会直接发布纯静态站点，约 30 秒即可通过 GitHub 提供的域名在线访问。
5. 登录首页切换至 **“开发者后台登录”**（默认后台密码：`Yangang@520`），即可在后台查看初始白名单账号、批量导入新 QQ 白名单、上传书籍 EPUB、设置公告与顶端图片。