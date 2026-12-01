# -*- coding: utf-8 -*-
"""汇总方案 B 执行结果：CSV 清单与统计。"""
import csv
import json
import sqlite3
from collections import Counter
from pathlib import Path

ROOT = Path(r'D:\WorkBuddy\ok_ppt')
PLAN = ROOT / 'data' / 'tmp' / 'anonymize-plan.json'
REPORT = ROOT / 'data' / 'reports' / '疑似真实姓名的PPT清单.csv'
VERIFY = ROOT / 'data' / 'tmp' / 'anonymize-verify.json'
PPTX_LOG = ROOT / 'data' / 'tmp' / 'anonymize-pptx-log.json'
PPT_LOG = ROOT / 'data' / 'tmp' / 'anonymize-ppt-log.json'
DB = ROOT / 'data' / 'db' / 'app.db'
OUT = ROOT / 'data' / 'reports' / '姓名化名执行结果-20261201.csv'
BACKUP_LABEL = 'data/backup/ppt-anonymize-20261201'

plan_data = json.loads(PLAN.read_text(encoding='utf-8'))
plan = plan_data['files']
renames = plan_data.get('renames', {})
verify = {x['code']: x for x in json.loads(VERIFY.read_text(encoding='utf-8'))}
conn = sqlite3.connect(str(DB))
rows_db = {r[0]: r for r in conn.execute('select code,title,file_key,page_count,file_size from materials').fetchall()}
conn.close()

field_counts = Counter()
with REPORT.open(encoding='utf-8-sig', newline='') as f:
    for row in csv.DictReader(f):
        field_counts[row['资料编号']] += 1

rows = []
for code in sorted(plan):
    info = plan[code]
    db = rows_db[code]
    mapping = info['mapping']
    original = info.get('old_path') or info['path']
    current = info['path']
    backup = f'{BACKUP_LABEL}/{original}'
    note = ''
    if code in renames:
        note = '文件名与库标题已同步'
    elif all(k == v for k, v in mapping.items()):
        note = '原名已是张三，保持不动'
    rows.append({
        '资料编号': code,
        '标题': db[1],
        '格式': info['ext'],
        '原文件相对路径': original,
        '现文件相对路径': current,
        '化名映射': '；'.join(f'{k}→{v}' for k, v in mapping.items()),
        '姓名字段数': field_counts[code],
        '处理结果': '已改写，预览已重生成',
        '预览页数': db[3],
        '文件大小': db[4],
        '备份路径': backup,
        '备注': note,
    })

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

pptx_repl = sum(x.get('replacements', 0) for x in json.loads(PPTX_LOG.read_text(encoding='utf-8')))
ppt_stats = {}
for x in json.loads(PPT_LOG.read_text(encoding='utf-8')):
    for k, v in x.get('stats', {}).items():
        ppt_stats[k] = ppt_stats.get(k, 0) + v
ppt_repl = sum(ppt_stats.values())

print('files', len(rows), 'fields', sum(field_counts.values()), 'preview_pages', sum(r['预览页数'] for r in rows))
print('pptx_repl', pptx_repl, 'ppt_repl', ppt_repl, 'total_repl', pptx_repl + ppt_repl)
print('ext', Counter(r['格式'] for r in rows))
print('renames', len(renames), 'already_zhangsan', sum(1 for r in rows if r['备注'] == '原名已是张三，保持不动'))
print('out', OUT)
