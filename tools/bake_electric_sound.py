"""Adds the hum of an electric rickshaw or scooter to public/audio/engines.ogg and src/audio/clips.json.

Usage: python3 tools/bake_electric_sound.py. It needs ffmpeg, and does nothing when the sound is already there.
A hub motor sings at its commutation rate with a thin controller whine on top, over a little tyre and chain noise.
"""
import json
import os
import subprocess
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OGG = f'{ROOT}/public/audio/engines.ogg'
CLIPS = f'{ROOT}/src/audio/clips.json'
RATE = 48000
LENGTH = 1.6
clips = json.load(open(CLIPS))
if 'electric' in clips['engines']:
    sys.exit('engines.ogg already holds the electric motor.')
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', OGG, '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
old = np.frombuffer(raw, np.float32)
rng = np.random.default_rng(27)
out = [old, np.zeros(RATE // 5, np.float32)]
at = (len(old) + RATE // 5) / RATE
loops = []
for base in (24, 48, 96, 190):
    # Whole cycles only, so the loop closes without a click.
    n = round(LENGTH * RATE)
    base = round(base * LENGTH) / LENGTH
    t = np.arange(n) / RATE
    wave = sum(a * np.sin(2 * np.pi * base * k * t + p) for k, a, p in [(1, 0.2, 0), (2, 0.34, 1), (3, 0.12, 2), (6, 0.42, 0.4), (12, 0.2, 1.7), (18, 0.07, 0.9)])
    wave *= 1 + 0.12 * np.sin(2 * np.pi * round(7 * LENGTH) / LENGTH * t)
    # Noise built in the frequency domain repeats exactly.
    f = np.fft.rfftfreq(n, 1 / RATE)
    spec = np.exp(1j * rng.uniform(0, 2 * np.pi, len(f))) * np.exp(-((np.log2(np.maximum(f, 1) / 420)) ** 2) / 2.4)
    noise = np.fft.irfft(spec, n)
    wave = wave / np.abs(wave).max() * 0.55 + noise / np.abs(noise).max() * 0.22
    # A margin on both sides hides the codec's edges.
    m = RATE // 20
    out.append(np.concatenate([wave[-m:], wave, wave[:m]]).astype(np.float32))
    loops.append([base, round(at + m / RATE, 4), LENGTH])
    at += (n + 2 * m) / RATE
data = np.concatenate(out).astype(np.float32).tobytes()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-i', '-', '-c:a', 'libopus', '-b:a', '72k', OGG], input=data, check=True)
clips['engines']['electric'] = {'idle': 24, 'top': 210, 'loops': loops}
with open(CLIPS, 'w') as f:
    json.dump(clips, f, indent=2)
subprocess.run(['bunx', 'biome', 'format', '--write', CLIPS], check=False, stdout=subprocess.DEVNULL)
print(loops)
