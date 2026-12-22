"""Downloads the scanned Poly Haven trees (CC0, about 700 MB) that tools/bake_trees.mjs reads.

They are too large to track, so they go into claude-scratchpad/trees. Run from the project root.
"""
import json
import urllib.request
from pathlib import Path

NAMES = ['tree_small_02', 'jacaranda_tree', 'island_tree_01', 'island_tree_02', 'searsia_lucida', 'searsia_burchellii', 'grass_medium_01']


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=600).read()


for name in NAMES:
    folder = Path('claude-scratchpad/trees') / name
    (folder / 'textures').mkdir(parents=True, exist_ok=True)
    g = json.loads(get(f'https://api.polyhaven.com/files/{name}'))['gltf']['1k']['gltf']
    (folder / f'{name}.gltf').write_bytes(get(g['url']))
    for path, v in g['include'].items():
        (folder / path).write_bytes(get(v['url']))
    print(name)
