import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { importImage } from "../src/editor/importImage";
import { validateWorld } from "../src/core/data/validate";
import { edgeOwners } from "../src/core/geo/geometry";
import { testData } from "./helpers";

const png = (p: string) => PNG.sync.read(readFileSync(new URL(p, import.meta.url)));

describe("image importer", () => {
  const img = png("../docs/examples/mapa-przyklad.png");
  const csv = readFileSync(new URL("../docs/examples/mapa-przyklad.csv", import.meta.url), "utf8");
  const { world, report } = importImage(img, { csv });

  it("finds every coloured region and names it from the CSV", () => {
    expect(report.regions).toBe(20);
    expect(report.unnamedColors).toEqual([]);
    expect(report.unusedCsv).toEqual([]);
    expect(world.regions.find((r) => r.name === "Grodzisko")?.terrain).toBe("plains");
  });

  it("produces data that validates, with shared borders", () => {
    const errors = validateWorld(world, testData().content).filter((i) => i.severity === "error");
    expect(errors.map((e) => e.message)).toEqual([]);
    // Neighbouring regions really share edges (not just touch).
    const shared = [...edgeOwners(world).values()].filter((o) => o.length === 2).length;
    expect(shared).toBeGreaterThan(50);
  });

  it("extracts settlements and roads cut into region-to-region pieces", () => {
    expect(report.settlements).toBe(15);
    expect(world.roads.filter((r) => r.kind === "highway").length).toBeGreaterThan(0);
    expect(world.roads.filter((r) => r.kind === "road").length).toBeGreaterThan(0);
    const grod = world.regions.find((r) => r.name === "Grodzisko")!.id;
    const roads = world.roads.filter((l) => l.a === grod || l.b === grod);
    expect(roads.length).toBeGreaterThanOrEqual(2);
    expect(world.roads.every((r) => r.a !== r.b)).toBe(true);
  });

  it("merges stray pixels and keeps unique colours separate", () => {
    const W = 40, H = 30;
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const c = x < 20 ? [200, 50, 50] : [50, 200, 50];
        data.set([...c, 255], i);
      }
    data.set([10, 10, 250, 255], (5 * W + 5) * 4); // one stray pixel
    const r = importImage({ width: W, height: H, data }, { minRegionPx: 4 });
    expect(r.report.regions).toBe(2);
    expect(r.report.mergedSpecks).toBe(1);
    expect(r.world.roads.length).toBe(0); // no roads drawn, so no connection
    expect(r.world.continents.length).toBe(1);
  });
});
