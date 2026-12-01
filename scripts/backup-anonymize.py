# -*- coding: utf-8 -*-
"""方案 B：在修改前备份 82 份原件与数据库。"""
import json
import shutil
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
BACKUP = Path(r'D:\WorkBuddy\ok_ppt\data\backup\ppt-anonymize-20261201')
DOC_BACKUP = BACKUP / '_db'

plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
BACKUP.mkdir(parents=True, exist_ok=True)
DOC_BACKUP.mkdir(parents=True, exist_ok=True)
copied, missing, skipped = [], [], []
for code, info in plan.items():
    src = ROOT / info['path']
    dst = BACKUP / info['path']
    if not src.exists():
        missing.append({'code': code, 'path': str(src)})
        continue
    if dst.exists():
        skipped.append(code)
        continue
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    copied.append({'code': code, 'path': info['path'], 'bytes': src.stat().st_size})

# 备份数据库（含 WAL 一致快照）
src_db = sqlite3.connect(str(DB))
dst_db = sqlite3.connect(str(DOC_BACKUP / 'app.db'))
with dst_db:
    src_db.backup(dst_db)
dst_db.close()
src_db.close()

(BACKUP / 'backup-log.json').write_text(json.dumps({'copied': copied, 'missing': missing, 'skipped': skipped, 'db': str(DOC_BACKUP / 'app.db')}, ensure_ascii=False, indent=2), encoding='utf-8')
print('copied', len(copied), 'missing', missing, 'skipped', len(skipped))
print('total MB', round(sum(x['bytes'] for x in copied) / 1024 / 1024, 1))
print('backup', BACKUP)
