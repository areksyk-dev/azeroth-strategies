import {
  blood, bonus, bonuses, branchCards, breakthrough, building, company, endless, event, glory, lasting, leader, opens, people, res, trophy, unit, variants,
  type BuildingSheet, type CompanySheet, type LeaderSheet,
} from "./lib";

/** Orcs of Orgrimmar: a people that lives by war and has to keep its own blood in check. */

const DRY = ["plains", "farmland", "savanna", "desert", "hills", "barren"];
const ROCK = ["hills", "mountains", "barren", "blasted", "volcanic", "desert", "redridge"];
const TREES = ["forest", "jungle", "savanna", "hills", "redridge"];

export const buildings: BuildingSheet[] = [
  { id: "or_boar_farm", like: "farmstead", name: "Zagroda dzików", text: "Dziki jedzą wszystko, rosną na niczym i smakują wszystkim. Idealne zwierzę na czerwoną ziemię.", cost: { gold: 18, wood: 10 }, days: 26, jobs: 4, work: "farmer", upkeep: .5, more: { resource: "food" }, art: "a spiked wooden pen with fat desert boars, hay and a watering trough, red dust" },
  { id: "or_lumber_mill", like: "sawmill", name: "Obóz drwali", text: "Topory zawsze ostre. Czasem przydają się też do drewna.", cost: { gold: 20, stone: 4 }, days: 28, jobs: 4, work: "forester", upkeep: .5, more: { resource: "wood" }, art: "an orcish lumber camp with huge axes stuck in logs and a crude saw" },
  { id: "or_red_quarry", like: "quarry_works", name: "Czerwony kamieniołom", text: "Czerwona skała pęka od jednego dobrego uderzenia. Od złego też, ale na nogę.", cost: { gold: 18, wood: 8 }, days: 28, jobs: 4, work: "miner", upkeep: .5, more: { resource: "stone" }, art: "a red rock quarry with ramps, ropes and big stone blocks" },
  { id: "or_pit_mine", like: "mine_works", name: "Kopalnia odkrywkowa", text: "Zamiast tunelu wielka dziura. Orkowie lubią widzieć niebo.", cost: { gold: 26, wood: 10 }, days: 28, jobs: 4, work: "miner", upkeep: .5, more: { resource: "ore" }, art: "an open pit iron mine with wooden scaffolds and hoists in red desert rock" },
  { id: "or_war_forge", like: "forge", name: "Kuźnia wojenna", text: "Miech wielkości wołu i kowal niewiele mniejszy. Broń wychodzi stąd brzydka i niezawodna.", cost: { gold: 38, stone: 12 }, days: 30, jobs: 4, work: "smith", upkeep: .5, more: { resource: "alloys" }, art: "a roaring orcish smithy with a giant bellows, axes and iron spikes" },
  { id: "or_trade_tents", like: "market", name: "Namioty kupieckie", text: "Handel idzie sprawnie, bo mało kto chce się tu targować.", cost: { gold: 22, wood: 12 }, days: 28, jobs: 4, work: "merchant", upkeep: .5, more: { resource: "gold" }, art: "hide tents of a desert bazaar with weapons, pelts and spices" },
  { id: "or_tannery", like: "workshop", name: "Garbarnia", text: "Skóry, bukłaki, pasy i namioty. Zapach dostaje się gratis.", cost: { gold: 32, wood: 12 }, days: 30, jobs: 4, work: "artisan", upkeep: .5, more: { resource: "goods" }, art: "a tannery with hides stretched on wooden frames and vats" },
  { id: "or_lore_hut", like: "library", name: "Chata opowieści", text: "Wiedzę przekazuje się tu na głos. Kto przysnął, ten powtarza od początku.", cost: { gold: 36, wood: 14 }, days: 30, jobs: 4, work: "scholar", upkeep: .5, more: { resource: "research" }, art: "a round hut with painted hides telling history and an old storyteller by a fire" },
  { id: "or_ancestor_fire", like: "chapel", name: "Ognisko przodków", text: "Pali się bez przerwy, odkąd osada ma nazwę. Dokłada każdy, kto ma coś na sumieniu.", cost: { gold: 26, wood: 16 }, days: 28, jobs: 4, work: "shaman", upkeep: .5, more: { resource: "unity" }, art: "a great ceremonial bonfire ringed with carved wolf totems and skulls" },
  { id: "or_war_camp", like: "barracks", name: "Obóz wojenny", text: "Szkoli kompanie. Im wyższy poziom, tym groźniejsze oddziały i tym mniej całych manekinów.", cost: { gold: 28, wood: 14 }, days: 26, jobs: 4, work: "soldier", upkeep: .5, more: { resource: "manpower" }, art: "an orcish barracks with tusk-framed gate, weapon racks and red banners" },
  { id: "or_spirit_lodge", like: "mage_tower", name: "Dom duchów", text: "Szamani słuchają tu ognia, wiatru i siebie nawzajem. Z tym ostatnim bywa najtrudniej.", cost: { gold: 44, stone: 18 }, days: 30, jobs: 4, work: "shaman", upkeep: .5, more: { resource: "mana" }, art: "a shaman lodge with floating elemental orbs, feathers and smoke" },
  { id: "or_envoy_tent", like: "embassy", name: "Namiot poselski", text: "Poseł dostaje mięso, ogień i jedno pytanie. Odpowiadać radzi się szczerze.", cost: { gold: 45, wood: 8 }, days: 30, jobs: 4, work: "administrator", upkeep: .5, more: { resource: "influence" }, art: "a grand leather tent with banners of many tribes and a low council table" },
  { id: "or_builders_pit", like: "builders_yard", name: "Plac budowniczych", text: "Zbiera i wysyła ekipy budowniczych. Plany rysuje się patykiem na piasku.", cost: { gold: 36, wood: 22 }, days: 36, more: { trains: "builder" }, art: "a builders yard with sharpened logs, iron spikes, ropes and a crane" },
  { id: "or_wolf_post", like: "scout_lodge", name: "Wilczy posterunek", text: "Zwiadowcy śpią tu razem z wilkami. Wilki się nie skarżą.", cost: { gold: 28, wood: 12 }, days: 28, more: { trains: "scout" }, art: "a scouts' outpost with resting war wolves, a lookout tower and maps on hide" },

  { id: "or_district_huts", like: "district_housing", name: "Dzielnica chat", text: "Okrągłe chaty wokół wspólnego ognia. Drzwi nie ma, bo nikt nie puka.", cost: { gold: 34, wood: 32, stone: 6 }, days: 24, upkeep: 1, more: { housing: 36, district: { buildingSlots: 3, maxSectors: 6 } }, art: "a district of round orcish huts with hide roofs and tusks around common fires" },
  { id: "or_district_pastures", like: "district_farm", name: "Pastwiska i zagrody", text: "Stada dzików i kaktusowe pola. Rosną nawet tam, gdzie pług się poddaje.", cost: { gold: 32, wood: 18 }, days: 22, jobs: 6, work: "farmer", upkeep: 1, more: { district: { terrains: DRY, output: { food: 11 }, buildingSlots: 3, maxSectors: 5, accepts: ["or_smokehouse", "or_cactus_brewery", "or_wolf_kennels", "or_cactus_fields", "or_boar_farm", "or_great_feast", "saldean_storehouse", "workers_housing"] } }, art: "dry pastures with boar herds, cactus fields and wooden fences" },
  { id: "or_district_pits", like: "district_mining", name: "Doły wydobywcze", text: "Kopalnie, kamieniołomy i wyręby w jednym wielkim, głośnym dole.", cost: { gold: 38, wood: 18, stone: 4 }, days: 26, jobs: 6, work: "miner", upkeep: 1, more: { district: { terrains: [...new Set([...TREES, ...ROCK])], output: { wood: 7, ore: 6, stone: 5 }, outputTerrains: { wood: TREES, ore: ROCK, stone: ROCK }, occupationByTerrain: { forest: "forester", jungle: "forester", savanna: "forester" }, buildingSlots: 3, maxSectors: 8, accepts: ["or_charcoal_mounds", "or_tar_pit", "or_lumber_mill", "or_wolf_post", "workers_housing", "or_stone_breakers", "or_clay_oven", "or_red_quarry", "or_pit_mine", "or_war_forge", "or_blood_forge", "or_ochre_mill", "jangolode_assay_office", "stormwind_foundry", "eastvale_joinery"] } }, art: "a sprawling mining pit district with scaffolds, smoke and carts" },
  { id: "or_district_chieftains", like: "district_administration", name: "Krąg wodzów", text: "Tu wodzowie rozstrzygają spory. Czasem słowem.", cost: { gold: 36, wood: 18, stone: 10 }, days: 26, jobs: 5, work: "administrator", upkeep: 1, more: { district: { output: { influence: 3, unity: 2 }, buildingSlots: 3, maxSectors: 4, accepts: ["or_war_council", "or_song_hall", "or_envoy_tent", "or_lore_hut", "or_ancestor_fire"] } }, art: "a circle of chieftain halls with clan banners and a stone speaking ring" },
  { id: "or_district_warcamp", like: "district_military", name: "Wielki obóz", text: "Namioty, palisady i rogi, które grają o świcie. O czyim świcie, decyduje wódz.", cost: { gold: 48, wood: 26, stone: 10 }, days: 30, jobs: 6, work: "soldier", upkeep: 2, more: { district: { output: { manpower: 9 }, buildingSlots: 3, maxSectors: 5, accepts: ["or_training_ring", "or_armory", "or_war_camp", "or_war_forge", "or_wolf_post", "or_wolf_kennels", "or_blood_forge", "or_demolisher_yard"] } }, art: "a huge fortified war camp with palisades, tents and drilling warriors" },
  { id: "or_district_spirits", like: "district_magic", name: "Dzielnica duchów", text: "Dym, bębny i ogień w czterech kolorach. Obcym każe się tu mówić szeptem.", cost: { gold: 56, wood: 18, stone: 20 }, days: 36, jobs: 6, work: "shaman", upkeep: 2, more: { district: { output: { mana: 6 }, buildingSlots: 2, maxSectors: 4, accepts: ["or_ember_well", "or_bone_readers", "or_spirit_lodge", "or_lore_hut", "or_ancestor_fire"] } }, art: "a mystical quarter with totems, coloured flames and drummers" },
  { id: "or_district_arena", name: "Dzielnica areny", text: "Dzielnica, której nie ma żaden inny lud. Spory, zaręczyny i awanse załatwia się tu na piasku.", cost: { gold: 62, wood: 30, stone: 24 }, days: 38, jobs: 6, work: "soldier", upkeep: 2, more: { district: { output: { manpower: 4, unity: 3, gold: 2 }, buildingSlots: 3, maxSectors: 3, accepts: ["or_arena", "or_trophy_smith", "or_great_feast", "or_training_ring", "or_drum_makers", "or_trade_tents"] } }, art: "a round spiked arena district full of cheering orcs, sand floor and banners" },

  { id: "or_war_council", like: "town_hall", name: "Rada wojenna", text: "Mapa na skórze, noże zamiast pionków. Kto wbije nóż najmocniej, ten ma plan.", cost: { gold: 26, wood: 12, stone: 8 }, days: 22, jobs: 3, work: "administrator", upkeep: .6, more: { requiresDistrict: "or_district_chieftains", recipe: { inputs: {}, outputs: { influence: 3 } } }, art: "a war council hall with a hide map pinned by daggers" },
  { id: "or_song_hall", like: "civic_archive", name: "Hala pieśni", text: "Archiwum, które trzeba umieć zaśpiewać. Fałszowanie jest karalne w obu znaczeniach.", cost: { gold: 28, wood: 14 }, days: 24, jobs: 3, work: "scholar", upkeep: .7, more: { requiresDistrict: "or_district_chieftains", recipe: { inputs: {}, outputs: { unity: 4 } } }, art: "a long hall where orc skalds sing beside drums and carved pillars" },
  { id: "or_smokehouse", like: "grain_barn", name: "Wędzarnia", text: "Mięso wisi tu tydzień i trzyma się rok. Podobnie jak dym w ubraniach.", cost: { gold: 16, wood: 9 }, days: 16, jobs: 2, work: "farmer", upkeep: .3, more: { requiresDistrict: "or_district_pastures", recipe: { inputs: {}, outputs: { food: 5 } } }, art: "a smokehouse with rows of hanging meat and thick smoke" },
  { id: "or_cactus_brewery", like: "windmill", name: "Destylarnia kaktusówki", text: "Pierwszy łyk pali, drugi leczy, trzeciego nikt nie pamięta.", cost: { gold: 22, wood: 12 }, days: 20, jobs: 3, work: "artisan", upkeep: .4, more: { requiresDistrict: "or_district_pastures", recipe: { inputs: { food: 3 }, outputs: { goods: 3, unity: 1 } } }, art: "a cactus liquor distillery with clay pots and copper pipes" },
  { id: "or_wolf_kennels", like: "apiary", name: "Wilcze jamy", text: "Szczenię dostaje imię dopiero wtedy, gdy ukradnie komuś obiad.", cost: { gold: 20, wood: 8 }, days: 18, jobs: 2, work: "farmer", upkeep: .4, more: { requiresDistrict: "or_district_pastures", recipe: { inputs: { food: 1 }, outputs: { manpower: 3 } } }, art: "wolf dens with giant grey war wolves, pups and a handler" },
  { id: "or_cactus_fields", like: "market_gardens", name: "Pola kaktusów", text: "Zbiory trwają krótko, wyjmowanie kolców znacznie dłużej.", cost: { gold: 19, wood: 6 }, days: 18, jobs: 3, work: "farmer", upkeep: .5, more: { requiresDistrict: "or_district_pastures", recipe: { inputs: {}, outputs: { food: 7 } } }, art: "rows of fruiting desert cacti harvested by orcs with hooked poles" },
  { id: "or_charcoal_mounds", like: "charcoal_kiln", name: "Mielerze", text: "Dymią dzień i noc. Kuźnie dziękują, praczki mniej.", cost: { gold: 18, wood: 8 }, days: 18, jobs: 2, work: "forester", upkeep: .4, more: { requiresDistrict: "or_district_pits", recipe: { inputs: { wood: 3 }, outputs: { gold: 4, ore: 1 } } }, art: "smoking earthen charcoal mounds among tree stumps" },
  { id: "or_tar_pit", like: "resin_works", name: "Smolny dół", text: "Smoła do dachów, statków i na głowy niechcianych gości.", cost: { gold: 18, wood: 8 }, days: 18, jobs: 3, work: "artisan", upkeep: .4, more: { requiresDistrict: "or_district_pits", recipe: { inputs: { wood: 2 }, outputs: { goods: 3 } } }, art: "a bubbling tar pit with wooden walkways and barrels" },
  { id: "or_stone_breakers", like: "stonecutters", name: "Łamacze skał", text: "Pracują gołymi rękami, dopóki ktoś patrzy.", cost: { gold: 20, wood: 8 }, days: 20, jobs: 3, work: "miner", upkeep: .5, more: { requiresDistrict: "or_district_pits", recipe: { inputs: {}, outputs: { stone: 5 } } }, art: "muscular orcs splitting red boulders with sledgehammers" },
  { id: "or_clay_oven", like: "lime_kiln", name: "Piec gliniany", text: "Dzbany, dachówki i maski, które straszą dzieci tylko przez pierwszy tydzień.", cost: { gold: 22, stone: 10 }, days: 21, jobs: 2, work: "artisan", upkeep: .4, more: { requiresDistrict: "or_district_pits", recipe: { inputs: { stone: 3 }, outputs: { goods: 3 } } }, art: "a big clay kiln with war masks, jugs and tiles" },
  { id: "or_training_ring", like: "drill_yard", name: "Krąg walki", text: "Zasady są dwie: nie zabijać i nie kończyć pierwszy.", cost: { gold: 22, wood: 10 }, days: 18, jobs: 3, work: "soldier", upkeep: .5, more: { requiresDistrict: "or_district_warcamp", recipe: { inputs: { food: 2 }, outputs: { manpower: 6 } } }, art: "a ring of stakes where young orcs spar with wooden axes" },
  { id: "or_armory", like: "armory", name: "Skład toporów", text: "Przezbraja kompanie i przekuwa rudę na ostrza. Topory wiszą równo, bo ktoś ich pilnuje z toporem.", cost: { gold: 30, wood: 12, stone: 8 }, days: 24, jobs: 3, work: "smith", upkeep: .6, more: { requiresDistrict: "or_district_warcamp", recipe: { inputs: { ore: 2, wood: 1 }, outputs: { alloys: 2.5 } } }, art: "an armoury packed with axes, spiked shields and shoulder plates" },
  { id: "or_ember_well", like: "arcane_well", name: "Studnia żaru", text: "Zamiast wody jest w niej ogień. Wiadro wymienia się co tydzień.", cost: { gold: 24, stone: 14 }, days: 22, jobs: 3, work: "shaman", upkeep: .6, more: { requiresDistrict: "or_district_spirits", recipe: { inputs: {}, outputs: { mana: 4 } } }, art: "a stone well glowing with ember light, shamans around it" },
  { id: "or_bone_readers", like: "scriptorium", name: "Wróżbici z kości", text: "Kości zawsze mówią prawdę. Problem w tym, że mówią ją kośćmi.", cost: { gold: 28, wood: 10, stone: 6 }, days: 24, jobs: 3, work: "scholar", upkeep: .6, more: { requiresDistrict: "or_district_spirits", recipe: { inputs: { mana: 1, ochre: 1 }, outputs: { research_magic: 4 } } }, art: "seers casting painted bones on a hide under oil lamps" },

  { id: "or_arena", name: "Arena", text: "Każda walka to trochę chwały dla całego klanu. Podnosi też żar krwi, więc warto mieć na oku trybuny.", cost: { gold: 44, wood: 20, stone: 20 }, days: 30, jobs: 4, work: "soldier", upkeep: 1, more: { requiresDistrict: "or_district_arena", recipe: { inputs: { food: 2 }, outputs: { unity: 3, gold: 2 } } }, art: "a brutal round arena with two champions fighting and roaring stands" },
  { id: "or_trophy_smith", name: "Kuźnia trofeów", text: "Czaszkom prostuje się tu zęby, a sztandary wiesza do góry nogami.", cost: { gold: 34, wood: 14, ore: 6 }, days: 24, jobs: 3, work: "smith", upkeep: .7, more: { requiresDistrict: "or_district_arena", recipe: { inputs: { bloodiron: 1 }, outputs: { unity: 4, influence: 1 } } }, art: "a craftsman mounting beast skulls and captured banners on iron frames" },
  { id: "or_drum_makers", name: "Bębniarze", text: "Skóra z kodo, obręcz z żelaza i sąsiedzi, którzy dawno się wyprowadzili.", cost: { gold: 26, wood: 14 }, days: 20, jobs: 3, work: "artisan", upkeep: .5, more: { requiresDistrict: "or_district_arena", recipe: { inputs: { wood: 1, ochre: 1 }, outputs: { goods: 4, manpower: 1 } } }, art: "a workshop of enormous painted war drums" },
  { id: "or_blood_forge", name: "Kuźnia krwawej stali", text: "Krwawa ruda topi się tylko w ogniu, który ktoś obraził. Kowale znają odpowiednie słowa.", cost: { gold: 50, stone: 18, ore: 8 }, days: 32, jobs: 4, work: "smith", upkeep: 1, more: { requiresDistrict: "or_district_pits", recipe: { inputs: { ore: 3, bloodiron: 1 }, outputs: { alloys: 6 } } }, art: "a forge pouring glowing blood-red steel into axe moulds" },
  { id: "or_ochre_mill", name: "Młyn ochry", text: "Miele czerwoną ziemię na farbę. Daje bojową ochrę tam, gdzie nie ma jej złóż.", cost: { gold: 26, wood: 8, stone: 6 }, days: 20, jobs: 3, work: "artisan", upkeep: .5, more: { requiresDistrict: "or_district_pits", recipe: { inputs: { stone: 2 }, outputs: { ochre: 2 } } }, art: "a grinding mill turning red earth into war paint powder" },
  { id: "or_demolisher_yard", name: "Plac machin", text: "Machiny buduje się tu z tego, co zostało po poprzednim oblężeniu.", cost: { gold: 46, wood: 22, ore: 6 }, days: 30, jobs: 4, work: "smith", upkeep: 1, more: { requiresDistrict: "or_district_warcamp", recipe: { inputs: { wood: 3, ore: 1 }, outputs: { alloys: 3, research_engineering: 2 } } }, art: "a yard with half-built spiked siege wagons and catapults" },
  { id: "or_great_feast", name: "Wielki ruszt", text: "Uczta trwa, dopóki jest co jeść. Potem trwa z przyzwyczajenia.", cost: { gold: 32, wood: 16, stone: 8 }, days: 22, jobs: 3, work: "farmer", upkeep: .7, more: { requiresDistrict: "or_district_pastures", recipe: { inputs: { food: 4 }, outputs: { unity: 4, manpower: 2 } } }, art: "a massive roasting pit feast with whole boars on spits" },
  { id: "or_deep_furnace", name: "Piec w Otchłani", text: "Lawa grzeje za darmo i nigdy nie gaśnie. Można go postawić tylko w Ragefire Chasm.", cost: { gold: 48, stone: 22, ore: 10 }, days: 34, jobs: 4, work: "smith", upkeep: 1, more: { recipe: { inputs: { ore: 3 }, outputs: { alloys: 5, bloodiron: 1 } } }, art: "a furnace fed directly by a lava river in a cavern" },
  { id: "or_sky_tower", name: "Wieża sterowców", text: "Goblińskie sterowce przywożą złoto i gości. Zwykle w tej kolejności i czasem w całości.", cost: { gold: 60, wood: 26, ore: 6 }, days: 36, jobs: 4, work: "merchant", upkeep: 1, more: { recipe: { inputs: { wood: 1 }, outputs: { gold: 7, influence: 2 } } }, art: "a tall wooden zeppelin tower with a moored patched airship" },
];

export const companies: CompanySheet[] = [
  { id: "or_rabble", name: "Redsand Rabble", role: "infantry", men: 30, hall: 1, days: 11, cost: { gold: 15 }, command: 1, strong: "Najliczniejszy tani oddział. Zalewa linię, zanim wróg skończy liczyć.", weak: "Brak pancerza i cierpliwości. Pierwsza porażka zwykle jest ostatnią.", combat: { melee: .78, defense: .66, morale: 58, speed: .64, charge: .45 }, art: "a mob of young orcs with clubs and mismatched armour" },
  { id: "or_grunts", name: "Redrock Grunts", role: "infantry", men: 20, hall: 1, days: 17, cost: { gold: 27, ore: 2 }, command: 1, strong: "Trzon armii: mocniejsze uderzenie i szarża niż u ludzkiej piechoty.", weak: "Tarcze noszą tylko niektórzy. Długi ostrzał ich wykrwawia.", combat: { melee: 1.22, defense: 1.02, morale: 76, speed: .58, charge: .5 }, art: "orc warriors with single-bladed axes, round spiked shields and one shoulder plate" },
  { id: "or_axethrowers", name: "Whirling Axethrowers", role: "ranged", men: 18, hall: 1, days: 21, cost: { gold: 30, ore: 4 }, command: 2, strong: "Topór z bliska boli bardziej niż strzała z daleka. W zwarciu też sobie radzą.", weak: "Bardzo krótki zasięg. Łucznicy zaczną pierwsi.", combat: { ranged: 1.16, range: 26, melee: .82, defense: .78, speed: .62, morale: 66, armorPierce: .2 }, style: "bow", art: "lean orcs hurling spinning throwing axes" },
  { id: "or_boartusk", name: "Boartusk Spears", role: "infantry", men: 20, hall: 1, days: 21, cost: { gold: 27, wood: 9 }, command: 2, strong: "Oszczepy na dziki zatrzymują też konie: tłumią 60% szarży i mocno biją jazdę.", weak: "Przeciw zwykłej piechocie niczym się nie wyróżniają.", combat: { melee: .98, defense: .98, speed: .5, charge: .2, brace: .6, morale: 70, meleeVs: { cavalry: 1.55 } }, style: "pike", art: "orc spearmen with long boar spears braced in the ground" },
  { id: "or_wolfriders", name: "Ashmane Wolfriders", role: "cavalry", men: 16, hall: 2, days: 25, cost: { gold: 42, food: 14 }, command: 2, strong: "Najszybsza jazda na dwóch kontynentach. Wilki gryzą niezależnie od rozkazów.", weak: "Lekki pancerz. Zwarty mur włóczni kończy zabawę.", combat: { melee: 1.36, charge: .85, defense: .8, speed: 1.27, morale: 74, meleeVs: { ranged: 1.2, support: 1.2 } }, art: "orc riders on huge snarling grey wolves" },
  { id: "or_berserkers", name: "Howling Berserkers", role: "infantry", men: 18, hall: 2, days: 22, cost: { gold: 34, food: 6, ochre: 1 }, command: 2, strong: "Najsilniejsza szarża piechoty. Strzelcy i załogi machin znikają pod nimi.", weak: "Prawie bez pancerza. Jeśli wróg wytrzyma pierwsze uderzenie, zostaje samo wycie.", combat: { melee: 1.45, defense: .6, speed: .8, morale: 90, charge: .95, meleeVs: { ranged: 1.25, support: 1.25, siege: 1.3 } }, art: "red-painted orc berserkers charging with two axes each" },
  { id: "or_embercallers", name: "Embercall Shamans", role: "ranged", men: 12, hall: 1, days: 28, cost: { gold: 37, mana: 9 }, command: 2, strong: "Ogień żywiołów przeskakuje na sąsiednie szyki i omija las.", weak: "Mało ludzi i skórzane szaty zamiast zbroi.", combat: { ranged: 1.24, range: 33, magic: true, splash: .18, melee: .4, defense: .6, speed: .5, morale: 66 }, style: "shaman", art: "orc shamans throwing elemental fire, wolf pelt hoods and totems" },
  { id: "or_drummers", name: "Thunder Drummers", role: "support", men: 12, hall: 1, days: 21, cost: { gold: 32, wood: 8, ochre: 1 }, command: 2, strong: "Bębny niosą się przez całe pole: mocne wsparcie morale i odrobina magicznej osłony.", weak: "Nie leczą wcale. Bęben to kiepska tarcza.", combat: { rally: .29, wardAura: .04, melee: .5, defense: .8, speed: .56, morale: 86 }, art: "orc drummers with enormous painted war drums on their backs" },
  { id: "or_spiritmenders", name: "Spirit Menders", role: "support", men: 12, hall: 2, days: 30, cost: { gold: 46, mana: 8, food: 4 }, command: 3, strong: "Woda i duchy przodków stawiają rannych na nogi, często wbrew ich woli.", weak: "Słaba obrona i umiarkowany wpływ na morale.", combat: { heal: .088, rally: .09, defense: .6, speed: .5, morale: 70 }, art: "orc healer shamans with glowing water and wolf spirits" },
  { id: "or_ironbacks", name: "Ironback Boarriders", role: "cavalry", men: 14, hall: 3, days: 32, cost: { gold: 60, food: 16, alloys: 6 }, command: 3, strong: "Dzik w kolczudze nie skręca. Bardzo mocna szarża i porządny pancerz.", weak: "Wolniejsze od wilków, a po szarży długo zawracają.", combat: { melee: 1.6, charge: 1.45, defense: 1.3, speed: .9, morale: 80 }, art: "heavy orc riders on armoured giant boars" },
  { id: "or_coven", name: "Ashen Coven", role: "ranged", men: 12, hall: 3, days: 34, cost: { gold: 54, mana: 16 }, command: 3, strong: "Zakazane sztuki: wielkie straty morale i ostrzał, na który nie pomaga las.", weak: "Bardzo krusi. Reszta armii woli stać od nich trzy kroki dalej.", combat: { ranged: 1.46, range: 38, magic: true, shock: 1.7, defense: .46, melee: .25, morale: 62 }, style: "warlock", art: "hooded orc warlocks with green fel fire and chained tomes" },
  { id: "or_ogres", name: "Ogre Maulers", role: "infantry", men: 7, hall: 3, days: 33, cost: { gold: 62, food: 26, bloodiron: 1 }, command: 3, strong: "Każdy walczy za czterech i je za sześciu. Maczugi łamią pancerze i mury.", weak: "Jest ich garstka. Piki i skupiony ostrzał szybko robią różnicę.", combat: { melee: 4.1, defense: 2, speed: .46, morale: 82, charge: .6, meleeArmorPierce: .35, meleeVs: { siege: 1.4 } }, art: "huge two-headed ogres with tree-trunk clubs" },
  { id: "or_demolishers", name: "Demolisher Crew", role: "siege", men: 12, hall: 2, days: 34, cost: { gold: 50, wood: 24, ore: 6 }, command: 3, strong: "Płonące głazy z okutego wozu. Twardsza załoga niż u ludzkich machin.", weak: "Krótszy zasięg niż trebusz i podła celność.", combat: { ranged: 1.75, range: 62, splash: .34, speed: .32, defense: .72, melee: .5, morale: 62 }, art: "a spiked orcish siege wagon hurling flaming boulders" },
  { id: "or_gatebreakers", name: "Gatebreakers", role: "infantry", men: 16, hall: 3, days: 27, cost: { gold: 44, wood: 12, bloodiron: 1 }, command: 2, strong: "Haki, liny i taran. Armia z nimi zajmuje osady o połowę szybciej.", weak: "Taran w otwartym polu głównie przeszkadza.", combat: { melee: 1.08, defense: 1.05, speed: .5, morale: 78, meleeVs: { siege: 1.5 } }, sapping: .5, art: "orcs carrying a wolf-headed battering ram and hooks" },
  { id: "or_bannerblades", name: "Lone Banner Blades", role: "infantry", men: 12, hall: 4, days: 36, cost: { gold: 70, alloys: 9, ochre: 3 }, command: 4, strong: "Mistrzowie jednego cięcia. Szybcy, zabójczy i całkowicie obojętni na szarże.", weak: "Dwunastu ludzi i dwanaście mieczy. Każda strata boli.", combat: { melee: 2.75, defense: 1.25, speed: .84, morale: 96, charge: .8, brace: .3, meleeArmorPierce: .45 }, art: "orc swordmasters with long curved blades and tall back banners" },
  { id: "or_redguard", name: "Warchief's Red Guard", role: "infantry", men: 26, hall: 4, days: 37, cost: { gold: 72, alloys: 12, bloodiron: 4 }, command: 4, strong: "Pancerz z krwawej stali i przysięga, że nikt się nie cofnie. Nikt się jeszcze nie cofnął.", weak: "Drodzy, powolni i bardzo obrażeni, gdy stoją w odwodzie.", combat: { melee: 1.66, defense: 1.72, morale: 96, speed: .42, charge: .4, projectileGuard: .08 }, art: "elite orc guards in blood-red plate with great axes" },
];

export const leaders: LeaderSheet[] = [
  ["or_shagra", "Shagra Longtrail", "scout", "pathfinder", 24, 0, "young female orc scout, face paint, light leather"],
  ["or_murgak", "Murgak Two-Knives", "scout", "relic_hunter", 37, 1, "lean male orc treasure hunter with two curved knives"],
  ["or_vekka", "Vekka Dustrunner", "scout", "pathfinder", 41, 2, "weathered female orc tracker with a wolf cub"],
  ["or_grommak", "Grommak Bentaxe", "marshal", "drillmaster", 39, 0, "scarred male orc drill leader, broken tusk"],
  ["or_yazra", "Yazra Bloodbraid", "marshal", "recruiter", 34, 1, "fierce female orc commander with red braids"],
  ["or_torgun", "Torgun Wallbiter", "marshal", "drillmaster", 52, 2, "massive grey male orc veteran in iron plate"],
  ["or_dushka", "Dushka Fullkettle", "steward", "quartermaster", 45, 0, "stout female orc quartermaster with ladle and ledger"],
  ["or_barguk", "Barguk Redanvil", "steward", "forgemaster", 48, 1, "male orc smith with burned forearms"],
  ["or_olgra", "Olgra Coinsplitter", "steward", "treasurer", 56, 2, "shrewd old female orc with gold rings in tusks"],
  ["or_rehzul", "Rehzul Ashreader", "scholar", "arcanist", 60, 0, "blind male orc seer with ash markings"],
  ["or_nagrima", "Nagrima Oldsong", "scholar", "skald", 53, 1, "female orc skald with a bone harp"],
  ["or_kozgar", "Kozgar Gearfist", "scholar", "machinist", 44, 2, "male orc engineer with iron hand"],
  ["or_durgha", "Durgha the Red Dawn", "marshal", "warbringer", 43, 3, "legendary female orc warlord in red plate, rising sun banner"],
  ["or_karzog", "Karzog Hundred-Scars", "marshal", "drillmaster", 58, 3, "ancient male orc champion covered in ritual scars"],
  ["or_mazga", "Mazga Wolfmother", "scout", "pathfinder", 47, 3, "female orc wolf rider with white giant wolf"],
  ["or_uzgul", "Uzgul Emberbeard", "steward", "forgemaster", 51, 3, "male orc master smith, beard of glowing embers"],
  ["or_thokra", "Thokra Many-Songs", "scholar", "skald", 66, 3, "old male orc skald with drum and trophies"],
  ["or_zulgha", "Zulgha Spiritbound", "scholar", "arcanist", 62, 3, "elder female orc shaman surrounded by wolf spirits"],
  ["or_brakka", "Brakka Never-Late", "marshal", "recruiter", 38, 3, "grinning male orc raider with horn"],
];

const tech = [
  ...branchCards({ id: "society.warpath", name: "The Warpath", odd: ["march", .02], even: ["occupy", .03], cross: ["society.supply_offices", "society.frontier"],
    cards: ["Travel Light", "Hooks and Ropes", "Wolves at the Vanguard", "Gatebreakers", "Night Marches", "Open Gates or Broken Ones", "No Camp Twice", "Sack in Good Order", "The Red Road", "Towns Taken Whole", "Riders Ahead of Rumour", "Eat Where You Fight", "Three Columns", "Walls Are Suggestions", "War Without Winter", "The Horizon Is Ours"],
    extra: { 4: [unit("or_gatebreakers", "Gatebreakers")] } }),
  ...branchCards({ id: "society.glory", name: "Songs of Glory", odd: ["gloryGain", .04], even: ["yield:unity", .02], cross: ["society.culture", "society.chronicles"],
    cards: ["A Name Worth Shouting", "Campfire Verses", "The Trophy Pole", "Drums of Victory", "Cries of the Clans", "Songs for the Fallen", "The Champion's Portion", "Choirs of a Thousand", "Glory in Defeat", "Banners Upside Down", "Second Cry", "Ballads Abroad", "The Long Wall of Skulls", "Hymn Without Words", "Every Tusk a Tale", "The Song That Ends Wars"],
    extra: { 3: [opens("or_trophy_smith"), bonus("trophySlots", 1)], 4: [unit("or_drummers", "Thunder Drummers")], 11: [bonus("warCries", 1)], 13: [bonus("trophySlots", 1)] } }),
  ...branchCards({ id: "society.wolf_kennels", name: "Wolf Kennels", odd: ["recovery", .03], even: ["yield:food", .02], cross: ["society.veterinary", "society.veterinary"],
    cards: ["Pups by the Fire", "Bones for the Pack", "Saddles for Wolves", "Hunting in Threes", "Ashmane Bloodline", "Pack Carts", "Boars in Mail", "Winter Dens", "One Howl", "Herd Wolves", "The Second Litter", "Scent Maps", "Riders Born Mounted", "Meat Caravans", "Moonless Hunt", "The Pack Remembers"],
    extra: { 3: [unit("or_wolfriders", "Ashmane Wolfriders")], 7: [unit("or_ironbacks", "Ironback Boarriders")] } }),
  ...branchCards({ id: "engineering.red_forges", name: "Red Forges", odd: ["yield:alloys", .02], even: ["yield:bloodiron", .04], cross: ["engineering.salvage", "engineering.mining"],
    cards: ["Angry Coals", "Bleeding Ore", "Blood Steel", "Double Smelting", "The Bigger Hammer", "Slag Reheated", "Axes by the Hundred", "Veins of the Red Cliffs", "Armour for the Guard", "Crimson Crucibles", "Two-Shift Fires", "Ore on Sledges", "The Red Edge", "Nothing Wasted", "Steel That Remembers", "The Mountain's Blood"],
    extra: { 3: [opens("or_blood_forge")] } }),
  ...branchCards({ id: "engineering.palisades", name: "Palisades and Spikes", odd: ["construction", .03], even: ["housing", .02], cross: ["engineering.building", "engineering.forts"],
    cards: ["Sharpened Logs", "Round Huts", "Iron Tusks", "Tents That Stay", "Watchfires", "Smoke Holes", "The Spiked Gate", "Longhouses of the Clans", "Red Rock Ramparts", "Cliff Dwellings", "Fort in a Fortnight", "Canyon Bridges", "Rope Quarters", "The Hollow Hill", "Walls With Teeth", "A City of Iron and Hide"] }),
  ...branchCards({ id: "society.arena", name: "Law of the Arena", odd: ["yield:manpower", .03], even: ["training", .02], cross: ["society.law", "society.military"],
    cards: ["First to Fall Loses", "Sand and Sawdust", "Seasons of Combat", "Wooden Axes", "Berserker Rites", "Honest Bets", "Champions as Teachers", "Beast Trials", "The Ogre Bargain", "Ladder of Names", "Women's League, Men's League", "Guest Fighters", "Judges Who Fight", "The Empty Seat", "Masters of One Cut", "Disputes Settled Daily"],
    extra: { 1: [opens("or_arena")], 5: [unit("or_berserkers", "Howling Berserkers")], 9: [unit("or_ogres", "Ogre Maulers")], 11: [bonus("militaryCapacity", 4)], 15: [bonus("armyCapacity", 1)] } }),
  ...branchCards({ id: "magic.spirit_wolves", name: "Spirit Wolves", odd: ["research:magic", .02], even: ["experience", .03], cross: ["magic.scrying", "magic.anomalies"],
    cards: ["Smoke Shapes", "The Grey Guide", "Wolf at the Door", "Old Teeth", "Speaking in Howls", "Borrowed Eyes", "The Pack Between Worlds", "Bones Remember", "Two Shadows", "Ghost Trails", "Moon Over Red Sand", "Teachers Without Bodies", "The White Alpha", "A Seat for the Dead", "Running With Ancestors", "The Last Hunt Never Ends"] }),
  ...branchCards({ id: "magic.war_paint", name: "War Paint", odd: ["yield:ochre", .05], even: ["yield:manpower", .02], cross: ["magic.alchemy", "magic.enchanting"],
    cards: ["Red Hands", "Fat and Pigment", "Marks of Courage", "Paint That Itches", "The Ochre Mill", "Patterns of the Clans", "Second Skin", "Faces of Fear", "Warm in Winter", "Signs Against Spells", "Paint for Wolves", "Colours of Oath", "The Unwashed", "Ink and Iron", "Skin Like Stone", "The Painted Host"],
    extra: { 5: [opens("or_ochre_mill")] } }),
  ...branchCards({ id: "engineering.wreckers", name: "Wrecking Crews", odd: ["yield:ore", .02], even: ["yield:goods", .02], cross: ["engineering.stores", "engineering.siege"],
    cards: ["Take It Apart", "Usable Rubble", "Spare Wheels", "Demolisher Yard", "Someone Else's Gate", "Ships Into Sheds", "Hull Breakers", "Market of Loot", "Pull, Don't Push", "Nails by Weight", "Goblin Advice", "Goblin Prices", "Whole Towers Moved", "Rust Fields", "The Hungry Scrapyard", "Everything Has a Second Use"],
    extra: { 4: [opens("or_demolisher_yard")] } }),
  breakthrough("society.orc_breakthrough.01", "Victory Feasts", "Songs of Glory", "culture", 4, ["society.glory.05", "society.wolf_kennels.05"], [["gloryGain", .12], ["recovery", .1]]),
  breakthrough("engineering.orc_breakthrough.01", "Painted Steel", "Red Forges", "metallurgy", 5, ["engineering.red_forges.07", "magic.war_paint.07"], [["yield:alloys", .1], ["yield:ochre", .15]]),
  breakthrough("society.orc_breakthrough.02", "Supply by Conquest", "The Warpath", "supply_offices", 5, ["society.warpath.07", "society.supply_offices.07"], [["upkeep", .1], ["occupy", .15]]),
  breakthrough("magic.orc_breakthrough.01", "Dreams of the Pack", "Spirit Wolves", "anomalies", 6, ["magic.spirit_wolves.09", "society.wolf_kennels.09"], [["march", .08], ["experience", .2]]),
  breakthrough("engineering.orc_breakthrough.02", "Quarry Forts", "Palisades and Spikes", "forts", 6, ["engineering.palisades.09", "engineering.stonecutting.09"], [["construction", .12], ["housing", .08]]),
  breakthrough("society.orc_breakthrough.03", "The Grand Tournament of Clans", "Law of the Arena", "military", 7, ["society.arena.11", "society.glory.11"], [["yield:manpower", .15], ["militaryCapacity", 6]]),
  breakthrough("engineering.orc_breakthrough.03", "Rolling Scrapyards", "Wrecking Crews", "salvage", 7, ["engineering.wreckers.11", "engineering.siege.11"], [["yield:ore", .12], ["yield:goods", .1]]),
  breakthrough("society.orc_breakthrough.04", "One Horde, One Cry", "Songs of Glory", "culture", 8, ["society.glory.13", "society.warpath.13"], [["warCries", 1], ["gloryGain", .2]]),
  endless("society.orc_endless.01", "One More Verse", "culture", ["gloryGain", .04]),
  endless("engineering.orc_endless.01", "A Slightly Bigger Hammer", "metallurgy", ["yield:bloodiron", .05]),
  endless("magic.orc_endless.01", "Deeper Red", "alchemy", ["yield:ochre", .05]),
];

const renamed = {
  ...variants("magic.arcana", "Shamanism", ["Listening to Fire", "Embers in a Bowl", "Four Voices", "Totem of the Coal", "The Patient Wind", "Rain Over Red Rock", "Oaths to the Elements", "Lightning Rod Hills", "The Angry Earth", "A Storm Asked Kindly", "Ash That Speaks", "Rivers Turned Aside", "The Fifth Totem", "Smoke Without End", "Name of the First Flame", "The World Answers Back"]),
  ...variants("magic.battle", "War Drums", ["First Beat", "Drums and Sparks", "Embercallers", "Hail on Shields", "Rolling Fire", "Ashen Whispers", "Beats Beneath the Feet", "Broken Wards", "The Ninth Drum", "Silence Before Thunder", "Firestorms by Request", "Drum Lines", "Molten Rain", "Marks of the Coven", "The Sky Drum", "The Beat Goes On"],
    { 3: [unit("or_embercallers", "Embercall Shamans")], 9: [unit("or_coven", "Ashen Coven")] }),
  ...variants("magic.light", "Spirit Mending", ["Clean Water First", "Poultice Songs", "Spirit Water", "Rest Is an Order", "The Menders' Circle", "Spirit Menders", "Splints of Bone", "Quiet Tents", "Healing at the Front", "Fever Drums", "The Shared Wound", "Carried Home", "Water That Walks", "Old Hands, New Hands", "No Grave Tonight", "The Last Breath Returned"],
    { 6: [unit("or_spiritmenders", "Spirit Menders")] }),
  ...variants("engineering.farming", "Boar Herding", ["Mud Is Good", "Cactus Rows", "Three Pens", "Cactus Terraces", "Smoke and Salt", "Wells in Dry Beds", "Great Smokehouses", "Pressed Fruit", "Herds Without Fences", "Rivers Under Sand", "Thornless Cactus", "Dry Season Stores", "Boars of Burden", "Kitchen Camps", "Meat in Every Pot", "The Desert Eats Well"]),
  ...variants("engineering.siege", "Demolition", ["Heavy Things, Far Away", "Oxen and Axles", "Demolishers", "Shields on Wheels", "Burning Stones", "Camp Repairs", "Counting Paces", "Stronger Arms", "The Clan's Own Train", "Forges on Wheels", "Iron-Shod Rams", "Ladder Crews", "Fire in Barrels", "Hill Watchers", "The Mountain Thrower", "No Wall Left"],
    { 3: [unit("or_demolishers", "Demolisher Crew")] }),
  ...variants("society.military", "Warbands", ["Every Hand an Axe", "Horn Calls", "Boar Spears", "Thrown Steel", "Raiding Parties", "Fodder for the Pack", "The Shield Hook", "Standing Warbands", "The Red Guard", "Axe and Spear", "The Warchief's Table", "Clan Rolls", "Wedges and Waves", "Wars on Sand Tables", "Blood Oath Legions", "The Tide"],
    { 1: [unit("or_rabble", "Redsand Rabble")], 3: [unit("or_boartusk", "Boartusk Spears")], 4: [unit("or_axethrowers", "Whirling Axethrowers")], 7: [unit("or_bannerblades", "Lone Banner Blades")], 9: [unit("or_redguard", "Warchief's Red Guard")] }),
};

const events = [
  event("empty_chair", null, 9, "Puste miejsce przy ogniu", "Weteran wrócił z wojny i usiadł przy cudzym ognisku. Właściciel miejsca też wrócił. Obaj mają rację i obaj mają topory.", [
    ["Niech walczą do pierwszej krwi", "Trochę chwały, krew się burzy.", null, "Trwało to do zachodu słońca. Potem jedli z jednej miski.", [glory(6), blood(10)]],
    ["Postawić drugie ognisko", "Kosztuje drewno, uspokaja.", { wood: 15 }, "Drugie ognisko stoi trzy kroki dalej. Dzieci biegają między nimi.", [blood(-10), res({ unity: 6 })]]]),
  event("young_blood", "high", 10, "Młodzi nie chcą czekać", "Trzydziestu młodych wojowników stoi przed twoim namiotem. Mają broń, wilki i zero planu. Za to bardzo głośno.", [
    ["Puścić ich na rubieże", "Ryzyko. Mogą wrócić z łupem albo wcale.", null, "Wrócili po dwóch tygodniach z taborem, którego nikt nie szukał.", [res({ gold: 40, goods: 8 }), glory(8), blood(-15)], .6, .2, "Wróciło dwudziestu dwóch. Są dużo cichsi.", [people(.04), res({ manpower: -10 }), blood(-20)]],
    ["Kazać im kopać studnie", "Bez chwały, za to z wodą.", null, "Wykopali trzy studnie i jedną bardzo obraźliwą rzeźbę.", [lasting("Nowe studnie", { food: 3 }, 10), blood(-12), glory(-4)]]]),
  event("rusting_axes", "low", 10, "Rdza na toporach", "Stary kowal wysypał przed radą worek zardzewiałych ostrzy. „To wasze”, powiedział i wyszedł bez pożegnania.", [
    ["Ogłosić przegląd broni", "Kosztuje rudę, budzi ducha.", { ore: 8 }, "Kuźnie grały całą noc. Rano topory błyszczały, a kowal prawie się uśmiechnął.", [blood(15), res({ alloys: 5 })]],
    ["Przekuć ostrza na lemiesze", "Dobre plony, wstyd przed sąsiadami.", null, "Ziemia była zaskoczona. Plony również.", [lasting("Lemiesze z toporów", { food: 5 }, 12), glory(-8)]]]),
  event("challenge", "high", 8, "Wyzwanie", "Wódz małego klanu rzuca topór pod twoje nogi. Mówi, że prowadzisz lud jak pasterz, a nie jak wojownik. Cały plac milczy i patrzy.", [
    ["Podnieść topór", "Twój najlepszy wojownik staje w kręgu. Wojsko dodaje pewności.", null, "Walka była krótka, opowieść o niej będzie długa.", [glory(20), trophy("rival_blade"), blood(-10)], .6, .2, "Przegrany podaje rękę zwycięzcy. Nie wszyscy na placu patrzą ci w oczy.", [glory(-15), res({ influence: -10 }), blood(10)]],
    ["Dać mu miejsce w radzie", "Kosztuje wpływy, gasi spór.", { influence: 15 }, "Krzyczy teraz na naradach. Przynajmniej w środku.", [blood(-15), res({ unity: 8 })]]]),
  event("wolf_theft", null, 9, "Zniknął biały wilk", "Najlepszy wilk hodowli przepadł w nocy. Ślady prowadzą do obozu sprzymierzonego klanu i kończą się przy misce.", [
    ["Zażądać zwrotu przy świadkach", "Porządek, ale obraza.", null, "Wilk wrócił. Z nim trzy szczenięta, o których nikt nie wspomniał.", [res({ manpower: 6, unity: 3 }), blood(5)]],
    ["Uznać, że wilk sam wybrał", "Klany się zbliżą.", null, "Oddali za niego dwa dziki i córkę wodza na naukę. Dobry interes.", [res({ food: 20, unity: 8 }), blood(-5)]]]),
  event("trader_insult", "high", 8, "Kupiec powiedział za dużo", "Przyjezdny kupiec nazwał twój lud dzikusami, bardzo wyraźnie i na środku targu. Zapadła cisza, a potem zaczęło się zdejmowanie płaszczy.", [
    ["Odprowadzić go pod strażą", "Handel ocaleje.", null, "Kupiec wyjechał blady i z rabatem dla wszystkich.", [res({ gold: 25, influence: 5 }), blood(6)]],
    ["Odwrócić wzrok na chwilę", "Krew opadnie, handel też.", null, "Chwila trwała kwadrans. Wóz znaleziono na dachu.", [blood(-20), glory(4), lasting("Kupcy omijają targ", { gold: -4 }, 6)]]]),
  event("old_scars", null, 8, "Opowieść o obozach", "Najstarsza kobieta w osadzie opowiada dzieciom o latach za palisadą. Kończy słowami: „Nigdy więcej”. Nikt tego wieczoru nie śpiewa.", [
    ["Zapisać jej słowa na skórach", "Wiedza i jedność.", { gold: 10 }, "Skóry wiszą teraz przy bramie. Każdy, kto wchodzi, zwalnia krok.", [res({ research_society: 25, unity: 10 })]],
    ["Zaprzysiąc wojowników przy jej ogniu", "Jeniec też ma imię. Krew stygnie, honor rośnie.", null, "Przysięgali po kolei. Najdłużej mówił ten, po którym nikt się tego nie spodziewał.", [glory(10), blood(-15)]]], true),
  event("red_rain", null, 7, "Czerwony deszcz", "Z nieba spadło błoto z rudą. Szamani mówią, że to znak. Górnicy mówią, że to darmowa dostawa.", [
    ["Zebrać, co spadło", "Surowiec bez kopania.", null, "Łopaty, wiadra i jeden bardzo brudny posterunek.", [res({ bloodiron: 8, ore: 12 })]],
    ["Odczytać znak", "Kosztuje manę, daje wiedzę.", { mana: 8 }, "Znak brzmiał: „Zamknijcie okna”. Reszta była ciekawsza.", [res({ research_magic: 35 }), blood(5)]]]),
  event("ogre_guest", null, 7, "Ogr puka do bramy", "Ogr stoi przed bramą i prosi o pracę. Jego druga głowa nie była o tym poinformowana.", [
    ["Zatrudnić obie głowy", "Dwie pensje, cztery ręce roboty.", { gold: 25 }, "Mury rosną szybciej. Głowy dalej się kłócą, ale już o cegły.", [lasting("Ogr na budowie", { stone: 5 }, 12)]],
    ["Dać mu miejsce na arenie", "Widowisko, chwała i trochę złamań.", null, "Publiczność zakochała się w lewej głowie. Prawa wygrała.", [glory(8), res({ gold: 20 }), blood(8)], .75, 0, "Połamał trybuny. Teraz przeprasza na dwa głosy.", [res({ wood: -20 }), blood(12)]]]),
  event("peace_offer", "high", 7, "Posłaniec z białą chustą", "Sąsiedzi przysłali posłańca z darami, żeby zapytać, czy na pewno wszystko w porządku. Słychać was aż u nich.", [
    ["Przyjąć dary i ściszyć bębny", "Spokój z zyskiem.", null, "Bębny zamilkły na miesiąc. Posłaniec został na kolacji i nauczył się jednej pieśni.", [blood(-20), res({ gold: 30, influence: 6 })]],
    ["Zagrać głośniej", "Niech wiedzą.", null, "Posłaniec wyjechał z darami i z lekkim szumem w uszach.", [blood(10), glory(8)]]]),
  event("sleeping_guard", "low", 9, "Śpiąca warta", "O świcie dziecko przyniosło ci hełm wartownika. Zdjęło mu go z głowy, gdy spał. Wczoraj przyniosło buty.", [
    ["Urządzić nocny alarm", "Koniec gnuśności, trochę siniaków.", null, "Alarm udał się znakomicie. Trzy klany zdobyły tę samą chatę.", [blood(18), res({ goods: -4 })]],
    ["Mianować dziecko dowódcą warty", "Śmiech jednoczy.", null, "Od tej pory nikt nie zasnął. Dziecko jest bezlitosne.", [res({ unity: 12 }), blood(5)]]]),
  event("shaman_warning", "high", 9, "Szamani widzieli zieleń", "Najstarszy szaman śnił o zielonych oczach i o piciu z czary, z której już raz pito. Prosi, by zgasić bębny, zanim krew zapomni, do kogo należy.", [
    ["Trzy noce ciszy i postu", "Mocno studzi krew.", { food: 20 }, "Trzeciej nocy spadła rosa. Szaman zasnął pierwszy raz od tygodnia.", [blood(-35), res({ unity: 6 })]],
    ["Krew jest nasza", "Chwała teraz, kłopoty może później.", null, "Plac zawył tak, że wilki odpowiedziały z gór.", [glory(12), blood(8), res({ mana: -6 })]]]),
  event("buried_banner", null, 6, "Sztandar pod piaskiem", "Wiatr odsłonił stary sztandar klanu, o którym nikt nie pamięta. Materiał jest cały, a drzewce ciepłe.", [
    ["Zawiesić go wśród trofeów", "Nowe trofeum dla osady.", null, "Zawisł najwyżej. Nikt nie wie, czyj był, więc teraz jest wszystkich.", [trophy("banner"), res({ unity: 5 })]],
    ["Pochować z honorami", "Przodkowie zapamiętają.", null, "Piasek przykrył go w jedną noc, równo, jak ręką.", [glory(12), res({ research_magic: 15 })]]], true),
  event("hungry_pack", "low", 8, "Wilki roznoszą nudę", "Wilki bez polowań rozkopały spiżarnię, dwa dachy i czyjś ogródek z kaktusami. Tego ostatniego żałują.", [
    ["Wielka obława", "Żywność i ruch dla wszystkich.", null, "Wrócili z mięsem na dwa miesiące i jednym zgubionym jeźdźcem, który znalazł się w piątek.", [res({ food: 35 }), blood(14)]],
    ["Wysłać wilki do pasterzy", "Stały pożytek, mniej warczenia.", null, "Owce protestowały pierwszy dzień.", [lasting("Wilki na pastwiskach", { food: 3, manpower: 1 }, 10), blood(-4)]]]),
  event("blood_moon", "high", 6, "Czerwony księżyc", "Księżyc wzeszedł czerwony i cała osada wyszła na dachy. Ktoś zaczął śpiewać pieśń, której nie śpiewa się od wojny.", [
    ["Śpiewać z nimi", "Wielka chwała, wielki żar.", null, "Śpiewano do rana. Nikt nie pamięta słów i wszyscy pamiętają, że były ważne.", [glory(18), blood(20)]],
    ["Zapalić ogniska przodków", "Drewno za spokojny sen.", { wood: 25 }, "Przy ogniskach pieśń zwolniła, a potem zamieniła się w kołysankę.", [blood(-25), res({ unity: 10 })]]]),
  event("rival_hunt", null, 8, "Zakład dwóch wodzów", "Dwóch wodzów założyło się, kto upoluje większą bestię. Stawką jest broda przegranego.", [
    ["Pobłogosławić łowy", "Szansa na trofeum.", null, "Bestia była większa od obu wodzów razem. Broda poszła na pędzle.", [trophy("beast_skull"), glory(6), blood(6)], .65, 0, "Upolowali się nawzajem w jednej pułapce. Bestia ma się dobrze.", [glory(-5), res({ food: -10 })]],
    ["Kazać upolować obiad", "Żywność zamiast sławy.", null, "Dwa dziki, jeden remis i dwie całe brody.", [res({ food: 30 }), blood(3)]]]),
];

export const orc = {
  id: "orc", name: "Orkowie", adjective: "orczy", color: "#a3271f",
  tagline: "Najpierw bębny, potem rozmowa. Czasem w odwrotnej kolejności",
  description: "Orkowie z Orgrimmaru żyją z wojny i dla pieśni o niej. Zwycięstwa dają chwałę i trofea, a one napędzają całe królestwo. Trzeba tylko pilnować żaru krwi: zbyt zimna usypia lud, zbyt gorąca przestaje słuchać rozkazów.",
  highlights: [
    "Żar krwi: rośnie w walce, stygnie w pokoju. Każdy próg zmienia sposób, w jaki działa królestwo",
    "Okrzyki wojenne: chwałę zdobytą w bitwach wydaje się na potężne, czasowe wezwania",
    "Słupy trofeów: czaszki, sztandary i klucze bram na stałe wzmacniają wybraną osadę",
    "Wilcza jazda, berserkerzy i ogry. Armia tania, szybka i niecierpliwa",
  ],
  traits: [
    { id: "march_born", name: "Urodzeni w marszu", description: "Pierwsze kroki stawia się tu od razu w szeregu.", bonuses: bonuses([["training", .15], ["militaryCapacity", 4]]) },
    { id: "red_anvils", name: "Czerwone kowadła", description: "Broń nie musi być ładna. Ma wrócić.", bonuses: bonuses([["yield:ore", .1], ["yield:alloys", .1]]) },
    { id: "camp_towns", name: "Osady jak obozy", description: "Palisada staje w tydzień. O wygodach porozmawiamy po wojnie.", bonuses: bonuses([["construction", .12], ["housing", -.08]]) },
    { id: "big_appetites", name: "Wilcze apetyty", description: "Żołd to jedno, a żeby wykarmić wilka, trzeba sprzedać dwa.", bonuses: bonuses([["upkeep", -.1], ["research:engineering", .05]]) },
    { id: "take_and_hold", name: "Brać i trzymać", description: "Zdobytą osadę zajmują szybko, z wprawą i bez zbędnych pytań.", bonuses: bonuses([["occupy", .2]]) },
    { id: "never_again", name: "Nigdy więcej", description: "Pamięć o obozach trzyma klany razem mocniej niż jakikolwiek traktat.", bonuses: bonuses([["yield:unity", .1], ["recovery", .15]]) },
    { id: "thin_soil", name: "Chuda ziemia", description: "Czerwony piasek rodzi głównie wojowników.", bonuses: bonuses([["yield:food", -.08], ["yield:gold", -.08]]) },
    { id: "short_patience", name: "Krótka cierpliwość", description: "Wykład powyżej kwadransa uznaje się za wyzwanie.", bonuses: bonuses([["research:society", -.1], ["yield:influence", -.1]]) },
  ],
  terrain: { favoured: ["desert", "savanna", "barren", "blasted", "hills", "volcanic"], bonus: .1, poor: ["snow", "marsh", "enchanted", "farmland", "plague"], penalty: .1 },
  start: { bloodiron: 6, ochre: 12 },
  outpostNames: ["Ognisko", "Obóz", "Osada klanowa", "Warownia", "Żelazna warownia", "Tron Wodza"],
  offices: { marshal: "Pięść wodza", steward: "Strażnik zapasów", scholar: "Głos przodków" },
  leaders: {
    scouts: ["Rikka Sandstep", "Morg Lowbranch", "Dreshka Farhowl", "Uglor Quickpaw", "Zarga Thornfoot", "Hask Duskeye", "Brunna Redtrail", "Gorvak Ashnose", "Nella Wolfear", "Tarkul Dryriver", "Oshka Longsight", "Vorgan Cliffhand"],
    candidates: leaders.filter((l) => l[5] < 3).map(leader), epic: leaders.filter((l) => l[5] === 3).map(leader),
  },
  buildings: buildings.map(building),
  companies: companies.map(company),
  pointsOfInterest: [
    { id: "ragefire_furnace_site", city: "s_ragefire_chasm", name: "Ogniste gardło", description: "Lawa płynie tu tuż pod posadzką. Orkowie mogą postawić przy niej piec, który nigdy nie gaśnie.", building: "or_deep_furnace" },
    { id: "zeppelin_tower_site", city: "s_orgrimmar_zeppelin_tower", name: "Pomost sterowców", description: "Goblińscy piloci szukają wieży, do której dałoby się bezpiecznie przybić. Albo jakkolwiek przybić.", building: "or_sky_tower" },
  ],
  research: { hidden: [], variants: renamed, technologies: tech, buildings: { or_demolisher_yard: { engineering: 2 }, or_song_hall: { society: 2 }, or_bone_readers: { magic: 1 } } },
  warpath: {
    max: 200, start: 20, decay: .02,
    deeds: {
      battleWon: { name: "Wygrana bitwa", glory: 14, blood: 14, trophy: "banner" },
      battleLost: { name: "Przegrana bitwa", glory: -8, blood: 6 },
      townTaken: { name: "Zdobyta osada", glory: 18, blood: 8, trophy: "gate_key" },
      townLost: { name: "Utracona osada", glory: -18, blood: 12 },
      beast: { name: "Zabita bestia", glory: 8, blood: 8, trophy: "beast_skull" },
      boss: { name: "Pokonany boss", glory: 22, blood: 10, trophy: "tyrant_tusk" },
      dungeon: { name: "Oczyszczony dungeon", glory: 8, blood: 4, trophy: "deep_idol" },
      raid: { name: "Pokonany boss rajdu", glory: 20, blood: 8, trophy: "tyrant_tusk" },
      seaBattle: { name: "Wygrana bitwa morska", glory: 10, blood: 10, trophy: "figurehead" },
    },
    trophyChance: { beast: .6, dungeon: .5, battleWon: 1, townTaken: 1, boss: 1, raid: 1, seaBattle: 1 },
    arena: { building: "or_arena", glory: 1, blood: .8 },
    drift: { rest: 20, step: 3, war: 4 },
    bands: [
      { from: 0, name: "Zimna krew", description: "Topory rdzewieją, wartownicy śpią, a starzy wojownicy wzdychają coraz głośniej.", bonuses: bonuses([["training", -.1], ["yield:unity", -.1], ["growth", .08]]) },
      { from: 20, name: "Równe bicie serca", description: "Lud jest czujny, ale nie szuka zaczepki.", bonuses: bonuses([["construction", .05], ["yield:gold", .05]]) },
      { from: 45, name: "Zew bębnów", description: "Najlepszy moment, żeby coś zacząć.", bonuses: bonuses([["training", .15], ["march", .08], ["yield:manpower", .1], ["occupy", .1]]) },
      { from: 75, name: "Szał", description: "Armia rwie się do walki, a warsztaty stoją puste.", bonuses: bonuses([["training", .25], ["march", .15], ["occupy", .25], ["recovery", .2], ["yield:gold", -.12], ["yield:food", -.1], ["construction", -.15]]) },
    ],
    customs: [
      { id: "council", name: "Rada przy ogniu", description: "Starsi mówią, młodzi słuchają. Krew stygnie.", blood: -5, upkeep: { unity: -1 } },
      { id: "balance", name: "Zwykły rytm", description: "Pół dnia pracy, pół dnia ćwiczeń.", blood: 0, upkeep: {} },
      { id: "games", name: "Igrzyska co miesiąc", description: "Mięso, piasek i ryk trybun. Krew kipi.", blood: 5, upkeep: { food: -4 } },
    ],
    cries: {
      slots: 1,
      list: [
        { id: "blood_march", name: "Krwawy pochód", shout: "„Dziś śpimy za ich murami!”", description: "Armie idą dniem i nocą, a bramy padają szybciej.", cost: { glory: 40, ochre: 6 }, months: 6, blood: 10, bonuses: bonuses([["march", .25], ["occupy", .3]]) },
        { id: "hammers_till_dawn", name: "Młoty do świtu", shout: "„Topór dla każdej ręki!”", description: "Kuźnie i kopalnie pracują bez przerwy.", cost: { glory: 30, ochre: 4 }, months: 12, blood: 5, bonuses: bonuses([["yield:alloys", .25], ["yield:ore", .15], ["yield:bloodiron", .15]]) },
        { id: "great_hunt", name: "Wielkie łowy", shout: "„Nikt nie wraca z pustymi rękami!”", description: "Cała osada rusza na polowanie.", cost: { glory: 25, ochre: 3 }, months: 12, blood: 5, bonuses: bonuses([["yield:food", .25], ["yield:goods", .1]]) },
        { id: "call_the_clans", name: "Wezwanie klanów", shout: "„Kto stoi, ten walczy!”", description: "Klany przysyłają wojowników i trzymają większą armię.", cost: { glory: 45, ochre: 6 }, months: 9, blood: 8, bonuses: bonuses([["yield:manpower", .4], ["militaryCapacity", 6], ["training", .15]]) },
        { id: "red_banners", name: "Czerwone sztandary na wzgórzach", shout: "„Ta ziemia jest teraz nasza!”", description: "Nowe osady i budowy idą znacznie sprawniej.", cost: { glory: 35, ochre: 4 }, months: 12, blood: 0, bonuses: bonuses([["claim", .35], ["construction", .15]]) },
        { id: "none_left_behind", name: "Nikt nie zostaje", shout: "„Wrócimy razem albo wcale!”", description: "Ranni wracają do szeregu, a dowódcy uczą się na cudzych błędach.", cost: { glory: 35, ochre: 5 }, months: 9, blood: 0, bonuses: bonuses([["recovery", .5], ["experience", .25]]) },
        { id: "fathers_song", name: "Pieśń ojców", shout: "„Słuchajcie, bo to o was!”", description: "Wieczory pieśni jednoczą lud i studzą krew.", cost: { glory: 25, ochre: 3 }, months: 12, blood: -15, bonuses: bonuses([["yield:unity", .3], ["research:magic", .1], ["research:society", .1]]) },
      ],
    },
    trophies: {
      slotsPerLevel: [1, 1, 2, 2, 3, 4], start: ["beast_skull"],
      set: { kinds: 3, name: "Aleja chwały", output: { unity: 3, influence: 1 } },
      list: [
        { id: "beast_skull", name: "Czaszka bestii", icon: "skull", description: "Dzieci sprawdzają na niej, czy urosły im już ręce.", output: { food: 4, manpower: 1 } },
        { id: "banner", name: "Zdobyty sztandar", icon: "flag", description: "Wisi do góry nogami. Tak ma być.", output: { manpower: 3, unity: 1 } },
        { id: "gate_key", name: "Klucz od bramy", icon: "castle", description: "Bramy już nie ma, klucz dalej robi wrażenie.", output: { gold: 5, influence: 1 } },
        { id: "tyrant_tusk", name: "Kieł tyrana", icon: "crown", description: "Trzeba było trzech wozów, żeby go tu przywieźć.", output: { unity: 3, mana: 2, alloys: 2 } },
        { id: "deep_idol", name: "Bożek z podziemi", icon: "crystal", description: "Nocą odwraca się twarzą do ściany. Rano trzeba go poprawiać.", output: { research_magic: 4, mana: 1 } },
        { id: "figurehead", name: "Galion z dziobu", icon: "ship", description: "Patrzy na pustynię z wyraźnym rozczarowaniem.", output: { gold: 3, goods: 2 } },
        { id: "rival_blade", name: "Ostrze rywala", icon: "sword", description: "Przegrany sam je tu zawiesił i sam je czyści.", output: { manpower: 2, influence: 2 } },
      ],
    },
    events: { chance: .22, quietMonths: 4, low: 20, high: 70, list: events },
  },
};
