from PIL import Image
p = r"D:\Datas\utils\tencent\Tencent Files\261408637\nt_qq\nt_data\Pic\2026-11\Ori\20eed171f872147cfd659d79b017aca2.png"
im = Image.open(p).convert("RGBA")
for x in range(128, 205):
    cnt = 0
    maxa = 0
    for y in range(0, 95):
        a = im.getpixel((x, y))[3]
        if a > 10:
            cnt += 1
            maxa = max(maxa, a)
    if cnt:
        print(x, cnt, maxa)
