import type { Id, SettlementDef } from "../../../core/data/types";

/**
 * What each land looks like on the engraved map: colours of the ground, the woods, scattered plants
 * and rocks, mountains, and the drawing of every place. Sprite names refer to
 * public/art/atlases/lands/sprites.json (made by tools/atlas/lands/pack.py).
 */
export type Weighted = readonly (readonly [sprite: string, weight: number])[];
export type Massif = "" | "_snow" | "_red" | "_ash";

export interface Climate {
  /** Ground colour. */
  ground: string;
  /** Spots of other earth, moss, sand or ash on it. */
  pigments: readonly string[];
  /** Share of the land under trees, 0 to 1. */
  cover: number;
  trees: Weighted;
  /** Larger single things standing in the open: palms, cacti, bones, crystals... and how often (per 40 × 32 units). */
  scatter?: Weighted;
  scatterRate?: number;
  /** Faint undergrowth and stones on the open ground. */
  floor: Weighted;
  massif: Massif;
  /** How often mountains stand here outside of the mountain ranges drawn in the world data. */
  peaks?: number;
  /** Strips of ploughed land. */
  fields?: boolean;
}

const grove = (tone: string, kinds: string, weights: readonly number[] = []): Weighted => [...kinds].map((k, i) => [`${tone}_${k}`, weights[i] ?? 1]);
const GREEN = grove("green", "123456", [3, 2, 3, 3, 1, 3]);
const DARK = grove("dark", "1246", [2, 3, 2, 2]);
const PINES = [...grove("dark", "2", [5]), ...grove("dark", "46")];
const GOLD = grove("gold", "1345", [2, 2, 2, 2]);
const RED = grove("red", "1346");
const VIOLET = grove("violet", "1345", [2, 2, 2, 1]);
const TEAL = grove("teal", "1256", [2, 3, 1, 2]);
const JUNGLE: Weighted = [...grove("jungle", "134", [2, 3, 2]), ["jungle", 2]];
const BLIGHT = grove("blight", "1346");
const STEPPE = grove("steppe", "146");
const SNOW = grove("snow", "26", [5, 2]);
const MEADOW: Weighted = [["woodland_fringe_1", 2], ["woodland_fringe_2", 2], ["woodland_fringe_4", 2], ["terrain_base_4", 3], ["terrain_ground_3", 2], ["terrain_woodland_4", 1]];
const UNDERWOOD: Weighted = [["woodland_fringe_1", 2], ["woodland_fringe_2", 3], ["woodland_fringe_5", 2], ["terrain_woodland_5", 1], ["terrain_woodland_6", 2], ["terrain_ground_5", 2]];
const STONES: Weighted = [["terrain_ground_2", 3], ["terrain_ground_1", 2], ["terrain_base_3", 1], ["cliff_detail_4", 1], ["cliff_detail_6", 1]];
const DRY: Weighted = [["scrub_and_stubble", 3], ["dry_grass_and_pebbles", 3], ["terrain_ground_1", 2], ["windblown_coastal_scrub", 1]];
const REEDS: Weighted = [["terrain_base_5", 4], ["terrain_ground_4", 4], ["woodland_fringe_5", 1]];

export const CLIMATES: Record<Id, Climate> = {
  plains: { ground: "#c3c184", pigments: ["#a9b06c", "#d2c98d", "#97a663"], cover: .42, trees: GREEN, floor: MEADOW, massif: "" },
  farmland: { ground: "#d0c388", pigments: ["#b9b571", "#ddcf98", "#c4a968"], cover: .3, trees: GREEN, floor: MEADOW, massif: "", fields: true },
  forest: { ground: "#9fa869", pigments: ["#87955a", "#aeb377", "#7b8a55"], cover: .84, trees: GREEN, floor: UNDERWOOD, massif: "" },
  hills: { ground: "#bdb67f", pigments: ["#a5a36b", "#cbbd88", "#9b9b64"], cover: .5, trees: [...GREEN, ["green_2", 4]], floor: [...MEADOW, ...STONES], massif: "", peaks: .16 },
  jungle: { ground: "#93a65e", pigments: ["#7a934f", "#a3b26c", "#6d8748"], cover: .88, trees: JUNGLE, scatter: [["palms", 3], ["jungle", 2]], scatterRate: .4, floor: UNDERWOOD, massif: "" },
  marsh: { ground: "#93996a", pigments: ["#7a8a63", "#8a8a5a", "#6f8570"], cover: .5, trees: [["willows", 5], ["gnarled", 2], ["dark_4", 1], ["dark_1", 1]], scatter: [["terrain_base_5", 4], ["briars_and_deadwood", 1]], scatterRate: .4, floor: REEDS, massif: "" },
  barren: { ground: "#cfae78", pigments: ["#bd9462", "#dcc08d", "#b48a5c"], cover: .05, trees: STEPPE, scatter: [["mesa", 2], ["dry_escarpment", 2], ["eroded_gully", 2], ["scrub_and_stubble", 3], ["bones", .5]], scatterRate: .34, floor: [...DRY, ...STONES], massif: "_red", peaks: .14 },
  volcanic: { ground: "#8d7a69", pigments: ["#6f5f55", "#a08873", "#7d5847"], cover: .1, trees: [["gnarled_ash", 1]], scatter: [["lava", 2], ["eroded_gully", 3], ["dry_escarpment", 2], ["briars_and_deadwood", 1], ["volcano", .25]], scatterRate: .36, floor: STONES, massif: "_ash", peaks: .26 },
  blasted: { ground: "#c08a62", pigments: ["#a56d4b", "#cc9c72", "#8f5f47"], cover: .06, trees: [["gnarled_ash", 1]], scatter: [["eroded_gully", 3], ["dry_escarpment", 2], ["briars_and_deadwood", 2], ["bones", 1]], scatterRate: .34, floor: [...DRY, ...STONES], massif: "_red", peaks: .16 },
  redridge: { ground: "#c49f68", pigments: ["#b0834f", "#d3b27a", "#a98a55"], cover: .58, trees: [...RED, ...GOLD], floor: [...MEADOW, ...STONES], massif: "_red" },
  tainted: { ground: "#8b8c6b", pigments: ["#747a62", "#989273", "#68705e"], cover: .74, trees: [["gnarled", 3], ...DARK], scatter: [["briars_and_deadwood", 2], ["mushrooms", .5]], scatterRate: .16, floor: UNDERWOOD, massif: "_ash" },
  mountains: { ground: "#b8ab83", pigments: ["#a19673", "#c8bc95", "#958c6c"], cover: .22, trees: PINES, floor: STONES, massif: "", peaks: .95 },
  snow: { ground: "#e8ece8", pigments: ["#d3dde0", "#f3f4ee", "#c8d4d8"], cover: .56, trees: SNOW, scatter: [["drifts", 3], ["terrain_ground_2", 1]], scatterRate: .22, floor: [["drifts", 2], ["terrain_ground_2", 2], ["cliff_detail_4", 1]], massif: "_snow", peaks: .16 },
  desert: { ground: "#e1c88d", pigments: ["#d3b271", "#ebd7a4", "#c8a568"], cover: .02, trees: STEPPE, scatter: [["dunes", 5], ["cacti", 2], ["bones", .5], ["scrub_and_stubble", 2], ["mesa", .4]], scatterRate: .46, floor: [["dunes", 3], ["dry_grass_and_pebbles", 2], ["terrain_ground_1", 1]], massif: "_red" },
  savanna: { ground: "#d3b872", pigments: ["#c29f58", "#dfc98a", "#b9a45f"], cover: .16, trees: STEPPE, scatter: [["acacias", 5], ["scrub_and_stubble", 2], ["terrain_base_3", 1]], scatterRate: .42, floor: DRY, massif: "_red" },
  plague: { ground: "#b19a68", pigments: ["#99804f", "#a59a5c", "#8a7a50"], cover: .52, trees: [...BLIGHT, ["gnarled_blight", 3]], scatter: [["mushrooms", 3], ["briars_and_deadwood", 2]], scatterRate: .3, floor: [...DRY, ["terrain_woodland_5", 1]], massif: "_ash" },
  enchanted: { ground: "#90a083", pigments: ["#7a9080", "#9a9f92", "#877f98"], cover: .82, trees: [...VIOLET, ...TEAL], floor: UNDERWOOD, massif: "" },
};

/** Lands whose woods and earth differ from what their terrain alone would say. */
type LandStyle = Partial<Record<Id | "*", Partial<Climate>>>;
const DEAD_FOREST: Partial<Climate> = { trees: [["gnarled", 4], ...PINES], ground: "#7f856a", pigments: ["#6b735e", "#8b8a6e", "#5f6a5b"] };
const RED_LAND: Partial<Climate> = { ground: "#cf9660", pigments: ["#bd7c4a", "#dba974", "#b0754a"] };
const DARK_PINES: Partial<Climate> = { trees: PINES };
export const LANDS: Record<Id, LandStyle> = {
  // Eternal spring or autumn of the elves.
  a_unnumbered_island: { redridge: { trees: [...GOLD, ["red_4", 1]], cover: .5, ground: "#d3bf7a", pigments: ["#c3ab62", "#dfcd8e"], massif: "" }, farmland: { trees: GOLD } },
  a_unnumbered_north: { "*": { trees: [...GOLD, ["red_1", 1], ["red_3", 1]], ground: "#d0bd76", pigments: ["#bfa75c", "#ddcc8b", "#c89f58"], massif: "" }, redridge: { cover: .7 } },
  a_region_2: { "*": { trees: [["gnarled_violet", 2], ...VIOLET, ["gnarled", 2], ["dark_4", 1]], ground: "#84826f", pigments: ["#716f68", "#8f8a78", "#6a6272"], massif: "_ash" } },
  a_region_3: { tainted: { trees: [["gnarled_blight", 1]] }, hills: { trees: BLIGHT, ground: "#b49a69", pigments: ["#9a8050", "#a59a5c"], massif: "_ash" }, forest: { trees: BLIGHT, ground: "#a4935f", pigments: ["#8f7c4c"] } },
  a_region_4: { hills: { trees: [...BLIGHT, ["steppe_4", 1]], ground: "#b6a16c", pigments: ["#9e8855", "#a59a5c"] }, forest: { trees: [...STEPPE, ["blight_1", 1]] } },
  a_region_5: { tainted: DEAD_FOREST, "*": { trees: [["gnarled", 2], ...DARK], ground: "#94916a", pigments: ["#7f8060", "#a19a72"] }, farmland: { ground: "#aea472" } },
  a_region_4_ii: { "*": { ...DARK_PINES, ground: "#8d9169", pigments: ["#787f5d", "#9b9a73", "#6d765a"] }, tainted: DEAD_FOREST, farmland: { ground: "#a89f6d" } },
  a_region_6: { "*": { trees: [...DARK, ...GREEN], massif: "" }, enchanted: { trees: [...TEAL, ...GREEN] } },
  a_alterac: { hills: { trees: [...PINES, ["snow_2", 2]], massif: "_snow" } },
  a_region_5_ii: { hills: { cover: .55 } },
  a_region_9: { "*": { trees: STEPPE, massif: "" }, hills: { ground: "#c5b574", pigments: ["#b0a15e", "#d2c283"], cover: .3 }, savanna: { scatter: [["terrain_base_3", 3], ["scrub_and_stubble", 3], ["steppe_1", 1]], ground: "#cdbb73" } },
  a_region_27_ii: { "*": { ...DARK_PINES, ground: "#8f9670", pigments: ["#788360", "#9da07a", "#6e7962"] } },
  a_region_28: { "*": { ...DARK_PINES, ground: "#969a76", pigments: ["#7f8868", "#a3a480"] } },
  a_region_13: { "*": { trees: [...DARK, ["steppe_4", 1]], massif: "" }, hills: { ground: "#aba774" }, volcanic: { trees: [["gnarled_ash", 1]] }, blasted: { trees: [["gnarled_ash", 1]] } },
  a_region_11: { "*": { trees: [["willows", 3], ...DARK, ["green_4", 2]] } },
  a_region_29: { "*": { trees: [["gnarled", 1], ["gnarled_ash", 1]], ground: "#8a8571", pigments: ["#746f63", "#99917b"], massif: "_ash" } },
  a_region_30: { "*": { trees: [["gnarled", 1], ["dark_4", 1]], ground: "#989071", pigments: ["#827b62", "#a59c7c"], massif: "_ash" } },
  a_region_1_base: { mountains: { ground: "#e6eae6", pigments: ["#cfd9dc", "#f2f2ec"], trees: SNOW, massif: "_snow" }, hills: { ground: "#e2e5de", pigments: ["#ccd5d5", "#efefe6"], trees: SNOW, massif: "_snow" } },
  a_region_14: { "*": { trees: [...PINES, ["green_2", 3], ["green_3", 1]] } },
  a_region_16: { "*": { massif: "_red" }, hills: { trees: STEPPE, cover: .2, ground: "#c9a873", pigments: ["#b58d5b"] } },
  a_region_15: { "*": { massif: "_ash" }, mountains: { trees: [["gnarled_ash", 1]], ground: "#93806d", pigments: ["#7a685a"] } },
  a_region_18: { "*": { massif: "" } },
  a_region_22: { "*": { trees: [["gnarled", 4], ...DARK], ground: "#84876a", pigments: ["#6d745e", "#928f72"] } },
  a_region_27: { "*": { trees: GOLD, ground: "#d3c285", pigments: ["#bfae6e", "#ddcf98"] } },
  a_region_28_ii: { "*": { ground: "#a3957c", pigments: ["#887c69", "#b1a288", "#7b7062"], trees: [["gnarled_ash", 2], ["briars_and_deadwood", 1]], cover: .12, massif: "_ash", peaks: .4 } },
  a_region_30_ii: { tainted: { trees: [["gnarled_ash", 2], ["gnarled", 1]], ground: "#99805f", pigments: ["#7f6a50"] } },
  // Kalimdor
  a_teldrassil: { "*": { trees: [...VIOLET, ["teal_1", 2], ["teal_5", 1]] } },
  a_azuremyst: { "*": { trees: [...TEAL, ["violet_4", 1], ["violet_1", 1]], ground: "#97a98a", pigments: ["#7f9a86", "#a5b097", "#87909c"], cover: .7 } },
  a_bloodmyst: { "*": { trees: [...RED, ["gnarled_violet", 1]], ground: "#b48a72", pigments: ["#a0705f", "#c09a80", "#93687a"], scatter: [["crystals", 3], ["mushrooms", 1]], scatterRate: .3 } },
  a_darkshore: { "*": { trees: [["teal_2", 4], ["teal_6", 2], ["dark_2", 2], ["violet_5", 1]], ground: "#80897a", pigments: ["#6b776d", "#8f937f", "#73728a"], massif: "" } },
  a_moonglade: { "*": { trees: [...TEAL, ["green_4", 2], ["violet_4", 1]] } },
  a_felwood: { "*": { trees: [["gnarled", 3], ["teal_2", 1], ["dark_4", 2], ["gnarled_ash", 1]], ground: "#7f8a5b", pigments: ["#6a7a4c", "#95a052", "#5d6b4e"], scatter: [["mushrooms", 2], ["briars_and_deadwood", 2]], scatterRate: .24 } },
  a_winterspring: { "*": { trees: SNOW, massif: "_snow" }, mountains: { ground: "#e6eae6", pigments: ["#cfd9dc", "#f2f2ec"] } },
  a_azshara: { "*": { trees: [...RED, ["gold_4", 2], ["gold_1", 2]], cover: .64 } },
  a_ashenvale: { enchanted: { trees: [...VIOLET, ["violet_4", 2], ["teal_1", 2], ["teal_2", 2]] }, forest: { trees: [...DARK, ...TEAL] }, tainted: { trees: [["gnarled_violet", 2], ["gnarled", 2]] } },
  a_stonetalon: { "*": { massif: "" }, hills: { trees: [["dark_2", 3], ["green_2", 3], ["green_3", 1], ["steppe_1", 1]], cover: .52, ground: "#b5a677", pigments: ["#a08d61", "#c2b283", "#94935f"], peaks: .28 } },
  a_durotar: { "*": { massif: "_red" }, desert: { ...RED_LAND, scatter: [["cacti", 4], ["mesa", 2], ["scrub_and_stubble", 3], ["bones", .7], ["dry_escarpment", 2]], scatterRate: .34 }, savanna: RED_LAND, hills: { ...RED_LAND, trees: STEPPE, cover: .1, peaks: .3 } },
  a_barrens: { hills: { trees: STEPPE, cover: .2, ground: "#cbae6e", pigments: ["#b89457", "#d8c083"], massif: "_red" }, jungle: { ground: "#a6ad68" } },
  a_mulgore: { "*": { massif: "", ground: "#bdbf78", pigments: ["#a6ae61", "#cccb87", "#b3b065"] }, plains: { cover: .24, scatter: [["terrain_base_4", 2], ["green_2", 1]], scatterRate: .2 }, hills: { cover: .36, peaks: .3 } },
  a_desolace: { "*": { ground: "#b8a88c", pigments: ["#a08f77", "#c7b89c", "#94866f"], massif: "_ash" }, barren: { scatter: [["bones", 2.5], ["scrub_and_stubble", 3], ["eroded_gully", 2], ["dry_escarpment", 2], ["briars_and_deadwood", 1]] } },
  a_dustwallow: { hills: { trees: [["willows", 2], ["dark_4", 2], ["dark_1", 1]] } },
  a_feralas: { jungle: { trees: [...grove("jungle", "134", [3, 3, 3]), ["dark_2", 2], ["teal_1", 1]], scatter: [["terrain_woodland_4", 1]], scatterRate: .1 }, forest: { trees: [...grove("jungle", "14"), ...DARK] } },
  a_thousand_needles: { barren: { scatter: [["needles", 6], ["mesa", 3], ["scrub_and_stubble", 1]], scatterRate: .62, ...RED_LAND, peaks: 0 }, desert: { ground: "#e6dcbc", pigments: ["#d7cba6", "#f0e8cf"], scatter: [["needles", 1], ["bones", .5], ["dry_grass_and_pebbles", 2]], scatterRate: .16 } },
  a_tanaris: {},
  a_ungoro: { "*": { massif: "" }, volcanic: { trees: JUNGLE, cover: .3 }, hills: { trees: JUNGLE }, jungle: { scatter: [["palms", 3], ["mushrooms", 1], ["bones", .4]], scatterRate: .4 } },
  a_silithus: { desert: { ground: "#d9bb80", pigments: ["#c7a263", "#e4cc97", "#b5925c"], scatter: [["hives", 2], ["dunes", 4], ["bones", 1], ["scrub_and_stubble", 2]], scatterRate: .4 } },
};

const cache = new Map<string, Climate>();
/** The look of a subregion: its terrain, changed by the land it lies in. */
export function climateOf(area: Id | undefined, terrain: Id): Climate {
  const key = `${area}|${terrain}`;
  let climate = cache.get(key);
  if (!climate) {
    const land = LANDS[area ?? ""] ?? {};
    climate = { ...(CLIMATES[terrain] ?? CLIMATES.plains), ...land["*"], ...land[terrain] };
    // A land-wide earth colour must not wash out lava, snow or ploughland named by the terrain itself.
    cache.set(key, climate);
  }
  return climate;
}

/** Whose hands built the places of a land. */
export type Culture = "human" | "dead" | "orc" | "tauren" | "troll" | "nightelf" | "bloodelf" | "dwarf" | "draenei" | "goblin";
const CULTURE_OF: Record<Id, Culture> = {
  a_unnumbered_island: "bloodelf", a_unnumbered_north: "bloodelf", a_region_2: "bloodelf",
  a_region_3: "dead", a_region_5: "dead",
  a_region_1_base: "dwarf", a_region_14: "dwarf", a_region_11: "dwarf", a_region_15: "dwarf", a_region_13: "dwarf",
  a_region_17: "orc", a_region_16: "dwarf", a_region_25: "orc", a_region_30_ii: "orc", a_region_28_iii: "troll",
  a_teldrassil: "nightelf", a_darkshore: "nightelf", a_moonglade: "nightelf", a_felwood: "nightelf", a_ashenvale: "nightelf",
  a_winterspring: "nightelf", a_azshara: "nightelf", a_feralas: "nightelf", a_bloodmyst: "draenei", a_azuremyst: "draenei",
  a_durotar: "orc", a_barrens: "orc", a_stonetalon: "tauren", a_mulgore: "tauren", a_desolace: "tauren", a_dustwallow: "human",
  a_thousand_needles: "tauren", a_tanaris: "goblin", a_ungoro: "goblin", a_silithus: "nightelf",
};

const at = (...names: string[]) => names.map((n) => `at_${n}`);
/** Drawings any people may use for a kind of place. */
const COMMON: Record<Id, string[]> = {
  capital: at("darkshire"),
  major_site: at("eastvale_garrison", "westbrook_garrison", "darkshire", "moonbrook"),
  village: at("northshire", "goldshire", "mistwood", "westridge", "moonbrook"),
  farm: at("briar_farm", "alexston_farmstead", "jansen_stead", "molsen_farm", "stonefield_farm", "saldean_s_farm", "fen_farm", "eastside_farms", "agee_tylers_farm", "haggards_homestead"),
  mine: at("jangolode_mine", "echo_ridge_mine", "fargodeep_mine", "darkhollow_mine", "goldtooths_den"),
  camp: at("dust_plains", "thieves_camp", "forests_edge", "riverpaw_camp", "dagger_hills"),
  watchtower: at("sentinel_hill", "mortwakes_tower", "ridgepoint_tower", "echo_ridge_mine"),
  ruins: at("ironbark_ruins", "kurtoks_breach", "demonts_place", "dead_acre"),
  temple: at("northshire_abbey", "heroes_vigil", "stone_cairn_lake"),
  port: at("port", "longshore", "jerods_landing"),
  quarry: at("gold_coast_quarry", "ash_quarry", "stonemasons_quarry"),
  lumber: at("eastvale_logging_camp", "ashen_ridge", "eagans_lodge"),
  crossroads: ["signpost"],
};
const CULTURES: Record<Culture, Partial<Record<Id, string[]>>> = {
  human: {},
  dead: { major_site: at("dead_keep", "raven_hill"), village: at("dead_village"), camp: at("cauldrons", "dead_village"), ruins: at("demonts_place", "dead_acre", "raven_cemetery", "raven_hill"), farm: at("dead_acre", "raven_hill", "demonts_place", "furlbrows_pumpkin_farm"), temple: at("raven_cemetery") },
  orc: { major_site: at("orc_hold"), village: at("orc_village"), camp: at("orc_village", "riverpaw_camp", "hogger_hill"), watchtower: at("orc_hold", "hogger_hill"), farm: at("orc_village", "jansen_stead"), temple: at("portal"), ruins: at("ironbark_ruins", "desert_ruins", "dead_acre") },
  tauren: { major_site: at("tauren_camp"), village: at("tauren_camp"), camp: at("tauren_camp", "forests_edge", "riverpaw_camp"), farm: at("tauren_camp", "jansen_stead"), temple: at("stone_cairn_lake", "tauren_camp"), ruins: at("desert_ruins", "ironbark_ruins") },
  troll: { major_site: at("troll_temple"), village: at("troll_village"), ruins: at("troll_temple", "ironbark_ruins"), temple: at("troll_temple"), camp: at("troll_village", "thieves_camp", "dust_plains") },
  nightelf: { major_site: at("elf_village"), village: at("elf_village"), temple: at("elf_temple"), ruins: at("elf_ruins"), watchtower: at("elf_temple", "elf_village"), farm: at("elf_village"), lumber: at("elf_village", "eastvale_logging_camp") },
  bloodelf: { major_site: at("sun_village"), village: at("sun_village"), temple: at("sun_spire"), ruins: at("elf_ruins", "ironbark_ruins"), watchtower: at("sun_spire"), farm: at("sun_village", "willow_orchard"), camp: at("sun_village", "thieves_camp") },
  dwarf: { major_site: at("dwarf_hall"), village: at("dwarf_village"), watchtower: at("dwarf_hall", "ridgepoint_tower"), farm: at("dwarf_village", "haggards_homestead") },
  draenei: { major_site: at("draenei_camp"), village: at("draenei_camp"), camp: at("draenei_camp", "thieves_camp"), ruins: at("elf_ruins") },
  goblin: { major_site: at("goblin_town"), village: at("goblin_town"), camp: at("dust_plains", "thieves_camp"), ruins: at("desert_ruins"), temple: at("desert_ruins"), farm: at("oasis"), mine: at("jangolode_mine", "goblin_town"), quarry: at("goblin_town", "ash_quarry") },
};

/** Famous places that must look like themselves, whatever their land and kind. */
const BY_NAME: Record<string, string[]> = Object.fromEntries(Object.entries({
  cap_ironforge: "ironforge", cap_undercity: "undercity", cap_silvermoon: "silvermoon_city", cap_orgrimmar: "orgrimmar",
  cap_thunder_bluff: "thunder_bluff", cap_darnassus: "darnassus", cap_exodar: "the_exodar", stormwind_mountains: "stormwind",
  goblin_town: "ratchet gadgetzan booty_bay everlook steamwheedle_port marshals_refuge mirage_raceway bogpaddle venture_base_camp hardwrench_hideaway mudsprocket venture_co_mine the_sludge_fen windshear_crag valormok_works",
  troll_temple: "zulaman zulgurub zulfarrak jinthaalor the_altar_of_zul shadraalor hiriwatha agolwatha temple_of_atalhakkar amani_catacombs zulmashar",
  troll_village: "zebnowa senjin_village echo_isles revantusk_village shadowprey_village witherbark_village malakajin frostmane_hold balia_mah",
  orc_hold: "kargath hammerfall stonard gromgol_base_camp splintertree_post valormok blackrock_stronghold dragonmaw_port dreadmaul_hold dreadmaul_post razor_hill the_crossroads honors_stand morshan_rampart warsong_lumber_camp frostwolf_vale",
  orc_village: "goshek_farm brackenwall_village flame_crest bloodvenom_post thunderlord_camp camp_cagg camp_boff camp_kosh bloodgulch crushblow angerfang_encampment the_harborage new_kargath_flats jaggedswine_farm orc_burrows",
  tauren_camp: "camp_mojache freewind_post sun_rock_retreat camp_taurajo ghost_walker_post bloodhoof_village whitereach_post magram_village gelkis_village kolkar_village kolkar_crag splithoof_crag red_cloud_mesa",
  elf_village: "feathermoon_stronghold auberdine nijels_point talrendis_point cenarion_hold rutheran_village astranaar nighthaven starfall_village stonetalon_peak silverwind_refuge talonbranch_glade kirthaven fallow_sanctuary",
  elf_temple: "caverns_of_time_gate dream_bough bough_shadow seradane emerald_sanctuary shrine_of_remulos lake_eluneara grove_of_the_ancients the_oracle_glade raynewood_retreat greenwardens_grove the_hidden_grove",
  elf_ruins: "dire_maul blackfathom_depths ruins_of_eldarath satyrnaar maraudon",
  sun_spire: "sunwell_plateau windrunner_spire magisters_terrace sunstrider_isle duskwither_spire",
  sun_village: "sunveil_excursion quellithien_lodge queldanil_lodge",
  dwarf_hall: "gnomeregan thelsamar grim_batol uldaman blackrock_mountain blackrock_gate dun_modr dun_garok bael_modan baeldun_digsite aerie_peak thorium_point the_loch_gate stonewrought_dam dun_algaz dun_algaz_gate ironbeards_tomb ironbands_excavation algaz_station",
  dwarf_village: "kharanos anvilmar brewnall_village thundermar firebeards_patrol coldridge_valley dunwald_ruins",
  draenei_camp: "azure_watch blood_watch ammen_vale the_vector_coil",
  dead_keep: "scarlet_monastery stratholme shadowfang_keep deatholme karazhan caer_darrow_keep greymane_manor stromgarde_keep baradin_hold the_undercroft",
  dead_village: "brill deathknell tarren_mill the_sepulcher tranquillien",
  necropolis: "bleeding_ziggurat howling_ziggurat acherus_watch the_noxious_glade",
  cauldrons: "felstone_field dalsons_farm gahrrons_withering the_writhing_haunt",
  portal: "the_dark_portal altar_of_storms blackrock_altar_of_storms rise_of_the_defiler mannoroc_coven shatter_scar_vale jaedenar",
  hive_temple: "ahnqiraj hiveashi hivezora hiveregal the_writhing_deep the_slithering_scar the_gaping_chasm",
  desert_ruins: "uldum_gate caverns_of_time eastmoon_ruins southmoon_ruins broken_pillar the_scarab_wall lost_city",
  oasis: "forgotten_pools the_stagnant_oasis waterspring_field",
  dragon_roost: "onyxias_lair mazthoril vermillion_redoubt the_whelping_downs wyrmbog highperch terror_wing_path wyrmscar_island lethlor_ravine",
  westbrook_garrison: "theramore_isle northwatch_hold nethergarde_keep lights_hope_chapel_keep tyrs_hand durnholde_keep stonewatch_keep hearthglen tiragarde_keep refuge_pointe menethil_harbor highbank",
  northshire_abbey: "lights_hope_chapel lights_dawn_court scarlet_chapel uthers_rest",
  darkshire: "gilneas_city andorhal alterac_city dalaran_crater",
  goldshire: "southshore lakeshire strahnbrad pyrewood_village ambermill chillwind_camp stormglen_village duskhaven",
  gate: "the_greymane_wall the_bulwark thoradins_wall thalassian_pass thandol_span_north thandol_span_south karazhan_gate zulgurub_gate stonewrought_pass timbermaw_hold valley_of_kings",
  tower_of_azora: "tower_of_ilgalar tower_of_althalaxx",
  twilight_grove: "maestras_grove the_twin_colossals crystal_glade the_weathered_nook",
  raging_chasm: "the_cauldron the_slag_pit ragefire_chasm skull_rock razorfen_kraul razorfen_downs wailing_caverns the_hole fire_plume_ridge the_great_lift the_great_lift_base lakkari_tar_pits",
  darkmoon_faire_grounds: "gurubashi_arena",
  raven_cemetery: "sorrow_hill darrowshire morgans_plot",
}).flatMap(([sprite, names]) => names.split(" ").map((name) => [name, [`at_${sprite}`]])));

export const slug = (name: string) => name.toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Drawings that fit a place, any of them; the caller picks one so that neighbours differ. */
export function landmarksOf(place: Pick<SettlementDef, "name" | "kind">, area: Id | undefined, has: (sprite: string) => boolean): string[] {
  const name = slug(place.name);
  if (BY_NAME[name]) return BY_NAME[name];
  if (place.kind === "crossroads") return COMMON.crossroads;
  if (has(`at_${name}`)) return [`at_${name}`];
  return CULTURES[CULTURE_OF[area ?? ""] ?? "human"][place.kind] ?? COMMON[place.kind] ?? COMMON.village;
}

/** Drawn width of a place in world units. */
export const PLACE_WIDTH: Record<Id, number> = {
  capital: 176, major_site: 78, village: 60, farm: 47, mine: 44, camp: 40, watchtower: 40, ruins: 46, temple: 50, port: 52, quarry: 50, lumber: 46, crossroads: 8,
};

export const allSprites = (): string[] => [...new Set([
  ...[...Object.values(CLIMATES), ...Object.values(LANDS).flatMap((l) => Object.values(l))].flatMap((c) => [...(c?.trees ?? []), ...(c?.scatter ?? []), ...(c?.floor ?? [])].map(([n]) => n)),
  ...["", "_snow", "_red", "_ash"].flatMap((m) => [`massif${m}_1`, `massif${m}_2`]),
  ...Object.values(COMMON).flat(), ...Object.values(CULTURES).flatMap((c) => Object.values(c as Record<Id, string[]>).flat()), ...Object.values(BY_NAME).flat(),
])].filter((n) => n !== "signpost");
