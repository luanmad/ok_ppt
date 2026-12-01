# -*- coding: utf-8 -*-
"""为方案 B 生成每份 PPT 的姓名化名映射。"""
import csv
import json
from pathlib import Path

SRC = Path(r'D:\WorkBuddy\ok_ppt\data\reports\疑似真实姓名的PPT清单.csv')
OUT = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
PRESENTER = {'报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '汇报学生', '主讲'}
ALIASES = ['张三', '李四', '王五', '赵六', '孙七', '周八', '吴九', '郑十']

rows = list(csv.DictReader(open(SRC, encoding='utf-8-sig')))
by = {}
for r in rows:
    by.setdefault(r['资料编号'], {'title': r['标题'], 'ext': r['格式'], 'path': r['文件相对路径'], 'items': []})['items'].append(r)

plan = {}
for code, info in sorted(by.items()):
    names = []
    presenter_names = set()
    for it in info['items']:
        if it['姓名'] not in names:
            names.append(it['姓名'])
        if it['字段'] in PRESENTER:
            presenter_names.add(it['姓名'])
    mapping = {}
    used = set()
    # 已是张三的保持原样
    if '张三' in names:
        mapping['张三'] = '张三'
        used.add('张三')
    # 封面报告人优先占张三
    for n in names:
        if n == '张三' or n in mapping:
            continue
        if n in presenter_names and '张三' not in used:
            mapping[n] = '张三'
            used.add('张三')
    idx = 0
    for n in names:
        if n in mapping:
            continue
        if n == '张三':
            continue
        while idx < len(ALIASES) and ALIASES[idx] in used:
            idx += 1
        if idx >= len(ALIASES):
            alias = f'张同学{idx - len(ALIASES) + 1}'
        else:
            alias = ALIASES[idx]
        mapping[n] = alias
        used.add(alias)
        idx += 1
    plan[code] = {'title': info['title'], 'ext': info['ext'], 'path': info['path'], 'mapping': mapping}

# 文件名替换（含姓名）
renames = {}
for code, info in plan.items():
    fn = info['path'].split('/')[-1]
    for name in info['mapping']:
        if name and name in fn:
            newfn = fn.replace(name, '张三')
            # 学生学号一并去掉
            newfn = newfn.replace('10308126', '')
            renames[code] = {'old_basename': fn, 'new_basename': newfn, 'old_path': info['path'], 'title': info['title']}
            break

OUT.write_text(json.dumps({'files': plan, 'renames': renames}, ensure_ascii=False, indent=2), encoding='utf-8')
print('files', len(plan), 'renames', len(renames))
for c, i in plan.items():
    print(c, i['mapping'], i['title'][:60])
print('renames', renames)
