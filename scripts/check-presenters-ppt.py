import json
import re
from pathlib import Path
import win32com.client

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
LABELS = ('报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲')
RE = re.compile('(' + '|'.join(LABELS) + r')\s*[：:]\s*([^\s：:，,。；;]{1,20})')
plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
app = win32com.client.Dispatch('KWPP.Application')
app.Visible = True
all_hits = []
for code, info in sorted(plan.items()):
    if info['ext'] != 'PPT':
        continue
    prs = app.Presentations.Open(str(ROOT / info['path']))
    hits = []

    def walk(shapes):
        for i in range(1, shapes.Count + 1):
            s = shapes(i)
            try:
                if s.Type == 6:
                    walk(s.GroupItems)
                    continue
                if getattr(s, 'HasTable', False):
                    t = s.Table
                    for r in range(1, t.Rows.Count + 1):
                        for c in range(1, t.Columns.Count + 1):
                            one(t.Cell(r, c).Shape)
                    continue
                one(s)
            except Exception:
                pass

    def one(s):
        try:
            if s.HasTextFrame and s.TextFrame.HasText:
                for m in RE.finditer(s.TextFrame.TextRange.Text):
                    hits.append((m.group(1), m.group(2)))
        except Exception:
            pass

    for i in range(1, prs.Slides.Count + 1):
        walk(prs.Slides(i).Shapes)
    prs.Close()
    wrong = [x for x in hits if x[1] != '张三']
    print(code, 'hits', len(hits), 'wrong', wrong)
    all_hits.extend(wrong)
print('total wrong', all_hits)
