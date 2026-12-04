"""把整本 PPT 导出 PDF，再逐页渲染为预览图。

优先使用 LibreOffice（无需 Office 激活，适合服务器/本机），找不到时回退 PowerPoint。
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
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'data' / 'db' / 'app.db'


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


def setting(key: str, default: str = '') -> str:
    """进程环境优先，其次 apps/api/.env；Docker 与裸机共用同一套变量。"""
    return os.environ.get(key) or ENV.get(key) or default


def resolve_path(key: str, default: Path, base: Path) -> Path:
    raw = setting(key)
    if not raw:
        return Path(default)
    p = Path(raw)
    return p.resolve() if p.is_absolute() else (base / p).resolve()


MATERIALS_ROOT = resolve_path('MATERIALS_ROOT', ROOT / 'data' / 'materials' / 'ppt', ROOT)
UPLOAD_ROOT = resolve_path('UPLOAD_ROOT', ROOT / 'data' / 'materials' / 'uploads', ROOT / 'apps' / 'api')
PREVIEW_ROOT = resolve_path('PREVIEW_ROOT', ROOT / 'data' / 'materials' / 'preview', ROOT / 'apps' / 'api')
TMP_ROOT = resolve_path('TMP_ROOT', ROOT / 'data' / 'tmp', ROOT / 'apps' / 'api')
TMP_PDF = TMP_ROOT / 'preview-pdf'


def abs_path(file_key: str) -> Path:
    if file_key.startswith('uploads/'):
        return UPLOAD_ROOT / file_key[len('uploads/'):]
    return MATERIALS_ROOT / file_key


def safe_name(code: str):
    return ''.join(ch for ch in code if ch.isalnum() or ch in '-_')


def write_progress(p, stage: str, progress: float, done: int = 0, total: int = 0, error=None):
    if not p:
        return
    try:
        p = Path(p)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix('.tmp')
        tmp.write_text(
            json.dumps(
                {
                    'stage': stage,
                    'progress': round(max(0, min(100, progress)), 1),
                    'done': done,
                    'total': total,
                    'error': error,
                    'updatedAt': int(time.time() * 1000),
                },
                ensure_ascii=False,
            ),
            encoding='utf-8',
        )
        os.replace(tmp, p)
    except Exception:
        pass


PPT = None


def get_ppt():
    global PPT
    if PPT is None:
        import win32com.client as win32
        PPT = win32.Dispatch('PowerPoint.Application')
    return PPT


SOFFICE_CANDIDATES = [
    os.environ.get('SOFFICE_BIN', ''),
    r'C:\Program Files\LibreOffice\program\soffice.exe',
    r'C:\Program Files (x86)\LibreOffice\program\soffice.exe',
    '/usr/bin/soffice',
    '/usr/local/bin/soffice',
    '/opt/libreoffice/program/soffice',
]


def find_soffice():
    for p in SOFFICE_CANDIDATES:
        if not p:
            continue
        if Path(p).exists():
            return str(p)
    return shutil.which('soffice') or shutil.which('libreoffice')


def export_pdf_powerpoint(src: Path, pdf: Path):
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


def soffice_convert(soffice: str, src: Path, pdf: Path):
    """调用 LibreOffice 把 src 转成 pdf；失败抛异常。"""
    TMP_PDF.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='lo-out-', dir=str(TMP_PDF)) as out_dir:
        profile = Path(out_dir) / 'profile'
        cmd = [
            soffice,
            '--headless',
            f'-env:UserInstallation={profile.as_uri()}',
            '--convert-to',
            'pdf',
            '--outdir',
            out_dir,
            str(src),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=240)
        targets = sorted(Path(out_dir).glob('*.pdf'))
        if proc.returncode != 0 or not targets:
            raise RuntimeError((proc.stderr or proc.stdout or 'LibreOffice 导出 PDF 失败').strip()[:300])
        if pdf.exists():
            pdf.unlink()
        shutil.move(str(targets[0]), str(pdf))


def repair_pptx(src: Path) -> Path | None:
    """用 python-pptx 重存一份副本，修复 LibreOffice 无法解析的异常部件。

    只在 .pptx 且安装 python-pptx 时可用；重存会丢弃少数不支持的对象（视觉基本不变）。
    """
    if src.suffix.lower() != '.pptx':
        return None
    try:
        from pptx import Presentation
    except Exception:
        return None
    out = TMP_PDF / f'{safe_name(src.stem)}-repaired-{int(time.time())}.pptx'
    try:
        TMP_PDF.mkdir(parents=True, exist_ok=True)
        prs = Presentation(str(src))
        prs.save(str(out))
        return out if out.exists() and out.stat().st_size > 0 else None
    except Exception:
        try:
            if out.exists():
                out.unlink()
        except OSError:
            pass
        return None


def export_pdf(src: Path, pdf: Path):
    """导出 PDF：LibreOffice → python-pptx 修复后重试 → PowerPoint COM。"""
    errors = []
    soffice = find_soffice()
    if soffice:
        try:
            soffice_convert(soffice, src, pdf)
            return
        except Exception as e:
            errors.append(f'LibreOffice: {e}')

        # LibreOffice 打不开时，常见原因是原件里有异常部件；重存一份副本再试
        fixed = repair_pptx(src)
        if fixed:
            try:
                soffice_convert(soffice, fixed, pdf)
                return
            except Exception as e:
                errors.append(f'LibreOffice(重存副本): {e}')
            finally:
                try:
                    fixed.unlink()
                except OSError:
                    pass
    else:
        errors.append('未找到 LibreOffice')

    try:
        export_pdf_powerpoint(src, pdf)
        return
    except Exception as e:
        errors.append(f'PowerPoint: {e}')
    raise RuntimeError(' | '.join(errors)[:300])


def render(pdf: Path, out_dir: Path, width: int, max_pages: int, quality: int, on_page=None):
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
            if on_page:
                on_page(i + 1, min(n, max_pages))
        return n, pages
    finally:
        doc.close()


def process(row, width, max_pages, quality, force, conn, progress_file=None):
    code, file_key, ext, page_count = row['code'], row['file_key'], row['ext'], row['page_count']

    def report(stage, progress, done=0, total=0, error=None):
        write_progress(progress_file, stage, progress, done, total, error)

    src = abs_path(file_key)
    out_dir = PREVIEW_ROOT / safe_name(code)
    if not src.exists():
        report('error', 0, error='源文件不存在')
        return 'missing-file', 0
    if ext not in ('.ppt', '.pptx'):
        report('error', 0, error='不是 PPT 文件')
        return 'skip-ext', 0

    existing = sorted(out_dir.glob('p*.jpg')) if out_dir.exists() else []
    page_row = conn.execute('SELECT count(*) FROM material_pages WHERE material_id=(SELECT id FROM materials WHERE code=?)', (code,)).fetchone()[0]
    if not force and existing and page_count > 0 and page_row >= min(page_count, max_pages):
        report('done', 100, page_row, page_count)
        return 'skip', page_count

    out_dir.mkdir(parents=True, exist_ok=True)
    TMP_PDF.mkdir(parents=True, exist_ok=True)
    pdf = TMP_PDF / f'{safe_name(code)}.pdf'
    started = time.time()
    try:
        report('exporting', 12)
        export_pdf(src, pdf)
        report('rendering', 20, 0, page_count)

        def on_page(done, total):
            pct = 20 + (75 * done / max(1, total))
            report('rendering', pct, done, total)

        total, pages = render(pdf, out_dir, width, max_pages, quality, on_page)
        report('saving', 97, len(pages), total)
    except Exception as e:
        report('error', 0, error=str(e)[:300])
        raise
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
    report('done', 100, len(pages), total)
    return 'ok', total


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--codes', default='')
    ap.add_argument('--covered', action='store_true')
    ap.add_argument('--missing', action='store_true', help='只处理还没有任何预览页的资料')
    ap.add_argument('--shard', default='', help='分片，如 0/3：按编号取模，便于多进程并行')
    ap.add_argument('--category', type=int, default=0)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--width', type=int, default=1600)
    ap.add_argument('--max-pages', type=int, default=200)
    ap.add_argument('--quality', type=int, default=82)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--progress-file', default='')
    args = ap.parse_args()
    progress_file = Path(args.progress_file) if args.progress_file else None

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
    if args.missing:
        where.append('NOT EXISTS (SELECT 1 FROM material_pages mp WHERE mp.material_id = materials.id)')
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
    if args.shard:
        # 按编号数字取模分片，多个进程各自取模，互不重叠、可断点续跑
        try:
            idx_s, cnt_s = args.shard.split('/')
            idx, cnt = int(idx_s), int(cnt_s)
            if cnt < 1 or not (0 <= idx < cnt):
                raise ValueError
        except ValueError:
            print('--shard 格式应为 i/n，例如 0/3')
            return 2
        rows = [r for r in rows if int(''.join(ch for ch in r['code'] if ch.isdigit()) or 0) % cnt == idx]

    total = len(rows)
    print(f'待处理 {total} 本，宽度 {args.width}px，最多 {args.max_pages} 页')
    result = {'ok': 0, 'skip': 0, 'missing-file': 0, 'skip-ext': 0, 'error': 0}
    errors = []
    started = time.time()
    for i, row in enumerate(rows, 1):
        try:
            status, n = process(
                row, args.width, args.max_pages, args.quality, args.force, conn, progress_file
            )
        except Exception as e:  # noqa: BLE001
            status, n = 'error', 0
            errors.append({'code': row['code'], 'error': str(e)[:300]})
            write_progress(progress_file, 'error', 0, error=str(e)[:300])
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
