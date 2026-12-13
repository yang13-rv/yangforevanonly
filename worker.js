const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Webhook-Secret',
};
const VALID_FORMATS = ['general', 'kindle', 'kobo', 'duokan'];
const FORMAT_LABELS = { general: '通用版', kindle: 'Kindle版', kobo: 'Kobo版', duokan: '多看版' };
const DEFAULT_QUOTA_CONFIG = { general: { max: 5, allowed: 1 }, kindle: { max: 5, allowed: 1 }, kobo: { max: 5, allowed: 1 }, duokan: { max: 5, allowed: 1 } };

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
            if (path === '/api/auth/send-code' && request.method === 'POST') return await handleSendCode(request, env);
            if (path === '/api/auth/verify' && request.method === 'POST') return await handleVerifyCode(request, env);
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
            const downloadMatch = path.match(/^\/api\/download\/([a-zA-Z0-9-]+)$/);
            if (downloadMatch && request.method === 'GET') return await handleDownloadR2File(request, downloadMatch[1], env);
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
            if (path === '/api/admin/books' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败' }, 401);
                return await handleAdminAddBook(request, env);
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

async function checkQQAllowedByWhitelist(qq, env) {
    if (!(await isWhitelistEnabled(env))) return true;
    const row = await env.DB.prepare('SELECT qq FROM qq_whitelist WHERE qq = ? LIMIT 1').bind(qq).first();
    return Boolean(row && row.qq);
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
                    if (/^[1-9][0-9]{4,11}$/.test(token)) { if (!validMap.has(token)) validMap.set(token, defaultRemark); }
                    else invalidCount++;
                }
            }
        } else {
            const spaceParts = trimmed.split(/\s+/);
            if (spaceParts.length >= 2 && /^[1-9][0-9]{4,11}$/.test(spaceParts[0]) && !/^[0-9]+$/.test(spaceParts[1])) {
                validMap.set(spaceParts[0], spaceParts.slice(1).join(' ') || defaultRemark);
            } else {
                for (const token of spaceParts) {
                    if (/^[1-9][0-9]{4,11}$/.test(token)) { if (!validMap.has(token)) validMap.set(token, defaultRemark); }
                    else invalidCount++;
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
                result[fmt] = { max: Number.isFinite(Number(parsed[fmt]?.max)) ? Math.max(0, Number(parsed[fmt].max)) : 5, allowed: parsed[fmt]?.allowed === 0 || parsed[fmt]?.allowed === false ? 0 : 1 };
            }
            return result;
        }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_QUOTA_CONFIG));
}

async function resolveUserBookQuotas(userQq, bookId, env) {
    const globalDefaults = await getGlobalQuotaDefaults(env);
    const { results } = await env.DB.prepare('SELECT book_id, edition_format, used_count, max_count, is_allowed FROM user_format_quotas WHERE user_qq = ? AND book_id IN (?, ?)').bind(userQq, '*', bookId).all();
    const userGlobalMap = {};
    const bookSpecificMap = {};
    for (const r of (results || [])) {
        if (r.book_id === '*') userGlobalMap[r.edition_format] = r;
        else if (r.book_id === bookId) bookSpecificMap[r.edition_format] = r;
    }
    const quotas = {};
    for (const fmt of VALID_FORMATS) {
        const gDef = globalDefaults[fmt] || { max: 5, allowed: 1 };
        const uDef = userGlobalMap[fmt];
        const bRec = bookSpecificMap[fmt];
        const maxCount = bRec ? Number(bRec.max_count) : (uDef ? Number(uDef.max_count) : gDef.max);
        const usedCount = bRec ? Number(bRec.used_count) : 0;
        const allowed = bRec ? Number(bRec.is_allowed) === 1 : (uDef ? Number(uDef.is_allowed) === 1 : gDef.allowed === 1);
        quotas[fmt] = { format: fmt, label: FORMAT_LABELS[fmt], used: usedCount, max: maxCount, remaining: allowed ? Math.max(0, maxCount - usedCount) : 0, allowed };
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
    const obj = await env.R2_BUCKET.get(banner.r2_key);
    if (!obj) return new Response('Missing', { status: 404, headers: CORS_HEADERS });
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', obj.httpMetadata?.contentType || 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=86400');
    return new Response(obj.body, { status: 200, headers });
}

async function handleSendCode(request, env) {
    const { qq, email } = await request.json();
    const cleanQq = String(qq || '').trim();
    if (!/^[1-9][0-9]{4,11}$/.test(cleanQq)) return jsonResponse({ error: '请输入有效的 5~12 位 QQ 号码' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: '请输入有效的电子邮箱地址' }, 400);
    if (!(await checkQQAllowedByWhitelist(cleanQq, env))) return jsonResponse({ error: '您的 QQ 号码不在授权白名单内，无法登录本网站' }, 403);
    const now = Date.now();
    const recent = await env.DB.prepare('SELECT created_at FROM email_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1').bind(email).first();
    if (recent && now - recent.created_at < 60 * 1000) return jsonResponse({ error: '验证码发送过于频繁，请 60 秒后再试' }, 429);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await env.DB.prepare('INSERT INTO email_codes (qq, email, code, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)').bind(cleanQq, email, code, now + 300000, now).run();
    if (env.RESEND_API_KEY) {
        const mailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: env.MAIL_FROM || 'Yang的读书日记 <onboarding@resend.dev>', to: [email], subject: `【Yang的读书日记】您的登录验证码：${code}`, html: `<p>您好，您的验证码为：<strong>${code}</strong>（5 分钟内有效）。</p>` })
        });
        if (!mailRes.ok) throw new Error(`邮件发送失败: ${await mailRes.text()}`);
    }
    return jsonResponse({ ok: true, message: '验证码已发送至您的邮箱，5 分钟内有效' });
}

async function handleVerifyCode(request, env) {
    const { qq, email, code } = await request.json();
    const cleanQq = String(qq || '').trim();
    const now = Date.now();
    if (!(await checkQQAllowedByWhitelist(cleanQq, env))) return jsonResponse({ error: '您的 QQ 号码不在授权白名单内，无法登录本网站' }, 403);
    const record = await env.DB.prepare('SELECT id, expires_at FROM email_codes WHERE qq = ? AND email = ? AND code = ? AND used = 0 ORDER BY created_at DESC LIMIT 1').bind(cleanQq, email, code).first();
    if (!record) return jsonResponse({ error: '验证码无效或已被使用' }, 400);
    if (now > record.expires_at) return jsonResponse({ error: '验证码已过期，请重新获取' }, 400);
    await env.DB.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(record.id).run();
    await env.DB.prepare(`INSERT INTO users (qq, email, login_count, download_count, first_login_at, last_login_at) VALUES (?, ?, 1, 0, ?, ?) ON CONFLICT(qq) DO UPDATE SET email = excluded.email, login_count = users.login_count + 1, last_login_at = excluded.last_login_at`).bind(cleanQq, email, now, now).run();
    const token = await signJWT({ qq: cleanQq, email, exp: Math.floor(now / 1000) + 86400 }, env.JWT_SECRET);
    return jsonResponse({ ok: true, token, user: { qq: cleanQq, email } });
}

async function handleListBooks(env) {
    const { results } = await env.DB.prepare('SELECT id, title, author, category, pages, cover_gradient, accent_color, description FROM books ORDER BY created_at DESC').all();
    return jsonResponse({ ok: true, books: results });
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
    const fmtQuota = quotas[fmt];
    if (!fmtQuota.allowed) return jsonResponse({ error: `您的【${FORMAT_LABELS[fmt]}】下载权限已被管理员限制` }, 403);
    if (fmtQuota.remaining <= 0) return jsonResponse({ error: `【${FORMAT_LABELS[fmt]}】下载次数已达上限` }, 403);
    const existing = await env.DB.prepare(`SELECT * FROM watermark_tasks WHERE book_id = ? AND user_qq = ? AND edition_format = ? AND status IN ('queued', 'processing', 'completed') ORDER BY created_at DESC LIMIT 1`).bind(bookId, user.qq, fmt).first();
    if (existing) return jsonResponse({ ok: true, reused: true, taskId: existing.task_id, editionFormat: fmt, status: existing.status, signature: existing.signature, quotas });
    const taskId = crypto.randomUUID();
    const now = Date.now();
    const signature = await generateHmacSignature(`${user.qq}:${book.id}:${fmt}:${now}`, env.JWT_SECRET);
    const outputKey = `outputs/${book.id}/${user.qq}_${fmt}_${taskId}.epub`;
    await env.DB.prepare(`INSERT INTO watermark_tasks (task_id, book_id, user_qq, user_email, edition_format, status, r2_output_key, signature, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)`).bind(taskId, book.id, user.qq, user.email, fmt, outputKey, signature, now, now).run();
    const callbackUrl = `${new URL(request.url).origin}/api/webhooks/github-callback`;
    const ghRes = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${env.GITHUB_TOKEN}`, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Moyun-Cloudflare-Worker', 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: 'epub-watermark-job', client_payload: { task_id: taskId, book_id: book.id, book_title: book.title, edition_format: fmt, source_key: book.r2_source_key, output_key: outputKey, user_qq: user.qq, user_email: user.email, signature, timestamp: now, callback_url: callbackUrl } })
    });
    if (!ghRes.ok) {
        await env.DB.prepare(`UPDATE watermark_tasks SET status = 'failed', error_msg = ?, updated_at = ? WHERE task_id = ?`).bind(`GitHub Actions 触发失败: ${await ghRes.text()}`, Date.now(), taskId).run();
        return jsonResponse({ error: '触发后台打标流水线失败' }, 502);
    }
    return jsonResponse({ ok: true, reused: false, taskId, editionFormat: fmt, status: 'queued', signature, quotas });
}

async function handleGetTaskStatus(taskId, env, user) {
    const task = await env.DB.prepare('SELECT * FROM watermark_tasks WHERE task_id = ? AND user_qq = ?').bind(taskId, user.qq).first();
    if (!task) return jsonResponse({ error: '未找到指定任务' }, 404);
    return jsonResponse({ ok: true, task: { taskId: task.task_id, editionFormat: task.edition_format || 'general', status: task.status, signature: task.signature, dctPsnr: task.dct_psnr, dctVerified: Boolean(task.dct_verified), sha256: task.sha256_hash, fileSize: task.file_size, errorMsg: task.error_msg, downloadUrl: task.status === 'completed' ? `/api/download/${task.task_id}` : null } });
}

async function handleGithubCallback(request, env) {
    if (!env.WEBHOOK_SECRET || request.headers.get('X-Webhook-Secret') !== env.WEBHOOK_SECRET) return jsonResponse({ error: 'Webhook 密钥校验失败' }, 401);
    const { task_id, status, dct_psnr, dct_verified, sha256_hash, file_size, error_msg } = await request.json();
    await env.DB.prepare(`UPDATE watermark_tasks SET status = ?, dct_psnr = COALESCE(?, dct_psnr), dct_verified = COALESCE(?, dct_verified), sha256_hash = COALESCE(?, sha256_hash), file_size = COALESCE(?, file_size), error_msg = COALESCE(?, error_msg), updated_at = ? WHERE task_id = ?`).bind(status, dct_psnr ?? null, dct_verified !== undefined ? (dct_verified ? 1 : 0) : null, sha256_hash ?? null, file_size ?? null, error_msg ?? null, Date.now(), task_id).run();
    return jsonResponse({ ok: true });
}

async function handleDownloadR2File(request, taskId, env) {
    const url = new URL(request.url);
    const authHeader = request.headers.get('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : url.searchParams.get('token');
    if (!bearerToken) return jsonResponse({ error: '缺少下载授权令牌' }, 401);
    const user = await verifyJWT(bearerToken, env.JWT_SECRET);
    if (!user || !user.qq) return jsonResponse({ error: '下载令牌无效或已过期' }, 401);
    const task = await env.DB.prepare(`SELECT t.*, b.title AS book_title FROM watermark_tasks t LEFT JOIN books b ON t.book_id = b.id WHERE t.task_id = ? AND t.user_qq = ?`).bind(taskId, user.qq).first();
    if (!task || task.status !== 'completed' || !task.r2_output_key) return jsonResponse({ error: '电子书尚未就绪' }, 404);
    const fmt = VALID_FORMATS.includes(task.edition_format) ? task.edition_format : 'general';
    const quotas = await resolveUserBookQuotas(user.qq, task.book_id, env);
    const fmtQuota = quotas[fmt];
    if (!fmtQuota.allowed || fmtQuota.remaining <= 0) return jsonResponse({ error: '该格式下载次数已达上限或被限制' }, 403);
    const object = await env.R2_BUCKET.get(task.r2_output_key);
    if (!object) return jsonResponse({ error: 'R2 存储中未找到目标文件' }, 404);
    const now = Date.now();
    await env.DB.batch([
        env.DB.prepare('UPDATE watermark_tasks SET download_count = download_count + 1, last_downloaded_at = ?, updated_at = ? WHERE task_id = ?').bind(now, now, taskId),
        env.DB.prepare('UPDATE users SET download_count = download_count + 1 WHERE qq = ?').bind(user.qq),
        env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET used_count = user_format_quotas.used_count + 1, updated_at = excluded.updated_at`).bind(user.qq, task.book_id, fmt, fmtQuota.max, fmtQuota.allowed ? 1 : 0, now)
    ]);
    const safeTitle = (task.book_title || task.book_id).replace(/[\\/:*?"<>|]/g, '_');
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', 'application/epub+zip');
    headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}_${FORMAT_LABELS[fmt]}_${user.qq}.epub`)}`);
    return new Response(object.body, { status: 200, headers });
}

async function handleAdminLogin(request, env) {
    const { password } = await request.json();
    if (!password || password !== (env.ADMIN_PASSWORD || 'Yangang@520')) return jsonResponse({ error: '开发者密码错误' }, 403);
    return jsonResponse({ ok: true, token: await signJWT({ role: 'admin', exp: Math.floor(Date.now() / 1000) + 43200 }, env.JWT_SECRET) });
}

async function handleAdminDashboard(env) {
    const [usersRes, tasksRes, booksRes, recsRes, annsRes, bannersRes, quotasRes, whitelistRes, quotaDefaults, wlEnabled] = await Promise.all([
        env.DB.prepare('SELECT * FROM users ORDER BY last_login_at DESC LIMIT 200').all(),
        env.DB.prepare(`SELECT t.task_id, t.book_id, b.title AS book_title, t.user_qq, t.user_email, t.edition_format, t.status, t.signature, t.dct_verified, t.download_count, t.created_at, t.last_downloaded_at FROM watermark_tasks t LEFT JOIN books b ON t.book_id = b.id ORDER BY COALESCE(t.last_downloaded_at, t.created_at) DESC LIMIT 300`).all(),
        env.DB.prepare('SELECT id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at FROM books ORDER BY created_at DESC').all(),
        env.DB.prepare('SELECT * FROM book_recommendations ORDER BY created_at DESC LIMIT 200').all(),
        env.DB.prepare('SELECT * FROM site_announcements ORDER BY sort_order DESC, updated_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM site_banners ORDER BY sort_order DESC, updated_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM user_format_quotas ORDER BY updated_at DESC LIMIT 1000').all(),
        env.DB.prepare('SELECT qq, remark, created_at FROM qq_whitelist ORDER BY created_at DESC LIMIT 3000').all(),
        getGlobalQuotaDefaults(env),
        isWhitelistEnabled(env)
    ]);
    const users = usersRes.results || [];
    const records = tasksRes.results || [];
    const whitelist = whitelistRes.results || [];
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
        users, records, books: booksRes.results || [], recommendations: recsRes.results || [], announcements: annsRes.results || [], banners: bannersRes.results || [], quotas: quotasRes.results || [], quotaDefaults, whitelist, whitelistEnabled: wlEnabled
    });
}

async function handleAdminUniformQuotas(request, env) {
    const { defaults, applyMaxToAll = true, resetUsedAll = false } = await request.json();
    const now = Date.now();
    const currentDefaults = await getGlobalQuotaDefaults(env);
    for (const fmt of VALID_FORMATS) {
        if (defaults && defaults[fmt]) {
            if (defaults[fmt].max !== undefined) currentDefaults[fmt].max = Math.max(0, Math.min(9999, Number(defaults[fmt].max) || 0));
            if (defaults[fmt].allowed !== undefined) currentDefaults[fmt].allowed = defaults[fmt].allowed ? 1 : 0;
        }
    }
    const stmts = [env.DB.prepare(`INSERT INTO system_settings (setting_key, setting_value, updated_at) VALUES ('quota_defaults', ?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`).bind(JSON.stringify(currentDefaults), now)];
    if (applyMaxToAll) {
        for (const fmt of VALID_FORMATS) stmts.push(env.DB.prepare('UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ? WHERE edition_format = ?').bind(currentDefaults[fmt].max, currentDefaults[fmt].allowed, now, fmt));
    }
    if (resetUsedAll) stmts.push(env.DB.prepare('UPDATE user_format_quotas SET used_count = 0, updated_at = ?').bind(now));
    await env.DB.batch(stmts);
    return jsonResponse({ ok: true, quotaDefaults: currentDefaults });
}

async function handleAdminUpdateUserQuota(request, env) {
    const { userQq, userDefaults, syncUserDefaultsToBooks = false, bookId, formatQuotas } = await request.json();
    const now = Date.now();
    const stmts = [];
    if (userDefaults) {
        for (const fmt of VALID_FORMATS) {
            if (!userDefaults[fmt]) continue;
            const maxVal = Math.max(0, Math.min(9999, Number(userDefaults[fmt].max ?? 5)));
            const allowedVal = userDefaults[fmt].allowed ? 1 : 0;
            stmts.push(env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, '*', ?, 0, ?, ?, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET max_count = excluded.max_count, is_allowed = excluded.is_allowed, updated_at = excluded.updated_at`).bind(userQq, fmt, maxVal, allowedVal, now));
            if (syncUserDefaultsToBooks) stmts.push(env.DB.prepare(`UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ? WHERE user_qq = ? AND book_id != '*' AND edition_format = ?`).bind(maxVal, allowedVal, now, userQq, fmt));
        }
    }
    if (bookId && formatQuotas) {
        for (const fmt of VALID_FORMATS) {
            if (!formatQuotas[fmt]) continue;
            stmts.push(env.DB.prepare(`INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET used_count = excluded.used_count, max_count = excluded.max_count, is_allowed = excluded.is_allowed, updated_at = excluded.updated_at`).bind(userQq, bookId, fmt, Math.max(0, Number(formatQuotas[fmt].used ?? 0)), Math.max(0, Number(formatQuotas[fmt].max ?? 5)), formatQuotas[fmt].allowed ? 1 : 0, now));
        }
    }
    if (stmts.length > 0) await env.DB.batch(stmts);
    return jsonResponse({ ok: true });
}

async function handleAdminBatchImportWhitelist(request, env) {
    const { rawText = '', defaultRemark = '', mode = 'append' } = await request.json();
    const { entries, invalidCount } = parseBatchWhitelistInput(rawText, String(defaultRemark || '').trim());
    if (entries.length === 0) return jsonResponse({ error: '未识别到有效的 5~12 位 QQ 号码' }, 400);
    const now = Date.now();
    const stmts = mode === 'replace' ? [env.DB.prepare('DELETE FROM qq_whitelist')] : [];
    for (const item of entries) {
        stmts.push(env.DB.prepare(`INSERT INTO qq_whitelist (qq, remark, created_at) VALUES (?, ?, ?) ON CONFLICT(qq) DO UPDATE SET remark = CASE WHEN excluded.remark != '' THEN excluded.remark ELSE qq_whitelist.remark END`).bind(item.qq, item.remark || '', now));
    }
    for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
    return jsonResponse({ ok: true, importedCount: entries.length, invalidCount });
}

async function handleAdminToggleWhitelist(request, env) {
    const { enabled } = await request.json();
    await env.DB.prepare(`INSERT INTO system_settings (setting_key, setting_value, updated_at) VALUES ('whitelist_enabled', ?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`).bind(enabled ? '1' : '0', Date.now()).run();
    return jsonResponse({ ok: true, whitelistEnabled: Boolean(enabled) });
}

async function handleAdminClearWhitelist(env) {
    await env.DB.prepare('DELETE FROM qq_whitelist').run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteWhitelistQQ(qq, env) {
    await env.DB.prepare('DELETE FROM qq_whitelist WHERE qq = ?').bind(qq).run();
    return jsonResponse({ ok: true, deletedQq: qq });
}

async function handleAdminAddBook(request, env) {
    const formData = await request.formData();
    const epubFile = formData.get('epubFile');
    const title = (formData.get('title') || '').toString().trim();
    const password = (formData.get('password') || '').toString().trim();
    if (!title || !password || !epubFile) return jsonResponse({ error: '请完整填写书籍信息并上传 EPUB' }, 400);
    const bookId = `BK-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const r2SourceKey = `source/${bookId}.epub`;
    const now = Date.now();
    await env.R2_BUCKET.put(r2SourceKey, await epubFile.arrayBuffer(), { httpMetadata: { contentType: 'application/epub+zip' } });
    await env.DB.prepare(`INSERT INTO books (id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(bookId, title, (formData.get('author') || '佚名 著').toString(), (formData.get('category') || '精选电子书').toString(), (formData.get('pages') || 'EPUB').toString(), password, r2SourceKey, (formData.get('coverGradient') || 'from-sky-700 to-cyan-900').toString(), (formData.get('accentColor') || 'text-sky-200').toString(), (formData.get('description') || '').toString(), now).run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteBook(bookId, env) {
    const book = await env.DB.prepare('SELECT id, r2_source_key FROM books WHERE id = ?').bind(bookId).first();
    if (!book) return jsonResponse({ error: '未找到指定书籍' }, 404);
    if (book.r2_source_key) await env.R2_BUCKET.delete(book.r2_source_key).catch(() => {});
    await env.DB.batch([env.DB.prepare('DELETE FROM user_format_quotas WHERE book_id = ?').bind(bookId), env.DB.prepare('DELETE FROM watermark_tasks WHERE book_id = ?').bind(bookId), env.DB.prepare('DELETE FROM books WHERE id = ?').bind(bookId)]);
    return jsonResponse({ ok: true });
}

async function handleCreateRecommendation(request, env, user) {
    const { bookTitle, bookAuthor = '', comment = '' } = await request.json();
    if (!String(bookTitle || '').trim()) return jsonResponse({ error: '请输入推荐的书籍名称' }, 400);
    const id = `REC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO book_recommendations (id, user_qq, user_email, book_title, book_author, comment, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`).bind(id, user.qq, user.email, String(bookTitle).trim(), String(bookAuthor).trim(), String(comment).trim(), now).run();
    return jsonResponse({ ok: true, recommendation: { id, user_qq: user.qq, user_email: user.email, book_title: String(bookTitle).trim(), book_author: String(bookAuthor).trim(), comment: String(comment).trim(), status: 'pending', created_at: now } });
}

async function handleUpdateRecommendationStatus(recId, request, env) {
    const { status } = await request.json();
    await env.DB.prepare('UPDATE book_recommendations SET status = ? WHERE id = ?').bind(status === 'adopted' ? 'adopted' : 'pending', recId).run();
    return jsonResponse({ ok: true });
}

async function handleDeleteRecommendation(recId, env) {
    await env.DB.prepare('DELETE FROM book_recommendations WHERE id = ?').bind(recId).run();
    return jsonResponse({ ok: true });
}

async function handleAdminCreateAnnouncement(request, env) {
    const { tag = '网站公告', title, content = '', is_active = 1, sort_order = 0 } = await request.json();
    const id = `ANN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO site_announcements (id, tag, title, content, is_active, sort_order, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, String(tag).trim() || '网站公告', String(title).trim(), String(content).trim(), is_active ? 1 : 0, Number(sort_order) || 0, now, now).run();
    return jsonResponse({ ok: true });
}

async function handleAdminUpdateAnnouncement(annId, request, env) {
    const existing = await env.DB.prepare('SELECT * FROM site_announcements WHERE id = ?').bind(annId).first();
    if (!existing) return jsonResponse({ error: '未找到指定公告' }, 404);
    const body = await request.json();
    await env.DB.prepare(`UPDATE site_announcements SET tag = ?, title = ?, content = ?, is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?`).bind(body.tag !== undefined ? String(body.tag).trim() : existing.tag, body.title !== undefined ? String(body.title).trim() : existing.title, body.content !== undefined ? String(body.content).trim() : existing.content, body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active, body.sort_order !== undefined ? Number(body.sort_order) : existing.sort_order, Date.now(), annId).run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteAnnouncement(annId, env) {
    await env.DB.prepare('DELETE FROM site_announcements WHERE id = ?').bind(annId).run();
    return jsonResponse({ ok: true });
}

async function handleAdminCreateBanner(request, env) {
    const bannerId = `BNR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();
    const formData = await request.formData();
    const title = (formData.get('title') || '').toString().trim();
    const linkUrl = (formData.get('linkUrl') || '').toString().trim();
    const isActive = formData.get('is_active') === '0' ? 0 : 1;
    const sortOrder = Number(formData.get('sort_order')) || 0;
    const imageFile = formData.get('imageFile');
    let imageUrl = (formData.get('imageUrl') || '').toString().trim();
    let r2Key = '';
    if (imageFile && typeof imageFile.arrayBuffer === 'function' && imageFile.size > 0) {
        r2Key = `banners/${bannerId}.jpg`;
        await env.R2_BUCKET.put(r2Key, await imageFile.arrayBuffer(), { httpMetadata: { contentType: imageFile.type || 'image/jpeg' } });
        imageUrl = `/api/banners/file/${bannerId}`;
    }
    await env.DB.prepare(`INSERT INTO site_banners (id, title, image_url, r2_key, link_url, is_active, sort_order, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(bannerId, title, imageUrl, r2Key, linkUrl, isActive, sortOrder, now, now).run();
    return jsonResponse({ ok: true });
}

async function handleAdminUpdateBanner(bannerId, request, env) {
    const existing = await env.DB.prepare('SELECT * FROM site_banners WHERE id = ?').bind(bannerId).first();
    if (!existing) return jsonResponse({ error: '未找到指定顶端图片' }, 404);
    const ct = request.headers.get('Content-Type') || '';
    let { title, link_url: linkUrl, is_active: isActive, sort_order: sortOrder, image_url: imageUrl, r2_key: r2Key } = existing;
    if (ct.includes('multipart/form-data')) {
        const fd = await request.formData();
        if (fd.has('title')) title = fd.get('title').toString().trim();
        if (fd.has('linkUrl')) linkUrl = fd.get('linkUrl').toString().trim();
        if (fd.has('is_active')) isActive = fd.get('is_active').toString() === '0' ? 0 : 1;
        if (fd.has('sort_order')) sortOrder = Number(fd.get('sort_order')) || 0;
        const f = fd.get('imageFile');
        if (f && typeof f.arrayBuffer === 'function' && f.size > 0) {
            r2Key = `banners/${bannerId}_${Date.now()}.jpg`;
            await env.R2_BUCKET.put(r2Key, await f.arrayBuffer(), { httpMetadata: { contentType: f.type || 'image/jpeg' } });
            imageUrl = `/api/banners/file/${bannerId}`;
        } else if (fd.get('imageUrl')) {
            imageUrl = fd.get('imageUrl').toString().trim();
        }
    } else {
        const b = await request.json();
        if (b.is_active !== undefined) isActive = b.is_active ? 1 : 0;
    }
    await env.DB.prepare(`UPDATE site_banners SET title = ?, image_url = ?, r2_key = ?, link_url = ?, is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?`).bind(title, imageUrl, r2Key, linkUrl, isActive, sortOrder, Date.now(), bannerId).run();
    return jsonResponse({ ok: true });
}

async function handleAdminDeleteBanner(bannerId, env) {
    const existing = await env.DB.prepare('SELECT r2_key FROM site_banners WHERE id = ?').bind(bannerId).first();
    if (existing && existing.r2_key) await env.R2_BUCKET.delete(existing.r2_key).catch(() => {});
    await env.DB.prepare('DELETE FROM site_banners WHERE id = ?').bind(bannerId).run();
    return jsonResponse({ ok: true });
}

async function requireAdminAuth(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    const payload = await verifyJWT(auth.slice(7), env.JWT_SECRET);
    return payload && payload.role === 'admin' ? payload : null;
}

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS } });
}

async function requireAuth(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    return await verifyJWT(auth.slice(7), env.JWT_SECRET);
}

async function generateHmacSignature(message, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
    const hex = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `MY-${hex.slice(0, 8)}-${hex.slice(8, 16)}`;
}

async function signJWT(payload, secret) {
    const enc = new TextEncoder();
    const b64u = obj => btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const data = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}`;
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(data));
    return `${data}.${btoa(String.fromCharCode(...new Uint8Array(sigBuf))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`;
}

async function verifyJWT(token, secret) {
    try {
        const [header, body, sig] = token.split('.');
        if (!header || !body || !sig) return null;
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        const sigBin = Uint8Array.from(atob(sig.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        if (!(await crypto.subtle.verify('HMAC', key, sigBin, enc.encode(`${header}.${body}`)))) return null;
        const payload = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.exp && Date.now() / 1000 > payload.exp) return null;
        return payload;
    } catch { return null; }
}
