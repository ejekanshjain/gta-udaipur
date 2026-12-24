"""Folds for the clothes of people. bake_people_textures.py calls folds() for every body.

A fold is a stroke on the cloth: a sharp valley or a rounded ridge that tapers to nothing at both ends. Strokes are laid
out on the body in the bind pose, not in the texture, so they cross texture seams without a break. Sleeves, legs, and
the trunk each get a chart that unrolls them into a flat sheet of metres.
"""

import numpy as np

# Height that the alpha of the atlas can hold either side of flat, in metres.
REACH = 0.009

# How strongly each recipe works on a kind of garment. `wide` scales the width of every fold of a stiff or thick cloth.
TOPS = {
    'shirt': dict(elbow=1, twist=0.8, armpit=1, waist=1, chest=0.8, fall=0.25, crumple=1),
    'tee': dict(elbow=0.5, twist=0.5, armpit=0.8, waist=0.7, chest=0.6, crumple=0.5, wide=1.25),
    'kurta': dict(elbow=1, twist=1, armpit=1, waist=0.45, chest=0.8, fall=1, crumple=1.1),
    'robe': dict(elbow=0.9, twist=0.9, armpit=0.8, waist=0.2, chest=0.6, fall=1.5, crumple=0.8),
    'knit': dict(elbow=0.7, twist=0.3, armpit=0.6, waist=0.6, chest=0.2, crumple=0.2, wide=1.6),
    'tight': dict(elbow=0.4, armpit=0.6, waist=0.3, chest=0.3, crumple=0.3),
    'coat': dict(elbow=0.8, twist=0.4, armpit=0.7, waist=0.3, chest=0.3, crumple=0.3, wide=1.5),
}
BOTTOMS = {
    'jeans': dict(knee=1, ankle=1, crotch=1, drape=0.3, wide=1.15),
    'trousers': dict(knee=0.7, ankle=0.6, crotch=0.8, drape=0.6),
    'pyjama': dict(knee=0.7, ankle=0.9, crotch=0.5, drape=1),
    'churidar': dict(knee=0.5, churi=1, crotch=0.4),
    'tight': dict(knee=0.35, ankle=0.3, crotch=0.3),
}


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise3(p, cell, seed):
    """Value noise in body space, so it has no seams in the texture."""
    q = p / cell + seed * 17.13
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        n = (i[:, 0] + dx) * 73856093 ^ (i[:, 1] + dy) * 19349663 ^ (i[:, 2] + dz) * 83492791
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0

    x0 = h(0, 0, 0) * (1 - f[:, 0]) + h(1, 0, 0) * f[:, 0]
    x1 = h(0, 1, 0) * (1 - f[:, 0]) + h(1, 1, 0) * f[:, 0]
    x2 = h(0, 0, 1) * (1 - f[:, 0]) + h(1, 0, 1) * f[:, 0]
    x3 = h(0, 1, 1) * (1 - f[:, 0]) + h(1, 1, 1) * f[:, 0]
    return ((x0 * (1 - f[:, 1]) + x1 * f[:, 1]) * (1 - f[:, 2]) + (x2 * (1 - f[:, 1]) + x3 * f[:, 1]) * f[:, 2]).astype(np.float32)


def perlin(u, v, period, seed, tall=0):
    """Gradient noise between about -1 and 1. period repeats it along u after that many cells, for charts that wrap, and tall along v."""
    iu, iv = np.floor(u).astype(np.int64), np.floor(v).astype(np.int64)
    fu, fv = (u - iu).astype(np.float32), (v - iv).astype(np.float32)
    out = np.zeros(len(u), np.float32)
    for du in (0, 1):
        for dv in (0, 1):
            a = (iu + du) % period if period else iu + du
            b = (iv + dv) % tall if tall else iv + dv
            n = (a * 73856093) ^ (b * 19349663) ^ (seed * 83492791)
            n = (n ^ (n >> 13)) * 1274126177
            angle = ((n ^ (n >> 16)) & 0xFFFF) * (2 * np.pi / 65536)
            x, y = fu - du, fv - dv
            w = (1 - np.abs(x) ** 3 * (np.abs(x) * (np.abs(x) * 6 - 15) + 10)) * (1 - np.abs(y) ** 3 * (np.abs(y) * (np.abs(y) * 6 - 15) + 10))
            out += w * (np.cos(angle) * x + np.sin(angle) * y)
    return out * 1.5


def gauss(v, at, wide):
    return np.exp(-(((v - at) / wide) ** 2))


class Chart:
    """One unrolled piece of clothing: s runs around it, t along it, both in metres. wrap is its girth."""

    def __init__(self, s, t, wrap, fine, seed, sharp):
        self.s, self.wrap, self.fine, self.sharp = s.astype(np.float32), wrap, fine, sharp
        # The same folds half a millimetre further along t give the slope that takes the light from above.
        self.ts = (t.astype(np.float32), t.astype(np.float32) + 0.0005)
        self.out = [np.zeros(len(s), np.float32), np.zeros(len(s), np.float32)]
        self.seed = seed

    def add(self, fn):
        """Adds a height that fn works out from s and t."""
        for o, t in zip(self.out, self.ts):
            o += fn(self.s, t)

    def crease(self, n):
        """Turns noise into cloth: rounded ridges, and valleys that pinch to a line where the cloth is sharp."""
        return (1 - self.sharp) * n + self.sharp * (2 * np.sqrt(np.clip((n + 1) / 2, 0, 1)) - 1.05)

    def hang(self, deep, apart, long, lean, env):
        """Folds that run along t, such as the fall of a kurta. apart is their spacing, and lean tilts them."""
        if deep <= 0:
            return
        self.seed += 1
        seed, cells = self.seed, max(2, round(self.wrap / max(apart, self.fine * 3.2)))
        apart = self.wrap / cells

        def fn(s, t):
            sway = 0.7 * perlin(s / (self.wrap / 2) + 9, t / (long * 1.7), 2, seed + 50)
            u = (s + lean * t) / apart + sway
            n = perlin(u, t / long, cells, seed) + 0.4 * perlin(u * 2 + 3, t / long * 1.7, cells * 2, seed + 7)
            return deep * env(s, t) * self.crease(n * 0.8)

        self.add(fn)

    def ring(self, deep, apart, long, dip, env):
        """Folds that run around the limb, such as the bunching at an elbow. dip slants them down towards s = 0."""
        if deep <= 0:
            return
        self.seed += 1
        seed, cells = self.seed, max(2, round(self.wrap / long))
        apart = max(apart, self.fine * 2.2)

        def fn(s, t):
            turn = 2 * np.pi * s / self.wrap
            wave = dip * np.cos(turn) + 0.9 * apart * perlin(s / (self.wrap / 4), t / 0.11, 4, seed + 50)
            u, v = s / (self.wrap / cells), (t + wave) / apart
            n = perlin(u, v, cells, seed) + 0.25 * perlin(u * 2, v * 1.9 + 5, cells * 2, seed + 7)
            return deep * env(s, t) * self.crease(n * 0.85)

        self.add(fn)

    def fan(self, deep, cs, ct, spread, reach, env):
        """Folds that radiate from a point where cloth is pulled or pinched, such as an armpit."""
        if deep <= 0:
            return
        self.seed += 1
        seed = self.seed

        def fn(s, t):
            ds = (s - cs + self.wrap / 2) % self.wrap - self.wrap / 2
            r = np.hypot(ds, t - ct)
            a = np.arctan2(t - ct, ds)
            k = smooth(0.012, 0.035, r) * np.exp(-((r / reach) ** 2)) * env(a)
            return deep * k * self.crease(perlin(a / spread + 20, r / (reach * 1.6), 0, seed))

        self.add(fn)


def sleeve(c, g, length, wide):
    """An arm from the shoulder at t = 0 to the wrist near t = 2 * length. s = 0 is the top of the arm."""
    girth = c.wrap
    crook = lambda s: 0.45 + 0.55 * np.cos(2 * np.pi * (s / girth - 0.25)) ** 2
    # Rings bunch where the elbow bends, most of them in the crook.
    c.ring(0.0065 * g.get('elbow', 0), 0.021 * wide, girth / 3, 0.008, lambda s, t: gauss(t, length, 0.25 * length) * crook(s))
    # The sleeve winds a little round the arm.
    lean = 0.55 if c.seed % 2 else -0.55
    c.hang(0.0036 * g.get('twist', 0), 0.026 * wide, 0.16, lean, lambda s, t: 1 - 0.6 * gauss(t, length, 0.2 * length))
    # Cloth gathers under the arm.
    c.ring(0.004 * g.get('armpit', 0), 0.022 * wide, girth / 2, 0.0, lambda s, t: gauss(t, 0.02, 0.1) * (0.5 - 0.5 * np.cos(2 * np.pi * s / girth)))


def trunk(c, g, b, radius, k, hem, wide):
    """The trunk, and any skirt of a kurta or robe that hangs from it. s = 0 is the middle of the front, t is height."""
    girth = c.wrap
    pit = g.get('armpit', 0)
    for sign in (-1, 1):
        for back in (0, 1):
            # Folds run from the armpit towards the chest or the shoulder blade.
            s0 = sign * (radius * 1.25 if not back else girth / 2 - radius * 1.25)
            inward = -sign if not back else sign
            c.fan(0.0045 * pit, s0, 1.335 * k, 0.3, 0.11, lambda a, inward=inward: smooth(0.2, 0.75, np.cos(a) * inward - 0.55 * np.sin(a)))
    # The shirt bunches over the belt, slanting down towards the front.
    c.ring(0.0065 * g.get('waist', 0), 0.02 * wide, girth / 5, 0.035, lambda s, t: gauss(t, 1.06 * k, 0.055 * k))
    # Cloth that hangs from the shoulders sags towards the middle of the chest and of the back.
    chest = g.get('chest', 0)
    if chest:
        c.seed += 1
        seed, apart = c.seed, max(0.045 * wide, c.fine * 3.2)

        def swag(s, t):
            half = girth / 2
            side = half / 2 - np.abs(np.abs(s) - half / 2)
            bend = 0.05 * perlin(s / 0.13 + 3, t / 0.13, 0, seed + 4)
            n = perlin((side * 1.1 + t + bend) / apart, s / 0.4 + 7, 0, seed) * (0.45 + 0.9 * np.abs(perlin(s / 0.2, t / 0.2, 0, seed + 9)))
            return 0.0048 * chest * gauss(t, 1.27 * k, 0.16 * k) * c.crease(n)

        c.add(swag)
    fall = g.get('fall', 0)
    # Long folds hang from the chest to the hem and deepen on the way down.
    c.hang(0.013 * min(1.3, 0.5 + 0.5 * fall) * (fall > 0), 0.045 * wide, 0.38, 0.05,
           lambda s, t: smooth(1.3 * k, 0.86 * k, t) * (0.55 + 0.45 * smooth(0.9 * k, max(hem, 0.2), t)) * min(1, fall * 1.5))
    cr = b.get('crotch', 0)
    # Whiskers fan out from the fork of the trousers towards the hips, and the seat creases under each buttock.
    c.fan(0.0045 * cr, 0, 0.79 * k, 0.26, 0.15, lambda a: smooth(0.05, 0.5, np.sin(a)))
    c.ring(0.004 * cr, 0.022, girth / 4, 0.0, lambda s, t: gauss(t, 0.83 * k, 0.04 * k) * smooth(girth * 0.3, girth * 0.42, np.abs(s)))


def leg(c, b, k, wide, turn):
    """One trouser leg. s = 0 is the front, t is height above the floor."""
    girth = c.wrap
    behind = lambda s: 0.55 + 0.45 * np.cos(2 * np.pi * s / girth + np.pi) ** 2
    c.ring(0.0055 * b.get('knee', 0), 0.02 * wide, girth / 3, 0.02, lambda s, t: gauss(t, 0.49 * k, 0.055 * k) * behind(s))
    # Trousers that are too long stack up on the shoe.
    c.ring(0.0075 * b.get('ankle', 0), 0.02 * wide, girth / 2, 0.006, lambda s, t: smooth(0.27 * k, 0.1 * k, t))
    # A churidar is cut far too long on purpose, and gathers in rings from the calf down.
    c.ring(0.0052 * b.get('churi', 0), 0.0085, girth / 2, 0.003, lambda s, t: smooth(0.52 * k, 0.36 * k, t))
    c.hang(0.0055 * b.get('drape', 0), 0.03 * wide, 0.3, 0.1 * turn, lambda s, t: smooth(0.12 * k, 0.3 * k, t) * smooth(0.95 * k, 0.75 * k, t))


def density(P, on):
    """Metres per texel where a mask is set."""
    d = np.linalg.norm(P[:, 1:] - P[:, :-1], axis=2)
    ok = on[:, 1:] & on[:, :-1] & (d < 0.02)
    return float(np.median(d[ok])) if ok.sum() > 50 else 0.004


def folds(look, P, K, B, C, R, cloth, bones):
    """Returns the height of the cloth in metres above its smooth shape, and its slope towards the head, per texel."""
    drape = look.get('drape') or {}
    g = dict(TOPS[drape.get('top', 'shirt')], **drape.get('more', {}))
    b = dict(BOTTOMS[drape.get('bottom', 'trousers')], **drape.get('more', {}))
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    f = look['sex'] == 'f'
    # Heights in the recipes are for a grown man. k shrinks them for everyone else.
    k = float(y[K > 0].max()) / 1.59
    on = cloth > 0.3
    seed = sum(map(ord, look['id'])) + 7
    sharp = drape.get('sharp', 0.45)
    H = np.zeros(K.shape, np.float32)
    S = np.zeros(K.shape, np.float32)

    def run(mask, s, t, wrap, build, flip=1.0, edge=1.0):
        """Lays one chart. edge fades its folds out where it meets the next chart, so no step shows at the join."""
        if mask.sum() < 200:
            return
        c = Chart(s[mask], t[mask], wrap, density(P, mask), seed + int(mask.sum()) % 977, sharp)
        build(c)
        k = edge[mask] if isinstance(edge, np.ndarray) else edge
        H[mask] += c.out[0] * k
        S[mask] += (c.out[1] - c.out[0]) / 0.0005 * flip * k

    # Sleeves. The arm coordinate runs from 0 at the shoulder past 1 at the elbow.
    sh, el = ((0.172, 1.383), (0.35, 1.21)) if f else ((0.21, 1.428), (0.416, 1.23))
    d = np.array([el[0] - sh[0], el[1] - sh[1]])
    length = float(np.hypot(*d))
    d /= length
    isarm = R['armband'] & on
    q = (ax - sh[0]) * -d[1] + (y - sh[1]) * d[0]
    radius = 0.05 if f else 0.056
    for sign in (-1, 1):
        m = isarm & (x * sign > 0)
        if m.sum() < 200:
            continue
        zc = float(np.median(z[m]))
        # s = 0 on top of the arm, a quarter of the girth at the front where the elbow folds.
        s = np.arctan2(z - zc, q) * radius
        run(m, s, R['arm'] * length, 2 * np.pi * radius, lambda c: sleeve(c, g, length, g.get('wide', 1)), flip=-1.0, edge=smooth(0.03, 0.16, R['arm']))

    # Legs are the pieces below the fork that leave the middle open. A kurta, a robe, or a skirt covers the middle.
    rest = on & ~R['armband']
    legs = np.zeros(K.shape, bool)
    for cid in np.unique(C[rest]):
        m = rest & (C == cid) & (y < 0.7 * k)
        if m.sum() < 200:
            continue
        if (m & (ax < 0.012) & (y > 0.25 * k) & (y < 0.62 * k)).sum() < 12:
            legs |= m
    for sign in (-1, 1):
        m = legs & (x * sign > 0)
        if m.sum() < 200:
            continue
        cx, cz = float(np.median(ax[m])), float(np.median(z[m]))
        girth = 2 * np.pi * (0.062 if f else 0.068)
        s = np.arctan2((ax - cx), z - cz) * girth / (2 * np.pi)
        run(m, s, y, girth, lambda c: leg(c, b, k, b.get('wide', 1), sign), edge=smooth(0.7 * k, 0.63 * k, y))

    body = rest & ~legs
    radius = 0.135 if f else 0.155
    hem = float(y[body].min()) if body.any() else 1
    bottom = np.asarray(R['bottom'], np.float32) > 0.5
    top = dict(g) if (body & ~bottom).any() else {}
    # Whiskers belong to trousers, never to the skirt of a kurta.
    low = b if (body & bottom).sum() > 200 else {}
    # The trunk gives way to the sleeves at the shoulders and to the legs below the fork.
    edge = 1 - smooth(sh[0] - 0.05, sh[0] - 0.005, ax) * smooth(1.26 * k, 1.32 * k, y)
    if legs.any():
        edge = edge * np.where(bottom, smooth(0.7 * k, 0.77 * k, y), 1)
    run(body, np.arctan2(x, z) * radius, y, 2 * np.pi * radius, lambda c: trunk(c, top, low, radius, k, hem, g.get('wide', 1)), edge=edge.astype(np.float32))

    # Nothing folds evenly. Some patches lie smooth.
    idx = np.where(on)
    p = P[idx]
    patch = 0.5 + 1.0 * noise3(p, 0.14, seed + 9)
    H[idx] *= patch
    S[idx] *= patch
    # Small creases all over, worn into the cloth. Only a normal map can hold them.
    n = np.abs(noise3(p, 0.03, seed) - 0.5) * 2 + 0.5 * np.abs(noise3(p, 0.013, seed + 3) - 0.5) * 2
    fine = np.zeros(K.shape, np.float32)
    fine[idx] = (0.45 - n) * 0.0009 * g.get('crumple', 0.6)
    soft = np.clip(cloth, 0, 1)
    return REACH * np.tanh(H * soft / REACH), np.clip(S * soft, -2, 2), fine * soft


def shade(H, S, on, fine, blur):
    """What the folds do to the paint: under-sides are darker, and so is cloth among deep folds. The game darkens each valley itself."""
    return 1 - 0.3 * np.clip(S, -0.7, 0.7)


def encode(H):
    """The alpha that stores a height. It stays smooth, because noise in it costs 30 KB a look."""
    return 0.775 + np.clip(H / REACH, -1, 1) * 0.225


def normals(H, P, inside, gain=2.0):
    """A tangent-space normal map of a height over the body: red leans towards +u and green towards +v."""
    out = np.zeros(H.shape + (3,), np.float32)
    out[..., 2] = 1
    for axis in (1, 0):
        a = (slice(None), slice(2, None)) if axis else (slice(2, None), slice(None))
        b = (slice(None), slice(None, -2)) if axis else (slice(None, -2), slice(None))
        m = (slice(None), slice(1, -1)) if axis else (slice(1, -1), slice(None))
        metres = np.linalg.norm(P[a] - P[b], axis=2) / 2
        ok = inside[a] & inside[b] & (metres > 2e-4) & (metres < 0.02)
        out[m][..., 1 - axis] = np.where(ok, -(H[a] - H[b]) / 2 / np.maximum(metres, 2e-4) * gain, 0)
    return out / np.linalg.norm(out, axis=2, keepdims=True)


def drape(kind, u, v, cm, seed):
    """Folds of a loose piece of cloth over its own tile. Returns height and its slope down the tile. Both repeat at the edges."""
    W, H = cm[0] / 100, cm[1] / 100
    s, t = (u * W).ravel(), (v * H).ravel()
    eps = 0.0005

    def at(t):
        if kind == 'cloth':
            # A scarf is gathered across its width, so its folds run along its length.
            cells = max(3, round(H / 0.035))
            n = perlin(t / (H / cells) + 0.5 * perlin(s / 0.3, t / 0.2, max(2, round(W / 0.3)), seed + 5, max(2, round(H / 0.2))), s / (W / max(2, round(W / 0.35))), cells, seed, max(2, round(W / 0.35)))
            return 0.0065 * n
        if kind in ('skirt', 'dhoti', 'odhni'):
            # Skirts and dhotis hang in pleats that deepen towards the hem.
            cells = max(3, round(W / (0.05 if kind == 'skirt' else 0.058)))
            tall = max(2, round(H / 0.4))
            sway = 0.6 * perlin(s / (W / 3), t / (H / 2), 3, seed + 3, 2)
            n = perlin(s / (W / cells) + sway, t / (H / tall), cells, seed, tall) + 0.35 * perlin(s / (W / cells) * 2, t / (H / tall) * 2, cells * 2, seed + 8, tall * 2)
            deepen = 1 if kind == 'odhni' else 0.45 + 0.55 * np.sin(np.pi * np.clip(t / H, 0, 1)) ** 0.6
            patchy = 0.55 + 0.9 * np.abs(perlin(s / (W / 2) + 11, t / (H / 2), 2, seed + 13, 2))
            return 0.0068 * n * deepen * patchy
        return np.zeros(len(s), np.float32)

    h = at(t)
    return h.reshape(u.shape), ((at(t + eps) - h) / eps).reshape(u.shape)
