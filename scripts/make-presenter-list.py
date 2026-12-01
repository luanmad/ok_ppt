# -*- coding: utf-8 -*-
import csv

src = r'D:\WorkBuddy\ok_ppt\data\reports\疑似真实姓名的PPT清单.csv'
out = r'D:\WorkBuddy\ok_ppt\data\reports\汇报人字段真实姓名清单.csv'
rows = list(csv.DictReader(open(src, encoding='utf-8-sig')))
kw = {'报告人', '汇报人', '主讲人', '答辩人', '演讲人', '汇报者', '报告者', '汇报学生', '主讲'}
with open(out, 'w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['资料编号', '标题', '格式', '页码', '字段', '姓名', '文件相对路径'])
    for r in rows:
        if r['字段'] in kw:
            w.writerow([r['资料编号'], r['标题'], r['格式'], r['页码'], r['字段'], r['姓名'], r['文件相对路径']])
print('done')
