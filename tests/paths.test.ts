import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ContentDef } from "../src/core/data/types";
import { MOVE_COST, buildField, generateSite, groundAt, siteGround, type BattleSiteDef, type Field } from "../src/core/battle/field";
import { clearLine, flowField, walkStep, walkable } from "../src/core/battle/paths";
import { runBattle } from "../src/core/battle/sim";
import { townSite } from "../src/core/battle/places";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const content = load<ContentDef>("content/base.json");
const company = (id: string) => content.companies!.find((c) => c.id === id)!;
const goldshire = buildField(load<BattleSiteDef>("../../tests/battlefields/goldshire-river.json"));

/** Walk from A to B step by step; every point on the way must be standing ground. */
function walk(field: Field, from: [number, number], to: [number, number], step = 0.9, max = 2000) {
  let [x, y] = from;
  const trail: [number, number][] = [[x, y]];
  for (let i = 0; i < max && Math.hypot(to[0] - x, to[1] - y) > 0.5; i++) {
    [x, y] = walkStep(field, x, y, to[0], to[1], step);
    trail.push([x, y]);
  }
  return trail;
}
const reached = (trail: [number, number][], to: [number, number]) => Math.hypot(trail[trail.length - 1][0] - to[0], trail[trail.length - 1][1] - to[1]) <= 0.5;

describe("walking round obstacles", () => {
  const house: BattleSiteDef = { id: "h", name: "H", size: [80, 60], features: [{ kind: "building", at: [40, 30], size: [12, 8] }] };
  const field = buildField(house);

  it("nobody stands in a house or right against its walls", () => {
    expect(walkable(field, 40, 30)).toBe(false);
    expect(walkable(field, 40 + 6.4, 30)).toBe(false); // under the eaves
    expect(walkable(field, 40 + 8, 30)).toBe(true);
    expect(clearLine(field, 20, 30, 60, 30)).toBe(false);
    expect(clearLine(field, 20, 10, 60, 10)).toBe(true);
  });

  it("goes round a house instead of through it", () => {
    const trail = walk(field, [20, 30], [60, 30]);
    expect(reached(trail, [60, 30])).toBe(true);
    for (const [x, y] of trail) expect(walkable(field, x, y)).toBe(true);
    // Not a long detour either: about the length of the way round the house.
    expect(trail.length).toBeLessThan(70);
  });

  it("goes through the gap between two houses", () => {
    const street = buildField({
      id: "s", name: "S", size: [100, 80], features: [
        { kind: "building", at: [50, 15], size: [10, 30] },
        { kind: "building", at: [50, 65], size: [10, 30] },
      ],
    });
    const trail = walk(street, [20, 40], [80, 40]);
    expect(reached(trail, [80, 40])).toBe(true);
    for (const [x, y] of trail) expect(walkable(street, x, y)).toBe(true);
    // The way runs through the street between the houses (y 30..50), not round the field.
    const mid = trail.find(([x]) => Math.abs(x - 50) < 1)!;
    expect(mid[1]).toBeGreaterThan(30);
    expect(mid[1]).toBeLessThan(50);
  });

  it("crosses a mountain ridge only through its pass", () => {
    const site: BattleSiteDef = {
      id: "m", name: "M", size: [240, 160],
      features: [{ kind: "ridge", path: [[-40, 80], [280, 80]], width: 50, h: 40, passes: [[180, 80]] }],
    };
    const ridge = buildField(site);
    expect(siteGround(site, [60, 80])).toBe("rock");
    expect(siteGround(site, [180, 80])).not.toBe("rock");
    const trail = walk(ridge, [60, 20], [60, 140], 0.9, 4000);
    expect(reached(trail, [60, 140])).toBe(true);
    const crossing = trail.find(([, y]) => Math.abs(y - 80) < 0.6)!;
    expect(Math.abs(crossing[0] - 180)).toBeLessThan(12);
    for (const [x, y] of trail) expect(walkable(ridge, x, y)).toBe(true);
  });

  it("generated mountain fields can always be crossed from one side to the other", () => {
    let spurs = 0;
    for (let i = 0; i < 12; i++) {
      const site = generateSite(`s_mountain_${i}`, "M", i % 2 ? "peaks" : "mountains");
      if (site.features.some((f) => f.kind === "ridge" && f.passes?.length)) spurs++;
      const field = buildField(site);
      const flow = flowField(field, site.size[0] - 4, site.size[1] / 2);
      const from = [...Array(40).keys()].map((k) => [4, 20 + k * 5] as const).find(([x, y]) => walkable(field, x, y))!;
      expect(Number.isFinite(flow.dist[Math.floor(from[1] / 2) * flow.cols + Math.floor(from[0] / 2)])).toBe(true);
    }
    expect(spurs).toBeGreaterThan(0);
  });
});

describe("battle replay respects obstacles", () => {
  const humans = ["footmen", "footmen", "longbow_company", "mounted_patrol", "militia"].map((id) => ({ company: company(id) }));
  const check = (field: Field) => {
    const r = runBattle({
      field, seed: 11,
      sides: [
        { faction: "a", name: "A", edge: "W", attacker: true, companies: humans },
        { faction: "b", name: "B", edge: "E", attacker: false, companies: humans },
      ],
    });
    // Frames keep positions to a tenth of a metre: look within that rounding.
    const near = (x: number, y: number, ok: (x: number, y: number) => boolean) =>
      [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].some(([dx, dy]) => ok(x + dx, y + dy));
    for (const f of [r.start, ...r.frames]) for (const [x, y, , , state] of f.u) {
      if (state === 4) continue;
      expect(near(x, y, (a, b) => MOVE_COST[groundAt(field, a, b)] < Infinity)).toBe(true);
      expect(near(x, y, (a, b) => siteGround(field.site, [a, b]) !== "building")).toBe(true);
    }
    return r;
  };

  it("companies never stand in a house in Goldshire", () => { check(goldshire); }, 30_000);
  it("companies keep to the streets of a walled town", () => {
    check(buildField(townSite("s_stormwind", "Stormwind", "plains", true, "elwynn forest")));
  }, 30_000);
});
