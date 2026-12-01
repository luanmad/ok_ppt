from PIL import Image, ImageDraw, ImageFont

SRC = r"D:\Datas\utils\tencent\Tencent Files\261408637\nt_qq\nt_data\Pic\2026-11\Ori\20eed171f872147cfd659d79b017aca2.png"
OUT = r"D:\WorkBuddy\ok_ppt\apps\web\public\brand"
FONT = r"C:\Windows\Fonts\GOTHIC.TTF"

im = Image.open(SRC).convert("RGBA")
W, H = im.size  # 520x140
alpha = im.getchannel("A")

# 1) 图标与字标分界（原图图标右侧阴影到 x≈156，字标从 x=168 开始）
DIVIDER = 162

# icon bbox
icon_box = alpha.crop((0, 0, DIVIDER, H)).getbbox()
print("icon", icon_box)

# wordmark bbox
word_box = alpha.crop((DIVIDER, 0, W, 90)).getbbox()
word_box = (DIVIDER + word_box[0], word_box[1], DIVIDER + word_box[2], word_box[3])
tag_box = alpha.crop((DIVIDER, 90, W, H)).getbbox()
tag_box = (DIVIDER + tag_box[0], 90 + tag_box[1], DIVIDER + tag_box[2], 90 + tag_box[3])
print("word", word_box, "tag", tag_box)

# 2) build recolored wordmark layer
word = im.crop(word_box)

def tint(layer, rgb):
    solid = Image.new("RGBA", layer.size, rgb + (0,))
    solid.putalpha(layer.getchannel("A"))
    return solid

# 3) tagline drawn to the original slot
tag_w = tag_box[2] - tag_box[0]
tag_h = tag_box[3] - tag_box[1]
TEXT = "OPEN YOUR MIND"

def draw_tracking(size, tracking):
    font = ImageFont.truetype(FONT, size)
    widths = [font.getlength(ch) for ch in TEXT]
    total = sum(widths) + tracking * (len(TEXT) - 1)
    layer = Image.new("RGBA", (int(total) + 8, size + 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x = 4
    for ch, w in zip(TEXT, widths):
        d.text((x, 8), ch, font=font, fill=(255, 255, 255, 255))
        x += w + tracking
    return layer

best = None
for size in range(12, 26):
    for tracking in [i / 4 for i in range(0, 40)]:
        layer = draw_tracking(size, tracking)
        bbox = layer.getchannel("A").getbbox()
        if not bbox:
            continue
        w = bbox[2] - bbox[0]
        if best is None or abs(w - tag_w) < abs(best[0] - tag_w):
            best = (w, size, tracking, bbox, layer)
print("tag target", tag_w, tag_h, "chosen", best[0], best[1], best[2])
tag_w, size, tracking, bbox, layer = best
layer = layer.crop(bbox)

# scale vertically to original cap height if needed (keep width target)
layer = layer.resize((tag_w, tag_h), Image.LANCZOS)

# 4) compose two variants on transparent canvas, cropped to content
canvas_w = im.getchannel("A").getbbox()[2] + 4
for name, word_rgb, tag_rgb in [
    ("logo-light.png", (13, 43, 77), (74, 124, 164)),   # 深色版，用于白底
    ("logo-dark.png", (255, 255, 255), (191, 233, 250)), # 浅色版，用于深底
]:
    out = Image.new("RGBA", (canvas_w, H), (0, 0, 0, 0))
    out.paste(im.crop(icon_box), icon_box[:2])
    out.paste(tint(word, word_rgb), word_box[:2])
    tag_layer = tint(layer, tag_rgb)
    out.paste(tag_layer, (tag_box[0], tag_box[1]), tag_layer)
    out = out.crop(out.getchannel("A").getbbox())
    # 统一留 4px 透明边距
    padded = Image.new("RGBA", (out.width + 8, out.height + 8), (0, 0, 0, 0))
    padded.paste(out, (4, 4))
    padded.save(f"{OUT}\\{name}")
    print(name, padded.size)

# 5) icon-only (square) for favicon / app mark
icon = im.crop(icon_box)
side = max(icon.size)
sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
sq.paste(icon, ((side - icon.width) // 2, (side - icon.height) // 2))
for s in (512, 192, 64, 32):
    sq.resize((s, s), Image.LANCZOS).save(f"{OUT}\\icon-{s}.png")
print("icon sizes done")
