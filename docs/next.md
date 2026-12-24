# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, cries, effects, animals, radio, or commentary: only their length, level, pitch, and timing were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Play the 17 missions by hand at normal speed. The test driver finished them all, but it cannot say how they feel.
- Play the three missions in `src/game/missions/encore.ts`: a forgery, a camel race, and a lorry with a gun on top. They stay out of the story until then.
- Play the strangers' stories, and street events by hand. The test player can't walk well enough in crowded lanes.
- Fly the trials, pass a speed camera, and drift through a slide zone. None were played after the last changes. One stunt jump was played: Mallatalai Hop.
- Hit the other 15 stunt jumps. Their run-ups were cleared of walls and trees, but only Mallatalai Hop was driven afterwards.
- Play these fixes, which nobody has seen in the game yet: a fist fight beside a constable stays at one star, one arrest costs one bail, closing the tab on the Busted card still costs bail, and no handcart blocks the lane to Kaka's auto.
- Drive into the counter of a stall. The keeper shouts at a crash within 5 m, but nobody has filmed a hit on the counter itself.
- Still not played by hand: the wedding, the festival, the aarti, the thief and accident scenes, the bus and the sunset boat to their last stop, and the voices of taxi passengers.
- Park at home and find the vehicle there after a reload, and drive a stock run to the end.
- Drive in rain and at night. Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- Nobody has filmed boarding the open jeep over its sill.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.
- Ramming a parked car does not wake its alarm. The knock is forgotten before the alarm looks for it: `Fleet.emit` clears `crashed` before `Traffic.wail` reads it. Found by reading, not played.
- The talk prompt takes several seconds to show when you walk up to someone on the ghat.
- The chase camera goes under shop awnings when you drive close along shop fronts, and through a passing rider in a narrow lane.
- A prompt for a dog and a commentator line show during Kaka's first talk. The first minute should belong to him.
- The opening view at Gangaur Ghat is dull at 7:36 am: grey paving, a brown seam of dirt where it meets the road, and little colour until the bazaar.
- Handcart wheels are thin octagons when you stand beside them.
- For the world agent: `src/world/landmarks/clear.ts` now keeps a strip clear at every stunt ramp, read from `JUMPS`.
- For the story agent: Khamma Ghani turns the camera to the auto after Kaka's talk, one line before `m.board`.

- Jagdish Chowk with 74 people takes 14 ms of the graphics card on medium, and the goal is 13. Cut the points of the middle models of people and the near models of vehicles first.
- The middle models of people now have 2,000 triangles, and the far ones 650, down from 3,400 and 1,400. Measure Jagdish Chowk with 74 people again. Still to do for a fuller square: stop cloth movement past 25 m and draw people past 45 m as flat pictures.
- Clothing still missing: winter shawls, raincoats and umbrellas, anklets, rings, watches, the angarkha and bandhgala cuts, kurta slits that open, standing collars, the ways to drape an odhni and a pallu, school and sling bags for the crowd, helmets for riders, and a stoop for old people.
- Faces and hair are untouched in this round: heads still look European, and hair still reads as a helmet. Story characters have no signature garment yet.
- The new default outfits of Veer and Meera were filmed on the test page only: walking, running, aiming, kicking, swimming, falling, and the six seats. Nobody played them with keys in the game, drove with them, or swam. Meera's jhola sinks into a car seat, and her hand may pass through it when she walks.
- The shop outfits have folds now, and nothing else new. They need the same care as the defaults: layers, belts, jewellery, and a look in motion.
- White kurtas still burn out in the midday sun, so their folds show less than those of coloured cloth. The people material caps bright cloth at 56 percent, and the exposure lifts it back to white.
- Folds are painted for a standing body and do not move. Elbow and knee creases stay the same when the limb bends.
- Fold heights added 5.5 MB to the people pictures, now 39.8 MB. Graphics memory did not change.
- Meera's jhola is the only hip bag. Give `jhola` to townspeople and students next.
- All 42 crowd looks loaded at once hold about 60 MB more pictures than the 33 before. Measure memory after a long walk through every area.
- Nobody has filmed a jump over a wide gap between two roofs.
- The two-minute look at the crowd covered 35 s, and hands were not judged up close.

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
- Sky and water: the sun's glow before sunset is wider and whiter than in photos. The water at dusk is darker than in photos. On low, the lakes mirror no buildings or lamps, so they are nearly black at night.
- Lake Pichola: the banks from Lal Ghat to Gangaur Ghat, Hanuman Ghat, and Ambrai are built house by house. Still open: only one hotel copies its real front, the east bank south of Lal Ghat keeps 5 to 10 m of ghat in front of its houses, houses on the slope behind the first row keep the older fronts, and old trees between the houses are fewer than in photos. A boat close to the west bank cannot see Sajjangarh over the roofs. Strings of bulbs on the roofs show from the terrace, not from across the water at night.
- City Palace from the lake: Fateh Prakash is lower and plainer than in photos, the bare masonry on the big wall has rounder edges than the real patches, and the hotel range has no paired windows. Chetak, Court, and Sukhadia Circle, the Fateh Sagar road, and Saheliyon ki Bari street have not been compared again.
- Door pictures on old houses: five exist. Camel, peacock, parrots, lotus, and wedding greetings need new painted textures in `tools/bake_textures.py`.
- Lake Palace and Jag Mandir have not been brought to the standard of the City Palace's lake face. Use the same weathering (`src/world/landmarks/aging.ts`).
- Open ground round Court Circle, Fatehpura, and Savina is still bare sand behind the roadside plots. Real plots have walls, sheds, and parked lorries.
- Hiran Magri main road, 100 Feet Road, and University Road have not been driven since their plots were filled.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 2,551 lines have a recording in `public/audio/voices/`, and 16 kinds of people have a second or third actor. A test fails when a line has none.
- The shotgun pump and the kick starter still use older sounds, because no generated take was clean. Generate `reload_pump` and `kick_start` again.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices, the v4 model, and generated sound effects may ship in an open-source game.
- Songs, beds, and calls in `assets-src/audio/extra` need the MIT licence notice of the project they come from. Add it when that project is out.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
