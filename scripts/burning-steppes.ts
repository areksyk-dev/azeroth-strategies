import { pointInRegion } from "../src/core/geo/geometry";
import type { RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

export function addBurningSteppes(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_17");
  if (!original) throw new Error("Missing Burning Steppes outline");
  const nearest = (ring: string[], [x, z]: Vec2) => ring.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - z);
    return distance(id) < distance(ring[best]) ? index : best;
  }, 0);
  const arc = (ring: string[], start: number, end: number) => start <= end ? ring.slice(start, end + 1)
    : [...ring.slice(start), ...ring.slice(0, end + 1)];
  const split = (ring: string[], id: string, a: Vec2, b: Vec2, bends: Vec2[]): [string[], string[]] => {
    const start = nearest(ring, a), end = nearest(ring, b);
    const inner = bends.map((point, index) => {
      const vertex = `v_burning_${id}_${index}`;
      world.vertices[vertex] = point;
      return vertex;
    });
    return [[...arc(ring, start, end), ...[...inner].reverse()], [...arc(ring, end, start), ...inner]];
  };
  const [west, rest] = split(original.parts[0], "flamestar", [2672, 6922], [2661, 6668], [[2690, 6825], [2680, 6735]]);
  const [blackrock, east] = split(rest, "blackrock", [3187, 6904], [3329, 6459], [[3150, 6800], [3174, 6680], [3210, 6555]]);
  const [thaurissan, ridges] = split(east, "cinder", [3430, 6936], [3484, 6480], [[3440, 6815], [3448, 6704], [3430, 6588]]);
  const [watch, dreadmaul] = split(ridges, "watch", [3720, 6788], [3440, 6815], [[3626, 6807], [3530, 6795]]);
  const districts: RegionDef[] = [
    { id: "r_burning_flamestar", name: "Flamestar Flats", parts: [west], label: [2401, 6757] as Vec2 },
    { id: original.id, name: "Blackrock Basin", parts: [blackrock], label: [2981, 6669] as Vec2 },
    { id: "r_burning_thaurissan", name: "Thaurissan Wastes", parts: [thaurissan], label: [3320, 6717] as Vec2 },
    { id: "r_burning_dreadmaul", name: "Dreadmaul Ridge", parts: [dreadmaul], label: [3504, 6627] as Vec2 },
    { id: "r_burning_morgans_vigil", name: "Southern Watch", parts: [watch], label: [3527, 6885] as Vec2 },
  ].map((region) => ({ ...region, area: original.area, terrain: "volcanic" }));
  world.regions.splice(world.regions.indexOf(original), 1, ...districts);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Burning Steppes";
  area.color = "#67615b";
  world.dataVersion = Math.max(8, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["flamestar_post", "Flamestar Post", "watchtower", [2548, 6752], "center"],
    ["blackrock_altar", "Blackrock Altar of Storms", "temple", [2468, 6776], "site"],
    ["whelping_downs", "The Whelping Downs", "ruins", [2556, 6865], "site"],
    ["blackrock_mountain", "Blackrock Mountain", "major_site", [2830, 6801], "center"],
    ["blackrock_stronghold", "Blackrock Stronghold", "watchtower", [3020, 6746], "site"],
    ["black_tooth_hovel", "Black Tooth Hovel", "village", [3040, 6855], "site"],
    ["blackrock_crossroads", "Blackrock Crossroads", "crossroads", [2870, 6877], "site"],
    ["cinder_crossroads", "Cinder Crossroads", "crossroads", [3180, 6792], "site"],
    ["chiselgrip", "Chiselgrip", "quarry", [3272, 6795], "center"],
    ["flame_crest", "Flame Crest", "watchtower", [3298, 6568], "site"],
    ["thaurissan_ruins", "Ruins of Thaurissan", "ruins", [3370, 6652], "site"],
    ["dreadmaul_rock", "Dreadmaul Rock", "mine", [3510, 6718], "center"],
    ["slither_rock", "Slither Rock", "ruins", [3662, 6762], "site"],
    ["morgans_vigil", "Morgan’s Vigil", "watchtower", [3579, 6842], "center"],
    ["ember_crossroads", "Ember Crossroads", "crossroads", [3485, 6849], "site"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Burning Steppes`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `burning_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("northwatch_camp", "morgans_vigil", "pass", [[3659, 6901], [3649, 6871], [3617, 6854]], "Ashen Pass");
  road("morgans_vigil", "ember_crossroads", "highway", [[3526, 6842]], "Cinder Road");
  road("ember_crossroads", "chiselgrip", "highway", [[3439, 6879], [3391, 6882], [3333, 6841]], "Cinder Road");
  road("ember_crossroads", "dreadmaul_rock", "track", [[3480, 6804], [3493, 6765]]);
  road("chiselgrip", "dreadmaul_rock", "road", [[3340, 6787], [3410, 6761], [3464, 6742]], "Dreadmaul Trail");
  road("dreadmaul_rock", "slither_rock", "track", [[3550, 6739], [3597, 6752], [3636, 6746]]);
  road("chiselgrip", "cinder_crossroads", "highway", [[3222, 6778]], "Cinder Road");
  road("chiselgrip", "thaurissan_ruins", "track", [[3325, 6753], [3354, 6700]]);
  road("cinder_crossroads", "flame_crest", "pass", [[3199, 6739], [3215, 6679], [3260, 6627]], "Flame Crest Pass");
  road("flame_crest", "thaurissan_ruins", "track", [[3309, 6594], [3302, 6621], [3286, 6649], [3334, 6668], [3358, 6665]]);
  road("cinder_crossroads", "black_tooth_hovel", "highway", [[3144, 6823], [3102, 6854]], "Cinder Road");
  road("black_tooth_hovel", "blackrock_stronghold", "road", [[3058, 6814], [3030, 6775]]);
  road("black_tooth_hovel", "blackrock_crossroads", "highway", [[2998, 6870], [2942, 6883]], "Cinder Road");
  road("blackrock_crossroads", "blackrock_mountain", "pass", [[2843, 6850], [2819, 6829]], "Blackrock Ascent");
  road("blackrock_crossroads", "flamestar_post", "highway", [[2764, 6861], [2688, 6826], [2613, 6785]], "Cinder Road");
  road("flamestar_post", "blackrock_altar", "track", [[2516, 6759], [2488, 6777]]);
  road("flamestar_post", "whelping_downs", "track", [[2570, 6791], [2588, 6825]]);

  const peaks = (id: string, points: Vec2[]) => (world.features ??= []).push({ id: `burning_${id}`, kind: "mountains", points });
  peaks("western_wall", [[2310, 6720], [2399, 6717], [2592, 6716], [2648, 6696], [2704, 6685], [2743, 6693], [2717, 6727], [2658, 6734], [2587, 6740], [2458, 6740], [2374, 6774]]);
  peaks("blackrock_north_wall", [[2765, 6568], [2807, 6567], [2883, 6558], [2969, 6513], [3034, 6490], [3095, 6475], [3159, 6424], [3181, 6362], [3203, 6404], [3190, 6466], [3143, 6517], [3067, 6543], [2983, 6559], [2942, 6601], [2852, 6619]]);
  peaks("flame_crest_wall", [[3241, 6415], [3305, 6461], [3368, 6472], [3423, 6501], [3479, 6503], [3521, 6540], [3544, 6601], [3538, 6632], [3504, 6622], [3480, 6569], [3428, 6568], [3343, 6507], [3272, 6490]]);
  peaks("southwest_wall", [[2518, 6874], [2576, 6871], [2650, 6866], [2700, 6878], [2755, 6895], [2804, 6919], [2752, 6925], [2694, 6921], [2641, 6931], [2591, 6953], [2554, 6952], [2535, 6927]]);
  peaks("ashstep_south_wall", [[2888, 6923], [2940, 6924], [3012, 6934], [3072, 6900], [3127, 6875], [3175, 6867], [3228, 6855], [3269, 6870], [3245, 6893], [3185, 6896], [3125, 6937], [3070, 6966], [3018, 6988], [2964, 6981], [2905, 6955]]);
  peaks("vigil_south_wall", [[3324, 6890], [3374, 6903], [3415, 6902], [3466, 6868], [3519, 6862], [3552, 6863], [3550, 6887], [3497, 6889], [3440, 6926], [3373, 6928], [3334, 6915]]);
  peaks("eastern_wall", [[3543, 6650], [3587, 6678], [3592, 6728], [3668, 6722], [3728, 6702], [3767, 6718], [3733, 6765], [3695, 6819], [3663, 6829], [3640, 6812], [3651, 6784], [3684, 6752], [3625, 6752], [3571, 6712]]);
  peaks("blackrock_scree", [[2787, 6734], [2824, 6721], [2871, 6738], [2870, 6766], [2846, 6768], [2824, 6752], [2783, 6769], [2747, 6804], [2733, 6786]]);
  const lava = (id: string, points: Vec2[], width?: number, holes?: Vec2[][]) =>
    (world.features ??= []).push({ id: `burning_${id}`, kind: "lava", points, width, holes });
  lava("blackrock_west_pool", [[2690, 6744], [2711, 6725], [2744, 6722], [2763, 6731], [2775, 6753], [2771, 6784], [2755, 6807], [2732, 6826], [2704, 6824], [2688, 6806], [2678, 6775]], undefined,
    [[[2708, 6763], [2728, 6751], [2744, 6768], [2738, 6792], [2719, 6798], [2705, 6784]]]);
  lava("blackrock_east_pool", [[2882, 6759], [2909, 6737], [2930, 6741], [2951, 6769], [2959, 6799], [2946, 6832], [2923, 6848], [2894, 6843], [2872, 6824], [2874, 6792]], undefined,
    [[[2908, 6789], [2929, 6782], [2943, 6799], [2930, 6825], [2911, 6824], [2903, 6810]]]);
  lava("blackrock_vent", [[2808, 6633], [2799, 6665], [2802, 6691], [2793, 6706], [2766, 6715], [2755, 6745]], 13);
  lava("blackrock_outflow", [[2951, 6797], [2968, 6816], [2987, 6818], [3007, 6803], [3038, 6800]], 10);
  lava("flame_crest_vein", [[3342, 6537], [3335, 6567], [3341, 6587], [3363, 6588], [3382, 6601], [3399, 6598]], 8);
  lava("flame_crest_branch", [[3341, 6587], [3324, 6608], [3317, 6632], [3294, 6642]], 6);
  lava("dreadmaul_bed", [[3465, 6659], [3492, 6646], [3519, 6652], [3531, 6673], [3525, 6692], [3499, 6696], [3478, 6683]]);
  lava("dreadmaul_vein", [[3524, 6684], [3545, 6696], [3563, 6690], [3586, 6709], [3605, 6708]], 8);
  (world.features ??= []).push(
    { id: "burning_ash_crack", kind: "ridge", points: [[3201, 6746], [3180, 6734], [3150, 6737], [3139, 6717], [3110, 6709]] },
    { id: "burning_thaurissan_cliffs", kind: "ridge", points: [[3313, 6714], [3303, 6698], [3280, 6684], [3259, 6694], [3239, 6682]] },
  );
  (world.sketches ??= []).push(
    { id: "burning_blackrock_massif", kind: "volcano", pos: [2830, 6802], size: 257 },
    { id: "burning_stronghold", kind: "fort", pos: [3020, 6742], size: 63 },
    { id: "burning_morgans_vigil", kind: "tower", pos: [3579, 6837], size: 52 },
  );
}
