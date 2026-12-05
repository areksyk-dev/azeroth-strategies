import { describe, expect, it } from "vitest";
import { addMissingWildRoads, addRegion, addRoadLine, addVertex, emptyWorld, mergeVertices, mergeWorld, splitEdge, traceAlongBorder } from "../src/editor/model";
import { edgeOwners } from "../src/core/geo/geometry";
import { validateWorld } from "../src/core/data/validate";
import type { Vec2, WorldDef } from "../src/core/data/types";

function square(w: WorldDef, pts: Vec2[]) {
  const ids: string[] = [];
  for (const p of pts) {
    const r = addVertex(w, p);
    w = r.world;
    ids.push(r.id);
  }
  return { w, ids };
}

describe("editor model", () => {
  it("a region drawn along a neighbour's border shares its vertices and gets a wild road", () => {
    let { w, ids } = square(emptyWorld(), [[0, 0], [100, 0], [100, 50], [100, 100], [0, 100]]);
    w = addRegion(w, ids, { name: "Zachód" }).world;
    // Draw the east neighbour: click top-right corner, then bottom-right corner (border is traced), then two new points.
    const traced = traceAlongBorder(w, ids[1], ids[3])!;
    expect(traced).toEqual([ids[2]]);
    const extra = square(w, [[200, 100], [200, 0]]);
    w = extra.w;
    w = addRegion(w, [ids[1], ...traced, ids[3], ...extra.ids], { name: "Wschód" }).world;
    const shared = [...edgeOwners(w).values()].filter((o) => o.length === 2);
    expect(shared.length).toBe(2);
    w = addMissingWildRoads(w).world;
    expect(w.roads.map((r) => [r.a, r.b, r.kind])).toEqual([["r_wschod", "r_zachod", "wild"]]);
    expect(validateWorld(w).filter((i) => i.severity === "error")).toEqual([]);
    // A drawn road across both is cut at the border into one region-to-region road.
    const r = addRoadLine(w, [[20, 50], [180, 50]], "highway");
    expect(r.ids.length).toBe(1);
    expect(r.world.roads.find((x) => x.id === r.ids[0])).toMatchObject({ a: "r_zachod", b: "r_wschod", kind: "highway" });
    // A piece added to the map gets fresh ids and stays on its continent.
    const merged = mergeWorld(w, w, [300, 0], "c_1");
    expect(merged.regions.length).toBe(4);
    expect(new Set(merged.regions.map((x) => x.id)).size).toBe(4);
    expect(merged.size[0]).toBeGreaterThanOrEqual(500);
    expect(validateWorld(merged).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("splitting a shared edge inserts the vertex in both regions", () => {
    let { w, ids } = square(emptyWorld(), [[0, 0], [100, 0], [100, 100], [0, 100]]);
    w = addRegion(w, ids).world;
    const e = square(w, [[200, 100], [200, 0]]);
    w = addRegion(e.w, [ids[1], ids[2], ...e.ids]).world;
    const r = splitEdge(w, ids[1], ids[2], [100, 50]);
    expect(r.world.regions.every((reg) => reg.parts[0].includes(r.id))).toBe(true);
  });

  it("merging a dragged vertex onto another removes duplicates", () => {
    let { w, ids } = square(emptyWorld(), [[0, 0], [100, 0], [101, 1], [100, 100], [0, 100]]);
    w = addRegion(w, ids).world;
    w = mergeVertices(w, ids[2], ids[1]);
    expect(w.regions[0].parts[0]).toEqual([ids[0], ids[1], ids[3], ids[4]]);
    expect(w.vertices[ids[2]]).toBeUndefined();
  });
});
