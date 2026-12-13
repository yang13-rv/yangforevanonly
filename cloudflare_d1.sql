-- =========================================================================
-- Yang 水色书房 · Cloudflare D1 数据库初始化脚本
-- 执行命令: wrangler d1 execute moyun-db --file=./schema.sql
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
    password TEXT NOT NULL,            -- 图书提取密码（生产环境可存加盐哈希）
    r2_source_key TEXT NOT NULL,       -- R2 中的源文件路径，如 source/BK-2026-001.epub
    cover_gradient TEXT DEFAULT 'from-sky-700 to-cyan-900',
    accent_color TEXT DEFAULT 'text-sky-200',
    description TEXT DEFAULT '',
    created_at INTEGER NOT NULL
);

-- 3. 水印打标任务队列表（支持按需生成、状态追踪与同用户同书缓存复用）
CREATE TABLE IF NOT EXISTS watermark_tasks (
    task_id TEXT PRIMARY KEY,          -- UUID
    book_id TEXT NOT NULL,
    user_qq TEXT NOT NULL,
    user_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued', -- queued | processing | completed | failed
    r2_output_key TEXT,                -- 打标完成后的 R2 路径，如 outputs/BK-2026-001/123456_taskid.epub
    signature TEXT NOT NULL,           -- 防伪数字签名
    dct_psnr REAL,                     -- DCT 图像水印峰值信噪比（评估画质损耗）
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
CREATE INDEX IF NOT EXISTS idx_tasks_user_book ON watermark_tasks (user_qq, book_id, status);

-- 4. 用户身份与访问统计表（供开发者后台审计登录者身份与频次）
CREATE TABLE IF NOT EXISTS users (
    qq TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    login_count INTEGER DEFAULT 1,
    download_count INTEGER DEFAULT 0,
    first_login_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
);

-- 5. 登录者推荐书籍与评论留言表（comment 为选填）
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

-- 插入示例书籍数据（请先将对应 EPUB 源文件上传至 R2 的 source/ 目录）
INSERT OR IGNORE INTO books (id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at)
VALUES
    ('BK-2026-001', '深度思考与高效工作法', '林知行 著', '效率与认知', '248 页', 'BOOK2026', 'source/BK-2026-001.epub', 'from-sky-700 to-cyan-900', 'text-sky-200', '系统拆解信息过载时代的注意力管理模型，结合认知心理学提供可落地的深度工作框架。', 1767225600000),
    ('BK-2026-002', '现代 Web 安全与防伪水印实战', '陈墨轩 著', '计算机科学', '312 页', 'DEV1024', 'source/BK-2026-002.epub', 'from-slate-800 to-sky-950', 'text-sky-300', '深入探讨数字版权保护（DRM）、2D-DCT 图像盲水印、EPUB 文件结构解析与无服务器防泄露架构。', 1767225600000),
    ('BK-2026-003', '极简设计美学：排版与留白的艺术', '苏晚晴 著', '设计艺术', '196 页', 'ART888', 'source/BK-2026-003.epub', 'from-teal-800 to-cyan-950', 'text-teal-200', '从传统书籍装帧到现代数字阅读器，探索字体层级、色彩克制与呼吸感留白如何重塑阅读体验。', 1767225600000);