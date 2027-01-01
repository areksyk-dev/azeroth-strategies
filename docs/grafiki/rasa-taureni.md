# Grafiki do wygenerowania: taurenów

Razem 111 obrazów. Gra działa bez nich: w ich miejscu są rysowane zastępniki. Wystarczy wrzucić plik o podanej nazwie do folderu `src/game/art/tauren/…` w repozytorium, a gra sama go pokaże. Może być `.webp`, `.png` lub `.jpg`, i można dodawać po jednym.

**Kolejność, która da najwięcej:** 1) sceny, 2) kompanie, 3) bohaterowie epiccy, 4) dzielnice (`ta_district_…`), 5) reszta.

**Styl, doklejany do każdego promptu:**

> Painted fantasy strategy game art, wide golden plains light, tall mesas, pale timber, painted hides, feathers, carved totems, turquoise and ochre accents, rich but muted colours, clear silhouette, no text, no logos, no borders. Original tauren (horned bull people) design, not based on any existing game.

## Sceny

Folder `scenes/`, start w formacie 16:9, pozostałe bardzo szerokie, około 7:1.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `start.webp` | tent city on top of tall mesas joined by rope bridges, golden morning over green plains (race choice screen) |
| `capital.webp` | very wide panorama of tent villages on several high mesas joined by rope bridges, soft sky on the left for a title |
| `town.webp` | very wide panorama of a small camp of large painted tents and totem poles on a green plain, soft sky on the left for a title |

## Kompanie

Folder `companies/`, kwadrat, 768 px. Jeden obraz na kompanię wystarczy. Dla osobnych rang dodaj numer od 1 do 5, np. `nazwa-3.webp`.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `ta_herders.webp` · Long Meadow Herders | tauren herdsmen with staffs and wooden clubs |
| `ta_braves.webp` · Plains Braves | tauren warriors with totem maces and painted hide shields |
| `ta_longhorns.webp` · Longhorn Spears | tauren lancers with enormous long spears |
| `ta_hunters.webp` · Farstride Hunters | tauren archers with giant bows and feathered arrows |
| `ta_windslings.webp` · Windsling Throwers | tauren slingers whirling humming blue stones |
| `ta_stormcallers.webp` · Skybreaker Shamans | tauren shamans calling lightning with raised totems |
| `ta_totembearers.webp` · Totem Bearers | tauren carrying giant carved totems on their backs |
| `ta_grovekeepers.webp` · Grove Keepers | tauren druids with leafy antlers healing with green light |
| `ta_kodoriders.webp` · Kodo Riders | tauren riders on massive kodo beasts with lances |
| `ta_kododrums.webp` · Kodo Drummers | drummers with huge drums mounted on a kodo |
| `ta_bearforms.webp` · Bearform Druids | druids shapeshifting into enormous horned bears |
| `ta_thunderhoof.webp` · Thunderhoof Chargers | tauren charging horns-first with twin axes, ground cracking |
| `ta_boulderhurlers.webp` · Boulder Hurlers | giant tauren throwing boulders over their heads |
| `ta_earthwarders.webp` · Earthwarders | tauren with stone-covered skin and slab shields |
| `ta_dawnhoof.webp` · Dawnhoof Guard | golden-armoured tauren champions with sun discs |
| `ta_highbluff.webp` · Highbluff Sentinels | elite tauren guards with halberds and eagle-feather mantles |

## Bohaterowie

Folder `leaders/`, kwadrat, 512 px, popiersie, twarz w górnej połowie.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `ta_ahnola.webp` | Ahnola Softstep, young female tauren tracker with cream fur |
| `ta_takoda.webp` | Takoda Riverhorn, male tauren explorer with bone charms |
| `ta_wenuma.webp` | Wenuma Skywatcher, older female tauren with eagle on her arm |
| `ta_horun.webp` | Horun Stonehoof, broad black-furred male tauren warrior |
| `ta_maleka.webp` | Maleka Drumheart, female tauren commander with war drum |
| `ta_brunoh.webp` | Brunoh Highbluff, scarred grey male tauren with halberd |
| `ta_sehana.webp` | Sehana Threebaskets, female tauren with woven baskets |
| `ta_okomo.webp` | Okomo Slowhammer, male tauren smith, patient eyes, big hammer |
| `ta_nayeli.webp` | Nayeli Fairtrade, elegant female tauren trader with beads |
| `ta_ruskah.webp` | Ruskah Cloudreader, white-furred male tauren weather shaman |
| `ta_imalaya.webp` | Imalaya Mossmane, female tauren druid with moss in her mane |
| `ta_tohopka.webp` | Tohopka Ropebridge, male tauren builder with ropes and pulleys |
| `ta_kohana.webp` | EPIC: Kohana Thunderstride, legendary male tauren chieftain mid-charge, lightning |
| `ta_shenandra.webp` | EPIC: Shenandra Quietstorm, calm female tauren general, storm behind her |
| `ta_wichaha.webp` | EPIC: Wichaha Endless-Trail, ancient male tauren wanderer with staff of feathers |
| `ta_aponi.webp` | EPIC: Aponi Goldengrass, radiant female tauren steward in fields of gold |
| `ta_yahto.webp` | EPIC: Yahto Kodofather, huge bearded male tauren with kodo calves |
| `ta_nokomi.webp` | EPIC: Nokomi Earthvoice, very old female tauren, glowing earth runes |
| `ta_hakan.webp` | EPIC: Hakan Moonantler, male tauren archdruid with moonlit antlers |

## Budynki i dzielnice

Folder `buildings/`, kwadrat, 768 px. Jeden obraz na budynek wystarczy. Dla poziomów dodaj numer od 1 do 5, brakujący poziom pokaże najbliższy niższy.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `ta_kodo_farm.webp` · Gospodarstwo pasterskie | a tauren herding farm with grazing kodo beasts, low fences and green plains |
| `ta_wood_camp.webp` · Obóz zbieraczy drewna | a peaceful timber camp with stacked logs and planted saplings |
| `ta_stone_terrace.webp` · Taras kamienny | a terraced stone quarry on a mesa with rope lifts |
| `ta_careful_mine.webp` · Ostrożna kopalnia | a small tidy mine entrance with totems and flowers replanted on the spoil heap |
| `ta_open_forge.webp` · Kuźnia na wietrze | an open-air forge on a cliff edge, fire fanned by wind through hide screens |
| `ta_trade_circle.webp` · Krąg wymiany | a circle of blankets with pottery, hides and herbs being traded |
| `ta_hide_workshop.webp` · Warsztat skór | a leather workshop with painted hides, beads and giant harnesses |
| `ta_story_tent.webp` · Namiot opowieści | a great tent painted with star maps, an elder teaching calves |
| `ta_earth_altar.webp` · Ołtarz Matki Ziemi | a simple earth altar with standing stones, feathers and wild flowers |
| `ta_brave_lodge.webp` · Dom śmiałków | a warrior lodge with crossed totem clubs over the entrance |
| `ta_sky_lodge.webp` · Dom nieba | an open-roofed shaman lodge with wind chimes and lightning in the sky |
| `ta_guest_tent.webp` · Namiot gościnny | a wide guest tent with cushions, peace pipe and visitors of many races |
| `ta_pole_raisers.webp` · Stawiacze pali | tauren raising huge wooden poles and tent frames with ropes |
| `ta_trail_lodge.webp` · Dom tropicieli | a hunters' and trackers' lodge with maps on bark and trail markers |
| `ta_district_trade.webp` · Krąg wymiany | a circle of painted trade tents with blankets of grain, hides and pottery |
| `ta_district_tents.webp` · Krąg namiotów | a ring of tall painted tents and longhouses on green grass |
| `ta_district_plains.webp` · Wspólne równiny | endless shared plains with herds, gardens and wildflowers |
| `ta_district_quarry.webp` · Dary ziemi | a modest resource district blending quarry terraces and managed woods |
| `ta_district_elders.webp` · Krąg starszych | a circle of elder lodges with tall carved poles |
| `ta_district_braves.webp` · Obóz śmiałków | a warriors' camp with wrestling braves, kodo mounts and totem shields |
| `ta_district_skies.webp` · Skała szamanów | a high mesa with shaman lodges, storm clouds and prayer flags |
| `ta_district_grove.webp` · Święty gaj | a sacred grove with ancient trees, glowing pools and spirit animals |
| `ta_elder_fire.webp` · Ognisko starszych | elders around a council fire passing a speaking staff |
| `ta_memory_poles.webp` · Pale pamięci | a hall of tall carved history poles |
| `ta_pemmican_store.webp` · Skład suszonego mięsa | raised storehouse with drying meat racks and berry baskets |
| `ta_wind_mill.webp` · Skrzydła na zboczu | a hide-sailed windmill with feather ornaments on a hillside |
| `ta_wild_hives.webp` · Dzikie barcie | wild bee hives in hollow trunks with painted markings |
| `ta_berry_gardens.webp` · Ogrody trzech sióstr | companion-planted gardens of corn, beans and squash |
| `ta_smoke_pits.webp` · Doły dymne | covered charcoal pits with slow smoke under a windy sky |
| `ta_resin_tappers.webp` · Zbieracze żywicy | tauren tapping resin into clay bowls, bandaged trees |
| `ta_stone_carvers.webp` · Rzeźbiarze skał | carvers chiselling animal shapes from boulders |
| `ta_pottery.webp` · Garncarnia | a pottery with geometric painted jars drying in the sun |
| `ta_wrestling_ground.webp` · Plac zapaśników | two huge tauren wrestling in a circle of stones |
| `ta_shield_makers.webp` · Wytwórcy tarcz | craftsmen making giant painted hide shields and totem maces |
| `ta_rain_basin.webp` · Misa deszczowa | a wide carved stone basin reflecting stars |
| `ta_bark_scribes.webp` · Pisarze na korze | scribes painting symbols on birch bark by oil lamps |
| `ta_totem_carvers.webp` · Snycerze totemów | carvers working on giant animal totems |
| `ta_herb_garden.webp` · Ogród ziół przodków | a lush herb garden with glowing silver sage |
| `ta_dream_lodge.webp` · Dom snów | a round lodge with sleeping druids and green dream mist |
| `ta_healing_spring.webp` · Uzdrawiające źródło | a sacred spring with stone steps and healing light |
| `ta_kodo_pens.webp` · Zagroda kodo bojowych | armoured war kodo being trained in a large pen |
| `ta_windstone_carvers.webp` · Szlifiernia kamienia wiatru | craftsmen polishing pale blue humming stones |
| `ta_vision_lodge.webp` · Dom przy Pools of Vision | a cave lodge beside luminous reflecting pools |
| `ta_great_lifts.webp` · Wielkie windy | giant wooden cliff lifts carrying kodo and carts up a mesa |

## Karty badań

Folder `research/`, kwadrat, 768 px. Jeden obraz na gałąź.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `great_circle.webp` | a stone circle showing four seasons, dancers and a fire |
| `totemcraft.webp` | a carver finishing a tall totem with glowing eyes |
| `wildshape.webp` | a tauren druid half turned into a bear, green light |
| `herds.webp` | huge kodo beasts crossing the plains with herders |
| `lodge_building.webp` | a great lodge of poles and hides being raised |
| `herbalism.webp` | silver sage, a mortar and healing steam |
| `wandering.webp` | a long caravan crossing hills at dawn |
| `elders.webp` | elders with a speaking staff around a fire |
| `hidework.webp` | painted hides, horn and bone tools on a bench |

## Wyposażenie

Folder `gear/`, kwadrat, 256 px, przedmiot na ciemnym tle.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `ta_totem_mace.webp` · Totem Mace | huge mace carved like a totem |
| `ta_windstone_heads.webp` · Windstone Points | pale blue stone arrow points |
| `ta_whisper_chimes.webp` · Whisper Chimes | hanging wind chimes of bone and stone |
| `ta_sky_totem.webp` · Sky Totem | small carved eagle totem with blue stone eyes |
| `ta_rain_stick.webp` · Rain Stick | painted rain stick with water drops |
| `ta_hide_shield.webp` · Shield for Two | very large round hide shield |
| `ta_longhorn_tip.webp` · Longhorn Spearhead | spearhead made of a long horn |
| `ta_horn_bow.webp` · Great Horn Bow | great bow made of horn |
| `ta_horn_caps.webp` · Bronze Horn Caps | bronze caps for horns |
| `ta_kodo_barding.webp` · Kodo Barding | armour for a kodo beast |
| `ta_bark_harness.webp` · Living Bark Harness | chest armour of living bark with leaves |
| `ta_owl_mantle.webp` · Owlfeather Mantle | shoulder mantle of owl feathers |
| `ta_sapling_staff.webp` · Sapling Staff | staff with a living sapling on top |
| `ta_healer_pouch.webp` · Healer's Pouch | herb pouch with bandages |
| `ta_clear_tea.webp` · Clear Mind Tea | steaming wooden cup of tea |
| `ta_eagle_feathers.webp` · Eagle Feathers | two eagle feathers on a cord |
| `ta_story_pole.webp` · Story Pole | small carved story pole |
| `ta_patient_stance.webp` · Patient Stance | heavy hooves planted in grass |
| `ta_prayer_beads.webp` · Prayer Beads | wooden prayer beads |
| `ta_trail_wraps.webp` · Trail Wraps | leather wraps for hooves |
| `ta_round_boulders.webp` · Rounded Boulders | three smoothly rounded boulders |
