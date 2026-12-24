"""Builds public/world/udaipur.bin from open data in assets-src.

Inputs: OpenStreetMap extracts, Google Open Buildings outlines and heights, Sentinel-2 ground colour, and Terrarium elevation tiles.
Run from the project root: python3 -I tools/build_map.py

World axes: x is metres east and z is metres south of City Palace. Heights are metres above sea level.
"""
import collections
import glob
import gzip
import json
import math
import re
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

RAW = Path('assets-src')
OUT = Path('public/world')
LAT0, LON0 = 24.5764, 73.6835
KX, KZ = 111320 * math.cos(math.radians(24.58)), 110850
TILE = 256
X0, Z0 = -8448, -11520
NX, NZ = 131, 82
W, H = NX * TILE, NZ * TILE
HSTEP, FSTEP = 32, 16


def xy(lon, lat):
    return (lon - LON0) * KX, -(lat - LAT0) * KZ


def blur(a, sigma):
    """Separable Gaussian blur with edge padding. sigma is in cells."""
    r = max(1, int(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge')
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, p)
    return a


def distance(mask):
    """Approximate Euclidean distance in cells to the nearest True cell (two-pass vector transform)."""
    big = 1e6
    h, w = mask.shape
    dx = np.where(mask, 0.0, big)
    dy = np.where(mask, 0.0, big)

    def relax(ys, xs, oy, ox):
        for y in ys:
            yy = y + oy
            if not 0 <= yy < h:
                continue
            nx = np.roll(dx[yy], -ox) + ox
            ny = np.roll(dy[yy], -ox) + oy
            better = nx * nx + ny * ny < dx[y] ** 2 + dy[y] ** 2
            dx[y][better] = nx[better]
            dy[y][better] = ny[better]
    for _ in range(2):
        for ox in (0, -1, 1):
            relax(range(1, h), None, -1, ox)
        for ox in (0, -1, 1):
            relax(range(h - 2, -1, -1), None, 1, ox)
        tx, ty = dx.T, dy.T
        for x in list(range(1, w)) + [None] + list(range(w - 2, -1, -1)):
            if x is None:
                step = 1
                continue
            s = -1 if 'step' not in locals() else 1
            nx, ny = tx[x + s] + s, ty[x + s]
            better = nx * nx + ny * ny < tx[x] ** 2 + ty[x] ** 2
            tx[x][better] = nx[better]
            ty[x][better] = ny[better]
        del step
    return np.sqrt(dx * dx + dy * dy)


# ---------------------------------------------------------------- load
els = {}
for f in ('map/osm-features.json.gz', 'map/osm-buildings.json.gz', 'map/osm-pois.json.gz'):
    for e in json.load(gzip.open(RAW / f))['elements']:
        els[(e['type'], e['id'])] = e
els = list(els.values())
print('elements', len(els))


def geom(e):
    return [xy(p['lon'], p['lat']) for p in e.get('geometry', []) if p]


def rings(e):
    """Outer and inner rings of a way or multipolygon, with split members joined end to end."""
    if e['type'] == 'way':
        return [geom(e)], []
    out = {'outer': [], 'inner': []}
    for role in out:
        segs = [geom(m) for m in e.get('members', []) if m['type'] == 'way' and (m.get('role') or 'outer') == role]
        segs = [s for s in segs if len(s) > 1]
        while segs:
            ring = segs.pop(0)
            joined = True
            while joined and math.dist(ring[0], ring[-1]) > 0.5:
                joined = False
                for i, s in enumerate(segs):
                    if math.dist(ring[-1], s[0]) < 0.5:
                        ring += s[1:]
                    elif math.dist(ring[-1], s[-1]) < 0.5:
                        ring += s[::-1][1:]
                    else:
                        continue
                    segs.pop(i)
                    joined = True
                    break
            out[role].append(ring)
    return out['outer'], out['inner']


class Raster:
    """Draws world-space shapes on an integer grid with one value per cell."""

    def __init__(self, step, fill=0):
        self.step = step
        self.im = Image.new('I', (W // step + 1, H // step + 1), fill)
        self.d = ImageDraw.Draw(self.im)

    def px(self, pts):
        return [((x - X0) / self.step, (z - Z0) / self.step) for x, z in pts]

    def poly(self, pts, v):
        if len(pts) > 2:
            self.d.polygon(self.px(pts), fill=v)

    def line(self, pts, v, width):
        self.d.line(self.px(pts), fill=v, width=max(1, round(width / self.step)), joint='curve')

    def arr(self):
        return np.array(self.im)


# ---------------------------------------------------------------- elevation
tiles = sorted(glob.glob(str(RAW / 'elevation/*_*.png')))
tx = sorted({int(Path(t).stem.split('_')[0]) for t in tiles})
ty = sorted({int(Path(t).stem.split('_')[1]) for t in tiles})
dem = np.zeros((len(ty) * 256, len(tx) * 256))
for t in tiles:
    a, b = map(int, Path(t).stem.split('_'))
    p = np.asarray(Image.open(t).convert('RGB')).astype(float)
    dem[(b - ty[0]) * 256:(b - ty[0] + 1) * 256, (a - tx[0]) * 256:(a - tx[0] + 1) * 256] = p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
gx = X0 + np.arange(W // HSTEP + 1) * HSTEP
gz = Z0 + np.arange(H // HSTEP + 1) * HSTEP
lon, lat = gx / KX + LON0, LAT0 - gz / KZ
n = 2 ** 13
px = (lon + 180) / 360 * n * 256 - tx[0] * 256 - 0.5
py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256 - ty[0] * 256 - 0.5
dem = blur(dem, 1.0)
ix, iy = np.clip(px.astype(int), 0, dem.shape[1] - 2), np.clip(py.astype(int), 0, dem.shape[0] - 2)
fx, fy = np.clip(px - ix, 0, 1)[None, :], np.clip(py - iy, 0, 1)[:, None]
g = lambda a, b: dem[np.ix_(iy + a, ix + b)]
base = (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy
print('elevation', base.shape, base.min(), base.max())

# ---------------------------------------------------------------- water
water = Raster(FSTEP)
lakes = []
for e in els:
    t = e.get('tags', {})
    if t.get('natural') == 'water' or t.get('landuse') in ('reservoir', 'basin'):
        outer, inner = rings(e)
        xs = [p for r in outer for p in r]
        if not xs:
            continue
        area = sum(abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2 for r in outer)
        if area < 1500:
            continue
        lakes.append({'name': t.get('name:en') or t.get('name') or '', 'area': area, 'outer': outer, 'inner': inner})
islets = [geom(e) for e in els if e['type'] == 'way' and e.get('tags', {}).get('place') in ('islet', 'island')]
islets += [geom(e) for e in els if e.get('tags', {}).get('name') == 'Nerhu Island Park']
lakes.sort(key=lambda l: -l['area'])
for i, l in enumerate(lakes):
    m = Raster(FSTEP)
    for r in l['outer']:
        m.poly(r, 1)
    for r in l['inner']:
        m.poly(r, 0)
    for r in islets:
        m.poly(r, 0)
    a = m.arr() > 0
    coarse = a[::2, ::2]
    vals = base[coarse[:base.shape[0], :base.shape[1]]]
    if not len(vals):
        continue
    l['level'] = float(np.median(vals))
    l['id'] = i + 1
    cur = water.arr()
    cur[a & (cur == 0)] = i + 1
    water.im = Image.fromarray(cur.astype(np.int32), 'I')
    water.d = ImageDraw.Draw(water.im)
lakes = [l for l in lakes if 'level' in l]
wid = water.arr()
river = Raster(FSTEP)
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('waterway') in ('river', 'canal'):
        river.line(geom(e), 1, 22)
riv = (river.arr() > 0) & (wid == 0)
for l in lakes[:12]:
    print('lake', l['id'], l['name'], round(l['area']), round(l['level'], 1))

isw = wid > 0
sdf = (distance(isw) - distance(~isw)) * FSTEP
sdf = sdf - np.sign(sdf) * FSTEP / 2
sdf = blur(np.clip(sdf, -200, 200), 0.8)
# Spread lake ids onto the shore so land cells know which water level applies.
near = wid.copy()
for _ in range(9):
    for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
        r = np.roll(near, s, ax)
        near = np.where(near == 0, r, near)

# ---------------------------------------------------------------- roads
CLS = {'trunk': 0, 'trunk_link': 0, 'motorway': 0, 'primary': 1, 'primary_link': 1, 'secondary': 2, 'secondary_link': 2,
       'tertiary': 3, 'tertiary_link': 3, 'residential': 4, 'unclassified': 4, 'living_street': 4, 'construction': 4,
       'service': 5, 'footway': 6, 'path': 6, 'steps': 6, 'pedestrian': 6, 'cycleway': 6, 'track': 7}
WIDTH = {0: (8.5, 15), 1: (8, 13), 2: (7.5, 11), 3: (7, 8.6), 4: (5, 5.6), 5: (4, 4.2), 6: (2.4, 2.4), 7: (3.2, 3.2), 8: (3, 3)}
OLD = [(-230, -1000), (150, -1250), (408, -1165), (800, -1150), (1180, -1010), (1290, -341), (1600, 30), (1250, 700),
       (830, 1000), (250, 720), (60, 650), (-120, 100), (-230, -600)]


def inside(p, poly):
    c = False
    for (ax, az), (bx, bz) in zip(poly, poly[1:] + poly[:1]):
        if (az > p[1]) != (bz > p[1]) and p[0] < (bx - ax) * (p[1] - az) / (bz - az) + ax:
            c = not c
    return c


ways = []
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or len(e.get('geometry', [])) < 2:
        continue
    c = CLS.get(t.get('highway'))
    if t.get('railway') == 'rail':
        c = 8
    if c is None or t.get('area') == 'yes':
        continue
    one = t.get('oneway') == 'yes' or t.get('junction') == 'roundabout'
    ways.append((c, one, bool(t.get('bridge')), t.get('name:en') or t.get('name') or '', e['nodes'], geom(e), t.get('highway') == 'steps'))
use = collections.Counter(nid for w in ways for nid in w[4])
names, nameix = [''], {'': 0}
nodes, nodeix, edges = [], {}, []


def node(nid, p):
    if nid not in nodeix:
        nodeix[nid] = len(nodes)
        nodes.append(p)
    return nodeix[nid]


def inb(p):
    return X0 + 40 < p[0] < X0 + W - 40 and Z0 + 40 < p[1] < Z0 + H - 40


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    (ax, az), (bx, bz) = pts[0], pts[-1]
    L = math.hypot(bx - ax, bz - az)
    best, bi = -1, 0
    for i, (x, z) in enumerate(pts[1:-1], 1):
        d = abs((bx - ax) * (z - az) - (bz - az) * (x - ax)) / L if L > 1e-6 else math.hypot(x - ax, z - az)
        if d > best:
            best, bi = d, i
    if best <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[:bi + 1], tol)[:-1] + simplify(pts[bi:], tol)


for c, one, bridge, name, nids, pts, steps in ways:
    if name not in nameix:
        nameix[name] = len(names)
        names.append(name)
    s = 0
    for i in range(1, len(pts)):
        if i == len(pts) - 1 or use[nids[i]] > 1:
            seg = pts[s:i + 1]
            if all(inb(p) for p in seg) and nids[s] != nids[i] or (len(seg) > 3 and all(inb(p) for p in seg)):
                w = WIDTH[c][0 if one else 1]
                if c in (4, 5) and inside(seg[len(seg) // 2], OLD):
                    w = 4.6 if c == 4 else 3.6
                edges.append({'a': node(nids[s], seg[0]), 'b': node(nids[i], seg[-1]), 'c': c, 'one': one, 'br': bridge,
                              'n': nameix[name], 'w': w, 'p': simplify(seg, 0.25), 'st': steps})
            s = i
print('nodes', len(nodes), 'edges', len(edges), 'points', sum(len(e['p']) for e in edges))

# ---------------------------------------------------------------- landcover
lc = Raster(FSTEP, 0)
COVER = {'forest': 4, 'wood': 4, 'scrub': 5, 'heath': 5, 'grass': 2, 'grassland': 2, 'meadow': 2, 'park': 2, 'garden': 2,
         'recreation_ground': 2, 'pitch': 2, 'farmland': 3, 'orchard': 4, 'quarry': 8, 'sand': 8, 'industrial': 11,
         'residential': 10, 'commercial': 1, 'retail': 1, 'cemetery': 2, 'golf_course': 2, 'stadium': 2, 'bare_rock': 6}
order = ['residential', 'industrial', 'commercial', 'retail']
polys = []
for e in els:
    t = e.get('tags', {})
    for k in ('landuse', 'natural', 'leisure'):
        v = t.get(k)
        if v in COVER and e['type'] != 'node':
            polys.append((0 if v in order else 1, v, e))
industrial = Raster(FSTEP)
for _, v, e in sorted(polys, key=lambda p: p[0]):
    for r in rings(e)[0]:
        lc.poly(r, COVER[v])
        if v == 'industrial':
            industrial.poly(r, 1)

# ---------------------------------------------------------------- airport and landmark pads
aero = collections.defaultdict(list)
for e in els:
    a = e.get('tags', {}).get('aeroway')
    if a and e['type'] == 'way':
        aero[a].append(geom(e))
rw = max(aero['runway'], key=lambda g: math.dist(g[0], g[-1]))
print('runway', rw, math.dist(rw[0], rw[-1]))
aprons = aero['apron']


def flatten(mask_pts, level=None, margin=60, line=None):
    """Blends the elevation grid to one level (or a straight profile) around a shape."""
    global base
    m = Raster(FSTEP)
    if line:
        m.line(line, 1, margin)
    else:
        m.poly(mask_pts, 1)
    a = m.arr() > 0
    d = distance(a)[::2, ::2][:base.shape[0], :base.shape[1]] * FSTEP
    sel = d <= 0
    if level is None:
        level = float(np.mean(base[sel])) if sel.any() else 0
    k = np.clip(1 - d / 140, 0, 1)
    k = k * k * (3 - 2 * k)
    base = base * (1 - k) + level * k
    return level


def read_buildings():
    """Outlines from tools/fetch_buildings.py as (ring, confidence 0..1, height in metres, presence 0..1)."""
    d = gzip.open(RAW / 'map/buildings.bin.gz').read()
    n, o = struct.unpack_from('<I', d)[0], 4
    for _ in range(n):
        lon, lat, k, conf, high, there = struct.unpack_from('<iiBBBB', d, o)
        rest = struct.unpack_from(f'<{(k - 1) * 2}h', d, o + 12)
        o += 12 + (k - 1) * 4
        ring = [(lon, lat)] + [(lon + rest[i], lat + rest[i + 1]) for i in range(0, len(rest), 2)]
        yield [xy(a / 1e7, b / 1e7) for a, b in ring], conf / 250, high / 4, there / 250


# The radar model sees roofs and treetops, so built-up ground is smoothed. Open hills keep their true shape.
built = np.zeros((H // 128 + 1, W // 128 + 1))
for ring_, *_ in read_buildings():
    i, j = int((ring_[0][1] - Z0) // 128), int((ring_[0][0] - X0) // 128)
    if 0 <= i < built.shape[0] and 0 <= j < built.shape[1]:
        built[i, j] += 1
built = np.kron(blur(built, 0.8), np.ones((4, 4)))[:base.shape[0], :base.shape[1]]
slope = np.hypot(*np.gradient(blur(base, 3), HSTEP))
smooth = blur(base, 3.2)
soft = np.clip(1.25 - slope / 0.16, 0, 1)
gentle = base * (1 - soft) + smooth * soft
town = np.clip((built - 6) / 24, 0, 1)
hills = blur(base, 0.6)
hills = hills * (1 - town) + smooth * town
# The game reads this grid through a smoothing spline. Overshoot by what the spline will take away.
for _ in range(2):
    pad_ = np.pad(hills, 1, mode='edge')
    seen = (pad_[:-2, 1:-1] + 4 * pad_[1:-1, 1:-1] + pad_[2:, 1:-1]) / 6
    pad_ = np.pad(seen, 1, mode='edge')
    seen = (pad_[1:-1, :-2] + 4 * pad_[1:-1, 1:-1] + pad_[1:-1, 2:]) / 6
    hills = hills + (hills - seen) * 0.8
# The walled city keeps the levels that its gates and palaces were built on.
gx_, gz_ = X0 + np.arange(base.shape[1]) * HSTEP, Z0 + np.arange(base.shape[0]) * HSTEP
away = np.maximum(np.maximum(-420 - gx_, gx_ - 1700)[None, :], np.maximum(-1260 - gz_, gz_ - 1130)[:, None])
k = np.clip(away / 260, 0, 1)
base = gentle * (1 - k) + hills * k
field = [p for g in aprons for p in g] + list(rw)
alevel = None
ax0, ax1 = min(p[0] for p in rw) - 120, max(p[0] for p in rw) + 120
u = np.array(rw[-1]) - np.array(rw[0])
u = u / np.hypot(*u)
v = np.array([-u[1], u[0]])
a0 = np.array(rw[0]) - u * 150
a1 = np.array(rw[-1]) + u * 150
off = [float(np.dot(np.array(p) - a0, v)) for p in field]
lo, hi = min(off) - 110, max(off) + 150
pad = [tuple(a0 + v * lo), tuple(a1 + v * lo), tuple(a1 + v * hi), tuple(a0 + v * hi)]
alevel = flatten(pad)
print('airport level', alevel)

# ---------------------------------------------------------------- buildings
def seg_dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    L = dx * dx + dz * dz
    t = 0 if L < 1e-9 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t), t


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def clip(poly, nx, nz, d):
    """Keeps the part of the polygon where nx*x + nz*z >= d."""
    out = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        da, db = nx * a[0] + nz * a[1] - d, nx * b[0] + nz * b[1] - d
        if da >= 0:
            out.append(a)
        if (da >= 0) != (db >= 0):
            k = da / (da - db)
            out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k))
    return out


def near_segs(poly):
    xs, zs = [p[0] for p in poly], [p[1] for p in poly]
    seen = {}
    for cx in range(int((min(xs) - X0) // CELL), int((max(xs) - X0) // CELL) + 1):
        for cz in range(int((min(zs) - Z0) // CELL), int((max(zs) - Z0) // CELL) + 1):
            for s in grid.get((cx, cz), ()):
                seen[id(s)] = s
    return list(seen.values())


# Imagery and map can disagree by a few metres. Find the shift that puts the fewest building corners on roads.
rng = np.random.default_rng(7)
raw, info = [], []
for ring_, conf, high, there in read_buildings():
    # Doubtful outlines that the 2023 height model can't see are sheds, trucks, or mistakes.
    if there < 0.08 and conf < 0.78 or there < 0.02 and conf < 0.85:
        continue
    raw.append(ring_)
    info.append((conf, high, there))
print('outlines', len(raw))


def corners(polys, step=2.0):
    """Points along every outline, for scoring a shift."""
    out = []
    for p in polys:
        for a, b in zip(p, p[1:] + p[:1]):
            k = max(1, int(math.dist(a, b) / step))
            out += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k)]
    return np.array(out)


# Roads painted on a 2 m grid, to count how many walls stand on tarmac.
tar = Image.new('L', (W // 2, H // 2), 0)
tar_d = ImageDraw.Draw(tar)
for e in edges:
    if e['c'] < 6:
        tar_d.line([((x - X0) / 2, (z - Z0) / 2) for x, z in e['p']], fill=1, width=max(1, round((e['w'] + 1) / 2)))
TAR = np.asarray(tar)

# Shifts are found per district because each image strip has its own error.
DIST = 1024
groups = collections.defaultdict(list)
for i, p in enumerate(raw):
    groups[(int((p[0][0] - X0) // DIST), int((p[0][1] - Z0) // DIST))].append(i)
shifts = {}
for k, idx in groups.items():
    if len(idx) < 150:
        continue
    pick = rng.choice(idx, min(900, len(idx)), replace=False)
    q = corners([raw[i] for i in pick])
    best = None
    for dx in range(-7, 8):
        for dz in range(-7, 8):
            i = ((q[:, 1] + dz - Z0) / 2).astype(int).clip(0, TAR.shape[0] - 1)
            j = ((q[:, 0] + dx - X0) / 2).astype(int).clip(0, TAR.shape[1] - 1)
            score = TAR[i, j].mean() + 0.0012 * math.hypot(dx, dz)
            if best is None or score < best[0]:
                best = (score, dx, dz)
    shifts[k] = best[1:]


def shift(x, z):
    """The local shift, blended between district centres so that no seam shows."""
    fx, fz = (x - X0) / DIST - 0.5, (z - Z0) / DIST - 0.5
    ix, iz = math.floor(fx), math.floor(fz)
    sx = sz = sw = 0.0
    for a in (0, 1):
        for b in (0, 1):
            v = shifts.get((ix + a, iz + b))
            if v:
                w = (1 - abs(fx - ix - a)) * (1 - abs(fz - iz - b)) + 1e-6
                sx, sz, sw = sx + v[0] * w, sz + v[1] * w, sw + w
    return (sx / sw, sz / sw) if sw else (0, 0)


print('shifts', collections.Counter(shifts.values()).most_common(8))
for i, p in enumerate(raw):
    sx, sz = shift(*p[0])
    raw[i] = [(a + sx, b + sz) for a, b in p]

# ---------------------------------------------------------------- lanes
# Mapped centre lines wander a few metres. Slide each one to the middle of the real gap between houses, and measure the gap.
# Roads that pass hand-built landmarks stay where the models expect them.
LANDMARK_CIRCLES = [
    (-4461, -1866, 60), (-147, -388, 10), (-2034, -4064, 46), (1581, 945, 13), (676, -1617, 13), (-347, 116, 85), (-55, -122, 24), (26, -356, 26), (205, -599, 9), (-168, -682, 16), (408, -1146, 14),
    (1167, -996, 20), (1275, -341, 22), (1599, 30, 16), (832, 995, 20), (-187, -534, 14), (808, -2737, 60),
    (-953, -3098, 40), (-112, -385, 34), (-302, -2638, 30), (582, 1148, 26), (-766, -4063, 26), (174, -2950, 26), (1060, -740, 8),
    (415, -1144, 24), (-505, 1017, 9), (145, -2950, 30), (-148, -414, 14), (-130, -352, 20), (-133, -283, 8),
    (-1099, -91, 34), (846, -1984, 32), (1027, 598, 30), (1633, 835, 26), (1618, 1075, 20), (512, -1845, 22), (512, -1800, 22), (508, -1768, 14), (560, -1900, 25),
    (560, -1712, 25), (318, 992, 14), (556, 1118, 14), (-225, -299, 16)]
CHUNK, PAD, REACH = 1024, 32, 14
OFFS = np.arange(-5, 5.01, 0.5)
at = collections.defaultdict(list)
for i, p in enumerate(raw):
    for cx in {int((q - X0 + o) // CHUNK) for q in (p[0][0],) for o in (-PAD - 40, 0, PAD + 40)}:
        for cz in {int((q - Z0 + o) // CHUNK) for q in (p[0][1],) for o in (-PAD - 40, 0, PAD + 40)}:
            at[(cx, cz)].append(i)
samples = collections.defaultdict(list)
for ei, e in enumerate(edges):
    if not 2 <= e['c'] <= 5 or e['br'] or e['a'] == e['b']:
        continue
    run = 0.0
    for a, b in zip(e['p'], e['p'][1:]):
        L = math.dist(a, b)
        if L < 0.5:
            continue
        nx, nz = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
        k = max(1, round(L / 5))
        for i in range(k):
            t = (i + 0.5) / k
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            samples[(int((x - X0) // CHUNK), int((z - Z0) // CHUNK))].append((ei, run + L * t, x, z, nx, nz))
        run += L
found = collections.defaultdict(list)
for key, ss in samples.items():
    if len(at[key]) < 40:
        continue
    ox, oz = X0 + key[0] * CHUNK - PAD, Z0 + key[1] * CHUNK - PAD
    n = CHUNK + 2 * PAD
    im = Image.new('L', (n, n), 0)
    d_ = ImageDraw.Draw(im)
    for i in at[key]:
        d_.polygon([(x - ox, z - oz) for x, z in raw[i]], fill=1)
    solid = np.asarray(im) > 0
    clear = np.zeros((n, n), np.float32)
    grow = solid.copy()
    for ring_ in range(REACH):
        clear[~grow] += 1
        g2 = grow.copy()
        g2[1:] |= grow[:-1]
        g2[:-1] |= grow[1:]
        g2[:, 1:] |= grow[:, :-1]
        g2[:, :-1] |= grow[:, 1:]
        if ring_ % 2:  # alternating plus and square kernels keep the distance close to round
            g2[1:, 1:] |= grow[:-1, :-1]
            g2[:-1, :-1] |= grow[1:, 1:]
            g2[1:, :-1] |= grow[:-1, 1:]
            g2[:-1, 1:] |= grow[1:, :-1]
        grow = g2
    S_ = np.array([q[2:] for q in ss])
    X_ = S_[:, 0:1] + S_[:, 2:3] * OFFS
    Z_ = S_[:, 1:2] + S_[:, 3:4] * OFFS
    c_ = clear[(Z_ - oz).astype(int).clip(0, n - 1), (X_ - ox).astype(int).clip(0, n - 1)]
    pick = (np.minimum(c_, 7) - 0.22 * np.abs(OFFS)).argmax(1)
    for q, k, w in zip(ss, pick, c_[np.arange(len(ss)), pick]):
        found[q[0]].append((q[1], OFFS[k], w))
move = collections.defaultdict(list)
new = {}
for ei, f in found.items():
    e = edges[ei]
    f.sort()
    s_, o_, w_ = (np.array(v) for v in zip(*f))
    if len(o_) > 2:
        o_ = np.array([np.median(o_[max(0, i - 2):i + 3]) for i in range(len(o_))])
    if e['c'] <= 3:
        o_ = o_.clip(-3, 3)
    P_ = e['p']
    if any(math.hypot(q[0] - x, q[1] - z) < r_ + 14 for q in (P_[0], P_[len(P_) // 2], P_[-1]) for x, z, r_ in LANDMARK_CIRCLES):
        o_ = o_ * 0
    run, pts = 0.0, []
    for i, p in enumerate(P_):
        a, b = P_[max(0, i - 1)], P_[min(len(P_) - 1, i + 1)]
        L = math.dist(a, b) or 1
        o = float(np.interp(run, s_, o_))
        pts.append((p[0] - (b[1] - a[1]) / L * o, p[1] + (b[0] - a[0]) / L * o))
        if i + 1 < len(P_):
            run += math.dist(p, P_[i + 1])
    new[ei] = pts
    move[e['a']].append((pts[0][0] - P_[0][0], pts[0][1] - P_[0][1]))
    move[e['b']].append((pts[-1][0] - P_[-1][0], pts[-1][1] - P_[-1][1]))
    # Lanes take the width that the houses leave. Highways and avenues keep theirs.
    gap = float(np.percentile(w_, 35)) * 2
    if e['c'] == 4:
        e['w'] = round(min(max(gap - 0.6, 3.6), 6.5 if gap > 9 else 5.6), 1)
    elif e['c'] == 5:
        e['w'] = round(min(max(gap - 0.6, 3.0), 4.2), 1)
    else:
        e['w'] = round(min(max(gap - 1.6, 6.0), e['w']), 1)
for ei, pts in new.items():
    edges[ei]['p'] = pts
step = {n_: (sum(v[0] for v in m) / len(m), sum(v[1] for v in m) / len(m)) for n_, m in move.items()}
nodes = [(x + step[i][0], z + step[i][1]) if i in step else (x, z) for i, (x, z) in enumerate(nodes)]
for e in edges:
    if e['a'] in step or e['b'] in step:
        e['p'] = [nodes[e['a']]] + list(e['p'][1:-1]) + [nodes[e['b']]]
off = [math.hypot(*v) for v in step.values()]
print('lanes moved', len(new), 'median', round(float(np.median(off)), 2), 'most', round(max(off), 2), 'widths', np.percentile([e['w'] for e in edges if e['c'] == 4], [5, 25, 50, 75, 95]))

# The dead-end lane at Bagore ki Haveli stops at the door of its court, which the game builds by hand.
for e in edges:
    if e['c'] == 4 and math.hypot(e['p'][-1][0] + 126, e['p'][-1][1] + 379) < 4:
        nodes[e['b']] = (-129.9, -393.5)
        e['p'] = [q for q in e['p'][:-1] if q[1] < -396] + [nodes[e['b']]]

CELL = 48
grid = collections.defaultdict(list)
for ei, e in enumerate(edges):
    for a, b in zip(e['p'], e['p'][1:]):
        r = e['w'] / 2 + 14
        for cx in range(int((min(a[0], b[0]) - r - X0) // CELL), int((max(a[0], b[0]) + r - X0) // CELL) + 1):
            for cz in range(int((min(a[1], b[1]) - r - Z0) // CELL), int((max(a[1], b[1]) + r - Z0) // CELL) + 1):
                grid[(cx, cz)].append((a, b, e['w'] / 2, e['c'], ei))

exclude = []  # Outlines of places the game builds by hand.
for e in els:
    n_ = e.get('tags', {}).get('name:en') or e.get('tags', {}).get('name')
    if e['type'] == 'way' and (n_ in ('City Palace', 'Jagmandir Island', 'Jagniwas Island', 'Nerhu Island Park', 'Celebration Mall', 'Jagdish Mandir')):
        exclude.append(geom(e))
termb = [geom(e) for e in els if e['type'] == 'way' and e.get('tags', {}).get('building') and 20300 < geom(e)[0][0] < 21600 and -5400 < geom(e)[0][1] < -4200]
stationb = [geom(e) for e in els if e['type'] == 'way' and e.get('tags', {}).get('building') == 'train_station']
exclude += termb + stationb

inst = Raster(FSTEP)
worship = []
for e in els:
    t = e.get('tags', {})
    if t.get('amenity') in ('school', 'college', 'university', 'hospital', 'police', 'library'):
        if e['type'] == 'way':
            inst.poly(geom(e), 1)
    if t.get('amenity') == 'place_of_worship' or t.get('building') in ('temple', 'mosque'):
        g_ = geom(e) or [xy(e['lon'], e['lat'])]
        n_ = ((t.get('name') or '') + (t.get('religion') or '') + (t.get('building') or '')).lower()
        worship.append((sum(p[0] for p in g_) / len(g_), sum(p[1] for p in g_) / len(g_), 'mosq' in n_ or 'masj' in n_ or 'darga' in n_ or 'muslim' in n_))
instA, indA = inst.arr() > 0, industrial.arr() > 0

dens = np.zeros((H // 128 + 1, W // 128 + 1))
for p, (conf, high, there) in zip(raw, info):
    i, j = int((p[0][1] - Z0) // 128), int((p[0][0] - X0) // 128)
    if 0 <= i < dens.shape[0] and 0 <= j < dens.shape[1] and abs(area(p)) > 35:
        dens[i, j] += 0.55
dens = blur(dens, 1.2)

# What a building is used for. The game picks its front, sign, and roof from this.
USE = {'hotel': 1, 'school': 2, 'hospital': 3, 'bank': 4, 'food': 5, 'chemist': 6, 'mall': 7, 'office': 8, 'hall': 9, 'fuel': 10}
KIND = {'hotel': 'hotel', 'guest_house': 'hotel', 'hostel': 'hotel', 'motel': 'hotel', 'school': 'school', 'college': 'school', 'university': 'school',
        'kindergarten': 'school', 'hospital': 'hospital', 'clinic': 'hospital', 'doctors': 'hospital', 'nursing_home': 'hospital', 'bank': 'bank',
        'restaurant': 'food', 'cafe': 'food', 'fast_food': 'food', 'bar': 'food', 'pharmacy': 'chemist', 'mall': 'mall', 'department_store': 'mall',
        'supermarket': 'mall', 'police': 'office', 'courthouse': 'office', 'townhall': 'office', 'post_office': 'office', 'library': 'office',
        'public_building': 'office', 'government': 'office', 'museum': 'office', 'cinema': 'hall', 'theatre': 'hall', 'events_venue': 'hall',
        'community_centre': 'hall', 'conference_centre': 'hall', 'commercial': None}
RANK = ['mall', 'hospital', 'school', 'hotel', 'bank', 'office', 'hall', 'chemist', 'food']


def use_of(t):
    for k in ('tourism', 'amenity', 'healthcare', 'shop', 'building', 'office'):
        u = KIND.get(t.get(k))
        if u:
            return u
    return None


pois, campus, levels = [], [], []
for e in els:
    t = e.get('tags', {})
    g_ = geom(e) if e['type'] == 'way' else []
    u = use_of(t)
    if u:
        if len(g_) > 3:
            campus.append((u, g_))
        elif 'lat' in e:
            pois.append((RANK.index(u), u, xy(e['lon'], e['lat'])))
    if t.get('building') and len(g_) > 3:
        try:
            up = float(t['height'].split()[0]) if 'height' in t else float(t['building:levels']) * 3.2
            levels.append((g_, up))
        except (KeyError, ValueError):
            pass


def facing(p, segs):
    """Index of the wall that faces the nearest road, its distance, and that road's class and edge."""
    front, fd, fcl, fe = 255, 1e9, 9, -1
    for qi, (q0, q1) in enumerate(zip(p, p[1:] + p[:1])):
        if math.dist(q0, q1) < 2.0:
            continue
        m = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
        for a, b, hw, cl, ei in segs:
            if cl > 6:
                continue
            d = seg_dist(m, a, b)[0] - hw + (2.5 if cl == 6 else 0)
            # A wall that looks at the road beats a side wall that is a little closer.
            ln = math.dist(q0, q1)
            out = ((q1[1] - q0[1]) / ln, -(q1[0] - q0[0]) / ln)
            k = seg_dist(m, a, b)[1]
            to = (a[0] + (b[0] - a[0]) * k - m[0], a[1] + (b[1] - a[1]) * k - m[1])
            tl = math.hypot(*to) or 1
            d += 3 * (1 - (out[0] * to[0] + out[1] * to[1]) / tl)
            if d < fd:
                front, fd, fcl, fe = qi, d, cl, ei
    return front, fd, fcl, fe


# Neighbourhoods with their own look. Outlines are in world metres.
WEST = [(-760, -860), (-240, -860), (-150, -760), (-215, -560), (-225, -130), (-440, -130), (-620, -420)]
VILLAS = [[(-100, -4300), (1500, -4300), (1700, -2950), (700, -2450), (-150, -2500)], [(-1700, -1700), (-500, -1900), (-400, -1000), (-1500, -700)]]
SECTORS = [[(2300, 300), (4600, 300), (4900, 4200), (1200, 4600), (1500, 1500)], [(5200, -2400), (8200, -2600), (8200, -900), (5200, -700)]]
# The royal cenotaphs at Ahar, and the lakeside hotel whose wings copy a Mewar palace.
AHAR = [(3594, -1330), (3640, -1348), (3694, -1345), (3700, -1172), (3600, -1172)]
UDAIVILAS = [(-1275, -225), (-1150, -225), (-1050, -70), (-1070, 105), (-1220, 105), (-1275, 20)]
ZONE = {'city': 0, 'old': 1, 'lakefront': 2, 'sector': 3, 'villas': 4, 'industry': 5, 'village': 6}
BAZAAR = re.compile('bazaar|bazar|market|mandi|chowk|chohatta|ghanta|jagdish|bohrwadi|mochi', re.I)

stack = collections.defaultdict(list)
out_b, stats, drop = collections.defaultdict(list), collections.Counter(), collections.Counter()
keep = []
order_ = sorted(range(len(raw)), key=lambda i: -abs(area(raw[i])))
for i in order_:
    p = raw[i]
    conf, high, there = info[i]
    if not all(inb(q) for q in p):
        continue
    if area(p) < 0:
        p = p[::-1]
    p = simplify(p + [p[0]], 0.5)[:-1]
    if len(p) < 3:
        continue
    A0 = area(p)
    c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    dn = dens[min(dens.shape[0] - 1, int((c[1] - Z0) // 128)), min(dens.shape[1] - 1, int((c[0] - X0) // 128))]
    if A0 < (10 if dn < 14 else 14):
        drop['tiny'] += 1
        continue
    ci, cj = int((c[1] - Z0) // FSTEP), int((c[0] - X0) // FSTEP)
    if sdf[ci, cj] < 1 or riv[ci, cj]:
        drop['water'] += 1
        continue
    if inside(c, pad) and not any(inside(c, t) for t in termb) and abs(float(np.dot(np.array(c) - a0, v))) < 160:
        drop['runway'] += 1
        continue
    if any(math.hypot(c[0] - x, c[1] - z) < r_ for x, z, r_ in LANDMARK_CIRCLES) or any(inside(c, q) for q in exclude):
        drop['landmark'] += 1
        continue
    # The model sometimes outlines one roof twice.
    cell = (int(c[0] // 24), int(c[1] // 24))
    if any(inside(c, q) for a in (-1, 0, 1) for b in (-1, 0, 1) for q in stack[(cell[0] + a, cell[1] + b)]):
        drop['twice'] += 1
        continue
    segs = near_segs(p)
    ok = True
    for a, b, hw, cl, ei in segs:
        if cl == 7:
            continue
        # A path may cut a corner off a large building, but it never removes the building.
        big = cl == 6 and A0 > 60 or cl == 5 and A0 > 900
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz)
        if L < 0.3:
            continue
        nx, nz = -dz / L, dx / L
        # Only corners beside this segment matter, or a road that crosses the outline.
        hit = any(seg_dist((q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t), a, b)[0] < hw + 0.3
                  for q0, q1 in zip(p, p[1:] + p[:1]) for t in (0, 0.25, 0.5, 0.75))
        if not hit:
            hit = any(inside((a[0] + dx * t, a[1] + dz * t), p) for t in (0, 0.25, 0.5, 0.75, 1))
        if not hit:
            continue
        d0 = nx * a[0] + nz * a[1]
        side = 1 if nx * c[0] + nz * c[1] >= d0 else -1
        cut = clip(p, nx * side, nz * side, d0 * side + hw + 0.45)
        if big and (len(cut) < 3 or area(cut) < A0 * 0.45):
            continue
        p = cut
        if len(p) < 3 or area(p) < max(10, A0 * 0.3):
            ok = False
            break
        c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    if not ok:
        drop['road'] += 1
        continue
    p = simplify(p + [p[0]], 0.3)[:-1]
    if len(p) < 3 or area(p) < 10:
        drop['road'] += 1
        continue
    p = p[:60]
    stack[cell].append(p)
    keep.append([p, c, area(p), high, there, dn, segs])

# Hand each mapped business to the building it stands in, or to the largest one beside it.
near_b = collections.defaultdict(list)
for i, k in enumerate(keep):
    near_b[(int(k[1][0] // 32), int(k[1][1] // 32))].append(i)
uses = {}


def around(q):
    return [i for a in (-1, 0, 1) for b in (-1, 0, 1) for i in near_b[(int(q[0] // 32) + a, int(q[1] // 32) + b)]]


for _, u, q in sorted(pois):
    best = None
    for i in around(q):
        p, c, A = keep[i][:3]
        d = 0 if inside(q, p) else min(seg_dist(q, a, b)[0] for a, b in zip(p, p[1:] + p[:1]))
        if d < 14 and i not in uses and A > 45:
            score = d - min(A, 400) / 60
            if best is None or score < best[0]:
                best = (score, i)
    if best:
        uses[best[1]] = u
for u, g_ in campus:
    x0_, x1_, z0_, z1_ = min(q[0] for q in g_), max(q[0] for q in g_), min(q[1] for q in g_), max(q[1] for q in g_)
    for a in range(int(x0_ // 32), int(x1_ // 32) + 1):
        for b in range(int(z0_ // 32), int(z1_ // 32) + 1):
            for i in near_b[(a, b)]:
                if keep[i][2] > 70 and i not in uses and inside(keep[i][1], g_):
                    uses[i] = u
print('uses', collections.Counter(uses.values()))
tall = {}
for g_, up in levels:
    m = (sum(q[0] for q in g_) / len(g_), sum(q[1] for q in g_) / len(g_))
    for i in around(m):
        if inside(keep[i][1], g_) or inside(m, keep[i][0]):
            tall[i] = up

for i, (p, c, A, high, there, dn, segs) in enumerate(keep):
    front, fd, fcl, fe = facing(p, segs)
    fd = max(0, fd)
    ci, cj = int((c[1] - Z0) // FSTEP), int((c[0] - X0) // FSTEP)
    old, west = inside(c, OLD), inside(c, WEST)
    u = uses.get(i)
    r = rng.random()
    # Roofs measured from space run about half a metre low on narrow plots.
    h = tall.get(i) or max(3.2, high + 0.5) if there > 0.05 else 3.2 + r * 0.6
    if A < 22:
        h = min(h, 7)
    street = names[edges[fe]['n']] if fe >= 0 else ''
    zone = 'old' if old else 'lakefront' if west else None
    if zone and sdf[ci, cj] < 90 and c[0] < 200:
        zone = 'lakefront'
    grave, resort = inside(c, AHAR), inside(c, UDAIVILAS)
    ww = [m for x, z, m in worship if abs(x - c[0]) < 14 and abs(z - c[1]) < 14]
    if grave:
        ty_ = 12
    elif resort:
        ty_, zone, h = 2, 'lakefront', max(h, 5)
    elif ww and A < 420 and A > 24:
        ty_ = 11 if ww[0] else 10
        worship = [q for q in worship if math.hypot(q[0] - c[0], q[1] - c[1]) > 25]
    elif zone:
        if u in ('school', 'hospital', 'office') and A > 160:
            ty_ = 9
        elif (fd < 4 and A < 260 and u != 'hotel'
              and (fcl <= 3 or r < (0.85 if BAZAAR.search(street) else 0.3 if fcl == 4 else 0.12))):
            ty_ = 1
        else:
            ty_ = 2 if A > 150 and r < 0.75 or u == 'hotel' else 0
    elif indA[ci, cj] and A > 130 and h < 13:
        ty_ = 7
    elif instA[ci, cj] or u in ('school', 'hospital', 'office', 'hall') and A > 90:
        ty_ = 9
    elif u == 'mall' and A > 300:
        ty_ = 6
    elif dn < 5 and A > 650 and h < 11:
        ty_ = 7
    elif dn < 5 and h < 7.5 and A < 220 and not (fd < 9 and fcl <= 2):
        ty_ = 8
    elif h > 13.5 and A > 120:
        ty_ = 6 if fd < 16 and fcl <= 2 and r < 0.3 or u in ('bank',) else 5
    elif fd < 11 and fcl <= 2 or fd < 6 and fcl == 3 and r < 0.75 or u in ('bank', 'chemist', 'mall') or BAZAAR.search(street) and fd < 5:
        ty_ = 4
    elif A > 1300 and h < 9:
        ty_ = 7 if fcl > 2 else 4
    else:
        ty_ = 4 if fd < 3 and r < 0.1 else 3
    if not zone:
        zone = ('industry' if ty_ == 7 else 'village' if ty_ == 8 or dn < 5 else 'sector' if any(inside(c, q) for q in SECTORS)
                else 'villas' if any(inside(c, q) for q in VILLAS) else 'city')
    if fd > 26:
        front = 255
    stats[ty_] += 1
    out_b[(int((c[1] - Z0) // TILE), int((c[0] - X0) // TILE))].append(
        (ty_, min(255, round(h / 0.3)), front, min(255, int(fd * 4)), int(rng.integers(0, 65536)), USE.get(u, 0) | ZONE[zone] << 4, p))
print('kept', sum(stats.values()), dict(stats), 'dropped', dict(drop), 'most in a tile', max(map(len, out_b.values())))

# ---------------------------------------------------------------- final land cover
cover = lc.arr()
d2 = blur(np.kron(dens, np.ones((8, 8)))[:cover.shape[0] + 8, :cover.shape[1] + 8], 3)[:cover.shape[0], :cover.shape[1]]
sl = np.kron(slope, np.ones((2, 2)))[:cover.shape[0], :cover.shape[1]]
free = np.isin(cover, (0, 3, 10))
cover = np.where(free & (d2 > 22), 1, cover)
cover = np.where(np.isin(cover, (0, 3)) & (d2 > 6) & (d2 <= 22), 10, cover)
noise = blur(rng.random(cover.shape), 9)
noise = (noise - noise.min()) / (noise.max() - noise.min())
wild = np.isin(cover, (0, 5))
cover = np.where(wild & (sl > 0.13), 6, cover)
cover = np.where((cover == 0) & (noise > 0.46), 3, cover)
cover = np.where((cover == 0) & (noise < 0.4), 5, cover)
ap = Raster(FSTEP)
ap.poly(pad, 1)
cover = np.where(ap.arr() > 0, 9, cover)
for a in aprons:
    r = Raster(FSTEP)
    r.poly(a, 1)
    cover = np.where(r.arr() > 0, 11, cover)
# Lanes inside the old walls are paved, whatever the land-use map says.
walled = Raster(FSTEP)
walled.poly(OLD, 1)
cover = np.where((walled.arr() > 0) & np.isin(cover, (0, 3, 5, 10)), 1, cover)
cover = np.where(isw, 7, cover)
cover = np.where(riv, 12, cover)
print('cover', collections.Counter(cover.flatten().tolist()))

# ---------------------------------------------------------------- places
places = []
KEEP = {'tourism', 'historic', 'amenity', 'leisure', 'railway', 'place', 'shop', 'aeroway', 'office'}
for e in els:
    t = e.get('tags', {})
    nm = t.get('name:en') or t.get('name')
    if not nm or 'highway' in t:
        continue
    kind = next((f'{k}={t[k]}' for k in ('place', 'historic', 'tourism', 'amenity', 'railway', 'leisure', 'shop', 'aeroway') if k in t), None)
    if not kind:
        continue
    g_ = geom(e) or ([xy(e['lon'], e['lat'])] if 'lat' in e else [])
    if g_:
        x, z = sum(p[0] for p in g_) / len(g_), sum(p[1] for p in g_) / len(g_)
        if inb((x, z)):
            places.append([round(x), round(z), nm, kind])
signals = [[round(a, 1) for a in xy(e['lon'], e['lat'])] for e in els if e['type'] == 'node' and e.get('tags', {}).get('highway') == 'traffic_signals']

# ---------------------------------------------------------------- write
sections = {}
blob = bytearray()


def put(name, data):
    while len(blob) % 4:
        blob.append(0)
    sections[name] = [len(blob), len(data)]
    blob.extend(data)


# ---------------------------------------------------------------- hills
def carve(h0, keep):
    """Cuts gullies into steep open hillsides, which the elevation model is too coarse to hold. keep is 0 where the land must stay."""
    rows, cols = h0.shape
    slope = np.hypot(*np.gradient(blur(h0, 1.2), HSTEP))
    k = np.clip((slope - 0.09) / 0.16, 0, 1)
    k = np.clip(blur(k * k * (3 - 2 * k), 1) * 1.3, 0, 1) * keep
    rng = np.random.default_rng(7)
    rough = sum(blur(rng.standard_normal(h0.shape), s) * s * a for s, a in ((0.7, 9), (1.6, 16)))
    h = h0 + rough * k
    near = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    for _ in range(7):
        # Water takes the steepest way down. Where much of it meets, it cuts deeper.
        best, to = np.zeros(h.shape), np.arange(h.size).reshape(h.shape)
        ids = to.copy()
        for dy, dx in near:
            drop = (h - np.roll(h, (-dy, -dx), (0, 1))) / math.hypot(dy, dx)
            better = drop > best
            best = np.where(better, drop, best)
            to = np.where(better, np.roll(ids, (-dy, -dx), (0, 1)), to)
        flow, down = [1.0] * h.size, to.ravel().tolist()
        for i in np.argsort(-h, axis=None).tolist():
            if down[i] != i:
                flow[down[i]] += flow[i]
        flow = np.array(flow).reshape(h.shape)
        cut = np.minimum(1.1 * np.sqrt(np.minimum(flow, 160)) * best / HSTEP, 5) * 1.6
        h = h - cut * k
        h = h * 0.9 + blur(h, 0.6) * 0.1
    d = h - h0
    # Spurs stand as far above the old slope as gullies lie below it.
    d = d - blur(d, 5)
    return h0 + np.clip(d * 1.5, -20, 16) * k


# Roads, paths, houses, and lookouts keep the ground they were placed on.
still = Raster(HSTEP)
for e in edges:
    still.line(e['p'], 1, HSTEP * 3)
spots = [p[0] for items in out_b.values() for *_, p in items]
for (x, z), r in [(s, 1.6) for s in spots] + [((612, 1458), 3), ((-6685, -5303), 3), ((570, 1172), 3)]:
    u, v = (x - X0) / HSTEP, (z - Z0) / HSTEP
    still.d.ellipse((u - r, v - r, u + r, v + r), fill=1)
base = carve(base, np.clip(blur(1.0 - (still.arr() > 0), 1) * 1.6 - 0.6, 0, 1))
hmin = float(base.min()) - 2
put('height', np.round((base - hmin) * 50).clip(0, 65535).astype('<u2').tobytes())
put('shore', np.round(np.clip(sdf, -126, 126)).astype(np.int8).tobytes())
put('lake', near.astype(np.uint8).tobytes())
put('cover', cover.astype(np.uint8).tobytes())
# Real ground colour every 32 m. The satellite image spans the box that tools/fetch_buildings.py downloads, in Web Mercator.
photo = Image.open(RAW / 'map/ground.webp').convert('RGB')
merc = lambda la: math.asinh(math.tan(math.radians(la)))
gw, gh = W // HSTEP + 1, H // HSTEP + 1
lon_ = LON0 + (X0 + np.arange(gw) * HSTEP) / KX
lat_ = LAT0 - (Z0 + np.arange(gh) * HSTEP) / KZ
px = ((lon_ - 73.595) / 0.34 * photo.width).clip(0, photo.width - 1).astype(int)
top_, low_ = merc(24.685), merc(24.485)
py = np.array([(top_ - merc(la)) / (top_ - low_) * photo.height for la in lat_]).clip(0, photo.height - 1).astype(int)
soil = np.stack([blur(np.asarray(photo)[..., k].astype(float), 0.8) for k in range(3)], -1)[py][:, px]
# Five bits a channel keeps the file small, and the mesh blends between samples anyway.
put('soil', (np.round(soil / 8) * 8).clip(0, 248).astype(np.uint8).tobytes())
put('nodes', np.array(nodes, '<f4').tobytes())
eb = bytearray()
for e in edges:
    fl = (1 if e['one'] else 0) | (2 if e['br'] else 0) | (4 if e['st'] else 0)
    eb += struct.pack('<IIBBHBB', e['a'], e['b'], e['c'], fl, e['n'], round(e['w'] * 10), len(e['p']) if len(e['p']) < 256 else 255)
    for x, z in e['p'][:255]:
        eb += struct.pack('<ff', x, z)
put('edges', bytes(eb))
index = np.zeros((NZ * NX, 2), '<u4')
bb = bytearray()
for (tz_, tx_), items in sorted(out_b.items()):
    if not (0 <= tz_ < NZ and 0 <= tx_ < NX):
        continue
    index[tz_ * NX + tx_] = (len(bb), len(items))
    ox, oz = X0 + tx_ * TILE, Z0 + tz_ * TILE
    for ty_, high, front, fd, seed, use, p in items:
        bb += struct.pack('<BBBBHBB', ty_, high, front, fd, seed, len(p), use)
        for x, z in p:
            bb += struct.pack('<hh', round((x - ox) * 10), round((z - oz) * 10))
put('bindex', index.tobytes())
put('buildings', bytes(bb))
r1 = lambda g_: [[round(a, 1), round(b, 1)] for a, b in g_]
head = {
    'x0': X0, 'z0': Z0, 'nx': NX, 'nz': NZ, 'tile': TILE, 'hstep': HSTEP, 'fstep': FSTEP, 'hmin': hmin, 'hscale': 0.02,
    'edges': len(edges), 'names': names, 'places': places, 'signals': signals,
    'lakes': [{'id': l['id'], 'name': l['name'], 'level': round(l['level'], 2), 'area': round(l['area']),
               'rings': [r1(simplify(r, 4)) for r in l['outer']], 'holes': [r1(simplify(r, 4)) for r in l['inner']]} for l in lakes],
    'airport': {'runway': r1(rw), 'level': round(alevel, 2), 'aprons': [r1(a) for a in aprons], 'taxiways': [r1(a) for a in aero['taxiway']],
                'stands': [r1(a) for a in aero['parking_position']], 'pad': r1(pad), 'buildings': [r1(t) for t in termb], 'hangars': [r1(a) for a in aero['hangar']], 'helipads': [r1(a) for a in aero['helipad']]},
    'landmarks': {}, 'sections': sections}
for e in els:
    t = e.get('tags', {})
    nm = t.get('name:en') or t.get('name')
    if e['type'] == 'way' and nm in ('City Palace', 'Jagmandir Island', 'jagmandir palace', 'Jagniwas Island', 'Nerhu Island Park', 'Celebration Mall', 'Jagdish Mandir', 'Sajjan Garh - Monsoon Palace', 'Saheliyon-Ki-Bari', 'Maharana Bhupal Stadium', 'Solar Observatory', 'Sukhadia Circle', 'Dudh Talai', 'Hathi Pol (Elephant Gate)', 'Delhi Gate', 'Suraj Pol (Sun Gate)', 'Kishan Pol', 'Udaipol', 'Clock Tower', 'Chand Pol', 'Daiji Bridge Pol', 'Arsi Vikas'):
        head['landmarks'][nm] = r1(geom(e))
head['landmarks']['station'] = [r1(s) for s in stationb]
head['lines'] = [r1(geom(e)) for e in els if e['type'] == 'way' and e.get('tags', {}).get('power') == 'line']
head['tanks'] = [[round(v, 1) for v in (sum(p[0] for p in g_) / len(g_), sum(p[1] for p in g_) / len(g_))] for e in els
                 if e.get('tags', {}).get('man_made') == 'water_tower' for g_ in [geom(e) or [xy(e['lon'], e['lat'])]]]
head['walls'] = [r1(geom(e)) for e in els if e['type'] == 'way' and e.get('tags', {}).get('barrier') == 'city_wall']
head['piers'] = [r1(geom(e)) for e in els if e['type'] == 'way' and e.get('tags', {}).get('man_made') == 'pier']
hj = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode()
while (len(hj) + 4) % 4:
    hj += b' '
payload = struct.pack('<I', len(hj)) + hj + bytes(blob)
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'udaipur.bin').write_bytes(gzip.compress(payload, 9, mtime=0))
print('header', len(hj), 'raw', len(payload), 'gz', (OUT / 'udaipur.bin').stat().st_size, {k: v[1] for k, v in sections.items()})
