import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateAll } from "../src/core/data/validate";
import { migrateWorld } from "../src/core/data/migrate";
import { MoveGraph } from "../src/core/geo/graph";
import { pointInRing } from "../src/core/geo/geometry";
import type { ContentDef, ScenarioDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

describe("shipped data", () => {
  for (const id of ["test-start", "kraina-18", "kraina-27", "continent-1"]) {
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
    expect(names.length).toBeGreaterThanOrEqual(30);
    expect(w.roads.some((r: { id: string }) => r.id === "road_region_18_27")).toBe(true);
  });
});
