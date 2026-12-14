# Yang的读书日记 · GitHub 网站搭建与部署指南

基于 **GitHub Pages + GitHub Actions**（可选对接 **Cloudflare Workers + D1 + R2**）构建的专属防伪电子书分享网站。

## 一、 网页端一键搭建网站（零命令行）

1. 登录 GitHub 新建一个空仓库（**不要勾选** `Add a README file`）。
2. 将压缩包解压后的全部文件（连同完整版 `index.html`）拖入仓库并点击 **Commit changes**。
3. 进入仓库 **Settings → Pages**，在 **Branch** 下选择 `main` 和 `/ (root)` 并点击 **Save**。
4. 登录首页切换至 **“开发者后台登录”**（默认密码 `Yangang@520`）即可管理白名单、四版本 EPUB 书籍、公告与顶端图片。
