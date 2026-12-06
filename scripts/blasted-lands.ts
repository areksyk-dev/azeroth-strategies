import { pointInRegion } from "../src/core/geo/geometry";
import type { FeatureDef, RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

export function addBlastedLands(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_30_ii");
  if (!original) throw new Error("Missing Blasted Lands outline");
  const nearest = (ring: string[], [x, z]: Vec2) => ring.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - z);
    return distance(id) < distance(ring[best]) ? index : best;
  }, 0);
  const arc = (ring: string[], start: number, end: number) => start <= end ? ring.slice(start, end + 1)
    : [...ring.slice(start), ...ring.slice(0, end + 1)];
  const split = (ring: string[], id: string, a: Vec2, b: Vec2, bends: Vec2[]): [string[], string[]] => {
    const start = nearest(ring, a), end = nearest(ring, b);
    const inner = bends.map((point, index) => {
      const vertex = `v_blasted_${id}_${index}`;
      world.vertices[vertex] = point;
      return vertex;
    });
    return [[...arc(ring, start, end), ...[...inner].reverse()], [...arc(ring, end, start), ...inner]];
  };
  const [lower, north] = split(original.parts[0], "scarp", [3857, 7965], [3208, 7869], [[3700, 7912], [3550, 7867], [3390, 7864]]);
  const [nethergarde, dreadmaul] = split(north, "north", [3556, 7579], [3550, 7867], [[3569, 7679], [3584, 7788]]);
  const [forest, wastes] = split(lower, "forest", [3430, 8364], [3390, 7864], [[3480, 8298], [3434, 8162], [3450, 8025]]);
  const [reach, portal] = split(wastes, "reach", [3824, 8204], [3434, 8162], [[3660, 8210], [3552, 8164]]);
  const districts: RegionDef[] = [
    { id: "r_blasted_dreadmaul", name: "Dreadmaul Highlands", terrain: "blasted", parts: [dreadmaul], label: [3438, 7655] as Vec2 },
    { id: "r_blasted_nethergarde", name: "Nethergarde", terrain: "blasted", parts: [nethergarde], label: [3741, 7851] as Vec2 },
    { id: original.id, name: "Dark Portal Basin", terrain: "blasted", parts: [portal], label: [3665, 7937] as Vec2 },
    { id: "r_blasted_red_reaches", name: "The Red Reaches", terrain: "blasted", parts: [reach] },
    { id: "r_blasted_tainted_forest", name: "The Tainted Forest", terrain: "tainted", parts: [forest] },
  ].map((region) => ({ ...region, area: original.area }));
  world.regions.splice(world.regions.indexOf(original), 1, ...districts);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Blasted Lands";
  area.color = "#a45b40";
  world.dataVersion = Math.max(6, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["dreadmaul_hold", "Dreadmaul Hold", "watchtower", [3425, 7710], "center"],
    ["altar_of_storms", "Altar of Storms", "temple", [3343, 7794], "site"],
    ["ashborder_crossroads", "Ashborder Crossroads", "crossroads", [3530, 7733], "site"],
    ["dreadmaul_crossroads", "Dreadmaul Crossroads", "crossroads", [3535, 7850], "site"],
    ["nethergarde_keep", "Nethergarde Keep", "major_site", [3684, 7740], "center"],
    ["nethergarde_crossroads", "Nethergarde Crossroads", "crossroads", [3635, 7805], "site"],
    ["dreadmaul_post", "Dreadmaul Post", "village", [3502, 7940], "site"],
    ["portal_crossroads", "Portal Crossroads", "crossroads", [3600, 7995], "site"],
    ["dark_portal", "The Dark Portal", "major_site", [3697, 8030], "center"],
    ["tainted_grove", "Ashroot Grove", "ruins", [3305, 8078], "center"],
    ["sunveil_excursion", "Sunveil Excursion", "village", [3487, 8203], "site"],
    ["red_reaches", "Redreach Lookout", "watchtower", [3715, 8244], "center"],
    ["surwich", "Surwich", "port", [3392, 8368], "site"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Blasted Lands`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `blasted_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("stonard", "ashborder_crossroads", "pass", [[3554, 7573], [3534, 7610], [3525, 7668]], "Ashborder Pass");
  road("the_vice", "altar_of_storms", "pass", [[3282, 7650], [3319, 7707], [3330, 7751]], "Storms Pass");
  road("ashborder_crossroads", "dreadmaul_hold", "track", [[3477, 7709]]);
  road("dreadmaul_hold", "altar_of_storms", "track", [[3382, 7730], [3372, 7761]]);
  road("ashborder_crossroads", "nethergarde_crossroads", "road", [[3592, 7772]]);
  road("nethergarde_crossroads", "nethergarde_keep", "road", [[3669, 7764]]);
  road("ashborder_crossroads", "dreadmaul_crossroads", "road", [[3520, 7794], [3523, 7827]]);
  road("nethergarde_crossroads", "portal_crossroads", "highway", [[3635, 7855], [3615, 7898], [3611, 7955]], "Portal Road");
  road("dreadmaul_crossroads", "dreadmaul_post", "road", [[3505, 7893]]);
  road("dreadmaul_crossroads", "altar_of_storms", "track", [[3470, 7835], [3413, 7808]]);
  road("dreadmaul_post", "portal_crossroads", "road", [[3551, 7950], [3578, 7966]]);
  road("dreadmaul_post", "tainted_grove", "pass", [[3427, 7976], [3368, 7998], [3324, 8007], [3310, 8040]], "Ashroot Pass");
  road("portal_crossroads", "dark_portal", "highway", [[3647, 8007]], "Portal Road");
  road("portal_crossroads", "sunveil_excursion", "road", [[3565, 8036], [3556, 8100], [3516, 8156]]);
  road("dark_portal", "red_reaches", "track", [[3753, 8075], [3743, 8157], [3731, 8210]]);
  road("sunveil_excursion", "red_reaches", "road", [[3558, 8217], [3617, 8225]]);
  road("sunveil_excursion", "surwich", "track", [[3440, 8248], [3417, 8292]]);
  road("tainted_grove", "surwich", "track", [[3321, 8128], [3356, 8211], [3358, 8270]]);

  const swampRim = world.features?.find((f) => f.id === "sos_south_rim");
  if (swampRim) swampRim.points = [[3374, 7560], [3411, 7549], [3453, 7556], [3503, 7560], [3530, 7559], [3529, 7576], [3486, 7575], [3401, 7588], [3356, 7597]];
  const feature = (id: string, kind: FeatureDef["kind"], points: Vec2[], extra: Pick<FeatureDef, "width" | "name"> = {}) =>
    (world.features ??= []).push({ id: `blasted_${id}`, kind, points, ...extra });
  feature("northern_rim", "mountains", [[3380, 7623], [3423, 7599], [3491, 7596], [3519, 7597], [3516, 7622], [3466, 7665], [3417, 7670], [3367, 7656]]);
  feature("nethergarde_rim", "mountains", [[3562, 7602], [3636, 7605], [3705, 7628], [3755, 7666], [3795, 7704], [3797, 7752], [3767, 7775], [3738, 7728], [3712, 7679], [3647, 7652], [3582, 7655]]);
  feature("western_scarp", "mountains", [[3333, 7723], [3350, 7739], [3335, 7782], [3328, 7826], [3374, 7855], [3423, 7874], [3434, 7930], [3408, 7974], [3378, 7993], [3335, 8005], [3293, 7978], [3272, 7929], [3281, 7880], [3299, 7841]]);
  feature("ashroot_ridges", "mountains", [[3259, 7981], [3283, 8027], [3277, 8074], [3251, 8156], [3267, 8216], [3317, 8274], [3317, 8310], [3285, 8305], [3240, 8252], [3228, 8179], [3234, 8052]]);
  feature("portal_west_ring", "mountains", [[3540, 8009], [3581, 8024], [3592, 8051], [3641, 8080], [3665, 8102], [3646, 8136], [3605, 8128], [3576, 8104], [3548, 8058], [3529, 8041]]);
  feature("portal_east_ring", "mountains", [[3780, 7911], [3824, 7930], [3839, 7986], [3828, 8038], [3795, 8077], [3782, 8114], [3758, 8180], [3748, 8171], [3767, 8111], [3774, 8059], [3797, 8018], [3782, 7972], [3760, 7947]]);
  feature("south_cliffs", "mountains", [[3440, 8300], [3481, 8270], [3526, 8282], [3571, 8290], [3611, 8280], [3664, 8275], [3695, 8272], [3701, 8302], [3663, 8310], [3594, 8311], [3528, 8311], [3480, 8334], [3430, 8345]]);
  feature("ashroot_mere", "lake", [[3321, 8020], [3337, 8011], [3358, 8018], [3380, 8043], [3375, 8070], [3353, 8085], [3333, 8072], [3322, 8054]], { name: "Ashroot Mere" });
  feature("surwich_inlet", "river", [[3386, 8382], [3401, 8365], [3415, 8340], [3410, 8321], [3428, 8297]], { width: 10 });
  feature("portal_crater", "ridge", [[3638, 8020], [3651, 7995], [3684, 7984], [3720, 7991], [3744, 8014], [3741, 8053], [3722, 8076], [3688, 8084], [3657, 8066], [3641, 8047]]);
  feature("dreadmaul_fissure", "ridge", [[3441, 7935], [3453, 7907], [3472, 7889], [3473, 7867], [3492, 7853]]);
  feature("nethergarde_breaks", "ridge", [[3746, 7806], [3728, 7828], [3722, 7851], [3701, 7864], [3695, 7892]]);
  feature("redreach_breaks", "ridge", [[3698, 8175], [3670, 8166], [3642, 8169], [3625, 8183], [3598, 8182]]);
  (world.sketches ??= []).push(
    { id: "blasted_dark_portal", kind: "portal", pos: [3697, 8026], size: 108 },
    { id: "blasted_nethergarde_keep", kind: "fort", pos: [3684, 7736], size: 87 },
    { id: "blasted_surwich_wharf", kind: "harbor", pos: [3392, 8364], size: 51, angle: -14 },
  );
}
