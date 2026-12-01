# -*- coding: utf-8 -*-
"""把 PPTX 正文中的报告人/汇报人/主讲人等字段值统一改为张三，保留原有格式。"""
import html
import json
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\presenter-unify-plan.json')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\unify-presenters-pptx-log.json')

LABELS = ('报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '主讲')
LABEL_RE = re.compile('(' + '|'.join(LABELS) + r')\s*[：:]\s*([^\s：:，,。；;]{1,20})')
A_T_RE = re.compile(r'(<a:t(?: [^>]*)?>)(.*?)(</a:t>)', re.S)
A_P_RE = re.compile(r'(<a:p(?: [^>]*)?>)(.*?)(</a:p>)', re.S)


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def edit_paragraph(block, mapping_count):
    nodes = list(A_T_RE.finditer(block))
    if not nodes:
        return block
    texts = [html.unescape(n.group(2)) for n in nodes]
    full = ''.join(texts)
    m = LABEL_RE.search(full)
    if not m:
        return block
    value = m.group(2)
    if value == '张三':
        return block
    vstart, vend = m.start(2), m.end(2)
    out = []
    last = 0
    inserted = False
    pos = 0
    for node, text in zip(nodes, texts):
        nstart, nend = pos, pos + len(text)
        pos = nend
        ov_start, ov_end = max(nstart, vstart), min(nend, vend)
        if ov_start >= ov_end:
            continue
        before = text[:max(0, vstart - nstart)] if vstart > nstart else ''
        after = text[max(0, vend - nstart):] if vend < nend else ''
        if not inserted:
            new = before + '张三' + after
            inserted = True
            mapping_count[0] += 1
        else:
            new = before + after
        out.append((node, new))
    if not out:
        return block
    # 从后往前替换，保持原位置
    newblock = block
    for node, new in sorted(out, key=lambda x: x[0].start(), reverse=True):
        newblock = newblock[:node.start(2)] + esc(new) + newblock[node.end(2):]
    return newblock


def edit_xml(xml, count):
    def paragraph_sub(m):
        return m.group(1) + edit_paragraph(m.group(2), count) + m.group(3)

    return A_P_RE.sub(paragraph_sub, xml)


def edit_file(path, expected):
    tmp = path.with_name(path.stem + '.unify.tmp' + path.suffix)
    count = [0]
    with zipfile.ZipFile(path, 'r') as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename.startswith('ppt/') and item.filename.endswith('.xml'):
                try:
                    xml = data.decode('utf-8')
                except UnicodeDecodeError:
                    zout.writestr(item, data)
                    continue
                xml = edit_xml(xml, count)
                data = xml.encode('utf-8')
            zout.writestr(item, data)
    shutil.move(str(tmp), str(path))
    return count[0]


def main():
    plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
    log = []
    for i, (code, info) in enumerate(sorted(plan.items()), 1):
        if info['ext'] != 'PPTX':
            continue
        p = ROOT / info['path']
        if not p.exists():
            log.append({'code': code, 'ok': False, 'reason': 'missing'})
            continue
        try:
            n = edit_file(p, len(info['fields']))
            log.append({'code': code, 'ok': True, 'replacements': n, 'expected': len(info['fields'])})
        except Exception as e:
            log.append({'code': code, 'ok': False, 'reason': str(e)[:200]})
        if i % 100 == 0:
            print(i, flush=True)
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len([x for x in log if x['ok']]), 'failed', len([x for x in log if not x['ok']]), 'total_repl', sum(x.get('replacements', 0) for x in log))
    print('zero', [x['code'] for x in log if x.get('replacements', 0) == 0][:20])


if __name__ == '__main__':
    main()
