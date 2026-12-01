from PIL import Image
import os

OUT = r"D:\WorkBuddy\ok_ppt\apps\web\public\brand"
light = Image.open(os.path.join(OUT, "logo-light.png"))
dark = Image.open(os.path.join(OUT, "logo-dark.png"))

def fit(img, h):
    w = int(img.width * h / img.height)
    return img.resize((w, h), Image.LANCZOS)

W, H = 960, 340
sheet = Image.new("RGB", (W, H), (255, 255, 255))
# light band
l = fit(light, 56)
sheet.paste(l, (40, 46), l)
# dark band
from PIL import ImageDraw
d = ImageDraw.Draw(sheet)
d.rectangle([0, 150, W, H], fill=(11, 37, 69))
dk = fit(dark, 56)
sheet.paste(dk, (40, 210), dk)
sheet.save(r"D:\WorkBuddy\ok_ppt\data\tmp\logo-preview.png")
print("ok")
