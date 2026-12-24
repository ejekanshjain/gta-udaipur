"""Packs recorded voice lines for the game.

Usage: python3 tools/bake_voices.py [folder]

The folder holds one audio file per line id from lines.json and story.json in assets-src/voices, such as oldMan_greet_1.mp3.
A second or third actor for the same words adds @b or @c, as in oldMan_greet_1@b.mp3. It defaults to
claude-scratchpad/voices/raw. Lines without a file are listed and left out, so you can run this at any time.

Each voice becomes public/audio/voices/<voice>.bin, which holds small Ogg files one after the other. Its short cries go to
<voice>.cry.bin, and the lines of a mission to story-<mission>.bin, so the game can fetch them ahead of time. index.json lists the packs as [name, version, bytes] and every
line as [pack, first byte, byte count, seconds]. The version follows the content, so a browser never mixes an old pack with
a new index. Needs ffmpeg and NumPy.
"""
import hashlib
import inspect
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/audio/voices'
# Finished clips by content, so the next run only encodes new recordings.
CACHE = ROOT / 'claude-scratchpad/voices/cache'
RATE = 24000
FRAME = RATE // 100
# Average level of the voiced parts in decibels, by delivery. The first match counts.
LEVELS = [('whisper|mutter', -23), ('shout|scream|roar|yell|shriek|bellow|calling|angry|furious|panick|terrif', -14.5), ('', -19)]
# Pauses longer than this many frames shrink to it, so nobody stands silent in the middle of a shout.
PAUSE = 40
PEAK = 10 ** (-1.5 / 20)
# Short sounds that people make at once, without waiting for a download.
# Each has its longest length in seconds.
CRIES = {'hit': 0.9, 'plunge': 2.4, 'dying': 2.2, 'effort': 0.8, 'gasp': 1.1, 'scream': 2, 'cheer': 2.4, 'giggle': 2.4}
CASTS = ('', '@b', '@c')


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


def snap(a, most):
    """Starts a cry on its loud part, because a grunt must meet the blow, and fades it out at its longest length."""
    n = len(a) // FRAME
    level = np.sqrt((a[:n * FRAME].reshape(n, FRAME) ** 2).mean(1))
    start = max(0, int(np.argmax(level > level.max() * 0.3)) - 2) * FRAME
    a = a[start:start + int(most * RATE)].copy()
    head, tail = min(len(a), FRAME), min(len(a) // 2, FRAME * 14)
    a[:head] *= np.linspace(0, 1, head)
    a[-tail:] *= np.linspace(1, 0, tail) ** 1.5
    return a


def bake(path, level, most):
    try:
        a = tidy(read(path), level)
    except subprocess.CalledProcessError:
        return None
    if a is None:
        return None
    if most:
        a = snap(a, most)
        # The part that is left may have been the quiet one.
        parts = np.sqrt((a[:len(a) // FRAME * FRAME].reshape(-1, FRAME) ** 2).mean(1))
        a *= 10 ** (level / 20) / np.sqrt((parts[parts > parts.max() * 0.12] ** 2).mean())
        a = np.clip(a, -PEAK, PEAK)
    ogg = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
         '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
         '-c:a', 'libopus', '-b:a', '24k', '-application', 'voip', '-f', 'ogg', '-'],
        input=a.astype(np.float32).tobytes(), check=True, capture_output=True).stdout
    return ogg, round(len(a) / RATE, 2)


RECIPE = f'{inspect.getsource(tidy)}{inspect.getsource(snap)}{inspect.getsource(bake)}{RATE}{PAUSE}{PEAK}'.encode()


def cached(path, line):
    emotion, most = line['emotion'], CRIES.get(line['situation'])
    level = next(db for words, db in LEVELS if re.search(words, emotion))
    file = CACHE / hashlib.sha1(RECIPE + f'{level}{most}'.encode() + path.read_bytes()).hexdigest()
    if file.exists():
        seconds, ogg = file.read_bytes().split(b'\n', 1)
        return ogg, float(seconds)
    r = bake(path, level, most)
    if r:
        part = file.with_suffix('.part')
        part.write_bytes(f'{r[1]}\n'.encode() + r[0])
        part.rename(file)
    return r


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'claude-scratchpad/voices/raw'
    lines, story = (json.loads((ROOT / 'assets-src/voices' / f).read_text('utf8'))['lines'] for f in ('lines.json', 'story.json'))
    tale = {l['id'] for l in story}
    lines += story
    files = {f.stem: f for f in sorted(folder.glob('*')) if f.suffix in ('.mp3', '.wav', '.ogg', '.m4a', '.flac')}
    # A cast needs nearly every line, or someone would change their voice in the middle of a talk.
    said = {}
    for l in lines:
        if not l.get('talk'):
            said.setdefault(l['voice'], []).append(l['id'])
    whole = {(v, c) for v, ids in said.items() for c in CASTS[1:] if sum(i + c in files for i in ids) >= 0.9 * len(ids)}
    # The first cast always counts. Story characters have nothing but conversations.
    whole |= {(l['voice'], '') for l in lines}
    jobs = [(l, cast, l['id'] + cast) for l in lines for cast in CASTS if (l['voice'], cast) in whole and l['id'] + cast in files]
    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        done = list(pool.map(lambda j: cached(files[j[2]], j[0]), jobs))
    OUT.mkdir(parents=True, exist_ok=True)
    packs, cues, silent = {}, {}, []
    for (l, cast, key), r in zip(jobs, done):
        if r is None:
            silent.append(key)
            continue
        name = f"story-{l['situation']}" if l['id'] in tale else l['voice'] + cast + ('.cry' if l['situation'] in CRIES else '')
        pack = packs.setdefault(name, bytearray())
        cues[key] = [list(packs).index(name), len(pack), len(r[0]), r[1]]
        pack += r[0]
    for old in OUT.glob('*.bin'):
        if old.stem not in packs:
            old.unlink()
    for name, pack in packs.items():
        file = OUT / f'{name}.bin'
        if not file.exists() or file.read_bytes() != pack:
            file.write_bytes(pack)
    index = {'packs': [[k, hashlib.sha1(v).hexdigest()[:8], len(v)] for k, v in packs.items()], 'cues': cues}
    (OUT / 'index.json').write_text(json.dumps(index, separators=(',', ':')) + '\n')
    size = sum(map(len, packs.values())) / 1e6
    print(f'Packed {len(cues)} recordings of {len(lines)} lines into {len(packs)} files, {size:.1f} MB.')
    slow = [k for k, v in cues.items() if v[3] > 6]
    missing = [l['id'] for l in lines if l['id'] not in files]
    partial = [i + c for v, c in whole if c for i in said[v] if i + c not in files]
    waiting = sorted({v + c for v, ids in said.items() for c in CASTS for i in ids if i + c in files and (v, c) not in whole})
    known = {l['id'] + c for l in lines for c in CASTS}
    for label, ids in (('Missing', missing), ('Missing in a second or third cast', partial), ('Casts that wait for more lines', waiting), ('Silent or broken', silent),
                       ('Longer than 6 s', slow), ('Not in the script', sorted(set(files) - known))):
        if ids:
            print(f'{label}: {len(ids)}, such as {", ".join(ids[:8])}')


if __name__ == '__main__':
    main()
