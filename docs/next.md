# What Comes Next

Where work stopped on 25 December 2026, in the order it matters to a player. [playtest.md](playtest.md) holds every case that was tried, and [mechanics.md](mechanics.md) the status of every mechanic.

## Check First

- Listen to the game. Nobody has heard the voices, cries, effects, animals, radio, or commentary: only their length, level, pitch, and timing were measured.
- Play with a real PS5 or Xbox controller. Only simulated ones were used.
- Every mission has been played to its end at normal speed by the test player, most in two or more sittings. Nobody has played one in a single sitting with a real keyboard.
- Fly the other trials and pass the other speed cameras. Two Lakes Tour was flown to silver, one camera was passed, and one stunt jump: Mallatalai Hop.
- Look at the aarti at Gangaur Ghat from close by.
- See a passing rider come close to the camera.
- Hit the other 15 stunt jumps. Their run-ups were cleared of walls and trees, but only Mallatalai Hop was driven afterwards.
- Play these fixes, which nobody has seen in the game yet: a fist fight beside a constable stays at one star, one arrest costs one bail, closing the tab on the Busted card still costs bail, and no handcart blocks the lane to Kaka's auto.
- Drive into the counter of a stall. The keeper shouts at a crash within 5 m, but nobody has filmed a hit on the counter itself.
- Catch the thieves of Borrowed Uniform, deliver marble by lorry, and tow a car. The test driver could start all three and finish none.
- Ride while the police chase you, and stay on an animal that bucks.

## Known Faults

- Hand play of 29 December, Khamma Ghani three times from **New Game** (sheets in `claude-scratchpad/shots/hand3/`). Nobody has finished a mission by hand yet. The furthest point is 40 m into the chase:
  - Vehicles: an auto that touches a shop step spins its driven wheels with smoke and stays at 0 to 5 km/h. From there 0.4 s of steering turns it about 5 degrees, so the next **W** drives into the same step (133 to 138, 147, 155, 159, 168, 170, 171). This ended more of my time than everything else together.
  - Stuck: at Aravalli Travels in the lane from Gangaur Ghat, about (-52, -428), the lane climbs 16 in 100 and a wall leans in from the left. The auto stays at 0 km/h with **W** held, three times in two runs (017, 018, 101 to 112). Reverse frees it.
  - Stuck: the lane into Jagdish Chowk hugs two house corners that stop the auto dead at 20 to 45 km/h (176, 177, 179). The pink house at the Bada Bazaar fork does the same at 49 km/h (191).
  - Vehicles: 0.7 s of **S** moves a stopped auto half a metre. Every way out of a shop front needs 1 to 1.5 s.
  - Vehicles: bumps at 30 to 45 km/h in the auto took the driver from 100 health to about 25 within one drive (047 to 067).
  - Camera: beside a wall or shop front the view goes inside awnings, signs, and walls, or sits on the auto's roof (100, 103, 113, 141, 157 to 159, 162, 166, 168, 186, 188). In 157 and 186 the auto is out of the picture.
  - Camera: from behind and above, an auto with its nose in a shop looks as if it faces up the lane (138, 142). I pressed **W** four times on that belief.
  - Camera: Kaka's close-up in the opening scene is one still shot for about 17 s (010).
  - Crowd: on the left of the lane to Kaka's auto the handcart seller still blocks the way. **W** and **Shift** moved the hero 0 cm for 2.5 s (012). The right side is free (129, 130).
  - World: the same dozen shop names stand in every lane, and Money Exchange with Fresh Fruit Point stands in two squares 200 m apart. Signs do not help you find your way.
  - Crowd: a tourist, a man, and a constable walk up to a stuck auto and stand round it in silence (151).
  - On a busy computer the first key after each pause is lost to a freeze of 1 to 4 s. Not a fault of the game, but it makes hand play in lanes three times as long.
  - Not seen in play yet: the mark on the top edge follows the road 40 m ahead, the red rim at low health leaves the middle of the picture clear, and the mark counts in steps of 5 m below 100 m.
  - Open, mine: the goal line is empty for about 3 s while Meera walks to the auto (184). Control hints are remembered per computer, so a second **New Game** never shows how to walk (093).
- Hand play of 28 December, driving, fights, and police (sheets in `claude-scratchpad/shots/hand2/`):
  - Camera: after you get on a parked scooter or motorbike the view stays side-on, so the first second of **W** drives into the nearest shop (004, 017). Swing behind the vehicle before it moves, or while you mount.
  - Camera: stopped against a shop front in a lane, the view sits inside an awning or a stall and hides the vehicle (004, 005, 006, 009). Out of a truck beside a fence it drops to the ground under the truck (031).
  - Camera: in a fist fight the view ends on the hero's back at 40 percent of the screen with the other man out of the picture (010).
  - Camera: after you get out of a vehicle beside that fence the view drops to the ground and looks up, and it stays there in the open square (031 to 044). On Continue at that spot the fence fills half the screen (045, 046).
  - Not seen in play yet: the hands stay down for one second after a blow at an officer. Before, they went up between every two punches (021).
  - After Continue on a busy computer the title menu showed again for about 3 s between the loading card and play (045).
- For the hero's movement: along shop fronts and at house corners he can still run on the spot when he meets a flat edge head-on while the ground 0.65 m beside him is free. The shapes of goods, benches, posts, and free house corners now end in points, which took this from 494 to 281 of 12,900 test runs. The rest needs a step aside in the movement code: when a step is blocked square on, try 0.3 to 0.6 m to the open side.
- For the hero's movement: low steps between 0.42 and 0.55 m, such as string beds, benches, and shop ledges, stop him. A knee-high thing should be climbed without a jump.
- Drivers in a knot at Delhi Gate still wait up to 24 s, and rarely longer when a cow stands in the lane. `bun tools/traffic.ts` counts them. Buses and lorries never turn round behind a car left across the street. `JAM=1 bun tools/traffic.ts` shows it.
- Vehicles in traffic still touch: 0.12 pairs at a time over five places, down from 0.22.
- Of people who run from danger, about 18 in a round of `bun tools/crowd.ts` still turn right round three times within ten seconds. Calm walkers do so 4 to 6 times in a round, down from 14.
- Getting out of a vehicle with the police after you once showed a pause of 480 to 700 ms, with the main thread idle and another browser on the graphics card. A run on its own showed at most 117 ms, when a group of seven people appeared. Measure it again alone.
- The scrap yard, the garage, and the tow yard say nothing until you stand inside the shed. From the street, no prompt tells you to drive in.
- Boarding the open jeep over its sill was filmed from the side only, not from the game camera.
- Getting into vehicles, praying, pouring tea, squatting, sitting cross-legged, weighing, and hammering on the ground are still keyed by hand. No free recording of them was found. `tools/clips/takes.mjs` lists what is recorded.
- The recordings hold no fingers, so hands in the recorded clips keep one loose pose.
- A man who reads the paper shows no paper in his hand, so the crowd does not use that pose.
- A minibus or bus seen from 30 m shows its doors shut even while someone climbs in.
- The digger's front bucket lifts and throws cars and bikes. Its rear arm still does nothing, and the arms' shapes for collisions stay where they were.
- For the world agent: `src/world/landmarks/clear.ts` now keeps a strip clear at every stunt ramp, read from `JUMPS`.
- For the story agent: Khamma Ghani turns the camera to the auto after Kaka's talk, one line before `m.board`.

- Jagdish Chowk with 78 to 80 people takes 13.5 to 14.2 ms of the graphics card on medium, and the goal is 13. Measured there in paired windows of 18 frames, with one thing switched off at a time:
  - All people together cost 1.3 to 1.5 ms. All vehicles cost 2.6 ms, for 420,000 triangles in one draw. The row of parked two-wheelers and rickshaws within 9 m draws its full models of 15,000 to 20,000 triangles each.
  - Two-wheelers at their middle models past 5.2 m, where they now change at 7.7 m, save 0.5 ms. Nobody has checked yet whether a player can see that change.
  - People by distance: 0.57 ms within 6 m, 0.24 ms from 6 to 12 m, 0.16 ms from 12 to 25 m, and 0.18 ms past 25 m. Every person at the farthest model saves 0.6 ms, and 0.4 ms of that comes from the eleven nearest.
  - Strand hair on four heads costs 0.2 to 0.35 ms. Half the strands save 0.05 ms, and a plain shader 0.05 to 0.1 ms.
  - Skipping the hidden backs of bodies in the shader saves 0.09 ms and removed cloth a player can see on a dozen looks, so it is not in the game. Drawing no backs at all saves 0.35 to 0.5 ms, and would need two draws per person or a true list of what never shows its back.
  - So no single change to people wins 1 ms. Cut the near models of vehicles first.
- The middle models of people now have 2,000 triangles, and the far ones 650, down from 3,400 and 1,400. Measure Jagdish Chowk with 74 people again. Still to do for a fuller square: stop cloth movement past 25 m and draw people past 45 m as flat pictures.
- Clothing still missing: raincoats, rings, helmets for riders, the angarkha cut, standing collars, an open shirt over a vest, and school and sling bags for the crowd. Kurta slits are painted dark wedges, not real openings.
- The branch `clothes5-veil-bag` holds two filmed fixes that are not on main: the odhni lifts a third of the way with a raised arm instead of spreading, and the jhola hangs 6 cm higher so it rests on a seat. Six rebaked people files come with it. `bun tools/bench.mjs --check` failed six times in a row on a shared graphics card, each time in other scenes and by under 1.2 ms or 85,000 triangles, so run it alone before you land the branch.
- Round five started none of these: kurta slits that open, an open shirt over a vest, a true bandhgala, the angarkha, raincoats in rain, crowd bags, rider helmets, and Veer's mojari.
- Hair still missing: curls, balding heads, buns with gajra, and the moustache shapes of Rajasthan. Nobody has filmed the elders' stoop and walk as a strip, or hair in a moving street scene.
- Nobody has set the people next to openly licensed photos of Udaipur's streets. No round has searched for such photos yet.
- New looks since the last round: `pappu`, `widow`, `munna`, `rani`, `ustad` for the story, and `shawl_m`, `shawl_f`, `jacket`, `cook` for the crowd. `when: 'cold'` keeps wool to before 9:30 and after 18:30, and `when: 'rain'` is ready for a raincoat. In rain, about half the walkers within 45 m open a hand-held umbrella, up to 16 at once. `Rainwear` in `src/game/life/rainwear.ts` is the only system that opens and closes them.
- Kaka Bhanwar and the sadhu share one old head that still comes out paler than their skin tone asks for.
- A hair lock under three pixels wide now takes the colour of all the hair it grows among and closes up, so a beard at 2 to 4 m is one mass and not loose wire. A parted Rajput beard lies along the jaw towards the ears. `moustacheGrey` gives a look a moustache whiter than its beard. Kaka was checked at 2, 3, and 4.5 m by day and at night, on the test page, and in his first talk, which stays 6 m away.
- Strand hair and beards show within 5.5 m again. A wrong starting value in the rule that hides hair under a turban had hidden them on everybody. Kaka, the sadhu, and Ustad Rahim have their own beards, Veer a crop with a real edge, and Meera a thicker plait. Still open: curls, balding from the hair bake, a bun with a gajra, new moustache shapes, and mojari for Veer.
- Veer and Meera were played with real keys in their own clothes, and Meera's saree and lehenga and Veer's dhoti too: running, sprinting, aiming, firing, a jeep, a motorbike, and a horse. Shoulder cloths, dupattas, and saree ends now follow the trunk only, so they stay put when arms rise. Still wrong: the back shoe shows behind a saree hem at full stride, the odhni spreads wide when Meera aims, and it rides on the water as one mound when she swims. Seated skirts now wrap the thighs and bend once at the knees, each side following its own leg, and a stopped two-wheeler tips onto the rider's left foot until the throttle opens. The other shop outfits and two sets of gear were played the same way, with swimming and a 7 m fall too. Meera's jhola still sinks into a car seat. Not played: the elders' walk as a strip, and a stopped traffic two-wheeler.
- The shop outfits have folds now, and nothing else new. They need the same care as the defaults: layers, belts, jewellery, and a look in motion.
- Speech mouths are sized for a calm voice, and a loud voice scales them up. Checked on Veer and Meera on the test page only. Watch Kaka in a mission talk.
- White cloth keeps 20 percent of room under white now, and folds darken to 64 percent in the colour of the cloth. Check white kurtas again if the exposure of the game changes.
- Folds are painted for a standing body and do not move. Elbow and knee creases stay the same when the limb bends.
- Fold heights added 5.5 MB to the people pictures, now 39.8 MB. Graphics memory did not change.
- Meera's jhola is the only hip bag. Give `jhola` to townspeople and students next.
- All 42 crowd looks loaded at once hold about 60 MB more pictures than the 33 before. Measure memory after a long walk through every area.
- Nobody has filmed a jump over a wide gap between two roofs.
- The two-minute look at the crowd covered 35 s, and hands were not judged up close.

- Aim with your back flat against a wall: the hero leaves the picture until you let go. Repeat: walk into a house front, turn round, and hold the right mouse button.
- Stand close beside a bus without aiming: the view sits over its roof or behind it, and seats hide the hero. Aiming is fixed. Treating parked buses as walls for the view would fix it, but passing traffic must not pull the view about.
- When a bus or a lorry stands against a wall on its door side, the view passes through its ceiling while the hero gets out.
- One street east of Swaroop Sagar, near -90, -1435, falls 40 m in 100 along 60 m since the lake lies at its true level. Every kind of vehicle climbs it from a standstill now.

- The slide zones have given no medal to the test driver, who cannot drift. On the test track, half-second handbrake flicks at 50 km/h earn 1,800 to 2,400 points, and bronze needs 550 to 700.
- Street traffic on the Sajjangarh hill road is thick with tractors and carts, which makes its slide zone slow.

- Standing up from a crouch, one foot jumps about 30 cm in one frame. The cause is in the standing feet of `src/people/footwork.ts`. Turning round at a run still moves a toe 15 to 20 cm in one frame.
- In a sprint the feet cover 85% of the ground the body does, so they slide a little.
- On a keyboard nothing holds a steady jog: Shift builds into the sprint within 1.2 s, and the hero jogs only when out of breath. A stick jogs on a full push.
- The hero's first step blends in from standing. A recorded start with a weight shift would read better, for a walk and for a run.
- The hero's walk and run were chosen from the Rocketbox clips, the first Quaternius library, and 12 CMU captures. 100STYLE's neutral run and the second Quaternius library were not tried, because the raw downloads are gone.
- `m_run_neutral` and `f_run_neutral` in `assets-src/people/clips` are no longer baked: everyone jogs as CMU subject 35 does. Delete them once nobody misses the old run.
- Someone who cowers instead of fleeing stands upright for the first 1.5 s and looks calm. Seen at the foot of the Jagdish Chowk steps, near x 56, z -360.
- The film helper's slow motion does not hold, because the game sets its time scale every frame. The locomotion strips are 100 to 250 ms apart, not 60 ms.
- A test driver who crashes often shook off four stars in 2 of 8 tries by car and 1 of 4 by motorbike, and five stars in 2 of 8 by car and 0 of 4 by motorbike. Nobody has tried it by hand, and five stars by motorbike may still be too hard.

## Left for the Next Game Feel Round

- Seven Gates: the test driver was last at gate 12 of 28 after 7 minutes, after five resets. Not played to its end.
- Lake circuit: look at the finish gate, which counts only within 9 to 11 m of the middle of the road. Not driven in this round.
- Scooter Samaj Derby: ended after 162 s and four falls. Not played to its end by a clean driver.
- Badi Farm Rally: not driven.
- Side jobs to their end: ambulance, police work, lorry, tow truck, tiffin, boat tour, and a taxi on the new roads.
- A stolen car sold at the scrap yard, the airport highway, and the junction by Fateh Sagar.
- The pass cards of Eyes on the Hotel and Not One Auto.
- Dull stretches: the last five minutes of Borrowed Wheels, and 2.5 quiet minutes in Udaan.
- Taking cover, and riding a bus after the hill and speed breaker changes, were not looked at in strips.

## Hero Moves Still Drawn by Hand

Punches, the hook, both kicks, bat and blade swings, the jump from standing, the fall, the overhand throw, and both get-ups play recorded motion now. A jump follows its flight instead of a clock: the standing jump is CMU 16_03 read by the share of the flight behind it, and a running leap is the run cycle stretched from push-off to the next footfall, with knee, heel, and arms shaped in code. Walking, running, crouching, rolling, landing, swimming, flinching, and the pistol did already. The rest is still posed by hand.

- Start, turn on the spot, and the pivot blend walk cycles in code. The hero's stop plays a recorded one (CMU 16_57) by the distance left, and the same take serves a walk, a jog, and a sprint. No recorded start exists: the free libraries hold none, and CMU walks begin mid-stride. CMU 16_33 is a slow walk to a stop, and CMU 69_16 to 69_19 turn on the spot. One foot still shuffles 7 to 14 cm when the stop fades into the idle stance.
- Guard stance, block, stomp, grab, knee, and takedown. Next after hit reactions and the starts and stops, in that order.
- The stagger that leans a body away from a blow, by direction and strength. Two recorded flinches play under it, for the head and for the chest. The free libraries hold nothing larger: their knock-back is a fall to the ground, which the game does with physics. The CMU captures 22_12, 91_59, and 104_13 are stumbles and could carry the feet next.
- Vault, wall climb, hang, pull-up, ladder, and dive. A recorded 1 m climb was tried and dropped: no plain wall could be found to film it on. The free sources hold no vault with the hands and no real ladder.
- Aiming, recoil, and reloads beyond the pistol, and drawing a weapon. Code places the hands on long guns.
- Idle life after a sprint and in rain. Left standing for 14 s, the hero reads the phone, dusts off, or takes a photo.

Check these, which nobody has seen:

- A drop of more than 2 m still ends in the old deep crouch clip. It was not filmed after the jump changed.
- Jumps while carrying or aiming a weapon, in a crouch, and as Meera. Only Veer was filmed, unarmed.
- Steps on a hill are as long as on the flat. Shorter steps need the feet to follow a quicker beat without sliding.
- Get-ups on a slope and against a wall. The body now stands up 0.85 m behind where a face-down body lay.
- The uppercut does not exist. The free boxing capture has one, but nobody cut it out.

## First Look

An art director scored fifty player views on 25 December: 5.8 of 10 on average. Faults are in order of how many views they spoil. The sheets are in `claude-scratchpad/shots/forty/`.

- Night, 8 views, improved: lamp light now ends above head height and the sky's glow is 40% lower and bluer, so upper storeys go dark and shop fronts, windows, and headlights stand out. Still open: no lamp casts a shadow, and a lane full of shops is evenly lit along its length.
- Rainy night: puddles mirror the whole pool of lamp light as pale blobs, like spilt milk. A trial that kept only the bulb turned them orange and green, so it did not land. Rain streaks do not show against lit walls.
- Soft, empty surfaces close to the camera, 9 views: plaster walls beside the road at Surajpole and in the bazaar, the ground at Delhi Gate, the garage floor, the columns of the station, and a blank beige block on the bazaar roofs look blurred next to sharp people and boards.
- Shade by day, 7 views: shade is navy and near black, with no light thrown back from walls. A view from under a tree is dead in its lower half.
- Asphalt, 6 views: within 10 m the road is coarse, high-contrast pebbles, on main roads and hill roads alike.
- Hurt wash, 3 views: below about a third of health, red covers 40% of the screen. For the fighting agent.
- Jagdish Temple, 3 views: the temple is plain white blocks with yellow rails. The real one is carved grey stone.
- Blank coloured boxes: red and purple cubes in the park of Sukhadia Circle, and a black box with a yellow face on Moti Magri.
- Palace at night: the City Palace is a dim brown mass from Ambrai, with no lit windows and no floodlight.
- Airport: from the apron, grass and tarmac are flat planes of one colour with nothing near you.
- A new game now faces the arches of Gangaur Ghat and the lake. The first marker is 14 m behind you, so check that a new player finds it from the radar.
- Lake colour: from a speedboat 250 m south-west of the palace at 14:30 the lake was blue, not brown-gold. Nobody has looked from closer than that.
- The loading screen went by in under 0.7 s and was not judged.
- Not seen: the pause menu, a talk with choices, a mission cutscene, the inside of the palace, and anything from the air.

## Still to Build

- Heat haze, dogs fighting each other, langurs grooming, and egrets on buffaloes.

## City

- No open photo of Delhi Gate, Surajpole, or Bapu Bazaar exists yet. The gates follow written heritage records, and 172 shop houses there are invented. Compare them when a photo turns up. Lok Kala Mandal and Nehru Park still need a second look.
- Ride the train to Pratap Nagar and walk the Lal Ghat footpaths, to confirm in the game that the houses on the line and on the paths are gone.
- One lane east of the clock tower, near 484, -675, is too narrow for a car at its bend.
- Ten loved local spots stand at their mapped places, but no open photo of them was found. Compare them with real ones: Rajiv Gandhi Garden, Pratap Gaurav Kendra, the Tibetan market, the zoo gate, the rose garden, Ambrai park, the vintage car museum, the gurudwara, RK Circle, and Fatehpura market.
- Street fronts: about 660 houses are written one per line in `src/world/houses.ts`. About 270 photographed fronts found no wall on the map, most along Mochiwada.
- Fetching new Mapillary photos needs an access token, which this project does not have.
- Light, measured against the two City Palace photos in `assets-src/README.md`: the day lake averages 106 of 255 where the photo has 101. At golden hour the water under the palace is close to the photo (119 against 114), but the open water beside it is 20 levels brighter. The great wall, the queens' palace, and the ranges beside it now wear crops of these photos. Their tint was set between two measured trials, the last one by eye.
- Light: the darkest shade on the palace is still about 20 levels of 255 lighter than in the photo. Shade far from the camera has no contact shadow, since that effect ends at 150 m.
- Lake at night: the lamp streaks are drawn from the land cover map, not from real lamps. They stand under every built-up bank, so they do not line up with single lamps or lit windows, and a dark hotel still gets them. The mirror image of lit walls between them is faint.
- Lake on low: by day it is a stronger blue than on medium, with flecks of one flat wall colour where medium mirrors the real skyline. From 300 m up at golden hour the lake looks olive through the haze. In a dust storm the water stays slate grey under an ochre sky.
- Lamps: `bun tools/light_places.ts` puts a lamp beside every mission, shop, home, side job, and stranger that would start in the dark, 74 in all. Run it again after you add a place. `src/world/lights.test.ts` fails when one is dark. Places that a mission only visits on its way are not in the list.
- A white kurta under a lamp on a rainy night: the lamp light on pale cloth is now held back, but no white kurta walked through the test shots, so nobody has seen the result.
- Sunset and sunrise: the last sunlight leaves the walls within 24 seconds of play. It is a steep fade, not a jump.
- Light: rain by day, rain at night, and night were judged by eye. No open photo of Udaipur at those hours was compared.
- Frame check: Fateh Sagar measured 919k, 1059k, and 951k triangles in three runs of the same code, against a budget of 1050k. The count follows how many people and vehicles the scene happens to spawn, so the check can fail by chance there.
- Grass has straw and green patches near the city. The mown grass at the airport is still close to one tone.
- Lake Pichola: the banks from Lal Ghat to Gangaur Ghat, Hanuman Ghat, and Ambrai are built house by house. Still open: only one hotel copies its real front, the east bank south of Lal Ghat keeps 5 to 10 m of ghat in front of its houses, houses on the slope behind the first row keep the older fronts, and old trees between the houses are fewer than in photos. A boat close to the west bank cannot see Sajjangarh over the roofs. Strings of bulbs on the roofs show from the terrace, not from across the water at night.
- City Palace from the lake: both restaurants with white canopies stand south of the hotel range. The second follows a photo taken from far away, so its details are guesses. Sukhadia Circle's surroundings and Saheliyon ki Bari street have no open photo to compare.
- Newer city: about 33,000 invented buildings fill empty plots beside named roads, along unnamed streets, and in a second row. Of the unnamed streets on town ground, 87% have a house within 25 m, up from 80%. `bun tools/frontage.ts --gaps` lists what is left on the main roads. The drive scene of the frame check has 5,000 to 60,000 triangles to spare, so add nothing there before you make something cheaper.
- After you add a place to the game beside a main road, run `bun tools/fill_plots.ts`, so no invented building covers it. `src/world/plots.test.ts` fails when one does.
- 128 printed boards exist. In the newer city, 13 to 19% of them have a twin within 60 m, down from 47 to 72%. In the bazaars it is still 53 to 59%, because their trades share short lists.
- A mission that builds something only while it runs, such as Rocky's yard, must list its ground in `YARDS` in `src/world/landmarks/clear.ts`. Otherwise a wall or a house may stand in its way.
- Lake Palace: the three courts are open on foot. A walk with real keys went from the jetty through all of them. The closed patches in the old check were the insides of solid buildings.
- Six circles have invented, plain centres: Court Chouraha, Fatehpura, Shastri Circle, Udaipole, Reti Stand, and Rithas Circle. Compare them when a photo turns up.
- The passenger terminal at the airport has grass for a floor under its canopy, where Dabok Air Circus starts.
- The railing of the lake road has an opening at -566, -2388, where two stretches of road meet. A galloping horse goes through it to the bank.
- People sometimes stand on top of the low wall of the lake road, with the rail through their legs.
- Door pictures on old houses: five exist. Camel, peacock, parrots, lotus, and wedding greetings need new painted textures in `tools/bake_textures.py`.
- Jag Mandir: hedged courts lie on both sides of Gul Mahal, and grass panels line the north walk. The real restaurant wings are still missing.

## Voices

- `assets-src/voices/lines.json` holds the script and `casting.json` the ElevenLabs voice for each type.
- All 2,799 lines have a recording in `public/audio/voices/`, and 23 kinds of people have a second or third actor. A test fails when a line has none.
- Friends on an outing and the strangers on the street speak since 25 December. Only the boat tour welcome and the shouts of raiders at a business are silent.
- `tools/voices/generate.mjs` records missing lines in the web app. `tools/bake_voices.py` packs them.
- Before a public release, settle the ElevenLabs terms, read on 25 December 2026. Ask their support in writing where they are unclear:
  - Speech: paid plans may use it commercially and outside the service. Nothing says that others may copy or relicense it, which an open repository implies.
  - Sound effects ([Exhibit 4](https://elevenlabs.io/creative-terms)): games are allowed, but not isolated audio files or sound collections. The packs in `public/audio/sfx/` may count as one.
  - Beta models ([addendum](https://elevenlabs.io/bsa)): no commercial use, production, or distribution. Check whether the model used for the voices was a beta.
  - Scripts: the [use policy](https://elevenlabs.io/use-policy) limits automated tools, so record no more lines with `tools/voices/generate.mjs` until this is settled. The official API is the safe way.
- Songs, beds, and calls in `assets-src/audio/extra` need the MIT licence notice of the project they come from. Add it when that project is out.

## Before You Publish

- Choose a licence. The code has none yet. Map data stays under the ODbL, and some assets are CC BY or CC BY-SA.
- The Git history is large. Run `git gc`, and decide whether built assets should use Git LFS. The files of one commit weigh 316 MB, and all refs of the working repository pack to 446 MB.
- Every commit carries the author's private email address. Publishing the history publishes it.
- The working repository holds 536 local `refs/t3/` checkpoint refs with `node_modules` and a server log in them. A plain `git push` leaves them behind. `git push --mirror` would publish them.
- `assets-src/voices/casting.json` names the ElevenLabs library voice behind each character. Some of those names look like real people. Decide whether to publish the file.
- `tools/voices/generate.mjs` drives the ElevenLabs web app through a signed-in browser. Check that its terms allow this, or remove the script.
- The recordings behind `public/audio/voices` and `public/audio/sfx` exist only in `claude-scratchpad/`, so nobody else can rebuild them.
- `tools/bake_textures.py` and `tools/bake_vehicles_atlas.py` read fonts from `/usr/share/fonts/noto` and `/usr/share/fonts/liberation`. Track the fonts or take a path.
- `meshoptimizer` is a `devDependency`, but the game imports it. Move it to `dependencies`. `bun audit` finds no known holes in 149 packages. Three packages have a newer patch: Biome 2.6.12, Vite 8.4.6, and `@vitejs/plugin-react` 6.4.0.

## Browsers

- Only Chromium was tested. Nobody has opened the game in Firefox or Safari.
- All sound is Ogg Opus. Safari before 18.4 cannot decode it, so the game is silent there. The picture still works.
- A lost graphics context ends the session with a reload card. Rebuilding the city in place is the larger fix: tiles, landmarks, people, and render targets all need to be made again.
- A download that stalls without failing still leaves the loading bar up, because no request has a time limit. A failed download shows the reload card.
- Phone messages are not in the save. They are gone after a reload.

## Code to Tidy

The ten that cost a newcomer the most, worst first:

1. `bun run typecheck` skips the tests, the pages in `dev/`, `tools/`, and `assets-src/`. With them it reports 19 errors: `dev/ui.tsx`, `dev/audio.ts`, and `dev/animals.ts` pass shapes the game no longer has, and `src/world/street.test.ts` and `water.test.ts` do too.
2. `Game` in `src/game/game.ts` owns 35 systems, the save, travel, the teleport cheat, the route line, prompts, and engine sound in 1,600 lines. Systems reach each other through it, so almost every file depends on almost every other.
3. Six files pass 2,000 lines or come close: `world/buildings.ts`, `people/person.ts`, `world/tile.ts`, `world/houses.ts`, `game/player.ts`, and `missions/story.ts`.
4. Two classes are called `Contacts`: one keeps bodies apart (`game/contact.ts`), one is the phone book (`missions/contacts.ts`). `Gang` is mission enemies and `Gangs` is street crews. Rename one of each pair.
5. `street.ts` exists in `game/`, `world/`, and `audio/`, `props.ts` in `world/`, `people/`, and `game/life/`, `horns.ts` in `game/` and `game/economy/`, and riding is split over `riding.ts`, `mounts.ts`, `moods.ts`, `missions/mounted.ts`, and `people/mounted.ts`.
6. Small helpers are copied: `wrap` for angles 8 times, `ease` 6, `step` 5, and `clamp` 5. `three` already has `MathUtils` for most of them.
7. The game imports `assets-src/voices/lines.json` and `story.json`, although `assets-src/` is meant to hold build inputs only.
8. The asset scripts are split over Python, Bun TypeScript, and plain `.mjs`, and one bake often needs two of them in a fixed order that only `assets-src/README.md` records. Nothing checks that `public/` matches its inputs.
9. `tools/` scripts call private parts of the game, such as `game.command` in five scripts and `game.measure`, so renaming them breaks the tools without a type error.
10. Hints keep their own storage key beside the save, and the phone messages live only in the interface store. Both bypass the save registry.

## Frame Rate And Input Delay

- Play on the real 75 Hz screen and watch the pacer. It was only tested at a 60 Hz cap and with simulated screens.
- Heavy scenes cost 13 to 14 ms at full drawing size, against an aim of 10 ms. The pacer holds 75 fps by drawing at 60 to 68 percent of the window there.
- Houses farther than 70 m are not drawn depth first, because the triangle budgets leave no room. A reach of 130 m saved another 1 to 2 ms in the bazaars.
- A bus and a jeep that fill the screen cost 2.3 ms at 1920x960. Skipping the dust pattern and the sky reflection on inner panel faces saved nothing measurable, so it was dropped. Drawing one side only still needs a pass over every model for panels that are one sheet thick.
- The passes after the scene cost about 3.2 ms: the last one to the window 1.7, contact shade 0.8, the resolve 0.5, edge smoothing 0.35, glow 0.2. The last pass costs 1 ms more than its lookups explain. Find out why first.
- The budget check still flips between runs. Surajpole draws 530,000 to 557,000 triangles against a budget of 550,000, and Fateh Sagar takes 12.3 to 13.5 ms against 13.2. Fix the crowd and traffic of a run, so that two runs draw the same street.
- The hero's body moves one physics step of 16.7 ms behind the keys. A 120 Hz step would halve that.
- `tools/stutter.mjs` ran only its first beat at 1920x960. Run the drives and the rain.

