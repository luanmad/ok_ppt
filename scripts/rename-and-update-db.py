# -*- coding: utf-8 -*-
"""方案 B：4 份带姓名的文件名改名，并同步 materials 表路径与标题。"""
import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')

plan = json.loads(PLAN.read_text(encoding='utf-8'))['renames']
conn = sqlite3.connect(str(DB))
cur = conn.cursor()
results = []
for code, info in plan.items():
    old_path = ROOT / info['old_path']
    new_path = old_path.with_name(info['new_basename'])
    if not old_path.exists():
        results.append({'code': code, 'ok': False, 'reason': 'source missing'})
        continue
    if new_path.exists():
        results.append({'code': code, 'ok': False, 'reason': 'target exists'})
        continue
    os.rename(old_path, new_path)
    row = cur.execute('select file_key, source_rel_path, title from materials where code=?', (code,)).fetchone()
    if not row:
        results.append({'code': code, 'ok': False, 'reason': 'db row missing'})
        continue
    file_key = row[0].replace(info['old_basename'], info['new_basename'])
    rel = row[1].replace(info['old_basename'], info['new_basename'])
    title = new_path.stem
    cur.execute('update materials set file_key=?, source_rel_path=?, title=?, original_title=?, updated_at=CURRENT_TIMESTAMP where code=?',
                (file_key, rel, title, title, code))
    results.append({'code': code, 'ok': True, 'old': str(old_path), 'new': str(new_path), 'title': title})
conn.commit()
conn.close()
print(json.dumps(results, ensure_ascii=False, indent=2))
