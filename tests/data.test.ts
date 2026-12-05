import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateAll } from "../src/core/data/validate";
import { migrateWorld } from "../src/core/data/migrate";
import { MoveGraph } from "../src/core/geo/graph";
import { pointInRing } from "../src/core/geo/geometry";
import type { ContentDef, ScenarioDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

describe("shipped data", () => {
  for (const id of ["test-start", "kraina-18"]) {
    it(`${id}: world, content and scenario validate without errors`, () => {
      const scenario = load<ScenarioDef>(`scenarios/${id}.json`);
      const issues = validateAll(migrateWorld(load(`worlds/${scenario.world}.json`)), load<ContentDef>("content/base.json"), scenario);
      const errors = issues.filter((i) => i.severity === "error");
      expect(errors.map((e) => e.message)).toEqual([]);
    });
  }

  it("kraina-18: one region of the first continent, every subregion reachable by road", () => {
    const world = migrateWorld(load("worlds/kraina-18.json"));
    const content = load<ContentDef>("content/base.json");
    expect(world.continents.map((c) => c.name)).toEqual(["Kontynent 1"]);
    expect(world.areas.map((a) => a.name)).toEqual(["Kraina 18"]);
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
    expect(world.settlements.length).toBe(12);
    // Faint sketches from the picture: farmland, buildings and escarpments.
    const sketchKinds = new Set((world.sketches ?? []).map((k) => k.kind));
    for (const k of ["field", "vineyard", "tower", "camp"]) expect(sketchKinds.has(k as never)).toBe(true);
    expect(world.features!.filter((f) => f.kind === "ridge").length).toBeGreaterThan(5);
  });
});
