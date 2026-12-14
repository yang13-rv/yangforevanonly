-- =========================================================================
-- Yang的读书日记 · Cloudflare D1 数据库初始化脚本
-- 执行命令: wrangler d1 execute yang-reading-db --remote --file=./schema.sql
-- =========================================================================

CREATE TABLE IF NOT EXISTS qq_whitelist (
    qq TEXT PRIMARY KEY,
    remark TEXT DEFAULT '',
    password_hash TEXT DEFAULT '',
    password_salt TEXT DEFAULT '',
    password_set INTEGER DEFAULT 0,
    reset_requested INTEGER DEFAULT 0,
    reset_requested_at INTEGER,
    password_updated_at INTEGER,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_qq_whitelist_created ON qq_whitelist (created_at DESC);

CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL,
    pages TEXT DEFAULT '未知',
    password TEXT NOT NULL,
    r2_source_key TEXT NOT NULL,
    r2_source_keys TEXT DEFAULT '{}',
    cover_gradient TEXT DEFAULT 'from-sky-700 to-cyan-900',
    accent_color TEXT DEFAULT 'text-sky-200',
    description TEXT DEFAULT '',
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS watermark_tasks (
    task_id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    user_qq TEXT NOT NULL,
    user_email TEXT NOT NULL,
    edition_format TEXT NOT NULL DEFAULT 'general',
    status TEXT NOT NULL DEFAULT 'queued',
    r2_output_key TEXT,
    signature TEXT NOT NULL,
    dct_psnr REAL,
    dct_verified INTEGER DEFAULT 0,
    sha256_hash TEXT,
    file_size INTEGER DEFAULT 0,
    download_count INTEGER DEFAULT 0,
    last_downloaded_at INTEGER,
    error_msg TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id)
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_book_fmt ON watermark_tasks (user_qq, book_id, edition_format, status);

CREATE TABLE IF NOT EXISTS users (
    qq TEXT PRIMARY KEY,
    email TEXT DEFAULT '',
    login_count INTEGER DEFAULT 1,
    download_count INTEGER DEFAULT 0,
    first_login_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_format_quotas (
    user_qq TEXT NOT NULL,
    book_id TEXT NOT NULL,
    edition_format TEXT NOT NULL,
    used_count INTEGER DEFAULT 0,
    max_count INTEGER DEFAULT 5,
    is_allowed INTEGER DEFAULT 1,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_qq, book_id, edition_format)
);
CREATE INDEX IF NOT EXISTS idx_quotas_user ON user_format_quotas (user_qq);

CREATE TABLE IF NOT EXISTS system_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS book_recommendations (
    id TEXT PRIMARY KEY,
    user_qq TEXT NOT NULL,
    user_email TEXT NOT NULL,
    book_title TEXT NOT NULL,
    book_author TEXT DEFAULT '',
    comment TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recommendations_created ON book_recommendations (created_at DESC);

CREATE TABLE IF NOT EXISTS site_announcements (
    id TEXT PRIMARY KEY,
    tag TEXT DEFAULT '网站公告',
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_announcements_active ON site_announcements (is_active, sort_order DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS site_banners (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    image_url TEXT NOT NULL,
    r2_key TEXT DEFAULT '',
    link_url TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_banners_active ON site_banners (is_active, sort_order DESC, updated_at DESC);

INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_at)
VALUES ('quota_defaults', '{"general":{"max":5,"allowed":1},"kindle":{"max":5,"allowed":1},"kobo":{"max":5,"allowed":1},"duokan":{"max":5,"allowed":1}}', 1767225600000);

INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_at)
VALUES ('whitelist_enabled', '1', 1767225600000);

INSERT OR IGNORE INTO qq_whitelist (qq, remark, password_set, created_at)
VALUES
    ('1008611', '初始授权白名单账号', 0, 1767225600000),
    ('88489527', '初始授权白名单账号', 0, 1767225600000);

INSERT OR IGNORE INTO site_announcements (id, tag, title, content, is_active, sort_order, updated_at, created_at)
VALUES
    ('ANN-DEFAULT-01', '置顶公告', '欢迎来到 Yang的读书日记 · 个人电子书分享空间', '每本图书均提供通用、Kindle、Kobo、多看四种专属优化 EPUB 版本，各格式默认支持下载 5 次。', 1, 10, 1767225600000, 1767225600000);

INSERT OR IGNORE INTO books (id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at)
VALUES
    ('BK-2026-001', '深度思考与高效工作法', '林知行 著', '效率与认知', '248 页', 'BOOK2026', 'source/BK-2026-001.epub', 'from-sky-700 to-cyan-900', 'text-sky-200', '系统拆解信息过载时代的注意力管理模型，结合认知心理学提供可落地的深度工作框架。', 1767225600000),
    ('BK-2026-002', '现代 Web 安全与防伪水印实战', '陈墨轩 著', '计算机科学', '312 页', 'DEV1024', 'source/BK-2026-002.epub', 'from-slate-800 to-sky-950', 'text-sky-300', '深入探讨数字版权保护（DRM）、零宽字符隐写术、EPUB 文件结构解析与前后端防泄露架构设计。', 1767225600000),
    ('BK-2026-003', '极简设计美学：排版与留白的艺术', '苏晚晴 著', '设计艺术', '196 页', 'ART888', 'source/BK-2026-003.epub', 'from-teal-800 to-cyan-950', 'text-teal-200', '从传统书籍装帧到现代数字阅读器，探索字体层级、色彩克制与呼吸感留白如何重塑阅读体验。', 1767225600000);