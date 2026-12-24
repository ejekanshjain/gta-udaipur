"""Lays the pictures of a play session out on labelled sheets.

Usage: python3 tools/play/sheet.py SESSION [columns] [rows] [picture width]
Reads claude-scratchpad/play/SESSION/ and writes SESSION-0.jpg and so on beside it.
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

name = sys.argv[1]
cols, rows, w = (int(a) for a in (sys.argv[2:] + ["4", "6", "400"][len(sys.argv) - 2:]))
h = w * 9 // 16
files = sorted(glob.glob(f"claude-scratchpad/play/{name}/*.jpg"))
for n in range(0, len(files), cols * rows):
    part = files[n:n + cols * rows]
    out = Image.new("RGB", (w * cols, h * -(-len(part) // cols)))
    draw = ImageDraw.Draw(out)
    for i, f in enumerate(part):
        x, y = i % cols * w, i // cols * h
        out.paste(Image.open(f).resize((w, h), Image.LANCZOS), (x, y))
        label = os.path.basename(f)[4:-4]
        draw.rectangle((x, y, x + 7 * len(label) + 4, y + 13), fill="black")
        draw.text((x + 2, y + 1), label, fill="yellow")
    path = f"claude-scratchpad/play/{name}-{n // (cols * rows)}.jpg"
    out.save(path, quality=85)
    print(path)
