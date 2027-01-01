import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { loadGameData } from "../src/shared/loadData";
import { validateAll } from "../src/core/data/validate";
import { rollStarts } from "../src/core/data/races";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "?realm=f_senjin" });
});
afterAll(() => vi.unstubAllGlobals());

const ME = "f_senjin";
const load = () => loadGameData(new URLSearchParams({ realm: ME }));

describe("trolls", () => {
  it("start on the coast of Durotar or in the Hinterlands, with their own buildings and companies", async () => {
    const data = await load();
    const e = Engine.newGame(data);
    expect(validateAll(e.world, e.content, e.scenario).filter((i) => i.severity === "error")).toEqual([]);
    expect(e.state.player).toBe(ME);
    expect(e.ownerOf("s_senjin_village")).toBe(ME);
    expect(e.races.of(ME)?.id).toBe("troll");
    expect(e.state.cities.s_senjin_village.buildings.some((b) => b.startsWith("tr_"))).toBe(true);
    const far = Engine.newGame({ ...data, scenario: rollStarts(data.scenario, ME, "r_revantusk_village", () => 0) });
    expect(far.ownerOf("s_revantusk_village")).toBe(ME);
    expect(validateAll(far.world, far.content, far.scenario).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("a loa gives its gift by favour; offerings feed it and voodoo spends it", async () => {
    const e = Engine.newGame(await load());
    const f = e.state.factions[ME];
    Object.assign(f.resources, { food: 500, mojo_root: 20 });
    expect(e.apply({ type: "chooseLoa", faction: ME, loa: "turtle" }).ok).toBe(true);
    expect(e.races.loa.sets(ME).map((s) => s.name)).toContain("Stary Żółw");
    expect(e.apply({ type: "offerLoa", faction: ME }).ok).toBe(true);
    expect(e.races.loa.state(ME)!.favor).toBe(65);
    expect(e.apply({ type: "offerLoa", faction: ME }).ok).toBe(false);
    const enemy = e.unitsOf("p_stormwind").find((u) => u.kind === "army")!;
    expect(e.apply({ type: "voodoo", faction: ME, unit: enemy.id }).reason).toMatch(/wroga/);
    e.diplomacy.startWar(ME, "p_stormwind");
    const before = e.armyPower(enemy);
    expect(e.apply({ type: "voodoo", faction: ME, unit: enemy.id }).ok).toBe(true);
    expect(e.armyPower(enemy)).toBeLessThan(before);
    const save = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), { world: e.world, content: e.content, scenario: e.scenario }).state!;
    expect(stateHash(save)).toBe(stateHash(e.state));
  });

  it("the computer leads them through some years without trouble", async () => {
    const data = await loadGameData(new URLSearchParams());
    const e = Engine.newGame(data);
    for (let d = 0; d < 900; d++) e.step();
    expect(e.owned(ME).length).toBeGreaterThanOrEqual(1);
    expect(e.state.factions[ME].loa?.patron).toBeDefined();
  }, 300_000);
});
