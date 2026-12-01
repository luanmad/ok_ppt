# -*- coding: utf-8 -*-
"""检查所有含汇报人字段的 PPTX，是否已全部为张三。"""
import json
import re
from pathlib import Path

from pptx import Presentation

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
LABELS = ('报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲')
RE = re.compile('(' + '|'.join(LABELS) + r')\s*[：:]\s*([^\s：:，,。；;]{1,20})')


def para_texts(prs):
    out = []

    def walk(shapes):
        for sh in shapes:
            try:
                if sh.shape_type == 6:
                    walk(sh.shapes)
                    continue
                if getattr(sh, 'has_table', False) and sh.has_table:
                    for row in sh.table.rows:
                        for cell in row.cells:
                            for p in cell.text_frame.paragraphs:
                                if p.text.strip():
                                    out.append(p.text)
                    continue
                if getattr(sh, 'has_text_frame', False) and sh.has_text_frame:
                    for p in sh.text_frame.paragraphs:
                        if p.text.strip():
                            out.append(p.text)
            except Exception:
                pass

    for slide in prs.slides:
        walk(slide.shapes)
        try:
            if slide.has_notes_slide:
                for p in slide.notes_slide.notes_text_frame.paragraphs:
                    if p.text.strip():
                        out.append(p.text)
        except Exception:
            pass
    for master in prs.slide_masters:
        walk(master.shapes)
        for layout in master.slide_layouts:
            walk(layout.shapes)
    return out


plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
bad = []
stats = {}
for code, info in sorted(plan.items()):
    if info['ext'] != 'PPTX':
        continue
    p = ROOT / info['path']
    try:
        prs = Presentation(str(p))
        texts = para_texts(prs)
    except Exception as e:
        bad.append({'code': code, 'error': str(e)[:100]})
        continue
    hits = []
    for t in texts:
        for m in RE.finditer(t):
            hits.append((m.group(1), m.group(2), t))
            stats[m.group(2)] = stats.get(m.group(2), 0) + 1
    wrong = [x for x in hits if x[1] != '张三']
    if wrong:
        bad.append({'code': code, 'count': len(wrong), 'samples': wrong[:4]})

print('bad', len(bad))
print(json.dumps(bad[:30], ensure_ascii=False, indent=2))
print('values', sorted(stats.items(), key=lambda x: -x[1])[:20])
(Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-live-check.json')).write_text(json.dumps({'bad': bad, 'values': stats}, ensure_ascii=False, indent=2), encoding='utf-8')
