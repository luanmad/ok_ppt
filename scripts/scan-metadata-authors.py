# -*- coding: utf-8 -*-
"""快速读取 PPTX 元数据作者/最后修改者，统计真实姓名风险。"""
import collections
import csv
import re
import sqlite3
import zipfile
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
c = sqlite3.connect(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
rows = c.execute("select code,title,file_key from materials where ext='.pptx'").fetchall()
authors = collections.Counter()
last = collections.Counter()
detail = []
for code, title, key in rows:
    p = ROOT / key
    try:
        with zipfile.ZipFile(p) as z:
            xml = z.read('docProps/core.xml').decode('utf-8', 'ignore')
        def tag(t):
            m = re.search(rf'<{t}[^>]*>([^<]*)</{t}>', xml)
            return m.group(1).strip() if m else ''
        a = tag('dc:creator')
        l = tag('cp:lastModifiedBy')
        authors[a] += 1
        last[l] += 1
        if a or l:
            detail.append((code, title, a, l, key))
    except Exception:
        pass
print('authors', authors.most_common(15))
print('last', last.most_common(15))
with open(r'D:\WorkBuddy\ok_ppt\data\reports\PPT元数据作者统计.csv', 'w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '作者', '最后修改者', '文件相对路径'])
    for d in detail:
        w.writerow(d)
print('detail', len(detail))
