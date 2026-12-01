# -*- coding: utf-8 -*-
"""扫描 PPT 中的报告人/汇报人字段，输出全量清单。"""
import argparse
import json
import re
import sqlite3
from pathlib import Path

from pptx import Presentation

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
DB = Path(r'D:\WorkBuddy\ok_ppt\data\db\app.db')
OUT = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-scan-all.json')

LABELS = ['报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '姓名', '汇报学生', '主讲']
LABEL_PAT = re.compile('(' + '|'.join(LABELS) + r')\s*[:：]?\s*(.*)$')
NAME_PAT = re.compile(r'^[\u4e00-\u9fa5·]{2,4}$')
BRANDS = {'文小库', '小轩素材', '创想豆豆', 'XX', 'XXX', 'xxx', '无', '待定', '未填写'}


def shape_texts(shapes, out):
    for sh in shapes:
        try:
            if sh.shape_type == 6 and hasattr(sh, 'shapes'):
                shape_texts(sh.shapes, out)
                continue
        except Exception:
            pass
        if getattr(sh, 'has_text_frame', False):
            t = sh.text_frame.text.strip()
            if t:
                out.append(t)
        if getattr(sh, 'has_table', False):
            for row in sh.table.rows:
                for cell in row.cells:
                    t = cell.text.strip()
                    if t:
                        out.append(t)


def scan_pptx(path):
    prs = Presentation(str(path))
    lines = []
    for idx, slide in enumerate(prs.slides, 1):
        out = []
        shape_texts(slide.shapes, out)
        for t in out:
            lines.append((idx, t))
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--offset', type=int, default=0)
    ap.add_argument('--out', default=str(OUT))
    args = ap.parse_args()
    c = sqlite3.connect(DB)
    rows = c.execute("select code,title,file_key,ext from materials where ext='.pptx' order by code").fetchall()
    if args.offset:
        rows = rows[args.offset:]
    if args.limit:
        rows = rows[:args.limit]
    hits, errors = [], []
    for i, (code, title, key, ext) in enumerate(rows, 1):
        p = ROOT / key
        if not p.exists():
            errors.append({'code': code, 'error': 'missing', 'path': str(p)})
            continue
        try:
            lines = scan_pptx(p)
        except Exception as e:
            errors.append({'code': code, 'error': str(e)[:150], 'path': str(p)})
            continue
        found = []
        for n, (page, text) in enumerate(lines):
            for line in re.split(r'[\r\n]+', text):
                m = LABEL_PAT.search(line)
                if not m:
                    continue
                label = m.group(1)
                rest = m.group(2).strip().lstrip(':：').strip()
                if not rest:
                    continue
                val = re.split(r'[\s\u3000]+', rest)[0]
                val = re.sub(r'[\s|｜/\\\u3000]+$', '', val)
                if not val or len(val) < 2 or len(val) > 8:
                    continue
                found.append({'page': page, 'kw': label, 'value': val, 'text': line[:100]})
        if found:
            hits.append({'code': code, 'title': title, 'path': key, 'found': found})
        if i % 100 == 0:
            print(f'{i}/{len(rows)} hits={len(hits)} errors={len(errors)}', flush=True)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps({'scanned': len(rows), 'hits': hits, 'errors': errors}, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len(rows), 'hits', len(hits), 'errors', len(errors), 'out', args.out)


if __name__ == '__main__':
    main()
