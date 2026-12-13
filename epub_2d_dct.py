"""
=========================================================================
Yang的读书日记 · GitHub Actions EPUB 多版本 2D-DCT 盲水印嵌入与校验引擎
支持四种阅读器定制优化版本:
  - general : 通用版 (Standard EPUB 3.0)
  - kindle  : Kindle 专版 (适配 Send to Kindle / E-Ink 排版与边距)
  - kobo    : Kobo 专版 (适配 Kobo 阅读器分页与字体渲染)
  - duokan  : 多看专版 (适配多看阅读器排版与注释交互样式)
=========================================================================
"""

import hashlib
import io
import math
import os
import re
import sys
import zipfile
import boto3
import numpy as np
import requests
from PIL import Image
from scipy.fftpack import dct, idct

ZW_ZERO = "\u200B"
ZW_ONE = "\u200C"
ZW_START = "\u200D\uFEFF"
ZW_END = "\uFEFF\u200D"

DCT_ALPHA = 28.0

FORMAT_CSS_PATCHES = {
    "general": "\n/* [Yang Edition: Standard EPUB 3.0] */\n",
    "kindle": (
        "\n/* [Yang Edition: Kindle Optimized] */\n"
        "body { margin: 0 !important; padding: 0 !important; orphans: 2; widows: 2; }\n"
        "p { text-indent: 2em; margin-top: 0.45em; margin-bottom: 0.45em; }\n"
    ),
    "kobo": (
        "\n/* [Yang Edition: Kobo Optimized] */\n"
        "body { line-height: 1.78; -webkit-hyphens: auto; }\n"
        "p { text-indent: 2em; text-align: justify; }\n"
    ),
    "duokan": (
        "\n/* [Yang Edition: Duokan Reader Optimized] */\n"
        "body { letter-spacing: 0.02em; line-height: 1.85; }\n"
        "p { text-indent: 2em; margin: 0.75em 0; }\n"
    ),
}


def dct2(block: np.ndarray) -> np.ndarray:
    return dct(dct(block.T, norm="ortho").T, norm="ortho")


def idct2(block: np.ndarray) -> np.ndarray:
    return idct(idct(block.T, norm="ortho").T, norm="ortho")


def payload_to_bits(payload: str) -> list[int]:
    framed = f"<{payload}>".encode("utf-8")
    bits = []
    for byte in framed:
        for i in range(7, -1, -1):
            bits.append((byte >> i) & 1)
    return bits


def embed_dct_watermark(img_bytes: bytes, payload: str, ext: str) -> tuple[bytes, float, bool]:
    img = Image.open(io.BytesIO(img_bytes))
    orig_format = "JPEG" if ext.lower() in (".jpg", ".jpeg") else "PNG"
    has_alpha = img.mode in ("RGBA", "LA")
    alpha_channel = img.split()[-1] if has_alpha else None

    rgb_img = img.convert("RGB")
    ycbcr = np.array(rgb_img.convert("YCbCr"), dtype=np.float64)
    y_channel = ycbcr[:, :, 0].copy()
    h, w = y_channel.shape

    blocks_h, blocks_w = h // 8, w // 8
    bits = payload_to_bits(payload)
    total_blocks = blocks_h * blocks_w

    if total_blocks < len(bits):
        return img_bytes, 100.0, False

    block_idx = 0
    for r in range(blocks_h):
        for c in range(blocks_w):
            bit = bits[block_idx % len(bits)]
            block = y_channel[r * 8 : (r + 1) * 8, c * 8 : (c + 1) * 8]
            coeff = dct2(block)

            c1, c2 = coeff[3, 4], coeff[4, 3]
            if bit == 1:
                if c1 - c2 < DCT_ALPHA:
                    mid = (c1 + c2) / 2.0
                    coeff[3, 4] = mid + DCT_ALPHA / 2.0
                    coeff[4, 3] = mid - DCT_ALPHA / 2.0
            else:
                if c2 - c1 < DCT_ALPHA:
                    mid = (c1 + c2) / 2.0
                    coeff[3, 4] = mid - DCT_ALPHA / 2.0
                    coeff[4, 3] = mid + DCT_ALPHA / 2.0

            y_channel[r * 8 : (r + 1) * 8, c * 8 : (c + 1) * 8] = idct2(coeff)
            block_idx += 1

    y_clipped = np.clip(y_channel, 0, 255)
    mse = np.mean((ycbcr[:, :, 0] - y_clipped) ** 2)
    psnr = 100.0 if mse == 0 else 20.0 * math.log10(255.0 / math.sqrt(mse))

    ycbcr[:, :, 0] = y_clipped
    out_rgb = Image.fromarray(ycbcr.astype(np.uint8), mode="YCbCr").convert("RGB")
    if has_alpha and orig_format == "PNG":
        out_rgb.putalpha(alpha_channel)

    out_buf = io.BytesIO()
    if orig_format == "JPEG":
        out_rgb.save(out_buf, format="JPEG", quality=92)
    else:
        out_rgb.save(out_buf, format="PNG", optimize=True)
    out_bytes = out_buf.getvalue()

    verified = verify_dct_watermark(out_bytes, payload)
    return out_bytes, round(psnr, 2), verified


def verify_dct_watermark(img_bytes: bytes, expected_payload: str) -> bool:
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    y_channel = np.array(img.convert("YCbCr"), dtype=np.float64)[:, :, 0]
    h, w = y_channel.shape
    blocks_h, blocks_w = h // 8, w // 8

    expected_bits = payload_to_bits(expected_payload)
    bit_len = len(expected_bits)
    votes_one = [0] * bit_len
    votes_zero = [0] * bit_len

    block_idx = 0
    for r in range(blocks_h):
        for c in range(blocks_w):
            block = y_channel[r * 8 : (r + 1) * 8, c * 8 : (c + 1) * 8]
            coeff = dct2(block)
            pos = block_idx % bit_len
            if coeff[3, 4] > coeff[4, 3]:
                votes_one[pos] += 1
            else:
                votes_zero[pos] += 1
            block_idx += 1

    extracted_bits = [1 if votes_one[i] >= votes_zero[i] else 0 for i in range(bit_len)]
    return extracted_bits == expected_bits


def encode_zero_width(payload: str) -> str:
    binary = "".join(f"{ord(ch):08b}" for ch in payload)
    hidden = "".join(ZW_ZERO if b == "0" else ZW_ONE for b in binary)
    return ZW_START + hidden + ZW_END


def process_epub(
    source_bytes: bytes,
    user_qq: str,
    user_email: str,
    book_id: str,
    signature: str,
    timestamp: str,
    edition_format: str = "general",
) -> tuple[bytes, float, bool]:
    fmt = edition_format if edition_format in FORMAT_CSS_PATCHES else "general"
    dct_payload = f"QQ:{user_qq}|{signature[:11]}"
    text_payload = f"QQ:{user_qq}|BOOK:{book_id}|FMT:{fmt}|TS:{timestamp}|SIG:{signature}"
    zw_watermark = encode_zero_width(text_payload)

    psnr_list = []
    dct_any_verified = False

    out_stream = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(source_bytes), "r") as zin, zipfile.ZipFile(out_stream, "w") as zout:
        zout.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)

        for item in zin.infolist():
            if item.filename == "mimetype":
                continue

            data = zin.read(item.filename)
            lower_name = item.filename.lower()

            if lower_name.endswith((".jpg", ".jpeg", ".png")):
                ext = os.path.splitext(lower_name)[1]
                try:
                    data, psnr, verified = embed_dct_watermark(data, dct_payload, ext)
                    if verified:
                        psnr_list.append(psnr)
                        dct_any_verified = True
                except Exception as img_err:
                    print(f"[WARN] 图片 {item.filename} DCT 处理跳过: {img_err}")

            elif lower_name.endswith(".css"):
                text = data.decode("utf-8", errors="ignore") + FORMAT_CSS_PATCHES[fmt]
                data = text.encode("utf-8")

            elif lower_name.endswith(".opf"):
                text = data.decode("utf-8", errors="ignore")
                meta_items = (
                    f'\n    <meta property="moyun:watermark-qq">{user_qq}</meta>'
                    f'\n    <meta property="moyun:watermark-email">{user_email}</meta>'
                    f'\n    <meta property="moyun:watermark-book-id">{book_id}</meta>'
                    f'\n    <meta property="moyun:edition-format">{fmt}</meta>'
                    f'\n    <meta property="moyun:watermark-timestamp">{timestamp}</meta>'
                    f'\n    <meta property="moyun:watermark-signature">{signature}</meta>'
                )
                match = re.search(r"</([a-zA-Z0-9_]+:)?metadata>", text, flags=re.IGNORECASE)
                if match:
                    closing_tag = match.group(0)
                    text = text.replace(closing_tag, f"{meta_items}\n  {closing_tag}", 1)
                data = text.encode("utf-8")

            elif lower_name.endswith((".xhtml", ".html", ".htm")):
                text = data.decode("utf-8", errors="ignore")
                text = re.sub(r"</p>", f"{zw_watermark}</p>", text, count=1, flags=re.IGNORECASE)
                data = text.encode("utf-8")

            zout.writestr(item.filename, data, compress_type=zipfile.ZIP_DEFLATED)

    avg_psnr = round(sum(psnr_list) / len(psnr_list), 2) if psnr_list else 0.0
    return out_stream.getvalue(), avg_psnr, dct_any_verified


def notify_worker(callback_url: str, webhook_secret: str, payload: dict):
    resp = requests.post(
        callback_url,
        json=payload,
        headers={"X-Webhook-Secret": webhook_secret, "Content-Type": "application/json"},
        timeout=15,
    )
    resp.raise_for_status()


def build_sample_epub_bytes() -> bytes:
    """生成包含测试封面图的标准 EPUB 3.0 样本，供 GitHub Actions 手动自检使用"""
    img = Image.new("RGB", (256, 384), color=(14, 116, 144))
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zout:
        zout.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        zout.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
            '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>'
            '</container>',
        )
        zout.writestr("OEBPS/style.css", "body { font-family: serif; }\n")
        zout.writestr("OEBPS/cover.png", img_buf.getvalue())
        zout.writestr(
            "OEBPS/chapter1.xhtml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>第一章</h1><p>Yang的读书日记自检样本正文。</p></body></html>',
        )
        zout.writestr(
            "OEBPS/content.opf",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">'
            '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">test-001</dc:identifier>'
            '<dc:title>自检示例图书</dc:title><dc:language>zh-CN</dc:language></metadata>'
            '<manifest><item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="css" href="style.css" media-type="text/css"/>'
            '<item id="cov" href="cover.png" media-type="image/png"/></manifest>'
            '<spine><itemref idref="c1"/></spine></package>',
        )
    return buf.getvalue()


def main():
    dry_run = os.environ.get("DRY_RUN", "false").lower() == "true"
    task_id = os.environ.get("TASK_ID", "dry-run-test")
    book_id = os.environ.get("BOOK_ID", "BK-2026-001")
    edition_format = os.environ.get("EDITION_FORMAT", "general")
    source_key = os.environ.get("SOURCE_KEY", "")
    output_key = os.environ.get("OUTPUT_KEY", "")
    user_qq = os.environ.get("USER_QQ", "1008611")
    user_email = os.environ.get("USER_EMAIL", "1008611@qq.com")
    signature = os.environ.get("SIGNATURE", "MY-TEST0001-VERIFY02")
    timestamp = os.environ.get("TIMESTAMP", "1767225600000")
    callback_url = os.environ.get("CALLBACK_URL", "")
    webhook_secret = os.environ.get("WEBHOOK_SECRET", "")

    if dry_run and not source_key:
        print(f"[DRY-RUN] 正在运行 GitHub Actions 自检模式 | 目标版本: {edition_format} | 测试 QQ: {user_qq}")
        sample_bytes = build_sample_epub_bytes()
        output_bytes, avg_psnr, dct_verified = process_epub(
            sample_bytes, user_qq, user_email, book_id, signature, timestamp, edition_format
        )
        sha256_hash = hashlib.sha256(output_bytes).hexdigest()
        assert dct_verified, "2D-DCT 频域盲水印自提取校验未通过"
        print(
            f"[DRY-RUN SUCCESS] 自检通过 | 版本: {edition_format} | 输出大小: {len(output_bytes)} B | "
            f"平均 PSNR: {avg_psnr} dB | SHA-256: {sha256_hash[:16]}..."
        )
        return

    s3 = boto3.client(
        "s3",
        endpoint_url=os.environ["R2_ENDPOINT_URL"],
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )
    bucket_name = os.environ["R2_BUCKET_NAME"]

    try:
        if callback_url:
            notify_worker(callback_url, webhook_secret, {"task_id": task_id, "status": "processing"})

        print(f"[INFO] 正在从 R2 拉取源文件: {source_key} (目标版本: {edition_format})")
        obj = s3.get_object(Bucket=bucket_name, Key=source_key)
        source_bytes = obj["Body"].read()

        output_bytes, avg_psnr, dct_verified = process_epub(
            source_bytes, user_qq, user_email, book_id, signature, timestamp, edition_format
        )

        sha256_hash = hashlib.sha256(output_bytes).hexdigest()
        file_size = len(output_bytes)
        print(f"[INFO] 打标完成 | 版本: {edition_format} | 大小: {file_size} B | 平均 PSNR: {avg_psnr} dB")

        s3.put_object(
            Bucket=bucket_name,
            Key=output_key,
            Body=output_bytes,
            ContentType="application/epub+zip",
            Metadata={
                "watermark-qq": user_qq,
                "edition-format": edition_format,
                "watermark-signature": signature,
                "sha256": sha256_hash,
            },
        )

        if callback_url:
            notify_worker(
                callback_url,
                webhook_secret,
                {
                    "task_id": task_id,
                    "status": "completed",
                    "dct_psnr": avg_psnr,
                    "dct_verified": dct_verified,
                    "sha256_hash": sha256_hash,
                    "file_size": file_size,
                },
            )
        print("[SUCCESS] 全流程执行完毕。")

    except Exception as exc:
        print(f"[ERROR] 打标流水线异常: {exc}", file=sys.stderr)
        if callback_url:
            try:
                notify_worker(
                    callback_url,
                    webhook_secret,
                    {"task_id": task_id, "status": "failed", "error_msg": str(exc)[:300]},
                )
            except Exception as cb_err:
                print(f"[ERROR] 失败回调发送异常: {cb_err}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()