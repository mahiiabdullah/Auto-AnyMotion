"""Combine stills into one contact sheet for quick review."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

folder = Path(sys.argv[1])
files = sorted(p for p in folder.glob("*.png") if p.name != "contact-sheet.png")
w, h, cols = 640, 360, 3
rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (w * cols, (h + 24) * rows), "black")
draw = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    x, y = (i % cols) * w, (i // cols) * (h + 24)
    sheet.paste(Image.open(f).convert("RGB").resize((w, h)), (x, y + 24))
    draw.text((x + 6, y + 6), f.stem, fill="white")
sheet.save(folder / "contact-sheet.png")
