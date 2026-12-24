# Playtest

Every case someone played, with what happened. Result is **fixed**, **open**, or **fine**. How shows the method: **game** is real keys in the running game, **fast** is the running game sped up without drawing, and **code** means found and fixed by reading, not yet played again, and **rig** is the real vehicle code on a test track or the real map without the game around it.

## Vehicles

| Played                                                                     | Should happen                                                | Happened                                                           | How  | Result         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ | ---- | -------------- |
| All 21 land vehicles: launch, top speed, brakes, reverse, full-lock circle | Each reaches its listed speed, stops straight, turns tightly | Within 3% of the listed speed, no pull to a side                   | rig  | fine           |
| Old scooter, hands off for 12 s                                            | Runs straight                                                | Drifted 3.3 m to one side                                          | rig  | fixed          |
| Handbrake turn, then full throttle                                         | A slide you can drive out of                                 | The ambulance spun right round                                     | rig  | fixed          |
| Kerbs, eight steps up and down, 7, 11, and 16 degree hills                 | Climbs, or stops without tipping                             | SUVs and saloons stuck on 15 cm steps, and buses grounded on hills | rig  | fixed          |
| Jump at 60 km/h on every kind                                              | Lands on its wheels                                          | Three small two-wheelers threw their rider on landing              | rig  | fixed          |
| Upside down or on its side                                                 | Rolls back over                                              | Up again within 2.2 s                                              | rig  | fine           |
| Wall at 50 km/h                                                            | A dent, not a wreck                                          | The third hit set a car on fire. It now takes about five           | rig  | fixed          |
| Drive into a lake                                                          | Splash, float, sink, swim out                                | The car drove on along the lake bed                                | game | fixed          |
| Vehicle on a street that has not loaded                                    | Stays on the ground                                          | Fell through the world                                             | fast | fixed          |
| Get in from the front corner of a bus, truck, or plane                     | Walks to the door                                            | No way in, though you stood beside it                              | game | fixed          |
| Find a boat, helicopter, plane, or sports car outside missions             | Some wait at ghats, the airport, and hotels                  | There were none                                                    | game | fixed          |
| Leave a helicopter                                                         | The rotor winds down                                         | It spun forever                                                    | fast | fixed          |
| Hold climb in the plane                                                    | Climbs without stalling                                      | Slowed to 47 km/h, close to a stall                                | fast | fixed          |
| Chase camera beside a bus in traffic                                       | Never inside another vehicle                                 | Filled the picture with the inside of the bus                      | game | fixed          |
| Bus and truck driver's door                                                | The hero opens a door and climbs in                          | He gets to the seat, but slides through the closed panel           | game | open, boarding |
| First-person view in a car                                                 | Hands on the wheel, clear road ahead                         | As expected                                                        | game | fine           |

## Traffic

| Played                                                          | Should happen                         | Happened                                                                                       | How  | Result |
| --------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- | ---- | ------ |
| Swerve round something on a north-south street                  | Goes round it                         | Thought it moved to the other side and stayed blocked                                          | rig  | fixed  |
| New vehicles near you                                           | Never in view or on top of each other | Checked one place, then appeared at another                                                    | rig  | fixed  |
| Rush hour at Delhi Gate, Surajpole, Chetak, and the clock tower | Jams form and clear                   | Early versions locked up for a minute. The longest wait is now 13 s in 100 s and 70 s in 400 s | rig  | fixed  |
| Two cows across the lane                                        | Traffic goes round or waits           | Goes round on wide streets, waits at Jagdish Chowk                                             | rig  | fine   |
| Traffic at night                                                | Headlights on                         | Always dark                                                                                    | code | fixed  |
| Hoot behind traffic                                             | It keeps left                         | Nothing                                                                                        | code | fixed  |

## Police

| Played                                             | Should happen                                        | Happened                                                                                                                                | How  | Result                             |
| -------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------- |
| Roadblock at four stars                            | Jeeps and barricades across your road                | Removed before you arrived, because they stood too far away                                                                             | game | fixed                              |
| Helicopter at five stars                           | Finds you and circles                                | Never caught up, and its rotors stood still                                                                                             | fast | fixed                              |
| Shoot the helicopter down                          | Burns, falls, explodes                               | Ten pistol hits do it                                                                                                                   | game | fine                               |
| Hero after swimming out of a car                   | Seen at the surface                                  | Swims with the whole body under water, so only ripples show                                                                             | game | open, animation                    |
| Steal a parked car with nobody near                | No stars                                             | No stars                                                                                                                                | fast | fine                               |
| Steal it with one bystander near                   | They phone, and a star lights after the call         | Star after 7.5 s                                                                                                                        | fast | fine                               |
| Knock the caller down                              | The call is cut off                                  | No stars                                                                                                                                | fast | fine                               |
| Stand still at one, two, and three stars           | Arrested                                             | Arrested after 26, 14, and 23 s, then free to move at the station                                                                       | fast | fine                               |
| Hide at two stars, then again in other clothes     | Clothes shorten the search                           | Lost them after 23 s, and after 10 s in other clothes                                                                                   | fast | fine                               |
| Three stars in a boat                              | Police boats come                                    | Three boats came alongside in 30 s and made the arrest                                                                                  | fast | fine                               |
| Berths after the shoreline changed                 | Boats in deep water beside a bank, cars off the road | Boats on the road at Fateh Sagar and on land at Dudh Talai and Ambrai, one inside a building at Hanuman Ghat, and rare cars in the lane | rig  | fixed, with a test on the real map |
| Traffic at the Sevashram and Pratap Nagar flyovers | Stays on the deck or on the street                   | 2,742 samples, none in between                                                                                                          | rig  | fine                               |
| Rush hour at Delhi Gate, 16 random runs            | Nobody waits for good                                | One in four trapped a vehicle for up to 108 s. The longest wait is now 24 s                                                             | rig  | fixed                              |

## World

"Physics" means the player's own shape and step height, walked over the real collision without drawing.

| Played                                                                                                        | Should happen                           | Happened                                                                                                                 | How     | Result                 |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------- | ---------------------- |
| Walk 90 lanes round Jagdish Chowk                                                                             | None blocked                            | A house stood on two footpaths by Lal Ghat                                                                               | physics | open                   |
| Walk about 1,700 lanes in the old city, Hiran Magri, Sukhadia, Fateh Sagar, the station, Sevashram, and Madri | None blocked                            | Eight footpaths end inside a building or park wall, and one lane is pinched by a house at its bend near 484, -675        | physics | open                   |
| Drive a car-sized shape down 829 roads and lanes                                                              | None blocked                            | The dead-end lane at Bagore ki Haveli ran into its wall                                                                  | physics | fixed                  |
| Hold W and Shift through the ghats, Doodh Talai, the dam, Chetak Circle, and Shilpgram, 12 walks              | Never stuck, steps climb                | Never stuck                                                                                                              | game    | fine                   |
| Look at Gangaur Ghat from the water                                                                           | Clean steps                             | Mud showed through the steps, and a house stood in front of the haveli                                                   | game    | fixed                  |
| Walk the Fateh Sagar dam                                                                                      | Clear paving                            | Haystacks stood on it                                                                                                    | game    | fixed                  |
| Walk through each arch of Gangaur Ghat to the water                                                           | Clear, no step you can't climb          | The north bastion pinched the lane behind the gate                                                                       | physics | fixed                  |
| Walk round the Shilpgram theatre                                                                              | Climb the seats                         | The first seat was too high to step on                                                                                   | physics | fixed                  |
| Walk the Fateh Sagar dam, the Doodh Talai pavilion, and Chetak Circle                                         | Clear, steps climb                      | Clear                                                                                                                    | physics | fine                   |
| Drive over all 23 flyovers from the road before to the road after                                             | Climbs, no gap, no wall across the lane | Twin carriageways had a barrier inside the other's lane                                                                  | physics | fixed                  |
| Drive the lake road under Moti Magri                                                                          | An open road by the water               | It was a 660 m bridge with walls on both sides                                                                           | drawing | fixed                  |
| Look into the pond at Sukhadia Circle                                                                         | Water with boats                        | Paving covered the whole pond                                                                                            | drawing | fixed                  |
| Look at the fountains and bushes of Saheliyon ki Bari up close                                                | Streams of water, whole bushes          | Single jets looked like solid blades. Brown twigs float apart from the leaves of flowering bushes, also at Chetak Circle | game    | jets fixed, twigs open |
| Turn a full circle at Jagdish Chowk, two bazaars, and Fateh Sagar on medium                                   | 60 fps                                  | 58 to 60 fps in most directions, 54 at worst at Jagdish Chowk                                                            | game    | open                   |

## Animals

<<<<<<< HEAD
| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Walk up to a cow, buffalo, horse, camel, and elephant and press F | Walk to the flank, climb on, sit | All five work. The camel and elephant kneel, then rise with you | game | fine |
| Trot, gallop, turn, stop, and get off all five | Each has its own speed, and you end up standing beside it | 27 km/h on a cow to 45 km/h on a horse. Clean stop and exit on all | game | fine |
| Press Space on a horse and camel, then on a cow | Horse and camel leap, a cow doesn't | As it should | game | fine |
| Press F twelve times in a second | You mount once | You mount once | game | fine |
| Press F at full gallop | You tumble off and get hurt | Lost 12 health, back up after the fall | game | fine |
| Climb on a cow that doesn't know you and do nothing | It bucks and throws you | Thrown in a few seconds, lost 6 health | game | fine |
| Mount straight after a fall | You climb on | You stayed on the ground beside a waiting cow | game | fixed |
| Walk away and press H | The last animal you rode comes | It stopped 2 m away | game | fine |
| Your horse is shot dead under you | It collapses and you roll clear | As it should | game | fine |
| A car hits you on a cow | You fly off and get hurt, and the cow stumbles | Lost 44 health, landed clear | game | fine |
| Die on a camel | The camel is let go and the game ends as usual | As it should | game | fine |
| Let a dog chase you | It barks, catches up, and bites a leg | Lost 8 health, and tapping Space kicked it off | game | fine |
| Eight kinds of animal die | Knees buckle, they topple, and rest on the ground | No kind sinks or floats | game | fine |
| Swim on a buffalo, cow, and horse | Head up, body low, legs in the water | As it should | game | fine |
| Walk a horse that doesn't trust you to deep water | It refuses | It walked off the embankment and swam. It now refuses, but nobody has played it again | game | open |
| Take a camel that has a rider and a keeper | The rider gets down and the keeper objects | As it should | game | fine |
| Animals to ride at Fateh Sagar | They wait on the shore | They stood on the lake bed. They now look for dry ground, but nobody has played it again | game | open |
| Feed a dog twice, walk off, then reload | It follows you and is still yours | As it should | game | fine |
| Throw a stone at a chasing dog | It runs away | As it should | game | fine |
| Hit a cow, then kill it, near people | The crowd turns on you | 3 people, then 9, and a witness phones the police | game | fine |
| Ride at night in rain, pause, and resume | Nothing changes | As it should | game | fine |
| Reload, then press H | Your horse walks up | It stuck 16 m away. It now goes round things and stops 1.5 m away | game | fixed |
| Bullock cart, camel cart, herder, camel ride, groom, donkeys | They keep to the road and look right | As they should. Straw was faceted | game | fixed |
| Lean against the bucks to stay on | You stay on | Not played with real keys | game | open |
| Fire a pistol from the saddle | The gun fires | Not played with real input | game | open |
| Ride a horse, cow, and camel into a wall, then turn away | They stop with the head outside, and leave | The head went through the wall. It now stops 25 cm short | game | fixed |
| Hooves at every speed, all five ridden kinds | A planted hoof never slides | Under 5 cm a frame, even at 45 km/h | rig | fine |
=======
| Played                                                            | Should happen                                             | Happened                                                           | How  | Result |
| ----------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ | ---- | ------ |
| Walk up to a cow, buffalo, horse, camel, and elephant and press F | Walk to the flank, climb on, sit                          | All five work. The camel and elephant kneel, then rise with you    | game | fine   |
| Trot, gallop, turn, stop, and get off all five                    | Each has its own speed, and you end up standing beside it | 27 km/h on a cow to 45 km/h on a horse. Clean stop and exit on all | game | fine   |
| Press Space on a horse and camel, then on a cow                   | Horse and camel leap, a cow doesn't                       | As it should                                                       | game | fine   |
| Press F twelve times in a second                                  | You mount once                                            | You mount once                                                     | game | fine   |
| Press F at full gallop                                            | You tumble off and get hurt                               | Lost 12 health, back up after the fall                             | game | fine   |
| Climb on a cow that doesn't know you and do nothing               | It bucks and throws you                                   | Thrown in a few seconds, lost 6 health                             | game | fine   |
| Mount straight after a fall                                       | You climb on                                              | You stayed on the ground beside a waiting cow                      | game | fixed  |
| Walk away and press H                                             | The last animal you rode comes                            | It stopped 2 m away                                                | game | fine   |
| Your horse is shot dead under you                                 | It collapses and you roll clear                           | As it should                                                       | game | fine   |
| A car hits you on a cow                                           | You fly off and get hurt, and the cow stumbles            | Lost 44 health, landed clear                                       | game | fine   |
| Die on a camel                                                    | The camel is let go and the game ends as usual            | As it should                                                       | game | fine   |
| Let a dog chase you                                               | It barks, catches up, and bites a leg                     | Lost 8 health, and tapping Space kicked it off                     | game | fine   |
| Eight kinds of animal die                                         | Knees buckle, they topple, and rest on the ground         | No kind sinks or floats                                            | game | fine   |
| Hooves at every speed, all five ridden kinds                      | A planted hoof never slides                               | Under 5 cm a frame, even at 45 km/h                                | rig  | fine   |
>>>>>>> 087f42b (give no medals for missions and activities you cheat in)

## Interface, Saves, and Sound

| Played                                                                         | Should happen                                           | Happened                                          | How  | Result |
| ------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------- | ---- | ------ |
| Opened every title and pause page by mouse, keys, and controller               | Every page opens, closes, and hands focus back          | Works                                             | game | fine   |
| Read the Controls page at 1280x720 without a mouse                             | The page scrolls with the arrow keys or the D-pad       | The Driving part was out of reach                 | game | fixed  |
| Pressed right in the mission list with a controller                            | Focus moves to Start Mission                            | It jumped to the Settings tab                     | game | fixed  |
| Pressed Escape while the mouse was locked                                      | The game pauses                                         | The browser took the key, and the game ran on     | game | fixed  |
| Hid the browser tab during play                                                | The game pauses and goes quiet                          | Engines and traffic droned on                     | game | fixed  |
| Pressed M, T, and P again on the map, phone, and pause menu                    | The same key closes them                                | Nothing happened                                  | game | fixed  |
| Clicked the title screen for the first time                                    | Menu sounds and the title music start                   | Silence until a game began                        | game | fixed  |
| Started a mission from the pause menu                                          | Sound returns with the game                             | The city stayed mute                              | game | fixed  |
| Started a new game over an old save                                            | Everything starts from zero                             | Stats, waypoint, armour, and messages stayed      | game | fixed  |
| Looked at the portraits in Contacts                                            | Kaka is an old man, and Dr. Lalita is a woman           | Both had the wrong face                           | game | fixed  |
| Called a taxi from the phone                                                   | The price in the app is the price you pay               | Two different prices                              | game | fixed  |
| Read the driving hint with a controller                                        | It names the handbrake button                           | It named the jump button                          | game | fixed  |
| Set Low quality and reloaded                                                   | Fewer vehicles and people from the start                | The count changed only after touching the setting | game | fixed  |
| Saved in a car and a boat, then reloaded                                       | You sit in the same vehicle at the same spot            | You stood on foot, or in the water                | game | fixed  |
| Saved on a roof, then reloaded                                                 | You stand on the same roof                              | You stood in the street or inside the house       | game | fixed  |
| Saved while flying, then reloaded                                              | You stand on the nearest road                           | Works                                             | game | fixed  |
| Saved while swimming, then reloaded                                            | You stand on the nearest shore                          | Works                                             | game | fixed  |
| Closed the tab in the middle of a mission                                      | Money and weapons stay, and you stand at its start      | Nothing was saved                                 | game | fixed  |
| Loaded a save with a position off the map, text for money, and unknown weapons | The game starts with safe values                        | It could stop loading                             | game | fixed  |
| Drove every radio station, off, and back                                       | Each plays, and Off is silent                           | Works                                             | game | fine   |
| Fired explosions, guns, crashes, and a siren at once                           | The sum stays under the limiter                         | Loudest sum reached -0.4 dB before the limiter    | game | fine   |
| Moved all three volume sliders to zero                                         | Each one mutes its part                                 | Works                                             | game | fine   |
| Left the car, then quit to the title                                           | No engine, skid, siren, or radio keeps playing          | Works                                             | game | fine   |
| Failed a mission, then chose Retry From Checkpoint                             | You sit in the mission's vehicle at the last checkpoint | Works                                             | game | fine   |
| Died in a mission, then chose Give Up                                          | Hospital, a bill, full health, normal picture and speed | Works                                             | game | fine   |
| Paused with nine tabs in the header                                            | One line that fits                                      | The clock and place wrapped off the top           | game | fixed  |
| Read subtitles in a film scene                                                 | They sit inside the black bar                           | They lay across its edge                          | game | fixed  |
| Paused and resumed after a notice                                              | The notice stays gone                                   | It came back each time                            | game | fixed  |

## Missions

**Fast** here is a bot that plays with real key and mouse events, about seven times faster than normal, with damage on.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Trouble at Lal Ghat, start to end | A fight that takes some care | All seven men fell in 13 s, with 3% health lost. They are tougher now | fast | fixed |
| Khamma Ghani, first drive to Jagdish Chowk | Meera gets in | Works in 75 to 200 s, depending on traffic. The bot never finished the second drive | fast | open, play it to the end |
| The White Fortuner | You can keep up in traffic | Rocky got away in 50 to 200 s. He now waits longer and forgives more | fast | fixed in code, replay it |
| Midnight on Pichola, boarding | The boat is within reach | Took five minutes to get in. It now lies 1 m from the bank | physics | fixed |
| Midnight on Pichola, the island | You step ashore and reach the ledger | You can walk there from the steps. The theft and the escape are not played yet | physics | open |
| Monsoon Climb | Closed road, checkpoints on the way | Traffic stayed, and a death late in the race sent you to the start | fast | fixed in code, replay it |
| Monsoon Climb, hairpins | A careful rider stays on | The bot fell about every 5 s near checkpoint 3 and died twice | fast | open |
| The Sun of Mewar, curator to the golden sun | A walk through the arches | The way into the courtyard is open. The bot stood still by the gate, so the rest is not played | physics | open |
| Madri Fire and Dabok Dash, first drives | You arrive | The bot drove off the road. Dabok killed it after 96 s | fast | open |
| Drive a mission vehicle into a lake | It starts again on the road, or the mission fails | It came back with a dead engine, or lay on the lake bed for good. Seen in both robbery drives | fast | fixed in code, replay it |
| Borrowed Wheels, the caterer | Take the tempo and drive it away | Works up to the drive home, 350 s in | fast | open, play it to the end |
| The Safe Job, Udaan, and time with friends | They can be finished | The crew boards for The Safe Job. The rest is not played yet | fast | open |
| Radio hosts, news, and adverts | A voice every one to two minutes | Timing passes its tests. Nobody has heard it in the game yet | code | open |
| Night light on faces in film scenes | Faces are easy to read | Not looked at yet | code | open |

## Vehicles, Second Round

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Get in a parked plane at the airport | Walks to the cockpit and sits down | As expected | game | fine |
| Wheelie and stoppie on the Thump | Front or rear wheel lifts, rider stays on | 18 degrees up and 26 degrees down | game | fine |
| Walk to a moored speedboat at the City Palace and drive off | Boards from the bank and reaches speed | Aboard after 5.5 s, 71 km/h | game | fine |
| Hot-wire a parked car, and bail out at 45 km/h | A wait before the engine starts, and a tumble you get up from | Engine after 1.9 s, and back on foot with 76 health | fast | fine |
| Look at the moorings in the world as drawn | Nothing solid at the waterline | Hanuman Ghat stood on stone steps, and Ambrai in grass. Hanuman Ghat moved to a spot measured clear but not pictured, and Ambrai has no boat now | game | fixed |
| Drive a saloon up the Sevashram flyover | Stays on the deck and keeps its speed | 7 m up, within 3 cm of the deck, 50 km/h throughout | game | fine |
| Hit a handcart | It topples and spills fruit, and the vendor reacts | Toppled, and the vendor cowered | game | fine |
| Crash a plane or helicopter | Catches fire after a real crash, survives a firm landing | A helicopter hit the ground at 120 km/h and flew on | rig | fixed |
## City Life and Talk

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Greet the chai seller, haggle, ask | He answers, drops the price, and tells you a place | As it should. The hero hid him, so the view now swings over the shoulder | game | fixed |
| Tease a thug twice | The second time he fights | He only kept insulting you. Now he throws punches after the second tease | game | fixed |
| Draw a pistol and pick Rob with a shopkeeper | He raises his hands, pays, and runs. A witness phones the police | As it should: ₹60 | game | fine |
| Press Q near someone | Moves through the talk menu | Also tried to take cover | game | fixed |
| Street fire, thief, accident, argument, guard, tour, cards, chai, milkman, school walk | Each scene stands on open ground | The ambulance tipped against a house, onlookers stood in walls, and some scenes hid behind parked scooters | game | fixed |
| Wedding procession at night with band, lamps, groom on a horse | Walks down the street in line | As it should: 19 people and one horse | game | fine |
| Rally and Gangaur procession | Walk in line with flags, or idols on heads | The idols were too large | game | fixed |
| Holi colours | Clouds you can see through | Solid blobs | game | fixed |
| Ride a motorbike fast through Delhi Gate | A driver you cut up shouts from his vehicle | As it should, with voice and subtitle | game | fine |
| Frame rate with city life in the chowk and the bazaar, short bench | 60 fps | 60 fps, 322 and 396 draw calls | game | fine |

<<<<<<< HEAD
## Money, Shops, and Heroes

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Walk up to a clothes shop, try colours, buy a kurta and sunglasses, leave | It goes on at once, costs money, and stays on | All of that. Kurta trousers took the colour of the shirt | game | fixed |
| Passers-by and trees in front of a shop camera | You see the hero | A neem and a tall man hid him | game | fixed |
| Buy a safa and a Rajput moustache, then jewellery and bridal mehndi as Meera | Each fits the head and hands | Fits. Her hands were out of the picture | game | fixed |
| Eat poha at 40% health | Health rises bite by bite | 40 to 65 in a few seconds | game | fine |
| Drive into Pappu's garage, repair, pearl paint, lorry art, engine, horn, papers, insurance | Shows on the vehicle, drives faster, and is saved | All of that. The artwork smeared across the bonnet, and daylight showed under the roof. Both changed since, the artwork not looked at again | game | open |
| Rob a food stall at gunpoint | He fills a bag, rings the bell, and the police come | ₹290, but no bell, and the bag landed in your pocket. Now two stars and the bag lands behind you | game | fixed |
| Hold up a tourist and take the wallet | Hands up, then cash | ₹145, and a witness phoned the police | game | fine |
| Switch from Veer to Meera | The camera rises, crosses the city, and drops to her | Works. The first picture on landing faced the wrong way. Changed since, not played again | game | open |
| Meera's sharp eye | Slows time and empties its meter | It ran and drained. Nobody was near enough to be marked | game | open |
| Every new phone app | Opens with your own figures | Works by mouse. Keyboard and controller inside the apps not tried | game | open |
| Buy the haveli room, go in, sleep, go out | A furnished room, a new morning, full health | All of that, but the room had no ceiling. One is added, not looked at again | game | open |
| Yard of the haveli room at Lal Ghat | Clear ground | A street transformer stands in the middle of it | game | open |
| Buy the chai stall, then wait for midnight at the puppet shop | It pays its daily income | ₹880 paid, one day of stock used | game | fine |
| Ignore goondas at a business for 11 hours | They take money and stock | Both gone. The fight itself was not played | game | open |
| Start a stock run | A wholesaler appears on the map | It does. The drive back was not played | game | open |
| Deposit ₹2,000 at a cash machine | It moves to the bank | It does | game | fine |
| Sell a stolen saloon for scrap, and collect a motorcycle from the tow yard | Cash, and the vehicle in front of you | ₹1,480, and the motorcycle | game | fine |
| Save, reload the page, continue | Money, bank, and vehicles come back | The same figures | game | fine |
| Frame rate with stalls, homes, and garages near | 60 fps | Not measured | game | open |

## Picture, Weather, and Frame Rate

None of these rows used real keys. **bench** is `tools/bench.mjs` on medium at 1600x900 with other programs on the graphics card. **shots** is the running game, placed by a call and photographed.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Stood at Jagdish Chowk, Bada Bazaar, Fateh Sagar, Sukhadia Circle, and the airport | 60 fps | 58 to 60 fps | bench | fine |
| Drove 330 m through the city at 90 km/h | 60 fps, no stutter | 59 fps, 16 frames over 25 ms, worst 111 ms as the first streets load | bench | open |
| Three-star chase by car | 60 fps | 60 fps, 3 frames over 25 ms | bench | fine |
| Rainy night in the bazaar | 60 fps | 53 fps | bench | open |
| High quality anywhere | 45 fps | Not measured | bench | open |
| Night at Hathipol and Bada Bazaar | Dark streets, pools of lamp light, dark upper floors | Walls glowed evenly yellow. Now pools on the ground and dark upper floors | shots | fixed |
| Night, after lamp light moved to the graphics card | Lamp pools on every load | One load showed no lamp light and a console error. Corrected, not photographed again | code | fixed |
| Drawing size forced to its smallest | Smooth edges | Stair steps and X-shaped sparkles on lights. Now smooth, and never below 65 percent | shots | fixed |
| Carved arches and columns seen at a slant | Clean edges | Sideways smears. The depth now flattens at a slant | shots | fixed |
| Jagdish Chowk and Fateh Sagar at 5:20 pm | Warm light | Flat and grey. Now warm, with peach clouds | shots | fixed |
| Every weather state set by hand | Seven distinct looks | Mist hides the lake at dawn, dust turns the air ochre, cloud dims the sun | shots | fine |
| Weather left to change by itself for days | States follow each other | Not watched | none | open |
| Lightning in a monsoon night | Lights the street for an instant | The street lit up as by day | shots | fine |
| Looked up at 10 pm | Moon with its phase, stars, drifting cloud | All three | shots | fine |
| Contact shadows | A soft patch under people, animals, and vehicles | Seen under the player. Not checked under vehicles and animals | shots | open |
| Flowering bushes up close | No brown shards | Flat twigs removed, not photographed again | code | fixed |
| Changed quality in the settings during play, or resized the window | New picture, no error | Not played since the shadow and upscaling rewrite | none | open |
| Fateh Sagar promenade at (-540, -2330) | Boats on the water | A speedboat stands on the road | shots | open |
| Zebra crossing at Gangaur Ghat | White stripes | Black stripes with leaf-like specks, and a hard seam between tarmac and pavers | shots | open |
=======
| Played                                                      | Should happen                                                 | Happened                                                                                                                                         | How  | Result |
| ----------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | ------ |
| Trouble at Lal Ghat, start to end                           | A fight that takes some care                                  | All seven men fell in 13 s, with 3% health lost. They are tougher now                                                                            | fast | fixed  |
| Khamma Ghani, first drive to Jagdish Chowk                  | Meera gets in                                                 | Works in 75 to 200 s, depending on traffic                                                                                                       | fast | fine   |
| Get in a parked plane at the airport                        | Walks to the cockpit and sits down                            | As expected                                                                                                                                      | game | fine   |
| Wheelie and stoppie on the Thump                            | Front or rear wheel lifts, rider stays on                     | 18 degrees up and 26 degrees down                                                                                                                | game | fine   |
| Walk to a moored speedboat at the City Palace and drive off | Boards from the bank and reaches speed                        | Aboard after 5.5 s, 71 km/h                                                                                                                      | game | fine   |
| Hot-wire a parked car, and bail out at 45 km/h              | A wait before the engine starts, and a tumble you get up from | Engine after 1.9 s, and back on foot with 76 health                                                                                              | fast | fine   |
| Look at the moorings in the world as drawn                  | Nothing solid at the waterline                                | Hanuman Ghat stood on stone steps, and Ambrai in grass. Hanuman Ghat moved to a spot measured clear but not pictured, and Ambrai has no boat now | game | fixed  |
| Drive a saloon up the Sevashram flyover                     | Stays on the deck and keeps its speed                         | 7 m up, within 3 cm of the deck, 50 km/h throughout                                                                                              | game | fine   |
| Hit a handcart                                              | It topples and spills fruit, and the vendor reacts            | Toppled, and the vendor cowered                                                                                                                  | game | fine   |
| Crash a plane or helicopter                                 | Catches fire after a real crash, survives a firm landing      | A helicopter hit the ground at 120 km/h and flew on                                                                                              | rig  | fixed  |
>>>>>>> 087f42b (give no medals for missions and activities you cheat in)

## Weapons, Fights, and Cheats

| Played                                                              | Should happen                                                       | Happened                                                                                  | How  | Result |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---- | ------ |
| Hold and aim 12 guns, seen from both sides                          | Both hands on the gun, stock at the shoulder                        | Stocks came through the upper arm                                                         | game | fixed  |
| Load 10 guns, frame by frame                                        | The left hand carries each magazine, shell, or rocket               | Magazines hung in the air at the belt, and the hand went into the body                    | game | fixed  |
| Fire the pistol, rifle, pump gun, and .303 at a wall with the mouse | Holes, dust, brass, a climb that settles, one round used            | As expected, but the flash burned the whole wall white                                    | game | fixed  |
| Rocket launcher at a wall 8 m away                                  | It hurts you too                                                    | It killed the hero                                                                        | game | fine   |
| Three punches in a row                                              | Left, right, then a kick                                            | As expected                                                                               | game | fine   |
| Attack as a lathi swings at you                                     | You counter, and they lose the lathi                                | As expected, no harm to you                                                               | game | fine   |
| Hold block as a lathi swings at you                                 | The blow stops on your arms                                         | As expected, no harm to you                                                               | game | fine   |
| Grab someone, knee them, throw them                                 | They stay in your hands, then fly                                   | They stood too far from your hands                                                        | game | fixed  |
| Sneak up behind someone and attack                                  | A silent takedown                                                   | It worked, but the hero stayed crouched under a standing man                              | game | fixed  |
| Kick someone who is down                                            | Damage                                                              | It works, with a standing kick in place of a stamp                                        | game | open   |
| Take cover on a wall, slide to its end, aim, fire, fire blind       | You lean out, shoot, and go back                                    | The camera went into the wall, and an inside corner counted as an end                     | game | fixed  |
| Throw a sutli bomb, a Molotov, and smoke                            | Blast, spreading fire, a pink cloud                                 | As expected. The dotted arc was too faint                                                 | game | fixed  |
| Shoot a hatchback's side window, tyre, and rear                     | Glass falls out, the tyre goes flat, damage                         | As expected                                                                               | game | fine   |
| Rocket at a car                                                     | It flies up, burns, and leaves a scorch                             | As expected                                                                               | game | fine   |
| Weapon wheel, step through a class with E, scroll on foot           | The weapon changes                                                  | As expected                                                                               | game | fine   |
| Shop: walk up, press E, buy a lathi and a pistol, leave with Esc    | Money goes down once, the weapon is in hand                         | As expected                                                                               | game | fine   |
| Dial KHAMMAGHANI on the phone keypad                                | Full health and armour                                              | As expected                                                                               | game | fine   |
| Hide behind a parked car while a gunman fires                       | You crouch, stand to aim, duck back, and fire over the roof         | Cover only started from a metre away. Now it runs you to the car, with no harm taken      | game | fixed  |
| Dodge roll while aiming and moving                                  | A roll in that direction                                            | 4.4 m, back on your feet                                                                  | game | fine   |
| Scoped rifle                                                        | Dark tube, cross hairs, the view comes back after                   | As expected                                                                               | game | fine   |
| Sneak near a constable                                              | Low steps, a blue sight cone on the minimap                         | As expected, and he saw 15 m in place of 26 m                                             | game | fine   |
| Shoot an armed man and walk over his gun                            | He drops it and you get it                                          | As expected                                                                               | game | fine   |
| Shoot from a car, then get out                                      | The gun is in your hand again                                       | Your hands were empty                                                                     | game | fixed  |
| Save, reload the page, continue                                     | Weapons, rounds, parts, and paint return, and active cheats are off | As expected                                                                               | game | fine   |
| Double-click 35 places on the map with the teleport cheat, on foot  | You stand near that place and can walk                              | Most trips ended at the first ghat. Now all 35 end within 70 m, and one map pixel is 30 m | game | fixed  |
| Teleport with a car, camel, speedboat, and helicopter               | It comes along                                                      | A car aimed at the middle of the lake was left behind                                     | game | fixed  |
| Dance and riot with 12 people in view                               | They dance, then fight each other                                   | As expected                                                                               | game | fine   |
| Flying traffic on, then off                                         | Vehicles float 5 to 11 m up, then settle                            | As expected, all back on the road                                                         | game | fine   |
| Frame rate in a busy street, firing, with fires, in a blast         | 60 fps                                                              | 52, 59, 59, and 50 fps, with single frames up to 36 ms in a blast                         | game | open   |
| Type 53 codes one after another                                     | Each works or explains why not                                      | All did. Speedboat refused away from water, waypoint refused without one                  | game | fine   |
| Turn every lasting cheat off again                                  | Nothing stays on                                                    | 0 left on                                                                                 | game | fine   |
