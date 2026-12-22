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
