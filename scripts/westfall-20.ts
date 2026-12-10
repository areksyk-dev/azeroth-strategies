/**
 * Westfall in 20 subregions (Arek 2026-12-10: "split Westfall as finely as Elwynn"). Same cut as Elwynn's 40
 * (scripts/lib/splitArea.ts): the three old districts become cells around lore places. Westfall is about a
 * third of Elwynn's size, so 20 places give it a little more detail per square than Elwynn.
 *
 *   npx tsx scripts/westfall-20.ts          # rewrites public/data/worlds/continent-1.json (once)
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { WorldDef } from "../src/core/data/types";
import { type Place, splitArea } from "./lib/splitArea";

const FILE = "public/data/worlds/continent-1.json";
const world = JSON.parse(readFileSync(FILE, "utf8")) as WorldDef;

const PLACES: Place[] = [
  // The north: farms on the road from Elwynn, and the Defias mine.
  ["s_jangolode_mine", "Jangolode Mine", null, null, "r_north", { ore: 4, gold: 1 }],
  ["s_saldean_s_farm", "Saldean's Farm", null, null, "r_north", { food: 3 }],
  ["s_furlbrows_pumpkin_farm", "Furlbrow's Pumpkin Farm", "farm", [1890, 7230], "r_north", { food: 3 }],
  ["s_jansen_stead", "Jansen Stead", "farm", [1806, 7220], "r_north", { food: 2, wood: 1 }],
  ["s_molsen_farm", "Molsen Farm", "farm", [1862, 7412], "r_north", { food: 3, goods: 1 }],
  ["s_alexston_farmstead", "Alexston Farmstead", "farm", [1790, 7466], "r_north", { food: 2, gold: 1 }],
  // The west: the Gold Coast, Moonbrook and the lighthouse.
  ["s_moonbrook", "Moonbrook", null, null, "r_west", { gold: 2, goods: 2, food: 1 }],
  ["s_gold_coast_quarry", "Gold Coast Quarry", null, null, "r_west", { stone: 4, gold: 1 }],
  ["s_westfall_lighthouse", "Westfall Lighthouse", null, null, "r_west", { gold: 2, food: 1 }],
  ["s_longshore", "Longshore", "camp", [1660, 7530], "r_west", { food: 2 }],
  ["s_demonts_place", "Demont's Place", "ruins", [1705, 7620], "r_west", { stone: 1, mana: 1 }],
  ["s_mortwakes_tower", "Mortwake's Tower", "ruins", [1760, 7660], "r_west", { research: 2, mana: 1 }],
  // The east: Sentinel Hill and the dry hills towards Duskwood.
  ["s_sentinel_hill", "Sentinel Hill", null, null, "r_east", { manpower: 3, unity: 1, gold: 1 }],
  ["s_eastside_farms", "Eastside Farms", null, null, "r_east", { food: 3 }],
  ["s_harrow_s_ford", "Harrow's Ford", null, null, "r_east", { food: 2, gold: 1, goods: 1 }],
  ["s_dead_acre", "The Dead Acre", "ruins", [2018, 7434], "r_east", { food: 1, research: 1 }],
  ["s_raging_chasm", "The Raging Chasm", "quarry", [2091, 7644], "r_east", { stone: 3, ore: 1 }],
  ["s_dagger_hills", "The Dagger Hills", "camp", [1973, 7634], "r_east", { stone: 1, wood: 1 }],
  ["s_stendels_pond", "Stendel's Pond", "village", [2035, 7600], "r_east", { food: 2, wood: 1 }],
  ["s_dust_plains", "The Dust Plains", "camp", [1901, 7560], "r_east", { food: 1, manpower: 1 }],
];

const MAIN: Record<string, string> = { r_north: "s_jangolode_mine", r_west: "s_moonbrook", r_east: "s_sentinel_hill" };
if (PLACES.length !== 20) throw new Error(`${PLACES.length} places, want 20`);
const made = splitArea(world, { places: PLACES, main: MAIN, tag: "wf", seed: 11 });
writeFileSync(FILE, JSON.stringify(world));
console.log(`Westfall: ${made.subregions} subregions, ${made.sideRoads} side roads, ${made.vertices} new vertices`);
