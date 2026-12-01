# -*- coding: utf-8 -*-
"""方案 B：用 WPS 演示 COM 处理 22 份旧版 .ppt，替换姓名并清理作者。"""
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
            for i in range(1, shape.GroupItems.Count + 1):
                replace_shape(shape.GroupItems(i), mapping, stats)
            return
        if getattr(shape, 'HasTable', False):
            table = shape.Table
            for r in range(1, table.Rows.Count + 1):
                for c in range(1, table.Columns.Count + 1):
                    replace_shape(table.Cell(r, c).Shape, mapping, stats)
            return
        if not getattr(shape, 'HasTextFrame', False):
            return
        if not shape.TextFrame.HasText:
            return
        tr = shape.TextFrame.TextRange
        text = tr.Text
        for old, new in mapping.items():
            if old == new or not old or old not in text:
                continue
            count = text.count(old)
            try:
                tr.Replace(old, new)
                after = tr.Text
                if old in after:
                    tr.Text = after.replace(old, new)
            except Exception:
                tr.Text = text.replace(old, new)
            stats[old] = stats.get(old, 0) + count
            text = text.replace(old, new)
    except Exception:
        return


def process_shapes(shapes, mapping, stats):
    for i in range(1, shapes.Count + 1):
        replace_shape(shapes(i), mapping, stats)


def edit_ppt(app, path, mapping):
    prs = app.Presentations.Open(str(path))
    stats = {}
    try:
        for i in range(1, prs.Slides.Count + 1):
            slide = prs.Slides(i)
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
        for i in range(1, prs.Designs.Count + 1):
            try:
                process_shapes(prs.Designs(i).SlideMaster.Shapes, mapping, stats)
            except Exception:
                pass
        try:
            prs.BuiltInDocumentProperties('Author').Value = 'OK PPT'
            prs.BuiltInDocumentProperties('Last author').Value = 'OK PPT'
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
    app = win32com.client.Dispatch('KWPP.Application')
    app.Visible = True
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
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len([x for x in log if x['ok']]), 'failed', len([x for x in log if not x['ok']]))
    print([x for x in log if not x['ok']])


if __name__ == '__main__':
    main()
