# Places

Notes for making each part of the map look like the real Udaipur. Every place lists what makes it recognisable, what the game has now, what is still wrong, and photos to compare against.

## How to Compare

1. Run the dev server, then photograph the places you work on:

   ```sh
   PLACES=gangaur,jagdish bun tools/shoot.mjs tools/shoot_places.mjs
   ```

2. Open the photo next to `claude-scratchpad/shots/place_gangaur.jpg`. Fix what differs, then shoot again.

`places.json` holds the viewpoints. `from` and `to` are x, z, and height above the ground or the lake. Many match the position recorded in a photo, whose Commons page number is in `photo`.

The photos are references only. None of them are in the repo unless `README.md` lists them. Never copy images from Google Maps, Street View, or Esri.

For street fronts, Mapillary street photos are the main reference. They are CC BY-SA 4.0, so credit the contributor beside each one. A copied house gets an entry in `src/world/fronts.ts` with its wall colour, floors, and upper-floor form.

## Where the Shapes Come From

- **Outlines and heights** of ordinary buildings come from Google Open Buildings, measured from space. Heights match known towers in the city to within 3 m.
- **Uses** such as hotel, school, or hospital come from OpenStreetMap.
- **Ground colour** comes from a Sentinel-2 mosaic of 2016.
- **Famous places** are modelled by hand in `src/world/landmarks/`, from photos and from the measured plan.

## City Palace, Lake Front

**Recognise it by:** A cliff of masonry about 250 m long that steps up and down. From north to south: a cream service range on the slope, a sheer rain-stained wall almost 40 m above the lake with trees on top, a block of small square windows, then the queens' palace with ribbed towers and three crowded upper floors. A pale yellow hotel range stands at the water in front, and domed pavilions line the roofs.

**In the game:** Plan follows the measured outline, and heights follow the photo from Ambrai.

| Part, north to south | z | Roof | What shows from the lake |
| --- | --- | --- | --- |
| North range and white palace | -147 to -104 | 622 and 634 | Cream floors with deep eaves, two domed towers above |
| Wall under Badi Mahal | -104 to -34 | 628 | Five grey ledges, worn plaster and bare stone from a photo of the real wall, two rows of balconies from the same photo, garden trees |
| Boat houses | -104 to -34 | 597 to 602 | Worn arcades at the water |
| Garden palace gallery, on the old palace roof | -128 to -80 | 644 | A long gallery with four domed kiosks |
| Glazed gallery and square-window block | -34 to 8 | 627 and 630 | Two glazed floors, then four floors of small square windows from the photo |
| Queens' palace (Zenana) | 8 to 92 | 638 | A sheer stained wall, one row of arched windows, two lattice floors on brackets, six ribbed towers, the widest with a pavilion |
| White end block | 92 to 107 | 631 | Three domes, rust at the foot |
| Hotel range at the water | -32 to 78 | 613 | Four floors of paired arched windows, domed bays, a striped awning, a white terrace arcade, a canopy over the restaurant |
| Fateh Prakash | 134 to 182 | 630 | Five arcaded floors, a middle tower, and four domed corner towers up to 642 |
| Shiv Niwas and its round tower | 186 to 280 | 618 | Four floors in a crescent |

The great wall, the queens' palace, the square-window block, and the upper floors of the north range wear crops of two photos, baked as `WALL_A` to `WALL_C`, `WALL_TOP_A` and `_B`, `QUEENS_A` and `_B`, and `RANGES`. `skin()` in `lakefront.ts` lays each crop over the real shape of the wall, so towers and balconies stand out where the photo shows them. Other stains are painted into the mesh by wall position.

**Still wrong:** The photographed walls are soft from closer than 15 m, because the photos hold 11 to 15 pixels a metre. Their windows stay dark at night, and the shadows in them do not move with the sun. The north range shows only its top two floors from the photo, because trees hide the rest. The hotel range lacks its recessed middle with two kiosks. The second canopied restaurant south of the hotel range is missing.

**Viewpoints:** `citypalace_lake`, `citypalace_ambrai`, `citypalace_boat`, `citypalace_north`, `shivniwas`

**Photos:**

- [20191207 City Palace, Udaipur, 1422 7187](https://commons.wikimedia.org/wiki/File:20191207_City_Palace,_Udaipur,_1422_7187.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [20191207 City Palace, Udaipur 1701 7325](https://commons.wikimedia.org/wiki/File:20191207_City_Palace,_Udaipur_1701_7325.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [20191207 Pałac Miejski w Udajpurze 1412 7159](https://commons.wikimedia.org/wiki/File:20191207_Pa%C5%82ac_Miejski_w_Udajpurze_1412_7159.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [20191207 Lake Pichola, City Palace, Udaipur, 1516 7254](https://commons.wikimedia.org/wiki/File:20191207_Lake_Pichola,_City_Palace,_Udaipur,_1516_7254.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [Shiv Niwas Palace, Udaipur, 20191207 1408 7142](https://commons.wikimedia.org/wiki/File:Shiv_Niwas_Palace,_Udaipur,_20191207_1408_7142.jpg) (Jakub Hałun, CC BY-SA 4.0)

## City Palace, Gates and Courts

**Recognise it by:** Tripolia with three cusped arches, a gallery of small pillars, and gilded domes. Manek Chowk with lawns, lamps, and a paved path. The high balconied front with octagonal towers.

**In the game:** Badi Pol, Tripolia, Manek Chowk, its shops, Mor Chowk, and Laxmi Chowk are open to walk through. Tripolia has its deep eave, pierced parapet, corner towers, striped drive, and lantern posts. The main front follows the photos: a sheer wall with ledges, a dark marble door under a gold sun, a hanging bay, and an arcaded range to the south. Three peacock mosaics hang in Mor Chowk.

**Still wrong:** The drive does not climb as steeply as the real ramp. The inside of Badi Pol is plain. The front on Manek Chowk now carries rain runs under its mouldings, but no fallen plaster.

**Viewpoints:** `tripolia`, `citypalace_manek`, `morchowk`, `badipol`

**Photos:**

- [Entry gate of City palace (Udaipur)](https://commons.wikimedia.org/wiki/File:Entry_gate_of_City_palace_(Udaipur).jpg) (Kshitiz Sikka, CC BY-SA 4.0)
- [*Palace with the Tripolia Gate, Udaipur, a photo from c.1910](https://commons.wikimedia.org/wiki/File:*Palace_with_the_Tripolia_Gate,_Udaipur,_a_photo_from_c.1910.jpg) (Unknown authorUnknown author, Public domain)
- [City Palace, Udaipur, 20191207 0534 6970](https://commons.wikimedia.org/wiki/File:City_Palace,_Udaipur,_20191207_0534_6970.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [Peacock mosaic at Mor Chowk, Udaipur City palace, Rajasthan](https://commons.wikimedia.org/wiki/File:Peacock_mosaic_at_Mor_Chowk,_Udaipur_City_palace,_Rajasthan.jpg) (Sujay25, CC BY-SA 3.0)

## Jagdish Temple

**Recognise it by:** A high platform with a steep flight of steps between stone elephants. A three-storey pillared hall, then a tall ribbed spire. A small open shrine for Garuda faces it.

**In the game:** The steps, elephants, corner shrines, hall, spire, and Garuda shrine are in place. The plinth is whitewashed marble with shops under its terrace, as in the photos. The hall has carved balconies and a stepped bell roof, and the spire shows above it from the steps. Carved bands of dancers and elephants wrap the walls.

**Still wrong:** The bands repeat one carved sheet. The brass railings on the steps are missing.

**Viewpoints:** `jagdish`, `jagdish_court`

**Photos:**

- [Inside the premise of Lord Jagdish Temple](https://commons.wikimedia.org/wiki/File:Inside_the_premise_of_Lord_Jagdish_Temple.jpg) (Prateek Kumawat, CC BY-SA 4.0)
- [Jagdish temple, Udaipur](https://commons.wikimedia.org/wiki/File:Jagdish_temple,_Udaipur.jpg) (Tarunima.t, CC BY-SA 4.0)
- [Jagdeesh Mandir](https://commons.wikimedia.org/wiki/File:Jagdeesh_Mandir.jpg) (Puneet Sharma, CC BY-SA 3.0)
- [Jagdish Temple Udaipur 1949](https://commons.wikimedia.org/wiki/File:Jagdish_Temple_Udaipur_1949.jpg) (Photo Division, Government of India, Public domain)

## Jagdish Chowk and Bada Bazaar

**Recognise it by:** A tight junction of lanes below the temple, two to four storeys, with cloth, puppets, and leather hung outside every shop.

**In the game:** Real plots, heights, and lanes. Every wall that faces a lane or a square has shops or doors, not only the first one. Upper floors take one of five forms: long balconies on stone brackets with iron or pierced stone rails, single jharokhas, overhanging storeys, arcades, or shuttered windows under stone hoods. Shutters are sea green, sky blue, or red. Elephants and riders face each other across many doors, copied from paintings in the city. Cloth sellers hang patchworks and mandalas over their shops. Lanes are patched grey tarmac without kerbs or lines, with cables, banners, and rows of parked scooters.

Eleven houses round Jagdish Chowk copy the Mapillary photos in colour, floors, windows, shop order, and roofs. Clockwise from the temple steps: a long weathered cream house with arches on the left and dark windows under a tin eave. Two white houses up Jagdish Temple Road. A five-storey pale yellow hotel with cream balconies, rows of teal arched windows, and a dome with two kiosks on the roof. A pale blue haveli. Worn ochre houses with green windows. Low shops under tin sheets, then a pale green house with a black iron balcony. Three brass handrails climb the temple steps. Autos wait by a terracotta fence, motorbikes and scooters line the walls, and bollards, handcarts, a tea stall, power cabinets, and painted adverts fill the edges.

Another 454 houses carry what the street photos show of them: floors, paint, the order of shops and doors, window and balcony type on each floor, and roof things. They line Jagdish Temple Road and Bada Bazaar to the clock tower, Mothi Chowta, Mochiwada, Gangaur Ghat, Lal Ghat, City Palace Road, Bhatiyani Chotta, Hathi Pol, and the west bank from Chandpole to Ambrai. Each one is a line in `src/world/houses.ts`, in a notation that `src/world/fronts.ts` explains. Old walls show soot under every ledge, long rain streaks, older coats of paint, and patches of bare brick. Half of the tin sheets on roofs have rusted. Steel poles carry six to nine sagging cables along every old-city lane, with drops to the houses. All shop boards are fictional.

Old-city ground follows the photos of the chowk. Four kinds of worn tarmac follow each other along every lane, with repairs in several greys edged with tar, a cement pipe trench, crazed and broken spots, oil stains, and the rest of a painted crossing. One sheet of tarmac covers the chowk from wall to wall. Open ground beside the lanes is worn tarmac and grit, with old slabs showing through in patches. Iron manholes, drain gratings, cement covers, and valve boxes sit in the road. An open drain with loose slabs, broken kerb stones, dust, and leaves run along both walls.

Houses come in three ages: a fifth newly painted, a third neglected with bare brick, and the rest between. Two in five tin shades have rusted through. Tarpaulins sag between ropes, boards are new, faded, or chipped to rusty tin, and half of the posters are torn.

**Still wrong:** About 270 photographed fronts found no matching wall on the map and keep the generated look, most of them along Mochiwada. Windows, doors, and boards come from a stock of 22 window types and 72 boards, so small details differ. The drain is painted on the ground, so a wheel can't drop into it.

**Viewpoints:** `jagdish_chowk`, `jagdish_chowk_lane`, `badabazaar`, `badabazaar_shops`

**Photos:**

- [Mapillary 3974941249251733](https://www.mapillary.com/app/?pKey=3974941249251733), one of 19 frames turned round the chowk from the temple steps (shlublu, 2017, CC BY-SA 4.0)
- [Mapillary 2549993535294698](https://www.mapillary.com/app/?pKey=2549993535294698), Jagdish Temple Road towards the chowk (shravan91, 2016, CC BY-SA 4.0)
- [20191207 Lake Pichola, Udaipur, 1652 7315](https://commons.wikimedia.org/wiki/File:20191207_Lake_Pichola,_Udaipur,_1652_7315.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [20191207 Lake Pichola, City Palace, Udaipur, 1516 7254](https://commons.wikimedia.org/wiki/File:20191207_Lake_Pichola,_City_Palace,_Udaipur,_1516_7254.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [IN Udaipur 0906 (18)](https://commons.wikimedia.org/?curid=126979677) (the chowk from the temple steps at night)
- [Udaipur (4446229698)](https://commons.wikimedia.org/?curid=52535925) (CC BY-SA 2.0)
- [UdaipurShops-SDIM1945](https://commons.wikimedia.org/?curid=19362117) (CC BY-SA 3.0)
- [Rue d'Udaipur (1)](https://commons.wikimedia.org/?curid=84807316) (Bada Bazaar)
- [20191207 Cow on a street of Udaipur 0837 7129](https://commons.wikimedia.org/wiki/File:20191207_Cow_on_a_street_of_Udaipur_0837_7129.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [Lake Pichola at sunset, Udaipur, Rajasthan, India](https://commons.wikimedia.org/wiki/File:Lake_Pichola_at_sunset,_Udaipur,_Rajasthan,_India.jpg) (UnpetitproleX, CC BY-SA 4.0)

## Gangaur Ghat and Bagore ki Haveli

**Recognise it by:** Three tall cusped arches, two storeys of balconies with three roof pavilions, an eight-sided bastion in grey stone, and the haveli with its long carved gallery.

**In the game:** The paving lies 1.2 m above the lake with steps into the water. The gate has three tall cusped arches, iron balconies over a tiled band, and three open pavilions that rise past its battlements. The bastion is pale grey stone. The haveli has its dark carved gallery and the painted procession along its foot.

The way to the gate is a small square, 26 by 18 m, where the story starts. Tarmac runs right up to its walls, and a mast with a ring of floodlights stands beside it, both as in a photo of the street side of the gate. An old banyan stands on a stone platform with a saffron flag. Round it are a wall shrine, a tea stall, a fruit cart, flower baskets, two upturned boats, parked scooters, and the haveli's garden wall with trees behind. Fifteen invented houses in `src/world/infill.ts` fill the slope east of the haveli, which the map left as 35 by 85 m of bare paving, with a footpath between them. Old houses paint one of five pictures beside their doors, and no picture repeats within 60 m.

**Still wrong:** The street side of the gate has plain windows where the real one has a colonnade. The tiles are plain bands of colour. The fifteen houses on the slope are invented, because no open photo shows them. The door pictures are an elephant, a horse, and three court scenes. Camel, peacock, parrots, lotus, and wedding greetings still need painted textures.

**Viewpoints:** `gangaur`, `gangaur_street`, `bagore`

**Photos:**

- [Udaïpur-VPL 05-Gangaur ghâts-20131013](https://commons.wikimedia.org/wiki/File:Uda%C3%AFpur-VPL_05-Gangaur_gh%C3%A2ts-20131013.jpg) (Daniel VILLAFRUELA, CC BY-SA 3.0)
- [Ghanghor Ghat](https://commons.wikimedia.org/wiki/File:Ghanghor_Ghat.jpg) (Ccchatty12, CC BY-SA 4.0)
- [Beautiful Bagore Ki Haveli](https://commons.wikimedia.org/wiki/File:Beautiful_Bagore_Ki_Haveli.jpg) (Sharvarism, CC BY-SA 4.0)
- [20191207 Gangaur Ghat and Bagore Ki Haveli, Udaipur 1524 7266](https://commons.wikimedia.org/wiki/File:20191207_Gangaur_Ghat_and_Bagore_Ki_Haveli,_Udaipur_1524_7266.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [Udaipur, Lal ghat (9710319787)](https://commons.wikimedia.org/?curid=47414437) (the gate and bastion, straight on)
- [The Gangaur Ghat](https://commons.wikimedia.org/?curid=159369721) (the painted wall of the haveli)
- [Szczyt bramy do ghatu Gangaur w Udajpurze](https://commons.wikimedia.org/?curid=94106876) (the pavilions and tiles close up)

## Lal Ghat, Hanuman Ghat, and Ambrai

**Recognise it by:** White and cream houses that climb in steps from the water, domed kiosks standing in the lake, and big trees on the ghats.

**In the game:** Every mapped building keeps its real outline and height. `tools/lake_row.ts` adds 22 invented houses where the satellite outlines leave a gap of up to 45 m in the row at the water. Longer open stretches stay open, because they are ghats and gardens.

A wall over the lake is built house by house in `src/world/lakeside.ts`. A wall longer than 12 m becomes a row of houses 6 to 10 m wide, each with its own limewash, and four in ten stand a storey taller. Every house has one window to a room, bay towers that stand out 0.95 m on carved brackets with an eave at each floor, and a kiosk or dome on most towers. Close up you also see air conditioners, rainwater pipes with their streaks, and a moulded band at every floor. A house within 7 m of the water stands on a storey of dressed stone, and the bank in front of it is a sheer wall instead of steps. Distant houses keep the same bays and windows.

Four texture layers serve the lake only: a veranda with pale shade, two bay-tower faces with green and white leaves, and a green-shuttered window. Rows of dark arches are left to the palaces. The 20 hand-written hotels keep a veranda on one floor in three, and their far versions show every floor.

Mohan Mandir, the pavilion on its own rock north of Gangaur Ghat, is a long yellow sandstone arcade round a walled room, with a kiosk at each corner.

Hills keep their real heights, checked against the elevation tiles: Sajjangarh rises 3 degrees over the west bank. `tools/build_map.py` cuts gullies into open slopes, because the elevation tiles are too coarse to hold them. Thorn scrub shows as dark clumps on slopes past the reach of the drawn trees.

**Still wrong:** Only the tall cream hotel at Hanuman Ghat copies its real front. East of the water between Lal Ghat and the City Palace, the map leaves 5 to 10 m of ghat between the lake and the houses, where the real houses rise from the water. Houses on the slope behind the first row keep the older street fronts. Real banks have more old trees between the houses. Mohan Mandir follows one photo from the east.

**Viewpoints:** `lalghat`, `lalghat_near`, `hanumanghat`, `ambrai`, `lake_boat`, `lake_lalghat`, `lake_ambrai`, `lake_west`, `lake_west_boat`, `lake_jagmandir`, `lake_terrace`, `mohanmandir`

**Photos:**

- [Hotels in Udaipur - panoramio](https://commons.wikimedia.org/?curid=56231356) (Hanuman Ghat across the lake, CC BY-SA 3.0)
- [Entrance Gate of the Gangaur Ghat](https://commons.wikimedia.org/wiki/File:Entrance_Gate_of_the_Gangaur_Ghat.jpg) (Sharvarism, CC BY-SA 4.0)
- [City of lakes](https://commons.wikimedia.org/wiki/File:City_of_lakes.jpeg) (Meenal2107, CC BY-SA 3.0)
- [Commons 32183715](https://commons.wikimedia.org/?curid=32183715), the west bank with Sajjangarh behind it
- [Commons 51500028](https://commons.wikimedia.org/?curid=51500028), Hanuman Ghat from the footbridge side
- [Commons 8719434](https://commons.wikimedia.org/?curid=8719434), bays and steps at Lal Ghat
- [Commons 94131291](https://commons.wikimedia.org/?curid=94131291), a domed kiosk in the lake and stained stone walls
- [Commons 76312270](https://commons.wikimedia.org/?curid=76312270), the gullied brown hills behind the Lake Palace
- [Moonrise over the women's ghat, by Lake Pichola, Udaipur](https://commons.wikimedia.org/wiki/File:Moonrise_over_the_women%27s_ghat,_by_Lake_Pichola,_Udaipur.jpg) (tommy, CC BY-SA 2.0)
- [Udaipur-panorama 2005-05-15](https://commons.wikimedia.org/wiki/File:Udaipur-panorama_2005-05-15.jpg) (Nomo michael hoefner http://www.zwo5.de, CC BY-SA 2.5)

## Daiji Footbridge and Chandpole

**Recognise it by:** A row of brick-edged arches on stone piers, an iron railing, and lamp posts. Chandpole is a white gate with two round towers.

**In the game:** Both bridges have arches, piers, and railings. The footbridge has lamp posts. Both gates are modelled.

**Still wrong:** The bank beside Chandpole is plain.

**Viewpoints:** `daiji`, `chandpole`

**Photos:**

- [Udaïpur-VPL 07-Chand Pol footbridge-20131013](https://commons.wikimedia.org/wiki/File:Uda%C3%AFpur-VPL_07-Chand_Pol_footbridge-20131013.jpg) (Daniel VILLAFRUELA, CC BY-SA 3.0)
- [Footbridge over Lake Pichola - panoramio](https://commons.wikimedia.org/wiki/File:Footbridge_over_Lake_Pichola_-_panoramio.jpg) (Richard Horvath, CC BY-SA 3.0)
- [Bridge, Udaipur, Rajasthan](https://commons.wikimedia.org/wiki/File:Bridge,_Udaipur,_Rajasthan.jpg) (R. M.  Calamar from Brooklyn, New York, , CC BY 2.0)
- [Pont à Udaipur (3)](https://commons.wikimedia.org/wiki/File:Pont_%C3%A0_Udaipur_(3).jpg) (Ji-Elle, CC BY-SA 4.0)

## Lake Palace

**Recognise it by:** A long, low, white palace that fills its island. Two storeys with paired windows, flat roofs, and a few small domes. A tall block, a sheer white wall, and a big round banyan stand at the south end.

**In the game:** All of that, with a tide mark on the quay.

**Still wrong:** The courts are guessed from the measured plan. All three are open on foot from the jetty.

**Viewpoints:** `lakepalace`, `lakepalace_east`

**Photos:**

- [City Palace Udaipur aryagraphy](https://commons.wikimedia.org/wiki/File:City_Palace_Udaipur_aryagraphy.jpg) (Kiran arya, CC BY-SA 4.0)
- [Gangaur Ghat 2](https://commons.wikimedia.org/wiki/File:Gangaur_Ghat_2.jpg) (Akbarzoda, CC BY-SA 4.0)
- [Lake Palace Udaipur (5581488764)](https://commons.wikimedia.org/wiki/File:Lake_Palace_Udaipur_(5581488764).jpg) (Nico Crisafulli from USA, CC BY 2.0)
- [Udaïpur-VPL 01-Jag Niwas-20131013](https://commons.wikimedia.org/?curid=30722091) (Daniel VILLAFRUELA, CC BY-SA 3.0)
- [The TAJ Lake Palace, Udaipur](https://commons.wikimedia.org/wiki/File:The_TAJ_Lake_Palace,_Udaipur.jpg) (Vishsd, CC BY-SA 4.0)

## Jag Mandir

**Recognise it by:** The domed Gul Mahal in yellow sandstone, a row of stone elephants at the water, white arcades, and thick trees.

**In the game:** Gul Mahal, the elephants on plastered blocks, the arcades with red and white curtains, the garden, and landing steps are modelled.

Two garden courts with clipped hedges lie east and west of Gul Mahal, and grass panels line the north walk.

**Still wrong:** The layout of the courts is a guess. The real island also has restaurant wings that are missing here.

**Viewpoints:** `jagmandir`

**Photos:**

- [Dusk Over Lake Pichola - panoramio](https://commons.wikimedia.org/wiki/File:Dusk_Over_Lake_Pichola_-_panoramio.jpg) (Richard Horvath, CC BY-SA 3.0)
- [Jagmandir, Lake Pichola, Udaipur](https://commons.wikimedia.org/wiki/File:Jagmandir,_Lake_Pichola,_Udaipur.jpg) (Sandy1950, CC BY-SA 4.0)
- [India-7020 - Flickr - archer10 (Dennis)](https://commons.wikimedia.org/wiki/File:India-7020_-_Flickr_-_archer10_(Dennis).jpg) (Dennis G. Jarvis, CC BY-SA 2.0)
- [Jag Mandir in Lake Pichola, Udaipur - panoramio](https://commons.wikimedia.org/?curid=54415514) (jokertrekker, CC BY 3.0)
- [Jag Mandir Palace 02](https://commons.wikimedia.org/wiki/File:Jag_Mandir_Palace_02.jpg) (Antoine Taveneaux, CC BY-SA 3.0)

## Doodh Talai, Karni Mata, and the Ropeway

**Recognise it by:** A small square lake with a walled garden, a steep scrub hill, green gondolas, and a white temple at the top. People watch the sun set over Lake Pichola from the ridge.

**In the game:** The white pavilion with three ribbed domes stands in the lake under the hill, with steps from the hill road. A tall jet plays in the middle. The hill, ropeway, and stations are modelled. The temple stands on a whitewashed terrace with a spire, a domed hall, and saffron flags, and no ordinary houses crowd it. A round railed terrace with benches at the north end of the ridge is the sunset point.

**Still wrong:** The hill has fewer trees than the photos show. The musical fountain garden is plain. The temple lacks its painted lions and the carved marble of the new shrine.

**Viewpoints:** `dudhtalai`, `dudhtalai_road`, `karnimata`, `karnimata_sunset`

**Photos:**

- [Introducing Udaipur's latest Ropeway at Neemach Mata temple near fateh](https://commons.wikimedia.org/wiki/File:Introducing_Udaipur%27s_latest_Ropeway_at_Neemach_Mata_temple_near_fatehsagar_lake.png) (Abhz79, CC BY-SA 4.0)
- [Way to the god ( no special effects)](https://commons.wikimedia.org/wiki/File:Way_to_the_god_(_no_special_effects).jpg) (Kartik Chhajed, CC BY-SA 4.0)
- [DoodhTalaiLakeEvening](https://commons.wikimedia.org/wiki/File:DoodhTalaiLakeEvening.jpg) (Vishal0soni at English Wikipedia, CC BY-SA 4.0)
- [KarniMata SideRoof](https://commons.wikimedia.org/wiki/File:KarniMata_SideRoof.jpg) (Vishal0soni at English Wikipedia, CC BY 4.0)
- [Doodh Talai Lake (51731096664)](https://commons.wikimedia.org/?curid=119726256) (the pavilion across the water)
- [Udaipur view from ropeway](https://commons.wikimedia.org/?curid=87568826) (the lake, wall, and jet from above)

## Gulab Bagh and Saraswati Library

**Recognise it by:** A large old park with neem and palm avenues, a lotus pond with railings, a toy train, and the old Victoria Hall that is now the library.

**In the game:** The library stands on its mapped outline. The park has trees placed from satellite greenness.

**Still wrong:** No photo of the library was found, so its front is a guess in the style of its time. The toy train, bird park, and Kamal Talai railings are missing.

**Viewpoints:** `saraswati`

**Photos:**

- [Fb nks](https://commons.wikimedia.org/wiki/File:Fb_nks.jpg) (Nittukumar, CC BY-SA 4.0)
- [GulabBagh Entrancec](https://commons.wikimedia.org/wiki/File:GulabBagh_Entrancec.jpg) (Vishal0soni at English Wikipedia, CC BY 4.0)
- [LuvKushRailwayStation](https://commons.wikimedia.org/wiki/File:LuvKushRailwayStation.jpg) (Vishal0soni at  Wikipedia, CC BY-SA 4.0)
- [NavlakhaMahal](https://commons.wikimedia.org/wiki/File:NavlakhaMahal.jpg) (Vishal Soni, Public domain)

## Clock Tower

**Recognise it by:** Two storeys of dark weathered stone with deep eaves, a carved balcony, and open arches. Above them stands a white tower with four clocks under three tiers of dark timber eaves.

**In the game:** The base is grey stone with a balcony round its upper storey. Two arches hold jewellers' counters under boards with invented names. The white tower has a dark balcony below the clocks and three stepped eaves above them.

**Still wrong:** The wires that hang from the real tower are missing. The shops round the square are generic bazaar fronts.

**Viewpoints:** `clocktower`

**Photos:**

- [1887 Clock Tower by Pannalal at Udaipur](https://commons.wikimedia.org/wiki/File:1887_Clock_Tower_by_Pannalal_at_Udaipur.jpg) (Pratap Singh Mehta, CC BY-SA 4.0)
- [Clock Tower, Udaipur - panoramio](https://commons.wikimedia.org/wiki/File:Clock_Tower,_Udaipur_-_panoramio.jpg) (yamarhythm, CC BY 3.0)
- [Street-udaipur](https://commons.wikimedia.org/wiki/File:Street-udaipur.jpg) (Paper Jewels, CC BY 4.0)

## City Gates

**Recognise it by:** Hathi Pol is a square gate tower between battlemented walls. The others are pairs of round bastions with a pointed gate between them.

**In the game:** All seven gates stand in place, and their roads run clear. Hathi Pol is a square tower with battlements over its passage, and a small tank with a fountain in front. Delhi Gate has a painted frame round its arch. Suraj Pol stands between bastions with flat ribs and small windows, behind a half-round garden with one tall tree. All three have a row of small alcoves above the arch and worn tarmac around them. Short stretches of the old wall stand beside Hathi Pol and Suraj Pol, up to the first house or road. Street trees keep off the squares in front of Delhi Gate and Suraj Pol, so both show from the road.

**Still wrong:** No open photo of Delhi Gate or Suraj Pol was found. Their details follow the written heritage records below, and their colours are guesses.

**Viewpoints:** `hathipol`, `delhigate`, `surajpol`, `udaipol`, `kishanpol`

**Photos:**

- [Front view of the Hathi Pol, Udaipur](https://commons.wikimedia.org/wiki/File:Front_view_of_the_Hathi_Pol,_Udaipur.jpg) (Baudesson, O.S., Public domain)
- [India impressions, with some notes of Ceylon during a winter tour, 190](https://commons.wikimedia.org/wiki/File:India_impressions,_with_some_notes_of_Ceylon_during_a_winter_tour,_1906-7_(microform)_(1907)_(14779427031).jpg) (Internet Archive Book Images, No restrictions)
- [Heritage record RJ/Udp-244, Suraj Pole](https://ignca.gov.in/asi_reports/rjudp244.pdf) (text only)
- [Heritage record RJ/Udp-455, Hati Pole](https://ignca.gov.in/asi_reports/rjudp455.pdf) (text only)
- [Heritage record RJ/Udp-456, Delhi Gate](https://ignca.gov.in/asi_reports/rjudp456.pdf) (text only)
- [A dream-like view of a royal procession in Udaipur](https://commons.wikimedia.org/wiki/File:A_dream-like_view_of_a_royal_procession_in_Udaipur.jpg) (Marius Bauer, Public domain)

## Bapu Bazaar

**Recognise it by:** A wide shopping road with continuous three-storey shops and big printed boards.

**In the game:** Real plots with narrow shop houses of two to four storeys, each with its own paint, windows, shades, and boards. The same kind of houses line Nehru Bazaar and the squares at Hathi Pol, Delhi Gate, and Surajpole. Two painted lines mark a parking strip down the middle of the road, with rows of six two-wheelers and gaps to cross. Traffic passes on both sides.

**Still wrong:** No open photo was found, so 172 houses are invented from descriptions of the bazaar. The shop fronts stand 6 to 10 m from the centre line, so the road keeps its mapped width of 11 m.

**Viewpoints:** `bapubazaar`

**Photos:**

- [India (Udaipur) Indian women with traditional dress in the bazaar (321](https://commons.wikimedia.org/wiki/File:India_(Udaipur)_Indian_women_with_traditional_dress_in_the_bazaar_(32122738353).jpg) (Güldem Üstün from Istanbul, TURKEY, CC BY 2.0)
- [India impressions, with some notes of Ceylon during a winter tour, 190](https://commons.wikimedia.org/wiki/File:India_impressions,_with_some_notes_of_Ceylon_during_a_winter_tour,_1906-7_(microform)_(1907)_(14779427031).jpg) (Internet Archive Book Images, No restrictions)

## Ambamata and Swaroop Sagar

**Recognise it by:** Low houses around a white temple, and a small lake with a road along one side.

**In the game:** Real houses, shoreline, and road.

**Still wrong:** The Ambamata temple uses the generic temple model.

**Viewpoints:** `ambamata`, `swaroopsagar`

**Photos:**

- [Image R4](https://commons.wikimedia.org/wiki/File:Image_R4.jpg) (Quinoli, CC BY-SA 4.0)
- [JagdishTemple-Udaipur-Rajasthan JM34](https://commons.wikimedia.org/wiki/File:JagdishTemple-Udaipur-Rajasthan_JM34.jpg) (Jmadhu, CC BY-SA 4.0)
- [Udaipur, Ahar, cenotaphs (9710634777)](https://commons.wikimedia.org/wiki/File:Udaipur,_Ahar,_cenotaphs_(9710634777).jpg) (Arian Zwegers from Brussels, Belgium, CC BY 2.0)
- [Udaipur, India, Architecture of the Udaipur City Palace](https://commons.wikimedia.org/wiki/File:Udaipur,_India,_Architecture_of_the_Udaipur_City_Palace.jpg) (Vyacheslav Argenberg, CC BY 4.0)

## Fateh Sagar Paal

**Recognise it by:** A straight dam road with an ornate teal railing, white kiosks over the water, and blue sluice gates.

**In the game:** The dam is a paved promenade with white posts, teal railings, lamps, and kiosks over the water. Five blue sluice gates stand halfway, with a stepped spillway behind them. Snack stalls line both ends. The lakeside road under Moti Magri runs on an embankment with a stone parapet.

**Still wrong:** The dam is a footpath in the map, so nobody drives on it.

**Viewpoints:** `fatehsagar_pal`, `fatehsagar_sluice`, `fatehsagar_road`, `fatehsagar_view`

**Photos:**

- [Fateh Sagar Lake Udaipur Rajasthan](https://commons.wikimedia.org/wiki/File:Fateh_Sagar_Lake_Udaipur_Rajasthan.jpg) (PQRS22, CC BY-SA 4.0)
- [Fatah sagar udaipur boat in lake](https://commons.wikimedia.org/wiki/File:Fatah_sagar_udaipur_boat_in_lake.jpg) (Bhartiya00, CC BY-SA 4.0)
- [Delhi-Rajasthan 8-6-12 to 12-6-12 282](https://commons.wikimedia.org/wiki/File:Delhi-Rajasthan_8-6-12_to_12-6-12_282.JPG) (Guptaele, CC BY-SA 4.0)
- [Fateh Sagar Lake, Udaipur, Rajasthan 313001, India - panoramio](https://commons.wikimedia.org/wiki/File:Fateh_Sagar_Lake,_Udaipur,_Rajasthan_313001,_India_-_panoramio.jpg) (Blue cab, CC BY 3.0)

## Nehru Park and the Solar Observatory

**Recognise it by:** An island garden with a stone wall, corner kiosks, and tall royal palms. A white domed tower on its own rock.

**In the game:** Both islands are modelled with their trees.

**Still wrong:** The restaurant boat is missing.

**Viewpoints:** `nehrupark`, `observatory`

**Photos:**

- [Delhi-Rajasthan 8-6-12 to 12-6-12 262](https://commons.wikimedia.org/wiki/File:Delhi-Rajasthan_8-6-12_to_12-6-12_262.JPG) (Guptaele, CC BY-SA 4.0)
- [Feral pigeons on a boat, Udaipur, India](https://commons.wikimedia.org/wiki/File:Feral_pigeons_on_a_boat,_Udaipur,_India.jpg) (Gannu03, CC BY-SA 4.0)
- [Lake Fateh Sagar](https://commons.wikimedia.org/wiki/File:Lake_Fateh_Sagar.jpg) (Pixelstitch, CC BY-SA 4.0)
- [S1110620](https://commons.wikimedia.org/wiki/File:S1110620.jpg) (Ayushbhandari, CC BY-SA 4.0)

## Moti Magri

**Recognise it by:** A dark bronze rider on a tall white marble plinth with black relief panels and a golden sun, on a wooded hill 42 m above the lake. A plaza of grey and white marble squares ends at a white pavilion. West of the statue stand the broken rubble walls of Moti Mahal.

**In the game:** The rider, plinth, sun, pool, and steps are modelled, and no tree stands between the approach and the statue. The chequered plaza runs east from the platform to an eight-sided white pavilion between lamp posts. The ruin stands west of the statue behind a lawn, with a red stone path between hedges and 44 chairs for the evening show.

**Still wrong:** The positions of the plaza and the ruin on the hill are estimates, because no open plan was found. The ruin is made of plain blocks without arches or niches. The Hall of Heroes is an ordinary building.

**Viewpoints:** `motimagri`, `motimagri_plaza`, `motimahal`

**Photos:**

- [Statue of Maharana Pratap of Mewar, commemorating the Battle of Haldig](https://commons.wikimedia.org/wiki/File:Statue_of_Maharana_Pratap_of_Mewar,_commemorating_the_Battle_of_Haldighati,_City_Palace,_Udaipur.jpg) (Ankur P, CC BY-SA 2.0)
- [1998 Udaipur Denkmal](https://commons.wikimedia.org/?curid=29068852) (the plinth and its pool)
- [White beautiful](https://commons.wikimedia.org/?curid=59800587) (the chequered plaza and pavilion)
- [Moti magari campus](https://commons.wikimedia.org/?curid=62206663) (Mit Shah, CC BY-SA 4.0)
- [Moti Mahal, Maharana Pratap smarak-Moti Magri](https://commons.wikimedia.org/?curid=82322924) (the ruin, lawn, and path)
- [Moti Mahal, Moti Magri Udaipur](https://commons.wikimedia.org/?curid=82322920) (the chairs of the show)
- [Moti magari entrance](https://commons.wikimedia.org/wiki/File:Moti_magari_entrance.jpg) (Mit Shah, CC BY-SA 4.0)

## Saheliyon ki Bari

**Recognise it by:** White walled courts, a turquoise pool with a pale central kiosk and four black ones, a lotus pool with marble elephants, and bougainvillea.

**In the game:** All three pools and the walls are modelled. Jets play round the canopy, along the rims, and in the lotus pool. Bougainvillea lines the court walls.

**Still wrong:** The garden outside the court is thin.

**Viewpoints:** `saheliyon`

**Photos:**

- [Saheliyon ki bari (73232)](https://commons.wikimedia.org/wiki/File:Saheliyon_ki_bari_(73232).jpg) (Hellohappy, CC BY-SA 4.0)
- [Saheliyon ki Badi](https://commons.wikimedia.org/wiki/File:Saheliyon_ki_Badi.jpg) (Njoy deep, CC BY 4.0)
- [Elephant trunk fountain in Saheliyon-ki-Bari-Udaipur-Rajasthan-13](https://commons.wikimedia.org/wiki/File:Elephant_trunk_fountain_in_Saheliyon-ki-Bari-Udaipur-Rajasthan-13.jpg) (Schwiki, CC BY-SA 3.0)
- [Saheliyon-ki-Bari (Courtyard of the Maidens) another view](https://commons.wikimedia.org/wiki/File:Saheliyon-ki-Bari_(Courtyard_of_the_Maidens)_another_view.jpg) (Schwiki, CC BY-SA 3.0)

## Sukhadia Circle

**Recognise it by:** A round pond with a three-bowl fountain topped by a wheat ear, inside a ring road with lawns.

**In the game:** The pond holds water up to its wall. Jets ring the three-bowl fountain, pedal boats drift on the pond, and snack stalls stand on the lawns.

**Still wrong:** The pedal boats don't move and can't be ridden.

**Viewpoints:** `sukhadia`

**Photos:**

- [ML Sukhadia Circle - panoramio](https://commons.wikimedia.org/wiki/File:ML_Sukhadia_Circle_-_panoramio.jpg) (Arastu Gupta, CC BY-SA 3.0)
- [Sukhadia circle, Udaipur, Rajasthan](https://commons.wikimedia.org/wiki/File:Sukhadia_circle,_Udaipur,_Rajasthan.jpg) (Ssteaj, CC BY-SA 4.0)

## Bharatiya Lok Kala Mandal

**Recognise it by:** A green cone of stacked galleries with plaster flowers, tall ribs, a white dome, and two pink wings that open like a book.

**In the game:** Modelled from the photo at its mapped position.

**Still wrong:** The name board and garden are missing.

**Viewpoints:** `lokkala`

**Photos:**

- [பாரதிய லோக் கலா மண்டல் bharathiya lok kala mandal udaipur rajasthan](https://commons.wikimedia.org/wiki/File:%E0%AE%AA%E0%AE%BE%E0%AE%B0%E0%AE%A4%E0%AE%BF%E0%AE%AF_%E0%AE%B2%E0%AF%8B%E0%AE%95%E0%AF%8D_%E0%AE%95%E0%AE%B2%E0%AE%BE_%E0%AE%AE%E0%AE%A3%E0%AF%8D%E0%AE%9F%E0%AE%B2%E0%AF%8D_bharathiya_lok_kala_mandal_udaipur_rajasthan.jpg) (TNSE NEETHI VPM, CC BY-SA 4.0)
- [Bhartiya Lok Kala Mandal, Udaipur City, Rajasthan State, India](https://commons.wikimedia.org/wiki/File:Bhartiya_Lok_Kala_Mandal,_Udaipur_City,_Rajasthan_State,_India.jpg) (Veera.sj, CC BY-SA 4.0)
- [Jantar Instrument](https://commons.wikimedia.org/wiki/File:Jantar_Instrument.jpg) (Deepank Ranka, CC BY 3.0)
- [Nagphani](https://commons.wikimedia.org/wiki/File:Nagphani.jpg) (Deepank Ranka, CC BY 3.0)

## Chetak Circle, Court Circle, and MB Hospital

**Recognise it by:** Wide roads with planted medians, government buildings behind walls, and a statue of Chetak.

**In the game:** Real buildings, heights, and uses. The horse Chetak stands in bronze on a marble plinth in the middle of the circle, in a ring of lawn and jets.

Court Chouraha has a stone clock pillar on its island.

**Still wrong:** The statue follows descriptions, because no open photo was found. The clock pillar is a guess. No open photos of the hospital front were found either.

**Viewpoints:** `chetak`, `courtcircle`, `mbhospital`

**Photos:**

- [Rayite](https://commons.wikimedia.org/wiki/File:Rayite.jpg) (David Hospital, CC BY-SA 4.0)
- [Cows sitting on a roadside in Udaipur (4179486435)](https://commons.wikimedia.org/wiki/File:Cows_sitting_on_a_roadside_in_Udaipur_(4179486435).jpg) (Justin Morgan from Richmond, Virginia, U, CC BY-SA 2.0)

## City Station

**Recognise it by:** A long pale station front with arches and domes, long covered platforms, and a parking yard.

**In the game:** The station, platforms, footbridge, and trains are modelled. A sandstone gateway with three kiosks opens the yard, as in the photo from 2024.

**Still wrong:** The yard has no parked taxis or trees.

**Viewpoints:** `station`

**Photos:**

- [Udaipur City Railway Station 2024](https://commons.wikimedia.org/wiki/File:Udaipur_City_Railway_Station_2024.jpg) (Ganesh Mohan T, CC BY-SA 4.0)
- [Udaipur City railway station (13)](https://commons.wikimedia.org/wiki/File:Udaipur_City_railway_station_(13).jpg) (Ji-Elle, CC BY-SA 4.0)
- [Udaipur City railway station (19)](https://commons.wikimedia.org/wiki/File:Udaipur_City_railway_station_(19).jpg) (Ji-Elle, CC BY-SA 4.0)
- [Udaipur City railway station (3)](https://commons.wikimedia.org/wiki/File:Udaipur_City_railway_station_(3).jpg) (Ji-Elle, CC BY-SA 4.0)

## Sajjangarh

**Recognise it by:** A white palace with a nine-storey stack of balconies and two domed towers, on a bare peak seen from the whole city. A ramp climbs along its east wall. Visitors photograph it from a lawn with a yellow hedge.

**In the game:** The palace stands 5 m above the forecourt where the road ends, and the ramp climbs to its terrace. A cafe terrace with white umbrellas sits at the foot of the ramp. An oval lawn on a rubble wall, with a golden hedge and bougainvillea, looks back at the palace. The hill road passes a gate of two fluted yellow pillars with urns between two domed kiosks.

**Still wrong:** The gate stands about 50 m further down the road than the real one, where the map leaves room for it. The hill road has no parapet walls. The stone galleries of the tower are plainer than the carved originals.

**Viewpoints:** `sajjangarh`, `sajjangarh_gate`

**Photos:**

- [Pałac Monsunowy w Udajpurze, 20191208 1218 7555](https://commons.wikimedia.org/?curid=93920216) (Jakub Hałun, CC BY-SA 4.0, the palace from the lawn)
- [20191208 Brama Pałacu Monsunowego w Udajpurze 1246 7576](https://commons.wikimedia.org/wiki/File:20191208_Brama_Pa%C5%82acu_Monsunowego_w_Udajpurze_1246_7576.jpg) (Jakub Hałun, CC BY-SA 4.0)
- [Monsoon Palace, Udaipur](https://commons.wikimedia.org/?curid=72934196) (the approach from the north-east)
- [Sajjan Garh - panoramio (1)](https://commons.wikimedia.org/?curid=54415533) (the lawn and forecourt from the terrace)
- [Mansoon palace,](https://commons.wikimedia.org/wiki/File:Mansoon_palace,.jpg) (-Amrendra Singh, CC BY-SA 4.0)

## Badi Lake and Shilpgram

**Recognise it by:** A quiet lake below bare hills with a stone dam. A crafts village of round mud huts and brick arches.

**In the game:** The lake, dam road, and hills are real. Shilpgram has eight round mud huts with painted walls and cone roofs, a tiered open theatre, a gate, and craft stalls at its mapped position.

**Still wrong:** The brick arches are missing, and the huts don't follow the real plan.

**Viewpoints:** `badi`, `shilpgram`

**Photos:**

- [Shilpgram 3](https://commons.wikimedia.org/wiki/File:Shilpgram_3.jpg) (Nilesh2 str at en.wikipedia, CC BY-SA 3.0)
- [SHPGM1BV](https://commons.wikimedia.org/wiki/File:SHPGM1BV.jpg) (Bvaishnav75, CC BY-SA 4.0)
- [Shilpgram Udaipur 2](https://commons.wikimedia.org/wiki/File:Shilpgram_Udaipur_2.jpg) (Surenders25, CC BY-SA 4.0)
- [Indian Lavender](https://commons.wikimedia.org/wiki/File:Indian_Lavender.jpg) (Mansanyas, CC BY-SA 4.0)

## Ahar Cenotaphs

**Recognise it by:** More than 60 domed cenotaphs in grey and white stone, packed inside a wall, from tiny kiosks to halls with three domes.

**In the game:** Each one stands on its own measured outline, inside a limewashed wall with a gate on the north side.

**Still wrong:** The stepped tank is missing.

**Viewpoints:** `ahar`, `ahar2`

**Photos:**

- [Ahar cenotaph](https://commons.wikimedia.org/wiki/File:Ahar_cenotaph.jpg) (Imakanksha, CC BY-SA 4.0)
- [Udaipur temple chattriya](https://commons.wikimedia.org/wiki/File:Udaipur_temple_chattriya.jpg) (HEMLATA PANERY, CC BY-SA 4.0)
- ["Durbar of the Maharana of Oudeypoor" (including the Resident), wood e](https://commons.wikimedia.org/wiki/File:%22Durbar_of_the_Maharana_of_Oudeypoor%22_(including_the_Resident),_wood_engraving,_1878.jpg) (Unknown authorUnknown author, Public domain)
- [Moti Mahal, Maharana Pratap smarak-Moti Magri](https://commons.wikimedia.org/wiki/File:Moti_Mahal,_Maharana_Pratap_smarak-Moti_Magri.jpg) (Rapper&amp;singer, CC BY-SA 4.0)

## Udaivilas

**Recognise it by:** A cluster of cream ribbed domes, long sandstone wings around courts, a garden that steps down to the lake beside a tiled water channel, and a long dark pool with a domed pavilion standing in it.

**In the game:** The dome cluster is modelled, and the wings use their measured outlines in a palace style. Four lawns step down from the lobby to the lake, with a blue channel down the middle, steps beside it, cypress, marble columns with bowls, and railings. South of it lies the long pool with its pavilion, loungers, and white umbrellas, above a lawn with domed kiosks on the lake wall. No hut stands in the water.

**Still wrong:** The garden and pool sit where the slope leaves room, not on a surveyed plan. The wings have no domes of their own, so the skyline from the lake shows fewer domes than the real one.

**Viewpoints:** `udaivilas`, `udaivilas_cascade`, `udaivilas_pool`

**Photos:**

- [The Oberoi Udaivilas Hotel, and the Monsoon Palace on the hill above, ](https://commons.wikimedia.org/wiki/File:The_Oberoi_Udaivilas_Hotel,_and_the_Monsoon_Palace_on_the_hill_above,_Udaipur.jpg) (tommy, CC BY-SA 2.0)
- [India - Udaipur - 044a - The sprawling Udaivilas Oberoi Resort (105934](https://commons.wikimedia.org/wiki/File:India_-_Udaipur_-_044a_-_The_sprawling_Udaivilas_Oberoi_Resort_(1059344683).jpg) (McKay Savage from London, UK, CC BY 2.0)
- [India - Udaipur - 045 - The central courtyear of the Udaivilas Oberoi ](https://commons.wikimedia.org/wiki/File:India_-_Udaipur_-_045_-_The_central_courtyear_of_the_Udaivilas_Oberoi_Resort_(1060223032).jpg) (McKay Savage from London, UK, CC BY 2.0, the cascade garden)
- [Rajasthan (6373261127)](https://commons.wikimedia.org/?curid=24282884) (CC BY 2.0, the long pool and its pavilion)
- [Oberoi udaivilas](https://commons.wikimedia.org/wiki/File:Oberoi_udaivilas.jpg) (Amann 18 singh, CC BY-SA 4.0)

## Malls

**Recognise it by:** Large glass and panel fronts beside the main roads.

**In the game:** Celebration Mall is modelled. Others have the right size and a fictional name.

**Still wrong:** No detail photos were found for the other malls.

**Viewpoints:** `celebration`, `lakecitymall`

**Photos:**

- [Rkaymall](https://commons.wikimedia.org/wiki/File:Rkaymall.jpg) (No machine-readable author provided. Rka, Public domain)
- [Nexus Celebration Mall](https://commons.wikimedia.org/wiki/File:Nexus_Celebration_Mall.jpg) (SurajGowardipe, CC0)
- [Thali - Udaipur - Rajasthan - DSC 0009](https://commons.wikimedia.org/wiki/File:Thali_-_Udaipur_-_Rajasthan_-_DSC_0009.jpg) (Rohitashji, CC BY-SA 4.0)

## Hiran Magri, Pratap Nagar, and the Sectors

**Recognise it by:** Plotted two and three storey homes with gates, balconies, black water tanks, and parked scooters.

**In the game:** Every mapped plot has its real outline and height. Main roads that the satellite outlines left open are lined with invented shops, homes, flats, workshops, schools, and half-built houses. Houses wear bold painted frames, grooved stair towers, or tiled bases, in stronger colours than before.

**Still wrong:** No open street photos were found. Colours are sampled from the wider city.

**Viewpoints:** `hiranmagri`, `hiranmagri2`, `suburb14`, `pratapnagar`

**Photos:**

- None found on Wikimedia Commons yet.

### Filled Plots

`tools/fill_plots.ts` puts a building on empty plots beside main and named roads, along unnamed streets of the town, and in a second row behind the first. It writes about 33,000 of them to `src/world/plots.ts`, all invented. The kind follows the road and the houses around it. A plot keeps clear of roads, doors, landmarks, and every place that the game's files name, and `src/world/plots.test.ts` checks that. `bun tools/frontage.ts` measures the result.

What stays open gets a wall with a gate, a tea stall, a plant seller, a builders' yard, or the gate of a wedding garden. Parks get a railing. That code is in `src/world/roadside.ts`. The shop rows follow [Commons 129135076](https://commons.wikimedia.org/?curid=129135076). No open photos of Hiran Magri main road, University Road, Saheli Marg, or Savina exist, so their buildings, shops, and boards are invented.

## Madri Industrial Area

**Recognise it by:** Rows of bright metal and concrete sheds, and marble yards.

**In the game:** Real sheds on real plots. Yards with room hold slabs of marble on frames, rough blocks, and a blue gantry crane.

**Still wrong:** Parked lorries are missing.

**Viewpoints:** `madri`

**Photos:**

- None found on Wikimedia Commons yet.

## NH-48 and the Flyovers

**Recognise it by:** A divided highway with flyovers, toll plazas, and dhabas.

**In the game:** The road and its lanes are real. Every mapped flyover longer than 160 m rises 6 m on ramps between crash barriers and round piers, and roads pass under it.

**Still wrong:** The map has no heights for flyovers, so every one rises by the same rule. Toll plazas are missing.

**Viewpoints:** `pratapnagar`, `sevashram`, `nh48`

**Photos:**

- None found on Wikimedia Commons yet.

## Maharana Pratap Airport

**Recognise it by:** A blue and white terminal with a folded roof, two round boarding towers, and a control tower.

**In the game:** The terminal, apron, runway, hangars, and tower are modelled.

**Still wrong:** The boarding bridges look simpler than the real ones.

**Viewpoints:** `airport`

**Photos:**

- [Udaipur airport](https://commons.wikimedia.org/wiki/File:Udaipur_airport.jpg) (Trinidade, CC BY-SA 3.0)
- [Air India Airbus A320-251N, VT-CIN](https://commons.wikimedia.org/wiki/File:Air_India_Airbus_A320-251N,_VT-CIN.jpg) (Rishavnandi08, CC BY-SA 4.0)
- [Airport-Udaipur Terminal](https://commons.wikimedia.org/wiki/File:Airport-Udaipur_Terminal.JPG) (Northside, CC BY-SA 3.0)
- [India-6926 - Flickr - archer10 (Dennis)](https://commons.wikimedia.org/wiki/File:India-6926_-_Flickr_-_archer10_(Dennis).jpg) (Dennis G. Jarvis, CC BY-SA 2.0)

## Local Spots

**Recognise it by:** Pratap Park has tall letters by Lake Pichola that spell the city's name after a red heart. Mahakaleshwar is a white Shiva temple near Fateh Sagar. Bohra Ganesh is a temple with vermilion domes on the road named after it. Bahubali Hills is a bare hilltop above Badi Lake. The Machla Magra platform looks over Pichola from the ridge south of Karni Mata.

**In the game:** Each stands at its mapped position. Pratap Park is a paved terrace with blue letters, a red heart, benches, palms, and a rail at the water. Both temples have a walled terrace, a spired shrine, a pillared hall, and flags. Both lookouts are round railed terraces with benches, lamps, and a saffron flag.

**Still wrong:** No photos were compared, so the temples share one design and differ only in size and colour. The park's letters use the game's dotted alphabet. No road reaches Bahubali Hills, so you climb the slope on foot.

**Viewpoints:** `pratappark`, `mahakaleshwar`, `bohraganesh`, `bahubali`, `machla_lookout`

**Photos:**

- None compared yet.

### Invented Circle Centres

No open photo shows the centre of these circles, so each one is invented, and kept plain until a photo turns up. They are in `src/world/landmarks/circles.ts`: a clock pillar at Court Chouraha, a marble pavilion at Fatehpura, a tall flag at Shastri Circle, a bird tower at Udaipole, a banyan with a round seat at Reti Stand, and brass water pots at Rithas Circle.

**Viewpoints:** `court`, `fatehpura_circle`, `shastri`, `udaipol_circle`, `retistand`, `rithas`

### Ten Loved Spots

Modelled in `src/world/landmarks/loved.ts` at their mapped positions. No open photos were found, so they follow descriptions: Rajiv Gandhi Garden, Pratap Gaurav Kendra with its 17 m seated statue, the Tibetan market, the Sajjangarh zoo gate, the Gulab Bagh rose garden, the park at Ambrai ghat, the vintage car museum, the gurudwara in Hiran Magri, RK Circle, and Fatehpura market. Compare each one when a photo turns up.
