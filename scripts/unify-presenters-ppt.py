# -*- coding: utf-8 -*-
"""统一 8 份旧版 .ppt 的汇报人字段。"""
import json
import re
from pathlib import Path

import win32com.client

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\unify-presenters-ppt-log.json')
LABELS = ('报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲')
RE = re.compile('(' + '|'.join(LABELS) + r')\s*[：:]\s*([^\s：:，,。；;]{1,20})')


def process_shape(shape, stats):
    try:
        if shape.Type == 6:
            for i in range(1, shape.GroupItems.Count + 1):
                process_shape(shape.GroupItems(i), stats)
            return
        if getattr(shape, 'HasTable', False):
            table = shape.Table
            for r in range(1, table.Rows.Count + 1):
                for c in range(1, table.Columns.Count + 1):
                    process_shape(table.Cell(r, c).Shape, stats)
            return
        if not getattr(shape, 'HasTextFrame', False) or not shape.TextFrame.HasText:
            return
        tr = shape.TextFrame.TextRange
        text = tr.Text
        for m in RE.finditer(text):
            old = m.group(2)
            if old != '张三':
                tr.Replace(old, '张三')
                stats[old] = stats.get(old, 0) + 1
                text = text.replace(old, '张三')
    except Exception:
        pass


def process_shapes(shapes, stats):
    for i in range(1, shapes.Count + 1):
        process_shape(shapes(i), stats)


def main():
    plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
    app = win32com.client.Dispatch('KWPP.Application')
    app.Visible = True
    log = []
    for code, info in sorted(plan.items()):
        if info['ext'] != 'PPT':
            continue
        p = ROOT / info['path']
        prs = app.Presentations.Open(str(p))
        stats = {}
        try:
            for i in range(1, prs.Slides.Count + 1):
                process_shapes(prs.Slides(i).Shapes, stats)
                try:
                    process_shapes(prs.Slides(i).NotesPage.Shapes, stats)
                except Exception:
                    pass
            try:
                process_shapes(prs.SlideMaster.Shapes, stats)
                process_shapes(prs.NotesMaster.Shapes, stats)
            except Exception:
                pass
            prs.Save()
        finally:
            prs.Close()
        log.append({'code': code, 'ok': True, 'stats': stats, 'path': info['path']})
        print('OK', code, stats, flush=True)
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', sum(sum(x['stats'].values()) for x in log))


if __name__ == '__main__':
    main()
