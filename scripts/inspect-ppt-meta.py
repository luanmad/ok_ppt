import json
import sqlite3
from pathlib import Path

import win32com.client

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
conn = sqlite3.connect(str(DB))
paths = dict(conn.execute('select code,file_key from materials').fetchall())
conn.close()
app = win32com.client.Dispatch('KWPP.Application')
app.Visible = True
for code, info in sorted(plan.items()):
    if info['ext'] != 'PPT':
        continue
    p = ROOT / paths[code]
    prs = app.Presentations.Open(str(p))
    hits = []
    try:
        props = prs.BuiltInDocumentProperties
        for i in range(1, props.Count + 1):
            try:
                prop = props.Item(i)
                name = str(prop.Name)
                value = str(prop.Value)
                for old, new in info['mapping'].items():
                    if old != new and old in value:
                        hits.append((name, value[:200]))
                        break
            except Exception:
                pass
    finally:
        prs.Close()
    if hits:
        print(code, hits)
