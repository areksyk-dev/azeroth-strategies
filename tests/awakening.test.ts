import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { loadGameData } from "../src/shared/loadData";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());

const ME = "f_crown", SW = "p_stormwind", ORG = "p_orgrimmar";
const game = async () => Engine.newGame(await loadGameData(new URLSearchParams()));

describe("awakening of the sleeping powers", () => {
  it("never before year 60, whatever the signs", async () => {
    const e = await game();
    e.state.date.year = 60;
    for (const f of e.scenario.factions.filter((x) => x.sleeping)) expect(e.awakening.reason(f.id), f.id).toBeUndefined();
  });

  it("a woken power demands an answer, and silence is resistance", async () => {
    const e = await game();
    e.state.date.year = 61;
    e.awakening.wake(SW, "test");
    expect(e.sleeping(SW)).toBeUndefined();
    expect(e.awakening.awake(SW)?.choice).toBe(6);
    const save = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), { world: e.world, content: e.content, scenario: e.scenario }).state!;
    expect(stateHash(save)).toBe(stateHash(e.state));
    for (let m = 0; m < 6; m++) e.awakening.monthly();
    expect(e.awakening.awake(SW)?.stance).toBe("resist");
    expect(e.diplomacy.atWar(ME, SW)).toBe(true);
  });

  it("vassalage and tribute keep the peace", async () => {
    for (const act of ["submit", "tribute"] as const) {
      const e = await game();
      e.awakening.wake(SW, "test");
      expect(e.apply({ type: "power", faction: ME, power: SW, act })).toEqual({ ok: true });
      expect(e.diplomacy.atWar(ME, SW)).toBe(false);
      if (act === "submit") expect(e.diplomacy.overlordOf(ME)).toBe(SW);
      else expect(e.state.diplomacy!.tributes).toContainEqual(expect.objectContaining({ from: ME, to: SW }));
    }
  });

  it("the titans go to war after year 100 and their armies march", async () => {
    const e = await game();
    e.state.date.year = 101;
    e.awakening.wake(SW, "test");
    e.awakening.wake(ORG, "test");
    e.awakening.monthly();
    const war = e.awakening.titanWar()!;
    expect(war).toBeDefined();
    expect(e.diplomacy.atWar(SW, ORG)).toBe(true);
    expect(e.unitsOf(SW).some((u) => u.leg || u.route.length)).toBe(true);
    expect(e.apply({ type: "power", faction: ME, power: SW, act: "side" })).toEqual({ ok: true });
    expect(e.diplomacy.atWar(ME, ORG)).toBe(true);
    for (let d = 0; d < 400; d++) e.step();
  }, 300_000);

  it("a lost host of a sleeping power is raised again in time", async () => {
    const e = await game();
    const armies = e.unitsOf(SW).filter((u) => u.kind === "army");
    e.state.units = e.state.units.filter((u) => u !== armies[0]);
    for (let m = 0; m < 59; m++) e.awakening.monthly();
    expect(e.unitsOf(SW).filter((u) => u.kind === "army").length).toBe(armies.length - 1);
    e.awakening.monthly();
    expect(e.unitsOf(SW).filter((u) => u.kind === "army").length).toBe(armies.length);
  });
});
