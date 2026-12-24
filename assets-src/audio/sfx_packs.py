"""Packs generated sound effects for the game.

Usage: python3 assets-src/audio/sfx_packs.py [folder]

The folder holds the takes that wanted.json asks for, as <id>_<n>.mp3. It defaults to claude-scratchpad/sfx/raw. Takes that
are missing are left out, so you can run this at any time. Each group becomes public/audio/sfx/<group>.bin, which holds
small Ogg files one after the other, and src/audio/sfx.json lists them. Needs ffmpeg and NumPy.
"""
import hashlib
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/audio/sfx'
RATE = 48000
HOP = RATE // 200
# Level of the loudest 80 ms in decibels, by the start of the id. The first match counts. They follow the clips in sfx.ts.
LEVELS = [('explosion', -7), ('crash_heavy', -8), ('gun_empty', -16), ('gun_silenced', -14), ('gun', -9), ('crash_light', -11), ('crash', -8),
          ('step', -17), ('reload', -15), ('door', -13), ('bullet', -14), ('swing', -16), ('blade_swing', -16), ('start', -14),
          ('body', -11), ('land', -13), ('climb', -18), ('thunder', -9), ('crowd', -14), ('', -13)]


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def tidy(a, level):
    """Starts a take on its first loud sample, drops the silent end, and sets the loudness."""
    a -= a.mean()
    n = len(a) // HOP
    rms = np.sqrt((a[:n * HOP].reshape(n, HOP) ** 2).mean(1))
    loud = np.flatnonzero(rms > rms.max() * 0.05)
    if not len(loud) or rms.max() < 1e-3:
        return None
    # Impacts must land on their frame, so only 5 ms stay ahead of them.
    a = a[max(0, loud[0] - 1) * HOP:min(n, loud[-1] + 12) * HOP]
    w = 16
    power = np.convolve((a[:len(a) // HOP * HOP].reshape(-1, HOP) ** 2).mean(1), np.ones(w) / w, 'same' if len(a) > w * HOP else 'valid')
    a *= 10 ** (level / 20) / np.sqrt(power.max())
    over = np.abs(a) > 0.7
    a[over] = np.sign(a[over]) * (0.7 + 0.24 * np.tanh((np.abs(a[over]) - 0.7) / 0.24))
    fade = min(len(a) // 3, RATE // 20)
    a[:48] *= np.linspace(0, 1, 48)
    a[-fade:] *= np.linspace(1, 0, fade)
    return a


def seamless(a, level):
    """Blends the end of a loop into its start, and repeats 100 ms on both sides, because a codec blurs the edges."""
    a = a[int(0.05 * RATE):-int(0.05 * RATE)] - a.mean()
    n = min(RATE, len(a) // 4)
    t = np.linspace(0, np.pi / 2, n)
    a = np.concatenate([a[:n] * np.sin(t) + a[-n:] * np.cos(t), a[n:-n]])
    a *= 10 ** (level / 20) / np.sqrt((a ** 2).mean())
    pad = RATE // 10
    return np.tanh(np.concatenate([a[-pad:], a, a[:pad]]))


def bake(job):
    path, w = job
    try:
        a = seamless(read(path), -22) if w['loop'] else tidy(read(path), next(db for start, db in LEVELS if w['id'].startswith(start)))
    except subprocess.CalledProcessError:
        a = None
    if a is None:
        return None
    ogg = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1',
                          '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg', '-'],
                         input=a.astype(np.float32).tobytes(), check=True, capture_output=True).stdout
    return ogg, round(len(a) / RATE, 3)


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'claude-scratchpad/sfx/raw'
    wanted = json.loads((Path(__file__).parent / 'wanted.json').read_text('utf8'))
    jobs = [(f, w) for w in wanted for f in sorted(folder.glob(f"{w['id']}_[0-9]*.mp3"))]
    with ThreadPoolExecutor(3) as pool:
        done = list(pool.map(bake, jobs))
    packs, takes, bad = {}, {}, []
    for (f, w), r in zip(jobs, done):
        if r is None:
            bad.append(f.stem)
            continue
        pack = packs.setdefault(w['group'], bytearray())
        takes.setdefault(w['id'], []).append([list(packs).index(w['group']), len(pack), len(r[0]), r[1]])
        pack += r[0]
    OUT.mkdir(parents=True, exist_ok=True)
    for name, pack in packs.items():
        (OUT / f'{name}.bin').write_bytes(pack)
    index = {'packs': [[k, hashlib.sha1(v).hexdigest()[:8], len(v)] for k, v in packs.items()], 'takes': takes}
    (ROOT / 'src/audio/sfx.json').write_text(json.dumps(index) + '\n')
    subprocess.run(['bunx', 'biome', 'format', '--write', 'src/audio/sfx.json'], cwd=ROOT, check=True, capture_output=True)
    print(f'Packed {len(jobs) - len(bad)} takes of {len(takes)} sounds, {sum(map(len, packs.values())) / 1e6:.1f} MB.')
    print('Silent or broken:', ', '.join(bad) or 'none')


if __name__ == '__main__':
    main()
