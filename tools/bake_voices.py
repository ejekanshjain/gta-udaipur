"""Packs recorded voice lines for the game.

Usage: python3 tools/bake_voices.py [folder]

The folder holds one audio file per line id from lines.json and story.json in assets-src/voices, such as oldMan_greet_1.mp3.
It defaults to claude-scratchpad/voices/raw. Lines without a file are listed and left out, so you can run
this at any time. Each voice becomes public/audio/voices/<voice>.bin, which holds small Ogg files one after
the other. index.json gives [first byte, byte count, seconds] for every line, so the game decodes one line
at a time. Needs ffmpeg and NumPy.
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/audio/voices'
RATE = 24000
FRAME = RATE // 100
# Average level of the voiced parts in decibels, by delivery. The first match counts.
LEVELS = [('whisper|mutter', -23), ('shout|scream|roar|yell|shriek|bellow|calling|angry|furious|panick|terrif', -14.5), ('', -19)]
# Pauses longer than this many frames shrink to it, so nobody stands silent in the middle of a shout.
PAUSE = 40
PEAK = 10 ** (-1.5 / 20)


def read(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def tidy(a, level_db):
    """Cuts silence at both ends, shortens long pauses, and sets the loudness."""
    a -= a.mean()
    n = len(a) // FRAME
    level = np.sqrt((a[:n * FRAME].reshape(n, FRAME) ** 2).mean(1))
    loud = np.flatnonzero(level > max(level.max() * 0.045, 1e-4))
    if not len(loud):
        return None
    keep = np.zeros(n, bool)
    for f in loud:
        keep[max(0, f - 4):f + 10] = True
    quiet = 0
    for f in range(loud[0], loud[-1]):
        quiet = 0 if keep[f] else quiet + 1
        if 0 < quiet <= PAUSE - 14:
            keep[f] = True
    a = a[:n * FRAME].reshape(n, FRAME)[keep].ravel()
    voiced = level[level > level.max() * 0.12]
    a *= 10 ** (level_db / 20) / np.sqrt((voiced ** 2).mean())
    # Rounds off the few peaks above the limit instead of turning the whole line down.
    over = np.abs(a) > PEAK * 0.7
    knee = PEAK * 0.7
    a[over] = np.sign(a[over]) * (knee + (PEAK - knee) * np.tanh((np.abs(a[over]) - knee) / (PEAK - knee)))
    fade = min(len(a) // 2, FRAME * 2)
    a[:fade] *= np.linspace(0, 1, fade)
    a[-fade:] *= np.linspace(1, 0, fade)
    return a


def bake(path, emotion):
    a = tidy(read(path), next(db for words, db in LEVELS if re.search(words, emotion)))
    if a is None:
        return None
    ogg = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
         '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', '24k', '-application', 'voip', '-f', 'ogg', '-'],
        input=a.astype(np.float32).tobytes(), check=True, capture_output=True).stdout
    return ogg, round(len(a) / RATE, 2)


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'claude-scratchpad/voices/raw'
    lines = [l for f in ('lines.json', 'story.json') for l in json.loads((ROOT / 'assets-src/voices' / f).read_text('utf8'))['lines']]
    files = {f.stem: f for f in sorted(folder.glob('*')) if f.suffix in ('.mp3', '.wav', '.ogg', '.m4a', '.flac')}
    known = {l['id'] for l in lines}
    todo = [l for l in lines if l['id'] in files]
    with ThreadPoolExecutor(3) as pool:
        done = list(pool.map(lambda l: bake(files[l['id']], l['emotion']), todo))
    OUT.mkdir(parents=True, exist_ok=True)
    packs, index, silent = {}, {}, []
    for l, r in zip(todo, done):
        if r is None:
            silent.append(l['id'])
            continue
        pack = packs.setdefault(l['voice'], bytearray())
        index[l['id']] = [len(pack), len(r[0]), r[1]]
        pack += r[0]
    for voice, pack in packs.items():
        (OUT / f'{voice}.bin').write_bytes(pack)
    (OUT / 'index.json').write_text(json.dumps(index, separators=(',', ':')) + '\n')
    size = sum(map(len, packs.values())) / 1e6
    print(f'Packed {len(index)} of {len(lines)} lines into {len(packs)} files, {size:.1f} MB.')
    slow = [k for k, v in index.items() if v[2] > 6]
    missing = [l['id'] for l in lines if l['id'] not in files]
    for label, ids in (('Missing', missing), ('Silent', silent), ('Longer than 6 s', slow), ('Not in the script', sorted(set(files) - known))):
        if ids:
            print(f'{label}: {len(ids)}, such as {", ".join(ids[:8])}')


if __name__ == '__main__':
    main()
