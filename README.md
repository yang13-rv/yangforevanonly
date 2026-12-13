# Yang的读书日记 · GitHub 网站搭建与部署指南

基于 **GitHub Pages + GitHub Actions**（可选对接 **Cloudflare Workers + D1 + R2**）构建的专属防伪电子书分享网站。支持水色日系多端自适应界面（手机 / iPad / 电脑）、**QQ 号码登录白名单与后台批量导入**、网站顶部多公告轮播、登录后首页顶端图片展示、**通用版 / Kindle 版 / Kobo 版 / 多看版** 四版本 EPUB 定制生成与独立次数配额控制（默认开发者后台密码：`Yangang@520`）。

## 一、 在 GitHub 上搭建并发布网站

1. 登录 GitHub 新建空仓库（不要勾选 Add a README file）。
2. 将压缩包解压后的全部 11 个文件（包含 `.nojekyll`、`.gitignore` 和 `.github` 目录）拖入仓库并点击 **Commit changes**。
3. 进入仓库 **Settings -> Pages**，将 Branch 设为 `main` + `/ (root)` 并保存，约 30 秒即可访问在线网站。
4. 默认测试白名单 QQ：`1008611` / `88489527`；开发者后台登录密码：`Yangang@520`。
