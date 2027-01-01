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
  vi.stubGlobal("location", { search: "?realm=f_gnomeregan" });
});
afterAll(() => vi.unstubAllGlobals());

const ME = "f_gnomeregan", CAMP = "s_gnomeregan_reclamation_camp", CITY = "s_gnomeregan";
const game = async () => Engine.newGame(await loadGameData(new URLSearchParams({ realm: ME })));

describe("gnomes", () => {
  it("start in a town at the reclamation camp with their own buildings", async () => {
    const e = await game();
    expect(validateAll(e.world, e.content, e.scenario).filter((i) => i.severity === "error")).toEqual([]);
    expect(e.ownerOf(CAMP)).toBe(ME);
    expect(e.races.of(ME)?.id).toBe("gnome");
    expect(e.state.cities[CAMP].buildings.some((b) => b.startsWith("gn_"))).toBe(true);
    for (let d = 0; d < 200; d++) e.step();
    expect(e.popOf(CAMP)).toBeGreaterThan(0);
  }, 120_000);

  it("an invention takes months and may blow up; what works stays", async () => {
    const e = await game();
    const f = e.state.factions[ME];
    Object.assign(f.resources, { gold: 2000, cogparts: 100, wood: 500, sparkcrystal: 50, alloys: 100 });
    expect(e.apply({ type: "invent", faction: ME, invention: "reactor" }).reason).toMatch(/Świder/);
    expect(e.apply({ type: "invent", faction: ME, invention: "heater" }).ok).toBe(true);
    expect(e.apply({ type: "invent", faction: ME, invention: "loom" }).ok).toBe(false);
    for (let m = 0; m < 6; m++) e.races.workshop.monthly(f);
    const s = e.races.workshop.state(ME)!;
    expect(s.active).toBeUndefined();
    expect(s.done.includes("heater") || s.failed!.heater === 1).toBe(true);
    const save = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), { world: e.world, content: e.content, scenario: e.scenario }).state!;
    expect(stateHash(save)).toBe(stateHash(e.state));
  });

  it("the lost city comes back once cleared and held by an army", async () => {
    const e = await game();
    const f = e.state.factions[ME];
    Object.assign(f.resources, { gold: 2000, stone: 1000, cogparts: 100 });
    for (const m of e.wilds.monstersAt(CITY)) e.state.wilds!.slain.push(m.id);
    expect(e.wilds.monstersAt(CITY)).toEqual([]);
    expect(e.apply({ type: "reclaim", faction: ME }).reason).toMatch(/armia/);
    e.state.units.push({ id: e.state.nextId++, faction: ME, kind: "army", name: "Powrót", at: CITY, route: [], companies: Array(6).fill("gn_mech_suits") });
    expect(e.apply({ type: "reclaim", faction: ME })).toEqual({ ok: true });
    expect(e.ownerOf(CITY)).toBe(ME);
    expect(e.capitalCity(ME)).toBe(CITY);
  });
});
