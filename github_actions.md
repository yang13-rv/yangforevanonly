name: EPUB DCT Watermark Pipeline

on:
  repository_dispatch:
    types: [epub-watermark-job]
  workflow_dispatch:
    inputs:
      edition_format:
        description: "测试生成的阅读器版本 (general / kindle / kobo / duokan)"
        required: false
        default: "kindle"
      user_qq:
        description: "测试绑定的 QQ 号码"
        required: false
        default: "1008611"

# 按任务队列独立执行，避免并发互相取消
concurrency:
  group: watermark-job-${{ github.event.client_payload.task_id || github.run_id }}
  cancel-in-progress: false

jobs:
  embed-and-verify:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: 1. 检出打标引擎代码
        uses: actions/checkout@v4

      - name: 2. 配置 Python 3.11 环境
        uses: actions/setup-python@v5
        with:
          python-version: "3.11"
          cache: "pip"

      - name: 3. 安装图像处理与 R2 传输依赖
        run: |
          python -m pip install --upgrade pip
          pip install -r requirements.txt

      - name: 4. 执行 2D-DCT 盲水印嵌入、多版本排版适配并回传 R2
        env:
          DRY_RUN: ${{ github.event_name == 'workflow_dispatch' && 'true' || 'false' }}
          TASK_ID: ${{ github.event.client_payload.task_id || 'dry-run-test' }}
          BOOK_ID: ${{ github.event.client_payload.book_id || 'BK-2026-001' }}
          EDITION_FORMAT: ${{ github.event.client_payload.edition_format || github.event.inputs.edition_format || 'general' }}
          SOURCE_KEY: ${{ github.event.client_payload.source_key }}
          OUTPUT_KEY: ${{ github.event.client_payload.output_key }}
          USER_QQ: ${{ github.event.client_payload.user_qq || github.event.inputs.user_qq || '1008611' }}
          USER_EMAIL: ${{ github.event.client_payload.user_email || '1008611@qq.com' }}
          SIGNATURE: ${{ github.event.client_payload.signature || 'MY-TEST0001-VERIFY02' }}
          TIMESTAMP: ${{ github.event.client_payload.timestamp || '1767225600000' }}
          CALLBACK_URL: ${{ github.event.client_payload.callback_url }}
          R2_ENDPOINT_URL: ${{ secrets.R2_ENDPOINT_URL }}
          R2_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
          R2_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
          R2_BUCKET_NAME: ${{ secrets.R2_BUCKET_NAME }}
          WEBHOOK_SECRET: ${{ secrets.WEBHOOK_SECRET }}
        run: python watermark_epub.py