# -*- coding: utf-8 -*-
"""方案 B 复核：检查 82 份 PPT 正文、备注、元数据中是否还有原姓名。"""
import json
import re
import sqlite3
import zipfile
from pathlib import Path

import win32com.client
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
OUT = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-verify.json')


def pptx_texts(path):
    texts = []
    prs = Presentation(str(path))

    def walk(shapes):
        for sh in shapes:
            try:
                if sh.shape_type == MSO_SHAPE_TYPE.GROUP:
                    walk(sh.shapes)
                    continue
                if getattr(sh, 'has_table', False) and sh.has_table:
                    for row in sh.table.rows:
                        for cell in row.cells:
                            if cell.text:
                                texts.append(cell.text)
                    continue
                if getattr(sh, 'has_text_frame', False) and sh.has_text_frame:
                    texts.append(sh.text_frame.text)
            except Exception:
                pass

    for slide in prs.slides:
        walk(slide.shapes)
        try:
            if slide.has_notes_slide:
                texts.append(slide.notes_slide.notes_text_frame.text)
        except Exception:
            pass
    for master in prs.slide_masters:
        walk(master.shapes)
        for layout in master.slide_layouts:
            walk(layout.shapes)
    return texts, len(prs.slides)


def core_text(path):
    out = []
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if name.startswith('docProps/') and name.endswith('.xml'):
                try:
                    out.append(z.read(name).decode('utf-8', 'ignore'))
                except Exception:
                    pass
    return '\n'.join(out)


def walk_wps(shapes, mapping, counts):
    for i in range(1, shapes.Count + 1):
        s = shapes(i)
        try:
            if s.Type == 6:
                walk_wps(s.GroupItems, mapping, counts)
                continue
            if getattr(s, 'HasTable', False):
                t = s.Table
                for r in range(1, t.Rows.Count + 1):
                    for c in range(1, t.Columns.Count + 1):
                        walk_wps_one(t.Cell(r, c).Shape, mapping, counts)
                continue
            walk_wps_one(s, mapping, counts)
        except Exception:
            pass


def walk_wps_one(s, mapping, counts):
    try:
        if s.HasTextFrame and s.TextFrame.HasText:
            txt = s.TextFrame.TextRange.Text
            for old, new in mapping.items():
                counts[old] = counts.get(old, 0) + txt.count(old)
    except Exception:
        pass


def main():
    plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
    conn = sqlite3.connect(str(DB))
    paths = dict(conn.execute('select code,file_key from materials').fetchall())
    conn.close()
    app = win32com.client.Dispatch('KWPP.Application')
    app.Visible = True
    results = []
    for code, info in sorted(plan.items()):
        rel = paths.get(code) or info['path']
        p = ROOT / rel
        mapping = info['mapping']
        entry = {'code': code, 'ext': info['ext'], 'path': rel, 'exists': p.exists()}
        if not p.exists():
            entry['ok'] = False
            entry['reason'] = 'missing'
            results.append(entry)
            continue
        try:
            if info['ext'] == 'PPTX':
                texts, pages = pptx_texts(p)
                body = '\n'.join(texts)
                core = core_text(p)
                aliases = {v: body.count(v) for v in set(mapping.values())}
                residual = {k: body.count(k) for k in mapping if k != mapping[k] and body.count(k)}
                meta = {k: core.count(k) for k in mapping if k != mapping[k] and core.count(k)}
                entry.update({'pages': pages, 'aliases': aliases, 'residual': residual, 'meta_residual': meta})
            else:
                prs = app.Presentations.Open(str(p))
                counts = {}
                try:
                    for i in range(1, prs.Slides.Count + 1):
                        walk_wps(prs.Slides(i).Shapes, mapping, counts)
                        try:
                            walk_wps(prs.Slides(i).NotesPage.Shapes, mapping, counts)
                        except Exception:
                            pass
                    pages = prs.Slides.Count
                    author = ''
                    try:
                        author = str(prs.BuiltInDocumentProperties('Author').Value)
                    except Exception:
                        pass
                finally:
                    prs.Close()
                residual = {k: v for k, v in counts.items() if v and k != mapping[k]}
                entry.update({'pages': pages, 'residual': residual, 'author': author})
            entry['ok'] = not entry.get('residual') and not entry.get('meta_residual')
        except Exception as e:
            entry['ok'] = False
            entry['reason'] = str(e)[:200]
        results.append(entry)
        print(('OK ' if entry.get('ok') else 'BAD ') + code, entry.get('residual', ''), entry.get('meta_residual', ''), flush=True)
    OUT.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
    bad = [x for x in results if not x.get('ok')]
    print('total', len(results), 'ok', len(results) - len(bad), 'bad', len(bad))
    print(json.dumps(bad, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
