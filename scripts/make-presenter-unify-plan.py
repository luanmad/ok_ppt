# -*- coding: utf-8 -*-
"""汇总所有含「报告人/汇报人/主讲人/答辩人/演讲人」字段的资料，统一改为张三。"""
import json
import sqlite3
from pathlib import Path

ROOT = Path(r'D:\WorkBuddy\ok_ppt')
LABELS = {'报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲'}
DB = ROOT / 'data' / 'db' / 'app.db'
SCAN_ALL = ROOT / 'data' / 'tmp' / 'presenter-scan-all.json'
SCAN_PPT = ROOT / 'data' / 'tmp' / 'presenter-scan-ppt.json'
OUT = ROOT / 'data' / 'tmp' / 'presenter-unify-plan.json'

conn = sqlite3.connect(str(DB))
rows = conn.execute('select code,file_key,ext from materials').fetchall()
paths = {r[0]: (r[1], r[2]) for r in rows}
conn.close()

files = {}
for scan_path, ext in ((SCAN_ALL, 'PPTX'), (SCAN_PPT, 'PPT')):
    data = json.loads(scan_path.read_text(encoding='utf-8'))
    for hit in data['hits']:
        fields = [{'page': x['page'], 'kw': x['kw'], 'value': x['value']} for x in hit['found'] if x['kw'] in LABELS]
        if not fields:
            continue
        code = hit['code']
        entry = files.setdefault(code, {'ext': ext, 'path': paths.get(code, (hit['path'], ext))[0], 'fields': []})
        entry['fields'].extend(fields)

for code, entry in files.items():
    entry['fields'] = sorted(entry['fields'], key=lambda x: (x['page'], x['kw'], x['value']))

OUT.write_text(json.dumps({'count': len(files), 'files': files}, ensure_ascii=False, indent=2), encoding='utf-8')
from collections import Counter
print('files', len(files), 'fields', sum(len(v['fields']) for v in files.values()), 'ext', Counter(v['ext'] for v in files.values()))
print('out', OUT)
