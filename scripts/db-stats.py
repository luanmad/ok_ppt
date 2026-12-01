import sqlite3, pathlib
root = pathlib.Path(__file__).resolve().parents[1]
c = sqlite3.connect(root / 'data/db/app.db')
print('ext:', c.execute('select ext,count(*) from materials group by ext').fetchall())
print('page_count:', c.execute('select page_count,count(*) from materials group by page_count order by page_count').fetchall())
print('material_pages rows:', c.execute('select count(*) from material_pages').fetchone())
print('preview dirs:', len([p for p in (root/'data/materials/preview').iterdir() if p.is_dir()]))
for code in ('PPT00010', 'PPT00232'):
    print(code, c.execute('select code,file_key,page_count,file_size,created_at from materials where code=?', (code,)).fetchone())
