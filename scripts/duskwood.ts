import { pointInRegion } from "../src/core/geo/geometry";
import type { SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

/** Replaces the placeholder while retaining all of its shared exterior edges. */
export function addDuskwood(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_22");
  if (!original) return;
  const [outline] = original.parts;
  const nearest = ([x, y]: Vec2) => outline.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - y);
    return distance(id) < distance(outline[best]) ? index : best;
  }, 0);
  const cuts = [
    { north: nearest([2267, 7408]), south: nearest([2176, 7753]), bends: [[2255, 7515], [2235, 7625]] },
    { north: nearest([2385, 7359]), south: nearest([2361, 7815]), bends: [[2370, 7510], [2382, 7640]] },
    { north: nearest([2541, 7319]), south: nearest([2533, 7772]), bends: [[2600, 7500], [2580, 7630]] },
    { north: nearest([2953, 7351]), south: nearest([2608, 7793]), bends: [[2860, 7525], [2820, 7665]] },
  ].map(({ north, south, bends }, i) => ({
    north, south, inside: bends.map((pos, j) => {
      const id = `v_duskwood_${i}_${j}`;
      world.vertices[id] = pos as Vec2;
      return id;
    }),
  }));
  const [west, mist, grove, east] = cuts;
  const southToNorth = (cut: typeof west) => [...cut.inside].reverse();
  const districts = [
    { id: "r_raven_hill", name: "Ravenwood", terrain: "forest", parts: [[...outline.slice(west.south, west.north + 1), ...west.inside]] },
    { id: "r_mistwood", name: "Mistwood", terrain: "forest", parts: [[...outline.slice(mist.south, west.south + 1), ...southToNorth(west), ...outline.slice(west.north, mist.north + 1), ...mist.inside]] },
    { id: "r_twilight_basin", name: "Twilight Basin", terrain: "forest", parts: [[...outline.slice(grove.south, mist.south + 1), ...southToNorth(mist), ...outline.slice(mist.north, grove.north + 1), ...grove.inside]] },
    { id: "r_darkshire", name: "Darkshire Vale", terrain: "forest", parts: [[...outline.slice(east.south, grove.south + 1), ...southToNorth(grove), ...outline.slice(grove.north, east.north + 1), ...east.inside]] },
    { id: "r_duskwood_ridge", name: "Ashen Ridge", terrain: "hills", parts: [[...outline.slice(east.north), ...outline.slice(0, east.south + 1), ...southToNorth(east)]] },
  ].map((region) => ({ ...region, area: original.area }));
  world.regions.splice(world.regions.indexOf(original), 1, ...districts);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Duskwood";
  area.color = "#78806c";
  world.dataVersion = Math.max(2, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["raven_hill", "Raven Hill", "village", [2160, 7530], "center"],
    ["raven_cemetery", "Raven Hill Cemetery", "ruins", [2185, 7445], "site"],
    ["raven_crossroads", "Raven Crossroads", "crossroads", [2190, 7635], "site"],
    ["willow_orchard", "Willow Orchard", "farm", [1980, 7700], "site"],
    ["mistwood", "Mistwood", "village", [2310, 7485], "center"],
    ["mist_crossroads", "Mistwood Crossroads", "crossroads", [2310, 7615], "site"],
    ["fen_farm", "Cinderfen Farm", "farm", [2315, 7734], "site"],
    ["twilight_grove", "Twilight Grove", "temple", [2480, 7505], "center"],
    ["grove_crossroads", "Grove Crossroads", "crossroads", [2470, 7660], "site"],
    ["ash_quarry", "Greybriar Quarry", "quarry", [2460, 7730], "site"],
    ["darkshire", "Darkshire", "major_site", [2790, 7535], "center"],
    ["bridge_crossroads", "Blackwater Crossroads", "crossroads", [2780, 7415], "site"],
    ["briar_farm", "Briar Hollow", "farm", [2700, 7705], "site"],
    ["ashen_ridge", "Ashen Ridge Camp", "lumber", [2944, 7540], "center"],
    ["ironbark_ruins", "Ironbark Ruins", "ruins", [2890, 7728], "site"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Duskwood`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }

  const road = (from: string, to: string, kind: string, bends: Vec2[] = [], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `duskwood_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("harrow_s_ford", "raven_crossroads", "highway", [[1989, 7582], [2026, 7579], [2046.4, 7569.8], [2071.4, 7564.8], [2088.4, 7564.8], [2125, 7580], [2150, 7613]], "Old Westfall Road");
  world.roads = world.roads.filter((item) => item.id !== "k27_road_ford_east");
  // The old farm lane met the ford road at an unmarked T. It now joins at the named ford.
  const farmLane = world.roads.find((item) => item.id === "k27_road_eastside_2");
  if (farmLane) farmLane.points = [farmLane.points[0], [2005, 7540], [1982, 7563], [1959.4, 7583.8]];
  road("raven_crossroads", "raven_hill", "road", [[2181, 7594], [2169, 7567]]);
  road("raven_hill", "raven_cemetery", "track", [[2151, 7500], [2170, 7469]]);
  road("raven_crossroads", "willow_orchard", "track", [[2174, 7668], [2170, 7716], [2138, 7727], [2116, 7722], [2050, 7701]]);
  road("raven_crossroads", "mist_crossroads", "highway", [[2229, 7621], [2280, 7628]], "Old Forest Road");
  road("mist_crossroads", "mistwood", "road", [[2300, 7564], [2324, 7525]]);
  road("mist_crossroads", "fen_farm", "track", [[2287, 7659], [2289, 7693]]);
  road("mist_crossroads", "grove_crossroads", "highway", [[2367, 7616], [2405, 7647]], "Old Forest Road");
  road("grove_crossroads", "twilight_grove", "track", [[2486, 7627], [2471, 7583], [2470, 7545]]);
  road("grove_crossroads", "ash_quarry", "track", [[2455, 7695]]);
  road("grove_crossroads", "darkshire", "highway", [[2534, 7656], [2580, 7647], [2640, 7622], [2718, 7595], [2755, 7560]], "Old Forest Road");
  road("darkshire", "briar_farm", "road", [[2775, 7596], [2748, 7651]]);
  road("darkshire", "bridge_crossroads", "highway", [[2810, 7493], [2795, 7454]], "Blackwater Road");
  const bridge = world.roads.find((item) => item.id === "k18_road_south_bridge")!;
  bridge.name = "Blackwater Bridge";
  bridge.b = "r_darkshire";
  bridge.points.push([2771, 7362]);
  world.roads.push({
    id: "duskwood_blackwater_approach", name: "Blackwater Road", a: bridge.b, b: bridge.b, kind: "road",
    points: [[2771, 7362], [2766, 7378], [2780, 7415]],
  });
  road("bridge_crossroads", "ashen_ridge", "road", [[2848, 7422], [2891, 7463], [2911, 7510]]);
  road("darkshire", "ashen_ridge", "road", [[2835, 7565], [2883, 7567], [2921, 7554]]);
  road("ashen_ridge", "ironbark_ruins", "track", [[2932, 7602], [2947, 7653], [2911, 7692]]);

  const mountains = (id: string, points: Vec2[]) => (world.features ??= []).push({ id: `duskwood_${id}`, kind: "mountains", points });
  mountains("grove_west", [[2433, 7570], [2405, 7520], [2410, 7480], [2445, 7432], [2485, 7436], [2476, 7465], [2446, 7494], [2446, 7534], [2456, 7562]]);
  mountains("grove_east", [[2497, 7436], [2540, 7442], [2570, 7476], [2568, 7527], [2527, 7589], [2498, 7582], [2525, 7535], [2536, 7493], [2512, 7467]]);
  mountains("south_ridge", [[2339, 7761], [2380, 7741], [2428, 7738], [2435, 7760], [2490, 7758], [2524, 7732], [2600, 7741], [2660, 7767], [2778, 7761], [2852, 7778], [2720, 7787], [2602, 7781], [2490, 7767], [2391, 7782]]);
  mountains("east_ridge", [[3019, 7451], [2974, 7492], [2969, 7556], [2990, 7621], [2967, 7679], [2984, 7748], [3007, 7794], [3000, 7740], [2992, 7685], [3002, 7630], [2992, 7552]]);
  world.features!.push({
    id: "duskwood_blackwater_pool", kind: "lake", name: "Blackwater Pool",
    points: [[2542, 7583], [2557, 7571], [2587, 7575], [2599, 7588], [2589, 7602], [2567, 7608], [2546, 7602]],
  });
  (world.sketches ??= []).push(
    { id: "duskwood_orchard", kind: "grove", pos: [1960, 7691], size: 38 },
    { id: "duskwood_cinderfen", kind: "field", pos: [2330, 7730], size: 37, angle: -14 },
    { id: "duskwood_briar_fields", kind: "field", pos: [2682, 7710], size: 44, angle: 12 },
  );
}
