# AGENTS.md

GTA Udaipur is an open-world browser game set in a 1:1 map of Udaipur, Rajasthan. It uses TypeScript, three.js (WebGL2), Rapier physics, React for the interface, Vite, and Bun.

The bar is a polished, realistic game. Everything must look, move, and sound like Udaipur, not a generic Indian or Western city.

## Commands

```sh
bun install
bun run dev         # dev server
bun run typecheck
bun run test
bun run check       # Biome lint and format. Run it on files you touch.
bun run build
bun tools/shoot.mjs my_script.mjs   # headless screenshots on the real GPU
W=900 H=720 bun tools/shoot.mjs tools/film.mjs   # films the hero from the side in true slow motion, one row per move
bun tools/traffic.ts                # counts traffic that drives into itself, without a browser
bun tools/crowd.ts                  # counts people who walk through things, march on the spot, or shake, without a browser
bun tools/view.mjs --label name     # walks and drives the worst lanes with real keys and counts when the camera hides the hero, sits in something, or jumps
```

Look at your work. After any visual change, take screenshots with `tools/shoot.mjs` and view them. Fix what looks wrong before you call it done.

Load `tools/watch.js` into the page while you play. It lists what jumps, sinks, pops in, or stands inside something.

Judge motion in strips, not single shots. Slow the game down, take a frame every 60 ms, and lay the frames side by side. A test that says a punch connected does not show that it looks right.

## Layout

| Path            | Contents                                                                 |
| --------------- | ------------------------------------------------------------------------ |
| `assets-src/`   | Tracked inputs for the build scripts, with licences in its README        |
| `tools/`        | Scripts that turn `assets-src/` into `public/`                           |
| `public/`       | Files the browser loads: map, textures, characters                       |
| `dev/`          | Standalone test pages for one subsystem each, such as `dev/people.html`  |
| `src/world/`    | Map data, ground heights, tile and landmark meshing (runs in a worker)   |
| `src/render/`   | Renderer, materials, sky, water, trees, post-processing                  |
| `src/people/`   | Character models, clothing, animation, ragdolls                          |
| `src/vehicles/` | Vehicle models, driving physics, damage, boats, and aircraft             |
| `src/audio/`    | Sound effects, engines, ambience, and radio, all synthesised             |
| `src/game/`     | Player, camera, input, traffic, crowds, police, weapons, missions, saves |
| `src/ui/`       | React HUD, maps, menus, phone                                            |

`claude-scratchpad/` is ignored by Git. Use it for throwaway files only. Anything needed to rebuild the game belongs in `assets-src/` or `tools/`.

## World Conventions

- Units are metres. x is east, y is up, z is south. The origin is City Palace. The map spans about x -8448 to 25088 and z -11520 to 9472.
- y is height above sea level. The old city sits near 600 m, so never assume the ground is at y = 0.
- `World` (`src/world/data.ts`) holds the road graph, buildings, lakes, and land cover. `Ground.at(x, z)` is the only source of ground height. Meshes, physics, and characters must all use it.
- Building outlines are wound so that the outward normal of edge a to b is (dz, -dx).
- Traffic keeps left. A one-way edge runs from node A to node B.
- An object's forward axis is +z at rotation 0. Heading h means forward = (sin h, 0, cos h).
- Everything static in the city draws with one material. `MeshBuilder` vertices carry a texture layer from `src/world/layers.ts` and an sRGB tint. Add layers in `tools/bake_textures.py`, never by hand.
- Dynamic meshes that should react to street lamps and haze must pass their material through `patch()` in `src/render/shared.ts`.
- Only the ground, houses, and walls stop the camera. `Solid` in `src/world/tile.ts` sorts every collision shape by size: a small one stops bodies but not the camera. Whatever a tile or a landmark draws clear of the large shapes is marked soft, and the picture opens it up within 0.8 m of the lens and on the line to the hero. Give a new street prop `open: 'thing'` in `patch()` for the same.

## Performance Budget

The reference machine has Intel UHD 730 graphics and a 1920x1080 screen at 75 Hz. The target on medium is a steady 75 fps in a 1920x960 window, which leaves 13.3 ms a frame. The aim for every scene is 10 ms of graphics card time at full drawing size.

`bun tools/bench.mjs` measures at 1920x960 with no refresh cap and at full drawing size. A capped run hides the true cost, because the graphics card slows its clock whenever it has time to spare.

Measured on medium with the graphics card to itself:

| Scene | Graphics card ms | Uncapped fps |
| --- | --- | --- |
| Jagdish Chowk with 85 to 92 people | 12.9 to 13.7 | 70 to 73 |
| Rainy night in the bazaar | 13.8 to 14.2 | 62 to 63 |
| Fateh Sagar | 12.5 to 13 | 71 to 73 |
| Bada Bazaar, city drive at 90 km/h | 10.5 to 11.5 | 80 to 93 |
| Delhi Gate, Surajpole, on the lake | 9.8 to 10.6 | 89 to 101 |

In play the pacer in `src/render/pace.ts` holds the rhythm. It measures the screen's refresh rate, allows 78 percent of a refresh for the graphics card, and draws at 60 to 76 percent of the window to stay inside that. A screen too fast for the card gets a picture on every second refresh. At a 60 Hz cap every budget scene holds 60 fps with no frame over 20 ms, and a mouse move reaches the picture in 30 to 32 ms.

- Run `bun tools/bench.mjs --check` alone on the graphics card before you land anything visible. It takes under two minutes and fails when a scene goes over its budget of triangles, draw calls, or graphics card time. It names what draws the most there. A scene over its budget runs up to three times and the best run counts, because the crowd differs between runs. Make your change cheaper, and leave the budgets alone.
- Run `bun tools/bench.mjs --label name` before and after any change to drawing or streaming. `--table before after` compares two runs, and each long frame names the system that caused it.
- Run `bun tools/stutter.mjs --label name` after you add anything that appears during play. It plays with real keys and names the functions behind every frame over 22 ms.
- The title menu loads 1.5 MB and nothing of the city. The rest starts with **New Game** or **Continue** in `src/main.tsx`, so keep `three`, `Game`, and assets out of what the menu imports. On the dev server, scripts under automation get `window.game` without the menu.
- A new material needs a line in `src/game/warm.ts`, or its shader freezes the picture for 100 ms or more when it first shows.
- After you change a shader or add a material, run `bun tools/shoot.mjs tools/bake_shaders.mjs` with the dev server up. The graphics card starts on that list while the city downloads, which saves a first visit 1 to 3 s. An old list only costs time.
- Load pictures with `loadTexture` in `src/render/textures.ts`. `THREE.TextureLoader` decodes them on the main thread.
- Houses within 70 m write their depth before the picture is drawn, up to 90,000 triangles, so what they hide is never shaded. Anything that moves a city vertex must do the same in `cityDepthMaterial`.
- Card times from a capped run mislead. The pacer divides them by the card's clock speed, which it reads from the time of the last pass.
- Shadows come from simpler shapes than the picture: a vehicle's coarser levels, and a stand-in for each person on `LAYER.shade`.
- `src/render/occlusion.ts` leaves out landmarks and distant tiles that houses cover completely. Anything new that is large, static, and far away should go through its `watch()`.
- People cost by the points of their models, not by their pixels or draws. `src/people/skinning.ts` reads only the bones that move a point, so give each point as few bones as it needs.
- Static meshes go through `solid()` in `src/render/shadows.ts`. Their sun shadows are cached, and only people, animals, and vehicles are drawn into the shadow map every frame.

- Keep a frame under 400 draw calls and 1.5 million triangles, shadows included.
- Never allocate in per-frame code. Reuse vectors and matrices.
- Merge and instance. One character is one or two draw calls. Traffic of one kind is instanced.
- Anything over 8 ms belongs in a worker or gets spread across frames.

## Content Rules

- Story characters, shops, and companies are fictional. Use real place names, never real people or brands.
- Temples, mosques, and shrines are peaceful places. No missions put combat inside them.
- Third-party assets must be CC0, MIT, or CC BY / CC BY-SA with credit in `assets-src/README.md`. Then run `bun tools/bake_credits.ts` to update the Credits page.

## Code Style

- No semicolons, single quotes, no trailing commas, 2-space indent, no parentheses around a lone arrow parameter.
- Describe what classes and functions do above their definitions. Comment only tricky lines inside them.
- Keep it small. No unused options, wrappers, or speculative abstractions.
- Tests cover logic that can break silently, such as the road graph, missions, and saves. Skip smoke tests.
- UI and error text: active voice, short sentences, sentence case for body and Title Case for headings and buttons. No em dashes.
- Commit subjects are lowercase imperative sentences. Stage only your own paths, because several agents may share this checkout.
