import { describe, expect, it, beforeAll, afterAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { strengthHidden } from "../src/core/data/spoils";
import type { GameData } from "../src/core/data/types";
import { loadGameData } from "../src/shared/loadData";

/** Red and yellow foes drawn for each campaign (docs/systems/BOSSES.md). */
let data: GameData;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
  data = await loadGameData(new URLSearchParams());
});
afterAll(() => vi.unstubAllGlobals());

const game = (seed = 7) => Engine.newGame({ ...data, scenario: { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) } }, seed);
const army = (e: Engine, city: string) => {
  const u = { id: e.state.nextId++, faction: e.state.player, kind: "army" as const, name: "Testowa armia", companies: Array(12).fill("royal_guard") as string[], at: city, route: [] as string[] };
  e.state.units.push(u);
  return u;
};
const cities = (e: Engine) => new Set(e.spoils.living().map((m) => m.city));

describe("the foes of a new campaign", () => {
  it("stand only at some places, differently every time, and stronger than listed", () => {
    const a = game(1), b = game(2);
    expect(cities(a).size).toBeGreaterThan(data.world.settlements.length * 0.15);
    expect(cities(a).size).toBeLessThan(data.world.settlements.length * 0.35);
    expect([...cities(a)].sort()).not.toEqual([...cities(b)].sort());
    const soft = new Set(a.state.wilds!.soft);
    // Lairs by the starting towns keep their listed strength; the rest are stronger.
    for (const m of a.spoils.living()) expect(m.strength).toBeGreaterThan(a.spoils.foeById.get(m.id)!.strength * (soft.has(m.id) ? 0.99 : 1.2));
    for (const c of Object.keys(a.state.cities)) if (a.state.cities[c].owner) expect(cities(a).has(c), c).toBe(false);
    for (const area of data.world.areas!) if (a.spoils.foes.some((m) => !m.pack && !("relic" in m) && a.spoils.regionOf(m.city)?.area === area.id))
      expect(a.spoils.bossesOf(area.id).length, area.name).toBeGreaterThan(0);
  });

  it("red ones attack an arriving army and block outposts and settlers; yellow ones leave it alone", () => {
    const e = game(), me = e.state.player;
    const red = e.spoils.living().find((m) => m.hostile && !m.pack)!;
    const yellow = e.spoils.living().find((m) => !m.hostile && e.wilds.monstersAt(m.city).every((x) => !x.hostile))!;
    army(e, yellow.city);
    e.step();
    expect(e.war.pending).toBeUndefined();
    e.state.factions[me].surveyed.push(red.city);
    expect(e.canClaim(me, red.city).reason).toContain(red.name);
    e.state.cities[red.city].owner = me;
    expect(e.canSettle(me, red.city).reason).toContain("pokonaj");
    army(e, red.city);
    e.step();
    expect(e.war.pending?.sides.some((s) => s.foe === red.id)).toBe(true);
  });

  it("hides the strength of some until they have been fought", () => {
    const e = game(), bosses = e.spoils.living().filter((m) => !m.pack);
    const hidden = bosses.filter((m) => strengthHidden(e.state.wilds, m.id));
    expect(hidden.length).toBeGreaterThan(bosses.length * 0.2);
    expect(hidden.length).toBeLessThan(bosses.length * 0.5);
    army(e, hidden[0].city);
    expect(e.apply({ type: "slay", faction: e.state.player, monster: hidden[0].id }).ok || e.war.pending !== undefined).toBe(true);
    expect(strengthHidden(e.state.wilds, hidden[0].id)).toBe(false);
  });

  it("turns a provoked neutral red, and keeps the draw through a save", () => {
    const e = game();
    const shy = e.spoils.living().find((m) => m.turns && !m.hostile)!;
    e.spoils.holds(shy.id, 1);
    expect(e.wilds.hostileAt(shy.city)?.id).toBe(shy.id);
    const { state } = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), data);
    expect(new Engine(data, state!).spoils.living()).toEqual(e.spoils.living());
  });
});
