"""Stage 0 of the people bake. Recompresses downloaded Rocketbox textures into assets-src/people/tex.

Usage: python3 tools/bake_people_import.py path/to/png_folder ...
File names are <Avatar>__<code>_<part>_color.png or <Avatar>__<code>_<part>_normal.png. Later folders win.
"""

import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets-src/people/tex')


def one(path):
    m = re.match(r'(\w+?)__[a-z]+\d+_(?:(\w+)_)?(color|normal)\.png', os.path.basename(path))
    avatar, part, kind = m[1], m[2] or 'body', m[3]
    im = Image.open(path)
    name = f'{avatar}__{part}{"_normal" if kind == "normal" else ""}.webp'
    im.save(os.path.join(OUT, name), quality=90, method=4, exact=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for folder in sys.argv[1:]:
        with ProcessPoolExecutor(10) as p:
            list(p.map(one, sorted(os.path.join(folder, f) for f in os.listdir(folder))))
