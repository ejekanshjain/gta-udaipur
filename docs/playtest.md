# Playtest

Every case someone played, with what happened. Result is **fixed**, **open**, or **fine**. How shows the method: **game** is real keys in the running game, **fast** is the running game sped up without drawing, and **code** means found and fixed by reading, not yet played again, and **rig** is the real vehicle code on a test track or the real map without the game around it.

## Vehicles

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| All 21 land vehicles: launch, top speed, brakes, reverse, full-lock circle | Each reaches its listed speed, stops straight, turns tightly | Within 3% of the listed speed, no pull to a side | rig | fine |
| Old scooter, hands off for 12 s | Runs straight | Drifted 3.3 m to one side | rig | fixed |
| Handbrake turn, then full throttle | A slide you can drive out of | The ambulance spun right round | rig | fixed |
| Kerbs, eight steps up and down, 7, 11, and 16 degree hills | Climbs, or stops without tipping | SUVs and saloons stuck on 15 cm steps, and buses grounded on hills | rig | fixed |
| Jump at 60 km/h on every kind | Lands on its wheels | Three small two-wheelers threw their rider on landing | rig | fixed |
| Upside down or on its side | Rolls back over | Up again within 2.2 s | rig | fine |
| Wall at 50 km/h | A dent, not a wreck | The third hit set a car on fire. It now takes about five | rig | fixed |
| Drive into a lake | Splash, float, sink, swim out | The car drove on along the lake bed | game | fixed |
| Vehicle on a street that has not loaded | Stays on the ground | Fell through the world | fast | fixed |
| Get in from the front corner of a bus, truck, or plane | Walks to the door | No way in, though you stood beside it | game | fixed |
| Find a boat, helicopter, plane, or sports car outside missions | Some wait at ghats, the airport, and hotels | There were none | game | fixed |
| Leave a helicopter | The rotor winds down | It spun forever | fast | fixed |
| Hold climb in the plane | Climbs without stalling | Slowed to 47 km/h, close to a stall | fast | fixed |
| Chase camera beside a bus in traffic | Never inside another vehicle | Filled the picture with the inside of the bus | game | fixed |
| Bus and truck driver's door | The hero opens a door and climbs in | He gets to the seat, but slides through the closed panel | game | open, boarding |
| First-person view in a car | Hands on the wheel, clear road ahead | As expected | game | fine |
| Get into 16 setups with the enter key, hold forward at once, brake, get out | Quick, never stuck, and the door shuts while you roll | Car 0.78s in and 0.78s out (was 1.2s and 1.0s), two-wheelers 0.58s (was 0.92s), rickshaws, jeep, and tractor 0.66s (was 0.84s), truck and minibus 1.26s (was 1.7s). All rolled within 0.5s, and every door was shut 0.8s later | game | fine |
| Climb into a boat from the water beside a ghat, and out again | Legs go over the side | The leg went through the hull. It now swings over the top, in 0.66s | game | fixed |
| Pull the driver out of a car, a motorbike, and a rickshaw | A struggle | The driver clings to the wheel, is hauled back once, then comes out bent double and falls. 1.68s for a car, 0.92s for a bike, 1.56s for a rickshaw | game | fine |
| Traffic brakes from 25 km/h to a stop | The nose dips and swings back | The first try dipped 5 degrees, which was too much. It now stays near 3 | game | fixed |
| Press the throttle once from rest in a small car, sports car, rickshaw, Bullet, scooter, and bus | Moves at once | 5 km/h came after 0.12 to 0.33 s. Now 0.07 to 0.20 s, with top speeds unchanged | rig | fixed |
| Hold the brake from 60 km/h, and hold it on until you roll back | Bites at once, then reverses | A small car stopped in 14.5 m and now in 12.4 m. From 30 km/h forward to rolling back took 1.1 s and now 0.9 s. A Bullet took 1.4 s and now 0.95 s | rig | fixed |
| Hand brake and full steering at 50 km/h | The tail steps out | 0.42 s for a small car and 1.25 s for a bus. Now 0.32 and 0.73 s. No land vehicle tips or spins past half a turn at 30, 60, or 100 km/h | rig | fixed |
| A driver who sees 0.2 s late and taps unevenly follows a winding lane, 24 drives each | A motorbike holds its line like a car | At 30 km/h the Bullet strayed 1.7 m at worst in a usual drive, and now 1.2 m. The small car went from 0.9 to 0.7 m | rig | fixed |
| Steer a speedboat with single presses | Turns within a quarter of a second | Half of the turn came after 0.53 s and now 0.22 s. It straightens in 0.45 s, which was 1.2 s | rig | fixed |
| Raise and lower a gun | The view closes in within 0.15 s | 90% of the zoom took 0.30 s in and 0.47 s out. Now 0.13 s each way | rig | fixed |
| Aim beside a bus from 80 places and directions, and in the game from four | The view stays by the hero's shoulder | It jumped over the roof in 15 of 80, and now rises in 1. In the game it never rose | rig, game | fixed |
| Watch rivals in a scooter race and a car race for 42 s, and traffic at Jagdish Chowk | They drive as before | 10 rivals drove 395 to 705 m with no fall and no dent, and all 15 vehicles kept moving | game | fine |
| Press F at a small car, a Bullet, and a rickshaw, and E beside a passer-by | Starts at once | The hero starts within 30 ms, and the talk within 40 ms | game | fine |
| Press W, D, Space, and S once each in a small car and a Bullet, filmed from the game camera | Each press shows within a few frames | Turns and slides show sooner. The view hid the launch, so the car now pulls 0.25 m ahead of it in 0.3 s, which was 0.1 m | game | fixed |
| Ride a horse with W, D, and S | Answers the reins at once | Half of the turn after 0.17 s, now 0.13 s. Trot at 12 km/h after 0.57 s, now 0.47 s | game | fixed |

## Animation

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Ten walks side by side, filmed every 80 ms | Each reads as a different person, and the feet hold | Old, stout, hurried, drunk, and limping read at a glance. The foot that carries slips 1 to 7 cm a step, and 9 cm in the walk everyone had before | game and rig | fine |
| Stand still in Jagdish Chowk for a minute, old game against new | People do different things | Before, 3 in 10 people stood and listened in silence, and nearly all others shared three walks. Now fewer than 1 in 10 only listen, and 20 walks, 6 trades, and people at rest share the street | game | fixed |
| A shot's scare among ten people | They react one after the other | All started at once before. Now they flinch, run, crouch, or shake, up to 0.9s apart | game | fixed |
| Someone crouches in fear and shouts | Stays bent with the arms over the head | The shout straightened the back | game | fixed |
| Friends on the ground laugh | They stay seated | One stood up to laugh | game | fixed |
| A mechanic works for a minute | Stays on his knee | He got up and knelt again every 5s, as the recording does | game | fixed |
| Sweep with the short broom | Its end brushes the ground | It pointed at the sky, because the recorded broom is long | game | fixed |
| Knock someone down | They lie hurt and get up in stages | They lay still as a stone. Now they rock and draw a knee up | game | fixed |
| Run past someone and touch their shoulder | They stagger and look back | Staggers aside and turns | game | fine |
| A child by the hand, and two friends abreast | Hands meet, and friends take turns to talk | As planned over 5s of walking | game | fine |
| Start, stop, and turn at a jog and a sprint | Leans into it and takes steps to pull up | Stopped dead and turned like a tank | game | fixed |
| Get in and out of a hatchback, a Bullet, a scooter, and an auto | Opens the door by the handle, steps in, swings a leg over | Slid through closed doors and rose through the roof | game | fixed |
| Steer left and right, then reverse | Hands turn the wheel, head looks back | Hands stayed still | game | fixed |
| Jump at a chest-high thin wall from a standstill | Goes over with a hand on top | Climbed up and stood on it | game | fixed |
| Jump at the same wall from 2 m away at a jog | Vaults it | Jumps, then climbs onto the top in mid-air | game | open |
| Aim and press jump while moving sideways | Rolls that way | No roll existed | game | fixed |
| Run off a 3 m drop | Rolls out of the landing | Landed stiff | game | fixed |
| Sprint and jump at a 2.6 m wall | Catches the edge and pulls up | Catches and climbs | game | fine |
| Sweep, pour chai, fry, weigh, hammer, sew, selfie, squat, sit, pray, carry a pot, a basket, a tray, walk with a stick | Each has its prop in the hand | Props sat at wrong angles and the pot covered the face | page | fixed |
| Swim, tread water, and dive with the crouch key | Head and shoulders above water, under only on demand | Whole body under water. The crawl now lies on the surface and Ctrl dives 2.3 m | game | fixed |
| Hold the dive key, let go, and come up | Goes down head first, surfaces, and keeps swimming | Dives 2.6 m, comes up in 1.5 s, and settles without popping out | game | fixed |
| Knock someone down | Bodies lie in different poses | Everyone lay flat as a plank. Now ten poses, and people stay down for 2.4 to 4.6 s | game | fixed |
| Jog and sprint with a rifle or a shotgun | Gun low in both hands, swaying with each step, tight to the chest in a sprint | The upper body was one frozen block | game | fixed |
| Jab, cross, and hook at a bystander, at a fifth of the speed | Recorded punches with a wind-up and a recovery that land on the head | As expected from the side. Seen from behind the hero, the blows read smaller than the drawn ones did | film | fine |
| Three bat swings in a row | Three different recorded swings | A cut from each side, then a blow from overhead that floors them. All three lunge deeper than a street fight needs | film | fine |
| Kick a bystander | A recorded kick with force | The first recording landed at shin height with the arms hanging. A recorded karate front kick replaced it: knee up, foot into the belly, guard held | film | fixed |
| Jump from a standstill and at a sprint | Push off, tuck, and reach | As expected. The running jump holds its last pose until the feet land | film | fine |
| Knock the hero onto the back and onto the face, then wait | A recorded get-up for each side | Sits up and stands, or pushes up through all fours. Flat ground only | film | fine |
| Knock a man in a kurta onto his back and a woman in a saree onto her face | They get up the same recorded way | As expected. The saree tents over the hips for the first 0.3 s | film | fine |
| Press W, S, A, jump, and punch at normal speed | First movement within 80 ms | 5 to 17 ms, the same before and after the recorded moves went in | game | fine |
| Punch a bystander twice and watch them, not the hero | They rock back from the blow and come back to how they stood | They snapped to the same hunched guard after every blow. Now the recorded flinch plays under the lean, only fighters raise their fists, and a blow to the chest no longer turns the face aside | film | fixed |
| Throw a sutli bomb | A recorded overhand throw that lets go as the arm comes over | Winds up, lets go overhead, and bows after it. The legs stay still | film | fine |
| Stand with a rifle | Low ready close to the body, elbows bent | Gun pointed at the ground far ahead with straight arms | game | fixed |
| Jump with a rifle | Gun stays in both hands | It pointed at the sky | game | fixed |
| Crouch with a rifle | Gun in front of the chest | It dropped to the ground beside the knee | game | fixed |
| Run with the launcher | Carried low in both hands | It pointed at the sky with both arms frozen | game | fixed |
| Run with a stick or a sword | The arm swings, tip low and ahead | The arm was locked to the hip | game | fixed |
| Sprint with a pistol | Muzzle stays down | It pointed up on every backswing | game | fixed |
| Turn 90 degrees at a jog and at a sprint | A curve over a few steps with a lean | Snapped round in one frame with a lunge | game | fixed |
| Turn right round at a jog and at a sprint | Brake, pivot, run back | Spun on the spot in about 0.15 s. Now brakes, turns over 0.25 s, and runs back in 0.5 s | game | fixed |
| Aim a rifle, shotgun, or submachine gun | Cheek down on the stock, eye behind the sights | The head stayed upright above the gun | game | fixed |
| Swap rifle, pistol, and stick while jogging and standing | The new weapon comes off the back or hip while the legs keep going | The draw takes 0.3 s and the legs keep running. The old weapon jumps to its holster in one frame | game | open |
| Crouch and aim a rifle, then walk | Kneels, stock at the shoulder, shuffles | The pose is right, but the camera shows only the head at the bottom left corner | game | fixed |
| Aim, push forwards, and jump with a rifle | Dives into a roll and comes up kneeling with the gun | As expected | game | fine |
| Run off a 3.2 m drop with a rifle | Rolls out of the landing and keeps the gun | As expected. The fall itself is a stiff standing pose | game | open |
| Take cover behind a car with a rifle, slide along it, aim, and let go | Crouches with the back to the car, rises to aim over the roof, drops again | As expected | game | fine |
| Get into and out of a lorry from the driver's side and from the other side | Opens the door, climbs by a step, sits, shuts the door | Stepped through the closed cab. Now the door swings open, the hero climbs in 1.7 s and down in 1.4 s | game | fixed |
| Get into and out of a minibus from both sides | Same, by the driver's door | Same fault and fix. From the far side the hero walks round the front | game | fixed |
| Get onto and off a bus from both sides | Door folds open, up the steps, across to the seat | Stepped through the right side, which has no door. Now uses the front left door, about 3.3 s | game | fixed |
| Get onto a tractor from both sides | Climbs on ahead of the rear wheel | Stepped through the rear wheel | game | fixed |
| Press F beside a car, a lorry, and a bus with a driver inside | The hero pulls the driver out, who falls and flees | The driver vanished and stood beside the car. Now dragged out and thrown down in 0.75 s | game | fixed |
| Get into the small hatchback, Ambassador, jeeps, off-roader, SUV, sports car, ambulance | A door opens | The hero steps through the closed door | game | open |
| Aim and walk forwards, back, left, and right with rifle, shotgun, launcher, and pistol | Legs walk while the upper body holds its aim | As expected. Aim comes up and drops within 0.15 s | game | fine |
| Stand in front of a car at 30, 45, and 70 km/h | Swept aside, bowled over, thrown over the roof | 45 threw nearly as high as 70. Hips now rise 0, 0.1, and 1.4 m, and you walk again 1.1, 1.4, and 1.9 s after the hit | game | fixed |
| Ride into a parked lorry at 45 and 70 km/h | Over the handlebars, tumble, get up | The old throw lost the speed of the ride. Now it keeps it, and you walk again after 1.1 s | game | fixed |
| Get up after a fall | The hero stays in the picture | The camera rose before he did, so he sank out of view | game | fixed |
| Get out of 13 kinds of vehicle: at rest, rolling, on the side, on the roof, between two lorries, with F tapped five times, and the moment you sit down | On foot at once, never inside anything | 1.1 s from a car, 0.8 s from a bike, 1.5 s from a cab, 2 s from a bus. A press could get lost when the browser drew two frames at one time or missed a key release | game | fixed |
| Walk against a ladder, climb, step over the parapet, and climb down again | Hands on the rungs, over the wall, backwards over the edge | As expected. About one low house in eight has a ladder on a wall away from the street | game | fine |
| Swim to a moored boat and press F | Pulls up over the side and takes the helm | As expected, in 1.4 s | game | fine |
| Swim at the bank in eight places along the east side of Pichola | Walks or climbs out | Out in 4 to 9 s at six. One had a ledge too low to grab and too high to step on. Now the hero lifts himself over it. The palace wall is too high to climb, as it should be | game | fixed |
| Jump from a roof over its parapet to the next roof | Lands and runs on | Clears a 0.5 m gap onto a roof 0.7 m higher. No wide gap was cleared: the one tried ended against a taller house, a 5 m drop, and 12 points of harm | game | open, try wide gaps |
| Steal a saloon at 7 m/s, a big SUV from the far side, an auto, a Bullet, and a scooter from both sides, all in traffic | The vehicle stops, the driver comes out on the street, and wants it back | As expected. Riders are pushed off the far side. Owners get up after 2.4 to 4.6 s and bang on the vehicle | game | fixed |
| Run along the bazaar and Jagdish Chowk for 35 s | People near you, none alike, none in walls | The street was almost empty, because people appeared up to 84 m away and only out of view. Now 9 stand within 25 m, one pair looked alike, and nobody overlapped or walked into a wall | game | fixed |
| Listen to the opening talks of three missions | Lips follow the voice | Lips moved at random. Now they follow the loudness and brightness of the recording, listeners nod, and speakers glance away | game | fixed |
| Jump from standing and at a walk, filmed from the side every 60 ms | Pushes off, keeps moving in the air, reaches for the ground, gives in the knees | The old jump squatted in mid-air for half a second and stood upright one frame after it landed. Now the arms swing up with the push, the knees fold once at the top, the feet reach down, and the hips give 12 cm within 0.12 s and rise again. At a sprint they give 8 cm | game and rig | fixed |
| Jump at a sprint up and down the street where a new game starts | A leap that lands in step and runs on | Legs stayed stiff, and downhill the hop turned into the flailing fall. Now the knee in front drives up, the leg behind stretches, folds, and swings through, and the runner lands on the front foot and runs on. The fall only starts past 7 m/s downwards. In the first half of a long leap the legs still change slowly | game and rig | fixed, look again |
| Press jump 150 ms before landing, and 120 ms after running off a ledge | Both jumps happen | As expected, and no second jump in the air | test | fine |
| Sprint and jog on the flat, up, and down a 15% street | A sprinter leans 8 to 15 degrees and a jogger 3 to 8, head up | The sprint leaned 17 degrees with the head 33 degrees forward and the hips 4 cm low, and up to 11 more while it sped up. Now 12 on the flat, 14 uphill, 10 downhill, and 17 at most while speeding up. The head sits at 16, and a jog leans 7.5 | game and rig | fixed |
| Walk up and down a 15% street | A few degrees of lean, no lunge | The hips sank to the lower foot, so every step uphill was a deep knee bend. Now they ride 2.6 cm higher, and the walk leans 4.6 degrees uphill and 0.8 downhill. Steps are as long as on the flat | game and rig | fixed |

## Traffic

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Swerve round something on a north-south street | Goes round it | Thought it moved to the other side and stayed blocked | rig | fixed |
| New vehicles near you | Never in view or on top of each other | Checked one place, then appeared at another | rig | fixed |
| Rush hour at Delhi Gate, Surajpole, Chetak, and the clock tower | Jams form and clear | Early versions locked up for a minute. The longest wait is now 13 s in 100 s and 70 s in 400 s | rig | fixed |
| Two cows across the lane | Traffic goes round or waits | Goes round on wide streets, waits at Jagdish Chowk | rig | fine |
| Traffic at night | Headlights on | Always dark | code | fixed |
| Hoot behind traffic | It keeps left | Nothing | code | fixed |
| Stand still in the lane at Jagdish Chowk and Delhi Gate in dense traffic, 38 s each | Traffic brakes or goes round you | A bike that passed within arm's reach counted as running you over: 3 hits, up to 36 health. Now none, and 6 to 8 vehicles still pass | game | fixed |
| Cross the road back and forth, and shuffle about as in a fight, 36 s each at both places | Same | 12 hits in 144 s. Drivers judged your place along the bend of their lane and did not see you step out. They now brake for whatever is in front of the bumper and for where your next steps lead: no hits | game | fixed |

## Police

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Roadblock at four stars | Jeeps and barricades across your road | Removed before you arrived, because they stood too far away | game | fixed |
| Helicopter at five stars | Finds you and circles | Never caught up, and its rotors stood still | fast | fixed |
| Shoot the helicopter down | Burns, falls, explodes | Ten pistol hits do it | game | fine |
| Hero after swimming out of a car | Seen at the surface | Swims with the whole body under water, so only ripples show | game | open, animation |
| Steal a parked car with nobody near | No stars | No stars | fast | fine |
| Steal it with one bystander near | They phone, and a star lights after the call | Star after 7.5 s | fast | fine |
| Knock the caller down | The call is cut off | No stars | fast | fine |
| Stand still at one, two, and three stars | Arrested | Arrested after 26, 14, and 23 s, then free to move at the station | fast | fine |
| Hide at two stars, then again in other clothes | Clothes shorten the search | Lost them after 23 s, and after 10 s in other clothes | fast | fine |
| Three stars in a boat | Police boats come | Three boats came alongside in 30 s and made the arrest | fast | fine |
| Berths after the shoreline changed | Boats in deep water beside a bank, cars off the road | Boats on the road at Fateh Sagar and on land at Dudh Talai and Ambrai, one inside a building at Hanuman Ghat, and rare cars in the lane | rig | fixed, with a test on the real map |
| Traffic at the Sevashram and Pratap Nagar flyovers | Stays on the deck or on the street | 2,742 samples, none in between | rig | fine |
| Get in a saloon and an Aravalli Thump by the ghats with F, weave for 12 s, brake, and get out | In, drive, and out, with no error | In after 1.6 s each. The saloon reached 75 km/h and hit walls. A hard hit threw the hero off the Thump, and he got up | fast | fine |
| Four stars on foot by Gangaur Ghat until you die, then continue | Officers close in, you wake at the hospital with a bill | Died to police, woke at the hospital with full health, no stars, and ₹250 paid | fast | fine |
| Reload the page after that and walk | You stand near where you saved and can move | As it should | game | fine |
| Rush hour at Delhi Gate, 16 random runs | Nobody waits for good | One in four trapped a vehicle for up to 108 s. The longest wait is now 24 s | rig | fixed |

## World

"Physics" means the player's own shape and step height, walked over the real collision without drawing.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Walk 90 lanes round Jagdish Chowk | None blocked | A house stood on two footpaths by Lal Ghat | physics | open |
| Walk about 1,700 lanes in the old city, Hiran Magri, Sukhadia, Fateh Sagar, the station, Sevashram, and Madri | None blocked | Eight footpaths end inside a building or park wall, and one lane is pinched by a house at its bend near 484, -675 | physics | open |
| Drive a car-sized shape down 829 roads and lanes | None blocked | The dead-end lane at Bagore ki Haveli ran into its wall | physics | fixed |
| Hold W and Shift through the ghats, Doodh Talai, the dam, Chetak Circle, and Shilpgram, 12 walks | Never stuck, steps climb | Never stuck | game | fine |
| Look at Gangaur Ghat from the water | Clean steps | Mud showed through the steps, and a house stood in front of the haveli | game | fixed |
| Walk the Fateh Sagar dam | Clear paving | Haystacks stood on it | game | fixed |
| Walk through each arch of Gangaur Ghat to the water | Clear, no step you can't climb | The north bastion pinched the lane behind the gate | physics | fixed |
| Walk round the Shilpgram theatre | Climb the seats | The first seat was too high to step on | physics | fixed |
| Walk the Fateh Sagar dam, the Doodh Talai pavilion, and Chetak Circle | Clear, steps climb | Clear | physics | fine |
| Drive over all 23 flyovers from the road before to the road after | Climbs, no gap, no wall across the lane | Twin carriageways had a barrier inside the other's lane | physics | fixed |
| Drive the lake road under Moti Magri | An open road by the water | It was a 660 m bridge with walls on both sides | drawing | fixed |
| Look into the pond at Sukhadia Circle | Water with boats | Paving covered the whole pond | drawing | fixed |
| Look at the fountains and bushes of Saheliyon ki Bari up close | Streams of water, whole bushes | Single jets looked like solid blades. Brown twigs float apart from the leaves of flowering bushes, also at Chetak Circle | game | jets fixed, twigs open |
| Turn a full circle at Jagdish Chowk, two bazaars, and Fateh Sagar on medium | 60 fps | 58 to 60 fps in most directions, 54 at worst at Jagdish Chowk | game | open |
| Run from the road's end up the Sajjangarh ramp, through the gate arch, and across the terrace | Climbs, never stuck | Reached the terrace in 15 s, 6 m above the forecourt | game | fine |
| Run onto the Sajjangarh lawn from the road, and across the cafe terrace | Walk in where the hillside meets the lawn | Never stuck. The hedge stops you at the drop | game | fine |
| Drive a hatchback up the last hairpin and through the Sajjangarh gate pillars | Passes between the pillars | The end of the gate's wall stood in the bend and stopped the car | game | fixed |
| Run from the Moti Magri statue plaza down the hill and into the ruined palace | Never stuck | Reached the ruin. The block of chairs stops you, as chairs should | game | fine |
| Run down the Udaivilas water garden from the lobby lawn to the lake | Steps at each of four drops | Reached the lake end in 13 s | game | fine |
| Run from the hotel side across the Udaivilas pool deck to the lake lawn | Steps on both sides of the deck | The deck stood 1.3 m above the hotel lawn with no steps. With steps the run takes 10 s | game | fixed |
| Run from the Karni Mata ridge onto the sunset terrace | Walk on at ground level | A 2.3 m wall and the rail met the path. The terrace now meets the ridge on its east side, and the run takes 6 s | game | fixed |
| Drive a hatchback down both lanes of Bapu Bazaar past the parking strip | Never touches a parked two-wheeler | Both lanes clear, 210 m in 10 s each way | game | fine |
| Count mapped houses on the railway and on footpaths | None | 17 stood within a train's width of the rails. 13 had a footpath through them, two of them by Lal Ghat. All but one large hall now make way | map check | fixed, not walked |
| Run onto Pratap Park, the Mahakaleshwar and Bohra Ganesh terraces, and both hill lookouts | Walk on by steps or at ground level | All five reached in 2 to 8 s. The Bohra Ganesh run ends at the pillared hall, as it should | game | fine |
| Drive a hatchback up Jagdish Temple Road on its centre and 2 m to each side, past 67, -374 and 75, -394 | Nothing stops the car | A transformer and a power pole stood in the paving. The transformer is gone and the pole stands at the wall. All three runs pass in 4 to 6 s | game | fixed |
| Stand on the Jagdish temple steps and turn from north to south-east, beside the Mapillary photos | The same houses in the same places | Eleven houses match in colour, floors, and form. Autos wait by the fence and pennants cross the square. Doors, boards, and roof pavilions still differ | game | open |
| Run from Jagdish Chowk up Jagdish Temple Road to 133, -505 with real keys, past the new shop steps, goods, poles, and carts | Nothing blocks the way | 150 m in 37 s, never stuck | game | fine |
| Take a parked motorbike at Jagdish Chowk and ride towards the clock tower with real keys | Nothing solid stands in the road | The bike waited 4 s behind a car and a bus in a jam near 72, -388, then rode on at 29 km/h. No wall, pole, or stall touched it. The run ended when the police arrested the rider for the stolen bike | game | fine |
| Stand at Jagdish Chowk and look at the hotel, the cream house, and the ground, beside the Mapillary photos | Pale yellow hotel with teal arches and a roof dome, grey tarmac, wires, parked bikes | All match. A pale concrete slab on the ground and pale footpaths looked wrong, and both are now dark grey. Walls are still cleaner than the photos | game | fixed |
| Measure Jagdish Chowk, the bazaar, and a rainy night on medium with 465 copied houses | 60 fps, under 13 ms on the graphics card | 60 fps in all three. Graphics card 12.1, 11.5, and 13.5 ms. Draw calls 338, 393, and 404 | game | fine |
| Measure Jagdish Chowk and the bazaar on medium again after main moved on, with and without the copied houses, then with aged wall textures | 60 fps, under 13 ms | Chowk 55 fps and 16.2 to 16.4 ms both with and without the houses, so other work on main slowed it. Bazaar 60 fps, 13 ms, 411 to 414 draw calls. With aged walls: chowk 53 fps and 17.1 ms, bazaar 60 fps and 12.3 ms. The textures keep their size, so the 2 fps gap is unexplained | game | open |
| Compare Jagdish Chowk with the Mapillary photos after new ground textures | Patched tarmac, drains, manholes, oil stains, dust at the edges | All there. The first drains read as shiny black boxes, one crack repeated on main roads, and cement patches were too pale. All three are fixed | film | fine |
| Look at Hathi Pol, Delhi Gate, Surajpole, and Bapu Bazaar | Aged gates with the details of the heritage records, narrow shop houses with big boards | As expected. The first gate paint was too yellow and is now sand. No open photo exists to compare | film | fine |
| Look at Hanuman Ghat from the water beside a photo | The tall cream hotel with an arcade on each floor | The hotel matches. Its neighbours follow the manner of the place, not their real fronts | film | open |
| Stand next to a false ashoka at Saheliyon ki Bari | A narrow column of long hanging leaves | As expected, from 15 m and from 60 m | film | fine |
| Measure Jagdish Chowk in turn on main and with the new ground, twice each in one run | No extra graphics time | Main 15.0 and 14.9 ms, new 14.1 and 14.6 ms. A first version cost 1.5 ms more, because hidden ground layers were drawn. The top layer is now drawn first | game | fine |
| Walk 2 s and drive 5 s with real keys at Jagdish Chowk, Bada Bazaar, Hathi Pol, Delhi Gate, Bapu Bazaar, Surajpole, Hanuman Ghat, and Fateh Sagar | No wall, pole, or cart in the way, feet on the ground | 30 km/h everywhere and no stall. Feet 2 to 3 cm above the ground. One walk at Hathi Pol covered 1 m, and 7 m when repeated | real keys | fine |
| Walk 2 s north on Ashwini Road from 470, -1142 | The player in view, and a vendor behind every moving cart | A fruit cart stood in the middle of the road with nobody at it, and the player was not in the picture. Seen once, not looked into | real keys | open |
| Look at the hills from the Lal Ghat roofs, the palace, a boat, and Ambrai | Aravalli hills with gullies and scrub, as in photos | They were smooth and pale. They now have ridges, gullies, and dark scrub, at their real heights | game | fixed |
| Look for Sajjangarh from a boat 100 m off the west bank | The hill stands over the houses | Houses hide it, because it rises only 3 degrees. It shows from every roof | game | open |
| Look at the west bank and Lal Ghat from the lake, by day and at night | White houses of different heights, steps, and trees | Two hotels stood as yellow slabs. Bays, set-back storeys, domes, steps, and more trees break them up | game | fixed |
| Drive with real keys at 70 to 90 km/h past Court Circle, Fatehpura, Savina, and Sukhadia Circle | Clear road, full plots beside it | Clear. The jeep crashed only where it left the road, because the test does not steer | game | fine |
| Cast a car-sized box along 21,978 spots on new-city streets | Nothing solid in the road | Nothing | physics | fine |
| Walk with real keys through the Tibetan market and the rose garden | Free to walk, stalls face you | The stalls faced away. They now face the aisle | game | fixed |
| Walk out of the lake up the steps at Lal Ghat with real keys | Smooth climb from the water | Climbed from the water to the lane without a stop | game | fine |
| Look at the painted house beside the Lal Ghat steps, near -127, -293 | Its door opens onto a step or a lane | The door opens straight into knee-deep water | game | open |
| Stand below the gate of the Sajjangarh zoo | You read its name | The name faced uphill. It now faces the path from the town | game | fixed |
| Take a speed boat along the west bank at 63 km/h, then steer into the new embankment and hold forward | The boat stops at the wall and backs off | It stopped at the wall, held, and reversed clear | game | fine |
| Run at the new houses by Ambrai and north of Lal Ghat | The walls stop you | They stopped the player at the wall | game | fine |
| Look at both banks from a boat, by day and at 8:30 pm | Houses stand shoulder to shoulder with bays and domes | They do. Close views and far views show the same bays | game | fine |
| Stand with your back against a lake house wall | The camera stays outside the player | The camera went inside the player's head for a moment | game | open |
| Walk the ghat between Lal Ghat and the City Palace | Houses rise from the water | 5 to 10 m of open ghat lies in front of them | game | open |
| Look at the City Palace from 430 m across the lake at 2:20 pm and at 5:30 pm, beside the two photos | A stained cliff of several palaces with towers, domes, and trees on top | It was one flat cream slab. It now has the stained wall with bare masonry, the ribbed queens' palace, roof pavilions, and the pale hotel range | game | fixed |
| Look at the palace from a boat 80 m off the wall, and from Jag Mandir | Near and far views show the same building | Same parts, ledges, balconies, and stains in both | game | fine |
| Walk from Manek Chowk up the steps and through the palace door | You reach Mor Chowk | You fell into a 2 m pit inside the doorway and stood stuck. The doorway has a floor now, and you walk into Mor Chowk | game | fixed |
| Walk through the passage into Laxmi Chowk, and from Badi Pol through Tripolia into Manek Chowk | Nothing blocks the way | Reached the court and the square each time | game | fine |
| Start a new game and look round at Gangaur Ghat | A narrow, lively way to the ghat | A bare field of paving 35 by 85 m lay in front, and five houses showed the same painted elephant. Now a small square with a banyan on a platform, a shrine, a tea stall, flower baskets, boats, and houses up the slope | game | fixed |
| New game: walk to Kaka's marker, press E, hear him out, walk to the auto, press F, hold forward for 7 s | Nothing new stands in the way | Reached the marker in 4 s, boarded, and drove 50 m up the lane at up to 37 km/h without touching anything | game | fine |
| Walk the new footpath south from the square between the houses | You can walk through | Walked 35 m down it in 16 s without a stop. A stone trough stood in its mouth and held the hero, so it moved to the wall | game | fixed |

## Animals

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

## Interface, Saves, and Sound

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Press the keys for the phone, map, pause menu, weapon wheel, and hero wheel | Open and usable within 0.15 s | Phone 0.23 to 0.36 s and menus 0.18 s. Now all within 0.15 s. Time also stayed slow for 0.3 s after a wheel closed, and now for 0.12 s | game | fixed |
| Opened every title and pause page by mouse, keys, and controller | Every page opens, closes, and hands focus back | Works | game | fine |
| Read the Controls page at 1280x720 without a mouse | The page scrolls with the arrow keys or the D-pad | The Driving part was out of reach | game | fixed |
| Pressed right in the mission list with a controller | Focus moves to Start Mission | It jumped to the Settings tab | game | fixed |
| Pressed Escape while the mouse was locked | The game pauses | The browser took the key, and the game ran on | game | fixed |
| Hid the browser tab during play | The game pauses and goes quiet | Engines and traffic droned on | game | fixed |
| Pressed M, T, and P again on the map, phone, and pause menu | The same key closes them | Nothing happened | game | fixed |
| Clicked the title screen for the first time | Menu sounds and the title music start | Silence until a game began | game | fixed |
| Started a mission from the pause menu | Sound returns with the game | The city stayed mute | game | fixed |
| Started a new game over an old save | Everything starts from zero | Stats, waypoint, armour, and messages stayed | game | fixed |
| Looked at the portraits in Contacts | Kaka is an old man, and Dr. Lalita is a woman | Both had the wrong face | game | fixed |
| Called a taxi from the phone | The price in the app is the price you pay | Two different prices | game | fixed |
| Read the driving hint with a controller | It names the handbrake button | It named the jump button | game | fixed |
| Set Low quality and reloaded | Fewer vehicles and people from the start | The count changed only after touching the setting | game | fixed |
| Saved in a car and a boat, then reloaded | You sit in the same vehicle at the same spot | You stood on foot, or in the water | game | fixed |
| Saved on a roof, then reloaded | You stand on the same roof | You stood in the street or inside the house | game | fixed |
| Saved while flying, then reloaded | You stand on the nearest road | Works | game | fixed |
| Saved while swimming, then reloaded | You stand on the nearest shore | Works | game | fixed |
| Closed the tab in the middle of a mission | Money and weapons stay, and you stand at its start | Nothing was saved | game | fixed |
| Loaded a save with a position off the map, text for money, and unknown weapons | The game starts with safe values | It could stop loading | game | fixed |
| Drove every radio station, off, and back | Each plays, and Off is silent | Works | game | fine |
| Fired explosions, guns, crashes, and a siren at once | The sum stays under the limiter | Loudest sum reached -0.4 dB before the limiter | game | fine |
| Moved all three volume sliders to zero | Each one mutes its part | Works | game | fine |
| Left the car, then quit to the title | No engine, skid, siren, or radio keeps playing | Works | game | fine |
| Failed a mission, then chose Retry From Checkpoint | You sit in the mission's vehicle at the last checkpoint | Works | game | fine |
| Died in a mission, then chose Give Up | Hospital, a bill, full health, normal picture and speed | Works | game | fine |
| Paused with nine tabs in the header | One line that fits | The clock and place wrapped off the top | game | fixed |
| Read subtitles in a film scene | They sit inside the black bar | They lay across its edge | game | fixed |
| Paused and resumed after a notice | The notice stays gone | It came back each time | game | fixed |
| Blocked the map file while the game loaded | A message says why and offers to reload | The loading bar stayed at 5% for ever | game | fixed |
| Stored settings with a volume of 1e999 and a negative look speed, then started a new game | Bad values fall back and the game starts | The sound failed and Waking the City never ended | game | fixed |
| Made browser storage refuse every save | A notice says progress is not saved | Progress was lost in silence, and Continue still showed | game | fixed |
| Saved in a second tab, then saved and closed the first | The first tab leaves the newer save alone until you play in it again, and says so | The older tab wrote its game over the newer one | game | fixed |
| Took the graphics card away during play, then gave it back | The game saves and asks for a reload | The city was gone, people were black, and play went on | game | fixed |
| Left each of the ten story missions 4 s after its start | Free roam as before: controls, police, traffic, camera, and no mission text | Works | game | fine |
| Fast travelled between four districts three times | No broken positions, and nothing that keeps growing | No broken positions. Physics, textures, and scene stay level. Models held rise by 13 to 24 each round and slow down | game | fine |
| Finished a mission, quit within a minute, and started a new game | No messages about the old game | The old game's messages could still arrive | code | fixed |

## Missions

**Fast** is the test driver in `tools/play.mjs`. It plays with real key, mouse, and controller events, 4 to 30 times faster than normal, with damage on. Nobody has played these at normal speed by hand yet. **Parts** means it carried on from checkpoints over several runs.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Khamma Ghani, three times | Finish within 5 minutes | 3:17 to 4:48. The first lane was blocked by a cart and traffic, and is clear now | fast | fixed |
| Kachori Express, twice | Finish within 7 minutes | 6:11 and 6:59. The clock was too short, and the police arrested you for bumps | fast | fixed |
| Trouble at Lal Ghat, four times | A fight that takes some care | 1:13 to 1:25, 5 to 18% health lost | fast | fine |
| Midnight on Pichola, four times | Land, steal the ledger, outrun two boats | 3:50 to 4:05. The boat stopped beside the steps or drifted off. It lands at the steps and stays put now | fast | fixed |
| The White Fortuner, four times | You can keep up in traffic | 5:53 to 10:03. The route is shorter and Rocky slower now | fast | fixed |
| Monsoon Climb, four times | A careful rider wins | 7:42 to 8:59, 3 to 8 falls, some with one retry. A rival behind you could still fail a race you had won | fast | fixed |
| The Sun of Mewar, twice | Sneak in, drive out, lose the police | 5:19 and 5:51. The guards used to chase and shoot you across the city | fast | fixed |
| Madri Fire, twice | Burn three trucks and get away | 6:28 and 6:51, in parts. Bullets hardly hurt the trucks, so you get sutli bombs. It was pitch dark, and an arrest brought the trucks back | fast, parts | fixed |
| Dabok Dash, twice | Stop the plane | 6:22 and 6:30 | fast | fine |
| Eyes on the Hotel, twice | Three photos, then the plan | 4:30 and 4:50 | fast | fine |
| Borrowed Wheels, tempo and truck | Deliver within 8 or 9 minutes | 9:25 and 9:43. The truck stood 8.5 km away, now 5 km | fast | fixed |
| The Safe Job, quiet and loud | Open the safe and lose the police | 7:52 and 8:02. After a retry the locksmith stayed in the van for good. The gate had no mark on the map | fast | fixed |
| Udaan | Six landmarks, then a landing | 12:54. The landing was tried from a set approach to the runway | fast, parts | fine |
| Die, wreck, get arrested, walk away, hurt a helper, run out of time, sink, stand still: 23 cases | A clear reason, and a retry that works | All did. A fight you walked away from never ended | fast | fixed |
| Crash late in Udaan | You carry on near the last landmark | You flew 22 km again. A retry now starts in the air | fast | fixed |
| Buffalo on the runway | It is clear | One wrecked the plane at take-off. Animals keep off the airfield now | fast | fixed |
| Start a mission when the clock passes dawn | Clear air | Thick fog for the whole mission | film | fixed |
| Conversations of all 13, one picture a line | Lit faces that look at each other | They do. One shot showed the back of a head, and one a billboard | film | fixed |
| Everything that covers the view, at 1600x900 and 1280x720 | Small, and at the edges | Place names, notices, prompts, titles, scores, and arrows are small now | shots | fixed |
| Every Drop, the water tanker | Three stops with most of the water | 6:57 and 7:12. Water spilled while standing still at first | fast | fixed |
| Not One Auto, the strike | Two roadblocks, then the hospital | 5:50 and 5:55. A parked truck could block the start | fast | fixed |
| Raju Hates Tuesdays, the wedding camel | Ride, calm Raju, walk with the groom, fight, dance | 6:15. Scooters knocked you down in the first talk, and a pat did not calm him | fast | fixed |
| Lamps on the Lake | Six lamps, then guard the procession | 4:05. Two dark boats started on land | fast | fixed |
| Walk away from a mission's boat or car | It waits | The game cleared it away after 130 m, which also broke the physics once | fast | fixed |
| Time with Meera and Pappu | Drive, talk, a question, a reply | Both finished. Bumps got you arrested, and nothing told you to wait for your friend. Kaka's drive ran out of test time | fast | fixed |
| Khamma Ghani, first two minutes at normal speed, a picture every 4 s | Clear, fun, steady camera | The goal and the way are clear, and the camera behaves | real speed | fine |
| Midnight on Pichola at normal speed | The same | Clear, but 75 s of empty water, and the boats behind you never came into view. There is talk on the way now, and one boat comes from the front. Not played since | real speed | open |
| Madri Fire at normal speed | The same | A minute in a jam, then an empty road. It starts 850 m from the yard now, and the fight is clear and loud | real speed | fixed |
| Recorded story voices in three missions | Lips move, no overlap, Space cuts a line | Lines last as long as their recordings, with no overlap in 2,920 frames. Nobody has listened | game | fine |
| Radio hosts, news, and adverts | A voice every one to two minutes | Timing passes its tests. Nobody has heard it in the game yet | code | open |
| Reload the page in the middle of a mission | You stand at its start with your money | As expected, and it starts again | game | fine |
| Change hero during a mission | It waits | Refused, as it should be | fast | fine |
| Arrive at a mission on a camel | It starts, or says why not | Not played | | open |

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
| Nine kinds of people, nearly every choice | A fitting answer | As it should. The chai seller's choices were cut short by a street event | fast | fine |
| Ten new voices in their places | Sparse, from the right spot | Six hawker cries in 90 s, one boatman, one watchman a minute. The bazaar was silent, and a far cart showed text | fast | fixed |
| Squares with waiting autos and drivers | Lively, off the road, 60 fps | 60 fps with and without them, for 1 ms more | game | fine |
| Kites on Nirjala Ekadashi | Seen over the roofs | Too small at first | game | fixed |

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
| Every new phone app | Opens with your own figures | Works by mouse. Keyboard and controller inside the apps not tried | game | open |
| Buy the chai stall, then wait for midnight at the puppet shop | It pays its daily income | ₹880 paid, one day of stock used | game | fine |
| Start a stock run | A wholesaler appears on the map | It does. The drive back was not played | game | open |
| Deposit ₹2,000 at a cash machine | It moves to the bank | It does | game | fine |
| Sell a stolen saloon for scrap, and collect a motorcycle from the tow yard | Cash, and the vehicle in front of you | ₹1,480, and the motorcycle | game | fine |
| Save, reload the page, continue | Money, bank, and vehicles come back | The same figures | game | fine |
| Frame rate with stalls, homes, and garages near | 60 fps | Not measured | game | open |
| Buy the Lal Ghat room at 22:00 and go in | A lit room and a clear yard | The room was almost black, and a street transformer blocked the door | fast | fixed, not looked at again |
| Garage: repair, pearl paint, art, all parts, horn, lamps, papers, insurance | Paid once and kept | All of it, for ₹13,780 | game | fine |
| Buy the Lal Ghat room, change clothes, watch television, sleep, leave | All of it works | A bright room, up at 7:00 with full health, and a clear yard | fast | fine |
| Buy the chai stall and beat the raid with bare fists | The till is saved | Saved with 94 health, but the police gave you three stars for it | fast | fixed |
| Rob a clothes shop and a jeweller | The till, an alarm, and a shut shop | ₹500 and ₹1,760, two stars, and shut until tomorrow | fast | fine |
| Point a pistol at five people | Some pay, some run, some fight | Two paid ₹95 and ₹80, two ran, one fought. Nobody pays twice now | fast | fine |
| Offer an officer money while he waits for you | A clear offer | The arrest message hid it. It now shows the price | fast | fixed |
| Arrest at three stars with ₹1,000 in the bank | Bail, no weapons, bank untouched | As it should | fast | fine |
| Respray at two stars, out of sight | Stars go | Gone, for ₹370. The garage refuses while police watch | fast | fine |
| Burn an insured car, collect it, and sell two cars for scrap | New car at the yard, falling prices | Collected for ₹190. Scrap paid ₹880, then ₹660 | fast | fine |
| Switch from Veer to Meera, use her eye, and switch back | She lands facing you ahead | Works. The eye marked two people | fast | fine |
| Fully fitted hatchback against a plain one | You feel it | 60 km/h in 2.95 s instead of 3.38, and it stops 2 m shorter. New tyres did nothing in bends | fast | fixed |

## Picture, Weather, and Frame Rate

None of these rows used real keys. **bench** is `tools/bench.mjs` on medium at 1600x900 with other programs on the graphics card. **shots** is the running game, placed by a call and photographed.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Stood at Jagdish Chowk, Bada Bazaar, Fateh Sagar, Sukhadia Circle, and the airport | 60 fps | 58 to 60 fps | bench | fine |
| Drove 330 m through the city at 90 km/h | 60 fps, no stutter | 60 fps, 1 frame over 25 ms, worst 26 ms. Shaders, looks, and streets are now ready ahead of time | bench | fixed |
| Three-star chase by car | 60 fps | 60 fps, 3 frames over 25 ms | bench | fine |
| Rainy night in the bazaar | 60 fps | 60 fps, slowest 1% at 54 fps | bench | fixed |
| High quality at Jagdish Chowk and Fateh Sagar | 45 fps | 55 and 47 fps at 93% to 100% of full size. It used to shrink below medium | game | fixed |
| Low quality at Jagdish Chowk | 60 fps | 60 fps, 9.9 ms on the graphics card | game | fine |
| Switch between low and high in play | A short pause at most | One pause of 0.3 s while the walls gain or lose their depth | game | fine |
| Night at Hathipol and Bada Bazaar | Dark streets, pools of lamp light, dark upper floors | Walls glowed evenly yellow. Now pools on the ground and dark upper floors | shots | fixed |
| Night, after lamp light moved to the graphics card | Lamp pools on every load | One load showed no lamp light and a console error. Corrected, not photographed again | code | fixed |
| Drawing size forced to its smallest | Smooth edges | Stair steps and X-shaped sparkles on lights. Now smooth, and never below 65 percent | shots | fixed |
| Carved arches and columns seen at a slant | Clean edges | Sideways smears. The depth now flattens at a slant | shots | fixed |
| Jagdish Chowk and Fateh Sagar at 5:20 pm | Warm light | Flat and grey. Now warm, with peach clouds | shots | fixed |
| Every weather state set by hand | Seven distinct looks | Mist hides the lake at dawn, dust turns the air ochre, cloud dims the sun | shots | fine |
| Weather left to change by itself for days | States follow each other | Not watched | none | open |
| Clear days at 10, 1, and 4 pm beside winter photos of Lake Pichola | Blue overhead, pale and warm at the horizon, few clouds | The sky was nearly white. Now blue, and each clear day has its own share of cloud | shots | fixed |
| Lake Pichola, Fateh Sagar, Badi, and the river, from a roof, a ghat, and a boat | Dark navy water with ripples and dim, broken reflections | Milky and smooth as glass. Now navy, with sun glitter by day and streaks of lamp light at night | shots | fixed |
| Drove a speedboat with W and A | Foam and a spreading wake that follows the turn | Only spray. Now a wake that fades over 11 s, also behind the tour boats | game | fixed |
| Lightning in a monsoon night | Lights the street for an instant | The street lit up as by day | shots | fine |
| Looked up at 10 pm | Moon with its phase, stars, drifting cloud | All three | shots | fine |
| Contact shadows | A soft patch under people, animals, and vehicles | Seen under the player. Not checked under vehicles and animals | shots | open |
| Flowering bushes up close | No brown shards | Flat twigs removed, not photographed again | code | fixed |
| Changed quality in the settings during play, or resized the window | New picture, no error | Not played since the shadow and upscaling rewrite | none | open |
| Fateh Sagar promenade at (-540, -2330) | Boats on the water | A speedboat stands on the road | shots | open |
| Zebra crossing at Gangaur Ghat | White stripes | Black stripes with leaf-like specks, and a hard seam between tarmac and pavers | shots | open |

## Weapons, Fights, and Cheats

| Played                                                              | Should happen                                                       | Happened                                                                                  | How  | Result |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---- | ------ |
| Press R with 4 rounds left: standing, walking, sprinting, backing off to the left, aiming, crouched, holding Ctrl, in cover, right after a shot, right after a draw, in a jeep, aiming from a jeep | The gun reloads each time | Ctrl and R reloaded the browser page, S then A then R was kept as a cheat code, and R did nothing in a vehicle. All 12 now reload | game | fixed |
| Press R with a full clip | A click, and the count flashes | Nothing happened at all | game | fixed |
| Run low on rounds | The count turns yellow and a small R Reload shows beside it | There was no sign | game | fixed |
| Aim in with the pistol, rifle, and launcher | The crosshair stays on the same spot | It now stays within 0.01 degrees | game | fixed |
| Click once while aiming at a wall 17 m away | The shot leaves at once and lands on the crosshair | 8 to 17 ms after the click, 5 pixels off at most | game | fine |
| Turn the camera all the way round with your back to a wall, in five places | The camera stays on your side of the wall | It stood behind the wall in 56 of 180 frames. Now none in four places. Under one awning it still slips behind for moments in a fast spin | game | open |
| Scroll through four guns quickly | A gun in the hand all the time | No empty hands in 207 frames | game | fine |
| Press R on a horse | The pistol reloads | As it should | game | fixed |
| Fire the minigun at a car, at night, while walking, and until it overheats | The car burns, the street lights up, you walk slowly, and the gun stops to cool | The car burned within a second. Overheating and cooling worked | game | fine |
| Fire the minigun in first person | The barrels show, and the flame leaves them | As it should | game | fine |
| Shoot down the police helicopter with the minigun | It burns and falls | Down 2.6 s after the trigger, spin up included | game | fine |
| Stand 17 m from a gunner with a minigun for 6 s, then strafe | It hurts, but you live | 43 health lost standing, 34 strafing | game | fine |
| Hold the rifle trigger for 1.1 s | A climb you can hold down | 4.3 degrees up, 1.4 left after letting go | game | fine |
| Shoot one of two gunmen | He flinches at once and his friend turns on you | Both within a tenth of a second. The friend fires after 1.7 s | game | fine |
| Take the minigun out with a rifle on your back | Only the box on your back | The rifle stuck up through the box | game | fixed |
| Aim with nine weapons of every class | You stand in the left third, head to hip, with the target area clear | You stood at the far left edge, cut off | game | fixed |
| Aim with a wall on your right, on your left, and behind you | The view uses the free shoulder | It now swaps to the left shoulder beside a wall on the right. With your back to a wall the camera is so close that you leave the picture | game | open |
| Run, stand, and crouch with a sword or khukri on the belt | It clears the leg | The blade went through the thigh. It now rides level behind the hip | game | fixed |
| Spray a rifle clip at a man 15 m away, with and without pulling down | Pulling down holds it | It climbed too fast. Now 17 of 17 hit with a pull, 9 of 18 without | game | fixed |
| Watch a five-star gunner with a minigun from the front | He spins up, then fires, and drops it when beaten | As it should | game | fine |
| Wound the last gunman | Some drop the gun and raise their hands | 10 of 20 did, and all 10 were unarmed | game | fine |
| Fire in a busy bazaar on medium: standing, rifle, minigun, blast | 60 fps | 60 fps with the first shot, two blasts, and a car blowing up. Worst frame 24 ms | game | fixed |
| Fight in rain and on slopes | Same as on dry, flat ground | Not played: the storm was not drawn yet when the picture was taken | game | open |
| Carry the minigun and fire it, seen from four sides | Both hands on it, belt from the box to the gun, brass, flame, glowing barrels | The straps stood up from the shoulders and the flame was too wide | game | fixed |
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
| Teleport during a three-star chase, and while a mission starts | You arrive still wanted, and the mission start refuses kindly | As expected | game | fine |

## Activities

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Win Rani Road Sprint with a ₹100 bet | First place, gold, triple bet | First in 3:10, gold, ₹1,200 paid | fast | fine |
| Stunt jump from Badi in the sports car | Slow side camera, the car lands on its wheels | It tumbled at first. With a flatter ramp and a steadier flight it flew level. The landing was off screen | game | open |
| Lost tourist, broken auto, and couple at Ambrai, opening scenes | Talk, then a task | All started. None played to the end | game | open |
| First painting | Pick it up, get paid, read a clue | ₹150 and a clue to the next one | game | fine |
| Train, sunset boat, first survival wave, and towing: start, 7 s, then Leave This Activity | Starts, and gives you back control | All started and let go cleanly | game | fine |
| Everything here with a controller, while wanted, at night, and in rain | Works the same | Not played | | open |
| Tap A or D for 0.1 s at 20 to 100 km/h in 11 vehicles | A small nudge, smaller the faster you go | It jerked to full turn in 3 frames at 60 km/h and above. Now 2.5° at 40, 1.4° at 60, and 1° at 100 km/h | rig | fixed |
| Hold A or D at 20 to 100 km/h | A steady bend | The front tyres gave up at 60 km/h and the car ploughed wide, 59 m at 80 km/h. Now it builds to a steady bend with no overshoot | rig | fixed |
| Let go of the key in a bend | Straight at once | It swung 0.24 rad/s the other way at 80 km/h. Now it settles in 0.1 to 0.25 s, 0.37 s at worst, with no swing back | rig | fixed |
| Bikes: tap, hold, let go | Leans at once, stands up at once | It turned on for 0.6 s after release. Now 0.2 s | rig | fixed |
| Full lock at full throttle, slalom, and brakes in a bend, all 19 land vehicles | No spin, no roll-over | The auto tipped after 1.5 s. Now none tips or spins | rig | fixed |
| Drive Sukhadia Circle by keys at 50 km/h in the taxi and 40 in the bus | Holds the lane | Holds it, and the view turns into the bend | game | fine |
| Old-city corner by the palace in the hatchback and auto | Round it without touching a wall | Taken at 22 to 28 km/h | game | fine |
| Move the mouse a little while driving | The view keeps following | Any movement froze the view for a second. Small ones no longer count, and it turns with the car meanwhile | code | fixed |
| Reverse for a moment, as in a three-point turn | The view stays put | It swung round at once. It now waits 1.2 s | code | fixed |
| Twelve balls of gully cricket | Fair scores and a clean end | 39 runs, silver. A tree blocked the view, and the bat stayed in the hero's hand | fast | fixed, new pitch not looked at |
| All five kushti bouts | Later wrestlers are harder | Each fell in 10 s, the crowd stood behind the camera, and a walking hint showed | fast | fixed, harder bouts not replayed |
| Teen patti, 8 hands | Chips on the table, fair rivals | 3,700 chips. Chips were hidden inside the table, and 10 hands took 5 min | fast | fixed: 7 hands, faster once you pack |
| Kites until the third line is cut | Cutting takes timing | Random darting won 6 kites and silver | fast | fixed, higher targets |
| Fishing for 3 min | Fish of every size, open view | 32 kg with a steady hand, but a house filled a third of the picture | fast | fixed, new bank not looked at |
| Shooting range, 90 s | Gold takes skill | Perfect aim scored 5,740, and gold needed only 420 | fast | fixed, gold is now 1,600 |
| 300 games of carrom by simulation | An average player wins about half | 4%. Winning without gold also lost the bet | code | fixed |
| Start and result cards | Small and at the edge | Large boards over a dimmed picture | game | fixed |
| U-turn in the hatchback and lorry, three-point turn in the taxi, lane changes in the scooter and SUV, all by keys | The vehicle does what you press and the view stays behind it | Hatchback turned 145° in a 1.7 s hold, lane changes ended within 3° of straight, and the view stayed within 12° of the nose | game | fine |
| Old-city corner by the palace at 32 to 43 km/h in the SUV | Round it without a wall | Took it 3 m wide of the lane without touching a wall. The key-press model then hit a parked car | game | fine |
| Land the plane at the airport by keys | Touches down and rolls out | Touched down at 1.4 m/s without damage, still at 78 km/h after 22 s. The wings kept lifting. Now it stops from 130 km/h in 7 s and 163 m | game, then rig | fixed |
| Hold D for 0.9 s in the auto at 30 and 45 km/h | Turns like a nimble three-wheeler | On dirt and lanes without a road underneath, every vehicle lost nearly half its turning: 24° and 17° in the auto. Now 60° and 48° on asphalt, 54° and 41° on dirt, with the inner wheel off the ground and no roll-over | game, rig | fixed |
| Auto from a standstill to 45 km/h | About 4 s | It took 5.4 s, or 5.9 s on dirt. Now 4.1 s and 4.9 s | game, rig | fixed |
| The same hold in the tempo, bus, lorry, and tractor at 30 km/h | A clear turn | 47°, 29°, 30°, and 41° before. Now 60°, 41°, 40°, and 61° | game, rig | fixed |
| Palace corner in the SUV at 27 to 38 km/h | Holds its lane | Ran 3 m wide before. Now 1.5 m | game | fixed |
| Headlights, full beam, off, indicators, and hazards, by keys and by a simulated PS5 and Xbox controller, at night | Each shows on the car | All work. The front indicator was lost in the headlight glow and is stronger now | game | fixed |
| Film camera in rain at night, by controller | Cuts between moving shots | Side, front, and overhead shots, 26 pictures over 11 s | game | fine |
| Run from one and two stars on foot for 60 s | You can get away, or be caught | No harm from the police. The bot ran into traffic instead | fast | fine |
| Stand still at two stars | Arrest | Arrested after 12 s | fast | fine |
| Flee by car at two and three stars for 60 s | A chase you can win | 6 to 8 jeeps joined in, no harm in 970 m | fast | fine |
| Flee by car at four and five stars | Dangerous but fair | Bullets could take a full health bar within seconds. Their damage is now limited over time | fast | fixed |
| Two stars, then hide in a narrow lane | They lose you | Stars gone after 35 s in all | fast | fine |
| Die or get arrested | You learn why | The card only told you what happens next. It now says what killed you or why you were caught, and what to try | game | fixed |
| Stop at one star with an officer on the far side of the car | They open your door | They walked into the car for ever. Now they walk round it in about 2 s, a hint says to drive off, and then they pull you out | game | fixed |
| Come out of the hospital | You see yourself and the street | You stood by a wall that hid the hero. You now stand at the edge of the street, looking along it | game | fixed |
| Save at two stars, reload the page | A fair fresh start | No stars, and no officers | game | fine |
| Drive 11 km through the city, 733 s of game time | No errors, no stuck cars | None. 93 parked vehicles appeared in view, 41 to 100 m ahead. New ones now appear out of view or beyond 105 m. Measured again outside the city: 3 of 3,536 vehicles appeared in view | fast | fixed |
| Drive 23 km from the city to the airport road, 19 minutes of game time | No errors, no stuck cars, steady memory | None. 26 to 48 vehicles, 456 to 549 MB with no steady rise | fast | fine |
| Change clothes, or change the vehicle, out of sight at two stars | They lose you sooner | Stars gone after 7 s and 8 s. Without a change they still searched after 60 s | fast | fine |
| Two stars during a mission, then an arrest | The mission offers another try, and the stars go | Both happen | fast | fine |
| Helicopter: land on a 22 m roof, step out, get back in, take off | All by keys, without damage | All of that | fast | fine |
| Walk away at one or two stars on foot | A chase | The stars went out after 16 to 23 s because no officer ever saw you. Bystanders now point the way for the first 11 s, officers can sprint, and one who catches you grabs you | fast | fixed |
| Brush a wall at 30 degrees and 40 km/h | You scrape along it | The hatchback fell to 15 km/h and the Bullet threw its rider. Now both keep more than 30 km/h | rig | fixed |
| Lake road for 22 s in traffic | Lively, not deafening | 100 hoots. Drivers now take turns: 10 hoots | game | fixed |
| Crash at 40 km/h | The view closes in softly | It jumped by almost a metre in one frame | game | fixed |
| Stop or drive under a tree | You see your car | Leaves filled the screen twice in a minute. Leaves near the camera now thin out | game | fixed |
| Officers catch a thrown rider at two stars | They arrest you | They beat you to death in 39 s. The lathi now puts you down for an arrest and never kills | fast | fixed |
| Power poles at (67, -374) and (75, -394) in the old city | Clear of the lane | They stand where a car drives, and stopped it dead. Vehicles now glance off poles | rig | fixed |
| Awnings over old-city lanes | The view stays clear | One filled the screen for a moment | game | open, world |
| Auto past the clock tower at a busy hour, 20 s | Slow, but moving | A stopped minibus jammed the lane: 42 m, and 19 s at a crawl. Traffic ahead of a waiting player now clears, sooner when you hoot: 108 m and 9 s | game | fixed |
| Four and five stars by car, after limiting gunfire | Moving keeps you alive | 34 health lost in 60 s and 969 m while moving. Boxed in by a roadblock and up to 15 officers, you die after 23 to 27 s | fast | fine |
| Ride a camel and a buffalo at two stars for 70 s | A chase with a chance | The buffalo rider lost no health. The camel threw its rider, and the officers beat them down to 22 health | fast | fine |
| Highway past Debari at 100 km/h for 30 s | Smooth and fast | Held 100 km/h with no traffic trouble. The view shook 53 times and thudded 17 times on an ordinary road. Only real kerbs and holes count now | game | fixed |
| Drive 11 km through the city, 733 s of game time | No errors, no stuck cars | None. 93 parked vehicles appeared in view, 41 to 100 m ahead. New ones now appear out of view or beyond 105 m, not measured again | fast | open |
| Races to the result card: Rani Road, Island Loops, Regatta, Badi, scooters, autos, bus, tractors, hill climb | A close field and a fair finish | 1st, 1st, 1st, 1st, 5th, 3rd, 3rd, 3rd, 6th, in 3 to 6 min each | fast | fine |
| Badi rally on its old course | You can drive it | Field walls, trees, and houses stood on it, and distant rivals passed through them | fast | fixed, now on farm roads |
| Full Circle, start | All six leave the grid | It started on a bridge, and four rivals stood underneath it | fast | fixed, with a test |
| Tractors, autos, and Seven Gates in traffic | The field gets through | Jams of 60 to 90 s | fast | fixed: single file, less traffic, and R clears the road. Seven Gates then ran 7:26, 4th |
| Thrown off in a race, then R | Back in the saddle at the last gate | R worked only while seated | fast | fixed |
| Boat tour to the end | Winnable | The guests lost patience before the last sight, and the boat could run aground for good. Now 88 points, silver | fast | fixed |
| Ambulance, towing, tiffin, police, lorry | Several rounds, then a fair end | The hospital stop lay 75 m from any road, so no round could end. Now 2, 2, 2, 1, and 1 rounds | fast | fixed, not driven to a gold |
| Three roof runs | Finish in time | 10.4, 20.2, and 35.6 s. Gold was twice as slow | fast | fixed |
| Three parachute drops | The target is in reach | Two targets were out of reach. Now 4.7, 7.4, and 2.4 m off | fast | fixed |
| Carrom, one full game | Fair | Lost 3 to 0 in 5.5 min | fast | fine |
| Kushti again, harder | Later bouts take longer | 17 to 70 s each, all won | fast | fine |
| Die in a survival wave or a job | Your score counts | It was thrown away | code | fixed |
| Ropeway up and train, to the end | Set down at the far end, unhurt | Both arrive. The train cost 20 health | fast | fixed |
| City bus and sunset boat, without skipping | They arrive | No error now. Neither was watched to its last stop | fast | open |
| Couple at Ambrai | Three photos and thanks | As it should | fast | fine |
| Lost tourist, horse, film, broken auto, goat, and man in a panic | Playable to the end | The test player walks too clumsily in crowded lanes to finish them. Four stood inside shop goods and were moved | fast | open, play by hand |
| Boat ride and boat race stuck on a bank | A way off | None. Six seconds of throttle now floats it again | code | fixed |

## Light and Smoothness

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| New game, first 21 s: run, sprint, turn the camera | 60 fps, no frame over 33 ms | Frames of up to 470 ms while shaders were built. Now none over 22 ms | game | fixed |
| Continue from a save, first 8 s | Same | None over 22 ms | game | fixed |
| Walk into the crowd at Jagdish Chowk | Same | One frame of 860 ms. Now one of 32 ms | game | fixed |
| Three stars, first rain, and nightfall | Same | None over 22 ms | game | fine |
| Fast drives through the old city and the suburbs, 16 s each | Same | The first old-city drive had 7 frames over 22 ms, worst 31 ms. The second, and the suburbs, had none | game | fine |
| Switch heroes | Same | 3 over 22 ms, worst 29 ms | game | fine |
| Open the map | Same | Frames of up to 79 ms. Tiles are now painted off the graphics card, and the hidden city is not drawn: one frame of 23 ms | game | fixed |
| Resize the window to 1920x1080, 900x600, and back | No flash or stall | 60 fps, worst 21 ms | game | fine |
| Jagdish Chowk at 9:00, 12:00, 16:30, 18:00, 18:36, 21:00, and in rain | Sun and shade by day, readable faces at all hours | Brown and flat by day, black faces at night. Now a blue sky, white sun, and a soft fill on people close by | game | fixed |
| Rain on the ground by day | Dark and wet | Looked like snow after the day got brighter | game | fixed |
| Wires and railings while the camera moves | Whole lines | Broke into dots. Now at least a pixel wide | game | fixed |
| Leaves up close at Fateh Sagar | Loose and leafy | A grid of dots from their own shadow | game | fixed |
| Airport, highway at 120 km/h, Fateh Sagar, Sukhadia Circle | 60 fps | 60 fps, worst frame 26 ms | bench | fine |
| Sky at 20:00 and 21:00 | Full night | The purple dusk of 19:00. Now blue-black with stars, a moon, and a glow over the city | game | fixed |
| Sunset at 17:42 and 18:00 in the old city | Golden light on the upper walls | Pale and flat. Now gold on every wall that faces west | game | fixed |
| Rain at 14:00 at Jagdish Chowk | A dark street with puddles | 90% of the ground counted as a puddle and looked white. Now about a fifth does, with rain rings | game | fixed |
| 10:00, 13:00, and 16:00 beside street photos of Jagdish Chowk | The same light | A dark blue sky and burnt walls. Now a pale hazy sky, soft clouds, and texture in the sun | game | fixed |
| Carved doors, columns, and wall paintings at a slant | Clean edges | A dark comb along every edge | game | fixed |
| Auto from the bazaar at (330, -470) by keys, 26 s | A drive through the lanes | It locked against a shop front at the edge of the lane. Now it drives the whole time, and the view stays behind it | game | fixed |
| Anything solid that reaches into an old-city street, all 637 streets checked | Nothing | 341 places: shop steps, quilts, chairs, porch posts. The worst left 1.1 m of an 11 m road. Props that reach into a road are no longer solid | rig | fixed |
| Press W against a wall at 10 to 70 degrees, a pole, or a corner, from a standstill, 12 vehicles | You scrape along or glance off | All move 4 m within 1 to 4 s, up to 5 s at a pole in the middle of the bumper. Square to a wall takes 3 to 6 s | rig | fixed |
| Ten narrow lanes for 40 s each, steered badly on purpose, 12 vehicles | You never get stuck | The auto stood still for 67 of 400 s before, and 0.6 s now. Bus and tractor still have to back out of the tightest corners | rig | fixed |
| Tap, hold, and let go of D on each animal | It answers at once and straightens | First response in 17 to 50 ms. A 0.9 s hold turns the elephant 40° and the horse 86°, with no swing back | game, rig | fixed |
| Hold S while riding | It stops, then steps back | It used to turn to face the camera, which followed it, so it spun for ever. Now it stops and walks straight back | rig | fixed |
| Ten old-city lanes for 40 s each, ridden badly on purpose, 5 animals | Never stuck | No animal stood still for more than 2 s. The horse threw its rider twice, both at a gallop straight into a wall | rig | fixed |
| Bucking, 2,500 tries each by a simulated person | Most stay on by the second try | A quick or average person stays on 95 to 100% of the time. A slow one stays on the cow 40%, then 65%, then 85% | rig | fixed |
| Gallop until the breath runs out | It slows down | It used to buck you off after 2 s more. Now it trots, and a note says why | code | fixed |
| Camel hears a hoot, buffalo comes near the lake | A small habit and a short note | The camel steps aside and hurries for 2 s, the buffalo trots faster | game | fine |
| A car hits you on the horse at 43 km/h, and on the elephant | You are thrown, and the animal waits | Health fell to 59 and 79. Both animals lived and stood 5 to 8 m away | fast | fine |
| Two stars on a horse for 45 s | A chase, and no jokes | You got away unhurt, and no mood note appeared | fast | fine |
| Ride a buffalo from the bank into Fateh Sagar, get off, get on, swim | All of it by keys | It wades, you stand waist-deep beside it, and then it swims at 6 km/h with only its back above water | game | fine |
| Get into and out of the Ambassador and the sports car from the driver's side | The door swings open, the hero sits, and the door shuts | Stepped through a closed door. Now the front door follows the pillar and opens, with the seats visible inside | film | fixed |
| Look at the seven recut cars from 30 m and 80 m | Whole cars | The first cut lost the doors at 30 m and most of the car at 80 m. Now the counts match the old ones within 1 percent | bake | fixed |
| Step off a 6.5 m drop, and run off a 3.5 m drop | Arms and legs work in the air from the start | Stood stiff for the first 0.5 s. Now the arms go out and the knees come up after 0.25 s, and the running drop ends in a roll | film | fixed |
| Walk round a bus to its door with the game camera | The hero stays in view | The camera went behind the bus. Now it stays on the hero's side until the door | film | fixed |
| Step into the open off-roader over the sill | No door, one step in | Works from the driver's side | film | fine |
| Drive a car at a standing person at 20, 45, and 70 km/h | Legs swept at low speed, over the car at speed, then lying or getting up | The body draped on the nose and rode the car for seconds, and at 70 it lifted the car. Now it drops beside the car at 20 and goes over the roof and tumbles at 45 and 70 | film | fixed |
| Drive at people who freeze, who dive late, and who dive in time | A flinch with the hands half up, then a headlong dive | They stood and stared or ran sideways. Now they flinch, and those who jump throw themselves flat. A hit ends the dive | film | fixed |
| Punch a bystander three times, knock them down, wait | Blows land on the head, the body falls and gets up | Jab, cross, and kick land. They fall on their back, lie 3 s, sit up, and stand | film | fine |
| An angry man punches the hero | The head snaps back and the guard comes up | As expected | film | fine |
| Knock eight people over in eight directions | Different lying poses | Backs, fronts, and sides, with limbs spread or curled | film | fine |

## New Indian Vehicles

| What you do | What should happen | What happened | How | Result |
| --- | --- | --- | --- | --- |
| Get into, drive off, turn, brake, and leave the scooter, electric scooter, auto, e-rickshaw, Alto-size hatchback, van, and tall hatchback with F and WASD | The door opens, you sit, it turns, you step out | As expected. 25 km/h in the e-rickshaw and 37 to 52 km/h in the rest after 2.6 s | film | fine |
| The same with the old 800, Swift-size hatchback, saloon, small SUV, utility, 4x4, and big SUV | The same | As expected, 37 to 57 km/h after 2.6 s | film | fine |
| Seat a tall driver and passengers in every car | Heads under the roof, feet inside | Heads stood 10 cm through nine roofs and shoes hung under three floors. Seats are lower now | pictures | fixed |
| Look at each vehicle from both sides and behind | Even paint | Panels of the utility and lorry were lit from the wrong side and looked black | pictures | fixed |
| Light the lamps at night on seven vehicles | Head and tail lamps glow in their places | As expected, on the scanned scooter too | pictures | fine |
| Count vehicles near Delhi Gate, Chetak, the bazaar, the clock tower, and the highway | Mostly two-wheelers and autos, then small hatchbacks | 459 vehicles: 59 percent two-wheelers, 16 percent autos and e-rickshaws, 13 percent small hatchbacks and vans | count | fine |
| Load a save from before the new vehicles | Your cars are still there | Every old kind keeps its name in the save, so nothing changes. Not played | code | open |
| Get into, drive, and leave the premium SUV, open jeep, bus, city minibus, tanker, digger, and Bullet | You climb in by the right door and it drives like its size | As expected, 25 to 59 km/h after 2.6 s. The chase view goes inside the bus for a moment as you leave it | film | fine |
| Frame rate at Fateh Sagar and on the city drive, before and after | 60 | 60 and 60 both times, slowest 1 percent 45 to 48 | bench | fine |
| Drawing cost of vehicles alone at Jagdish Chowk, old fleet and new | No more than before | 3.3 ms before. The new fleet first cost the chowk about 3 fps, so vehicles now turn lighter sooner. Measured at 13 m, it cost 2.0 to 2.5 ms. The limit is 14 m now | gpu timer | fixed |

## Voices and Sound

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Run, jump, and fist fight in the bazaar for 20 s | Everyone hit cries out in their own voice, and nobody repeats without a break | Seven kinds of people cried out, each in their own voice, and the hero too. Victims also spoke over their own cry | sound log | fixed |
| Time 112 recorded grunts of pain | They start with the blow | Half started 170 ms late or more. Now half start within about 20 ms | measured | fixed |
| Compare the pitch of men and women in 880 recordings | Men sound lower | Speech 178 against 242 Hz. Falls and screams of men were as high as those of women, so the game lowers them by 12 percent | measured | fixed |
| Drive with the radio on, crash, and use the horn | Speech stays above the engine | Engine 9 to 18 dB under speech, except while speech pauses | sound log | fine |
| Stand at the aarti, ghat, station, night bazaar, and in a storm | Each place has its own background | As expected, and nothing clips at the default volume | sound log | fine |
| Start a mission at 5 Mbit/s with nothing loaded | Every line starts with its subtitle | The voices of the mission took 1.9 s and were there before the talk. 7 lines started within 32 ms | sound log | fixed |
| Meet people at 5 Mbit/s right after a jump across the map | Nobody speaks late | Three gasps stayed silent while their voices loaded | sound log | fine |
| Empty a submachine gun in a crowd | The crowd gasps once | It gasped at every shot, now once | sound log | fixed |
| Run from the police, and gallop on a horse | The commentator chants | Once each time | sound log | fine |
| Stand at a stall in a storm, then by the fountain at Sukhadia Circle | Rain drums on the tin roof, and the fountain runs | As expected, and each stops when you leave | sound log | fine |
| Dive in Fateh Sagar, then go on land | The underwater sound ends | It went on inside a jeep. Now it is silent on land | sound log | fixed |
| Drive a jeep on asphalt and dirt, slide, and get out | Tyres, gears, and gravel, then silence | As expected. Only the stove of a tea stall nearby went on | sound log | fine |
| Count the sound that downloads | Little before play | 6 MB before play, 12 MB after 3 s of play, 21 MB after 30 s. All sound together is 68 MB | measured | fine |
| Tap and hold the horn in a hatchback, rickshaw, bike, and lorry | Each has its own horn, and holding leans on it | As expected. All had the same pitch, now each differs | sound log | fixed |
| Shoot past the camera 16 times on open ground | Each bullet cracks by | 16 of 16 | sound log | fine |
| Ride the ropeway, fly a kite and let out string, and go home | Cabin hum, flutter and reel, then a room with a fan and no street | As expected, and the echo changes indoors | sound log | fine |
| Frame rate check after all sound work | 60 fps inside every budget | 60 fps in all 8 scenes | bench | fine |
| Fall 14 m | A scream on the way down, then the landing | As expected | sound log | fine |

## The First Hour as a New Player

Played at normal speed with keys and mouse, in sessions of 80 s that continue from the save. Each session keeps a picture every 3 s.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Start a new game and look round | The screen says what to do first, and you face it | Nothing said where to go, and the mission marker stood behind you. Now "Meet Kaka Bhanwar at the yellow marker" shows at the top left and you face the marker, 14 m ahead | game | fixed |
| Listen to Kaka in Khamma Ghani and skip lines with Space | Afterwards you see the auto you must take | The auto stood behind the camera. Now the view turns to it, 21 m straight ahead | game | fixed |
| Walk from Kaka to his auto | A clear lane | Two vendors' handcarts stood across the mouth of the lane. Vendors now go home when a mission empties the road | code | fixed, not played again |
| Drive Kaka's auto to Jagdish Chowk | You get there with the route on the radar | Works at 35 km/h. The radio host and the place names show at the edges | game | fine |
| Continue a save made in the middle of the first mission | You stand at the mission marker again | As expected | game | fine |
| Open the map, the phone, and the pause menu, and close each | One key each way | As expected. The first save comes after 60 s or when the tab closes | game | fine |
| Punch a passer-by nine times beside a constable | One star and an officer on foot | Two stars and a call for a roadblock within 5 s, and an arrest 18 s after the first punch. Fists and sticks alone now stay at one star | code | fixed, not played again |
| Punch a sadhu 12 times with no police near | People react, and no star without an officer who sees it | No star in 24 s. The commentator jokes about it | game | fine |
| Read the Busted card after an arrest | One arrest and one bail | The arrest ran a second time behind the card, and the text on the card changed. Now one arrest costs one bail | code | fixed, not played again |
| Get grabbed by an officer while on a motorbike | The line names the bike | It said "An officer has your door". Now it says "An officer has hold of your bike" | game | fixed |
| Close the tab on the Busted card, then continue | Bail is paid and you stand at the station | Money and place stayed as they were, so closing the tab skipped bail. The save now takes the bill and puts you at the station or hospital | code | fixed, not played again |
| Steal a parked motorbike beside a constable on his beat | A star | A star at once and a grab within 5 s. Harsh, but he watched it happen | game | fine |
| Buy Kesar Rabdi at Gangaur Lassi Wala | A stall that sells rabdi | No stall sold any. It now costs ₹50 at the lassi stall and at Delhi Gate, and the keeper says "Finish it. I am watching." | game | fixed |
| Mallatalai Hop in a sports car from 85 m back | A clear run-up and a counted jump | A field wall stood 12 m before the ramp and stopped the car at 143 km/h. Now the run-up is clear, the car flew 111.6 m, and the card said "Crash Landing" | game | fixed |
| Look for anything solid on the line of all 16 stunt ramps | Nothing for 55 m before and 65 m after | Field walls 12 to 22 m before Mallatalai Hop, Pichola View, and Marble Mile, and trees or walls on three more. All 16 lines are now kept clear. Only Mallatalai Hop was checked again | game | fixed |
| Crash a car 5 m from the lassi stall | The keeper shouts at you | Nobody at a stall reacted to a crash. Now the keeper hears it and shouts. A hit on the counter itself was not filmed, because the lane is too narrow for the test driver | game | fixed |
| Drive past a speed camera and through a slide zone | A speed and a medal, a score and a medal | Not played. The test driver left the road in three tries | game | open |
| Read what each skill changes | Every skill changes something you feel | Stamina: 10 to 22 s of sprint. Shooting: spread 1.2 to 0.75. Strength: blows 0.9 to 1.3. Stealth: noise 1.1 to 0.65. Riding: bucks 1 to 0.55. Driving and flying: crash harm down to 60 percent | code | fine |
| Commentator on Off, Sometimes, and Non-Stop | Silent, a line now and then, a line every few seconds | By the timers: never, every 25 to 40 s, and every 6 to 10 s. On Sometimes one line came about every 30 s | game | fine |
| Walk up to someone on the ghat and talk | The talk prompt shows as you arrive | It took several seconds to show. Meanwhile E did nothing and Q said "No Cover Here" | game | open |
| Drive close along a row of shop fronts | The camera stays in the street | It goes under the awnings | game | open |
| Watch the first seconds of the first mission | Only Kaka speaks | A prompt for a dog and a commentator line show while Kaka talks | game | open |
| Fist fight in a lane while a motorbike passes | The camera keeps clear of people | A rider's head filled a third of the picture for a moment | game | open |


## Clothing and Crowd Looks

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Stand 4.6 m from each townsperson on the people test page | Cloth shows a real weave or print, with seams, plackets, pockets, and hems | Bandhani, leheriya, block print, Kota doria, and khadi read as fabric. Kurtas show a placket, buttons, and a chest pocket | test page | fixed |
| Look at a constable and an inspector at 4.6 m | Khaki with a name plate, whistle cord, arm badge, and rank stars | As expected | test page | fine |
| Count the different townspeople | At least 40 | 42. Nine are new: a farmer, a merchant, a man in a sweater, a Bohra man, a young man in a printed kurta, a woman in a burqa, a stout woman in a Kota doria saree, an old woman in a ghagra, and a young woman in a kurti and jeans | test page | fixed |
| Look at six women with a borrowed head from 1.1 m: front, side, and back | No line where the neck meets the chest | The two necks crossed in a ragged line and one rim showed at the nape. Both rims now tuck inside each other | test page | fixed |
| Look at the old woman in a ghagra and the red-haired tourist from the front | Closed lips | The gums poked through one corner of the mouth | test page | fixed |
| Stand at Jagdish Chowk and Bada Bazaar on medium | 60 fps, the same as before the new clothes | 60 and 60 fps. Graphics card 13.2 and 12.0 ms, against 13.5 and 12.2 before | game | fine |
| Look at people at 13 m and 36 m after their triangles fell to 2,000 and 650 | The same outline and colours as the fuller versions | No difference in still shots. Nobody judged them while they walk | test page | fine |
| Walk the bazaar at 2 pm | Nobody wears a sweater | Not played. The sweater is limited to 5 am to 10:30 am | code | open |
| Open the people test page | People cast shadows on the ground | No shadows since the sun shadow cache landed. The game itself still draws them | test page | open |
| Stand six townspeople and both heroes in the street near Jagdish Chowk at 10 am and 4:30 pm, 5 m away | Shirts, kurtas, robes, dhotis, and jeans show folds | Folds read on all of them. White kurtas show them faintly at 10 am | game, placed by script | fine |
| Look at the same row for dark specks | No black pixels on cloth | Specks sat where sleeves join the body, and a black line on saffron cloth. Both are gone | game, placed by script | fixed |
| Watch Veer and Meera walk, run, aim, kick, swim, and fall in their new clothes | Gamcha, dupatta, and jhola stay on the body | They stay on in every frame of the strips. Not played with keys | test page | open |
| Seat Veer and Meera in a car, an auto, on a bike, and in a boat | Nothing passes through the seat | Meera's jhola sinks into the seat. Veer's gamcha lifts off his chest on the bike | test page | open |
| Run the frame budget check with the folds and the new heroes | Every scene inside its budget | Passed. Jagdish Chowk 13.3 of 14 ms with 88 people at 60 fps | bench | fine |
| Stand men with a shoulder cloth, a shawl, or a neck cloth, and the cook, in the street near Jagdish Chowk at 11 am, 3 m and 8 m away | Cloth lies on the body, bends over the shoulder, and hangs down | It stood off the body like a board. It now lies on the shoulder, the shawl wraps with one end thrown back, and the apron hangs from a neck strap | game, placed by script | fixed |
| Stand the women in sarees and the widow in the same street | A pleated front, an end over the shoulder or spread across the front, and a plain widow | Every saree had the same bare waist and cone skirt, with wings at the hips. Pleats, two ways to wear the end, and a plain white widow's saree with the head covered now show | game, placed by script | fixed |
| Look at Kaka, the sadhu, and Ustad Rahim from 1.5 m | Three different beards with loose strands at the edge | No strand hair showed on anyone in the game, because the rule that hides hair under a turban hid all of it. All three now have their own beard, and everybody has strand hair up close | test page | fixed |
| Stand in the bazaar at 4 pm in monsoon rain and count walkers within 45 m | About half carry an umbrella, and nobody carries two | 5 of 10, then 4 of 7. Nobody had two | game | fixed |
| Play Veer in his own clothes with real keys: run, sprint, aim and fire a pistol, drive a jeep, ride a motorbike and a horse | The shoulder cloth stays on him | It swelled into a ball behind his back when he raised his arms. It now stays on the shoulder | game | fixed |
| Play Meera in her own clothes the same way | Dupatta and jhola stay on her | The dupatta swelled like Veer's cloth. It now hangs straight. The jhola rests on the motorbike seat beside her | game | fixed |
| Play Meera in the saree the same way | Feet stay under the hem, and the skirt clears the motorbike | The back shoe shows behind the hem at full stride. On the motorbike the skirt passed through the tank and engine, and now wraps the thighs and ends at the ankles | game | open |
| Play Meera in the lehenga the same way | The odhni hangs from head and shoulders | It spreads wide to both sides when she aims. A fix is filmed on the branch `clothes5-veil-bag` but not landed: a raised arm lifts the cloth a third of the way | game | open |
| Play Veer in the dhoti and kurta the same way | Nothing passes through legs or saddle | Fine on foot and on the horse | game | fine |
| Sit either hero on a standing motorbike | Seated, with a foot down | Both stood astride it with straight legs. Now the bike tips 4 degrees onto the left foot, which braces out and ahead of the hip, and the right knee stays bent on the peg | game | fixed |
| The elders' walk as a strip in the street | A stoop and a short step | Not filmed | none | open |
| Stand Kaka Bhanwar 2 m, 3 m, and 4.5 m from the camera at Jagdish Chowk, at 10:00 and at 21:00 | A grey beard and a white Rajput moustache at every distance | At 2 and 3 m the beard was loose dark and pale wire on bare skin. Now it is one grey mass with the moustache clear above it, and it matches the look at 4.5 m | game | fixed |
| Look at Kaka from the front on the people test page, 0.9 m away | The parted beard lies along the jaw | Hairs stood straight out from both cheeks like spikes. Now they are combed towards the ears | test page | fixed |
| New game: walk to Kaka's marker with W, press E, and watch the first two lines, by day and at dusk | Kaka reads as an old Rajput with a beard and a turban | As expected. The talk stays about 6 m away, so it never shows him closer | game | fine |
| Stand the sadhu 2 m, Ustad Rahim 3 m, and Meera 4.5 m from the camera at Jagdish Chowk at 10:00 | Beards and hair are a mass, with no sparkle | As expected | game | fine |
| Mount each of the five two-wheelers with F as Veer, hold W, brake with S, and pull away again | Bent knees and feet on the pegs or footboard while moving, the left foot down at every stop, and the foot back up as the throttle opens | As expected on all five. Holding S after the stop rolls the bike backwards, and the foot lifts again | game | fixed |
| Ride a scooter as Meera in the saree, at rest and at speed, seen from both sides | The saree gathers over the knees and clears the scooter | It hung to the road as a bell through the seat and footboard. Now it lies along the thighs and falls from the knees to the ankles. At rest the left side follows the foot to the road | game | fixed |
| Seat a woman in a saree, then one in a ghagra, behind the rider of a scooter | Side-saddle, both legs to the left, cloth clear of the wheel | Side-saddle, and the skirt now hangs from her knees instead of through the seat. A full ghagra ends about a hand above the road | game | fixed |
| Seat a man in a dhoti behind Veer in his dhoti on the motorbike | Both astride, cloth over the knees | The passenger rode side-saddle like a woman. Now both sit astride with the dhoti over the thighs | game | fixed |
| Seat a student in jeans behind Veer on the commuter bike and both scooters | Astride, feet on the rear pegs | As expected | game | fine |
| Drive the open jeep as Meera in the saree with a woman in a ghagra beside her | Cloth stays inside the jeep | The saree lies along the thighs and ends at her feet. Nothing hangs below the floor | game | fine |
| Play Veer in the achkan, kurta, Nehru jacket, shirt, and T-shirt with real keys and mouse: stand, run, sprint, aim and fire a pistol, jump, drive the open jeep, ride the motorbike, swim in Pichola | Cloth stays on the body in every pose | As expected in all five. Long hems flare at a sprint and lie along the thighs on a seat | game | fine |
| Play Veer in his own clothes with a Mewari turban, shades, a mala, and ear studs the same way | Gear stays on the head and neck | As expected | game | fine |
| Play Meera in the kurti and the salwar suit the same way | Dupatta stays on the shoulder | As expected | game | fine |
| Play Meera in her own clothes with a borla, jhumkas, a haar, and shades, and look into the jeep from the driver's door | The jhola rests on the seat | Only the top of the bag shows above the cushion. A fix is filmed on the branch `clothes5-veil-bag` but not landed: the bag hangs 6 cm higher and its base meets the seat | game | open |
| Swim in Pichola as Meera in the lehenga | Cloth floats with her | The odhni rides on the water as one mound over her back | game | open |
| Drop both heroes 7 m onto the airport apron in ten outfits | They fall, lie, and rise with their cloth on | As expected. Each lost 33 health. The lehenga and saree spread on the ground and gather again | game | fine |
| Stop a traffic two-wheeler at a junction and look at its lean | It tips onto the rider's left foot | Not watched in traffic | none | open |

## The Second Tester: Hours Two to Five

Played with `tools/play/session.mjs` at normal speed through real keys, with a picture every 2 to 5 s. The test player walks on the pavement, looks 12 m ahead, and steps round people.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Walk up to seven people and talk | The prompt shows as you arrive | It read the prompt twice a second. Now it reads ten times a second, and shows within 0.05 s for six of seven people | game | fixed |
| Listen to Kaka's first talk | Only Kaka speaks | Now no dog prompt, hint, joke, or shout from the street comes in, and nothing for 1.5 s after a line | game | fixed |
| Walk close along shop fronts, on foot and by auto | The view stays clear | It went under awnings and inside balconies. The camera now treats both as solid | film | fixed |
| Someone passes right through the camera | They do not fill the picture | Anyone within 85 cm of the lens is left out for that moment. No rider passed that close in the films | code | fixed |
| Step off a bus | The view stays outside | It swings to the door side and closes in once you stand on the street | film | fixed |
| Ram three parked cars | An alarm at some of them | One wailed, one stayed silent as four in ten do, and one was hardly touched | game | fixed |
| Work the digger with Shift, Ctrl, and Space | The arms move | The front bucket lifts to 2.8 m and the rear arm stretches out. Neither lifts vehicles yet | film | fixed |
| Drive to the spot where you already are | The driver stops | The vehicle's position broke, and all sound stopped for good. It could happen to any driver in the city | game | fixed |
| Hear out all eight strangers | You help and get paid | All eight work. Two stood in closed yards, and nobody could bring a horse there. Both moved to the street | game | fixed |
| Get thrown off on the way to the wedding, and walk back | You still need the horse | The story ended without it. Now it sends you back for the horse | code | fixed, not played again |
| Wedding, Gangaur, Holi, and an accident in the bazaar | They go on around you | All fled within 0 to 23 s, because a passing car brushed someone. Now all four played for 24 s with nobody lost | film | fixed |
| The aarti at Gangaur Ghat | Priests, lamps, and a crowd | It starts while you look away, but broke up after 13 to 24 s, when a slow car bumped a passer-by. Slow traffic now nudges people aside. Seen from the square, and it went on for all 35 s | game | fixed |
| Five street events | You can help each time | The bag, the phone, the fight, the coins, and the auto that needs a push all end well | game | fine |
| Chase the phone thief | Praise, not an arrest | Bystanders called the police on you, and you ended up Busted. The police now stay out of it | code | fixed, not played again |
| Walk into a corner of any home | You stand in the corner | The room vanished, and you fell 70 m to your death | game | fixed |
| Buy a home, change channel, open the wardrobe, sleep, and leave | All by one key | As expected | game | fine |
| Park in the yard at home, reload the page, and get in | The car stands there | As expected | game | fine |
| Stand at the counter of a business or before a home for sale | A prompt | None, unless you stood at the door behind the counter. Now the whole yard counts | game | fixed |
| Buy the chai corner and fetch stock | A short drive | It sent you up to 1.3 km on foot to find the vehicle. Now that waits at your shop. The way back was not driven | game | fixed |
| Saheli Marg speed camera at 129 km/h | A flash and a medal | Silver | game | fine |
| Slide through Rani Road Bends with the handbrake | Points for sliding | 1,415 points in half the zone. The medal at the end was not reached | game | fine |
| Two Lakes Tour by helicopter | Rings in order and a time | Nine of sixteen rings in 60 s, no trouble | game | fine |
| City bus for 100 s, sunset boat for 95 s | They follow their way | No stops or jams. The last stop of each was not reached | game | open |
| A taxi shift in the bazaar | The passenger talks | They ask for a place and chat on the way | game | fine |
| Three stars in a jeep for 60 s | A chase you can shake off | Three police vehicles kept 25 to 230 m behind. No fifth star, and no escape was reached | game | open |
| The White Durbar and Trouble at Lal Ghat | Tension, clear goals | Both play well for as long as watched, 62 to 115 s | film | fine |
| Monsoon Climb | A race | All three rivals rode in a bunch behind you, out of sight. They now start ahead and hold 10 to 45 m | game | fixed |
| Very Small Letters | A quiet theft by boat | The boat could not dock at the new steps. Now it plays to the end | fast | fixed |
| The Camel Decides | A race and a chase | Nothing showed the course, and the obvious road lost the race. A marker and the map line lead now. A retry left Toofan 500 m away, and a fall lost him | fast | fixed |
| Horn OK Please | A gun on a moving lorry | It stood 300 m from Pappu, and the last 4 minutes were empty. It now takes 3.5 minutes | fast | fixed |
| Start a new game and look at the yellow light where Kaka stands | A ring of light on the ground | It looked like a low yellow block with a zigzag pattern, and floated on the downhill side. It is now a soft ring that leans with the slope | game | fixed |
| Stand in the start square at 9 am, 9 pm, in monsoon rain, and in rain at night | Everything readable, no glare | Puddles were white patches by day, and lamps burned a white spot on wet paving at night. Both are softer now | shots | fixed |
| Play the first 21 s from the start square with keys, at 60 fps | No long frames | None over 22 ms. The worst took 20 ms | game | fine |
| Walk the lake road past the new restaurant and under Fateh Prakash, up into Shiv Niwas, and through the palace door into Mor Chowk | Free way, no pits | All four walked with real keys | game | fine |
| Play The Sun of Mewar, the stealth mission in Manek Chowk | Passed | Passed in 6:49 by the test player: past the guards, out of the gate, and back to Kaka | test player | fine |
| Play Monsoon Climb | Passed | The test player lost the race once, with 7 falls. Not looked into | test player | open |
| Drive the Fateh Sagar road, Hiran Magri main road, University Road, and Pratap Nagar for 14 s each after the new trees and walls | Free way, no damage | Nothing hit on any of them, up to 74 km/h | test player | fine |

## The Third Tester: To the Real End

Played with `tools/play/session.mjs` at normal speed through real keys, from the marker or the first crime to the last card.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Reach three stars and drive away | A chase you can win | New jeeps kept turning up round you while the police searched. Now they come to where you were last seen, spread out along the way you went, and the stars went out after 42 s | game | fixed |
| Reach three stars, take a scooter, and drive away | The same | Free after 44 s, 305 m from the nearest jeep | game | fine |
| Reach three stars in the old city and run | Lanes help you | Free after 45 s, with officers 36 to 51 m away and a dog on your heels | game | fine |
| Get away | You are told | The stars only vanished. Now a line says "You Lost Them" | game | fixed |
| Stand still at three stars | You die, and learn why | Dead after 25 to 30 s. The card says to break away early from three stars | game | fine |
| Punch someone by a constable and stand still | An arrest you saw coming | One star after 6 s, an officer beside you 8 s later, a bribe offered for ₹280, then Busted and ₹360 bail | game | fine |
| Leave the police station after an arrest | No joke about an escape | The commentator said you had slipped past the police. Now only a real escape earns that line | game | fixed |
| Shoot someone while a passer-by phones the police | One clear message | "Someone Is Calling", "The Police Want You", and "Call Cut Off" came within 1 s. The last one is gone once you have a star | game | fixed |
| Get your first stars as a new player | No lessons in walking | "Use W A S D to walk" showed while officers fired. Lessons now wait until the police are gone | game | fixed |
| Lift the digger's bucket under a car and a motorbike | Something useful | The bucket hooked them, lifted them 2.8 m, and threw them aside | film | fixed |
| Fly the Two Lakes Tour to its end | All 16 rings, a time, and a medal | Silver in 2:23. The rings are easy to see and the card is small and clear | game | fine |
| Drag locked wheels along a slide zone in a straight line | No points, because nothing slides sideways | 5,941 points and a "Drift" payment for 370 m. Only sideways travel counts now, in slide zones and for drifts | game | fixed |
| Leave a slide zone early | You learn why there is no medal | The zone ended without a word. The start now says to slide to the far marker, and leaving early says why no medal came | code | fixed, not played again |
| Find out why no talk prompt showed near two of ten people | A reason | One ran away and one crouched in fright, so they do not talk. The rest showed the prompt within 0.07 s | game | fine |
| Dress up at Rangrez Poshak | Clothes on you, money gone | A kurta for ₹540, worn at once, and yours to change back into | game | fine |
| Paint, stripes, engine, and brakes at the garage | They show and work | All by the buttons. Colour dots open under the row you highlight. A click without looking at them paints the car white | game | fine |
| Ride a horse at a gallop along the lake road and across fields | Fast and steady | 45 km/h, and turns follow the reins | film | fine |
| Get off a horse beside the wall of the lake road | You stand on the road | You and the horse fell 5 m through it into the lake. You now step down on the road side, and the horse steps back onto it | game | fixed |
| Fall off in The Camel Decides | You are told to get back on | It kept saying "You are 4th of 4". Now it says "Get back on Raju" | game | fixed |
| Ride the city bus to its last stop | Sukhadia Circle, without jams | There after 6 minutes, and the other passengers get off with you. Space skips the rest | film, sped up | fine |
| Ride the sunset boat to its last stop | A sunset, then Jag Mandir | It crawled at 12 km/h for 6 minutes, so most of it was in the dark, and you ended up under the lawn of Jag Mandir. It now goes at full speed, starts before sunset, and lands you on the lawn | film, sped up | fixed |
| Horn OK Please from the first marker | A fight to the end | The gun ran dry half way, and a cow held the lorry 440 m before the end for good. The gun now has belts enough, and drivers hoot at animals that block the road until they move | game | fixed |
| Ride a buffalo into Fateh Sagar | It swims | It swims with you on its back | film | fine |
| Ride a camel or horse you met a moment ago into the lake | A reason why not | "Raju won’t swim with a stranger. Ride together a little longer" | film | fine |
| Rani Road Sprint | A race you can win or lose | Third of six after 3:20, 6 s behind the winner, after a flight over a crest into the lake. The game sets you back on the road | game | fine |
| Stand on the start marker of Rani Road Sprint | In the open | Half of it was inside a brick house. It moved 8 m | film | fixed |
| Drive the end of the Rani Road causeway | A dry road | The lake covers it up to the car's windows | film | open |
| Walk up the steps of Ambrai Ghat out of the lake | You climb them | Something unseen stops you at the second step. Space climbs it. The forgery now lands beside the steps | game | open |

## The Newer City Filled In

Driven with W, A, S, and D in a hatchback, in normal traffic, 31 s on each road. Missions and races ran faster than real time.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Drive Hiran Magri main road, University Road, and Pratap Nagar | Free way between the new shops | 501 m, 346 m, and 533 m, up to 111 km/h. The stops were for traffic | test player | fine |
| Drive Saheli Marg and City Station Road | The same | 441 m and 460 m, up to 84 km/h | test player | fine |
| Drive Residency Road, BSNL Road, and Shakti Nagar Road | The same | 371 m, 307 m, and 394 m. BSNL Road had five hard stops with three police stars on | test player | fine |
| Look past the bonnet beside the new shops | A clear view | Large street trees hung over the car. Trees in front of shops are young now | game | fixed |
| Play The White Durbar, Not One Auto, and Raju Hates Tuesdays | Passed | All three passed, with no falls | test player | fine |
| Check every city tile for anything solid on a road | Nothing | Nothing from the new buildings. Old market carts reach 0.8 m over the rim of some lanes | count | fine |
| Drive the city at 90 km/h before and after | No new long frames | Long frames went from 5 to 0, and the slowest 1% from 38 to 48 fps | bench | fine |
| Drive 120 Feet Road, Hiran Magri Road, Durga Nursery Road, and Bhora Ganesh Road | Free way | 473 m, 289 m, 213 m, and 455 m, with 37 to 43 cars around | test player | fine |
| Play the scouting mission at Rocky's yard | A free way to the gate | A new house stood in front of the gate, because the yard is built only during its missions. The yard and its approach stay open now | test player | fixed |
| Play The Safe Job, Every Drop, and Borrowed Wheels | Passed | All passed, with no falls | test player | fine |
| Race Last Bus Home and the race round the old gates | The course is open | The rival buses finished. The test player reached 18 of 22 gates and 22 of 28 in 7 minutes, too slow to finish | test player | fine |
| Walk round Jag Mandir and the main court of the Lake Palace | No holes, traps, or walls across the way | 536 m on Jag Mandir and 252 m at the palace, with no sticking. Some courts inside the palace were not reached on foot | test player | fine |
| Reach the far marker of a slide zone with enough points | A medal | You got bronze and ₹210, but the marker started the way back at once, and its message covered the medal. Now a marker rests until you are 40 m away | game | fixed |
| Start Midnight on Pichola, Very Small Letters, or the Gangaur mission | You talk, then board the boat | A new lake restaurant stood on the meeting place, so you were locked inside it and the story ended there. All three now start on the open slope south of it | game | fixed |
| Ride a camel or horse at the low wall of a causeway | It stops | It climbed the wall and hung outside it, which lost the camel race. It now feels low walls too | game | fixed, not played again |
| Horn OK Please to its end | Action until Dabok | Passed. The last two minutes were an empty road, so more men now come until the first houses | game | fixed |
| Run with a rifle, aim, and fire | Both hands on the gun, the spare on the back | As expected | film | fine |
| Drive at six people at 70 km/h without braking | Some get hit, some jump clear | Two hit, four got away | film | fine |
| Ask a shop for clothes while an officer sees you | A clear no | "Dinesh Rangrez won’t serve you while police can see you" | game | fine |
| Get two stars, slip out of sight, and buy a kurta | The police look for someone else | "They Lost Your Description", then free 5 s later | game | fine |
| Get off a horse on the bank outside a causeway wall, again | You stand on the bank | You step down on the bank, and the horse goes back up to the road | game | fixed |
| The Camel Decides, start to end | A race and a chase | Passed in 2:54. The camel feels the low wall of the causeway now | game, two sittings | fixed |
| Very Small Letters from the first marker to the end | A quiet theft, then a boat chase | Passed in 3:20: a guard saw her at the painting, a short fight, the choice, two boats behind her, and Veer on the shore. The Hindi voices fit the moods. Dark, but you can read the ground at Ambrai. Bansi Ghat, where it starts, is nearly black away from the lamps | game | fine |
| Lose a street race | A card that says so | Sixth in 4:39, "No Medal", the winner’s time, and Try Again | game, middle sped up | fine |
| Slide medal, again | It stays on screen | "640 Points. Bronze, new best", and ₹210 | game, the last 100 m | fixed |
| Fly the plane and turn | A lean and a real turn | It never leaned past 13 degrees, however long you held the key, so turning round took over a minute. It now leans to 55 degrees, turns 12 degrees a second, keeps its height, and never rolls over | simulated | fixed |
| Stock run: buy the chai corner, fetch the load, and drive it back | A full store room | Done in 2:45 with a time limit of 2:23 for the way back, and "Store Room Full" | game | fine |
| Midnight on Pichola from the first marker | A quiet theft, then a boat chase | The theft works. On the way back both boats pushed against your bow, and all three stood still for 36 s. Boats now come up beside your stern | game | fixed |
| Tail Rocky from the first marker | Tension and talk | It works, and the sunset is lovely, but nobody spoke for 142 s on the way to the lake. Rocky drives faster now | game | fixed |
| The Madri trucks from the first marker | Fight, bombs, and police | Three trucks burn after 3:30, then you must get back to the jeep with the police on your heels | game | fine |
| Monsoon Climb, checkpoints 1 to 9 | A race you can win | The lead changed hands six times. The test driver led to the last hairpin, then left the road. The finish was not reached | game, two sittings | open |
| Sell a business and a stolen car | Fair money, one key each | The chai corner costs ₹4,500 and sells for ₹2,925. Kalu buys the car: "I did not see where it came from. You did not say." | game | fine |
| Midnight on Pichola, start to end | A theft and a chase | Passed in 4:24. The boats now shoot from beside your stern | game, two sittings | fixed |
| The White Durbar, start to end | A tail and a secret talk | Passed in 6:09 | game, two sittings | fine |
| Madri Fire, start to end | A fight, three fires, a getaway | Passed in 4:07 | game, two sittings | fine |
| Udaan, take-off to the second landmark | A calm flight over the lakes | The first landmark took 163 s to reach, because the plane hardly turned. Now 71 s | game | fixed |
| Rani Road Sprint, second try | A close field | Sixth after 3:25, 9 s behind the winner. All six stay within sight | game | fine |
| Sneak through the palace in The Sun of Mewar | Guards to dodge | A dozen visitors stood about at 7:36 pm while you crouched past them. The palace is shut now, so only the guards are there | game | fixed |
| Win a street race | Gold, and it feels earned | Third, sixth, sixth, and second in the first tries, each within 9 s of the winner. The first race is meant to teach, so its rivals are a little slower now. Won in a sports car in 2:57 after a fight for the lead | game | fixed |
| Dabok Dash, start to end | A dash and a crash on the runway | Passed in 4:21 with 36% health left | game, two sittings | fine |
| The Sun of Mewar, start to end | A sneak, an alarm, and an escape | Passed in 6:55. The police lose you 27 s after the gate | game, two sittings | fine |

## The Fourth Tester

Played with `tools/play/session.mjs` at normal speed, unless the row says otherwise.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Swim to the steps of Ambrai Ghat and walk out, at five places | You climb the steps | You stopped at an unseen ledge, and a bank of grass covered the steps. The streets were built from changed map data, so 23 bridges and banks differed from the ground you walk on. Now all five walks reach the top | game | fixed |
| Drive the Rani Road causeway | A dry road | Its south end lay under water, because an arm of the lake had a level of its own. Joined waters now share one level, and a test guards it | game | fixed |
| Cross the Chandpol bridge | A bridge over the lake | Swaroop Sagar stood 4 m above Lake Pichola and covered it. Both now have one level | game | fixed |
| Look at the crossroads near -582, -3597 | Streets | A strip of water hung over the roofs, and a street ran 4.8 m below it | game | fixed |
| Creep past a fruit cart at 8 km/h and touch someone | They step aside and complain | Three stars at once. Someone touched at 8 to 9 km/h neither fell nor moved, so every frame counted as a new crime. Below 11 km/h it is a nudge now | game | fixed |
| Fly 270 m above a road in Udaan | Nobody below minds | A rickshaw driver braked and shouted at the plane. Drivers now mind only a player at their own height | game | fixed |
| Udaan, fly over Udai Sagar | The lake below you while Meera talks about it | The landmark stood on a hill 1.5 km past the lake. It moved to the middle of the water | game | fixed |
| Udaan, from the railway bend to Fateh Sagar | A calm flight over the city | City Palace, Jag Mandir, Ambrai, and both lakes pass below, 30 to 40 s apart. The leg before it takes 145 s with little to see | game | fine |
| Eyes on the Hotel, the hint for the photos | You know how to stay unseen | It only said to leave the scooter. It now says to crouch, and names the key | game | fixed |
| Creep into people at 6, 8.5, 10, 14, and 25 km/h | A nudge, then a knock-down | Nobody falls below 11 km/h and no star comes. At 14 km/h they fall | game | fine |
| Udaan, find a field and land | You can slow down | At 19% power the plane still flew at 242 km/h, far too fast to touch down. Holding S with the power closed now opens the flaps: 240 to 120 km/h in 12 s | game | fixed |
| Last Bus Home, start to finish | A race through traffic to Hiran Magri | Won in 4:25 for gold and ₹1,300, after a start that lost 18 s. The other buses fell behind at the station road and never came back, so it is on the easy side | game | fine |
| Eyes on the Hotel: all three photos | You get them without being seen | All three on the first try, crouched, with no suspicion. From the third you walk back round the wall to the scooter | game | fine |
| Look at the flowering tree behind the hotel wall | A tree | Flat brown shards hung in the air beside it. They were scraps of the scanned bush, used for every bush and flowering tree. They have thin whole stems now | game | fixed |
| Five stars on a wide road | A fight for your life | From the first shot to five stars in 12 s, then dead after 62 s among nine to seventeen officers. The card says why | game | fine |
| Monsoon Climb with a steady hand | A race you can win, without unfair falls | First from the second bend to the last hairpin, with one fall in 290 s: the rider cut the inside of a hairpin and met the hillside at 49 km/h. The seven earlier falls came from a test rider who turned round on the hairpins | game | fine |
| Check every street against the land it crosses | No street inside a hill | Thirty long roads that meet a stream for a few metres were built as straight bridges, so 19 ran through hills, the airport highway 20 m deep. They follow the land now, and a test guards it | count | fixed |
| Drive the trunk road junction at -232, -1899 by Fateh Sagar | A level junction | It fell 2.4 m into a stream bed and climbed out within 20 m | count | fixed, not driven again |
| Five stars on foot through the bazaar | Lanes help, if you are lucky | Dead after 49 s with 13 to 21 officers and a helicopter | game | fine |
| Monsoon Climb, retry at the last checkpoint, and ride to the finish | A closed road and a fair line | A city bus on top of a parked car blocked the finish, because a retry filled the closed road with traffic again. That happened in all five missions that close a road. Rivals also won from 14 m out, and you only from 11 m. Both fixed | game | fixed |
| Drive over the joints of the Rani Road bridges | Clean tarmac | Grass lay over the road at each end, up to 0.6 m high. Land and bridge now meet level | game | fixed |
| Monsoon Climb, the last hairpin and the finish | The palace, and a win you earned | Passed in 5:18 for gold, first over the line below the Monsoon Palace. The road was empty this time | game, two sittings | fixed |
| Retry a mission where your bus or car stands on a parking space | The space stays yours | A parked car appeared inside it and threw both apart. A taken space now stays empty | code | fixed, not played again |
| Every Drop from the first marker | A careful drive, with thanks at each stop | Passed. Delhi Gate, Surajpole, and Udaipole each fill their buckets, and the water stays above 70% at up to 60 km/h. The three legs took 158, 141, and 105 s | game, two sittings | fine |
| Slide through the hairpins, along Fateh Sagar, and over the causeway | A medal for skill | 50 to 190 points, because the test driver cannot drift. On the test track, half-second handbrake flicks at 50 km/h earn 1,800 to 2,400 points over a zone, and bronze needs 600 | game and rig | fine |
| The lake circuit race, 10 km through the northern city | A long race with a rival on your tail | First through 44 of 45 gates in 7:20, about 300 m ahead. The test driver then circled the finish marker until the others passed. No wall, tree, or pole stands on the course. The car takes a beating in traffic, but the race never wrecks it | game | open |
| Fall off in the Sajjangarh Hill Climb race | You lose time | The pack behind ran you over at 90 km/h while you got up: dead, with a hospital bill, 9 s after the fall. In a race, falls and crashes cost time now, not your life | game | fixed |
| Not One Auto from the first marker | A hurry with a fragile passenger | Finished in 7:30. Two roadblocks let you through when you hoot and ask, the baby is a girl, and the union thanks you. The end card came after the session stopped | game, two sittings | fine |
| Raju Hates Tuesdays from the first marker | A moody camel and a wedding | Passed in 6:16. At the wedding after 5:20 with 32 s left, then a short fight for the road and a dance. Gold asks for 90 s to spare, which needs a gallop | game, four sittings | fine |
| Ambulance shift, first round | A rescue against the clock | The patient sits by the road, climbs in, and knocks cost seconds, as told. Two minutes were left half way back | game | fine |
| Old City Auto Dash and Scooter Samaj Derby | A tight pack in the lanes | The autos race wheel to wheel through the bazaar. The test driver first looped at the junction where the course doubles back, and crashed the scooter three times | game | open |
| Lamps on the Lake, start to end | A slow, lovely procession with something to guard | Passed in 4:24 with 76% health. Six lamps, then dark boats turn away when you come close. The lit ghats mirror in the water | game, two sittings | fine |
| Pichola Regatta, start to finish | A boat race round the islands | Won in 2:54 for gold, ₹1,600 | game | fine |
| Tiffin Express, four deliveries | Hot food, bumpy roads | Four doors in 1:55, ₹150. Bumps cost dal, and the banner says so | game | fine |
| Pichola by Boat, three sights | A calm tour | Hanuman Ghat, Ambrai Ghat, and City Palace, with a story at each. Bump something, and the guests scream | game | fine |
| Borrowed Uniform, first chase | A chase you can win | The test driver ran out of time 110 s after two thieves on a motorbike, too careful in traffic. Nobody has caught them yet | game | open |
| Marble by lorry, and the tow truck | A steady hand | Both start and explain themselves. The lorry reached half way with four stars after hitting people, and the test driver cannot back up to a car | game | open |
| Borrowed Wheels from the first marker | Find a van, take it, and bring it home | Passed in 7:01 with little damage. Any vehicle takes you to the kitchen, then 200 gulab jamuns ride 4 km across the city. The last five minutes are one quiet drive | game, two sittings | fine |
| Stop a lorry under a street tree | You see the road | The crown filled the whole view for ten seconds. Leaves between you and your vehicle open up now | game | fixed |
| Udaan, find a field and land | A calm end to the story | Passed in 13:00. Down on a field south of the Monsoon Palace at 118 km/h, a short roll, and Veer’s last line, with the plane unharmed | game, four sittings | fine |
| Drive from Hathipol to Fatehpura at 9:30 pm, 2.2 km | Life on the streets | 44 to 46 fps beside a second game on the same graphics card, no frame over 58 ms, and memory steady at 460 to 525 MB. Nothing blocked the road | game | fine |
| The Safe Job, the quiet way, start to end | A plan, a safe, and a getaway | In with the kitchen van, Chhotu opens the safe in 31 s while you hold back, out by the gate, two stars lost in 33 s, and Kaka reads the names at Gangaur Ghat. Passed in 7:27 | game, four sittings | fine |
| Four stars in a sports car | A chance to outrun them | Dead after 54 s. Police bullets hurt as much in a car as on foot. A closed vehicle now takes 45% of them | game | fixed |
| Drive in monsoon rain from Hathipol over the Swaroop Sagar bridges to Mallatalai, 1.8 km | Wet, busy, and clear | Nothing blocked the way. 44 to 49 fps beside a second game, no frame over 79 ms, memory between 451 and 601 MB | game | fine |
| Scooter in rain at 8:30 pm, from the hospital to Sector 4, 1.9 km | The same | 42 to 48 fps, memory between 469 and 661 MB. Three falls after crashes in traffic, none for no reason | game | fine |
| Dusk drive through the bazaar, Surajpole, and past Gulab Bagh, 1.6 km | Lamps, shop lights, and your own beams | Lovely in the bazaar. The road past the park is dark once a crash has broken both of your headlights. 41 to 46 fps with 75 people around and a second game running | game | fine |
| Steal a car near Sector 5 and drive it to Kabadi Kalu | Quick money | Two tries ran out of time after 140 and 200 s. The railway stands between, so the way is 2 km round. The sale itself was done before, over the counter | game | open |
| Nehru Island Loops, two laps | Tight turns by speedboat | Won in 3:10 for gold, ₹1,200 | game | fine |
| Four stars in an SUV, after the bodywork fix | A longer chase | Dead after 40 s all the same: the test driver met the roadblock at Delhi Gate, was held by the door, and the car blew up | game | open |
| Sajjangarh Hill Climb race, start to finish | A fall costs time, not the race | Won in 4:12 for gold, after a fall that cost 26% health and dropped the rider to fourth | game | fine |
| Start every mission, side job, shop, and home at 9 pm | You see where you stand | 48 of 128 places had almost no lamp light, 12 of the 20 missions among them. Each has a lamp now, and a test guards it | count and game | fixed |
| Midnight on Pichola and Lamps on the Lake with the new lamp poles at Bansi Ghat | They play as before | Both passed on the first try | game | fine |
| The Sun of Mewar after the lake front was rebuilt | It plays as before | Passed in 6:46 | game | fine |
| Khamma Ghani and Kachori Express on the new tarmac, the first with the keyboard | They play as before | Both passed | game | fine |
| Madri Fire and The White Durbar past the new houses, with the keyboard in traffic | No house in the way | Both passed | game | fine |
| Walk up to every counter, door, and cash machine | You reach it | Yard walls stood across a clothes shop, a barber, and two cash machines. They keep clear now, and a test guards it | count | fixed |
| Walk the courts of the Lake Palace from the jetty | A way into each | All three are open | game | fine |
| Gallop a horse into the railing of the lake road at six angles | It stops at the railing | Its body stood in the wall for up to 2 s. The wall is solid up to the rail now, and the middle of the horse stays 0.56 m away. On foot you still climb over | game | fixed |

## Game Feel, in Strips

Played with real key events in the running game, one picture every 60 to 240 ms, unless the row says otherwise.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Tap keys like a person, late and uneven, for 45 s through the city: small car, auto, motorbike, bus | You keep your lane | 0.3 m off the line on average by car, auto, and bus, and 0.8 to 1.1 m by motorbike. It hit things at the kerb now and then | game | fine |
| Time to 60 km/h, braking from 80, and yaw after a key is released | Close to real, a little eager | Small car 3.9 s, 26 m, and straight within 0.1 s. Bus 9.2 s, 36 m, and 0.13 s | rig | fine |
| Start on the 23 degree street from a standstill | It climbs | A small car spun its wheels and reached 8 km/h in 2 s. Now 28 km/h in 2.5 s, a bus 22 | game | fixed |
| Drive over a speed breaker at 20, 45, and 75 km/h | You feel it | It was only paint. Now it is 12 cm high, with a thud, and nobody falls off a motorbike | game | fixed |
| Get in and out of six vehicles, on the flat and on the 23 degree street | It stays where it is | Moves less than 2 cm up or down and never rolls away | game | fine |
| Get out at 12 and 22 km/h: small car, auto, motorbike, bus | It stops, and you stand beside it | Stops within 0.7 to 3.2 m and stays there | game | fine |
| Aim and step sideways with a pistol, rifle, shotgun, or minigun | Smooth legs | A knee jumped 28 to 30 cm in one frame as a foot came down | game | fixed |
| Walk and aim far from the old city | An even pace | The hero stopped dead for one step, up to four times a second | game | fixed |
| Creep in a crouch | Feet stay where they are planted | They slid at 0.7 to 1.1 m/s. Now 0.03 at a steady creep | game | fixed |
| Swap pistol, shotgun, rifle, and minigun at a jog | The hand travels to the new weapon | It jumped up to 65 cm in one frame. It moves there in 0.12 s now | game | fixed |
| Hands on a long gun: jog, sprint, stop, turn, crouch, aim, fire | They never leave it | The distance between them does not change | game | fine |
| Stand up from a crouch | No jump | One foot jumps about 30 cm in some tries | game | open |
| Drive at a walker with late key taps: 20 times at 30 km/h, 30 at 50, 20 at 80 | Aim well and you hit most of them | Hit 13, 23, and 10. At 30, six jumped a second early. At 80, four misses were bad aim | game | fine |
| Flee at four stars by car, before and after the change | One in three for a good driver | 0 of 6 got away. Now 2 of 8 by a test driver who crashes often | game, sped up | fixed |
| Flee at five stars by car, before and after | The same | 0 of 6. Now 2 of 8 | game, sped up | fixed |
| Drive through a roadblock at 59 km/h | There is a weak side | Jeeps closed the whole road. Now a light barrier stands in a gap, and it costs the car 1% | game | fixed |
| Hold W for 3 s in a bazaar lane | A relaxed, brisk walk | The hero trotted at 3.7 m/s with elbows out. Now 2.0 m/s within 0.3 s, upright, with arms that swing loose | game | fixed |
| Hold W, then add Shift | A jog that builds into a sprint | Shift jumped to the sprint. Now 3.1 m/s after 0.1 s, 5.2 after 0.7, and 6.3 after 1.2 | game | fixed |
| Hold W and Shift for 20 s | You tire, jog, and sprint again | The sprint lasts 11 s. Then the hero jogs at 3.4 m/s for 2 s and sprints again | game | fine |
| Jog and sprint seen from behind | Arms close to the body, pumping at speed | The old jog held both elbows 12 cm out. The recorded jog keeps them 2 cm out and turns hips against shoulders | game | fixed |
| Walk, press S, then W again | A short turn, no slide sideways | The body swung round in 90 ms while it moved. Now it turns in a quarter second and steps where it faces | game | fixed |
| Sprint and swing the view round | A leaning arc | The path bent at up to 5 radians a second. Now 3.5, with the lean it had | game | fixed |
| Sprint, release W, hold S | Brake, turn, run back | Two braking steps, the body turns, and the run starts again | game | fine |
| Walk and look to the side | The head turns with the view | It looked ahead. Now it follows the view up to 70 degrees when nobody passes | game | fixed |
| Walk and run as Meera | Her own brisk walk, the same jog | Filmed from behind in the lane | game | fine |
| Walk and run up the slope of a lane | The same gait, feet on the ground | As it should, uphill and down | game | fine |
| Walk up and down the steps at Jagdish Chowk, then run up | A foot on each tread | The hero climbs 0.7 m at a walk and 2.1 m at a run, with the level walk and run. No step-climbing motion is recorded | game | fine |
| Hold a steady jog when out of breath | Arms close, an even stride | As it should, at 3.4 m/s | game | fine |

## Fooling About

Played the way a person fools around: into walls, off boats, half a boarding, two keys at once, a menu in the middle of it, and ten minutes of random keys. The picture was recorded 5 times a second, and `tools/watch.js` listed what jumped, sank, or stood inside something.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Dive and look up | Green water all round | Blue sky with clouds under the lake | game | fixed |
| Come up under a boat, or board one from the water, with the view low | The lake stays | The water vanished: a dry bed, the boat hanging overhead, and the hero standing in the air | game | fixed |
| Swim down to the bed of the lake and let go | You come up | You stuck to the bed for good | game | fixed |
| Jump from a speedboat at 60 km/h | You swim | Your own boat ran you over: "A vehicle ran you over". Now it costs 15 points, and you swim after half a second | game | fixed |
| Leave a boat by the steps with its bow over the bank | It floats | It sank to its seats, with the lake inside | game | fixed |
| Stand in the way on the lake road, and at five other busy places | Traffic queues | Vehicles drove into each other: an auto's roof stuck out of a red car. 4.5 pairs at a time over five places together, now 0.9. 87 to 94% of the vehicles keep moving, and the longest wait is 24 s, about as before. `bun tools/traffic.ts` counts it in ten seconds | game, and the real traffic code at speed | fixed |
| Get knocked down and call a taxi before you are up | You step out of it | You arrived invisible, and the body stayed behind | game | fixed |
| Die, and wake up at the hospital | You stand there | No hero for the first second | game | fixed |
| Save in a white car and load | The same car | It came back blue | game | fixed |
| Turn round with your back to a wall | You see yourself | The view ended up in the hero's head. It now slides to the hero's side and looks past them, or climbs where 2 m are free. The hero stayed in the picture against three walls | game | fixed |
| Let the view close in on the hero with a rifle in hand | Both hide, or neither | The body hid and the rifle hung in the air | game | fixed |
| Crouch and aim | The hero kneels in the left third | Only the top of the head showed | game | fixed |
| Climb a ladder on a house with a ledge | A free climb | The hero passed through the ledge, and the view jumped into the wall. Such walls get no ladder now | game | fixed |
| Drive a lorry down a lane with cables | A clear view | Thick cables crossed it. They thin out close to the camera now | game | fixed |
| Drive the jeep down the ghat steps into the lake | A splash | It bounced off a tour boat and stood upright in the air for a second | game | fine |
| Hold the walk key and open the map, lose the focus, open the phone while aiming, pause with the weapon wheel open | You stop, and nothing sticks | As it should | game | fine |
| Quit a mission halfway, go to the title and back, switch hero in a car | You carry on | As it should | game | fine |
| Shops, the cash machine, a home, food, a business: open with E, press keys at random, leave with Escape | You get out again | As it should | game | fine |
| Tractor Tamasha: E at its marker | The start card | It opens, and the race starts | game | fine |
| Walk a camel along a row of shops | It keeps to the street | The rider goes through the awnings, and the view jumps into the shop | game | open |
| Watch the street where the causeway starts at Dudh Talai | Cars on the road | Cars and bikes drove with only their roofs above the tarmac | game | fixed |
| Look for cows and goats near parked vehicles at 22 places | They stand beside them | Two cows and a goat stood inside one. They now walk round | game | fixed |
| Start every story mission from the menu, quit it after 1 to 5 seconds, and walk | Free hands, a free view, nothing left over | As it should, in all of them | game | fine |
| Scan 22 places for people in walls, in vehicles, in each other, or off the ground | None | One parked scooter in a shop's goods, and one person inside a parked jeep at Udaipole | game | open |
| Park across a busy road and wait | They get past | Whoever stood behind your car waited up to a minute. They now hoot, roll back, and go round over the kerb or turn. Of 520 stops behind it, 6 last over 10 s, the longest 16 s | game, and the real traffic code at speed | fixed |
| Get arrested while crouched | You stand at the police station | You came out crouched | game | fixed |
| Crash a helicopter into a house and bail out 12 m up, dig on a platform, walk to the train | Falls, bumps, no odd states | As it should. The 12 m fall costs only 6 points, because the body tumbles | game | fine |
| Shoot beside an auto stand or a row of market carts | The drivers and keepers run | They ran, and a new one appeared on the spot every second, took fright, and ran too. The post now stays empty for 45 s, and nobody takes one while you watch | game | fixed |
| Get arrested while an officer holds your door, then walk on | No old prompts | "An officer has your door" stayed on screen after the release | game | fixed |


## Frame Rate and Input Delay at 1920x960

Measured in the running game at a 60 Hz cap on medium, with real mouse moves every 90 to 130 ms. Delay runs from the mouse event to the moment the graphics card has finished the first picture that shows it.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Stand in the rainy bazaar at night and turn the view | 60 fps, and the view follows the mouse at once | 57 fps with 16 frames over 20 ms in 5 s, and a delay of 70 ms. The card took 14.3 ms of a 13.2 ms allowance. Now 60 fps, no long frame, and 33 ms | game | fixed |
| The same at Fateh Sagar at dusk | The same | 58 fps with 12 long frames, and a delay of 41 ms, 78 ms at worst. Now 60 fps, no long frame, 32 ms, 39 ms at worst | game | fixed |
| The same at Jagdish Chowk and in Bada Bazaar | The same | 60 fps before and after, with a delay of 30 to 34 ms | game | fine |
| Move the mouse once | The very next picture is turned | The camera turned in the frame that read the mouse in 171 of 172 moves. The other one moved the pointer by nothing | game | fine |
| Set the quality to high at Jagdish Chowk | An even rhythm | 47 fps with every fourth frame held for two refreshes, and a delay of 85 ms. Now an even 30 fps at full sharpness, and 57 ms | game | fixed |
| Walk the first 21 s of a new game | No frame over 22 ms | None. The longest took 19 ms | game | fine |
| Drive through the old city for 16 s | No frame over 22 ms | 3 to 6 frames of 23 to 32 ms. One built the new depth shader, which is now built behind the loading screen. The longest one left lays traffic and ground on arrival | game | open |
| Play on the real 75 Hz screen | 75 fps | Not played. The screen was asleep and gave the test window no frames | game | open |
| Turn the view along a row of shops with sarees outside | A clear view | A red saree filled the picture. Cloth now lifts like a curtain within a metre of the lens | game | fixed |
| Wait for a police jeep to stop beside you | The crew gets out | Constables appeared beside the doors in one frame. They now open the doors and climb out, one after the other | game | fixed |
| Old City Auto Dash, driven by the test pilot | The result card | All 15 gates in 4:14, fifth of five | game, sped up | fine |
| Tractor Tamasha to its end, with keys, along the yellow line | A line to the finish | The line stopped at the last bend, 73 m before the finish. It now ends at the finish in every race. Gold, first of four, in 3:36 | game, sped up | fixed |
| Aim beside a bus, on every side of you | The view stays at the shoulder | As it should | game | fine |
| Aim with your back flat against a wall | The hero stays in the picture | The aiming view is too close, and the hero leaves it until you let go | game | open |
| Jog on open ground, release W | A braking step and a settle, feet that hold the ground | The recorded stop plays. Both feet hold within 2 cm for 0.7 s, then one shuffles 7 to 14 cm into the idle stance | game | open |
| Sprint, release W and Shift | The same, over a longer distance | The lean snapped upright in one 60 ms frame. The hero now brakes over 1.16 m and comes upright across 300 ms. A new key after 120 ms gives 2.4 m/s within 150 ms | game | fixed |
| Stand, then press W | A push into the first step | The body tips 4 degrees into its way and sinks 2 cm, with a peak after 150 ms. The key is not delayed | game | fine |
| Stand, then press the opposite way | A turn on the spot, then a walk | The body turned at 12 radians a second. Now 9 while it stands: 1.8 radians in 0.2 s, and 1 m/s after 0.27 s | game | fixed |
| Walk and run up the Jagdish Chowk steps, seen from the side | A lifted, bent knee and a foot on each tread | As it should. The hero climbs 1 m at a walk and 2.5 m at a run | game | fine |
| Frighten the crowd at the foot of the Jagdish Chowk steps | Everyone near you runs or ducks | 13 of 14 people within 12 m ran. One at 5 m, set to cower, stood upright for 1.5 s and looked calm | game | open |
| Release W at a jog, press W, S, or A 150 ms later | The stop breaks off and the hero moves | The stop is gone within 140 ms and the hero moves at 2.7 to 3 m/s | game | fine |

## Played by Hand, First Hour of a New Player

Played with `tools/hand.mjs`: real keys and mouse moves at normal speed, one contact sheet per move, no teleports and no reading of game state to decide what to press.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| New Game, turn round, look for Kaka | You see whom to meet | The ring stood empty and Kaka appeared from nowhere after E. He waits by the ring now, on the side away from the camera | game | fixed |
| Press E in the ring | The scene starts | Nothing happened for 2 s, because a time-lapse of 20 minutes ran first. Gaps under 90 minutes are set at once | game | fixed |
| "Get in Kaka's auto" after the scene | You see where the auto is | It stands 20 m away round a corner. Its arrow was 30 cm tall and hidden by houses, and I searched for 90 s. The arrow shows through houses and grows with distance | game | fixed |
| Stand under the banyan at the start | Leaves near the camera stay out of the way | Half-faded leaves lay as speckles over a quarter of the screen, also in the first scene. They are whole or gone now, with a thin speckled rim | game | fixed |
| Walk along a shop front with an awning, turn the view | The hero stays in the picture | The view climbed over the awning and showed its cloth for 1.3 s. No view from above under a roof now | game | fixed |
| Run into the corner of Haldighati Dhaba, under the end of its awning | The hero stays in the picture | The tin roof covered a third of the screen and the hero down to the chest for 3 s, while he stood stuck on a pillar. The view stands 40 cm to his right, where the awning has ended, so it saw no roof. It tests the line from his head to the lens against awnings now, and takes no view from above when a roof is over him. Replayed with the same keys: the view sits close behind his shoulder and shows the pillar | game | fixed |
| Run under an awning along a lane | The hero stays in the picture | For half a second the awning hides him from the chest down | game | open |
| Walk away from a pillar of the ghat arches | A steady view | The view jumped to straight above the hero for one moment. The view from above is gone: in tight spots it stays low and close behind the shoulder | game | fixed |
| Find the ring again from 60 m away | You see where to go | Only the small map shows it. The ring has no mark you can see over the square, and the banyan hides it | game | open |
| Skip the first scene with Space | You stand ready | One press too many made the hero jump beside Kaka. Space does nothing for 1 s after a scene now | game | fixed |
| Pass a cart with an umbrella | The view stays clear | The umbrella fills the top half of the screen for a moment | game | open |
| Knock a man down in a fist fight | His health bar stays on him | It hung 2 m above him, where his head had been. It sits 75 cm over him now | game | fixed |
| Turn the view round a tree with the trunk between lens and hero | The trunk stays out of the way | Bark filled the screen for half a second, three times in the starting square. Wood now opens up at the lens and on the line to the hero. Replayed at the tree on the ghat: you see the hero through the trunk | game | fixed |
| Walk into heaps of colour powder, cardboard boxes, a parked scooter | They are in the way or give way sensibly | The hero stands inside the heaps, kicks boxes up to chest height, and tips scooters that then lie half in the ground | game | open |
| Hold W into the corner by Haldighati Dhaba | A sensible view | The view ends in a blank nook behind the shop front, with a smeared wall texture | game | open |
| Stand with a wall behind, turn the view | The hero stays in the picture | The hero left the picture. The side view looks further round to him now. Not replayed after that change | game | open |
| Drive Kaka's auto up the lane holding only W | It follows the lane | It does, at 30 km/h, and it feels right. Against a wall, shop boards fill half the screen | game | fine |
| F on the camel in the square | Something happens | The keeper shouts, the camel kneels, throws you after 5 s, the keeper fights you, a constable jokes, one star. The best minute of the hour | game | fine |
| Ride the camel | The view shows the ride | The view sits 8 m back behind a cart umbrella, with two heads at the bottom edge | game | open |
| Punch the keeper four times | A fight you can read | Punches and a kick land and he goes down. Readable | game | fine |
| Run through the arch and off the ghat into the lake | You fall in and swim | You do. Pigeons scatter, the star fades, and you climb out by the steps | game | fine |
| H after the ride | The camel comes | The hero waves and the camel trots over | game | fine |
| Passers-by near the camera | They stay out of the lens | A head or a back fills a quarter of the screen about once a minute | game | open |
| Continue after closing the browser | You carry on | Outside a mission you stand where you stopped, with your health and no stars. Inside the first mission you stand in its ring to start it over | game | fine |
| F on a parked scooter while its owner watches | Theft with a reaction | A notice says someone is calling the police, then one star. A constable runs up, shouts "Haath upar!" and hits you with his stick | game | fine |
| Ride the scooter into a house at 30 km/h | A crash you can read | The scooter tips over, the hero falls off and gets up. It lies dented by the door | game | fine |
| Run into the two women at the dhaba counter | A clear view | A pillar 30 cm from the lens fills over half the screen, and the hero stands inside the women | game | open |
| Continue in the first ring | Kaka stands there | He appears about 3 s after the picture does | game | open |
| Walk into clay pots | They stay or break | They roll away like balls. A change that stops them and keeps kicked boxes on the ground is written and not checked by hand, so it is not in the game | game | open |
| Run along the plinth of Haldighati Dhaba into its crates of colour powder | You step over or round them | The hero runs on the spot for 2.6 s. The crates are 50 cm tall and he steps up 42 cm | game | open |
| Walk into the dark arch of the house on the ghat | You go in, or it looks closed | It looks open and is a wall | game | open |
| Run into the pillar of the painting shop beside Haldighati Dhaba | A clear view | The lens sits inside the shop's goods. Jars and cloth fill the right half of the screen, smeared | game | open |
| Stand beside the end of the dhaba's awning | A clear view | The hero shows, and the tin roof fills the left third of the screen in front of him | game | open |
| Ask a woman a question | She stays to answer | She walks on while her answer is still on the screen | game | open |
| Read the prompt at the auto | The same name as the goal | The goal says "Kaka's auto" and the prompt says "Gangaur Auto" | game | open |
| New Game, find Kaka with no help | You know which way to turn | The game opens facing away from him. 17 to 23 s and four looks round. A mark on the top edge now slides to the side the goal lies on and shows the metres. 8 s | game | fixed |
| Stand at the edge of Kaka's ring | The mark says how far it still is | It read "0 m" from 5 m away, and **E** did nothing. Below 100 m it counts in steps of 5 now | game | fixed |
| Drive through the Jagdish Chowk ring at 33 km/h | The game says what it wants | Nothing happened, and I had to guess that it wants a stop. The goal reads "Stop here" while you roll through, and under 9 km/h counts as stopped | game | fixed |
| Meera gets in at Jagdish Chowk | You know where to drive at once | 14 s of talk with no goal on screen. The goal and 870 m show as she sits down, and the talk runs while you drive | game | fixed |
| The white Durbar rams the auto | You know you are chased and by whom | It comes from behind, so I never saw it in a whole drive. A notice names it and offers **C** to look back | game | fixed |
| Follow the mark through Mewar Square | It leads along the road | It pointed straight through a corner kiosk for 55 s of play. It follows the road 40 m ahead now. Not played again yet | code | fixed |
| Health below 30 in the auto | You see the road | The whole picture turned red with no word why. Only the rim reddens now. Not played again yet | code | fixed |
| Touch a shop step with the auto | It bounces off or climbs | The driven wheels spin with smoke at 0 to 5 km/h, and 0.4 s of steering turns it 5 degrees. 11 times in one drive | game | open |
| Drive up the lane past Aravalli Travels | The auto climbs it | 0 km/h with **W** held on a slope of 16 in 100 where a wall leans in, three times in two runs | game | open |
| Reverse the auto out of a shop front | It backs away at once | 0.7 s of **S** moves it half a metre | game | open |
| Drive beside a wall or under an awning | The auto stays in the picture | The view sat inside awnings, signs, and walls on 12 sheets, and twice lost the auto | game | open |
| Khamma Ghani from New Game to the pass card | One sitting | Three starts, none finished: lost 1.3 km away, then the server stopped, then the browser's time ran out 830 m from Hathi Pol | game | open |

## A Crowd That Behaves

Counts are from `bun tools/crowd.ts`: six places, 57 s each, calm and after shots, three throws of the dice, before and after.

| Played | Should happen | Happened | How | Result |
| --- | --- | --- | --- | --- |
| Stand in a busy street | Nobody walks through anybody | 93 cases a round before, 1 after | fast | fixed |
| Cows and dogs at the kerb | People walk round them | 133 people inside an animal before, 6 after | fast | fixed |
| Traffic in a full bazaar | Drivers brake for people on foot | 49 people run over for no reason before, 0 after | fast | fixed |
| Walk on against a stall, a cart, or a parked scooter | They go round it, or stop | 123 marched on the spot or paced to and fro before, 38 after. Legs now match the way they really cover | fast | fixed |
| Someone steps out of the way of a car, again and again | They stay clear once they are clear | They stepped back in front of the next car, every few seconds | fast | fixed |
| Shots in the street | A mixed reaction | Runners at 3.4 to 6.1 m/s, some down, crouched, behind cover, or filming. Most walk again after 25 s | fast | fine |
| Sprint through a group in the bazaar | They dodge or go down, and others look | Some step aside, two went down, and seven people stared | game | fine |
| Drive fast through crowds with shots | Nobody inside a house | 0 of 6,023 looks | game | fine |
| Bump into a car in traffic at low speed | The driver does something about it | He sat still for 1.5 s and drove on. Most who drive alone now get out, shout, argue for about 8 s, and get back in | game | fixed |
| Crash into traffic at 50 km/h | People react | The riders climb out and run, and passers-by stare | game | fine |
| Shots beside a keeper or a vendor | They take notice | They stood calmly. They duck, cower for about 6 s, and get up. Read from the running game, not judged by eye | game | open |
