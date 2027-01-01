# Grafiki do wygenerowania: orków

Razem 112 obrazów. Gra działa bez nich: w ich miejscu są rysowane zastępniki. Wystarczy wrzucić plik o podanej nazwie do folderu `src/game/art/orc/…` w repozytorium, a gra sama go pokaże. Może być `.webp`, `.png` lub `.jpg`, i można dodawać po jednym.

**Kolejność, która da najwięcej:** 1) sceny, 2) kompanie, 3) bohaterowie epiccy, 4) dzielnice (`or_district_…`), 5) reszta.

**Styl, doklejany do każdego promptu:**

> Painted fantasy strategy game art, hot red canyon light, rough timber, black iron spikes, bone and hide, red canvas, dust in the air, rich but muted colours, clear silhouette, no text, no logos, no borders. Original orcish design, not based on any existing game.

## Sceny

Folder `scenes/`, start w formacie 16:9, pozostałe bardzo szerokie, około 7:1.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `start.webp` | orcish fortress city between red canyon walls at dusk, spiked towers, war drums and fires (race choice screen) |
| `capital.webp` | very wide panorama of a great orcish canyon city with spiked iron towers and red roofs, calm dark sky on the left for a title |
| `town.webp` | very wide panorama of a small orcish town of round spiked huts behind a palisade, calm dark sky on the left for a title |

## Kompanie

Folder `companies/`, kwadrat, 768 px. Jeden obraz na kompanię wystarczy. Dla osobnych rang dodaj numer od 1 do 5, np. `nazwa-3.webp`.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `or_rabble.webp` · Redsand Rabble | a mob of young orcs with clubs and mismatched armour |
| `or_grunts.webp` · Redrock Grunts | orc warriors with single-bladed axes, round spiked shields and one shoulder plate |
| `or_axethrowers.webp` · Whirling Axethrowers | lean orcs hurling spinning throwing axes |
| `or_boartusk.webp` · Boartusk Spears | orc spearmen with long boar spears braced in the ground |
| `or_wolfriders.webp` · Ashmane Wolfriders | orc riders on huge snarling grey wolves |
| `or_berserkers.webp` · Howling Berserkers | red-painted orc berserkers charging with two axes each |
| `or_embercallers.webp` · Embercall Shamans | orc shamans throwing elemental fire, wolf pelt hoods and totems |
| `or_drummers.webp` · Thunder Drummers | orc drummers with enormous painted war drums on their backs |
| `or_spiritmenders.webp` · Spirit Menders | orc healer shamans with glowing water and wolf spirits |
| `or_ironbacks.webp` · Ironback Boarriders | heavy orc riders on armoured giant boars |
| `or_coven.webp` · Ashen Coven | hooded orc warlocks with green fel fire and chained tomes |
| `or_ogres.webp` · Ogre Maulers | huge two-headed ogres with tree-trunk clubs |
| `or_demolishers.webp` · Demolisher Crew | a spiked orcish siege wagon hurling flaming boulders |
| `or_gatebreakers.webp` · Gatebreakers | orcs carrying a wolf-headed battering ram and hooks |
| `or_bannerblades.webp` · Lone Banner Blades | orc swordmasters with long curved blades and tall back banners |
| `or_redguard.webp` · Warchief's Red Guard | elite orc guards in blood-red plate with great axes |

## Bohaterowie

Folder `leaders/`, kwadrat, 512 px, popiersie, twarz w górnej połowie.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `or_shagra.webp` | Shagra Longtrail, young female orc scout, face paint, light leather |
| `or_murgak.webp` | Murgak Two-Knives, lean male orc treasure hunter with two curved knives |
| `or_vekka.webp` | Vekka Dustrunner, weathered female orc tracker with a wolf cub |
| `or_grommak.webp` | Grommak Bentaxe, scarred male orc drill leader, broken tusk |
| `or_yazra.webp` | Yazra Bloodbraid, fierce female orc commander with red braids |
| `or_torgun.webp` | Torgun Wallbiter, massive grey male orc veteran in iron plate |
| `or_dushka.webp` | Dushka Fullkettle, stout female orc quartermaster with ladle and ledger |
| `or_barguk.webp` | Barguk Redanvil, male orc smith with burned forearms |
| `or_olgra.webp` | Olgra Coinsplitter, shrewd old female orc with gold rings in tusks |
| `or_rehzul.webp` | Rehzul Ashreader, blind male orc seer with ash markings |
| `or_nagrima.webp` | Nagrima Oldsong, female orc skald with a bone harp |
| `or_kozgar.webp` | Kozgar Gearfist, male orc engineer with iron hand |
| `or_durgha.webp` | EPIC: Durgha the Red Dawn, legendary female orc warlord in red plate, rising sun banner |
| `or_karzog.webp` | EPIC: Karzog Hundred-Scars, ancient male orc champion covered in ritual scars |
| `or_mazga.webp` | EPIC: Mazga Wolfmother, female orc wolf rider with white giant wolf |
| `or_uzgul.webp` | EPIC: Uzgul Emberbeard, male orc master smith, beard of glowing embers |
| `or_thokra.webp` | EPIC: Thokra Many-Songs, old male orc skald with drum and trophies |
| `or_zulgha.webp` | EPIC: Zulgha Spiritbound, elder female orc shaman surrounded by wolf spirits |
| `or_brakka.webp` | EPIC: Brakka Never-Late, grinning male orc raider with horn |

## Budynki i dzielnice

Folder `buildings/`, kwadrat, 768 px. Jeden obraz na budynek wystarczy. Dla poziomów dodaj numer od 1 do 5, brakujący poziom pokaże najbliższy niższy.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `or_boar_farm.webp` · Zagroda dzików | a spiked wooden pen with fat desert boars, hay and a watering trough, red dust |
| `or_lumber_mill.webp` · Obóz drwali | an orcish lumber camp with huge axes stuck in logs and a crude saw |
| `or_red_quarry.webp` · Czerwony kamieniołom | a red rock quarry with ramps, ropes and big stone blocks |
| `or_pit_mine.webp` · Kopalnia odkrywkowa | an open pit iron mine with wooden scaffolds and hoists in red desert rock |
| `or_war_forge.webp` · Kuźnia wojenna | a roaring orcish smithy with a giant bellows, axes and iron spikes |
| `or_trade_tents.webp` · Namioty kupieckie | hide tents of a desert bazaar with weapons, pelts and spices |
| `or_tannery.webp` · Garbarnia | a tannery with hides stretched on wooden frames and vats |
| `or_lore_hut.webp` · Chata opowieści | a round hut with painted hides telling history and an old storyteller by a fire |
| `or_ancestor_fire.webp` · Ognisko przodków | a great ceremonial bonfire ringed with carved wolf totems and skulls |
| `or_war_camp.webp` · Obóz wojenny | an orcish barracks with tusk-framed gate, weapon racks and red banners |
| `or_spirit_lodge.webp` · Dom duchów | a shaman lodge with floating elemental orbs, feathers and smoke |
| `or_envoy_tent.webp` · Namiot poselski | a grand leather tent with banners of many tribes and a low council table |
| `or_builders_pit.webp` · Plac budowniczych | a builders yard with sharpened logs, iron spikes, ropes and a crane |
| `or_wolf_post.webp` · Wilczy posterunek | a scouts' outpost with resting war wolves, a lookout tower and maps on hide |
| `or_district_trade.webp` · Targ łupów | a rough open market of hide tents, trophies, furs and barter tables |
| `or_district_huts.webp` · Dzielnica chat | a district of round orcish huts with hide roofs and tusks around common fires |
| `or_district_pastures.webp` · Pastwiska i zagrody | dry pastures with boar herds, cactus fields and wooden fences |
| `or_district_pits.webp` · Doły wydobywcze | a sprawling mining pit district with scaffolds, smoke and carts |
| `or_district_chieftains.webp` · Krąg wodzów | a circle of chieftain halls with clan banners and a stone speaking ring |
| `or_district_warcamp.webp` · Wielki obóz | a huge fortified war camp with palisades, tents and drilling warriors |
| `or_district_spirits.webp` · Dzielnica duchów | a mystical quarter with totems, coloured flames and drummers |
| `or_district_arena.webp` · Dzielnica areny | a round spiked arena district full of cheering orcs, sand floor and banners |
| `or_war_council.webp` · Rada wojenna | a war council hall with a hide map pinned by daggers |
| `or_song_hall.webp` · Hala pieśni | a long hall where orc skalds sing beside drums and carved pillars |
| `or_smokehouse.webp` · Wędzarnia | a smokehouse with rows of hanging meat and thick smoke |
| `or_cactus_brewery.webp` · Destylarnia kaktusówki | a cactus liquor distillery with clay pots and copper pipes |
| `or_wolf_kennels.webp` · Wilcze jamy | wolf dens with giant grey war wolves, pups and a handler |
| `or_cactus_fields.webp` · Pola kaktusów | rows of fruiting desert cacti harvested by orcs with hooked poles |
| `or_charcoal_mounds.webp` · Mielerze | smoking earthen charcoal mounds among tree stumps |
| `or_tar_pit.webp` · Smolny dół | a bubbling tar pit with wooden walkways and barrels |
| `or_stone_breakers.webp` · Łamacze skał | muscular orcs splitting red boulders with sledgehammers |
| `or_clay_oven.webp` · Piec gliniany | a big clay kiln with war masks, jugs and tiles |
| `or_training_ring.webp` · Krąg walki | a ring of stakes where young orcs spar with wooden axes |
| `or_armory.webp` · Skład toporów | an armoury packed with axes, spiked shields and shoulder plates |
| `or_ember_well.webp` · Studnia żaru | a stone well glowing with ember light, shamans around it |
| `or_bone_readers.webp` · Wróżbici z kości | seers casting painted bones on a hide under oil lamps |
| `or_arena.webp` · Arena | a brutal round arena with two champions fighting and roaring stands |
| `or_trophy_smith.webp` · Kuźnia trofeów | a craftsman mounting beast skulls and captured banners on iron frames |
| `or_drum_makers.webp` · Bębniarze | a workshop of enormous painted war drums |
| `or_blood_forge.webp` · Kuźnia krwawej stali | a forge pouring glowing blood-red steel into axe moulds |
| `or_ochre_mill.webp` · Młyn ochry | a grinding mill turning red earth into war paint powder |
| `or_demolisher_yard.webp` · Plac machin | a yard with half-built spiked siege wagons and catapults |
| `or_great_feast.webp` · Wielki ruszt | a massive roasting pit feast with whole boars on spits |
| `or_deep_furnace.webp` · Piec w Otchłani | a furnace fed directly by a lava river in a cavern |
| `or_sky_tower.webp` · Wieża sterowców | a tall wooden zeppelin tower with a moored patched airship |

## Karty badań

Folder `research/`, kwadrat, 768 px. Jeden obraz na gałąź.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `warpath.webp` | war drums and red banners above a marching orcish column |
| `glory.webp` | an old orc singer by a fire, shadows of battles on the wall |
| `wolf_kennels.webp` | giant wolves and their riders at the mouth of a den |
| `red_forges.webp` | red-hot axe blades in a smoky open forge |
| `palisades.webp` | a palisade of sharpened logs and iron spikes under construction |
| `arena.webp` | two fighters in a sand arena, roaring stands |
| `spirit_wolves.webp` | ghostly wolves of blue smoke around an orc shaman |
| `war_paint.webp` | hands grinding red ochre, painted warriors in the background |
| `wreckers.webp` | an orcish demolisher machine breaking a stone gate |

## Wyposażenie

Folder `gear/`, kwadrat, 256 px, przedmiot na ciemnym tle.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `or_red_axe.webp` · Blood-Steel Axe | heavy axe of dark red steel |
| `or_boar_spear.webp` · Barbed Boar Spear | short barbed spear |
| `or_blood_plate.webp` · Bloodforged Plate | spiked breastplate of dark red steel |
| `or_barbed_lance.webp` · Wolfrider's Lance | barbed cavalry lance with wolf fur |
| `or_wolf_harness.webp` · Spiked Wolf Harness | spiked leather harness for a giant wolf |
| `or_returning_axe.webp` · Balanced Throwing Axe | balanced throwing axe |
| `or_pit_doctrine.webp` · Lessons of the Pit | wrapped fists above arena sand |
| `or_hooked_heads.webp` · Hooked Axeheads | hooked axe heads on a cord |
| `or_burning_pitch.webp` · Burning Pitch | clay pot of burning pitch |
| `or_ember_totem.webp` · Ember Totem | hand totem with a glowing ember mouth |
| `or_storm_rattle.webp` · Storm Rattle | bone rattle crackling with small lightning |
| `or_ashen_brand.webp` · Ashen Brand | branding iron with green-black flame |
| `or_smoke_censer.webp` · Smoke Bowl | bone bowl with glowing smoke |
| `or_spirit_water.webp` · Spirit Water Flask | waterskin glowing pale blue |
| `or_wolf_fetish.webp` · Grey Wolf Fetish | small carved grey wolf charm |
| `or_war_drum.webp` · Kodohide Drum | war drum covered in thick hide |
| `or_war_banner.webp` · Back Banner | torn red banner worn on the back |
| `or_road_ration.webp` · Dried Boar and Spite | strips of dried meat in a cloth |
| `or_courage_paint.webp` · Paint of Courage | bowl of red war paint |
| `or_warding_paint.webp` · Warding Paint | bowl of blue-white paint with a rune finger mark |
| `or_studded_hide.webp` · Studded Hide | studded hide armour |
