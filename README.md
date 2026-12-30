# GTA Udaipur

An open-world action game set in Udaipur, Rajasthan, that runs in your browser. The whole city is there at full size, built from real map data: 33 km from the Monsoon Palace to the airport at Dabok, with 280,000 buildings, 30,816 street segments, and every lake.

Play as Veer, an auto driver, and Meera, who restores paintings and steals back what others stole first. Drive, ride, sail, fly, fight, and run from the police through ten story missions, or ignore them and go for a ride around Fateh Sagar.

This is a fan project. It is not affiliated with or endorsed by Rockstar Games or Take-Two Interactive. It uses none of their code, art, or characters.

## What You Can Do

- **Explore the real city:** Jagdish Chowk, Gangaur Ghat, City Palace, Lake Palace, Jag Mandir, Fateh Sagar, Sajjangarh, Saheliyon Ki Bari, the old gates, the railway station, and the airport stand where they stand in life.
- **Drive anything:** autos, scooters, Bullets, hatchbacks, jeeps, buses, trucks, boats, a helicopter, and a light plane.
- **Follow the story:** ten missions with chases, races, a stealth heist in Manek Chowk, a boat escape, and a showdown on the runway.
- **Work:** get in an auto or a taxi and press **E** to pick up passengers.
- **Brawl:** lock on, chain punches into a kick, swing a lathi, or shove past the crowd. Some people hit back.
- **Arm yourself:** lathis, a talwar, handguns, rifles, sutli bombs, and Diwali rockets, with cover, stealth, and a shop counter.
- **Ride animals:** cows, buffaloes, camels, horses, and elephants. Dogs chase you, bite, or become your pet.
- **Talk to people:** greet, tease, or calm them in Hindi, Mewari, and English. Drive badly and they scream at you.
- **Spend money:** clothes, turbans, food, races, side jobs, and mini games such as gully cricket and kite fighting.
- **Watch the weather:** lake mist, haze, dust storms, drizzle, and monsoon storms that soak the streets.
- **Get in trouble:** five wanted stars, witnesses, roadblocks, a police helicopter, arrests, and hospital bills.
- **Listen:** five radio stations with original music, hosts, absurd news, and adverts.
- **Cheat:** type a code while you play, or dial it on the phone. **Pause**, then **Cheats** lists the ones you found.
- **Find the views:** twelve photo spots pay out when you photograph them with your phone.

## Controls

| Key                    | On foot            | Driving                    | Flying              |
| ---------------------- | ------------------ | -------------------------- | ------------------- |
| W A S D                | Move               | Accelerate, brake, steer   | Throttle and roll   |
| Mouse                  | Look               | Look                       | Look                |
| Shift                  | Sprint             | Boost                      | Climb               |
| Ctrl                   | Walk               |                            | Descend             |
| Space                  | Jump, climb a wall | Handbrake                  |                     |
| F                      | Get in             | Get out                    | Get out             |
| E                      | Talk, buy, start   | Look for passengers        | Turn right          |
| Left and right mouse   | Attack and aim     | Fire and aim a pistol      |                     |
| R                      | Reload             |                            |                     |
| Tab                    | Weapon wheel       |                            |                     |
| Q                      |                    | Change station             | Turn left           |
| H                      |                    | Horn                       |                     |
| V, C                   | Camera, look back  | Camera, look back          | Camera, look back   |
| X                      | Switch hero        |                            |                     |
| M, T, Esc              | Map, phone, pause  | Map, phone, pause          | Map, phone, pause   |

PS5, PS4, and Xbox controllers work too, with vibration, aim assist, and matching button symbols. Connect one by USB or Bluetooth and press any button. **Controls** in the pause menu lists every button.

## Play Offline

Open **Download Game** on the title screen. It saves the whole game, 156 MB, in your browser, and from then on the game starts and plays without internet. Afterwards the page shows the steps to put it on the desktop in your browser. In Chrome and Edge, **Add to Desktop** does it for you. Your saves stay, and an update downloads only the files that changed.

The site must use HTTPS, or `localhost`, because browsers allow offline pages nowhere else. The button appears only in a build, not on the dev server.

## Run It Locally

You need [Bun](https://bun.sh/) and a recent desktop browser. Chrome and Edge run it best.

```sh
bun install
bun run dev
```

Open the address that Vite prints. Other scripts:

```sh
bun run build      # production build in dist/, to serve from any folder of a site, with the list of files to download
bun run test       # map, navigation, mission, and system tests
bun run typecheck
bun run check      # Biome lint and format
```

The game picks medium graphics. On integrated graphics, try **Settings**, then **Low**. It also lowers its own resolution when the frame rate drops.

## How It Works

- **The map** comes from OpenStreetMap roads and lakes, Google Open Buildings outlines and heights, Sentinel-2 ground colour, and SRTM elevation. A Python script cleans and packs it into one 9 MB file.
- **The city** is meshed in web workers as you move. Near tiles get full detail, tiles further out become painted boxes, and distant hills load as 1 km blocks.
- **The look** uses photographed skies for light, scanned trees, real wall paintings from Bagore ki Haveli, and depth-mapped facades drawn with one shared material.
- **The rest** is TypeScript, three.js, Rapier for physics, and React for the interface.

[AGENTS.md](AGENTS.md) describes the code layout, conventions, and performance budget. Read it before you contribute, whether you are a person or a coding agent.

## Rebuild the Assets

The repository includes every built asset, so you only need this to change them. The scripts need:

- Python 3 with NumPy and Pillow.
- Chromium for headless baking and for `tools/shoot.mjs`, `tools/bench.mjs`, and `tools/stutter.mjs`. They look for `/usr/bin/chromium`. Set `CHROME` to another path.
- ffmpeg for the audio scripts.
- Noto Sans and Noto Sans Devanagari in `/usr/share/fonts/noto`, and Liberation Serif in `/usr/share/fonts/liberation`, for the painted signs.

Run every script from the project root. They keep downloads and working files in `claude-scratchpad/`, which Git ignores.

| To change                        | Run                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| Roads, buildings, lakes, terrain | `python3 -I tools/build_map.py`                                                            |
| Walls, shops, signs, roads       | `python3 -I tools/bake_textures.py`                                                        |
| Skies                            | `python3 -I tools/bake_sky.py`                                                             |
| Trees                            | `tools/fetch_trees.py`, then `bun tools/shoot.mjs tools/bake_trees.mjs`, then `tools/pack_trees.py` |

[assets-src/README.md](assets-src/README.md) lists the inputs, their licences, and the scripts for people, vehicles, animals, and audio.

Two kinds of asset cannot be rebuilt from this repository. The spoken lines in `public/audio/voices` and the effects in `public/audio/sfx` were generated with ElevenLabs, and their recordings are not tracked. To change them, record new takes as [assets-src/voices/README.md](assets-src/voices/README.md) describes.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License.
- Building outlines and heights from [Google Open Buildings](https://sites.research.google/gr/open-buildings/), CC BY 4.0.
- Ground colour from [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX IT Services GmbH, which contains modified Copernicus Sentinel data 2016, CC BY 4.0.
- Elevation from [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), SRTM public domain data.
- Textures, skies, and tree scans from [Poly Haven](https://polyhaven.com/), CC0.
- Base bodies and motion from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT) and the [Quaternius Universal Animation Library](https://quaternius.com/) (CC0).
- Vehicle and animal models by Sketchfab authors, CC BY 4.0 and one CC BY-SA 4.0, each credited in [assets-src/README.md](assets-src/README.md).
- Shop and fresco photographs from Wikimedia Commons, credited in the same file.
- Recorded instruments and street sounds from Freesound, Versilian Studios, and Karoryfer Samples, CC0, listed in [assets-src/audio/CREDITS.md](assets-src/audio/CREDITS.md).
- Voices and some sound effects generated with [ElevenLabs](https://elevenlabs.io/) under its terms.
- Anek and Rozha One typefaces by Ek Type and Indian Type Foundry, and Shrikhand by Jonny Pinhorn, under the SIL Open Font License.

The game shows every credit under **Credits** on the title screen. `bun tools/bake_credits.ts` rebuilds that page from [assets-src/README.md](assets-src/README.md).

The map file `public/world/udaipur.bin` is a derived database under the ODbL. Wall and shop textures built from CC BY-SA photographs stay under CC BY-SA 4.0, and so does the Nagina SX model in `public/vehicles/fleet.bin`.
