"""回填资料真实页数（PPT 幻灯片数量），不依赖预览导出数量。

用法：
  python scripts/sync-slide-counts.py            # 全量
  python scripts/sync-slide-counts.py --ext .ppt # 只处理某种格式
  python scripts/sync-slide-counts.py --codes PPT00010,PPT00232

原理：
  .pptx 直接解析 OOXML（python-pptx / zip 兜底），速度快；
  .ppt  通过本机 PowerPoint COM 打开只读计数（较慢，107 个左右）。
"""
import argparse
import json
import os
import sqlite3
import sys
import time
import zipfile
from pathlib import Path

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
MATERIALS_ROOT = Path(ENV.get('MATERIALS_ROOT', str(ROOT / 'data' / 'materials')))
UPLOAD_ROOT = (ROOT / 'apps' / 'api' / ENV.get('UPLOAD_ROOT', '../../data/materials/uploads')).resolve()


def abs_path(file_key: str) -> Path:
    if file_key.startswith('uploads/'):
        return UPLOAD_ROOT / file_key[len('uploads/'):]
    return MATERIALS_ROOT / file_key


def pptx_slides(path: Path):
    try:
        from pptx import Presentation
        return len(Presentation(str(path)).slides)
    except Exception:
        # 兜底：直接数 sldIdLst 节点
        with zipfile.ZipFile(path) as z:
            xml = z.read('ppt/presentation.xml').decode('utf-8', 'ignore')
        return xml.count('<p:sldId ')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--codes', default='')
    ap.add_argument('--ext', default='')
    ap.add_argument('--limit', type=int, default=0)
    args = ap.parse_args()

    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    where, params = [], []
    if args.codes:
        codes = [c.strip().upper() for c in args.codes.split(',') if c.strip()]
        where.append('code IN (%s)' % ','.join('?' * len(codes)))
        params.extend(codes)
    if args.ext:
        where.append('ext = ?')
        params.append(args.ext)
    sql = 'SELECT code, file_key, ext, page_count FROM materials'
    if where:
        sql += ' WHERE ' + ' AND '.join(where)
    sql += ' ORDER BY code'
    rows = conn.execute(sql, params).fetchall()
    if args.limit:
        rows = rows[: args.limit]

    ppt = None
    if any(r['ext'] == '.ppt' for r in rows):
        try:
            import win32com.client as win32
            ppt = win32.Dispatch('PowerPoint.Application')
        except Exception as e:  # noqa: BLE001
            print('无法启动 PowerPoint COM，.ppt 将跳过：', e)

    total = len(rows)
    ok = fail = 0
    errors = []
    started = time.time()
    for i, row in enumerate(rows, 1):
        code, file_key, ext = row['code'], row['file_key'], row['ext']
        p = abs_path(file_key)
        try:
            if not p.exists():
                raise FileNotFoundError(str(p))
            if ext == '.pptx':
                n = pptx_slides(p)
            elif ext == '.ppt':
                if ppt is None:
                    raise RuntimeError('PowerPoint COM 不可用')
                pres = ppt.Presentations.Open(str(p), True, False, False)
                try:
                    n = int(pres.Slides.Count)
                finally:
                    pres.Close()
            else:
                raise RuntimeError('不支持的格式 ' + ext)
            if n <= 0:
                raise RuntimeError('页数为 0')
            if n != row['page_count']:
                conn.execute('UPDATE materials SET page_count=? WHERE code=?', (n, code))
            ok += 1
        except Exception as e:  # noqa: BLE001
            fail += 1
            errors.append({'code': code, 'error': str(e)[:200]})
        if i % 50 == 0 or i == total:
            conn.commit()
            print(f'[{i}/{total}] ok={ok} fail={fail} 已用 {time.time()-started:.0f}s')
    conn.commit()

    stats = conn.execute('SELECT page_count, count(*) FROM materials GROUP BY page_count ORDER BY page_count').fetchall()
    print('页数分布：', [(r[0], r[1]) for r in stats])
    if errors:
        (ROOT / 'data' / 'slide-count-errors.json').write_text(json.dumps(errors, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'失败 {fail} 条，明细见 data/slide-count-errors.json')
    conn.close()
    if ppt is not None:
        try:
            ppt.Quit()
        except Exception:
            pass
    return 0 if fail == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
