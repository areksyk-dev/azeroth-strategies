import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { loadGameData } from "../src/shared/loadData";
import type { GameData } from "../src/core/data/types";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());
const load = (params: Record<string, string> = {}): Promise<GameData> => loadGameData(new URLSearchParams(params));

const VILLAGES = { f_crown: "s_goldshire", f_ironforge: "s_kharanos", f_orgrimmar: "s_razor_hill", f_thunder_bluff: "s_bloodhoof_village" };
const armies = (e: Engine, f: string) => e.state.units.filter((u) => u.faction === f && u.kind === "army");
const power = (e: Engine, f: string) => armies(e, f).reduce((sum, u) => sum + e.armyPower(u), 0);

describe("sleeping powers", () => {
  it("the four races begin in a village, without an army", async () => {
    const e = Engine.newGame(await load());
    for (const [realm, town] of Object.entries(VILLAGES)) {
      expect(e.owned(realm)).toEqual([town]);
      expect(armies(e, realm)).toHaveLength(0);
    }
  });

  it("the old capitals belong to powers far stronger than any young realm", async () => {
    const e = Engine.newGame(await load());
    expect(e.owned("p_stormwind")).toEqual(["s_stormwind"]);
    expect(e.state.cities.s_stormwind.level).toBe(6);
    expect(armies(e, "p_stormwind")).toHaveLength(6);
    expect(power(e, "p_stormwind")).toBeGreaterThan(18_000);
    expect(power(e, "p_orgrimmar")).toBeGreaterThan(power(e, "p_stormwind"));
    for (const f of e.scenario.factions.filter((x) => x.sleeping)) expect(power(e, f.id), f.id).toBeGreaterThan(9_000);
  });

  it("they sleep: ten years on, nothing of theirs has moved or grown", async () => {
    const e = Engine.newGame(await load());
    const powers = e.scenario.factions.filter((x) => x.sleeping).map((x) => x.id);
    const before = powers.map((f) => [e.owned(f), power(e, f), e.state.factions[f].resources]);
    const snapshot = JSON.stringify(before);
    for (let d = 0; d < 3600; d++) { if (e.war.pending) e.apply({ type: "fightBattle", faction: "f_crown" }); e.step(); }
    expect(JSON.stringify(powers.map((f) => [e.owned(f), power(e, f), e.state.factions[f].resources]))).toBe(snapshot);
    for (const x of e.state.diplomacy?.federations ?? []) expect(x.members.filter((m) => powers.includes(m))).toEqual([]);
  }, 60_000);

  it("send their own people a monthly support, and sign no alliance", async () => {
    const e = Engine.newGame(await load());
    expect(e.monthlyBalance("f_crown").lines.find((l) => l.label === "Wsparcie: Stormwind")?.bag).toEqual({ gold: 8 });
    expect(e.diplomacy.canPropose("f_crown", "p_stormwind", "alliance").ok).toBe(false);
  });

  it("stay out of a campaign saved before them: the realm keeps its capital", async () => {
    const data = await load();
    const save = JSON.parse(JSON.stringify(toSave(Engine.newGame(data).state)));
    const gone = data.scenario.factions.filter((f) => f.sleeping).map((f) => f.id);
    for (const id of gone) delete save.state.factions[id];
    save.state.factionOrder = save.state.factionOrder.filter((id: string) => !gone.includes(id));
    save.state.units = save.state.units.filter((u: { faction: string }) => !gone.includes(u.faction));
    const { state, error } = fromSave(save, data);
    expect(error).toBeUndefined();
    const e = new Engine(data, state!);
    expect(e.capitalCity("f_crown")).toBe("s_stormwind");
    expect(armies(e, "p_stormwind")).toHaveLength(0);
    e.run(120);
  });
});
