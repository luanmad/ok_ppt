from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SRC = r"D:\WorkBuddy\ok_ppt\apps\web\public\brand\logo-source-white.png"
OUT = r"D:\WorkBuddy\ok_ppt\apps\web\public\brand"

im = Image.open(SRC).convert("RGB")
W, H = im.size
# 左上角图标是满高的圆角方块（797px），右侧才是字标
box = (0, 0, H, H)
icon = im.crop(box)
print("icon", icon.size)
side = max(icon.size)
sq = Image.new("RGB", (side, side), (255, 255, 255))
sq.paste(icon, ((side - icon.width) // 2, (side - icon.height) // 2))

# 提饱和 + 轻提对比，解决缩到小尺寸后发灰、边缘发糊的问题
sq = ImageEnhance.Color(sq).enhance(1.32)
sq = ImageEnhance.Contrast(sq).enhance(1.07)

for s in (512, 192, 64, 32):
    scaled = sq.resize((s, s), Image.LANCZOS)
    scaled = scaled.filter(ImageFilter.UnsharpMask(radius=1.1, percent=135, threshold=2))
    mask = Image.new("L", (s, s), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    out = scaled.convert("RGBA")
    out.putalpha(mask)
    out.save(f"{OUT}\\icon-{s}.png")
print("done")
