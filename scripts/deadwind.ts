import { pointInRegion } from "../src/core/geo/geometry";
import type { RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

export function addDeadwind(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_28_ii");
  if (!original) throw new Error("Missing Deadwind Pass outline");
  const [outline] = original.parts;
  const nearest = ([x, z]: Vec2) => outline.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - z);
    return distance(id) < distance(outline[best]) ? index : best;
  }, 0);
  const cut = (id: string, east: Vec2, west: Vec2, bends: Vec2[]) => ({
    east: nearest(east), west: nearest(west),
    inner: bends.map((point, index) => {
      const vertex = `v_deadwind_${id}_${index}`;
      world.vertices[vertex] = point;
      return vertex;
    }),
  });
  const north = cut("watch", [3283, 7491], [2999, 7472], [[3200, 7492], [3139, 7480], [3072, 7493]]);
  const south = cut("karazhan", [3323, 7718], [3007, 7740], [[3210, 7728], [3130, 7705], [3074, 7736]]);
  const districts: RegionDef[] = [
    { id: "r_deadwind_watch", name: "Deadwind Ravine",
      parts: [[...outline.slice(north.west), ...outline.slice(0, north.east + 1), ...north.inner]] },
    { id: original.id, name: "Vice Ravine",
      parts: [[...outline.slice(north.east, south.east + 1), ...south.inner, ...outline.slice(south.west, north.west + 1), ...[...north.inner].reverse()]] },
    { id: "r_karazhan_vale", name: "Karazhan Vale",
      label: [3242, 7735] as Vec2,
      parts: [[...outline.slice(south.east, south.west + 1), ...[...south.inner].reverse()]] },
  ].map((region) => ({ ...region, area: original.area, terrain: "barren" }));
  world.regions.splice(world.regions.indexOf(original), 1, ...districts);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Deadwind Pass";
  area.color = "#95877c";
  world.dataVersion = Math.max(4, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["deadwind_watch", "Deadwind Watch", "watchtower", [3154, 7417], "center"],
    ["deadwind_crossroads", "Deadwind Crossroads", "crossroads", [3115, 7531], "site"],
    ["the_vice", "The Vice", "ruins", [3243, 7627], "center"],
    ["eastwatch_cairn", "Eastwatch Cairn", "watchtower", [3262, 7529], "site"],
    ["karazhan_gate", "Karazhan Gate", "crossroads", [3120, 7727], "site"],
    ["riven_quarry", "Riven Quarry", "quarry", [3081, 7761], "site"],
    ["karazhan", "Karazhan", "major_site", [3155, 7816], "center"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Deadwind Pass`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `deadwind_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("ashen_ridge", "deadwind_crossroads", "pass", [[2971, 7528], [3000, 7513], [3037, 7513], [3061, 7525]], "Deadwind Approach");
  road("deadwind_crossroads", "deadwind_watch", "track", [[3114, 7503], [3131, 7472], [3129, 7442]]);
  road("deadwind_crossroads", "eastwatch_cairn", "track", [[3153, 7517], [3183, 7522], [3214, 7508], [3239, 7516]]);
  road("deadwind_crossroads", "the_vice", "pass", [[3131, 7554], [3156, 7570], [3189, 7563], [3213, 7583], [3228, 7607]], "The Vice Traverse");
  road("deadwind_crossroads", "karazhan_gate", "pass", [[3111, 7573], [3095, 7613], [3111, 7641], [3133, 7665], [3122, 7700]], "Karazhan Road");
  road("the_vice", "karazhan_gate", "track", [[3252, 7655], [3240, 7684], [3201, 7702], [3185, 7723]]);
  road("karazhan_gate", "riven_quarry", "track", [[3116, 7741], [3097, 7746]]);
  road("karazhan_gate", "karazhan", "road", [[3138, 7760], [3151, 7790]], "Karazhan Road");

  // Open the western rock wall where the trail leaves Duskwood.
  const ash = world.features?.find((f) => f.id === "duskwood_east_ridge");
  if (ash) ash.points = [[2970, 7557], [2990, 7621], [2967, 7679], [2984, 7748], [3007, 7794], [3000, 7740], [2992, 7685], [3002, 7630], [2992, 7552]];
  const peaks = (id: string, points: Vec2[]) => (world.features ??= []).push({ id: `deadwind_${id}`, kind: "mountains", points });
  peaks("north_wall", [[3028, 7441], [3073, 7383], [3119, 7335], [3153, 7357], [3224, 7377], [3269, 7416], [3264, 7474], [3220, 7481], [3184, 7442], [3185, 7415], [3151, 7386], [3122, 7400], [3101, 7454], [3053, 7474], [3029, 7490]]);
  peaks("west_escarpment", [[3005, 7552], [3045, 7546], [3071, 7564], [3065, 7604], [3077, 7645], [3104, 7682], [3095, 7713], [3061, 7727], [3030, 7704], [3018, 7634]]);
  peaks("central_spine", [[3142, 7588], [3175, 7591], [3204, 7604], [3206, 7637], [3186, 7657], [3171, 7693], [3145, 7709], [3149, 7672], [3143, 7641], [3124, 7620]]);
  peaks("vice_wall", [[3254, 7549], [3290, 7525], [3301, 7570], [3317, 7604], [3299, 7655], [3309, 7714], [3295, 7787], [3269, 7825], [3249, 7807], [3265, 7768], [3272, 7715], [3264, 7672], [3279, 7632], [3262, 7595]]);
  peaks("south_scarp", [[3054, 7782], [3099, 7789], [3092, 7811], [3125, 7821], [3136, 7830], [3191, 7846], [3220, 7810], [3226, 7774], [3251, 7751], [3252, 7808], [3224, 7831], [3209, 7859], [3146, 7836], [3096, 7821], [3060, 7814]]);
  peaks("ashen_upper_ledge", [[2981, 7492], [2998, 7458], [3024, 7427], [3021, 7456], [3006, 7490]]);
  (world.features ??= []).push(
    { id: "deadwind_inner_ravine", kind: "ridge", name: "Deadwind Gorge", points: [[3136, 7544], [3151, 7552], [3157, 7561], [3145, 7582], [3128, 7606], [3137, 7635], [3160, 7662], [3152, 7696], [3159, 7712]] },
    { id: "deadwind_vice_cliffs", kind: "ridge", points: [[3212, 7596], [3201, 7615], [3200, 7638], [3183, 7664], [3172, 7695]] },
  );
  (world.sketches ??= []).push({ id: "deadwind_karazhan_tower", kind: "spire", pos: [3155, 7812], size: 113 });
}
