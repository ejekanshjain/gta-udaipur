"""Paints the building, road, and sign texture layers into public/textures.

Inputs: CC0 materials in assets-src/materials and Wikimedia Commons photos in assets-src/photos.
Outputs: albedo.webp, surface.webp (normal xy + roughness), glow.webp, height.webp, and src/world/layers.ts.
Run from the project root: python3 -I tools/bake_textures.py
Name layers to redo only those while you work, as in: ... bake_textures.py POSTER GOODS. Finish with a full run.

A facade layer is one bay, 3.0 m wide, by one floor, 3.2 m tall. y runs down, so y=1 is the floor line.
"""
import math
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PH = Path('assets-src/materials')
PHOTOS = Path('assets-src/photos')
OUT = Path('public/textures')
S, AL, NL = 1024, 512, 256
MW, MH = 3.0, 3.2


def load(name, k):
    return np.asarray(Image.open(PH / f'{name}_{k}.jpg').convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32) / 255


def blur(a, r):
    """Gaussian blur that wraps at the edges, so layers stay tileable."""
    if a.ndim == 3:
        return np.stack([blur(a[..., i], r) for i in range(a.shape[2])], -1)
    fy, fx = np.fft.fftfreq(S)[:, None], np.fft.rfftfreq(S)[None, :]
    k = np.exp(-2 * (math.pi * r) ** 2 * (fx * fx + fy * fy))
    return np.fft.irfft2(np.fft.rfft2(a) * k, (S, S)).astype(np.float32)


def noise(cells, seed):
    """Tileable smooth value noise in 0..1."""
    g = np.random.default_rng(seed).random((cells[1], cells[0])).astype(np.float32)
    g = np.pad(g, 2, mode='wrap')
    im = Image.fromarray(g).resize(((cells[0] + 4) * S // cells[0], (cells[1] + 4) * S // cells[1]), Image.BICUBIC)
    ox, oy = 2 * S // cells[0], 2 * S // cells[1]
    return np.asarray(im)[oy:oy + S, ox:ox + S]


def fbm(seed, base=4):
    return sum(noise((base * 2 ** i, base * 2 ** i), seed + i) / 2 ** i for i in range(4)) / 1.875


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


class Layer:
    """One texture layer: colour, height in metres, roughness, and night glow."""

    def __init__(self, c, h=None, r=None, n=None):
        self.c = np.array(c, np.float32)
        self.h = np.zeros((S, S), np.float32) if h is None else h
        self.r = np.full((S, S), 0.92, np.float32) if r is None else r
        self.e = np.zeros((S, S), np.float32)
        self.n = n

    def mask(self, draw):
        im = Image.new('L', (S * 2, S * 2), 0)
        draw(ImageDraw.Draw(im))
        return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255

    def put(self, m, color=None, h=None, dh=None, r=None, e=None):
        """Paints a mask with a colour or photo, a height in metres, roughness, and night glow."""
        k = m[..., None]
        if color is not None:
            c = rgb(color) if isinstance(color, str) else np.asarray(color, np.float32)
            self.c = self.c * (1 - k) + c * k
        if h is not None:
            self.h = self.h * (1 - m) + h * m
        if dh is not None:
            self.h = self.h + dh * m
        if r is not None:
            self.r = self.r * (1 - m) + r * m
        if e is not None:
            self.e = self.e * (1 - m) + e * m
        return m

    def rect(self, x0, y0, x1, y1, **k):
        return self.put(self.mask(lambda d: d.rectangle([x0 * S * 2, y0 * S * 2, x1 * S * 2 - 1, y1 * S * 2 - 1], fill=255)), **k)


def arch(cx, w, top, bottom, cusps=0, ogee=0.18):
    """Outline of a Mewar arch: straight jambs, a rounded head with a small point, and optional cusps."""
    a = w / 2
    rise = a * MW / MH * 1.05
    spring = top + rise
    pts = [(cx - a, bottom), (cx - a, spring)]
    n = 60
    for i in range(n + 1):
        t = math.pi * (1 - i / n)
        k = 1.0
        if cusps:
            k -= 0.13 * abs(math.sin(t * cusps))
        x = math.cos(t) * a * k
        y = math.sin(t) * rise * k
        y += ogee * rise * math.exp(-((t - math.pi / 2) / 0.22) ** 2)
        pts.append((cx + x, spring - y))
    return pts + [(cx + a, spring), (cx + a, bottom)]


def tex(name, k='d', scale=1.0, shift=(0, 0)):
    """A material photo repeated scale times across the layer."""
    a = load(name, k)
    if scale != 1:
        n = max(1, round(scale))
        im = Image.fromarray((a * 255).astype(np.uint8)).resize((S // n, S // n), Image.LANCZOS)
        a = np.tile(np.asarray(im).astype(np.float32) / 255, (n, n, 1))[:S, :S]
        a = np.pad(a, ((0, S - a.shape[0]), (0, S - a.shape[1]), (0, 0)), mode='wrap')
    return np.roll(a, shift, (0, 1))


def tone(a, color):
    """Recolours a photo to a paint colour but keeps its grain."""
    c = rgb(color) if isinstance(color, str) else np.asarray(color, np.float32)
    l = a.mean(-1, keepdims=True)
    return (l / l.mean()) ** 0.8 * c


def plaster(seed, wear=0.35, tint='#f3efe6'):
    """Limewash over lime plaster: soft mottling and patches worn down to the undercoat."""
    a = tex('painted_plaster_wall', shift=(seed * 131 % S, seed * 77 % S))
    a = a / blur(a, 120).clip(0.05)
    d = tone(a, tint)
    f = fbm(seed, 3)
    d = d * (0.93 + 0.14 * f[..., None])
    # Older coats show through where the top coat has thinned.
    thin = np.clip((fbm(seed + 40, 4) - 0.60 + 0.10 * wear) * 9, 0, 1) * wear
    d = d * (1 - thin[..., None] * 0.38) + tone(tex('yellow_plaster'), '#cdb68c') * thin[..., None] * 0.38
    l = Layer(d, h=(fbm(seed + 20, 6) - 0.5) * 0.006 + (tex('painted_plaster_wall', 'n')[..., 0] - 0.5) * 0.004, n=load('painted_plaster_wall', 'n'))
    return l


def solid(h):
    """Depth for the view-ray march: thin bars and small holes are dropped, because they would shimmer."""
    im = Image.fromarray(((h + 0.6) / 0.8 * 255).clip(0, 255).astype(np.uint8))
    for f in (ImageFilter.MinFilter, ImageFilter.MaxFilter, ImageFilter.MaxFilter, ImageFilter.MinFilter):
        im = im.filter(f(27))
    return blur(np.asarray(im).astype(np.float32), 2.5)


def weather(l, wear=0.5, ground=False):
    """Adds what years outdoors do: shade under ledges, dirt in corners, worn edges, and rain streaks."""
    h = l.h
    top = np.zeros((S, S), np.float32)
    # Sky light comes from above, so anything below a projection sits in soft shade.
    for d, k in ((6, 0.5), (18, 0.32), (44, 0.2)):
        top += np.clip(np.roll(blur(h, d * 0.35), d, 0) - h, 0, 0.35) * k * 7
    top[:3] = top[3]
    edge = np.clip((h - blur(h, 3)) * 55, 0, 1)
    pit = np.clip((blur(h, 6) - h) * 14, 0, 1)
    src = np.clip((h - np.roll(h, -7, 0)) * 9, 0, 1) * (noise((46, 3), 911) > 0.52)
    run = np.zeros((S, S), np.float32)
    acc = np.zeros(S, np.float32)
    fade = 0.985 + 0.012 * noise((30, 1), 77)[0]
    for y in range(S * 2):
        acc = acc * fade + src[y % S] * 0.2
        run[y % S] = acc
    run = np.clip(blur(run, 1.4), 0, 1) * (0.55 + 0.45 * noise((60, 6), 33))
    dirt = np.array([0.46, 0.38, 0.29], np.float32)
    lum = l.c.mean(-1, keepdims=True)
    c = l.c * (1 - np.clip(top, 0, 0.62)[..., None])
    c = c * (1 - (pit * 0.4 * wear)[..., None]) + dirt * lum * (pit * 0.4 * wear)[..., None]
    c = c * (1 - (run * 0.30 * wear)[..., None] * np.array([0.72, 0.8, 0.9], np.float32))
    c = c + (edge * 0.10 * wear)[..., None] * (1 - c)
    if ground:
        y = np.linspace(0, 1, S)[:, None]
        splash = np.clip((y - 0.84) * 7 + (noise((18, 2), 5) - 0.5) * 0.8, 0, 1)
        c = c * (1 - 0.5 * splash[..., None]) + rgb('#8f7a5c') * lum * 0.5 * splash[..., None]
    l.c = c.clip(0, 1)
    return l


def flat(name, gain=1.0, tint=None, mean=None, sat=None):
    """A plain material layer from one Poly Haven texture."""
    d = load(name, 'd')
    d = d / (blur(d, 160).clip(0.03) / d.mean((0, 1))) ** 0.6
    if sat is not None:
        l = d.mean(-1, keepdims=True)
        d = l * np.array([1.05, 1.0, 0.93], np.float32) + (d - l) * sat
    if tint is not None:
        d = d.mean(-1, keepdims=True) / d.mean() * rgb(tint)
    if mean is not None:
        d = d * mean / d.mean()
    try:
        ao = load(name, 'a').mean(-1, keepdims=True)
    except FileNotFoundError:
        ao = 1
    return Layer((d * gain * (0.55 + 0.45 * ao)).clip(0, 1), r=load(name, 'r').mean(-1), n=load(name, 'n'))


def stone(l, m, tint='#ddd2ba', **k):
    """Carved limestone trim."""
    l.put(m, tone(tex('yellow_plaster', scale=2) * 0.6 + tex('sand_01', scale=2) * 0.4, tint), r=0.85, **k)


def wood(l, m, tint='#5b3524', across=False, **k):
    a = tex('rough_wood', scale=2)
    if across:
        a = a.transpose(1, 0, 2)
    # Old paint: the colour coat is chipped along the grain.
    chip = np.clip((a.mean(-1) - a.mean() - 0.10) * 9, 0, 0.8)[..., None]
    l.put(m, tone(a, tint) * (1 - chip) + a * 1.05 * chip, r=0.62, **k)


def metal(l, m, tint='#8a8f92', **k):
    f = fbm(515, 6)[..., None]
    rust = np.clip((fbm(616, 16) - 0.60) * 7, 0, 0.6)[..., None]
    l.put(m, rgb(tint) * (0.86 + 0.28 * f) * (1 - rust) + rgb('#6d4228') * rust, r=0.45, **k)


def rects(l, *boxes):
    """One mask for several rectangles given as fractions."""
    def draw(d):
        for x0, y0, x1, y1 in boxes:
            d.rectangle([x0 * S * 2, y0 * S * 2, x1 * S * 2 - 1, y1 * S * 2 - 1], fill=255)
    return l.mask(draw)


def shape(l, pts):
    return l.mask(lambda d: d.polygon([(x * S * 2, y * S * 2) for x, y in pts], fill=255))


def photo(key, box=(0, 0, 1, 1), size=(S, S)):
    """A crop of a source photo. box is in fractions."""
    im = Image.open(PHOTOS / f'{key}.jpg').convert('RGB')
    w, h = im.size
    return np.asarray(im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).resize(size, Image.LANCZOS)).astype(np.float32) / 255


def room(l, m, seed, glow=1.0):
    """What you see through a window by day: deep shade, a hint of ceiling light, and folds of curtain."""
    y, x = np.mgrid[0:S, 0:S] / S
    f = fbm(300 + seed, 3)
    c = rgb('#1b1a19') * (0.6 + 0.8 * f[..., None]) + rgb('#4a3a28') * np.exp(-((y - 0.2) * 5) ** 2)[..., None] * 0.35
    fold = 0.55 + 0.45 * np.sin(x * 210 + 5 * np.sin(y * 7 + seed)) * (0.8 + 0.2 * np.sin(x * 57))
    drape = (noise((4, 1), 77 + seed) > 0.5).astype(np.float32)
    cloth = rgb(['#a8564a', '#c9ad76', '#6f8a95', '#b9875a', '#d8cdb8'][seed % 5]) * fold[..., None] * 0.62
    c = c * (1 - drape[..., None]) + cloth * drape[..., None]
    l.put(m, c, h=-0.22, r=0.75, e=glow)


def pane(l, m, seed=0):
    """Dusty window glass."""
    f = fbm(420 + seed, 5)
    k = m[..., None]
    l.c = l.c * (1 - 0.32 * k) + (rgb('#5f7078') * (0.7 + 0.6 * f[..., None])) * 0.32 * k
    l.r = l.r * (1 - m) + (0.10 + 0.18 * f) * m


# ------------------------------------------------------------------ haveli facades
def cornice(l, y, depth=0.10, tint='#e2d8c2', dentils=True):
    """A run of moulded stone with a row of small brackets underneath."""
    for a, b, h in ((0, 0.016, depth), (0.016, 0.028, depth * 0.72), (0.028, 0.036, depth * 0.4)):
        stone(l, rects(l, (0, y + a, 1, y + b)), tint, h=h)
    if dentils:
        n = 20
        stone(l, rects(l, *[((i + 0.24) / n, y + 0.036, (i + 0.76) / n, y + 0.056) for i in range(n)]), tint, h=depth * 0.45)


def louvre(l, x0, y0, x1, y1, paint, h=-0.06):
    """A panelled wooden shutter leaf with slats in the upper half."""
    wood(l, rects(l, (x0, y0, x1, y1)), paint, h=h)
    w, t = x1 - x0, 0.018
    mid = y0 + (y1 - y0) * 0.56
    n = 11
    for i in range(n):
        a = y0 + t + (mid - y0 - 2 * t) * i / n
        b = a + (mid - y0 - 2 * t) / n
        m = rects(l, (x0 + w * 0.14, a, x1 - w * 0.14, b))
        ramp = np.linspace(0, 1, S)[:, None]
        l.h += m * (((ramp - a) / (b - a)).clip(0, 1) * 0.02 - 0.022)
    l.put(rects(l, (x0 + w * 0.16, mid + t, x1 - w * 0.16, y1 - t)), dh=-0.014)
    l.put(rects(l, (x0 + w * 0.26, mid + t * 2.2, x1 - w * 0.26, y1 - t * 2.2)), dh=0.012)


def arched_window(l, cx, w, top, bot, paint='#5b3524', shut=0, seed=0, cusps=5, frame='#e4dac4', rail=True):
    """A Mewar window: moulded surround, cusped arch, wooden leaves, and a stone sill on brackets.

    shut is 0 for open leaves, 1 for closed, 2 for one leaf open."""
    for grow, h in ((0.10, 0.03), (0.072, 0.052), (0.045, 0.034)):
        stone(l, shape(l, arch(cx, w + grow, top - grow * 0.55, bot + 0.01)), frame, h=h)
    m = shape(l, arch(cx, w, top, bot, cusps))
    spring = top + (w / 2) * MW / MH * 1.05
    room(l, m, seed)
    # Timber lintel and fan above the leaves.
    wood(l, m * rects(l, (0, spring - 0.012, 1, spring + 0.012)), paint, h=-0.045, e=0.0)
    lo = spring + 0.012
    half = w / 2
    if shut:
        louvre(l, cx - half, lo, cx - 0.004, bot, paint)
        if shut == 1:
            louvre(l, cx + 0.004, lo, cx + half, bot, paint)
        l.e *= 1 - rects(l, (cx - half, lo, cx + (half if shut == 1 else -0.004), bot))
    else:
        for s_ in (-1, 1):
            a, b = sorted((cx + s_ * half, cx + s_ * (half - 0.045)))
            wood(l, rects(l, (a, lo, b, bot)), paint, h=-0.03, e=0.0)
    if rail and shut != 1:
        y = bot - 0.115
        bars = [(cx - half + (i + 0.5) * w / 9 - 0.003, y, cx - half + (i + 0.5) * w / 9 + 0.003, bot) for i in range(9)]
        metal(l, m * rects(l, (cx - half, y, cx + half, y + 0.009), (cx - half, bot - 0.02, cx + half, bot - 0.012), *bars), '#3b3a38', h=-0.02, e=0.0)
    stone(l, rects(l, (cx - half - 0.075, bot, cx + half + 0.075, bot + 0.022)), frame, h=0.13)
    stone(l, rects(l, (cx - half - 0.05, bot + 0.022, cx + half + 0.05, bot + 0.034)), frame, h=0.08)
    stone(l, rects(l, *[(cx + q * half - 0.014, bot + 0.034, cx + q * half + 0.014, bot + 0.066) for q in (-0.85, 0, 0.85)]), frame, h=0.06)


def painted_line(l, boxes, color, strength=0.6):
    """A faded brush line on limewash."""
    l.put(rects(l, *boxes) * strength * (0.55 + 0.45 * fbm(808, 9)), color)


def frame_line(l, x0, y0, x1, y1, color, w=0.006, k=0.6):
    painted_line(l, [(x0, y0, x1, y0 + w), (x0, y1 - w, x1, y1), (x0, y0, x0 + w, y1), (x1 - w, y0, x1, y1)], color, k)


def hv_win(seed, shut, paint, wear=0.45):
    l = plaster(seed, wear)
    cornice(l, 0)
    frame_line(l, 0.10, 0.12, 0.90, 0.93, '#8a5a3c')
    arched_window(l, 0.5, 0.36, 0.24, 0.78, paint, shut, seed)
    return weather(l, 0.35 + wear * 0.6)


def hv_pair(seed, paint='#6b3326'):
    l = plaster(seed, 0.5)
    cornice(l, 0)
    arched_window(l, 0.265, 0.29, 0.26, 0.77, paint, 1, seed)
    arched_window(l, 0.735, 0.29, 0.26, 0.77, paint, 0, seed + 1)
    stone(l, rects(l, (0.478, 0.10, 0.522, 0.92)), h=0.05)
    stone(l, rects(l, (0.462, 0.10, 0.538, 0.135), (0.462, 0.885, 0.538, 0.92)), h=0.075)
    painted_line(l, [(0, 0.925, 1, 0.936)], '#8c4c34')
    return weather(l, 0.6)


def hv_jali(seed):
    """A pierced stone screen in an arched panel."""
    l = plaster(seed, 0.4)
    cornice(l, 0)
    for g_, h in ((0.10, 0.03), (0.07, 0.055), (0.04, 0.03)):
        stone(l, shape(l, arch(0.5, 0.54 + g_, 0.18 - g_ * 0.5, 0.86 + g_ * 0.3)), h=h)
    m = shape(l, arch(0.5, 0.54, 0.18, 0.86))
    stone(l, m, '#d8ccb2', h=0.0)
    y, x = np.mgrid[0:S, 0:S] / S
    n = 13
    u, v = x * n, y * n * MH / MW
    q = np.zeros((S, S), np.float32)
    for ox, oy in ((0, 0), (0.5, 0.5)):
        a, b = ((u + ox) % 1) - 0.5, ((v + oy) % 1) - 0.5
        r, t = np.hypot(a, b), np.arctan2(b, a)
        q = np.maximum(q, np.clip((0.27 + 0.055 * np.cos(t * 6) - r) * 30, 0, 1))
    l.put(blur(q.astype(np.float32), 0.8) * m, '#17120e', h=-0.09, r=0.9, e=0.8)
    return weather(l, 0.5)


def hv_arcade(seed, tint='#e3d9c3', back='#8a7558', dark=(0.2, 0.42), door='#100c09', hole='#1c1510', wall='#f3efe6'):
    """An open gallery: cusped arches on turned columns, deep shade, and a pierced balustrade.

    dark is the brightness of the back wall at the top and how much it gains towards the floor."""
    l = plaster(seed, 0.35, wall)
    y, x = np.mgrid[0:S, 0:S] / S
    m = np.zeros((S, S), np.float32)
    for c in (1 / 6, 0.5, 5 / 6):
        stone(l, shape(l, arch(c, 0.31, 0.105, 0.97)), tint, h=0.03)
    for c in (1 / 6, 0.5, 5 / 6):
        m = np.maximum(m, shape(l, arch(c, 0.268, 0.13, 0.97, 5)))
    back = tone(tex('painted_plaster_wall'), back) * (dark[0] + dark[1] * np.clip((y - 0.2) * 1.3, 0, 1))[..., None]
    l.put(m, back, h=-0.55, r=0.9, e=0.7)
    # A doorway in the back wall of each gallery.
    for c in (1 / 6, 5 / 6):
        l.put(shape(l, arch(c, 0.13, 0.36, 0.97)) * m, door, h=-0.62)
    for c in (0, 1 / 3, 2 / 3, 1):
        shaft = np.sqrt(np.clip(1 - ((x - c) / 0.027) ** 2, 0, 1)) * (np.abs(x - c) < 0.027) * (y > 0.31) * (y < 0.97)
        stone(l, (shaft > 0).astype(np.float32), tint, h=0.0)
        l.h += shaft * 0.07
        for a, b, w, h in ((0.285, 0.315, 0.048, 0.09), (0.315, 0.335, 0.038, 0.075), (0.70, 0.725, 0.04, 0.085), (0.45, 0.462, 0.033, 0.08)):
            stone(l, rects(l, (c - w, a, c + w, b)), tint, h=h)
    base = rects(l, (0, 0.74, 1, 0.975))
    stone(l, base, tint, h=0.015)
    u, v = x * 12, (y - 0.775) * 12 * MH / MW
    a, b = (u % 1) - 0.5, (v % 1) - 0.5
    q = np.clip((0.33 - np.hypot(a, b) + 0.05 * np.cos(np.arctan2(b, a) * 4)) * 26, 0, 1) * rects(l, (0, 0.775, 1, 0.945))
    l.put(q.astype(np.float32), hole, h=-0.10)
    stone(l, rects(l, (0, 0.735, 1, 0.76)), tint, h=0.085)
    stone(l, rects(l, (0, 0.955, 1, 0.985)), tint, h=0.05)
    cornice(l, 0, 0.12, tint)
    return weather(l, 0.45)


def hv_mural(seed, key, box):
    """A real wall painting, photographed in Bagore ki Haveli, set into limewash."""
    l = plaster(seed, 0.6)
    cornice(l, 0)
    pic = photo(key, box, (int(S * 0.72), int(S * 0.56)))
    y0, x0 = int(S * 0.2), int(S * 0.14)
    art = np.zeros((S, S, 3), np.float32)
    art[y0:y0 + pic.shape[0], x0:x0 + pic.shape[1]] = pic
    m = np.zeros((S, S), np.float32)
    m[y0:y0 + pic.shape[0], x0:x0 + pic.shape[1]] = 1
    m = blur(m, 2.0) * np.clip(1.25 - 1.6 * (fbm(seed + 9, 6) > 0.66), 0.25, 1)
    l.put(m, art)
    stone(l, rects(l, (0.12, 0.18, 0.88, 0.2), (0.12, 0.76, 0.88, 0.78), (0.12, 0.18, 0.14, 0.78), (0.86, 0.18, 0.88, 0.78)), h=0.022)
    return weather(l, 0.55, True)


def hv_door(seed, paint='#4d2f1f'):
    """A studded double door under a cusped arch, with stone side seats."""
    l = plaster(seed, 0.7)
    cornice(l, 0)
    for g_, h in ((0.13, 0.03), (0.09, 0.06), (0.05, 0.035)):
        stone(l, shape(l, arch(0.5, 0.56 + g_, 0.16 - g_ * 0.5, 1.0)), h=h)
    m = shape(l, arch(0.5, 0.56, 0.16, 1.0, 7))
    wood(l, m, paint, h=-0.20)
    top = 0.40
    wood(l, m * rects(l, (0, top - 0.03, 1, top)), paint, h=-0.14)
    l.put(m * rects(l, (0.497, top, 0.503, 1)), '#0e0805', h=-0.24)
    for sx in (0.25, 0.53):
        for r_ in range(4):
            y0 = top + 0.03 + r_ * 0.145
            l.put(rects(l, (sx, y0, sx + 0.22, y0 + 0.115)), dh=-0.018)
            l.put(rects(l, (sx + 0.03, y0 + 0.022, sx + 0.19, y0 + 0.093)), dh=0.014)
    for i in range(6):
        for j in range(5):
            x, y = 0.265 + i * 0.094, top + 0.015 + j * 0.145
            metal(l, l.mask(lambda d: d.ellipse([(x - 0.009) * S * 2, (y - 0.0085) * S * 2, (x + 0.009) * S * 2, (y + 0.0085) * S * 2], fill=255)), '#8d6b35', h=-0.155)
    for s_ in (-1, 1):
        metal(l, l.mask(lambda d: d.ellipse([(0.5 + s_ * 0.05 - 0.022) * S * 2, 0.695 * S * 2, (0.5 + s_ * 0.05 + 0.022) * S * 2, 0.737 * S * 2], outline=255, width=14)), '#9a7a3e', h=-0.12)
    stone(l, rects(l, (0.02, 0.86, 0.17, 1.0), (0.83, 0.86, 0.98, 1.0)), h=0.12)
    return weather(l, 0.6, True)


def hv_blank(seed, wear=0.9):
    l = plaster(seed, wear)
    cornice(l, 0, dentils=False)
    m = shape(l, arch(0.5, 0.17, 0.40, 0.60, 3))
    stone(l, shape(l, arch(0.5, 0.21, 0.38, 0.615)), h=0.02)
    l.put(m, tone(tex('painted_plaster_wall'), '#a8977a'), h=-0.09)
    return weather(l, 0.8, True)


# ------------------------------------------------------------------ modern facades
def slab(l, tint='#cfcac0'):
    stone(l, rects(l, (0, 0, 1, 0.032)), tint, h=0.035)


def grille(l, x0, y0, x1, y1, n=8, tint='#dcdad3', h=0.015):
    """Welded steel window bars with a simple curl pattern."""
    boxes = [(x0 + (x1 - x0) * i / n - 0.0028, y0, x0 + (x1 - x0) * i / n + 0.0028, y1) for i in range(n + 1)]
    boxes += [(x0, y0 + (y1 - y0) * q - 0.004, x1, y0 + (y1 - y0) * q + 0.004) for q in (0.0, 0.3, 0.7, 1.0)]
    metal(l, rects(l, *boxes), tint, h=h, e=0.0)
    for i in range(n // 2):
        cx, cy = x0 + (x1 - x0) * (2 * i + 1) / n, (y0 + y1) / 2
        m = l.mask(lambda d: d.ellipse([(cx - 0.02) * S * 2, (cy - 0.026) * S * 2, (cx + 0.02) * S * 2, (cy + 0.026) * S * 2], outline=255, width=9))
        metal(l, m, tint, h=h, e=0.0)


def opening(l, x0, y0, x1, y1, seed, surround='#e6e2d8'):
    stone(l, rects(l, (x0 - 0.028, y0 - 0.026, x1 + 0.028, y1 + 0.02)), surround, h=0.03)
    m = rects(l, (x0, y0, x1, y1))
    room(l, m, seed)
    pane(l, m, seed)
    return m


def chhajja(l, x0, x1, y, tint='#cfcabf'):
    stone(l, rects(l, (x0, y, x1, y + 0.022)), tint, h=0.24)


def md_win(seed, paint='#5a3a28', wear=0.35):
    l = plaster(seed, wear)
    slab(l)
    opening(l, 0.26, 0.30, 0.74, 0.70, seed)
    wood(l, rects(l, (0.26, 0.30, 0.74, 0.318), (0.26, 0.682, 0.74, 0.70), *[(x, 0.30, x + 0.02, 0.70) for x in (0.26, 0.413, 0.567, 0.72)], (0.26, 0.41, 0.74, 0.424)), paint, h=-0.06, e=0.0)
    grille(l, 0.275, 0.43, 0.725, 0.685, 10)
    stone(l, rects(l, (0.22, 0.70, 0.78, 0.722)), h=0.09)
    chhajja(l, 0.18, 0.82, 0.225)
    return weather(l, 0.45 + wear * 0.4)


def md_slide(seed):
    l = plaster(seed, 0.25)
    slab(l)
    opening(l, 0.14, 0.27, 0.86, 0.70, seed)
    metal(l, rects(l, (0.14, 0.27, 0.86, 0.284), (0.14, 0.686, 0.86, 0.70), *[(x, 0.27, x + 0.015, 0.70) for x in (0.14, 0.318, 0.492, 0.668, 0.845)]), '#b9bdbf', h=-0.05, e=0.0)
    l.put(rects(l, (0.10, 0.70, 0.90, 0.722)), tone(tex('concrete_wall_008', scale=2), '#4e443d'), h=0.085, r=0.25)
    chhajja(l, 0.06, 0.94, 0.20)
    return weather(l, 0.4)


def md_balc(seed):
    """A balcony door beside a small window."""
    l = plaster(seed, 0.3)
    slab(l)
    opening(l, 0.12, 0.21, 0.44, 0.985, seed)
    wood(l, rects(l, *[(x, 0.21, x + 0.022, 0.985) for x in (0.12, 0.269, 0.418)], (0.12, 0.21, 0.44, 0.23), (0.12, 0.60, 0.44, 0.62), (0.12, 0.80, 0.44, 0.985)), '#6a4530', h=-0.05, e=0.0)
    opening(l, 0.58, 0.33, 0.88, 0.66, seed + 1)
    grille(l, 0.585, 0.335, 0.875, 0.655, 6)
    chhajja(l, 0.05, 0.95, 0.15)
    return weather(l, 0.4)


def garland(l, x0, x1, y):
    """Marigold and mango-leaf toran over a door."""
    R = np.random.default_rng(3)
    for i in range(34):
        t = i / 33
        x, yy = x0 + (x1 - x0) * t, y + 0.016 * abs(math.sin(t * math.pi * 4))
        c = np.array([[0.90, 0.46, 0.08], [0.93, 0.62, 0.10], [0.22, 0.36, 0.14]])[0 if i % 4 < 2 else 1 if i % 4 == 2 else 2] * R.uniform(0.8, 1.1)
        l.put(l.mask(lambda d: d.ellipse([(x - 0.012) * S * 2, (yy - 0.012) * S * 2, (x + 0.012) * S * 2, (yy + 0.014) * S * 2], fill=255)), c, h=0.05, r=0.9)


def md_door(seed, paint='#6b3f28'):
    l = plaster(seed, 0.5)
    slab(l)
    stone(l, rects(l, (0.25, 0.22, 0.65, 1)), h=0.035)
    wood(l, rects(l, (0.285, 0.25, 0.615, 1)), paint, h=-0.10)
    for x in (0.31, 0.46):
        for y0, y1 in ((0.29, 0.50), (0.54, 0.72), (0.76, 0.95)):
            l.put(rects(l, (x, y0, x + 0.13, y1)), dh=-0.02)
            l.put(rects(l, (x + 0.022, y0 + 0.022, x + 0.108, y1 - 0.022)), dh=0.014)
    metal(l, rects(l, (0.592, 0.60, 0.603, 0.66)), '#b08c46', h=-0.05)
    opening(l, 0.72, 0.36, 0.92, 0.62, seed)
    grille(l, 0.725, 0.365, 0.915, 0.615, 5)
    garland(l, 0.27, 0.63, 0.235)
    chhajja(l, 0.18, 0.72, 0.15)
    return weather(l, 0.55, True)


def md_blank(seed, wear=0.75):
    l = plaster(seed, wear)
    slab(l)
    x = np.arange(S)[None, :] / S
    pipe = np.sqrt(np.clip(1 - ((x - 0.815) / 0.014) ** 2, 0, 1)) * np.ones((S, 1))
    metal(l, (pipe > 0).astype(np.float32), '#a9a294', h=0.03)
    l.h += (pipe * 0.05).astype(np.float32)
    metal(l, rects(l, (0.79, 0.2, 0.84, 0.215), (0.79, 0.7, 0.84, 0.715)), '#77736b', h=0.085)
    return weather(l, 0.85, True)


def ap_win(seed):
    l = md_win(seed, '#8f9496')
    y, x = np.mgrid[0:S, 0:S] / S
    metal(l, rects(l, (0.795, 0.53, 0.985, 0.70)), '#d6d5cf', h=0.26)
    r = np.hypot((x - 0.865) * MW, (y - 0.615) * MH)
    fan = np.clip((0.205 - r) * 60, 0, 1).astype(np.float32)
    l.put(fan, '#1e2224', h=0.17)
    l.put((fan * (np.sin(r * 260) > 0.2)).astype(np.float32), '#a7aaa8', h=0.265, r=0.5)
    metal(l, rects(l, (0.81, 0.70, 0.83, 0.735), (0.95, 0.70, 0.97, 0.735)), '#6e6a62', h=0.12)
    return weather(l, 0.5)


def of_glass(seed, tint='#2f4650'):
    """A curtain wall: tinted panes with slightly different tilts, so each catches a different bit of sky."""
    l = Layer(np.ones((S, S, 3)) * rgb('#9aa0a2'), r=np.full((S, S), 0.4, np.float32))
    R = np.random.default_rng(seed)
    ramp_x, ramp_y = np.meshgrid(np.linspace(0, 1, S), np.linspace(0, 1, S))
    for i in range(3):
        for y0, y1 in ((0.012, 0.40), (0.42, 0.84)):
            m = rects(l, (i / 3 + 0.007, y0, (i + 1) / 3 - 0.007, y1))
            l.put(m, rgb(tint) * R.uniform(0.75, 1.2) * (0.9 + 0.2 * fbm(seed + i, 2)[..., None]), h=-0.03, r=0.05, e=0.85 if R.random() < 0.7 else 0.1)
            l.h += m * (ramp_x * R.uniform(-1, 1) + ramp_y * R.uniform(-1, 1)).astype(np.float32) * 0.012
    l.put(rects(l, (0, 0.855, 1, 0.995)), tone(tex('concrete_wall_008', scale=2), '#8d9294'), h=0.0, r=0.4)
    return weather(l, 0.3)


def of_strip(seed):
    l = plaster(seed, 0.2)
    m = rects(l, (0, 0.30, 1, 0.70))
    room(l, m, seed)
    pane(l, m, seed)
    l.put(m * 0.55, '#2b3d46', r=0.08)
    metal(l, rects(l, (0, 0.30, 1, 0.312), (0, 0.688, 1, 0.70), *[(i / 4 - 0.008, 0.30, i / 4 + 0.008, 0.70) for i in range(5)]), '#c4c7c8', h=-0.03, e=0.0)
    stone(l, rects(l, (0, 0.25, 1, 0.285)), h=0.14)
    stone(l, rects(l, (0, 0.70, 1, 0.725)), h=0.07)
    return weather(l, 0.45)


def ind_win(seed):
    l = Layer(tex('red_brick', scale=2) * 0.9, n=np.tile(load('red_brick', 'n')[::2, ::2], (2, 2, 1)))
    stone(l, rects(l, (0, 0, 1, 0.05)), '#a8a296', h=0.05)
    m = rects(l, (0.14, 0.28, 0.86, 0.64))
    room(l, m, seed)
    pane(l, m, seed)
    metal(l, rects(l, *[(0.14 + i * 0.12 - 0.004, 0.28, 0.14 + i * 0.12 + 0.004, 0.64) for i in range(7)], *[(0.14, 0.28 + j * 0.12 - 0.004, 0.86, 0.28 + j * 0.12 + 0.004) for j in range(4)]), '#5a6468', h=-0.04, e=0.0)
    stone(l, rects(l, (0.11, 0.64, 0.89, 0.665)), '#b5ad9c', h=0.07)
    return weather(l, 0.7)


# ------------------------------------------------------------------ shops
def shop_frame(l, seed):
    """Side piers, a rolled shutter housing, and guide rails."""
    piers = rects(l, (0, 0, 0.05, 1), (0.95, 0, 1, 1), (0, 0, 1, 0.05))
    p = plaster(seed + 50, 0.7)
    l.c = l.c * (1 - piers[..., None]) + p.c * piers[..., None]
    l.h = l.h * (1 - piers) + 0.05 * piers
    l.e *= 1 - piers
    l.r = l.r * (1 - piers) + 0.9 * piers
    y = np.linspace(0, 1, S)[:, None] * np.ones((1, S))
    roll = np.clip(1 - ((y - 0.10) / 0.052) ** 2, 0, 1) * rects(l, (0.05, 0.05, 0.95, 0.155))
    metal(l, (roll > 0).astype(np.float32), '#8b9196', h=-0.04, e=0.0)
    l.h += (np.sqrt(roll) * 0.10).astype(np.float32)
    metal(l, rects(l, (0.05, 0.05, 0.066, 1), (0.934, 0.05, 0.95, 1)), '#7a7f83', h=0.0, e=0.0)
    return l


def sh_shut(seed, paint):
    l = plaster(seed, 0.6)
    m = rects(l, (0.05, 0.14, 0.95, 1))
    a = tex('painted_metal_shutter')
    grime = 0.72 + 0.45 * fbm(seed + 3, 3)[..., None]
    rust = np.clip((fbm(seed + 8, 14) - 0.62) * 6, 0, 0.6)[..., None]
    l.put(m, tone(a, paint) * grime * (1 - rust) + rgb('#6b4229') * rust, h=-0.09, r=0.5)
    y = np.linspace(0, 1, S)[:, None]
    l.h += (m * 0.012 * np.abs(np.sin(y * math.pi * 40))).astype(np.float32)
    metal(l, rects(l, (0.05, 0.955, 0.95, 0.985)), '#5b5f61', h=-0.05)
    metal(l, rects(l, (0.46, 0.93, 0.54, 0.955)), '#3b3d3f', h=-0.03)
    shop_frame(l, seed)
    return weather(l, 0.75, True)


def sh_open(seed, key, box, gain=1.0, step=True):
    """An open shop: a photographed interior set half a metre back in the wall."""
    l = plaster(seed, 0.6)
    pic = photo(key, box)
    pic = (pic * gain).clip(0, 1)
    y, x = np.mgrid[0:S, 0:S] / S
    # Shops are bright near the front and dim towards the ceiling and sides.
    fall = np.clip(1.12 - 0.55 * np.abs(x - 0.5) ** 1.6 * 2.4 - 0.5 * np.clip(0.42 - y, 0, 1), 0.2, 1.1)
    m = rects(l, (0.05, 0.12, 0.95, 1))
    l.put(m, pic * fall[..., None] * 0.86, h=-0.42, r=0.8, e=1.0)
    lum = blur(pic.mean(-1), 3)
    l.h += m * ((lum - lum.mean()) * 0.05 + np.clip((y - 0.55) * 0.5, 0, 0.22)).astype(np.float32)
    if step:
        stone(l, rects(l, (0.05, 0.965, 0.95, 1)), '#a59a86', h=0.03, e=0.0)
    shop_frame(l, seed)
    return weather(l, 0.4)


# ------------------------------------------------------------------ roads
def asphalt():
    """Plain tarmac, with the photo's one long crack filled most of the way because it repeats."""
    l = flat('asphalt_02', mean=0.40, sat=0.5)
    l.c = np.maximum(l.c, blur(l.c, 26) * 0.84)
    return l


def road(kind):
    l = flat('asphalt_02', mean=0.40, sat=0.5)
    # The photo's one long crack repeats every few metres, so it is filled most of the way.
    even = blur(l.c, 26)
    l.c = np.maximum(l.c, even * 0.84)
    y, x = np.mgrid[0:S, 0:S] / S
    wear = 0.9 + 0.2 * np.cos((x - 0.25) * 4 * math.pi) * 0.4
    dust = np.clip(1 - np.minimum(x, 1 - x) * 12, 0, 1) * (0.4 + 0.6 * fbm(41, 4))
    l.c *= wear[..., None]
    l.c = l.c * (1 - 0.75 * dust[..., None]) + rgb('#a8916c') * 0.75 * dust[..., None]
    worn = np.clip(fbm(55, 10) * 2.4 - 0.55, 0.15, 1)
    white, yellow = '#d9d7cd', '#d3a53a'
    if kind == 'two':
        l.put(l.rect(0.492, 0.0, 0.508, 0.4) * worn, white)
        for a in (0.055, 0.935):
            l.put(l.rect(a, 0, a + 0.011, 1) * worn, white)
    if kind == 'one':
        l.put(l.rect(0.492, 0.0, 0.508, 0.35) * worn, white)
        l.put(l.rect(0.05, 0, 0.062, 1) * worn, white)
        l.put(l.rect(0.938, 0, 0.952, 1) * worn, yellow)
    if kind == 'zebra':
        for i in range(8):
            l.put(l.rect(0.06 + i * 0.113, 0.08, 0.06 + i * 0.113 + 0.06, 0.92) * worn, white)
    return l


# ------------------------------------------------------------------ old-city ground
def patch_of(l, pts, grey, seed, seam=0.75, photo='asphalt_02'):
    """A tarmac repair with a ragged outline: its own grey, a line of black tar round it, and a small step up."""
    r = np.random.default_rng(seed)
    out = []
    for i, (x, y) in enumerate(pts):
        nx, ny = pts[(i + 1) % len(pts)]
        for t in np.arange(0, 1, 0.125):
            j = r.normal(0, 0.0055, 2)
            out.append((x + (nx - x) * t + j[0], y + (ny - y) * t + j[1]))
    m = shape(l, out)
    a = tex(photo, scale=2, shift=(seed * 97 % S, seed * 61 % S)).mean(-1, keepdims=True)
    even = blur(np.repeat(a, 3, 2), 14)[..., :1]
    a = np.maximum(a, even * 0.8) / even * rgb(grey) * (0.88 + 0.22 * fbm(seed, 4)[..., None])
    # Dust and wheels bring an old repair back towards the grey round it.
    a = a * 0.76 + l.c * 0.24 * (0.7 + 0.6 * fbm(seed + 9, 7)[..., None])
    line = blur(m, 4)
    lip = np.clip(line * (1 - line) * 5 - 0.5, 0, 1) * np.clip(fbm(seed + 3, 9) * 3.6 - 1.4, 0, 1) * seam
    l.put(blur(m, 1.2), a, dh=0.012)
    l.c *= 1 - 0.42 * lip[..., None]
    return m


def cracks(l, seed, n, start=None, reach=0.3):
    """Branching cracks with dust in them."""
    r = np.random.default_rng(seed)

    def draw(d):
        for _ in range(n):
            x, y = start or r.uniform(0.12, 0.88, 2)
            a = r.uniform(0, 7)
            for _ in range(int(reach * 90)):
                a += r.normal(0, 0.45)
                q = (x + math.cos(a) * 0.011, y + math.sin(a) * 0.011)
                w = r.uniform(1.5, 5)
                for ox in (-1, 0, 1):
                    for oy in (-1, 0, 1):
                        d.line([(x + ox) * S * 2, (y + oy) * S * 2, (q[0] + ox) * S * 2, (q[1] + oy) * S * 2], fill=255, width=int(w))
                x, y = q
                if r.random() < 0.06:
                    a += r.choice([-1.2, 1.2])
    m = l.mask(draw) * np.clip(fbm(seed + 7, 8) * 3 - 0.8, 0.1, 1)
    l.c *= 1 - 0.42 * m[..., None]
    l.c *= 1 - 0.12 * np.clip(blur(m, 7) * 4, 0, 1)[..., None]
    l.h -= 0.02 * m


def crazed(l, cx, cy, rad, seed):
    """Tarmac broken into small plates, as where water stands."""
    r = np.random.default_rng(seed)
    p = np.stack([r.uniform(cx - rad, cx + rad, 150), r.uniform(cy - rad, cy + rad, 150)], 1)
    y, x = np.mgrid[0:S, 0:S] / S
    x, y = x + (fbm(seed + 1, 14) - 0.5) * 0.03, y + (fbm(seed + 2, 14) - 0.5) * 0.03
    d = np.sort(np.stack([(x - a) ** 2 + (y - b) ** 2 for a, b in p]), 0)[:2] ** 0.5
    edge = np.clip(1 - (d[1] - d[0]) * 260, 0, 1) * np.clip(fbm(seed + 3, 9) * 3 - 0.7, 0, 1)
    k = np.clip((1 - np.hypot(x - cx, y - cy) / rad + (fbm(seed, 6) - 0.5) * 0.9) * 4, 0, 1)
    l.c *= 1 - (0.32 * edge * k)[..., None]
    l.c *= 1 - (0.07 * k)[..., None]
    l.h -= 0.012 * (edge * k).astype(np.float32)


def spot(l, x0, y0, rx, ry, k, color='#141210', seed=1, rough=None, ragged=0.5):
    """A soft-edged stain: oil, betel juice, spilt water, or dust."""
    y, x = np.mgrid[0:S, 0:S] / S
    dx, dy = (x - x0 + 0.5) % 1 - 0.5, (y - y0 + 0.5) % 1 - 0.5
    m = np.clip((1 - np.hypot(dx / rx, dy / ry) + (fbm(seed, 16) - 0.5) * ragged * 3) * 1.3, 0, 1) * k * (0.6 + 0.5 * fbm(seed + 1, 20)) if ragged else np.clip((1 - np.hypot(dx / rx, dy / ry)) * 3, 0, 1) * k
    l.put(m.astype(np.float32), color, r=rough)


def pothole(l, x0, y0, rad, seed):
    y, x = np.mgrid[0:S, 0:S] / S
    k = 1 - np.hypot(x - x0, (y - y0) * 1.15) / rad + (fbm(seed, 7) - 0.5) * 1.1
    m = np.clip(k * 9, 0, 1).astype(np.float32)
    g = tex('gravel_floor_02', scale=2)
    l.put(m, g / g.mean() * rgb('#7d7365') * 0.86, h=-0.035)
    l.c *= 1 - (0.45 * np.clip(blur(m, 5) - m, 0, 1) + 0.30 * m * np.clip(1 - k * 2.4, 0, 1))[..., None]


def litter(l, seed, n, x0=0.0, x1=1.0, size=1.0, along=1.0):
    """Dry neem and ashoka leaves, paper cups, wrappers, and marigold petals."""
    r = np.random.default_rng(seed)
    tints = ['#8a6a35', '#a58545', '#6f5528', '#94813f', '#5f6a35', '#c9c4b6', '#d9d4c8', '#b0473a', '#d98b1e', '#3f6f9a']
    odds = np.array([5, 5, 5, 3, 2, 1.4, 1, 0.5, 0.8, 0.3])
    groups = {}
    for _ in range(n):
        x, y, a = r.uniform(x0, x1), r.uniform(0.02, 0.98), r.uniform(0, 7)
        t = r.choice(len(tints), p=odds / odds.sum())
        w, h = r.uniform(0.006, 0.013) * size, r.uniform(0.003, 0.005) * size
        c, s = math.cos(a), math.sin(a)
        groups.setdefault(int(t), []).append([(x + (u * w * c - v * h * s), y + (u * w * s + v * h * c) * along) for u, v in ((-1, 0), (0, -1), (1, 0), (0, 1))])
    for t, polys in groups.items():
        m = l.mask(lambda d: [d.polygon([(px * S * 2, py * S * 2) for px, py in p], fill=255) for p in polys])
        l.c *= 1 - 0.4 * np.clip(np.roll(m, 3, 0) - m, 0, 1)[..., None]
        l.put(m, tints[t], dh=0.004)


def tarmac(shift, grey='#7f7c77'):
    """Bare worn tarmac without its photo's own long crack, so it can repeat."""
    a = tex('asphalt_04', shift=shift).mean(-1, keepdims=True)
    even = np.repeat(a, 3, 2)
    a = np.maximum(a, blur(even, 26)[..., :1] * 0.74)
    a = a / blur(np.repeat(a, 3, 2), 40)[..., :1]
    # Years of dust, tyres, and spilt water leave it cloudy.
    f, g = fbm(290, 3)[..., None], fbm(294, 9)[..., None]
    a = a * (0.84 + 0.26 * f + 0.08 * g)
    return a * (rgb(grey) * (1 - 0.35 * g) + rgb('#8a7f6d') * 0.35 * g)


def lane(k):
    """An old-city lane, as wide as it is long. All four kinds meet the same strip at both ends, so they follow each other in any order."""
    y, x = np.mgrid[0:S, 0:S] / S
    end = np.clip(1 - np.minimum(y, 1 - y) / 0.07, 0, 1)
    end = (end * end * (3 - 2 * end))[..., None]
    l = Layer(tarmac((k * 311 % S, k * 173 % S)) * (0.90 + 0.2 * fbm(200 + k, 3)[..., None]), r=np.full((S, S), 0.86, np.float32), n=load('asphalt_04', 'n'))
    if k == 0:
        patch_of(l, [(0.10, 0.20), (0.44, 0.17), (0.47, 0.43), (0.12, 0.46)], '#676665', 1)
        patch_of(l, [(0.60, 0.62), (0.80, 0.60), (0.81, 0.84), (0.58, 0.86)], '#86837c', 2)
        cracks(l, 5, 3)
        spot(l, 0.70, 0.30, 0.05, 0.07, 0.6, seed=4, rough=0.5)
        spot(l, 0.62, 0.36, 0.02, 0.02, 0.6, seed=5, rough=0.5)
    if k == 1:
        # A trench for a water pipe crosses the lane and was filled with cement.
        patch_of(l, [(-0.02, 0.30), (0.52, 0.36), (1.02, 0.33), (1.02, 0.44), (0.50, 0.47), (-0.02, 0.41)], '#8c887f', 11, photo='asphalt_02')
        crazed(l, 0.30, 0.70, 0.20, 12)
        pothole(l, 0.35, 0.73, 0.045, 13)
        spot(l, 0.72, 0.75, 0.09, 0.05, 0.42, seed=14, rough=0.55)
        litter(l, 15, 25, size=0.6)
    if k == 2:
        patch_of(l, [(0.52, 0.12), (0.90, 0.14), (0.88, 0.60), (0.70, 0.62), (0.69, 0.42), (0.50, 0.40)], '#6b6a69', 21)
        patch_of(l, [(0.14, 0.66), (0.34, 0.64), (0.33, 0.80), (0.15, 0.82)], '#626161', 22)
        cracks(l, 23, 2, reach=0.5)
        for i in range(5):
            spot(l, 0.2 + i * 0.03, 0.2 + (i * 37 % 11) * 0.02, 0.012, 0.016, 0.55, seed=24 + i, rough=0.5)
    if k == 3:
        # What is left of a painted crossing.
        worn = np.clip(fbm(31, 12) * 3.4 - 1.75, 0, 0.75)
        for i in range(6):
            l.put(l.rect(0.12 + i * 0.135, 0.24, 0.18 + i * 0.135, 0.52) * worn, '#c9c6ba')
        crazed(l, 0.70, 0.74, 0.16, 32)
        cracks(l, 33, 3)
        patch_of(l, [(0.18, 0.70), (0.42, 0.68), (0.44, 0.88), (0.20, 0.86)], '#84817a', 34)
    # Wheels polish two bands, and dust gathers along both walls.
    l.c *= (1 - 0.05 * np.cos((x - 0.25) * 4 * math.pi))[..., None]
    base = tarmac((0, 0)) * (1 - 0.05 * np.cos((x - 0.25) * 4 * math.pi))[..., None]
    l.c = l.c * (1 - end) + base * end
    l.h *= 1 - end[..., 0]
    side = np.minimum(x, 1 - x)
    dust = np.clip(1 - side * (10 + 9 * fbm(41, 4)), 0, 1) * (0.35 + 0.65 * fbm(42, 6))
    l.c = l.c * (1 - 0.55 * dust[..., None]) + rgb('#857a69') * 0.55 * dust[..., None]
    litter(l, 50 + k, 14, 0.0, 0.10, 0.6)
    litter(l, 60 + k, 14, 0.90, 1.0, 0.6)
    return l


def square():
    """Tarmac of a square, 9 m across, with many repairs of different ages. Repeats in every direction."""
    l = Layer(tarmac((120, 480)) * (0.90 + 0.2 * fbm(220, 2)[..., None]), r=np.full((S, S), 0.86, np.float32), n=load('asphalt_04', 'n'))
    patch_of(l, [(0.06, 0.08), (0.30, 0.05), (0.33, 0.24), (0.20, 0.25), (0.19, 0.31), (0.05, 0.30)], '#626161', 221)
    patch_of(l, [(0.42, 0.10), (0.94, 0.16), (0.94, 0.215), (0.42, 0.155)], '#8d8980', 222)
    patch_of(l, [(0.58, 0.40), (0.76, 0.38), (0.80, 0.62), (0.60, 0.66)], '#6f6d6b', 223)
    patch_of(l, [(0.70, 0.56), (0.92, 0.54), (0.93, 0.72), (0.72, 0.74)], '#626160', 224)
    patch_of(l, [(0.10, 0.62), (0.24, 0.60), (0.26, 0.72), (0.11, 0.74)], '#85817a', 225)
    crazed(l, 0.40, 0.48, 0.13, 226)
    pothole(l, 0.42, 0.50, 0.022, 227)
    cracks(l, 228, 6, reach=0.4)
    for x, y, r, k in ((0.50, 0.28, 0.035, 0.6), (0.30, 0.45, 0.02, 0.5), (0.47, 0.80, 0.045, 0.55), (0.52, 0.84, 0.02, 0.6), (0.85, 0.88, 0.03, 0.45), (0.15, 0.88, 0.025, 0.55)):
        spot(l, x, y, r, r * 1.2, k, seed=int(x * 900), rough=0.5)
    worn = np.clip(fbm(231, 14) * 3.4 - 1.8, 0, 0.7)
    l.put(l.rect(0.30, 0.90, 0.98, 0.912) * worn, '#cfccc0')
    litter(l, 232, 60, size=0.35)
    return l


def gutter():
    """The edge of an old lane, 1.7 m wide and 3.4 m long. u runs from the tarmac to the wall: drifted dust, an open drain with a few slabs over it, a broken kerb, then stained cement."""
    y, x = np.mgrid[0:S, 0:S] / S
    l = Layer(tex('concrete_wall_008', scale=2).mean(-1, keepdims=True) * 1.15 * rgb('#c0b9ab') * (0.88 + 0.3 * fbm(240, 4)[..., None]), n=load('concrete_wall_008', 'n'))
    # Flags of rough stone in the cement, some of them sunk.
    joints = rects(l, *[(0.42, v - 0.0022, 1.0, v + 0.0022) for v in (0.31, 0.63)], (0.715, 0.31, 0.72, 0.63))
    joints = joints * np.clip(fbm(239, 6) * 3 - 0.9, 0, 1)
    l.c *= 1 - 0.4 * joints[..., None]
    l.h -= 0.015 * joints
    for i, (a, b) in enumerate(((0.31, 0.63), (0.63, 1.0))):
        l.c *= 1 - (0.10 - 0.04 * i) * rects(l, (0.43 + i * 0.24, a, 0.715 + i * 0.28, b))[..., None]
    cracks(l, 241, 6, reach=0.45)
    # Betel juice and grime where the wall begins.
    for i in range(7):
        spot(l, 0.93 - (i % 3) * 0.05, (i * 0.147 + 0.05) % 1, 0.035, 0.007, 0.45, '#5a2a1c', 242 + i, ragged=0.9)
    grime = np.clip((x - 0.80) * 5 + (fbm(250, 6) - 0.5), 0, 1) * 0.5
    l.c *= 1 - 0.55 * grime[..., None]
    # The drain and its slabs.
    w = 0.012 * (fbm(251, 6) - 0.5)
    ditch = np.clip((0.052 - np.abs(x + w - 0.285)) * 90, 0, 1)
    l.put(ditch, tex('sand_01').mean(-1, keepdims=True) * rgb('#6b5f4d'), h=-0.05, r=0.95)
    l.c *= 1 - 0.38 * (ditch * np.clip((0.285 - x) * 12 + 0.45, 0, 1))[..., None]
    litter(l, 252, 60, 0.21, 0.36, 1.5, 0.5)
    slab_c = tex('concrete_wall_008', scale=2, shift=(200, 90)).mean(-1, keepdims=True) * 1.2 * rgb('#b8b1a3')
    for a, b, s in ((0.0, 0.135, 0.0), (0.142, 0.27, 0.01), (0.278, 0.40, -0.006), (0.60, 0.72, -0.008), (0.728, 0.86, 0.006), (0.866, 1.0, 0.0)):
        m = shape(l, [(0.185 + s, a), (0.385 + s, a + s * 0.4), (0.383 + s, b), (0.188 + s, b + s * 0.4)])
        l.put(m, slab_c * (0.86 + 0.25 * fbm(int(260 + a * 100), 5)[..., None]), h=0.02, r=0.95)
        l.c *= 1 - 0.45 * np.clip(blur(m, 6) - m, 0, 1)[..., None]
    # Kerb stones: one missing, one tilted.
    for a, b, s in ((0.0, 0.165, 0), (0.17, 0.335, 0.004), (0.34, 0.505, -0.006), (0.675, 0.835, 0.003), (0.84, 1.0, 0)):
        stone(l, shape(l, [(0.392 + s, a + 0.003), (0.445 + s, a + 0.003), (0.445 - s, b - 0.003), (0.392 - s, b - 0.003)]), '#989286', h=0.05)
    # Tarmac crumbles into dust and leaves before the drain.
    edge = np.clip((0.17 + 0.07 * (fbm(270, 5) - 0.5) - x) * 40, 0, 1)
    d = tex('dry_ground_rocks', scale=2).mean(-1, keepdims=True)
    l.put(edge, d / d.mean() * rgb('#7d7467'), h=0.01)
    tar = np.clip((0.07 + 0.09 * (fbm(271, 5) - 0.5) - x) * 45, 0, 1)
    l.put(tar, tarmac((0, 0)) * 0.93, h=0.014)
    litter(l, 272, 130, 0.03, 0.22, 1.5, 0.5)
    litter(l, 273, 40, 0.45, 1.0, 1.4, 0.5)
    # A film of dust ties the pieces together.
    film = np.clip(fbm(274, 4) * 2 - 0.6, 0, 1) * 0.4 * (l.h > -0.1)
    l.put(film.astype(np.float32), l.c * 0.5 + rgb('#857b6b') * 0.5)
    return l


def covers():
    """Four things set in the road: a round iron manhole, a drain grating, a cement cover, and a valve box."""
    l = Layer(tex('concrete_wall_008', scale=2).mean(-1, keepdims=True) * 1.15 * rgb('#98938a') * (0.85 + 0.25 * fbm(280, 6)[..., None]), n=load('concrete_wall_008', 'n'))
    y, x = np.mgrid[0:S, 0:S] / S
    iron = tex('corrugated_iron_02', scale=4).mean(-1, keepdims=True)
    iron = iron / iron.mean() * rgb('#4d443c')
    d = np.hypot(x - 0.25, y - 0.25)
    l.put(np.clip((0.205 - d) * 300, 0, 1), '#1e1b18', h=-0.02)
    m = np.clip((0.195 - d) * 300, 0, 1)
    l.put(m, iron, h=0.0, r=0.6)
    stud = m * ((np.abs(np.sin(x * 170)) > 0.55) & (np.abs(np.sin(y * 170)) > 0.55)) * (d < 0.165)
    ring = np.clip(1 - np.abs(d - 0.178) * 220, 0, 1)
    k = np.clip(blur(stud.astype(np.float32), 1.5) + ring, 0, 1)
    l.c *= 1 + 0.55 * k[..., None]
    l.h += 0.008 * k.astype(np.float32)
    l.put(rects(l, (0.56, 0.07, 0.94, 0.43)), '#15130f', h=-0.12)
    metal(l, rects(l, (0.55, 0.06, 0.95, 0.085), (0.55, 0.415, 0.95, 0.44), (0.55, 0.06, 0.57, 0.44), (0.93, 0.06, 0.95, 0.44), *[(0.585 + i * 0.0385, 0.07, 0.605 + i * 0.0385, 0.43) for i in range(9)], (0.56, 0.235, 0.94, 0.262)), '#5b4a3c', h=0.0, e=0.0)
    litter(l, 281, 12, 0.56, 0.94, 0.9)
    l.put(rects(l, (0.045, 0.545, 0.455, 0.955)), '#2b2824', h=-0.03)
    l.put(rects(l, (0.06, 0.56, 0.44, 0.94)), tex('concrete_wall_008', scale=2, shift=(70, 300)).mean(-1, keepdims=True) * 1.2 * rgb('#b0aa9d') * (0.8 + 0.35 * fbm(283, 5)[..., None]), h=0.015)
    metal(l, rects(l, (0.13, 0.70, 0.145, 0.80), (0.355, 0.70, 0.37, 0.80)), '#5a4334', h=0.05, e=0.0)
    patch_of(l, [(0.52, 0.52), (0.98, 0.52), (0.98, 0.98), (0.52, 0.98)], '#565555', 284, seam=0)
    l.put(rects(l, (0.64, 0.64, 0.86, 0.86)), '#a39c8e', h=0.01)
    metal(l, rects(l, (0.675, 0.675, 0.825, 0.825)), '#5f4b3a', h=0.02, e=0.0)
    l.put(rects(l, (0.74, 0.685, 0.76, 0.815)), '#2b241d', h=0.0)
    return l


def paint(color):
    return Layer(np.ones((S, S, 3)) * rgb(color) * (0.9 + 0.14 * fbm(5, 6)[..., None]), r=np.full((S, S), 0.55, np.float32))


def cloth(kind):
    y, x = np.mgrid[0:S, 0:S] / S
    if kind == 'stripe':
        c = np.where(((x * 6) % 1 < 0.5)[..., None], np.array([1, 1, 1]), np.array([0.42, 0.42, 0.42]))
    else:
        c = np.ones((S, S, 3)) * 0.8
        for i in range(9):
            for j in range(9):
                q = np.hypot((x * 9) % 1 - 0.5, (y * 9) % 1 - 0.5)
        c = np.where((q < 0.13)[..., None], 1.0, np.where(((q > 0.2) & (q < 0.25))[..., None], 0.98, c * 0.72))
    return Layer(c * (0.86 + 0.14 * np.sin(x * 60 + 3 * np.sin(y * 9))[..., None]))


# ------------------------------------------------------------------ signs: eight 4 m by 0.5 m boards per layer
HI = '/usr/share/fonts/noto/NotoSansDevanagari-Black.ttf'
HB = '/usr/share/fonts/noto/NotoSansDevanagari-Bold.ttf'
EN = '/usr/share/fonts/noto/NotoSans-Black.ttf'
SE = '/usr/share/fonts/liberation/LiberationSerif-Italic.ttf'
SIGNS = [
    ('मेवाड़ मिष्ठान भंडार', 'Sweets & Namkeen', '#b3201f', '#ffe27a'), ('Pichola Handicrafts', 'हस्तशिल्प', '#0f4c5c', '#ffffff'),
    ('झील किनारा कैफ़े', 'Lake View Rooftop', '#f2e6c9', '#7a2e1d'), ('श्री एकलिंग किराना स्टोर', 'General & Provision', '#1f7a3f', '#ffffff'),
    ('Rajputana Textiles', 'साड़ी • बंधेज • लहरिया', '#7b1e52', '#ffd56b'), ('जगदीश पान भंडार', 'Cold Drinks', '#f7c51e', '#a01818'),
    ('Mewar Miniature Arts', 'School of Painting', '#24324f', '#f0c674'), ('Udaipur Silver House', 'चाँदी के आभूषण', '#e9e9ee', '#2a2f6b'),
    ('कचौरी कॉर्नर', 'Garma Garam', '#e2571e', '#fff4d0'), ('Sharma Medical Store', 'दवाइयाँ', '#ffffff', '#c51b1b'),
    ('Aravalli Tyres', 'टायर पंचर', '#16181d', '#f5c518'), ('चेतक ऑटो पार्ट्स', 'Spares & Service', '#1b4f9c', '#ffffff'),
    ('Marudhar Leather', 'Camel Bags • Mojari', '#5a3218', '#f3dcae'), ('Mobile Planet', 'रिपेयर और रिचार्ज', '#0a67c2', '#ffffff'),
    ('सुहाग साड़ी सेंटर', 'Bridal Collection', '#a3123c', '#ffd98a'), ('Gupta Electricals', 'बिजली का सामान', '#f4f1e4', '#12408a'),
    ('शराब की दुकान', 'English & Beer', '#0c6b3a', '#ffe14d'), ('Mewar Sahakari Bank', 'मेवाड़ सहकारी बैंक', '#13315c', '#ffffff'),
    ('फतेह जूस सेंटर', 'Fresh Mosambi', '#f39c12', '#7a1010'), ('Dal Baati Junction', 'दाल बाटी चूरमा', '#8a1c14', '#ffe9b0'),
    ('Om Cyber Cafe', 'Xerox • Print • STD', '#ffffff', '#1a1a8c'), ('कठपुतली घर', 'Puppet House', '#d1366b', '#fff2a8'),
    ('Marble Emporium', 'मार्बल मूर्तियाँ', '#e8e3d8', '#3a3a3a'), ('Ayurvedic Kendra', 'आयुर्वेदिक', '#2f7d32', '#f7ffe0'),
    ('New Fashion Tailor', 'सूट स्पेशलिस्ट', '#262b66', '#ffffff'), ('Bikes On Rent', 'Scooty • Bullet', '#ffd400', '#111111'),
    ('Aravalli Travels', 'Bus • Train • Taxi', '#c62828', '#ffffff'), ('विद्या बुक डिपो', 'Books & Stationery', '#1565c0', '#ffeb3b'),
    ('लाख की चूड़ियाँ', 'Bangle Store', '#c2185b', '#fff0c2'), ('Mojari Juti House', 'जूती मोजड़ी', '#7a4a1d', '#ffe8b0'),
    ('चाय टपरी', 'Kulhad Chai', '#3b2314', '#ffca62'), ('Royal Bakery', 'केक और पेस्ट्री', '#f8d7df', '#a11742'),
    ('Hotel Mahal Darshan', 'AC Rooms • Rooftop', '#4a1f0e', '#ffd98a'), ('हार्डवेयर एंड पेंट्स', 'Paints & Sanitary', '#00838f', '#ffffff'),
    ('Topper Classes', 'IIT • NEET Coaching', '#fbe122', '#0b2a8a'), ('Lake City Optics', 'चश्मा घर', '#ffffff', '#00695c'),
    ('Krishna Dairy', 'दूध दही घी', '#1e88e5', '#ffffff'), ('रॉयल बैंड', 'Shaadi Band & Ghodi', '#6a1b9a', '#ffe57f'),
    ('Sheesh Mahal Jewels', 'सोना चाँदी', '#8e6b1f', '#fffbe6'), ('Fancy Stores', 'गिफ्ट आइटम', '#ef6c00', '#ffffff'),
    ('Haldighati Dhaba', 'शुद्ध शाकाहारी', '#1b5e20', '#ffeb3b'), ('Singh Motor Garage', 'गैराज', '#37474f', '#ffca28'),
    ('Pari Beauty Parlour', 'ब्यूटी पार्लर', '#f06292', '#ffffff'), ('बर्तन भंडार', 'Steel & Copper', '#9e2a2b', '#fff3b0'),
    ('Gangaur Ice Cream', 'आइसक्रीम', '#fce4ec', '#ad1457'), ('नमकीन महल', 'Bikaneri Bhujia', '#ff8f00', '#4a0d0d'),
    ('Mewar Kite House', 'पतंग मांझा', '#29b6f6', '#b71c1c'), ('Doctor Clinic', 'डॉक्टर क्लिनिक', '#ffffff', '#d50000'),
    ('राजकीय विद्यालय', 'Government School', '#f3d9a0', '#7a1f14'), ('सेवा हॉस्पिटल', '24 Hours Emergency', '#ffffff', '#c1121f'),
    ('सरकारी कार्यालय', 'Government Office', '#e9e2cf', '#1c2f5a'), ('Hotel Jheel Vilas', 'होटल झील विलास', '#5a1f12', '#ffe1a0'),
    ('Mewar Square', 'मेवाड़ स्क्वेयर', '#101820', '#ffb703'), ('आयुर्वेद चिकित्सालय', 'Dispensary', '#e8f3e4', '#1b6b3a'),
    ('डाकघर', 'Post Office', '#b3131b', '#ffe14d'), ('Haveli Pichola', 'Lake View Rooms', '#f6ecd2', '#7a3b12'),
    ('School of Miniature', 'पिछवाई और मिनिएचर कला', '#f7f0dc', '#1f3f7a'), ('Rooftop Restaurant', 'Lake View • Veg & Non Veg', '#0b5d57', '#ffffff'),
    ('नया दर्ज़ी टेलर', 'Suits In One Day', '#121212', '#f2f2f2'), ('Money Exchange', 'Bus • Flight • Train Ticket', '#f6d21c', '#b01212'),
    ('ऊँट चमड़ा पुस्तक', 'Leather Books & Diaries', '#6b2f14', '#ffe9c2'), ('लस्सी कॉर्नर', 'Sweet • Salted • Mango', '#ffffff', '#0a7a4a'),
    ('Cooking Class', 'Learn Mewari Food', '#e8f1f4', '#a3123c'), ('ठठेरा बर्तन', 'Brass & Copper', '#7a1f14', '#ffd36b'),
    ('Aravalli Antiques', 'लकड़ी की नक्काशी', '#2d1a10', '#e8b45a'), ('राजस्थानी साफ़ा', 'Turban & Sherwani', '#c2182b', '#fff0c2'),
    ('मसाला चौक', 'Tea • Saffron • Spices', '#f4e3b0', '#7a2a10'), ('Pichola Silver', 'चाँदी के झुमके', '#1c1f3a', '#e8e8f2'),
    ('फोटो स्टूडियो', 'Passport Photo 5 Min', '#0a4fa8', '#ffffff'), ('Lal Ghat Cafe', 'Coffee • Pancake • Wi-Fi', '#f3e8d2', '#5b2b12'),
    ('गणेश पूजा भंडार', 'Puja Samagri', '#ff8a1c', '#7a0f0f'), ('Block Print House', 'हाथ की छपाई', '#1f4f5f', '#ffe3a8'),
    # The newer city: SIGN_9 and SIGN_10.
    ('लक्ष्य कोचिंग', 'RAS • Patwar • Police • SSC', '#d3131b', '#ffe63d'), ('Aravalli Tiles', 'Sanitary • Granite • Kota Stone', '#ffffff', '#0b3f8c'),
    ('Navjeevan Diagnostics', 'खून की जाँच', '#e9f6f4', '#0a7d72'), ('Dream Fitness Gym', 'Unisex • AC', '#111111', '#ff5a1f'),
    ('राज फर्नीचर', 'Sofa • Bed • Almirah', '#5c2a12', '#ffdf9a'), ('Mewar Motors', 'Sale & Service', '#10254f', '#f4f6fa'),
    ('Girwa Public Library', 'AC Reading Room • 24x7', '#f5d90a', '#141414'), ('श्याम ट्रेडर्स', 'सीमेंट सरिया', '#f0801c', '#ffffff'),
    ('Smile Dental Care', 'Dr Clinic • 1st Floor', '#ffffff', '#1586c9'), ('Property Point', 'प्लॉट मकान दुकान', '#0f6b3c', '#ffffff'),
    ('Little Stars Play School', 'नर्सरी एडमिशन ओपन', '#ff9ec4', '#3a1d8a'), ('बालाजी टायर', 'Puncture • Nitrogen • Alignment', '#1c1c1e', '#ffd21f'),
    ('Lake City Electronics', 'TV • Fridge • Cooler', '#b80f2e', '#ffffff'), ('Pizza Adda', 'Burger • Shake • Pasta', '#f7f3e8', '#d0261c'),
    ('सांवरिया स्वीट्स', 'Paneer • Mithai • Namkeen', '#7c1024', '#ffd97a'), ('Solar Udaipur', 'सोलर पैनल सब्सिडी', '#0d5fa6', '#ffe14d'),
    # More of the newer city. SIGN_11 is for building trades, 12 for food, 13 for services, 14 for repairs, 15 for clothes and gifts.
    ('Shivam Hardware', 'नल पाइप फिटिंग', '#1d3f8f', '#ffe14d'), ('नवरंग पेंट्स', 'Putty • Paint • Polish', '#f7f7f2', '#c21f3a'),
    ('Rani Marble', 'ग्रेनाइट और टाइल्स', '#20362f', '#f2e2b0'), ('बालाजी प्लाईवुड', 'Ply • Laminate • Glass', '#e4b21a', '#4a1a0c'),
    ('Sunrise Interiors', 'मॉड्यूलर किचन', '#f4efe4', '#d2601a'), ('सजावट कर्टेन', 'Curtain • Sofa Cloth', '#6a1f52', '#ffe6c2'),
    ('Bright Lights', 'पंखे और वायरिंग', '#10131c', '#ffd84a'), ('महादेव स्टील', 'Steel Furniture', '#b7c4cc', '#14284f'),
    ('Annapurna Mart', 'किराना सुपर मार्ट', '#0f7a45', '#ffffff'), ('चटपटा चाट भंडार', 'Pani Puri • Tikki', '#e0401c', '#fff3b8'),
    ('Green Leaf Restaurant', 'शुद्ध शाकाहारी', '#f2f7e6', '#1f7a2e'), ('राधे डेयरी', 'Milk • Paneer • Ghee', '#1f7fc9', '#ffffff'),
    ('Cake Studio', 'बर्थडे और पार्टी', '#fbd3e0', '#8c1450'), ('आदर्श भोजनालय', 'Thali • Tiffin', '#8a1a14', '#ffe08a'),
    ('Fresh Fruit Point', 'जूस और शेक', '#ff9a1c', '#17501f'), ('ओम प्रोविज़न', 'Daily Needs', '#ffffff', '#a3181f'),
    ('Disha Computer Classes', 'टैली और टाइपिंग', '#0c2f7a', '#ffffff'), ('Aarogya Skin Clinic', 'त्वचा रोग', '#ffffff', '#0b7f86'),
    ('ज्ञानदीप ट्यूशन', 'Class 6 To 12', '#ffe11f', '#b01212'), ('Nayan Eye Care', 'चश्मा और जाँच', '#e8f2fb', '#1a3f8c'),
    ('Speed Courier', 'कूरियर सेवा', '#d31a24', '#ffffff'), ('जन सेवा केंद्र', 'Forms • Print • Bill', '#f3f3ef', '#d1560f'),
    ('Udaan Tax & Accounts', 'रिटर्न और ऑडिट', '#2a2f3a', '#f2d9a0'), ('सफ़र ट्रैवल्स', 'Taxi • Tempo • Bus', '#0b8f8a', '#fff7c9'),
    ('Girnar Auto Care', 'डेंटिंग पेंटिंग', '#15181d', '#ff6a1f'), ('विजय बैटरी', 'Battery • Inverter', '#c9151b', '#ffe640'),
    ('Smart Phone Hub', 'मोबाइल रिपेयर', '#5a1fa0', '#ffffff'), ('राजू साइकिल', 'Cycle • Repair', '#2f8f3c', '#fff6cf'),
    ('Cool Point', 'फ्रिज और एसी रिपेयर', '#dff1fb', '#0f5fa8'), ('माही मोबाइल', 'Recharge • Cover', '#f0f0ee', '#7a1fa0'),
    ('Sparkle Car Wash', 'धुलाई और पॉलिश', '#0f6fc0', '#ffffff'), ('जनता ऑटो पार्ट्स', 'Spares • Oil', '#f2c81a', '#101418'),
    ('Nandini Collection', 'सूट और कुर्ती', '#a81a5c', '#ffeccf'), ('स्टाइल जेंट्स पार्लर', 'Hair Cut • Shave', '#1b1b1f', '#e8e2d2'),
    ('Kids Corner', 'बच्चों के कपड़े', '#ffd23a', '#c21f6a'), ('मंगलम गिफ्ट', 'Toys • Cards • Gifts', '#f45a7a', '#ffffff'),
    ('Comfort Footwear', 'जूते चप्पल', '#5a2f18', '#ffe9c2'), ('संगम ड्राईक्लीन', 'Wash • Press', '#eef5f8', '#17508f'),
    ('Pratibha Uniforms', 'स्कूल ड्रेस', '#1c2f66', '#ffe9a0'), ('फूल भंडार', 'Garland • Bouquet', '#1f6b3a', '#ffc21f')]


def fit(text, path, w, h):
    s = int(h)
    while s > 8:
        f = ImageFont.truetype(path, s)
        b = f.getbbox(text)
        if b[2] - b[0] <= w and b[3] - b[1] <= h:
            return f, b
        s -= 2
    return f, b


def is_hi(t):
    return any('\u0900' <= c <= '\u097f' for c in t)


def signs(k):
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    H = S // 8
    for i in range(8):
        a, b, bg, fg = SIGNS[(k * 8 + i) % len(SIGNS)]
        b = b.replace(' •', ',') if is_hi(b) and not b.isascii() else b
        y = i * H
        d.rectangle([0, y, S, y + H], fill=bg)
        d.rectangle([5, y + 5, S - 6, y + H - 6], outline=fg, width=3)
        f, bb = fit(a, HI if is_hi(a) else EN, S * 0.86, H * 0.5)
        d.text((S / 2 - (bb[0] + bb[2]) / 2, y + H * 0.38 - (bb[1] + bb[3]) / 2), a, font=f, fill=fg)
        f, bb = fit(b, HB if is_hi(b) else EN, S * 0.6, H * 0.2)
        d.text((S / 2 - (bb[0] + bb[2]) / 2, y + H * 0.8 - (bb[1] + bb[3]) / 2), b, font=f, fill=fg)
    a = np.asarray(im).astype(np.float32) / 255
    g = fbm(700 + k, 5)[..., None]
    # Boards age one by one: new, sun-faded, or chipped down to rusty tin.
    # Those of the newer city hang for a few years only.
    age = (0.1, 0.55, 1.0) if k < 11 else (0.05, 0.3, 0.55)
    old = np.repeat([age[(k * 8 + i * 5) % 3] for i in range(8)], H).astype(np.float32)[:, None]
    grey = a.mean(-1, keepdims=True)
    a = a + ((grey * 0.6 + a * 0.4) * 0.8 + 0.14 - a) * (0.55 * old)[..., None]
    y = (np.arange(S) % H / H)[:, None]
    rim = np.clip(1 - np.minimum(np.minimum(y, 1 - y) * H, np.minimum(np.arange(S), S - 1 - np.arange(S))[None, :]) / 26, 0, 1)
    chip = np.clip((fbm(710 + k, 14) + rim * 0.24 - 0.83 + 0.1 * old) * 26, 0, 1) * (old > 0.3)
    a = a * (1 - chip[..., None]) + (rgb('#6e3f26') * (0.7 + 0.6 * noise((90, 90), 720 + k))[..., None]) * chip[..., None]
    drip = np.clip((noise((70, 3), 730 + k) - 0.62) * 3, 0, 1) * np.clip(1.2 - y, 0, 1) * old
    a = a * (1 - 0.42 * drip[..., None] * np.array([0.7, 0.95, 1.1], np.float32))
    l = Layer((a * (0.8 + 0.25 * g)).clip(0, 1), r=np.full((S, S), 0.5, np.float32))
    l.e[:] = 0.55
    return l


ADS = [
    ('मेवाड़ सीमेंट', 'पीढ़ियों का भरोसा', '#c8a21c', '#7c1512'), ('पिछोला चाय', 'एक कप झील किनारे', '#1f5c3a', '#f4e6b0'),
    ('अरावली पेंट्स', 'रंग जो बोल उठें', '#1c4f8a', '#ffd84a'), ('चेतक मसाले', 'स्वाद में रफ़्तार', '#a51e1e', '#fff0c8'),
    ('लहरिया साड़ी', 'घंटाघर, उदयपुर', '#b3246a', '#ffe9a8'), ('विद्या कोचिंग', 'डॉक्टर बनो इंजीनियर बनो', '#e9dfc6', '#14307a'),
    ('गणगौर घी', 'माँ के हाथ का स्वाद', '#e07b1a', '#4a1206'), ('राणा पाइप्स', 'लीक नहीं, ठीक यही', '#2a7d86', '#ffffff')]


def advert(k):
    """Four hand-painted wall adverts per layer, faded into the plaster underneath."""
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    H = S // 2
    for i in range(4):
        a, b, bg, fg = ADS[k * 4 + i]
        x, y = i % 2 * H, i // 2 * H
        d.rectangle([x, y, x + H, y + H], fill=bg)
        d.rectangle([x + 14, y + 14, x + H - 15, y + H - 15], outline=fg, width=7)
        f, bb = fit(a, HI, H * 0.8, H * 0.32)
        # Pale letters get a drop shadow, the way sign painters letter a wall. Dark ones would blur into it.
        for o, c in ((7, '#1a1410'), (0, fg)) if rgb(fg).mean() > 0.5 else ((0, fg),):
            d.text((x + H / 2 - (bb[0] + bb[2]) / 2 + o, y + H * 0.40 - (bb[1] + bb[3]) / 2 + o), a, font=f, fill=c)
        f, bb = fit(b, HB, H * 0.74, H * 0.13)
        d.rectangle([x + H * 0.1, y + H * 0.68, x + H * 0.9, y + H * 0.86], fill=fg)
        d.text((x + H / 2 - (bb[0] + bb[2]) / 2, y + H * 0.77 - (bb[1] + bb[3]) / 2), b, font=f, fill=bg)
    a = np.asarray(im).astype(np.float32) / 255
    wall = plaster(70 + k, 0.6)
    # Sun has bleached the paint a little, and a few small chips are missing. The lettering stays readable.
    chips = np.clip((fbm(720 + k, 44) * 0.75 + fbm(725 + k, 9) * 0.25 - 0.72) * 24, 0, 0.7)
    worn = np.clip(chips + 0.07, 0, 0.85)[..., None]
    return Layer(a * (0.86 + 0.2 * fbm(730 + k, 4)[..., None]) * (1 - worn) + wall.c * worn, h=wall.h, n=wall.n)


# ------------------------------------------------------------------ side walls: 6 m wide by two floors, so the damage repeats rarely
def fallen(l, m, brick):
    """Plaster that has dropped off and shows the brick behind it."""
    lip = np.clip(blur(m, 5) - m, 0, 1)
    l.put(m, brick, h=-0.012, r=0.95)
    l.c *= 1 - 0.22 * lip[..., None]


def vent(l, x, y, w=0.05, h=0.045):
    """A small bathroom ventilator with glass slats."""
    stone(l, rects(l, (x - 0.008, y - 0.008, x + w + 0.008, y + h + 0.008)), '#cfc8ba', h=0.02)
    l.put(rects(l, (x, y, x + w, y + h)), '#1d2224', h=-0.06, r=0.4, e=0.35)
    metal(l, rects(l, *[(x, y + h * i / 4 - 0.002, x + w, y + h * i / 4 + 0.002) for i in range(1, 4)]), '#9fb0b4', h=-0.02, e=0.0)
    stone(l, rects(l, (x - 0.02, y - 0.022, x + w + 0.02, y - 0.012)), '#cfc8ba', h=0.12)


def pipe(l, x, y0=0.0, y1=1.0, w=0.007, tint='#a9a294'):
    x_ = np.arange(S)[None, :] / S
    y_ = np.arange(S)[:, None] / S
    k = np.sqrt(np.clip(1 - ((x_ - x) / w) ** 2, 0, 1)) * ((y_ >= y0) & (y_ < y1))
    metal(l, (k > 0).astype(np.float32), tint, h=0.03, e=0.0)
    l.h += (k * 0.05).astype(np.float32)


def old_side(seed):
    """The flank of an old house: patched limewash, brick where it fell, ventilators, and drainpipes."""
    l = plaster(seed, 1.0, '#eee7d8')
    brick = tex('red_brick', scale=2) * 0.55 + rgb('#d8c0a0') * 0.5
    fallen(l, np.clip((fbm(seed + 61, 3) * 0.72 + fbm(seed + 62, 18) * 0.28 - 0.655) * 34, 0, 1), brick)
    # Cement repairs in a cooler grey.
    fix = np.clip((fbm(seed + 71, 2) - 0.64) * 30, 0, 1)
    l.put(fix * 0.55, tone(tex('concrete_wall_008', scale=2), '#b9b3a6'))
    for x, y, shut in ((0.24, 0.13, 1), (0.71, 0.615, 0)):
        stone(l, rects(l, (x - 0.012, y - 0.014, x + 0.142, y + 0.212)), '#ddd2ba', h=0.03)
        room(l, rects(l, (x, y, x + 0.13, y + 0.20)), seed + int(x * 10), 0.9)
        if shut:
            louvre(l, x, y, x + 0.063, y + 0.20, '#4d7a80')
            louvre(l, x + 0.067, y, x + 0.13, y + 0.20, '#4d7a80')
            l.e *= 1 - rects(l, (x, y, x + 0.13, y + 0.20))
        else:
            metal(l, rects(l, *[(x + 0.13 * i / 7 - 0.0016, y, x + 0.13 * i / 7 + 0.0016, y + 0.2) for i in range(1, 7)]), '#3a3a38', h=0.01, e=0.0)
        stone(l, rects(l, (x - 0.03, y - 0.03, x + 0.16, y - 0.018)), '#d5cab4', h=0.16)
        stone(l, rects(l, (x - 0.02, y + 0.212, x + 0.15, y + 0.222)), '#d5cab4', h=0.08)
    vent(l, 0.56, 0.12)
    vent(l, 0.12, 0.60)
    pipe(l, 0.925)
    pipe(l, 0.60, 0.17, 1.0, 0.005, '#8f5a3c')
    stone(l, rects(l, (0, 0.492, 1, 0.505)), '#d9ceb6', h=0.05)
    return weather(l, 1.0)


def stained(seed):
    """Old lime plaster on palace walls. It holds only fine grain, because the mesher paints the large stains and rain runs."""
    l = plaster(seed, 0.6, '#efe6d2')
    hair = (noise((60, 6), seed) * 0.5 + noise((34, 9), seed + 1) * 0.5 - 0.5)[..., None]
    l.c = l.c * (1 - 0.07 * hair)
    # Any large blotch would repeat across the wall, so the sheet is evened out.
    l.c = (l.c / blur(l.c.mean(-1), 26)[..., None].clip(0.05) * l.c.mean()).clip(0, 1)
    return l


def palace_wall(part):
    """A third of the lake wall under Badi Mahal, 23 by 20 m, from a photo: worn plaster, bare stone, and rain runs."""
    c = photo('94131623', (part / 3, 0, (part + 1) / 3, 1))
    # Clears the haze of 350 m of air, then evens out the slow drift of light along the wall.
    c = ((c - np.array([0.10, 0.09, 0.09])) / 0.87).clip(0.02, 1)
    lum = c.mean(-1)
    c = lum[..., None] + (c - lum[..., None]) * 0.8
    stone_ = np.clip((0.56 - blur(lum, 3)) * 5, 0, 1)
    # The photo holds 14 pixels a metre. Real stone and plaster grain fill in what it cannot show.
    rub, lime = tex('rustic_stone_wall', scale=4).mean(-1), tex('painted_plaster_wall', scale=4).mean(-1)
    grain = (rub / blur(rub, 24).clip(0.05)) * stone_ + (lime / blur(lime, 24).clip(0.05)) * (1 - stone_)
    c = c * (0.35 + 0.65 * grain.clip(0.4, 1.5))[..., None]
    return Layer(c.clip(0, 1), h=(lum - 0.6) * 0.06 + (grain - 1) * 0.03 * stone_, r=np.full((S, S), 0.95, np.float32))


def cut_out(key, quad, size=(S, S)):
    """The part of a photo between four corners in pixels, clockwise from the top left, pulled straight."""
    im = Image.open(PHOTOS / f'{key}.jpg').convert('RGB')
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = quad
    im = im.transform(size, Image.QUAD, (ax, ay, dx, dy, cx, cy, bx, by), Image.BICUBIC)
    return np.asarray(im).astype(np.float32) / 255


def palace_front(c, fine=0.35):
    """A palace front from a photo of it, with the haze taken out and the grain of plaster put back."""
    c = ((c - np.array([0.10, 0.09, 0.09])) / 0.87).clip(0.02, 1)
    lum = c.mean(-1)
    c = lum[..., None] + (c - lum[..., None]) * 0.85
    lime = tex('painted_plaster_wall', scale=4).mean(-1)
    c = c * (1 - fine + fine * (lime / blur(lime, 24).clip(0.05)).clip(0.4, 1.5))[..., None]
    return Layer(c.clip(0, 1), r=np.full((S, S), 0.95, np.float32))


def wall_top(part):
    """Half of the balconies and small windows that crown the lake wall, 35 by 11 m."""
    x = 499 + part * 491
    return palace_front(cut_out('94131623-upper', [(x, 20), (x + 491, 20), (x + 491, 174), (x, 174)]))


def queens(part):
    """Half of the queens' palace, 42 by 26.7 m. Evening light in the photo is turned back to daylight."""
    at = lambda t: (13.3 + 1063.4 * t, 42 + 40 * t, 380 + 10 * t)
    (x0, a0, b0), (x1, a1, b1) = at(part / 2), at((part + 1) / 2)
    c = cut_out('87780276', [(x0, a0), (x1, a1), (x1, b1), (x0, b0)])
    return palace_front((c * np.array([0.89, 1.0, 1.22])).clip(0, 1))


def ranges():
    """Two ranges beside the lake wall: small square windows on four floors above, the cream service wing below."""
    c = np.zeros((S, S, 3), np.float32)
    c[:S // 2] = cut_out('94131623-upper', [(1711, 92), (2105, 92), (2105, 275), (1711, 275)], (S, S // 2))
    c[S // 2:] = cut_out('94131623-upper', [(13, 170), (497, 170), (497, 293), (13, 293)], (S, S // 2))
    return palace_front(c)


def pool():
    """Still water in a tank or fountain: pale so that a tint can colour it, and smooth enough to mirror the sky."""
    f = sum(noise((c, c), 900 + c) for c in (5, 9, 17)) / 3
    l = Layer(np.ones((S, S, 3)) * rgb('#e4eeec') * (0.8 + 0.4 * f[..., None]), h=(f - 0.5) * 0.09, r=np.full((S, S), 0.1, np.float32))
    return l


def md_side(seed):
    """The unplastered flank of a newer building: brick between concrete beams and columns."""
    b = tex('red_brick', scale=2)
    l = Layer((b * 0.62 + 0.26) * (0.85 + 0.3 * fbm(seed, 3)[..., None]), n=np.tile(load('red_brick', 'n')[::2, ::2], (2, 2, 1)))
    l.h -= 0.02
    smear = np.clip((fbm(seed + 5, 4) - 0.56) * 8, 0, 0.75)
    l.put(smear, tone(tex('concrete_wall_008', scale=2), '#b9b2a4'))
    con = tone(tex('concrete_wall_008', scale=2), '#aaa396')
    l.put(rects(l, (0, 0, 1, 0.05), (0, 0.5, 1, 0.55), (0, 0, 0.045, 1), (0.955, 0, 1, 1), (0.48, 0, 0.525, 1)), con, h=0.02, r=0.9)
    vent(l, 0.20, 0.14)
    vent(l, 0.70, 0.64)
    vent(l, 0.28, 0.64)
    pipe(l, 0.60, tint='#c9c5ba')
    pipe(l, 0.63, 0.2, 1.0, 0.005, '#7d5a45')
    return weather(l, 0.45)


def sh_glass(seed, pal=('#c9402e', '#e3a335', '#2f6f9c', '#d8d0c0', '#44855a', '#8c3f74', '#23303e', '#e07f8f')):
    """A modern showroom: glass front, bright ceiling, stocked shelves, and a glass door."""
    R = np.random.default_rng(seed)
    l = plaster(seed, 0.2)
    y, x = np.mgrid[0:S, 0:S] / S
    m = rects(l, (0.03, 0.10, 0.97, 0.985))
    l.put(m, rgb('#d9d2c4') * (0.75 + 0.35 * np.clip(1 - y, 0, 1))[..., None], h=-0.38, r=0.6, e=0.9)
    l.put(rects(l, (0.03, 0.10, 0.97, 0.20)), '#f3efe4', h=-0.3, e=1.0)
    l.put(rects(l, *[(0.10 + i * 0.2, 0.135, 0.20 + i * 0.2, 0.155) for i in range(5)]), '#ffffff', e=1.0)
    for row in range(4):
        y1 = 0.42 + row * 0.13
        for i in range(26):
            a = 0.05 + i * 0.035
            t = R.uniform(0.045, 0.095)
            l.put(rects(l, (a, y1 - t, a + 0.029, y1)), rgb(pal[R.integers(8)]) * R.uniform(0.7, 1.1), h=-0.34)
        l.put(rects(l, (0.03, y1, 0.97, y1 + 0.012)), '#8a6b48', h=-0.31)
    l.put(rects(l, (0.06, 0.80, 0.50, 0.985)), '#7a5a3c', h=-0.24)
    l.put(rects(l, (0.06, 0.785, 0.50, 0.80)), '#e8e2d4', h=-0.2)
    glare = np.clip(np.sin((x * 1.3 + y * 0.6) * 9) * 2 - 1.2, 0, 1) * m
    l.c = l.c * (1 - 0.16 * m[..., None]) + rgb('#b9cdd4') * (0.10 * m + 0.10 * glare)[..., None]
    l.r = l.r * (1 - m) + 0.12 * m
    metal(l, rects(l, (0.02, 0.085, 0.98, 0.105), (0.02, 0.97, 0.98, 0.995), (0.02, 0.09, 0.036, 0.99), (0.964, 0.09, 0.98, 0.99), (0.57, 0.1, 0.582, 0.98), (0.875, 0.1, 0.887, 0.98), (0.57, 0.27, 0.887, 0.282)), '#c9ccce', h=0.02, e=0.0)
    metal(l, rects(l, (0.60, 0.55, 0.608, 0.74)), '#e8e8e8', h=0.06, e=0.0)
    return weather(l, 0.2)


def sh_garage(seed):
    """A workshop with its shutter up: stacked tyres, tools on a board, oil cans, and a stained floor."""
    R = np.random.default_rng(seed)
    l = plaster(seed, 0.8)
    m = rects(l, (0.05, 0.12, 0.95, 0.99))
    y, x = np.mgrid[0:S, 0:S] / S
    l.put(m, tone(tex('concrete_wall_008', scale=2), '#6d655a') * (0.42 + 0.35 * np.clip(1 - np.abs(y - 0.45) * 2, 0, 1))[..., None], h=-0.42, r=0.8, e=0.35)
    metal(l, rects(l, (0.04, 0.10, 0.96, 0.17)), '#5d7687', h=0.03, e=0.0)
    l.put(rects(l, (0.50, 0.26, 0.90, 0.54)), '#8c6d45', h=-0.36, e=0.4)
    for _ in range(26):
        a, b = R.uniform(0.52, 0.87), R.uniform(0.28, 0.48)
        l.put(rects(l, (a, b, a + R.uniform(0.006, 0.02), b + R.uniform(0.02, 0.07))), rgb(['#c8ccd0', '#b8412c', '#23303e', '#d6a72e'][R.integers(4)]), h=-0.33, e=0.4)
    for px in (0.08, 0.255):
        for k in range(7):
            b = 0.985 - k * 0.085
            l.put(rects(l, (px, b - 0.08, px + 0.165, b)), '#1d1d1f', h=-0.18, r=0.8, e=0.25)
            l.put(rects(l, (px + 0.008, b - 0.056, px + 0.157, b - 0.024)), rgb('#34353a') * R.uniform(0.8, 1.3), h=-0.15, e=0.25)
    l.put(rects(l, (0.48, 0.74, 0.92, 0.765)), '#7a5a3c', h=-0.14, e=0.3)
    l.put(rects(l, (0.50, 0.765, 0.53, 0.985), (0.87, 0.765, 0.90, 0.985)), '#4a3626', h=-0.18, e=0.2)
    for i in range(7):
        a = 0.50 + i * 0.057
        t = R.uniform(0.05, 0.12)
        l.put(rects(l, (a, 0.74 - t, a + 0.045, 0.74)), rgb(['#d8281e', '#e8b423', '#2c6fb0', '#e8e6de', '#2e8a4c'][R.integers(5)]), h=-0.12, e=0.4)
    l.put(rects(l, (0.56, 0.82, 0.70, 0.985), (0.72, 0.84, 0.84, 0.985)), '#b4261c', h=-0.2, e=0.25)
    return weather(l, 0.7)


def md_stone(seed):
    """The front of a newer house: slabs of pale stone, a wide steel window, and a dark granite band."""
    l = plaster(seed, 0.12)
    l.put(rects(l, (0, 0, 1, 1)), tone(tex('concrete_wall_008', scale=1), '#d9c9ac'), h=0.0, r=0.5)
    for i in range(8):
        off = 0.25 if i % 2 else 0.0
        l.put(rects(l, (0, i / 8, 1, i / 8 + 0.005), *[((off + j * 0.5) % 1, i / 8, (off + j * 0.5) % 1 + 0.006, (i + 1) / 8) for j in range(2)]), '#94866e', h=-0.012)
    l.put(rects(l, (0, 0.0, 1, 0.045)), '#3b3433', h=0.05, r=0.25)
    opening(l, 0.12, 0.27, 0.88, 0.72, seed)
    metal(l, rects(l, (0.12, 0.27, 0.88, 0.285), (0.12, 0.705, 0.88, 0.72), *[(x, 0.27, x + 0.014, 0.72) for x in (0.12, 0.366, 0.612, 0.866)]), '#3c4147', h=-0.05, e=0.0)
    l.put(rects(l, (0.08, 0.72, 0.92, 0.745)), '#2d292a', h=0.08, r=0.25)
    chhajja(l, 0.06, 0.94, 0.20)
    return weather(l, 0.25)


# ------------------------------------------------------------------ sheets of small prints. Each cell is cut out by its uv range
def sheet(im, seed, glow=0.0, worn=0.25, rough=0.7):
    a = np.asarray(im.convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    l = Layer(a * (1 - worn + 2 * worn * fbm(seed, 5)[..., None]).clip(0, 1.15), r=np.full((S, S), rough, np.float32))
    l.e[:] = glow
    return l


def words(d, text, box, fill, bold=True):
    """Centres text in a box given in pixels."""
    x0, y0, x1, y1 = box
    f, b = fit(text, (HI if bold else HB) if is_hi(text) else EN, x1 - x0, y1 - y0)
    d.text(((x0 + x1) / 2 - (b[0] + b[2]) / 2, (y0 + y1) / 2 - (b[1] + b[3]) / 2), text, font=f, fill=fill)


POSTERS = [
    ('कठपुतली शो', 'रोज़ शाम 7 बजे', '#c2182b', '#ffe08a'), ('ग्रैंड सर्कस', 'गाँधी ग्राउंड', '#f4b400', '#a3123c'),
    ('मेवाड़ का शेर', 'सिनेमाघर में', '#1d2a4d', '#ff7a2e'), ('TO LET', '2 कमरे किराये पर', '#f7f4ea', '#1a1a1a'),
    ('योग शिविर', 'सुबह 6 बजे', '#e8f0d8', '#1c6b3c'), ('हरियाली मेला', 'सहेलियों की बाड़ी', '#1f7a3f', '#fff0b0'),
    ('Spoken English', '30 दिन में', '#1b4fa0', '#ffffff'), ('दंगल', 'इनाम 51,000', '#ea6a1c', '#2a0d08')]


def posters():
    """Eight paper bills, four across and two down, with torn layers and paste marks."""
    W, H = 384, 512
    im = Image.new('RGB', (W * 4, H * 2))
    d = ImageDraw.Draw(im)
    for i, (a, b, bg, fg) in enumerate(POSTERS):
        x, y = i % 4 * W, i // 4 * H
        d.rectangle([x, y, x + W, y + H], fill=bg)
        d.rectangle([x + 10, y + 10, x + W - 11, y + H - 11], outline=fg, width=5)
        words(d, a, (x + 30, y + 26, x + W - 30, y + 130), fg)
        cx, cy = x + W / 2, y + 270
        if i in (0, 1, 7):
            for k in range(16):
                t = k * math.pi / 8
                d.polygon([(cx, cy), (cx + 130 * math.cos(t), cy + 120 * math.sin(t)), (cx + 130 * math.cos(t + 0.2), cy + 120 * math.sin(t + 0.2))], fill=fg)
            d.ellipse([cx - 62, cy - 62, cx + 62, cy + 62], fill=bg, outline=fg, width=6)
            d.polygon([(cx - 34, cy + 40), (cx, cy - 46), (cx + 34, cy + 40)], fill=fg)
        elif i == 2:
            d.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill='#e2571e')
            d.ellipse([cx - 44, cy - 70, cx + 44, cy + 26], fill='#0d1224')
            d.polygon([(cx - 110, cy + 122), (cx - 50, cy + 14), (cx + 50, cy + 14), (cx + 110, cy + 122)], fill='#0d1224')
            d.polygon([(cx - 66, cy - 40), (cx, cy - 104), (cx + 66, cy - 40)], fill='#c2182b')
        elif i == 5:
            for k in range(5):
                t = -math.pi / 2 + k * math.pi * 2 / 5
                d.ellipse([cx + 62 * math.cos(t) - 48, cy + 62 * math.sin(t) - 48, cx + 62 * math.cos(t) + 48, cy + 62 * math.sin(t) + 48], fill='#f3b52c')
            d.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill='#c2182b')
        elif i == 4:
            d.ellipse([cx - 26, cy - 110, cx + 26, cy - 58], fill=fg)
            d.polygon([(cx - 34, cy - 50), (cx + 34, cy - 50), (cx + 26, cy + 40), (cx - 26, cy + 40)], fill=fg)
            d.ellipse([cx - 110, cy + 26, cx + 110, cy + 90], fill=fg)
        else:
            for k in range(6):
                d.rectangle([x + 50, y + 170 + k * 32, x + W - 50 - (k * 37) % 90, y + 184 + k * 32], fill=fg)
        d.rectangle([x + 22, y + 414, x + W - 23, y + 488], fill=fg)
        words(d, b, (x + 34, y + 422, x + W - 34, y + 480), bg, False)
    l = sheet(im, 840, worn=0.2, rough=0.9)
    torn = np.clip((fbm(845, 13) * 0.7 + fbm(846, 40) * 0.3 - 0.63) * 22, 0, 1)
    l.put(torn, '#d9d0bc')
    return l


def goods():
    """Sixteen close-ups of what bazaar shops put out, four across and four down."""
    R = np.random.default_rng(850)
    C = 384
    im = Image.new('RGB', (C * 4, C * 4))
    d = ImageDraw.Draw(im)

    def tint(h, k):
        return tuple(int(min(255, max(0, v * 255 * k))) for v in rgb(h))

    def heap(i, colours, r, back, shine=True):
        """A pile of round things, seen from above."""
        x, y = i % 4 * C, i // 4 * C
        t = Image.new('RGB', (C, C), back)
        g = ImageDraw.Draw(t)
        step = r * 1.55
        for row in range(int(C / step) + 2):
            for col in range(int(C / step) + 2):
                cx, cy = (col + (row % 2) / 2) * step + R.uniform(-3, 3), row * step * 0.9 + R.uniform(-3, 3)
                c, k = colours[R.integers(len(colours))], R.uniform(0.75, 1.05)
                g.ellipse([cx - r, cy - r, cx + r, cy + r], fill=tint(c, k * 0.5))
                g.ellipse([cx - r * 0.92, cy - r * 0.97, cx + r * 0.88, cy + r * 0.8], fill=tint(c, k))
                if shine:
                    g.ellipse([cx - r * 0.45, cy - r * 0.6, cx - r * 0.05, cy - r * 0.25], fill=tint(c, k * 1.5))
        im.paste(t, (x, y))

    heap(0, ['#c8321f', '#d8492a', '#b5281c'], 30, '#3a120c')
    heap(1, ['#ee8a1a', '#f29b2a'], 32, '#5a2a08')
    heap(2, ['#5f8f33', '#78a83f', '#47752a', '#8fb553'], 22, '#1f2f12', False)
    heap(3, ['#f08a10', '#f6b01e', '#e8700c'], 17, '#7a3a08', False)
    # Folded cloth, packets, cartons, and brass.
    x0, y0 = 0, C
    pal = ['#c21e4a', '#e8a21e', '#1f7f8c', '#6b2f8a', '#e2571e', '#2f8a4a', '#f0e2c0', '#d1366b', '#2a4fa0']
    y = 0
    while y < C:
        h = int(R.uniform(16, 34))
        c = pal[R.integers(9)]
        d.rectangle([x0, y0 + y, x0 + C, y0 + min(C, y + h)], fill=tint(c, R.uniform(0.8, 1.05)))
        d.rectangle([x0, y0 + min(C, y + h - 4), x0 + C, y0 + min(C, y + h)], fill=tint(c, 0.35))
        if R.random() < 0.5:
            d.rectangle([x0, y0 + y + h // 2 - 2, x0 + C, y0 + min(C, y + h // 2 + 1)], fill='#e8c568')
        y += h
    x0 = C
    for i in range(6):
        for j in range(5):
            c = ['#e23b2a', '#f2c21e', '#2a8a3f', '#2a5fb8', '#e8721e', '#8c2f8a', '#f0f0ea'][R.integers(7)]
            a, b = x0 + i * 64, y0 + j * 77
            k = pal[R.integers(9)]
            d.rectangle([a, b, a + 64, b + 77], fill='#2a2826')
            d.rectangle([a + 3, b + 2, a + 61, b + 75], fill=c)
            d.polygon([(a + 3, b + 50), (a + 61, b + 34), (a + 61, b + 75), (a + 3, b + 75)], fill=k)
            d.rectangle([a + 12, b + 18, a + 52, b + 30], fill='#fff3cc')
            d.ellipse([a + 30, b + 46, a + 54, b + 66], fill='#e8b04a')
            d.polygon([(a + 8, b + 4), (a + 16, b + 4), (a + 10, b + 73), (a + 5, b + 73)], fill=tint(c, 1.35))
            for q in (2, 70):
                d.rectangle([a + 3, b + q, a + 61, b + q + 5], fill='#d6d6ce')
    x0 = C * 2
    for j in range(5):
        a = 0
        while a < C:
            w = int(R.uniform(50, 110))
            c = ['#b98a54', '#caa06a', '#a5773f', '#d9d2c2', '#7e9ab5', '#c9543c'][R.integers(6)]
            d.rectangle([x0 + a, y0 + j * 77, x0 + min(C, a + w), y0 + (j + 1) * 77], fill=tint(c, R.uniform(0.8, 1.05)), outline='#3a2a18', width=3)
            d.rectangle([x0 + min(C, a + w * 0.25), y0 + j * 77 + 26, x0 + min(C, a + w * 0.75), y0 + j * 77 + 48], fill='#f1e6cc')
            a += w
    heap(7, ['#c9922e', '#b87a28', '#d8a94a', '#a8662c'], 38, '#2a180a')
    # Hanging cloths: bandhani, lahariya, patchwork, and jute.
    y0 = C * 2
    d.rectangle([0, y0, C, y0 + C], fill='#b0162c')
    for i in range(12):
        for j in range(12):
            a, b = 16 + i * 32 + (j % 2) * 16, y0 + 16 + j * 32
            if a < C - 6:
                d.ellipse([a - 5, b - 5, a + 5, b + 5], outline='#ffe9b8', width=2)
    d.rectangle([0, y0, C, y0 + 34], fill='#d9a02c')
    d.rectangle([0, y0 + C - 46, C, y0 + C], fill='#d9a02c')
    for i in range(12):
        d.polygon([(i * 32, y0 + C - 6), (i * 32 + 16, y0 + C - 40), (i * 32 + 32, y0 + C - 6)], fill='#7c0f22')
    bands = ['#e8442a', '#f6b92c', '#f3efe0', '#1f9a8a', '#d1366b', '#2a5fb8']
    t = Image.new('RGB', (C, C))
    g = ImageDraw.Draw(t)
    for i in range(-30, 40):
        g.polygon([(i * 22, 0), (i * 22 + 22, 0), (i * 22 + 22 + C // 2, C // 2), (i * 22 + 22, C), (i * 22, C), (i * 22 + C // 2, C // 2)], fill=bands[i % 6])
    im.paste(t, (C, y0))
    for i in range(6):
        for j in range(6):
            a, b = C * 2 + i * 64, y0 + j * 64
            c = pal[R.integers(9)]
            d.rectangle([a, b, a + 64, b + 64], fill=c, outline='#2a1a12', width=3)
            d.polygon([(a + 32, b + 8), (a + 56, b + 32), (a + 32, b + 56), (a + 8, b + 32)], fill=pal[R.integers(9)])
            d.ellipse([a + 25, b + 25, a + 39, b + 39], fill='#e9eef0')
    for i in range(48):
        for j in range(48):
            a, b = C * 3 + i * 8, y0 + j * 8
            d.rectangle([a, b, a + 8, b + 8], fill=tint('#b0915c', (0.92 if (i + j) % 2 else 0.7) * R.uniform(0.9, 1.1)))
    # Magazines, clay pots, rope webbing, and ground spice.
    y0 = C * 3
    for i in range(4):
        for j in range(3):
            a, b = i * 96, y0 + j * 128
            c = pal[R.integers(9)]
            d.rectangle([a, b, a + 96, b + 128], fill='#1a1816')
            d.rectangle([a + 4, b + 4, a + 92, b + 124], fill=c)
            d.rectangle([a + 10, b + 10, a + 86, b + 32], fill='#fff6d8')
            d.ellipse([a + 26, b + 42, a + 70, b + 86], fill='#c98a5c')
            d.polygon([(a + 14, b + 124), (a + 48, b + 76), (a + 82, b + 124)], fill=pal[R.integers(9)])
    heap(13, ['#b4552c', '#a5482a', '#c4683a'], 44, '#2a120a', False)
    d.rectangle([C * 2, y0, C * 3, y0 + C], fill='#3a2c1c')
    for i in range(-24, 24):
        for w, c in ((9, '#6e5836'), (5, '#d8c79c')):
            d.line([(C * 2 + max(0, i * 16), y0 + max(0, -i * 16)), (C * 2 + min(C, i * 16 + C), y0 + min(C, C - i * 16))], fill=c, width=w)
    for i in range(48):
        d.line([(C * 2 + max(0, i * 16 - C), y0 + min(C, i * 16)), (C * 2 + min(C, i * 16), y0 + max(0, i * 16 - C))], fill='#c4b186', width=5)
    for i, c in enumerate(('#c2321a', '#d99a1c', '#8a5a2c', '#6f7a34')):
        a, b = C * 3 + i % 2 * C // 2, y0 + i // 2 * C // 2
        d.rectangle([a, b, a + C // 2, b + C // 2], fill='#4a4038')
        for q in range(9):
            r = 90 - q * 9
            d.ellipse([a + 96 - r, b + 96 - r - q * 2, a + 96 + r, b + 96 + r - q * 2], fill=tint(c, 0.6 + q * 0.07))
    return sheet(im, 855, worn=0.12, rough=0.75)


BAND = ['kerb', 'zebra', 'red', 'garland', 'bulb', 'lights', 'lahariya', 'zari']


def bands():
    """Eight strips that repeat along u: painted kerbs, garlands, lit bulbs, and cloth borders."""
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    R = np.random.default_rng(860)
    H = S // 8
    for k, (a, b) in enumerate((('#e8b21c', '#1c1b1a'), ('#eeeae0', '#1c1b1a'), ('#eeeae0', '#b8261c'))):
        d.rectangle([0, k * H, S // 2, k * H + H], fill=a)
        d.rectangle([S // 2, k * H, S, k * H + H], fill=b)
    y = 3 * H
    d.rectangle([0, y, S, y + H], fill='#7a3a08')
    for i in range(420):
        x, q = R.integers(0, S), y + R.integers(0, H)
        c = ['#f28a12', '#f6ad1c', '#ea7010', '#f28a12', '#f9c43a'][R.integers(5)]
        for o in (-S, 0, S):
            d.ellipse([x + o - 17, q - 17, x + o + 17, q + 17], fill=c, outline='#a84c08', width=2)
    d.rectangle([0, 4 * H, S, 5 * H], fill='#ffc46a')
    for i, c in enumerate(('#ff3b2a', '#ffb52a', '#3bff6a', '#3a7dff', '#ff4fc0', '#ffd24a', '#2ae0ff', '#ff6a2a')):
        d.rectangle([i * S // 8, 5 * H, (i + 1) * S // 8, 6 * H], fill=c)
    for i in range(-4, 36):
        d.polygon([(i * 32, 6 * H), (i * 32 + 32, 6 * H), (i * 32 + 32 + H, 7 * H), (i * 32 + H, 7 * H)], fill=['#e8442a', '#f6b92c', '#f3efe0', '#1f9a8a'][i % 4])
    d.rectangle([0, 7 * H, S, S], fill='#a3142c')
    for i in range(16):
        x = i * 64
        d.polygon([(x + 4, S - 8), (x + 32, 7 * H + 40), (x + 60, S - 8)], fill='#e8b84a')
        d.ellipse([x + 22, 7 * H + 12, x + 42, 7 * H + 32], fill='#e8b84a')
    for q in (7 * H, 7 * H + 2, S - 5):
        d.rectangle([0, q, S, q + 4], fill='#f2cf6a')
    # The edges of a strip bleed into its neighbours in small mipmaps, so painting stops at sheet().
    l = sheet(im, 861, worn=0.14, rough=0.7)
    l.e[4 * H:6 * H] = 1.0
    chip = np.clip((fbm(866, 26) - 0.64) * 9, 0, 0.6)
    chip[3 * H:] = 0
    l.put(chip, tone(tex('concrete_wall_008', scale=2), '#a39c90'))
    return l


BOARDS = [
    ('सिटी पैलेस', 'City Palace'), ('फतेह सागर', 'Fateh Sagar'), ('रेलवे स्टेशन', 'Railway Station'), ('बस स्टैंड', 'Bus Stand'),
    ('सुखाड़िया सर्कल', 'Sukhadia Circle'), ('हवाई अड्डा', 'Airport'), ('सज्जनगढ़', 'Sajjangarh'), ('हिरण मगरी', 'Hiran Magri'),
    ('अहमदाबाद', 'Ahmedabad'), ('चित्तौड़गढ़', 'Chittaurgarh'), ('नाथद्वारा', 'Nathdwara'), ('चेतक सर्कल', 'Chetak Circle')]


def boards():
    """Road signs in two columns of eight. The last four cells hold arrows, a bus stop, pump lettering, and milestones."""
    W, H = 768, 192
    im = Image.new('RGB', (W * 2, H * 8), '#0b5a3a')
    d = ImageDraw.Draw(im)
    for i, (a, b) in enumerate(BOARDS):
        x, y = i % 2 * W, i // 2 * H
        words(d, a, (x + 24, y + 20, x + W - 24, y + 96), '#f4f4ee')
        words(d, b, (x + 24, y + 108, x + W - 24, y + 168), '#f4f4ee')
    y = 6 * H
    for i, t in enumerate((math.pi, -math.pi / 2, 0)):
        cx, cy = (i + 0.5) * H, y + H / 2
        c, s = math.cos(t), math.sin(t)
        at = lambda u, v: (cx + c * u - s * v, cy + s * u + c * v)
        d.polygon([at(66, 0), at(8, -50), at(8, -18), at(-62, -18), at(-62, 18), at(8, 18), at(8, 50)], fill='#f4f4ee')
    d.rectangle([W, y, W * 2, y + H], fill='#1b4f9c')
    words(d, 'बस स्टॉप', (W + 24, y + 16, W * 2 - 24, y + 104), '#ffffff')
    words(d, 'BUS STOP', (W + 24, y + 112, W * 2 - 24, y + 172), '#ffe14d')
    y = 7 * H
    d.rectangle([0, y, W, y + H], fill='#f4f1e8')
    d.rectangle([0, y + H - 48, W, y + H], fill='#d8432a')
    d.rectangle([0, y, W, y + 14], fill='#f2a51c')
    words(d, 'मेवाड़ फ्यूल्स', (24, y + 26, W // 2, y + H - 60), '#c22a1c')
    words(d, 'MEWAR FUELS', (W // 2 + 12, y + 34, W - 24, y + H - 66), '#14307a')
    for i, (a, n) in enumerate((('उदयपुर', '5'), ('उदयपुर', '12'), ('नाथद्वारा', '46'), ('अहमदाबाद', '252'))):
        x = W + i * W // 4
        d.rectangle([x, y, x + W // 4, y + H], fill='#f1eee4')
        d.rectangle([x, y, x + W // 4, y + 50], fill='#eab11c')
        words(d, a, (x + 12, y + 64, x + W // 4 - 12, y + 108), '#1a1a1a')
        words(d, n, (x + 30, y + 118, x + W // 4 - 30, y + 180), '#1a1a1a')
    # Headlights light the paint, so boards glow a little at night.
    return sheet(im, 870, glow=0.22, worn=0.1, rough=0.45)


def hoarding():
    """Four big printed adverts for made-up brands, two across and two down."""
    W, H = 1024, 768
    im = Image.new('RGB', (W * 2, H * 2))
    d = ImageDraw.Draw(im)

    def ramp(x, y, a, b):
        t = np.linspace(0, 1, H)[:, None, None]
        im.paste(Image.fromarray(((rgb(a) * (1 - t) + rgb(b) * t) * np.ones((H, W, 1)) * 255).astype(np.uint8)), (x, y))

    ramp(0, 0, '#5fb3e0', '#fbe7b8')
    for i, (x, w, h) in enumerate(((70, 150, 380), (240, 170, 480), (430, 140, 330))):
        d.rectangle([x, 700 - h, x + w, 700], fill=('#e8dcc4', '#f6efe0', '#dccbb0')[i])
        for r in range(h // 58):
            for c in range(3):
                d.rectangle([x + 16 + c * (w - 20) // 3, 720 - h + r * 58, x + 6 + (c + 1) * (w - 20) // 3, 752 - h + r * 58], fill='#4f7f98')
    d.rectangle([0, 690, W, H], fill='#3f8a3c')
    words(d, 'अरावली टॉवर्स', (560, 90, 1000, 230), '#7a1526')
    words(d, '2 & 3 BHK', (600, 260, 960, 350), '#14307a')
    words(d, 'हिरण मगरी, सेक्टर 11', (560, 390, 1000, 460), '#1a1a1a', False)
    words(d, 'बुकिंग चालू', (610, 520, 950, 640), '#c22a1c')
    ramp(W, 0, '#2a1208', '#8a3a12')
    cx, cy = W + 270, 430
    d.polygon([(cx - 150, cy - 110), (cx + 150, cy - 110), (cx + 100, cy + 200), (cx - 100, cy + 200)], fill='#b5613a')
    d.ellipse([cx - 150, cy - 150, cx + 150, cy - 70], fill='#8f4526')
    d.ellipse([cx - 128, cy - 140, cx + 128, cy - 82], fill='#c98f56')
    for k in range(3):
        d.arc([cx - 90 + k * 60, cy - 330, cx - 30 + k * 60, cy - 180], 90, 270, fill='#e8d8c0', width=8)
    words(d, 'पिछोला चाय', (W + 480, 130, W * 2 - 40, 320), '#ffd98a')
    words(d, 'एक कप, झील किनारे', (W + 490, 370, W * 2 - 50, 470), '#fff4e0', False)
    words(d, 'PICHOLA TEA', (W + 540, 540, W * 2 - 100, 630), '#f2a51c')
    ramp(0, H, '#5a0f2a', '#a8203e')
    cx, cy = 280, H + 300
    for k in range(23):
        t = math.pi * (0.04 + 0.92 * k / 22)
        for q, r in ((190, 17), (150, 12)):
            x, y = cx + q * math.cos(t), cy + q * math.sin(t) * 1.15
            d.ellipse([x - r, y - r, x + r, y + r], fill='#f2c650', outline='#a8741c', width=3)
    d.ellipse([cx - 42, cy + 200, cx + 42, cy + 290], fill='#2f9a5a', outline='#f2c650', width=10)
    words(d, 'गणगौर ज्वैलर्स', (500, H + 120, 990, H + 290), '#ffe08a')
    words(d, 'शादी का सोना, भरोसे का सोना', (510, H + 340, 980, H + 430), '#ffffff', False)
    words(d, 'Bapu Bazaar, Udaipur', (540, H + 520, 950, H + 600), '#ffe08a')
    ramp(W, H, '#f6c21c', '#f08a12')
    for k in range(4):
        d.arc([W + 60 + k * 45, H + 200 + k * 45, W + 460 - k * 45, H + 600 - k * 45], 200, 340, fill='#14307a', width=26)
    d.ellipse([W + 230, H + 390, W + 290, H + 450], fill='#14307a')
    words(d, 'मेवाड़ टेलीकॉम', (W + 480, H + 120, W * 2 - 30, H + 280), '#14307a')
    words(d, 'पहाड़ों में भी पूरा नेटवर्क', (W + 490, H + 330, W * 2 - 40, H + 420), '#3a0d08', False)
    words(d, '5G', (W + 640, H + 470, W * 2 - 200, H + 660), '#c22a1c')
    for x in (0, W):
        for y in (0, H):
            d.rectangle([x, y, x + W - 1, y + H - 1], outline='#e8e4da', width=8)
    return sheet(im, 880, glow=0.7, worn=0.1, rough=0.5)


def lattice(seed):
    """A pierced stone screen: rows of eight-sided holes between raised ribs."""
    l = plaster(seed, 0.5, '#e6d6b6')
    n = 10
    for j in range(n):
        for i in range(n):
            cx, cy = (i + 0.5) / n, (j + 0.5) / n
            r = 0.034 if (i + j) % 2 else 0.027
            hole = [(cx + r * math.cos(math.pi * (k + 0.5) / 4) * 1.08, cy + r * math.sin(math.pi * (k + 0.5) / 4) * 1.08) for k in range(8)]
            l.put(shape(l, hole), '#40342a', h=-0.09)
    return weather(l, 0.6)


def carved(seed):
    """Marble temple bands from top to bottom: lotus petals, dancers under small arches, elephants, and a diamond course."""
    l = flat('marble_01', tint='#cfcabd')
    W2 = S * 2

    for y in (0.0, 0.17, 0.20, 0.60, 0.63, 0.86, 0.89):
        l.rect(0, y, 1, y + 0.018, h=0.07)
    # Recessed grounds keep the figures in shadow.
    for a, b in ((0.018, 0.17), (0.218, 0.60), (0.648, 0.86), (0.908, 1.0)):
        l.rect(0, a, 1, b, color=rgb('#a49c8c'), h=-0.05)
    lit = rgb('#d6d0c3')

    def raised(draw, h):
        m = l.mask(draw)
        l.put(m, l.c * 0.35 + lit * 0.65, h=h)
    for i in range(12):
        x = (i + 0.5) / 12 * W2
        raised(lambda d: d.polygon([(x - 78, 0.165 * W2), (x - 60, 0.07 * W2), (x, 0.022 * W2), (x + 60, 0.07 * W2), (x + 78, 0.165 * W2)], fill=255), 0.03)
        raised(lambda d: d.line([(x, 0.05 * W2), (x, 0.16 * W2)], fill=255, width=14), 0.05)
    R = np.random.default_rng(seed)
    for i in range(8):
        x = (i + 0.5) / 8 * W2
        t, b = 0.225 * W2, 0.598 * W2
        raised(lambda d: [d.rectangle([x - 128, t + 60, x - 104, b], fill=255), d.rectangle([x + 104, t + 60, x + 128, b], fill=255), d.arc([x - 128, t, x + 128, t + 220], 180, 360, fill=255, width=30)], 0.03)
        lean = float(R.uniform(-1, 1))
        hip = x - 22 * lean

        def dancer(d):
            d.ellipse([x - 34 + 14 * lean, t + 96, x + 34 + 14 * lean, t + 170], fill=255)
            d.polygon([(x - 52, t + 190), (x + 52, t + 190), (hip + 34, t + 330), (hip - 34, t + 330)], fill=255)
            d.ellipse([hip - 60, t + 300, hip + 60, t + 410], fill=255)
            d.line([(hip - 28, t + 380), (hip - 46 - 30 * lean, t + 540), (hip - 20, b)], fill=255, width=40)
            d.line([(hip + 28, t + 380), (hip + 58 - 24 * lean, t + 520), (hip + 24, b)], fill=255, width=40)
            up = 1 if lean > 0 else -1
            d.line([(x - 48, t + 205), (x - 96, t + 270), (x - 70, t + 270 - 150 * up)], fill=255, width=24)
            d.line([(x + 48, t + 205), (x + 96, t + 270), (x + 66, t + 270 + 110 * up)], fill=255, width=24)
        raised(dancer, 0.06)
    for i in range(5):
        x = (i + 0.5) / 5 * W2
        t = 0.655 * W2

        def elephant(d):
            d.ellipse([x - 130, t + 60, x + 90, t + 270], fill=255)
            d.ellipse([x + 40, t + 30, x + 160, t + 190], fill=255)
            d.line([(x + 145, t + 110), (x + 172, t + 230), (x + 140, t + 360)], fill=255, width=34)
            for q in (-110, -62, 24, 66):
                d.rectangle([x + q, t + 200, x + q + 40, t + 415], fill=255)
            d.rectangle([x - 70, t + 14, x + 20, t + 80], fill=255)
        raised(elephant, 0.05)
    for i in range(10):
        x = (i + 0.5) / 10 * W2
        raised(lambda d: d.polygon([(x - 84, 0.954 * W2), (x, 0.912 * W2), (x + 84, 0.954 * W2), (x, 0.998 * W2)], fill=255), 0.03)
    l.h = blur(l.h, 5)
    return weather(l, 0.9)


def peacock():
    """Mor Chowk's glass mosaic: a peacock with its fan spread, inside a cusped niche with a flowered border."""
    im = Image.new('RGB', (S, S), '#efe6cf')
    d = ImageDraw.Draw(im)
    R = np.random.default_rng(71)
    # Border of flowers on white glass.
    for q, c in ((0, '#1d3f8f'), (12, '#f2e9d2'), (74, '#8a2a1e'), (84, '#e6b84a'), (92, '#e9e1c8')):
        d.rectangle([q, q, S - q, S - q], fill=c)
    for k in range(26):
        t = (k + 0.5) / 26 * S
        for x, y in ((43, t), (S - 43, t), (t, 43), (t, S - 43)):
            c = ['#c0561f', '#1f3f96', '#1d7a43'][k % 3]
            for a in range(6):
                q = a * math.pi / 3
                d.ellipse([x + 13 * math.cos(q) - 8, y + 13 * math.sin(q) - 8, x + 13 * math.cos(q) + 8, y + 13 * math.sin(q) + 8], fill=c)
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill='#f2cf5a')
    for y in range(110, S - 100, 22):
        for x in range(110 + (y // 22 % 2) * 11, S - 100, 22):
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill='#8fae7c')
    cx, cy = S // 2, 600
    for r, n, c, e in ((400, 19, '#5f7a35', '#1d55b0'), (330, 17, '#3f7d3a', '#123f8a'), (262, 15, '#6f8a2e', '#1d6fb8'), (200, 13, '#2f7a3c', '#0f3a7c')):
        for i in range(n):
            t = math.pi * (0.03 + 0.94 * i / (n - 1))
            x, y = cx + r * math.cos(t) * 1.02, cy - r * math.sin(t)
            d.line([(cx, cy), (x, y)], fill='#b99a3c', width=5)
            d.ellipse([x - 40, y - 40, x + 40, y + 40], fill=c, outline='#c9b04a', width=5)
            d.ellipse([x - 20, y - 20, x + 20, y + 20], fill='#d8a43a')
            d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=e)
    d.pieslice([cx - 150, cy - 150, cx + 150, cy + 150], 180, 360, fill='#12813a')
    for k in (-1, 1):
        d.polygon([(cx + k * 40, cy - 20), (cx + k * 250, cy - 70), (cx + k * 300, cy + 30), (cx + k * 120, cy + 90)], fill='#c9652a')
        for i in range(6):
            d.line([(cx + k * 60, cy + 10), (cx + k * (230 + i * 12), cy - 60 + i * 18)], fill='#e9e1c8', width=6)
        d.line([(cx + k * 26, cy + 190), (cx + k * 30, cy + 300)], fill='#c9b48a', width=16)
    d.ellipse([cx - 82, cy - 90, cx + 82, cy + 210], fill='#23318f')
    d.polygon([(cx - 60, cy), (cx + 60, cy), (cx + 24, cy - 190), (cx - 24, cy - 190)], fill='#2a3fae')
    d.ellipse([cx - 38, cy - 250, cx + 38, cy - 170], fill='#2a3fae')
    d.polygon([(cx - 8, cy - 200), (cx + 8, cy - 200), (cx, cy - 172)], fill='#e6c04a')
    for i in range(5):
        x = cx - 32 + i * 16
        d.line([(cx, cy - 240), (x, cy - 292)], fill='#c9b04a', width=4)
        d.ellipse([x - 7, cy - 300, x + 7, cy - 286], fill='#1d7a43')
    d.pieslice([cx - 260, cy + 250, cx + 260, cy + 560], 180, 360, fill='#efe6cf')
    for i in range(90):
        t, r = R.uniform(math.pi, 2 * math.pi), R.uniform(0.2, 0.95)
        x, y = cx + 250 * r * math.cos(t), cy + 405 + 150 * r * math.sin(t)
        d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=['#1d7a43', '#c0561f', '#1f8a4a', '#d8472a'][i % 4])
    l = Layer(np.asarray(im).astype(np.float32) / 255)
    # Glass chips sit in thin plaster joints.
    g = (np.indices((S, S)) % 14 < 2).any(0).astype(np.float32)
    l.put(g * 0.55, '#cfc6ae')
    l.r = np.full((S, S), 0.32, np.float32) + g * 0.5
    return l


# ------------------------------------------------------------------ old-city kit
def cutout(key, box, walls, w, near=0.17):
    """A painted figure lifted off its wall: everything joined to the bare edge in one of the wall's colours is dropped."""
    im = Image.open(PHOTOS / f'{key}.jpg').convert('RGB')
    W, H = im.size
    im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    im = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    # Compare hue more than brightness, so shade on the wall still counts as wall.
    g = np.min([np.abs(a / a.sum(-1, keepdims=True).clip(0.05) - c / c.sum()).sum(-1) * 1.6 + np.clip(c.mean() * 0.62 - a.mean(-1), 0, 1) * 1.5 for c in map(rgb, walls)], 0)
    k = Image.fromarray(((g < near) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
    p = Image.new('L', (k.width + 2, k.height + 2), 255)
    p.paste(k, (1, 1))
    ImageDraw.floodfill(p, (0, 0), 128)
    m = np.asarray(p.crop((1, 1, k.width + 1, k.height + 1)))
    m = Image.fromarray(((m != 128) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    return a, np.asarray(m).astype(np.float32) / 255


def place(l, a, m, x, y, wear=0.12, seed=3):
    """Paints a cutout onto a layer with its top left corner at pixel (x, y)."""
    h, w = m.shape
    c, k = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    c[y:y + h, x:x + w] = a[:S - y, :S - x]
    k[y:y + h, x:x + w] = m[:S - y, :S - x]
    l.put(k * (1 - wear * (fbm(seed, 14) > 0.6)), c)


def hv_figure(seed, key, box, walls, w, near, keep=None):
    """The elephants and riders that Udaipur paints beside its doors. They face left."""
    l = plaster(seed, 0.35)
    cornice(l, 0, dentils=False)
    a, m = cutout(key, box, walls, w, near)
    if keep:
        # A rough outline by hand drops the shade under the real wall's eaves.
        k = Image.new('L', (m.shape[1], m.shape[0]), 0)
        ImageDraw.Draw(k).polygon([(x * m.shape[1], y * m.shape[0]) for x, y in keep], fill=255)
        m = m * np.asarray(k.filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255
    place(l, a, m, (S - w) // 2, int(S * 0.90) - m.shape[0], seed=seed)
    painted_line(l, [(0.03, 0.115, 0.97, 0.124), (0.03, 0.935, 0.97, 0.944)], '#a8482e')
    painted_line(l, [(0.03, 0.13, 0.97, 0.134), (0.03, 0.95, 0.97, 0.954)], '#2f6f7c')
    return weather(l, 0.35, True)


def procession(seed):
    """A painted royal procession in two rows. The lower row continues the upper one to the right."""
    a = np.concatenate([photo('19216511', (0, 0.05, 0.5, 0.53), (S, S // 2)), photo('19216511', (0.5, 0.05, 1, 0.53), (S, S // 2))])
    return Layer(a * 1.06, r=np.full((S, S), 0.93, np.float32))


def warp(key, quad, w, h):
    """A photographed cloth pulled flat. quad holds its corners in fractions: top left, bottom left, bottom right, top right."""
    im = Image.open(PHOTOS / f'{key}.jpg').convert('RGB')
    W, H = im.size
    a = np.asarray(im.transform((w, h), Image.QUAD, [v * (W if i % 2 == 0 else H) for i, v in enumerate(sum(quad, ()))], Image.BICUBIC)).astype(np.float32) / 255
    return a


def cloths():
    """Hangings: two patchworks and a tree of life on top, a tintable mandala and a patchwork elephant below."""
    a = np.zeros((S, S, 3), np.float32)
    x, h = S // 3, S // 2
    full = lambda x0, y0, x1, y1: ((x0, y0), (x0, y1), (x1, y1), (x1, y0))
    a[:h, :x] = warp('20553940', full(0.03, 0.015, 0.97, 0.985), x, h)
    a[:h, x:2 * x] = warp('20553479', full(0.06, 0.025, 0.95, 0.975), x, h)
    tree = warp('87571344', ((0.325, 0.10), (0.34, 0.655), (0.60, 0.645), (0.645, 0.205)), S - 2 * x, h)
    a[:h, 2 * x:] = (tree / np.percentile(tree, 92, axis=(0, 1))).clip(0, 1) ** 1.15
    man = warp('38763812', full(0.105, 0.02, 0.74, 0.98), h, h).mean(-1)
    ink = np.clip((blur_small(man, 9) + 0.10 - man) * 5, 0, 1)[..., None]
    a[h:, :h] = 0.94 * ink + rgb('#5a2438') * (1 - ink)
    # A printed border frames the mandala.
    for i, c in ((0, '#e9e2d2'), (14, '#5a2438'), (22, '#e9e2d2')):
        for e in (np.s_[h + i:h + i + 7, i:h - i], np.s_[S - i - 7:S - i, i:h - i], np.s_[h + i:S - i, i:i + 7], np.s_[h + i:S - i, h - i - 7:h - i]):
            a[e] = rgb(c)
    a[h:, h:] = warp('87571339', ((0.09, 0.535), (0.115, 0.93), (0.815, 0.905), (0.85, 0.525)), S - h, h) * 1.12
    y, u = np.mgrid[0:S, 0:S] / S
    fold = 0.9 + 0.1 * np.sin(u * 60 + 3 * np.sin(y * 9))
    return Layer((a * fold[..., None]).clip(0, 1), h=(fold * 0.02).astype(np.float32), r=np.full((S, S), 0.95, np.float32))


def blur_small(a, r):
    """Gaussian blur for arrays that are not a full layer."""
    return np.asarray(Image.fromarray((a * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def hv_shutters(seed, paint, wear, tint):
    """Two tall windows with slatted shutters in bright paint, as over the bazaar shops. One leaf stands open."""
    l = plaster(seed, wear, tint)
    cornice(l, 0, dentils=False)
    for i, x0 in enumerate((0.13, 0.57)):
        x1, y0, y1 = x0 + 0.30, 0.27, 0.80
        stone(l, rects(l, (x0 - 0.035, y0 - 0.035, x1 + 0.035, y1 + 0.01)), tint, h=0.03)
        m = rects(l, (x0, y0, x1, y1))
        room(l, m, seed + i)
        mid = (x0 + x1) / 2
        louvre(l, x0, y0, mid - 0.004, y1, paint)
        if i:
            louvre(l, mid + 0.004, y0, x1, y1, paint)
        else:
            metal(l, m * rects(l, *[(mid + 0.02 + k * 0.026, y0, mid + 0.026 + k * 0.026, y1) for k in range(5)]), '#2f5f63', h=-0.03, e=0.0)
        l.e *= 1 - rects(l, (x0, y0, x1 if i else mid, y1))
        stone(l, rects(l, (x0 - 0.06, y0 - 0.085, x1 + 0.06, y0 - 0.055)), tint, h=0.16)
        stone(l, rects(l, (x0 - 0.05, y1 + 0.01, x1 + 0.05, y1 + 0.03)), tint, h=0.09)
    return weather(l, 0.5 + wear * 0.5)


def hv_triple(seed, paint, tint, shut=(1, 2, 1)):
    """Three small arched windows with closed leaves, as around Jagdish Chowk."""
    l = plaster(seed, 0.6, tint)
    cornice(l, 0)
    for i in range(3):
        arched_window(l, (i + 0.5) / 3, 0.17, 0.30, 0.78, paint, shut[i], seed + i, frame='#efe6d2')
    painted_line(l, [(0, 0.155, 1, 0.166)], paint)
    return weather(l, 0.55)


def lk_bay(seed, paint, tint='#f7f5ee', frame='#f1ece0', shut=(2, 0, 2)):
    """The face of a bay tower over the lake: three small cusped windows above a pierced stone apron."""
    l = plaster(seed, 0.15, tint)
    y, x = np.mgrid[0:S, 0:S] / S
    for i in range(3):
        arched_window(l, (i + 0.5) / 3, 0.19, 0.20, 0.64, paint, shut[i], seed + i, frame=frame, rail=False)
    apron = rects(l, (0.03, 0.74, 0.97, 0.95))
    stone(l, apron, frame, h=0.02)
    u, v = x * 11, (y - 0.745) * 11 * MH / MW
    a, b = (u % 1) - 0.5, (v % 1) - 0.5
    q = np.clip((0.31 - np.hypot(a, b) + 0.05 * np.cos(np.arctan2(b, a) * 4)) * 26, 0, 1) * rects(l, (0.05, 0.765, 0.95, 0.93))
    l.put(q.astype(np.float32), '#6f675c', h=-0.06)
    stone(l, rects(l, (0, 0.70, 1, 0.735), (0, 0.955, 1, 0.99)), frame, h=0.07)
    cornice(l, 0, 0.10, frame)
    return weather(l, 0.25)


def lk_win(seed, paint):
    """A freshly limewashed lake wall with one cusped window and its painted leaves."""
    l = plaster(seed, 0.15, '#f7f5ee')
    cornice(l, 0, dentils=False)
    arched_window(l, 0.5, 0.33, 0.27, 0.76, paint, 2, seed, frame='#f1ece0')
    return weather(l, 0.25)


def hv_doors(seed, paint, tint):
    """The back wall of a gallery: a pair of tall panelled doors and a small high vent."""
    l = plaster(seed, 0.7, tint)
    for i, x0 in enumerate((0.10, 0.60)):
        x1, y0 = x0 + 0.30, 0.22
        wood(l, rects(l, (x0 - 0.02, y0 - 0.02, x1 + 0.02, 1)), paint, h=0.02)
        m = rects(l, (x0, y0, x1, 1))
        room(l, m, seed + i * 3)
        mid = (x0 + x1) / 2
        for a, b, shut in ((x0, mid - 0.003, True), (mid + 0.003, x1, i == 0)):
            if not shut:
                continue
            wood(l, rects(l, (a, y0, b, 1)), paint, h=-0.05, e=0.0)
            for k in range(3):
                l.put(rects(l, (a + 0.022, y0 + 0.03 + k * 0.25, b - 0.022, y0 + 0.24 + k * 0.25)), dh=-0.016)
    room(l, rects(l, (0.44, 0.24, 0.56, 0.31)), seed + 9)
    return weather(l, 0.6)


def hv_timber(seed, paint='#4a3020'):
    """A carved timber gallery that hangs over a lane: slim posts, cusped heads, and a lattice rail."""
    l = plaster(seed, 0.6)
    wood(l, rects(l, (0, 0.06, 1, 0.99)), paint, h=0.05)
    m = np.zeros((S, S), np.float32)
    for c in (0.125, 0.375, 0.625, 0.875):
        m = np.maximum(m, shape(l, arch(c, 0.19, 0.14, 0.70, 5)))
    room(l, m, seed)
    y, x = np.mgrid[0:S, 0:S] / S
    u, v = x * 20, (y - 0.72) * 20 * MH / MW
    q = ((np.abs((u + v) % 1 - 0.5) < 0.14) | (np.abs((u - v) % 1 - 0.5) < 0.14)).astype(np.float32)
    l.put(rects(l, (0, 0.725, 1, 0.945)) * (1 - q), '#15100c', h=-0.06)
    wood(l, rects(l, (0, 0.70, 1, 0.725), (0, 0.945, 1, 0.99), (0, 0.06, 1, 0.10)), paint, h=0.09)
    return weather(l, 0.6)


# Outline of the painted elephant, its rider, and the howdah, in fractions of the crop.
ELEPHANT = ((0.009, 0.442), (0.066, 0.288), (0.18, 0.154), (0.26, 0.123), (0.26, 0.012), (0.449, 0.012), (0.46, 0.131), (0.591, 0.162), (0.62, 0.05), (0.746, 0.05), (0.746, 0.2), (0.914, 0.365), (1.003, 0.615), (1.003, 1.031), (-0.003, 1.031), (-0.003, 0.423))

LAYERS = [
    ('ROAD_TWO', lambda: road('two')), ('ROAD_ONE', lambda: road('one')), ('ROAD_OLD', lambda: lane(0)), ('ZEBRA', lambda: road('zebra')),
    ('ASPHALT', asphalt), ('PAVER', lambda: flat('stone_pavers', tint='#a89a86')), ('COBBLE', lambda: flat('cobblestone_floor_08', tint='#a39a8b')),
    ('DIRT', lambda: flat('dry_ground_rocks', tint='#a99a84')), ('GRASS', lambda: flat('withered_grass', tint='#aaa070')), ('LUSH', lambda: flat('leafy_grass', tint='#7c8a52')),
    ('ROCK', lambda: flat('rock_face_03', tint='#a08d74')), ('FARM', lambda: flat('farm_soil', tint='#97784f')), ('CONCRETE', lambda: flat('concrete_wall_008', tint='#b5b0a4')),
    ('GRAVEL', lambda: flat('gravel_floor_02', tint='#9f968a')), ('SAND', lambda: flat('sand_01', tint='#c4ad80')),
    ('PLASTER', lambda: plaster(1, 0.35)), ('PLASTER_WORN', lambda: weather(plaster(2, 0.8), 0.5)), ('BRICK', lambda: flat('red_brick', mean=0.42)),
    ('ASHLAR', lambda: flat('sandstone_blocks_08', tint='#d8cbb0')), ('RUBBLE', lambda: flat('rustic_stone_wall', tint='#a69a86')), ('MARBLE', lambda: flat('marble_01', tint='#e6e2d8')),
    ('TIN', lambda: flat('corrugated_iron_02', tint='#a9adae')), ('WOOD', lambda: flat('rough_wood', tint='#8a6545')), ('BARK', lambda: flat('bark_brown_02', tint='#7d6a55')),
    ('PALM', lambda: flat('palm_bark', tint='#8f8372')), ('ROOF_TILE', lambda: flat('clay_roof_tiles_02', mean=0.36)), ('WHITE', lambda: paint('#efeeea')), ('PAINT', lambda: paint('#e8e6dc')),
    ('STRIPE', lambda: cloth('stripe')), ('BANDHANI', lambda: cloth('dots')),
    # Layers from HV_WIN to the first sign get a costly depth effect up close. These cover whole walls and are nearly flat, so they stay out of it.
    ('OLD_SIDE', lambda: old_side(41)), ('MD_SIDE', lambda: md_side(42)), ('STAINED', lambda: stained(44)), ('POOL', pool), ('AD_A', lambda: advert(0)), ('AD_B', lambda: advert(1)),
    ('HV_WIN', lambda: hv_win(3, 0, '#5e3222')), ('HV_WIN_SHUT', lambda: hv_win(4, 1, '#3f6f68', 0.7)), ('HV_PAIR', lambda: hv_pair(5)), ('HV_JALI', lambda: hv_jali(6)),
    ('HV_ARCADE', lambda: hv_arcade(7)), ('HV_MURAL', lambda: hv_mural(8, '93914049', (0.04, 0.10, 0.97, 0.93))), ('HV_DOOR', lambda: hv_door(9)), ('HV_BLANK', lambda: hv_blank(10)),
    ('MD_WIN', lambda: md_win(12)), ('MD_WIN_B', lambda: md_win(13, '#54706b', 0.65)), ('MD_SLIDE', lambda: md_slide(14)), ('MD_BALC', lambda: md_balc(15)), ('MD_DOOR', lambda: md_door(16)),
    ('MD_BLANK', lambda: md_blank(17)), ('AP_WIN', lambda: ap_win(18)), ('OF_GLASS', lambda: of_glass(19)), ('OF_STRIP', lambda: of_strip(20)), ('IND_WIN', lambda: ind_win(21)),
    ('SH_SHUT_A', lambda: sh_shut(22, '#7d8f9b')), ('SH_SHUT_B', lambda: sh_shut(23, '#4c6f5d')), ('SH_SPICE', lambda: sh_open(24, '22927343', (0, 0, 1, 0.94))),
    ('SH_KIRANA', lambda: sh_open(25, '205174553', (0.05, 0.03, 0.95, 0.88), 1.05)), ('SH_SHOWROOM', lambda: sh_open(26, '6373743', (0.33, 0.02, 0.80, 0.42), 1.0)),
    ('SH_GLASS', lambda: sh_glass(43)), ('SH_CRAFT', lambda: sh_open(27, '87571368', (0, 0, 0.72, 0.98), 1.15)), ('SH_BAGS', lambda: sh_open(28, '87571347', (0.02, 0, 0.98, 0.98), 0.95)),
    ('SH_SHOES', lambda: sh_open(29, '75315007', (0.03, 0.36, 0.86, 0.98), 1.15)), ('SH_BANGLES', lambda: sh_open(30, '64188533', (0, 0, 1, 0.98), 0.9)),
    ('SH_CLOTH', lambda: sh_open(31, '87571338', (0.05, 0.05, 0.95, 0.95), 1.3)), ('SH_PUPPETS', lambda: sh_open(32, '26162802', (0.02, 0.02, 0.72, 0.98), 1.0)),
    ('HV_MURAL_B', lambda: hv_mural(33, '93914050', (0.08, 0.08, 0.80, 0.90))), ('HV_MURAL_C', lambda: hv_mural(34, '93914061', (0.10, 0.08, 0.90, 0.92))),
    *[(f'SIGN_{k}', (lambda k=k: signs(k))) for k in range(7)],
    ('POSTER', posters), ('GOODS', goods), ('BANDS', bands), ('BOARD', boards), ('HOARD', hoarding),
    ('LATTICE', lambda: lattice(51)), ('CARVED', lambda: carved(52)), ('PEACOCK', peacock),
    # Udaipur's painted doorways, and more windows, shops, cloth, and boards for the old lanes.
    ('HV_ELEPHANT', lambda: hv_figure(61, '137983252', (0.40, 0.10, 0.99, 0.815), ('#f4d96f', '#b98a1c', '#8f6a14'), 900, 0.15, ELEPHANT)), ('HV_HORSE', lambda: hv_figure(62, '87571352', (0.375, 0.02, 0.94, 0.385), ('#dcb9ab',), 800, 0.13)),
    ('PROCESSION', lambda: procession(63)), ('CLOTHS', cloths),
    ('HV_SHUT_TEAL', lambda: hv_shutters(64, '#2f8f90', 0.5, '#f1eee4')), ('HV_SHUT_BLUE', lambda: hv_shutters(65, '#3f78a8', 0.9, '#efe9da')),
    ('HV_TRIPLE', lambda: hv_triple(66, '#8c2f26', '#f3ecda')), ('HV_DOORS', lambda: hv_doors(67, '#3c7a68', '#f0eadb')),
    ('SH_CURIO', lambda: sh_open(68, '75315297', (0.075, 0.0, 0.30, 0.83), 1.1)), ('SH_PATCH', lambda: sh_open(69, '87571339', (0.0, 0.0, 0.84, 0.52), 1.15)),
    ('SIGN_7', lambda: signs(7)), ('SIGN_8', lambda: signs(8)),
    # Windows that street photos of the old city show again and again.
    ('HV_ARCH3', lambda: hv_triple(70, '#2aa6d8', '#f4ecd6', (1, 1, 1))), ('HV_SHUT_BROWN', lambda: hv_shutters(71, '#6a4630', 0.8, '#efe9da')),
    ('HV_SHUT_MAROON', lambda: hv_shutters(72, '#7a2e2a', 0.8, '#f0ead8')), ('HV_TIMBER', lambda: hv_timber(73)),
    # The ground of the old city.
    ('ROAD_OLD_B', lambda: lane(1)), ('ROAD_OLD_C', lambda: lane(2)), ('ROAD_OLD_D', lambda: lane(3)), ('SQUARE', square), ('GUTTER', gutter), ('COVERS', covers)]


def tin_rust():
    """Corrugated sheets after many monsoons: rust that spreads from nails and laps, one newer sheet, and a few holes."""
    l = flat('corrugated_iron_02', tint='#a4a49e')
    y, x = np.mgrid[0:S, 0:S] / S
    f = fbm(301, 3) * 0.6 + noise((40, 5), 302) * 0.25 + fbm(303, 18) * 0.15
    lap = np.clip(1 - np.abs(y - 0.5) * 16, 0, 1) + np.clip(1 - np.minimum(y, 1 - y) * 14, 0, 1)
    k = np.clip((f + lap * 0.12 - 0.44) * 7, 0, 1)
    lum = l.c.mean(-1, keepdims=True) / l.c.mean()
    rust = lum * (rgb('#8a4a28') * (1 - f[..., None]) + rgb('#4e2b1c') * f[..., None]) * 1.25
    l.c = l.c * (1 - k[..., None]) + rust * k[..., None]
    fresh = ((x > 0.62) & (y < 0.5)).astype(np.float32) * 0.7
    l.c = l.c * (1 - fresh[..., None]) + lum * rgb('#a9b0b2') * fresh[..., None]
    l.c *= 1 - 0.5 * np.clip(1 - np.abs(y - 0.5) * 150, 0, 1)[..., None] - 0.4 * np.clip(1 - np.abs(x - 0.62) * 170, 0, 1)[..., None]
    for i in range(9):
        spot(l, (i * 0.37 + 0.1) % 1, (i * 0.23 + 0.06) % 1, 0.012, 0.009, 0.95, '#15110e', 310 + i)
    l.r = 0.6 + 0.35 * k
    return l


def tarp():
    """A tarpaulin in white, to be tinted: folds from the packet, deep wrinkles, a patch, eyelets, and dust in every hollow."""
    y, x = np.mgrid[0:S, 0:S] / S
    a, b = fbm(321, 3), noise((5, 22), 322)
    h = np.abs(a - 0.5) * 1.4 + np.abs(b - 0.5) * 0.5
    crease = sum(np.clip(1 - np.abs(((q * n + 0.5) % 1) - 0.5) * 60 / 1.0, 0, 1) for q, n in ((x, 4), (y, 4)))
    g = np.roll(h, 9, 0) - h + (np.roll(h, 9, 1) - h) * 0.5
    c = np.clip(0.80 + g * 2.6 - crease * 0.16, 0.25, 1)[..., None] * rgb('#f2f0ea')
    c = c * (1 + 0.04 * np.sin(x * 900) * np.sin(y * 900))[..., None]
    l = Layer(c, h=h.astype(np.float32) * 0.03, r=np.full((S, S), 0.6, np.float32))
    dust = np.clip((fbm(323, 4) - 0.42) * 3, 0, 1) * 0.55
    l.put(dust.astype(np.float32), '#9a8a70')
    l.c *= 1 - 0.30 * rects(l, (0.55, 0.30, 0.80, 0.56))[..., None]
    for i in range(8):
        spot(l, i / 8 + 0.06, 0.03, 0.007, 0.007, 1, '#2a2622', 330 + i, ragged=0)
    return l


def aged(l, seed, k=1.0):
    """Decades on a house wall: soot under the ledge above, long rain streaks, old coats of paint, bare brick, and dust at the foot."""
    y = np.linspace(0, 1, S, dtype=np.float32)[:, None]
    # Only flat plaster peels and fades. Windows, doors, and stone trim keep their own look.
    wall = np.clip(1 - np.abs(l.h - np.median(l.h)) * 70, 0, 1)
    old = np.clip((fbm(seed + 71, 2) - 0.50) * 7, 0, 1) * wall * k
    c = l.c * (1 - 0.20 * old[..., None]) * (1 + np.array([0.05, 0.0, -0.08], np.float32) * old[..., None])
    soot = np.clip(1 - y / 0.17, 0, 1) ** 1.4 * (0.4 + 0.6 * noise((8, 2), seed + 5))
    c = c * (1 - 0.50 * k * soot[..., None])
    start = (noise((32, 1), seed + 9)[0] > 0.55) * noise((8, 1), seed + 3)[0]
    fade = 0.9885 + 0.0105 * noise((16, 1), seed + 13)[0]
    run = np.zeros((S, S), np.float32)
    acc = start.astype(np.float32) * 1.5
    for r in range(S):
        run[r] = acc
        acc = acc * fade
    run = np.clip(blur(run, 1.5), 0, 1) * (0.45 + 0.55 * noise((64, 4), seed + 21))
    c = c * (1 - (run * 0.42 * k)[..., None] * np.array([0.84, 0.86, 0.82], np.float32))
    foot = np.clip((y - 0.80) * 5 + (noise((16, 2), seed + 31) - 0.5) * 0.7, 0, 1) * 0.3 * k
    lum = c.mean(-1, keepdims=True)
    l.c = (c * (1 - foot[..., None]) + rgb('#8f7a5c') * lum * foot[..., None]).clip(0, 1)
    if k >= 1:
        gone = np.clip((fbm(seed + 61, 3) * 0.72 + fbm(seed + 62, 16) * 0.28 - 0.665 + 0.17 * (k - 1)) * 34, 0, 1) * (wall > 0.8)
        fallen(l, gone, tex('red_brick', scale=2) * 0.55 + rgb('#d8c0a0') * 0.5)
    return l


# Walls that also come newly painted (_N) and after decades without paint (_X), so houses in a row differ in age.
AGES = (('HV_BLANK', 'NX'), ('HV_WIN', 'NX'), ('HV_WIN_SHUT', 'NX'), ('HV_SHUT_TEAL', 'NX'), ('HV_SHUT_BROWN', 'X'), ('HV_ARCADE', 'X'), ('MD_WIN', 'X'), ('MD_BLANK', 'X'))
LAYERS += [('TIN_RUST', tin_rust), ('TARP', tarp)]
LAYERS += [(f'{n}_{a}', dict(LAYERS)[n]) for n, ages in AGES for a in ages]
LAYERS += [('SIGN_9', lambda: signs(9)), ('SIGN_10', lambda: signs(10)), ('SH_GARAGE', lambda: sh_garage(131)), ('MD_STONE', lambda: md_stone(132)),
           ('SH_GLASS_B', lambda: sh_glass(133, ('#e9e6df', '#cfd6da', '#b9a78c', '#8fa7b3', '#f4f2ec', '#5d6b73', '#d8cbb4', '#a8b9a0')))]
# Lake Pichola: verandas whose shade is pale against white limewash, and the faces of the bay towers.
LAYERS += [('LK_ARCADE', lambda: hv_arcade(140, '#f3f0e8', '#cdc6b8', (0.52, 0.3), '#4a4138', '#756c60', '#f7f5ee')),
           ('LK_BAY', lambda: lk_bay(141, '#3f7f5c')), ('LK_BAY_B', lambda: lk_bay(142, '#d9d3c4', shut=(1, 2, 1))), ('LK_WIN', lambda: lk_win(143, '#3f7f5c'))]
# The worn lake wall of the City Palace in three pieces, from north to south.
LAYERS += [(f'WALL_{n}', lambda i=i: palace_wall(i)) for i, n in enumerate('ABC')]
# The fronts above and beside it, from north to south.
LAYERS += [('WALL_TOP_A', lambda: wall_top(0)), ('WALL_TOP_B', lambda: wall_top(1)), ('QUEENS_A', lambda: queens(0)),
           ('QUEENS_B', lambda: queens(1)), ('RANGES', ranges)]
LAYERS += [(f'SIGN_{k}', lambda k=k: signs(k)) for k in range(11, 16)]


def bake(i):
    """Renders one layer to its colour, surface, glow, and depth cells."""
    name = LAYERS[i][0]
    l = LAYERS[i][1]()
    if name.endswith(('_N', '_X')):
        l = aged(l, i, 1.4 if name.endswith('_X') else 0.3)
    elif name.startswith('HV_'):
        l = aged(l, i)
    elif name.startswith('LK_'):
        l = aged(l, i, 0.3)
    elif name in ('MD_WIN', 'MD_WIN_B', 'MD_SLIDE', 'MD_BALC', 'MD_BLANK', 'MD_SIDE'):
        l = aged(l, i, 0.5)
    occl = np.clip((blur(l.h, 14) - l.h) * 2.2, 0, 0.4) + np.clip((blur(l.h, 4) - l.h) * 4, 0, 0.3)
    c = (l.c * (1 - occl[..., None].clip(0, 0.6))).clip(0, 1)
    h = blur(l.h, 1.6)
    gx = (np.roll(h, -2, 1) - np.roll(h, 2, 1)) / (4 * MW / S)
    gy = (np.roll(h, -2, 0) - np.roll(h, 2, 0)) / (4 * MH / S)
    nx, ny = (-gx * 0.6).clip(-3, 3), (gy * 0.6).clip(-3, 3)
    if l.n is not None:
        flatw = np.clip(1 - np.abs(blur(l.h, 3)) * 12, 0.2, 1)
        nx += (l.n[..., 0] * 2 - 1) * flatw
        ny += (l.n[..., 1] * 2 - 1) * flatw
    s = np.sqrt(nx * nx + ny * ny + 1)
    n = np.stack([nx / s * 0.5 + 0.5, ny / s * 0.5 + 0.5, l.r], -1).clip(0, 1)

    def cell(a, size):
        return Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    # Depth in metres is stored so that 0.2 is white and -0.6 is black.
    return cell(c * 255, AL), cell(n * 255, NL), cell(l.e.clip(0, 1) * 255, NL), cell(solid(l.h), NL)


if __name__ == '__main__':
    COLS = 8
    rows = math.ceil(len(LAYERS) / COLS)
    A = Image.new('RGB', (COLS * AL, rows * AL))
    N = Image.new('RGB', (COLS * NL, rows * NL))
    G = Image.new('L', (COLS * NL, rows * NL))
    D = Image.new('L', (COLS * NL, rows * NL))
    ONLY = sys.argv[1:]
    if ONLY:
        for im, name in ((A, 'albedo'), (N, 'surface'), (G, 'glow'), (D, 'height')):
            im.paste(Image.open(OUT / f'{name}.webp').convert(im.mode))
    todo = [i for i, (n, _) in enumerate(LAYERS) if not ONLY or n in ONLY]
    with Pool(3) as pool:
        for i, (c, n, g, d) in zip(todo, pool.imap(bake, todo)):
            x, y = i % COLS, i // COLS
            A.paste(c, (x * AL, y * AL))
            N.paste(n, (x * NL, y * NL))
            G.paste(g, (x * NL, y * NL))
            D.paste(d, (x * NL, y * NL))
    OUT.mkdir(parents=True, exist_ok=True)
    A.save(OUT / 'albedo.webp', quality=88, method=6)
    N.save(OUT / 'surface.webp', quality=88, method=6)
    G.save(OUT / 'glow.webp', quality=80, method=6)
    D.save(OUT / 'height.webp', quality=92, method=6)
    ts = ['// Generated by tools/bake_textures.py. Do not edit by hand.', f'export const ATLAS = {{ cols: {COLS}, count: {len(LAYERS)}, albedo: {AL}, surface: {NL} }}', '', '/** Index of each texture layer in the shared texture arrays. */', 'export const L = {']
    ts += [f'  {n}: {i},' for i, (n, _) in enumerate(LAYERS)]
    ts[-1] = ts[-1].rstrip(',')
    ts += ['} as const', '']
    Path('src/world').mkdir(parents=True, exist_ok=True)
    Path('src/world/layers.ts').write_text('\n'.join(ts))
    print(len(LAYERS), 'layers', [(p.name, p.stat().st_size // 1024) for p in OUT.iterdir()])
