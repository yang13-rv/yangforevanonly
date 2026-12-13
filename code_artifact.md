{
  "name": "yang-reading-diary",
  "version": "1.0.0",
  "private": true,
  "description": "Yang的读书日记 - Cloudflare Workers + D1 + R2 + GitHub Actions 多版本防伪电子书平台",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "db:init": "wrangler d1 execute yang-reading-db --remote --file=./schema.sql",
    "db:init:local": "wrangler d1 execute yang-reading-db --local --file=./schema.sql"
  },
  "devDependencies": {
    "wrangler": "^3.99.0"
  }
}