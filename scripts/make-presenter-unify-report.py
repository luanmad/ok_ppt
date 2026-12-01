# -*- coding: utf-8 -*-
"""生成汇报人字段统一结果清单。"""
import csv
import json
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\WorkBuddy\ok_ppt')
PLAN = ROOT / 'data' / 'tmp' / 'presenter-unify-plan.json'
XML_CHECK = ROOT / 'data' / 'tmp' / 'presenter-xml-check.json'
PREVIEW_LOG = ROOT / 'data' / 'tmp' / 'refresh-presenter-preview-log.json'
DB = ROOT / 'data' / 'db' / 'app.db'
OUT = ROOT / 'data' / 'reports' / '汇报人字段统一结果-20261201.csv'
BACKUP = 'data/backup/ppt-presenter-unify-20261201'

PPT_COUNTS = {'PPT00302': 2, 'PPT00344': 1, 'PPT01312': 2, 'PPT01344': 1, 'PPT01351': 1, 'PPT01401': 1, 'PPT01545': 1, 'PPT01549': 1}
plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
per_file = json.loads(XML_CHECK.read_text(encoding='utf-8'))['per_file']
previews = {x['code']: x['pages'] for x in json.loads(PREVIEW_LOG.read_text(encoding='utf-8'))}

conn = sqlite3.connect(str(DB))
rows_db = {r[0]: r for r in conn.execute('select code,title,page_count,file_size from materials').fetchall()}
conn.close()

rows = []
for code in sorted(plan):
    info = plan[code]
    db = rows_db[code]
    pages = sorted(set(x['page'] for x in info['fields']))
    n_fields = per_file.get(code, PPT_COUNTS.get(code, len(info['fields'])))
    updated = len(previews.get(code, []))
    result = '原件已统一，预览已刷新' if updated else '原件已统一（暂无预览图）'
    rows.append({
        '资料编号': code,
        '标题': db[1],
        '格式': info['ext'],
        '字段数': n_fields,
        '涉及页码': ','.join(str(x) for x in pages),
        '预览更新页数': updated,
        '当前取值': '张三',
        '处理结果': result,
        '备份路径': f'{BACKUP}/{info["path"]}',
    })

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

print('rows', len(rows), 'fields', sum(r['字段数'] for r in rows), 'preview_pages', sum(r['预览更新页数'] for r in rows))
print('preview_files', sum(1 for r in rows if r['预览更新页数']))
print('out', OUT)
