"""Draw the app icon (desktop/icon.ico)."""
from pathlib import Path

from PIL import Image, ImageDraw

S = 256
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
grad = Image.new("RGBA", (S, S))
px = grad.load()
a, b = (139, 108, 255), (76, 201, 240)
for y in range(S):
    for x in range(S):
        t = (x + y) / (2 * S - 2)
        px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([8, 8, S - 8, S - 8], radius=70, fill=255)
img.paste(grad, (0, 0), mask)
ImageDraw.Draw(img).polygon([(98, 74), (190, 128), (98, 182)], fill=(255, 255, 255, 255))
out = Path(__file__).resolve().parent.parent / "desktop" / "icon.ico"
img.save(out, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(out)
