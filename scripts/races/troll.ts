import {
  bonuses, branchCards, breakthrough, building, company, endless, event, lasting, leader, loaFavor, opens, people, res, unit, variants, vein,
  type BuildingSheet, type CompanySheet, type LeaderSheet,
} from "./lib";

/** Trolls of Sen'jin: a small people of the coast and the jungle that lives by its bargains with the loa. */

const WET = ["plains", "farmland", "savanna", "forest", "jungle", "marsh"];
const ROCK = ["hills", "mountains", "barren", "blasted", "volcanic", "desert", "redridge"];
const TREES = ["forest", "jungle", "savanna", "marsh", "hills"];
const one = { upkeep: .5 };
const works = (id: string, like: string, name: string, text: string, cost: Record<string, number>, work: string, resource: string, art: string): BuildingSheet =>
  ({ id, like, name, text, cost, days: 28, jobs: 4, work, ...one, more: { resource }, art });
const annex = (id: string, like: string | undefined, name: string, text: string, cost: Record<string, number>, work: string, district: string, inputs: Record<string, number>, outputs: Record<string, number>, art: string): BuildingSheet =>
  ({ id, ...(like ? { like } : {}), name, text, cost, days: 22, jobs: 3, work, ...one, more: { requiresDistrict: district, recipe: { inputs, outputs } }, art });

export const buildings: BuildingSheet[] = [
  works("tr_fishing_stilts", "farmstead", "Chaty rybackie na palach", "Łowi się z własnego łóżka. Łóżko czasem odpływa.", { gold: 18, wood: 10 }, "farmer", "food", "troll fishing huts on stilts over turquoise water"),
  works("tr_jungle_cutters", "sawmill", "Wyrąb w dżungli", "Drzewo odrasta, zanim skończy się je ciąć.", { gold: 20, stone: 4 }, "forester", "wood", "jungle logging camp with machetes and vines"),
  works("tr_stone_pit", "quarry_works", "Kamienne wyrobisko", "Kamień z ruin przodków. Przodkowie mają zastrzeżenia.", { gold: 18, wood: 8 }, "miner", "stone", "quarry among overgrown troll ruins"),
  works("tr_shallow_mine", "mine_works", "Płytka kopalnia", "Kopie się do pierwszego pająka.", { gold: 26, wood: 10 }, "miner", "ore", "shallow jungle mine with bamboo supports"),
  works("tr_mud_forge", "forge", "Gliniana kuźnia", "Piec z gliny, miech z płaszczki.", { gold: 38, stone: 12 }, "smith", "alloys", "clay furnace forge under palm roof"),
  works("tr_barter_dock", "market", "Targ na pomoście", "Cena zależy od pływów i od tego, kto patrzy.", { gold: 22, wood: 12 }, "merchant", "gold", "market on a wooden pier with masks and shells"),
  works("tr_mask_carver", "workshop", "Warsztat masek", "Każda maska ma humor. Większość zły.", { gold: 32, wood: 12 }, "artisan", "goods", "mask carving workshop with bright painted masks"),
  works("tr_bone_readers", "library", "Chata wróżbitów z kości", "Nauka polega na rzucaniu kośćmi, aż wyjdzie to samo dwa razy.", { gold: 36, wood: 14 }, "scholar", "research", "hut of bone casting seers with smoke"),
  works("tr_loa_shrine", "chapel", "Kapliczka loa", "Zostawia się owoc. Rano nie ma owocu ani wymówek.", { gold: 26, wood: 16 }, "priest", "unity", "small jungle shrine to spirit animals with candles"),
  works("tr_hunter_hut", "barracks", "Chata łowców", "Szkoli kompanie. Zaliczeniem jest powrót z dżungli.", { gold: 28, wood: 14 }, "soldier", "manpower", "troll hunters longhouse with spears and trophies"),
  works("tr_voodoo_tower", "mage_tower", "Wieża voodoo", "Na szczycie kocioł, pod nim ktoś, kto narzeka na schody.", { gold: 44, stone: 18 }, "scholar", "mana", "tall bamboo voodoo tower with green cauldron fire"),
  works("tr_envoy_hut", "embassy", "Chata gości", "Gość śpi w najlepszym hamaku. Nie pyta, co jest w zupie.", { gold: 45, wood: 8 }, "administrator", "influence", "welcoming stilt house with hammocks and lanterns"),
  { id: "tr_raft_builders", like: "builders_yard", name: "Cieśle tratw", text: "Wysyła budowniczych. Wszystko, co zbudują, umie pływać.", cost: { gold: 36, wood: 22 }, days: 36, more: { trains: "builder" }, art: "trolls lashing bamboo rafts and stilt frames" },
  { id: "tr_pathfinders", like: "scout_lodge", name: "Chata tropicieli", text: "Uczą chodzić po liściach bez szelestu.", cost: { gold: 28, wood: 12 }, days: 28, more: { trains: "scout" }, art: "scouts lodge with blowguns and jungle maps" },

  { id: "tr_district_village", like: "district_housing", name: "Wioska na palach", text: "Domy wysoko, kłopoty nisko.", cost: { gold: 30, wood: 34 }, days: 22, upkeep: 1, more: { housing: 34, district: { buildingSlots: 3, maxSectors: 6 } }, art: "village of troll huts on stilts connected by rope bridges" },
  { id: "tr_district_gardens", like: "district_farm", name: "Ogrody w dżungli", text: "Bataty, banany i rzeczy, których lepiej nie nazywać.", cost: { gold: 32, wood: 18 }, days: 22, jobs: 6, work: "farmer", upkeep: 1, more: { district: { terrains: WET, output: { food: 12 }, buildingSlots: 3, maxSectors: 6, accepts: ["tr_smokehouse", "tr_brew_pots", "tr_raptor_pens", "tr_kite_mill", "tr_bee_trees", "saldean_storehouse", "workers_housing"] } }, art: "jungle clearing gardens and fish ponds" },
  { id: "tr_district_diggings", like: "district_mining", name: "Wyrobiska i wyręby", text: "Drewno, kamień i ruda spod korzeni.", cost: { gold: 38, wood: 18, stone: 4 }, days: 26, jobs: 6, work: "miner", upkeep: 1, more: { district: { terrains: [...new Set([...TREES, ...ROCK])], output: { wood: 7, ore: 4, stone: 5 }, outputTerrains: { wood: TREES, ore: ROCK, stone: ROCK }, occupationByTerrain: { forest: "forester", jungle: "forester", savanna: "forester", marsh: "forester" }, buildingSlots: 3, maxSectors: 7, accepts: ["tr_jungle_cutters", "tr_stone_pit", "tr_shallow_mine", "tr_mud_forge", "tr_pathfinders", "tr_bone_yard", "tr_ember_pits", "tr_sap_tappers", "tr_idol_carvers", "tr_clay_pots", "workers_housing", "jangolode_assay_office", "stormwind_foundry", "eastvale_joinery"] } }, art: "terraced diggings and timber yard among roots" },
  { id: "tr_district_council", like: "district_administration", name: "Ogień starszyzny", text: "Naradza się przy ogniu, kłóci przy kotle.", cost: { gold: 36, wood: 18, stone: 10 }, days: 26, jobs: 5, work: "administrator", upkeep: 1, more: { district: { output: { influence: 3, unity: 3 }, buildingSlots: 3, maxSectors: 4, accepts: ["tr_chief_hall", "tr_story_drums", "tr_envoy_hut", "tr_bone_readers", "tr_loa_shrine"] } }, art: "council ground with great fire and carved masks" },
  { id: "tr_district_warcamp", like: "district_military", name: "Obóz łowców głów", text: "Rzuca się toporami do celu. Cel czasem ucieka.", cost: { gold: 48, wood: 26, stone: 10 }, days: 30, jobs: 6, work: "soldier", upkeep: 2, more: { district: { output: { manpower: 6 }, buildingSlots: 3, maxSectors: 4, accepts: ["tr_throwing_ring", "tr_mud_forge", "tr_hunter_hut", "tr_pathfinders", "tr_raptor_pens", "tr_tusk_armory"] } }, art: "war camp with axe targets and raptor pens" },
  { id: "tr_district_spirits", like: "district_magic", name: "Polana duchów", text: "Tu granica między światami jest cienka i lekko lepka.", cost: { gold: 56, wood: 18, stone: 20 }, days: 36, jobs: 6, work: "priest", upkeep: 2, more: { district: { output: { mana: 7 }, buildingSlots: 2, maxSectors: 4, accepts: ["tr_mojo_cauldron", "tr_spirit_circle", "tr_voodoo_tower", "tr_bone_readers", "tr_loa_shrine"] } }, art: "misty spirit glade with glowing totems" },

  annex("tr_kite_mill", "windmill", "Latawce mielące", "Latawiec ciągnie żarna. Czasem też dziecko.", { gold: 22, wood: 12 }, "artisan", "tr_district_gardens", { food: 3 }, { goods: 4 }, "big paper kites turning millstones"),
  annex("tr_bee_trees", "apiary", "Barcie w pniach", "Pszczoły z dżungli mają charakter. Zły.", { gold: 20, wood: 8 }, "farmer", "tr_district_gardens", {}, { goods: 1, food: 3 }, "hollow trunks with wild bees"),
  annex("tr_ember_pits", "charcoal_kiln", "Doły żarowe", "Węgiel z tego, co spadło po burzy.", { gold: 18, wood: 8 }, "forester", "tr_district_diggings", { wood: 3 }, { gold: 4, ore: 1 }, "smoking charcoal pits"),
  annex("tr_sap_tappers", "resin_works", "Upuszczacze żywicy", "Żywica klei łodzie, maski i palce.", { gold: 18, wood: 8 }, "artisan", "tr_district_diggings", { wood: 1 }, { goods: 2 }, "trolls tapping rubber sap"),
  annex("tr_idol_carvers", "stonecutters", "Rzeźbiarze idoli", "Z każdego głazu wychodzi ktoś z kłami.", { gold: 20, wood: 8 }, "miner", "tr_district_diggings", {}, { stone: 5 }, "carving huge stone idols"),
  annex("tr_clay_pots", "lime_kiln", "Garnki z mułu", "Na zupę, mojo i pociski.", { gold: 22, stone: 10 }, "artisan", "tr_district_diggings", { stone: 3 }, { goods: 3 }, "painted clay pots drying"),
  annex("tr_tusk_armory", "armory", "Zbrojownia z kłów", "Kość na kość, trochę rudy na wierzch.", { gold: 30, wood: 12, stone: 8 }, "smith", "tr_district_warcamp", { ore: 2, wood: 1 }, { alloys: 2.5 }, "armoury of bone and tusk weapons"),

  annex("tr_chief_hall", "town_hall", "Dom wodza", "Wódz słucha każdego, kto przyniesie rybę.", { gold: 26, wood: 12, stone: 8 }, "administrator", "tr_district_council", {}, { influence: 3 }, "chieftain's great hut with feathered banners"),
  annex("tr_story_drums", "civic_archive", "Bębny pamięci", "Kronika, którą słychać w sąsiedniej wiosce.", { gold: 28, wood: 14 }, "scholar", "tr_district_council", {}, { unity: 5 }, "ring of tall painted drums"),
  annex("tr_smokehouse", "grain_barn", "Wędzarnia", "Ryba, dym i cierpliwość.", { gold: 16, wood: 9 }, "farmer", "tr_district_gardens", {}, { food: 5 }, "fish smoking racks"),
  annex("tr_brew_pots", "market_gardens", "Kotły z kawą z dżungli", "Po jednym kubku pracuje się za dwóch. Po trzech za pięciu, krótko.", { gold: 20, wood: 8 }, "artisan", "tr_district_gardens", { food: 2 }, { goods: 4 }, "steaming brew pots and beans"),
  annex("tr_raptor_pens", undefined, "Zagroda raptorów", "Karmić z daleka, liczyć palce po.", { gold: 36, wood: 20 }, "farmer", "tr_district_gardens", { food: 3 }, { manpower: 4, goods: 1 }, "raptor pens with bamboo fences"),
  annex("tr_bone_yard", undefined, "Skład kości", "Nic się nie marnuje, zwłaszcza to, co kiedyś chodziło.", { gold: 22, wood: 10 }, "artisan", "tr_district_diggings", { wood: 1 }, { spiritbone: .8, gold: 2 }, "bone carving yard with huge ribs"),
  annex("tr_throwing_ring", "drill_yard", "Krąg rzutów", "Kto nie trafi, ten przynosi topory.", { gold: 22, wood: 10 }, "soldier", "tr_district_warcamp", { food: 2 }, { manpower: 5 }, "axe throwing ring"),
  annex("tr_mojo_cauldron", "arcane_well", "Kocioł mojo", "Bulgocze nawet bez ognia.", { gold: 30, stone: 14 }, "priest", "tr_district_spirits", { mojo_root: 1 }, { mana: 6 }, "giant bubbling mojo cauldron"),
  annex("tr_spirit_circle", "scriptorium", "Krąg duchów", "Duchy dyktują. Skrybowie udają, że nadążają.", { gold: 28, wood: 10, stone: 6 }, "scholar", "tr_district_spirits", { mana: 1, spiritbone: 1 }, { research_magic: 5 }, "circle of seated seers and floating spirits"),
];

export const companies: CompanySheet[] = [
  { id: "tr_tribesmen", name: "Wioskowi włócznicy", role: "infantry", men: 22, hall: 1, days: 12, cost: { gold: 16 }, command: 1, strong: "Tani, zwinni i szybko się zrastają.", weak: "Prawie bez pancerza.", combat: { melee: .95, defense: .8, morale: 54, speed: .68, charge: .3, heal: .006 }, art: "troll villagers with bone spears" },
  { id: "tr_headhunters", name: "Łowcy głów", role: "ranged", men: 16, hall: 1, days: 20, cost: { gold: 30, wood: 8 }, command: 1, strong: "Topory do rzucania przebijają pancerz.", weak: "Krótki zasięg.", combat: { ranged: 1.45, range: 26, armorPierce: .35, melee: 1.1, defense: .9, speed: .66, morale: 68 }, style: "bow", art: "trolls throwing axes" },
  { id: "tr_blowpipes", name: "Dmuchawki z trzciny", role: "ranged", men: 15, hall: 1, days: 19, cost: { gold: 28, wood: 10 }, command: 2, strong: "Zatrute strzałki łamią ducha.", weak: "Słabe przeciw zbroi, kruche w zwarciu.", combat: { ranged: 1.15, range: 32, shock: 1.3, melee: .55, defense: .6, speed: .66, morale: 56 }, style: "bow", art: "trolls with long blowpipes in ferns" },
  { id: "tr_spearwall", name: "Włócznie przypływu", role: "infantry", men: 16, hall: 1, days: 22, cost: { gold: 28, wood: 12 }, command: 2, strong: "Zatrzymują szarże jak falochron.", weak: "Wolni i odsłonięci na strzały.", combat: { melee: 1.4, defense: 1.25, speed: .5, charge: .15, brace: .6, morale: 70, meleeVs: { cavalry: 1.55 } }, style: "pike", art: "trolls with long barbed spears" },
  { id: "tr_berserkers", name: "Berserkerzy z Sen'jin", role: "infantry", men: 14, hall: 2, days: 26, cost: { gold: 42, mojo_root: 1 }, command: 2, strong: "Im dłużej walczą, tym mniej im zależy. Rany zamykają się same.", weak: "Obrona jak u kogoś, komu nie zależy.", combat: { melee: 2.3, defense: .9, speed: .82, charge: .8, morale: 90, heal: .012 }, art: "painted troll berserkers with twin axes" },
  { id: "tr_shadowstalkers", name: "Tropiciele cienia", role: "infantry", men: 10, hall: 2, days: 30, cost: { gold: 48, mana: 6 }, command: 2, strong: "Wychodzą tam, gdzie nikt ich nie czeka: łucznicy i magowie padają pierwsi.", weak: "Mało ich i nie utrzymają linii.", combat: { melee: 2.1, defense: 1.05, speed: .95, charge: .9, morale: 74, meleeVs: { ranged: 1.6, support: 1.5 } }, art: "masked trolls leaping from shadow" },
  { id: "tr_witchdoctors", name: "Szamani mojo", role: "support", men: 9, hall: 1, days: 25, cost: { gold: 38, mojo_root: 2 }, command: 2, strong: "Leczą i gaszą cudze czary.", weak: "Walka wręcz to nie ich dziedzina.", combat: { heal: .09, wardAura: .1, melee: .55, defense: .75, speed: .56, morale: 70 }, art: "witch doctors with masks and gourds" },
  { id: "tr_hexers", name: "Rzucający uroki", role: "ranged", men: 9, hall: 2, days: 30, cost: { gold: 44, mana: 10, spiritbone: 1 }, command: 2, strong: "Uroki paraliżują całe szyki.", weak: "Kto do nich dobiegnie, wygrywa.", combat: { ranged: 1.45, range: 34, magic: true, shock: 1.5, splash: .15, melee: .5, defense: .65, speed: .52, morale: 64 }, style: "shaman", art: "hexers casting purple curses" },
  { id: "tr_raptorriders", name: "Jeźdźcy raptorów", role: "cavalry", men: 11, hall: 2, days: 26, cost: { gold: 46, food: 16 }, command: 2, strong: "Najszybsza jazda Hordy.", weak: "Lekka: włócznie ją rozbijają.", combat: { melee: 1.9, charge: 1.1, defense: 1.05, speed: 1.35, morale: 72 }, art: "troll riders on raptors" },
  { id: "tr_wardrums", name: "Bębniarze voodoo", role: "support", men: 8, hall: 2, days: 28, cost: { gold: 44, wood: 12 }, command: 3, strong: "Rytm, od którego rośnie odwaga.", weak: "Nie leczą i łatwo ich uciszyć.", combat: { rally: .32, melee: .8, defense: 1, speed: .6, morale: 84 }, art: "trolls beating huge painted drums" },
  { id: "tr_bonethrowers", name: "Miotacze kości", role: "siege", men: 8, hall: 2, days: 32, cost: { gold: 46, wood: 20, spiritbone: 1 }, command: 3, strong: "Proca z żeber i garnki z żarem.", weak: "Niewielki zasięg jak na machinę.", combat: { ranged: 2.5, range: 46, splash: .45, speed: .5, defense: .9, melee: .8, morale: 66 }, art: "bone catapult crew" },
  { id: "tr_loaguard", name: "Wybrańcy loa", role: "infantry", men: 12, hall: 3, days: 34, cost: { gold: 60, spiritbone: 3, mojo_root: 2 }, command: 3, strong: "Duch stoi za każdym z nich: nie uciekają i zdrowieją w walce.", weak: "Drodzy.", combat: { melee: 2.5, defense: 1.75, speed: .7, charge: .6, morale: 96, heal: .012, magicGuard: .15 }, art: "champions in loa masks with spirit glow" },
  { id: "tr_deathstalkers", name: "Pazury Raptora", role: "cavalry", men: 10, hall: 3, days: 34, cost: { gold: 66, food: 20, alloys: 6 }, command: 3, strong: "Opancerzone raptory wpadają w tyły wroga.", weak: "Jedzą tyle, ile ważą jeźdźcy.", combat: { melee: 2.35, charge: 1.4, defense: 1.6, speed: 1.15, morale: 86, meleeVs: { ranged: 1.3, siege: 1.4 } }, art: "armoured raptor cavalry" },
  { id: "tr_darkspears", name: "Czarne Włócznie", role: "infantry", men: 15, hall: 4, days: 38, cost: { gold: 72, alloys: 8, spiritbone: 4 }, command: 4, strong: "Weterani plemienia: twardzi, zabójczy dla jazdy i cierpliwi.", weak: "Bez czarów i strzał w zanadrzu.", combat: { melee: 2.7, defense: 2.2, speed: .6, charge: .4, brace: .6, morale: 94, heal: .007, meleeVs: { cavalry: 1.4 } }, style: "pike", art: "elite troll guard with obsidian spears" },
];

export const leaders: LeaderSheet[] = [
  ["tr_zuma", "Zuma Cicha Stopa", "scout", "pathfinder", 24, 0, "young female troll scout"], ["tr_ungo", "Ungo Długi Nos", "scout", "relic_hunter", 37, 1, "male troll explorer with trinkets"], ["tr_kijara", "Kijara z Pływów", "scout", "pathfinder", 46, 2, "older female troll with a parrot"],
  ["tr_rakwe", "Rakwe Kieł", "marshal", "drillmaster", 39, 0, "male troll warrior with huge tusks"], ["tr_tazi", "Tazi Bębniarka", "marshal", "recruiter", 33, 1, "female troll war leader with drum"], ["tr_nambu", "Nambu Stary Topór", "marshal", "drillmaster", 58, 2, "grey scarred troll veteran"],
  ["tr_mezra", "Mezra od Sieci", "steward", "quartermaster", 41, 0, "female troll with fishing nets"], ["tr_bwemba", "Bwemba Kotlarz", "steward", "forgemaster", 50, 1, "stout troll smith"], ["tr_senji", "Senji Muszla", "steward", "treasurer", 45, 2, "troll trader covered in shells"],
  ["tr_jinwa", "Jinwa Kościana", "scholar", "arcanist", 52, 0, "female troll seer casting bones"], ["tr_hexi", "Hexi Mojo", "scholar", "earthspeaker", 44, 1, "male witch doctor with gourds"], ["tr_zazu", "Zazu Dymny", "scholar", "machinist", 40, 2, "troll tinkerer in smoke"],
  ["tr_ayala", "Ayala Czerwona Maska", "marshal", "warbringer", 42, 3, "legendary female troll chief in red mask"], ["tr_kuwo", "Kuwo Niezabity", "marshal", "drillmaster", 60, 3, "ancient troll general covered in healed scars"],
  ["tr_lomi", "Lomi Wędrująca", "scout", "pathfinder", 55, 3, "mysterious troll wanderer with spirit fireflies"], ["tr_obasi", "Obasi Hojny", "steward", "treasurer", 49, 3, "joyful troll steward at a feast"], ["tr_nyaru", "Nyaru Matka Wioski", "steward", "herdsman", 63, 3, "old troll matron with raptor hatchlings"],
  ["tr_omwe", "Omwe Głos Duchów", "scholar", "earthspeaker", 77, 3, "very old troll shaman surrounded by spirits"], ["tr_zibi", "Zibi Trzecie Oko", "scholar", "arcanist", 36, 3, "young troll mystic with painted third eye"],
];

const tech = [
  ...branchCards({ id: "society.loa_pact", name: "Pacts With the Loa", odd: ["yield:unity", .02], even: ["research:magic", .02], cross: ["society.stewardship", "society.culture"],
    cards: ["Leave a Fruit", "Names of the Spirits", "Candles at Low Tide", "The First Bargain", "Masks for Speaking", "What the Loa Like", "Fasting Nights", "Drums Till Dawn", "The Patient Offering", "Shrines Along the Path", "A Promise Kept", "Mediums", "The Loa Remember", "Two-Way Debts", "The Open Door", "Walking With Spirits"] }),
  ...branchCards({ id: "magic.voodoo", name: "Voodoo", odd: ["yield:mana", .02], even: ["yield:mojo_root", .05], cross: ["magic.enchanting", "magic.wards"],
    cards: ["Dolls of Straw", "Pins and Patience", "Gourd Charms", "Bitter Mojo", "Shrunken Keepsakes", "The Hex", "Green Fire", "Curse of Itching", "Bone Rattles", "Smoke That Follows", "The Evil Eye", "Borrowed Breath", "Doll of the Chief", "Fever Dreams", "The Black Cauldron", "Big Bad Voodoo"],
    extra: { 1: [opens("tr_mojo_cauldron")], 5: [unit("tr_witchdoctors", "Szamani mojo")], 7: [unit("tr_hexers", "Rzucający uroki")], 9: [unit("tr_wardrums", "Bębniarze voodoo")] } }),
  ...branchCards({ id: "society.jungle_hunt", name: "The Jungle Hunt", odd: ["march", .015], even: ["experience", .025], cross: ["society.frontier", "society.supply_offices"],
    cards: ["Read the Mud", "Quiet Feet", "Blowpipe Practice", "Pit Traps", "Hunting Pairs", "Raise a Raptor", "Night Eyes", "Ambush at the Ford", "Paint of the Leaves", "Raptor Saddles", "Vanishing Trails", "Calls of Birds", "The Long Stalk", "Nets Above", "The Jungle Fights Too", "Hunter of Hunters"],
    extra: { 3: [unit("tr_blowpipes", "Dmuchawki z trzciny")], 5: [opens("tr_raptor_pens")], 6: [unit("tr_raptorriders", "Jeźdźcy raptorów")], 11: [unit("tr_deathstalkers", "Pazury Raptora")] } }),
  ...branchCards({ id: "engineering.bonework", name: "Bone and Bamboo", odd: ["construction", .025], even: ["yield:wood", .02], cross: ["engineering.building", "engineering.stores"],
    cards: ["Lashed Bamboo", "Tusk Tools", "Stilts That Hold", "Palm Thatch", "Rope Bridges", "Dugout Canoes", "Obsidian Edges", "Ribs as Rafters", "Bone Slings", "Terraces on Mud", "Watch Platforms", "Counterweight Nets", "Raised Granaries", "Glue From Fish", "Temple Stones Reused", "Cities in the Canopy"],
    extra: { 3: [opens("tr_bone_yard")], 9: [unit("tr_bonethrowers", "Miotacze kości")] } }),
  ...branchCards({ id: "society.regeneration", name: "Blood That Mends", odd: ["recovery", .03], even: ["growth", .02], cross: ["magic.alchemy", "society.veterinary"],
    cards: ["Sleep It Off", "Chew the Root", "Poultices", "Scars as Maps", "Hot Springs", "Healer Aunties", "Marrow Broth", "Fingers Grow Back", "Salt and Smoke", "The Deep Rest", "Mojo Transfusion", "Feed the Wounded First", "Unbroken Bones", "Second Wind", "Hard to Kill", "Death Can Wait"] }),
  breakthrough("magic.troll_breakthrough.01", "Dolls That Answer", "Voodoo", "enchanting", 4, ["magic.voodoo.05", "society.loa_pact.05"], [["research:magic", .1], ["yield:mana", .1]]),
  breakthrough("society.troll_breakthrough.01", "Riders of the Green", "The Jungle Hunt", "veterinary", 5, ["society.jungle_hunt.07", "engineering.bonework.07"], [["march", .1], ["training", .1]]),
  breakthrough("society.troll_breakthrough.02", "Blood of the Tribe", "Blood That Mends", "culture", 6, ["society.regeneration.09", "society.loa_pact.09"], [["recovery", .2], ["growth", .1]]),
  breakthrough("engineering.troll_breakthrough.01", "The Stilt City", "Bone and Bamboo", "building", 7, ["engineering.bonework.11", "society.regeneration.11"], [["housing", .15], ["construction", .12]]),
  breakthrough("magic.troll_breakthrough.02", "The Great Rite", "Voodoo", "anomalies", 8, ["magic.voodoo.13", "society.loa_pact.13"], [["yield:mana", .15], ["yield:unity", .15], ["experience", .15]]),
  endless("society.troll_endless.01", "One More Offering", "culture", ["yield:unity", .03]),
  endless("magic.troll_endless.01", "Stronger Mojo", "enchanting", ["yield:mana", .03]),
  endless("society.troll_endless.02", "Harder to Kill", "veterinary", ["recovery", .04]),
];

const renamed = {
  ...variants("magic.arcana", "Spirit Sight", ["Smoke Reading", "Bones on a Mat", "Rain Callers", "The Humming Gourd", "Breath in a Jar", "Footsteps of Spirits", "Stars Over the Tide", "Two Worlds", "Spirits at Arm's Length", "Moon Counting", "Roads of Mist", "Fog That Obeys", "Songs of Eclipse", "The Highest Stilt", "Writing of the Loa", "Spirits as Neighbours"]),
  ...variants("engineering.farming", "Jungle Harvest", ["Follow the Fruit", "Root Digging", "Planting Sticks", "Resting Clearings", "Baskets on Heads", "Wild Rice", "Mud Ditches", "Seed Songs", "Gardens in Shade", "Terraces in the Roots", "Honey Hunters", "Drying Racks", "Fish Ponds", "Sweet Potatoes", "The Feeding Jungle", "Nobody Goes Hungry"]),
  ...variants("engineering.siege", "Breaking Walls", ["Throw a Rock", "Bigger Rock", "Bone Slings", "Fire Pots", "Rope Ladders", "Wasp Nests", "Aim by Tusk", "Throwing Uphill", "The Sling Line", "Raptor Sledges", "Shoulder the Gate", "Vines on Walls", "Rolling Logs", "The Long Lob", "Walls Come Down", "The Jungle Eats Forts"]),
  ...variants("magic.battle", "Spirit War", ["Warpaint Sparks", "Spirit Darts", "Hissing Gourds", "Fire From the Mask", "Swarm of Flies", "Skin of Bark", "Lightning in a Jar", "Warding Fetish", "Shadow Bolts", "The Calm Between Drums", "Serpent Wards", "Quaking Mud", "Dark Clouds of Mojo", "Fear on the Wind", "Spirits Take Sides", "Wrath of the Loa"]),
  ...variants("society.military", "Hunters of Sen'jin", ["First Blood of the Boar", "Back to Back", "Tide Spears", "Axes in Flight", "Keep Moving", "War Canoes", "Berserk", "Tusk Guards", "Into the Shadows", "Never Alone", "Chiefs and Hunters", "War Drums", "The Black Spear", "Fall Back, Strike Again", "The Patient Fang", "The Whole Tribe Rises"],
    { 1: [unit("tr_tribesmen", "Wioskowi włócznicy")], 2: [unit("tr_headhunters", "Łowcy głów")], 3: [unit("tr_spearwall", "Włócznie przypływu")], 7: [unit("tr_berserkers", "Berserkerzy z Sen'jin")], 8: [unit("tr_shadowstalkers", "Tropiciele cienia")], 9: [unit("tr_loaguard", "Wybrańcy loa")], 13: [unit("tr_darkspears", "Czarne Włócznie")] }),
};

const events = [
  event("loa_dream", "high", 7, "Sen od loa", "Wszyscy w wiosce śnili tego samego węża. Wąż czegoś chce i był bardzo konkretny.", [
    ["Dać, o co prosi", "Żywność za łaskę.", { food: 20 }, "Wąż śnił się jeszcze raz i powiedział, że może być.", [loaFavor(15), res({ unity: 10 })]],
    ["Udać, że nikt nie spał", "Oszczędnie i ryzykownie.", null, "Wąż najwyraźniej też ma dużo na głowie.", [res({ food: 5 })], .5, 0, "Wąż zapamiętał. Sieci wróciły puste.", [loaFavor(-15), res({ food: -15 })]]]),
  event("raptor_eggs", null, 8, "Gniazdo raptorów", "Dzieci przyniosły do wioski trzy jaja. Matka jaj szuka ich właśnie w sąsiednich krzakach.", [
    ["Oswoić młode", "Siła na przyszłość.", { food: 15 }, "Wykluły się i uznały kucharza za mamę.", [res({ manpower: 10 }), lasting("Młode raptory", { manpower: 2 }, 12)]],
    ["Odnieść jaja", "Duchy lubią grzeczność.", null, "Matka przyjęła jaja i jeden sandał.", [loaFavor(8)]]]),
  event("red_tide", "low", 9, "Czerwony przypływ", "Morze zrobiło się czerwone, a ryby leżą na plaży i wyglądają na obrażone.", [
    ["Odprawić rytuał przy brzegu", "Mojo za czystą wodę.", { mojo_root: 3 }, "Po trzech dniach morze wróciło do zwykłego koloru.", [loaFavor(12)]],
    ["Przeczekać", "Spiżarnia schudnie.", null, "Przeszło samo, jak większość rzeczy, które śmierdzą.", [res({ food: -20 })]]]),
  event("bone_find", null, 8, "Wielkie kości w błocie", "Po ulewie wyszedł z ziemi szkielet dłuższy niż pomost.", [
    ["Wykopać wszystko", "Kość duchów.", null, "Starczy na maski na trzy pokolenia.", [res({ spiritbone: 6 }), loaFavor(-5)]],
    ["Postawić przy nim kapliczkę", "Łaska i jedność.", { wood: 14 }, "Nocą słychać, że ktoś dziękuje.", [loaFavor(10), res({ unity: 12 })]]]),
  event("mojo_bloom", "high", 7, "Mojo kwitnie", "Korzenie mojo zakwitły poza porą. Szamani są zachwyceni i trochę kolorowi.", [
    ["Zebrać, póki świeże", "Zapas na długo.", null, "Kosze pełne, szamani niebiescy.", [res({ mojo_root: 8 })]],
    ["Zostawić łące nasiona", "Złoże na stałe.", null, "Za rok korzenie rosły nawet w hamakach.", [vein({ mojo_root: 1 })], .6, 0, "Wiatr zabrał nasiona do sąsiadów.", [loaFavor(2)]]]),
  event("fever", "low", 9, "Gorączka z bagien", "Pół wioski leży w hamakach i śpiewa przez sen.", [
    ["Leczyć mojo", "Kosztuje korzeń.", { mojo_root: 4 }, "Wszyscy wstali i nikt nie pamięta piosenki.", [res({ unity: 8 }), loaFavor(5)]],
    ["Niech organizm walczy", "Trolle zwykle wygrywają.", null, "Wygrały prawie wszystkie organizmy.", [people(.03)]]]),
  event("orc_traders", null, 7, "Orkowie przy pomoście", "Orkowie chcą ryb i dają za nie żelazo oraz bardzo głośne uściski.", [
    ["Handlować", "Stopy za żywność.", { food: 25 }, "Żebra się zrosną, żelazo zostanie.", [res({ alloys: 8, influence: 6 })]],
    ["Zaprosić na ucztę", "Przyjaźń.", { food: 12 }, "Po uczcie orkowie śpiewali po trollowemu, fałszywie.", [res({ unity: 14, manpower: 6 })]]]),
];

export const troll = {
  id: "troll", name: "Trolle", adjective: "trollowy", color: "#2f8f86",
  tagline: "Loa dają, loa biorą, a rany i tak się zrastają",
  description: "Trolle z Sen'jin to mały lud wybrzeża i dżungli. Układają się z loa: patron daje dar tym mocniejszy, im więcej ma łaski, a za łaskę można przekląć wrogą armię. Szybkie, zwinne i trudne do zabicia, ale słabo opancerzone i niechętne kopaniu.",
  highlights: [
    "Patron loa: jeden dar naraz, jego siła zależy od łaski, która co miesiąc opada",
    "Voodoo: za łaskę klątwa dziesiątkuje wrogą armię bez bitwy",
    "Regeneracja i zasadzki: szybkie wojsko, które prędko wraca do pełni sił",
    "Słabo opancerzone, mało wpływów, liche kopalnie",
  ],
  occupations: [],
  traits: [
    { id: "regeneration", name: "Regeneracja", description: "Palec odrasta. Duma wolniej.", bonuses: bonuses([["recovery", .35], ["growth", .08]]) },
    { id: "ambushers", name: "Mistrzowie zasadzek", description: "Dżungla ma oczy i kilka z nich ma kły.", bonuses: bonuses([["march", .12], ["experience", .1]]) },
    { id: "voodoo_folk", name: "Lud voodoo", description: "Każda ciotka zna choć jeden urok.", bonuses: bonuses([["yield:mana", .12], ["research:magic", .1]]) },
    { id: "fishers", name: "Rybacy", description: "Morze karmi, jeśli je grzecznie poprosić.", bonuses: bonuses([["yield:food", .12]]) },
    { id: "loose_tribe", name: "Luźne plemię", description: "Wodza słucha się, kiedy ma rację.", bonuses: bonuses([["yield:influence", -.15], ["militaryCapacity", -2]]) },
    { id: "light_roofs", name: "Lekkie budowle", description: "Wszystko z bambusa, łącznie z planami.", bonuses: bonuses([["construction", .05], ["housing", -.1]]) },
    { id: "no_diggers", name: "Niechętni kopaniu", description: "Pod ziemią są rzeczy, które lepiej zostawić.", bonuses: bonuses([["yield:ore", -.18], ["yield:stone", -.08], ["research:engineering", -.1]]) },
  ],
  terrain: { favoured: ["jungle", "marsh", "forest", "savanna"], bonus: .12, poor: ["mountains", "snow", "blasted", "plague", "peaks"], penalty: .12 },
  start: { mojo_root: 10, spiritbone: 6 },
  outpostNames: ["Obóz", "Przystań", "Wioska", "Duża wioska", "Wioska na palach", "Wielka wioska plemienia"],
  offices: { marshal: "Wódz łowów", steward: "Strażnik kotła", scholar: "Głos duchów" },
  leaders: {
    scouts: ["Zuma Szybka", "Rakwe Mokry", "Tazi Sowa", "Nambu Bosy", "Senji Liść", "Kijara Czapla", "Mezra Cicha", "Jinwa Żaba", "Zazu Krzywy", "Bwemba Duży", "Hexi Mała", "Ungo Węch"],
    candidates: leaders.filter((l) => l[5] < 3).map(leader), epic: leaders.filter((l) => l[5] === 3).map(leader),
  },
  buildings: buildings.map(building),
  companies: companies.map(company),
  pointsOfInterest: [],
  research: { hidden: [], variants: renamed, technologies: tech, buildings: { tr_spirit_circle: { magic: 2 }, tr_story_drums: { society: 2 } } },
  loa: {
    start: 40, decay: 2,
    bands: [
      { from: 0, name: "Loa milczą", description: "Sieci puste, sny też.", power: .4, bonuses: bonuses([["yield:mana", -.1], ["growth", -.08]]) },
      { from: 25, name: "Słuchają", description: "Jeden ptak usiadł na totemie. To dobry znak.", power: 1, bonuses: [] },
      { from: 60, name: "Sprzyjają", description: "Ryby same wchodzą do sieci.", power: 1.35, bonuses: bonuses([["recovery", .1]]) },
      { from: 85, name: "Tańczą z nami", description: "Duchy siedzą przy ogniu i komentują kuchnię.", power: 1.75, bonuses: bonuses([["recovery", .2], ["experience", .1]]) },
    ],
    loas: [
      { id: "panther", name: "Pantera Cienia", description: "Poluje cicho i uczy tego samego.", bonuses: bonuses([["march", .12], ["experience", .15]]) },
      { id: "turtle", name: "Stary Żółw", description: "Nigdzie się nie spieszy i nie daje się ugryźć.", bonuses: bonuses([["recovery", .25], ["housing", .08]]) },
      { id: "spider", name: "Matka Pajęczyca", description: "Tka uroki i interesy.", bonuses: bonuses([["yield:mana", .15], ["yield:gold", .1]]) },
      { id: "raptor", name: "Raptor Wojny", description: "Głodny zawsze, łaskawy dla głodnych walki.", bonuses: bonuses([["training", .2], ["yield:manpower", .2]]) },
    ],
    offering: { cost: { food: 25, mojo_root: 2 }, favor: 25, wait: 6 },
    change: 30,
    curse: { favor: 35, share: .18 },
    events: { chance: .22, quietMonths: 4, low: 25, high: 60, list: events },
  },
};
