import json
import sqlite3

p = json.load(open(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json', encoding='utf-8'))['files']
c = sqlite3.connect(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
c.row_factory = sqlite3.Row
rows = c.execute('select code,title,original_title,file_key,source_rel_path,major from materials where code in (%s)' % ','.join('?' * len(p)), tuple(p)).fetchall()
hits = []
for r in rows:
    s = ' | '.join(str(r[k] or '') for k in r.keys())
    for old in p[r['code']]['mapping']:
        if old != p[r['code']]['mapping'][old] and old in s:
            hits.append((r['code'], old, s[:300]))
print('db residual', hits[:20], 'count', len(hits))
for row in c.execute("select code,file_key,title from materials where code in ('PPT01518','PPT01529','PPT01531','PPT01547')"):
    print(tuple(row))
