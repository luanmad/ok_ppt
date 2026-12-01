from PIL import Image
p = r"D:\WorkBuddy\ok_ppt\apps\web\public\brand\logo-source-white.png"
im = Image.open(p).convert("RGB")
w, h = im.size
print("size", im.size)
# scale factor from 520x140
s = w / 520
def sample(x, y):
    return im.getpixel((int(x * s), int(y * s)))
for pt in [(0, 0), (200, 60), (250, 50), (300, 60), (200, 105), (300, 105), (400, 110)]:
    print(pt, sample(*pt))
