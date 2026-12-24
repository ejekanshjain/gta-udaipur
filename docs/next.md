# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, animals, radio, or commentary: only their levels were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Play every mission to the end on the final map. Only Trouble at Lal Ghat was finished after the last changes, and it became harder since.
- Win a race, and finish each side job, mini game, stranger, and business raid once. Most were only started.
- Try bribes, bail, respraying to lose stars, the abilities of both heroes, home parking, and the wardrobe.
- Drive in rain and at night. Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- The hero slides through the closed side of buses and trucks when boarding.
- The train passes through a building beside the line.
- A street transformer stands in the yard of the Lal Ghat home.
- Cars barely lean, their tyres never spin at launch, and damage does not weaken the engine.
- Kicking someone on the ground uses a standing kick. Guns share a few recordings, and fire is silent.
- Drives drop frames when streets, people, and animals first appear.

## Still to Build

- Headlight and indicator keys, loose doors and bonnets, sparking rims, a cinematic camera, and police who pull you out.
- Heat haze, dogs fighting each other, langurs grooming, and egrets on buffaloes.
- The branch `t3/overhaul-character-animation` holds one `wip:` commit: dragging a driver out of a car, and varied poses for fallen people. Film both before you merge it.

## City

- Sajjangarh: the palace hides behind its hill from the approach. Build the gate and the lower terrace.
- Moti Magri: a tree hides the statue. Add the seating and the ruined palace.
- Karni Mata: the hilltop shows a plain block, not the white temple.
- Udaivilas: the lawn is flat, without terraces or pools, and a hut stands in the lake.
- Compare Delhi Gate, Surajpole, Bapu Bazaar, Lok Kala Mandal, Nehru Park, the clock tower shops, and the airport with photos.
- About a dozen footpaths still run into a wall. One road east of the clock tower is too narrow for a car.
- Copy the real fronts of the known hotels and restaurants by the lake.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 1,745 lines have a recording in `public/audio/voices/`. A new line shows as a subtitle until you record it.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices and the v4 model may ship in an open-source game.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
