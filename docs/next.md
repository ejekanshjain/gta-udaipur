# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, animals, radio, or commentary: only their levels were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Play the 17 missions by hand at normal speed. The test driver finished them all, but it cannot say how they feel.
- Play the three missions in `src/game/missions/encore.ts`: a forgery, a camel race, and a lorry with a gun on top. They stay out of the story until then.
- Play the strangers' stories, and street events by hand. The test player can't walk well enough in crowded lanes.
- Fly the trials, hit the stunt jumps, speed cameras, and slide zones. None were played after the last changes.
- Park at home and find the vehicle there after a reload, and drive a stock run to the end.
- Drive in rain and at night. Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- The Ambassador, sports car, and ambulance now open a shaped front door. The hatchback, both jeeps, and the big SUV have the same cut, but the vehicle artist replaces their models and cuts the doors again. Nobody has filmed boarding the open off-roader over its sill.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.
- Kicking someone on the ground uses a standing kick.

## Still to Build

- Heat haze, dogs fighting each other, langurs grooming, and egrets on buffaloes.
- The branch `t3/overhaul-character-animation` holds one `wip:` commit. Dragging a driver out is merged. Its varied poses for fallen people are not: film them before you merge them.

## City

- No open photo of Delhi Gate, Surajpole, or Bapu Bazaar exists yet. Compare them when one turns up. Lok Kala Mandal and Nehru Park still need a second look.
- Ride the train to Pratap Nagar and walk the Lal Ghat footpaths, to confirm in the game that the houses on the line and on the paths are gone.
- One lane east of the clock tower, near 484, -675, is too narrow for a car at its bend.
- Ten more loved local spots are still to build: Rajiv Gandhi Garden, Pratap Gaurav Kendra, the Tibetan market, the Sajjangarh zoo gate, the Gulab Bagh rose garden, Ambrai ghat park, the vintage car museum, the gurudwara, RK Circle, and Fatehpura market.
- Street fronts: 465 old-city houses are written one per line in `src/world/houses.ts`. Still to do: check Hathi Pol, Chandpole, and the west bank against photos, then Delhi Gate, Surajpole, and Bapu Bazaar, which have no open photos yet. About 270 photographed fronts found no wall on the map, most along Mochiwada.
- Old-city walls still look cleaner than the real ones. Stains need to be painted into the wall textures, because vertex shading only darkens shadows.
- Fetching new Mapillary photos needs an access token, which this project does not have.
- Copy the real fronts of the known hotels and restaurants by the lake.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 1,745 lines have a recording in `public/audio/voices/`. A new line shows as a subtitle until you record it.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices and the v4 model may ship in an open-source game.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
