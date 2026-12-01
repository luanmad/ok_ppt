# -*- coding: utf-8 -*-
"""扫描 107 份 .ppt（PowerPoint COM）中的报告人/汇报人字段。"""
import json
import re
import sqlite3
from pathlib import Path

import win32com.client

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
OUT = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-scan-ppt.json')
LABELS = ['报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '姓名', '汇报学生', '主讲']
LABEL_PAT = re.compile('(' + '|'.join(LABELS) + r')\s*[:：]?\s*(.*)$')


def shape_lines(shapes, out):
    for sh in shapes:
        try:
            if sh.Type == 6:  # msoGroup
                shape_lines(sh.GroupItems, out)
                continue
        except Exception:
            pass
        try:
            if sh.HasTextFrame and sh.TextFrame.HasText:
                out.append(sh.TextFrame.TextRange.Text)
        except Exception:
            pass
        try:
            if sh.HasTable:
                for r in range(1, sh.Table.Rows.Count + 1):
                    for c in range(1, sh.Table.Columns.Count + 1):
                        t = sh.Table.Cell(r, c).Shape.TextFrame.TextRange.Text
                        if t.strip():
                            out.append(t)
        except Exception:
            pass


def main():
    c = sqlite3.connect(DB)
    rows = c.execute("select code,title,file_key from materials where ext='.ppt' order by code").fetchall()
    app = win32com.client.DispatchEx('PowerPoint.Application')
    hits, errors = [], []
    for i, (code, title, key) in enumerate(rows, 1):
        p = ROOT / key
        if not p.exists():
            errors.append({'code': code, 'error': 'missing'})
            continue
        pres = None
        try:
            pres = app.Presentations.Open(str(p), WithWindow=False, ReadOnly=True)
            found = []
            for idx in range(1, pres.Slides.Count + 1):
                out = []
                shape_lines(pres.Slides(idx).Shapes, out)
                for raw in out:
                    for line in re.split(r'[\r\n\v]+', raw):
                        m = LABEL_PAT.search(line)
                        if not m:
                            continue
                        rest = m.group(2).strip().lstrip(':：').strip()
                        if not rest:
                            continue
                        val = re.split(r'[\s\u3000]+', rest)[0]
                        if len(val) < 2 or len(val) > 8:
                            continue
                        found.append({'page': idx, 'kw': m.group(1), 'value': val, 'text': line[:100]})
            if found:
                hits.append({'code': code, 'title': title, 'path': key, 'found': found})
        except Exception as e:
            errors.append({'code': code, 'error': str(e)[:150], 'path': key})
        finally:
            if pres is not None:
                try:
                    pres.Close()
                except Exception:
                    pass
        if i % 20 == 0:
            print(f'{i}/{len(rows)} hits={len(hits)} errors={len(errors)}', flush=True)
    try:
        app.Quit()
    except Exception:
        pass
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({'scanned': len(rows), 'hits': hits, 'errors': errors}, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len(rows), 'hits', len(hits), 'errors', len(errors), 'out', OUT)


if __name__ == '__main__':
    main()
