# -*- coding: utf-8 -*-
"""同步 1,118 份统一汇报人后文件大小。"""
import json
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
conn = sqlite3.connect(str(DB))
cur = conn.cursor()
missing = []
for code, info in plan.items():
    p = ROOT / info['path']
    if not p.exists():
        missing.append((code, info['path']))
        continue
    cur.execute('update materials set file_size=?, updated_at=CURRENT_TIMESTAMP where code=?', (p.stat().st_size, code))
conn.commit()
conn.close()
print('updated', len(plan), 'missing', missing)
