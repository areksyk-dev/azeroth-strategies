import { pointInRegion } from "../src/core/geo/geometry";
import type { FeatureDef, RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

const AREA = "a_region_28_iii";
const ORIGINAL_AREAS = new Set([AREA, "a_region_29_ii", "a_region_30_iii"]);

export function addStranglethorn(world: WorldDef) {
  const [west, east, cape] = ["r_region_28_iii", "r_region_29_ii", "r_region_30_iii"].map((id) => {
    const region = world.regions.find((item) => item.id === id);
    if (!region) throw new Error(`Missing Stranglethorn outline: ${id}`);
    return region;
  });
  const nearest = (ring: string[], position: Vec2) => {
    const distance = (id: string) => Math.hypot(world.vertices[id][0] - position[0], world.vertices[id][1] - position[1]);
    return ring.reduce((best, id, index) => distance(id) < distance(ring[best]) ? index : best, 0);
  };
  const arc = (ring: string[], start: number, end: number) => start <= end
    ? ring.slice(start, end + 1)
    : [...ring.slice(start), ...ring.slice(0, end + 1)];
  const shore = (region: RegionDef, from: Vec2, to: Vec2) => {
    const [ring] = region.parts;
    return arc(ring, nearest(ring, from), nearest(ring, to)).map((id) => world.vertices[id]);
  };
  const addVertices = (id: string, points: Vec2[]) => points.map((point, index) => {
    const vertex = `v_stv_${id}_${index}`;
    world.vertices[vertex] = point;
    return vertex;
  });
  const split = (ring: string[], id: string, from: Vec2, to: Vec2, bends: Vec2[]): [string[], string[]] => {
    const start = nearest(ring, from), end = nearest(ring, to);
    const inner = addVertices(id, bends);
    return [[...arc(ring, start, end), ...[...inner].reverse()], [...arc(ring, end, start), ...inner]];
  };

  const [gromgol, rebel] = split(west.parts[0], "north_coast", [2573, 8013], [1989, 7973], [[2414, 7958], [2205, 7891]]);
  const [lowlands, zul] = split(east.parts[0], "eastern_ridge", [3235, 8276], [2474, 7772], [[2990, 8077], [2754, 7988], [2651, 7878]]);
  const [arena, moshogg] = split(lowlands, "arena_basin", [3049, 8530], [2557, 8171], [[2890, 8385], [2720, 8235]]);
  const [bay, capeTrail] = split(cape.parts[0], "southern_cape", [2667, 8616], [2179, 8638], [[2490, 8625], [2328, 8662]]);
  const reef: Vec2[] = [[1847, 8056], [1863, 8027], [1892, 8019], [1915, 8031], [1924, 8061], [1908, 8090], [1879, 8100], [1848, 8080]];
  const island: Vec2[] = [[2478, 8900], [2508, 8872], [2540, 8873], [2559, 8888], [2577, 8870], [2608, 8885], [2622, 8927], [2607, 8971], [2572, 9002], [2527, 9005], [2486, 8978], [2470, 8944]];
  const districts: RegionDef[] = [
    { id: west.id, name: "Grom’gol Coast", parts: [gromgol] },
    { id: "r_rebel_stockade", name: "Northern Jungle", parts: [rebel] },
    { id: east.id, name: "Nazferiti Lowlands", parts: [moshogg] },
    { id: "r_zul_gurub", name: "Zul’Gurub Uplands", parts: [zul] },
    { id: "r_gurubashi_basin", name: "Gurubashi Basin", parts: [arena] },
    { id: cape.id, name: "Booty Bay Coast", parts: [bay] },
    { id: "r_cape_trail", name: "Cape of Stranglethorn", parts: [capeTrail] },
    { id: "r_vile_reef", name: "The Vile Reef", parts: [addVertices("reef", reef)] },
    { id: "r_southwatch_isle", name: "Southwatch Isle", parts: [addVertices("isle", island)] },
  ].map((region) => ({ ...region, area: AREA, terrain: "jungle" }));
  world.regions = world.regions.filter((region) => !ORIGINAL_AREAS.has(region.area ?? "")).concat(districts);
  world.areas = world.areas.filter((area) => !ORIGINAL_AREAS.has(area.id) || area.id === AREA);
  const area = world.areas.find((item) => item.id === AREA)!;
  area.name = "Stranglethorn Vale";
  area.color = "#687f4b";
  world.dataVersion = Math.max(3, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["gromgol", "Grom’gol Base Camp", "port", [2077, 7985], "center"],
    ["jungle_survey", "Rebel Stockade", "village", [2148, 7814], "center"],
    ["kurzen_watch", "Kurzen Watch", "watchtower", [2266, 7830], "site"],
    ["nazferiti", "Nazferiti Landing", "village", [2647, 8017], "center"],
    ["northern_crossroads", "Northern Crossroads", "crossroads", [2448, 7873], "site"],
    ["nazferiti_crossroads", "Nazferiti Crossroads", "crossroads", [2560, 8038], "site"],
    ["moshogg", "Mosh’Ogg Ogre Mound", "mine", [2905, 8219], "site"],
    ["zul_gurub", "Zul’Gurub", "temple", [3075, 7929], "center"],
    ["zul_gate", "Zul’Gurub Gate", "watchtower", [2875, 7959], "site"],
    ["gurubashi_arena", "Gurubashi Arena", "ruins", [2567, 8355], "center"],
    ["arena_crossroads", "Arena Crossroads", "crossroads", [2670, 8331], "site"],
    ["verdant_ford", "Verdant Ford", "crossroads", [2454, 8489], "site"],
    ["cape_jungle_camp", "Cape Trail Camp", "lumber", [2326, 8475], "center"],
    ["cape_crossroads", "Cape Crossroads", "crossroads", [2305, 8736], "site"],
    ["booty_bay", "Booty Bay", "port", [2266, 8931], "center"],
    ["tidewatch", "Tidewatch Bluff", "watchtower", [2413, 8759], "site"],
    ["vile_reef", "The Vile Reef", "ruins", [1886, 8058], "center"],
    ["southwatch", "Southwatch Landing", "port", [2512, 8937], "center"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Stranglethorn`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `stv_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("ash_quarry", "northern_crossroads", "pass", [[2465, 7751], [2457, 7777], [2473, 7793], [2456, 7830]], "Greybriar Pass");
  road("northern_crossroads", "kurzen_watch", "track", [[2388, 7846], [2330, 7836]]);
  road("kurzen_watch", "jungle_survey", "track", [[2208, 7822]]);
  road("jungle_survey", "gromgol", "road", [[2118, 7861], [2084, 7907], [2089, 7937]], "Grom’gol Trail");
  road("northern_crossroads", "nazferiti_crossroads", "highway", [[2510, 7888], [2526, 7927], [2508, 7961], [2538, 7997]], "Jungle Trade Road");
  road("nazferiti_crossroads", "gromgol", "road", [[2480, 8047], [2392, 8036], [2318, 8018], [2240, 7990], [2168, 8007]], "Grom’gol Trail");
  road("nazferiti_crossroads", "nazferiti", "road", [[2607, 8028]]);
  road("nazferiti", "zul_gate", "track", [[2704, 8022], [2763, 7991], [2812, 7964]]);
  road("zul_gate", "zul_gurub", "pass", [[2913, 7970], [2983, 7963], [3021, 7947]], "Zul’Gurub Pass");
  road("nazferiti_crossroads", "arena_crossroads", "highway", [[2600, 8085], [2618, 8147], [2596, 8209], [2627, 8268]], "Jungle Trade Road");
  road("arena_crossroads", "moshogg", "track", [[2742, 8305], [2801, 8274], [2846, 8258]]);
  road("arena_crossroads", "gurubashi_arena", "road", [[2616, 8334]]);
  road("gurubashi_arena", "verdant_ford", "highway", [[2540, 8400], [2517, 8439], [2498, 8470]], "Jungle Trade Road");
  road("verdant_ford", "cape_jungle_camp", "road", [[2387, 8496], [2345, 8490]]);
  road("verdant_ford", "cape_crossroads", "highway", [[2425, 8556], [2390, 8612], [2344, 8668], [2318, 8703]], "Jungle Trade Road");
  road("cape_crossroads", "tidewatch", "track", [[2359, 8730], [2389, 8741]]);
  road("cape_crossroads", "booty_bay", "highway", [[2275, 8785], [2270, 8836], [2292, 8870], [2278, 8903]], "Jungle Trade Road");
  road("gromgol", "vile_reef", "sea", [[2020, 7994], [1974, 8026], [1945, 8052]], "Vile Reef Passage");
  road("booty_bay", "southwatch", "sea", [[2231, 8932], [2188, 8940], [2148, 8990], [2187, 9035], [2263, 9054], [2394, 9040], [2445, 8982]], "Southwatch Ferry");

  // Open the saddle in the southern Duskwood ridge and leave rocky flanks on either side.
  const ridge = world.features?.find((item) => item.id === "duskwood_south_ridge");
  if (ridge) ridge.points = [[2486, 7756], [2524, 7732], [2600, 7741], [2660, 7767], [2778, 7761], [2852, 7778], [2720, 7787], [2602, 7781], [2500, 7771]];
  const feature = (id: string, kind: FeatureDef["kind"], points: Vec2[], extra: Pick<FeatureDef, "width" | "holes" | "name"> = {}) =>
    (world.features ??= []).push({ id: `stv_${id}`, kind, points, ...extra });
  feature("west_pass_ridge", "mountains", [[2339, 7761], [2380, 7741], [2428, 7738], [2437, 7775], [2391, 7782]]);
  feature("upper_jungle_ridge", "mountains", [[2439, 7804], [2431, 7833], [2410, 7862], [2370, 7861], [2338, 7881], [2326, 7863], [2362, 7832], [2390, 7816]]);
  feature("east_pass_ridge", "mountains", [[2493, 7799], [2534, 7791], [2577, 7803], [2612, 7823], [2598, 7846], [2549, 7844], [2515, 7832]]);
  feature("nazferiti_lake", "lake", [[2393, 7902], [2415, 7891], [2445, 7905], [2460, 7933], [2463, 7968], [2487, 7980], [2483, 8006], [2458, 8018], [2429, 8006], [2422, 7979], [2405, 7956], [2387, 7949], [2382, 7929]], { name: "Lake Nazferiti" });
  feature("nazferiti_outlet", "river", [[2429, 8004], [2409, 8023], [2386, 8037], [2356, 8059], [2310, 8067], [2254, 8068], [2202, 8078]], { name: "Nazferiti River", width: 9 });
  feature("zul_lagoon", "lake", [[3001, 7874], [3021, 7853], [3072, 7857], [3095, 7870], [3139, 7875], [3159, 7898], [3130, 7918], [3092, 7909], [3063, 7915], [3034, 7907]], { name: "Zul’Gurub Lagoon", holes: [[[3055, 7878], [3075, 7869], [3097, 7878], [3102, 7892], [3082, 7900], [3061, 7895]]] });
  feature("zul_east_ridge", "mountains", [[3030, 7836], [3087, 7837], [3149, 7864], [3191, 7895], [3183, 7960], [3195, 8035], [3171, 8110], [3126, 8125], [3138, 8034], [3157, 7994], [3144, 7928], [3153, 7905], [3126, 7881], [3074, 7852], [3023, 7863]]);
  feature("zul_south_ridge", "mountains", [[2938, 7990], [2991, 7986], [3052, 7976], [3112, 7959], [3149, 7969], [3149, 8006], [3092, 8018], [3051, 8016], [3010, 8038], [2951, 8031], [2927, 8010]]);
  feature("moshogg_ridge", "mountains", [[2824, 8070], [2873, 8077], [2911, 8099], [2974, 8108], [3099, 8106], [3135, 8159], [3150, 8243], [3137, 8334], [3087, 8392], [3049, 8469], [2954, 8523], [2894, 8517], [2913, 8461], [2962, 8423], [2964, 8369], [3044, 8319], [3071, 8264], [3037, 8202], [3018, 8166], [2902, 8157], [2865, 8171], [2792, 8120]]);
  feature("cape_ridges", "mountains", [[2506, 8540], [2586, 8530], [2631, 8567], [2581, 8634], [2531, 8695], [2500, 8770], [2463, 8825], [2426, 8885], [2376, 8934], [2344, 8923], [2342, 8884], [2390, 8845], [2440, 8811], [2458, 8743], [2481, 8700], [2469, 8645], [2508, 8600]]);
  feature("verdant_run", "river", [[2670, 8521], [2618, 8500], [2579, 8508], [2542, 8504], [2503, 8499], [2481, 8489], [2454, 8489], [2426, 8471], [2398, 8442], [2348, 8431], [2294, 8420], [2259, 8398]], { width: 8 });
  const coast = [
    ...shore(east, [3280, 8415], [2723, 8616]),
    ...shore(cape, [2723, 8616], [2302, 8241]).slice(1),
    ...shore(west, [2302, 8241], [1691, 7737]).slice(1),
  ];
  feature("south_seas", "sea", [...coast, [1534, 7764], [1270, 7924], [1160, 8530], [1310, 9065], [3880, 9065], [3760, 8675], [3505, 8504]], { name: "The South Seas", holes: [reef, island] });
  feature("booty_bay_inlet", "lake", [[2183, 8871], [2216, 8886], [2247, 8907], [2245, 8935], [2257, 8957], [2241, 8982], [2220, 8978], [2196, 8947], [2184, 8915]], { name: "Booty Bay Inlet" });
  (world.sketches ??= []).push(
    { id: "stv_gromgol_harbor", kind: "harbor", pos: [2077, 7981], size: 60 },
    { id: "stv_booty_bay_harbor", kind: "harbor", pos: [2266, 8927], size: 92, angle: -14 },
    { id: "stv_zul_terraces", kind: "terrace", pos: [3075, 7925], size: 91 },
    { id: "stv_gurubashi_stands", kind: "arena", pos: [2567, 8351], size: 90, angle: 12 },
  );
}
