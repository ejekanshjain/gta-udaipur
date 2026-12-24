"""Stage 4 of the people bake. Paints one colour atlas and one tint mask per look.

Reads avatar textures from assets-src/people/tex and the meshes from tools/bake_people_mesh.mjs.
Writes public/people/<look>.webp, <look>.mask.webp, and <look>.normal.webp for looks that ask for one.

Usage: python3 tools/bake_people_textures.py [look ...]
"""

import json
import os
import struct
import sys
from multiprocessing import Pool

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_people_folds as cloth_folds

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, 'assets-src/people/tex')
CACHE = os.path.join(ROOT, 'node_modules/.cache/people')
OUT = os.path.join(ROOT, 'public/people')
SPEC = json.load(open(os.path.join(CACHE, 'looks.json')))
BONES = SPEC['bones']
FACE = SPEC['face']
NECK = SPEC['neck']


def rgb(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / np.float32(255)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def resize(a, w, h, how=Image.BILINEAR):
    """Resizes a float image or mask."""
    if a.ndim == 3:
        return np.dstack([resize(a[..., k], w, h, how) for k in range(a.shape[2])])
    return np.asarray(Image.fromarray(np.ascontiguousarray(a, np.float32)).resize((w, h), how))


def blur(a, r):
    """Gaussian blur of a float image or mask. Wide blurs run on a reduced copy."""
    a = np.asarray(a, np.float32)
    h, w = a.shape[:2]
    f = int(r / 2.5)
    if f > 1 and min(h, w) > f * 4:
        return resize(blur(resize(a, w // f, h // f, Image.BOX), r / f), w, h)
    n = max(1, int(np.ceil(r * 2.6)))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2).astype(np.float32)
    k /= k.sum()
    for axis in (0, 1):
        p = np.pad(a, [(n, n) if i == axis else (0, 0) for i in range(a.ndim)], mode='edge')
        o = np.zeros_like(a)
        for i, v in enumerate(k):
            o += v * (p[i : i + h] if axis == 0 else p[:, i : i + w])
        a = o
    return a


def noise(h, w, cell, seed=1):
    """Soft value noise between 0 and 1."""
    g = np.random.default_rng(seed).random((h // cell + 3, w // cell + 3), np.float32)
    im = Image.fromarray(g).resize(((w // cell + 3) * cell, (h // cell + 3) * cell), Image.BICUBIC)
    return np.clip(np.asarray(im)[:h, :w], 0, 1)


def grid(h, w):
    """Row and column of each texel, from 0 to 1."""
    return np.mgrid[0:h, 0:w].astype(np.float32) / np.array([h, w], np.float32)[:, None, None]


def load_tex(avatar, part, size=None):
    d = os.path.join(TEX, f'{avatar}__{part}.webp')
    im = Image.open(d).convert('RGBA')
    if size and im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def unpack(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[:4])[0]
    meta = json.loads(b[4 : 4 + n])
    kinds = {'f32': np.float32, 'i16': np.int16, 'u16': np.uint16, 'u32': np.uint32, 'u8': np.uint8, 'i8': np.int8}
    return {k: np.frombuffer(b, kinds[t], c, 4 + n + at) for k, (t, at, c) in meta['arrays'].items()}


# Cloth prints. Every print takes centimetre coordinates and returns colour.


def rnd(i, j, seed=0.0):
    """A steady random number between 0 and 1 for each cell of a grid."""
    v = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453
    return v - np.floor(v)


def wobble(x, y, cell, seed=0.0):
    """Smooth noise in centimetre space, so a print keeps its shape on any tile size."""
    gx, gy = np.floor(x / cell), np.floor(y / cell)
    fx, fy = x / cell - gx, y / cell - gy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = rnd(gx, gy, seed), rnd(gx + 1, gy, seed)
    c, d = rnd(gx, gy + 1, seed), rnd(gx + 1, gy + 1, seed)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


def lay(o, k, col):
    k = np.clip(k, 0, 1)[..., None]
    return o * (1 - k) + col * k


def ground(x, y, c, depth=0.16):
    """Hand-dyed cloth: the dye takes a little unevenly."""
    return rgb(c) * (1 - depth / 2 + depth * wobble(x, y, 9, 3))[..., None]


def stripes_diag(p, q, cols):
    """Leheriya stripes along p: bands of uneven width with pale resist lines where the cloth was bound."""
    widths = np.array([1.5, 0.55, 0.95, 0.55, 1.25, 0.8])
    edges = np.concatenate([[0], np.cumsum(widths)])
    p = p + 0.16 * np.sin(q * 0.55) + 0.3 * (wobble(p, q, 3.1, 5) - 0.5)
    f = p % edges[-1]
    i = np.clip(np.searchsorted(edges, f, side='right') - 1, 0, len(widths) - 1)
    turn = np.floor(p / edges[-1]).astype(int)
    out = np.stack(cols)[(i + turn * len(widths)) % len(cols)]
    d = np.minimum(f - edges[i], edges[i + 1] - f)
    line = smooth(0.0, 0.11, d)
    return out, line


def leheriya(x, y, c):
    """Tie-dyed diagonal stripes of Rajasthan, as worn in turbans, odhnis, and sarees."""
    cols = [rgb(q) for q in c]
    p, q = (x + y) * 0.7071, (x - y) * 0.7071
    out, line = stripes_diag(p, q, cols)
    dye = 0.9 + 0.2 * wobble(x, y, 6, 9)
    crinkle = 1 + 0.05 * np.sin(q * 7.0 + 2 * np.sin(p * 0.7))
    pale = np.array([0.95, 0.9, 0.78])
    return (out * (0.5 + 0.5 * line[..., None]) + pale * 0.42 * (1 - line[..., None])) * (dye * crinkle)[..., None]


def mothra(x, y, c):
    """Leheriya tied twice, so the stripes cross into small checks."""
    cols = [rgb(q) for q in c]
    p, q = (x + y) * 0.7071, (x - y) * 0.7071
    a, la = stripes_diag(p, q, cols)
    b, lb = stripes_diag(q + 3.3, p, cols[::-1])
    line = (la * lb)[..., None]
    pale = np.array([0.95, 0.9, 0.78])
    out = np.sqrt(np.clip(a * b, 0, 1))
    return (out * (0.5 + 0.5 * line) + pale * 0.45 * (1 - line)) * (0.9 + 0.2 * wobble(x, y, 6, 9))[..., None]


def bandhani(x, y, c):
    """Tied dots on a dyed ground: each dot is a pale ring with a speck of dye in the middle."""
    dot = rgb(c[1])
    alt = rgb(c[2]) if len(c) > 2 else dot
    s = 1.1
    gx, gy = np.floor(x / s), np.floor(y / s)
    jx, jy = rnd(gx, gy, 1) - 0.5, rnd(gx, gy, 2) - 0.5
    d = np.hypot(x / s - gx - 0.5 + jx * 0.22, y / s - gy - 0.5 + jy * 0.22)
    big = 14
    u, v = gx % big - big / 2, gy % big - big / 2
    dia = np.abs(u) + np.abs(v)
    # A second lattice half a repeat away fills the corners with small flowers.
    u2, v2 = (gx + big / 2) % big - big / 2, (gy + big / 2) % big - big / 2
    dia2 = np.abs(u2) + np.abs(v2)
    on = (dia == 6) | (dia == 3) | (dia == 0) | (dia2 == 2) | (dia2 == 0) | ((dia == 7) & ((gx + gy) % 2 == 0))
    r = 0.36 + 0.07 * rnd(gx, gy, 3)
    ring = smooth(r, r - 0.14, d) * (0.3 + 0.7 * smooth(0.05, 0.16, d))
    halo = smooth(r + 0.2, r, d) * 0.16
    o = ground(x, y, c[0], 0.22)
    o = lay(o, halo * on, dot)
    col = np.where((dia <= 3)[..., None] | (dia2 == 0)[..., None], alt, dot)
    return lay(o, ring * on, col)


def petals(u, v, n, size, turn=0.0):
    """Distance outside a flower of n round petals."""
    r, t = np.hypot(u, v), np.arctan2(v, u) + turn
    return r - size * (0.45 + 0.55 * np.abs(np.cos(t * n / 2)) ** 0.8)


def block(x, y, c):
    """Sanganeri hand-block: small flower sprigs in a half-drop, each filled first and outlined with a second block."""
    a = rgb(c[1])
    b = rgb(c[2]) if len(c) > 2 else a
    s = 3.7
    row = np.floor(y / s)
    col = np.floor(x / s + 0.5 * (row % 2))
    flip = np.where(rnd(col, row, 4) > 0.5, 1.0, -1.0)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s * flip
    v = (y / s - row - 0.5) * s
    o = ground(x, y, c[0], 0.1)
    line = rgb(c[0]) * 0.3
    f = petals(u, v + 0.55, 5, 0.78, 1.57)
    stem = np.abs(u - 0.3 * np.sin((v - 0.2) * 1.5))
    stalk = smooth(0.11, 0.04, stem) * (v > 0.1) * (v < 1.5)
    leaf = np.minimum(np.hypot((u - 0.55) * 1.0, (v - 0.75) * 2.1), np.hypot((u + 0.3) * 1.0, (v - 1.15) * 2.1)) - 0.36
    bud = np.hypot(u + 1.15, v + 0.2) - 0.2
    o = lay(o, np.maximum(stalk, smooth(0.08, 0.0, leaf)), b)
    o = lay(o, smooth(0.08, 0.0, f), a)
    o = lay(o, smooth(0.08, 0.0, bud), a)
    # The outline block never sits exactly on the fill.
    off = 0.07
    f2 = petals(u - off, v + 0.55 - off, 5, 0.78, 1.57)
    o = lay(o, smooth(0.09, 0.03, np.abs(f2)) * 0.75, line)
    o = lay(o, smooth(0.09, 0.03, np.abs(leaf - 0.02)) * 0.5, line)
    o = lay(o, smooth(0.1, 0.0, np.hypot(u - off, v + 0.55 - off) - 0.2), b)
    return o


def buti(x, y, c):
    """Small mango motifs that lean left and right on alternate rows."""
    a = rgb(c[1])
    b = rgb(c[2]) if len(c) > 2 else a
    s = 3.1
    row = np.floor(y / s)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s * np.where(row % 2 == 0, 1.0, -1.0)
    v = (y / s - row - 0.5) * s
    # A drop whose tip curls to one side.
    bend = u + 0.35 * np.clip(-v, 0, 1.2) ** 2
    drop = np.hypot(bend * (1 + 0.55 * np.clip(-v, -1, 1)), v * 0.82) - 0.62
    o = ground(x, y, c[0], 0.1)
    o = lay(o, smooth(0.07, 0.0, drop), a)
    o = lay(o, smooth(0.07, 0.0, np.abs(drop + 0.2) - 0.045), rgb(c[0]))
    o = lay(o, smooth(0.07, 0.0, np.hypot(u, v - 0.12) - 0.14), b)
    o = lay(o, smooth(0.06, 0.0, np.hypot(np.abs(u) - s / 2, np.abs(v) - s / 2 + 0.0) - 0.16), b)
    return o


def jaal(x, y, c):
    """A trellis of curving vines with a flower in every opening."""
    a = rgb(c[1])
    b = rgb(c[2]) if len(c) > 2 else a
    s = 4.4
    row = np.floor(y / s)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s
    v = (y / s - row - 0.5) * s
    vine = np.abs(np.abs(u) - s / 4 - s / 4 * np.cos(v / s * 2 * np.pi))
    o = ground(x, y, c[0], 0.1)
    o = lay(o, smooth(0.16, 0.06, vine), b)
    o = lay(o, smooth(0.08, 0.0, petals(u, v, 6, 0.72)), a)
    o = lay(o, smooth(0.08, 0.0, np.hypot(u, v) - 0.2), b)
    return o


def dabu(x, y, c):
    """Mud-resist indigo: pale dots and wavy lines that the dye left out."""
    pale = rgb(c[1])
    s = 2.6
    row = np.floor(y / s)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s
    v = (y / s - row - 0.5) * s
    r = np.hypot(u, v)
    o = ground(x, y, c[0], 0.3)
    k = np.maximum(smooth(0.1, 0.02, np.abs(r - 0.62)), smooth(0.24, 0.14, r))
    k = np.maximum(k, smooth(0.14, 0.05, np.hypot(np.abs(u) - s / 2, np.abs(v) - s / 2)))
    # Mud cracks let a little dye through.
    crack = 0.72 + 0.28 * smooth(0.3, 0.55, wobble(x, y, 0.7, 7))
    return lay(o, k * crack, pale)


def ajrakh(x, y, c):
    """Stars inside circles in madder red and indigo, with pale outlines."""
    a = rgb(c[1])
    pale = rgb(c[2]) if len(c) > 2 else np.array([0.86, 0.8, 0.66], np.float32)
    s = 4.2
    u, v = (x / s % 1 - 0.5) * s, (y / s % 1 - 0.5) * s
    r = np.hypot(u, v)
    star = np.minimum(np.maximum(np.abs(u), np.abs(v)), (np.abs(u) + np.abs(v)) * 0.7071) - 0.95
    o = ground(x, y, c[0], 0.2)
    o = lay(o, smooth(0.08, 0.0, r - 1.75), a)
    o = lay(o, smooth(0.08, 0.0, star), rgb(c[0]))
    for d in (np.abs(r - 1.75), np.abs(star), np.abs(r - 0.3)):
        o = lay(o, smooth(0.11, 0.03, d), pale)
    corner = np.hypot(np.abs(u) - s / 2, np.abs(v) - s / 2)
    o = lay(o, smooth(0.08, 0.0, corner - 0.55), a)
    o = lay(o, smooth(0.11, 0.03, np.abs(corner - 0.55)), pale)
    return o


def doria(x, y, c):
    """Kota doria: sheer cotton woven in small squares, with an optional second colour as a far wider check."""
    o = ground(x, y, c[0], 0.06)
    s = 0.72
    k = np.maximum(smooth(0.16, 0.06, np.abs(x / s % 1 - 0.5)), smooth(0.16, 0.06, np.abs(y / s % 1 - 0.5)))
    o = lay(o, k * 0.3, np.array([1.0, 0.98, 0.93], np.float32))
    if len(c) > 1:
        w = 6.5
        k = np.maximum(smooth(0.035, 0.02, np.abs(x / w % 1 - 0.5)), smooth(0.035, 0.02, np.abs(y / w % 1 - 0.5)))
        o = lay(o, k * 0.45, rgb(c[1]))
    return o


def zari(x, y, c):
    """Ribbed silk with small woven gold motifs."""
    gold = rgb(c[1])
    s = 4.0
    row = np.floor(y / s)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s
    v = (y / s - row - 0.5) * s
    o = rgb(c[0]) * (0.93 + 0.07 * np.sin(y * 14))[..., None] * (0.95 + 0.1 * wobble(x, y, 11, 2))[..., None]
    d = np.abs(u) + np.abs(v) * 0.75
    k = np.maximum(smooth(0.62, 0.5, d) * smooth(0.2, 0.3, d), smooth(0.16, 0.08, d))
    glint = 0.8 + 0.4 * (np.sin(x * 16) * np.sin(y * 16) > 0)
    return lay(o, k, gold * glint[..., None])


def mirror(x, y, c):
    """Mirror work: round mirrors held by rings of thread, with stitched diamonds between."""
    thread = rgb(c[1])
    b = rgb(c[2]) if len(c) > 2 else thread
    s = 3.0
    row = np.floor(y / s)
    u = ((x / s + 0.5 * (row % 2)) % 1 - 0.5) * s
    v = (y / s - row - 0.5) * s
    r = np.hypot(u, v)
    o = ground(x, y, c[0], 0.1)
    o = lay(o, smooth(0.08, 0.0, np.abs(np.abs(u) + np.abs(v) - 1.25) - 0.07) * (0.5 + 0.5 * (np.sin((u - v) * 14) > 0)), b)
    spokes = 0.75 + 0.25 * np.sin(np.arctan2(v, u) * 16)
    o = lay(o, smooth(0.08, 0.0, r - 0.72), thread * spokes[..., None])
    glass = np.array([0.6, 0.65, 0.68], np.float32) * (0.55 + 0.75 * smooth(0.5, -0.3, u + v))[..., None]
    o = lay(o, smooth(0.07, 0.0, r - 0.44), glass)
    return o


def stripe(x, y, c):
    """Woven shirt stripes: a broad stripe with a hairline beside it."""
    a = rgb(c[1])
    s = float(c[2]) if len(c) > 2 else 1.6
    t = x / s % 1
    k = np.maximum(smooth(0.13, 0.08, np.abs(t - 0.5)), smooth(0.035, 0.015, np.abs(t - 0.78)) * 0.7)
    return lay(ground(x, y, c[0], 0.05), k, a)


def check(x, y, c):
    """Woven gingham, as on gamchas and everyday shirts: the colour deepens where warp and weft stripes cross."""
    base, a = rgb(c[0]), rgb(c[1])
    s = float(c[2]) if len(c) > 2 else 2.4
    wx = smooth(0.4, 0.44, np.abs(x / s % 1 - 0.5) * 2 * 0.5 + 0.21)
    wy = smooth(0.4, 0.44, np.abs(y / s % 1 - 0.5) * 2 * 0.5 + 0.21)
    k = (wx + wy) * 0.5
    twill = 1 + 0.05 * np.sin((x + y) * 9)
    return (base * (1 - k[..., None]) + a * k[..., None]) * twill[..., None]


def plaid(x, y, c):
    """Shirt checks: fine lines in two colours."""
    base, a, b = (rgb(q) for q in c[:3])
    o = base * np.ones(x.shape + (1,))
    for q, w, s, f in ((a, 0.16, 3.4, 0.55), (b, 0.07, 3.4, 0.7)):
        for t in (x, y):
            k = (np.abs(((t + (0 if q is a else 1.2)) / s) % 1 - 0.5) < w)[..., None] * f * 0.6
            o = o * (1 - k) + q * k
    return o


def khadi(x, y, c):
    """Hand-spun cotton: threads of uneven thickness show as short streaks both ways."""
    weft = wobble(x, y * 9, 2.4, 1) - 0.5
    warp = wobble(x * 9, y, 2.4, 2) - 0.5
    return rgb(c[0]) * (1 + 0.09 * weft + 0.06 * warp)[..., None]


def knit(x, y, c):
    """Chunky hand-knitted wool: columns of V-shaped stitches."""
    s = 0.85
    u = x / s - np.floor(x / s) - 0.5
    v = (y / (s * 0.8) + np.abs(u) * 0.9) % 1
    vee = np.abs(v - 0.5) * 2
    return rgb(c[0]) * (0.84 + 0.2 * vee * (1 - 1.2 * np.abs(u)))[..., None]


def camo(x, y, c):
    o = rgb(c[0]) * np.ones(x.shape + (1,))
    h, w = x.shape
    for i, q in enumerate(c[1:]):
        k = smooth(0.5, 0.54, noise(h, w, 16, 40 + i) * 0.7 + noise(h, w, 7, 50 + i) * 0.3 + 0.02)[..., None]
        o = o * (1 - k) + rgb(q) * k
    return o


PRINTS = {
    f.__name__: f
    for f in (leheriya, mothra, bandhani, block, buti, jaal, dabu, ajrakh, doria, zari, mirror, stripe, check, plaid, khadi, knit, camo)
}


def cloth(x, y, spec):
    p = spec.get('print')
    if not p:
        return rgb(spec['color']) * np.ones(x.shape + (1,), np.float32)
    k = spec.get('scale', 1)
    return PRINTS[p](x / k, y / k, spec['colors']).astype(np.float32)


def gota(t, along, c, w):
    """Gota patti border: a gold ribbon with a row of leaf shapes pressed into it. t is the distance from the cloth edge and w the ribbon width, both in centimetres."""
    g = rgb(c)
    k = smooth(w, w * 0.94, t)
    a, b = (along / (w * 0.85)) % 1 - 0.5, t / w - 0.5
    leaf = smooth(1.0, 0.8, np.abs(a) * 2.1 + np.abs(b) * 2.9)
    vein = smooth(0.05, 0.0, np.abs(b)) * leaf
    rails = smooth(0.06, 0.02, np.abs(np.abs(b) - 0.43))
    ribs = 0.5 + 0.5 * np.sin(along * 26)
    shine = 0.52 + 0.1 * ribs + 0.5 * leaf - 0.3 * vein + 0.4 * rails
    return g * shine[..., None], k


class Atlas:
    def __init__(self, look):
        self.look = look
        self.S = look.get('atlas', 1024)
        self.k = self.S / 1024
        self.col = np.zeros((self.S, self.S, 3), np.float32)
        self.a = np.ones((self.S, self.S), np.float32)
        self.mask = np.zeros((self.S, self.S, 3), np.float32)
        # How much each texel is bare skin, which shines and glows differently from cloth.
        self.skin = np.zeros((self.S, self.S), np.float32)
        # How much each texel is woven cloth, which shows its threads up close.
        self.weave = np.zeros((self.S, self.S), np.float32)
        self.nrm = np.ones((self.S, self.S, 3), np.float32) * np.array([0.5, 0.5, 1], np.float32)
        self.used = np.zeros((self.S, self.S), bool)
        self.mesh = unpack(os.path.join(CACHE, f'{look["id"]}.mesh.bin'))

    def box(self, name):
        x, y, w, h = (round(v * self.k) for v in self.look['rects'][name])
        return slice(y, y + h), slice(x, x + w)

    def put(self, name, col, alpha=None, mask=None, nrm=None, skin=None, weave=None):
        s = self.box(name)
        self.col[s] = np.clip(col, 0, 1)
        self.used[s] = True
        if alpha is not None:
            self.a[s] = alpha
        if mask is not None:
            self.mask[s] = mask
        if nrm is not None:
            self.nrm[s] = nrm
        if skin is not None:
            self.skin[s] = skin
        if weave is not None:
            self.weave[s] = weave

    def places(self, name):
        """Bind-pose position of each texel in a rectangle."""
        s = self.box(name)
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        m = self.mesh
        x0, y0, rw, rh = (v / 1024 for v in self.look['rects'][name])
        uv = (m['uv'].reshape(-1, 2) - [x0, y0]) / [rw, rh]
        tri = m['tri'].reshape(-1, 3)
        tri = tri[np.all((uv[tri] > -0.001) & (uv[tri] < 1.001), axis=(1, 2))]
        pos = m['pos'].reshape(-1, 3)
        P = np.zeros((h, w, 3), np.float32)
        px = uv * [w, h] - 0.5
        for t in tri:
            a, b, c = px[t]
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9:
                continue
            lo = np.maximum(np.floor(np.min([a, b, c], 0)) - 1, 0).astype(int)
            hi = np.minimum(np.ceil(np.max([a, b, c], 0)) + 2, [w, h]).astype(int)
            yy, xx = np.mgrid[lo[1] : hi[1], lo[0] : hi[0]]
            u = ((xx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (yy - a[1])) / d
            v = ((b[0] - a[0]) * (yy - a[1]) - (xx - a[0]) * (b[1] - a[1])) / d
            q = (u >= -0.6) & (v >= -0.6) & (u + v <= 1.6)
            p = pos[t[0]] + u[..., None] * (pos[t[1]] - pos[t[0]]) + v[..., None] * (pos[t[2]] - pos[t[0]])
            inside = (u >= -0.05) & (v >= -0.05) & (u + v <= 1.05)
            z = P[lo[1] : hi[1], lo[0] : hi[0]]
            k = q & (inside | (np.abs(z).sum(2) == 0))
            z[k] = p[k]
        return P

    def body_maps(self, size):
        """Rasterises the body rectangle: position, island kind, bone, and island number per texel."""
        m = self.mesh
        x0, y0, w, h = (v / 1024 for v in self.look['rects']['body'])
        uv = (m['uv'].reshape(-1, 2) - [x0, y0]) / [w, h]
        tri = m['tri'].reshape(-1, 3)
        ok = np.all((uv[tri] > -0.001) & (uv[tri] < 1.001), axis=(1, 2))
        tri = tri[ok]
        pos = m['pos'].reshape(-1, 3)
        si, sw = m['si'].reshape(-1, 4), m['sw'].reshape(-1, 4)
        main = si[np.arange(len(si)), sw.argmax(1)]
        # Islands: vertices joined by triangles.
        root = np.arange(len(pos))
        while True:
            low = root[tri].min(1)
            new = root.copy()
            for k in range(3):
                np.minimum.at(new, tri[:, k], low)
            if (new == root).all():
                break
            root = new
        kind = np.zeros(len(pos), np.uint8)
        names = np.array(['Panel' if i >= len(BONES) else BONES[i] for i in range(64)])
        seen = {}
        for r in np.unique(root[tri]):
            v = np.where(root == r)[0]
            n = names[main[v]]
            c = lambda *q: np.mean([any(z in s for z in q) for s in n])
            low_y = pos[v, 1].mean()
            if c('Hand', 'Finger') > 0.6:
                seen[r] = 4
            elif c('Foot', 'Toe') > 0.45 or low_y < 0.12:
                seen[r] = 3
            elif (c('Thigh', 'Calf') > 0.55 or low_y < 0.78) and c('Spine') < 0.05:
                seen[r] = 2
            elif c('Arm', 'Forearm', 'Hand') > 0.6:
                seen[r] = 5
            else:
                seen[r] = 1
            kind[v] = seen[r]
        P = np.zeros((size, size, 3), np.float32)
        K = np.zeros((size, size), np.uint8)
        B = np.zeros((size, size), np.uint8)
        C = np.zeros((size, size), np.int32)
        px = uv * size - 0.5
        for t in tri:
            a, b, c = px[t]
            lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)) - 1, 0).astype(int)
            hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)) + 2, size).astype(int)
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9 or (hi <= lo).any():
                continue
            yy, xx = np.mgrid[lo[1] : hi[1], lo[0] : hi[0]]
            u = ((xx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (yy - a[1])) / d
            v = ((b[0] - a[0]) * (yy - a[1]) - (xx - a[0]) * (b[1] - a[1])) / d
            # Grow each triangle a little so island edges are covered.
            e = -1.2 / max(np.sqrt(abs(d)), 1)
            q = (u >= e) & (v >= e) & (u + v <= 1 - e)
            p = pos[t[0]] + u[..., None] * (pos[t[1]] - pos[t[0]]) + v[..., None] * (pos[t[2]] - pos[t[0]])
            s = (slice(lo[1], hi[1]), slice(lo[0], hi[0]))
            P[s][q] = p[q]
            K[s][q] = kind[t[0]]
            B[s][q] = main[t[0]]
            C[s][q] = root[t[0]] + 1
        return P, K, B, C

    def save(self):
        """Fills the gaps between islands with nearby colour, then writes the files."""
        look = self.look
        name = os.path.join(OUT, look['id'])
        im = np.dstack([self.col, self.a])
        Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)).save(
            name + '.webp', quality=look.get('quality', 84), alpha_quality=100, exact=True, method=5
        )
        # Alpha says what a texel is made of: a half for skin, three quarters for leather, hair, and metal, one for cloth.
        # It stays above a half, because browsers may drop the colour of clear texels.
        m = np.dstack([self.mask, 0.75 - 0.25 * self.skin + 0.25 * self.weave * (1 - self.skin)])
        m = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.BOX)
        m.save(name + '.mask.webp', quality=70, alpha_quality=60, method=5)
        if look.get('normal'):
            n = Image.fromarray((np.clip(self.nrm, 0, 1) * 255).astype(np.uint8))
            n.resize((look['normal'],) * 2, Image.LANCZOS).save(name + '.normal.webp', quality=88, method=5)


def fill_black(c, passes=(2, 4, 8, 16)):
    """Spreads island colours into the unused black background so mipmaps stay clean."""
    ok = (c.max(2) > 0.012).astype(np.float32)
    ok = (blur(ok, 1) > 0.95).astype(np.float32)
    out = c.copy()
    done = ok.copy()
    for r in passes:
        w = blur(ok, r)
        s = blur(c * ok[..., None], r) / np.maximum(w, 1e-4)[..., None]
        k = (done < 0.5) & (w > 0.02)
        out[k] = s[k]
        done[k] = 1
    return out


def spread(h, inside, passes=(2, 5, 12, 30, 80)):
    """Carries a height map past the edges of its islands, so that no step appears along a seam."""
    ok = inside.astype(np.float32)
    out, done = h * ok, ok.copy()
    for r in passes:
        w = blur(ok, r)
        s = blur(h * ok, r) / np.maximum(w, 1e-4)
        k = (done < 0.5) & (w > 0.01)
        out[k] = s[k]
        done[k] = 1
    return out


def median(c, m):
    v = c[m]
    return np.median(v, axis=0) if len(v) > 50 else np.array([0.75, 0.55, 0.45])


def tone(c, have, want, keep=0.0):
    """Shifts skin from its own average colour to the wanted one and keeps pores, wrinkles, and shading."""
    l = (lum(c) / lum(have))[..., None]
    # Bright skin gets less extra light than midtones, so faces keep their form.
    rel = c / have
    out = np.where(rel > 1, 1 + (rel - 1) * 0.6, rel) * want
    # Warm the shadows and keep highlights from going chalky.
    out *= 1 - 0.1 * smooth(1.0, 1.6, l)
    dark = smooth(0.75, 0.3, l)
    out = out * (1 - dark * 0.12 * np.array([0.0, 0.5, 1.0]))
    return out * (1 - keep) + c * keep


def level(c, want, r, k, on):
    """Evens out broad colour differences towards the wanted tone."""
    on = on.astype(np.float32)
    w = np.maximum(blur(on, r), 1e-3)[..., None]
    low = np.maximum(blur(c * on[..., None], r) / w, 0.05)
    return c * np.clip(want / low, 0.6, 1.4) ** k


def head_part(look, avatar, size, hair=True):
    """One avatar's head texture with its skin turned to the look's tone and its hair to the look's colour."""
    c = load_tex(avatar, 'head', size)[..., :3].copy()
    s = size
    yy, xx = grid(s, s)
    neck = (np.abs(xx - 0.5) < 0.16) & (yy > 0.475) & (yy < 0.52)
    # Beards and shadows are not skin, so average the lighter part of the face.
    face = (np.abs(xx - 0.5) < 0.125) & (yy > 0.215) & (yy < 0.37)
    lit = face & (lum(c) > np.percentile(lum(c)[face], 45)) & (lum(c) < np.percentile(lum(c)[face], 95))
    have = median(c, lit) * np.array([0.965, 0.95, 0.94], np.float32)
    want = rgb(look['skin']) if look.get('skin') else have
    l = lum(c) / lum(have)
    sat = (c.max(2) - c.min(2)) / np.maximum(c.max(2), 0.02)
    grey = smooth(0.24, 0.12, sat) * smooth(0.3, 0.45, lum(c)) * (yy > 0.02) * (yy < 0.6)
    # Neck and chest drift from the face in the source, so pull them to the same average.
    # A bearded source has a dark throat. Lifting it all the way to the face would make it glow.
    neck_c = np.maximum(median(c, neck), have * 0.85)
    fix = smooth(0.42, 0.5, yy)[..., None] * (yy < 0.75)[..., None]
    c = np.where((yy < 0.75)[..., None], c * (1 - fix) + c * (have / neck_c) * fix, c)
    skin = tone(c, have, want)
    if look.get('skin'):
        k = smooth(0.43, 0.485, yy)[..., None]
        even = level(skin, want * np.float32(0.93), 30 * s / 1024, 1, lum(skin) > 0.55 * lum(want))
        # Bearded sources have dark necks, which would turn yellow and bright here.
        even = np.where((yy < 0.6)[..., None], np.minimum(even, want * np.float32(1.12)), even)
        skin = skin * (1 - k) + even * k
    if look.get('elder'):
        g = lum(c)[..., None] * np.array([1.0, 0.98, 0.95], np.float32) * 1.12
        # Nostrils, eye rims, and ears shine grey too, but they are skin.
        # Old skin is pale and dull in the source, but it is no grey hair.
        grey *= 1 - smooth(0.25, 0.6, skin_like(c))
        grey *= smooth(0.8, 1.2, np.hypot((xx - 0.5) / 0.062, (yy - 0.33) / 0.034))
        grey *= smooth(0.9, 1.1, np.hypot((xx - 0.5) / 0.15, (yy - 0.26) / 0.05))
        grey *= smooth(0.85, 1.1, np.hypot((np.abs(xx - 0.5) - 0.245) / 0.05, (yy - 0.36) / 0.065))
        skin = skin * (1 - grey[..., None]) + g * grey[..., None]
    # The neck reaches lower than the rest, in a V between the eye and any hair or cap pieces.
    chest = (yy < 0.77) & (np.abs(xx - 0.5) < 0.45 - (yy - 0.6) * 2.2) & (skin_like(c) > 0.3)
    top = (yy < 0.6) | chest
    tail = (xx > 0.52) & (yy > 0.63) & (np.abs(xx - 0.5) > 0.45 - (yy - 0.6) * 2.2)
    if look.get('blond'):
        top |= tail
    cover = smooth(0.62, 0.36, l) * top
    if hair and look.get('hair'):
        h = rgb(look['hair'])
        # Hair is what is clearly darker than skin and outside the features.
        k = smooth(0.62, 0.36, l) * top
        if look.get('blond'):
            # Fair hair is as light as skin, so take everything outside the face instead.
            e = np.hypot((xx - 0.5) / 0.19, (yy - 0.32) / 0.21)
            k = np.maximum(k, smooth(0.96, 1.06, e) * smooth(0.4, 0.33, yy))
            k = np.maximum(k, tail * (lum(c) > 0.03))
        eyes = np.exp(-(((np.abs(xx - 0.5) - 0.062) / 0.035) ** 2 + ((yy - 0.275) / 0.016) ** 2))
        mouth = np.exp(-(((xx - 0.5) / 0.05) ** 2 + ((yy - 0.392) / 0.022) ** 2))
        k = k * (1 - np.clip(mouth * 1.3, 0, 1)) * (1 - 0.5 * eyes)
        # The dark insides of nostrils and ears are not hair.
        k = k * smooth(0.8, 1.1, np.hypot((xx - 0.5) / 0.04, (yy - 0.346) / 0.016))
        k = k * smooth(0.75, 1.0, np.hypot((np.abs(xx - 0.5) - 0.25) / 0.042, (yy - 0.36) / 0.055))
        ref = np.percentile(lum(c)[k > 0.5], 60) if (k > 0.5).sum() > 200 else 0.15
        # Combed strands show as light and dark streaks. Black hair in the sun is dark brown, never ink.
        strand = np.clip(lum(c) / max(ref, 0.02), 0, 3.4)[..., None] ** 1.15 * 1.25
        # Grey and white hair is light already.
        strand = np.minimum(strand, max(1.3, 0.2 / max(float(h.max()), 0.02)))
        if look.get('elder'):
            brow = smooth(0.17, 0.2, yy) * smooth(0.36, 0.32, yy) * smooth(0.17, 0.14, np.abs(xx - 0.5))
            h = h * (1 - 0.72 * brow[..., None])
        skin = skin * (1 - k[..., None]) + h * strand * k[..., None]
        cover = k
    # Mouth, gums, and teeth live in the lower left. Eyes sit beside them.
    low = (~top)[..., None]
    skin = np.where(low, c, skin)
    ex, ey = (0.262, 0.93) if avatar not in ('Male_Adult_17', 'Wood_Male_01') else (0.191, 0.722)
    r = np.hypot(xx - ex, yy - ey)
    if look.get('eyes'):
        iris = smooth(0.024, 0.019, r) * smooth(0.004, 0.009, r)
        e = rgb(look['eyes'])
        g = np.clip(lum(c)[..., None] * 1.9, 0.1, 1.3) * e
        skin = skin * (1 - iris[..., None]) + g * iris[..., None]
    white = smooth(0.06, 0.05, r) * smooth(0.02, 0.026, r)
    skin = skin * (1 - white[..., None] * np.array([0.2, 0.25, 0.3]))
    return skin, cover, want


def jaw_area(xx, yy, full=0.0):
    """Where a beard grows. tools/bake_people_hair.mjs uses the same outline for its cards."""
    a = np.abs(xx - 0.5)
    top = np.interp(a / 0.176, np.linspace(0, 1, 9), [0.414, 0.425, 0.415, 0.387, 0.378, 0.368, 0.352, 0.325, 0.29])
    low = 0.505 - 0.065 * smooth(0.05, 0.18, a) + 0.02 * full
    lip = smooth(1, 1.25, np.hypot((xx - 0.5) / 0.047, (yy - 0.394) / 0.02))
    return smooth(top - 0.014, top + 0.034, yy) * smooth(low, low - 0.035, yy) * smooth(0.19, 0.165, a) * lip


def lip_area(xx, yy):
    """The upper lip, where a moustache grows."""
    a = np.abs(xx - 0.5)
    mid = 0.3685 + 5.5 * a * a
    return smooth(0.0135, 0.007, np.abs(yy - mid)) * smooth(0.06, 0.045, a) * (0.55 + 0.45 * smooth(0.0015, 0.005, a))


def bristles(area, count, long, seed, spread=0.5):
    """Cover of short hairs that grow down and outwards over an area of the head texture."""
    size, up = area.shape[0], 2
    rng = np.random.default_rng(seed)
    x0, x1, y0, y1 = 0.29, 0.71, 0.27, 0.54
    im = Image.new('L', (int((x1 - x0) * size * up), int((y1 - y0) * size * up)), 0)
    d = ImageDraw.Draw(im)
    u, v = rng.uniform(x0, x1, count * 3), rng.uniform(y0, y1, count * 3)
    keep = rng.random(count * 3) < area[(v * size).astype(int), (u * size).astype(int)]
    for x, y in zip(u[keep], v[keep]):
        t = (x - 0.5) * 5 * spread + rng.normal(0, 0.28)
        n = long * size * up * rng.uniform(0.5, 1.2)
        a, b = (x - x0) * size * up, (y - y0) * size * up
        d.line([a, b, a + np.sin(t) * n, b + np.cos(t) * n], fill=int(rng.uniform(110, 255)), width=max(1, round(size * up / 1100)))
    out = np.zeros((size, size), np.float32)
    c = np.asarray(im.resize((im.width // up, im.height // up), Image.BOX), np.float32) / 255
    a, b = int(y0 * size), int(x0 * size)
    out[a : a + c.shape[0], b : b + c.shape[1]] = c
    return out


def facial_hair(look, base, xx, yy):
    """Stubble, and the shaded roots under beards and moustaches that stand off the skin as cards."""
    k = look.get('strands') or {}
    s = look.get('stubble', 0)
    jaw, lip = jaw_area(xx, yy), lip_area(xx, yy)
    layers = []
    if s:
        a = np.maximum(jaw * (0.75 + 0.25 * smooth(0.14, 0.05, np.abs(xx - 0.5))), lip)
        # Fades out over the cheek and below the sideburn, or it reads as a mask.
        a = blur(a, 11 * xx.shape[0] / 1024) * (0.25 + 0.75 * smooth(0.32, 0.385, yy)) * smooth(1, 1.25, np.hypot((xx - 0.5) / 0.045, (yy - 0.394) / 0.018))
        layers.append((a, s * 0.9, int(52000 * s + 3000), 0.0042))
    if k.get('beard'):
        layers.append((jaw_area(xx, yy, 1), 0.75, 42000, 0.009))
    if k.get('moustache'):
        layers.append((lip, 0.7, 9000, 0.008))
    want = rgb(look['skin'])
    rough = np.zeros(xx.shape, np.float32)
    for a, dark, count, long in layers:
        rough = np.maximum(rough, a * min(1, dark * 3))
        grey = look.get('beardGrey', look.get('greying', {}))
        ink = rgb(grey.get('dark', look.get('beard') or look.get('hair') or '#17110e'))
        if grey.get('share', 0) > 0.5:
            ink = ink * 0.5 + rgb(grey.get('pale', '#d8d3ca')) * 0.5
        # Hair under the skin cools and darkens it, then single hairs lie on top.
        tint = want * np.array([0.62, 0.64, 0.68]) if grey.get('share', 0) < 0.5 else ink * 0.8
        k2 = (blur(a, 5 * xx.shape[0] / 1024) * dark * 0.6)[..., None]
        base = base * (1 - k2) + tint * (lum(base) / max(lum(want), 0.05))[..., None] ** 0.6 * k2
        h = (bristles(a, count, long, 5 + len(layers)) * min(1, 0.45 + dark))[..., None]
        base = base * (1 - h) + ink * h
    return base, rough


def hair_mask(look):
    """Where the painted head shows hair, for tools/bake_people_mesh.mjs to grow cards from."""
    _, _, k = head_base(look, 1024)
    im = Image.fromarray(np.uint8(np.clip(k, 0, 1) * 255)).resize((512, 512), Image.BOX)
    open(os.path.join(CACHE, f'{look["id"]}.hair.bin'), 'wb').write(im.tobytes())


def head_base(look, big):
    """The head texture with its donor face mixed in, the wanted skin colour, and the hair cover."""
    base, cover, want = head_part(look, look.get('head', look['body']), big)
    yy, xx = grid(big, big)
    donor = look.get('paintFace', look.get('face'))
    if donor:
        d, theirs, _ = head_part(look, donor, big)
        e = np.hypot((xx - 0.5) / 0.172, (yy - 0.3) / 0.185)
        k = 1 - smooth(0.62, 1.0, e)
        # A donor's fringe must not come along with the face.
        top = look.get('brow', 0.2 if donor in ('Male_Adult_17', 'Wood_Male_01', 'Police_Male_01', 'Male_Adult_21') else 0)
        k = k * smooth(top - 0.02, top + 0.02, yy) if top else k
        # Low frequencies cross over a wide band and detail over a narrow one, so there is no visible patch.
        r = 26 * big / 1024
        lo = blur(base, r) * (1 - blur(k, r)[..., None]) + blur(d, r) * blur(k, r)[..., None]
        hi = (base - blur(base, r)) * (1 - k[..., None]) + (d - blur(d, r)) * k[..., None]
        base = np.where((yy < 0.6)[..., None], np.clip(lo + hi, 0, 1), base)
        cover = cover * (1 - k) + theirs * k
    return base, want, cover


def heads(at, look):
    big = 2048 if look.get('hero') else 1024
    base, want, cover = head_base(look, big)
    yy, xx = grid(big, big)
    n1 = noise(big, big, 6 * big // 1024, 3)
    n2 = noise(big, big, 40 * big // 1024, 4)
    face = np.exp(-(((xx - 0.5) / 0.16) ** 4 + ((yy - 0.31) / 0.2) ** 4))
    if look.get('skin'):
        base *= 1 - (0.05 * (n2 - 0.5) + 0.04 * (n1 - 0.5))[..., None] * face[..., None]
        # Deeper brown lips and darker eye sockets, as on South Asian skin.
        lips = np.exp(-(((xx - 0.5) / 0.036) ** 4 + ((yy - 0.394) / 0.0135) ** 4))
        f = look.get('lips', '#8a4a40' if look['sex'] == 'm' else '#a34a48')
        lc = rgb(f) * (lum(base) / max(lum(want), 0.05))[..., None] ** 0.8
        base = base * (1 - 0.55 * lips[..., None]) + lc * 0.55 * lips[..., None]
        sock = np.exp(-(((np.abs(xx - 0.5) - 0.06) / 0.04) ** 2 + ((yy - 0.287) / 0.022) ** 2))
        base *= 1 - 0.13 * sock[..., None] * np.array([0.8, 1.0, 1.1])
    if look.get('skin') and 'strands' in look:
        base, rough = facial_hair(look, base, xx, yy)
        cover = np.maximum(cover, 0.85 * rough)
    if look.get('kajal'):
        k = np.exp(-(((np.abs(xx - 0.5) - 0.06) / 0.034) ** 4 + ((yy - 0.281) / 0.0105) ** 4)) * look['kajal']
        base *= 1 - k[..., None] * 0.75
    if look.get('bindi'):
        r = np.hypot(xx - 0.5, (yy - 0.236) * 1.0)
        k = smooth(0.0068, 0.0052, r)[..., None]
        base = base * (1 - k) + rgb(look['bindi']) * k
    if look.get('tilak'):
        k = (smooth(0.0065, 0.0045, np.abs(xx - 0.5)) * smooth(0.165, 0.175, yy) * smooth(0.25, 0.243, yy))[..., None]
        base = base * (1 - k) + rgb(look['tilak']) * k
    if look.get('sindoor'):
        k = (smooth(0.004, 0.002, np.abs(xx - 0.5)) * smooth(0.16, 0.14, yy) * smooth(0.02, 0.05, yy) * 0.9)[..., None]
        base = base * (1 - k) + rgb('#b01818') * k
    m = np.zeros((big, big, 3), np.float32)
    for q in look.get('paintHead', []):
        x0, y0, x1, y1 = q['box']
        k = ((xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)).astype(np.float32)
        l = lum(base)
        if q.get('dark'):
            k *= load_tex(look['body'], 'head', big)[..., :3].min(2) < 0.5
        if q.get('white'):
            # Only undyed cloth: pale and grey, and not the eye.
            o = load_tex(look['body'], 'head', big)[..., :3]
            k *= smooth(0.17, 0.1, (o.max(2) - o.min(2)) / np.maximum(o.max(2), 0.02)) * smooth(0.25, 0.4, lum(o))
            k *= np.hypot(xx - 0.262, yy - 0.93) > 0.09
            k = np.clip(blur(k, 2) * 2 - 0.5, 0, 1)
            l = lum(o)
        ref = np.median(l[k > 0.5]) if (k > 0.5).any() else 1
        col = rgb(q['color']) * (np.clip(l / max(ref, 0.02), 0.4, 1.5) ** q.get('contrast', 0.7))[..., None]
        base = base * (1 - k[..., None]) + col * k[..., None]
        if q.get('slot'):
            m[..., 'abc'.index(q['slot'])] = k
    base = fill_black(np.clip(base, 0, 1))
    full = Image.fromarray((base * 255).astype(np.uint8))
    bare = (1 - np.clip(cover, 0, 1)) * (yy < 0.6) * (1 - np.clip(m.sum(2), 0, 1))
    x, y, w, h = FACE
    crop = full.crop([round(v * big) for v in (x, y, x + w, y + h)])
    for name, im in (('face', crop), ('head', full)):
        s = at.box(name)
        size = (s[1].stop - s[1].start, s[0].stop - s[0].start)
        src = Image.fromarray((m * 255).astype(np.uint8))
        if name == 'face':
            src = src.crop([round(v * big) for v in (x, y, x + w, y + h)])
        at.put(
            name,
            np.asarray(im.resize(size, Image.LANCZOS), np.float32) / 255,
            mask=np.asarray(src.resize(size, Image.BOX), np.float32) / 255,
            skin=resize(bare[round(y * big) : round((y + h) * big), round(x * big) : round((x + w) * big)] if name == 'face' else bare, *size)
        )
    if look.get('head', look['body']) != look['body'] and look.get('skin') and 'neck' in look['rects']:
        # A borrowed head brings its own neck, which pokes through the body's neck in places. Paint both alike there,
        # or the line where they cross shows as a ragged seam.
        top = at.places('neck')[..., 1].max()
        flat = rgb(look['skin']) * np.float32(0.93)
        for name in ('face', 'head'):
            P = at.places(name)
            s = at.box(name)
            k = smooth(top + 0.012, top - 0.02, P[..., 1]) * (np.abs(P).sum(2) > 0) * (at.skin[s] > 0.5)
            k = blur(k.astype(np.float32), 1.5 * at.k)[..., None]
            at.col[s] = at.col[s] * (1 - k) + flat * k
    if look.get('normal'):
        n = load_tex(look.get('head', look['body']), 'head_normal', 1024)[..., :3]
        donor = look.get('paintFace', look.get('face'))
        if donor and os.path.exists(os.path.join(TEX, f'{donor}__head_normal.webp')):
            nd = load_tex(donor, 'head_normal', 1024)[..., :3]
            y1, x1 = grid(1024, 1024)
            k = 1 - smooth(0.62, 1.0, np.hypot((x1 - 0.5) / 0.172, (y1 - 0.3) / 0.185))
            n = n * (1 - k[..., None]) + nd * k[..., None]
        im = Image.fromarray((n * 255).astype(np.uint8))
        for name, q in (('face', im.crop([round(v * 1024) for v in (x, y, x + w, y + h)])), ('head', im)):
            s = at.box(name)
            at.nrm[s] = np.asarray(q.resize((s[1].stop - s[1].start, s[0].stop - s[0].start), Image.LANCZOS), np.float32) / 255


def neckline(x, y, z, n):
    """1 where a top covers the chest and 0 above its neckline. tools/bake_people_mesh.mjs sews the edging on the same curve."""
    dx, dy, dz = x, y - n['at'][1], z - n['at'][2]
    a = np.arctan2(dx, dz)
    edge = neck_pitch(a, n)
    return smooth(edge + 0.012, edge - 0.012, np.arctan2(dy, np.hypot(dx, dz)))


def neck_pitch(a, n):
    s = np.abs(np.sin(a)) ** n.get('square', 2.2)
    return np.where(np.cos(a) > 0, n['front'], n['back']) * (1 - s) + n['side'] * s


def neck(at, look):
    """The body's own neck and chest, for looks that borrow a head."""
    c = load_tex(look['body'], 'head', 1024)[..., :3]
    yy, xx = grid(1024, 1024)
    if look.get('skin'):
        # Keep only soft shading. Hair, necklaces, and dark edges of the source would show as patches.
        l = lum(c)
        near = blur(l, 14)
        c = rgb(look['skin']) * np.float32(0.93) * np.clip(l / np.maximum(near, 0.05), 0.94, 1.05)[..., None]
    x, y, w, h = (round(v * 1024) for v in NECK)
    s = at.box('neck')
    col = resize(c[y : y + h, x : x + w], s[1].stop - s[1].start, s[0].stop - s[0].start, Image.LANCZOS)
    m, skin = np.zeros_like(col), np.ones(col.shape[:2], np.float32)
    n = look.get('neckline')
    if n:
        # Tops with a painted neckline also cover part of the chest skin.
        P = at.places('neck')
        # Seams and embroidery marked `detail` lie on the cloth. They do not say what the cloth is.
        q = [q for q in look['paint'] if 'neckline' in q.get('where', '') and 'shade' not in q and not q.get('detail')][-1]
        k = neckline(P[..., 0], P[..., 1], P[..., 2], n) * (np.abs(P).sum(2) > 0)
        cloth_col = cloth(np.abs(P[..., 0]) * 100 + 40, P[..., 1] * -100 + 200, q)
        col = col * (1 - k[..., None]) + cloth_col * k[..., None]
        skin = skin - k
        if q.get('slot'):
            m[..., 'abc'.index(q['slot'])] = smooth(0, 0.5, k)
    at.put('neck', col, mask=m, skin=skin)


def skin_like(c):
    """Soft mask of texels with a human skin colour."""
    mx, mn = c.max(2), c.min(2)
    sat = (mx - mn) / np.maximum(mx, 0.02)
    hue = np.where(mx > mn, (c[..., 1] - c[..., 2]) / np.maximum(mx - mn, 0.01), 0)
    k = (c[..., 0] >= mx - 1e-4) * smooth(0.2, 0.27, sat) * smooth(0.72, 0.62, sat) * smooth(0.36, 0.46, mx)
    k = k * smooth(0.02, 0.12, hue) * smooth(0.98, 0.8, hue)
    return smooth(0.35, 0.65, blur(k.astype(np.float32), 1.5))


def regions(look, c, P, K, B, scale):
    """Named soft masks over the body texture."""
    sk = skin_like(c)
    on = np.zeros(K.shape, np.float32)
    for i, n in ((1, 'torso'), (2, 'legs'), (3, 'shoes'), (5, 'sleeves')):
        if n in look.get('bare', []):
            on[K == i] = 1
    bare = sk * on
    for n, i in (('torso', 1), ('legs', 2), ('shoes', 3), ('sleeves', 5)):
        if n in look.get('allBare', []):
            bare[K == i] = 1
    bare[K == 4] = 1
    R = {'skin': bare}
    y = P[..., 1]
    if look.get('waistline'):
        # Bodies whose legs and torso share islands split at a height instead.
        lower = (y < look['waistline']) & (K != 3) & (K != 4) & (K != 5)
        R['top'] = ((K == 1) | (K == 5)) & ~lower
        R['bottom'] = lower | (K == 2)
    else:
        R['top'] = (K == 1) | (K == 5)
        R['bottom'] = K == 2
    R['sleeves'] = K == 5
    R['shoes'] = K == 3
    R['all'] = K > 0
    for n in ('top', 'bottom', 'sleeves', 'shoes'):
        R[n] = R[n] * (1 - bare)
    ax = np.abs(P[..., 0])
    f = look['sex'] == 'f'
    sh = (0.172, 1.383) if f else (0.21, 1.428)
    el = (0.35, 1.21) if f else (0.416, 1.23)
    d = np.array([el[0] - sh[0], el[1] - sh[1]])
    arm = ((ax - sh[0]) * d[0] + (y - sh[1]) * d[1]) / (d @ d)
    isarm = np.isin(B, [i for i, n in enumerate(BONES) if 'UpperArm' in n or 'Forearm' in n])
    R['arm'] = np.where(isarm, arm, -1)
    R['armband'] = isarm
    return R


def erase(c, boxes, size):
    """Paints out logos, badges, and tattoos with cloth or skin from around them."""
    for x0, y0, x1, y1 in boxes:
        a, b, e, f = (int(v * size) for v in (y0, y1, x0, x1))
        p = 14 * size // 1024 + 2
        s = (slice(max(0, a - p), b + p), slice(max(0, e - p), f + p))
        z = c[s].copy()
        h, w = z.shape[:2]
        ok = np.ones((h, w), np.float32)
        ok[p : h - p, p : w - p] = 0
        fill = np.zeros_like(z)
        done = np.zeros((h, w), np.float32)
        for r in (6, 14, 30, 60, 120):
            k = blur(ok, r * size / 1024)
            v = blur(z * ok[..., None], r * size / 1024) / np.maximum(k, 1e-4)[..., None]
            m = (done == 0) & (k > 0.03)
            fill[m] = v[m]
            done[m] = 1
        fill[done == 0] = z[ok > 0].mean(0)
        grain = noise(h, w, 3, 9) - 0.5
        k = blur(1 - ok, 3)[..., None]
        c[s] = z * (1 - k) + (fill * (1 + 0.08 * grain[..., None])) * k
    return c


def body(at, look):
    s = at.box('body')
    size = s[0].stop - s[0].start
    src = load_tex(look['body'], 'body', 1024 if not look.get('hero') else 2048)[..., :3].copy()
    src = erase(src, look.get('erase', []), src.shape[0])
    c = np.asarray(Image.fromarray((src * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS), np.float32) / 255
    P, K, B, C = at.body_maps(size)
    R = regions(look, c, P, K, B, size)
    out = c.copy()
    m = np.zeros((size, size, 3), np.float32)
    painted = np.zeros((size, size), np.float32)
    yy, xx = grid(size, size) * np.float32(226)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    hands = K == 4
    have = median(c, hands & (skin_like(c) > 0.6))
    if look.get('skin'):
        want = rgb(look['skin']) * np.array([0.98, 0.97, 0.96])
        sk = level(tone(c, have, want), want, size / 22, 0.65, R['skin'] > 0.5)
        k = R['skin'][..., None]
        out = out * (1 - k) + sk * k
    env = {'x': x, 'y': y, 'z': z, 'ax': np.abs(x), 'arm': R['arm'], 'np': np, 'smooth': smooth, 'skin': R['skin'], 'src': blur(lum(c), 1), 'u': xx / 226, 'v': yy / 226, 'K': K, 'neckline': lambda: neckline(x, y, z, look['neckline'])}
    woven = np.clip((R['top'] + R['bottom']).astype(np.float32), 0, 1)
    for q in look.get('paint', []):
        k = R[q['on']].astype(np.float32) if isinstance(q['on'], str) and q['on'] in R else np.ones((size, size), np.float32) * (K > 0)
        if 'where' in q:
            k = k * np.asarray(eval(q['where'], {}, env), np.float32)
        k = blur(k, q.get('soft', 0.7))
        if 'shade' in q:
            # Seams, stitches, and creases darken or lift the cloth under them and keep its colour choice.
            out = out * (1 + (q['shade'] - 1) * k[..., None])
            continue
        l = lum(c)
        sel = k > 0.5
        if sel.sum() < 30:
            continue
        if q['on'] != 'shoes' and not q.get('hard'):
            woven = np.maximum(woven, k) if lum(rgb(q.get('color', '#000000'))) != lum(rgb(look.get('skin') or '#000001')) else woven * (1 - k)
        else:
            woven = woven * (1 - k)
        # Shading from the source cloth or skin, relative to its usual brightness nearby.
        ref = blur(l * sel, size / 14) / np.maximum(blur(sel.astype(np.float32), size / 14), 1e-3) if q.get('even', 1) else np.median(l[sel])
        shade = np.clip(l / np.maximum(ref, 0.02), 0.3, 2.0) ** q.get('contrast', 0.75)
        if q.get('even', 1):
            wide = np.clip(ref / max(np.median(l[sel]), 0.02), 0.6, 1.35) ** 0.35
            shade = shade * wide
        for x0, y0, x1, y1 in q.get('flat', []):
            shade = np.where((env['u'] > x0) & (env['u'] < x1) & (env['v'] > y0) & (env['v'] < y1), 1, shade)
        t = np.radians(q.get('angle', 0))
        px, py = xx * np.cos(t) + yy * np.sin(t), yy * np.cos(t) - xx * np.sin(t)
        col = cloth(px, py, q)
        if q.get('denim'):
            fade = noise(size, size, max(4, size // 14), 7)
            twill = 0.5 + 0.5 * np.sin((xx + yy) * 14)
            col = col * (0.86 + 0.34 * fade + 0.07 * twill)[..., None] + 0.05 * smooth(0.6, 0.9, fade)[..., None]
        col = col * shade[..., None]
        if q.get('weave', 1):
            col = col * (1 + 0.05 * (noise(size, size, 2, 11) - 0.5))[..., None]
        o = q.get('alpha', 1)
        out = out * (1 - (k * o)[..., None]) + col * (k * o)[..., None]
        m *= 1 - k[..., None]
        painted = np.maximum(painted, k) if lum(rgb(q.get('color', '#000000'))) != lum(rgb(look.get('skin') or '#000001')) else painted
        if q.get('slot'):
            # Reach past the painted edge, or a rim of the first colour survives recolouring.
            # A print that fades into another cloth keeps to its own side, or the blend takes a wild colour.
            m[..., 'abc'.index(q['slot'])] += smooth(0.45, 1, k) if q.get('fades') else smooth(0, 0.5, k)
    # Spread the mask past island edges, or seams keep the old colour.
    inside = (K > 0).astype(np.float32)
    m = np.where((K > 0)[..., None], m, blur(m, 2.2) / np.maximum(blur(inside, 2.2), 1e-3)[..., None])
    n = None
    if look.get('normal'):
        # Some bodies come without a normal map. Their cloth stays flat, and the face keeps its detail.
        n = (
            load_tex(look['body'], 'body_normal', 1024)[..., :3]
            if os.path.exists(os.path.join(TEX, f'{look["body"]}__body_normal.webp'))
            else np.full((1024, 1024, 3), [0.5, 0.5, 1], np.float32)
        )
        n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS), np.float32) / 255
    skin = np.clip(R['skin'] * (1 - painted), 0, 1)
    weave = woven * (1 - skin) * (K > 0) * (K != 3)
    # Folds go on last, over every print and seam, and their height goes into the alpha for the light to find.
    H, slope, fine = cloth_folds.folds(look, P, K, B, C, R, weave, BONES)
    out = out * cloth_folds.shade(H, slope, weave > 0.3, cloth_folds.density(P, weave > 0.3), blur)[..., None]
    out = fill_black(np.clip(np.where((K > 0)[..., None], out, 0), 0, 1))
    H = spread(H, K > 0)
    if n is not None:
        # A look with a normal map carries its folds there, where slopes keep their precision up close.
        f = cloth_folds.normals(H + fine, P, K > 0)
        n = n * 2 - 1
        n = np.dstack([n[..., :2] + f[..., :2], n[..., 2:]])
        n = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-4) * 0.5 + 0.5
    at.put('body', out, alpha=cloth_folds.encode(H), mask=m, nrm=n, skin=skin, weave=weave)


def opacity(at, look):
    a = look.get('head', look['body'])
    if not os.path.exists(os.path.join(TEX, f'{a}__opacity.webp')):
        return
    s = at.box('opacity')
    t = load_tex(a, 'opacity', s[0].stop - s[0].start)
    c = t[..., :3]
    if look.get('scarf'):
        c = np.where((lum(c) > 0.3)[..., None], rgb(look['scarf']) * np.clip(lum(c) / 0.75, 0.6, 1.1)[..., None], c)
        s2 = (lum(t[..., :3]) > 0.3).astype(np.float32)
        at.mask[s][..., 2] = s2
    elif look.get('hair'):
        l = lum(c)
        ref = np.median(l[t[..., 3] > 0.5])
        c = rgb(look['hair']) * np.clip(l / max(ref, 0.02), 0.2, 2.4)[..., None] ** 0.75
    # Hair cards thin out in mipmaps, so give them a little extra cover.
    at.put('opacity', c, alpha=np.clip(t[..., 3] * 1.35, 0, 1))


def hair_tile(at, look):
    s = at.box('hair')
    h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
    rng = np.random.default_rng(8)
    k = at.k
    st = np.tile(blur(rng.random((1, w), np.float32).repeat(8, 0), 0.6 * k)[4], (h, 1))
    wav = blur(rng.random((h, w), np.float32), 3 * k)
    st = (st - st.mean()) / st.std() * 0.1 + (wav - wav.mean()) / wav.std() * 0.05
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yy /= h
    xx /= w
    top = rgb(look.get('beard') or look.get('hair') or '#15100d')
    c = top * (1 + st)[..., None]
    a = np.ones((h, w), np.float32)
    low = yy > 0.49
    v = (yy - 0.5) * 2
    teeth = np.tile(blur(rng.random((1, w), np.float32).repeat(8, 0), 1.1 * k)[4], (h, 1))
    teeth = (teeth - teeth.min()) / (teeth.max() - teeth.min())
    fringe = smooth(0.0, 0.16, v - 0.05 * teeth + 0.02) * smooth(0.0, 0.05, 0.62 + 0.4 * teeth - v)
    side = smooth(0, 0.06, np.minimum(xx, 1 - xx))
    a[low] = (fringe * side)[low]
    at.put('hair', c, alpha=a)


def gear(at, look):
    s = at.box('gear')
    h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
    c = np.zeros((h, w, 3), np.float32) + 0.05
    a = look.get('gearFrom')
    if a:
        t = load_tex(a, 'equipment')[..., :3]
        t = np.asarray(Image.fromarray((t * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), np.float32) / 255
        c = t if not look.get('gearColor') else rgb(look['gearColor']) * np.clip(lum(t) / 0.09, 0.3, 2.4)[..., None]
    else:
        yy, xx = np.mgrid[0:h, 0:w]
        xx = xx / w
        c[xx < 0.55] = rgb(look.get('beads', '#5a3420'))
        for i, q in enumerate(look.get('bangles', ['#b3202a', '#d8a53a', '#1f7a4a'])):
            c[(xx >= 0.55 + i * 0.1) & (xx < 0.65 + i * 0.1)] = rgb(q)
        c[(xx >= 0.85) & (xx < 0.94)] = rgb(look.get('metal', '#b98832'))
        c[xx >= 0.94] = rgb(look.get('frame', '#2a1a12'))
        # Jasmine for hair garlands.
        c[(xx < 0.55) & (yy > h / 2)] = rgb('#ece6d8')
    at.put('gear', c)


def tiles(at, look):
    for name, t in look.get('tiles', {}).items():
        s = at.box(name)
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        W, H = t.get('cm', [100, 100])
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        u, v = xx / w, yy / h
        x, y = u * W, v * H
        kind = t.get('kind', name)
        a = np.radians(t.get('angle', 0))
        c = cloth(x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a), t)
        slot = np.ones((h, w), np.float32)
        weave = 1 + 0.07 * (noise(h, w, 2, 21) - 0.5) + 0.12 * (noise(h, w, 24, 22) - 0.5)
        if kind == 'turban':
            r = (v * 5) % 1
            i = np.floor(v * 5)
            pleat = 0.5 + 0.5 * np.sin(r * 22 + np.sin(u * 4 * np.pi + i) * 1.3 + i)
            weave *= (0.8 + 0.2 * pleat) * (0.42 + 0.58 * np.sqrt(np.clip(np.sin(np.pi * np.clip(r, 0.03, 0.97)), 0, 1)))
            if t.get('gold'):
                g, k = gota(np.abs(r - 0.5) * 6, x, t['gold'], 0.7)
                k = k * (i % 2 == 0)
                c = c * (1 - k[..., None]) + g * k[..., None]
                slot *= 1 - k
        if kind == 'skirt':
            weave *= 0.9 + 0.1 * np.sin(u * 2 * np.pi * 5 + 0.6 * np.sin(v * 3))
            for q in t.get('bands', []):
                d = np.abs(y - q['at'])
                if q.get('gold'):
                    g, k = gota(d, x, q['gold'], q['wide'] / 2)
                else:
                    g, k = cloth(x, y, q), smooth(q['wide'] / 2, q['wide'] / 2 * 0.95, d)
                c = c * (1 - k[..., None]) + g * k[..., None]
                slot *= 1 - k
        if t.get('border'):
            q = t['border']
            d = np.minimum(y, H - y)
            if q.get('ends', 1):
                d = np.minimum(d, np.minimum(x, W - x))
            if q.get('band'):
                k = smooth(q['wide'] * 2.4, q['wide'] * 2.3, d)[..., None]
                c = c * (1 - k) + rgb(q['band']) * k
            along = np.where(np.minimum(y, H - y) < np.minimum(x, W - x), x, y)
            g, k = gota(d, along, q['gold'], q['wide'])
            c = c * (1 - k[..., None]) + g * k[..., None]
            slot *= 1 - k
        c = c * weave[..., None]
        m = np.zeros((h, w, 3), np.float32)
        if t.get('slot'):
            m[..., 'abc'.index(t['slot'])] = slot
        high, slope = cloth_folds.drape(kind, u, v, [W, H], sum(map(ord, look['id'] + name)))
        # Folds flatten over the last texels of a tile, or the tile beside it would show as a step along the cloth's edge.
        rim = np.clip(np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / 3, 0, 1)
        high, slope = high * rim, slope * rim
        c = c * (1 - 0.3 * np.clip(slope, -0.7, 0.7))[..., None]
        at.put(name, c, alpha=cloth_folds.encode(high), mask=m, weave=0 if t.get('hard') else 1)


def bake(look):
    at = Atlas(look)
    if look.get('gear'):
        gear(at, look)
        tiles(at, look)
        at.save()
        return f'{look["id"]} gear'
    body(at, look)
    heads(at, look)
    if look.get('head', look['body']) != look['body']:
        neck(at, look)
    opacity(at, look)
    hair_tile(at, look)
    gear(at, look)
    tiles(at, look)
    at.save()
    size = sum(os.path.getsize(os.path.join(OUT, look['id'] + e)) for e in ('.webp', '.mask.webp'))
    return f'{look["id"]} {size // 1024} KB'


if __name__ == '__main__':
    masks = '--hair' in sys.argv
    want = [a for a in sys.argv[1:] if a != '--hair']
    # Big atlases first, so they do not hold up the end.
    jobs = sorted((l for l in SPEC['looks'] if not want or l['id'] in want), key=lambda l: -l.get('atlas', 0))
    with Pool(min(3, os.cpu_count() or 1)) as p:
        for line in p.imap_unordered(hair_mask if masks else bake, [j for j in jobs if 'strands' in j] if masks else jobs):
            if masks:
                continue
            print(line, flush=True)
