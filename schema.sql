CREATE TABLE IF NOT EXISTS email_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    qq TEXT NOT NULL,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_codes_lookup ON email_codes (email, qq, used);

CREATE TABLE IF NOT EXISTS qq_whitelist (
    qq TEXT PRIMARY KEY,
    remark TEXT DEFAULT '',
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

CREATE TABLE IF NOT EXISTS users (
    qq TEXT PRIMARY KEY,
    email TEXT NOT NULL,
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

INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_at)
VALUES ('quota_defaults', '{"general":{"max":5,"allowed":1},"kindle":{"max":5,"allowed":1},"kobo":{"max":5,"allowed":1},"duokan":{"max":5,"allowed":1}}', 1767225600000);

INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_at)
VALUES ('whitelist_enabled', '1', 1767225600000);

INSERT OR IGNORE INTO qq_whitelist (qq, remark, created_at)
VALUES ('1008611', '默认授权测试账号', 1767225600000), ('88489527', '默认授权测试账号', 1767225600000);
