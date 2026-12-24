"""Packs generated sound effects for the game.

Usage: python3 assets-src/audio/sfx_packs.py [folder]

The folder holds the takes that wanted.json asks for, as <id>_<n>.mp3. It defaults to claude-scratchpad/sfx/raw. Takes that
are missing are left out, so you can run this at any time. When there are more takes than wanted.json asks for, the best
ones by measurement win: one clean onset, the right length, and no clipping. Each group becomes public/audio/sfx/<group>.bin, which holds
small Ogg files one after the other, and src/audio/sfx.json lists them. Needs ffmpeg and NumPy.
"""
import hashlib
import json
import re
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


# Average level of loops in decibels, by the start of the id. Those that replace an older loop match it.
LOOP_LEVELS = [('gun_minigun_spin', -13), ('gun_minigun', -9.5), ('skid', -17.5), ('fire', -28), ('lake', -30), ('rain', -26), ('station', -25),
               ('murmur', -24), ('underwater', -24), ('kite', -24), ('', -23)]


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def single(w):
    """Whether the prompt asks for one event, so a second one is a fault."""
    return bool(re.search(r'\b(One|one|once|Single)\b', w['prompt'])) and w['group'] not in ('animals', 'temple')


def frames(a):
    n = len(a) // HOP
    return np.sqrt((a[:n * HOP].reshape(n, HOP) ** 2).mean(1))


def events(rms):
    """Frames where the level jumps by 12 dB to at least a quarter of the peak. A file that starts loud counts as one."""
    # Quiet frames ahead make the very first sample an onset too.
    r, found = np.concatenate([np.zeros(14), rms]), []
    for i in range(14, len(r)):
        if r[i] > rms.max() * 0.25 and r[i] > 4 * r[i - 14:i - 2].mean() and (not found or i - found[-1] > 18):
            found.append(i)
    return [i - 14 for i in found]


def span(a, w):
    """First and last frame of a take worth keeping."""
    rms = frames(a)
    loud = np.flatnonzero(rms > rms.max() * 0.05)
    # A blow or a shot must land on its frame, so nothing quiet stays ahead of it.
    first = int(np.argmax(rms > rms.max() * 0.2)) if single(w) and w['seconds'] <= 2 else int(loud[0])
    last = min(int(loud[-1]) + 12, first + int(w['seconds'] * 1.6 * RATE / HOP), len(rms))
    if single(w):
        later = [e for e in events(rms) if e > first + 18][w.get('events', 1) - 1:]
        if later:
            last = min(last, later[0] - 2)
    return max(0, first - 1), last


def walk(path):
    """Every single step in a take, because many hold a few in a row. Heel and toe stay together."""
    a = read(path)
    a -= a.mean()
    rms = frames(a)
    starts = []
    for e in events(rms):
        if not starts or e - starts[-1] > 44:
            starts.append(e)
    cut = []
    for e, after in zip(starts, starts[1:] + [len(rms)]):
        end = min(after - 4, e + 70)
        quiet = np.flatnonzero(rms[e:end] > rms[e:e + 30].max() * 0.06)
        if len(quiet) and quiet[-1] > 10 and rms[e:end].max() > rms.max() * 0.4:
            cut.append(a[max(0, e - 1) * HOP:(e + quiet[-1] + 4) * HOP].copy())
    return cut


def fault(path, w):
    """How far a take is from what we asked for. 0 is perfect."""
    try:
        a = read(path)
    except subprocess.CalledProcessError:
        return 99, 'broken'
    a -= a.mean()
    peak = np.abs(a).max()
    if peak < 0.03:
        return 99, 'silent'
    rms = frames(a)
    first, last = span(a, w)
    seconds = (last - first) * HOP / RATE
    top = np.abs(a) > peak * 0.995
    flat = int((top[:-2] & top[1:-1] & top[2:]).sum())
    parts = {
        'length': 0 if w['loop'] else max(0, abs(np.log2(seconds / w['seconds'])) - 0.5),
        'second event': 1.5 * max(0, len(events(rms)) - w.get('events', 1)) if single(w) else 0,
        'clipping': min(2, flat / 20),
        'quiet': max(0, 0.15 - peak) * 10
    }
    if w['loop']:
        body = rms[len(rms) // 20:-len(rms) // 20]
        parts['uneven'] = float(np.std(20 * np.log10(np.convolve(body, np.ones(40) / 40, 'valid') + 1e-6))) / 4
    return sum(parts.values()), ', '.join(f'{k} {v:.1f}' for k, v in parts.items() if v > 0.3)


def tidy(a, w, level):
    """Cuts a take to its sound and sets the loudness."""
    a -= a.mean()
    if np.abs(a).max() < 1e-2:
        return None
    first, last = span(a, w)
    a = a[first * HOP:last * HOP]
    if w.get('events', 1) == 2:
        # A pump is racked in a quarter of a second, not in the leisurely way of a sound studio.
        second = next((e for e in events(frames(a)) if e > 18), 0) * HOP
        if second > 0.28 * RATE:
            head = a[:int(0.2 * RATE)].copy()
            head[-960:] *= np.linspace(1, 0, 960)
            a = np.concatenate([head, a[second - int(0.03 * RATE):]])
    return finish(a, level)


def finish(a, level):
    power = np.convolve((a[:len(a) // HOP * HOP].reshape(-1, HOP) ** 2).mean(1), np.ones(16) / 16, 'same' if len(a) > 16 * HOP else 'valid')
    a = a * 10 ** (level / 20) / np.sqrt(power.max())
    over = np.abs(a) > 0.7
    a[over] = np.sign(a[over]) * (0.7 + 0.24 * np.tanh((np.abs(a[over]) - 0.7) / 0.24))
    fade = min(len(a) // 3, RATE // 12)
    a[:48] *= np.linspace(0, 1, 48)
    a[-fade:] *= np.linspace(1, 0, fade) ** 1.5
    return a


def seamless(a, level, seconds):
    """Blends the end of a loop into its start, and repeats 100 ms on both sides, because a codec blurs the edges."""
    a = a[int(0.05 * RATE):-int(0.05 * RATE)] - a.mean()
    # Long loops cost memory, so only the steadiest stretch stays, a little longer than asked for.
    want = int(min(16, seconds * 1.25 + 1) * RATE)
    if len(a) > want:
        level_at = 20 * np.log10(np.convolve(frames(a), np.ones(60) / 60, 'same') + 1e-6)
        w = want // HOP
        start = min(range(0, len(level_at) - w, 40), key=lambda i: level_at[i:i + w].std())
        a = a[start * HOP:start * HOP + want]
    n = min(RATE, len(a) // 4)
    t = np.linspace(0, np.pi / 2, n)
    a = np.concatenate([a[:n] * np.sin(t) + a[-n:] * np.cos(t), a[n:-n]])
    a *= 10 ** (level / 20) / np.sqrt((a ** 2).mean())
    pad = RATE // 10
    return np.tanh(np.concatenate([a[-pad:], a, a[:pad]]))


def bake(job):
    path, w = job
    level = next(db for start, db in LEVELS if w['id'].startswith(start))
    try:
        a = finish(path, level) if isinstance(path, np.ndarray) else seamless(read(path), next(db for start, db in LOOP_LEVELS if w['id'].startswith(start)), w['seconds']) if w['loop'] else tidy(read(path), w, level)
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
    # Nobody should download what the game never plays.
    code = (ROOT / 'src/audio/fresh.ts').read_text('utf8')
    spare = [w['id'] for w in wanted if f"'{w['id']}'" not in code]
    wanted = [w for w in wanted if w['id'] not in spare]
    all_takes = [(f, w) for w in wanted for f in sorted(folder.glob(f"{w['id']}_[0-9]*.mp3"))]
    with ThreadPoolExecutor(3) as pool:
        faults = dict(zip([f for f, _ in all_takes], pool.map(lambda j: fault(*j), all_takes)))
        jobs = []
        for w in wanted:
            if w['group'] == 'steps' and w['id'].startswith('step'):
                steps = [c for f, x in all_takes if x is w and faults[f][0] < 90 for c in walk(f)]
                jobs += [(c, w) for c in steps[:w['takes'] + 2]]
                continue
            mine = sorted((f for f, x in all_takes if x is w), key=lambda f: faults[f][0])
            jobs += [(f, w) for f in mine[:1 if w['loop'] else w['takes']] if faults[f][0] < 3]
            if mine and faults[mine[0]][0] > 1:
                print(f"Weak: {w['id']}, best take has {faults[mine[0]][1]}")
        done = list(pool.map(bake, jobs))
    packs, takes, bad = {}, {}, []
    for (f, w), r in zip(jobs, done):
        if r is None:
            bad.append(w['id'])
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
    print('Left out, because src/audio/fresh.ts does not name them:', ', '.join(spare))
    print('Silent or broken:', ', '.join(bad) or 'none')


if __name__ == '__main__':
    main()
