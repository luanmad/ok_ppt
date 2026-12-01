import zipfile
import sys
from pathlib import Path

ROOT = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本')
paths = {
    'PPT01530': '9000份专业职业生涯规划书【word➕ppt】成品/000职业规划PPT范本（原文基础上修改就可，可换成其他PPT模板）/老版ppt/大学生职业生涯规划书--.pptx',
    'PPT01666': '9000份专业职业生涯规划书【word➕ppt】成品/000职业规划PPT范本（原文基础上修改就可，可换成其他PPT模板）/通用职业规划PPT模板/老版PPT/职业规划PPT (30).pptx',
}
for code, rel in paths.items():
    print('\n===', code)
    with zipfile.ZipFile(ROOT / rel) as z:
        for n in z.namelist():
            if n.startswith('docProps/'):
                print('---', n)
                print(z.read(n).decode('utf-8', 'ignore')[:3000])
