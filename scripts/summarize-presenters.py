# -*- coding: utf-8 -*-
"""汇总两个扫描结果，生成姓名统计与 CSV 清单。"""
import csv
import json
import collections
from pathlib import Path

TMP = Path(r'D:\WorkBuddy\ok_ppt\data\tmp')
OUT = Path(r'D:\WorkBuddy\ok_ppt\data\reports')
OUT.mkdir(parents=True, exist_ok=True)
BRANDS = {'文小库', '小轩素材', '创想豆豆'}
PLACEHOLDERS = {'XX', 'XXX', 'xxx', '无', '待定', '未填写', '姓名', '目录', '引言', '谢谢观看', '职业生涯规划'}
PRESENTER_KW = {'报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '汇报学生', '主讲'}

data = []
for name in ('presenter-scan-all.json', 'presenter-scan-ppt.json'):
    raw = json.loads((TMP / name).read_text(encoding='utf-8'))
    for h in raw['hits']:
        ext = 'PPTX' if 'all' in name else 'PPT'
        for f in h['found']:
            data.append({
                'code': h['code'],
                'title': h['title'],
                'ext': ext,
                'path': h['path'],
                'page': f['page'],
                'label': f['kw'],
                'value': f['value'],
                'text': f['text'],
                'category': '汇报人字段' if f['kw'] in PRESENTER_KW else '其他姓名字段',
            })

# 去重：同一资料同一页同一标签同一值只留一条
seen = set()
rows = []
for r in data:
    key = (r['code'], r['page'], r['label'], r['value'])
    if key in seen:
        continue
    seen.add(key)
    rows.append(r)

files = collections.defaultdict(list)
values = collections.Counter()
value_codes = collections.defaultdict(set)
for r in rows:
    files[r['code']].append(r)
    values[r['value']] += 1
    value_codes[r['value']].add(r['code'])

print('files', len(files), 'rows', len(rows), 'distinct values', len(values))
print('top20', values.most_common(20))

# 文件级清单
with (OUT / '有提及姓名的PPT清单.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '文件相对路径', '页码', '字段', '字段值', '分类', '原文片段'])
    for r in rows:
        w.writerow([r['code'], r['title'], r['ext'], r['path'], r['page'], r['label'], r['value'], r['category'], r['text']])

# 资料级汇总
with (OUT / '有提及姓名的PPT汇总.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '文件相对路径', '命中字段', '不同取值', '页码', '是否含疑似真实姓名'])
    for code, hits in sorted(files.items()):
        vals = sorted({h['value'] for h in hits})
        real = any(v not in BRANDS and v not in PLACEHOLDERS for v in vals)
        w.writerow([code, hits[0]['title'], hits[0]['ext'], hits[0]['path'], '/'.join(sorted({h['label'] for h in hits})), '、'.join(vals), '/'.join(str(h['page']) for h in hits), '是' if real else '否'])

with (OUT / '姓名取值统计.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['字段值', '出现次数', '资料数', '是否模板品牌', '示例资料编号'])
    for val, cnt in values.most_common():
        w.writerow([val, cnt, len(value_codes[val]), '是' if val in BRANDS else '否', min(value_codes[val])])

summary = {
    'files_total': 2195,
    'pptx_scanned': 2088,
    'ppt_scanned': 107,
    'files_with_fields': len(files),
    'occurrences': len(rows),
    'distinct_values': len(values),
    'brand_values': {k: v for k, v in values.items() if k in BRANDS},
    'top_values': values.most_common(30),
    'ppt_errors': json.loads((TMP / 'presenter-scan-ppt.json').read_text(encoding='utf-8'))['errors'],
}
(TMP / 'presenter-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(summary, ensure_ascii=False, indent=2))
