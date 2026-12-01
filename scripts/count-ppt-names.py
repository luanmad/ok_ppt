import sys
import win32com.client
from pathlib import Path

path = Path(sys.argv[1]).resolve()
names = sys.argv[2:]
app = win32com.client.Dispatch('KWPP.Application')
prs = app.Presentations.Open(str(path))
counts = {n: 0 for n in names}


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
                        walk_one(t.Cell(r, c).Shape)
                continue
            walk_one(s)
        except Exception:
            pass


def walk_one(s):
    try:
        if s.HasTextFrame and s.TextFrame.HasText:
            txt = s.TextFrame.TextRange.Text
            for n in names:
                counts[n] += txt.count(n)
    except Exception:
        pass


for i in range(1, prs.Slides.Count + 1):
    walk(prs.Slides(i).Shapes)
print(counts)
prs.Close()
