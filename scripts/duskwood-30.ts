/**
 * Duskwood in 30 subregions (Arek 2026-12-10: "w duskwood musisz wygenerowac znacznie wiecej regionow i drog,
 * tak jak w elwynn"). Same cut as Elwynn's 40 and Westfall's 20 (scripts/lib/splitArea.ts): the five old
 * districts become cells around lore places, the old roads stay the main roads, and every new place gets a
 * side road. Duskwood is about Elwynn's size, but darker and emptier, so 30 places.
 *
 *   npx tsx scripts/duskwood-30.ts          # rewrites public/data/worlds/continent-1.json (once)
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { WorldDef } from "../src/core/data/types";
import { type Place, splitArea } from "./lib/splitArea";

const FILE = "public/data/worlds/continent-1.json";
const world = JSON.parse(readFileSync(FILE, "utf8")) as WorldDef;

const PLACES: Place[] = [
  // Ravenwood: the west, from the Westfall border to the cemetery hill.
  ["s_raven_hill", "Raven Hill", null, null, "r_raven_hill", { food: 2, gold: 1, wood: 1 }],
  ["s_raven_cemetery", "Raven Hill Cemetery", null, null, "r_raven_hill", { research: 1, mana: 1 }],
  ["s_raven_crossroads", "Raven Crossroads", null, null, "r_raven_hill", {}],
  ["s_willow_orchard", "Willow Orchard", null, null, "r_raven_hill", { food: 3 }],
  ["s_addles_stead", "Addle's Stead", "farm", [1860, 7705], "r_raven_hill", { food: 2, goods: 1 }],
  ["s_svens_camp", "Sven's Camp", "camp", [2105, 7470], "r_raven_hill", { wood: 2, food: 1 }],
  ["s_hushed_bank", "The Hushed Bank", "camp", [2150, 7395], "r_raven_hill", { food: 2 }],
  ["s_beggars_haunt", "Beggar's Haunt", "ruins", [2125, 7585], "r_raven_hill", { stone: 1, gold: 1 }],
  // Mistwood: the misty middle of the forest.
  ["s_mistwood", "Mistwood", null, null, "r_mistwood", { wood: 3, food: 1 }],
  ["s_mist_crossroads", "Mistwood Crossroads", null, null, "r_mistwood", {}],
  ["s_fen_farm", "Cinderfen Farm", null, null, "r_mistwood", { food: 2, wood: 1 }],
  ["s_forlorn_rowe", "Forlorn Rowe", "ruins", [2250, 7690], "r_mistwood", { research: 1, mana: 1 }],
  ["s_abercrombies_shack", "Abercrombie's Shack", "camp", [2260, 7555], "r_mistwood", { wood: 1, research: 1 }],
  // Twilight Basin: the grove of the Emerald Dream and the hills round it.
  ["s_twilight_grove", "Twilight Grove", null, null, "r_twilight_basin", { mana: 3, research: 2 }],
  ["s_grove_crossroads", "Grove Crossroads", null, null, "r_twilight_basin", {}],
  ["s_ash_quarry", "Greybriar Quarry", null, null, "r_twilight_basin", { stone: 4 }],
  ["s_darkened_bank", "The Darkened Bank", "camp", [2445, 7380], "r_twilight_basin", { food: 1, wood: 1 }],
  ["s_brightwood_grove", "Brightwood Grove", "lumber", [2545, 7430], "r_twilight_basin", { wood: 3 }],
  ["s_vulgol_ogre_mound", "Vul'Gol Ogre Mound", "ruins", [2415, 7595], "r_twilight_basin", { stone: 1, ore: 1, gold: 1 }],
  // Darkshire Vale: the town of the Night Watch and its farms and graves.
  ["s_darkshire", "Darkshire", null, null, "r_darkshire", { gold: 3, goods: 2, manpower: 2, unity: 1 }],
  ["s_bridge_crossroads", "Blackwater Crossroads", null, null, "r_darkshire", {}],
  ["s_briar_farm", "Briar Hollow", null, null, "r_darkshire", { food: 2, goods: 1 }],
  ["s_tranquil_gardens", "Tranquil Gardens Cemetery", "ruins", [2800, 7640], "r_darkshire", { unity: 1, research: 1 }],
  ["s_yorgen_farmstead", "The Yorgen Farmstead", "farm", [2640, 7560], "r_darkshire", { food: 3 }],
  ["s_rotting_orchard", "The Rotting Orchard", "farm", [2610, 7690], "r_darkshire", { food: 1, wood: 1 }],
  ["s_rolands_doom", "Roland's Doom", "mine", [2660, 7420], "r_darkshire", { ore: 3, gold: 1 }],
  // Ashen Ridge: the hills towards Deadwind Pass.
  ["s_ashen_ridge", "Ashen Ridge Camp", null, null, "r_duskwood_ridge", { wood: 4, stone: 1 }],
  ["s_ironbark_ruins", "Ironbark Ruins", null, null, "r_duskwood_ridge", { stone: 2, research: 1 }],
  ["s_manor_mistmantle", "Manor Mistmantle", "ruins", [2975, 7395], "r_duskwood_ridge", { gold: 2, research: 1 }],
  ["s_night_watch_camp", "Night Watch Camp", "watchtower", [2900, 7630], "r_duskwood_ridge", { manpower: 2, wood: 1 }],
];

const MAIN: Record<string, string> = {
  r_raven_hill: "s_raven_hill", r_mistwood: "s_mistwood", r_twilight_basin: "s_twilight_grove",
  r_darkshire: "s_darkshire", r_duskwood_ridge: "s_ashen_ridge",
};
if (PLACES.length !== 30) throw new Error(`${PLACES.length} places, want 30`);
const made = splitArea(world, { places: PLACES, main: MAIN, tag: "dw", seed: 22 });
// Two lanes would otherwise leave Duskwood for the nearest road: across the Border River to Jerod's Landing,
// and into Westfall at Moonbrook. Both stay in the forest instead.
const LANES: Record<string, [string, [number, number][]]> = {
  r_darkened_bank: ["r_brightwood_grove", [[2545, 7430], [2492, 7394], [2445, 7380]]],
  r_addles_stead: ["r_willow_orchard", [[1980, 7700], [1921, 7712], [1860, 7705]]],
};
for (const road of world.roads) {
  const lane = road.id.startsWith("road_dw_") ? LANES[road.b] : undefined;
  if (!lane) continue;
  road.a = lane[0];
  road.points = lane[1];
  road.kind = "track";
}
// Forest lanes between neighbouring places, so Duskwood gets loops like Elwynn instead of dead ends.
const EXTRA: [string, string, "road" | "track", [number, number][]][] = [
  ["r_brightwood_grove", "r_rolands_doom", "road", [[2545, 7430], [2604, 7418], [2660, 7420]]],
  ["r_darkened_bank", "r_mistwood", "track", [[2445, 7380], [2372, 7420], [2310, 7485]]],
  ["r_abercrombies_shack", "r_raven_hill", "track", [[2260, 7555], [2208, 7552], [2160, 7530]]],
  ["r_forlorn_rowe", "r_fen_farm", "track", [[2250, 7690], [2276, 7718], [2315, 7734]]],
  ["r_rotting_orchard", "r_briar_farm", "track", [[2610, 7690], [2655, 7712], [2700, 7705]]],
  ["r_tranquil_gardens", "r_night_watch_camp", "road", [[2800, 7640], [2850, 7643], [2900, 7630]]],
  ["r_night_watch_camp", "r_ironbark_ruins", "track", [[2900, 7630], [2884, 7680], [2890, 7728]]],
];
EXTRA.forEach(([a, b, kind, points], i) => world.roads.push({ id: `road_dw_lane_${i + 1}`, a, b, kind, points }));
writeFileSync(FILE, JSON.stringify(world));
console.log(`Duskwood: ${made.subregions} subregions, ${made.sideRoads + EXTRA.length} side roads, ${made.vertices} new vertices`);
