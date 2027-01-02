import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { validateAll } from "../src/core/data/validate";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import type { Unit } from "../src/core/sim/state";
import type { GameData } from "../src/core/data/types";
import { loadGameData } from "../src/shared/loadData";

/** The game exactly as the browser loads it, with every system switched on at once. */
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());
/** The systems here work between realms that already know each other (first contact has its own tests). */
const load = async (realm: string): Promise<GameData> => {
  const data = await loadGameData(new URLSearchParams({ realm }));
  data.scenario.firstContact = false;
  return data;
};

function army(e: Engine, city: string, n: number, more: Partial<Unit> = {}): Unit {
  const u: Unit = { id: e.state.nextId++, faction: e.state.player, kind: "army", name: "Testowa armia", companies: Array(n).fill("royal_guard"), companyLevels: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 5])), at: city, route: [], ...more };
  e.state.units.push(u);
  return u;
}

describe("the whole game together", () => {
  it.each(["f_crown", "f_ironforge", "f_orgrimmar", "f_thunder_bluff"])("has valid data, lives through a year and a save: %s", async (realm) => {
    const data = await load(realm);
    expect(validateAll(data.world, data.content, data.scenario).filter((i) => i.severity === "error")).toEqual([]);
    const e = Engine.newGame(data);
    expect(e.state.player).toBe(realm);
    for (const system of [e.trade, e.naval, e.enclaves, e.races, e.delves, e.spoils, e.raids, e.borders, e.diplomacy.senate]) expect(system).toBeDefined();
    const pass = (x: Engine, days: number) => { for (let d = 0; d < days; d++) { if (x.war.pending) x.apply({ type: "fightBattle", faction: realm }); x.step(); } };
    pass(e, 300);
    const { state } = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), data), copy = new Engine(data, state!);
    pass(e, 40);
    pass(copy, 40);
    expect(stateHash(copy.state)).toBe(stateHash(e.state));
  }, 60_000);

  it("the bosses of the dense lands are on the same scale as the older ones", async () => {
    const { content, world } = await load("f_crown");
    const area = new Map(world.settlements.map((s) => [s.id, world.regions.find((r) => r.id === s.region)?.area]));
    const fresh = new Set((JSON.parse(readFileSync(new URL("../public/data/content/wilds-places.json", import.meta.url), "utf8")) as { monsters: { id: string }[] }).monsters.map((m) => m.id));
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    for (const a of world.areas) {
      const here = content.wilds!.monsters.filter((m) => !m.pack && area.get(m.city) === a.id);
      const added = here.filter((m) => fresh.has(m.id)).map((m) => m.strength), old = here.filter((m) => !fresh.has(m.id)).map((m) => m.strength);
      if (!added.length || !old.length) continue;
      expect(mean(added) / mean(old), a.name).toBeGreaterThan(0.5);
      expect(mean(added) / mean(old), a.name).toBeLessThan(2.5);
    }
  });

  it("an army sails to the other continent, marches to a raid there and goes in", async () => {
    const data = await load("f_theramore");
    data.scenario = { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) };
    const e = Engine.newGame(data), me = "f_theramore", u = army(e, "s_theramore_isle", 10), gate = e.raids.byId.get("zul_gurub")!.city;
    expect(e.canMove(me, u.id, gate).ok).toBe(false);
    (e.naval.state.ports.s_theramore_isle = { yard: 1, ships: { transport: 4 }, orders: [], offers: [], nextOffer: 99 });
    const arrive = (city: string) => {
      for (let d = 0; d < 3000 && (u.at !== city || u.leg); d++) {
        if (e.war.pending) e.apply({ type: "fightBattle", faction: me });
        if (!u.leg && u.at !== city && !u.route.length) expect(e.apply({ type: "move", faction: me, unit: u.id, city })).toMatchObject({ ok: true });
        e.step();
      }
      expect(u.at).toBe(city);
    };
    expect(e.apply({ type: "sail", faction: me, unit: u.id, city: "s_booty_bay" }).ok).toBe(true);
    arrive("s_booty_bay");
    arrive(gate);
    expect(e.apply({ type: "raidEnter", faction: me, raid: "zul_gurub", armies: [u.id], difficulty: "normal" })).toEqual({ ok: true });
    // Inside, the army takes no orders, not even to board a ship.
    expect(e.canMove(me, u.id, "s_booty_bay").ok).toBe(false);
    expect(e.naval.crossing(me, u.id, "s_booty_bay").ok).toBe(false);
  }, 60_000);

  it("a tauren army flies over the sea straight to a raid, and the Horde sits together", async () => {
    const data = await load("f_thunder_bluff");
    data.scenario = { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) };
    const e = Engine.newGame(data), me = "f_thunder_bluff", home = e.capitalCity(me)!, raid = e.raids.byId.get("zul_gurub")!;
    expect(e.diplomacy.fed.of(me)).toBe(e.diplomacy.fed.of("f_orgrimmar"));
    // Alliance resolutions, technologies and the people of the race all count towards the march.
    const u = army(e, home, 10);
    expect(e.armyMarchBonus(u)).toBeCloseTo(e.bonus(me, "march"));
    e.naval.state.ports[home] = { yard: 3, ships: Object.fromEntries(e.naval.shipsOf(me).filter((x) => x.troops).map((x) => [x.id, 10])), orders: [], offers: [], nextOffer: 99 };
    expect(e.apply({ type: "sail", faction: me, unit: u.id, city: raid.city })).toMatchObject({ ok: true });
    for (let d = 0; d < 1000 && (u.at !== raid.city || u.leg); d++) {
      if (e.war.pending) e.apply({ type: "fightBattle", faction: me });
      e.step();
    }
    expect(u.at).toBe(raid.city);
    expect(e.apply({ type: "raidEnter", faction: me, raid: raid.id, armies: [u.id], difficulty: "normal" })).toEqual({ ok: true });
  }, 60_000);

  it("landing in a foreign port follows the rules of the borders", async () => {
    const data = await load("f_theramore"), e = Engine.newGame(data), me = "f_theramore";
    e.naval.state.ports.s_theramore_isle = { yard: 1, ships: { transport: 9 }, orders: [], offers: [], nextOffer: 99 };
    e.state.cities.s_booty_bay.owner = "f_orgrimmar";
    const u = army(e, "s_theramore_isle", 3), scout = e.unitsOf(me).find((x) => x.kind === "scout")!;
    e.diplomacy.rel("f_orgrimmar", me).closed = true;
    expect(e.naval.crossing(me, u.id, "s_booty_bay").ok).toBe(true);
    expect(e.naval.crossing(me, u.id, "s_booty_bay").warning).toContain("granica zamknięta");
    expect(e.naval.crossing(me, scout.id, "s_booty_bay").ok).toBe(false);
  });

  it("dwarves wake their portal and march through it to a friend's one over the sea", async () => {
    const e = Engine.newGame(await load("f_ironforge")), me = "f_ironforge", keep = "portal_keep", far = "s_theramore_isle";
    // A young realm starts in Kharanos; here the dwarves already hold Ironforge again.
    e.state.cities.s_ironforge = { ...e.state.cities.s_ironforge, owner: me };
    e.state.factions[me].research!.completed.push("magic.portal_attunement");
    Object.assign(e.state.factions[me].resources, { gold: 999, stone: 999, mana: 999 });
    expect(e.canBuild(me, "s_ironforge", keep)).toEqual({ ok: true });
    for (const c of ["s_ironforge", far]) e.state.cities[c].buildings.push(keep);
    const u = army(e, "s_ironforge", 3);
    // No treaty of their own is needed: the two sit in the same alliance.
    expect(e.canMove(me, u.id, far)).toEqual({ ok: true });
    e.apply({ type: "move", faction: me, unit: u.id, city: far });
    for (let i = 0; i < 5; i++) e.step();
    expect(u.at).toBe(far);
  });

  it("the Alliance and the Horde sit in senates of their own, and neutral enclaves stay outside", async () => {
    const e = Engine.newGame(await load("f_crown")), d = e.diplomacy;
    const alliance = d.fed.of("f_crown")!, horde = d.fed.of("f_orgrimmar")!;
    expect([alliance.type, horde.type]).toEqual(["crowns", "blood_oath"]);
    const enclaves = e.state.factionOrder.filter((f) => d.enclave(f));
    expect(enclaves.length).toBeGreaterThan(0);
    for (const f of enclaves) {
      expect(d.fed.of(f)).toBeUndefined();
      expect(d.senate.targets(alliance, "outsider", "f_crown")).not.toContain(f);
    }
  });
});
