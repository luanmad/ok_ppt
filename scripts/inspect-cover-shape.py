import json
import sqlite3
from pathlib import Path
from pptx import Presentation

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
conn = sqlite3.connect(str(DB))
code = 'PPT00002'
file_key = conn.execute('select file_key from materials where code=?', (code,)).fetchone()[0]
conn.close()
p = ROOT / file_key
print('exists', p.exists())
prs = Presentation(str(p))
slide = prs.slides[0]
for i, sh in enumerate(slide.shapes):
    if sh.has_text_frame and sh.text_frame.text.strip():
        print('SHAPE', i, sh.shape_type, sh.left, sh.top, sh.width, sh.height, repr(sh.text_frame.text))
        for j, para in enumerate(sh.text_frame.paragraphs):
            print('  P', j, 'align', para.alignment, 'runs', len(para.runs))
            for k, run in enumerate(para.runs):
                print('    R', k, repr(run.text), 'font', run.font.name, run.font.size, run.font.bold)
