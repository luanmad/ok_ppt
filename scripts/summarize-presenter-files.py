# -*- coding: utf-8 -*-
import csv
import collections
from pathlib import Path

src = Path(r'D:\WorkBuddy\ok_ppt\data\reports\有提及姓名的PPT清单.csv')
out = Path(r'D:\WorkBuddy\ok_ppt\data\reports\姓名字段资料汇总.csv')
rows = list(csv.DictReader(open(src, encoding='utf-8-sig')))
by = collections.defaultdict(list)
for r in rows:
    by[r['资料编号']].append(r)
with out.open('w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '文件相对路径', '命中字段', '取值', '页码范围', '分类', '是否含疑似真实姓名'])
    for code, items in sorted(by.items()):
        def uniq(k):
            seen = []
            for it in items:
                if it[k] not in seen:
                    seen.append(it[k])
            return '、'.join(seen)
        cats = sorted({it['分类'] for it in items})
        w.writerow([code, items[0]['标题'], items[0]['格式'], items[0]['文件相对路径'], uniq('字段'), uniq('字段值'), uniq('页码'), '、'.join(cats), '是' if '疑似真实姓名' in cats else '否'])
print('files', len(by), 'out', out)
