"""Packs vehicle pictures into public/vehicles/color.webp and surface.webp.

Called by tools/bake_vehicles.ts with a JSON list of pictures. Prints where each one landed.
color.webp holds albedo with a paint mask in alpha: 1 means the body colour shows there.
surface.webp is half size and holds the normal in red and green, roughness in blue, and metal in alpha.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIZE = 4096
PAD = 8
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = '/usr/share/fonts/noto/'


def font(name, size):
    return ImageFont.truetype(FONTS + name, size)


def text(d, xy, s, f, fill, anchor='mm', width=0):
    """Draws text squeezed to a width when one is given."""
    if not width or d.textlength(s, font=f) <= width:
        d.text(xy, s, font=f, fill=fill, anchor=anchor)
        return
    d.text(xy, s, font=font(os.path.basename(f.path), int(f.size * width / d.textlength(s, font=f))), fill=fill, anchor=anchor)


LATIN = 'NotoSans-Bold.ttf'
HINDI = 'NotoSansDevanagari-Bold.ttf'


def board(w, h, back):
    im = Image.new('RGB', (w, h), back)
    return im, ImageDraw.Draw(im)


def petal(d, cx, cy, r, n, fill, inner=0.35, turn=0.0):
    for i in range(n):
        a = turn + i / n * math.tau
        x, y = cx + math.cos(a) * r * 0.62, cy + math.sin(a) * r * 0.62
        pts = []
        for k in range(16):
            t = k / 16 * math.tau
            u, v = math.cos(t) * r * 0.42, math.sin(t) * r * inner * 0.55
            pts.append((x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a)))
        d.polygon(pts, fill=fill)


def decals():
    """Every hand-drawn sign. All names here are fictional except places and public services."""
    out = {}
    im, d = board(640, 96, '#e9e7e0')
    text(d, (320, 30), 'राजस्थान परिवहन', font(HINDI, 46), '#123a86', width=600)
    text(d, (320, 74), 'RAJASTHAN TRANSPORT', font(LATIN, 26), '#a3201a', width=600)
    out['d:roadways'] = im
    im, d = board(512, 80, '#f2c313')
    text(d, (256, 38), 'उदयपुर - जोधपुर', font(HINDI, 50), '#17130c', width=480)
    out['d:route'] = im
    im, d = board(512, 80, '#101214')
    text(d, (256, 38), 'उदयपुर दर्शन  ९', font(HINDI, 46), '#ffb02e', width=480)
    out['d:miniroute'] = im
    im, d = board(640, 96, '#f3efe4')
    text(d, (175, 44), 'अरावली यात्रा', font(HINDI, 48), '#8a1d14', width=300)
    text(d, (480, 48), 'ARAVALLI YATRA', font(LATIN, 36), '#1c3f7a', width=290)
    out['d:yatra'] = im
    im, d = board(384, 80, '#1b3f94')
    text(d, (192, 40), 'POLICE', font(LATIN, 66), '#f4f4f2', width=350)
    out['d:police'] = im
    im, d = board(64, 32, '#1b3f94')
    d.rectangle((0, 20, 63, 31), fill='#b0201b')
    out['d:stripe'] = im
    out['d:blue'] = board(32, 32, '#17478f')[0]
    im, d = board(512, 80, '#eceae4')
    text(d, (256, 40), 'राजस्थान पुलिस', font(HINDI, 52), '#b0201b', width=480)
    out['d:policeHindi'] = im
    im, d = board(512, 80, '#f4f3ee')
    text(d, (256, 40), 'AMBULANCE', font(LATIN, 66), '#c1121a', width=490)
    out['d:ambulance'] = im
    out['d:ambulanceMirror'] = im.transpose(Image.FLIP_LEFT_RIGHT)
    im, d = board(384, 80, '#f4f3ee')
    text(d, (192, 40), 'रोगी वाहन', font(HINDI, 54), '#c1121a', width=360)
    out['d:ambulanceHindi'] = im
    im, d = board(192, 192, '#f4f3ee')
    for i in range(3):
        a = i / 3 * math.pi
        u, v = math.cos(a), math.sin(a)
        d.polygon([(96 + u * 84 - v * 22, 96 + v * 84 + u * 22), (96 + u * 84 + v * 22, 96 + v * 84 - u * 22), (96 - u * 84 + v * 22, 96 - v * 84 - u * 22), (96 - u * 84 - v * 22, 96 - v * 84 + u * 22)], fill='#1c56b4')
    out['d:star'] = im
    # Truck tailboard in the style painted along the Udaipur highway.
    im, d = board(1024, 384, '#8e1d17')
    d.rectangle((14, 14, 1009, 369), outline='#f0c22b', width=8)
    d.rectangle((30, 30, 993, 353), outline='#1f7a4d', width=6)
    for cx in (150, 874):
        petal(d, cx, 210, 104, 12, '#f0c22b')
        petal(d, cx, 210, 78, 12, '#e8762c', turn=0.26)
        petal(d, cx, 210, 50, 8, '#f3efe4')
        d.ellipse((cx - 16, 194, cx + 16, 226), fill='#1f7a4d')
    text(d, (512, 92), 'HORN  OK  PLEASE', font(LATIN, 74), '#f6e7b4', width=700)
    text(d, (512, 206), 'मेरा भारत महान', font(HINDI, 88), '#f0c22b', width=480)
    text(d, (512, 306), 'USE DIPPER AT NIGHT', font(LATIN, 46), '#f3efe4', width=470)
    out['d:tailboard'] = im
    im, d = board(640, 112, '#101214')
    text(d, (320, 52), '७  सूरजपोल - फतहसागर', font(HINDI, 60), '#ffa52e', width=610)
    out['d:cityroute'] = im
    im, d = board(1024, 118, '#f4f1e8')
    text(d, (350, 56), 'नगर बस सेवा उदयपुर', font(HINDI, 66), '#a3201a', width=600)
    text(d, (850, 60), 'UDAIPUR CITY BUS', font(LATIN, 38), '#17478f', width=320)
    out['d:city'] = im
    im, d = board(1024, 190, '#f2efe4')
    d.rectangle((0, 0, 1023, 9), fill='#1f7a4d')
    d.rectangle((0, 180, 1023, 189), fill='#b8201c')
    text(d, (370, 92), 'पीने का पानी', font(HINDI, 118), '#14509a', width=680)
    text(d, (875, 66), 'WATER', font(LATIN, 62), '#b8201c', width=250)
    text(d, (875, 132), 'TANKER', font(LATIN, 62), '#b8201c', width=250)
    out['d:water'] = im
    im, d = board(512, 128, '#1a1b1d')
    text(d, (256, 60), 'फिर मिलेंगे', font(HINDI, 74), '#f0c22b', width=460)
    out['d:autoBack'] = im
    im, d = board(384, 96, '#e0a11a')
    text(d, (192, 46), 'उदयपुर ऑटो', font(HINDI, 50), '#15120c', width=350)
    out['d:autoSide'] = im
    im, d = board(512, 112, '#14506e')
    text(d, (256, 54), 'पिछोला  नाव ७', font(HINDI, 64), '#f6edcf', width=480)
    out['d:boat'] = im
    im, d = board(640, 112, '#f4f3ef')
    text(d, (320, 56), 'MEWAR AIR', font(LATIN, 88), '#7d1b2b', width=610)
    out['d:airline'] = im
    im, d = board(512, 512, '#7d1b2b')
    for i in range(24):
        a = i / 24 * math.tau
        r = 220 if i % 2 else 180
        d.polygon([(256 + math.cos(a) * r, 256 + math.sin(a) * r), (256 + math.cos(a + 0.1) * 120, 256 + math.sin(a + 0.1) * 120), (256 + math.cos(a - 0.1) * 120, 256 + math.sin(a - 0.1) * 120)], fill='#e9b44a')
    d.ellipse((146, 146, 366, 366), fill='#e9b44a')
    d.ellipse((160, 160, 352, 352), outline='#7d1b2b', width=6)
    out['d:sun'] = im
    im, d = board(640, 72, '#f2ecd2')
    text(d, (170, 34), 'उदयपुर सिटी - अजमेर', font(HINDI, 32), '#1c1a16', width=300)
    text(d, (480, 37), 'UDAIPUR CITY - AJMER', font(LATIN, 26), '#1c1a16', width=290)
    out['d:rail'] = im
    # Woven canvas for the auto-rickshaw seat, and painted wood for the boats.
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:256, 0:256]
    base = 0.62 + 0.2 * np.sin(y / 256 * math.tau * 6) ** 8 + rng.normal(0, 0.03, (256, 256))
    grain = 0.75 + 0.12 * np.sin(x / 256 * math.tau * 3 + np.sin(y / 40) * 0.7) + rng.normal(0, 0.05, (256, 1)) - 0.45 * ((y % 64) < 3)
    out['d:wood'] = Image.fromarray((np.clip(grain[..., None] * np.array([150, 98, 58]), 0, 255)).astype(np.uint8))
    out['d:quilt'] = Image.fromarray((np.clip(base[..., None] * np.array([90, 32, 26]), 0, 255)).astype(np.uint8))
    return out


def linear(a):
    return np.power(a, 2.2)


def hsv(a):
    hi = a.max(-1)
    lo = a.min(-1)
    c = hi - lo + 1e-6
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(hi == r, ((g - b) / c) % 6, np.where(hi == g, (b - r) / c + 2, (r - g) / c + 4)) / 6
    return h, (hi - lo) / (hi + 1e-6), hi


def smooth(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def repaint(a, mask, ops):
    """Applies the edits listed for a picture. a is sRGB 0 to 1."""
    h, w = a.shape[:2]
    for o in ops:
        k = o['op']
        if k == 'fill':
            x0, y0, x1, y1 = [int(v * s) for v, s in zip(o['rect'], (w, h, w, h))]
            c = [int(o['color'][i : i + 2], 16) / 255 for i in (1, 3, 5)]
            a[y0:y1, x0:x1] = c
            if 'mask' in o:
                mask[y0:y1, x0:x1] = o['mask']
        elif k == 'paint':
            # Turns one hue into bare white paint that takes the body colour.
            hue, sat, val = hsv(a)
            d = np.abs((hue - o['hue'] + 0.5) % 1 - 0.5)
            m = smooth(o.get('tol', 0.06), o.get('tol', 0.06) * 0.5, d) * smooth(o.get('sat', 0.3), o.get('sat', 0.3) + 0.15, sat) * smooth(o.get('dark', 0.12), o.get('dark', 0.12) + 0.13, val)
            lum = val
            ref = np.median(lum[m > 0.8]) if (m > 0.8).any() else 1
            clean = np.clip(lum / ref, 0, 1.12)[..., None] * 0.9
            a[:] = a * (1 - m[..., None]) + clean * m[..., None]
            mask[:] = np.maximum(mask, m)
        elif k == 'smudge':
            # Washes lettering out of a photographed panel and keeps its colour.
            x0, y0, x1, y1 = [int(v * q) for v, q in zip(o['rect'], (w, h, w, h))]
            part = Image.fromarray((np.clip(a[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8))
            for _ in range(3):
                part = part.filter(ImageFilter.MedianFilter(9))
            a[y0:y1, x0:x1] = np.asarray(part.filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
        elif k == 'two':
            # A control picture: red holds the shade, green picks the first paint over the second, and blue marks what is painted.
            shade, first, painted = a[..., 0].copy(), a[..., 1] > 0.5, a[..., 2] > 0.5
            for which, tone in ((painted & first, None), (painted & ~first, o['second'])):
                if not which.any():
                    continue
                ref = max(0.05, np.percentile(shade[which], 70))
                v = np.clip(shade / ref, 0.35, 1.1)[..., None] * 0.9
                c = np.ones(3) if tone is None else np.array([int(tone[i : i + 2], 16) / 255 for i in (1, 3, 5)])
                a[which] = (v * c)[which]
                if tone is None:
                    mask[which] = 1
            a[~painted] = shade[~painted][..., None]
        elif k == 'light':
            hue, sat, val = hsv(a)
            m = smooth(o.get('val', 0.6), o.get('val', 0.6) + 0.12, val) * smooth(0.22, 0.12, sat)
            ref = np.median(val[m > 0.8]) if (m > 0.8).any() else 1
            clean = np.clip(val / ref, 0, 1.1)[..., None] * 0.9
            a[:] = a * (1 - m[..., None]) + clean * m[..., None]
            mask[:] = np.maximum(mask, m)
        elif k == 'hue':
            hue, sat, val = hsv(a)
            d = np.abs((hue - o['hue'] + 0.5) % 1 - 0.5)
            m = (smooth(o.get('tol', 0.06), o.get('tol', 0.06) * 0.5, d) * smooth(0.2, 0.35, sat))[..., None]
            c = np.array([int(o['to'][i : i + 2], 16) / 255 for i in (1, 3, 5)])
            ref = np.median(val[m[..., 0] > 0.8]) if (m > 0.8).any() else 1
            a[:] = a * (1 - m) + np.clip(c * (val / ref)[..., None], 0, 1) * m
        elif k == 'gain':
            a[:] = np.clip(np.power(a, o.get('gamma', 1)) * o['by'], 0, 1)
        elif k == 'grey':
            a[:] = a * (1 - o['by']) + a.mean(-1, keepdims=True) * o['by']
    return a, mask


def cropped(im, crop):
    if not crop:
        return im
    w, h = im.size
    x0, y0 = int(crop[0] * w), int(crop[1] * h)
    return im.crop((x0, y0, max(x0 + 1, math.ceil(crop[2] * w)), max(y0 + 1, math.ceil(crop[3] * h))))


def load(path, size, mode='RGB', crop=None):
    im = cropped(Image.open(path), crop)
    if im.mode == 'P':
        im = im.convert('RGBA')
    if im.mode == 'RGBA' and mode == 'RGB':
        im = im.convert('RGB')
    return im.convert(mode).resize(size, Image.LANCZOS)


def main():
    jobs = json.load(open(sys.argv[1]))
    signs = decals()
    boxes = []
    for j in jobs:
        if j['key'] in signs:
            w, h = signs[j['key']].size
            w, h = w // 2 if j['key'] not in ('d:tailboard', 'd:water') else w, h // 2 if j['key'] not in ('d:tailboard', 'd:water') else h
        else:
            src = cropped(Image.open(j['color'] or j['normal'] or j['surface']), j.get('crop'))
            asp = src.size[1] / src.size[0]
            big = j['size'] if not j.get('crop') else min(j['size'], max(16, (max(src.size) + 3) // 4 * 4))
            w, h = big, max(16, int(round(big * min(1, asp) / 4)) * 4)
            if asp > 1:
                w = max(16, int(round(big / asp / 4)) * 4)
                h = big
        boxes.append([j, w, h])
    glyph_w, glyph_h = 36, 64
    chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    boxes.sort(key=lambda b: (-b[2], -b[1]))
    # Shelf packing, tallest first. The first shelf keeps room for the glyph strip and a white patch.
    shelves = [[0, glyph_h + PAD * 2, glyph_w * len(chars) + PAD * 4 + 32]]
    y = glyph_h + PAD * 2
    place = {}
    for j, w, h in boxes:
        W, H = w + PAD * 2, h + PAD * 2
        for s in shelves:
            if H <= s[1] and s[2] + W <= SIZE:
                break
        else:
            s = [y, H, 0]
            shelves.append(s)
            y += H
        place[j['key']] = (s[2] + PAD, s[0] + PAD, w, h)
        s[2] += W
    if y > SIZE:
        sys.exit(f'The vehicle atlas needs {y} rows but has {SIZE}, so lower some texture sizes.')
    print(f'atlas rows used: {y} of {SIZE}', file=sys.stderr)
    color = np.ones((SIZE, SIZE, 4), np.float32) * np.array([0.5, 0.5, 0.5, 0], np.float32)
    half = SIZE // 2
    surf = np.ones((half, half, 4), np.float32) * np.array([0.5, 0.5, 1, 1], np.float32)

    def paste(dst, a, x, y, pad):
        a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'edge')
        dst[y - pad : y - pad + a.shape[0], x - pad : x - pad + a.shape[1]] = a

    for j, w, h in boxes:
        x, y0, _, _ = place[j['key']]
        if j['key'] in signs:
            # Printed signs reflect less than pure white, or they wash out in the sun.
            a = np.asarray(signs[j['key']].resize((w, h), Image.LANCZOS), np.float32) / 255 * 0.87
            paste(color, np.dstack([a, np.zeros((h, w), np.float32)]), x, y0, PAD)
            continue
        rx, ry = j['repeat']
        tw, th = max(4, w // rx), max(4, h // ry)
        a = np.asarray(load(j['color'], (tw, th), crop=j.get('crop')), np.float32) / 255 if j['color'] else np.ones((th, tw, 3), np.float32)
        a, m = repaint(a.copy(), np.zeros((th, tw), np.float32), j['ops'])
        full = np.tile(np.dstack([a, m]), (ry, rx, 1))
        full = np.asarray(np.stack([np.asarray(Image.fromarray((np.clip(full[..., c], 0, 1) * 255).astype(np.uint8)).resize((w, h))) for c in range(4)], -1), np.float32) / 255
        paste(color, full, x, y0, PAD)
        sw, sh = max(2, tw // 2), max(2, th // 2)
        s = np.ones((sh, sw, 4), np.float32) * np.array([0.5, 0.5, 1, 1], np.float32)
        if j['normal']:
            s[..., :2] = (np.asarray(load(j['normal'], (sw, sh)), np.float32) / 255)[..., :2]
        if j['surface']:
            if j['gloss']:
                q = np.asarray(load(j['surface'], (sw, sh), 'RGBA'), np.float32) / 255
                s[..., 2] = 1 - q[..., 3] * 0.85
                s[..., 3] = 0
            else:
                q = np.asarray(load(j['surface'], (sw, sh)), np.float32) / 255
                s[..., 2] = q[..., 1]
                s[..., 3] = q[..., 2]
        full = np.tile(s, (ry, rx, 1))
        full = np.stack([np.asarray(Image.fromarray((np.clip(full[..., c], 0, 1) * 255).astype(np.uint8)).resize((w // 2, h // 2))) for c in range(4)], -1).astype(np.float32) / 255
        paste(surf, full, x // 2, y0 // 2, PAD // 2)

    strip = Image.new('L', (glyph_w * len(chars), glyph_h), 255)
    d = ImageDraw.Draw(strip)
    f = font(LATIN, 58)
    for i, c in enumerate(chars):
        cell = Image.new('L', (80, glyph_h), 255)
        ImageDraw.Draw(cell).text((40, glyph_h // 2), c, font=f, fill=0, anchor='mm')
        box = ImageDraw.Draw(cell).textbbox((40, glyph_h // 2), c, font=f, anchor='mm')
        g = cell.crop((box[0], 0, box[2], glyph_h)).resize((min(glyph_w - 6, int((box[2] - box[0]) * 0.86)), glyph_h), Image.LANCZOS)
        strip.paste(g, (i * glyph_w + (glyph_w - g.size[0]) // 2, 0))
    del d
    g = np.asarray(strip, np.float32) / 255
    color[PAD : PAD + glyph_h, PAD : PAD + g.shape[1], :3] = g[..., None]
    wx = PAD * 2 + g.shape[1] + 8
    color[0:40, wx - 8 : wx + 24] = [1, 1, 1, 0]
    surf[0:20, wx // 2 - 4 : wx // 2 + 12] = [0.5, 0.5, 1, 1]

    out = os.path.join(ROOT, 'public/vehicles')
    os.makedirs(out, exist_ok=True)
    Image.fromarray((np.clip(color, 0, 1) * 255).astype(np.uint8)).save(f'{out}/color.webp', quality=86, exact=True, method=4)
    Image.fromarray((np.clip(surf, 0, 1) * 255).astype(np.uint8)).save(f'{out}/surface.webp', quality=88, exact=True, method=4)
    rects = {k: [v[0] / SIZE, v[1] / SIZE, v[2] / SIZE, v[3] / SIZE] for k, v in place.items()}
    rects['white'] = [(wx + 8) / SIZE, 12 / SIZE, 0, 0]
    rects['glyphs'] = [PAD / SIZE, PAD / SIZE, g.shape[1] / SIZE, glyph_h / SIZE]
    print(json.dumps(rects))


main()
