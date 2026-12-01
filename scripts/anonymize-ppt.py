# -*- coding: utf-8 -*-
"""方案 B：用 PowerPoint COM 处理 22 份旧版 .ppt，替换姓名并清理作者。"""
import json
import sys
from pathlib import Path

import win32com.client

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-ppt-log.json')


def replace_shape(shape, mapping, stats):
    try:
        if shape.Type == 6:  # msoGroup
            for item in shape.GroupItems:
                replace_shape(item, mapping, stats)
            return
        if getattr(shape, 'HasTable', False):
            for row in shape.Table.Rows:
                for cell in row.Cells:
                    replace_shape(cell.Shape, mapping, stats)
            return
        if not getattr(shape, 'HasTextFrame', False):
            return
        if not shape.TextFrame.HasText:
            return
        tr = shape.TextFrame.TextRange
        text = tr.Text
        changed = False
        for old, new in mapping.items():
            if old == new or not old:
                continue
            if old in text:
                count = text.count(old)
                try:
                    tr.Replace(old, new)
                except Exception:
                    tr.Text = text.replace(old, new)
                stats[old] = stats.get(old, 0) + count
                text = text.replace(old, new)
                changed = True
        return changed
    except Exception:
        return False


def process_shapes(shapes, mapping, stats):
    for shape in shapes:
        replace_shape(shape, mapping, stats)


def edit_ppt(app, path, mapping):
    prs = app.Presentations.Open(str(path), ReadOnly=False, Untitled=False, WithWindow=True)
    stats = {}
    try:
        for slide in prs.Slides:
            process_shapes(slide.Shapes, mapping, stats)
            try:
                process_shapes(slide.NotesPage.Shapes, mapping, stats)
            except Exception:
                pass
        try:
            process_shapes(prs.SlideMaster.Shapes, mapping, stats)
            process_shapes(prs.NotesMaster.Shapes, mapping, stats)
        except Exception:
            pass
        for design in prs.Designs:
            try:
                process_shapes(design.SlideMaster.Shapes, mapping, stats)
            except Exception:
                pass
        try:
            prs.BuiltInDocumentProperties('Author').Value = 'OK PPT'
            prs.BuiltInDocumentProperties('Last author').Value = 'OK PPT'
            prs.BuiltInDocumentProperties('Company').Value = ''
        except Exception:
            pass
        prs.Save()
        pages = prs.Slides.Count
    finally:
        prs.Close()
    return stats, pages


def main():
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
    app = win32com.client.DispatchEx('PowerPoint.Application')
    app.Visible = True
    app.DisplayAlerts = False
    log = []
    for code, info in sorted(plan.items()):
        if info['ext'] != 'PPT':
            continue
        if only and code not in only:
            continue
        p = ROOT / info['path']
        if not p.exists():
            log.append({'code': code, 'ok': False, 'reason': 'missing'})
            continue
        try:
            stats, pages = edit_ppt(app, p, info['mapping'])
            log.append({'code': code, 'ok': True, 'stats': stats, 'pages': pages, 'path': info['path'], 'mapping': info['mapping']})
            print('OK', code, stats, flush=True)
        except Exception as e:
            log.append({'code': code, 'ok': False, 'reason': str(e)[:300], 'path': info['path']})
            print('FAIL', code, str(e)[:200], flush=True)
    app.Quit()
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len([x for x in log if x['ok']]), 'failed', len([x for x in log if not x['ok']]))
    print([x for x in log if not x['ok']])


if __name__ == '__main__':
    main()
