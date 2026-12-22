"""Paints the building, road, and sign texture layers into public/textures.

Inputs: CC0 materials from Poly Haven in assets-src/materials.
Outputs: albedo.webp, surface.webp (normal xy + roughness), glow.webp, and src/world/layers.ts.
Run from the project root: python3 -I tools/bake_textures.py

A facade layer is one bay, 3.0 m wide, by one floor, 3.2 m tall. y runs down, so y=1 is the floor line.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

PH = Path('assets-src/materials')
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

    def put(self, m, color=None, h=None, dh=None, r=None, e=None, keep=0.0):
        """Paints a mask. keep is how much of the underlying texture detail shows through."""
        k = m[..., None]
        if color is not None:
            c = rgb(color) if isinstance(color, str) else np.asarray(color, np.float32)
            if keep:
                lum = self.c.mean(-1, keepdims=True)
                c = c * (1 - keep + keep * lum / max(0.05, float(lum.mean())))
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

    def poly(self, pts, **k):
        return self.put(self.mask(lambda d: d.polygon([(x * S * 2, y * S * 2) for x, y in pts], fill=255)), **k)

    def oval(self, cx, cy, rx, ry, **k):
        return self.put(self.mask(lambda d: d.ellipse([(cx - rx) * S * 2, (cy - ry) * S * 2, (cx + rx) * S * 2, (cy + ry) * S * 2], fill=255)), **k)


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


def plaster(seed, stain=0.35, name='painted_plaster_wall'):
    d = load(name, 'd')
    d = d / blur(d, 90).clip(0.05) * 0.93
    d = d.mean(-1, keepdims=True) * np.array([1.0, 0.985, 0.955], np.float32)
    f = fbm(seed, 3)[..., None]
    d = d * (1 - 0.07 * stain * (f > 0.45) * (f - 0.45) * 6)
    streak = noise((40, 2), seed + 9) * noise((9, 3), seed + 5)
    y = np.linspace(0, 1, S)[:, None]
    dark = (np.clip(streak - 0.42, 0, 1) * 0.85 * stain * (0.5 + 0.5 * np.cos(y * math.pi * 2)))[..., None]
    d = d * (1 - dark * np.array([0.7, 0.78, 0.9], np.float32))
    n = load(name, 'n')
    return Layer(d.clip(0, 1), h=(fbm(seed + 20, 8) - 0.5) * 0.004, n=n)


def flat(name, gain=1.0, tint=None, mean=None, sat=None):
    """A plain material layer from one Poly Haven texture."""
    d = load(name, 'd')
    d = d / (blur(d, 160).clip(0.03) / d.mean((0, 1))) ** 0.6
    if sat is not None:
        l = d.mean(-1, keepdims=True)
        d = l + (d - l) * sat
    if tint is not None:
        d = d.mean(-1, keepdims=True) / d.mean() * rgb(tint)
    if mean is not None:
        d = d * mean / d.mean()
    try:
        ao = load(name, 'a').mean(-1, keepdims=True)
    except FileNotFoundError:
        ao = 1
    return Layer((d * gain * (0.55 + 0.45 * ao)).clip(0, 1), r=load(name, 'r').mean(-1), n=load(name, 'n'))


def glass(l, m, tint='#1d2a33', e=1.0, curtains=True, seed=0):
    f = fbm(300 + seed, 3)
    c = rgb(tint) * (0.7 + 0.6 * f[..., None])
    l.put(m, c, h=-0.12, r=0.12, e=e)
    if curtains:
        x = np.linspace(0, 1, S)[None, :]
        fold = (0.5 + 0.5 * np.sin(x * 260)) * np.ones((S, 1))
        cl = m * (noise((3, 1), 77 + seed) > 0.55)
        l.put(cl * 0.55, rgb(['#8c3b35', '#b99a5e', '#4d6b78', '#a86f42'][seed % 4]) * (0.6 + 0.4 * fold[..., None]))


# ------------------------------------------------------------------ haveli facades
def border(l, x0, y0, x1, y1, color, w=0.012):
    for a in ((x0, y0, x1, y0 + w), (x0, y1 - w, x1, y1), (x0, y0, x0 + w, y1), (x1 - w, y0, x1, y1)):
        l.rect(*a, color=color, dh=0.0)


def floral_band(l, y, col1, col2, n=12, size=0.018):
    """A painted frieze of buds, common under eaves and sills."""
    for i in range(n):
        x = (i + 0.5) / n
        l.oval(x, y, size * 0.8, size, color=col1)
        l.oval(x, y - size * 0.3, size * 0.35, size * 0.5, color=col2)
        l.oval(x + 0.5 / n, y + size * 0.3, size * 0.3, size * 0.3, color=col2)


def mouldings(l, plinth=False):
    l.rect(0, 0, 1, 0.022, color='#e9dfc6', dh=0.10, keep=0.4)
    l.rect(0, 0.022, 1, 0.04, color='#cdbb95', dh=0.05, keep=0.4)
    l.rect(0, 0.965, 1, 1.0, color='#dccfae', dh=0.05, keep=0.4)


def arched_window(l, cx, w, top, bot, wood='#5b3524', closed=False, seed=0, cusps=5, frame='#efe6cf', sill=True):
    l.poly(arch(cx, w + 0.07, top - 0.035, bot + 0.02), color=frame, dh=0.035, keep=0.3)
    l.poly(arch(cx, w + 0.025, top - 0.012, bot), color='#a9834f', dh=-0.02, keep=0.3)
    m = l.poly(arch(cx, w, top, bot, cusps), color='#1a1512', h=-0.16, r=0.6, e=1.0)
    spring = top + (w / 2) * MW / MH
    if closed:
        half = l.mask(lambda d: d.rectangle([(cx - w / 2) * S * 2, spring * S * 2, (cx + w / 2) * S * 2, bot * S * 2], fill=255)) * m
        l.put(half, wood, h=-0.08, r=0.7, e=0.0)
        for s in (-1, 1):
            for k in range(3):
                y0 = spring + 0.02 + k * (bot - spring - 0.02) / 3
                l.rect(cx + s * w * 0.27 - w * 0.17, y0, cx + s * w * 0.27 + w * 0.17, y0 + (bot - spring) / 3 - 0.03, color=rgb(wood) * 0.72, dh=-0.02)
        l.rect(cx - 0.004, spring, cx + 0.004, bot, color='#1c1009', dh=-0.02)
    else:
        for s in (-1, 1):
            l.rect(cx + s * w * 0.41 - w * 0.09, spring, cx + s * w * 0.41 + w * 0.09, bot, color=wood, h=-0.03, r=0.7, e=0)
        l.rect(cx - w * 0.33, bot - 0.10, cx + w * 0.33, bot - 0.088, color='#30302c', h=-0.03, e=0)
        for i in range(7):
            x = cx - w * 0.31 + i * w * 0.62 / 6
            l.rect(x - 0.003, bot - 0.10, x + 0.003, bot, color='#30302c', h=-0.03, e=0)
    if sill:
        l.rect(cx - w / 2 - 0.06, bot, cx + w / 2 + 0.06, bot + 0.028, color='#e6dbbf', dh=0.09, keep=0.3)


def hv_win(seed, closed, wood):
    l = plaster(seed, 0.8)
    mouldings(l)
    l.rect(0.12, 0.13, 0.88, 0.92, color='#efe5cc', dh=0.012, keep=0.7)
    border(l, 0.14, 0.15, 0.86, 0.90, '#9c5a34', 0.008)
    border(l, 0.155, 0.165, 0.845, 0.885, '#40688c', 0.004)
    arched_window(l, 0.5, 0.36, 0.27, 0.80, wood=wood, closed=closed, seed=seed)
    for s in (-1, 1):
        l.oval(0.5 + s * 0.24, 0.28, 0.035, 0.035, color='#a8492f')
        l.oval(0.5 + s * 0.24, 0.28, 0.018, 0.018, color='#e0b45a')
    floral_band(l, 0.085, '#8f3b2a', '#3e6b52')
    return l


def hv_pair(seed):
    l = plaster(seed, 0.8)
    mouldings(l)
    for c in (0.27, 0.73):
        arched_window(l, c, 0.27, 0.30, 0.78, wood='#6b2f22', closed=(c > 0.5), seed=seed)
    l.rect(0.46, 0.2, 0.54, 0.85, color='#e9dfc6', dh=0.04, keep=0.4)
    floral_band(l, 0.09, '#2f5f86', '#b1532f', 14, 0.016)
    l.rect(0.0, 0.88, 1, 0.9, color='#a55c33')
    return l


def hv_jali(seed):
    l = plaster(seed, 0.7)
    mouldings(l)
    l.poly(arch(0.5, 0.62, 0.17, 0.88), color='#efe6cf', dh=0.03, keep=0.3)
    m = l.poly(arch(0.5, 0.52, 0.22, 0.84), color='#e5d9bb', h=-0.03, keep=0.3)
    y, x = np.mgrid[0:S, 0:S] / S
    n = 18
    u, v = x * n, y * n * MH / MW
    q = ((np.hypot((u % 1) - 0.5, (v % 1) - 0.5) < 0.33) | (np.hypot(((u + 0.5) % 1) - 0.5, ((v + 0.5) % 1) - 0.5) < 0.2)).astype(np.float32)
    l.put(blur(q, 1.2) * m, '#241b14', h=-0.1, r=0.8, e=0.8)
    return l


def hv_arcade(seed):
    """Open gallery: deep shade behind columns, with a balustrade."""
    l = plaster(seed, 0.6)
    mouldings(l)
    for c in (1 / 6, 0.5, 5 / 6):
        l.poly(arch(c, 0.285, 0.13, 0.965, 5), color='#2a2119', h=-0.6, r=0.9, e=0.7)
    y = np.linspace(0, 1, S)[:, None] * np.ones((1, S))
    deep = (l.h < -0.4).astype(np.float32)
    l.c = l.c * (1 - deep[..., None] * 0.0) + (deep * np.clip(y - 0.35, 0, 1) * 0.28)[..., None] * rgb('#c9a774')
    for x in (0, 1 / 3, 2 / 3, 1):
        l.rect(x - 0.026, 0.33, x + 0.026, 0.965, color='#dccfae', h=0.02, keep=0.2)
        l.rect(x - 0.04, 0.30, x + 0.04, 0.345, color='#e3d5b2', h=0.05, keep=0.3)
        l.rect(x - 0.036, 0.72, x + 0.036, 0.76, color='#d8c9a4', h=0.04)
    l.rect(0, 0.735, 1, 0.76, color='#efe5cb', h=0.05)
    m = l.rect(0, 0.76, 1, 0.94, color='#e6dabc', h=0.0)
    yy, xx = np.mgrid[0:S, 0:S] / S
    q = (np.hypot(((xx * 15) % 1) - 0.5, ((yy * 16) % 1) - 0.5) < 0.34).astype(np.float32)
    l.put(blur(q, 1) * m, '#4a3c2c', h=-0.08)
    return l


def elephant(d, cx, cy, s, face, fill):
    """Silhouette of a caparisoned elephant for painted murals."""
    f = lambda x, y: ((cx + face * x * s) * S * 2, (cy + y * s * MW / MH) * S * 2)
    d.ellipse([*sorted([f(-0.5, 0)[0], f(0.35, 0)[0]])[:1], f(0, -0.42)[1], *sorted([f(-0.5, 0)[0], f(0.35, 0)[0]])[1:], f(0, 0.22)[1]], fill=fill)
    d.ellipse([min(f(0.2, 0)[0], f(0.68, 0)[0]), f(0, -0.5)[1], max(f(0.2, 0)[0], f(0.68, 0)[0]), f(0, -0.02)[1]], fill=fill)
    d.polygon([f(0.56, -0.3), f(0.7, -0.2), f(0.74, 0.1), f(0.86, 0.3), f(0.8, 0.36), f(0.66, 0.2), f(0.56, -0.05)], fill=fill)
    for x in (-0.44, -0.24, 0.08, 0.24):
        d.polygon([f(x, 0), f(x + 0.15, 0), f(x + 0.14, 0.52), f(x + 0.01, 0.52)], fill=fill)
    d.polygon([f(-0.48, -0.15), f(-0.58, 0.25), f(-0.54, 0.25), f(-0.44, -0.05)], fill=fill)


def hv_mural(seed):
    l = plaster(seed, 0.75)
    mouldings(l)
    border(l, 0.06, 0.12, 0.94, 0.9, '#9c4a2c', 0.014)
    border(l, 0.085, 0.145, 0.915, 0.875, '#c99a3e', 0.007)
    f = 1 if seed % 2 else -1
    l.put(l.mask(lambda d: elephant(d, 0.5, 0.56, 0.42, f, 255)) * 0.92, '#55606e', keep=0.3)
    cx = 0.5 - f * 0.03
    l.poly([(cx - 0.12, 0.42), (cx + 0.1, 0.42), (cx + 0.13, 0.62), (cx - 0.15, 0.62)], color='#b3342b')
    border(l, cx - 0.12, 0.43, cx + 0.1, 0.61, '#e2b44c', 0.008)
    l.poly([(cx - 0.07, 0.42), (cx + 0.05, 0.42), (cx + 0.04, 0.35), (cx - 0.06, 0.35)], color='#d9a63c')
    l.poly([(cx - 0.09, 0.35), (cx + 0.07, 0.35), (cx - 0.01, 0.27)], color='#a3302a')
    l.oval(0.5 + f * 0.19, 0.46, 0.008, 0.008, color='#f3ead2')
    for i in range(9):
        x = 0.13 + i * 0.0925
        l.rect(x - 0.003, 0.77, x + 0.003, 0.85, color='#3d6b45')
        l.oval(x, 0.765, 0.016, 0.018, color='#c24a3b')
    return l


def hv_door(seed):
    l = plaster(seed, 0.9)
    mouldings(l)
    l.poly(arch(0.5, 0.74, 0.09, 1.0), color='#e9ddbf', dh=0.06, keep=0.3)
    l.poly(arch(0.5, 0.62, 0.14, 1.0), color='#b98f55', dh=-0.03, keep=0.3)
    m = l.poly(arch(0.5, 0.54, 0.18, 1.0, 7), color='#4b2b1b', h=-0.22, r=0.65)
    w = load('rough_wood', 'd').mean(-1, keepdims=True)
    l.c = l.c * (1 - m[..., None]) + (w / w.mean() * rgb('#5d3520')) * m[..., None]
    for i in range(6):
        for j in range(7):
            x, y = 0.27 + i * 0.092, 0.42 + j * 0.085
            l.oval(x, y, 0.009, 0.0085, color='#b08a4a', h=-0.17, r=0.4)
    l.rect(0.496, 0.33, 0.504, 1.0, color='#1d0f08', h=-0.25)
    for s in (-1, 1):
        l.oval(0.5 + s * 0.4, 0.22, 0.05, 0.05, color='#a8452c')
        l.oval(0.5 + s * 0.4, 0.22, 0.03, 0.03, color='#e3b753')
    return l


def hv_blank(seed):
    l = plaster(seed, 1.0)
    mouldings(l)
    l.poly(arch(0.5, 0.18, 0.42, 0.62, 3), color='#cdbd97', h=-0.05, keep=0.4)
    return l


# ------------------------------------------------------------------ modern facades
def grille(l, x0, y0, x1, y1, n=6, col='#e8e6e0', h=0.01):
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        l.rect(x - 0.003, y0, x + 0.003, y1, color=col, h=h, e=0)
    for j in range(5):
        y = y0 + (y1 - y0) * j / 4
        l.rect(x0, y - 0.003, x1, y + 0.003, color=col, h=h, e=0)


def slab(l):
    l.rect(0, 0, 1, 0.035, color='#d8d5cc', dh=0.03, keep=0.6)


def md_win(seed, wood='#4e6f6b', chhajja=True):
    l = plaster(seed, 0.55)
    slab(l)
    l.rect(0.24, 0.29, 0.76, 0.71, color='#efece4', dh=0.03, keep=0.3)
    glass(l, l.mask(lambda d: d.rectangle([0.27 * S * 2, 0.31 * S * 2, 0.73 * S * 2, 0.69 * S * 2], fill=255)), seed=seed)
    for x in (0.27, 0.42, 0.57, 0.715):
        l.rect(x, 0.31, x + 0.015, 0.69, color=wood, h=-0.05, r=0.6, e=0)
    l.rect(0.27, 0.43, 0.73, 0.443, color=wood, h=-0.05, e=0)
    grille(l, 0.27, 0.45, 0.73, 0.69, 9)
    if chhajja:
        l.rect(0.2, 0.235, 0.8, 0.27, color='#dedbd2', h=0.3, keep=0.5)
        m = l.rect(0.2, 0.27, 0.8, 0.31, dh=0)
        l.c *= 1 - 0.45 * m[..., None]
    return l


def md_slide(seed):
    l = plaster(seed, 0.4)
    slab(l)
    glass(l, l.mask(lambda d: d.rectangle([0.14 * S * 2, 0.26 * S * 2, 0.86 * S * 2, 0.7 * S * 2], fill=255)), '#24343a', seed=seed)
    for x in (0.14, 0.5, 0.845):
        l.rect(x - 0.005, 0.26, x + 0.018, 0.7, color='#c9ccce', h=-0.04, r=0.35, e=0)
    for y in (0.26, 0.685):
        l.rect(0.14, y, 0.86, y + 0.016, color='#c9ccce', h=-0.04, r=0.35, e=0)
    l.rect(0.1, 0.71, 0.9, 0.735, color='#5a4a42', h=0.05, r=0.4)
    l.rect(0.06, 0.2, 0.94, 0.225, color='#cfcac0', h=0.25, keep=0.5)
    m = l.rect(0.06, 0.225, 0.94, 0.27, dh=0)
    l.c *= 1 - 0.4 * m[..., None]
    return l


def md_balc(seed):
    l = plaster(seed, 0.4)
    slab(l)
    glass(l, l.mask(lambda d: d.rectangle([0.12 * S * 2, 0.2 * S * 2, 0.42 * S * 2, 0.97 * S * 2], fill=255)), seed=seed)
    grille(l, 0.12, 0.2, 0.42, 0.97, 5, '#8a6a4c')
    l.rect(0.55, 0.32, 0.9, 0.68, color='#eae7df', dh=0.03)
    glass(l, l.mask(lambda d: d.rectangle([0.575 * S * 2, 0.34 * S * 2, 0.875 * S * 2, 0.66 * S * 2], fill=255)), seed=seed + 1)
    grille(l, 0.575, 0.34, 0.875, 0.66, 5)
    return l


def md_door(seed):
    l = plaster(seed, 0.6)
    slab(l)
    l.rect(0.27, 0.23, 0.63, 1, color='#d9d3c6', dh=0.04)
    w = load('rough_wood', 'd').mean(-1, keepdims=True)
    m = l.rect(0.3, 0.26, 0.6, 1, color='#6a3f28', h=-0.08, r=0.5)
    l.c = l.c * (1 - m[..., None]) + (w / w.mean() * rgb('#6e4028')) * m[..., None]
    for y in (0.32, 0.55, 0.78):
        l.rect(0.335, y, 0.565, y + 0.17, dh=-0.02, color='#573220', keep=0.4)
    l.oval(0.57, 0.64, 0.012, 0.012, color='#c9a552', h=-0.03, r=0.3)
    l.rect(0.7, 0.36, 0.92, 0.62, color='#ece8dd', dh=0.02)
    glass(l, l.mask(lambda d: d.rectangle([0.715 * S * 2, 0.375 * S * 2, 0.905 * S * 2, 0.605 * S * 2], fill=255)), seed=seed)
    grille(l, 0.715, 0.375, 0.905, 0.605, 4)
    for i, c in enumerate(['#d8772e', '#4a7a35'] * 6):
        l.oval(0.3 + i * 0.027, 0.245 + 0.012 * math.sin(i), 0.014, 0.016, color=c, h=0.05)
    return l


def md_blank(seed):
    l = plaster(seed, 0.9)
    slab(l)
    l.rect(0.8, 0, 0.83, 1, color='#b9b2a4', h=0.06, r=0.5)
    for y in (0.2, 0.7):
        l.rect(0.79, y, 0.84, y + 0.02, color='#8d877b', h=0.08)
    return l


def ap_win(seed):
    l = md_win(seed, '#d9dadb')
    l.rect(0.79, 0.55, 0.98, 0.72, color='#e4e4e0', h=0.28, r=0.5)
    l.oval(0.865, 0.635, 0.055, 0.052, color='#3c4042', h=0.2)
    for i in range(5):
        l.oval(0.865, 0.635, 0.05 - i * 0.01, 0.047 - i * 0.0095, color='#8b8f90' if i % 2 else '#33373a', h=0.21)
    m = l.rect(0.8, 0.72, 0.97, 0.95, dh=0)
    l.c *= 1 - 0.25 * m[..., None] * (noise((30, 2), seed)[..., None])
    return l


def of_glass(seed, tint='#1f3a46'):
    l = Layer(np.ones((S, S, 3)) * rgb('#b9bec0'))
    for i in range(3):
        for j in range(2):
            x0, y0 = i / 3 + 0.008, 0.02 + j * 0.42
            m = l.mask(lambda d: d.rectangle([x0 * S * 2, y0 * S * 2, (x0 + 1 / 3 - 0.016) * S * 2, (y0 + 0.4) * S * 2], fill=255))
            f = rng.uniform(0.75, 1.25)
            l.put(m, np.clip(rgb(tint) * f, 0, 1), h=-0.02, r=0.06, e=0.9 if rng.random() < 0.7 else 0.1)
    l.rect(0, 0.86, 1, 1, color='#a7adb0', h=0.01, r=0.35)
    return l


def of_strip(seed):
    l = plaster(seed, 0.3)
    glass(l, l.mask(lambda d: d.rectangle([0, 0.3 * S * 2, S * 2, 0.72 * S * 2], fill=255)), '#20333d', curtains=False, seed=seed)
    for i in range(4):
        l.rect(i / 4 - 0.008, 0.3, i / 4 + 0.008, 0.72, color='#d5d7d7', h=-0.03, r=0.35, e=0)
    l.rect(0, 0.25, 1, 0.3, color='#c8c4ba', h=0.12)
    l.rect(0, 0.72, 1, 0.75, color='#c8c4ba', h=0.06)
    return l


def ind_win(seed):
    l = flat('red_brick', mean=0.42)
    l.rect(0, 0, 1, 0.05, color='#a8a398', h=0.05)
    l.rect(0.15, 0.3, 0.85, 0.62, color='#8a8578', h=0.02)
    for i in range(5):
        for j in range(3):
            x0, y0 = 0.17 + i * 0.133, 0.32 + j * 0.095
            l.rect(x0, y0, x0 + 0.122, y0 + 0.085, color=rgb('#39454a') * rng.uniform(0.7, 1.5), h=-0.05, r=0.2, e=0.5)
    return l


# ------------------------------------------------------------------ shops
def shop_frame(l):
    l.rect(0, 0, 1, 0.04, color='#cfc9bb', dh=0.04)
    l.rect(0, 0.04, 0.045, 1, color='#c9c2b2', h=0.05, keep=0.4)
    l.rect(0.955, 0.04, 1, 1, color='#c9c2b2', h=0.05, keep=0.4)


def sh_shut(seed, col):
    l = plaster(seed, 0.8)
    s = load('painted_metal_shutter', 'd').mean(-1, keepdims=True)
    m = l.rect(0.05, 0.16, 0.95, 0.985, h=-0.12, r=0.5)
    y = np.linspace(0, 1, S)[:, None]
    l.h += m * 0.008 * np.sin(y * 2 * math.pi * 46)
    grime = 0.75 + 0.4 * fbm(seed + 3, 3)[..., None]
    l.c = l.c * (1 - m[..., None]) + s / s.mean() * rgb(col) * grime * m[..., None]
    l.rect(0.05, 0.95, 0.95, 0.985, color='#4b4f52', h=-0.08, r=0.5)
    l.oval(0.5, 0.9, 0.018, 0.016, color='#23262a', h=-0.05)
    shop_frame(l)
    return l


def sh_open(seed, kind):
    l = plaster(seed, 0.8)
    m = l.rect(0.05, 0.13, 0.95, 1, color='#2b221a', h=-0.5, r=0.8, e=0.9)
    y, x = np.mgrid[0:S, 0:S] / S
    lit = np.exp(-((x - 0.5) ** 2 + (y - 0.3) ** 2) * 7)[..., None]
    l.c += m[..., None] * lit * rgb('#8a6a42') * 0.8
    R = np.random.default_rng(seed)
    bright = ['#c8322d', '#e08a1e', '#2d6fa8', '#2f8a4e', '#d9b832', '#a63a7c', '#e8e0cc', '#6c3f91', '#df5a3c', '#1f9a96']
    pick = lambda: bright[R.integers(len(bright))]
    if kind == 'textile':
        for i in range(9):
            x0 = 0.07 + i * 0.097
            c = rgb(pick())
            b = R.uniform(0.6, 0.86)
            l.rect(x0, 0.16, x0 + 0.088, b, color=c, h=-0.2 + 0.05 * (i % 2), e=0.6)
            for j in range(12):
                yy = 0.18 + j * 0.055
                if yy < b - 0.02:
                    for k in range(3):
                        l.oval(x0 + 0.018 + k * 0.027, yy + 0.02 * (k % 2), 0.006, 0.007, color=np.clip(c + 0.45, 0, 1))
            l.rect(x0, b - 0.03, x0 + 0.088, b, color='#d9b455')
        for i in range(12):
            for j in range(3):
                l.rect(0.07 + i * 0.072, 0.87 + j * 0.035, 0.137 + i * 0.072, 0.9 + j * 0.035, color=pick(), h=-0.1)
    elif kind == 'kirana':
        for j in range(5):
            yy = 0.2 + j * 0.105
            l.rect(0.06, yy + 0.085, 0.94, yy + 0.097, color='#8a6a45', h=-0.3)
            xx = 0.07
            while xx < 0.9:
                w = R.uniform(0.025, 0.06)
                hh = R.uniform(0.045, 0.08)
                l.rect(xx, yy + 0.085 - hh, xx + w * 0.92, yy + 0.085, color=pick(), h=-0.28, e=0.7)
                xx += w
        l.rect(0.05, 0.74, 0.95, 1, color='#9a7d55', h=-0.05, r=0.5)
        for i in range(8):
            l.oval(0.12 + i * 0.108, 0.745, 0.045, 0.035, color=['#c98a3d', '#7a4a28', '#d8c178', '#a83a28', '#5f7a35', '#e2d6b0'][i % 6], h=0.0)
        for i in range(14):
            l.rect(0.08 + i * 0.062, 0.13, 0.12 + i * 0.062, 0.2 + 0.03 * (i % 3), color=pick(), h=-0.05)
    elif kind == 'showroom':
        g = l.rect(0.05, 0.13, 0.95, 1, color='#3a4448', h=-0.1, r=0.08, e=1)
        l.c += g[..., None] * np.exp(-((y - 0.3) ** 2) * 14)[..., None] * rgb('#b8a98a') * 0.7
        for i in range(3):
            c = 0.2 + i * 0.3
            l.oval(c, 0.42, 0.03, 0.032, color='#d8b996')
            l.poly([(c - 0.07, 0.48), (c + 0.07, 0.48), (c + 0.05, 0.66), (c + 0.1, 0.93), (c - 0.1, 0.93), (c - 0.05, 0.66)], color=pick())
        for xx in (0.05, 0.35, 0.65, 0.94):
            l.rect(xx, 0.13, xx + 0.012, 1, color='#c7cacb', h=0, r=0.3, e=0)
    elif kind == 'craft':
        for i in range(6):
            for j in range(3):
                x0, y0 = 0.08 + i * 0.145, 0.17 + j * 0.17
                l.rect(x0, y0, x0 + 0.125, y0 + 0.14, color='#6b4326', h=-0.2)
                l.rect(x0 + 0.012, y0 + 0.012, x0 + 0.113, y0 + 0.128, color=pick(), h=-0.21, e=0.7)
                l.oval(x0 + 0.062, y0 + 0.07, 0.03, 0.038, color=pick())
        for i in range(7):
            c = 0.12 + i * 0.125
            l.poly([(c - 0.035, 0.98), (c + 0.035, 0.98), (c + 0.02, 0.83), (c - 0.02, 0.83)], color=pick(), h=-0.05)
            l.oval(c, 0.805, 0.018, 0.02, color='#c9955e', h=-0.05)
            l.oval(c, 0.788, 0.022, 0.012, color=pick(), h=-0.04)
        for i in range(16):
            l.oval(0.08 + i * 0.056, 0.145 + 0.01 * (i % 2), 0.014, 0.014, color=pick(), h=0)
    else:  # food stall
        l.rect(0.05, 0.13, 0.95, 0.6, color='#d9cbb0', h=-0.4, e=1.0)
        for i in range(15):
            for j in range(7):
                border(l, 0.05 + i * 0.06, 0.13 + j * 0.067, 0.11 + i * 0.06, 0.197 + j * 0.067, '#b8a888', 0.002)
        l.rect(0.12, 0.2, 0.42, 0.46, color='#8f1f1c', h=-0.35)
        for j in range(6):
            l.rect(0.15, 0.235 + j * 0.035, 0.15 + R.uniform(0.12, 0.24), 0.247 + j * 0.035, color='#f1d77a')
        l.rect(0.05, 0.64, 0.95, 1, color='#a9aeb0', h=-0.05, r=0.3)
        l.rect(0.05, 0.62, 0.95, 0.65, color='#d8dcdd', h=0, r=0.25)
        for i in range(5):
            l.oval(0.16 + i * 0.17, 0.6, 0.065, 0.035, color=['#d08a2c', '#e6b85a', '#b5531f', '#f0e2c0', '#7d3f1d'][i], h=0.05)
    shop_frame(l)
    return l


# ------------------------------------------------------------------ roads
def road(kind):
    l = flat('asphalt_02' if kind != 'old' else 'asphalt_04', mean=0.30 if kind != 'old' else 0.40, sat=0.5)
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
        l.c = l.c * (1 - 0.28 * blur(patch, 3)[..., None])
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


LAYERS = [
    ('ROAD_TWO', lambda: road('two')), ('ROAD_ONE', lambda: road('one')), ('ROAD_OLD', lambda: road('old')), ('ZEBRA', lambda: road('zebra')),
    ('ASPHALT', lambda: flat('asphalt_02', mean=0.30, sat=0.5)), ('PAVER', lambda: flat('stone_pavers', tint='#a89a86')), ('COBBLE', lambda: flat('cobblestone_floor_08', tint='#a39a8b')),
    ('DIRT', lambda: flat('dry_ground_rocks', tint='#b39468')), ('GRASS', lambda: flat('withered_grass', tint='#a89a62')), ('LUSH', lambda: flat('leafy_grass', tint='#728244')),
    ('ROCK', lambda: flat('rock_face_03', tint='#9b8264')), ('FARM', lambda: flat('farm_soil', tint='#97784f')), ('CONCRETE', lambda: flat('concrete_wall_008', tint='#b5b0a4')),
    ('GRAVEL', lambda: flat('gravel_floor_02', tint='#9f968a')), ('SAND', lambda: flat('sand_01', tint='#c4ad80')),
    ('PLASTER', lambda: plaster(1, 0.35)), ('PLASTER_WORN', lambda: plaster(2, 1.3)), ('BRICK', lambda: flat('red_brick', mean=0.42)),
    ('ASHLAR', lambda: flat('sandstone_blocks_08', tint='#d8cbb0')), ('RUBBLE', lambda: flat('rustic_stone_wall', tint='#a69a86')), ('MARBLE', lambda: flat('marble_01', tint='#e6e2d8')),
    ('TIN', lambda: flat('corrugated_iron_02', tint='#a9adae')), ('WOOD', lambda: flat('rough_wood', tint='#8a6545')), ('BARK', lambda: flat('bark_brown_02', tint='#7d6a55')),
    ('PALM', lambda: flat('palm_bark', tint='#8f8372')), ('ROOF_TILE', lambda: flat('clay_roof_tiles_02', mean=0.36)), ('WHITE', lambda: paint('#efeeea')), ('PAINT', lambda: paint('#e8e6dc')),
    ('STRIPE', lambda: cloth('stripe')), ('BANDHANI', lambda: cloth('dots')),
    ('HV_WIN', lambda: hv_win(3, False, '#6b2f22')), ('HV_WIN_SHUT', lambda: hv_win(4, True, '#2f7068')), ('HV_PAIR', lambda: hv_pair(5)), ('HV_JALI', lambda: hv_jali(6)),
    ('HV_ARCADE', lambda: hv_arcade(7)), ('HV_MURAL', lambda: hv_mural(8)), ('HV_DOOR', lambda: hv_door(9)), ('HV_BLANK', lambda: hv_blank(10)),
    ('MD_WIN', lambda: md_win(12)), ('MD_WIN_B', lambda: md_win(13, '#7a4a2c')), ('MD_SLIDE', lambda: md_slide(14)), ('MD_BALC', lambda: md_balc(15)), ('MD_DOOR', lambda: md_door(16)),
    ('MD_BLANK', lambda: md_blank(17)), ('AP_WIN', lambda: ap_win(18)), ('OF_GLASS', lambda: of_glass(19)), ('OF_STRIP', lambda: of_strip(20)), ('IND_WIN', lambda: ind_win(21)),
    ('SH_SHUT_A', lambda: sh_shut(22, '#7d8f9b')), ('SH_SHUT_B', lambda: sh_shut(23, '#4e7a5b')), ('SH_TEXTILE', lambda: sh_open(24, 'textile')), ('SH_KIRANA', lambda: sh_open(25, 'kirana')),
    ('SH_SHOWROOM', lambda: sh_open(26, 'showroom')), ('SH_CRAFT', lambda: sh_open(27, 'craft')), ('SH_FOOD', lambda: sh_open(28, 'food')),
    *[(f'SIGN_{k}', (lambda k=k: signs(k))) for k in range(6)]]

if __name__ == '__main__':
    COLS = 8
    rows = math.ceil(len(LAYERS) / COLS)
    A = Image.new('RGB', (COLS * AL, rows * AL))
    N = Image.new('RGB', (COLS * NL, rows * NL))
    G = Image.new('L', (COLS * NL, rows * NL))
    for i, (name, make) in enumerate(LAYERS):
        l = make()
        x, y = i % COLS, i // COLS
        occl = np.clip((blur(l.h, 14) - l.h) * 6, 0, 0.55) + np.clip((blur(l.h, 4) - l.h) * 6, 0, 0.35)
        c = (l.c * (1 - occl[..., None].clip(0, 0.75))).clip(0, 1)
        A.paste(Image.fromarray((c * 255).astype(np.uint8)).resize((AL, AL), Image.LANCZOS), (x * AL, y * AL))
        h = blur(l.h, 1.6)
        gx = (np.roll(h, -2, 1) - np.roll(h, 2, 1)) / (4 * MW / S)
        gy = (np.roll(h, -2, 0) - np.roll(h, 2, 0)) / (4 * MH / S)
        nx, ny = -gx * 0.6, gy * 0.6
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
    ts = ['// Generated by tools/bake_textures.py. Do not edit by hand.', f'export const ATLAS = {{ cols: {COLS}, count: {len(LAYERS)}, albedo: {AL}, surface: {NL} }}', '', '/** Index of each texture layer in the shared texture arrays. */', 'export const L = {']
    ts += [f'  {n}: {i},' for i, (n, _) in enumerate(LAYERS)]
    ts[-1] = ts[-1].rstrip(',')
    ts += ['} as const', '']
    Path('src/world').mkdir(parents=True, exist_ok=True)
    Path('src/world/layers.ts').write_text('\n'.join(ts))
    print(len(LAYERS), 'layers', [(p.name, p.stat().st_size // 1024) for p in OUT.iterdir()])
