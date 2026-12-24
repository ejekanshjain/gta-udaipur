# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, animals, radio, or commentary: only their levels were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Play the 13 missions by hand at normal speed. The test driver finished them all, but it cannot say how they feel.
- Play the four new missions in `src/game/missions/encore.ts`. They stay out of the story until then.
- Play the strangers' stories, street events, a business raid, and a robbery by hand. The test player can't walk well enough in crowded lanes.
- Fly the trials, hit the stunt jumps, speed cameras, and slide zones. None were played after the last changes.
- Try bribes, bail, respraying to lose stars, the abilities of both heroes, home parking, and the wardrobe.
- Drive in rain and at night. Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- The hero steps through the closed door of eight cars: the small hatchback, Ambassador, both jeeps, the off-roader, the big SUV, the sports car, and the ambulance. Their doors are part of the body. The vehicle bake can now cut a door out of a body by a box, but these need a shaped cut.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.
- Kicking someone on the ground uses a standing kick.
- Opening the map costs a few frames of about 50 ms.

## Still to Build

- Heat haze, dogs fighting each other, langurs grooming, and egrets on buffaloes.
- The branch `t3/overhaul-character-animation` holds one `wip:` commit. Dragging a driver out is merged. Its varied poses for fallen people are not: film them before you merge them.

## City

- No open photo of Delhi Gate, Surajpole, or Bapu Bazaar exists yet. Compare them when one turns up. Lok Kala Mandal and Nehru Park still need a second look.
- Ride the train to Pratap Nagar and walk the Lal Ghat footpaths, to confirm in the game that the houses on the line and on the paths are gone.
- One lane east of the clock tower, near 484, -675, is too narrow for a car at its bend.
- Ten more loved local spots are still to build: Rajiv Gandhi Garden, Pratap Gaurav Kendra, the Tibetan market, the Sajjangarh zoo gate, the Gulab Bagh rose garden, Ambrai ghat park, the vintage car museum, the gurudwara, RK Circle, and Fatehpura market.
- Copy street fronts house by house from Mapillary photos, as `assets-src/PLACES.md` describes. Jagdish Chowk has its first 11 houses. Still to do: the four lanes off the chowk, Bada Bazaar to the clock tower, Gangaur Ghat Marg, Lal Ghat, City Palace Road, Hathi Pol, Bapu Bazaar, Delhi Gate, and Surajpole.
- At Jagdish Chowk the copied houses still need their own doors, boards, and roof pavilions, and the temple steps need brass rails.
- Copy the real fronts of the known hotels and restaurants by the lake.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 1,745 lines have a recording in `public/audio/voices/`. A new line shows as a subtitle until you record it.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices and the v4 model may ship in an open-source game.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
