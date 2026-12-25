import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import { runBattle } from "../src/core/battle/sim";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";
import type { WildsDef } from "../src/core/data/wilds";
import type { Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  return { world: ensureCities(migrateWorld(load<unknown>("worlds/continent-1.json"))), content, scenario: load<ScenarioDef>("scenarios/continent-1.json") };
};
const me = "f_crown";
function game() {
  const e = Engine.newGame(data());
  for (const f of e.scenario.factions) if (f.id !== me) f.ai = "none";
  e.state.wilds!.camps = {}; // no raids in the way
  // Everyone is at war with the player and with each other, so armies fight on sight.
  const ids = e.state.factionOrder.filter((f) => !e.diplomacy.nomadic(f));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) e.diplomacy.startWar(ids[i], ids[j]);
  return e;
}
function army(e: Engine, faction: string, city: string, companies: string[]): Unit {
  const unit: Unit = { id: e.state.nextId++, faction, kind: "army", name: `Armia ${faction}`, companies, at: city, route: [] };
  e.state.units.push(unit);
  return unit;
}

describe("battles in the campaign", () => {
  it("an army marching into a town held by a hostile army fights it; the battle waits for the player", () => {
    const e = game();
    const town = "s_goldshire";
    const near = e.graph.neighbours(town)[0].to;
    const foe = army(e, "f_coast", town, ["militia", "militia", "longbow_company"]);
    const mine = army(e, me, near, ["royal_guard", "royal_guard", "footmen", "longbow_company"]);
    expect(e.apply({ type: "move", faction: me, unit: mine.id, city: town }).ok).toBe(true);
    for (let i = 0; i < 200 && !e.war.pending; i++) e.step();
    const rec = e.war.pending!;
    expect(rec.city).toBe(town);
    expect(rec.sides[0].faction).toBe(me);
    expect(rec.sides[0].attacker).toBe(true);
    // The clock stands and orders wait until the battle is fought.
    const tick = e.state.tick;
    e.step();
    expect(e.state.tick).toBe(tick);
    expect(e.canMove(me, mine.id, near).ok).toBe(false);

    // The same setup always gives the same battle: the view replays exactly what the campaign fought.
    const before = runBattle(e.war.setup(rec));
    expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
    expect(e.war.pending).toBeUndefined();
    const fought = e.war.state.history.at(-1)!;
    expect(fought.winner).toBe(before.winner);
    expect(fought.losses).toEqual(before.losses);
    expect(fought.winner).toBe(0);
    // Losses stay in the companies; the beaten army falls back or is gone.
    expect(e.armyStrength(mine)).toBe(rec.sides[0].companies.reduce((a, c) => a + c.men, 0) - fought.losses![0]);
    expect(!e.state.units.includes(foe) || foe.leg || foe.route.length || foe.at !== town).toBeTruthy();
    expect(e.state.factions[me].notices?.at(-1)?.battle).toBe(fought.id);

    // In its own lands an army fills its ranks again.
    if (mine.companyMen) {
      e.state.cities[town].owner = me;
      const weak = e.armyStrength(mine);
      e.run(31 * 4);
      expect(e.armyStrength(mine)).toBeGreaterThan(weak);
    }
    // Saved and loaded, the history survives.
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e);
    expect(new Engine(e, loaded.state!).war.state.history.some((b) => b.id === fought.id)).toBe(true);
  });

  it("battles without the player are fought at once", () => {
    const e = game();
    const town = "s_goldshire";
    const near = e.graph.neighbours(town)[0].to;
    army(e, "f_coast", town, ["militia"]);
    const hills = army(e, "f_hills", near, ["footmen", "footmen"]);
    e.orderMove(hills, town);
    for (let i = 0; i < 200 && !e.war.state.history.length; i++) e.step();
    expect(e.war.pending).toBeUndefined();
    expect(e.war.state.history.length).toBe(1);
  });

  it("a hand-deployed army is placed where the player put it", () => {
    const e = game();
    const town = "s_goldshire";
    army(e, "f_coast", town, ["militia", "militia"]);
    const mine = army(e, me, e.graph.neighbours(town)[0].to, ["footmen", "footmen"]);
    e.orderMove(mine, town);
    for (let i = 0; i < 200 && !e.war.pending; i++) e.step();
    const rec = e.war.pending!;
    const auto = runBattle(e.war.setup(rec)).start.u.slice(0, 2).map((u) => [u[0], u[1]]);
    const deploy = auto.map(([x, y]) => ({ x: x + (rec.sides[0].edge === "W" ? -8 : rec.sides[0].edge === "E" ? 8 : 0), y: y + (rec.sides[0].edge === "N" ? -8 : rec.sides[0].edge === "S" ? 8 : 0) }));
    expect(e.apply({ type: "fightBattle", faction: me, deploy }).ok).toBe(true);
    const fought = e.war.state.history.at(-1)!;
    expect(fought.deploy).toEqual(deploy);
    const start = runBattle(e.war.setup(fought)).start.u.slice(0, 2).map((u) => [u[0], u[1]]);
    expect(start).not.toEqual(auto);
  });

  it("an army takes a hostile town over by standing in it unopposed; a defending army must be beaten first", () => {
    const e = game();
    const town = e.owned("f_hills")[0];
    expect(town).toBeDefined();
    const mine = army(e, me, town, ["royal_guard", "footmen"]);
    const guard = army(e, "f_hills", town, ["militia"]);
    // Hostile troops in the town: no takeover yet.
    expect(e.war.canOccupy(me, mine.id).ok).toBe(false);
    e.state.units = e.state.units.filter((u) => u !== guard);
    expect(e.apply({ type: "occupy", faction: me, unit: mine.id }).ok).toBe(true);
    const days = e.war.occupyDays(town);
    expect(e.war.occupation(mine.id)!.daysTotal).toBe(days);
    for (let i = 0; i < days - 1; i++) e.step();
    expect(e.ownerOf(town)).toBe("f_hills");
    e.step();
    expect(e.ownerOf(town)).toBe(me);
    expect(e.war.occupation(mine.id)).toBeUndefined();
    expect(e.state.factions[me].notices?.some((n) => n.title.includes("Zajęto"))).toBe(true);
    // Saved and loaded, the town stays taken.
    const back = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), data());
    expect("state" in back && back.state?.cities[town].owner).toBe(me);
  });

  it("marching off breaks the takeover off", () => {
    const e = game();
    const town = e.owned("f_hills")[0];
    const mine = army(e, me, town, ["footmen"]);
    expect(e.apply({ type: "occupy", faction: me, unit: mine.id }).ok).toBe(true);
    e.step();
    const away = e.graph.neighbours(town).map((x) => x.to).find((id) => e.canMove(me, mine.id, id).ok)!;
    expect(e.apply({ type: "move", faction: me, unit: mine.id, city: away }).ok).toBe(true);
    for (let i = 0; i < 60; i++) e.step();
    expect(e.ownerOf(town)).toBe("f_hills");
    expect(e.war.occupation(mine.id)).toBeUndefined();
  });
});
