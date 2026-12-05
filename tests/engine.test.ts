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
    expect(e.state.regions["r_grodzisko"]).toEqual({ owner: "f_kingdom", outpost: 2 });
    expect(e.owned("f_kingdom")).toEqual(["r_grodzisko", "r_polana_kmieca"]);
  });

  it("is deterministic: same seed and commands give the same state", () => {
    const script: [number, Command][] = [
      [0, { type: "claim", faction: "f_kingdom", region: "r_dabrowa" }],
      [3, { type: "survey", faction: "f_kingdom", region: "r_sosnowe_zbocza" }],
    ];
    const a = playScript(script, 3 * 360);
    const b = playScript(script, 3 * 360);
    expect(stateHash(a.state)).toBe(stateHash(b.state));
    // AI factions actually did something over three years.
    expect(a.owned("f_bandits").length).toBeGreaterThan(1);
  });

  it("survey → claim → outpost flow follows the rules", () => {
    const e = Engine.newGame(testData());
    const far = "r_sosnowe_zbocza";
    expect(e.canClaim("f_kingdom", far).ok).toBe(false); // not surveyed, not adjacent
    expect(e.canSurvey("f_kingdom", far).ok).toBe(true); // adjacent to surveyed neighbour Dąbrowa
    expect(e.canClaim("f_kingdom", "r_morze_1").ok).toBe(false); // impassable sea
    const gold = e.state.factions.f_kingdom.resources.gold;
    expect(e.apply({ type: "claim", faction: "f_kingdom", region: "r_dabrowa" }).ok).toBe(true);
    expect(e.state.factions.f_kingdom.resources.gold).toBe(gold - 40);
    e.run(e.content.rules.outpost.days + 600);
    expect(e.state.regions["r_dabrowa"].owner).toBe("f_kingdom");
    expect(e.state.log.some((l) => l.text.includes("Dąbrowa"))).toBe(true);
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
