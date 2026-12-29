# Source Assets

These files are the inputs to the build scripts in `tools/`. The game loads only the outputs in `public/`.

| Folder                          | Contents                                                            | Source and licence                                                                                                                                              | Used by                       |
| ------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `map/`                          | Roads, lakes, places, businesses, and OpenStreetMap buildings       | [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. The game shows a credit.                                                                        | `tools/build_map.py`          |
| `map/`                          | `buildings.bin.gz`, 325,887 building outlines with measured heights | [Google Open Buildings v3 and 2.5D Temporal](https://sites.research.google/gr/open-buildings/), CC BY 4.0. `tools/fetch_buildings.py` downloads and packs them. | `tools/build_map.py`          |
| `map/`                          | `ground.webp`, the natural colour of the land at 17 m               | [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016, CC BY 4.0                              | `tools/build_map.py`          |
| `elevation/`                    | Terrarium height tiles at zoom 13                                   | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), SRTM public domain data                                                                      | `tools/build_map.py`          |
| `materials/`                    | Ground, wall, and wood textures                                     | [Poly Haven](https://polyhaven.com/license), CC0                                                                                                                | `tools/bake_textures.py`      |
| `photos/`                       | Shop interiors and wall paintings                                   | [Wikimedia Commons](https://commons.wikimedia.org/), CC BY and CC BY-SA, credited under Photographs                                                             | `tools/bake_textures.py`      |
| `skies/`                        | HDR skies                                                           | [Poly Haven](https://polyhaven.com/license), CC0                                                                                                                | `tools/bake_sky.py`           |
| `trees/`                        | Leaf cards and trunks baked from tree scans                         | [Poly Haven](https://polyhaven.com/license), CC0. `tools/fetch_trees.py` downloads the scans.                                                                   | `tools/pack_trees.py`         |
| `audio/`                        | Recorded instruments, engines, and street sounds                    | Freesound, Versilian Studios, and Karoryfer Samples, all CC0. See [audio/CREDITS.md](audio/CREDITS.md).                                                         | `assets-src/audio/build.ts`   |
| `people/bodies/`, `people/tex/` | 28 character models with colour and normal maps                     | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, copyright Microsoft Corporation                                                   | `tools/bake_people_*`         |
| `people/clips/`                 | Walks, idles, talking, and dancing (`m_*`, `f_*`)                   | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, copyright Microsoft Corporation                                                   | `tools/bake_people_clips.mjs` |
| `people/clips/`                 | Combat, jumping, throwing, getting up, driving, swimming (`u_*`)    | [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) 1 and 2, CC0                                              | `tools/bake_people_clips.mjs` |
| `people/clips/`                 | Motion capture of two kicks, a jump, a running jump, getting up, and a stop from a run (`c_*`) | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/), free for all uses, credited under Motion Capture                                          | `tools/clips/hero.mjs`        |
| `people/clips/` | Walks with character: old, stout, hurried, drunk, and more (`w_*`) | [100STYLE](https://zenodo.org/records/8127870) by Ian Mason, Sebastian Starke, and Taku Komura, CC BY 4.0. We fitted the motion to our skeleton and cut single strides. | `tools/clips/street_mocap.mjs` |
| `people/clips/` | Ducking, cowering, limping, sweeping, stirring, sewing, buying, and sitting on the ground (`s_*`, `w_child`, `w_leg`, `w_elder`) | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/), free for research and commercial projects, in the BVH conversion by Bruce Hahne | `tools/clips/street_mocap.mjs` |
| `animals/`                      | Animal models and their textures                                    | Sketchfab authors, all CC BY 4.0, credited under Animals                                                                                                        | `tools/bake_animals.ts`       |

The `.overpassql` files hold the queries that produced the OpenStreetMap extracts. Send them to an Overpass server to refresh the map.

## Audio

`audio/` holds its own scripts beside the samples they read:

- `sources.ts` lists every recording and the part we keep.
- `fetch.ts` downloads and trims the recordings into `samples/`. Run it only after you change `sources.ts`.
- `build.ts` composes the music, renders the effects and engines, and writes `public/audio/` and `src/audio/clips.json`. Name parts to build only those, as in `bun assets-src/audio/build.ts effects engines`.
- `animals.ts` downloads the CC0 animal calls it lists, picks the clearest ones, and writes `public/audio/animals.ogg`.
- `analyse.ts` measures loudness, peaks, and tempo, and draws spectrograms.
- `extra/` holds songs, beds, and single calls from a project that is about to be released under MIT. They need its licence notice, as the voices below do. `build.ts` and `animals.ts` read them: `songs/` by station, `beds/` by bed, and `calls/` by clip.
- `wanted.json` lists the effects to generate with ElevenLabs Sound Effects: prompt, length, loop or not, and number of takes. Record priority 1 first. Save each take as `<id>_<n>.mp3` in `claude-scratchpad/sfx/raw`, then run `python3 assets-src/audio/sfx_packs.py`. `src/audio/fresh.ts` says where the game plays each one.

The effects in `public/audio/sfx` are generated with [ElevenLabs](https://elevenlabs.io/) Sound Effects under its terms, from the prompts in `wanted.json`.

### Voices

`voices/` holds the spoken lines. Most are generated with [ElevenLabs](https://elevenlabs.io/) under its terms, and `voices/casting.json` names each voice.

The voices that speak single lines only, such as the townsman and the hawker, come from a project that is about to be released under the MIT licence. Put its licence notice beside this file when it is out, as MIT requires.

## People

`tools/bake_people_looks.mjs` describes every character. Turbans, sarees, odhnis, and other clothes are made by the bake, not downloaded. Run these after you change a look, with look names to limit the work:

```sh
bun tools/bake_people_clips.mjs
bun tools/bake_people_mesh.mjs veer meera
python3 tools/bake_people_textures.py veer meera
```

- `clips/street.mjs` lists the clips of street life, and `clips/takes.mjs` the seconds we keep of each CMU and 100STYLE recording. `bun tools/clips/street_mocap.mjs folder_with_bvh_files` fits them to the skeleton again. You need the recordings only to change a take.
- `bake_people_mesh.mjs` mixes a body, head, and face, reshapes the face, simulates the cloth, and writes three detail levels.
- `bake_people_hair.mjs` grows moustaches, beards, brows, lashes, and scalp hair as cards on the skin. The mesh script calls it.
- `bake_people_textures.py` paints the atlas and the mask that lets each person wear different colours. The mesh script also runs it with `--hair` to find the hairline.
- `bake_people_folds.py` lays folds over the clothes. The texture script calls it.
- `bake_people_strands.py` draws the hair clumps that every card shares. Run it only after you change them.
- `bake_people_extract.mjs` and `bake_people_import.py` fill `people/` from original Rocketbox FBX and PNG files. You need them only to add an avatar, a clip, or a normal map.

After a change to colours, prints, or paint only, skip the mesh step: `bun tools/bake_people_mesh.mjs --layout` rewrites the layout, then run the texture script.

Cloth comes from these parts of `bake_people_looks.mjs` and `bake_people_textures.py`:

- `print` names a fabric: `bandhani`, `leheriya`, `mothra`, `block`, `buti`, `jaal`, `dabu`, `ajrakh`, `doria`, `zari`, `mirror`, `stripe`, `check`, `plaid`, `khadi`, or `knit`. `colors` lists its ground and motif colours, and `scale` resizes it.
- `stitch`, `placket`, `pocket`, and `hems` paint seams and buttons at places on the body. A `shade` entry darkens cloth and keeps its colour choice.
- `girth` makes a person stout or thin. Pass it as `shapeBody`.
- `drape` names the cut, which decides the folds: `top` is `shirt`, `tee`, `kurta`, `robe`, `knit`, `tight`, or `coat`, and `bottom` is `jeans`, `trousers`, `pyjama`, `churidar`, or `tight`. `DRAPE` holds the cut of each source body. `sharp` from 0 to 1 pinches the valleys, and `more` scales one recipe, such as `{ fall: 1.4 }`.
- The alpha of the atlas stores the fold height of cloth, 9 mm either side of 0.775. Looks with a normal map get their folds there too.
- A gold border is gota patti. Give a tile `border` or `bands` with a `gold` colour.
- `SHAWL`, `MUFFLER`, `APRON`, and `waistband()` are cuts for the `sash` garment: a shawl wrapped with one end thrown back over the left shoulder, a muffler, a bib apron, and a cloth tied at the waist.
- A `sash` starts on the skin along its `path`, then falls. Each path point is a place, a half width as laid, a width direction, and the true width of the cloth. Where the cloth lies narrower than its true width it bunches: `thick` is the height of those folds and `hem` the length over which they open flat at each end. `over` lifts one stretch above the layer under it, `flat` keeps an apron at full width, and `skirted` lets the part below the hips swing clear of the legs. `weights` names the bones that carry it. Leave the upper arms out for cloth on one shoulder, or it swells when the arm rises.
- `PALLU` is the loose end of a saree in the nivi way, over the left shoulder and down the back. `PALLU_FRONT` is the Rajasthani and Gujarati way: over the right shoulder and spread across the front. An `odhni` after either one draws the end over the head, as older women wear it.
- `pleats` on a `skirt` folds knife pleats into the front of a saree.
- `PEOPLE_DUMP=some_folder` makes the mesh bake write the standing pose there, and `tools/preview_people.py` draws it from any side in two seconds without the graphics card.
- `when: 'cold'` or `when: 'rain'` keeps a look out of the crowd at other times. `elder: true` gives the stoop and the slow walk of age.
- `EXTRA` at the end of the file adds a watch, spectacles, anklets, or a build to a look by name.

These fields in `bake_people_looks.mjs` shape a face:

- `sculpt` moves the nose, jaw, cheeks, brow, and lips by millimetres.
- `face` takes the shape of another avatar's face, and `paintFace` takes its skin.
- `strands` picks the haircut, beard, and moustache. `greying` sets the share of pale hairs. `beardGrey` does the same for the beard, and `moustacheGrey` for a moustache that is whiter than the beard under it.

Open `dev/people.html` to check the result. `dev/people.html?view=portrait&look=retainer&hours=13,17.5,21&dist=0.75` frames faces in the game's own light.

### Hero Moves

`tools/clips/hero.mjs` holds the hero's blows, jumps, and throw, and the two ways anyone gets up. The clip bake calls it last, so a name there replaces a clip keyed by hand in `bake_people_clips.mjs`.

- Quaternius clips come in through `bun tools/bake_people_extract.mjs library path/to/library.glb Clip_Name ...`. It reads both libraries.
- CMU captures come in through `bun tools/clips/mocap.mjs path/to/file.bvh name from_seconds to_seconds`. It writes `c_name.bin.gz`, facing +z and standing on the ground.
- Keep `contact` in `src/people/actions.ts` equal to the time a blow lands in its clip.

### Motion Capture

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. CMU allows use in research and commercial projects and asks only that the data itself is not resold.

| Clip     | Capture                 | BVH conversion                                                    |
| -------- | ----------------------- | ----------------------------------------------------------------- |
| `c_kick` | Subject 74, trial 3     | [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), B. Hahne |
| `c_frontkick` | Subject 135, trial 4 | [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), B. Hahne |
| `c_leap` | Subject 127, trial 25   | [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), B. Hahne |
| `c_jump` | Subject 16, trial 3     | [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), B. Hahne |
| `c_front` | Subject 140, trial 1   | [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), B. Hahne |

The street clips (`s_*`, `w_child`, `w_leg`, and `w_elder`) come from the same database and conversion. `tools/clips/takes.mjs` names each capture.

100STYLE: Ian Mason, Sebastian Starke, and Taku Komura, "Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases", 2022.

### Hero Wardrobe

Looks named `veer_*` and `meera_*` are outfits a player can buy. They share the hero's head through `VEER` and `MEERA`.

- `veer_gear` and `meera_gear` hold turbans, glasses, and jewellery. The game draws the chosen pieces over any outfit.
- `CUTS` lists the barber's haircuts and beards. Baking `veer` writes them to `veer_cuts.bin`.
- Give each colour choice an entry in `variants`, and the same number of swatches in `src/game/economy/catalog.ts`.

## Vehicles

`vehicles/models.json` lists the source models with their links, licences, and checksums. The bake downloads each one from the [Objaverse](https://huggingface.co/datasets/allenai/objaverse) copy of Sketchfab into `claude-scratchpad/vehicles/cache`, so the originals stay out of Git. Models that need a Sketchfab login come as reduced copies in `vehicles/packed/`: a `.bin` with meshopt vertices and indices, and a `.webp` picture. `readPacked` in `tools/bake_vehicles_lib.ts` reads them.

```sh
bun tools/bake_vehicles.ts              # bake everything
bun tools/bake_vehicles.ts bus auto     # rebake these and reuse the rest
bun tools/bake_vehicles.ts --list bus   # print a model's loose pieces
bun tools/bake_vehicles.ts --draft bus out.bin   # save the sorted triangles before the slow steps
python3 tools/bake_electric_sound.py    # add the hum of electric rickshaws and scooters
```

- `bake_vehicles_models.ts` says which pieces are wheels, doors, and lamps, and what gets removed or repainted.
- `bake_vehicles_code.ts` builds the electric rickshaw, water tank, tourist boat, trolley, cabins, luggage racks, light bars, garlands, lemon and chillies, and railway coach.
- `bake_vehicles_atlas.py` paints the signs and packs the textures.

Every model below was changed: we removed maker's marks, recoloured the paint, simplified the mesh, and added Indian fittings. The game shows these credits.

| Used For                              | Source Model                                                                                               | Author               | Licence      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------- | ------------ |
| Aravalli Thump 350                    | [Bike - Royal Enfield](https://sketchfab.com/3d-models/c281cd335877408bb541c9f5e3f647d0)                   | adderecreations      | CC BY 4.0    |
| Mewar Dhavak 110                      | [125cc Naked Motorcycle](https://sketchfab.com/3d-models/c8c2a4c00c464c99969b1fc7503b14d2)                 | drydoctoregg         | CC BY 4.0    |
| Pichola Sathi                         | [TVS Jupiter Grande Scooter](https://sketchfab.com/3d-models/ec06d06938f24660bb244712ac82f1ad)             | shyam11              | CC BY 4.0    |
| Vidyut E1                             | [OLA Electric Activa](https://sketchfab.com/3d-models/e1f193f3097344df851db30d07332257)                    | nijjarcreative       | CC BY 4.0    |
| Hathi Chaal 150                       | [Vespa 200 Rally](https://sketchfab.com/3d-models/e3bfc0046bcf4ecea6e1b291311b8280)                        | fakevalerie          | CC BY 4.0    |
| Gangaur Auto                          | [Autorikshaw - Indian Tuk Tuk](https://sketchfab.com/3d-models/5775d012693741008acff9dad410e92d)           | bhagathartworks      | CC BY 4.0    |
| Gauraiya 800                          | [Maruti 800 AC](https://sketchfab.com/3d-models/adcc7ff83891422d9f3dcaf55debc073)                          | BHP3D                | CC BY 4.0    |
| Chidiya LX                            | [2020 Maruti Suzuki Alto 800](https://sketchfab.com/3d-models/dad66ee4a05a4f51bd0b9bf64ba6d4ef)            | BHP3D                | CC BY 4.0    |
| Titli                                 | [Tata Nano](https://sketchfab.com/3d-models/b40695a12723449dbdc5976700c8f1b6)                              | BumpkinCZ            | CC BY 4.0    |
| Fateh LX, Fateh Tour                  | [2022 Maruti Suzuki Swift Dzire](https://sketchfab.com/3d-models/95451c00cb2d48778f67d798167e7237)         | BHP3D                | CC BY 4.0    |
| Morni                                 | [Suzuki Swift](https://sketchfab.com/3d-models/218c3c0c6afd4d0eb343bd50d8868fd0)                           | CasacadeOperations   | CC BY 4.0    |
| Dabba VXi                             | [Maruti suzuki wagon r](https://sketchfab.com/3d-models/e6a63979813c4ee8953a740f05aa3d9e)                  | Gouravsuthar         | CC BY 4.0    |
| Parivar Van                           | [Maruti Suzuki Omni x Outlaw Project](https://sketchfab.com/3d-models/a5d4f141ecec45b3a7e4f3a632e9cdc4)    | subink               | CC BY 4.0    |
| Nagina SX                             | [2020 Hyundai Venue](https://sketchfab.com/3d-models/90472979c9a24f31a432b58c06381085)                     | carzgfx              | CC BY-SA 4.0 |
| Rajdhani Mark 4                       | [Ambassador](https://sketchfab.com/3d-models/eafc990d622c4496af314b1f92105389)                             | Rex172004            | CC BY 4.0    |
| Dungar 4x2, Dungar Police             | [Bolero Maxitruck](https://sketchfab.com/3d-models/e8a1eed782024ab9936238885d48eb9e)                       | shreyanshchaurasia13 | CC BY 4.0    |
| Marudhar 4x4                          | [MAHINDRA THAR 4X4](https://sketchfab.com/3d-models/f045413d71d743c58682881cb7421d64)                      | NEYCER               | CC BY 4.0    |
| Fauji Jeep                            | [Jeep Wrangler (free)](https://sketchfab.com/3d-models/4528c95e2c0c425585fc3a3f49f6bad9)                   | 3DFU_XXX             | CC BY 4.0    |
| Durbar V6                             | [2020 Toyota Fortuner Legender](https://sketchfab.com/3d-models/3d9701bc2610466198f2cea996bd0fdc)          | David_Holiday        | CC BY 4.0    |
| Bichhu S11                            | [Scorpio (high poly)](https://sketchfab.com/3d-models/72d817ff5bb5467a9a4af5b8bcec3049)                    | Gouravsuthar         | CC BY 4.0    |
| Bijli GT                              | [Fictional supercar - V12 Goblin](https://sketchfab.com/3d-models/0a20e49ad5774d778567cb5c3f345786)        | ollitei              | CC BY 4.0    |
| Rajasthan Transport bus               | [Indian Bus](https://sketchfab.com/3d-models/67b7998f0f3341a8a96655f96adc1a77)                             | khatriparth          | CC BY 4.0    |
| Nagar Seva city minibus               | [Etalon A079 bus low poly easy stylised](https://sketchfab.com/3d-models/a1a4bc64ec224ba18208829f36a8d47d) | dzhusione            | CC BY 4.0    |
| Mewar Goods Carrier, Mewar Jal Tanker | [TATA 2515](https://sketchfab.com/3d-models/be4e08a68a0441f8a41619c3abd73a3a)                              | danieljorge435       | CC BY 4.0    |
| Kisan 45                              | [Tractor_231220](https://sketchfab.com/3d-models/f000c34e5d2a4d2399ccf1ebb83f956c)                         | 3DError404           | CC BY 4.0    |
| Khudai 3D                             | [JCB Backhoe Loader 3CX Tractor](https://sketchfab.com/3d-models/5b2d02e1c1c14deba0f9c8d75fff54b6)         | chimeracreations     | CC BY 4.0    |
| Gilehri Load                          | [Mini-Truck](https://sketchfab.com/3d-models/71e499219de548a7a1be74c237b6a2fb)                             | roy.gearloft.in      | CC BY 4.0    |
| Sewa Ambulance                        | [Suzuki Carry Minivan](https://sketchfab.com/3d-models/5c0007c0c6ed4d298b8c80646efa09d2)                   | ProPolyModels        | CC BY 4.0    |
| Jal Bijli                             | [2008 212X Yamaha Wakeboard Boat](https://sketchfab.com/3d-models/df598113531f4c74ac48c6e0a530b6c0)        | boatusfoundation     | CC BY 4.0    |
| Jal Police                            | [Tow Boat](https://sketchfab.com/3d-models/86939cf48b914951aa3c6ed2bc8bb446)                               | boatusfoundation     | CC BY 4.0    |
| Garuda Trainer                        | [Piper Pa 28 "Cadet"](https://sketchfab.com/3d-models/ba310f1e1ba349c7a54ab9db92e48970)                    | helijah              | CC BY 4.0    |
| Baaz 130                              | [Helicopter](https://sketchfab.com/3d-models/5052016c9a3b4f3c82c206974aba3fbf)                             | surveytown           | CC BY 4.0    |
| Mewar Air jet                         | [A320-200 with cockpit (ver VIII)](https://sketchfab.com/3d-models/8006237df31a4b1c8fd5f692194328e9)       | TonyWony             | CC BY 4.0    |
| Diesel locomotive                     | [Train](https://sketchfab.com/3d-models/e3307e04504f4e90a39c326212f5eeba)                                  | MakerGamesStudios    | CC BY 4.0    |

Open `dev/vehicles.html` to check the result.

## Animals

`animals/` holds the source models, taken from the [Objaverse](https://huggingface.co/datasets/allenai/objaverse) copy of Sketchfab. Run both scripts after you change a model. Add animal names to limit the work, as in `cow dog`.

```sh
bun tools/bake_animals.ts
python3 tools/bake_animals_textures.py
```

- `bake_animals_specs.ts` lists the joints, pose, paint, horns, cloth, and tack of each animal.
- `bake_animals.ts` binds every model to one skeleton, stands it up straight, and writes three detail levels.
- `bake_animals_textures.py` packs the textures, paints the elephant, and embroiders the ceremonial cloths.

Every model below was changed: we re-posed and simplified the mesh, recoloured the coat, and added parts such as horns, tails, and tack.

| Used For             | File               | Source Model                                                                            | Author                  | Licence   |
| -------------------- | ------------------ | --------------------------------------------------------------------------------------- | ----------------------- | --------- |
| Street cow           | `zebu.glb`         | [Boi Zebu/ bull Zebu](https://sketchfab.com/3d-models/edcd0d2bd8ba4294b49cb9092c21a30e) | plinioranhel            | CC BY 4.0 |
| Water buffalo        | `cow.glb`          | [Cow](https://sketchfab.com/3d-models/dc8185e4e21747fb8b394e40d3ec125a)                 | hendrikReyneke          | CC BY 4.0 |
| Street dog           | `dog.glb`          | [Lowpoly Dog Walk](https://sketchfab.com/3d-models/66843ae01ed74b50bb1613cc05758037)    | timesen                 | CC BY 4.0 |
| Goat                 | `goat.glb`         | [Goat](https://sketchfab.com/3d-models/2624ac2ce2364930ba2d5f70eb7aa1ea)                | hendrikReyneke          | CC BY 4.0 |
| Langur body          | `lemur.glb`        | [Lemur](https://sketchfab.com/3d-models/08306520d01d4f41aaf5537067e525b0)               | wirtualnemuzeawroclawia | CC BY 4.0 |
| Langur head and fur  | `macaque.glb`      | [Realsitic Monkey](https://sketchfab.com/3d-models/50e4b1da03494429b1265fc095f2c530)    | TdoubleU8               | CC BY 4.0 |
| Camel                | `camel.glb`        | [camel](https://sketchfab.com/3d-models/44ef2ea4b50a49e395e5e3ebbdc99f98)               | omarme37                | CC BY 4.0 |
| Elephant             | `elephant.glb`     | [Elephant](https://sketchfab.com/3d-models/e0755e38063b4de0b152be78c6da99b5)            | sdpm                    | CC BY 4.0 |
| Street pig           | `pig.glb`          | [Pig](https://sketchfab.com/3d-models/041ea96fc6ae4839bf9ce16f8ea4ad68)                 | hendrikReyneke          | CC BY 4.0 |
| Street cat           | `cat.glb`          | [cat Walk](https://sketchfab.com/3d-models/fc6e597a81ce4dc291dcca6a9e6888ba)            | erinaekasyaharani       | CC BY 4.0 |
| Horse and donkey     | `horse.glb`        | [Horse](https://sketchfab.com/3d-models/29a679df4a014b55a9476b520b430895)               | tungpv90                | CC BY 4.0 |
| Peacock              | `peacock.glb`      | [Peacock](https://sketchfab.com/3d-models/77ebfe2aa4084e239bebb760bc848363)             | cesarvonc               | CC BY 4.0 |
| Duck                 | `duck.glb`         | [Duck](https://sketchfab.com/3d-models/278d7637c0da43058ae6bc06b0b99bf2)                | chaitanyak              | CC BY 4.0 |
| Pigeon on the ground | `pigeon.glb`       | [Pigeon 3](https://sketchfab.com/3d-models/4383b3f88d9646c7b2f336266eaad947)            | tomkranis               | CC BY 4.0 |
| Pigeon in flight     | `pigeon_wings.glb` | [Pigeon](https://sketchfab.com/3d-models/8cdbd8890ed84c228191cbe6241b420d)              | hendrikReyneke          | CC BY 4.0 |

Open `dev/animals.html` to check the result.

## Photographs

Each crop was colour-corrected and set into a wall texture. The results stay under the licence of the original.

| File            | Title                                                                                                                        | Author                              | Licence      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------ |
| `205174553.jpg` | [Rural Indian kirana grocery shop counter with jars and sachets, April 2020](https://commons.wikimedia.org/?curid=205174553) | Gautam Kumar Maurya                 | CC BY-SA 4.0 |
| `22927343.jpg`  | [New Market spice shops](https://commons.wikimedia.org/?curid=22927343)                                                      | McKay Savage from London, UK        | CC BY 2.0    |
| `26162802.jpg`  | [India-6546 - Flickr - archer10 (Dennis)](https://commons.wikimedia.org/?curid=26162802)                                     | Dennis G. Jarvis                    | CC BY-SA 2.0 |
| `6373743.jpg`   | [Rajasthan-Jodhpur-Sardar-Market-side-streets-Apr-2004-02](https://commons.wikimedia.org/?curid=6373743)                     | Acred99                             | CC BY-SA 3.0 |
| `64188533.jpg`  | [Display of Bangles - Shimla - Himachal Pradesh - India (26434365032)](https://commons.wikimedia.org/?curid=64188533)        | Adam Jones from Kelowna, BC, Canada | CC BY-SA 2.0 |
| `75315007.jpg`  | [India set-384 (5580856187)](https://commons.wikimedia.org/?curid=75315007)                                                  | Nico Crisafulli from USA            | CC BY 2.0    |
| `87571338.jpg`  | [Old city in udaipur 06](https://commons.wikimedia.org/?curid=87571338)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `87571347.jpg`  | [Old city in udaipur 08](https://commons.wikimedia.org/?curid=87571347)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `87571368.jpg`  | [Old city in udaipur 14](https://commons.wikimedia.org/?curid=87571368)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `137983252.jpg` | [Moti Chowk mjural - Udaipur City Palace](https://commons.wikimedia.org/?curid=137983252)                                    | Prof Ranga Sai                      | CC BY-SA 4.0 |
| `87571352.jpg`  | [Old city in udaipur 11](https://commons.wikimedia.org/?curid=87571352)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `19216511.jpg`  | [SDIM1600-WandmalereiUdaipur](https://commons.wikimedia.org/?curid=19216511)                                                 | ArishG                              | CC BY-SA 3.0 |
| `20553940.jpg`  | [Blue mural embroidery, Udaipur, Rajasthan, India](https://commons.wikimedia.org/?curid=20553940)                            | Yann                                | CC BY-SA 4.0 |
| `20553479.jpg`  | [Mural embroidery, Udaipur, Rajasthan, India](https://commons.wikimedia.org/?curid=20553479)                                 | Yann                                | CC BY-SA 4.0 |
| `87571344.jpg`  | [Old city in udaipur 07](https://commons.wikimedia.org/?curid=87571344)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `87571339.jpg`  | [Old city in udaipur 04](https://commons.wikimedia.org/?curid=87571339)                                                      | Rakzika                             | CC BY-SA 4.0 |
| `38763812.jpg`  | [Mandana art work at shilpgram , udaipur](https://commons.wikimedia.org/?curid=38763812)                                     | Chinmayisk                          | CC BY-SA 4.0 |
| `75315297.jpg`  | [Street scene (5580908691)](https://commons.wikimedia.org/?curid=75315297)                                                   | Nico Crisafulli from USA            | CC BY 2.0    |
| `93914049.jpg`  | [Fresco, Bagore Ki Haveli, Udaipur, 20191207 0651 7068 DxO](https://commons.wikimedia.org/?curid=93914049)                   | Jakub Hałun                         | CC BY-SA 4.0 |
| `93914050.jpg`  | [Fresco, Bagore Ki Haveli, Udaipur, 20191207 0651 7067](https://commons.wikimedia.org/?curid=93914050)                       | Jakub Hałun                         | CC BY-SA 4.0 |
| `94131623.jpg`  | [20191207 City Palace, Udaipur, 1422 7187](https://commons.wikimedia.org/?curid=94131623), cropped to the great wall      | Jakub Hałun                         | CC BY-SA 4.0 |
| `94131623-upper.jpg` | [20191207 City Palace, Udaipur, 1422 7187](https://commons.wikimedia.org/?curid=94131623), cropped to the upper walls | Jakub Hałun | CC BY-SA 4.0 |
| `87780276.jpg` | [20191207 City Palace, Udaipur 1701 7325](https://commons.wikimedia.org/?curid=87780276), cropped to the queens' palace | Jakub Hałun | CC BY-SA 4.0 |
| `93914061.jpg`  | [Fresco, Bagore Ki Haveli, Udaipur, 20191207 0652 7072](https://commons.wikimedia.org/?curid=93914061)                       | Jakub Hałun                         | CC BY-SA 4.0 |

## Fonts

The interface fonts in `public/fonts/` use the SIL Open Font License. Each licence file sits beside its font.
