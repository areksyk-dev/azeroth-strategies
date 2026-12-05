import { describe, expect, it } from "vitest";
import { Engine, type Command } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { testData } from "./helpers";

function playScript(commands: [number, Command][], days: number) {
  const e = Engine.newGame(testData());
  for (let d = 0; d < days; d++) {
    for (const [at, c] of commands) if (at === d) e.apply(c);
    e.step();
  }
  return e;
}

describe("engine", () => {
  it("starts with scenario ownership and capital garrison", () => {
    const e = Engine.newGame(testData());
    expect(e.state.cities["s_grodzisko"]).toMatchObject({ owner: "f_kingdom", level: 2 });
    expect(e.owned("f_kingdom")).toEqual(["s_grodzisko", "s_polana_kmieca"]);
    expect(e.unitsOf("f_kingdom").map((u) => u.kind).sort()).toEqual(["builder", "scout"]);
  });

  it("is deterministic: same seed and commands give the same state", () => {
    const a = playScript([], 3 * 360);
    const b = playScript([], 3 * 360);
    expect(stateHash(a.state)).toBe(stateHash(b.state));
    // AI factions actually did something over three years.
    expect(a.owned("f_bandits").length).toBeGreaterThan(1);
  });

  it("survey → claim → outpost flow follows the rules", () => {
    const e = Engine.newGame(testData());
    for (const f of e.scenario.factions) if (f.id !== "f_kingdom") f.ai = "none";
    const me = "f_kingdom";
    const target = e.owned(me).flatMap((c) => e.graph.neighbours(c).map((x) => x.to)).find((c) => e.ownerOf(c) === null && !e.isImpassable(c))!;
    expect(e.canClaim(me, target).ok).toBe(false); // not surveyed yet
    expect(e.canSurvey(me, target).ok).toBe(true);
    const gold = e.state.factions[me].resources.gold;
    expect(e.apply({ type: "survey", faction: me, city: target }).ok).toBe(true);
    expect(e.state.factions[me].resources.gold).toBe(gold - (e.content.rules.survey.cost.gold ?? 0));
    for (let i = 0; i < 2000 && !e.state.factions[me].surveyed.includes(target); i++) e.step();
    expect(e.state.factions[me].surveyed).toContain(target);
    const g2 = e.state.factions[me].resources.gold;
    expect(e.canClaim(me, target).ok).toBe(true);
    expect(e.apply({ type: "claim", faction: me, city: target }).ok).toBe(true);
    expect(e.state.factions[me].resources.gold).toBe(g2 - (e.outpostCost(me, target).gold ?? 0));
    for (let i = 0; i < 3000 && e.ownerOf(target) !== me; i++) e.step();
    expect(e.ownerOf(target)).toBe(me);
    expect(e.state.log.some((l) => l.text.includes(e.cityById.get(target)!.name))).toBe(true);
  });

  it("monthly income is applied on month rollover", () => {
    const e = Engine.newGame(testData());
    const before = e.state.factions.f_kingdom.resources.food;
    const inc = e.monthlyBalance("f_kingdom").total.food ?? 0;
    e.run(30);
    expect(e.state.date.month).toBe(2);
    expect(e.state.factions.f_kingdom.resources.food).toBe(before + inc);
  });

  it("save/load round-trip resumes identically", () => {
    const a = playScript([], 200);
    const save = JSON.parse(JSON.stringify(toSave(a.state)));
    const loaded = fromSave(save, testData());
    expect(loaded.error).toBeUndefined();
    const b = new Engine(testData(), loaded.state!);
    a.run(400);
    b.run(400);
    expect(stateHash(b.state)).toBe(stateHash(a.state));
  });

  it("rejects saves for another world", () => {
    const save = toSave(Engine.newGame(testData()).state);
    save.worldId = "other";
    expect(fromSave(save, testData()).error).toBeTruthy();
  });
});
