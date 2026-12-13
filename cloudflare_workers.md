name = "yang-reading-diary"
main = "worker.js"
compatibility_date = "2026-01-01"

# Cloudflare D1 数据库绑定（请将 database_id 替换为您创建的真实 D1 ID）
[[d1_databases]]
binding = "DB"
database_name = "yang-reading-db"
database_id = "00000000-0000-0000-0000-000000000000"

# Cloudflare R2 对象存储绑定（请提前创建名为 yang-ebooks 的存储桶）
[[r2_buckets]]
binding = "R2_BUCKET"
bucket_name = "yang-ebooks"

[vars]
# 管理员后台默认密码（生产环境建议改用 wrangler secret put ADMIN_PASSWORD 覆盖）
ADMIN_PASSWORD = "Yangang@520"