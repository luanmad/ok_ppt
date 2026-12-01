from pptx import Presentation
from pathlib import Path

p = Path(r'D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本\9000份专业职业生涯规划书【word➕ppt】成品\000职业规划PPT范本（原文基础上修改就可，可换成其他PPT模板）\老版ppt\大学生职业生涯规划书--.pptx')
prs = Presentation(str(p))
for i, slide in enumerate(prs.slides, 1):
    texts = []
    for sh in slide.shapes:
        if sh.has_text_frame and sh.text_frame.text.strip():
            texts.append(sh.text_frame.text.strip().replace('\n', ' / '))
    joined = ' | '.join(texts)
    if '张三' in joined or '李四' in joined or '王五' in joined:
        print(i, joined[:160])
