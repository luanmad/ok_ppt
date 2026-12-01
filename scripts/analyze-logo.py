from PIL import Image
p = r"D:\Datas\utils\tencent\Tencent Files\261408637\nt_qq\nt_data\Pic\2026-11\Ori\20eed171f872147cfd659d79b017aca2.png"
im = Image.open(p).convert("RGBA")
print("size", im.size)

def bbox(region):
    x0, y0, x1, y1 = region
    crop = im.crop(region)
    a = crop.getchannel("A")
    return a.getbbox()

print("full", im.getchannel("A").getbbox())
print("left150", bbox((0, 0, 150, 140)))
print("right", bbox((150, 0, 520, 140)))
print("word", bbox((150, 0, 520, 90)))
print("tag", bbox((150, 90, 520, 140)))

# sample colors of wordmark and tagline (opaque pixels)
def colors(region, limit=6):
    crop = im.crop(region)
    px = crop.load()
    seen = {}
    for y in range(crop.size[1]):
        for x in range(crop.size[0]):
            r, g, b, a = px[x, y]
            if a > 200:
                key = (r // 8 * 8, g // 8 * 8, b // 8 * 8)
                seen[key] = seen.get(key, 0) + 1
    top = sorted(seen.items(), key=lambda kv: -kv[1])[:limit]
    return top

print("word colors", colors((150, 0, 520, 90)))
print("tag colors", colors((150, 90, 520, 140)))
print("icon colors", colors((0, 0, 150, 140)))
