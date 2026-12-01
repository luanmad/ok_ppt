import sqlite3
c = sqlite3.connect(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
print(c.execute('PRAGMA table_info(materials)').fetchall())
for row in c.execute("select code,file_key,source_rel_path,title from materials where code in ('PPT01518','PPT01529','PPT01531','PPT01547')"):
    print(row)
