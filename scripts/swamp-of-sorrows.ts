import { pointInRegion } from "../src/core/geo/geometry";
import type { FeatureDef, RegionDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";

export function addSwampOfSorrows(world: WorldDef) {
  const original = world.regions.find((region) => region.id === "r_region_25");
  if (!original) throw new Error("Missing Swamp of Sorrows outline");
  const [outline] = original.parts;
  const nearest = ([x, z]: Vec2) => outline.reduce((best, id, index) => {
    const distance = (vertex: string) => Math.hypot(world.vertices[vertex][0] - x, world.vertices[vertex][1] - z);
    return distance(id) < distance(outline[best]) ? index : best;
  }, 0);
  const cut = (id: string, a: Vec2, b: Vec2, bends: Vec2[]) => ({
    a: nearest(a), b: nearest(b),
    inner: bends.map((point, index) => {
      const vertex = `v_sos_${id}_${index}`;
      world.vertices[vertex] = point;
      return vertex;
    }),
  });
  const west = cut("harborage", [3430, 7316], [3390, 7592], [[3445, 7410], [3450, 7483]]);
  const middle = cut("stonard", [3634, 7290], [3639, 7592], [[3602, 7388], [3655, 7481]]);
  const coast = cut("bogpaddle", [3832, 7231], [4009, 7571], [[3750, 7348], [3820, 7382], [3930, 7440]]);
  const south = cut("strand", [3948, 7716], [3768, 7651], [[3872, 7668], [3826, 7642]]);
  const reverse = (border: typeof west) => [...border.inner].reverse();
  const districts: RegionDef[] = [
    { id: "r_swamp_harborage", name: "Splinterspear Fens", parts: [[...outline.slice(west.b, west.a + 1), ...west.inner]] },
    { id: original.id, name: "Stonard Marsh", parts: [[...outline.slice(middle.b, west.b + 1), ...reverse(west), ...outline.slice(west.a, middle.a + 1), ...middle.inner]] },
    { id: "r_swamp_bogpaddle", name: "Bogpaddle Coast", parts: [[...outline.slice(coast.a), ...outline.slice(0, coast.b + 1), ...reverse(coast)]] },
    { id: "r_swamp_tears", name: "Atal’Hakkar Basin", label: [3824, 7598] as Vec2,
      parts: [[...outline.slice(coast.b, south.a + 1), ...south.inner, ...outline.slice(south.b, middle.b + 1), ...reverse(middle), ...outline.slice(middle.a, coast.a + 1), ...coast.inner]] },
    { id: "r_swamp_misty_reed", name: "Misty Reed Strand", parts: [[...outline.slice(south.a, south.b + 1), ...reverse(south)]] },
  ].map((region) => ({ ...region, area: original.area, terrain: "marsh" }));
  world.regions.splice(world.regions.indexOf(original), 1, ...districts);
  const area = world.areas.find((item) => item.id === original.area)!;
  area.name = "Swamp of Sorrows";
  area.color = "#788a60";
  world.dataVersion = Math.max(5, world.dataVersion);

  const places: [string, string, string, Vec2, SettlementDef["role"]][] = [
    ["splinterspear_junction", "Splinterspear Junction", "crossroads", [3352, 7519], "site"],
    ["the_harborage", "The Harborage", "village", [3393, 7414], "center"],
    ["reedflood_crossroads", "Reedflood Crossroads", "crossroads", [3495, 7468], "site"],
    ["stonard", "Stonard", "major_site", [3548, 7540], "center"],
    ["mire_crossroads", "Mire Crossroads", "crossroads", [3665, 7457], "site"],
    ["marshtide_watch", "Marshtide Watch", "watchtower", [3746, 7398], "center"],
    ["atal_hakkar", "Temple of Atal’Hakkar", "temple", [3810, 7516], "site"],
    ["bogpaddle", "Bogpaddle", "port", [3872, 7267], "center"],
    ["sorrowmurk", "Sorrowmurk", "ruins", [3966, 7472], "site"],
    ["reedstrand_crossing", "Reedstrand Crossing", "crossroads", [3900, 7605], "site"],
    ["misty_reed_post", "Misty Reed Post", "village", [3874, 7751], "center"],
  ];
  for (const [id, name, kind, pos, role] of places) {
    const region = districts.find((item) => pointInRegion(world, item, pos));
    if (!region) throw new Error(`${name} falls outside Swamp of Sorrows`);
    world.settlements.push({ id: `s_${id}`, name, kind, pos, role, region: region.id });
  }
  const road = (from: string, to: string, kind: string, bends: Vec2[], name?: string) => {
    const a = world.settlements.find((s) => s.id === `s_${from}`)!;
    const b = world.settlements.find((s) => s.id === `s_${to}`)!;
    world.roads.push({ id: `sos_${from}_${to}`, a: a.region, b: b.region, kind, name, points: [a.pos, ...bends, b.pos] });
  };
  road("eastwatch_cairn", "splinterspear_junction", "pass", [[3289, 7523], [3321, 7522]], "Splinterspear Pass");
  road("splinterspear_junction", "the_harborage", "track", [[3348, 7486], [3364, 7440]], "Harborage Trail");
  road("splinterspear_junction", "reedflood_crossroads", "road", [[3404, 7514], [3450, 7503], [3473, 7480]], "Western Causeway");
  road("reedflood_crossroads", "stonard", "road", [[3512, 7502], [3533, 7518]], "Stonard Causeway");
  road("reedflood_crossroads", "mire_crossroads", "ford", [[3538, 7451], [3586, 7457], [3621, 7434]], "Reedflood Fords");
  road("stonard", "mire_crossroads", "road", [[3601, 7528], [3641, 7501]], "Stonard Causeway");
  road("mire_crossroads", "marshtide_watch", "road", [[3685, 7423], [3715, 7427]], "Marshtide Causeway");
  road("marshtide_watch", "bogpaddle", "road", [[3774, 7368], [3791, 7329], [3842, 7299]], "Bogpaddle Road");
  road("marshtide_watch", "atal_hakkar", "bridge", [[3772, 7424], [3792, 7454], [3802, 7490]], "Temple Causeway");
  road("marshtide_watch", "sorrowmurk", "road", [[3800, 7396], [3843, 7416], [3890, 7428], [3930, 7445]], "Coastal Causeway");
  road("sorrowmurk", "reedstrand_crossing", "track", [[3950, 7507], [3940, 7544], [3910, 7576]]);
  road("stonard", "reedstrand_crossing", "highway", [[3610, 7563], [3670, 7569], [3723, 7601], [3772, 7614], [3831, 7620], [3871, 7620]], "Southern Causeway");
  road("reedstrand_crossing", "misty_reed_post", "track", [[3927, 7632], [3908, 7703]], "Reedstrand Trail");

  const feature = (id: string, kind: FeatureDef["kind"], points: Vec2[], extra: Pick<FeatureDef, "width" | "holes" | "name"> = {}) =>
    (world.features ??= []).push({ id: `sos_${id}`, kind, points, ...extra });
  // The old east approach stays rocky, with a clear saddle where the new road enters the swamp.
  const eastWall = world.features?.find((item) => item.id === "deadwind_vice_wall");
  if (eastWall) eastWall.points = [[3262, 7554], [3294, 7555], ...eastWall.points.slice(2)];
  feature("north_rim", "mountains", [[3294, 7384], [3337, 7370], [3401, 7342], [3469, 7319], [3531, 7311], [3588, 7306], [3611, 7319], [3552, 7350], [3471, 7357], [3423, 7377], [3364, 7385], [3316, 7426]]);
  feature("south_rim", "mountains", [[3374, 7560], [3411, 7549], [3453, 7556], [3503, 7560], [3537, 7558], [3570, 7565], [3560, 7578], [3486, 7575], [3401, 7588], [3356, 7597]]);
  feature("reedflood", "lake", [[3428, 7403], [3461, 7383], [3486, 7393], [3510, 7375], [3542, 7381], [3562, 7398], [3592, 7397], [3612, 7418], [3605, 7441],
    [3582, 7458], [3581, 7480], [3553, 7494], [3525, 7481], [3498, 7496], [3467, 7482], [3458, 7460], [3429, 7451], [3416, 7429]], {
    name: "Reedflood", holes: [
      [[3436, 7420], [3463, 7404], [3480, 7420], [3472, 7449], [3452, 7447]],
      [[3503, 7402], [3528, 7392], [3548, 7408], [3536, 7429], [3506, 7432]],
      [[3560, 7421], [3584, 7412], [3596, 7428], [3580, 7443], [3562, 7441]],
      [[3483, 7452], [3501, 7438], [3523, 7449], [3520, 7471], [3499, 7485], [3483, 7472]],
      [[3536, 7463], [3555, 7447], [3570, 7455], [3562, 7475], [3543, 7483]],
    ],
  });
  feature("north_maze", "lake", [[3649, 7342], [3676, 7327], [3699, 7331], [3727, 7313], [3755, 7325], [3771, 7347], [3760, 7375], [3738, 7375],
    [3718, 7365], [3697, 7381], [3673, 7376], [3652, 7391], [3637, 7370]], {
    holes: [[[3654, 7352], [3677, 7343], [3693, 7350], [3685, 7365], [3657, 7373]], [[3710, 7346], [3730, 7329], [3750, 7336], [3756, 7357], [3737, 7362]]],
  });
  feature("pool_of_tears", "lake", [[3711, 7493], [3736, 7460], [3772, 7443], [3813, 7444], [3856, 7449], [3882, 7471], [3910, 7506], [3903, 7546], [3878, 7575],
    [3845, 7587], [3810, 7575], [3782, 7580], [3748, 7564], [3728, 7544], [3714, 7529]], {
    name: "Pool of Tears", holes: [[[3776, 7502], [3797, 7484], [3819, 7483], [3844, 7504], [3842, 7530], [3820, 7545], [3795, 7541], [3777, 7525]]],
  });
  feature("sorrowmurk_pools", "lake", [[3878, 7357], [3908, 7344], [3940, 7353], [3971, 7382], [3983, 7418], [3969, 7444], [3949, 7439], [3929, 7407], [3898, 7404], [3879, 7386]], {
    holes: [[[3903, 7366], [3931, 7368], [3952, 7388], [3944, 7401], [3915, 7393]]],
  });
  feature("reedstrand_tarn", "lake", [[3839, 7700], [3854, 7679], [3870, 7670], [3891, 7680], [3895, 7701], [3881, 7728], [3859, 7743], [3845, 7734]], {
    holes: [[[3857, 7707], [3863, 7690], [3876, 7687], [3881, 7701], [3870, 7716]]],
  });
  const channel = (id: string, width: number, points: Vec2[]) => feature(id, "river", points, { width });
  channel("reed_north_run", 12, [[3518, 7380], [3548, 7352], [3585, 7351], [3622, 7361], [3649, 7351]]);
  channel("reed_south_run", 12, [[3500, 7483], [3485, 7507], [3449, 7528], [3447, 7551], [3427, 7567]]);
  channel("braided_mid_run", 13, [[3596, 7426], [3630, 7412], [3651, 7420], [3670, 7404], [3683, 7373]]);
  channel("braided_low_run", 11, [[3670, 7404], [3692, 7424], [3689, 7454], [3701, 7475], [3729, 7474]]);
  channel("bogpaddle_tidal", 17, [[3756, 7343], [3781, 7320], [3806, 7326], [3836, 7310], [3841, 7273], [3877, 7251], [3897, 7253]]);
  channel("coastal_braid", 12, [[3836, 7310], [3857, 7336], [3892, 7341], [3908, 7353]]);
  channel("pool_outlet", 15, [[3897, 7525], [3935, 7520], [3968, 7538], [4006, 7551]]);
  channel("strand_run", 11, [[3862, 7578], [3841, 7606], [3852, 7636], [3870, 7664], [3871, 7681]]);
  channel("strand_tidal", 10, [[3862, 7724], [3847, 7753], [3860, 7780], [3877, 7780]]);
  (world.sketches ??= []).push(
    { id: "sos_stonard_fort", kind: "fort", pos: [3548, 7536], size: 62 },
    { id: "sos_bogpaddle_harbor", kind: "harbor", pos: [3872, 7262], size: 66, angle: -14 },
    { id: "sos_sunken_temple", kind: "terrace", pos: [3810, 7512], size: 74 },
  );
}
