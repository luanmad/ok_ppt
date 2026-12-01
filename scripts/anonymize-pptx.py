# -*- coding: utf-8 -*-
"""方案 B：按 XML 级别替换 PPTX 中的真实姓名，保留全部版式与对象。"""
import json
import os
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-pptx-log.json')

TEXT_RE = re.compile(r'(<a:t[^>]*>)(.*?)(</a:t>)', re.S)


def replace_in_text(text, mapping):
    count = 0
    for old in sorted(mapping, key=len, reverse=True):
        new = mapping[old]
        if not old or old == new:
            continue
        n = text.count(old)
        if n:
            text = text.replace(old, new)
            count += n
    return text, count


def edit_pptx(path, mapping):
    tmp = path.with_name(path.stem + '.anonym.tmp' + path.suffix)
    total = 0
    per_name = {k: 0 for k in mapping}
    with zipfile.ZipFile(path, 'r') as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename.startswith('ppt/') and item.filename.endswith('.xml'):
                try:
                    xml = data.decode('utf-8')
                except UnicodeDecodeError:
                    zout.writestr(item, data)
                    continue

                def sub(m):
                    nonlocal total
                    new, n = replace_in_text(m.group(2), mapping)
                    total += n
                    return m.group(1) + new + m.group(3)

                xml, _ = TEXT_RE.subn(sub, xml)
                data = xml.encode('utf-8')
            elif item.filename == 'docProps/core.xml':
                try:
                    xml = data.decode('utf-8')
                    for tag in ('dc:creator', 'cp:lastModifiedBy'):
                        xml = re.sub(rf'(<{tag}[^>]*>).*?(</{tag}>)', r'\1OK PPT\2', xml, flags=re.S)
                    xml = re.sub(r'(<cp:lastPrintedBy[^>]*>).*?(</cp:lastPrintedBy>)', r'\1\2', xml, flags=re.S)
                    data = xml.encode('utf-8')
                except UnicodeDecodeError:
                    pass
            zout.writestr(item, data)
    shutil.move(str(tmp), str(path))
    return total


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
            n = edit_pptx(p, info['mapping'])
            log.append({'code': code, 'ok': True, 'replacements': n, 'mapping': info['mapping'], 'path': info['path']})
        except Exception as e:
            log.append({'code': code, 'ok': False, 'reason': str(e)[:200], 'path': info['path']})
        if i % 10 == 0:
            print(f'{i}/{len(plan)} done', flush=True)
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('done', len([x for x in log if x['ok']]), 'failed', len([x for x in log if not x['ok']]))
    print([x for x in log if not x['ok']])


if __name__ == '__main__':
    main()
