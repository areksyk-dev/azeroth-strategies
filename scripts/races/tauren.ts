import {
  bonus, bonuses, branchCards, breakthrough, building, company, endless, event, harmony, lasting, leader, opens, people, res, unit, variants, vein,
  type BuildingSheet, type CompanySheet, type LeaderSheet,
} from "./lib";

/** Tauren of Thunder Bluff: a people that takes from the land only as much as it can give back. */

const GRASS = ["plains", "farmland", "savanna", "hills", "forest", "enchanted"];
const ROCK = ["hills", "mountains", "barren", "blasted", "volcanic", "desert", "redridge"];
const TREES = ["forest", "jungle", "savanna", "hills", "enchanted", "redridge"];

export const buildings: BuildingSheet[] = [
  { id: "ta_kodo_farm", like: "farmstead", name: "Gospodarstwo pasterskie", text: "Kodo pasie się samo, wraca samo i samo decyduje, kto tu rządzi.", cost: { gold: 18, wood: 10 }, days: 26, jobs: 4, work: "herder", upkeep: .5, more: { resource: "food" }, art: "a tauren herding farm with grazing kodo beasts, low fences and green plains" },
  { id: "ta_wood_camp", like: "sawmill", name: "Obóz zbieraczy drewna", text: "Najpierw pytają drzewo o zgodę. Zapytane grzecznie, zwykle się nie sprzeciwia.", cost: { gold: 20, stone: 4 }, days: 28, jobs: 4, work: "forester", upkeep: .5, more: { resource: "wood" }, art: "a peaceful timber camp with stacked logs and planted saplings" },
  { id: "ta_stone_terrace", like: "quarry_works", name: "Taras kamienny", text: "Skałę bierze się warstwami, od góry, i po każdej warstwie się dziękuje.", cost: { gold: 18, wood: 8 }, days: 28, jobs: 4, work: "miner", upkeep: .5, more: { resource: "stone" }, art: "a terraced stone quarry on a mesa with rope lifts" },
  { id: "ta_careful_mine", like: "mine_works", name: "Ostrożna kopalnia", text: "Kopie wolno, zasypuje po sobie i zostawia tabliczkę z przeprosinami.", cost: { gold: 26, wood: 10 }, days: 28, jobs: 4, work: "miner", upkeep: .5, more: { resource: "ore" }, art: "a small tidy mine entrance with totems and flowers replanted on the spoil heap" },
  { id: "ta_open_forge", like: "forge", name: "Kuźnia na wietrze", text: "Miechy są zbędne. Wystarczy odsunąć zasłonę od zachodu.", cost: { gold: 38, stone: 12 }, days: 30, jobs: 4, work: "smith", upkeep: .5, more: { resource: "alloys" }, art: "an open-air forge on a cliff edge, fire fanned by wind through hide screens" },
  { id: "ta_trade_circle", like: "market", name: "Krąg wymiany", text: "Pieniądze są tu nowością. Uścisk dłoni wciąż waży więcej, zwłaszcza dosłownie.", cost: { gold: 22, wood: 12 }, days: 28, jobs: 4, work: "merchant", upkeep: .5, more: { resource: "gold" }, art: "a circle of blankets with pottery, hides and herbs being traded" },
  { id: "ta_hide_workshop", like: "workshop", name: "Warsztat skór", text: "Namioty, uprzęże i mokasyny w rozmiarze większym niż twoja głowa.", cost: { gold: 32, wood: 12 }, days: 30, jobs: 4, work: "artisan", upkeep: .5, more: { resource: "goods" }, art: "a leather workshop with painted hides, beads and giant harnesses" },
  { id: "ta_story_tent", like: "library", name: "Namiot opowieści", text: "Każda opowieść kończy się pytaniem. Uczniowie zostają, dopóki nie odpowiedzą.", cost: { gold: 36, wood: 14 }, days: 30, jobs: 4, work: "scholar", upkeep: .5, more: { resource: "research" }, art: "a great tent painted with star maps, an elder teaching calves" },
  { id: "ta_earth_altar", like: "chapel", name: "Ołtarz Matki Ziemi", text: "Kamień, garść ziemi i cisza. Więcej nie potrzeba.", cost: { gold: 26, wood: 16 }, days: 28, jobs: 4, work: "druid", upkeep: .5, more: { resource: "unity" }, art: "a simple earth altar with standing stones, feathers and wild flowers" },
  { id: "ta_brave_lodge", like: "barracks", name: "Dom śmiałków", text: "Szkoli kompanie. Pierwsza lekcja: kiedy nie walczyć. Trwa najdłużej.", cost: { gold: 28, wood: 14 }, days: 26, jobs: 4, work: "soldier", upkeep: .5, more: { resource: "manpower" }, art: "a warrior lodge with crossed totem clubs over the entrance" },
  { id: "ta_sky_lodge", like: "mage_tower", name: "Dom nieba", text: "Dach jest otwarty, żeby słyszeć pogodę. Bywa, że pogoda odpowiada.", cost: { gold: 44, stone: 18 }, days: 30, jobs: 4, work: "druid", upkeep: .5, more: { resource: "mana" }, art: "an open-roofed shaman lodge with wind chimes and lightning in the sky" },
  { id: "ta_guest_tent", like: "embassy", name: "Namiot gościnny", text: "Gość dostaje posiłek, koc i miejsce od zawietrznej. O politykę pyta się dopiero rano.", cost: { gold: 45, wood: 8 }, days: 30, jobs: 4, work: "administrator", upkeep: .5, more: { resource: "influence" }, art: "a wide guest tent with cushions, peace pipe and visitors of many races" },
  { id: "ta_pole_raisers", like: "builders_yard", name: "Stawiacze pali", text: "Zbiera i wysyła ekipy budowniczych. Niosą całą osadę na plecach, czasem razem z mieszkańcami.", cost: { gold: 36, wood: 22 }, days: 36, more: { trains: "builder" }, art: "tauren raising huge wooden poles and tent frames with ropes" },
  { id: "ta_trail_lodge", like: "scout_lodge", name: "Dom tropicieli", text: "Uczą się tu chodzić cicho. Przy tej wadze to prawdziwa sztuka.", cost: { gold: 28, wood: 12 }, days: 28, more: { trains: "scout" }, art: "a hunters' and trackers' lodge with maps on bark and trail markers" },

  { id: "ta_district_tents", like: "district_housing", name: "Krąg namiotów", text: "Wejścia patrzą na wschód, starsi patrzą na dzieci, dzieci patrzą na kolację.", cost: { gold: 34, wood: 32, stone: 6 }, days: 24, upkeep: 1, more: { housing: 34, district: { buildingSlots: 3, maxSectors: 6 } }, art: "a ring of tall painted tents and longhouses on green grass" },
  { id: "ta_district_plains", like: "district_farm", name: "Wspólne równiny", text: "Pastwiska, ogrody i dzikie łąki bez płotów. Kodo i tak by je zjadło.", cost: { gold: 32, wood: 18 }, days: 22, jobs: 6, work: "herder", upkeep: 1, more: { district: { terrains: GRASS, output: { food: 13 }, buildingSlots: 3, maxSectors: 7, accepts: ["ta_pemmican_store", "ta_wind_mill", "ta_wild_hives", "ta_berry_gardens", "ta_kodo_farm", "ta_kodo_pens", "ta_herb_garden", "saldean_storehouse", "workers_housing"] } }, art: "endless shared plains with herds, gardens and wildflowers" },
  { id: "ta_district_quarry", like: "district_mining", name: "Dary ziemi", text: "Drewno, kamień i ruda. Ziemia daje, dopóki nikt nie ciągnie za mocno.", cost: { gold: 38, wood: 18, stone: 4 }, days: 26, jobs: 6, work: "miner", upkeep: 1, more: { district: { terrains: [...new Set([...TREES, ...ROCK])], output: { wood: 6, ore: 4, stone: 5 }, outputTerrains: { wood: TREES, ore: ROCK, stone: ROCK }, occupationByTerrain: { forest: "forester", jungle: "forester", enchanted: "forester", savanna: "forester" }, buildingSlots: 3, maxSectors: 7, accepts: ["ta_smoke_pits", "ta_resin_tappers", "ta_wood_camp", "ta_trail_lodge", "workers_housing", "ta_stone_carvers", "ta_pottery", "ta_stone_terrace", "ta_careful_mine", "ta_open_forge", "ta_windstone_carvers", "jangolode_assay_office", "stormwind_foundry", "eastvale_joinery"] } }, art: "a modest resource district blending quarry terraces and managed woods" },
  { id: "ta_district_elders", like: "district_administration", name: "Krąg starszych", text: "Decyzje zapadają powoli i prawie nigdy nie trzeba ich powtarzać.", cost: { gold: 36, wood: 18, stone: 10 }, days: 26, jobs: 5, work: "administrator", upkeep: 1, more: { district: { output: { influence: 3, unity: 3 }, buildingSlots: 3, maxSectors: 4, accepts: ["ta_elder_fire", "ta_memory_poles", "ta_guest_tent", "ta_story_tent", "ta_earth_altar"] } }, art: "a circle of elder lodges with tall carved poles" },
  { id: "ta_district_braves", like: "district_military", name: "Obóz śmiałków", text: "Ziemia tu lekko drży. To rozgrzewka.", cost: { gold: 48, wood: 26, stone: 10 }, days: 30, jobs: 6, work: "soldier", upkeep: 2, more: { district: { output: { manpower: 6 }, buildingSlots: 3, maxSectors: 4, accepts: ["ta_wrestling_ground", "ta_shield_makers", "ta_brave_lodge", "ta_open_forge", "ta_trail_lodge", "ta_kodo_pens"] } }, art: "a warriors' camp with wrestling braves, kodo mounts and totem shields" },
  { id: "ta_district_skies", like: "district_magic", name: "Skała szamanów", text: "Najwyższa z półek skalnych. Bliżej nieba, dalej od hałasu.", cost: { gold: 56, wood: 18, stone: 20 }, days: 36, jobs: 6, work: "druid", upkeep: 2, more: { district: { output: { mana: 7 }, buildingSlots: 2, maxSectors: 4, accepts: ["ta_rain_basin", "ta_bark_scribes", "ta_sky_lodge", "ta_story_tent", "ta_earth_altar", "ta_dream_lodge"] } }, art: "a high mesa with shaman lodges, storm clouds and prayer flags" },
  { id: "ta_district_grove", name: "Święty gaj", text: "Dzielnica, której nie ma żaden inny lud. Mieszkają w niej głównie drzewa i mają pierwszeństwo.", cost: { gold: 58, wood: 34, stone: 12 }, days: 40, jobs: 6, work: "druid", upkeep: 1.5, more: { district: { output: { food: 3, mana: 3, unity: 3 }, buildingSlots: 3, maxSectors: 3, accepts: ["ta_totem_carvers", "ta_herb_garden", "ta_dream_lodge", "ta_healing_spring", "ta_earth_altar", "ta_wild_hives"] } }, art: "a sacred grove with ancient trees, glowing pools and spirit animals" },

  { id: "ta_elder_fire", like: "town_hall", name: "Ognisko starszych", text: "Głos ma ten, kto trzyma laskę. Laska waży tyle, żeby nikt nie mówił za długo.", cost: { gold: 26, wood: 12, stone: 8 }, days: 22, jobs: 3, work: "administrator", upkeep: .6, more: { requiresDistrict: "ta_district_elders", recipe: { inputs: {}, outputs: { influence: 3 } } }, art: "elders around a council fire passing a speaking staff" },
  { id: "ta_memory_poles", like: "civic_archive", name: "Pale pamięci", text: "Kronika w drewnie. Czyta się ją palcami, od dołu.", cost: { gold: 28, wood: 14 }, days: 24, jobs: 3, work: "scholar", upkeep: .7, more: { requiresDistrict: "ta_district_elders", recipe: { inputs: {}, outputs: { unity: 5 } } }, art: "a hall of tall carved history poles" },
  { id: "ta_pemmican_store", like: "grain_barn", name: "Skład suszonego mięsa", text: "Mięso z jagodami, które przetrwa zimę, wojnę i wizytę krewnych.", cost: { gold: 16, wood: 9 }, days: 16, jobs: 2, work: "herder", upkeep: .3, more: { requiresDistrict: "ta_district_plains", recipe: { inputs: {}, outputs: { food: 5 } } }, art: "raised storehouse with drying meat racks and berry baskets" },
  { id: "ta_wind_mill", like: "windmill", name: "Skrzydła na zboczu", text: "Skóry na długich żerdziach łapią wiatr i mielą ziarno. Wiatr dostaje pierwszą garść.", cost: { gold: 22, wood: 12 }, days: 20, jobs: 3, work: "artisan", upkeep: .4, more: { requiresDistrict: "ta_district_plains", recipe: { inputs: { food: 3 }, outputs: { goods: 4 } } }, art: "a hide-sailed windmill with feather ornaments on a hillside" },
  { id: "ta_wild_hives", like: "apiary", name: "Dzikie barcie", text: "Pszczoły dostają połowę miodu. Tak było ustalone.", cost: { gold: 20, wood: 8 }, days: 18, jobs: 2, work: "herder", upkeep: .4, more: { requiresDistrict: "ta_district_plains", recipe: { inputs: {}, outputs: { goods: 1, food: 3 } } }, art: "wild bee hives in hollow trunks with painted markings" },
  { id: "ta_berry_gardens", like: "market_gardens", name: "Ogrody trzech sióstr", text: "Kukurydza, fasola i dynia rosną razem, bo osobno się nudzą.", cost: { gold: 19, wood: 6 }, days: 18, jobs: 3, work: "herder", upkeep: .5, more: { requiresDistrict: "ta_district_plains", recipe: { inputs: {}, outputs: { food: 7 } } }, art: "companion-planted gardens of corn, beans and squash" },
  { id: "ta_smoke_pits", like: "charcoal_kiln", name: "Doły dymne", text: "Z powalonych przez burzę drzew robi się węgiel. Z pozostałych nic, bo stoją.", cost: { gold: 18, wood: 8 }, days: 18, jobs: 2, work: "forester", upkeep: .4, more: { requiresDistrict: "ta_district_quarry", recipe: { inputs: { wood: 3 }, outputs: { gold: 4, ore: 1 } } }, art: "covered charcoal pits with slow smoke under a windy sky" },
  { id: "ta_resin_tappers", like: "resin_works", name: "Zbieracze żywicy", text: "Jedno nacięcie na drzewo i opatrunek po wszystkim.", cost: { gold: 18, wood: 8 }, days: 18, jobs: 3, work: "artisan", upkeep: .4, more: { requiresDistrict: "ta_district_quarry", recipe: { inputs: { wood: 1 }, outputs: { goods: 2 } } }, art: "tauren tapping resin into clay bowls, bandaged trees" },
  { id: "ta_stone_carvers", like: "stonecutters", name: "Rzeźbiarze skał", text: "W każdym głazie coś siedzi. Trzeba tylko usunąć to, co je zasłania.", cost: { gold: 20, wood: 8 }, days: 20, jobs: 3, work: "miner", upkeep: .5, more: { requiresDistrict: "ta_district_quarry", recipe: { inputs: {}, outputs: { stone: 5 } } }, art: "carvers chiselling animal shapes from boulders" },
  { id: "ta_pottery", like: "lime_kiln", name: "Garncarnia", text: "Dzbany lepi się kopytem, zdobi rogiem, a tłucze zwykle ogonem.", cost: { gold: 22, stone: 10 }, days: 21, jobs: 2, work: "artisan", upkeep: .4, more: { requiresDistrict: "ta_district_quarry", recipe: { inputs: { stone: 3 }, outputs: { goods: 3 } } }, art: "a pottery with geometric painted jars drying in the sun" },
  { id: "ta_wrestling_ground", like: "drill_yard", name: "Plac zapaśników", text: "Kto wypchnie drugiego poza krąg, ten wygrywa. Krąg co roku trzeba powiększać.", cost: { gold: 22, wood: 10 }, days: 18, jobs: 3, work: "soldier", upkeep: .5, more: { requiresDistrict: "ta_district_braves", recipe: { inputs: { food: 2 }, outputs: { manpower: 5 } } }, art: "two huge tauren wrestling in a circle of stones" },
  { id: "ta_shield_makers", like: "armory", name: "Wytwórcy tarcz", text: "Przezbraja kompanie i wiąże rudę ze skórą. Tarcza ma chronić dwóch, bo obok zawsze ktoś stoi.", cost: { gold: 30, wood: 12, stone: 8 }, days: 24, jobs: 3, work: "smith", upkeep: .6, more: { requiresDistrict: "ta_district_braves", recipe: { inputs: { ore: 2, wood: 1 }, outputs: { alloys: 2.5 } } }, art: "craftsmen making giant painted hide shields and totem maces" },
  { id: "ta_rain_basin", like: "arcane_well", name: "Misa deszczowa", text: "Zbiera wodę, w której niebo było przynajmniej raz.", cost: { gold: 24, stone: 14 }, days: 22, jobs: 3, work: "druid", upkeep: .6, more: { requiresDistrict: "ta_district_skies", recipe: { inputs: {}, outputs: { mana: 4 } } }, art: "a wide carved stone basin reflecting stars" },
  { id: "ta_bark_scribes", like: "scriptorium", name: "Pisarze na korze", text: "Zapisują sny, zanim zdążą wyschnąć.", cost: { gold: 28, wood: 10, stone: 6 }, days: 24, jobs: 3, work: "scholar", upkeep: .6, more: { requiresDistrict: "ta_district_skies", recipe: { inputs: { mana: 1, ancestor_sage: 1 }, outputs: { research_magic: 5 } } }, art: "scribes painting symbols on birch bark by oil lamps" },

  { id: "ta_totem_carvers", name: "Snycerze totemów", text: "Najpierw pytają pień, kim chce zostać. Orły zdarzają się najczęściej.", cost: { gold: 40, wood: 24, stone: 8 }, days: 28, jobs: 3, work: "artisan", upkeep: .8, more: { requiresDistrict: "ta_district_grove", recipe: { inputs: { wood: 2 }, outputs: { unity: 4, windstone: .5 } } }, art: "carvers working on giant animal totems" },
  { id: "ta_herb_garden", name: "Ogród ziół przodków", text: "Święte ziele rośnie tu tylko wtedy, gdy ktoś mu śpiewa. Fałsz mu nie przeszkadza.", cost: { gold: 28, wood: 10 }, days: 20, jobs: 3, work: "druid", upkeep: .5, more: { requiresDistrict: "ta_district_grove", recipe: { inputs: { food: 1 }, outputs: { ancestor_sage: 1.5 } } }, art: "a lush herb garden with glowing silver sage" },
  { id: "ta_dream_lodge", name: "Dom snów", text: "Druidzi śpią tu po to, żeby pracować. Zazdroszczą im wszyscy poza śpiącymi.", cost: { gold: 48, wood: 20, stone: 14 }, days: 32, jobs: 4, work: "druid", upkeep: 1, more: { requiresDistrict: "ta_district_grove", recipe: { inputs: { ancestor_sage: 1 }, outputs: { mana: 4, research_magic: 4 } } }, art: "a round lodge with sleeping druids and green dream mist" },
  { id: "ta_healing_spring", name: "Uzdrawiające źródło", text: "Woda jest lodowata. Większość chorych zdrowieje od samej myśli.", cost: { gold: 34, wood: 10, stone: 16 }, days: 26, jobs: 3, work: "druid", upkeep: .7, more: { requiresDistrict: "ta_district_grove", recipe: { inputs: {}, outputs: { unity: 2, food: 3, manpower: 1 } } }, art: "a sacred spring with stone steps and healing light" },
  { id: "ta_kodo_pens", name: "Zagroda kodo bojowych", text: "Kodo uczy się tu nie bać rogów, ognia i cudzych planów.", cost: { gold: 36, wood: 20 }, days: 26, jobs: 3, work: "herder", upkeep: .8, more: { requiresDistrict: "ta_district_plains", recipe: { inputs: { food: 3 }, outputs: { manpower: 3, goods: 2 } } }, art: "armoured war kodo being trained in a large pen" },
  { id: "ta_windstone_carvers", name: "Szlifiernia kamienia wiatru", text: "Dobrze oszlifowany kamień gwiżdże. Źle oszlifowany gwiżdże fałszywie i ciągle.", cost: { gold: 40, wood: 12, stone: 10 }, days: 28, jobs: 3, work: "artisan", upkeep: .7, more: { requiresDistrict: "ta_district_quarry", recipe: { inputs: { stone: 2 }, outputs: { windstone: 1, gold: 2 } } }, art: "craftsmen polishing pale blue humming stones" },
  { id: "ta_vision_lodge", name: "Dom przy Pools of Vision", text: "Tafla pokazuje to, co ważne. Rzadko jest to, o co pytano. Można go postawić tylko w Thunder Bluff.", cost: { gold: 52, wood: 18, stone: 18 }, days: 34, jobs: 4, work: "druid", upkeep: 1, more: { recipe: { inputs: { mana: 1 }, outputs: { research_magic: 4, research_society: 3, influence: 1 } } }, art: "a cave lodge beside luminous reflecting pools" },
  { id: "ta_great_lifts", name: "Wielkie windy", text: "Deski, liny i zaufanie. Łączą równinę ze szczytem i handel z resztą świata.", cost: { gold: 54, wood: 30, stone: 8 }, days: 34, jobs: 4, work: "merchant", upkeep: 1, more: { recipe: { inputs: { wood: 1 }, outputs: { gold: 6, goods: 3 } } }, art: "giant wooden cliff lifts carrying kodo and carts up a mesa" },
];

export const companies: CompanySheet[] = [
  { id: "ta_herders", name: "Long Meadow Herders", role: "infantry", men: 18, hall: 1, days: 13, cost: { gold: 18 }, command: 1, strong: "Najtańszy oddział, a i tak każdy z nich jest większy od rycerza.", weak: "Wolą rozmawiać. Bez wsparcia szybko się wycofują.", combat: { melee: 1.05, defense: 1.05, morale: 60, speed: .5, charge: .3 }, art: "tauren herdsmen with staffs and wooden clubs" },
  { id: "ta_braves", name: "Plains Braves", role: "infantry", men: 12, hall: 1, days: 19, cost: { gold: 30, wood: 6 }, command: 1, strong: "Spokojni, twardzi i bardzo ciężcy. Dwunastu trzyma linię za dwudziestu.", weak: "Mało ludzi. Zmasowany ostrzał szybko robi luki.", combat: { melee: 1.8, defense: 1.65, morale: 80, speed: .5, charge: .45 }, art: "tauren warriors with totem maces and painted hide shields" },
  { id: "ta_longhorns", name: "Longhorn Spears", role: "infantry", men: 13, hall: 1, days: 22, cost: { gold: 30, wood: 12 }, command: 2, strong: "Włócznie dłuższe niż koń. Zatrzymują 65% szarży.", weak: "Bardzo wolni i łatwi do obejścia.", combat: { melee: 1.6, defense: 1.6, speed: .4, charge: .15, brace: .65, morale: 78, meleeVs: { cavalry: 1.6 } }, style: "pike", art: "tauren lancers with enormous long spears" },
  { id: "ta_hunters", name: "Farstride Hunters", role: "ranged", men: 13, hall: 1, days: 23, cost: { gold: 33, wood: 9 }, command: 2, strong: "Łuki wielkości dwóch ludzi: najdalszy strzał wśród zwykłych kompanii.", weak: "Strzelają powoli, a w zwarciu szukają wymówek.", combat: { ranged: 1.3, range: 46, melee: .85, defense: .9, speed: .56, morale: 66, armorPierce: .15 }, style: "bow", art: "tauren archers with giant bows and feathered arrows" },
  { id: "ta_windslings", name: "Windsling Throwers", role: "ranged", men: 13, hall: 2, days: 23, cost: { gold: 36, windstone: 1 }, command: 2, strong: "Kamienie wiatru wracają do ręki. Dobrze przebijają pancerze i nieźle radzą sobie w zwarciu.", weak: "Krótki zasięg.", combat: { ranged: 1.5, range: 27, armorPierce: .35, melee: 1.05, defense: 1.05, speed: .58, morale: 70 }, style: "bow", art: "tauren slingers whirling humming blue stones" },
  { id: "ta_stormcallers", name: "Skybreaker Shamans", role: "ranged", men: 9, hall: 1, days: 29, cost: { gold: 40, mana: 10 }, command: 2, strong: "Piorun ogłusza sąsiednie szyki i nie zważa na las.", weak: "Jest ich dziewięciu. Dobiegnięcie do nich kończy burzę.", combat: { ranged: 1.62, range: 35, magic: true, shock: 1.35, splash: .12, melee: .7, defense: .85, speed: .46, morale: 72 }, style: "shaman", art: "tauren shamans calling lightning with raised totems" },
  { id: "ta_totembearers", name: "Totem Bearers", role: "support", men: 9, hall: 1, days: 24, cost: { gold: 36, wood: 10 }, command: 2, strong: "Wkopany totem osłania sąsiadów przed magią i dodaje im ducha.", weak: "Leczą niewiele i ruszają się niechętnie.", combat: { rally: .16, wardAura: .16, heal: .02, melee: .9, defense: 1.2, speed: .42, morale: 86 }, art: "tauren carrying giant carved totems on their backs" },
  { id: "ta_grovekeepers", name: "Grove Keepers", role: "support", men: 9, hall: 2, days: 31, cost: { gold: 48, mana: 8, ancestor_sage: 1 }, command: 3, strong: "Najlepsi uzdrowiciele w Azeroth: rany zasklepiają się w marszu.", weak: "Prawie nie walczą.", combat: { heal: .115, rally: .08, melee: .6, defense: .85, speed: .48, morale: 76 }, art: "tauren druids with leafy antlers healing with green light" },
  { id: "ta_kodoriders", name: "Kodo Riders", role: "cavalry", men: 10, hall: 2, days: 28, cost: { gold: 48, food: 18 }, command: 2, strong: "Ciężka jazda dla cierpliwych. Kodo nie zauważa pierwszych dwóch włóczni.", weak: "Najwolniejsza jazda w grze.", combat: { melee: 2.15, charge: 1.15, defense: 1.9, speed: .72, morale: 82 }, art: "tauren riders on massive kodo beasts with lances" },
  { id: "ta_kododrums", name: "Kodo Drummers", role: "support", men: 8, hall: 2, days: 29, cost: { gold: 46, food: 14, wood: 8 }, command: 3, strong: "Bęben na grzbiecie kodo słychać dwie doliny dalej. Potężne wsparcie morale i twardy zwierz.", weak: "Nie leczą i zajmują dużo miejsca.", combat: { rally: .33, melee: 1.2, defense: 1.7, speed: .66, morale: 92 }, art: "drummers with huge drums mounted on a kodo" },
  { id: "ta_bearforms", name: "Bearform Druids", role: "infantry", men: 10, hall: 3, days: 33, cost: { gold: 58, mana: 10, ancestor_sage: 1 }, command: 3, strong: "Niedźwiedź wielkości wozu, który potrafi opatrzyć własne rany.", weak: "Magia budzi ich z transu. Są na nią wrażliwi.", combat: { melee: 2.75, defense: 2.05, speed: .68, morale: 88, charge: .7, heal: .015, magicGuard: -.12, meleeVs: { ranged: 1.2 } }, art: "druids shapeshifting into enormous horned bears" },
  { id: "ta_thunderhoof", name: "Thunderhoof Chargers", role: "infantry", men: 12, hall: 3, days: 29, cost: { gold: 52, food: 12, alloys: 4 }, command: 3, strong: "Nie potrzebują wierzchowców. Opuszczają rogi i biegną.", weak: "Po szarży łapią oddech w samym środku wroga.", combat: { melee: 2.2, defense: 1.35, speed: .86, charge: 1.35, morale: 86, meleeVs: { ranged: 1.25, support: 1.2 } }, art: "tauren charging horns-first with twin axes, ground cracking" },
  { id: "ta_boulderhurlers", name: "Boulder Hurlers", role: "siege", men: 7, hall: 2, days: 32, cost: { gold: 48, stone: 24 }, command: 3, strong: "Żywe katapulty: chodzą szybciej niż machiny i potrafią się obronić.", weak: "Mniejszy zasięg i słabszy ostrzał niż u prawdziwej machiny.", combat: { ranged: 2.6, range: 50, splash: .4, speed: .46, defense: 1.5, melee: 1.7, morale: 78 }, art: "giant tauren throwing boulders over their heads" },
  { id: "ta_earthwarders", name: "Earthwarders", role: "infantry", men: 11, hall: 3, days: 32, cost: { gold: 54, stone: 12, windstone: 2 }, command: 3, strong: "Skóra jak skała, i to dosłownie. Mocna osłona przed pociskami i czarami.", weak: "Uderzają rzadko i prawie nie gonią.", combat: { melee: 1.5, defense: 2.75, morale: 92, speed: .34, charge: .1, brace: .45, projectileGuard: .2, magicGuard: .18 }, art: "tauren with stone-covered skin and slab shields" },
  { id: "ta_dawnhoof", name: "Dawnhoof Guard", role: "infantry", men: 13, hall: 4, days: 37, cost: { gold: 74, alloys: 10, ancestor_sage: 2 }, command: 4, strong: "Straż wschodzącego słońca. Leczy siebie, dodaje ducha innym i nie zna słowa odwrót.", weak: "Droga i powolna w szkoleniu.", combat: { melee: 2.45, defense: 2.4, morale: 95, speed: .46, charge: .45, heal: .009, rally: .05 }, art: "golden-armoured tauren champions with sun discs" },
  { id: "ta_highbluff", name: "Highbluff Sentinels", role: "infantry", men: 14, hall: 4, days: 38, cost: { gold: 72, alloys: 8, windstone: 5 }, command: 4, strong: "Halabardy z ostrzem z kamienia wiatru tną pancerz i zatrzymują szarże.", weak: "Skupiony ogień armat to ich jedyny, ale poważny problem.", combat: { melee: 2.85, defense: 2.45, morale: 95, speed: .48, charge: .4, brace: .5, meleeArmorPierce: .4 }, style: "pike", art: "elite tauren guards with halberds and eagle-feather mantles" },
];

export const leaders: LeaderSheet[] = [
  ["ta_ahnola", "Ahnola Softstep", "scout", "pathfinder", 26, 0, "young female tauren tracker with cream fur"],
  ["ta_takoda", "Takoda Riverhorn", "scout", "relic_hunter", 38, 1, "male tauren explorer with bone charms"],
  ["ta_wenuma", "Wenuma Skywatcher", "scout", "pathfinder", 49, 2, "older female tauren with eagle on her arm"],
  ["ta_horun", "Horun Stonehoof", "marshal", "drillmaster", 41, 0, "broad black-furred male tauren warrior"],
  ["ta_maleka", "Maleka Drumheart", "marshal", "recruiter", 36, 1, "female tauren commander with war drum"],
  ["ta_brunoh", "Brunoh Highbluff", "marshal", "drillmaster", 57, 2, "scarred grey male tauren with halberd"],
  ["ta_sehana", "Sehana Threebaskets", "steward", "quartermaster", 44, 0, "female tauren with woven baskets"],
  ["ta_okomo", "Okomo Slowhammer", "steward", "forgemaster", 52, 1, "male tauren smith, patient eyes, big hammer"],
  ["ta_nayeli", "Nayeli Fairtrade", "steward", "treasurer", 48, 2, "elegant female tauren trader with beads"],
  ["ta_ruskah", "Ruskah Cloudreader", "scholar", "arcanist", 59, 0, "white-furred male tauren weather shaman"],
  ["ta_imalaya", "Imalaya Mossmane", "scholar", "earthspeaker", 55, 1, "female tauren druid with moss in her mane"],
  ["ta_tohopka", "Tohopka Ropebridge", "scholar", "machinist", 46, 2, "male tauren builder with ropes and pulleys"],
  ["ta_kohana", "Kohana Thunderstride", "marshal", "warbringer", 45, 3, "legendary male tauren chieftain mid-charge, lightning"],
  ["ta_shenandra", "Shenandra Quietstorm", "marshal", "drillmaster", 50, 3, "calm female tauren general, storm behind her"],
  ["ta_wichaha", "Wichaha Endless-Trail", "scout", "pathfinder", 61, 3, "ancient male tauren wanderer with staff of feathers"],
  ["ta_aponi", "Aponi Goldengrass", "steward", "treasurer", 47, 3, "radiant female tauren steward in fields of gold"],
  ["ta_yahto", "Yahto Kodofather", "steward", "herdsman", 58, 3, "huge bearded male tauren with kodo calves"],
  ["ta_nokomi", "Nokomi Earthvoice", "scholar", "earthspeaker", 72, 3, "very old female tauren, glowing earth runes"],
  ["ta_hakan", "Hakan Moonantler", "scholar", "arcanist", 64, 3, "male tauren archdruid with moonlit antlers"],
];

const tech = [
  ...branchCards({ id: "society.great_circle", name: "The Great Circle", odd: ["riteStrength", .03], even: ["yield:unity", .02], cross: ["society.stewardship", "society.culture"],
    cards: ["Thank the Rain", "First Snow, First Story", "The Turning Year", "Gifts Left on Stones", "Four Fires", "Songs for Each Moon", "The Longest Night", "Dancers in Rings", "What the River Said", "Shared Silence", "Harvest Without Greed", "Guests From Every Tribe", "The Wheel Unbroken", "Names for the Winds", "A Circle Without Edge", "The Year That Never Ends"],
    extra: { 3: [bonus("harmony", 2)], 7: [bonus("harmony", 2)], 11: [bonus("harmony", 3)] } }),
  ...branchCards({ id: "magic.totemcraft", name: "Totemcraft", odd: ["totemPower", .03], even: ["yield:windstone", .04], cross: ["magic.enchanting", "magic.wards"],
    cards: ["Ask the Log First", "Humming Stones", "Totem of the Eagle", "Faces to the Four Winds", "Roots Under the Pole", "Windstone Eyes", "Voices Between Totems", "Painted Wings", "Totem Roads", "Stone That Sings", "The Fifth Face", "Carvers of the High Mesa", "Totems Talk at Night", "Light in the Grain", "One Tree, Four Spirits", "The World Pole"],
    extra: { 1: [opens("ta_totem_carvers")], 3: [unit("ta_totembearers", "Totem Bearers")], 5: [opens("ta_windstone_carvers")], 7: [unit("ta_windslings", "Windsling Throwers")], 9: [bonus("totemReach", 1)], 15: [bonus("totemReach", 1)] } }),
  ...branchCards({ id: "magic.wildshape", name: "Wild Shapes", odd: ["yield:mana", .02], even: ["march", .015], cross: ["magic.anomalies", "magic.scrying"],
    cards: ["Fur and Patience", "Borrowed Paws", "The Bear's Sleep", "Feathers in the Tent", "Claws That Remember", "Running on Four", "Bearform", "Cat in Tall Grass", "The Stag's Road", "Seal and Current", "Two Hearts", "The Flight of Storm Crows", "Shapes Without Names", "The Herd Mind", "Bark for Skin", "Every Beast a Brother"],
    extra: { 7: [unit("ta_bearforms", "Bearform Druids")] } }),
  ...branchCards({ id: "society.herds", name: "The Great Herds", odd: ["yield:food", .02], even: ["yield:goods", .02], cross: ["society.veterinary", "society.veterinary"],
    cards: ["Walk With Them", "Bells on Kodo", "Saddles for Giants", "Milk and Blankets", "Drums on Four Legs", "Calving Season", "Kodo in Armour", "Dung Fires", "Rivers of Hide", "Herd Healers", "The White Kodo", "Caravans That Graze", "A Hundred Bells", "No Fences", "Old Bulls Lead", "The Herd Covers the Hills"],
    extra: { 3: [unit("ta_kodoriders", "Kodo Riders"), opens("ta_kodo_pens")], 5: [unit("ta_kododrums", "Kodo Drummers")] } }),
  ...branchCards({ id: "engineering.lodge_building", name: "Lodge Building", odd: ["housing", .02], even: ["construction", .025], cross: ["engineering.building", "engineering.roads"],
    cards: ["Poles and Patience", "Knots That Hold", "The Long Lodge", "Lifts on the Mesa", "Hides Against Hail", "Bridges of Rope", "Totem Pillars", "Homes That Move", "Mesa Terraces", "Counterweights", "Roofs Like Wings", "Villages in a Day", "The Hanging Camp", "Ladders to the Clouds", "Halls Without Nails", "The Bluff Above All Bluffs"] }),
  ...branchCards({ id: "magic.herbalism", name: "Ancestral Herbs", odd: ["yield:ancestor_sage", .05], even: ["recovery", .025], cross: ["magic.alchemy", "magic.alchemy"],
    cards: ["Silver Leaves", "Bitter Teas", "Gardens That Listen", "Bark Bandages", "Smoke for Good Dreams", "Roots at Midnight", "The Healer's Pouch", "Seeds of Mulgore", "Spring Water Cures", "Sage on the Wind", "Plants That Remember", "Moss for Deep Wounds", "The Garden Tent", "Blossoms in Snow", "Leaves of the First Tree", "Nothing Left to Cure"],
    extra: { 1: [opens("ta_herb_garden")], 5: [opens("ta_dream_lodge")], 9: [opens("ta_healing_spring")] } }),
  ...branchCards({ id: "society.wandering", name: "Paths of the Wanderers", odd: ["claim", .025], even: ["march", .015], cross: ["society.frontier", "society.supply_offices"],
    cards: ["Follow the Grass", "Light Packs", "Winter Camps", "Stars for Maps", "Camps That Stay", "Old Trails Reopened", "Greeting New Land", "Feet Like Drums", "Seven Valleys", "Rain at Our Backs", "The Second Homeland", "Runners of the Ridge", "Where Rivers Part", "Trail Songs", "Land That Knows Us", "The Road Is Home"] }),
  ...branchCards({ id: "society.elders", name: "Council of Elders", odd: ["yield:influence", .02], even: ["research:society", .02], cross: ["society.diplomacy", "society.law"],
    cards: ["Speak Last", "The Speaking Staff", "Advice by Firelight", "Grandmothers' Vote", "Pipe Before Treaty", "The Patient Answer", "Peace Sticks", "Every Voice Once", "Letters in Bead", "Judges on Foot", "Envoys With Gifts", "A Hundred Winters", "Teaching the Hasty", "The Listener's Seat", "Words Carried Far", "The Quiet Rule"],
    extra: { 7: [bonus("harmony", 2)] } }),
  ...branchCards({ id: "engineering.hidework", name: "Hide and Horn", odd: ["yield:goods", .025], even: ["yield:wood", .02], cross: ["engineering.stores", "engineering.textiles"],
    cards: ["Waste Nothing", "Bone Needles", "Layered Hides", "Shared Shields", "Horn Bows", "Sinew and Glue", "Hide Boats", "Beaded Armour", "Painted Shields", "Fringe and Feather", "Tents by Trade", "Drumskins", "Hides Like Iron", "The Carver's Bench", "Horn, Stone and Wind", "Gifts of the Last Hunt"] }),
  breakthrough("magic.tauren_breakthrough.01", "Totems in Bloom", "Totemcraft", "enchanting", 4, ["magic.totemcraft.05", "magic.herbalism.05"], [["totemPower", .1], ["yield:ancestor_sage", .1]]),
  breakthrough("society.tauren_breakthrough.01", "The Travelling Festival", "The Great Circle", "culture", 5, ["society.great_circle.07", "society.wandering.07"], [["riteStrength", .12], ["claim", .1]]),
  breakthrough("society.tauren_breakthrough.02", "Herds as Wealth", "The Great Herds", "veterinary", 5, ["society.herds.07", "engineering.hidework.07"], [["yield:food", .1], ["yield:goods", .1]]),
  breakthrough("magic.tauren_breakthrough.02", "Speaking With Beasts", "Wild Shapes", "anomalies", 6, ["magic.wildshape.09", "society.herds.09"], [["harmony", 4], ["recovery", .15]]),
  breakthrough("engineering.tauren_breakthrough.01", "Living Pillars", "Lodge Building", "building", 6, ["engineering.lodge_building.09", "magic.totemcraft.09"], [["housing", .1], ["construction", .12]]),
  breakthrough("society.tauren_breakthrough.03", "The Council of All Peoples", "Council of Elders", "diplomacy", 7, ["society.elders.11", "society.great_circle.11"], [["yield:influence", .15], ["yield:unity", .1]]),
  breakthrough("magic.tauren_breakthrough.03", "The Emerald Path", "Wild Shapes", "scrying", 7, ["magic.wildshape.11", "magic.herbalism.11"], [["research:magic", .12], ["yield:mana", .12]]),
  breakthrough("magic.tauren_breakthrough.04", "The Earth Mother's Breath", "Totemcraft", "enchanting", 8, ["magic.totemcraft.13", "society.great_circle.13"], [["totemPower", .2], ["riteStrength", .15], ["harmony", 5]]),
  endless("society.tauren_endless.01", "Another Turn of the Wheel", "culture", ["riteStrength", .03]),
  endless("magic.tauren_endless.01", "One More Face on the Totem", "enchanting", ["totemPower", .03]),
  endless("engineering.tauren_endless.01", "Better Knots", "building", ["housing", .02]),
];

const renamed = {
  ...variants("magic.arcana", "Sky Reading", ["Which Way the Crows Fly", "Clouds With Names", "Rain by Request", "The Listening Mesa", "Wind in a Jar", "Thunder's Footsteps", "Stars Over Mulgore", "Two Skies", "Storms at Arm's Length", "The Dew Calendar", "Rivers of Air", "Mist That Obeys", "Eclipse Songs", "The Tallest Lodge", "The Sky's Own Handwriting", "Weather as a Friend"]),
  ...variants("magic.battle", "Thunder Calling", ["Static in the Mane", "Rolling Thunder", "Skybreakers", "Hail on Command", "Forked Tongues", "Skin of Stone", "Storm on a Leash", "Grounding Stakes", "Earthwarders", "The Eye of Calm", "Lightning Twice", "Tremors Underfoot", "Black Clouds Gather", "Winds That Shove", "The Sky Falls Gently", "Judgement of Thunder"],
    { 3: [unit("ta_stormcallers", "Skybreaker Shamans")], 9: [unit("ta_earthwarders", "Earthwarders")] }),
  ...variants("magic.light", "Earthmending", ["Hands in the Soil", "Breathing Slowly", "Warm Stones", "Moonlit Water", "The Mending Circle", "Grove Keepers", "Leaves Over Wounds", "Sleep of the Forest", "Dawnhoof Vows", "Rain on Fever", "The Grown Splint", "Seeds in Old Scars", "Sunlit Shields", "The Garden of Rest", "Winter's Mercy", "The Earth Gives Back"],
    { 6: [unit("ta_grovekeepers", "Grove Keepers")], 9: [unit("ta_dawnhoof", "Dawnhoof Guard")] }),
  ...variants("engineering.farming", "Plains Gathering", ["Follow the Berries", "Three Sisters", "Digging Sticks", "Resting Fields", "Baskets on Every Back", "Wild Grain", "Rain Ditches", "Seeds in Song", "Gardens Without Rows", "Terraces of the Mesa", "Honey Trees", "Drying Racks", "Thank-You Furrows", "Deep-Rooted Corn", "Meadows That Feed", "The Generous Plain"]),
  ...variants("engineering.siege", "Falling Stones", ["Pick It Up", "Throw It", "Boulder Hurlers", "Carry Slings", "Round Is Better", "Resting Stones", "Aim With the Horns", "Throwing Uphill", "The Stone Relay", "Kodo Sledges", "Shoulder the Gate", "Rope and Boulder", "Rolling Hills", "The Long Lob", "Avalanche on Foot", "The Mountain Lends a Hand"],
    { 3: [unit("ta_boulderhurlers", "Boulder Hurlers")] }),
  ...variants("society.military", "Braves of the Plains", ["The First Hunt", "Shoulder to Shoulder", "Longhorn Spears", "Bows Taller Than Men", "Stand and Breathe", "War Camps", "Horns Down", "Shields for Two", "Sentinels of the Bluff", "Slow Is Steady", "Braves and Elders", "The Muster Drum", "Ground That Trembles", "Lessons of Retreat", "The Patient Host", "The Plain Itself Rises"],
    { 1: [unit("ta_herders", "Long Meadow Herders")], 3: [unit("ta_longhorns", "Longhorn Spears")], 4: [unit("ta_hunters", "Farstride Hunters")], 7: [unit("ta_thunderhoof", "Thunderhoof Chargers")], 9: [unit("ta_highbluff", "Highbluff Sentinels")] }),
};

const events = [
  event("white_calf", "high", 6, "Białe cielę", "W stadzie urodziło się białe kodo. Pasterze zdjęli czapki, starsi zdjęli buty, a cielę zjadło jedno i drugie.", [
    ["Ogłosić święto", "Żywność za wielką jedność.", { food: 20 }, "Przyszły rodziny z siedmiu dolin. Cielę przespało całą ceremonię.", [res({ unity: 25 }), harmony(5)]],
    ["Pozwolić mu odejść wolno", "Ziemia to zapamięta.", null, "Odeszło o świcie z całym stadem. Wróciło jesienią z dwoma stadami.", [harmony(8), lasting("Stado białego kodo", { food: 4 }, 12)]]], true),
  event("angry_spring", "low", 10, "Źródło wyschło z gniewu", "Woda pod osadą cofnęła się w jedną noc. Na dnie leżą skorupy, żużel i czyjś but.", [
    ["Wysprzątać i przeprosić", "Trochę dóbr, dużo dobrej woli.", { goods: 10 }, "Woda wróciła trzeciego dnia. But też, ale czysty.", [harmony(14)]],
    ["Wykopać głębszą studnię", "Szybko i po swojemu.", { stone: 12 }, "Woda jest. Smakuje jak wyrzut sumienia.", [res({ food: 15 }), harmony(-6)]]]),
  event("tremor", "low", 10, "Ziemia się otrząsa", "Lekkie wstrząsy idą od strony kopalni. Kodo położyły się wszystkie w jednym kierunku i nie chcą wstać.", [
    ["Zamknąć sztolnie na miesiąc", "Mniej rudy, spokojniejsza ziemia.", { ore: 12 }, "Wstrząsy ustały. Kodo wstały i udają, że nic się nie stało.", [harmony(12)]],
    ["Kopać dalej, tylko ciszej", "Ryzyko zawału.", null, "Udało się. Górnicy do dziś szepczą z przyzwyczajenia.", [res({ ore: 20, windstone: 3 }), harmony(-5)], .5, 0, "Skała siadła z westchnieniem. Zdążyli prawie wszyscy.", [people(.05), harmony(-8)]]]),
  event("sleeping_tree", null, 8, "Najstarsze drzewo prosi o ciszę", "Druid twierdzi, że najstarsze drzewo w gaju chciałoby się wreszcie wyspać. Tartak pracuje sto kroków dalej.", [
    ["Przenieść tartak", "Drewno za harmonię.", { wood: 20 }, "Drzewo śpi. Nocą słychać, jak chrapie liśćmi.", [harmony(8), res({ mana: 6 })]],
    ["Poprosić drzewo o cierpliwość", "Może się zgodzi.", null, "Zgodziło się. Zrzuciło nawet kilka suchych gałęzi na zgodę.", [res({ wood: 18 }), harmony(2)], .55, 0, "Drzewo milczało tydzień, a potem spadł konar. Celnie.", [res({ wood: -10 }), harmony(-5)]]]),
  event("windstone_song", "high", 8, "Kamienie śpiewają", "Przed świtem kamienie wiatru na szczycie zagrały pełną melodię. Nikt jej nie zna, ale wszyscy umieją ją zanucić.", [
    ["Zapisać melodię", "Wiedza o magii.", null, "Zapis zajął dziewięć kor i jedną sprzeczkę o tempo.", [res({ research_magic: 40 })]],
    ["Pójść za dźwiękiem", "Może wskaże złoże.", null, "Melodia prowadziła do osypiska. Pod nim aż błękitno.", [vein({ windstone: 1 }), harmony(2)], .6, 0, "Prowadziła w kółko. Kamienie najwyraźniej mają humor.", [harmony(1)]]]),
  event("hungry_neighbours", null, 8, "Głodni za wzgórzem", "Mała wioska za wzgórzem straciła zapasy w pożarze. Nie proszą o nic. Stoją tylko i patrzą na dym z waszych kuchni.", [
    ["Podzielić się po równo", "Żywność za wdzięczność.", { food: 30 }, "Jedli w ciszy. Na wiosnę zostawili pod bramą trzysta sadzonek.", [res({ unity: 12, influence: 8 }), harmony(6)]],
    ["Zaprosić ich na stałe", "Nowi mieszkańcy, więcej gęb.", { food: 15, wood: 10 }, "Zostali. Ich zupa jest lepsza od waszej i nikt nie chce o tym mówić.", [people(-.05), harmony(2)]]]),
  event("young_miner", "low", 8, "Młody i kilof", "Młody tauren wrócił od goblinów z kilofem, dynamitem i planem. Plan ma dużo strzałek w dół.", [
    ["Dać mu jedno wzgórze", "Ruda teraz, ziemia obrażona.", null, "Wzgórza już nie ma. Ruda jest.", [res({ ore: 30, gold: 20 }), harmony(-12)]],
    ["Dać mu ogród", "Uczy cierpliwości.", null, "Po roku plan ma dużo strzałek w górę. Rosną pomidory.", [harmony(9), lasting("Ogród młodego górnika", { food: 2 }, 12)]]]),
  event("elder_leaves", null, 6, "Starszy wybiera się w drogę", "Najstarszy w radzie spakował koc i fajkę. Mówi, że idzie zobaczyć, co jest za ostatnim wzgórzem. Wszyscy wiedzą, co ma na myśli.", [
    ["Odprowadzić go całą osadą", "Jedność i spokój.", null, "Szli z nim do zachodu. Dalej poszedł sam, wyprostowany.", [res({ unity: 18 }), harmony(5)]],
    ["Poprosić o ostatnią opowieść", "Wiedza kilku pokoleń.", null, "Mówił trzy noce. Rano koc leżał złożony, a fajka była jeszcze ciepła.", [res({ research_society: 40, unity: 6 })]]], true),
  event("eagle_message", "high", 8, "Orzeł z listem", "Na totemie usiadł orzeł z obcym rzemieniem na nodze. W węzłach jest wiadomość, choć nikt nie wie od kogo.", [
    ["Odpowiedzieć tymi samymi węzłami", "Wpływy za cierpliwość.", null, "Orzeł wrócił po tygodniu z podarunkiem i odrobinę obrażoną miną.", [res({ influence: 12, goods: 6 })]],
    ["Pójść tam, skąd przyleciał", "Zwiad i nieco ryzyka.", null, "Za kanionem stał obóz wędrowców. Chętnie handlują.", [lasting("Wędrowcy zza kanionu", { gold: 5 }, 12)], .65, 0, "Obóz był pusty, ognisko zimne, a orzeł nieprzydatny.", [res({ food: -10 })]]]),
  event("locusts", "low", 9, "Szarańcza", "Chmura na horyzoncie bzyczy. To nie jest chmura.", [
    ["Zapalić święte zioła", "Kosztuje święte ziele.", { ancestor_sage: 3 }, "Dym pachniał domem. Szarańcza poleciała szukać własnego.", [harmony(8)]],
    ["Zebrać wszystko, co się da", "Część plonów ocaleje.", null, "Zebrano połowę. Druga połowa wciąż bzyczy w opowieściach.", [res({ food: -15 }), harmony(-2)]]]),
  event("horn_dispute", null, 9, "Spór o pastwisko", "Dwie rodziny pasą stada na tej samej łące. Obie pokazują ten sam kamień jako dowód.", [
    ["Podzielić łąkę strumieniem", "Zgoda, tylko trochę kopania.", { wood: 6 }, "Strumień wykopano wspólnie. Po trzech dniach nikt nie pamiętał, czyja jest która strona.", [res({ unity: 10 }), harmony(3)]],
    ["Zapasy przy ognisku", "Rozrywka i rekruci.", null, "Wygrała babcia z młodszej rodziny. Nikt nie zażądał rewanżu.", [res({ manpower: 8, unity: 4 })]]]),
  event("dream_green", "high", 7, "Zielony sen", "Pół osady śniło ten sam las. Dzieci narysowały do niego mapę i wszystkie mapy się zgadzają.", [
    ["Posłać druidów z mapą", "Kosztuje ziele, daje wiedzę.", { ancestor_sage: 2 }, "Las był dokładnie tam. Rano już go nie było, ale koszyki zostały pełne.", [res({ research_magic: 45, ancestor_sage: 5 })]],
    ["Śnić dalej", "Mana i harmonia.", null, "Druga noc była jeszcze zieleńsza. Osada wstała później niż zwykle.", [res({ mana: 18 }), harmony(4)]]]),
  event("orc_guests", null, 7, "Orkowie na ognisku", "Grupa orkowych wojowników zatrzymała się na noc. Są głośni, głodni i zaskakująco dobrzy w śpiewaniu na dwa głosy.", [
    ["Dołączyć do pieśni", "Jedność i wpływy.", { food: 12 }, "O świcie orkowie znali pieśń o deszczu, a wasze dzieci dwa nowe przekleństwa.", [res({ unity: 10, influence: 6 })]],
    ["Pokazać im gwiazdy", "Cisza też jest darem.", null, "Najgłośniejszy z nich milczał do rana. Przy odjeździe zostawił topór przed totemem.", [harmony(4), res({ alloys: 5 })]]]),
  event("poisoned_well", "low", 8, "Zatruta studnia", "Woda w studni błyszczy na fioletowo. Odważny kodo napił się pierwszy i teraz patrzy w dwie strony naraz.", [
    ["Oczyścić ją rytuałem", "Mana za czystą wodę.", { mana: 12 }, "Fiolet zniknął. Kodo dalej patrzy w dwie strony, ale chyba to lubi.", [harmony(12), res({ unity: 4 })]],
    ["Zasypać i odejść", "Osada trochę ucierpi.", null, "Kamień na studni ma napis: „Nie”.", [res({ food: -12 }), harmony(3)]]]),
  event("thunder_gift", null, 7, "Piorun w totem", "Piorun uderzył w stary totem i go nie spalił. Wyżłobił w nim za to twarz, której snycerze nigdy by nie wymyślili.", [
    ["Zostawić, jak jest", "Ziemia lubi podpisywać swoje prace.", null, "Twarz co burzę zmienia minę. Ostatnio jest zadowolona.", [harmony(6), res({ mana: 8 })]],
    ["Wydobyć szkło z ziemi", "Kamień wiatru od ręki.", null, "Pod totemem leżał szklany korzeń, cały błękitny.", [res({ windstone: 6 }), harmony(-3)]]]),
  event("silent_birds", "high", 6, "Ptaki zamilkły", "Od rana nie słychać ani jednego ptaka. Szamani wsłuchują się w ciszę i dochodzą do wniosku, że to po prostu bardzo dobry dzień.", [
    ["Dzień bez pracy", "Harmonia dla wszystkich.", null, "Nikt nic nie zrobił i wszystko się udało.", [harmony(6), res({ unity: 12 })]],
    ["Wykorzystać pogodę", "Plony i budulec.", null, "Zebrano wszystko, co zebrać się dało. Ptaki wróciły wieczorem z uwagami.", [res({ food: 22, wood: 14 }), harmony(-4)]]]),
];

const rite = (id: string, season: number, name: string, description: string, cost: Record<string, number>, list: [string, number][]) =>
  ({ id, season, name, description, cost, bonuses: bonuses(list) });

export const tauren = {
  id: "tauren", name: "Taureni", adjective: "taureński", color: "#8a6a3a",
  tagline: "Spieszą się powoli i zawsze dochodzą",
  description: "Taureni z Thunder Bluff żyją z ziemi i dla ziemi. Im większa harmonia z Matką Ziemią, tym mocniejsze ich rytuały i totemy. Kopalnie, wojny i pośpiech ją psują, a gaje, pastwiska i cierpliwość naprawiają.",
  highlights: [
    "Harmonia z Matką Ziemią: zależy od tego, co budujesz i jak żyjesz. Od niej zależy cała reszta",
    "Koło roku: w każdej porze roku wybierasz jeden z dwóch rytuałów, którego siła trwa do następnego roku",
    "Totemy żywiołów: ogień, ziemia, woda i wiatr sięgają do sąsiednich osad. Komplet czterech daje krąg",
    "Mało żołnierzy, za to każdy za dwóch: kodo, druidzi w skórze niedźwiedzia i żywe katapulty",
  ],
  occupations: [{ id: "druid", name: "Druidzi" }, { id: "herder", name: "Pasterze" }],
  traits: [
    { id: "gentle_giants", name: "Łagodni olbrzymi", description: "Trudno się z nimi pokłócić, a jeszcze trudniej ich przesunąć.", bonuses: bonuses([["yield:influence", .1], ["yield:unity", .1]]) },
    { id: "open_plains", name: "Równiny bez płotów", description: "Nową osadę zakłada się tam, gdzie stado się zatrzymało. Dom stawia się, kiedy dobry dzień.", bonuses: bonuses([["claim", .1], ["construction", -.08]]) },
    { id: "few_but_old", name: "Niewielu, lecz doświadczeni", description: "Wojownik ma tu za sobą trzy pokolenia opowieści i jedno bardzo ciężkie ramię.", bonuses: bonuses([["experience", .15], ["militaryCapacity", -3]]) },
    { id: "herders", name: "Pasterze równin", description: "Stado żywi osadę, osada pilnuje stada.", bonuses: bonuses([["yield:food", .15], ["yield:goods", .05]]) },
    { id: "deep_lungs", name: "Uzdrowiciele", description: "Rany opatruje się tu ziołami, cierpliwością i mocnym uściskiem.", bonuses: bonuses([["recovery", .25], ["growth", .05]]) },
    { id: "wind_ears", name: "Słuchają wiatru", description: "Magia przychodzi do nich sama i zwykle punktualnie.", bonuses: bonuses([["yield:mana", .1], ["research:magic", .1]]) },
    { id: "wide_doors", name: "Szerokie drzwi", description: "Dla jednego taurena trzeba tyle miejsca, ile dla trzech ludzi.", bonuses: bonuses([["housing", -.1], ["training", -.1]]) },
    { id: "light_pick", name: "Lekki kilof", description: "Skałę drapią, zamiast ją ranić. Ruda też to czuje.", bonuses: bonuses([["yield:ore", -.15], ["research:engineering", -.08]]) },
  ],
  terrain: { favoured: ["plains", "savanna", "forest", "hills", "enchanted", "mountains"], bonus: .1, poor: ["volcanic", "blasted", "plague", "tainted", "desert"], penalty: .12 },
  start: { windstone: 12, ancestor_sage: 6 },
  outpostNames: ["Postój", "Obozowisko", "Wioska", "Duża wioska", "Osada na skale", "Wielka skała"],
  offices: { marshal: "Pierwszy róg", steward: "Opiekun stad", scholar: "Mówca ziemi" },
  leaders: {
    scouts: ["Suni Tallgrass", "Orono Mistwalker", "Lenmana Quickhoof", "Pahana Birdcall", "Kosumi Redmesa", "Wakiza Longshadow", "Tala Dewstep", "Motega Windmane", "Halona Pebblefoot", "Nashoba Greyhorn", "Chenoa Farvalley", "Elsu Hawkeye"],
    candidates: leaders.filter((l) => l[5] < 3).map(leader), epic: leaders.filter((l) => l[5] === 3).map(leader),
  },
  buildings: buildings.map(building),
  companies: companies.map(company),
  pointsOfInterest: [
    { id: "pools_of_vision_site", city: "s_thunder_bluff", name: "Pools of Vision", description: "W jaskini pod skałą leży woda, która odbija więcej, niż przed nią stoi. Taureni mogą postawić przy niej dom widzeń.", building: "ta_vision_lodge" },
    { id: "great_lift_site", city: "s_freewind_post", name: "Krawędź kanionu", description: "Samotna skała nad kanionem. Taureni mogą zbudować tu wielkie windy i ściągnąć handel z całej okolicy.", building: "ta_great_lifts" },
  ],
  research: { hidden: [], variants: renamed, technologies: tech, buildings: { ta_dream_lodge: { magic: 2 }, ta_memory_poles: { society: 2 }, ta_vision_lodge: { magic: 2, society: 2 } } },
  earth: {
    start: 55, base: 50, step: 3,
    /** What pulls the target up or down, per level of the building or per event. */
    weights: { ta_district_grove: 4, ta_district_plains: 1, ta_earth_altar: 1.5, ta_herb_garden: 1.5, ta_healing_spring: 2, ta_district_quarry: -2, ta_careful_mine: -1.5, ta_open_forge: -1.5, ta_stone_terrace: -.5, ta_wood_camp: -.5, ta_smoke_pits: -1, mine_works: -1.5 },
    /** Everything above is counted against the size of the realm, so a big one is not worse by nature. */
    perTown: 1.6, limit: 40, totem: 2, war: -8,
    bands: [
      { from: 0, name: "Ziemia milczy", description: "Studnie wysychają, totemy ciemnieją, a kodo patrzy z wyrzutem.", rites: .5, totems: .6, bonuses: bonuses([["yield:food", -.12], ["yield:mana", -.12], ["growth", -.1]]) },
      { from: 30, name: "Równowaga", description: "Ziemia bierze i daje mniej więcej tyle samo.", rites: 1, totems: 1, bonuses: [] },
      { from: 60, name: "Zgoda", description: "Trawa rośnie szybciej tam, gdzie ktoś po niej przeszedł.", rites: 1.25, totems: 1.15, bonuses: bonuses([["yield:food", .08], ["yield:mana", .08], ["growth", .05]]) },
      { from: 85, name: "Jedno serce", description: "Deszcz pada na prośbę, a góry ustępują miejsca w przejściu.", rites: 1.5, totems: 1.3, bonuses: bonuses([["yield:food", .15], ["yield:mana", .15], ["growth", .1], ["recovery", .2]]) },
    ],
    ways: [
      { id: "wandering", name: "Wędrówka", description: "Obozy idą za stadami. Ziemia odpoczywa, a warsztaty stoją.", harmony: 12, bonuses: bonuses([["claim", .2], ["march", .1], ["yield:goods", -.1], ["housing", -.05]]) },
      { id: "balance", name: "Równowaga", description: "Trochę drogi, trochę dachu.", harmony: 0, bonuses: [] },
      { id: "settled", name: "Osiadłość", description: "Stałe domy i większe warsztaty. Ziemia cierpliwie wzdycha.", harmony: -14, bonuses: bonuses([["yield:goods", .15], ["construction", .1], ["housing", .08], ["claim", -.1]]) },
    ],
    changeWait: 12,
    rites: {
      months: 12,
      list: [
        rite("long_night", 0, "Noc długich opowieści", "Zimą starsi mówią, a wszyscy inni udają, że nie płaczą.", { ancestor_sage: 2, food: 10 }, [["yield:unity", .15], ["research:society", .12]]),
        rite("bear_sleep", 0, "Sen niedźwiedzia", "Osada zwalnia, rany się goją, a rodziny rosną.", { ancestor_sage: 2, mana: 5 }, [["recovery", .3], ["growth", .15]]),
        rite("first_rain", 1, "Pierwszy deszcz", "Taniec, po którym zawsze jest mokro. Jeszcze nigdy nie zawiódł.", { ancestor_sage: 2, mana: 5 }, [["yield:food", .2], ["yield:ancestor_sage", .2]]),
        rite("new_trails", 1, "Święto nowych szlaków", "Młodzi idą przed siebie i po drodze stawiają domy.", { ancestor_sage: 2, food: 10 }, [["claim", .25], ["construction", .15]]),
        rite("great_hunt", 2, "Wielkie Łowy", "Każdy staje w szeregu, a pierwszą zdobycz oddaje się ziemi.", { ancestor_sage: 2, food: 8 }, [["training", .2], ["yield:manpower", .25]]),
        rite("high_sun", 2, "Taniec wysokiego słońca", "Od świtu do zmierzchu, bez przerwy i bez cienia.", { ancestor_sage: 2, mana: 5 }, [["yield:mana", .2], ["research:magic", .12]]),
        rite("gifts", 3, "Święto darów", "Oddaje się to, co się lubi najbardziej. Dlatego nikt nie chce prezentów od wodza.", { ancestor_sage: 2, food: 10 }, [["yield:influence", .2], ["yield:gold", .1]]),
        rite("full_baskets", 3, "Pełne kosze", "Zapasy na zimę i jeszcze trochę na wszelki wypadek.", { ancestor_sage: 2, food: 5 }, [["yield:goods", .15], ["yield:wood", .1], ["upkeep", .1]]),
      ],
    },
    totems: {
      cost: { windstone: 4, wood: 20 }, days: 0, changeMonths: 12, neighbour: .5, reach: 1,
      circle: { name: "Krąg czterech żywiołów", share: .1 },
      list: [
        { id: "earth", name: "Totem ziemi", description: "Domy stoją pewniej, a kamień sam wychodzi na wierzch.", color: "#a77b45", output: { stone: 3, ore: 2 }, share: { stone: .1, ore: .1 } },
        { id: "fire", name: "Totem ognia", description: "Kuźnie rozpala się od niego jednym słowem.", color: "#d8642f", output: { alloys: 1, manpower: 2 }, share: { alloys: .1, manpower: .1 } },
        { id: "water", name: "Totem wody", description: "Trawa wokół niego jest zielona nawet w środku lata.", color: "#4a8fb8", output: { food: 5, mana: 1 }, share: { food: .1, mana: .05 } },
        { id: "wind", name: "Totem wiatru", description: "Niesie wieści, nasiona i wędrownych kupców.", color: "#9cc7b4", output: { gold: 3, influence: 1 }, share: { gold: .1, influence: .1 } },
      ],
    },
    events: { chance: .22, quietMonths: 4, low: 30, high: 60, list: events },
  },
};
