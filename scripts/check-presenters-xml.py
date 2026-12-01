# -*- coding: utf-8 -*-
"""直接在 PPTX XML 中复核所有汇报人字段值。"""
import html
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
LABELS = ('报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲')
RE = re.compile('(' + '|'.join(LABELS) + r')\s*[：:]\s*([^\s：:，,。；;]{1,20})')
A_T_RE = re.compile(r'<a:t(?: [^>]*)?>(.*?)</a:t>', re.S)
A_P_RE = re.compile(r'<a:p(?: [^>]*)?>(.*?)</a:p>', re.S)

plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
bad = []
total = 0
per_file = {}
for code, info in sorted(plan.items()):
    if info['ext'] != 'PPTX':
        continue
    p = ROOT / info['path']
    hits = []
    try:
        with zipfile.ZipFile(p) as z:
            for name in z.namelist():
                if not (name.startswith('ppt/') and name.endswith('.xml')):
                    continue
                try:
                    xml = z.read(name).decode('utf-8')
                except UnicodeDecodeError:
                    continue
                for pm in A_P_RE.finditer(xml):
                    parts = [html.unescape(x) for x in A_T_RE.findall(pm.group(1))]
                    text = ''.join(parts)
                    for m in RE.finditer(text):
                        hits.append((name, m.group(1), m.group(2), text[:80]))
    except Exception as e:
        bad.append({'code': code, 'error': str(e)[:100]})
        continue
    total += len(hits)
    per_file[code] = len(hits)
    wrong = [x for x in hits if x[2] != '张三']
    if wrong:
        bad.append({'code': code, 'wrong': wrong[:5], 'hits': len(hits)})

print('total fields', total, 'bad', len(bad))
print(json.dumps(bad[:20], ensure_ascii=False, indent=2))
Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-xml-check.json').write_text(json.dumps({'total': total, 'per_file': per_file, 'bad': bad}, ensure_ascii=False, indent=2), encoding='utf-8')
