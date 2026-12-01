# -*- coding: utf-8 -*-
"""二次清理 PPTX 文档属性与缩略图，避免姓名藏在 app.xml/缩略图中。"""
import io
import json
import re
import shutil
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
PLAN = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-plan.json')
LOG = Path(r'D:\WorkBuddy\ok_ppt\data\tmp\anonymize-pptx-meta-log.json')


def replace_names(text, mapping):
    for old in sorted(mapping, key=len, reverse=True):
        new = mapping[old]
        if old != new and old in text:
            text = text.replace(old, new)
    return text


def neutral_thumb():
    buf = io.BytesIO()
    Image.new('RGB', (256, 144), (240, 240, 240)).save(buf, 'JPEG', quality=80)
    return buf.getvalue()


def clean(path, mapping):
    tmp = path.with_name(path.stem + '.meta.tmp' + path.suffix)
    residual = {}
    with zipfile.ZipFile(path, 'r') as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename in ('docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml'):
                try:
                    text = data.decode('utf-8')
                    text = replace_names(text, mapping)
                    if item.filename == 'docProps/core.xml':
                        text = re.sub(r'(<dc:creator[^>]*>).*?(</dc:creator>)', r'\1OK PPT\2', text, flags=re.S)
                        text = re.sub(r'(<cp:lastModifiedBy[^>]*>).*?(</cp:lastModifiedBy>)', r'\1OK PPT\2', text, flags=re.S)
                    if item.filename == 'docProps/app.xml':
                        text = re.sub(r'(<Manager[^>]*>).*?(</Manager>)', r'\1\2', text, flags=re.S)
                        text = re.sub(r'(<Company[^>]*>).*?(</Company>)', r'\1\2', text, flags=re.S)
                    for old in mapping:
                        if old != mapping[old] and old in text:
                            residual[old] = residual.get(old, 0) + text.count(old)
                    data = text.encode('utf-8')
                except UnicodeDecodeError:
                    pass
            elif item.filename == 'docProps/thumbnail.jpeg':
                data = neutral_thumb()
            zout.writestr(item, data)
    shutil.move(str(tmp), str(path))
    return residual


def main():
    plan = json.loads(PLAN.read_text(encoding='utf-8'))['files']
    log = []
    for i, (code, info) in enumerate(sorted(plan.items()), 1):
        if info['ext'] != 'PPTX':
            continue
        p = ROOT / info['path']
        try:
            residual = clean(p, info['mapping'])
            log.append({'code': code, 'ok': not residual, 'residual': residual})
        except Exception as e:
            log.append({'code': code, 'ok': False, 'reason': str(e)[:200]})
        if i % 10 == 0:
            print(i, flush=True)
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding='utf-8')
    print('bad', [x for x in log if not x['ok']])


if __name__ == '__main__':
    main()
