"""Draws baked people in their standing pose on the processor, to judge a drape without the graphics card.

Usage: PEOPLE_DUMP=dir bun tools/bake_people_mesh.mjs cook, then PEOPLE_DUMP=dir python3 tools/preview_people.py out.jpg cook:0,90,180.
ZOOM=0.6,1.8 crops the height in metres, PX sets the picture height, and WIDE the width of a view in metres.
"""
import sys, os, json, struct
import numpy as np
from PIL import Image
D = os.environ['PEOPLE_DUMP']
K = {'f32': np.float32, 'u32': np.uint32}
def load(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; m = json.loads(b[4:4 + n])
    return {k: np.frombuffer(b, K[t], c, 4 + n + at) for k, (t, at, c) in m['arrays'].items()}
Y0, Y1 = map(float, os.environ.get('ZOOM', '0,1.85').split(','))
H = int(os.environ.get('PX', 760)); S = H / (Y1 - Y0); W = int(S * float(os.environ.get('WIDE', 0.95)))
def draw(id, ang):
    d = load(f'{D}/{id}.dump.bin'); P = d['pos'].reshape(-1, 3).astype(np.float64); T = d['tri'].reshape(-1, 3); UV = d['uv'].reshape(-1, 2)
    tex = np.asarray(Image.open(f'public/people/{id}.webp').convert('RGB'), np.float32) / 255
    a = np.radians(ang); c, s = np.cos(a), np.sin(a)
    x = P[:, 0] * c - P[:, 2] * s; z = P[:, 0] * s + P[:, 2] * c; y = P[:, 1]
    sx = W / 2 + x * S; sy = (Y1 - y) * S
    img = np.full((H, W, 3), 0.55, np.float32); zb = np.full((H, W), -1e9)
    V = np.stack([x, y, z], 1); L = np.array([0.35, 0.55, 0.76]); L /= np.linalg.norm(L)
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    n[n[:, 2] < 0] *= -1
    sh = 0.38 + 0.62 * np.clip(n @ L, 0, 1)
    th, tw = tex.shape[:2]
    for t in range(len(T)):
        i = T[t]; X = sx[i]; Yv = sy[i]
        x0 = max(int(X.min()), 0); x1 = min(int(X.max()) + 1, W - 1); y0 = max(int(Yv.min()), 0); y1 = min(int(Yv.max()) + 1, H - 1)
        if x0 > x1 or y0 > y1: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        den = (Yv[1] - Yv[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Yv[0] - Yv[2])
        if abs(den) < 1e-9: continue
        l0 = ((Yv[1] - Yv[2]) * (gx - X[2]) + (X[2] - X[1]) * (gy - Yv[2])) / den
        l1 = ((Yv[2] - Yv[0]) * (gx - X[2]) + (X[0] - X[2]) * (gy - Yv[2])) / den
        l2 = 1 - l0 - l1
        zz = l0 * z[i[0]] + l1 * z[i[1]] + l2 * z[i[2]]
        m = (l0 >= -0.01) & (l1 >= -0.01) & (l2 >= -0.01) & (zz > zb[y0:y1 + 1, x0:x1 + 1])
        if not m.any(): continue
        u = l0 * UV[i[0], 0] + l1 * UV[i[1], 0] + l2 * UV[i[2], 0]; v = l0 * UV[i[0], 1] + l1 * UV[i[1], 1] + l2 * UV[i[2], 1]
        col = tex[np.clip((v * th).astype(int), 0, th - 1), np.clip((u * tw).astype(int), 0, tw - 1)] * sh[t]
        zb[y0:y1 + 1, x0:x1 + 1][m] = zz[m]; img[y0:y1 + 1, x0:x1 + 1][m] = col[m]
    return img
out = []
for arg in sys.argv[2:]:
    id, _, an = arg.partition(':')
    for a in (an or '0,70,180').split(','): out.append(draw(id, float(a)))
im = np.hstack(out) ** (1 / 1.0)
Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=88); print(im.shape)
