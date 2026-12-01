# -*- coding: utf-8 -*-
"""用 WPS 演示导出 PDF，再渲染整本预览（PowerPoint 未激活时的替代）。"""
import argparse
import json
import sqlite3
import time
from pathlib import Path

import pymupdf
import win32com.client
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'data' / 'db' / 'app.db'
PREVIEW_ROOT = ROOT / 'data' / 'materials' / 'preview'
TMP_PDF = ROOT / 'data' / 'tmp' / 'preview-pdf'
LOG = ROOT / 'data' / 'tmp' / 'preview-wps-progress.json'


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
PPT = None


def abs_path(file_key):
    if file_key.startswith('uploads/'):
        return UPLOAD_ROOT / file_key[len('uploads/'):]
    return MATERIALS_ROOT / file_key


def safe_name(code):
    return ''.join(ch for ch in code if ch.isalnum() or ch in '-_')


def get_ppt():
    global PPT
    if PPT is None:
        PPT = win32com.client.Dispatch('KWPP.Application')
        PPT.Visible = True
    return PPT


def export_pdf(src, pdf):
    app = get_ppt()
    if pdf.exists():
        pdf.unlink()
    pres = app.Presentations.Open(str(src))
    try:
        pres.SaveAs(str(pdf), 32)
    finally:
        pres.Close()


def render(pdf, out_dir, width, max_pages, quality):
    doc = pymupdf.open(str(pdf))
    try:
        n = doc.page_count
        pages = []
        for i in range(min(n, max_pages)):
            page = doc.load_page(i)
            zoom = width / page.rect.width
            pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
            img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            img.save(out_dir / f'p{i + 1}.jpg', 'JPEG', quality=quality, optimize=True)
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
    sql = 'SELECT code, file_key, ext, page_count FROM materials'
    if where:
        sql += ' WHERE ' + ' AND '.join(where)
    sql += ' ORDER BY code'
    rows = conn.execute(sql, params).fetchall()
    print(f'待处理 {len(rows)} 本', flush=True)
    result = {'ok': 0, 'skip': 0, 'missing-file': 0, 'skip-ext': 0, 'error': 0}
    errors = []
    started = time.time()
    for i, row in enumerate(rows, 1):
        try:
            status, n = process(row, args.width, args.max_pages, args.quality, args.force, conn)
        except Exception as e:
            status, n = 'error', 0
            errors.append({'code': row['code'], 'error': str(e)[:300]})
            try:
                conn.rollback()
            except Exception:
                pass
        result[status] = result.get(status, 0) + 1
        info = {'i': i, 'total': len(rows), 'code': row['code'], 'status': status, 'pages': n, 'result': result, 'errors': errors[-3:], 'elapsed': round(time.time() - started)}
        LOG.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'[{i}/{len(rows)}] {row["code"]} {status} {n}页 elapsed={time.time()-started:.0f}s', flush=True)
    conn.close()
    print('完成', result, 'errors', errors, flush=True)


if __name__ == '__main__':
    main()
