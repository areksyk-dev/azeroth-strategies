import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { loadGameData } from "../src/shared/loadData";
import { validateAll } from "../src/core/data/validate";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());

const ME = "f_crown", P = "p_stormwind";
const game = async () => Engine.newGame(await loadGameData(new URLSearchParams()));
const act = (e: Engine, a: "accept" | "complete" | "pay" | "refuse" | "loan" | "hire" | "unique") => e.apply({ type: "power", faction: ME, power: P, act: a });
const rich = (e: Engine) => Object.assign(e.state.factions[ME].resources, { gold: 5000, food: 5000, stone: 5000, wood: 5000, influence: 500 });

describe("dealings with the sleeping powers", () => {
  it("every power has tasks and a unit of its own that cannot be recruited", async () => {
    const e = await game();
    expect(validateAll(e.world, e.content, e.scenario).filter((i) => i.severity === "error")).toEqual([]);
    for (const f of e.scenario.factions.filter((x) => x.sleeping)) {
      const info = e.powers.def!.powers[f.profile!];
      expect(info.tasks.length, f.id).toBeGreaterThanOrEqual(5);
      expect(e.companyById.get(info.unique)?.recruitable, f.id).toBe(false);
      expect(f.sleeping!.companies, f.id).toContain(info.unique);
    }
  });

  it("a task done raises trust, and trust opens the favours in turn", async () => {
    const e = await game();
    rich(e);
    expect(e.powers.known()).toContain(P);
    expect(act(e, "loan").reason).toMatch(/zaufania 40/);
    expect(e.diplomacy.canPropose(ME, P, "alliance").ok).toBe(false);
    expect(act(e, "accept").ok).toBe(true);
    expect(act(e, "complete").ok).toBe(true);
    expect(e.powers.peek(P).trust).toBe(32);
    expect(e.powers.peek(P).done).toBe(1);
    e.powers.with(P).trust = 60;
    expect(act(e, "loan").ok).toBe(true);
    expect(act(e, "hire").ok).toBe(true);
    expect(act(e, "unique").ok).toBe(true);
    const lent = e.unitsOf(ME).find((u) => u.lent)!;
    expect(lent.companies).not.toContain("pw_crown_guard");
    expect(e.unitsOf(ME).some((u) => u.companies?.includes("pw_crown_guard"))).toBe(true);
    // The hired army leaves when its time is over.
    for (let m = 0; m < 24; m++) e.powers.monthly();
    expect(e.unitsOf(ME).some((u) => u.lent)).toBe(false);
  });

  it("an unanswered demand brings a punitive army that takes its due and goes home", async () => {
    const e = await game();
    rich(e);
    e.state.wilds!.camps = {};
    for (let m = 0; m < 36; m++) e.powers.monthly();
    expect(e.powers.peek(P).demand).toMatchObject({ kind: "tribute" });
    const before = e.state.factions[ME].resources.gold;
    expect(act(e, "refuse").ok).toBe(true);
    const army = e.unitsOf(P).find((u) => u.expedition)!;
    expect(e.powers.peek(P).trust).toBe(0);
    const save = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), { world: e.world, content: e.content, scenario: e.scenario }).state!;
    expect(stateHash(save)).toBe(stateHash(e.state));
    for (let d = 0; d < 400 && army.expedition; d++) e.step();
    expect(army.expedition).toBeUndefined();
    expect(army.at).toBe("s_stormwind");
    expect(e.state.factions[ME].resources.gold).toBeLessThan(before);
  }, 120_000);
});

describe("taking a power over", () => {
  type Way = "greatAccept" | "greatComplete" | "inherit" | "coup" | "strike";
  const go = (e: Engine, a: Way) => e.apply({ type: "power", faction: ME, power: P, act: a });

  it("inheritance: trust and three great tasks hand over the seat and most of the hosts", async () => {
    const e = await game();
    rich(e);
    expect(go(e, "inherit").reason).toMatch(/zaufania 80/);
    e.powers.with(P).trust = 80;
    expect(go(e, "inherit").reason).toMatch(/wielkie zadania/);
    e.powers.with(P).great = 3;
    expect(go(e, "inherit").ok).toBe(true);
    expect(e.ownerOf("s_stormwind")).toBe(ME);
    expect(e.capitalCity(ME)).toBe("s_stormwind");
    expect(e.unitsOf(P)).toEqual([]);
    expect(e.unitsOf(ME).filter((u) => u.companies?.includes("pw_crown_guard")).length).toBeGreaterThanOrEqual(4);
    expect(e.powers.known()).not.toContain(P);
  });

  it("coup: the agents bring half the hosts over and open the gates", async () => {
    const e = await game();
    rich(e);
    expect(e.diplomacy.canDeclareWar(ME, P, "none", "humiliation").reason).toMatch(/mocy/);
    e.powers.with(P).trust = 40;
    expect(go(e, "coup").ok).toBe(true);
    for (let m = 0; m < 12; m++) e.powers.monthly();
    const before = e.unitsOf(P).length;
    expect(go(e, "strike")).toEqual({ ok: true });
    expect(e.diplomacy.atWar(ME, P)).toBe(true);
    expect(e.unitsOf(P).length).toBe(before - Math.floor(before / 2));
    expect(e.starbase.garrison("s_stormwind")).toEqual([]);
    // The loyal hosts beaten, our army takes the city.
    e.state.units = e.state.units.filter((u) => u.faction !== P);
    const army = e.unitsOf(ME).find((u) => u.companies?.includes("pw_crown_guard"))!;
    army.at = "s_stormwind";
    expect(e.war.occupy(ME, army.id).ok).toBe(true);
    for (let d = 0; d < 11; d++) e.war.daily();
    expect(e.ownerOf("s_stormwind")).toBe(ME);
    expect(e.capitalCity(ME)).toBe("s_stormwind");
  });
});
