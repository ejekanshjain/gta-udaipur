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

- Nobody has filmed boarding the open jeep over its sill.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.

- Jagdish Chowk is thin on people for a real morning. Doubling the crowd cost 19 fps in the bazaar, so people need to get cheaper to draw first.
- Nobody has filmed a jump over a wide gap between two roofs.
- The two-minute look at the crowd covered 35 s, and hands were not judged up close.
- The women in `saree_1` and `ghagra_1` show a ragged seam round the neck in close shots, where the face skin meets the body.

## Still to Build

- Heat haze, dogs fighting each other, langurs grooming, and egrets on buffaloes.

## City

- No open photo of Delhi Gate, Surajpole, or Bapu Bazaar exists yet. The gates follow written heritage records, and 172 shop houses there are invented. Compare them when a photo turns up. Lok Kala Mandal and Nehru Park still need a second look.
- Ride the train to Pratap Nagar and walk the Lal Ghat footpaths, to confirm in the game that the houses on the line and on the paths are gone.
- One lane east of the clock tower, near 484, -675, is too narrow for a car at its bend.
- Ten loved local spots stand at their mapped places, but no open photo of them was found. Compare them with real ones: Rajiv Gandhi Garden, Pratap Gaurav Kendra, the Tibetan market, the zoo gate, the rose garden, Ambrai park, the vintage car museum, the gurudwara, RK Circle, and Fatehpura market.
- Street fronts: about 660 houses are written one per line in `src/world/houses.ts`. About 270 photographed fronts found no wall on the map, most along Mochiwada.
- Fetching new Mapillary photos needs an access token, which this project does not have.
- Chetak Circle, Court Circle, and the new city have shop rows, garages, tea stalls, and yards on their open plots. No open street photo shows these roads, so the fronts are invented.
- Lake Pichola: only one hotel copies its real front. Old trees between the lakeside houses are fewer than in photos, and a boat close to the west bank cannot see Sajjangarh over the roofs. Strings of bulbs on the roofs show from the terrace, not from across the water at night. The sky and lake are paler and greyer than in winter photos.
- Open ground round Court Circle, Fatehpura, and Savina is still bare sand behind the roadside plots. Real plots have walls, sheds, and parked lorries.
- Hiran Magri main road, 100 Feet Road, and University Road have not been driven since their plots were filled.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 1,745 lines have a recording in `public/audio/voices/`. A new line shows as a subtitle until you record it.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices and the v4 model may ship in an open-source game.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
