"""Paints the building, road, and sign texture layers into public/textures.

Inputs: CC0 materials in assets-src/materials and Wikimedia Commons photos in assets-src/photos.
Outputs: albedo.webp, surface.webp (normal xy + roughness), glow.webp, height.webp, and src/world/layers.ts.
Run from the project root: python3 -I tools/bake_textures.py

A facade layer is one bay, 3.0 m wide, by one floor, 3.2 m tall. y runs down, so y=1 is the floor line.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PH = Path('assets-src/materials')
PHOTOS = Path('assets-src/photos')
OUT = Path('public/textures')
S, AL, NL = 1024, 512, 256
MW, MH = 3.0, 3.2
rng = np.random.default_rng(11)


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


def hv_arcade(seed, tint='#e3d9c3'):
    """An open gallery: cusped arches on turned columns, deep shade, and a pierced balustrade."""
    l = plaster(seed, 0.35)
    y, x = np.mgrid[0:S, 0:S] / S
    m = np.zeros((S, S), np.float32)
    for c in (1 / 6, 0.5, 5 / 6):
        stone(l, shape(l, arch(c, 0.31, 0.105, 0.97)), tint, h=0.03)
    for c in (1 / 6, 0.5, 5 / 6):
        m = np.maximum(m, shape(l, arch(c, 0.268, 0.13, 0.97, 5)))
    back = tone(tex('painted_plaster_wall'), '#8a7558') * (0.2 + 0.42 * np.clip((y - 0.2) * 1.3, 0, 1))[..., None]
    l.put(m, back, h=-0.55, r=0.9, e=0.7)
    # A doorway in the back wall of each gallery.
    for c in (1 / 6, 5 / 6):
        l.put(shape(l, arch(c, 0.13, 0.36, 0.97)) * m, '#100c09', h=-0.62)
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
    l.put(q.astype(np.float32), '#1c1510', h=-0.10)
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
def road(kind):
    l = flat('asphalt_02' if kind != 'old' else 'asphalt_04', mean=0.40 if kind != 'old' else 0.47, sat=0.5)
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
    if kind == 'old':
        patch = (fbm(91, 5) > 0.58).astype(np.float32)
        l.c = l.c * (1 - 0.14 * blur(patch, 6)[..., None])
    if kind == 'zebra':
        for i in range(8):
            l.put(l.rect(0.06 + i * 0.113, 0.08, 0.06 + i * 0.113 + 0.06, 0.92) * worn, white)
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
    ('Mewar Kite House', 'पतंग मांझा', '#29b6f6', '#b71c1c'), ('Doctor Clinic', 'डॉक्टर क्लिनिक', '#ffffff', '#d50000')]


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
    l = Layer(a * (0.8 + 0.25 * g), r=np.full((S, S), 0.5, np.float32))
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
        # A drop shadow, the way sign painters letter a wall.
        for o, c in ((7, '#1a1410'), (0, fg)):
            d.text((x + H / 2 - (bb[0] + bb[2]) / 2 + o, y + H * 0.40 - (bb[1] + bb[3]) / 2 + o), a, font=f, fill=c)
        f, bb = fit(b, HB, H * 0.74, H * 0.13)
        d.rectangle([x + H * 0.1, y + H * 0.68, x + H * 0.9, y + H * 0.86], fill=fg)
        d.text((x + H / 2 - (bb[0] + bb[2]) / 2, y + H * 0.77 - (bb[1] + bb[3]) / 2), b, font=f, fill=bg)
    a = np.asarray(im).astype(np.float32) / 255
    wall = plaster(70 + k, 0.6)
    grain = tex('painted_plaster_wall').mean(-1)
    worn = np.clip((fbm(720 + k, 7) - 0.52) * 5 + (grain.mean() - grain) * 6, 0, 0.85)[..., None]
    return Layer(a * (0.78 + 0.3 * fbm(730 + k, 4)[..., None]) * (1 - worn) + wall.c * worn, h=wall.h, n=wall.n)


LAYERS = [
    ('ROAD_TWO', lambda: road('two')), ('ROAD_ONE', lambda: road('one')), ('ROAD_OLD', lambda: road('old')), ('ZEBRA', lambda: road('zebra')),
    ('ASPHALT', lambda: flat('asphalt_02', mean=0.40, sat=0.5)), ('PAVER', lambda: flat('stone_pavers', tint='#a89a86')), ('COBBLE', lambda: flat('cobblestone_floor_08', tint='#a39a8b')),
    ('DIRT', lambda: flat('dry_ground_rocks', tint='#a99a84')), ('GRASS', lambda: flat('withered_grass', tint='#aaa070')), ('LUSH', lambda: flat('leafy_grass', tint='#7c8a52')),
    ('ROCK', lambda: flat('rock_face_03', tint='#a08d74')), ('FARM', lambda: flat('farm_soil', tint='#97784f')), ('CONCRETE', lambda: flat('concrete_wall_008', tint='#b5b0a4')),
    ('GRAVEL', lambda: flat('gravel_floor_02', tint='#9f968a')), ('SAND', lambda: flat('sand_01', tint='#c4ad80')),
    ('PLASTER', lambda: plaster(1, 0.35)), ('PLASTER_WORN', lambda: weather(plaster(2, 0.8), 0.5)), ('BRICK', lambda: flat('red_brick', mean=0.42)),
    ('ASHLAR', lambda: flat('sandstone_blocks_08', tint='#d8cbb0')), ('RUBBLE', lambda: flat('rustic_stone_wall', tint='#a69a86')), ('MARBLE', lambda: flat('marble_01', tint='#e6e2d8')),
    ('TIN', lambda: flat('corrugated_iron_02', tint='#a9adae')), ('WOOD', lambda: flat('rough_wood', tint='#8a6545')), ('BARK', lambda: flat('bark_brown_02', tint='#7d6a55')),
    ('PALM', lambda: flat('palm_bark', tint='#8f8372')), ('ROOF_TILE', lambda: flat('clay_roof_tiles_02', mean=0.36)), ('WHITE', lambda: paint('#efeeea')), ('PAINT', lambda: paint('#e8e6dc')),
    ('STRIPE', lambda: cloth('stripe')), ('BANDHANI', lambda: cloth('dots')),
    ('HV_WIN', lambda: hv_win(3, 0, '#5e3222')), ('HV_WIN_SHUT', lambda: hv_win(4, 1, '#3f6f68', 0.7)), ('HV_PAIR', lambda: hv_pair(5)), ('HV_JALI', lambda: hv_jali(6)),
    ('HV_ARCADE', lambda: hv_arcade(7)), ('HV_MURAL', lambda: hv_mural(8, '93914049', (0.04, 0.10, 0.97, 0.93))), ('HV_DOOR', lambda: hv_door(9)), ('HV_BLANK', lambda: hv_blank(10)),
    ('MD_WIN', lambda: md_win(12)), ('MD_WIN_B', lambda: md_win(13, '#54706b', 0.65)), ('MD_SLIDE', lambda: md_slide(14)), ('MD_BALC', lambda: md_balc(15)), ('MD_DOOR', lambda: md_door(16)),
    ('MD_BLANK', lambda: md_blank(17)), ('AP_WIN', lambda: ap_win(18)), ('OF_GLASS', lambda: of_glass(19)), ('OF_STRIP', lambda: of_strip(20)), ('IND_WIN', lambda: ind_win(21)),
    ('SH_SHUT_A', lambda: sh_shut(22, '#7d8f9b')), ('SH_SHUT_B', lambda: sh_shut(23, '#4c6f5d')), ('SH_SPICE', lambda: sh_open(24, '22927343', (0, 0, 1, 0.94))),
    ('SH_KIRANA', lambda: sh_open(25, '205174553', (0.05, 0.03, 0.95, 0.88), 1.05)), ('SH_SHOWROOM', lambda: sh_open(26, '6373743', (0.33, 0.02, 0.80, 0.42), 1.0)),
    ('SH_CRAFT', lambda: sh_open(27, '87571368', (0, 0, 0.72, 0.98), 1.15)), ('SH_BAGS', lambda: sh_open(28, '87571347', (0.02, 0, 0.98, 0.98), 0.95)),
    ('SH_SHOES', lambda: sh_open(29, '75315007', (0.03, 0.36, 0.86, 0.98), 1.15)), ('SH_BANGLES', lambda: sh_open(30, '64188533', (0, 0, 1, 0.98), 0.9)),
    ('SH_CLOTH', lambda: sh_open(31, '87571338', (0.05, 0.05, 0.95, 0.95), 1.3)), ('SH_PUPPETS', lambda: sh_open(32, '26162802', (0.02, 0.02, 0.72, 0.98), 1.0)),
    ('HV_MURAL_B', lambda: hv_mural(33, '93914050', (0.08, 0.08, 0.80, 0.90))), ('HV_MURAL_C', lambda: hv_mural(34, '93914061', (0.10, 0.08, 0.90, 0.92))),
    ('AD_A', lambda: advert(0)), ('AD_B', lambda: advert(1)),
    *[(f'SIGN_{k}', (lambda k=k: signs(k))) for k in range(6)]]

if __name__ == '__main__':
    COLS = 8
    rows = math.ceil(len(LAYERS) / COLS)
    A = Image.new('RGB', (COLS * AL, rows * AL))
    N = Image.new('RGB', (COLS * NL, rows * NL))
    G = Image.new('L', (COLS * NL, rows * NL))
    D = Image.new('L', (COLS * NL, rows * NL))
    for i, (name, make) in enumerate(LAYERS):
        l = make()
        x, y = i % COLS, i // COLS
        occl = np.clip((blur(l.h, 14) - l.h) * 2.2, 0, 0.4) + np.clip((blur(l.h, 4) - l.h) * 4, 0, 0.3)
        c = (l.c * (1 - occl[..., None].clip(0, 0.6))).clip(0, 1)
        A.paste(Image.fromarray((c * 255).astype(np.uint8)).resize((AL, AL), Image.LANCZOS), (x * AL, y * AL))
        # Height in metres, stored so that 0.2 is white and -0.6 is black.
        D.paste(Image.fromarray(solid(l.h).clip(0, 255).astype(np.uint8)).resize((NL, NL), Image.LANCZOS), (x * NL, y * NL))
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
        N.paste(Image.fromarray((n * 255).astype(np.uint8)).resize((NL, NL), Image.LANCZOS), (x * NL, y * NL))
        G.paste(Image.fromarray((l.e.clip(0, 1) * 255).astype(np.uint8)).resize((NL, NL), Image.LANCZOS), (x * NL, y * NL))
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
