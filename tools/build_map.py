"""Builds public/world/udaipur.bin from open data in assets-src.

Inputs: OpenStreetMap extracts, Microsoft building outlines, and Terrarium elevation tiles.
Run from the project root: python3 -I tools/build_map.py

World axes: x is metres east and z is metres south of City Palace. Heights are metres above sea level.
"""
import collections
import glob
import gzip
import json
import math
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
for f in ('map/osm-features.json.gz', 'map/osm-buildings.json.gz'):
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


# Smooth the surface model: buildings and trees otherwise leave bumps in the streets.
urban = blur((np.isin(lc.arr(), (1, 10, 11))).astype(float), 6)[::2, ::2][:base.shape[0], :base.shape[1]]
slope = np.hypot(*np.gradient(blur(base, 3), HSTEP))
soft = np.clip(1.25 - slope / 0.16, 0, 1)
base = base * (1 - soft) + blur(base, 3.2) * soft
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
bl = [json.loads(l) for l in gzip.open(RAW / 'map/footprints.jsonl.gz')]
print('footprints', len(bl))
CELL = 48
grid = collections.defaultdict(list)
for ei, e in enumerate(edges):
    if e['c'] == 6 and not e['st']:
        pass
    for a, b in zip(e['p'], e['p'][1:]):
        r = e['w'] / 2 + 14
        for cx in range(int((min(a[0], b[0]) - r - X0) // CELL), int((max(a[0], b[0]) + r - X0) // CELL) + 1):
            for cz in range(int((min(a[1], b[1]) - r - Z0) // CELL), int((max(a[1], b[1]) + r - Z0) // CELL) + 1):
                grid[(cx, cz)].append((a, b, e['w'] / 2, e['c'], ei))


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
raw = []
for b in bl:
    p = [xy(*c) for c in b['c'][:-1]]
    raw.append(p)


def best_shift(sample):
    best = None
    for dx in range(-6, 7, 2):
        for dz in range(-6, 7, 2):
            hit = 0
            for p in sample:
                c = (sum(q[0] for q in p) / len(p) + dx, sum(q[1] for q in p) / len(p) + dz)
                for a, b, hw, cl, _ in grid.get((int((c[0] - X0) // CELL), int((c[1] - Z0) // CELL)), ()):
                    if cl < 6:
                        d = seg_dist(c, a, b)[0]
                        if d < hw + 3:
                            hit += 1
                            break
            if best is None or (hit, abs(dx) + abs(dz)) < best[0]:
                best = ((hit, abs(dx) + abs(dz)), dx, dz)
    return best


# Shifts are found per district because each image strip has its own error.
DIST = 1536
groups = collections.defaultdict(list)
for i, p in enumerate(raw):
    groups[(int((p[0][0] - X0) // DIST), int((p[0][1] - Z0) // DIST))].append(i)
shifts = {}
for k, idx in groups.items():
    if len(idx) < 150:
        shifts[k] = (0, 0)
        continue
    pick = rng.choice(idx, min(450, len(idx)), replace=False)
    b = best_shift([raw[i] for i in pick])
    shifts[k] = (b[1], b[2])
print('shifts', collections.Counter(shifts.values()).most_common(8))

exclude = []  # landmark footprints: the game builds these by hand
LANDMARK_CIRCLES = [
    (-4461, -1866, 60), (-347, 116, 85), (26, -356, 26), (205, -599, 9), (-168, -682, 16), (408, -1146, 14),
    (1167, -996, 20), (1275, -341, 22), (1599, 30, 16), (832, 995, 20), (-187, -534, 14), (808, -2737, 60),
    (-953, -3098, 40), (-112, -385, 34), (-302, -2638, 30), (582, 1148, 26), (-766, -4063, 26), (174, -2950, 26), (1060, -740, 8),
    (415, -1144, 24), (-505, 1017, 9), (145, -2950, 30), (-148, -414, 14), (-130, -352, 20), (-133, -283, 8),
    (1633, 835, 26), (1618, 1075, 20), (512, -1845, 22), (512, -1800, 22), (508, -1768, 14), (560, -1900, 25),
    (560, -1712, 25), (318, 992, 14), (556, 1118, 14), (-225, -299, 16)]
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
for p in raw:
    i, j = int((p[0][1] - Z0) // 128), int((p[0][0] - X0) // 128)
    if 0 <= i < dens.shape[0] and 0 <= j < dens.shape[1]:
        dens[i, j] += 1
dens = blur(dens, 1.2)

def facing(p, segs):
    """Index of the wall that faces the nearest road, its distance, and that road's class."""
    front, fd, fcl = 255, 1e9, 9
    for qi, (q0, q1) in enumerate(zip(p, p[1:] + p[:1])):
        if math.dist(q0, q1) < 2.2:
            continue
        m = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
        for a, b, hw, cl, _ in segs:
            if cl > 6:
                continue
            d = seg_dist(m, a, b)[0] - hw + (2.5 if cl == 6 else 0)
            if d < fd:
                front, fd, fcl = qi, d, cl
    return front, fd, fcl


def split(p, target):
    """Cuts a polygon across its long axis until each piece is near the target area."""
    A = area(p)
    if A < target * 1.6 or len(p) < 3:
        return [p] if A > 14 else []
    best, u = 0, (1, 0)
    for a, b in zip(p, p[1:] + p[:1]):
        L = math.dist(a, b)
        if L > best:
            best, u = L, ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    w = (-u[1], u[0])
    ex = [q[0] * u[0] + q[1] * u[1] for q in p]
    ez = [q[0] * w[0] + q[1] * w[1] for q in p]
    if max(ez) - min(ez) > max(ex) - min(ex):
        u, ex = w, ez
    d = min(ex) + (max(ex) - min(ex)) * rng.uniform(0.4, 0.6)
    out = []
    for q in (clip(p, u[0], u[1], d), clip(p, -u[0], -u[1], -d)):
        if len(q) > 2:
            q = simplify(q + [q[0]], 0.15)[:-1]
            if len(q) > 2:
                out += split(q, target)
    return out


def add(p, ty_, fl, front, fd):
    c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    stats[ty_] += 1
    if OX0 < c[0] < OX0 + ON and OZ0 < c[1] < OZ0 + ON:
        occ_d.polygon([(x - OX0, z - OZ0) for x, z in p], fill=1)
    out_b[(int((c[1] - Z0) // TILE), int((c[0] - X0) // TILE))].append(
        (ty_, fl, front, min(255, int(max(0, fd) * 4)), int(rng.integers(0, 65536)), p))


# One-metre occupancy over the old city, used to fill gaps in the outline data.
OX0, OZ0, ON = -600, -1500, 2700
occ = Image.new('L', (ON, ON), 0)
occ_d = ImageDraw.Draw(occ)
for e in edges:
    if e['c'] != 6 or e['st']:
        occ_d.line([(x - OX0, z - OZ0) for x, z in e['p']], fill=1, width=round(e['w'] + 1), joint='curve')

out_b, stats, drop = collections.defaultdict(list), collections.Counter(), collections.Counter()
for i, p in enumerate(raw):
    k = (int((p[0][0] - X0) // DIST), int((p[0][1] - Z0) // DIST))
    sx, sz = shifts[k]
    p = [(a + sx, b + sz) for a, b in p]
    if not all(inb(q) for q in p):
        continue
    if area(p) < 0:
        p = p[::-1]
    p = simplify(p + [p[0]], 0.7)[:-1]
    if len(p) < 3:
        continue
    A0 = area(p)
    c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    if A0 < 9:
        drop['tiny'] += 1
        continue
    ci, cj = int((c[1] - Z0) // FSTEP), int((c[0] - X0) // FSTEP)
    if sdf[ci, cj] < 2 or riv[ci, cj]:
        drop['water'] += 1
        continue
    if inside(c, pad) and not any(inside(c, t) for t in termb) and abs(float(np.dot(np.array(c) - a0, v))) < 160:
        drop['runway'] += 1
        continue
    if any(math.hypot(c[0] - x, c[1] - z) < r for x, z, r in LANDMARK_CIRCLES) or any(inside(c, q) for q in exclude):
        drop['landmark'] += 1
        continue
    segs = near_segs(p)
    ok = True
    for a, b, hw, cl, ei in segs:
        if cl == 6 and A0 > 60 or (cl == 5 and A0 > 900):
            continue
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz)
        if L < 0.3:
            continue
        nx, nz = -dz / L, dx / L
        # Only corners beside this segment matter, or a road that crosses the outline.
        hit = False
        for q0, q1 in zip(p, p[1:] + p[:1]):
            for t in (0, 0.25, 0.5, 0.75):
                q = (q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t)
                if seg_dist(q, a, b)[0] < hw + 0.35:
                    hit = True
                    break
            if hit:
                break
        if not hit:
            for t in (0, 0.25, 0.5, 0.75, 1):
                if inside((a[0] + dx * t, a[1] + dz * t), p):
                    hit = True
        if not hit:
            continue
        d0 = nx * a[0] + nz * a[1]
        side = 1 if nx * c[0] + nz * c[1] >= d0 else -1
        p = clip(p, nx * side, nz * side, d0 * side + hw + 0.5)
        if len(p) < 3 or area(p) < max(9, A0 * 0.3):
            ok = False
            break
        c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    if not ok:
        drop['road'] += 1
        continue
    p = simplify(p + [p[0]], 0.3)[:-1]
    if len(p) < 3:
        continue
    if len(p) > 24:
        p = simplify(p + [p[0]], 2)[:-1][:24]
    A = area(p)
    c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    # Front edge: the longest-facing wall nearest a drivable road.
    front, fd, fcl = 255, 1e9, 9
    for qi, (q0, q1) in enumerate(zip(p, p[1:] + p[:1])):
        if math.dist(q0, q1) < 2.2:
            continue
        m = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
        for a, b, hw, cl, _ in segs:
            if cl > 6:
                continue
            d = seg_dist(m, a, b)[0] - hw + (2.5 if cl == 6 else 0)
            if d < fd:
                front, fd, fcl = qi, d, cl
    old = inside(c, OLD)
    dn = dens[min(dens.shape[0] - 1, int((c[1] - Z0) // 128)), min(dens.shape[1] - 1, int((c[0] - X0) // 128))]
    r = rng.random()
    ww = [m for x, z, m in worship if abs(x - c[0]) < 18 and abs(z - c[1]) < 18 and math.hypot(x - c[0], z - c[1]) < 16]
    if ww and A < 700:
        ty_, fl = (11 if ww[0] else 10), 1
        worship = [w for w in worship if math.hypot(w[0] - c[0], w[1] - c[1]) > 40]
    elif old:
        core = c[0] < 760
        if A > 170:
            ty_ = 2 if r < (0.75 if core else 0.35) else 1
        elif fd < 4 and (fcl <= 3 or r < 0.55):
            ty_ = 1
        else:
            ty_ = 0
        fl = int(rng.choice([2, 3, 4, 5], p=[0.3, 0.42, 0.22, 0.06])) if A > 28 else int(rng.choice([1, 2, 3]))
        if ty_ == 2:
            fl = int(rng.choice([2, 3, 4]))
    elif indA[ci, cj] and A > 140:
        ty_, fl = 7, 1 if A < 2500 else 2
    elif instA[ci, cj]:
        ty_, fl = 9, int(rng.choice([1, 2, 3, 4], p=[0.2, 0.35, 0.3, 0.15])) if A > 120 else 1
    elif dn < 3.5:
        ty_, fl = (7, 1) if A > 700 else (8, 1 if r < 0.7 else 2)
    elif fd < 9 and fcl <= 2:
        if A > 260:
            ty_, fl = 6, int(rng.choice([3, 4, 5, 6], p=[0.3, 0.35, 0.22, 0.13]))
        else:
            ty_, fl = 4, int(rng.choice([1, 2, 3, 4], p=[0.18, 0.37, 0.32, 0.13]))
    elif fd < 6 and fcl == 3 and r < 0.75:
        ty_, fl = 4, int(rng.choice([1, 2, 3, 4], p=[0.25, 0.4, 0.27, 0.08]))
    elif A > 340 and dn > 14 and r < 0.6:
        ty_, fl = 5, int(rng.choice([4, 5, 6, 7, 9], p=[0.35, 0.27, 0.2, 0.13, 0.05]))
    elif A > 1200:
        ty_, fl = (6, 3) if fcl <= 3 else (7, 1)
    else:
        ty_, fl = 3, int(rng.choice([1, 2, 3], p=[0.35, 0.48, 0.17])) if A > 40 else 1
        if fd < 4 and r < 0.12:
            ty_ = 4
    # The outline data merges packed neighbours. Split large blobs back into plots.
    target = {0: 95, 1: 85, 2: 240, 3: 170, 4: 130}.get(ty_)
    if target and A > target * 1.8 and not (ty_ == 3 and r > 0.8):
        for q in split(p, target):
            f2, d2_, c2 = facing(q, segs)
            t2 = ty_
            if old:
                t2 = 2 if ty_ == 2 and rng.random() < 0.5 else (1 if d2_ < 4 and rng.random() < 0.7 else 0)
            elif ty_ == 4 and d2_ > 8:
                t2 = 3
            add(q, t2, max(1, fl + int(rng.integers(-1, 2))), f2, d2_)
    else:
        add(p, ty_, fl, front, fd)
# Fill empty old-city street fronts with row houses, up to four plots deep.
for e in els:
    n_ = e.get('tags', {}).get('name:en') or e.get('tags', {}).get('name') or ''
    t = e.get('tags', {})
    if e['type'] == 'way' and (n_ == 'City Palace' or t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') in ('water', 'wood')):
        g_ = [(x - OX0, z - OZ0) for x, z in geom(e)]
        if len(g_) > 2:
            occ_d.polygon(g_, fill=1)
for x, z, r in LANDMARK_CIRCLES:
    occ_d.ellipse([x - r - OX0, z - r - OZ0, x + r - OX0, z + r - OZ0], fill=1)
O = np.array(occ)
infill = 0
for row in range(4):
    for ei, e in enumerate(edges):
        if e['c'] > 5 or not inside(e['p'][len(e['p']) // 2], OLD):
            continue
        for a, b in zip(e['p'], e['p'][1:]):
            L = math.dist(a, b)
            if L < 4:
                continue
            ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            for side in (1, -1):
                nx, nz = -uz * side, ux * side
                s = 0.0
                while s < L - 3.5:
                    w = min(rng.uniform(4.8, 9.5), L - s)
                    placed = False
                    for depth in (rng.uniform(10, 15), 8, 5.5):
                        o = e['w'] / 2 + 0.7 + row * 12.5
                        gs = np.arange(0.4, w - 0.1, 0.9)
                        gd = np.arange(0.4, depth, 0.9)
                        S_, D_ = np.meshgrid(gs, gd)
                        xx = a[0] + ux * (s + S_) + nx * (o + D_)
                        zz = a[1] + uz * (s + S_) + nz * (o + D_)
                        ii, jj = (zz - OZ0).astype(int), (xx - OX0).astype(int)
                        if ii.min() < 0 or jj.min() < 0 or ii.max() >= ON or jj.max() >= ON or O[ii, jj].any():
                            continue
                        mid = (a[0] + ux * (s + w / 2) + nx * (o + depth / 2), a[1] + uz * (s + w / 2) + nz * (o + depth / 2))
                        if not inside(mid, OLD) or sdf[int((mid[1] - Z0) // FSTEP), int((mid[0] - X0) // FSTEP)] < 6:
                            continue
                        if row and rng.random() < 0.12:
                            break
                        q = [(a[0] + ux * (s + i * w) + nx * (o + j * depth), a[1] + uz * (s + i * w) + nz * (o + j * depth)) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))]
                        fr = 0
                        if area(q) < 0:
                            q = [q[1], q[0], q[3], q[2]]
                        r = rng.random()
                        ty_ = (1 if r < 0.6 else 2 if r > 0.9 else 0) if row == 0 else 0
                        add(q, ty_, int(rng.choice([2, 3, 4, 5], p=[0.3, 0.42, 0.23, 0.05])), fr if row == 0 else 255, 0.7 if row == 0 else 60)
                        O[ii, jj] = 1
                        for k in (0.95,):
                            O[np.clip(ii + 1, 0, ON - 1), jj] = 1
                        infill += 1
                        placed = True
                        break
                    s += w if placed else 1.6
print('infill', infill)
print('kept', sum(stats.values()), dict(stats), 'dropped', dict(drop))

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


hmin = float(base.min()) - 2
put('height', np.round((base - hmin) * 50).clip(0, 65535).astype('<u2').tobytes())
put('shore', np.round(np.clip(sdf, -126, 126)).astype(np.int8).tobytes())
put('lake', near.astype(np.uint8).tobytes())
put('cover', cover.astype(np.uint8).tobytes())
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
    for ty_, fl, front, fd, seed, p in items:
        bb += struct.pack('<BBBBHBB', ty_, fl, front, fd, seed, len(p), 0)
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
head['walls'] = [r1(geom(e)) for e in els if e['type'] == 'way' and e.get('tags', {}).get('barrier') == 'city_wall']
head['piers'] = [r1(geom(e)) for e in els if e['type'] == 'way' and e.get('tags', {}).get('man_made') == 'pier']
hj = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode()
while (len(hj) + 4) % 4:
    hj += b' '
payload = struct.pack('<I', len(hj)) + hj + bytes(blob)
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'udaipur.bin').write_bytes(gzip.compress(payload, 9, mtime=0))
print('header', len(hj), 'raw', len(payload), 'gz', (OUT / 'udaipur.bin').stat().st_size, {k: v[1] for k, v in sections.items()})
