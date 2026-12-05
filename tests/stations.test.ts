import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { unitPos } from "../src/core/geo/unitPos";
import { regionCenter } from "../src/core/geo/geometry";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const kraina = (): GameData => ({
  world: migrateWorld(load<unknown>("worlds/kraina-18.json")),
  content: load<ContentDef>("content/base.json"),
  scenario: load<ScenarioDef>("scenarios/kraina-18.json"),
});

describe("main towns and sites (Stellaris-like)", () => {
  it("every subregion of Kraina 18 has exactly one main town", () => {
    const { world } = kraina();
    for (const r of world.regions) {
      expect(world.settlements.filter((s) => s.region === r.id && s.role === "center")).toHaveLength(1);
    }
    expect(regionCenter(world, "r_goldshire")?.name).toBe("Goldshire");
    expect(regionCenter(world, "r_northshire")?.name).toBe("Northshire");
  });

  it("the outpost in the main town takes the subregion; a site needs its own station", () => {
    const e = Engine.newGame(kraina());
    for (const f of e.scenario.factions) if (f.id !== "f_crown") f.ai = "none"; // nobody else races for Goldshire
    const me = "f_crown";
    expect(e.canStation(me, "s_stonefield_farm").ok).toBe(false); // Goldshire is not ours yet
    expect(e.canStation(me, "s_goldshire").ok).toBe(false); // a main town is not a site
    e.state.factions[me].surveyed.push("r_goldshire");
    expect(e.apply({ type: "claim", faction: me, region: "r_goldshire" }).ok).toBe(true);
    e.run(e.content.rules.outpost.days + 600);
    expect(e.state.regions.r_goldshire.owner).toBe(me);
    e.state.pop.r_goldshire = 40; // a full town: enough hands for the town and the farm
    const without = e.monthlyBalance(me).total.food ?? 0;
    e.state.factions[me].resources.gold = 999;
    e.state.factions[me].resources.influence = 999;
    expect(e.apply({ type: "station", faction: me, site: "s_stonefield_farm" }).ok).toBe(true);
    e.run(e.content.rules.station.days + 600);
    expect(e.state.stations.s_stonefield_farm).toBe(me);
    const farm = e.content.settlementKinds.find((k) => k.id === "farm")!;
    expect(e.monthlyBalance(me).total.food ?? 0).toBeCloseTo(without + (farm.yields.food ?? 0), 0); // (the capital also grew a little and eats more)
  });

  it("old saves (format 1) load with no stations", () => {
    const save: any = JSON.parse(JSON.stringify(toSave(Engine.newGame(kraina()).state)));
    save.saveVersion = 1;
    delete save.state.stations;
    const r = fromSave(save, kraina());
    expect(r.error).toBeUndefined();
    expect(r.state!.stations).toEqual({});
  });
});

describe("population (M2)", () => {
  it("staffing limits yields, growth fills housing, hunger shrinks the town", () => {
    const e = Engine.newGame(kraina());
    const me = "f_crown";
    const cap = e.capital(me)!;
    expect(e.popOf(cap)).toBeGreaterThan(0);
    expect(e.staffing(cap)).toBe(1);
    const full = e.monthlyBalance(me).total.gold ?? 0;
    e.state.pop[cap] = 0;
    expect(e.staffing(cap)).toBe(0);
    expect(e.monthlyBalance(me).total.gold ?? 0).toBeLessThan(full);
    e.state.pop[cap] = 10;
    e.state.factions[me].resources.food = 1000;
    e.run(e.content.rules.calendar.daysPerMonth);
    expect(e.popOf(cap)).toBeGreaterThan(10);
    e.state.factions[me].resources.food = 0;
    e.content.rules.pop.foodPerPop = 1000;
    const before = e.popOf(cap);
    e.run(e.content.rules.calendar.daysPerMonth);
    expect(e.popOf(cap)).toBeLessThan(before);
  });
});

describe("scout parties (M2)", () => {
  it("walk the roads, survey what they enter and obey move orders", () => {
    const e = Engine.newGame(kraina());
    const me = "f_crown";
    const scout = e.unitsOf(me)[0];
    expect(scout.at).toBe(e.capital(me));
    const goal = e.graph.neighbours(scout.at).map((x) => x.to).find((r) => !e.state.factions[me].surveyed.includes(r)) ?? e.graph.neighbours(scout.at)[0].to;
    expect(e.apply({ type: "move", faction: me, unit: scout.id, region: goal }).ok).toBe(true);
    expect(scout.leg?.to).toBe(goal);
    expect(unitPos(e.world, scout)).toEqual(unitPos(e.world, { at: scout.at, leg: { ...scout.leg!, daysLeft: scout.leg!.daysTotal } }));
    const days = scout.leg!.daysTotal;
    e.run(days);
    expect(scout.at).toBe(goal);
    expect(scout.leg).toBeUndefined();
    expect(e.state.factions[me].surveyed).toContain(goal);
    // Not your unit, impassable or unknown targets are refused.
    expect(e.canMove("f_bandits", scout.id, goal).ok).toBe(false);
    expect(e.canMove(me, scout.id, "nope").ok).toBe(false);
  });

  it("a survey order sends the nearest idle scouts; a new party can be raised", () => {
    const e = Engine.newGame(kraina());
    const me = "f_crown";
    const target = Object.keys(e.state.regions).sort().find((r) => e.canSurvey(me, r).ok);
    if (target) {
      const gold = e.state.factions[me].resources.gold;
      expect(e.apply({ type: "survey", faction: me, region: target }).ok).toBe(true);
      expect(e.state.factions[me].resources.gold).toBe(gold - (e.content.rules.survey.cost.gold ?? 0));
      expect(e.canSurvey(me, target).ok).toBe(false); // already on the way
    }
    e.state.factions[me].resources.gold = 500;
    expect(e.apply({ type: "scout", faction: me }).ok).toBe(true);
    e.run(e.content.rules.scout.days);
    expect(e.unitsOf(me).filter((u) => u.kind === "scout").length).toBe(2);
  });

  it("old saves get a scout party for each faction", () => {
    const data = kraina();
    const raw: any = JSON.parse(JSON.stringify(toSave(Engine.newGame(data).state).state));
    delete raw.units;
    const r = fromSave({ format: "azeroth-strategies-save", saveVersion: 3, worldId: data.world.id, worldDataVersion: data.world.dataVersion, scenarioId: "x", state: raw }, data);
    expect(r.state?.units.filter((u) => u.kind === "scout").length).toBe(data.scenario.factions.length);
    expect(r.state?.units.filter((u) => u.kind === "builder").length).toBe(data.scenario.factions.length);
  });
});

describe("builder parties (M2)", () => {
  it("an outpost needs a builder who walks there first; work starts on arrival", () => {
    const e = Engine.newGame(kraina());
    const me = "f_crown";
    for (const f of e.scenario.factions) if (f.id !== me) f.ai = "none";
    const builder = e.unitsOf(me).find((u) => u.kind === "builder")!;
    e.state.factions[me].surveyed.push("r_goldshire");
    expect(e.apply({ type: "claim", faction: me, region: "r_goldshire" }).ok).toBe(true);
    const p = e.state.factions[me].projects[0];
    expect(p.builder).toBe(builder.id);
    expect(builder.leg).toBeDefined();
    expect(e.pickBuilder(me, "r_goldshire")).toBeUndefined(); // the only builder is busy
    const total = p.daysLeft;
    e.run(1);
    expect(p.daysLeft).toBe(total); // still walking
    e.run(builder.leg!.daysLeft + 5);
    expect(builder.at).toBe("r_goldshire");
    expect(p.daysLeft).toBeLessThan(total);
    e.run(total + 5);
    expect(e.state.regions.r_goldshire.owner).toBe(me);
  });
});
