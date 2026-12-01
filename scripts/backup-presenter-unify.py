# -*- coding: utf-8 -*-
"""统一汇报人字段前，备份 1,118 份原件。"""
import json
import shutil
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
BACKUP = Path(r'D:\WorkBuddy\ok_ppt\data\backup\ppt-presenter-unify-20261201')

plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
BACKUP.mkdir(parents=True, exist_ok=True)
copied, missing, skipped = [], [], []
for i, (code, info) in enumerate(sorted(plan.items()), 1):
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
    if i % 100 == 0:
        print(i, flush=True)
(BACKUP / 'backup-log.json').write_text(json.dumps({'copied': copied, 'missing': missing, 'skipped': skipped}, ensure_ascii=False, indent=2), encoding='utf-8')
print('copied', len(copied), 'missing', missing, 'skipped', len(skipped), 'GB', round(sum(x['bytes'] for x in copied) / 1024 / 1024 / 1024, 2))
