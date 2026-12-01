# -*- coding: utf-8 -*-
import csv
import sqlite3
import collections

names = [r['姓名'] for r in csv.DictReader(open(r'D:\WorkBuddy\ok_ppt\data\reports\疑似真实姓名取值统计.csv', encoding='utf-8-sig'))]
c = sqlite3.connect(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
rows = c.execute('select code,title,file_key from materials').fetchall()
hits = []
for code, title, key in rows:
    fn = key.split('/')[-1]
    for n in names:
        if n and n in fn:
            hits.append((code, n, key))
            break
print('filename hits', len(hits))
for h in hits:
    print(h)
