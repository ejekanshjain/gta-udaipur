"""Draws the hair strands that every beard, moustache, brow, and hairline shares.

Writes public/people/strands.webp: eight columns and two rows of hair clumps, root at the top and tip at the bottom.
Red, green, and blue hold the brightness of each hair, and alpha holds its cover. tools/bake_people_hair.mjs names the cells.

Usage: python3 tools/bake_people_strands.py
"""

import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/people/strands.webp')
W, H, S = 64, 256, 4
rng = np.random.default_rng(12)


def clump(count, taper, spread=0.42, thick=1.5, short=(0.75, 1.0), curl=0.05, root=0.02, soft=0.22):
    """One card of hairs. taper pulls the tips together, and short gives the range of hair lengths."""
    w, h = W * S, H * S
    shade = Image.new('L', (w, h), 0)
    cover = Image.new('L', (w, h), 0)
    ds, dc = ImageDraw.Draw(shade), ImageDraw.Draw(cover)
    # Darker hairs first, so the bright ones lie on top.
    tones = np.sort(rng.normal(0.62, 0.16, count).clip(0.25, 1.0))
    for k in range(count):
        x0 = 0.5 + rng.uniform(-1, 1) * spread
        x1 = 0.5 + (x0 - 0.5) * (1 - taper) + rng.normal(0, 0.035)
        bend, end = rng.normal(0, curl), rng.uniform(*short)
        start = root * rng.uniform(0, 1.6)
        t = np.linspace(0, 1, 22)
        x = (x0 + (x1 - x0) * t**1.4 + bend * np.sin(t * np.pi)) * w
        y = (start + (end - start) * t) * h
        r = thick * S * rng.uniform(0.7, 1.15) * np.minimum(1, (1 - t) * 2.6 + 0.12) * np.minimum(1, 0.55 + t * 4)
        for i in range(21):
            lit = tones[k] * (0.8 + 0.25 * np.sin(t[i] * np.pi))
            q = [x[i], y[i], x[i + 1], y[i + 1]]
            ds.line(q, fill=int(255 * min(1, lit)), width=max(1, round(r[i])))
            dc.line(q, fill=255, width=max(1, round(r[i])))
    c = np.asarray(cover.resize((W, H), Image.BOX), np.float32) / 255
    s = np.asarray(shade.resize((W, H), Image.BOX), np.float32) / 255 / np.maximum(c, 1e-3)
    # Spread colour under the clear parts, so mipmaps keep the right tone.
    wide = np.asarray(Image.fromarray(np.uint8(np.where(c > 0.05, s, 0.55) * 255)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
    # Roots fade in, so overlapping cards do not show their edges like scales.
    fade = np.clip((np.arange(H, dtype=np.float32) + 0.5) / (H * soft), 0, 1)[:, None] ** 1.3 if soft else 1
    return np.where(c > 0.05, s, wide), c * fade


cells = [
    # Tapered locks for beards and moustaches, from dense to wispy.
    [clump(46, 0.7), clump(40, 0.62, curl=0.1), clump(34, 0.78), clump(30, 0.5, short=(0.6, 1)),
     clump(20, 0.6, thick=1.3), clump(15, 0.45, thick=1.2, short=(0.5, 1)), clump(8, 0.4, thick=1.1), clump(5, 0.2, thick=1.0, curl=0.12)],
    # Sheets for scalp hair, then lashes, brow hairs, fine down, and a full sheet for braids.
    [clump(64, 0.2, 0.46), clump(56, 0.12, 0.46, short=(0.6, 1)), clump(36, 0.25, 0.46, short=(0.5, 1)), clump(22, 0.2, 0.46, short=(0.4, 1)),
     clump(4, 0.35, 0.34, thick=2.6, short=(0.8, 1), curl=0.06, soft=0), clump(11, 0.55, 0.4, thick=2.2, short=(0.7, 1)),
     clump(9, 0.1, 0.46, thick=0.9, short=(0.35, 0.9)), clump(110, 0.0, 0.5, short=(1.0, 1.05), root=0, soft=0)],
]
im = np.concatenate([np.concatenate([np.dstack([s, s, s, c]) for s, c in row], 1) for row in cells], 0)
Image.fromarray(np.uint8(im.clip(0, 1) * 255)).save(OUT, quality=80, alpha_quality=90, method=6, exact=True)
print('strands', im.shape, os.path.getsize(OUT) // 1024, 'KB')
