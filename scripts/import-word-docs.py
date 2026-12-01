"""把与 PPT 配套的 Word 文档（doc/docx）脱敏后纳入资料站。

规则：
1. 只处理与同目录 PPT 文件名能对应上的 Word（先精确归一化匹配，再做包含匹配）；
2. 文档正文里的姓名栏改成“张三”；
3. 文件名、文档标题、正文中的“小轩素材”“xx素材”全部去掉；
4. 用本机 Word 另存为脱敏副本，并导出 PDF -> 逐页 JPG 预览；
5. 写入 materials / material_pages，资料编号使用 DOC00001 起。

用法：
  python scripts/import-word-docs.py --dry-run --limit 20
  python scripts/import-word-docs.py --limit 10 --width 1400 --quality 78
  python scripts/import-word-docs.py                 # 全量（耗时较长，建议后台执行）
"""
import argparse
import os
import re
import shutil
import sqlite3
import sys
import time
from collections import defaultdict
from pathlib import Path

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'data' / 'db' / 'app.db'
DOC_ROOT = ROOT / 'data' / 'materials' / 'uploads' / 'docs'
PREVIEW_ROOT = ROOT / 'data' / 'materials' / 'preview'
TMP_PDF = ROOT / 'data' / 'tmp' / 'word-pdf'
CATALOG_SUBDIR = '9000份专业职业生涯规划书【word➕ppt】成品'

LABEL_RE = re.compile(r'(姓名|汇报人|主讲人|报告人|作者)[ \t]*[：:][ \t]*([^\s，,。；;、：:\r\n\t]{2,12})')
BAD_NAME_WORDS = (
    '专业', '学校', '学院', '班级', '学号', '电话', '邮箱', '日期', '时间',
    '目标', '职业', '年级', '性别', '年龄', '民族', '籍贯', '政治面貌',
    '学历', '联系方式', '出生', '住址', '指导',
)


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
CATALOG_ROOT = MATERIALS_ROOT / CATALOG_SUBDIR
if not CATALOG_ROOT.exists():
    CATALOG_ROOT = MATERIALS_ROOT
UPLOAD_DOCS = (ROOT / 'apps' / 'api' / ENV.get('UPLOAD_ROOT', '../../data/materials/uploads')).resolve() / 'docs'


BRAND_RE = re.compile(r'[\s\-—_·•.]*(?:小[\s.·•]*轩[\s.·•]*素[\s.·•]*材|xx[\s.·•]*素材)', re.I)


def norm_name(filename: str) -> str:
    n = Path(filename).stem
    n = re.sub(r'^【\d+页】', '', n)
    n = BRAND_RE.sub('', n)
    n = re.sub(r'\s*[（(]\s*\d+\s*[）)]\s*$', '', n)
    n = re.sub(r'\d+字数', '', n)
    n = re.sub(r'（\s*副本\s*）|\(\s*副本\s*\)', '', n)
    n = re.sub(r'最新|精选|大学生|职业生涯规划书|职业规划书|职业规划|职业生活规划书|范文|模板|通用', '', n)
    return re.sub(r'[^\w\u4e00-\u9fff]', '', n)


def clean_title(filename: str) -> str:
    n = Path(filename).stem
    n = re.sub(r'^【\d+页】', '', n)
    n = BRAND_RE.sub('', n)
    n = re.sub(r'\s*(?:--|——|__)\s*(?:精选素材|精选|素材)$', '', n, flags=re.I)
    n = re.sub(r'\d+字数', '', n)
    n = re.sub(r'\s+', ' ', n)
    n = n.strip(' -_—–.')
    return n[:120] or Path(filename).stem[:120]


def extract_names(text: str):
    names = []
    for m in LABEL_RE.finditer(text or ''):
        name = m.group(2).strip(' \t\r\n')
        if not name or name == '张三':
            continue
        if any(w in name for w in BAD_NAME_WORDS):
            continue
        if any(ch in name for ch in '：:，,。；;、/\\()（）[]【】<>《》'):
            continue
        if re.search(r'\d', name):
            continue
        if 2 <= len(name) <= 6:
            names.append(name)
    # 去重，长名字优先，避免“苏青”被包含在更长的错误片段里
    return sorted(set(names), key=len, reverse=True)


def replace_range(rng, find: str, repl: str):
    f = rng.Find
    f.ClearFormatting()
    f.Replacement.ClearFormatting()
    f.Execute(
        FindText=find,
        MatchCase=False,
        MatchWholeWord=False,
        MatchWildcards=False,
        MatchSoundsLike=False,
        MatchAllWordForms=False,
        Forward=True,
        Wrap=1,  # wdFindContinue
        Format=False,
        ReplaceWith=repl,
        Replace=2,  # wdReplaceAll
    )


def iter_shapes(shapes):
    for i in range(1, shapes.Count + 1):
        shape = shapes.Item(i)
        try:
            tr = shape.TextFrame.TextRange
            yield tr
        except Exception:
            pass
        try:
            if shape.Type == 6:  # msoGroup
                yield from iter_shapes(shape.GroupItems)
        except Exception:
            pass


def iter_story_ranges(doc):
    yield doc.Content
    try:
        for i in range(1, doc.Sections.Count + 1):
            section = doc.Sections.Item(i)
            for coll_name in ('Headers', 'Footers'):
                coll = getattr(section, coll_name)
                for j in range(1, coll.Count + 1):
                    yield coll.Item(j).Range
    except Exception:
        pass
    try:
        yield from iter_shapes(doc.Shapes)
    except Exception:
        pass


def replace_in_doc(doc, find: str, repl: str):
    # 正文、页眉页脚、封面文本框
    for rng in iter_story_ranges(doc):
        replace_range(rng, find, repl)


def fill_blank_names(doc):
    labels = r'(姓名|汇报人|主讲人|报告人|作者)'
    pattern = re.compile(labels + r'[ \t]*[：:][ \t_＿\-—]*')

    for rng in iter_story_ranges(doc):
        try:
            paragraphs = rng.Paragraphs
            for i in range(1, paragraphs.Count + 1):
                para = paragraphs.Item(i)
                text = para.Range.Text.replace('\r', '').replace('\x07', '').strip()
                m = pattern.fullmatch(text)
                if m:
                    r = para.Range
                    r.SetRange(r.Start, r.End - 1)
                    r.Text = f'{m.group(1)}：张三'
        except Exception:
            continue


def process_word(src: Path, dest: Path, pdf: Path, title: str):
    import win32com.client as win32

    # 本机 Microsoft Word 未激活，会卡在激活向导；WPS Writer 的 COM 接口与 Word 兼容
    app = win32.DispatchEx('KWPS.Application')
    app.Visible = False
    app.DisplayAlerts = 0
    app.Options.SaveInterval = 0
    doc = None
    try:
        doc = app.Documents.Open(str(src), ReadOnly=True, AddToRecentFiles=False)
        try:
            doc.TrackRevisions = False
        except Exception:
            pass

        text = ''
        try:
            text = '\n'.join(rng.Text for rng in iter_story_ranges(doc))
        except Exception:
            pass
        names = extract_names(text)
        for phrase in ('小轩素材', 'xx素材'):
            replace_in_doc(doc, phrase, '')
        for name in names:
            replace_in_doc(doc, name, '张三')
        fill_blank_names(doc)
        replace_in_doc(doc, '小轩素材', '')
        replace_in_doc(doc, 'xx素材', '')

        try:
            doc.BuiltInDocumentProperties('Title').Value = title
            doc.BuiltInDocumentProperties('Author').Value = '张三'
            doc.BuiltInDocumentProperties('Last Author').Value = '张三'
        except Exception:
            pass

        fmt = 16 if dest.suffix.lower() == '.docx' else 0
        if dest.exists():
            dest.unlink()
        try:
            doc.SaveAs2(str(dest), FileFormat=fmt)
        except Exception:
            doc.SaveAs(str(dest), FileFormat=fmt)
        if not dest.exists():
            raise RuntimeError('Word 未生成脱敏副本')
        if pdf.exists():
            pdf.unlink()
        try:
            doc.ExportAsFixedFormat(str(pdf), 17)
        except Exception:
            doc.SaveAs(str(pdf), FileFormat=17)
        if not pdf.exists():
            raise RuntimeError('Word 未导出 PDF')
        return names
    finally:
        if doc is not None:
            try:
                doc.Close(False)
            except Exception:
                pass
        try:
            app.Quit(0)
        except Exception:
            pass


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
            img.save(out_dir / f'p{i + 1}.jpg', 'JPEG', quality=quality, optimize=True)
            pages.append({'pageNo': i + 1, 'width': img.width, 'height': img.height})
        return n, pages
    finally:
        doc.close()


def load_ppt_rows(conn):
    rows = conn.execute(
        "SELECT id,code,title,category_id,major,source_rel_path,ext FROM materials "
        "WHERE status='enabled' AND ext IN ('.ppt','.pptx') AND source_rel_path IS NOT NULL"
    ).fetchall()
    by_folder = defaultdict(list)
    for r in rows:
        rel = r['source_rel_path'].replace('\\', '/')
        folder = os.path.dirname(rel)
        by_folder[folder].append(r)
    return by_folder


def choose_ppt(doc_abs: Path, doc_rel: str, by_folder):
    folder = os.path.dirname(doc_rel.replace('\\', '/'))
    candidates = by_folder.get(folder, [])
    if not candidates:
        return None
    n = norm_name(doc_abs.name)
    exact = [r for r in candidates if norm_name(Path(r['source_rel_path']).name) == n]
    if exact:
        return exact[0]
    if len(n) < 8:
        return None
    fuzzy = []
    for r in candidates:
        pn = norm_name(Path(r['source_rel_path']).name)
        if len(pn) >= 8 and (n in pn or pn in n):
            fuzzy.append(r)
    return fuzzy[0] if fuzzy else None


def next_doc_code(conn):
    rows = conn.execute("SELECT code FROM materials WHERE code LIKE 'DOC%'").fetchall()
    max_no = 0
    for r in rows:
        m = re.match(r'DOC(\d+)', r['code'])
        if m:
            max_no = max(max_no, int(m.group(1)))
    return max_no + 1


def insert_material(conn, code, title, original, source_rel, ppt, file_key, file_size, ext, page_count, pages):
    conn.execute(
        """INSERT INTO materials
        (code,title,category_id,file_key,file_size,ext,page_count,status,download_count,preview_count,
         original_title,source_rel_path,major,related_id,updated_at)
        VALUES (?,?,?,?,?,?,?,'enabled',0,0,?,?,?,?,datetime('now'))""",
        (code, title, ppt['category_id'], file_key, file_size, ext, page_count,
         original, source_rel, ppt['major'], ppt['id']),
    )
    material_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    conn.executemany(
        'INSERT INTO material_pages (material_id,page_no,image_key,width,height) VALUES (?,?,?,?,?)',
        [(material_id, p['pageNo'], f'{code}/p{p["pageNo"]}.jpg', p['width'], p['height']) for p in pages],
    )
    return material_id


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--width', type=int, default=1400)
    ap.add_argument('--max-pages', type=int, default=200)
    ap.add_argument('--quality', type=int, default=80)
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--folder', default='', help='只处理名称包含该片段的目录')
    ap.add_argument('--shard-count', type=int, default=1)
    ap.add_argument('--shard-index', type=int, default=0)
    args = ap.parse_args()

    if not CATALOG_ROOT.exists():
        raise SystemExit(f'目录不存在：{CATALOG_ROOT}')

    conn = sqlite3.connect(DB, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA busy_timeout=60000')
    by_folder = load_ppt_rows(conn)
    existing = {r['source_rel_path'] for r in conn.execute('SELECT source_rel_path FROM materials').fetchall() if r['source_rel_path']}

    docs = []
    for dp, _, fs in os.walk(CATALOG_ROOT):
        if args.folder and args.folder not in dp:
            continue
        for f in fs:
            if f.startswith('~$'):
                continue
            if f.lower().endswith(('.doc', '.docx')):
                docs.append(Path(dp) / f)
    docs.sort(key=lambda p: str(p))
    print(f'扫描 Word {len(docs)} 份，PPT 目录 {len(by_folder)} 个')

    all_pairs = []
    for src in docs:
        rel = os.path.relpath(src, CATALOG_ROOT)
        ppt = choose_ppt(src, rel, by_folder)
        if ppt:
            all_pairs.append((len(all_pairs) + 1, src, rel, ppt))
    paired = [item for item in all_pairs if item[2] not in existing]
    print(f'可配对 {len(all_pairs)} 份，待处理 {len(paired)} 份')
    if args.shard_count > 1:
        paired = [item for item in paired if item[0] % args.shard_count == args.shard_index]
        print(f'分片 {args.shard_index + 1}/{args.shard_count}：{len(paired)} 份')
    if args.limit:
        paired = paired[: args.limit]
    if args.dry_run:
        for pos, src, rel, ppt in paired:
            print(f'{src.name}  <=  {Path(ppt["source_rel_path"]).name}  ->  {clean_title(src.name)}')
        conn.close()
        return 0

    DOC_ROOT.mkdir(parents=True, exist_ok=True)
    TMP_PDF.mkdir(parents=True, exist_ok=True)
    result = {'ok': 0, 'skip': 0, 'error': 0}
    errors = []
    started = time.time()
    next_code = next_doc_code(conn)

    for i, (position, src, rel, ppt) in enumerate(paired, 1):
        code = f'DOC{next_code + i - 1:05d}'
        title = clean_title(src.name) or clean_title(Path(ppt['source_rel_path']).name)
        ext = src.suffix.lower()
        dest = UPLOAD_DOCS / f'{code}{ext}'
        pdf = TMP_PDF / f'{code}.pdf'
        out_dir = PREVIEW_ROOT / code
        try:
            UPLOAD_DOCS.mkdir(parents=True, exist_ok=True)
            out_dir.mkdir(parents=True, exist_ok=True)
            for old in out_dir.glob('p*.jpg'):
                old.unlink()
            names = process_word(src, dest, pdf, title)
            total, pages = render(pdf, out_dir, args.width, args.max_pages, args.quality)
            file_size = dest.stat().st_size
            file_key = f'uploads/docs/{code}{ext}'
            insert_material(conn, code, title, src.name, rel, ppt, file_key, file_size, ext, total, pages)
            conn.commit()
            result['ok'] += 1
            print(f'[{i}/{len(paired)}] {code} {title} 页={total} 姓名={names[:4]}')
        except Exception as e:  # noqa: BLE001
            conn.rollback()
            result['error'] += 1
            errors.append({'file': str(src), 'error': str(e)[:300]})
            print(f'[{i}/{len(paired)}] ERROR {src.name}: {e}')
        finally:
            if pdf.exists():
                try:
                    pdf.unlink()
                except OSError:
                    pass
            if i % 10 == 0 or i == len(paired):
                print(f'进度 {i}/{len(paired)}，成功 {result["ok"]}，失败 {result["error"]}，用时 {time.time()-started:.0f}s')

    conn.close()
    if errors:
        import json
        (ROOT / 'data' / 'word-import-errors.json').write_text(
            json.dumps(errors, ensure_ascii=False, indent=2), encoding='utf-8'
        )
    print('完成：', result, f'用时 {(time.time()-started)/60:.1f} 分钟')
    return 0 if result['error'] == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
