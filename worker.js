const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Webhook-Secret',
};
const VALID_FORMATS = ['general', 'kindle', 'kobo', 'duokan'];
const FORMAT_LABELS = { general: '通用版', kindle: 'Kindle版', kobo: 'Kobo版', duokan: '多看版' };
const DEFAULT_QUOTA_CONFIG = {
    general: { max: 5, allowed: 1 },
    kindle: { max: 5, allowed: 1 },
    kobo: { max: 5, allowed: 1 },
    duokan: { max: 5, allowed: 1 }
};

export default {
    async fetch(request, env, ctx) {
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
        const url = new URL(request.url);
        const path = url.pathname;
        try {
            if (path === '/api/announcements' && request.method === 'GET') return await handleListPublicAnnouncements(env);
            if (path === '/api/banners' && request.method === 'GET') return await handleListPublicBanners(env);
            const bannerFileMatch = path.match(/^\/api\/banners\/file\/([a-zA-Z0-9_-]+)$/);
            if (bannerFileMatch && request.method === 'GET') return await handleServeBannerImage(bannerFileMatch[1], env);

            if (path === '/api/auth/check-qq' && request.method === 'POST') return await handleCheckQQStatus(request, env);
            if (path === '/api/auth/setup-password' && request.method === 'POST') return await handleSetupFirstPassword(request, env);
            if (path === '/api/auth/login' && request.method === 'POST') return await handlePasswordLogin(request, env);
            if (path === '/api/auth/forgot-password' && request.method === 'POST') return await handleForgotPasswordRequest(request, env);

            if (path === '/api/books' && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleListBooks(env);
            }
            const bookQuotaMatch = path.match(/^\/api\/books\/([a-zA-Z0-9_-]+)\/quotas$/);
            if (bookQuotaMatch && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleGetUserBookQuotas(user.qq, bookQuotaMatch[1], env);
            }
            if (path === '/api/tasks/create' && request.method === 'POST') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleCreateTask(request, env, user);
            }
            const taskMatch = path.match(/^\/api\/tasks\/([a-zA-Z0-9-]+)$/);
            if (taskMatch && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleGetTaskStatus(taskMatch[1], env, user);
            }
            if (path === '/api/webhooks/github-callback' && request.method === 'POST') return await handleGithubCallback(request, env);
            if (path === '/api/internal/files' && request.method === 'GET') return await handleInternalGetFile(request, env);
            if (path === '/api/internal/files' && request.method === 'POST') return await handleInternalPutFile(request, env);
            const downloadMatch = path.match(/^\/api\/download\/([a-zA-Z0-9-]+)$/);
            if (downloadMatch && request.method === 'GET') return await handleDownloadD1File(request, downloadMatch[1], env);

            if (path === '/api/admin/login' && request.method === 'POST') return await handleAdminLogin(request, env);
            if (path === '/api/admin/dashboard' && request.method === 'GET') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminDashboard(env);
            }
            if (path === '/api/admin/quotas/uniform' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminUniformQuotas(request, env);
            }
            if (path === '/api/admin/quotas/user' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminUpdateUserQuota(request, env);
            }
            if (path === '/api/admin/whitelist/batch' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminBatchImportWhitelist(request, env);
            }
            if (path === '/api/admin/whitelist/toggle' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminToggleWhitelist(request, env);
            }
            if (path === '/api/admin/whitelist' && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminClearWhitelist(env);
            }
            const adminWlDelMatch = path.match(/^\/api\/admin\/whitelist\/([0-9]+)$/);
            if (adminWlDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminDeleteWhitelistQQ(adminWlDelMatch[1], env);
            }
            const adminResetPwdMatch = path.match(/^\/api\/admin\/whitelist\/([0-9]+)\/reset-password$/);
            if (adminResetPwdMatch && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminResetUserPassword(adminResetPwdMatch[1], env);
            }
            if (path === '/api/admin/books' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminAddBook(request, env);
            }
            const adminBookFilesMatch = path.match(/^\/api\/admin\/books\/([a-zA-Z0-9_-]+)\/files$/);
            if (adminBookFilesMatch && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminUpdateBookFiles(adminBookFilesMatch[1], request, env);
            }
            const adminBookMatch = path.match(/^\/api\/admin\/books\/([a-zA-Z0-9_-]+)$/);
            if (adminBookMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminDeleteBook(adminBookMatch[1], env);
            }
            if (path === '/api/recommendations' && request.method === 'POST') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '请先登录后再提交推荐或评论' }, 401);
                return await handleCreateRecommendation(request, env, user);
            }
            const adminRecPatchMatch = path.match(/^\/api\/admin\/recommendations\/([a-zA-Z0-9_-]+)$/);
            if (adminRecPatchMatch && request.method === 'PATCH') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleUpdateRecommendationStatus(adminRecPatchMatch[1], request, env);
            }
            const adminRecDelMatch = path.match(/^\/api\/admin\/recommendations\/([a-zA-Z0-9_-]+)$/);
            if (adminRecDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleDeleteRecommendation(adminRecDelMatch[1], env);
            }
            if (path === '/api/admin/announcements' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminCreateAnnouncement(request, env);
            }
            const adminAnnPatchMatch = path.match(/^\/api\/admin\/announcements\/([a-zA-Z0-9_-]+)$/);
            if (adminAnnPatchMatch && request.method === 'PATCH') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminUpdateAnnouncement(adminAnnPatchMatch[1], request, env);
            }
            const adminAnnDelMatch = path.match(/^\/api\/admin\/announcements\/([a-zA-Z0-9_-]+)$/);
            if (adminAnnDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminDeleteAnnouncement(adminAnnDelMatch[1], env);
            }
            if (path === '/api/admin/banners' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminCreateBanner(request, env);
            }
            const adminBannerEditMatch = path.match(/^\/api\/admin\/banners\/([a-zA-Z0-9_-]+)$/);
            if (adminBannerEditMatch && (request.method === 'PATCH' || request.method === 'POST')) {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminUpdateBanner(adminBannerEditMatch[1], request, env);
            }
            const adminBannerDelMatch = path.match(/^\/api\/admin\/banners\/([a-zA-Z0-9_-]+)$/);
            if (adminBannerDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminDeleteBanner(adminBannerDelMatch[1], env);
            }

            return jsonResponse({ error: 'API 路径不存在' }, 404);
        } catch (err) {
            return jsonResponse({ error: err.message || '服务器内部错误' }, 500);
        }
    }
};

async function isWhitelistEnabled(env) {
    try {
        const row = await env.DB.prepare('SELECT setting_value FROM system_settings WHERE setting_key = ?').bind('whitelist_enabled').first();
        if (row && (row.setting_value === '0' || row.setting_value === 'false')) return false;
    } catch (e) {}
    return true;
}

async function hashUserPassword(password, salt) {
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(`YANG-PWD::${salt}::${password}`));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function handleCheckQQStatus(request, env) {
    const { qq } = await request.json();
    const cleanQq = String(qq || '').trim();
    if (!/^[1-9][0-9]{4,11}$/.test(cleanQq)) return jsonResponse({ error: '请输入有效的 5~12 位 QQ 号码' }, 400);
    const wlEnabled = await isWhitelistEnabled(env);
    const row = await env.DB.prepare('SELECT qq, password_set, reset_requested FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(cleanQq).first();
    if (wlEnabled && !row) return jsonResponse({ ok: true, whitelisted: false, passwordSet: false });
    return jsonResponse({
        ok: true,
        whitelisted: true,
        passwordSet: Boolean(row && Number(row.password_set) === 1),
        resetRequested: Boolean(row && Number(row.reset_requested) === 1)
    });
}

async function handleSetupFirstPassword(request, env) {
    const { qq, password } = await request.json();
    const cleanQq = String(qq || '').trim();
    const rawPwd = String(password || '');
    if (!/^[1-9][0-9]{4,11}$/.test(cleanQq)) return jsonResponse({ error: '请输入有效的 5~12 位 QQ 号码' }, 400);
    if (rawPwd.length < 6 || rawPwd.length > 32) return jsonResponse({ error: '个人登录密码长度需为 6~32 位字符' }, 400);

    const wlEnabled = await isWhitelistEnabled(env);
    const row = await env.DB.prepare('SELECT qq, password_set FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(cleanQq).first();
    if (wlEnabled && !row) return jsonResponse({ error: '您的 QQ 号码不在授权白名单内，无法登录本网站' }, 403);
    if (row && Number(row.password_set) === 1) return jsonResponse({ error: '该 QQ 号已设置过个人密码，请直接输入密码登录；如遗忘请点击“忘记密码”申请重置' }, 409);

    const now = Date.now();
    const salt = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const pwdHash = await hashUserPassword(rawPwd, salt);
    const defaultEmail = `${cleanQq}@qq.com`;

    await env.DB.batch([
        env.DB.prepare(`
            INSERT INTO qq_whitelist (qq, remark, password_hash, password_salt, password_set, reset_requested, reset_requested_at, password_updated_at, created_at)
            VALUES (?, '', ?, ?, 1, 0, NULL, ?, ?)
            ON CONFLICT(qq) DO UPDATE SET
                password_hash = excluded.password_hash,
                password_salt = excluded.password_salt,
                password_set = 1,
                reset_requested = 0,
                reset_requested_at = NULL,
                password_updated_at = excluded.password_updated_at
        `).bind(cleanQq, pwdHash, salt, now, now),
        env.DB.prepare(`
            INSERT INTO users (qq, email, login_count, download_count, first_login_at, last_login_at)
            VALUES (?, ?, 1, 0, ?, ?)
            ON CONFLICT(qq) DO UPDATE SET
                login_count = users.login_count + 1,
                last_login_at = excluded.last_login_at
        `).bind(cleanQq, defaultEmail, now, now)
    ]);

    const token = await signJWT({ qq: cleanQq, email: defaultEmail, exp: Math.floor(now / 1000) + 86400 }, env.JWT_SECRET);
    return jsonResponse({ ok: true, token, user: { qq: cleanQq, email: defaultEmail } });
}

async function handlePasswordLogin(request, env) {
    const { qq, password } = await request.json();
    const cleanQq = String(qq || '').trim();
    const rawPwd = String(password || '');
    if (!/^[1-9][0-9]{4,11}$/.test(cleanQq)) return jsonResponse({ error: '请输入有效的 5~12 位 QQ 号码' }, 400);
    if (!rawPwd) return jsonResponse({ error: '请输入个人登录密码' }, 400);

    const wlEnabled = await isWhitelistEnabled(env);
    const row = await env.DB.prepare('SELECT qq, password_hash, password_salt, password_set FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(cleanQq).first();
    if (wlEnabled && !row) return jsonResponse({ error: '您的 QQ 号码不在授权白名单内，无法登录本网站' }, 403);
    if (!row || Number(row.password_set) !== 1 || !row.password_hash) {
        return jsonResponse({ error: '该白名单 QQ 尚未设置个人密码（或已被管理员重置），请先设置个人登录密码', needSetup: true }, 403);
    }

    const computedHash = await hashUserPassword(rawPwd, row.password_salt || '');
    if (computedHash !== row.password_hash) return jsonResponse({ error: '登录密码错误，请核对后重试（如遗忘可点击下方“忘记密码”）' }, 401);

    const now = Date.now();
    const defaultEmail = `${cleanQq}@qq.com`;
    await env.DB.prepare(`
        INSERT INTO users (qq, email, login_count, download_count, first_login_at, last_login_at)
        VALUES (?, ?, 1, 0, ?, ?)
        ON CONFLICT(qq) DO UPDATE SET
            login_count = users.login_count + 1,
            last_login_at = excluded.last_login_at
    `).bind(cleanQq, defaultEmail, now, now).run();

    const token = await signJWT({ qq: cleanQq, email: defaultEmail, exp: Math.floor(now / 1000) + 86400 }, env.JWT_SECRET);
    return jsonResponse({ ok: true, token, user: { qq: cleanQq, email: defaultEmail } });
}

async function handleForgotPasswordRequest(request, env) {
    const { qq } = await request.json();
    const cleanQq = String(qq || '').trim();
    if (!/^[1-9][0-9]{4,11}$/.test(cleanQq)) return jsonResponse({ error: '请输入有效的 5~12 位 QQ 号码' }, 400);

    const row = await env.DB.prepare('SELECT qq, password_set FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(cleanQq).first();
    if (!row) return jsonResponse({ error: '该 QQ 号码不在授权白名单内，无法提交重置申请' }, 403);
    if (Number(row.password_set) !== 1) return jsonResponse({ error: '该账号当前尚未设置密码（或已被重置），您可直接在登录页设置新的个人密码' }, 400);

    await env.DB.prepare('UPDATE qq_whitelist SET reset_requested = 1, reset_requested_at = ? WHERE qq = ?').bind(Date.now(), cleanQq).run();
    return jsonResponse({ ok: true, message: '已向开发者后台提交密码重置申请，管理员重置后您即可重新设置个人密码' });
}

function parseBatchWhitelistInput(rawText, defaultRemark = '') {
    const validMap = new Map();
    let invalidCount = 0;
    for (const line of String(rawText || '').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const commaParts = trimmed.split(/[,，;；\t|]+/).map(s => s.trim()).filter(Boolean);
        if (commaParts.length > 1) {
            if (/^[1-9][0-9]{4,11}$/.test(commaParts[0]) && !/^[0-9]+$/.test(commaParts[1])) {
                validMap.set(commaParts[0], commaParts.slice(1).join(' ') || defaultRemark);
            } else {
                for (const token of commaParts) {
                    if (/^[1-9][0-9]{4,11}$/.test(token)) {
                        if (!validMap.has(token)) validMap.set(token, defaultRemark);
                    } else invalidCount++;
                }
            }
        } else {
            const spaceParts = trimmed.split(/\s+/);
            if (spaceParts.length >= 2 && /^[1-9][0-9]{4,11}$/.test(spaceParts[0]) && !/^[0-9]+$/.test(spaceParts[1])) {
                validMap.set(spaceParts[0], spaceParts.slice(1).join(' ') || defaultRemark);
            } else {
                for (const token of spaceParts) {
                    if (/^[1-9][0-9]{4,11}$/.test(token)) {
                        if (!validMap.has(token)) validMap.set(token, defaultRemark);
                    } else invalidCount++;
                }
            }
        }
    }
    return { entries: Array.from(validMap.entries()).map(([qq, remark]) => ({ qq, remark })), invalidCount };
}

async function getGlobalQuotaDefaults(env) {
    try {
        const row = await env.DB.prepare('SELECT setting_value FROM system_settings WHERE setting_key = ?').bind('quota_defaults').first();
        if (row && row.setting_value) {
            const parsed = JSON.parse(row.setting_value);
            const result = {};
            for (const fmt of VALID_FORMATS) {
                result[fmt] = {
                    max: Number.isFinite(Number(parsed[fmt]?.max)) ? Math.max(0, Number(parsed[fmt].max)) : 5,
                    allowed: parsed[fmt]?.allowed === 0 || parsed[fmt]?.allowed === false ? 0 : 1
                };
            }
            return result;
        }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_QUOTA_CONFIG));
}

async function resolveUserBookQuotas(userQq, bookId, env) {
    const globalDefaults = await getGlobalQuotaDefaults(env);
    const { results } = await env.DB.prepare('SELECT book_id, edition_format, used_count, max_count, is_allowed FROM user_format_quotas WHERE user_qq = ? AND book_id IN (?, ?)').bind(userQq, '*', bookId).all();
    const userGlobalMap = {}, bookSpecificMap = {};
    for (const r of (results || [])) {
        if (r.book_id === '*') userGlobalMap[r.edition_format] = r;
        else if (r.book_id === bookId) bookSpecificMap[r.edition_format] = r;
    }
    const quotas = {};
    for (const fmt of VALID_FORMATS) {
        const gDef = globalDefaults[fmt] || { max: 5, allowed: 1 }, uDef = userGlobalMap[fmt], bRec = bookSpecificMap[fmt];
        const maxCount = bRec ? Number(bRec.max_count) : (uDef ? Number(uDef.max_count) : gDef.max);
        const usedCount = bRec ? Number(bRec.used_count) : 0;
        const allowed = bRec ? Number(bRec.is_allowed) === 1 : (uDef ? Number(uDef.is_allowed) === 1 : gDef.allowed === 1);
        quotas[fmt] = {
            format: fmt,
            label: FORMAT_LABELS[fmt],
            used: usedCount,
            max: maxCount,
            remaining: allowed ? Math.max(0, maxCount - usedCount) : 0,
            allowed
        };
    }
    return quotas;
}

async function handleListPublicAnnouncements(env) {
    const { results } = await env.DB.prepare('SELECT id, tag, title, content, is_active, sort_order, updated_at, created_at FROM site_announcements WHERE is_active = 1 ORDER BY sort_order DESC, updated_at DESC LIMIT 20').all();
    return jsonResponse({ ok: true, announcements: results || [] });
}

async function handleListPublicBanners(env) {
    const { results } = await env.DB.prepare('SELECT id, title, image_url, link_url, is_active, sort_order, updated_at FROM site_banners WHERE is_active = 1 ORDER BY sort_order DESC, updated_at DESC LIMIT 20').all();
    return jsonResponse({ ok: true, banners: results || [] });
}

async function handleServeBannerImage(bannerId, env) {
    const banner = await env.DB.prepare('SELECT r2_key FROM site_banners WHERE id = ?').bind(bannerId).first();
    if (!banner || !banner.r2_key) return new Response('Not found', { status: 404, headers: CORS_HEADERS });
    const fileObj = await readFileFromD1(env, banner.r2_key);
    if (!fileObj) return new Response('Missing', { status: 404, headers: CORS_HEADERS });
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', fileObj.contentType || 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=3600');
    return new Response(fileObj.body, { status: 200, headers });
}

async function handleListBooks(env) {
    const { results } = await env.DB.prepare('SELECT id, title, author, category, pages, cover_gradient, accent_color, description FROM books ORDER BY created_at DESC').all();
    return jsonResponse({ ok: true, books: results || [] });
}

async function handleGetUserBookQuotas(userQq, bookId, env) {
    return jsonResponse({ ok: true, bookId, quotas: await resolveUserBookQuotas(userQq, bookId, env) });
}

async function handleCreateTask(request, env, user) {
    const { bookId, password, editionFormat = 'general' } = await request.json();
    const fmt = VALID_FORMATS.includes(editionFormat) ? editionFormat : 'general';
    const book = await env.DB.prepare('SELECT * FROM books WHERE id = ?').bind(bookId).first();
    if (!book) return jsonResponse({ error: '未找到指定图书' }, 404);
    if (book.password !== password) return jsonResponse({ error: '图书提取密码错误' }, 403);

    const quotas = await resolveUserBookQuotas(user.qq, bookId, env);
    if (!quotas[fmt].allowed || quotas[fmt].remaining <= 0) {
        return jsonResponse({ error: '该版本格式已达下载上限或被禁用' }, 403);
    }

    const existing = await env.DB.prepare(`SELECT * FROM watermark_tasks WHERE book_id = ? AND user_qq = ? AND edition_format = ? AND status IN ('queued', 'processing', 'completed') ORDER BY created_at DESC LIMIT 1`).bind(bookId, user.qq, fmt).first();
    if (existing) {
        return jsonResponse({ ok: true, reused: true, taskId: existing.task_id, editionFormat: fmt, status: existing.status, signature: existing.signature, quotas });
    }

    const taskId = crypto.randomUUID(), now = Date.now();
    const signature = await generateHmacSignature(`${user.qq}:${book.id}:${fmt}:${now}`, env.JWT_SECRET);
    const outputKey = `outputs/${book.id}/${user.qq}_${fmt}_${taskId}.epub`;

    let sourceKeysMap = {};
    try { sourceKeysMap = JSON.parse(book.r2_source_keys || '{}'); } catch (e) {}
    const targetSourceKey = sourceKeysMap[fmt] || sourceKeysMap.general || Object.values(sourceKeysMap)[0] || book.r2_source_key;

    await env.DB.prepare(`INSERT INTO watermark_tasks (task_id, book_id, user_qq, user_email, edition_format, status, r2_output_key, signature, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)`).bind(taskId, book.id, user.qq, user.email || `${user.qq}@qq.com`, fmt, outputKey, signature, now, now).run();

    const ghRes = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Yang-Cloudflare-Worker',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            event_type: 'epub-watermark-job',
            client_payload: {
                task_id: taskId,
                book_id: book.id,
                edition_format: fmt,
                source_key: targetSourceKey,
                output_key: outputKey,
                user_qq: user.qq,
                user_email: user.email || `${user.qq}@qq.com`,
                signature,
                timestamp: now,
                storage_api_url: `${new URL(request.url).origin}/api/internal/files`,
                callback_url: `${new URL(request.url).origin}/api/webhooks/github-callback`
            }
        })
    });
    if (!ghRes.ok) return jsonResponse({ error: '触发后台打标流水线失败，请检查 GITHUB_TOKEN 与 GITHUB_REPO 配置' }, 502);
    return jsonResponse({ ok: true, reused: false, taskId, editionFormat: fmt, status: 'queued', signature, quotas });
}

async function handleInternalGetFile(request, env) {
    if (!env.WEBHOOK_SECRET || request.headers.get('X-Webhook-Secret') !== env.WEBHOOK_SECRET) {
        return jsonResponse({ error: '密钥错误' }, 401);
    }
    const key = new URL(request.url).searchParams.get('key') || '';
    if (!key) return jsonResponse({ error: '缺少 file key' }, 400);
    const fileObj = await readFileFromD1(env, key);
    if (!fileObj) return jsonResponse({ error: '未找到对应的电子书源文件，请先在开发者后台上传该书的 .epub 文件' }, 404);
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', fileObj.contentType || 'application/octet-stream');
    return new Response(fileObj.body, { status: 200, headers });
}

async function handleInternalPutFile(request, env) {
    if (!env.WEBHOOK_SECRET || request.headers.get('X-Webhook-Secret') !== env.WEBHOOK_SECRET) {
        return jsonResponse({ error: '密钥错误' }, 401);
    }
    const key = new URL(request.url).searchParams.get('key') || '';
    if (!key) return jsonResponse({ error: '缺少 file key' }, 400);
    const buf = await request.arrayBuffer();
    const contentType = request.headers.get('Content-Type') || 'application/epub+zip';
    await saveFileToD1(env, key, buf, contentType);
    return jsonResponse({ ok: true, key, size: buf.byteLength });
}

async function handleGetTaskStatus(taskId, env, user) {
    const task = await env.DB.prepare('SELECT * FROM watermark_tasks WHERE task_id = ? AND user_qq = ?').bind(taskId, user.qq).first();
    if (!task) return jsonResponse({ error: '未找到任务' }, 404);
    return jsonResponse({
        ok: true,
        task: {
            taskId: task.task_id,
            editionFormat: task.edition_format,
            status: task.status,
            signature: task.signature,
            dctPsnr: task.dct_psnr,
            errorMsg: task.error_msg,
            downloadUrl: task.status === 'completed' ? `/api/download/${task.task_id}` : null
        }
    });
}

async function handleGithubCallback(request, env) {
    if (!env.WEBHOOK_SECRET || request.headers.get('X-Webhook-Secret') !== env.WEBHOOK_SECRET) {
        return jsonResponse({ error: '密钥错误' }, 401);
    }
    const { task_id, status, dct_psnr, dct_verified, sha256_hash, file_size, error_msg } = await request.json();
    await env.DB.prepare(`UPDATE watermark_tasks SET status = ?, dct_psnr = COALESCE(?, dct_psnr), dct_verified = COALESCE(?, dct_verified), sha256_hash = COALESCE(?, sha256_hash), file_size = COALESCE(?, file_size), error_msg = COALESCE(?, error_msg), updated_at = ? WHERE task_id = ?`).bind(status, dct_psnr ?? null, dct_verified !== undefined ? (dct_verified ? 1 : 0) : null, sha256_hash ?? null, file_size ?? null, error_msg ?? null, Date.now(), task_id).run();
    return jsonResponse({ ok: true });
}

async function handleDownloadD1File(request, taskId, env) {
    const url = new URL(request.url);
    const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '') || url.searchParams.get('token');
    const user = await verifyJWT(token, env.JWT_SECRET);
    if (!user) return jsonResponse({ error: '未授权' }, 401);

    const task = await env.DB.prepare(`SELECT t.*, b.title AS book_title FROM watermark_tasks t LEFT JOIN books b ON t.book_id = b.id WHERE t.task_id = ? AND t.user_qq = ?`).bind(taskId, user.qq).first();
    if (!task || task.status !== 'completed') return jsonResponse({ error: '文件未就绪' }, 404);

    const fileObj = await readFileFromD1(env, task.r2_output_key);
    if (!fileObj) return jsonResponse({ error: '文件不存在或已清理' }, 404);

    const fmt = task.edition_format || 'general', now = Date.now();
    await env.DB.batch([
        env.DB.prepare('UPDATE watermark_tasks SET download_count = download_count + 1, last_downloaded_at = ? WHERE task_id = ?').bind(now, taskId),
        env.DB.prepare('UPDATE users SET download_count = download_count + 1 WHERE qq = ?').bind(user.qq),
        env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, ?, ?, 1, 5, 1, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET used_count = user_format_quotas.used_count + 1, updated_at = excluded.updated_at`).bind(user.qq, task.book_id, fmt, now)
    ]);

    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', 'application/epub+zip');
    headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${task.book_title || task.book_id}_${FORMAT_LABELS[fmt]}_${user.qq}.epub`)}`);
    return new Response(fileObj.body, { status: 200, headers });
}

async function handleAdminLogin(request, env) {
    const { password } = await request.json();
    if (password !== (env.ADMIN_PASSWORD || 'Yangang@520')) {
        return jsonResponse({ error: '开发者密码错误' }, 403);
    }
    return jsonResponse({
        ok: true,
        token: await signJWT({ role: 'admin', exp: Math.floor(Date.now() / 1000) + 43200 }, env.JWT_SECRET)
    });
}

async function handleAdminDashboard(env) {
    const [usersRes, tasksRes, booksRes, recsRes, annsRes, bannersRes, quotasRes, whitelistRes, quotaDefaults, wlEnabled] = await Promise.all([
        env.DB.prepare('SELECT * FROM users ORDER BY last_login_at DESC LIMIT 200').all(),
        env.DB.prepare(`SELECT t.task_id, t.book_id, b.title AS book_title, t.user_qq, t.user_email, t.edition_format, t.status, t.signature, t.dct_verified, t.download_count, t.created_at, t.last_downloaded_at FROM watermark_tasks t LEFT JOIN books b ON t.book_id = b.id ORDER BY COALESCE(t.last_downloaded_at, t.created_at) DESC LIMIT 300`).all(),
        env.DB.prepare('SELECT id, title, author, category, pages, password, r2_source_key, r2_source_keys, cover_gradient, accent_color, description, created_at FROM books ORDER BY created_at DESC').all(),
        env.DB.prepare('SELECT * FROM book_recommendations ORDER BY created_at DESC LIMIT 200').all(),
        env.DB.prepare('SELECT * FROM site_announcements ORDER BY sort_order DESC, updated_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM site_banners ORDER BY sort_order DESC, updated_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM user_format_quotas ORDER BY updated_at DESC LIMIT 1000').all(),
        env.DB.prepare('SELECT qq, remark, password_set, reset_requested, reset_requested_at, password_updated_at, created_at FROM qq_whitelist ORDER BY reset_requested DESC, created_at DESC LIMIT 3000').all(),
        getGlobalQuotaDefaults(env),
        isWhitelistEnabled(env)
    ]);
    const users = usersRes.results || [], records = tasksRes.results || [], whitelist = whitelistRes.results || [];
    return jsonResponse({
        ok: true,
        stats: {
            uniqueUsers: users.length,
            totalLogins: users.reduce((s, u) => s + (u.login_count || 0), 0),
            totalDownloads: records.reduce((s, r) => s + (r.download_count || 0), 0),
            totalTasks: records.length,
            totalRecommendations: (recsRes.results || []).length,
            whitelistCount: whitelist.length
        },
        users,
        records,
        books: booksRes.results || [],
        recommendations: recsRes.results || [],
        announcements: annsRes.results || [],
        banners: bannersRes.results || [],
        quotas: quotasRes.results || [],
        quotaDefaults,
        whitelist,
        whitelistEnabled: wlEnabled
    });
}

async function handleAdminUniformQuotas(request, env) {
    const { defaults, applyMaxToAll = true, resetUsedAll = false } = await request.json();
    const now = Date.now(), cur = await getGlobalQuotaDefaults(env);
    for (const fmt of VALID_FORMATS) {
        if (defaults?.[fmt]) {
            cur[fmt].max = Math.max(0, Number(defaults[fmt].max));
            cur[fmt].allowed = defaults[fmt].allowed ? 1 : 0;
        }
    }
    const stmts = [
        env.DB.prepare(`INSERT INTO system_settings (setting_key, setting_value, updated_at) VALUES ('quota_defaults', ?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`).bind(JSON.stringify(cur), now)
    ];
    if (applyMaxToAll) {
        for (const fmt of VALID_FORMATS) {
            stmts.push(env.DB.prepare('UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ? WHERE edition_format = ?').bind(cur[fmt].max, cur[fmt].allowed, now, fmt));
        }
    }
    if (resetUsedAll) {
        stmts.push(env.DB.prepare('UPDATE user_format_quotas SET used_count = 0, updated_at = ?').bind(now));
    }
    await env.DB.batch(stmts);
    return jsonResponse({ ok: true });
}

async function handleAdminUpdateUserQuota(request, env) {
    const { userQq, userDefaults, syncUserDefaultsToBooks, bookId, formatQuotas } = await request.json();
    const now = Date.now(), stmts = [];
    if (userDefaults) {
        for (const fmt of VALID_FORMATS) {
            if (userDefaults[fmt]) {
                stmts.push(env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, '*', ?, 0, ?, ?, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET max_count = excluded.max_count, is_allowed = excluded.is_allowed, updated_at = excluded.updated_at`).bind(userQq, fmt, Number(userDefaults[fmt].max), userDefaults[fmt].allowed ? 1 : 0, now));
                if (syncUserDefaultsToBooks) {
                    stmts.push(env.DB.prepare(`UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ? WHERE user_qq = ? AND book_id != '*' AND edition_format = ?`).bind(Number(userDefaults[fmt].max), userDefaults[fmt].allowed ? 1 : 0, now, userQq, fmt));
                }
            }
        }
    }
    if (bookId && formatQuotas) {
        for (const fmt of VALID_FORMATS) {
            if (formatQuotas[fmt]) {
                stmts.push(env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET used_count = excluded.used_count, max_count = excluded.max_count, is_allowed = excluded.is_allowed, updated_at = excluded.updated_at`).bind(userQq, bookId, fmt, Number(formatQuotas[fmt].used), Number(formatQuotas[fmt].max), formatQuotas[fmt].allowed ? 1 : 0, now));
            }
        }
    }
    if (stmts.length) await env.DB.batch(stmts);
    return jsonResponse({ ok: true });
}

async function handleAdminBatchImportWhitelist(request, env) {
    const { rawText = '', defaultRemark = '', mode = 'append' } = await request.json();
    const { entries, invalidCount } = parseBatchWhitelistInput(rawText, defaultRemark);
    if (!entries.length) return jsonResponse({ error: '未识别到有效的 5~12 位 QQ 号码' }, 400);
    const now = Date.now(), stmts = mode === 'replace' ? [env.DB.prepare('DELETE FROM qq_whitelist')] : [];
    for (const item of entries) {
        stmts.push(env.DB.prepare(`INSERT INTO qq_whitelist (qq, remark, password_set, created_at) VALUES (?, ?, 0, ?) ON CONFLICT(qq) DO UPDATE SET remark = CASE WHEN excluded.remark != '' THEN excluded.remark ELSE qq_whitelist.remark END`).bind(item.qq, item.remark || '', now));
    }
    for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
    return jsonResponse({ ok: true, importedCount: entries.length, invalidCount });
}

async function handleAdminToggleWhitelist(request, env) {
    const { enabled } = await request.json();
    await env.DB.prepare(`INSERT INTO system_settings (setting_key, setting_value, updated_at) VALUES ('whitelist_enabled', ?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`).bind(enabled ? '1' : '0', Date.now()).run();
    return jsonResponse({ ok: true });
}

async function handleAdminClearWhitelist(env) {
    await env.DB.prepare('DELETE FROM qq_whitelist').run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteWhitelistQQ(qq, env) {
    await env.DB.prepare('DELETE FROM qq_whitelist WHERE qq = ?').bind(qq).run();
    return jsonResponse({ ok: true, deletedQq: qq });
}

async function handleAdminResetUserPassword(qq, env) {
    const existing = await env.DB.prepare('SELECT qq FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(qq).first();
    if (!existing) return jsonResponse({ error: '白名单中未找到该 QQ 号码' }, 404);
    await env.DB.prepare(`UPDATE qq_whitelist SET password_hash = '', password_salt = '', password_set = 0, reset_requested = 0, reset_requested_at = NULL, password_updated_at = ? WHERE qq = ?`).bind(Date.now(), qq).run();
    return jsonResponse({ ok: true, resetQq: qq });
}

async function handleAdminAddBook(request, env) {
    const fd = await request.formData();
    const title = (fd.get('title') || '').toString().trim();
    const password = (fd.get('password') || '').toString().trim();
    if (!title || !password) return jsonResponse({ error: '缺少必填书名或提取密码' }, 400);

    const bookId = `BK-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const sourceKeysMap = {};
    let totalBytes = 0;

    for (const fmt of VALID_FORMATS) {
        const fileObj = fd.get(`epubFile_${fmt}`);
        if (fileObj && typeof fileObj.arrayBuffer === 'function' && fileObj.size > 0) {
            const key = `source/${bookId}_${fmt}.epub`;
            await saveFileToD1(env, key, await fileObj.arrayBuffer(), 'application/epub+zip');
            sourceKeysMap[fmt] = key;
            totalBytes += fileObj.size;
        }
    }

    if (Object.keys(sourceKeysMap).length === 0) {
        const fallbackFile = fd.get('epubFile');
        if (!fallbackFile || fallbackFile.size === 0) {
            return jsonResponse({ error: '请至少上传一个版本的 .epub 电子书文件' }, 400);
        }
        const key = `source/${bookId}_general.epub`;
        await saveFileToD1(env, key, await fallbackFile.arrayBuffer(), 'application/epub+zip');
        sourceKeysMap.general = key;
        totalBytes += fallbackFile.size;
    }

    const primaryKey = sourceKeysMap.general || Object.values(sourceKeysMap)[0];
    const pagesText = (fd.get('pages') || `${Math.max(1, Math.round(totalBytes / 1024))} KB`).toString();

    await env.DB.prepare(`INSERT INTO books (id, title, author, category, pages, password, r2_source_key, r2_source_keys, cover_gradient, accent_color, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
        bookId,
        title,
        (fd.get('author') || '佚名 著').toString(),
        (fd.get('category') || '精选电子书').toString(),
        pagesText,
        password,
        primaryKey,
        JSON.stringify(sourceKeysMap),
        (fd.get('coverGradient') || 'from-sky-700 to-cyan-900').toString(),
        (fd.get('accentColor') || 'text-sky-200').toString(),
        (fd.get('description') || '').toString(),
        Date.now()
    ).run();
    return jsonResponse({ ok: true, bookId, sourceKeys: sourceKeysMap });
}

async function handleAdminUpdateBookFiles(bookId, request, env) {
    const book = await env.DB.prepare('SELECT id, r2_source_key, r2_source_keys FROM books WHERE id = ?').bind(bookId).first();
    if (!book) return jsonResponse({ error: '未找到指定书籍' }, 404);

    let sourceKeysMap = {};
    try { sourceKeysMap = JSON.parse(book.r2_source_keys || '{}'); } catch (e) {}

    const fd = await request.formData();
    let updatedCount = 0;

    for (const fmt of VALID_FORMATS) {
        const removeFlag = fd.get(`remove_${fmt}`);
        const fileObj = fd.get(`epubFile_${fmt}`);

        if (removeFlag === '1' && sourceKeysMap[fmt]) {
            await deleteFileFromD1(env, sourceKeysMap[fmt]);
            delete sourceKeysMap[fmt];
            updatedCount++;
        } else if (fileObj && typeof fileObj.arrayBuffer === 'function' && fileObj.size > 0) {
            const key = `source/${bookId}_${fmt}.epub`;
            await saveFileToD1(env, key, await fileObj.arrayBuffer(), 'application/epub+zip');
            sourceKeysMap[fmt] = key;
            updatedCount++;
        }
    }

    if (updatedCount === 0) return jsonResponse({ error: '未检测到任何版本文件变更' }, 400);

    const primaryKey = sourceKeysMap.general || Object.values(sourceKeysMap)[0] || book.r2_source_key;
    await env.DB.prepare('UPDATE books SET r2_source_key = ?, r2_source_keys = ? WHERE id = ?')
        .bind(primaryKey, JSON.stringify(sourceKeysMap), bookId)
        .run();

    return jsonResponse({ ok: true, bookId, sourceKeys: sourceKeysMap });
}

async function handleAdminDeleteBook(bookId, env) {
    const b = await env.DB.prepare('SELECT r2_source_key, r2_source_keys FROM books WHERE id = ?').bind(bookId).first();
    if (b) {
        const keysToDelete = new Set();
        if (b.r2_source_key) keysToDelete.add(b.r2_source_key);
        try {
            const parsed = JSON.parse(b.r2_source_keys || '{}');
            Object.values(parsed).forEach(k => { if (k) keysToDelete.add(k); });
        } catch (e) {}
        for (const k of keysToDelete) await deleteFileFromD1(env, k);
    }
    await env.DB.batch([
        env.DB.prepare('DELETE FROM user_format_quotas WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM watermark_tasks WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM books WHERE id = ?').bind(bookId)
    ]);
    return jsonResponse({ ok: true });
}

async function handleCreateRecommendation(request, env, user) {
    const { bookTitle, bookAuthor = '', comment = '' } = await request.json();
    if (!String(bookTitle || '').trim()) return jsonResponse({ error: '请填写推荐书名' }, 400);
    const id = `REC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, now = Date.now();
    await env.DB.prepare(`INSERT INTO book_recommendations (id, user_qq, user_email, book_title, book_author, comment, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`).bind(id, user.qq, user.email || `${user.qq}@qq.com`, bookTitle.trim(), bookAuthor.trim(), comment.trim(), now).run();
    return jsonResponse({ ok: true, recommendation: { id, user_qq: user.qq, user_email: user.email || `${user.qq}@qq.com`, book_title: bookTitle.trim(), book_author: bookAuthor.trim(), comment: comment.trim(), status: 'pending', created_at: now } });
}

async function handleUpdateRecommendationStatus(id, request, env) {
    const { status } = await request.json();
    await env.DB.prepare('UPDATE book_recommendations SET status = ? WHERE id = ?').bind(status, id).run();
    return jsonResponse({ ok: true });
}

async function handleDeleteRecommendation(id, env) {
    await env.DB.prepare('DELETE FROM book_recommendations WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
}

async function handleAdminCreateAnnouncement(request, env) {
    const { tag, title, content, is_active, sort_order } = await request.json();
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO site_announcements (id, tag, title, content, is_active, sort_order, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(`ANN-${crypto.randomUUID().slice(0, 8)}`, tag || '网站公告', title, content || '', is_active ? 1 : 0, Number(sort_order) || 0, now, now).run();
    return jsonResponse({ ok: true });
}

async function handleAdminUpdateAnnouncement(id, request, env) {
    const b = await request.json();
    await env.DB.prepare('UPDATE site_announcements SET tag = COALESCE(?, tag), title = COALESCE(?, title), content = COALESCE(?, content), sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?').bind(
        b.tag ?? null,
        b.title ?? null,
        b.content ?? null,
        b.sort_order !== undefined ? Number(b.sort_order) : null,
        b.is_active !== undefined ? (b.is_active ? 1 : 0) : null,
        Date.now(),
        id
    ).run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteAnnouncement(id, env) {
    await env.DB.prepare('DELETE FROM site_announcements WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
}

async function handleAdminCreateBanner(request, env) {
    const fd = await request.formData();
    const id = `BNR-${crypto.randomUUID().slice(0, 8)}`, now = Date.now();
    let url = (fd.get('imageUrl') || '').toString().trim(), r2Key = '';
    const f = fd.get('imageFile');
    if (f && f.size > 0) {
        r2Key = `banners/${id}`;
        await saveFileToD1(env, r2Key, await f.arrayBuffer(), f.type || 'image/jpeg');
        url = `/api/banners/file/${id}`;
    }
    await env.DB.prepare(`INSERT INTO site_banners (id, title, image_url, r2_key, link_url, is_active, sort_order, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
        id,
        (fd.get('title') || '').toString(),
        url,
        r2Key,
        (fd.get('linkUrl') || '').toString(),
        fd.get('is_active') === '0' ? 0 : 1,
        Number(fd.get('sort_order')) || 0,
        now,
        now
    ).run();
    return jsonResponse({ ok: true });
}

async function handleAdminUpdateBanner(id, request, env) {
    const contentType = request.headers.get('Content-Type') || '';
    const now = Date.now();
    if (contentType.includes('multipart/form-data')) {
        const fd = await request.formData();
        const existing = await env.DB.prepare('SELECT * FROM site_banners WHERE id = ?').bind(id).first();
        if (!existing) return jsonResponse({ error: '图片记录不存在' }, 404);
        let url = existing.image_url, r2Key = existing.r2_key;
        const f = fd.get('imageFile');
        const inputUrl = (fd.get('imageUrl') || '').toString().trim();
        if (f && f.size > 0) {
            if (r2Key) await deleteFileFromD1(env, r2Key);
            r2Key = `banners/${id}_${now}`;
            await saveFileToD1(env, r2Key, await f.arrayBuffer(), f.type || 'image/jpeg');
            url = `/api/banners/file/${id}`;
        } else if (inputUrl) {
            if (r2Key) await deleteFileFromD1(env, r2Key);
            r2Key = '';
            url = inputUrl;
        }
        await env.DB.prepare(`UPDATE site_banners SET title = ?, image_url = ?, r2_key = ?, link_url = ?, is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?`).bind(
            (fd.get('title') || '').toString(),
            url,
            r2Key,
            (fd.get('linkUrl') || '').toString(),
            fd.get('is_active') === '0' ? 0 : 1,
            Number(fd.get('sort_order')) || 0,
            now,
            id
        ).run();
    } else {
        const b = await request.json();
        await env.DB.prepare('UPDATE site_banners SET is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?').bind(
            b.is_active !== undefined ? (b.is_active ? 1 : 0) : null,
            now,
            id
        ).run();
    }
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteBanner(id, env) {
    const existing = await env.DB.prepare('SELECT r2_key FROM site_banners WHERE id = ?').bind(id).first();
    if (existing?.r2_key) await deleteFileFromD1(env, existing.r2_key);
    await env.DB.prepare('DELETE FROM site_banners WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
}

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const sliceSize = 32768;
    let binary = '';
    for (let i = 0; i < bytes.length; i += sliceSize) {
        const slice = bytes.subarray(i, i + sliceSize);
        binary += String.fromCharCode.apply(null, slice);
    }
    return btoa(binary);
}

function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function saveFileToD1(env, fileKey, arrayBuffer, contentType = 'application/octet-stream') {
    const b64 = arrayBufferToBase64(arrayBuffer);
    const chunkSize = 400000;
    const totalChunks = Math.max(1, Math.ceil(b64.length / chunkSize));
    const now = Date.now();
    const stmts = [env.DB.prepare('DELETE FROM file_chunks WHERE file_key = ?').bind(fileKey)];
    for (let i = 0; i < totalChunks; i++) {
        const slice = b64.slice(i * chunkSize, (i + 1) * chunkSize);
        stmts.push(
            env.DB.prepare('INSERT INTO file_chunks (file_key, chunk_index, total_chunks, content_type, chunk_data, created_at) VALUES (?, ?, ?, ?, ?, ?)')
                .bind(fileKey, i, totalChunks, contentType, slice, now)
        );
    }
    for (let i = 0; i < stmts.length; i += 20) {
        await env.DB.batch(stmts.slice(i, i + 20));
    }
}

async function readFileFromD1(env, fileKey) {
    const { results } = await env.DB.prepare('SELECT chunk_index, content_type, chunk_data FROM file_chunks WHERE file_key = ? ORDER BY chunk_index ASC')
        .bind(fileKey)
        .all();
    if (!results || results.length === 0) return null;
    const contentType = results[0].content_type || 'application/octet-stream';
    const fullB64 = results.map(r => r.chunk_data).join('');
    return {
        body: base64ToUint8Array(fullB64),
        contentType
    };
}

async function deleteFileFromD1(env, fileKey) {
    if (!fileKey) return;
    await env.DB.prepare('DELETE FROM file_chunks WHERE file_key = ?').bind(fileKey).run().catch(() => {});
}

async function requireAdminAuth(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    const p = await verifyJWT(auth.slice(7), env.JWT_SECRET);
    return p?.role === 'admin' ? p : null;
}

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
    });
}

async function requireAuth(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    return await verifyJWT(auth.slice(7), env.JWT_SECRET);
}

async function generateHmacSignature(msg, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret || 'default-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
    const hex = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `MY-${hex.slice(0, 8)}-${hex.slice(8, 16)}`;
}

async function signJWT(payload, secret) {
    const enc = new TextEncoder();
    const b64u = o => btoa(JSON.stringify(o)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const d = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}`;
    const key = await crypto.subtle.importKey('raw', enc.encode(secret || 'default-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const s = await crypto.subtle.sign('HMAC', key, enc.encode(d));
    return `${d}.${btoa(String.fromCharCode(...new Uint8Array(s))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`;
}

async function verifyJWT(token, secret) {
    try {
        const [h, b, s] = token.split('.');
        if (!h || !b || !s) return null;
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(secret || 'default-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        const bin = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        if (!(await crypto.subtle.verify('HMAC', key, bin, enc.encode(`${h}.${b}`)))) return null;
        const p = JSON.parse(atob(b.replace(/-/g, '+').replace(/_/g, '/')));
        if (p.exp && Date.now() / 1000 > p.exp) return null;
        return p;
    } catch {
        return null;
    }
}