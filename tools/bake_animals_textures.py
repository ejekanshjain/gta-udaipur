"""Packs the animal textures into public/animals/*.webp. Run tools/bake_animals.ts first, which plans the layouts."""

import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'claude-scratchpad/animals/baked'
OUT = ROOT / 'public/animals'
rng = np.random.default_rng(7)


def fill(rgb, mask):
    """Spreads colour from used pixels into unused ones, so mipmaps never pick up junk."""
    levels = [(rgb * mask[..., None], mask)]
    while min(levels[-1][1].shape) > 2:
        c, m = levels[-1]
        h, w = m.shape[0] // 2 * 2, m.shape[1] // 2 * 2
        pool = lambda a: (a[0:h:2, 0:w:2] + a[1:h:2, 0:w:2] + a[0:h:2, 1:w:2] + a[1:h:2, 1:w:2]) / 4
        levels.append((pool(c), pool(m)))
    c, m = levels[-1]
    acc = c / np.maximum(m, 1e-4)[..., None]
    for c, m in reversed(levels[:-1]):
        up = np.repeat(np.repeat(acc, 2, 0), 2, 1)
        up = np.pad(up, ((0, max(0, m.shape[0] - up.shape[0])), (0, max(0, m.shape[1] - up.shape[1])), (0, 0)), 'edge')[: m.shape[0], : m.shape[1]]
        acc = np.where(m[..., None] > 0.01, c / np.maximum(m, 1e-4)[..., None], up)
        k = np.clip(m, 0, 1)[..., None]
        acc = acc * k + up * (1 - k)
    return acc


def weave(img, strength=0.12):
    """Adds thread texture and soft wear to painted cloth."""
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    thread = np.where((x + y) % 2 == 0, 1.0, 1 - strength) * (1 + rng.normal(0, 0.05, (h, w)))
    wear = np.asarray(Image.fromarray((rng.random((h // 40 + 2, w // 40 + 2)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)) / 255
    return Image.fromarray(np.clip(a * (thread * (0.86 + 0.24 * wear))[..., None], 0, 255).astype(np.uint8))


def paisley(d, x, y, r, color, inner, flip=1):
    pts = []
    for i in range(24):
        a = i / 24 * 2 * math.pi
        k = 1 + 0.9 * max(0, math.cos(a - 1.2)) ** 6
        pts.append((x + flip * r * k * math.cos(a) * 0.8, y - r * k * math.sin(a)))
    d.polygon(pts, fill=color)
    d.ellipse((x - r * 0.45, y - r * 0.45, x + r * 0.45, y + r * 0.45), fill=inner)


def flower(d, x, y, r, petals, color, heart):
    for i in range(petals):
        a = i / petals * 2 * math.pi
        px, py = x + math.cos(a) * r * 0.62, y + math.sin(a) * r * 0.62
        d.ellipse((px - r * 0.36, py - r * 0.36, px + r * 0.36, py + r * 0.36), fill=color)
    d.ellipse((x - r * 0.3, y - r * 0.3, x + r * 0.3, y + r * 0.3), fill=heart)


def cloth(w, h, ground, border, fringe):
    """An embroidered ceremonial cloth. The top edge lies on the spine and the bottom edge is the hem."""
    S = 3
    im = Image.new('RGB', (w * S, h * S), ground)
    d = ImageDraw.Draw(im)
    gold, pale = (226, 170, 62), (246, 220, 150)
    W, H = w * S, h * S
    fr = int(H * fringe)
    # Rows of small flowers fill the field.
    step = int(W / 15)
    for j, y in enumerate(range(step // 2, H, int(step * 0.9))):
        for i in range(-1, 17):
            x = int((i + (j % 2) * 0.5) * step)
            flower(d, x, y, step * 0.2, 6, gold, pale)
            d.line((x, y + step * 0.18, x, y + step * 0.36), fill=(60, 110, 60), width=S)
    # Borders run down both ends and along the hem.
    b = int(W * 0.1)
    base = H - fr
    for box in ((0, 0, b, H), (W - b, 0, W, H), (0, base - b, W, base)):
        d.rectangle(box, fill=border)
    for off, col, wd in ((0.06, gold, 4), (0.2, pale, 2), (0.82, pale, 2), (0.96, gold, 4)):
        o = int(b * off)
        d.rectangle((o, -20, W - o, base - o), outline=col, width=wd * S)
    n = 9
    for i in range(n):
        x = b + (W - 2 * b) * (i + 0.5) / n
        paisley(d, x, base - b * 0.5, b * 0.24, gold, (200, 40, 60), 1 if i < n / 2 else -1)
    for k in range(int(base / (b * 0.8))):
        y = b * 0.4 + k * b * 0.8
        if y < base - b:
            flower(d, b / 2, y, b * 0.27, 8, gold, (200, 40, 60))
            flower(d, W - b / 2, y, b * 0.27, 8, gold, (200, 40, 60))
    # A sun medallion, the emblem of Mewar, sits in the middle of the flank.
    cx, cy, R = W / 2, base * 0.6, W * 0.115
    for i in range(24):
        a = i / 24 * 2 * math.pi
        q = R * (1.5 if i % 2 == 0 else 1.3)
        d.polygon([(cx + math.cos(a - 0.11) * R, cy + math.sin(a - 0.11) * R), (cx + math.cos(a) * q, cy + math.sin(a) * q), (cx + math.cos(a + 0.11) * R, cy + math.sin(a + 0.11) * R)], fill=gold)
    for r, col in ((1, gold), (0.9, border), (0.82, pale), (0.74, ground)):
        d.ellipse((cx - R * r, cy - R * r, cx + R * r, cy + R * r), fill=col)
    flower(d, cx, cy, R * 0.66, 12, gold, border)
    # Gold thread fringe.
    d.rectangle((0, base, W, H), fill=(110, 62, 18))
    for x in range(0, W, 4 * S):
        k = rng.integers(-24, 24)
        d.line((x, base, x + rng.integers(-3, 3) * S, H), fill=(212 + k, 150 + k, 48 + k // 2), width=int(2.6 * S))
    d.rectangle((0, base - 2 * S, W, base + 4 * S), fill=pale)
    return weave(im.resize((w, h), Image.LANCZOS))


def chalk(base, src):
    """Paints the forehead and trunk of the elephant in festival colours, in the space of its source texture."""
    w, h = base.size
    S = 2
    layer = Image.new('RGBA', (w * S, h * S))
    d = ImageDraw.Draw(layer)
    cx = 0.497 * w * S
    k = w * S / 1024
    white, yellow, pink, green, blue = (240, 236, 220, 235), (238, 180, 40, 235), (214, 50, 110, 235), (40, 140, 90, 235), (40, 90, 170, 235)
    # Bands of dots and petals down the trunk.
    for i, y in enumerate(range(742, 960, 17)):
        half = (74 - (y - 742) * 0.21) * k
        col = (yellow, pink, white, green)[i % 4]
        n = max(3, int(half * 2 / (15 * k)))
        for j in range(n + 1):
            x = cx - half + 2 * half * j / n
            r = (4.2 if i % 2 else 3) * k
            d.ellipse((x - r, y * k - r, x + r, y * k + r), fill=col)
        if i % 4 == 3:
            d.arc((cx - half, (y - 12) * k, cx + half, (y + 12) * k), 0, 180, fill=white, width=int(2.4 * k))
    # A lotus on the forehead inside rings of dots, with vines to each side.
    y0 = 662
    for r, n, dot, col in ((66, 34, 2.6, white), (58, 30, 2.0, yellow), (50, 16, 5.2, pink)):
        for i in range(n):
            a = i / n * 2 * math.pi
            x, y = cx + math.cos(a) * r * k, (y0 + math.sin(a) * r * 0.92) * k
            d.ellipse((x - dot * k, y - dot * k, x + dot * k, y + dot * k), fill=col)
    for r, n, col in ((38, 10, pink), (27, 10, white), (18, 8, yellow), (9, 6, green)):
        flower(d, cx, y0 * k, r * k, n, col, col)
    for s in (-1, 1):
        last = None
        for i in range(40):
            t = i / 39
            x = cx + s * (74 + 62 * t) * k
            y = (y0 - 14 + math.sin(t * 9) * 13 + t * 26) * k
            if last:
                d.line((*last, x, y), fill=green, width=int(2.4 * k))
            last = (x, y)
            if i % 6 == 3:
                flower(d, x, y - 7 * k, 7.5 * k, 6, (white, pink, yellow)[i // 6 % 3], yellow)
    layer = layer.resize((w, h), Image.LANCZOS)
    a = np.asarray(layer).astype(np.float32)
    # Chalk wears off along skin folds.
    lum = np.asarray(base.convert('L')).astype(np.float32)
    worn = np.clip((lum / np.maximum(np.asarray(base.convert('L').filter(ImageFilter.GaussianBlur(5))).astype(np.float32), 1) - 0.72) * 2.6, 0.25, 1)
    alpha = a[..., 3] / 255 * worn * np.clip(0.86 + rng.normal(0, 0.08, (h, w)), 0, 1)
    rgb = np.asarray(base).astype(np.float32)
    return Image.fromarray(np.clip(rgb * (1 - alpha[..., None]) + a[..., :3] * 0.92 * alpha[..., None], 0, 255).astype(np.uint8))


def grade(kind, i, im):
    """Colour fixes for each source texture, before packing."""
    a = im.convert('RGBA')
    rgb = np.asarray(a)[..., :3].astype(np.float32)
    alpha = np.asarray(a)[..., 3:]
    grey = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
    if kind == 'horse' and i == 0:
        # A bay horse becomes the white mare of a wedding procession. The eyes keep their own colour.
        soft = np.asarray(Image.fromarray(grey.astype(np.uint8)).filter(ImageFilter.GaussianBlur(30))).astype(np.float32)
        fine = np.clip(grey / np.maximum(soft, 6), 0.55, 1.4)
        white = np.stack([214 * fine ** 0.7, 208 * fine ** 0.75, 197 * fine ** 0.82], -1)
        eye = np.zeros(grey.shape, bool)
        eye[: int(0.17 * eye.shape[0]), int(0.17 * eye.shape[1]) : int(0.32 * eye.shape[1])] = True
        rgb = np.where(eye[..., None], rgb, white)
    if kind == 'horse' and i == 1:
        strand = np.clip(grey / 24, 0, 1.6)[..., None]
        rgb = np.clip(np.array([196, 188, 174], np.float32) + (strand - 0.6) * 46, 0, 255)
    if kind == 'elephant':
        rgb = np.clip(rgb * np.array([1.25, 1.27, 1.34], np.float32), 0, 255)
        return chalk(Image.fromarray(rgb.astype(np.uint8)), im).convert('RGBA')
    if kind == 'peacock' and i == 1:
        rgb = np.clip(rgb * np.array([0.72, 0.8, 0.72], np.float32), 0, 255)
    return Image.fromarray(np.concatenate([np.clip(rgb, 0, 255).astype(np.uint8), alpha], -1), 'RGBA')


def compose(kind):
    """Copies every used island of the source textures into the atlas of one animal."""
    sheet = json.loads((WORK / f'{kind}.sheet.json').read_text())
    size = sheet['size']
    sources = [Image.open(WORK / s) if s else None for s in sheet['sources']]
    graded = [grade(kind, i, s) if s else None for i, s in enumerate(sources)]
    rgb = np.zeros((size, size, 3), np.float32)
    alpha = np.ones((size, size), np.float32)
    mask = np.zeros((size, size), np.float32)
    for c in sheet['charts']:
        src = graded[c['material']]
        x0, y0, x1, y1 = c['dst']
        if x1 <= x0 or y1 <= y0:
            continue
        w, h = src.size
        u0, v0, u1, v1 = c['src']
        pad = 3
        kx, ky = (u1 - u0) * w / (x1 - x0), (v1 - v0) * h / (y1 - y0)
        box = (u0 * w - pad * kx, v0 * h - pad * ky, u1 * w + pad * kx, v1 * h + pad * ky)
        W, H = x1 - x0 + pad * 2, y1 - y0 + pad * 2
        # Transform keeps coordinates outside the image, which repeated textures need.
        tiled = src
        if box[0] < 0 or box[1] < 0 or box[2] > w or box[3] > h:
            a = np.pad(np.asarray(src), ((8, 8), (8, 8 + (w if u1 > 1.02 else 0)), (0, 0)), 'wrap')
            tiled = Image.fromarray(a, 'RGBA')
            box = (box[0] + 8, box[1] + 8, box[2] + 8, box[3] + 8)
        part = tiled.resize((W, H), Image.LANCZOS, box=(max(0, box[0]), max(0, box[1]), min(tiled.width, box[2]), min(tiled.height, box[3])))
        m = Image.new('L', (W * 2, H * 2))
        d = ImageDraw.Draw(m)
        t = np.array(c['tris'], np.float64).reshape(-1, 3, 2)
        t[..., 0] = ((t[..., 0] - u0) / max(u1 - u0, 1e-9) * (x1 - x0) + pad) * 2
        t[..., 1] = ((t[..., 1] - v0) / max(v1 - v0, 1e-9) * (y1 - y0) + pad) * 2
        for p in t:
            d.polygon([tuple(q) for q in p], fill=255, outline=255)
        m = np.asarray(m.resize((W, H), Image.BOX)).astype(np.float32) / 255
        a = np.asarray(part).astype(np.float32)
        ys, xs = slice(y0 - pad, y0 - pad + H), slice(x0 - pad, x0 - pad + W)
        H2, W2 = rgb[ys, xs].shape[:2]
        m = m[:H2, :W2]
        on = m > mask[ys, xs]
        rgb[ys, xs] = np.where(on[..., None], a[:H2, :W2, :3], rgb[ys, xs])
        alpha[ys, xs] = np.where(on, a[:H2, :W2, 3] / 255, alpha[ys, xs])
        mask[ys, xs] = np.maximum(mask[ys, xs], m)
    solid = np.where(alpha > 0.35, mask, 0) if kind in ('horse', 'peacock') else mask
    rgb = fill(rgb, solid)
    if kind in ('elephant', 'horse'):
        w, h = (516, 332) if kind == 'elephant' else (384, 252)
        look = ((122, 12, 30), (22, 52, 104), 0.07) if kind == 'elephant' else ((150, 16, 34), (108, 18, 70), 0.08)
        x, y = size - w - 28 - 4, size - h - 4
        rgb[y - 4 : y + h + 4, x - 4 : x + w + 4] = np.pad(np.asarray(cloth(w, h, *look)).astype(np.float32), ((4, 4), (4, 4), (0, 0)), 'edge')
        alpha[y - 4 :, x - 4 :] = 1
    rgb[size - 24 :, size - 24 :] = 255
    alpha[size - 24 :, size - 24 :] = 1
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    im = Image.fromarray(rgb)
    if kind in ('horse', 'peacock'):
        im.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8)))
    path = OUT / f'{kind}.webp'
    im.save(path, quality=80, method=6, alpha_quality=70)
    return f'{kind}.webp {path.stat().st_size / 1024:.0f} KB'


if __name__ == '__main__':
    kinds = sys.argv[1:] or sorted(p.name.split('.')[0] for p in WORK.glob('*.sheet.json'))
    with ProcessPoolExecutor(6) as pool:
        for line in pool.map(compose, kinds):
            print(line)
