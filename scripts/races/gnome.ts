import {
  bonuses, branchCards, breakthrough, building, company, endless, event, lasting, leader, opens, people, res, unit, variants, vein,
  type BuildingSheet, type CompanySheet, type LeaderSheet,
} from "./lib";

/** Gnomes in exile: a small people of inventors who camp at the gates of their lost city. */

const FIELDS = ["plains", "farmland", "forest", "hills", "snow"];
const ROCK = ["hills", "mountains", "barren", "snow", "blasted", "redridge"];
const TREES = ["forest", "hills", "snow", "savanna"];
const one = { upkeep: .5 };
const works = (id: string, like: string, name: string, text: string, cost: Record<string, number>, work: string, resource: string, art: string): BuildingSheet =>
  ({ id, like, name, text, cost, days: 28, jobs: 4, work, ...one, more: { resource }, art });
const annex = (id: string, like: string | undefined, name: string, text: string, cost: Record<string, number>, work: string, district: string, inputs: Record<string, number>, outputs: Record<string, number>, art: string): BuildingSheet =>
  ({ id, ...(like ? { like } : {}), name, text, cost, days: 22, jobs: 3, work, ...one, more: { requiresDistrict: district, recipe: { inputs, outputs } }, art });

export const buildings: BuildingSheet[] = [
  works("gn_greenhouse", "farmstead", "Ogrzewana szklarnia", "Rzodkiewki w środku zimy. Czasem świecą.", { gold: 22, wood: 10 }, "farmer", "food", "steam heated greenhouse in snow"),
  works("gn_auto_saw", "sawmill", "Samopiła", "Tnie sama. Wyłącza się też sama, kiedy chce.", { gold: 24, stone: 4 }, "forester", "wood", "mechanical sawmill with spinning blades"),
  works("gn_steam_quarry", "quarry_works", "Parowy kamieniołom", "Młot na parę i sześć par zatyczek do uszu.", { gold: 22, wood: 8 }, "miner", "stone", "steam hammer quarry"),
  works("gn_drill_mine", "mine_works", "Wiertnia", "Wierci prosto w dół. Na ogół.", { gold: 28, wood: 10 }, "miner", "ore", "gnomish drill rig over a mine"),
  works("gn_arc_furnace", "forge", "Piec łukowy", "Topi wszystko, łącznie z brwiami.", { gold: 40, stone: 12 }, "smith", "alloys", "electric arc furnace with sparks"),
  works("gn_gadget_stall", "market", "Kram z gadżetami", "Gwarancja obejmuje pierwsze pięć minut.", { gold: 22, wood: 12 }, "merchant", "gold", "stall full of clockwork gadgets"),
  works("gn_assembly", "workshop", "Montownia", "Składa rzeczy z części, które zostały po poprzednich rzeczach.", { gold: 34, wood: 12 }, "artisan", "goods", "assembly bench with gears and cranes"),
  works("gn_blueprint_hall", "library", "Kreślarnia", "Każdy rysunek ma dopisek: wersja ostateczna, czternasta.", { gold: 36, wood: 14 }, "scholar", "research", "drafting hall full of blueprints"),
  works("gn_memorial", "chapel", "Sala pamięci miasta", "Makieta Gnomeregan, codziennie odkurzana.", { gold: 26, wood: 16 }, "priest", "unity", "memorial hall with model of a lost city"),
  works("gn_muster_hall", "barracks", "Hala zbiórek", "Szkoli kompanie. Najpierw kask, potem reszta.", { gold: 30, wood: 14 }, "soldier", "manpower", "gnome barracks with tiny armour racks"),
  works("gn_arcane_lab", "mage_tower", "Laboratorium arkan", "Magia w probówkach, opisana i ponumerowana.", { gold: 46, stone: 18 }, "scholar", "mana", "arcane laboratory with glass coils"),
  works("gn_liaison", "embassy", "Biuro łącznikowe", "Przyjmuje gości na krzesłach trzech rozmiarów.", { gold: 45, wood: 8 }, "administrator", "influence", "small diplomatic office with pneumatic tubes"),
  { id: "gn_rig_crew", like: "builders_yard", name: "Ekipa montażowa", text: "Wysyła budowniczych z dźwigiem na kółkach.", cost: { gold: 40, wood: 22 }, days: 36, more: { trains: "builder" }, art: "gnome engineers with wheeled crane" },
  { id: "gn_survey_post", like: "scout_lodge", name: "Punkt obserwacyjny", text: "Lunety, balon i ktoś, kto boi się wysokości.", cost: { gold: 30, wood: 12 }, days: 28, more: { trains: "scout" }, art: "observation post with balloon and telescopes" },

  { id: "gn_district_burrows", like: "district_housing", name: "Dzielnica norek", text: "Małe drzwi, duże grzejniki.", cost: { gold: 34, wood: 28, stone: 8 }, days: 24, upkeep: 1, more: { housing: 42, district: { buildingSlots: 3, maxSectors: 7 } }, art: "cosy gnome burrow houses with chimneys" },
  { id: "gn_district_glasshouses", like: "district_farm", name: "Szklarnie i hodowle", text: "Grzyby, rzodkiewki i owce w swetrach.", cost: { gold: 36, wood: 18 }, days: 22, jobs: 6, work: "farmer", upkeep: 1, more: { district: { terrains: FIELDS, output: { food: 11 }, buildingSlots: 3, maxSectors: 5, accepts: ["gn_silo", "gn_seed_lab", "gn_wind_rotor", "gn_mech_bees", "saldean_storehouse", "workers_housing"] } }, art: "rows of glasshouses in snow" },
  { id: "gn_district_excavation", like: "district_mining", name: "Wykopy", text: "Dużo maszyn i jeden łom na wszelki wypadek.", cost: { gold: 42, wood: 18, stone: 4 }, days: 26, jobs: 6, work: "miner", upkeep: 1, more: { district: { terrains: [...new Set([...TREES, ...ROCK])], output: { wood: 5, ore: 8, stone: 6 }, outputTerrains: { wood: TREES, ore: ROCK, stone: ROCK }, occupationByTerrain: { forest: "forester", savanna: "forester" }, buildingSlots: 3, maxSectors: 8, accepts: ["gn_auto_saw", "gn_steam_quarry", "gn_drill_mine", "gn_arc_furnace", "gn_survey_post", "gn_coke_oven", "gn_glue_still", "gn_stone_cutter", "gn_cement_kiln", "gn_scrap_press", "workers_housing", "jangolode_assay_office", "stormwind_foundry", "eastvale_joinery"] } }, art: "excavation with drills and conveyor belts" },
  { id: "gn_district_bureau", like: "district_administration", name: "Dzielnica urzędów", text: "Formularz na formularze wydają w okienku trzecim.", cost: { gold: 36, wood: 18, stone: 10 }, days: 26, jobs: 5, work: "administrator", upkeep: 1, more: { district: { output: { influence: 3, unity: 3 }, buildingSlots: 3, maxSectors: 4, accepts: ["gn_council_hall", "gn_archive", "gn_liaison", "gn_blueprint_hall", "gn_memorial"] } }, art: "gnomish government offices with tubes" },
  { id: "gn_district_proving", like: "district_military", name: "Poligon", text: "Próby ogniowe od świtu, skargi od sąsiadów od świtu i pięciu minut.", cost: { gold: 50, wood: 26, stone: 10 }, days: 30, jobs: 6, work: "soldier", upkeep: 2, more: { district: { output: { manpower: 5 }, buildingSlots: 3, maxSectors: 4, accepts: ["gn_firing_range", "gn_plate_shop", "gn_muster_hall", "gn_arc_furnace", "gn_survey_post"] } }, art: "proving ground with targets and craters" },
  { id: "gn_district_labs", like: "district_magic", name: "Miasteczko laboratoriów", text: "Szyby wstawia się co tydzień.", cost: { gold: 56, wood: 18, stone: 20 }, days: 36, jobs: 6, work: "scholar", upkeep: 2, more: { district: { output: { mana: 7 }, buildingSlots: 2, maxSectors: 4, accepts: ["gn_capacitor", "gn_calc_room", "gn_arcane_lab", "gn_blueprint_hall", "gn_memorial"] } }, art: "laboratory quarter with lightning rods" },

  annex("gn_council_hall", "town_hall", "Sala konstruktorów", "Rada głosuje dźwigniami.", { gold: 28, wood: 12, stone: 8 }, "administrator", "gn_district_bureau", {}, { influence: 3 }, "council chamber with levers"),
  annex("gn_archive", "civic_archive", "Archiwum schematów", "Kopie kopii, na wypadek kolejnej ewakuacji.", { gold: 28, wood: 14 }, "scholar", "gn_district_bureau", {}, { unity: 4, research_engineering: 2 }, "filing archive with rolling ladders"),
  annex("gn_silo", "grain_barn", "Silos termiczny", "Trzyma zboże w cieple i myszy w niezadowoleniu.", { gold: 18, wood: 9 }, "farmer", "gn_district_glasshouses", {}, { food: 5 }, "metal silo with pipes"),
  annex("gn_seed_lab", "market_gardens", "Pracownia nasion", "Marchew nowej generacji. Nie patrzeć jej w oczy.", { gold: 22, wood: 8 }, "scholar", "gn_district_glasshouses", {}, { food: 6 }, "seed laboratory with giant vegetables"),
  annex("gn_wind_rotor", "windmill", "Rotor wiatrowy", "Śmigło na maszcie miele i grzeje.", { gold: 26, wood: 12 }, "artisan", "gn_district_glasshouses", { food: 3 }, { goods: 4 }, "metal wind rotor on a mast"),
  annex("gn_mech_bees", "apiary", "Pszczoły mechaniczne", "Miód z lekkim posmakiem smaru.", { gold: 24, wood: 8 }, "artisan", "gn_district_glasshouses", {}, { goods: 2, food: 2 }, "clockwork bees around hives"),
  annex("gn_coke_oven", "charcoal_kiln", "Koksownia", "Dymi zgodnie z instrukcją.", { gold: 20, wood: 8 }, "smith", "gn_district_excavation", { wood: 3 }, { gold: 4, ore: 1 }, "brick coke ovens"),
  annex("gn_glue_still", "resin_works", "Destylarnia kleju", "Klej trzyma wszystko, zwłaszcza destylatora.", { gold: 20, wood: 8 }, "artisan", "gn_district_excavation", { wood: 1 }, { goods: 2 }, "copper stills making glue"),
  annex("gn_stone_cutter", "stonecutters", "Przecinarka skał", "Równe bloki, nierówne palce.", { gold: 24, wood: 8 }, "miner", "gn_district_excavation", {}, { stone: 5 }, "circular stone saw"),
  annex("gn_cement_kiln", "lime_kiln", "Cementownia", "Beton na gnomią miarę.", { gold: 24, stone: 10 }, "artisan", "gn_district_excavation", { stone: 3 }, { goods: 3 }, "small rotary cement kiln"),
  annex("gn_scrap_press", undefined, "Prasa do złomu", "Wkłada się czajnik, wyjmuje tryby.", { gold: 28, wood: 10 }, "smith", "gn_district_excavation", { ore: 1 }, { cogparts: 1, gold: 1 }, "scrap crushing press"),
  annex("gn_firing_range", "drill_yard", "Strzelnica", "Strzela się do tarcz. Tarcze są pancerne z doświadczenia.", { gold: 24, wood: 10 }, "soldier", "gn_district_proving", { food: 2 }, { manpower: 4 }, "firing range with metal targets"),
  annex("gn_plate_shop", "armory", "Blacharnia", "Blacha na wymiar, czyli mała.", { gold: 32, wood: 12, stone: 8 }, "smith", "gn_district_proving", { ore: 2, wood: 1 }, { alloys: 3 }, "sheet metal armour workshop"),
  annex("gn_capacitor", "arcane_well", "Bateria kondensatorów", "Gromadzi manę i kopie w klamkę.", { gold: 30, stone: 14 }, "scholar", "gn_district_labs", { sparkcrystal: 1 }, { mana: 6 }, "towering capacitors with arcs"),
  annex("gn_calc_room", "scriptorium", "Maszyna licząca", "Liczy szybciej niż skryba i rzadziej prosi o obiad.", { gold: 34, wood: 10, stone: 6 }, "scholar", "gn_district_labs", { mana: 1, cogparts: 1 }, { research_engineering: 5 }, "room sized calculating engine"),
];

export const companies: CompanySheet[] = [
  { id: "gn_wrench_militia", name: "Milicja z kluczami", role: "infantry", men: 20, hall: 1, days: 13, cost: { gold: 18 }, command: 1, strong: "Tania i uparta.", weak: "Mali i słabi w zwarciu.", combat: { melee: .8, defense: .95, morale: 56, speed: .52, charge: .15 }, art: "gnomes with big wrenches" },
  { id: "gn_bolt_gunners", name: "Strzelcy śrubowi", role: "ranged", men: 16, hall: 1, days: 22, cost: { gold: 32, wood: 8, cogparts: 1 }, command: 2, strong: "Samopowtarzalne kusze zasypują wroga.", weak: "W zwarciu bezradni.", combat: { ranged: 1.55, range: 38, melee: .5, defense: .7, speed: .52, morale: 60, armorPierce: .2 }, style: "bow", art: "gnomes with repeating crossbows" },
  { id: "gn_tinker_pikes", name: "Teleskopowe piki", role: "infantry", men: 16, hall: 1, days: 22, cost: { gold: 28, wood: 12 }, command: 2, strong: "Pika rozkłada się w ostatniej chwili. Szarże bardzo tego nie lubią.", weak: "Wolni.", combat: { melee: 1.15, defense: 1.3, speed: .44, charge: .1, brace: .7, morale: 66, meleeVs: { cavalry: 1.6 } }, style: "pike", art: "gnomes with telescopic pikes" },
  { id: "gn_shield_wagons", name: "Pawęże na kółkach", role: "infantry", men: 12, hall: 2, days: 28, cost: { gold: 44, alloys: 3 }, command: 2, strong: "Jeżdżąca osłona przed strzałami.", weak: "Prawie nie atakują.", combat: { melee: .9, defense: 2.3, projectileGuard: .35, speed: .36, morale: 78, brace: .35 }, art: "gnomes behind wheeled shields" },
  { id: "gn_shock_troopers", name: "Drużyny wstrząsowe", role: "infantry", men: 13, hall: 2, days: 29, cost: { gold: 48, sparkcrystal: 1 }, command: 2, strong: "Rękawice pod prądem łamią szyki.", weak: "Baterie i ludzie szybko się wyczerpują.", combat: { melee: 1.9, defense: 1.2, speed: .6, shock: 1.4, charge: .5, morale: 74 }, art: "gnomes with electrified gauntlets" },
  { id: "gn_field_medics", name: "Sanitariusze polowi", role: "support", men: 9, hall: 1, days: 24, cost: { gold: 36, wood: 8 }, command: 2, strong: "Apteczka numer dziewięć działa prawie zawsze.", weak: "Nie walczą.", combat: { heal: .095, melee: .4, defense: .75, speed: .55, morale: 68 }, art: "gnome medics with backpacks" },
  { id: "gn_arcanists", name: "Arkaniści z wygnania", role: "ranged", men: 9, hall: 2, days: 30, cost: { gold: 44, mana: 10 }, command: 2, strong: "Precyzyjna magia na duży zasięg.", weak: "Delikatni.", combat: { ranged: 1.7, range: 40, magic: true, splash: .15, melee: .45, defense: .6, speed: .5, morale: 66 }, style: "shaman", art: "gnome mages with goggles" },
  { id: "gn_mech_striders", name: "Mechaniczni biegacze", role: "cavalry", men: 10, hall: 2, days: 28, cost: { gold: 50, cogparts: 2 }, command: 2, strong: "Szybkie i nie jedzą.", weak: "Cienkie nogi: włócznie i topory je kładą.", combat: { melee: 1.6, charge: .85, defense: 1.25, speed: 1.2, morale: 76 }, art: "gnomes on mechanical striders" },
  { id: "gn_signal_corps", name: "Kompania sygnałowa", role: "support", men: 8, hall: 2, days: 28, cost: { gold: 42, wood: 10, cogparts: 1 }, command: 3, strong: "Rozkazy docierają od razu, więc nikt nie panikuje.", weak: "Nie leczą.", combat: { rally: .3, wardAura: .08, melee: .6, defense: .9, speed: .6, morale: 82 }, art: "gnomes with horns and signal lamps" },
  { id: "gn_mortar_crews", name: "Obsługi moździerzy", role: "siege", men: 8, hall: 2, days: 33, cost: { gold: 56, alloys: 4, cogparts: 2 }, command: 3, strong: "Najcelniejsza artyleria w swojej cenie.", weak: "Bez osłony giną od razu.", combat: { ranged: 3.1, range: 58, splash: .45, speed: .38, defense: .7, melee: .45, morale: 62 }, art: "gnome mortar crew" },
  { id: "gn_flame_teams", name: "Miotacze płomieni", role: "ranged", men: 11, hall: 3, days: 32, cost: { gold: 56, alloys: 4, sparkcrystal: 2 }, command: 3, strong: "Palą całe szyki z bliska.", weak: "Bardzo krótki zasięg.", combat: { ranged: 2.1, range: 16, splash: .4, shock: 1.3, melee: 1, defense: 1.1, speed: .5, morale: 70 }, style: "bow", art: "gnomes with flamethrowers" },
  { id: "gn_steam_tanks", name: "Czołgi parowe", role: "siege", men: 6, hall: 3, days: 40, cost: { gold: 90, alloys: 14, cogparts: 5 }, command: 4, strong: "Pancerny kocioł z armatą. Wjeżdża w szyk i nie pyta.", weak: "Drogi, wolny i boi się magii.", combat: { ranged: 2.4, range: 40, melee: 2.6, defense: 3, speed: .45, charge: .7, morale: 90, magicGuard: -.15 }, art: "gnomish steam tank" },
  { id: "gn_mech_suits", name: "Kroczące pancerze", role: "infantry", men: 8, hall: 3, days: 36, cost: { gold: 72, alloys: 10, sparkcrystal: 2 }, command: 3, strong: "Gnom w środku, rycerz na zewnątrz.", weak: "Mało ich i magia robi zwarcie.", combat: { melee: 2.8, defense: 2.6, speed: .5, charge: .5, morale: 88, magicGuard: -.12 }, art: "gnomes in walking armour" },
  { id: "gn_gyro_guard", name: "Gwardia żyroskopowa", role: "cavalry", men: 9, hall: 4, days: 40, cost: { gold: 82, alloys: 10, cogparts: 4, sparkcrystal: 3 }, command: 4, strong: "Latające maszyny uderzają w tyły.", weak: "Każda naprawa to tydzień i trzy śrubki za dużo.", combat: { melee: 2.2, charge: 1.2, defense: 1.7, speed: 1.4, morale: 90, meleeVs: { siege: 1.6, ranged: 1.3 } }, art: "gnomes in gyrocopters" },
];

export const leaders: LeaderSheet[] = [
  ["gn_pim", "Pim Lunetka", "scout", "pathfinder", 31, 0, "young gnome with telescope"], ["gn_dorka", "Dorka Balonowa", "scout", "relic_hunter", 44, 1, "female gnome balloonist"], ["gn_fosk", "Fosk Tunelarz", "scout", "pathfinder", 58, 2, "old gnome tunneller with lamp"],
  ["gn_brig", "Brig Miedziany", "marshal", "drillmaster", 47, 0, "gnome sergeant with copper helmet"], ["gn_lotta", "Lotta Sygnał", "marshal", "recruiter", 39, 1, "female gnome officer with signal horn"], ["gn_huber", "Huber Pancerz", "marshal", "drillmaster", 66, 2, "grizzled gnome veteran in mech armour"],
  ["gn_nela", "Nela Rachmistrz", "steward", "quartermaster", 42, 0, "female gnome with abacus"], ["gn_otto", "Otto Nit", "steward", "forgemaster", 53, 1, "gnome welder with goggles"], ["gn_zosia", "Zosia Patent", "steward", "treasurer", 49, 2, "gnome patent officer with papers"],
  ["gn_alojz", "Alojz Cewka", "scholar", "arcanist", 61, 0, "gnome mage with wild white hair"], ["gn_bruna", "Bruna Probówka", "scholar", "earthspeaker", 55, 1, "female gnome chemist"], ["gn_ferdek", "Ferdek Tryb", "scholar", "machinist", 45, 2, "gnome engineer covered in oil"],
  ["gn_hela", "Hela Żelazna Rączka", "marshal", "warbringer", 51, 3, "legendary female gnome commander with mechanical arm"], ["gn_kornel", "Kornel Bastion", "marshal", "drillmaster", 72, 3, "ancient gnome general behind a shield"],
  ["gn_iga", "Iga Daleka", "scout", "pathfinder", 63, 3, "gnome explorer in diving helmet"], ["gn_leon", "Leon Dźwignia", "steward", "treasurer", 57, 3, "visionary gnome planner with scale model"], ["gn_marta", "Marta Szklarnia", "steward", "herdsman", 68, 3, "kind old gnome gardener with giant radish"],
  ["gn_tadek", "Tadek Iskra", "scholar", "machinist", 34, 3, "young genius gnome surrounded by sparks"], ["gn_wanda", "Wanda Równanie", "scholar", "arcanist", 80, 3, "very old gnome mathematician"],
];

const tech = [
  ...branchCards({ id: "engineering.clockwork", name: "Clockwork", odd: ["yield:goods", .025], even: ["yield:cogparts", .05], cross: ["engineering.building", "engineering.stores"],
    cards: ["Wind It Up", "Better Springs", "Gear Trains", "Escapements", "Self-Oiling Joints", "Punch Cards", "Clockwork Porters", "Standard Screws", "Difference Engines", "Automatons", "Perpetual Almost", "Precision Lathes", "Walking Machines", "Machines That Build", "The Thinking Gear", "The Great Clock"],
    extra: { 1: [opens("gn_scrap_press")], 5: [unit("gn_mech_striders", "Mechaniczni biegacze")], 9: [unit("gn_mech_suits", "Kroczące pancerze")] } }),
  ...branchCards({ id: "engineering.steam", name: "Steam and Iron", odd: ["construction", .025], even: ["yield:alloys", .03], cross: ["engineering.roads", "engineering.textiles"],
    cards: ["Kettle Theory", "Pressure Valves", "Riveted Plate", "Steam Hammers", "Boiler Safety", "Pistons", "Steam Carts", "Rolled Steel", "Armoured Boilers", "Turbines", "Steam Cannon", "Tracked Wheels", "Rail Lines", "The Iron Horse", "Tank Doctrine", "Full Steam"],
    extra: { 7: [unit("gn_shield_wagons", "Pawęże na kółkach")], 9: [unit("gn_steam_tanks", "Czołgi parowe")] } }),
  ...branchCards({ id: "magic.sparkworks", name: "Sparkworks", odd: ["yield:mana", .02], even: ["yield:sparkcrystal", .05], cross: ["magic.enchanting", "magic.wards"],
    cards: ["Do Not Lick", "Copper Wire", "Stored Lightning", "Insulated Gloves", "Spark Lamps", "Relays", "Charged Gauntlets", "Arc Welding", "Coils", "Signal Wire", "Lightning Rods", "Crystal Cells", "Ray Projectors", "Force Fields", "The Grid", "Harnessed Storm"],
    extra: { 1: [opens("gn_capacitor")], 7: [unit("gn_shock_troopers", "Drużyny wstrząsowe")], 11: [unit("gn_flame_teams", "Miotacze płomieni")] } }),
  ...branchCards({ id: "society.exiles", name: "Exiles Together", odd: ["yield:unity", .02], even: ["growth", .02], cross: ["society.stewardship", "society.culture"],
    cards: ["We Got Out", "Shared Blankets", "Camp Rules", "Lists of the Missing", "Evening Lessons", "Tool Libraries", "Every Gnome a Job", "The Committee", "Songs of the Lower Levels", "Apprentices", "Cooperative Kitchens", "Blueprints From Memory", "One Blueprint, Many Hands", "Children of the Camp", "The Promise", "Home Again"] }),
  ...branchCards({ id: "society.safety", name: "Safety Standards", odd: ["recovery", .025], even: ["experience", .02], cross: ["society.veterinary", "society.law"],
    cards: ["Wear the Helmet", "Buckets of Sand", "First Aid Kits", "Warning Signs", "Fire Drills", "Incident Reports", "Blast Doors", "Field Surgery", "Spare Parts for People", "Redundant Systems", "Checklists", "Evacuation Plans", "Zero Casualties Week", "Lessons of the Flood", "Nothing Explodes", "Almost Nothing Explodes"],
    extra: { 3: [unit("gn_field_medics", "Sanitariusze polowi")], 5: [unit("gn_signal_corps", "Kompania sygnałowa")] } }),
  breakthrough("engineering.gnome_breakthrough.01", "Engines of War", "Steam and Iron", "building", 4, ["engineering.steam.05", "engineering.clockwork.05"], [["construction", .1], ["yield:alloys", .1]]),
  breakthrough("magic.gnome_breakthrough.01", "Arcane Circuits", "Sparkworks", "enchanting", 5, ["magic.sparkworks.07", "engineering.clockwork.07"], [["research:engineering", .1], ["yield:mana", .1]]),
  breakthrough("society.gnome_breakthrough.01", "The Exiles' Congress", "Exiles Together", "diplomacy", 6, ["society.exiles.09", "society.safety.09"], [["yield:influence", .15], ["yield:unity", .1]]),
  breakthrough("engineering.gnome_breakthrough.02", "Taking to the Air", "Clockwork", "building", 7, ["engineering.clockwork.11", "engineering.steam.11"], [["march", .12], ["armyCapacity", 1]]),
  breakthrough("magic.gnome_breakthrough.02", "The Perfect Machine", "Sparkworks", "anomalies", 8, ["magic.sparkworks.13", "engineering.clockwork.13"], [["research:engineering", .15], ["research:magic", .12], ["yield:goods", .15]]),
  endless("engineering.gnome_endless.01", "Version Two Point Something", "building", ["yield:goods", .03]),
  endless("magic.gnome_endless.01", "More Volts", "enchanting", ["yield:mana", .03]),
  endless("society.gnome_endless.01", "Another Committee", "culture", ["yield:unity", .03]),
];

const renamed = {
  ...variants("magic.arcana", "Measured Arcana", ["Labelled Runes", "Mana Gauges", "Weather Vanes", "Humming Resonators", "Bottled Wind", "Static Maps", "Star Charts", "Twin Lenses", "Safe Distances", "Moon Tables", "Ley Meters", "Obedient Fog", "Eclipse Clocks", "The Tallest Antenna", "Equations of the Sky", "Weather on Schedule"]),
  ...variants("magic.battle", "Battle Science", ["Sparks on Demand", "Arcane Darts", "Fizzing Flasks", "Firebolt Mk II", "Swarm Rockets", "Hardened Goggles", "Bottled Lightning", "Deflectors", "Focused Beams", "Controlled Silence", "Forked Conductors", "Ground Shakers", "Storm Generators", "Push Fields", "Targeting Crystals", "The Big Red Button"],
    { 3: [unit("gn_arcanists", "Arkaniści z wygnania")] }),
  ...variants("engineering.farming", "Applied Botany", ["Heated Beds", "Crop Rotation Charts", "Seed Drills", "Soil Samples", "Conveyor Baskets", "Hardy Grain", "Meltwater Pipes", "Growth Lamps", "Stacked Gardens", "Vertical Terraces", "Pollination Drones", "Drying Ovens", "Nutrient Baths", "Giant Radishes", "Automated Harvest", "Nobody Weeds Again"]),
  ...variants("engineering.siege", "Ballistics", ["Angles Matter", "Bigger Spring", "Torsion Tables", "Powder Charges", "Range Finders", "Spotting Balloons", "Mortars", "Shaped Shells", "Rapid Loading", "Tracked Carriages", "Gate Breakers", "Delayed Fuses", "Rolling Barrage", "Long Guns", "Demolition Science", "No Wall Stands"],
    { 7: [unit("gn_mortar_crews", "Obsługi moździerzy")] }),
  ...variants("society.military", "Gnome Defence", ["Volunteers", "Close Ranks", "Telescopic Pikes", "Repeating Bows", "Marching Order", "Field Camps", "Fire Discipline", "Helmets for All", "Combined Arms", "Never Charge", "Officers With Whistles", "The Muster Siren", "Machine and Gnome", "Orderly Withdrawal", "Patient Defence", "Retake What Is Ours"],
    { 1: [unit("gn_wrench_militia", "Milicja z kluczami")], 3: [unit("gn_tinker_pikes", "Teleskopowe piki")], 4: [unit("gn_bolt_gunners", "Strzelcy śrubowi")], 13: [unit("gn_gyro_guard", "Gwardia żyroskopowa")] }),
};

const events = [
  event("test_blast", null, 9, "Głośna próba", "Z warsztatu wyleciały drzwi, a za nimi wynalazca. Jest zadowolony.", [
    ["Dać mu więcej części", "Części za naukę.", { cogparts: 3 }, "Następnym razem drzwi zostały na miejscu. Wyleciała ściana.", [res({ research_engineering: 45 })]],
    ["Skonfiskować klucz", "Spokój w obozie.", null, "Wynalazca obraził się na tydzień.", [res({ unity: 8 })]]]),
  event("old_tunnel", null, 8, "Stary tunel", "Zwiadowcy znaleźli boczne wejście do kanałów miasta. Śmierdzi, ale są tam skrzynie.", [
    ["Posłać ekipę", "Części, z ryzykiem.", null, "Wrócili ze skrzyniami i bardzo potrzebują kąpieli.", [res({ cogparts: 7, sparkcrystal: 2 })], .65, .2, "Woda w tunelu świeciła. Lepiej o tym nie mówić.", [people(.04)]],
    ["Zamurować", "Bezpiecznie.", { stone: 10 }, "Nic stamtąd nie wylezie. Chyba.", [res({ unity: 10 })]]]),
  event("refugees", null, 8, "Kolejni ocaleni", "Przez śnieg przyszła grupa gnomów z walizkami pełnymi śrubek.", [
    ["Przyjąć wszystkich", "Żywność za ręce do pracy.", { food: 30 }, "Rozpakowali się w godzinę i zaczęli poprawiać piec.", [people(-.08), res({ unity: 10 })]],
    ["Dać im zapasy na drogę", "Wpływy.", { food: 10 }, "Opowiedzą o nas w Ironforge.", [res({ influence: 12 })]]]),
  event("dwarf_help", null, 7, "Krasnoludy z beczką", "Patrol z Ironforge przyniósł beczkę i pytanie, czy coś im naprawimy.", [
    ["Naprawić", "Dobra za stopy.", { goods: 8 }, "Działa lepiej niż nowe, co ich niepokoi.", [res({ alloys: 8, influence: 6 })]],
    ["Wymienić beczkę na drewno", "Praktycznie.", null, "Beczka poszła na opał, zawartość na morale.", [res({ wood: 20, unity: 4 })]]]),
  event("spark_storm", null, 7, "Burza iskrowa", "Maszty w obozie zbierają pioruny jeden po drugim.", [
    ["Podłączyć baterie", "Kryształ z nieba.", null, "Wszystko naładowane, włosy stoją do dziś.", [res({ sparkcrystal: 6 })], .6, 0, "Baterie pękły razem z dachem.", [res({ wood: -15 })]],
    ["Uziemić i przeczekać", "Bez strat.", { ore: 5 }, "Nuda. Bezpieczna nuda.", [res({ mana: 10 })]]]),
  event("patent_feud", null, 8, "Spór o patent", "Dwoje wynalazców twierdzi, że wymyśliło tę samą dźwignię.", [
    ["Nazwać dźwignię obojgiem nazwisk", "Zgoda.", null, "Nazwa jest dłuższa niż dźwignia.", [res({ unity: 10 })]],
    ["Konkurs na lepszą", "Nauka.", { cogparts: 2 }, "Powstały dwie lepsze i jedna zupełnie inna.", [res({ research_engineering: 30, goods: 6 })]]]),
  event("rich_wreck", null, 5, "Rozbity transport", "Pod śniegiem leży maszyna sprzed ewakuacji, prawie cała.", [
    ["Rozebrać na części", "Dużo części od ręki.", null, "Zostały po niej tylko koleiny.", [res({ cogparts: 10 })]],
    ["Uruchomić", "Może jeszcze jeździ.", { sparkcrystal: 2 }, "Jeździ i wozi towar do sąsiadów.", [lasting("Stary transportowiec", { gold: 5 }, 12), vein({ cogparts: 1 })], .55, 0, "Ruszyła w przepaść. Dumnie.", [res({ cogparts: 2 })]]], true),
];

const invention = (id: string, name: string, description: string, cost: Record<string, number>, months: number, chance: number, list: [string, number][], requires?: string) =>
  ({ id, name, description, cost, months, chance, ...(requires ? { requires } : {}), bonuses: bonuses(list) });

export const gnome = {
  id: "gnome", name: "Gnomy", adjective: "gnomi", color: "#c75a8a",
  tagline: "Wszystko da się naprawić, a najpierw zepsuć",
  description: "Gnomy straciły Gnomeregan i obozują u jego bram. Budują wynalazki, które zostają na zawsze, o ile nie wybuchną, mają świetnych strzelców, machiny i czołgi parowe, ale są mali, słabi w zwarciu i jest ich niewielu. Kiedyś wrócą do domu.",
  highlights: [
    "Warsztat wynalazców: trwałe premie, z ryzykiem wybuchu",
    "Powrót do Gnomeregan: oczyść ruiny, wprowadź armię i odbuduj stolicę",
    "Strzelcy, moździerze, czołgi parowe i kroczące pancerze",
    "Słabi w zwarciu, niewielu żołnierzy, drogi sprzęt",
  ],
  occupations: [],
  traits: [
    { id: "inventors", name: "Wynalazcy", description: "Nic nie jest skończone, póki da się coś dokręcić.", bonuses: bonuses([["research:engineering", .2], ["research:magic", .1]]) },
    { id: "tidy_works", name: "Sprawne warsztaty", description: "Każdy trybik ma swoje miejsce.", bonuses: bonuses([["yield:goods", .15], ["construction", .1]]) },
    { id: "small_homes", name: "Małe domy", description: "W jednym pokoju mieszka ich więcej, niż wypada.", bonuses: bonuses([["housing", .15]]) },
    { id: "small_folk", name: "Mali wzrostem", description: "Dzielni, ale krótkie ręce to krótkie ręce.", bonuses: bonuses([["militaryCapacity", -3], ["march", -.08]]) },
    { id: "exiles", name: "Wygnańcy", description: "Po ewakuacji zostało ich mniej.", bonuses: bonuses([["growth", -.12], ["yield:manpower", -.15]]) },
    { id: "bad_farmers", name: "Marni rolnicy", description: "Marchew nie czyta instrukcji.", bonuses: bonuses([["yield:food", -.1], ["yield:unity", -.05]]) },
  ],
  terrain: { favoured: ["snow", "hills", "mountains"], bonus: .12, poor: ["marsh", "jungle", "desert", "plague", "tainted"], penalty: .12 },
  start: { cogparts: 12, sparkcrystal: 6 },
  outpostNames: ["Biwak", "Obóz", "Osada", "Kolonia", "Miasteczko techniczne", "Miasto maszyn"],
  offices: { marshal: "Komendant obrony", steward: "Główny konstruktor", scholar: "Arcykalkulator" },
  leaders: {
    scouts: ["Pim Mały", "Tola Śrubka", "Bzik Lampka", "Kika Sprężyna", "Fik Nakrętka", "Lulu Zębatka", "Hipek Drut", "Mimi Zawór", "Gucio Tłok", "Zuzu Bezpiecznik", "Rysio Klamra", "Dzidka Soczewka"],
    candidates: leaders.filter((l) => l[5] < 3).map(leader), epic: leaders.filter((l) => l[5] === 3).map(leader),
  },
  buildings: buildings.map(building),
  companies: companies.map(company),
  pointsOfInterest: [],
  research: { hidden: [], variants: renamed, technologies: tech, buildings: { gn_calc_room: { engineering: 2 }, gn_archive: { engineering: 1 } } },
  workshop: {
    inventions: [
      invention("heater", "Piec obozowy Mk III", "Ciepło w każdym namiocie.", { gold: 40, cogparts: 4 }, 6, .8, [["growth", .15], ["housing", .05]]),
      invention("loom", "Samotkacz", "Tka, ceruje, czasem atakuje.", { gold: 60, wood: 30, cogparts: 5 }, 8, .75, [["yield:goods", .15]]),
      invention("drill", "Świder głębinowy", "Do rudy, której nikt nie widział.", { gold: 80, cogparts: 8, sparkcrystal: 2 }, 10, .65, [["yield:ore", .25], ["yield:stone", .15]]),
      invention("repeater", "Mechanizm powtarzalny", "Szybsze szkolenie strzelców i weterani z instrukcją.", { gold: 100, alloys: 10, cogparts: 8 }, 12, .65, [["training", .2], ["experience", .1]], "loom"),
      invention("radio", "Skrzynka głosowa", "Rozkazy z jednego końca świata na drugi.", { gold: 120, cogparts: 10, sparkcrystal: 6 }, 12, .6, [["march", .15], ["armyCapacity", 1]], "heater"),
      invention("reactor", "Rdzeń iskrowy", "Tym razem z osłoną.", { gold: 200, alloys: 20, sparkcrystal: 12 }, 18, .45, [["research:engineering", .15], ["yield:mana", .2], ["yield:alloys", .15]], "drill"),
    ],
    reclaim: { city: "s_gnomeregan", power: 1500, cost: { gold: 500, stone: 300, cogparts: 20 }, level: 4, pop: 400 },
    events: { chance: .22, quietMonths: 4, low: 1, high: 3, list: events },
  },
};
