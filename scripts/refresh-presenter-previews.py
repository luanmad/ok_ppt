# -*- coding: utf-8 -*-
"""只重导出汇报人字段所在的预览页，避免为 1,118 份资料重做整本预览。"""
import json
import os
import sqlite3
import time
from pathlib import Path

import win32com.client
from PIL import Image

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
PREVIEW = Path(r'D:\WorkBuddy\ok_ppt\data\materials\preview')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\refresh-presenter-preview-log.json')
WIDTH = 1600

plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
app = win32com.client.Dispatch('KWPP.Application')
app.Visible = True
conn = sqlite3.connect(str(DB), timeout=30)
conn.row_factory = sqlite3.Row
log = []
started = time.time()
for i, (code, info) in enumerate(sorted(plan.items()), 1):
    pages = sorted(set(x['page'] for x in info['fields']))
    pages = [p for p in pages if (PREVIEW / code / f'p{p}.jpg').exists()]
    if not pages:
        continue
    src = ROOT / info['path']
    prs = app.Presentations.Open(str(src))
    try:
        sw, sh = float(prs.PageSetup.SlideWidth), float(prs.PageSetup.SlideHeight)
        height = int(round(WIDTH * sh / sw))
        done = []
        for page in pages:
            if page < 1 or page > prs.Slides.Count:
                continue
            target = PREVIEW / code / f'p{page}.jpg'
            tmp = target.with_name(target.stem + '.tmp.jpg')
            prs.Slides(page).Export(str(tmp.resolve()), 'JPG', WIDTH, height)
            os.replace(tmp, target)
            done.append({'page': page, 'width': WIDTH, 'height': height})
    finally:
        prs.Close()
    mid = conn.execute('select id from materials where code=?', (code,)).fetchone()[0]
    for d in done:
        conn.execute('update material_pages set width=?, height=? where material_id=? and page_no=?', (d['width'], d['height'], mid, d['page']))
    conn.commit()
    log.append({'code': code, 'pages': done})
    if i % 20 == 0:
        print(f'{i}/{len(plan)} elapsed={time.time()-started:.0f}s', flush=True)
LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
print('files', len(log), 'pages', sum(len(x['pages']) for x in log), 'elapsed', round(time.time() - started))
