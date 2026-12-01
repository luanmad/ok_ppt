"""用本机 PowerPoint 把整本 PPT 导出 PDF，再逐页渲染为预览图。

特点：
  - 一次性导出 PDF（比逐页 Export 快很多），PyMuPDF 批量栅格化；
  - 生成全部页（默认上限 200 页，覆盖站内最长 120 页的模板），供 VIP 查看全本；普通用户由接口限制 10 页；
  - 同时回填真实页数 material.page_count 与 material_pages；
  - 可增量执行：页数、文件都齐的默认跳过。

用法：
  python scripts/export-previews.py --codes PPT00010
  python scripts/export-previews.py --covered            # 已有一页以上预览的 227 本
  python scripts/export-previews.py --category 32        # 按分类 id
  python scripts/export-previews.py --covered --force     # 强制重做
"""
import argparse
import os
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'data' / 'db' / 'app.db'
PREVIEW_ROOT = ROOT / 'data' / 'materials' / 'preview'
TMP_PDF = ROOT / 'data' / 'tmp' / 'preview-pdf'


def load_env():
    env = {}
    p = ROOT / 'apps' / 'api' / '.env'
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines():
            m = line.strip().split('=', 1)
            if len(m) == 2 and m[0] and not m[0].startswith('#'):
                env[m[0].strip()] = m[1].strip().strip('"').strip("'")
    return env


ENV = load_env()
MATERIALS_ROOT = Path(ENV.get('MATERIALS_ROOT', str(ROOT / 'data' / 'materials')))
UPLOAD_ROOT = (ROOT / 'apps' / 'api' / ENV.get('UPLOAD_ROOT', '../../data/materials/uploads')).resolve()


def abs_path(file_key: str) -> Path:
    if file_key.startswith('uploads/'):
        return UPLOAD_ROOT / file_key[len('uploads/'):]
    return MATERIALS_ROOT / file_key


def safe_name(code: str):
    return ''.join(ch for ch in code if ch.isalnum() or ch in '-_')


PPT = None


def get_ppt():
    global PPT
    if PPT is None:
        import win32com.client as win32
        PPT = win32.Dispatch('PowerPoint.Application')
    return PPT


def export_pdf(src: Path, pdf: Path):
    app = get_ppt()
    pres = app.Presentations.Open(str(src), True, False, False)
    try:
        # 2 = ppFixedFormatTypePDF，1 = 打印质量
        try:
            pres.ExportAsFixedFormat(str(pdf), 2, 1)
        except Exception:
            # 兼容旧版本：32 = ppSaveAsPDF
            if pdf.exists():
                pdf.unlink()
            pres.SaveAs(str(pdf), 32)
    finally:
        pres.Close()


def render(pdf: Path, out_dir: Path, width: int, max_pages: int, quality: int):
    doc = pymupdf.open(str(pdf))
    try:
        n = doc.page_count
        pages = []
        for i in range(min(n, max_pages)):
            page = doc.load_page(i)
            zoom = width / page.rect.width
            pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
            img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            file = out_dir / f'p{i + 1}.jpg'
            img.save(file, 'JPEG', quality=quality, optimize=True)
            pages.append({'pageNo': i + 1, 'width': img.width, 'height': img.height})
        return n, pages
    finally:
        doc.close()


def process(row, width, max_pages, quality, force, conn):
    code, file_key, ext, page_count = row['code'], row['file_key'], row['ext'], row['page_count']
    src = abs_path(file_key)
    out_dir = PREVIEW_ROOT / safe_name(code)
    if not src.exists():
        return 'missing-file', 0
    if ext not in ('.ppt', '.pptx'):
        return 'skip-ext', 0

    existing = sorted(out_dir.glob('p*.jpg')) if out_dir.exists() else []
    page_row = conn.execute('SELECT count(*) FROM material_pages WHERE material_id=(SELECT id FROM materials WHERE code=?)', (code,)).fetchone()[0]
    if not force and existing and page_count > 0 and page_row >= min(page_count, max_pages):
        return 'skip', page_count

    out_dir.mkdir(parents=True, exist_ok=True)
    TMP_PDF.mkdir(parents=True, exist_ok=True)
    pdf = TMP_PDF / f'{safe_name(code)}.pdf'
    started = time.time()
    try:
        export_pdf(src, pdf)
        total, pages = render(pdf, out_dir, width, max_pages, quality)
    finally:
        if pdf.exists():
            try:
                pdf.unlink()
            except OSError:
                pass

    # 清理多余的旧图（页数变少时）
    for f in out_dir.glob('p*.jpg'):
        try:
            idx = int(f.stem[1:])
        except ValueError:
            continue
        if idx > len(pages):
            f.unlink()

    material_id = conn.execute('SELECT id FROM materials WHERE code=?', (code,)).fetchone()[0]
    conn.execute('DELETE FROM material_pages WHERE material_id=?', (material_id,))
    if pages:
        conn.executemany(
            'INSERT INTO material_pages (material_id, page_no, image_key, width, height) VALUES (?,?,?,?,?)',
            [(material_id, p['pageNo'], f'{safe_name(code)}/p{p["pageNo"]}.jpg', p['width'], p['height']) for p in pages],
        )
    conn.execute('UPDATE materials SET page_count=? WHERE code=?', (total, code))
    conn.commit()
    return 'ok', total


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--codes', default='')
    ap.add_argument('--covered', action='store_true')
    ap.add_argument('--category', type=int, default=0)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--width', type=int, default=1600)
    ap.add_argument('--max-pages', type=int, default=200)
    ap.add_argument('--quality', type=int, default=82)
    ap.add_argument('--force', action='store_true')
    args = ap.parse_args()

    conn = sqlite3.connect(DB, timeout=30)
    conn.row_factory = sqlite3.Row
    where, params = [], []
    if args.codes:
        codes = [c.strip().upper() for c in args.codes.split(',') if c.strip()]
        where.append('code IN (%s)' % ','.join('?' * len(codes)))
        params.extend(codes)
    if args.covered:
        # 只处理“已经有一页以上预览图”的老资料，避免把全库无图资料一起排队
        where.append('EXISTS (SELECT 1 FROM material_pages mp WHERE mp.material_id = materials.id)')
    if args.category:
        where.append('category_id = ?')
        params.append(args.category)
    sql = 'SELECT code, file_key, ext, page_count FROM materials'
    if where:
        sql += ' WHERE ' + ' AND '.join(where)
    sql += ' ORDER BY code'
    rows = conn.execute(sql, params).fetchall()
    if args.limit:
        rows = rows[: args.limit]

    total = len(rows)
    print(f'待处理 {total} 本，宽度 {args.width}px，最多 {args.max_pages} 页')
    result = {'ok': 0, 'skip': 0, 'missing-file': 0, 'skip-ext': 0, 'error': 0}
    errors = []
    started = time.time()
    for i, row in enumerate(rows, 1):
        try:
            status, n = process(row, args.width, args.max_pages, args.quality, args.force, conn)
        except Exception as e:  # noqa: BLE001
            status, n = 'error', 0
            errors.append({'code': row['code'], 'error': str(e)[:300]})
            try:
                conn.rollback()
            except Exception:
                pass
        result[status] = result.get(status, 0) + 1
        if i % 10 == 0 or i == total:
            print(f'[{i}/{total}] ok={result["ok"]} skip={result["skip"]} err={result["error"]} 用时 {time.time()-started:.0f}s')
    if errors:
        (ROOT / 'data' / 'preview-errors.json').write_text(
            __import__('json').dumps(errors, ensure_ascii=False, indent=2), encoding='utf-8'
        )
    print('完成：', result)
    conn.close()
    if PPT is not None:
        try:
            PPT.Quit()
        except Exception:
            pass
    return 0 if result['error'] == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
