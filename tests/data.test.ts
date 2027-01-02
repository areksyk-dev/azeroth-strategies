import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateAll } from "../src/core/data/validate";
import { migrateWorld } from "../src/core/data/migrate";
import { MoveGraph } from "../src/core/geo/graph";
import { CityGraph } from "../src/core/geo/cityGraph";
import { ensureCities } from "../src/core/geo/cities";
import { createInitialState, Engine } from "../src/core/sim/engine";
import { pointInRing } from "../src/core/geo/geometry";
import { dryTerrainBorders } from "../src/game/map/terrainTransitions";
import type { ContentDef, ScenarioDef, WorldDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

describe("shipped data", () => {
  for (const id of ["test-start", "kraina-18", "kraina-27", "continent-1", "kalimdor"]) {
    it(`${id}: world, content and scenario validate without errors`, () => {
      const scenario = load<ScenarioDef>(`scenarios/${id}.json`);
      const issues = validateAll(migrateWorld(load(`worlds/${scenario.world}.json`)), load<ContentDef>("content/base.json"), scenario);
      const errors = issues.filter((i) => i.severity === "error");
      expect(errors.map((e) => e.message)).toEqual([]);
    });
  }

  it("kraina-27: three subregions, one main town each, all joined by road", () => {
    const world = migrateWorld(load("worlds/kraina-27.json"));
    expect(world.areas.map((a) => a.name)).toEqual(["Westfall"]);
    expect(world.regions.map((r) => r.id).sort()).toEqual(["r_east", "r_north", "r_west"]);
    for (const r of world.regions) expect(world.settlements.filter((s) => s.region === r.id && s.role === "center")).toHaveLength(1);
    const g = new MoveGraph(world, load<ContentDef>("content/base.json"));
    // The north joins both; west and east also meet at Moonbrook and the ford.
    expect(g.neighbours("r_west").map((e) => e.to).sort()).toEqual(["r_east", "r_north"]);
    expect(g.neighbours("r_north").map((e) => e.to).sort()).toEqual(["r_east", "r_west"]);
    expect(g.hops(["r_west"]).size).toBe(3);
  });

  it("kraina-27: every road starts and ends in a town or on another road (except the two exits)", () => {
    const world = migrateWorld(load("worlds/kraina-27.json"));
    const dist = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const onSegment = (p: number[], a: number[], b: number[]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return dist(p, [a[0] + t * dx, a[1] + t * dy]);
    };
    const loose: string[] = [];
    for (const r of world.roads)
      for (const e of [r.points[0], r.points[r.points.length - 1]]) {
        const ok = world.settlements.some((s) => dist(s.pos, e) < 6) || world.roads.some((o) => o !== r && o.points.some((_, k) => k > 0 && onSegment(e, o.points[k - 1], o.points[k]) < 6));
        if (!ok) loose.push(r.id);
      }
    expect(loose.sort()).toEqual(["road_ford_east", "road_ne_edge"]);
    // The roads form one network: joined at shared ends or where one road ends on another.
    const comp = world.roads.map((_, i) => i);
    const find = (i: number): number => (comp[i] === i ? i : (comp[i] = find(comp[i])));
    world.roads.forEach((r, i) =>
      world.roads.forEach((o, j) => {
        if (i === j) return;
        for (const e of [r.points[0], r.points[r.points.length - 1]])
          if (o.points.some((_, k) => k > 0 && onSegment(e, o.points[k - 1], o.points[k]) < 6)) comp[find(i)] = find(j);
      }),
    );
    expect(new Set(world.roads.map((_, i) => find(i))).size).toBe(1);
    // Every town has a road.
    for (const s of world.settlements) expect(world.roads.some((r) => dist(r.points[0], s.pos) < 6 || dist(r.points[r.points.length - 1], s.pos) < 6), s.name).toBe(true);
  });

  it("kraina-18: one region of the first continent, every subregion reachable by road", () => {
    const world = migrateWorld(load("worlds/kraina-18.json"));
    const content = load<ContentDef>("content/base.json");
    expect(world.continents.map((c) => c.name)).toEqual(["Continent 1"]);
    expect(world.areas.map((a) => a.name)).toEqual(["Elwynn Forest"]);
    expect(world.regions.length).toBe(6);
    const g = new MoveGraph(world, content);
    // The only way on from Stormwind leads through Goldshire; Tower of Azora is a site of Goldshire.
    expect(g.neighbours("r_stormwind").map((e) => e.to)).toEqual(["r_goldshire"]);
    const tower = world.settlements.find((x) => x.id === "s_tower_of_azora")!;
    expect(tower.region).toBe("r_goldshire");
    expect(tower.role).toBe("site");
    expect(world.settlements.find((x) => x.id === "s_eastvale_logging_camp")!.role).toBe("center");
    expect(g.hops(["r_stormwind"]).size).toBe(6);
    // Arek's map: lakes in Goldshire and Stone Cairn Lake, rivers, mountains around.
    const kinds = new Set((world.features ?? []).map((f) => f.kind));
    expect(kinds).toEqual(new Set(["lake", "river", "mountains", "ridge"]));
    // Stone Cairn Lake is a ring of water around an island with the town on it.
    const stone = world.features!.find((f) => f.id === "lake_stone_cairn")!;
    expect(stone.holes).toHaveLength(1);
    const town = world.settlements.find((s) => s.id === "s_stone_cairn_lake")!;
    expect(pointInRing(town.pos, stone.holes![0])).toBe(true);
    // Rivers are lines; the band at the bottom is a river, not mountains.
    expect(world.features!.filter((f) => f.kind === "river").every((f) => f.width! > 0)).toBe(true);
    expect(world.features!.some((f) => f.id === "river_south")).toBe(true);
    // Both solid highways and dashed roads are present, and every settlement has a road.
    const roadKinds = new Set(world.roads.map((r) => r.kind));
    expect(roadKinds.has("highway") && roadKinds.has("road")).toBe(true);
    expect(world.settlements.length).toBe(13);
    // Faint sketches from the picture: farmland, buildings and escarpments.
    const sketchKinds = new Set((world.sketches ?? []).map((k) => k.kind));
    for (const k of ["field", "vineyard", "tower", "camp"]) expect(sketchKinds.has(k as never)).toBe(true);
    expect(world.features!.filter((f) => f.kind === "ridge").length).toBeGreaterThan(5);
  });
});

describe("continent-1", () => {
  it("joins Elwynn Forest and Westfall by road, other regions exist", () => {
    const w = JSON.parse(readFileSync(new URL("../public/data/worlds/continent-1.json", import.meta.url), "utf8"));
    const names = w.areas.map((a: { name: string }) => a.name);
    expect(names).toContain("Elwynn Forest");
    expect(names).toContain("Westfall");
    expect(names).toContain("Stranglethorn Vale");
    expect(names).not.toContain("Region 28 (III)");
    expect(names).not.toContain("Region 29 (II)");
    expect(names).not.toContain("Region 30 (III)");
    expect(w.roads.some((r: { id: string }) => r.id === "road_region_18_27")).toBe(true);
  });

  it("routes Duskwood traffic through named junctions from both neighbouring regions", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const duskwood = world.areas.find((a) => a.id === "a_region_22");
    expect(duskwood?.name).toBe("Duskwood");
    const regions = world.regions.filter((r) => r.area === duskwood?.id);
    // Thirty subregions cut from the five old districts (scripts/duskwood-30.ts).
    expect(regions).toHaveLength(30);
    expect(new Set(regions.map((r) => r.parent))).toEqual(new Set(["r_raven_hill", "r_mistwood", "r_twilight_basin", "r_darkshire", "r_duskwood_ridge"]));
    const places = world.settlements.filter((s) => regions.some((r) => r.id === s.region));
    const graph = new CityGraph(world, load("content/base.json"));
    for (const place of places) {
      expect(graph.path("s_harrow_s_ford", place.id), place.name).not.toBeNull();
      expect(graph.path("s_tower_of_azora", place.id), place.name).not.toBeNull();
    }
    const junctions = places.filter((s) => s.kind === "crossroads");
    expect(junctions).toHaveLength(4);
    for (const junction of junctions) expect(graph.neighbours(junction.id).length).toBeGreaterThanOrEqual(3);
    expect(graph.path("s_raven_hill", "s_willow_orchard")?.cities).toEqual(["s_raven_hill", "s_raven_crossroads", "s_willow_orchard"]);
  });

  it("lets a survey and builders secure and fortify a crossroads with zero population", () => {
    const world = ensureCities(migrateWorld(load("worlds/continent-1.json")));
    const content = load<ContentDef>("content/base.json");
    const scenario = load<ScenarioDef>("scenarios/continent-1.json");
    const state = createInitialState(world, content, scenario);
    const engine = new Engine({ world, content, scenario }, state);
    const faction = state.player;
    const city = "s_raven_crossroads";
    // Beggar's Haunt is the last stop on the highway from Harrow's Ford before the crossroads.
    const ford = "s_beggars_haunt";
    state.cities[ford].owner = faction;
    state.cities[ford].level = 1;
    const builder = state.units.find((unit) => unit.faction === faction && unit.kind === "builder")!;
    builder.at = ford;
    const resources = state.factions[faction].resources;
    for (const key of Object.keys(resources)) resources[key] = 1000;

    expect(engine.canClaim(faction, city, builder.id).ok).toBe(false);
    state.factions[faction].surveyed.push(city);
    expect(engine.apply({ type: "claim", faction, city, unit: builder.id }).ok).toBe(true);
    engine.run(400);
    expect(engine.ownerOf(city)).toBe(faction);
    expect(engine.housing(city)).toBe(0);
    expect(engine.popOf(city)).toBe(0);
    expect(engine.canUpgrade(faction, city).ok).toBe(false);
    expect(engine.availableBuildings(faction, city).map((b) => b.id)).toEqual(["crossroads_palisade"]);
    expect(engine.canBuild(faction, city, "builders_yard").ok).toBe(false);

    const building = "crossroads_palisade";
    expect(engine.apply({ type: "build", faction, city, building, unit: builder.id }).ok).toBe(true);
    engine.run(400);
    expect(state.cities[city].buildings).toContain(building);
    expect(engine.apply({ type: "upgradeBuilding", faction, city, building, unit: builder.id }).ok).toBe(true);
    engine.run(400);
    expect(engine.buildingProfile(city, building).level).toBe(2);
    expect(engine.popOf(city)).toBe(0);
  });
});

describe("Stranglethorn Vale", () => {
  const world = ensureCities(migrateWorld(load("worlds/continent-1.json")));
  const content = load<ContentDef>("content/base.json");
  const scenario = load<ScenarioDef>("scenarios/continent-1.json");

  it("joins the three former regions and connects every place to the Greybriar Quarry mountain pass", () => {
    const area = world.areas.find((item) => item.name === "Stranglethorn Vale")!;
    const regionIds = world.regions.filter((region) => region.area === area.id).map((region) => region.id);
    expect(regionIds).toEqual(expect.arrayContaining(["r_region_28_iii", "r_region_29_ii", "r_region_30_iii"]));
    const places = world.settlements.filter((place) => regionIds.includes(place.region));
    expect(places).toHaveLength(59);
    const graph = new CityGraph(world, content);
    for (const { id, name, kind } of places) {
      expect(graph.path("s_grove_crossroads", id)?.cities.slice(0, 3), name)
        .toEqual(["s_grove_crossroads", "s_ash_quarry", "s_northern_crossroads"]);
      if (kind === "crossroads") expect(graph.neighbours(id).length, name).toBeGreaterThanOrEqual(3);
    }
    expect(graph.neighbours("s_ash_quarry").find((edge) => edge.to === "s_northern_crossroads")?.kind).toBe("pass");
    expect(graph.neighbours("s_vile_reef").map((edge) => [edge.to, edge.kind])).toEqual([["s_gromgol", "sea"], ["s_venture_oil_rig", "sea"]]);
    expect(graph.neighbours("s_southwatch").map((edge) => [edge.to, edge.kind])).toEqual([["s_booty_bay", "sea"], ["s_jaguero_isle", "road"]]);
  });

  it("grants the reef discovery on arrival and unlocks the Booty Bay warehouse after surveying", () => {
    const customContent = structuredClone(content);
    customContent.rules.anomalyChance = 0;
    customContent.rules.calendar.daysPerMonth = 100000;
    const engine = Engine.newGame({ world, content: customContent, scenario });
    const faction = scenario.playerFaction;
    const player = engine.state.factions[faction];
    const scout = engine.unitsOf(faction).find((unit) => unit.kind === "scout")!;
    scout.at = "s_gromgol";
    player.surveyed.push(scout.at);
    expect(engine.pointsOfInterest(faction, "s_vile_reef")).toEqual([]);
    expect(engine.apply({ type: "survey", faction, city: "s_vile_reef", unit: scout.id }).ok).toBe(true);
    engine.run(240); // the sea crossing and then 120 days of survey
    expect(engine.isSurveyed(faction, "s_vile_reef")).toBe(true);
    expect(player.resources.goods).toBe(8);
    expect(engine.availableBuildings(faction, "s_booty_bay").map((b) => b.id)).not.toContain("booty_bay_warehouse");
    player.surveyed.push("s_booty_bay");
    expect(engine.pointsOfInterest(faction, "s_booty_bay").map((point) => point.id)).toEqual(["booty_bay_wharf"]);
    expect(engine.availableBuildings(faction, "s_booty_bay").map((b) => b.id)).toContain("booty_bay_warehouse");
  });
});

describe("Deadwind Pass", () => {
  it("uses barren terrain and routes travellers from Duskwood through named junctions", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const content = load<ContentDef>("content/base.json");
    const area = world.areas.find((item) => item.id === "a_region_28_ii");
    expect(area?.name).toBe("Deadwind Pass");
    const regions = world.regions.filter((region) => region.area === area?.id);
    expect(regions).toHaveLength(14);
    expect(regions.every((region) => region.terrain === "barren")).toBe(true);
    const places = world.settlements.filter((place) => regions.some((region) => region.id === place.region));
    const graph = new CityGraph(world, content);
    // The pass road runs over the ground of Beggar's Gallows, so the way leads through it.
    const route = ["s_ashen_ridge", "s_deadwind_crossroads", "s_beggars_gallows", "s_karazhan_gate", "s_karazhan"];
    expect(graph.path(route[0], route[4])?.cities).toEqual(route);
    expect(graph.neighbours(route[0]).find((edge) => edge.to === route[1])?.kind).toBe("pass");
    for (const place of places) {
      expect(graph.path("s_ashen_ridge", place.id), place.name).not.toBeNull();
      if (place.kind === "crossroads") expect(graph.neighbours(place.id).length).toBeGreaterThanOrEqual(3);
    }
    const points = content.pointsOfInterest?.filter((point) => places.some((place) => place.id === point.city));
    expect(points).toHaveLength(5);
    expect(points).toContainEqual(expect.objectContaining({ id: "deadwind_karazhan_archive", city: route[4] }));
  });
});

describe("Swamp of Sorrows", () => {
  it("connects the wetlands to Deadwind and places the temple on an island reached by a causeway", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const content = load<ContentDef>("content/base.json");
    const swamp = world.areas.find((area) => area.id === "a_region_25");
    expect(swamp?.name).toBe("Swamp of Sorrows");
    const regions = world.regions.filter((region) => region.area === swamp?.id);
    expect(regions).toHaveLength(23);
    expect(regions.every((region) => region.terrain === "marsh")).toBe(true);
    const places = world.settlements.filter((place) => regions.some((region) => region.id === place.region));
    const graph = new CityGraph(world, content);
    for (const place of places) {
      expect(graph.path("s_eastwatch_cairn", place.id)?.cities.slice(0, 2), place.name)
        .toEqual(["s_eastwatch_cairn", "s_splinterspear_junction"]);
      if (place.kind === "crossroads") expect(graph.neighbours(place.id).length).toBeGreaterThanOrEqual(3);
    }

    const temple = places.find((place) => place.id === "s_atal_hakkar")!;
    const pool = world.features?.find((feature) => feature.id === "sos_pool_of_tears")!;
    expect(pointInRing(temple.pos, pool.points)).toBe(true);
    expect(pool.holes?.some((island) => pointInRing(temple.pos, island))).toBe(true);
    expect(graph.neighbours(temple.id).map((edge) => [edge.to, edge.kind])).toEqual([["s_marshtide_watch", "bridge"], ["s_pool_of_tears", "bridge"]]);
    expect(content.pointsOfInterest?.filter((point) => places.some((place) => place.id === point.city))).toHaveLength(6);
  });
});

describe("Redridge Mountains", () => {
  it("connects the autumn foothills and both shores of Everstill to neighbouring regions", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const content = load<ContentDef>("content/base.json");
    const area = world.areas.find((item) => item.id === "a_region_26");
    expect(area?.name).toBe("Redridge Mountains");
    const regions = world.regions.filter((region) => region.area === area?.id);
    expect(regions).toHaveLength(27);
    // Red hills everywhere but the fields south of the lake.
    expect(new Set(regions.map((region) => region.terrain))).toEqual(new Set(["redridge", "farmland"]));
    const places = world.settlements.filter((place) => regions.some((region) => region.id === place.region));
    const lake = world.features?.find((feature) => feature.id === "redridge_lake_everstill")!;
    const graph = new CityGraph(world, content);
    for (const place of places) {
      expect(pointInRing(place.pos, lake.points), place.name).toBe(false);
      // The east road forks on Ridgepoint Tower's ground: every way into Redridge leads past the tower.
      expect(graph.path("s_eastvale_logging_camp", place.id)?.cities[1], place.name).toBe("s_ridgepoint_tower");
      if (place.kind === "crossroads") expect(graph.neighbours(place.id).length).toBeGreaterThanOrEqual(3);
    }
    expect(graph.neighbours("s_everstill_landing").find((edge) => edge.to === "s_the_harborage")?.kind).toBe("pass");
    expect(content.pointsOfInterest?.filter((point) => places.some((place) => place.id === point.city))).toHaveLength(5);
  });
});

it("blends only dry portions of a shared border where a river follows the rest", () => {
  const world: WorldDef = {
    ...migrateWorld(load("worlds/continent-1.json")),
    vertices: { a: [0, 0], b: [100, 0], c: [100, 100], d: [0, 100], e: [200, 0], f: [200, 100] },
    regions: [
      { id: "wetland", name: "Wetland", terrain: "marsh", parts: [["a", "b", "c", "d"]] },
      { id: "wastes", name: "Wastes", terrain: "blasted", parts: [["b", "e", "f", "c"]] },
    ],
    features: [{ id: "river", kind: "river", width: 10, points: [[100, 0], [100, 49]] }],
  };
  const borders = dryTerrainBorders(world);
  const dry = borders.get("wetland")?.get("wastes");
  expect(dry).toHaveLength(1);
  expect(dry?.[0][0][1]).toBeGreaterThan(55);
  expect(dry?.[0][1]).toEqual([100, 100]);
  expect(borders.get("wastes")?.get("wetland")).toEqual(dry);
  world.features![0].points[1] = [100, 100];
  expect(dryTerrainBorders(world).get("wetland")?.has("wastes")).toBe(false);
});

describe("Burning Steppes", () => {
  it("connects the volcanic region through Morgan’s Vigil and leaves Blackrock’s approach above the lava", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const content = load<ContentDef>("content/base.json");
    const area = world.areas.find((item) => item.id === "a_region_17");
    expect(area?.name).toBe("Burning Steppes");
    const regions = world.regions.filter((region) => region.area === area?.id);
    expect(regions).toHaveLength(34);
    expect(regions.every((region) => region.terrain === "volcanic")).toBe(true);

    const places = world.settlements.filter((place) => regions.some((region) => region.id === place.region));
    const graph = new CityGraph(world, content);
    for (const place of places) {
      expect(graph.path("s_northwatch_camp", place.id)?.cities.slice(0, 2), place.name)
        .toEqual(["s_northwatch_camp", "s_morgans_vigil"]);
      if (place.kind === "crossroads") expect(graph.neighbours(place.id).length).toBeGreaterThanOrEqual(3);
    }

    const pools = world.features?.filter((feature) => feature.kind === "lava" && !feature.width) ?? [];
    expect(pools).toHaveLength(3);
    expect(world.features?.some((feature) => feature.kind === "lava" && !!feature.width)).toBe(true);
    const ascent = graph.neighbours("s_blackrock_mountain")[0];
    expect([ascent.to, ascent.kind]).toEqual(["s_blackrock_crossroads", "pass"]);
    for (const point of ascent.points) expect(pools.some((pool) => pointInRing(point, pool.points))).toBe(false);
    expect(content.pointsOfInterest?.filter((point) => places.some((place) => place.id === point.city))).toHaveLength(6);
  });
});

describe("Blasted Lands", () => {
  it("uses the existing coastal outline and links the portal basin to both neighbouring regions", () => {
    const world = migrateWorld(load("worlds/continent-1.json"));
    const content = load<ContentDef>("content/base.json");
    const area = world.areas.find((item) => item.id === "a_region_30_ii");
    expect(area?.name).toBe("Blasted Lands");
    const regions = world.regions.filter((region) => region.area === area?.id);
    expect(regions).toHaveLength(28);
    expect(new Set(regions.map((region) => region.terrain))).toEqual(new Set(["blasted", "tainted"]));
    const places = world.settlements.filter((place) => regions.some((region) => region.id === place.region));
    const graph = new CityGraph(world, content);
    expect(graph.neighbours("s_stonard").find((edge) => edge.to === "s_ashborder_crossroads")?.kind).toBe("pass");
    expect(graph.neighbours("s_the_vice").find((edge) => edge.to === "s_altar_of_storms")?.kind).toBe("pass");
    for (const place of places) {
      expect(graph.path("s_stonard", place.id), place.name).not.toBeNull();
      expect(graph.path("s_the_vice", place.id), place.name).not.toBeNull();
      if (place.kind === "crossroads") expect(graph.neighbours(place.id).length).toBeGreaterThanOrEqual(3);
    }
    expect(graph.neighbours("s_dark_portal").map((edge) => edge.to)).toEqual(expect.arrayContaining(["s_portal_crossroads", "s_maldraz_shore"]));
    // The road to the Red Reaches crosses other subregions, so it goes through their places.
    expect(graph.path("s_dark_portal", "s_red_reaches")?.cities).toEqual(["s_dark_portal", "s_maldraz_shore", "s_felstorm_point", "s_red_reaches"]);
    expect(content.pointsOfInterest?.filter((point) => places.some((place) => place.id === point.city))).toHaveLength(7);
  });
});

describe("whole continents", () => {
  const content = load<ContentDef>("content/base.json");
  const capitals: Record<string, string[]> = {
    "continent-1": ["s_stormwind", "s_silvermoon_city", "s_undercity", "s_ironforge"],
    kalimdor: ["s_orgrimmar", "s_thunder_bluff", "s_darnassus", "s_the_exodar"],
  };
  for (const [id, cities] of Object.entries(capitals)) {
    it(`${id}: every region is split, has a climate, and one road network joins it all`, () => {
      const world = migrateWorld(load(`worlds/${id}.json`));
      for (const area of world.areas) expect(world.regions.filter((r) => r.area === area.id).length, area.name).toBeGreaterThan(1);
      const terrains = new Set(content.terrains.map((t) => t.id));
      for (const r of world.regions) {
        expect(terrains.has(r.terrain), `${r.id} ${r.terrain}`).toBe(true);
        expect(world.settlements.some((s) => s.region === r.id), r.name).toBe(true);
      }
      const graph = new CityGraph(world, content);
      const seen = new Set([cities[0]]), queue = [cities[0]];
      while (queue.length) for (const e of graph.neighbours(queue.pop()!)) if (!seen.has(e.to)) (seen.add(e.to), queue.push(e.to));
      expect(world.settlements.filter((s) => !seen.has(s.id)).map((s) => s.name)).toEqual([]);
      // The race capitals keep these ids: races and city buildings hang on them.
      for (const c of cities) expect(world.settlements.find((s) => s.id === c)?.kind, c).toBe("capital");
    });
  }
});
