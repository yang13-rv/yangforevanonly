/**
 * =========================================================================
 * Yang的读书日记 · Cloudflare Workers 边缘后端服务
 * 架构: Cloudflare Workers + D1 + R2 + GitHub Actions (repository_dispatch)
 * 支持: 四版本 EPUB（通用 / Kindle / Kobo / 多看）生成、单格式 5 次下载配额控制、
 *       登录后首页顶端图片展示与后台增删改、开发者后台统一及单独调整下载次数与权限
 * =========================================================================
 */

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Webhook-Secret',
};

const VALID_FORMATS = ['general', 'kindle', 'kobo', 'duokan'];
const FORMAT_LABELS = {
    general: '通用版',
    kindle: 'Kindle版',
    kobo: 'Kobo版',
    duokan: '多看版'
};

const DEFAULT_QUOTA_CONFIG = {
    general: { max: 5, allowed: 1 },
    kindle: { max: 5, allowed: 1 },
    kobo: { max: 5, allowed: 1 },
    duokan: { max: 5, allowed: 1 }
};

export default {
    async fetch(request, env, ctx) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        const url = new URL(request.url);
        const path = url.pathname;

        try {
            // 0. 公开接口：获取当前启用的网站顶部公告列表
            if (path === '/api/announcements' && request.method === 'GET') {
                return await handleListPublicAnnouncements(env);
            }

            // 0.5 获取当前启用的登录后首页顶端图片列表
            if (path === '/api/banners' && request.method === 'GET') {
                return await handleListPublicBanners(env);
            }

            // 0.6 读取存储于 R2 的首页顶端展示图片二进制流
            const bannerFileMatch = path.match(/^\/api\/banners\/file\/([a-zA-Z0-9_-]+)$/);
            if (bannerFileMatch && request.method === 'GET') {
                return await handleServeBannerImage(bannerFileMatch[1], env);
            }

            // 1. 发送邮箱验证码
            if (path === '/api/auth/send-code' && request.method === 'POST') {
                return await handleSendCode(request, env);
            }

            // 2. 验证邮箱验证码并签发 JWT
            if (path === '/api/auth/verify' && request.method === 'POST') {
                return await handleVerifyCode(request, env);
            }

            // 3. 获取馆藏书目列表（需登录）
            if (path === '/api/books' && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleListBooks(env);
            }

            // 3.5 查询当前用户针对指定书籍的四格式剩余下载次数与权限
            const bookQuotaMatch = path.match(/^\/api\/books\/([a-zA-Z0-9_-]+)\/quotas$/);
            if (bookQuotaMatch && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleGetUserBookQuotas(user.qq, bookQuotaMatch[1], env);
            }

            // 4. 校验密码并创建指定格式的水印打标任务
            if (path === '/api/tasks/create' && request.method === 'POST') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleCreateTask(request, env, user);
            }

            // 5. 轮询打标任务状态
            const taskMatch = path.match(/^\/api\/tasks\/([a-zA-Z0-9-]+)$/);
            if (taskMatch && request.method === 'GET') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '未登录或会话已过期' }, 401);
                return await handleGetTaskStatus(taskMatch[1], env, user);
            }

            // 6. GitHub Actions 完成/状态变更 Webhook 回调
            if (path === '/api/webhooks/github-callback' && request.method === 'POST') {
                return await handleGithubCallback(request, env);
            }

            // 7. 鉴权流式下载 R2 中已打标的专属 EPUB 文件（并校验/扣减对应格式配额）
            const downloadMatch = path.match(/^\/api\/download\/([a-zA-Z0-9-]+)$/);
            if (downloadMatch && request.method === 'GET') {
                return await handleDownloadR2File(request, downloadMatch[1], env);
            }

            // 8. 开发者后台密码登录
            if (path === '/api/admin/login' && request.method === 'POST') {
                return await handleAdminLogin(request, env);
            }

            // 9. 开发者后台数据看板（含用户四格式配额明细、首页顶端图片与全局配置）
            if (path === '/api/admin/dashboard' && request.method === 'GET') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminDashboard(env);
            }

            // 9.1 开发者后台：统一修改全局默认下载次数上限与权限（支持应用至所有用户）
            if (path === '/api/admin/quotas/uniform' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminUniformQuotas(request, env);
            }

            // 9.2 开发者后台：单独修改指定用户（及指定书籍/格式）的下载次数与权限
            if (path === '/api/admin/quotas/user' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminUpdateUserQuota(request, env);
            }

            // 10. 开发者后台：添加展示书籍并上传 EPUB 源文件至 R2
            if (path === '/api/admin/books' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminAddBook(request, env);
            }

            // 11. 开发者后台：删除展示书籍及关联 R2 文件
            const adminBookMatch = path.match(/^\/api\/admin\/books\/([a-zA-Z0-9_-]+)$/);
            if (adminBookMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminDeleteBook(adminBookMatch[1], env);
            }

            // 12. 登录者：提交推荐书籍与评论留言（推荐理由/评论为选填）
            if (path === '/api/recommendations' && request.method === 'POST') {
                const user = await requireAuth(request, env);
                if (!user) return jsonResponse({ error: '请先登录后再提交推荐或评论' }, 401);
                return await handleCreateRecommendation(request, env, user);
            }

            // 13. 开发者后台：更新推荐书籍采纳状态
            const adminRecPatchMatch = path.match(/^\/api\/admin\/recommendations\/([a-zA-Z0-9_-]+)$/);
            if (adminRecPatchMatch && request.method === 'PATCH') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleUpdateRecommendationStatus(adminRecPatchMatch[1], request, env);
            }

            // 14. 开发者后台：删除推荐书籍与评论记录
            const adminRecDelMatch = path.match(/^\/api\/admin\/recommendations\/([a-zA-Z0-9_-]+)$/);
            if (adminRecDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleDeleteRecommendation(adminRecDelMatch[1], env);
            }

            // 15. 开发者后台：新增网站顶部公告
            if (path === '/api/admin/announcements' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminCreateAnnouncement(request, env);
            }

            // 16. 开发者后台：修改网站顶部公告
            const adminAnnPatchMatch = path.match(/^\/api\/admin\/announcements\/([a-zA-Z0-9_-]+)$/);
            if (adminAnnPatchMatch && request.method === 'PATCH') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminUpdateAnnouncement(adminAnnPatchMatch[1], request, env);
            }

            // 17. 开发者后台：删除网站顶部公告
            const adminAnnDelMatch = path.match(/^\/api\/admin\/announcements\/([a-zA-Z0-9_-]+)$/);
            if (adminAnnDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminDeleteAnnouncement(adminAnnDelMatch[1], env);
            }

            // 18. 开发者后台：新增登录后首页顶端展示图片（支持上传图片至 R2 或图片外链）
            if (path === '/api/admin/banners' && request.method === 'POST') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminCreateBanner(request, env);
            }

            // 19. 开发者后台：修改/替换登录后首页顶端展示图片（支持 PATCH JSON 或 POST FormData 替换文件）
            const adminBannerEditMatch = path.match(/^\/api\/admin\/banners\/([a-zA-Z0-9_-]+)$/);
            if (adminBannerEditMatch && (request.method === 'PATCH' || request.method === 'POST')) {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminUpdateBanner(adminBannerEditMatch[1], request, env);
            }

            // 20. 开发者后台：删除登录后首页顶端展示图片
            const adminBannerDelMatch = path.match(/^\/api\/admin\/banners\/([a-zA-Z0-9_-]+)$/);
            if (adminBannerDelMatch && request.method === 'DELETE') {
                const admin = await requireAdminAuth(request, env);
                if (!admin) return jsonResponse({ error: '开发者权限校验失败，请重新登录' }, 401);
                return await handleAdminDeleteBanner(adminBannerDelMatch[1], env);
            }

            return jsonResponse({ error: 'API 路径不存在' }, 404);
        } catch (err) {
            console.error('Worker 未捕获异常:', err);
            return jsonResponse({ error: err.message || '服务器内部错误' }, 500);
        }
    }
};

/**
 * -------------------------------------------------------------------------
 * 四版本配额辅助计算逻辑
 * -------------------------------------------------------------------------
 */
async function getGlobalQuotaDefaults(env) {
    try {
        const row = await env.DB.prepare(
            'SELECT setting_value FROM system_settings WHERE setting_key = ?'
        ).bind('quota_defaults').first();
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
    const { results } = await env.DB.prepare(
        'SELECT book_id, edition_format, used_count, max_count, is_allowed FROM user_format_quotas WHERE user_qq = ? AND book_id IN (?, ?)'
    ).bind(userQq, '*', bookId).all();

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
        const allowed = bRec
            ? Number(bRec.is_allowed) === 1
            : (uDef ? Number(uDef.is_allowed) === 1 : gDef.allowed === 1);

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

/**
 * -------------------------------------------------------------------------
 * 业务处理函数
 * -------------------------------------------------------------------------
 */

async function handleListPublicAnnouncements(env) {
    const { results } = await env.DB.prepare(
        'SELECT id, tag, title, content, is_active, sort_order, updated_at, created_at FROM site_announcements WHERE is_active = 1 ORDER BY sort_order DESC, updated_at DESC LIMIT 20'
    ).all();
    return jsonResponse({ ok: true, announcements: results || [] });
}

async function handleListPublicBanners(env) {
    const { results } = await env.DB.prepare(
        'SELECT id, title, image_url, link_url, is_active, sort_order, updated_at FROM site_banners WHERE is_active = 1 ORDER BY sort_order DESC, updated_at DESC LIMIT 20'
    ).all();
    return jsonResponse({ ok: true, banners: results || [] });
}

async function handleServeBannerImage(bannerId, env) {
    const banner = await env.DB.prepare(
        'SELECT r2_key FROM site_banners WHERE id = ?'
    ).bind(bannerId).first();
    if (!banner || !banner.r2_key) {
        return new Response('Banner image not found', { status: 404, headers: CORS_HEADERS });
    }
    const obj = await env.R2_BUCKET.get(banner.r2_key);
    if (!obj) {
        return new Response('Banner file missing in R2', { status: 404, headers: CORS_HEADERS });
    }
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', obj.httpMetadata?.contentType || 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=86400');
    return new Response(obj.body, { status: 200, headers });
}

async function handleSendCode(request, env) {
    const { qq, email } = await request.json();
    if (!/^[1-9][0-9]{4,10}$/.test(qq)) {
        return jsonResponse({ error: '请输入有效的 5~11 位 QQ 号码' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: '请输入有效的电子邮箱地址' }, 400);
    }

    const now = Date.now();
    const recent = await env.DB.prepare(
        'SELECT created_at FROM email_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1'
    ).bind(email).first();

    if (recent && now - recent.created_at < 60 * 1000) {
        return jsonResponse({ error: '验证码发送过于频繁，请 60 秒后再试' }, 429);
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = now + 5 * 60 * 1000;

    await env.DB.prepare(
        'INSERT INTO email_codes (qq, email, code, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).bind(qq, email, code, expiresAt, now).run();

    if (env.RESEND_API_KEY) {
        const mailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: env.MAIL_FROM || 'Yang的读书日记 <onboarding@resend.dev>',
                to: [email],
                subject: `【Yang的读书日记】您的登录验证码：${code}`,
                html: `<p>您好，您正在使用 QQ <strong>${qq}</strong> 登录 Yang的读书日记。</p>
                       <p>您的邮箱验证码为：<strong style="font-size:20px;color:#0284c7;">${code}</strong>（5 分钟内有效）。</p>
                       <p style="color:#64748b;font-size:12px;">您下载的电子书将绑定该 QQ 号作为专属数字防伪标记。</p>`
            })
        });
        if (!mailRes.ok) {
            const errText = await mailRes.text();
            throw new Error(`邮件发送失败: ${errText}`);
        }
    }

    return jsonResponse({ ok: true, message: '验证码已发送至您的邮箱，5 分钟内有效' });
}

async function handleVerifyCode(request, env) {
    const { qq, email, code } = await request.json();
    const now = Date.now();

    const record = await env.DB.prepare(
        'SELECT id, expires_at FROM email_codes WHERE qq = ? AND email = ? AND code = ? AND used = 0 ORDER BY created_at DESC LIMIT 1'
    ).bind(qq, email, code).first();

    if (!record) {
        return jsonResponse({ error: '验证码无效或已被使用' }, 400);
    }
    if (now > record.expires_at) {
        return jsonResponse({ error: '验证码已过期，请重新获取' }, 400);
    }

    await env.DB.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(record.id).run();

    await env.DB.prepare(
        `INSERT INTO users (qq, email, login_count, download_count, first_login_at, last_login_at)
         VALUES (?, ?, 1, 0, ?, ?)
         ON CONFLICT(qq) DO UPDATE SET
            email = excluded.email,
            login_count = users.login_count + 1,
            last_login_at = excluded.last_login_at`
    ).bind(qq, email, now, now).run();

    const token = await signJWT({ qq, email, exp: Math.floor(now / 1000) + 86400 }, env.JWT_SECRET);
    return jsonResponse({ ok: true, token, user: { qq, email } });
}

async function handleListBooks(env) {
    const { results } = await env.DB.prepare(
        'SELECT id, title, author, category, pages, cover_gradient, accent_color, description FROM books ORDER BY created_at DESC'
    ).all();
    return jsonResponse({ ok: true, books: results });
}

async function handleGetUserBookQuotas(userQq, bookId, env) {
    const quotas = await resolveUserBookQuotas(userQq, bookId, env);
    return jsonResponse({ ok: true, bookId, quotas });
}

// 4. 创建指定格式的按需打标任务并触发 GitHub Actions
async function handleCreateTask(request, env, user) {
    const { bookId, password, editionFormat = 'general' } = await request.json();
    const fmt = VALID_FORMATS.includes(editionFormat) ? editionFormat : 'general';

    const book = await env.DB.prepare('SELECT * FROM books WHERE id = ?').bind(bookId).first();
    if (!book) {
        return jsonResponse({ error: '未找到指定图书' }, 404);
    }
    if (book.password !== password) {
        return jsonResponse({ error: '图书提取密码错误，请核对后重试' }, 403);
    }

    const quotas = await resolveUserBookQuotas(user.qq, bookId, env);
    const fmtQuota = quotas[fmt];
    if (!fmtQuota.allowed) {
        return jsonResponse({ error: `您的【${FORMAT_LABELS[fmt]}】下载权限已被管理员限制` }, 403);
    }
    if (fmtQuota.remaining <= 0) {
        return jsonResponse({ error: `【${FORMAT_LABELS[fmt]}】下载次数已达上限（${fmtQuota.used}/${fmtQuota.max} 次），请尝试其他版本或联系管理员` }, 403);
    }

    const existing = await env.DB.prepare(
        `SELECT * FROM watermark_tasks
         WHERE book_id = ? AND user_qq = ? AND edition_format = ? AND status IN ('queued', 'processing', 'completed')
         ORDER BY created_at DESC LIMIT 1`
    ).bind(bookId, user.qq, fmt).first();

    if (existing) {
        return jsonResponse({
            ok: true,
            reused: true,
            taskId: existing.task_id,
            editionFormat: fmt,
            status: existing.status,
            signature: existing.signature,
            quotas
        });
    }

    if (!env.GITHUB_REPO || !env.GITHUB_TOKEN) {
        return jsonResponse({ error: '服务端尚未配置 GITHUB_REPO 或 GITHUB_TOKEN 环境变量' }, 500);
    }

    const taskId = crypto.randomUUID();
    const now = Date.now();
    const signature = await generateHmacSignature(`${user.qq}:${book.id}:${fmt}:${now}`, env.JWT_SECRET);
    const outputKey = `outputs/${book.id}/${user.qq}_${fmt}_${taskId}.epub`;

    await env.DB.prepare(
        `INSERT INTO watermark_tasks
         (task_id, book_id, user_qq, user_email, edition_format, status, r2_output_key, signature, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)`
    ).bind(taskId, book.id, user.qq, user.email, fmt, outputKey, signature, now, now).run();

    const callbackUrl = `${new URL(request.url).origin}/api/webhooks/github-callback`;
    const ghRes = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Moyun-Cloudflare-Worker',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            event_type: 'epub-watermark-job',
            client_payload: {
                task_id: taskId,
                book_id: book.id,
                book_title: book.title,
                edition_format: fmt,
                source_key: book.r2_source_key,
                output_key: outputKey,
                user_qq: user.qq,
                user_email: user.email,
                signature: signature,
                timestamp: now,
                callback_url: callbackUrl
            }
        })
    });

    if (!ghRes.ok) {
        const ghErr = await ghRes.text();
        await env.DB.prepare(
            `UPDATE watermark_tasks SET status = 'failed', error_msg = ?, updated_at = ? WHERE task_id = ?`
        ).bind(`GitHub Actions 触发失败: ${ghErr}`, Date.now(), taskId).run();
        return jsonResponse({ error: '触发后台打标流水线失败，请联系管理员' }, 502);
    }

    return jsonResponse({
        ok: true,
        reused: false,
        taskId,
        editionFormat: fmt,
        status: 'queued',
        signature,
        quotas
    });
}

async function handleGetTaskStatus(taskId, env, user) {
    const task = await env.DB.prepare(
        'SELECT * FROM watermark_tasks WHERE task_id = ? AND user_qq = ?'
    ).bind(taskId, user.qq).first();

    if (!task) {
        return jsonResponse({ error: '未找到指定任务' }, 404);
    }

    return jsonResponse({
        ok: true,
        task: {
            taskId: task.task_id,
            editionFormat: task.edition_format || 'general',
            status: task.status,
            signature: task.signature,
            dctPsnr: task.dct_psnr,
            dctVerified: Boolean(task.dct_verified),
            sha256: task.sha256_hash,
            fileSize: task.file_size,
            errorMsg: task.error_msg,
            downloadUrl: task.status === 'completed' ? `/api/download/${task.task_id}` : null
        }
    });
}

async function handleGithubCallback(request, env) {
    const secret = request.headers.get('X-Webhook-Secret');
    if (!env.WEBHOOK_SECRET || secret !== env.WEBHOOK_SECRET) {
        return jsonResponse({ error: 'Webhook 密钥校验失败' }, 401);
    }

    const body = await request.json();
    const { task_id, status, dct_psnr, dct_verified, sha256_hash, file_size, error_msg } = body;
    if (!task_id || !status) {
        return jsonResponse({ error: '缺少必要回调参数' }, 400);
    }

    const now = Date.now();
    await env.DB.prepare(
        `UPDATE watermark_tasks
         SET status = ?,
             dct_psnr = COALESCE(?, dct_psnr),
             dct_verified = COALESCE(?, dct_verified),
             sha256_hash = COALESCE(?, sha256_hash),
             file_size = COALESCE(?, file_size),
             error_msg = COALESCE(?, error_msg),
             updated_at = ?
         WHERE task_id = ?`
    ).bind(
        status,
        dct_psnr ?? null,
        dct_verified !== undefined ? (dct_verified ? 1 : 0) : null,
        sha256_hash ?? null,
        file_size ?? null,
        error_msg ?? null,
        now,
        task_id
    ).run();

    return jsonResponse({ ok: true });
}

// 7. 鉴权代理流式下载 R2 文件并校验/扣减对应版本格式配额
async function handleDownloadR2File(request, taskId, env) {
    const url = new URL(request.url);
    const queryToken = url.searchParams.get('token');
    const authHeader = request.headers.get('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

    if (!bearerToken) {
        return jsonResponse({ error: '缺少下载授权令牌' }, 401);
    }
    const user = await verifyJWT(bearerToken, env.JWT_SECRET);
    if (!user || !user.qq) {
        return jsonResponse({ error: '下载令牌无效或已过期，请重新登录' }, 401);
    }

    const task = await env.DB.prepare(
        `SELECT t.*, b.title AS book_title
         FROM watermark_tasks t
         LEFT JOIN books b ON t.book_id = b.id
         WHERE t.task_id = ? AND t.user_qq = ?`
    ).bind(taskId, user.qq).first();

    if (!task) {
        return jsonResponse({ error: '未找到匹配的下载任务' }, 404);
    }
    if (task.status !== 'completed' || !task.r2_output_key) {
        return jsonResponse({ error: '专属电子书尚未打标完成，请稍后再试' }, 409);
    }

    const fmt = VALID_FORMATS.includes(task.edition_format) ? task.edition_format : 'general';
    const quotas = await resolveUserBookQuotas(user.qq, task.book_id, env);
    const fmtQuota = quotas[fmt];

    if (!fmtQuota.allowed) {
        return jsonResponse({ error: `您的【${FORMAT_LABELS[fmt]}】下载权限已被管理员限制` }, 403);
    }
    if (fmtQuota.remaining <= 0) {
        return jsonResponse({ error: `【${FORMAT_LABELS[fmt]}】下载次数已达上限（${fmtQuota.used}/${fmtQuota.max} 次）` }, 403);
    }

    const object = await env.R2_BUCKET.get(task.r2_output_key);
    if (!object) {
        return jsonResponse({ error: 'R2 存储中未找到目标文件' }, 404);
    }

    const now = Date.now();
    await env.DB.batch([
        env.DB.prepare(
            'UPDATE watermark_tasks SET download_count = download_count + 1, last_downloaded_at = ?, updated_at = ? WHERE task_id = ?'
        ).bind(now, now, taskId),
        env.DB.prepare(
            'UPDATE users SET download_count = download_count + 1 WHERE qq = ?'
        ).bind(user.qq),
        env.DB.prepare(
            `INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at)
             VALUES (?, ?, ?, 1, ?, ?, ?)
             ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET
                used_count = user_format_quotas.used_count + 1,
                updated_at = excluded.updated_at`
        ).bind(user.qq, task.book_id, fmt, fmtQuota.max, fmtQuota.allowed ? 1 : 0, now)
    ]);

    const safeTitle = (task.book_title || task.book_id).replace(/[\\/:*?"<>|]/g, '_');
    const fileName = `${safeTitle}_${FORMAT_LABELS[fmt]}_${user.qq}.epub`;

    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', 'application/epub+zip');
    headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    if (object.size) {
        headers.set('Content-Length', String(object.size));
    }

    return new Response(object.body, { status: 200, headers });
}

// 8. 开发者后台密码登录
async function handleAdminLogin(request, env) {
    const { password } = await request.json();
    const expectedPwd = env.ADMIN_PASSWORD || 'Yangang@520';
    if (!password || password !== expectedPwd) {
        return jsonResponse({ error: '开发者密码错误，拒绝访问' }, 403);
    }

    const now = Date.now();
    const token = await signJWT({ role: 'admin', exp: Math.floor(now / 1000) + 43200 }, env.JWT_SECRET);
    return jsonResponse({ ok: true, token });
}

// 9. 开发者后台数据看板聚合查询
async function handleAdminDashboard(env) {
    const [usersRes, tasksRes, booksRes, recsRes, annsRes, bannersRes, quotasRes, quotaDefaults] = await Promise.all([
        env.DB.prepare('SELECT * FROM users ORDER BY last_login_at DESC LIMIT 200').all(),
        env.DB.prepare(
            `SELECT t.task_id, t.book_id, b.title AS book_title, t.user_qq, t.user_email,
                    t.edition_format, t.status, t.signature, t.dct_verified, t.download_count,
                    t.created_at, t.last_downloaded_at
             FROM watermark_tasks t
             LEFT JOIN books b ON t.book_id = b.id
             ORDER BY COALESCE(t.last_downloaded_at, t.created_at) DESC
             LIMIT 300`
        ).all(),
        env.DB.prepare(
            'SELECT id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at FROM books ORDER BY created_at DESC'
        ).all(),
        env.DB.prepare(
            'SELECT * FROM book_recommendations ORDER BY created_at DESC LIMIT 200'
        ).all(),
        env.DB.prepare(
            'SELECT * FROM site_announcements ORDER BY sort_order DESC, updated_at DESC LIMIT 100'
        ).all(),
        env.DB.prepare(
            'SELECT * FROM site_banners ORDER BY sort_order DESC, updated_at DESC LIMIT 100'
        ).all(),
        env.DB.prepare(
            'SELECT * FROM user_format_quotas ORDER BY updated_at DESC LIMIT 1000'
        ).all(),
        getGlobalQuotaDefaults(env)
    ]);

    const users = usersRes.results || [];
    const records = tasksRes.results || [];
    const books = booksRes.results || [];
    const recommendations = recsRes.results || [];
    const announcements = annsRes.results || [];
    const banners = bannersRes.results || [];
    const quotas = quotasRes.results || [];
    const totalLogins = users.reduce((sum, u) => sum + (u.login_count || 0), 0);
    const totalDownloads = records.reduce((sum, r) => sum + (r.download_count || 0), 0);

    return jsonResponse({
        ok: true,
        stats: {
            uniqueUsers: users.length,
            totalLogins,
            totalDownloads,
            totalTasks: records.length,
            totalRecommendations: recommendations.length
        },
        users,
        records,
        books,
        recommendations,
        announcements,
        banners,
        quotas,
        quotaDefaults
    });
}

// 9.1 开发者后台：统一更新下载次数上限、重置已用次数与修改权限
async function handleAdminUniformQuotas(request, env) {
    const body = await request.json();
    const { defaults, applyMaxToAll = true, resetUsedAll = false, targetFormat = 'all' } = body;
    const now = Date.now();
    const currentDefaults = await getGlobalQuotaDefaults(env);

    for (const fmt of VALID_FORMATS) {
        if (defaults && defaults[fmt]) {
            if (defaults[fmt].max !== undefined) {
                currentDefaults[fmt].max = Math.max(0, Math.min(9999, Number(defaults[fmt].max) || 0));
            }
            if (defaults[fmt].allowed !== undefined) {
                currentDefaults[fmt].allowed = defaults[fmt].allowed ? 1 : 0;
            }
        }
    }

    const stmts = [
        env.DB.prepare(
            `INSERT INTO system_settings (setting_key, setting_value, updated_at)
             VALUES ('quota_defaults', ?, ?)
             ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`
        ).bind(JSON.stringify(currentDefaults), now)
    ];

    if (applyMaxToAll) {
        for (const fmt of VALID_FORMATS) {
            stmts.push(
                env.DB.prepare(
                    'UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ? WHERE edition_format = ?'
                ).bind(currentDefaults[fmt].max, currentDefaults[fmt].allowed, now, fmt)
            );
        }
    }

    if (resetUsedAll) {
        if (targetFormat && VALID_FORMATS.includes(targetFormat)) {
            stmts.push(
                env.DB.prepare(
                    'UPDATE user_format_quotas SET used_count = 0, updated_at = ? WHERE edition_format = ?'
                ).bind(now, targetFormat)
            );
        } else {
            stmts.push(
                env.DB.prepare(
                    'UPDATE user_format_quotas SET used_count = 0, updated_at = ?'
                ).bind(now)
            );
        }
    }

    await env.DB.batch(stmts);
    return jsonResponse({ ok: true, quotaDefaults: currentDefaults });
}

// 9.2 开发者后台：单独修改指定用户的四格式默认上限/权限 或 单本书籍的已用次数/上限/权限
async function handleAdminUpdateUserQuota(request, env) {
    const body = await request.json();
    const { userQq, userDefaults, syncUserDefaultsToBooks = false, bookId, formatQuotas } = body;
    if (!userQq) {
        return jsonResponse({ error: '缺少目标用户 QQ 号' }, 400);
    }

    const now = Date.now();
    const stmts = [];

    if (userDefaults && typeof userDefaults === 'object') {
        for (const fmt of VALID_FORMATS) {
            if (!userDefaults[fmt]) continue;
            const maxVal = Math.max(0, Math.min(9999, Number(userDefaults[fmt].max ?? 5)));
            const allowedVal = userDefaults[fmt].allowed ? 1 : 0;

            stmts.push(
                env.DB.prepare(
                    `INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at)
                     VALUES (?, '*', ?, 0, ?, ?, ?)
                     ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET
                        max_count = excluded.max_count,
                        is_allowed = excluded.is_allowed,
                        updated_at = excluded.updated_at`
                ).bind(userQq, fmt, maxVal, allowedVal, now)
            );

            if (syncUserDefaultsToBooks) {
                stmts.push(
                    env.DB.prepare(
                        `UPDATE user_format_quotas SET max_count = ?, is_allowed = ?, updated_at = ?
                         WHERE user_qq = ? AND book_id != '*' AND edition_format = ?`
                    ).bind(maxVal, allowedVal, now, userQq, fmt)
                );
            }
        }
    }

    if (bookId && formatQuotas && typeof formatQuotas === 'object') {
        for (const fmt of VALID_FORMATS) {
            if (!formatQuotas[fmt]) continue;
            const usedVal = Math.max(0, Math.min(9999, Number(formatQuotas[fmt].used ?? 0)));
            const maxVal = Math.max(0, Math.min(9999, Number(formatQuotas[fmt].max ?? 5)));
            const allowedVal = formatQuotas[fmt].allowed ? 1 : 0;

            stmts.push(
                env.DB.prepare(
                    `INSERT INTO user_format_quotas (user_qq, book_id, edition_format, used_count, max_count, is_allowed, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(user_qq, book_id, edition_format) DO UPDATE SET
                        used_count = excluded.used_count,
                        max_count = excluded.max_count,
                        is_allowed = excluded.is_allowed,
                        updated_at = excluded.updated_at`
                ).bind(userQq, bookId, fmt, usedVal, maxVal, allowedVal, now)
            );
        }
    }

    if (stmts.length > 0) {
        await env.DB.batch(stmts);
    }
    return jsonResponse({ ok: true });
}

// 10. 开发者后台：上传 EPUB 文件并添加网站展示书籍
async function handleAdminAddBook(request, env) {
    const formData = await request.formData();
    const epubFile = formData.get('epubFile');
    const title = (formData.get('title') || '').toString().trim();
    const author = (formData.get('author') || '').toString().trim() || '佚名 著';
    const category = (formData.get('category') || '').toString().trim() || '精选电子书';
    const pages = (formData.get('pages') || '').toString().trim() || 'EPUB 电子版';
    const password = (formData.get('password') || '').toString().trim();
    const coverGradient = (formData.get('coverGradient') || '').toString().trim() || 'from-sky-700 to-cyan-900';
    const accentColor = (formData.get('accentColor') || '').toString().trim() || 'text-sky-200';
    const description = (formData.get('description') || '').toString().trim() || '暂无书籍简介。';

    if (!title) return jsonResponse({ error: '请输入书籍名称' }, 400);
    if (!password) return jsonResponse({ error: '请设置书籍提取密码' }, 400);
    if (!epubFile || typeof epubFile.arrayBuffer !== 'function' || epubFile.size === 0) {
        return jsonResponse({ error: '请上传有效的 .epub 电子书文件' }, 400);
    }
    if (!epubFile.name.toLowerCase().endsWith('.epub')) {
        return jsonResponse({ error: '仅支持上传 .epub 格式文件' }, 400);
    }

    const customId = (formData.get('id') || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const bookId = customId || `BK-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const r2SourceKey = `source/${bookId}.epub`;
    const now = Date.now();

    const fileBuffer = await epubFile.arrayBuffer();
    await env.R2_BUCKET.put(r2SourceKey, fileBuffer, {
        httpMetadata: { contentType: 'application/epub+zip' },
        customMetadata: { bookId, title, originalFilename: epubFile.name }
    });

    await env.DB.prepare(
        `INSERT INTO books (id, title, author, category, pages, password, r2_source_key, cover_gradient, accent_color, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(bookId, title, author, category, pages, password, r2SourceKey, coverGradient, accentColor, description, now).run();

    return jsonResponse({
        ok: true,
        book: { id: bookId, title, author, category, pages, password, r2_source_key: r2SourceKey, cover_gradient: coverGradient, accent_color: accentColor, description, created_at: now }
    });
}

// 11. 开发者后台：删除网站展示书籍及关联文件
async function handleAdminDeleteBook(bookId, env) {
    const book = await env.DB.prepare('SELECT id, r2_source_key FROM books WHERE id = ?').bind(bookId).first();
    if (!book) {
        return jsonResponse({ error: '未找到指定书籍或已被删除' }, 404);
    }

    const { results: tasks } = await env.DB.prepare(
        'SELECT r2_output_key FROM watermark_tasks WHERE book_id = ?'
    ).bind(bookId).all();

    const r2KeysToDelete = [];
    if (book.r2_source_key) r2KeysToDelete.push(book.r2_source_key);
    for (const t of (tasks || [])) {
        if (t.r2_output_key) r2KeysToDelete.push(t.r2_output_key);
    }

    if (r2KeysToDelete.length > 0) {
        await Promise.allSettled(r2KeysToDelete.map(key => env.R2_BUCKET.delete(key)));
    }

    await env.DB.batch([
        env.DB.prepare('DELETE FROM user_format_quotas WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM watermark_tasks WHERE book_id = ?').bind(bookId),
        env.DB.prepare('DELETE FROM books WHERE id = ?').bind(bookId)
    ]);

    return jsonResponse({ ok: true, deletedId: bookId });
}

// 12. 登录者提交推荐书籍与评论
async function handleCreateRecommendation(request, env, user) {
    const { bookTitle, bookAuthor, comment } = await request.json();
    const cleanTitle = (bookTitle || '').toString().trim();
    const cleanAuthor = (bookAuthor || '').toString().trim();
    const cleanComment = (comment || '').toString().trim();

    if (!cleanTitle) {
        return jsonResponse({ error: '请输入推荐的书籍名称' }, 400);
    }

    const id = `REC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();

    await env.DB.prepare(
        `INSERT INTO book_recommendations (id, user_qq, user_email, book_title, book_author, comment, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).bind(id, user.qq, user.email, cleanTitle, cleanAuthor, cleanComment, now).run();

    return jsonResponse({
        ok: true,
        recommendation: { id, user_qq: user.qq, user_email: user.email, book_title: cleanTitle, book_author: cleanAuthor, comment: cleanComment, status: 'pending', created_at: now }
    });
}

async function handleUpdateRecommendationStatus(recId, request, env) {
    const { status } = await request.json();
    const nextStatus = status === 'adopted' ? 'adopted' : 'pending';
    await env.DB.prepare('UPDATE book_recommendations SET status = ? WHERE id = ?').bind(nextStatus, recId).run();
    return jsonResponse({ ok: true, id: recId, status: nextStatus });
}

async function handleDeleteRecommendation(recId, env) {
    await env.DB.prepare('DELETE FROM book_recommendations WHERE id = ?').bind(recId).run();
    return jsonResponse({ ok: true, deletedId: recId });
}

async function handleAdminCreateAnnouncement(request, env) {
    const { tag, title, content, is_active, sort_order } = await request.json();
    const cleanTitle = (title || '').toString().trim();
    if (!cleanTitle) return jsonResponse({ error: '请输入公告标题' }, 400);

    const cleanTag = (tag || '网站公告').toString().trim() || '网站公告';
    const cleanContent = (content || '').toString().trim();
    const activeVal = is_active === false || is_active === 0 ? 0 : 1;
    const orderVal = Number.isFinite(Number(sort_order)) ? Number(sort_order) : 0;
    const id = `ANN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();

    await env.DB.prepare(
        `INSERT INTO site_announcements (id, tag, title, content, is_active, sort_order, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, cleanTag, cleanTitle, cleanContent, activeVal, orderVal, now, now).run();

    return jsonResponse({
        ok: true,
        announcement: { id, tag: cleanTag, title: cleanTitle, content: cleanContent, is_active: activeVal, sort_order: orderVal, updated_at: now, created_at: now }
    });
}

async function handleAdminUpdateAnnouncement(annId, request, env) {
    const existing = await env.DB.prepare('SELECT * FROM site_announcements WHERE id = ?').bind(annId).first();
    if (!existing) return jsonResponse({ error: '未找到指定公告' }, 404);

    const body = await request.json();
    const cleanTag = body.tag !== undefined ? (String(body.tag).trim() || '网站公告') : existing.tag;
    const cleanTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (!cleanTitle) return jsonResponse({ error: '公告标题不能为空' }, 400);
    const cleanContent = body.content !== undefined ? String(body.content).trim() : existing.content;
    const activeVal = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;
    const orderVal = body.sort_order !== undefined && Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : existing.sort_order;
    const now = Date.now();

    await env.DB.prepare(
        `UPDATE site_announcements
         SET tag = ?, title = ?, content = ?, is_active = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`
    ).bind(cleanTag, cleanTitle, cleanContent, activeVal, orderVal, now, annId).run();

    return jsonResponse({
        ok: true,
        announcement: { ...existing, tag: cleanTag, title: cleanTitle, content: cleanContent, is_active: activeVal, sort_order: orderVal, updated_at: now }
    });
}

async function handleAdminDeleteAnnouncement(annId, env) {
    await env.DB.prepare('DELETE FROM site_announcements WHERE id = ?').bind(annId).run();
    return jsonResponse({ ok: true, deletedId: annId });
}

// 18. 开发者后台：新增登录后首页顶端展示图片
async function handleAdminCreateBanner(request, env) {
    const contentType = request.headers.get('Content-Type') || '';
    const bannerId = `BNR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = Date.now();

    let title = '';
    let linkUrl = '';
    let isActive = 1;
    let sortOrder = 0;
    let imageUrl = '';
    let r2Key = '';

    if (contentType.includes('multipart/form-data')) {
        const formData = await request.formData();
        title = (formData.get('title') || '').toString().trim();
        linkUrl = (formData.get('linkUrl') || '').toString().trim();
        isActive = formData.get('is_active') === '0' || formData.get('is_active') === 'false' ? 0 : 1;
        sortOrder = Number.isFinite(Number(formData.get('sort_order'))) ? Number(formData.get('sort_order')) : 0;

        const imageFile = formData.get('imageFile');
        const inputUrl = (formData.get('imageUrl') || '').toString().trim();

        if (imageFile && typeof imageFile.arrayBuffer === 'function' && imageFile.size > 0) {
            const ext = (imageFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
            r2Key = `banners/${bannerId}.${ext}`;
            await env.R2_BUCKET.put(r2Key, await imageFile.arrayBuffer(), {
                httpMetadata: { contentType: imageFile.type || 'image/jpeg' },
                customMetadata: { bannerId, originalFilename: imageFile.name }
            });
            imageUrl = `/api/banners/file/${bannerId}`;
        } else if (inputUrl) {
            imageUrl = inputUrl;
        } else {
            return jsonResponse({ error: '请上传图片文件或填写图片链接 URL' }, 400);
        }
    } else {
        const body = await request.json();
        title = (body.title || '').toString().trim();
        linkUrl = (body.linkUrl || body.link_url || '').toString().trim();
        isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;
        sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;
        imageUrl = (body.imageUrl || body.image_url || '').toString().trim();
        if (!imageUrl) {
            return jsonResponse({ error: '请填写图片链接 URL' }, 400);
        }
    }

    await env.DB.prepare(
        `INSERT INTO site_banners (id, title, image_url, r2_key, link_url, is_active, sort_order, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(bannerId, title, imageUrl, r2Key, linkUrl, isActive, sortOrder, now, now).run();

    return jsonResponse({
        ok: true,
        banner: { id: bannerId, title, image_url: imageUrl, r2_key: r2Key, link_url: linkUrl, is_active: isActive, sort_order: sortOrder, updated_at: now, created_at: now }
    });
}

// 19. 开发者后台：修改/替换登录后首页顶端展示图片
async function handleAdminUpdateBanner(bannerId, request, env) {
    const existing = await env.DB.prepare('SELECT * FROM site_banners WHERE id = ?').bind(bannerId).first();
    if (!existing) return jsonResponse({ error: '未找到指定顶端图片' }, 404);

    const contentType = request.headers.get('Content-Type') || '';
    const now = Date.now();

    let title = existing.title;
    let linkUrl = existing.link_url;
    let isActive = existing.is_active;
    let sortOrder = existing.sort_order;
    let imageUrl = existing.image_url;
    let r2Key = existing.r2_key;

    if (contentType.includes('multipart/form-data')) {
        const formData = await request.formData();
        if (formData.has('title')) title = formData.get('title').toString().trim();
        if (formData.has('linkUrl')) linkUrl = formData.get('linkUrl').toString().trim();
        if (formData.has('is_active')) {
            const v = formData.get('is_active').toString();
            isActive = v === '0' || v === 'false' ? 0 : 1;
        }
        if (formData.has('sort_order') && Number.isFinite(Number(formData.get('sort_order')))) {
            sortOrder = Number(formData.get('sort_order'));
        }

        const imageFile = formData.get('imageFile');
        const inputUrl = (formData.get('imageUrl') || '').toString().trim();

        if (imageFile && typeof imageFile.arrayBuffer === 'function' && imageFile.size > 0) {
            if (existing.r2_key) {
                await env.R2_BUCKET.delete(existing.r2_key).catch(() => {});
            }
            const ext = (imageFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
            r2Key = `banners/${bannerId}_${now}.${ext}`;
            await env.R2_BUCKET.put(r2Key, await imageFile.arrayBuffer(), {
                httpMetadata: { contentType: imageFile.type || 'image/jpeg' },
                customMetadata: { bannerId, originalFilename: imageFile.name }
            });
            imageUrl = `/api/banners/file/${bannerId}`;
        } else if (inputUrl && inputUrl !== existing.image_url) {
            if (existing.r2_key) {
                await env.R2_BUCKET.delete(existing.r2_key).catch(() => {});
                r2Key = '';
            }
            imageUrl = inputUrl;
        }
    } else {
        const body = await request.json();
        if (body.title !== undefined) title = String(body.title).trim();
        if (body.linkUrl !== undefined || body.link_url !== undefined) {
            linkUrl = String(body.linkUrl ?? body.link_url).trim();
        }
        if (body.is_active !== undefined) isActive = body.is_active ? 1 : 0;
        if (body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))) {
            sortOrder = Number(body.sort_order);
        }
        const nextUrl = body.imageUrl ?? body.image_url;
        if (nextUrl && String(nextUrl).trim() !== existing.image_url) {
            if (existing.r2_key) {
                await env.R2_BUCKET.delete(existing.r2_key).catch(() => {});
                r2Key = '';
            }
            imageUrl = String(nextUrl).trim();
        }
    }

    await env.DB.prepare(
        `UPDATE site_banners
         SET title = ?, image_url = ?, r2_key = ?, link_url = ?, is_active = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`
    ).bind(title, imageUrl, r2Key, linkUrl, isActive, sortOrder, now, bannerId).run();

    return jsonResponse({
        ok: true,
        banner: { ...existing, title, image_url: imageUrl, r2_key: r2Key, link_url: linkUrl, is_active: isActive, sort_order: sortOrder, updated_at: now }
    });
}

// 20. 开发者后台：删除登录后首页顶端展示图片
async function handleAdminDeleteBanner(bannerId, env) {
    const existing = await env.DB.prepare('SELECT r2_key FROM site_banners WHERE id = ?').bind(bannerId).first();
    if (existing && existing.r2_key) {
        await env.R2_BUCKET.delete(existing.r2_key).catch(() => {});
    }
    await env.DB.prepare('DELETE FROM site_banners WHERE id = ?').bind(bannerId).run();
    return jsonResponse({ ok: true, deletedId: bannerId });
}

async function requireAdminAuth(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    const payload = await verifyJWT(auth.slice(7), env.JWT_SECRET);
    return payload && payload.role === 'admin' ? payload : null;
}

/**
 * -------------------------------------------------------------------------
 * 加密与工具函数（基于 Web Crypto API，零第三方依赖）
 * -------------------------------------------------------------------------
 */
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
    const header = b64u({ alg: 'HS256', typ: 'JWT' });
    const body = b64u(payload);
    const data = `${header}.${body}`;

    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(data));
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${data}.${sigB64}`;
}

async function verifyJWT(token, secret) {
    try {
        const [header, body, sig] = token.split('.');
        if (!header || !body || !sig) return null;
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        const sigBin = Uint8Array.from(atob(sig.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        const valid = await crypto.subtle.verify('HMAC', key, sigBin, enc.encode(`${header}.${body}`));
        if (!valid) return null;

        const payload = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.exp && Date.now() / 1000 > payload.exp) return null;
        return payload;
    } catch {
        return null;
    }
}