# What Comes Next

Where work stopped on 24 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, cries, effects, animals, radio, or commentary: only their length, level, pitch, and timing were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Play missions 11 to 20 by hand at normal speed, except the three newest. Missions 4, 5, 7, 8, and 9 and the three newest were played to their end, most in two sittings. The finish of Monsoon Climb and the second half of Udaan with its landing were not reached.
- For whoever owns the lights: the slope of Bansi Ghat, where three missions start at night, is nearly black away from the lamps. Ambrai is dark but readable.
- Fly the other trials and pass the other speed cameras. Two Lakes Tour was flown to silver, one camera was passed, and one stunt jump: Mallatalai Hop.
- Look at the aarti at Gangaur Ghat from close by.
- Reach five stars and shake the police off by hand. Three stars were lost by car, by scooter, and on foot, each in under 50 s.
- See a passing rider come close to the camera.
- Hit the other 15 stunt jumps. Their run-ups were cleared of walls and trees, but only Mallatalai Hop was driven afterwards.
- Play these fixes, which nobody has seen in the game yet: a fist fight beside a constable stays at one star, one arrest costs one bail, closing the tab on the Busted card still costs bail, and no handcart blocks the lane to Kaka's auto.
- Drive into the counter of a stall. The keeper shouts at a crash within 5 m, but nobody has filmed a hit on the counter itself.
- Drive in rain and at night. Drive for 10 minutes across the whole map and watch for stuck cars, slowdowns, and growing memory.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- Nobody has filmed boarding the open jeep over its sill.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.
- For the world agent: the opening view at Gangaur Ghat, from -122, -416 towards -112, -406 at 7:36 am, is a slope of plain grey paving. A brown strip of dirt shows where it meets the road. Colour begins only at the bazaar behind you.
- The digger's front bucket lifts and throws cars and bikes. Its rear arm still does nothing, and the arms' shapes for collisions stay where they were.
- For the world agent: the steps of Ambrai Ghat block you on foot along their whole west side. The old lakeside footpath (edge 4891, a deck) runs over the ghat at x -410, and `src/world/tile.ts` still adds its solid shelf 1.7 m above the water from x -418 to -408, although nothing shows there. Press Space to climb it. The forgery lands beside the steps for now, at -414, -222.
- For the world agent: the end of the Rani Road causeway lies under water, near -2010, -2170 on the way to -2050, -2200. The lake there has two levels, 594.92 m and 588.49 m, from one point to the next, and the road falls to 594.9 m. Cars drive in water up to their windows. It is part of the Rani Road Sprint and the Rani Road Bends.
- A horse pushed against the railing of the lake road can end up half through it.
- For the world agent: `src/world/landmarks/clear.ts` now keeps a strip clear at every stunt ramp, read from `JUMPS`.
- For the story agent: Khamma Ghani turns the camera to the auto after Kaka's talk, one line before `m.board`.

- Jagdish Chowk with 74 people takes 14 ms of the graphics card on medium, and the goal is 13. Cut the points of the middle models of people and the near models of vehicles first.
- The middle models of people now have 2,000 triangles, and the far ones 650, down from 3,400 and 1,400. Measure Jagdish Chowk with 74 people again. Still to do for a fuller square: stop cloth movement past 25 m and draw people past 45 m as flat pictures.
- Clothing still missing: raincoats, rings, helmets for riders, the angarkha cut, standing collars, an open shirt over a vest, and school and sling bags for the crowd. Kurta slits are painted dark wedges, not real openings.
- New looks since the last round: `pappu`, `widow`, `munna`, `rani`, `ustad` for the story, and `shawl_m`, `shawl_f`, `jacket`, `cook` for the crowd. `when: 'cold'` keeps wool to before 9:30 and after 18:30, and `when: 'rain'` is ready for a raincoat. In rain, about half the walkers within 45 m open a hand-held umbrella, up to 16 at once. `Rainwear` in `src/game/life/rainwear.ts` is the only system that opens and closes them.
- Kaka Bhanwar and the sadhu share one old head that still comes out paler than their skin tone asks for.
- Hair has a sheen and painted strands now, and skin tones are darker and warmer. Still open: curls, balding from the hair bake, strands that break the outline, new moustache shapes, and better hair, beard, and mojari for Veer and a looser plait for Meera.
- The new default outfits of Veer and Meera were filmed on the test page only: walking, running, aiming, kicking, swimming, falling, and the six seats. Nobody played them with keys in the game, drove with them, or swam. Meera's jhola sinks into a car seat, and her hand may pass through it when she walks.
- The shop outfits have folds now, and nothing else new. They need the same care as the defaults: layers, belts, jewellery, and a look in motion.
- Speech mouths are sized for a calm voice, and a loud voice scales them up. Checked on Veer and Meera on the test page only. Watch Kaka in a mission talk.
- White cloth keeps 20 percent of room under white now, and folds darken to 64 percent in the colour of the cloth. Check white kurtas again if the exposure of the game changes.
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
- Light, measured against the two City Palace photos in `assets-src/README.md`: by day the lake is about twice as bright as in the photo and beige where the photo is navy. At golden hour the gold covers the whole lake, where the photo keeps it inside the palace's mirror image. The golden hour sky is a stronger blue than the photo's grey lilac. Sunlit palace walls are still yellower than the photo, which points at the wall tint, not the light.
- Light: the darkest shade on the palace is still about 20 levels of 255 lighter than in the photo. Shade far from the camera has no contact shadow, since that effect ends at 150 m.
- Light: on low, the lakes carry a faint warm band from the far bank at night, but mirror no single building or lamp. Night streets were checked at the start square, a Chandpole lane, and Ambrai, on medium and low. Outer suburbs and village roads at night were not checked.
- Light: rain by day, rain at night, and night were judged by eye. No open photo of Udaipur at those hours was compared.
- Frame check: Fateh Sagar measured 919k, 1059k, and 951k triangles in three runs of the same code, against a budget of 1050k. The count follows how many people and vehicles the scene happens to spawn, so the check can fail by chance there.
- Grass has straw and green patches near the city. The mown grass at the airport is still close to one tone.
- Lake Pichola: the banks from Lal Ghat to Gangaur Ghat, Hanuman Ghat, and Ambrai are built house by house. Still open: only one hotel copies its real front, the east bank south of Lal Ghat keeps 5 to 10 m of ghat in front of its houses, houses on the slope behind the first row keep the older fronts, and old trees between the houses are fewer than in photos. A boat close to the west bank cannot see Sajjangarh over the roofs. Strings of bulbs on the roofs show from the terrace, not from across the water at night.
- City Palace from the lake: both restaurants with white canopies stand south of the hotel range. The second follows a photo taken from far away, so its details are guesses. Sukhadia Circle's surroundings and Saheliyon ki Bari street have no open photo to compare.
- Newer city: 10,423 invented buildings fill the empty plots beside main and named roads. Of the frontage on built-up ground, 84% has a house within 25 m, up from 48%. `bun tools/frontage.ts --gaps` lists what is left. Streets without a name were not filled, and land behind the first row can still be open.
- After you add a place to the game beside a main road, run `bun tools/fill_plots.ts`, so no invented building covers it. `src/world/plots.test.ts` fails when one does.
- Invented shops share about 90 printed boards, so the same name can show twice on one road. More boards need new layers in `tools/bake_textures.py`.
- A mission that builds something only while it runs, such as Rocky's yard, must list its ground in `YARDS` in `src/world/landmarks/clear.ts`. Otherwise a wall or a house may stand in its way.
- Lake Palace: a check of the ground finds courts of 340 to 550 square metres with no way in on foot, near -398, 86 and -330, 146. Find out whether they need doors.
- Play Eyes on the Hotel by hand. The test player reached all three photo spots, but the guards saw it on its last try, so the ride away was not checked after the new houses.
- Six circles have invented centres: Court Chouraha, Fatehpura, Shastri Circle, Udaipole, Reti Stand, and Rithas Circle. Compare them when a photo turns up.
- Door pictures on old houses: five exist. Camel, peacock, parrots, lotus, and wedding greetings need new painted textures in `tools/bake_textures.py`.
- Jag Mandir: hedged courts lie on both sides of Gul Mahal, and grass panels line the north walk. The real restaurant wings are still missing.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 2,620 lines have a recording in `public/audio/voices/`, and 16 kinds of people have a second or third actor. A test fails when a line has none.
- 69 pieces of the missions Very Small Letters, The Camel Decides, and Horn OK Please wait for recordings. They have words in `story.json` and show in English until then. Then remove them from `waiting` in `src/game/talk/script.test.ts`.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, check in the ElevenLabs terms that library voices, the v4 model, and generated sound effects may ship in an open-source game.
- Songs, beds, and calls in `assets-src/audio/extra` need the MIT licence notice of the project they come from. Add it when that project is out.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS.
