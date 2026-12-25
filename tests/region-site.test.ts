import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameData, WorldDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import { CityGraph } from "../src/core/geo/cityGraph";
import { buildRegionSite, clipRegionPath } from "../src/core/geo/regionSite";
import { remainingRoute, unitPos } from "../src/core/geo/unitPos";
import { testData } from "./helpers";

describe("regional 3D terrain", () => {
  it.each(["continent-1", "kraina-18", "kraina-27", "test-start"])("builds a bounded site for every subregion of %s", (worldId) => {
    const file = new URL(`../public/data/worlds/${worldId}.json`, import.meta.url);
    const data = { ...testData(), world: ensureCities(migrateWorld(JSON.parse(readFileSync(file, "utf8")))) };
    for (const region of data.world.regions) {
      const landscape = buildRegionSite(data, region);
      expect(landscape, region.id).not.toBeNull();
      expect(landscape!.site.id).toBe(region.id);
      for (const road of landscape!.roads) for (const [x, y] of road.path) {
        expect(x).toBeGreaterThanOrEqual(-1e-8);
        expect(y).toBeGreaterThanOrEqual(-1e-8);
        expect(x).toBeLessThanOrEqual(landscape!.site.size[0] + 1e-8);
        expect(y).toBeLessThanOrEqual(landscape!.site.size[1] + 1e-8);
      }
    }
  });

  it("keeps both sections of a road across an island region and a bend within a section", () => {
    const pieces = clipRegionPath([[-1, 1], [1, 1], [5, 2]], [
      [[0, 0], [2, 0], [2, 3], [0, 3]],
      [[3, 0], [4, 0], [4, 3], [3, 3]],
    ]);
    expect(pieces).toEqual([[[0, 1], [1, 1], [2, 1.25]], [[3, 1.5], [4, 1.75]]]);
  });

  it("draws a one-day journey on the bend in both directions", () => {
    const data: GameData = testData();
    const world: WorldDef = {
      ...data.world,
      settlements: [
        { id: "a", region: "left", kind: "town", name: "A", pos: [0, 0] },
        { id: "b", region: "right", kind: "town", name: "B", pos: [60, 60] },
      ],
      roads: [{ id: "road", a: "left", b: "right", kind: "road", points: [[0, 0], [60, 0], [60, 60]] }],
    };
    const graph = new CityGraph(world, data.content);
    const leg = { from: "a", to: "b", daysLeft: 1, daysTotal: 1 };
    expect(unitPos(graph, world, { at: "a", leg }, 0.25)).toEqual([30, 0]);
    expect(unitPos(graph, world, { at: "a", leg }, 0.75)).toEqual([60, 30]);
    expect(unitPos(graph, world, { at: "b", leg: { ...leg, from: "b", to: "a" } }, 0.25)).toEqual([60, 30]);
  });

  it("leaves traveled corners behind and joins the path of a queued second leg", () => {
    const data = testData();
    const world: WorldDef = {
      ...data.world,
      settlements: [
        { id: "a", region: "left", kind: "town", name: "A", pos: [0, 0] },
        { id: "b", region: "right", kind: "town", name: "B", pos: [60, 60] },
        { id: "c", region: "right", kind: "town", name: "C", pos: [120, 60] },
      ],
      roads: [
        { id: "bent", a: "left", b: "right", kind: "road", points: [[0, 0], [60, 0], [60, 60]] },
        { id: "straight", a: "right", b: "right", kind: "road", points: [[60, 60], [120, 60]] },
      ],
    };
    const graph = new CityGraph(world, data.content);
    const unit = { at: "a", leg: { from: "a", to: "b", daysLeft: 1, daysTotal: 4 }, route: ["c"] };
    expect(remainingRoute(graph, world, unit)).toEqual([[[60, 30], [60, 60], [120, 60]]]);
    expect(remainingRoute(graph, world, { at: "b", route: [] })).toEqual([]);
  });
});
