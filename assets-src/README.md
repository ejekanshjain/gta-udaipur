# Source Assets

These files are the inputs to the build scripts in `tools/`. The game loads only the outputs in `public/`.

| Folder       | Contents                                          | Source and licence                                                                                       | Used by                  |
| ------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------ |
| `map/`       | Roads, lakes, places, and OpenStreetMap buildings | [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. The game shows a credit.                 | `tools/build_map.py`     |
| `map/`       | `footprints.jsonl.gz`, 129,368 building outlines  | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), ODbL | `tools/build_map.py`     |
| `elevation/` | Terrarium height tiles at zoom 13                 | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), SRTM public domain data               | `tools/build_map.py`     |
| `materials/` | Ground, wall, and wood textures                   | [Poly Haven](https://polyhaven.com/license), CC0                                                         | `tools/bake_textures.py` |
| `audio/`     | Recorded instruments, engines, and street sounds  | Freesound, Versilian Studios, and Karoryfer Samples, all CC0. See [audio/CREDITS.md](audio/CREDITS.md).    | `assets-src/audio/build.ts` |
| `people/bodies/`, `people/tex/` | 28 character models with colour and normal maps | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, copyright Microsoft Corporation | `tools/bake_people_*` |
| `people/clips/` | Walks, idles, talking, and dancing (`m_*`, `f_*`) | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, copyright Microsoft Corporation | `tools/bake_people_clips.mjs` |
| `people/clips/` | Combat, driving, and swimming (`u_*`) | [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), CC0 | `tools/bake_people_clips.mjs` |

The `.overpassql` files hold the queries that produced the OpenStreetMap extracts. Send them to an Overpass server to refresh the map.

## Audio

`audio/` holds its own scripts beside the samples they read:

- `sources.ts` lists every recording and the part we keep.
- `fetch.ts` downloads and trims the recordings into `samples/`. Run it only after you change `sources.ts`.
- `build.ts` composes the music, renders the effects and engines, and writes `public/audio/` and `src/audio/clips.json`. Name parts to build only those, as in `bun assets-src/audio/build.ts effects engines`.
- `analyse.ts` measures loudness, peaks, and tempo, and draws spectrograms.

## People

`tools/bake_people_looks.mjs` describes every character. Turbans, sarees, odhnis, and other clothes are made by the bake, not downloaded. Run these after you change a look, with look names to limit the work:

```sh
bun tools/bake_people_clips.mjs
bun tools/bake_people_mesh.mjs veer meera
python3 tools/bake_people_textures.py veer meera
```

- `bake_people_mesh.mjs` mixes a body, head, and face, simulates the cloth, and writes three detail levels.
- `bake_people_textures.py` paints the atlas and the mask that lets each person wear different colours.
- `bake_people_extract.mjs` and `bake_people_import.py` fill `people/` from original Rocketbox FBX and PNG files. You need them only to add an avatar or a clip.

Open `dev/people.html` to check the result.
