import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ContentDef, Vec2, WorldDef } from "../src/core/data/types";
import { CityGraph } from "../src/core/geo/cityGraph";
import { polylineLength, RegionLocator } from "../src/core/geo/roads";

const load = <T>(path: string) => JSON.parse(readFileSync(`public/data/${path}`, "utf8")) as T;

describe("borders and roads", () => {
  const content = load<ContentDef>("content/base.json");

  it.each(["continent-1", "kalimdor"])("%s: a road between neighbours stays on their own ground", (id) => {
    const world = load<WorldDef>(`worlds/${id}.json`);
    const locator = new RegionLocator(world);
    const region = new Map(world.settlements.map((s) => [s.id, s.region]));
    const graph = new CityGraph(world, content);
    const strays: string[] = [];
    for (const [from, edges] of graph.adj)
      for (const edge of edges) {
        // Sea lanes, and ways that go partly by water, are left as charted.
        if (from > edge.to || edge.kind === "sea" || graph.neighbours(edge.to).find((back) => back.to === from)!.kind === "sea") continue;
        const foreign = new Map<string, number>();
        for (let i = 1; i < edge.points.length; i++) {
          const [a, b]: Vec2[] = [edge.points[i - 1], edge.points[i]];
          const length = polylineLength([a, b]), steps = Math.ceil(length);
          for (let k = 0; k < steps; k++) {
            const t = (k + 0.5) / steps;
            const at = locator.at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])?.id;
            if (at && at !== region.get(from) && at !== region.get(edge.to)) foreign.set(at, (foreign.get(at) ?? 0) + length / steps);
          }
        }
        // A clipped corner is not a passage.
        if ([...foreign.values()].some((length) => length > 30)) strays.push(`${from} - ${edge.to}: ${[...foreign].map(([r, l]) => `${r} ${l.toFixed(0)}`)}`);
      }
    expect(strays).toEqual([]);
  });
});
