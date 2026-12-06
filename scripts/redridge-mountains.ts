import { pointInRegion } from "../src/core/geo/geometry";
import type { FeatureDef, RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

export function addRedridgeMountains(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_26");
  if (!original) throw new Error("Missing Redridge Mountains outline");
  const nearest = (ring: string[], [x, z]: Vec2) => ring.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - z);
    return distance(id) < distance(ring[best]) ? index : best;
  }, 0);
  const arc = (ring: string[], start: number, end: number) => start <= end ? ring.slice(start, end + 1)
    : [...ring.slice(start), ...ring.slice(0, end + 1)];
  const split = (ring: string[], id: string, a: Vec2, b: Vec2, bends: Vec2[]): [string[], string[]] => {
    const start = nearest(ring, a), end = nearest(ring, b);
    const inner = bends.map((point, index) => {
      const vertex = `v_redridge_${id}_${index}`;
      world.vertices[vertex] = point;
      return vertex;
    });
    return [[...arc(ring, start, end), ...[...inner].reverse()], [...arc(ring, end, start), ...inner]];
  };
  const [west, rest] = split(original.parts[0], "lakeshire", [3264, 7375], [3187, 6904], [[3260, 7242], [3220, 7150], [3200, 7010]]);
  const [everstill, east] = split(rest, "everstill", [3479, 7303], [3430, 6936], [[3510, 7240], [3494, 7135], [3450, 7042]]);
  const [ilgalar, highlands] = split(east, "ilgalar", [3886, 7062], [3634, 7290], [[3756, 7082], [3714, 7194]]);
  const [stonewatch, north] = split(highlands, "north", [3870, 6973], [3450, 7042], [[3710, 6996], [3590, 7015]]);

  const regions: RegionDef[] = [
    { id: "r_redridge_lakeshire", name: "Lakeshire Foothills", parts: [west], label: [3107, 7055] as Vec2 },
    { id: original.id, name: "Everstill Vale", parts: [everstill], label: [3273, 7054] as Vec2 },
    { id: "r_redridge_stonewatch", name: "Stonewatch Hills", parts: [stonewatch], label: [3603, 7060] as Vec2 },
    { id: "r_redridge_ilgalar", name: "Ilgalar Heights", parts: [ilgalar], label: [3824, 7125] as Vec2 },
    { id: "r_redridge_northwatch", name: "Northwatch Ridge", parts: [north] },
  ].map((region) => ({ ...region, area: original.area, terrain: "redridge" }));
  world.regions.splice(world.regions.indexOf(original), 1, ...regions);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Redridge Mountains";
  area.color = "#bd995d";
  world.dataVersion = Math.max(7, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["lakeshire", "Lakeshire", "major_site", [3140, 7095], "center"],
    ["lakeshire_crossroads", "Lakeshire Crossroads", "crossroads", [3131, 7225], "site"],
    ["everstill_crossroads", "Everstill Crossroads", "crossroads", [3320, 7072], "site"],
    ["highland_trailhead", "Highland Trailhead", "watchtower", [3310, 6990], "site"],
    ["everstill_landing", "Everstill Landing", "port", [3335, 7252], "center"],
    ["stonewatch_keep", "Stonewatch Keep", "major_site", [3590, 7154], "center"],
    ["stonewatch_crossroads", "Stonewatch Crossroads", "crossroads", [3525, 7248], "site"],
    ["ilgalar_tower", "Tower of Ilgalar", "watchtower", [3778, 7170], "center"],
    ["renders_valley", "Render’s Valley", "farm", [3725, 7240], "site"],
    ["northwatch_camp", "Northwatch Camp", "watchtower", [3650, 6929], "center"],
    ["redridge_east_crossroads", "East Ridge Crossroads", "crossroads", [3684, 7102], "site"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = regions.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Redridge Mountains`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `redridge_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  const elwynnRoad = world.roads.find((item) => item.id === "k18_road_east_edge")!;
  elwynnRoad.name = "Eastvale Road";
  const lakeshireJunction = world.settlements.find((s) => s.id === "s_lakeshire_crossroads")!;
  elwynnRoad.b = lakeshireJunction.region;
  elwynnRoad.points.splice(-1, 1, [3096, 7217], lakeshireJunction.pos);

  road("lakeshire_crossroads", "lakeshire", "highway", [[3115, 7181], [3121, 7130]], "Lakeshire Road");
  road("lakeshire", "everstill_crossroads", "road", [[3180, 7082], [3258, 7093], [3290, 7074]], "North Shore Trail");
  road("everstill_crossroads", "highland_trailhead", "pass", [[3319, 7030]]);
  road("everstill_crossroads", "stonewatch_keep", "highway", [[3380, 7074], [3459, 7100], [3521, 7085], [3558, 7114]], "Stonewatch Road");
  road("lakeshire_crossroads", "everstill_landing", "road", [[3171, 7255], [3241, 7267], [3293, 7258]], "South Shore Trail");
  road("everstill_landing", "stonewatch_crossroads", "road", [[3389, 7258], [3449, 7259], [3483, 7251]], "South Shore Trail");
  road("everstill_landing", "the_harborage", "pass", [[3327, 7308], [3345, 7350], [3368, 7392]], "Harborage Pass");
  road("stonewatch_crossroads", "stonewatch_keep", "road", [[3582, 7210], [3588, 7185]]);
  road("stonewatch_crossroads", "renders_valley", "track", [[3582, 7269], [3641, 7258], [3682, 7253]]);
  road("stonewatch_keep", "redridge_east_crossroads", "road", [[3604, 7119], [3645, 7108]]);
  road("redridge_east_crossroads", "ilgalar_tower", "road", [[3734, 7111], [3768, 7125]], "Ilgalar Road");
  road("renders_valley", "ilgalar_tower", "track", [[3763, 7221], [3770, 7194]]);
  road("redridge_east_crossroads", "northwatch_camp", "pass", [[3688, 7060], [3675, 6995], [3625, 6968]], "Northwatch Pass");

  const feature = (id: string, kind: FeatureDef["kind"], points: Vec2[], extra: Pick<FeatureDef, "width" | "name"> = {}) =>
    (world.features ??= []).push({ id: `redridge_${id}`, kind, points, ...extra });
  world.features = (world.features ?? []).filter((item) => item.id !== "lake_8");
  feature("lake_everstill", "lake", [[3147, 7135], [3176, 7111], [3207, 7118], [3220, 7133], [3259, 7127], [3289, 7104], [3327, 7101], [3351, 7119],
    [3376, 7143], [3419, 7152], [3459, 7171], [3490, 7185], [3492, 7207], [3478, 7222], [3447, 7230], [3410, 7223], [3374, 7233], [3334, 7216],
    [3304, 7208], [3281, 7199], [3247, 7194], [3218, 7172], [3184, 7171], [3153, 7161]], { name: "Lake Everstill" });
  feature("stonewatch_pool", "lake", [[3643, 7204], [3664, 7194], [3690, 7201], [3701, 7218], [3686, 7234], [3659, 7230], [3642, 7218]]);
  feature("everstill_run", "river", [[3485, 7198], [3512, 7202], [3530, 7213], [3553, 7219], [3575, 7217], [3605, 7231], [3630, 7220], [3646, 7216]], { width: 7 });

  feature("western_spurs", "mountains", [[2959, 7074], [3007, 7038], [3052, 6988], [3102, 6960], [3140, 6936], [3164, 6958], [3110, 7003],
    [3071, 7060], [3049, 7104], [3095, 7140], [3072, 7172], [3029, 7151], [2987, 7116]]);
  feature("northwest_wall", "mountains", [[3175, 6940], [3219, 6891], [3285, 6899], [3330, 6919], [3375, 6954], [3414, 6958], [3450, 6924], [3458, 6958],
    [3406, 6990], [3349, 6980], [3291, 6942], [3260, 6965], [3240, 7010], [3212, 7021]]);
  feature("northwatch_wall", "mountains", [[3482, 6914], [3530, 6897], [3582, 6877], [3644, 6865], [3680, 6844], [3715, 6818], [3739, 6859],
    [3718, 6906], [3746, 6940], [3728, 6960], [3698, 6934], [3691, 6902], [3645, 6912], [3594, 6920], [3533, 6934], [3492, 6971]]);
  feature("stonewatch_ridges", "mountains", [[3446, 7036], [3511, 7006], [3568, 6972], [3595, 6946], [3610, 6960], [3599, 7000], [3560, 7038],
    [3515, 7060], [3471, 7062]]);
  feature("eastern_wall", "mountains", [[3764, 6883], [3813, 6926], [3851, 6978], [3872, 7042], [3872, 7117], [3853, 7163], [3832, 7191],
    [3808, 7177], [3843, 7133], [3842, 7074], [3824, 7024], [3800, 6979], [3760, 6939]]);
  feature("southern_wall_west", "mountains", [[3071, 7244], [3108, 7254], [3147, 7289], [3197, 7307], [3237, 7295], [3299, 7283], [3295, 7311],
    [3254, 7342], [3214, 7355], [3164, 7324], [3131, 7320], [3090, 7294]]);
  feature("southern_wall_east", "mountains", [[3362, 7299], [3407, 7288], [3479, 7282], [3542, 7269], [3599, 7273], [3635, 7256], [3680, 7269],
    [3664, 7280], [3611, 7289], [3549, 7294], [3488, 7300], [3427, 7304], [3378, 7335]]);
  (world.sketches ??= []).push(
    { id: "redridge_lakeshire_docks", kind: "harbor", pos: [3140, 7100], size: 62 },
    { id: "redridge_stonewatch_fort", kind: "fort", pos: [3590, 7147], size: 78 },
    { id: "redridge_ilgalar_spire", kind: "tower", pos: [3778, 7166], size: 55 },
    { id: "redridge_renders_fields", kind: "field", pos: [3719, 7226], size: 43, angle: -22 },
  );
}
