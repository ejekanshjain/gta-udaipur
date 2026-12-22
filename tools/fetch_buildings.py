"""Downloads real building outlines, building heights, and ground colour for Udaipur into assets-src/map.

Sources, all CC BY 4.0:
  Google Open Buildings v3: one outline per building.
  Google Open Buildings 2.5D Temporal, 2023: building height and presence every 0.5 m, read here at 2 m.
  EOX Sentinel-2 cloudless 2016: natural-colour ground at 10 m. Later years are not free to share, so do not switch.
Outputs: buildings.bin.gz and ground.webp. Downloads stay in claude-scratchpad/map-cache (about 2 GB).
Run from the project root: python3 -I tools/fetch_buildings.py
"""
import concurrent.futures
import gzip
import io
import json
import math
import re
import struct
import urllib.request
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

CACHE = Path('claude-scratchpad/map-cache')
OUT = Path('assets-src/map')
SOUTH, WEST, NORTH, EAST = 24.485, 73.595, 24.685, 73.935
V3 = 'https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/3967_buildings.csv.gz'
T25 = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/'
S2 = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/14/{y}/{x}.jpg'


def fetch(url, path):
    if not path.exists():
        part = path.with_suffix('.part')
        urllib.request.urlretrieve(url, part)
        part.rename(path)
    return path


def utm43(lat, lon):
    """WGS84 degrees to metres in UTM zone 43 north."""
    a, f = 6378137.0, 1 / 298.257223563
    e2 = f * (2 - f)
    ep, k0 = e2 / (1 - e2), 0.9996
    p, l = math.radians(lat), math.radians(lon - 75)
    n = a / math.sqrt(1 - e2 * math.sin(p) ** 2)
    t, c, q = math.tan(p) ** 2, ep * math.cos(p) ** 2, l * math.cos(p)
    m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * p)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * p) - (35 * e2 ** 3 / 3072) * math.sin(6 * p))
    x = k0 * n * (q + (1 - t + c) * q ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep) * q ** 5 / 120) + 500000
    y = k0 * (m + n * math.tan(p) * (q * q / 2 + (5 - t + 9 * c + 4 * c * c) * q ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep) * q ** 6 / 720))
    return x, y


def read_tiff(path, width, band):
    """One band of the overview that is width pixels wide. Handles the tiled, deflated, float-predicted files Google ships."""
    f = open(path, 'rb')
    head = f.read(16)
    end = '<' if head[:2] == b'II' else '>'
    big = struct.unpack(end + 'H', head[2:4])[0] == 43
    word, size = ('Q', 8) if big else ('I', 4)
    at = struct.unpack(end + word, head[8:16] if big else head[4:8])[0]
    kinds = {3: 'H', 4: 'I', 16: 'Q'}
    while at:
        f.seek(at)
        n = struct.unpack(end + ('Q' if big else 'H'), f.read(8 if big else 2))[0]
        step = 20 if big else 12
        raw = f.read(n * step)
        at = struct.unpack(end + word, f.read(size))[0]
        tags = {}
        for i in range(n):
            e = raw[i * step:(i + 1) * step]
            tag, kind = struct.unpack(end + 'HH', e[:4])
            if tag not in (256, 257, 324, 325):
                continue
            count = struct.unpack(end + word, e[4:4 + size])[0]
            value = e[4 + size:]
            need = struct.calcsize(kinds[kind]) * count
            if need > size:
                f.seek(struct.unpack(end + word, value)[0])
                value = f.read(need)
            tags[tag] = struct.unpack(f'{end}{count}{kinds[kind]}', value[:need])
        if tags[256][0] == width:
            break
    else:
        raise ValueError(f'{path} has no overview {width} pixels wide. Download it again.')
    w, h, b = tags[256][0], tags[257][0], 512
    nx, ny = -(-w // b), -(-h // b)
    out = np.zeros((ny * b, nx * b), np.float32)
    for k in range(nx * ny):
        i = band * nx * ny + k
        if not tags[325][i]:
            continue
        f.seek(tags[324][i])
        a = np.frombuffer(zlib.decompress(f.read(tags[325][i])), np.uint8).reshape(b, b * 4)
        # The predictor stores each row as four byte planes of running differences, most significant plane first.
        a = np.cumsum(a, 1, dtype=np.uint8).reshape(b, 4, b)
        y, x = divmod(k, nx)
        out[y * b:y * b + b, x * b:x * b + b] = np.ascontiguousarray(a.transpose(0, 2, 1)).view('>f4')[..., 0]
    return out[:h, :w].clip(0)


def mosaic():
    """Height in eighths of a metre and presence in 250ths, every 2 m, with the grid's west and north edges in UTM."""
    manifest = json.loads(fetch(T25 + 'manifests/39_EPSG_32643_2023_06_30.json', CACHE / 'manifest.json').read_text())
    x0, y0 = (int(v) for v in utm43(SOUTH, WEST))
    x1, y1 = (int(v) for v in utm43(NORTH, EAST))
    x0, y1 = x0 - 600, y1 + 600
    w, h = (x1 + 600 - x0) // 2, (y1 - y0 + 600) // 2
    high, there = np.zeros((h, w), np.uint8), np.zeros((h, w), np.uint8)
    for t in manifest['tilesets']:
        for s in t['sources']:
            left, top = s['affineTransform']['translateX'], s['affineTransform']['translateY']
            c0, r0 = int(left - x0) // 2, int(y1 - top) // 2
            a, b, c, d = max(0, r0), min(h, r0 + 6250), max(0, c0), min(w, c0 + 6250)
            if a >= b or c >= d:
                continue
            p = fetch(T25 + 'geotiffs/3' + s['uris'][0], CACHE / f'{left:.0f}_{top:.0f}.tif')
            print('reading', p.name)
            high[a:b, c:d] = (read_tiff(p, 6250, 1)[a - r0:b - r0, c - c0:d - c0] * 8).clip(0, 255)
            there[a:b, c:d] = (read_tiff(p, 6250, 2)[a - r0:b - r0, c - c0:d - c0] * 250).clip(0, 255)
    return high, there, x0, y1


def outlines():
    """Google outlines inside the box as (confidence, [(lon, lat), ...])."""
    path = CACHE / 'google_v3.csv.gz'
    if not path.exists():
        with gzip.open(urllib.request.urlopen(V3), 'rt') as f, gzip.open(path, 'wt') as o:
            for line in f:
                lat, lon, _ = line.split(',', 2)
                if SOUTH < float(lat) < NORTH and WEST < float(lon) < EAST:
                    o.write(line)
    for line in gzip.open(path, 'rt'):
        m = re.match(r'[\d.]+,[\d.]+,[\d.]+,([\d.]+),"(?:MULTI)?POLYGON\(+([^()]+)\)', line)
        if m:
            yield float(m[1]), [tuple(map(float, q.split())) for q in m[2].split(',')][:-1]


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    high, there, x0, y1 = mosaic()
    out, n = bytearray(), 0
    for conf, ring in outlines():
        q = [((x - x0) / 2, (y1 - y) / 2) for x, y in (utm43(lat, lon) for lon, lat in ring)]
        a, b = int(min(p[0] for p in q)), int(min(p[1] for p in q))
        c, d = int(max(p[0] for p in q)) + 2, int(max(p[1] for p in q)) + 2
        im = Image.new('L', (c - a, d - b))
        ImageDraw.Draw(im).polygon([(x - a - 0.5, y - b - 0.5) for x, y in q], fill=1, outline=1)
        m = np.asarray(im) > 0
        # The sensor blurs walls over about 4 m, so the upper part of the samples is closest to the roof.
        h = float(np.percentile(high[b:d, a:c][m], 80)) / 8
        s = float(there[b:d, a:c][m].mean()) / 250
        if len(ring) > 60:
            ring = ring[::len(ring) // 60 + 1]
        lon, lat = round(ring[0][0] * 1e7), round(ring[0][1] * 1e7)
        out += struct.pack('<iiBBBB', lon, lat, len(ring), round(conf * 250), min(255, round(h * 4)), round(min(1, s) * 250))
        for x, y in ring[1:]:
            out += struct.pack('<hh', max(-32767, min(32767, round(x * 1e7) - lon)), max(-32767, min(32767, round(y * 1e7) - lat)))
        n += 1
    (OUT / 'buildings.bin.gz').write_bytes(gzip.compress(struct.pack('<I', n) + bytes(out), 9, mtime=0))
    print('buildings', n, (OUT / 'buildings.bin.gz').stat().st_size)

    # Web Mercator tiles at zoom 14, about 8.7 m a pixel here.
    def tile(lat, lon):
        return (lon + 180) / 360 * 2 ** 14, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** 14
    (tx0, ty0), (tx1, ty1) = tile(NORTH, WEST), tile(SOUTH, EAST)
    cells = [(x, y) for y in range(int(ty0), int(ty1) + 1) for x in range(int(tx0), int(tx1) + 1)]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        got = list(pool.map(lambda c: fetch(S2.format(x=c[0], y=c[1]), CACHE / f's2_{c[0]}_{c[1]}.jpg').read_bytes(), cells))
    sheet = Image.new('RGB', ((int(tx1) - int(tx0) + 1) * 256, (int(ty1) - int(ty0) + 1) * 256))
    for (x, y), data in zip(cells, got):
        sheet.paste(Image.open(io.BytesIO(data)), ((x - int(tx0)) * 256, (y - int(ty0)) * 256))
    box = [round(v * 256) for v in (tx0 - int(tx0), ty0 - int(ty0), tx1 - int(tx0), ty1 - int(ty0))]
    sheet = sheet.crop(box)
    sheet.resize((sheet.width // 2, sheet.height // 2), Image.BOX).save(OUT / 'ground.webp', quality=88, method=6)


main()
