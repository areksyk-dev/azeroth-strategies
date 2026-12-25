import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ContentDef } from "../src/core/data/types";
import { buildField, groundAt, type BattleSiteDef } from "../src/core/battle/field";
import { walkable } from "../src/core/battle/paths";
import { autoDeploy, runBattle, type BattleSetup } from "../src/core/battle/sim";
import { Crowd } from "../src/game/battle/topdown/crowd";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const content = load<ContentDef>("content/base.json");
const company = (id: string) => content.companies!.find((c) => c.id === id)!;
const goldshire = buildField(load<BattleSiteDef>("battlesites/s_goldshire.json"));

const HOST = ["footmen", "footmen", "longbow_company", "mounted_patrol", "field_mages", "field_priests"].map(company);
const setup: BattleSetup = {
  field: goldshire, seed: 3,
  sides: [
    { faction: "a", name: "A", edge: "W", attacker: true, companies: HOST.map((c) => ({ company: c })) },
    { faction: "b", name: "B", edge: "E", attacker: false, companies: HOST.map((c) => ({ company: c })) },
  ],
};

describe("the painted Goldshire battlefield", () => {
  it("has the painting's houses, lake, woods and roads under it", () => {
    const has = (g: string) => goldshire.ground.filter((x) => x === g).length;
    for (const g of ["building", "water", "forest", "road", "open"]) expect(has(g)).toBeGreaterThan(20);
    // The middle of the lake (painting pixels 985, 480) is water.
    expect(groundAt(goldshire, (985 / 1536) * 360, (480 / 1024) * 240)).toBe("water");
  });
});

describe("the soldiers of the top-down view", () => {
  const places = [0, 1].map((s) => autoDeploy(goldshire, setup.sides[s].edge, HOST, !setup.sides[s].attacker));
  const result = runBattle(setup);

  it("are one to a man, fall as the simulation says and never stand in a house or the lake", () => {
    const regs = [0, 1].flatMap((s) => HOST.map((c) => ({ side: s as 0 | 1, company: c, men: c.soldiers })));
    const crowd = new Crowd(goldshire, regs);
    const at = [...places[0], ...places[1]];
    crowd.begin(result, at);
    const alive = () => crowd.companies.reduce((a, c) => a + c.men.filter((m) => m.alive).length, 0);
    expect(alive()).toBe(regs.reduce((a, r) => a + r.men, 0));
    let bad = 0, checked = 0, corpses = 0;
    for (let tick = 0; tick <= result.ticks + 16; tick += 8 / 30) {
      crowd.update(1 / 30, Math.min(tick, result.ticks));
      corpses += crowd.effects.filter((e) => e.kind === "corpse").length;
      crowd.effects.length = 0;
      for (const c of crowd.companies) for (const m of c.men) if (m.alive && !m.left) { checked++; if (!walkable(goldshire, m.x, m.y)) bad++; }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(bad / checked).toBeLessThan(0.002);
    expect(corpses).toBeGreaterThan(0);
    result.regiments.forEach((r, i) => {
      const left = crowd.companies[i].men.filter((m) => m.alive).length;
      if (r.destroyed) expect(left).toBe(0);
      else expect(Math.abs(left - r.men)).toBeLessThanOrEqual(1);
    });
  }, 60_000);
});
