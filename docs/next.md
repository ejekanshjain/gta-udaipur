# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, animals, radio, or commentary: only their levels were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Drive in rain and at night. Play four and five star chases for several minutes. Ride while the police chase you.
- Play every mission to the end on the final map.
- Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.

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
- `public/audio/voices/index.json` lists the lines that have a recording. The rest show as subtitles.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices and the v4 model may ship in an open-source game.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
