# -*- coding: utf-8 -*-
"""从扫描结果中区分模板占位名与疑似真实姓名。"""
import csv
import json
import collections
from pathlib import Path

TMP = Path(r'D:\WorkBuddy\ok_ppt\data\tmp')
REPORT = Path(r'D:\WorkBuddy\ok_ppt\data\reports')
REPORT.mkdir(parents=True, exist_ok=True)

PLACEHOLDER = {
    '文小库', '某某某', '小轩素材', 'XXX', '幸运日素材', 'XXXXX', 'XXXX', '代用名', '小小',
    '稻壳儿', 'xxx', '小鹿', '亮亮图文', '花木兰', '通用名', 'PPTS', '幸运日', '填写名称',
    '刘某某', 'XX', '--某某某', '李小李', '姓名', '求职报告', '***', '张无忌', '独家设计',
    '-xxx', 'xxxx', '情缘素材', '年龄：', 'AAA', '/XXX', '专业：', '某某', '****', '包图网',
    '金点素材', '清风', 'ADM', 'X小姐', '金点', '高逼格', '亮亮图文材', '/亮亮图文', '汇报日期：',
    '-xxxx', '静合淼猪', '/XXXX', '时间：202X', '清小风', '王某某', '佳佳PPT', '@老油条PPT',
    '创想豆豆', '汇报时间：', '稻小壳', '所在院校及专业', '性别：', 'XXXX旗舰店', 'xx', '学号：',
    'Linda', 'ADM', 'X小姐',
}


def classify(v):
    if v in PLACEHOLDER:
        return '模板占位名'
    if any(ch in v for ch in 'Xx*') or any(k in v for k in ('某', '代用', '填写', '素材', '图文', '设计', '网', 'PPT', '壳', '店铺')):
        return '模板占位名'
    if len(v) < 2 or len(v) > 5:
        return '字段无效'
    if all('\u4e00' <= ch <= '\u9fa5' or ch == '·' for ch in v):
        return '疑似真实姓名'
    return '模板占位名'


files = {}
rows = []
for name, ext in (('presenter-scan-all.json', 'PPTX'), ('presenter-scan-ppt.json', 'PPT')):
    raw = json.loads((TMP / name).read_text(encoding='utf-8'))
    for h in raw['hits']:
        for f in h['found']:
            cat = classify(f['value'])
            r = {'code': h['code'], 'title': h['title'], 'ext': ext, 'path': h['path'],
                 'page': f['page'], 'kw': f['kw'], 'value': f['value'], 'text': f['text'], 'cat': cat}
            rows.append(r)
            files.setdefault(h['code'], set()).add(cat)

seen = set()
uniq = []
for r in rows:
    k = (r['code'], r['page'], r['kw'], r['value'])
    if k in seen:
        continue
    seen.add(k)
    uniq.append(r)

real_files = sorted({r['code'] for r in uniq if r['cat'] == '疑似真实姓名'})
real_values = collections.Counter(r['value'] for r in uniq if r['cat'] == '疑似真实姓名')
print('uniq rows', len(uniq), 'real files', len(real_files), 'real values', len(real_values))
print('real top', real_values.most_common(40))
print('cat counts', collections.Counter(r['cat'] for r in uniq))

with (REPORT / '疑似真实姓名的PPT清单.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '文件相对路径', '页码', '字段', '姓名', '原文片段'])
    for r in sorted((x for x in uniq if x['cat'] == '疑似真实姓名'), key=lambda x: (x['code'], x['page'])):
        w.writerow([r['code'], r['title'], r['ext'], r['path'], r['page'], r['kw'], r['value'], r['text']])

with (REPORT / '疑似真实姓名取值统计.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['姓名', '出现次数', '资料数', '示例编号'])
    for v, n in real_values.most_common():
        w.writerow([v, n, len({r['code'] for r in uniq if r['value'] == v and r['cat'] == '疑似真实姓名'}), min(r['code'] for r in uniq if r['value'] == v)])

# 把分类写回总清单
with (REPORT / '有提及姓名的PPT清单.csv').open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '文件相对路径', '页码', '字段', '字段值', '分类', '原文片段'])
    for r in uniq:
        w.writerow([r['code'], r['title'], r['ext'], r['path'], r['page'], r['kw'], r['value'], r['cat'], r['text']])

summary = collections.Counter()
for code, cats in files.items():
    summary['all_files'] += 1
    if '疑似真实姓名' in cats:
        summary['real_files'] += 1
    if cats == {'模板占位名'}:
        summary['placeholder_only'] += 1
(TMP / 'presenter-classify.json').write_text(json.dumps({'real_files': real_files, 'real_values': real_values.most_common(), 'counts': summary}, ensure_ascii=False, indent=2), encoding='utf-8')
print('summary', summary)
