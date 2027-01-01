# Grafiki krasnoludów do wygenerowania

Razem 113 obrazów. Gra działa bez nich: w ich miejscu są rysowane zastępniki. Wystarczy wrzucić plik o podanej nazwie do folderu `src/game/art/dwarf/…` w repozytorium, a gra sama go pokaże. Może być `.webp`, `.png` lub `.jpg`, i można dodawać po jednym.

**Kolejność, która da najwięcej:** 1) sceny, 2) kompanie, 3) bohaterowie epiccy, 4) dzielnice (`dw_district_…`), 5) reszta.

**Styl, doklejany do każdego promptu:**

> Painted fantasy strategy game art, warm lamplight against cold blue stone, sturdy carved granite, iron and brass fittings, snow outside, rich but muted colours, clear silhouette, no text, no logos, no borders. Original dwarven design, not based on any existing game.

## Sceny

Folder `scenes/`, format start 16:9, pozostałe szerokie 5:1. 

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `start.webp` | a mountain fortress gate at dusk, warm light inside, snowy peaks (race choice screen) |
| `capital.webp` | very wide panorama of a great dwarven capital gate carved into a mountain, empty dark sky on the left for a title |
| `town.webp` | very wide panorama of a small dwarven mountain town, empty dark sky on the left for a title |

## Kompanie

Folder `companies/`, format kwadrat, 768 px. Jeden obraz na kompanię wystarczy. Dla osobnych rang dodaj numer, np. `dw_shieldwall-3.webp` (rangi 1 do 5).

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `dw_clan_levy.webp` · Clanhold Levy | dwarven militia with simple hammers and wooden round shields |
| `dw_shieldwall.webp` · Stonebrace Shieldwall | heavy dwarven infantry behind a wall of tall iron shields |
| `dw_musketeers.webp` · Peakwatch Musketeers | dwarven riflemen in fur-trimmed coats with long rifles |
| `dw_scatterguns.webp` · Tunnel Scatterguns | tunnel fighters with short wide-barrelled guns |
| `dw_ironboars.webp` · Ironboar Riders | dwarven riders on armoured mountain boars |
| `dw_breakers.webp` · Deephammer Breakers | dwarves with huge two-handed hammers made to crush armour |
| `dw_brawlers.webp` · Emberbrew Brawlers | wild tattooed dwarven brawlers with axes and a flask of strong drink |
| `dw_stormspeakers.webp` · Stormspeaker Shamans | dwarven storm shamans with totems and crackling lightning |
| `dw_menders.webp` · Cavern Menders | dwarven healer shamans with a warm water light and herbs |
| `dw_kegwardens.webp` · Kegwardens | stout dwarves carrying kegs and a banner, raising morale |
| `dw_thunderpipes.webp` · Thunderpipe Battery | a crew with a rack of small rocket tubes |
| `dw_grand_bombard.webp` · Grand Bombard Crew | a crew with one enormous mortar |
| `dw_iron_tortoise.webp` · Iron Tortoise | a riveted steam-driven armoured wagon shaped like a tortoise |
| `dw_runebound.webp` · Runebound Guard | elite guards in dark plate with glowing blue runes |
| `dw_sappers.webp` · Undermine Sappers | dwarven sappers with picks, lanterns and powder barrels |

## Bohaterowie

Folder `leaders/`, format kwadrat, 512 px, popiersie, twarz w górnej połowie. 

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `dw_tova.webp` | Tova Snowtrack, young female dwarven scout, fur hood, snow goggles |
| `dw_hulgar.webp` | Hulgar Mistpass, old male dwarven relic hunter, grey beard, lantern |
| `dw_sigga.webp` | Sigga Oakenboot, female dwarven pathfinder, braids, walking staff |
| `dw_brannoc.webp` | Brannoc Shieldbiter, male dwarven drill sergeant, dented helm |
| `dw_helka.webp` | Helka Boarsbane, female dwarven commander, boar tusk necklace |
| `dw_torvald.webp` | Torvald Anvilbrow, broad male dwarven captain, heavy brow, plate armour |
| `dw_runa.webp` | Runa Coinkeeper, female dwarven treasurer, gold scale on a chain |
| `dw_ottar.webp` | Ottar Slagfoot, sooty male dwarven forgemaster, leather apron |
| `dw_gudrun.webp` | Gudrun Deepwell, female dwarven mine warden, headlamp |
| `dw_embla.webp` | Embla Chiselhand, female dwarven chronicler, chisel and stone tablet |
| `dw_nori.webp` | Norrik Cogwhistle, male dwarven mechanic, brass monocle |
| `dw_yngvi.webp` | Yngvild Stormcairn, female dwarven shaman, storm-grey braids |
| `dw_hrodmar.webp` | EPIC: Hrodmar the Unmoved, giant-shouldered shield captain in ancient plate, scarred |
| `dw_aslaug.webp` | EPIC: Aslaug Emberheart, female master smith lit by molten metal, glowing hammer |
| `dw_kettil.webp` | EPIC: Kettil Nine-Lanterns, deep explorer hung with nine lit lanterns |
| `dw_solveig.webp` | EPIC: Solveig Thundercall, high shaman, lightning in her hair, carved totem |
| `dw_bjarki.webp` | EPIC: Bjarki Last-Out, lone survivor scout, missing eye, frozen beard |
| `dw_morga.webp` | EPIC: Morga Kegmother, mighty jovial brewmistress with a huge keg |
| `dw_oskar.webp` | EPIC: Oskar Boarfather, wild cavalry lord in boar hide, tusked helm |

## Budynki i dzielnice

Folder `buildings/`, format kwadrat, 768 px. Jeden obraz na budynek wystarczy. Dla poziomów dodaj numer, np. `dw_brewery-1.webp` do `dw_brewery-5.webp`. Brakujący poziom pokaże najbliższy niższy.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `dw_mushroom_hall.webp` · Grzybowa hala | a cool cave hall with terraces of giant edible mushrooms and dwarven gatherers |
| `dw_timber_drift.webp` · Skład stempli | a mine entrance stacked with pit props, sawn beams and a handcart |
| `dw_stone_gallery.webp` · Galeria kamieniarska | a gallery where stone blocks are cut straight from the corridor wall |
| `dw_deep_adit.webp` · Głęboka sztolnia | a deep mine tunnel following a glowing iron ore vein, minecart on rails |
| `dw_rune_smithy.webp` · Kuźnia runiczna | a smithy with an anvil, red hot steel and glowing carved runes |
| `dw_goldsmith_hall.webp` · Hala złotników | a market hall with goldsmiths' stalls, scales and coin chests |
| `dw_gearworks.webp` · Warsztat mechaników | a mechanics' workshop full of brass gears, clocks and pumps |
| `dw_hall_of_records.webp` · Sala kronik | a hall with tall stone tablets of chronicles and a reading lectern |
| `dw_ancestor_hall.webp` · Sala Przodków | a solemn hall with rows of ancestor statues and candle bowls |
| `dw_war_hall.webp` · Hala zbrojna klanów | a clan armoury hall with shields on pillars and a training floor |
| `dw_element_circle.webp` · Krąg żywiołów | a stone circle with fire, water and a small storm cloud, a shaman's altar |
| `dw_envoy_gate.webp` · Brama poselska | a richly carved inner gate with banners and a stone bench for envoys |
| `dw_masons_guild.webp` · Cech kamieniarzy | a masons' guild yard with scaffolding, cranes and stone arches |
| `dw_trail_post.webp` · Izba tropicieli | a snowbound scouts' lodge with skis, maps and lanterns |
| `dw_district_trade.webp` · Hale kupieckie | a long vaulted stone market hall with merchant stalls, scales and coin chests |
| `dw_district_dwellings.webp` · Komnaty mieszkalne | a cavern district of round-doored homes carved in the walls, shared hearth |
| `dw_district_caverns.webp` · Groty uprawne | a wide farming cavern with mushroom terraces and underground ponds |
| `dw_district_delvings.webp` · Dzielnica wydobywcza | a mining district with shafts, winches and ore heaps |
| `dw_district_elders.webp` · Krąg starszyzny | a council circle of carved stone seats under a dome |
| `dw_district_garrison.webp` · Dzielnica garnizonowa | a fortified tunnel district with towers, loopholes and barrels |
| `dw_district_elements.webp` · Dzielnica żywiołów | wind chimneys, an underground waterfall and an eternal flame |
| `dw_district_great_forge.webp` · Wielka Kuźnia | a vast forge district above a river of lava, steam hammers |
| `dw_council_table.webp` · Stół rady | a huge round granite table with carved seats |
| `dw_oath_archive.webp` · Archiwum przysiąg | a vault lined with small metal oath plates, some of them cracked |
| `dw_spore_cellar.webp` · Piwnica zarodników | a dark humid cellar with racks of spore jars |
| `dw_brewery.webp` · Browar | a brewery with copper kettles, pipes and stacked kegs |
| `dw_boar_pens.webp` · Zagrody dzików | sturdy stone pens with large shaggy mountain boars |
| `dw_cavern_gardens.webp` · Świetliste ogrody | a garden cave lit by bright crystal lamps |
| `dw_coal_pit.webp` · Szyb węglowy | a coal shaft with a hoist and black heaps |
| `dw_gem_grinder.webp` · Szlifiernia klejnotów | a gem cutting bench with grinding wheels and sparkling stones |
| `dw_stonecarvers.webp` · Mistrzowie dłuta | master carvers shaping a pillar and an arch |
| `dw_slate_kiln.webp` · Piec łupkowy | a kiln with stacks of slate tiles and crocks |
| `dw_drill_cavern.webp` · Grota musztry | an echoing drill cave with target dummies and marching lines |
| `dw_clan_armory.webp` · Zbrojownia klanów | racks of plate armour, axes and long guns, an ore press |
| `dw_spirit_menhir.webp` · Menhir duchów | an ancient standing stone with faint blue spirit light |
| `dw_rune_crypt.webp` · Krypta runiczna | a dark crypt with walls of dimly glowing runes |
| `dw_blast_furnace.webp` · Wielki piec | a towering blast furnace with molten metal pouring |
| `dw_gun_foundry.webp` · Ludwisarnia | a foundry casting cannon barrels and a bell |
| `dw_feast_hall.webp` · Biesiadna hala | a long feast table, roasts, mugs and a great fireplace |
| `dw_deep_watch.webp` · Straż głębin | a watch post with a bell and pickaxes at the edge of a dark shaft |
| `dw_saltpetre_works.webp` · Warzelnia saletry | boiling vats with yellow steam and salt crystals |
| `dw_steamworks.webp` · Zakłady parowe | a steam engine workshop with a riveted wagon and pumps |
| `dw_old_brewhouse.webp` · Stara warzelnia | an old village brewhouse in the snow with worn oak vats |

## Karty badań

Folder `research/`, format kwadrat, 768 px. Jeden obraz na gałąź.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `runecraft.webp` | a hammer striking glowing runes into steel |
| `ancestors.webp` | ancestor spirits of blue light around a stone altar |
| `deepdelving.webp` | a lift descending into a crystal-lit abyss |
| `blackpowder.webp` | powder barrels, a rifle and a flash of ignition |
| `brewing.webp` | copper kettles, hops and foaming mugs at a feast |
| `clan_moot.webp` | clan banners around a round granite table |
| `steamworks.webp` | a brass steam engine driving gears inside a mountain hall |
| `stoneshaping.webp` | a dwarf shaman shaping glowing granite with bare hands |
| `vaultkeeping.webp` | an iron vault door, ledgers and stacked gold bars |

## Wyposażenie

Folder `gear/`, format kwadrat, 256 px, przedmiot na ciemnym tle. 

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `rifled_barrel.webp` | long rifled gun barrel |
| `breech_loader.webp` | short breech loading rifle |
| `steelcore_ball.webp` | steel cored bullets |
| `slag_shot.webp` | pouch of ragged slag shot |
| `hook_bayonet.webp` | hooked bayonet |
| `volley_by_ranks.webp` | three ranks of rifles firing in turn |
| `storm_totem.webp` | wooden totem with lightning |
| `hearthfire_totem.webp` | totem with a warm flame |
| `rime_totem.webp` | totem covered in frost |
| `stormglass_lens.webp` | round lens with a storm inside |
| `ancestor_stone.webp` | carved palm-sized ancestor stone |
| `earthblood_staff.webp` | staff with a molten stone head |
| `weathered_hides.webp` | layered shaman hides |
| `renewal_chant.webp` | mug of light and drifting song runes |
| `runed_greathammer.webp` | two-handed hammer with runes |
| `hold_axes.webp` | bearded axe |
| `ironcapped_tusks.webp` | boar tusks with iron caps |
| `deepsteel_plate.webp` | dark steel breastplate |
| `grounding_rune.webp` | rune absorbing lightning |
| `bulwark_rune.webp` | shield-shaped rune |
| `courage_stout.webp` | dark beer in a horn |
| `ember_brandy.webp` | small bottle glowing orange |
| `stone_stance.webp` | dwarf boots planted on rock |
| `clan_standard.webp` | clan banner on a pole |
| `oath_of_the_hold.webp` | fist on an oath tablet |
