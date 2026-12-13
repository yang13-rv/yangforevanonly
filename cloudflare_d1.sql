-- =========================================================================
-- Yang的读书日记 · Cloudflare D1 数据库初始化脚本
-- 执行命令: wrangler d1 execute yang-reading-db --remote --file=./schema.sql
-- =========================================================================

-- 1. 邮箱验证码表（用于登录鉴权与防刷）
CREATE TABLE IF NOT EXISTS email_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    qq TEXT NOT NULL,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,       -- 过期时间戳（毫秒）
    used INTEGER DEFAULT 0,            -- 0: 未使用, 1: 已使用
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_codes_lookup ON email_codes (email, qq, used);

-- 2. 图书元数据表（源文件存储在 Cloudflare R2）
CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,               -- 例如: BK-2026-001
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL,
    pages TEXT DEFAULT '未知',
    password TEXT NOT NULL,            -- 图书提取密码
    r2_source_key TEXT NOT NULL,       -- R2 中的源文件路径，如 source/BK-2026-001.epub
    cover_gradient TEXT DEFAULT 'from-sky-700 to-cyan-900',
    accent_color TEXT DEFAULT 'text-sky-200',
    description TEXT DEFAULT '',
    created_at INTEGER NOT NULL
);

-- 3. 水印打标任务队列表（支持按需生成、四版本格式区分与同用户同书缓存复用）
CREATE TABLE IF NOT EXISTS watermark_tasks (
    task_id TEXT PRIMARY KEY,          -- UUID
    book_id TEXT NOT NULL,
    user_qq TEXT NOT NULL,
    user_email TEXT NOT NULL,
    edition_format TEXT NOT NULL DEFAULT 'general', -- general | kindle | kobo | duokan
    status TEXT NOT NULL DEFAULT 'queued', -- queued | processing | completed | failed
    r2_output_key TEXT,                -- 打标完成后的 R2 路径
    signature TEXT NOT NULL,           -- 防伪数字签名
    dct_psnr REAL,                     -- DCT 图像水印峰值信噪比
    dct_verified INTEGER DEFAULT 0,    -- 0: 未校验, 1: 盲水印自提取校验通过
    sha256_hash TEXT,                  -- 输出 EPUB 的 SHA-256 完整性校验值
    file_size INTEGER DEFAULT 0,       -- 文件大小（字节）
    download_count INTEGER DEFAULT 0,  -- 实际下载次数统计
    last_downloaded_at INTEGER,        -- 最近一次下载时间戳
    error_msg TEXT,                    -- 失败原因记录
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id)
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_book_fmt ON watermark_tasks (user_qq, book_id, edition_format, status);

-- 4. 用户身份与访问统计表（供开发者后台审计登录者身份与频次）
CREATE TABLE IF NOT EXISTS users (
    qq TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    login_count INTEGER DEFAULT 1,
    download_count INTEGER DEFAULT 0,
    first_login_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
);

-- 5. 四版本格式下载次数与权限控制表（默认每个格式最多下载 5 次）
-- book_id = '*' 表示该用户的全局默认四格式上限与权限；具体 book_id 表示单本书籍的实际已用次数与独立上限
CREATE TABLE IF NOT EXISTS user_format_quotas (
    user_qq TEXT NOT NULL,
    book_id TEXT NOT NULL,
    edition_format TEXT NOT NULL,      -- general | kindle | kobo | duokan
    used_count INTEGER DEFAULT 0,
    max_count INTEGER DEFAULT 5,
    is_allowed INTEGER DEFAULT 1,      -- 1: 允许下载, 0: 禁止下载
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_qq, book_id, edition_format)
);
CREATE INDEX IF NOT EXISTS idx_quotas_user ON user_format_quotas (user_qq);

-- 6. 系统全局配置表（存储统一默认四格式上限与全局权限）
CREATE TABLE IF NOT EXISTS system_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 7. 登录者推荐书籍与评论留言表（comment 为选填）
CREATE TABLE IF NOT EXISTS book_recommendations (
    id TEXT PRIMARY KEY,
    user_qq TEXT NOT NULL,
    user_email TEXT NOT NULL,
    book_title TEXT NOT NULL,
    book_author TEXT DEFAULT '',
    comment TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending', -- pending: 待阅, adopted: 已采纳
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recommendations_created ON book_recommendations (created_at DESC);

-- 8. 网站顶部公告表（支持多条公告轮播、编辑与启停控制）
CREATE TABLE IF NOT EXISTS site_announcements (
    id TEXT PRIMARY KEY,
    tag TEXT DEFAULT '网站公告',
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,       -- 1: 前台顶部展示, 0: 隐藏
    sort_order INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_announcements_active ON site_announcements (is_active, sort_order DESC, updated_at DESC);

-- 9. 登录后首页顶端展示图片表（支持上传至 R2 或外链图片、修改与删除）
CREATE TABLE IF NOT EXISTS site_banners (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    image_url TEXT NOT NULL,
    r2_key TEXT DEFAULT '',
    link_url TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,       -- 1: 登录后首页顶端展示, 0: 隐藏
    sort_order INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_banners_active ON site_banners (is_active, sort_order DESC, updated_at DESC);

-- 初始化全局四格式默认配额（通用、Kindle、Kobo、多看各 5 次且全部开启）
INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_at)
VALUES (
    'quota_defaults',
    '{"general":{"max":5,"allowed":1},"kindle":{"max":5,"allowed":1},"kobo":{"max":5,"allowed":1},"duokan":{"max":5,"allowed":1}}',
    1767225600000
);

-- 插入示例书籍数据
INSERT OR IGNORE INTO books (id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at)
VALUES
    ('BK-2026-001', '深度思考与高效工作法', '林知行 著', '效率与认知', '248 页', 'BOOK2026', 'source/BK-2026-001.epub', 'from-sky-700 to-cyan-900', 'text-sky-200', '系统拆解信息过载时代的注意力管理模型，结合认知心理学提供可落地的深度工作框架。', 1767225600000),
    ('BK-2026-002', '现代 Web 安全与防伪水印实战', '陈墨轩 著', '计算机科学', '312 页', 'DEV1024', 'source/BK-2026-002.epub', 'from-slate-800 to-sky-950', 'text-sky-300', '深入探讨数字版权保护（DRM）、2D-DCT 图像盲水印、EPUB 文件结构解析与无服务器防泄露架构。', 1767225600000),
    ('BK-2026-003', '极简设计美学：排版与留白的艺术', '苏晚晴 著', '设计艺术', '196 页', 'ART888', 'source/BK-2026-003.epub', 'from-teal-800 to-cyan-950', 'text-teal-200', '从传统书籍装帧到现代数字阅读器，探索字体层级、色彩克制与呼吸感留白如何重塑阅读体验。', 1767225600000);

-- 插入默认网站顶部公告
INSERT OR IGNORE INTO site_announcements (id, tag, title, content, is_active, sort_order, updated_at, created_at)
VALUES
    ('ANN-DEFAULT-01', '置顶公告', '欢迎来到 Yang的读书日记 · 个人电子书分享空间', '每本图书均提供通用、Kindle、Kobo、多看四种专属优化 EPUB 版本，各格式默认支持下载 5 次。', 1, 10, 1767225600000, 1767225600000),
    ('ANN-DEFAULT-02', '阅读提示', '支持手机、iPad 与电脑多端在线提取阅读', '推荐根据您的阅读设备选择对应的 Kindle、Kobo、多看或通用 EPUB 版本，获得最佳排版体验。', 1, 5, 1767225600000, 1767225600000);