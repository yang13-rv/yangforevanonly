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
