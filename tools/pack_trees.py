"""Packs baked trees into public/trees: leaves.webp (leaf cards and bark) and trees.json (models).

Reads assets-src/trees, which tools/bake_trees.mjs writes. Run from the project root: python3 -I tools/pack_trees.py
"""
import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = Path('assets-src/trees')
OUT = Path('public/trees')
C = 512
random.seed(4)


def fill_clear(im):
    """Spreads leaf colour under transparent pixels, so mipmaps don't pick up black edges."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    solid = a[..., 3] > 128
    mean = a[solid][:, :3].mean(0) if solid.any() else np.array([90, 110, 60])
    base = Image.fromarray(np.concatenate([np.where(solid[..., None], a[..., :3], mean), a[..., 3:]], -1).astype(np.uint8), 'RGBA')
    rgb = base.convert('RGB').filter(ImageFilter.GaussianBlur(6))
    out = Image.composite(base.convert('RGB'), rgb, Image.fromarray((solid * 255).astype(np.uint8)))
    out.putalpha(base.getchannel('A'))
    return out


def grade(im, gain, tint):
    a = np.asarray(im).astype(np.float32)
    a[..., :3] = (a[..., :3] * gain * np.array(tint)).clip(0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def blossom(im):
    """Bougainvillea: the same leaf cluster in magenta bracts."""
    a = np.asarray(im).astype(np.float32)
    l = a[..., :3].mean(-1, keepdims=True) / 255
    a[..., :3] = (np.array([205, 52, 118]) * (0.35 + l * 1.9) + np.array([40, 40, 60]) * l).clip(0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def frond():
    """A royal palm frond: a curved rib with narrow drooping leaflets."""
    S = C * 3
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rib = lambda t: (S * (0.02 + 0.96 * t), S * (0.5 + 0.05 * math.sin(t * 2.6)))
    for i in range(150):
        t = 0.05 + 0.93 * i / 150
        x, y = rib(t)
        ln = S * 0.33 * math.sin((t * 0.86 + 0.1) * math.pi) ** 0.6
        for s in (-1, 1):
            a = math.radians(58 - 26 * t + random.uniform(-7, 7))
            ex, ey = x + math.cos(a) * ln, y + s * math.sin(a) * ln
            mx, my = x + math.cos(a) * ln * 0.45 - 6, y + s * math.sin(a) * ln * 0.6
            v = random.uniform(0.7, 1.15)
            col = (int(88 * v), int(112 * v), int(52 * v), 255)
            w = S * 0.0062
            nx, ny = -math.sin(a) * w, s * math.cos(a) * w
            d.polygon([(x - nx, y - ny), (mx - nx * 1.3, my - ny * 1.3), (ex, ey), (mx + nx * 1.3, my + ny * 1.3), (x + nx, y + ny)], fill=col)
            d.line([(x, y), (mx, my), (ex, ey)], fill=(int(120 * v), int(140 * v), int(78 * v), 255), width=3)
    d.line([rib(i / 60) for i in range(61)], fill=(140, 128, 84, 255), width=int(S * 0.012), joint='curve')
    return im.resize((C, C), Image.LANCZOS)


def tuft(palette, spread, count):
    """A clump of grass blades, rooted at the bottom centre."""
    S = C * 3
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i in range(count):
        k = i / count
        x0 = S * (0.5 + random.uniform(-0.2, 0.2))
        a = random.gauss(0, spread)
        ln = S * random.uniform(0.35, 0.92) * (1 - 0.35 * abs(a))
        bend = a * random.uniform(0.4, 1.3)
        w = S * random.uniform(0.004, 0.009)
        c = np.array(random.choice(palette)) * random.uniform(0.75, 1.1) * (0.62 + 0.38 * k)
        prev = None
        for j in range(9):
            t = j / 8
            x = x0 + math.sin(a * t + bend * t * t) * ln * t
            y = S - math.cos(a * t * 0.6 + bend * t * t * 0.6) * ln * t
            ww = w * (1 - t) ** 0.7 + 0.5
            if prev:
                px, py, pw = prev
                shade = 0.55 + 0.45 * t
                d.polygon([(px - pw, py), (px + pw, py), (x + ww, y), (x - ww, y)], fill=tuple(int(v * shade) for v in c) + (255,))
            prev = (x, y, ww)
    return im.resize((C, C), Image.LANCZOS)


def ashoka():
    """Hanging foliage of the false ashoka: long, narrow, glossy leaves with wavy edges that point down and overlap like tiles."""
    S = C * 3
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i in range(330):
        k = i / 330
        # Leaves further down the list lie on top and catch more light.
        x0, y0 = S * (0.5 + random.uniform(-0.40, 0.40)), S * (-0.02 + random.uniform(0, 0.80))
        ln = S * random.uniform(0.15, 0.23)
        a = random.gauss(0, 0.20) + (x0 / S - 0.5) * 0.5
        w = S * random.uniform(0.0105, 0.0155)
        phase = random.uniform(0, 7)
        v = (0.34 + 0.75 * k) * random.uniform(0.85, 1.15)
        young = random.random() < 0.10
        c = np.array((118, 142, 58) if young else (62, 92, 40)) * v
        left, right, rib = [], [], []
        for j in range(13):
            t = j / 12
            half = w * (math.sin(min(1, t * 1.12 + 0.05) * math.pi) ** 0.7) + 0.6
            wave = math.sin(t * 15 + phase) * w * 0.28
            x = x0 + math.sin(a + 0.25 * math.sin(phase) * t) * ln * t
            y = y0 + math.cos(a) * ln * t
            left.append((x - half + wave, y))
            right.append((x + half + wave, y))
            rib.append((x + wave * 0.4, y))
        d.polygon(left + right[::-1], fill=tuple(int(min(255, q)) for q in c) + (255,))
        # One half of each leaf turns from the light, and the rib shines.
        d.polygon(rib + right[::-1], fill=tuple(int(min(255, q * 0.76)) for q in c) + (255,))
        d.line(rib, fill=tuple(int(min(255, q * 1.5)) for q in c) + (255,), width=3)
    return im.resize((C, C), Image.LANCZOS)


trees = json.load(open(SRC / 'trees.json'))
LOOK = {'tree_small_02': (1.35, (1.12, 1.0, 0.82)), 'jacaranda_tree': (1.35, (0.92, 1.06, 0.72)), 'island_tree_01': (1.35, (1.0, 1.06, 0.95)),
        'island_tree_02': (1.4, (1.1, 1.0, 1.05)), 'searsia_lucida': (1.1, (1.0, 1.0, 0.9))}
sheet = Image.new('RGBA', (C * 4, C * 4))
cells = {}
n = 0


def put(name, im):
    global n
    sheet.paste(fill_clear(im), (n % 4 * C, n // 4 * C))
    cells[name] = n
    n += 1


for k, t in enumerate(trees):
    g, tint = LOOK[t['name']]
    for i in range(2):
        # The acacia manages with one leaf card, so the ashoka gets the place of its second.
        if t['name'] == 'island_tree_02' and i == 1:
            put('ashoka', ashoka())
            continue
        s = grade(Image.open(SRC / f"{t['name']}_s{i}.png").convert('RGBA'), g, tint)
        put(f"{t['name']}{i}", s)
        if t['name'] == 'searsia_lucida' and i == 0:
            flower = blossom(s)
put('blossom', flower)
put('frond', frond())
bark = Image.new('RGBA', (C, C))
for i, t in enumerate(trees[:4]):
    b = Image.open(SRC / f"{t['name']}_k.png").convert('RGB').resize((256, 256))
    bark.paste(b, (i % 2 * 256, i // 2 * 256))
sheet.paste(bark, (n % 4 * C, n // 4 * C))
cells['bark'] = n
n += 1
palm = Image.open('assets-src/materials/palm_bark_d.jpg').convert('RGB').resize((C, C))
sheet.paste(Image.eval(palm, lambda v: min(255, int(v * 1.5))), (n % 4 * C, n // 4 * C))
cells['palm'] = n
n += 1
put('grassDry', tuft([(196, 172, 112), (176, 150, 92), (150, 138, 80), (208, 190, 138)], 0.62, 150))
put('grassGreen', tuft([(98, 120, 54), (120, 136, 66), (84, 104, 46), (150, 150, 84)], 0.5, 190))
OUT.mkdir(parents=True, exist_ok=True)
sheet.save(OUT / 'leaves.webp', quality=88, method=6, exact=True)
r = lambda v, k=3: round(v, k)
models = {}
for t in trees:
    models[t['name']] = {
        'height': r(t['height']), 'half': r(t['half']), 'at': [r(v) for v in t['centre']], 'mid': [r(v) for v in t['mid']], 'card': r(t['card']),
        'cards': [[r(v, 2) for v in c] for c in t['centres']],
        'wood': [{'bough': s['kind'] == 'bough', 'pos': [r(v) for v in s['pos']], 'nrm': [r(v, 2) for v in s['nrm']], 'uv': [r(v % 1, 2) for v in s['uv']], 'index': s['index']} for s in t['solids']]}
(OUT / 'trees.json').write_text(json.dumps({'cells': cells, 'models': models}, separators=(',', ':')))
print({p.name: p.stat().st_size // 1024 for p in OUT.iterdir()}, cells)
