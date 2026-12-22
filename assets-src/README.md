# Source Assets

These files are the inputs to the build scripts in `tools/`. The game loads only the outputs in `public/`.

| Folder       | Contents                                          | Source and licence                                                                                                          | Used by                   |
| ------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `map/`       | Roads, lakes, places, and OpenStreetMap buildings | [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. The game shows a credit.                                    | `tools/build_map.py`      |
| `map/`       | `footprints.jsonl.gz`, 129,368 building outlines  | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), ODbL                    | `tools/build_map.py`      |
| `elevation/` | Terrarium height tiles at zoom 13                 | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), SRTM public domain data                                  | `tools/build_map.py`      |
| `materials/` | Ground, wall, and wood textures                   | [Poly Haven](https://polyhaven.com/license), CC0                                                                            | `tools/bake_textures.py`  |

The `.overpassql` files hold the queries that produced the OpenStreetMap extracts. Send them to an Overpass server to refresh the map.
