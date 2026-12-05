import { describe, expect, it } from "vitest";
import { offsetLine, outlineRun, smoothLine } from "../src/core/geo/shapes";
import type { WorldDef } from "../src/core/data/types";

describe("shapes", () => {
  it("smoothLine keeps the ends and adds points", () => {
    const out = smoothLine([[0, 0], [10, 0], [10, 10]], 2);
    expect(out[0]).toEqual([0, 0]);
    expect(out[out.length - 1]).toEqual([10, 10]);
    expect(out.length).toBeGreaterThan(3);
  });

  it("offsetLine shifts a line sideways", () => {
    const out = offsetLine([[0, 0], [10, 0]], 2);
    expect(out.every((p) => Math.abs(Math.abs(p[1]) - 2) < 1e-9)).toBe(true);
  });

  it("outlineRun returns the longest stretch of accepted edges", () => {
    // Two squares side by side: A (0..10) and B (10..20) share the edge x = 10.
    const world = {
      vertices: { a: [0, 0], b: [10, 0], c: [10, 10], d: [0, 10], e: [20, 0], f: [20, 10] },
      regions: [
        { id: "A", name: "A", terrain: "plains", parts: [["a", "b", "c", "d"]] },
        { id: "B", name: "B", terrain: "plains", parts: [["b", "e", "f", "c"]] },
      ],
    } as unknown as WorldDef;
    const shared = outlineRun(world, "A", (_a, _b, o) => o.includes("B"));
    expect(shared).toEqual([[10, 0], [10, 10]]);
    const outer = outlineRun(world, "A", (_a, _b, o) => o.length === 1);
    expect(outer).toHaveLength(4); // c -> d -> a -> b
  });
});
