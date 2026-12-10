/**
 * Elwynn Forest in 40 subregions (Arek 2026-12-10): Stellaris-like, one place per subregion, nothing empty.
 * The six old districts (Stormwind, Northshire, Stone Cairn Lake, Eastvale, Goldshire, Westbrook) are cut into
 * cells around lore places; each new subregion remembers its district in `parent`. The old main towns keep
 * their district's id, so scenarios and factions still point at the same places. Outer borders keep their
 * vertices (split points are added to the neighbours too), the main roads stay as they are, and every place
 * off the road network gets a side road.
 *
 *   npx tsx scripts/elwynn-40.ts            # rewrites public/data/worlds/continent-1.json (once)
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { WorldDef } from "../src/core/data/types";
import { type Place, splitArea } from "./lib/splitArea";

const FILE = "public/data/worlds/continent-1.json";
const world = JSON.parse(readFileSync(FILE, "utf8")) as WorldDef;

const PLACES: Place[] = [
  // Stormwind: the capital and the hills around it.
  ["s_stormwind", "Stormwind", null, null, "r_stormwind", { gold: 6, goods: 3, research: 3, unity: 2, manpower: 3 }],
  ["s_stormwind_harbor", "Stormwind Harbor", "port", [1858, 6905], "r_stormwind", { gold: 3, food: 2, goods: 1 }],
  ["s_stonemasons_quarry", "Stonemasons' Quarry", "quarry", [1965, 6750], "r_stormwind", { stone: 5, gold: 1 }],
  ["s_stormwind_mountains", "Stormwind Mountains", "mine", [2140, 6800], "r_stormwind", { ore: 3, stone: 2 }],
  ["s_valley_of_heroes", "Valley of Heroes", "watchtower", [2150, 6985], "r_stormwind", { manpower: 2, unity: 1 }],
  ["s_westridge", "Westridge", "village", [1925, 7050], "r_stormwind", { food: 2, wood: 1, gold: 1 }],
  // Northshire Valley.
  ["s_northshire", "Northshire", null, null, "r_northshire", { food: 2, gold: 1, manpower: 1 }],
  ["s_abbey", "Northshire Abbey", null, null, "r_northshire", { unity: 3, research: 2 }],
  ["s_northshire_vineyards", "Northshire Vineyards", "farm", [2262, 6975], "r_northshire", { food: 3, goods: 1 }],
  ["s_echo_ridge_mine", "Echo Ridge Mine", "mine", [2322, 6828], "r_northshire", { ore: 2, stone: 1 }],
  ["s_kurtoks_breach", "Kurtok's Breach", "ruins", [2440, 6850], "r_northshire", { stone: 2, research: 1 }],
  // Stone Cairn Lake.
  ["s_stone_cairn_lake", "Stone Cairn Lake", null, null, "r_stone_cairn_lake", { food: 3, stone: 1, gold: 1 }],
  ["s_riverpaw_camp", "Riverpaw Camp", "camp", [2690, 6955], "r_stone_cairn_lake", { food: 1, wood: 1 }],
  ["s_thunder_falls", "Thunder Falls", "village", [2800, 6990], "r_stone_cairn_lake", { food: 1, wood: 2, mana: 1 }],
  // Eastvale.
  ["s_eastvale_logging_camp", "Eastvale Logging Camp", null, null, "r_eastvale", { wood: 6, gold: 1 }],
  ["s_eastvale_garrison", "Eastvale Garrison", null, null, "r_eastvale", { manpower: 2 }],
  ["s_brackwell_pumpkin_patch", "Brackwell Pumpkin Patch", null, null, "r_eastvale", { food: 4 }],
  ["s_ridgepoint_tower", "Ridgepoint Tower", "watchtower", [3035, 7250], "r_eastvale", { manpower: 1, stone: 1 }],
  ["s_heroes_vigil", "Heroes' Vigil", "temple", [2990, 7130], "r_eastvale", { unity: 2, research: 1 }],
  ["s_thieves_camp", "Thieves Camp", "camp", [2605, 7305], "r_eastvale", { gold: 2, wood: 1 }],
  ["s_tyler_farm", "Agee Tyler's Farm", "farm", [2830, 7322], "r_eastvale", { food: 2, goods: 1 }],
  ["s_darkhollow_mine", "Darkhollow Mine", "mine", [2918, 7040], "r_eastvale", { ore: 4, alloys: 1 }],
  ["s_haggard_homestead", "Haggard's Homestead", "farm", [2640, 7165], "r_eastvale", { food: 2, wood: 1 }],
  // Goldshire, the heart of Elwynn.
  ["s_goldshire", "Goldshire", null, null, "r_goldshire", { food: 3, gold: 3, goods: 1 }],
  ["s_gate", "Gate", null, null, "r_goldshire", { manpower: 2, gold: 1 }],
  ["s_tower_of_azora", "Tower of Azora", null, null, "r_goldshire", { research: 3, mana: 2 }],
  ["s_maclure_vineyards", "Maclure Vineyards", null, null, "r_goldshire", { food: 4, goods: 1 }],
  ["s_stonefield_farm", "Stonefield Farm", null, null, "r_goldshire", { food: 3 }],
  ["s_crystal_lake", "Crystal Lake", "village", [2455, 7112], "r_goldshire", { food: 2, gold: 1 }],
  ["s_jasperlode_mine", "Jasperlode Mine", "mine", [2570, 7080], "r_goldshire", { ore: 4, stone: 1 }],
  ["s_fargodeep_mine", "Fargodeep Mine", "mine", [2195, 7345], "r_goldshire", { ore: 3, alloys: 1, gold: 1 }],
  ["s_jerods_landing", "Jerod's Landing", "port", [2365, 7350], "r_goldshire", { gold: 2, food: 1 }],
  ["s_goldtooths_den", "Goldtooth's Den", "ruins", [2205, 7192], "r_goldshire", { gold: 2, ore: 1 }],
  ["s_eagans_lodge", "Eagan's Lodge", "lumber", [2290, 7080], "r_goldshire", { wood: 3, food: 1 }],
  ["s_darkmoon_faire", "Darkmoon Faire Grounds", "major_site", [2400, 7238], "r_goldshire", { gold: 3, goods: 1 }],
  // Westbrook.
  ["s_westbrook_garrison", "Westbrook Garrison", null, null, "r_westbrook", { manpower: 2, food: 1 }],
  ["s_mirror_lake", "Mirror Lake", "village", [2042, 7122], "r_westbrook", { food: 2, gold: 1 }],
  ["s_mirror_lake_orchard", "Mirror Lake Orchard", "farm", [1925, 7155], "r_westbrook", { food: 3, goods: 1 }],
  ["s_forests_edge", "Forest's Edge", "camp", [2068, 7372], "r_westbrook", { wood: 2, food: 1 }],
  ["s_hogger_hill", "Hogger Hill", "camp", [2005, 7198], "r_westbrook", { food: 1, stone: 1 }],
];

const MAIN: Record<string, string> = {
  r_stormwind: "s_stormwind", r_northshire: "s_northshire", r_stone_cairn_lake: "s_stone_cairn_lake",
  r_eastvale: "s_eastvale_logging_camp", r_goldshire: "s_goldshire", r_westbrook: "s_westbrook_garrison",
};
if (PLACES.length !== 40) throw new Error(`${PLACES.length} places, want 40`);
const made = splitArea(world, { places: PLACES, main: MAIN, tag: "e40", seed: 7 });
writeFileSync(FILE, JSON.stringify(world));
console.log(`Elwynn: ${made.subregions} subregions, ${made.sideRoads} side roads, ${made.vertices} new vertices`);
