# -*- coding: utf-8 -*-
"""同步 82 份修改后文件的大小，并修正 plan 中 4 个改名后的路径。"""
import json
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
plan_data = json.loads(PLAN.read_text(encoding='utf-8'))
plan = plan_data['files']
renames = plan_data.get('renames', {})
conn = sqlite3.connect(str(DB))
cur = conn.cursor()
missing = []
for code, info in plan.items():
    row = cur.execute('select file_key from materials where code=?', (code,)).fetchone()
    if not row:
        missing.append((code, 'no-db'))
        continue
    rel = row[0]
    p = ROOT / rel
    if not p.exists():
        missing.append((code, rel))
        continue
    cur.execute('update materials set file_size=?, updated_at=CURRENT_TIMESTAMP where code=?', (p.stat().st_size, code))
    if code in renames:
        info['path'] = rel
        info['old_path'] = renames[code]['old_path']
        info['new_basename'] = renames[code]['new_basename']
conn.commit()
conn.close()
PLAN.write_text(json.dumps(plan_data, ensure_ascii=False, indent=2), encoding='utf-8')
print('updated', len(plan), 'missing', missing)
