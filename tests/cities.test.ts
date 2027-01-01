import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { leaderAge, leaderBonus, leaderRank } from "../src/core/sim/leaders";
import { fromSave, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { cityCells, depositsOf, ensureCities } from "../src/core/geo/cities";
import { unitPos } from "../src/core/geo/unitPos";
import { validateContent } from "../src/core/data/validate";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const kraina = (): GameData => ({
  world: ensureCities(migrateWorld(load<unknown>("worlds/kraina-18.json"))),
  content: load<ContentDef>("content/base.json"),
  scenario: load<ScenarioDef>("scenarios/kraina-18.json"),
});
const solo = () => {
  const e = Engine.newGame(kraina());
  for (const f of e.scenario.factions) if (f.id !== "f_crown") f.ai = "none"; // nobody else races for the land
  return e;
};
const me = "f_crown";
/** Runs until the condition holds (or the day limit passes). */
function until(e: Engine, cond: () => boolean, max = 4000) {
  for (let i = 0; i < max && !cond(); i++) e.step();
  expect(cond()).toBe(true);
}
function takeCity(e: Engine, city: string) {
  e.state.factions[me].resources.gold = 9999;
  e.state.factions[me].resources.influence = 9999;
  if (!e.isSurveyed(me, city)) {
    expect(e.apply({ type: "survey", faction: me, city }).ok).toBe(true);
    until(e, () => e.isSurveyed(me, city));
  }
  expect(e.apply({ type: "claim", faction: me, city }).ok).toBe(true);
  until(e, () => e.ownerOf(city) === me);
}

describe("cities as systems (M2)", () => {
  it("an outpost holds empty land until a settler caravan from a barracks settles it", () => {
    const e = solo();
    const cap = e.capitalCity(me)!;
    expect(e.state.cities[cap].buildings).toContain(e.races.building(me, "barracks"));
    takeCity(e, "s_gate");
    takeCity(e, "s_goldshire");
    const city = "s_goldshire";
    e.run(3 * e.content.rules.calendar.daysPerMonth);
    expect(e.popOf(city)).toBe(0);
    expect(e.canSettle(me, city).reason).toContain("karawany");
    expect(e.canRecruitSettlers(me, city).ok).toBe(false); // no barracks there
    Object.assign(e.state.factions[me].resources, { gold: 999, wood: 999 });
    expect(e.apply({ type: "settlers", faction: me, city: cap }).ok).toBe(true);
    until(e, () => e.unitsOf(me).some((u) => u.kind === "settlers"));
    const caravan = e.unitsOf(me).find((u) => u.kind === "settlers")!;
    expect(e.apply({ type: "settle", faction: me, city, unit: caravan.id }).ok).toBe(true);
    until(e, () => e.popOf(city) > 0);
    expect(e.unitsOf(me).some((u) => u.id === caravan.id)).toBe(false);
    expect(e.canSettle(me, city).reason).toContain("już zasiedlone");
  });

  it("every shipped world is one connected road network of cities", () => {
    for (const f of ["kraina-18", "kraina-27", "continent-1"]) {
      const world = ensureCities(migrateWorld(load<unknown>(`worlds/${f}.json`)));
      const g = new Engine({ ...kraina(), world }, Engine.newGame(kraina()).state).graph;
      // (empty placeholder subregions only have an automatic city and no road yet)
      const real = g.components().filter((c) => c.some((id) => !id.startsWith("s_auto_")));
      expect(real.length, f).toBe(1);
    }
  });

  it("Goldshire can only be taken after Gate, and only once surveyed by scouts", () => {
    const e = solo();
    expect(e.owned(me)).toEqual(["s_stormwind"]);
    expect(e.canClaim(me, "s_goldshire").ok).toBe(false);
    expect(e.canSurvey(me, "s_goldshire").ok).toBe(false); // not even in sight yet
    expect(e.canSurvey(me, "s_gate").ok).toBe(true);
    expect(e.canClaim(me, "s_gate").reason).toContain("rozpoznaj"); // must be surveyed first
    takeCity(e, "s_gate");
    expect(e.canSurvey(me, "s_goldshire").ok).toBe(true);
    takeCity(e, "s_goldshire");
    expect(e.owned(me)).toEqual(["s_gate", "s_goldshire", "s_stormwind"]);
  });

  it("a city takes only its own part of the subregion", () => {
    const d = kraina();
    const cells = cityCells(d.world);
    const area = (rings: [number, number][][]) => rings.reduce((a, r) => a + Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2, 0);
    const inGoldshire = d.world.settlements.filter((s) => s.region === "r_goldshire");
    expect(inGoldshire.length).toBeGreaterThan(1);
    const parts = inGoldshire.map((s) => area(cells.get(s.id) ?? []));
    const whole = area(d.world.regions.find((r) => r.id === "r_goldshire")!.parts.map((p) => p.map((v) => d.world.vertices[v])));
    expect(parts.every((a) => a > 0)).toBe(true);
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(whole, -1);
  });

  it("the main town holds about 40% of the subregion's deposits", () => {
    const d = kraina();
    const total = (id: string) => depositsOf(d.world, d.content, d.scenario.seed, d.world.settlements.find((s) => s.id === id)!).reduce((a, x) => a + x.amount, 0);
    const mainTown = total("s_goldshire");
    const rest = d.world.settlements.filter((s) => s.region === "r_goldshire" && s.id !== "s_goldshire").reduce((a, s) => a + total(s.id), 0);
    expect(mainTown / (mainTown + rest)).toBeGreaterThanOrEqual(0.38);
  });

  it("a deposit yields only with its building, scaled by staffing", () => {
    const e = solo();
    const cs = e.state.cities.s_stormwind;
    const full = e.monthlyBalance(me).total.research ?? 0;
    expect(full).toBeGreaterThan(0);
    cs.buildings = cs.buildings.filter((b) => b !== "library");
    expect(e.monthlyBalance(me).total.research ?? 0).toBeLessThan(full);
    cs.pop = 0;
    expect(e.staffing("r_stormwind", me)).toBe(0);
  });

  it("buildings need a builder at the city and are paid for", () => {
    const e = solo();
    takeCity(e, "s_gate");
    const dep = e.deposits("s_gate");
    expect(dep.length).toBeGreaterThan(0);
    const b = e.buildingFor(dep[0].resource)!;
    expect(e.canBuild("f_bandits", "s_gate", b.id).ok).toBe(false);
    e.state.factions[me].resources.gold = 999;
    e.state.factions[me].resources.wood = 999;
    e.state.factions[me].resources.stone = 999;
    expect(e.apply({ type: "build", faction: me, city: "s_gate", building: b.id }).ok).toBe(true);
    until(e, () => e.state.cities.s_gate.buildings.includes(b.id));
    expect(e.canBuild(me, "s_gate", b.id).ok).toBe(false); // already stands
  });

  it("population: growth fills housing, hunger shrinks the town", () => {
    const e = solo();
    const cap = "s_stormwind";
    e.state.cities[cap].pop = 10;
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

describe("human armies (M3)", () => {
  it("recruits a company, unlocks a reinforcement and saves the composition and general", () => {
    const data = kraina();
    data.content.research = load<ResearchDef>("content/technologies.json");
    const e = Engine.newGame(data);
    for (const f of e.scenario.factions) f.ai = "none";
    const city = e.capitalCity(me)!;
    const faction = e.state.factions[me];
    expect(e.canRecruitCompany(me, city, "militia").reason).toContain("Militia Rolls");
    expect(e.canRecruitCompany("f_bandits", city, "footmen").ok).toBe(false);
    expect(e.apply({ type: "recruitCompany", faction: me, city, company: "footmen" }).ok).toBe(true);
    expect(faction.resources.manpower).toBe(30);
    expect(e.canRecruitCompany(me, city, "footmen").ok).toBe(true);
    until(e, () => e.armiesAt(me, city).length === 1);
    const [army] = e.armiesAt(me, city);
    expect(e.armyStrength(army)).toBe(20);
    expect(e.apply({ type: "hire", faction: me, candidate: "isolde" }).ok).toBe(true);
    const general = faction.leaders.find((leader) => leader.candidate === "isolde")!;
    expect(e.apply({ type: "assignGeneral", faction: me, army: army.id, leader: general.id }).ok).toBe(true);
    expect(e.armyMarchBonus(army)).toBe(.08);
    faction.research!.completed.push("society.military.01");
    expect(e.apply({ type: "recruitCompany", faction: me, city, army: army.id, company: "militia" }).ok).toBe(true);
    until(e, () => e.armyStrength(army) === 45);
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    const [restored] = loaded.armiesAt(me, city);
    expect(restored).toMatchObject({ companies: ["footmen", "militia"], leader: general.id });
    expect(loaded.apply({ type: "move", faction: me, unit: army.id, city: "s_goldshire" }).ok).toBe(true);
    const days = loaded.travelDaysRemaining(restored);
    const firstLeg = restored.leg?.daysTotal ?? 0;
    expect(days).toBeGreaterThan(firstLeg);
    expect(loaded.canAssignGeneral(me, army.id, null).ok).toBe(false);
    loaded.run(days - 1);
    expect(loaded.travelDaysRemaining(restored)).toBe(1);
    loaded.run(1);
    expect(restored.at).toBe("s_goldshire");
  });

  it("trains at an owned level-two settlement in Region 27 and posts reinforcements locally if their army leaves", () => {
    const data = { ...kraina(), world: ensureCities(migrateWorld(load("worlds/kraina-27.json"))), scenario: load<ScenarioDef>("scenarios/kraina-27.json") };
    const e = Engine.newGame(data);
    for (const f of e.scenario.factions) f.ai = "none";
    const city = e.capitalCity(me)!;
    const state = e.state.cities[city];
    if (!state.buildings.includes("barracks")) {
      expect(e.apply({ type: "build", faction: me, city, building: "barracks" }).ok).toBe(true);
      until(e, () => state.buildings.includes("barracks"));
    }
    expect(e.apply({ type: "recruitCompany", faction: me, city, company: "footmen" }).ok).toBe(true);
    until(e, () => e.armiesAt(me, city).length > 0);
    const [army] = e.armiesAt(me, city);
    expect(e.apply({ type: "recruitCompany", faction: me, city, company: "footmen", army: army.id }).ok).toBe(true);
    const next = e.graph.neighbours(city)[0].to;
    expect(e.apply({ type: "move", faction: me, unit: army.id, city: next }).ok).toBe(true);
    until(e, () => e.armiesAt(me, city).length > 0);
    expect(e.armiesAt(me, city)[0].id).not.toBe(army.id);
    expect(e.armyStrength(army)).toBe(20);
  });

  it("keeps FIFO queues per city across a save and starts a second army when the first is full", () => {
    const data = kraina();
    const e = Engine.newGame(data);
    for (const f of e.scenario.factions) f.ai = "none";
    const city = e.capitalCity(me)!;
    const second = e.graph.neighbours(city)[0].to;
    e.state.cities[second] = { owner: me, level: 2, pop: 10, buildings: ["barracks"] };
    Object.assign(e.state.factions[me].resources, { gold: 10000, manpower: 10000 });
    for (let i = 0; i < 7; i++) expect(e.apply({ type: "recruitCompany", faction: me, city, company: "footmen" }).ok).toBe(true);
    expect(e.apply({ type: "recruitCompany", faction: me, city: second, company: "footmen" }).ok).toBe(true);
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    const [first, waiting] = loaded.trainingQueue(me, city);
    const [parallel] = loaded.trainingQueue(me, second);
    loaded.step();
    expect(first.daysLeft).toBe(first.daysTotal - 1);
    expect(waiting.daysLeft).toBe(waiting.daysTotal);
    expect(parallel.daysLeft).toBe(parallel.daysTotal - 1);
    expect(loaded.isProjectQueued(me, waiting)).toBe(true);
    loaded.run(first.daysTotal - 1);
    expect(waiting.daysLeft).toBe(waiting.daysTotal);
    until(loaded, () => !loaded.trainingQueue(me, city).length);
    expect(loaded.armiesAt(me, city).map((army) => army.companies?.length)).toEqual([6, 1]);
    expect(loaded.armiesAt(me, second)).toHaveLength(1);
  });

  it("preserves ranks and queued training slots while splitting and merging armies", () => {
    const e = Engine.newGame(kraina());
    const city = e.capitalCity(me)!;
    (e.state.cities[city].buildingLevels ??= {}).barracks = 5;
    Object.assign(e.state.factions[me].resources, { gold: 10000, manpower: 10000 });
    const source = { id: e.state.nextId++, faction: me, kind: "army" as const, name: "Armia", at: city,
      route: [], companies: ["footmen", "footmen", "footmen"], companyLevels: { 0: 2, 1: 3, 2: 4 } };
    e.state.units.push(source);
    expect(e.apply({ type: "trainCompany", faction: me, army: source.id, slot: 2 }).ok).toBe(true);
    const split = { type: "transferCompanies", faction: me, source: source.id, target: null, slots: [0, 1] } as const;
    expect(e.apply({ ...split, slots: [2] }).ok).toBe(false);
    expect(e.apply({ ...split, slots: [...split.slots] }).ok).toBe(true);
    const detached = e.armiesAt(me, city).find((unit) => unit !== source)!;
    expect(detached.companyLevels).toEqual({ 0: 2, 1: 3 });
    expect(source.companyLevels).toEqual({ 0: 4 });
    expect(e.trainingQueue(me, city)[0].companySlot).toBe(0);
    expect(e.apply({ ...split, source: detached.id, target: source.id, slots: [0, 1] }).ok).toBe(true);
    expect(e.armiesAt(me, city)).toEqual([source]);
    until(e, () => source.companyLevels[0] === 5);
    expect(source.companyLevels).toEqual({ 0: 5, 1: 2, 2: 3 });
  });

  it("raises command and faction limits and charges the excess in the monthly budget", () => {
    const data = kraina();
    data.content.research = load<ResearchDef>("content/technologies.json");
    const e = Engine.newGame(data);
    const city = e.capitalCity(me)!;
    const faction = e.state.factions[me];
    const officer = { id: e.state.nextId++, name: "Generał", birthYear: 1, xp: 30,
      career: "marshal" as const, trait: "drillmaster" as const };
    faction.leaders.push(officer);
    const base = e.militaryCapacity(me).limit;
    for (let i = 0; i < 4; i++) e.state.units.push({ id: e.state.nextId++, faction: me, kind: "army",
      name: `Armia ${i}`, at: city, route: [], companies: Array(6).fill("footmen") });
    expect(e.militaryCapacity(me).used).toBe(24);
    expect(e.monthlyBalance(me).lines.find((line) => line.label === "Przekroczenie limitu wojskowego")?.bag.gold)
      .toBeCloseTo(-24 * (24 / base - 1));
    expect(e.armyCapacity(me, officer)).toBe(9);
    faction.research!.completed.push("society.military.05", "society.military.08");
    expect(e.apply({ type: "appoint", faction: me, seat: "marshal", leader: officer.id }).ok).toBe(true);
    expect(e.armyCapacity(me, officer)).toBe(11);
    expect(e.militaryCapacity(me)).toMatchObject({ limit: base + 12, surcharge: 0 });
    expect(e.canTransferCompanies(me, e.armiesAt(me, city)[0].id, e.armiesAt(me, city)[1].id, [0, 1, 2]).ok).toBe(false);
  });

  it("issues one group movement order and rejects a mixed-faction selection atomically", () => {
    const e = Engine.newGame(kraina());
    const city = e.capitalCity(me)!;
    const destination = e.graph.neighbours(city)[0].to;
    const [scout, builder] = e.unitsOf(me);
    const rival = e.state.units.find((unit) => unit.faction !== me)!;
    const order = { type: "moveGroup", faction: me, city: destination } as const;
    expect(e.apply({ ...order, units: [scout.id, rival.id] }).ok).toBe(false);
    expect(scout.leg).toBeUndefined();
    expect(e.apply({ ...order, units: [scout.id, builder.id, scout.id] }).ok).toBe(true);
    expect(scout.leg?.to).toBe(destination);
    expect(builder.leg?.to).toBe(destination);
  });

  it("uses weighted command points for recruiting, transfers, officer changes and upkeep", () => {
    const data = kraina();
    const e = Engine.newGame(data);
    for (const faction of e.scenario.factions) faction.ai = "none";
    const city = e.capitalCity(me)!;
    (e.state.cities[city].buildingLevels ??= {}).barracks = 5;
    Object.assign(e.state.factions[me].resources, { gold: 10000, manpower: 10000, alloys: 200 });
    for (const company of ["footmen", "ash_pikemen", "royal_guard"])
      expect(e.apply({ type: "recruitCompany", faction: me, city, company }).ok).toBe(true);
    until(e, () => !e.trainingQueue(me, city).length);
    const [light, heavy] = e.armiesAt(me, city);
    expect(light.companies).toEqual(["footmen", "ash_pikemen"]);
    expect(heavy.companies).toEqual(["royal_guard"]);
    expect(e.armyCommandCost(light)).toBe(3);
    expect(e.armyCommandCost(heavy)).toBe(4);
    expect(e.militaryCapacity(me).used).toBe(7);
    expect(e.monthlyBalance(me).lines.find((line) => line.label === "Utrzymanie armii")?.bag.gold).toBe(-7);
    expect(e.canTransferCompanies(me, light.id, heavy.id, [0, 1]).ok).toBe(false);

    const leader = { id: e.state.nextId++, name: "Dowódca", birthYear: 1, xp: 0,
      career: "marshal" as const, trait: "drillmaster" as const };
    e.state.factions[me].leaders.push(leader);
    expect(e.apply({ type: "assignGeneral", faction: me, army: heavy.id, leader: leader.id }).ok).toBe(true);
    expect(e.apply({ type: "transferCompanies", faction: me, source: light.id, target: heavy.id, slots: [0, 1] }).ok).toBe(true);
    expect(e.canAssignGeneral(me, heavy.id, null).ok).toBe(false);
    const restored = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(restored.armyCommandCost(restored.armiesAt(me, city)[0])).toBe(7);
  });

  it("keeps reserved companies in old saves without offering them for new recruitment", () => {
    const data = kraina();
    const reserved = ["heath_bowriders", "grove_wardens"];
    const previous = {
      ...data,
      content: { ...data.content, companies: data.content.companies!.map((company) =>
        reserved.includes(company.id) ? { ...company, recruitable: true } : company) },
    };
    const old = Engine.newGame(previous);
    const city = old.capitalCity(me)!;
    (old.state.cities[city].buildingLevels ??= {}).barracks = 5;
    Object.assign(old.state.factions[me].resources, { gold: 500, food: 100, wood: 100, mana: 100, manpower: 100 });
    const orders = reserved.map((company) => ({ type: "recruitCompany", faction: me, city, company } as const));
    for (const order of orders) expect(old.apply(order).ok).toBe(true);

    const restored = new Engine(data, fromSave(toSave(old.state), data).state!);
    const catalogue = restored.recruitableCompanies();
    expect(catalogue.filter((company) => company.role === "cavalry").map((company) => company.id))
      .toEqual(["mounted_patrol", "iron_lancers"]);
    expect(catalogue.filter((company) => company.role === "support").map((company) => company.id))
      .toEqual(["amber_physicians", "field_priests"]);
    for (const order of orders)
      expect(restored.apply(order)).toMatchObject({ ok: false, reason: "Ta kompania jest wycofana z werbunku." });
    expect(restored.trainingQueue(me, city)).toHaveLength(2);
    until(restored, () => !restored.trainingQueue(me, city).length);
    const [army] = restored.armiesAt(me, city);
    expect(restored.armyCompanies(army).map((company) => company?.id)).toEqual(reserved);
    expect(restored.companyUpgrade(me, army.id, 0)?.check.ok).toBe(true);
    expect(restored.companyUpgrade(me, army.id, 1)?.check.ok).toBe(true);
  });

  it("recruits a company at a selected level and trains the saved roster slot up to level five", () => {
    const data = kraina();
    const e = Engine.newGame(data);
    const city = e.capitalCity(me)!;
    const recruit = { type: "recruitCompany", faction: me, city, company: "footmen", level: 4 } as const;
    expect(e.apply(recruit).reason).toContain("Koszary: potrzebny poziom 4");
    (e.state.cities[city].buildingLevels ??= {}).barracks = 5;
    const resources = e.state.factions[me].resources;
    resources.gold = 500;
    resources.manpower = 100;
    expect(e.apply({ ...recruit, level: 6 }).ok).toBe(false);
    expect(e.apply(recruit).ok).toBe(true);
    expect(resources.manpower).toBe(74);
    until(e, () => e.armiesAt(me, city).length > 0);
    const [army] = e.armiesAt(me, city);
    expect(e.armyCompanies(army)[0]).toMatchObject({ id: "footmen", name: "Elite Footmen", level: 4, soldiers: 26 });
    const upgrade = { type: "trainCompany", faction: me, army: army.id, slot: 0 } as const;
    expect(e.apply(upgrade).ok).toBe(true);
    expect(e.apply(upgrade).ok).toBe(false);
    expect(e.canMove(me, army.id, "s_goldshire").reason).toContain("szkoli");
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    const [restored] = loaded.armiesAt(me, city);
    until(loaded, () => restored.companyLevels?.[0] === 5);
    expect(loaded.armyStrength(restored)).toBe(28);
    expect(loaded.armyCompanies(restored)[0]?.name).toBe("Renowned Footmen");
    expect(loaded.apply(upgrade).ok).toBe(false);
    expect(loaded.canMove(me, restored.id, "s_goldshire").ok).toBe(true);
  });
});

describe("scout and builder parties (M2)", () => {
  it("scouts take about fifty days from Stormwind to Gate and survey on arrival", () => {
    const e = solo();
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    expect(e.apply({ type: "move", faction: me, unit: scout.id, city: "s_gate" }).ok).toBe(true);
    expect(scout.leg?.to).toBe("s_gate");
    expect(scout.leg!.daysTotal).toBe(51);
    const start = unitPos(e.graph, e.world, scout);
    e.run(scout.leg!.daysTotal - 1);
    expect(unitPos(e.graph, e.world, scout)).not.toEqual(start);
    e.run(1);
    expect(scout.at).toBe("s_gate");
    expect(e.state.factions[me].surveyed).not.toContain("s_gate");
    e.run(e.content.rules.survey.days);
    expect(e.state.factions[me].surveyed).toContain("s_gate");
    expect(e.canMove("f_bandits", scout.id, "s_gate").ok).toBe(false);
    expect(e.canMove(me, scout.id, "nope").ok).toBe(false);
  });

  it("surveying takes days, and calling it off loses the progress", () => {
    const e = solo();
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    const total = e.content.rules.survey.days;
    e.apply({ type: "survey", faction: me, city: "s_gate", unit: scout.id });
    // Not a step taken yet: calling the order off leaves the party where it is.
    expect(e.apply({ type: "stop", faction: me, unit: scout.id }).ok).toBe(true);
    expect(scout).toMatchObject({ at: "s_stormwind", route: [] });
    expect(scout.leg).toBeUndefined();

    e.apply({ type: "survey", faction: me, city: "s_gate", unit: scout.id });
    e.run(scout.leg!.daysTotal);
    expect(scout.survey).toEqual({ daysLeft: total, daysTotal: total });
    expect(e.canSurvey(me, "s_gate").ok).toBe(false);
    e.run(3);
    expect(scout.survey?.daysLeft).toBe(total - 3);
    e.apply({ type: "stop", faction: me, unit: scout.id });
    expect(scout.survey).toBeUndefined();
    e.run(total);
    expect(e.state.factions[me].surveyed).not.toContain("s_gate");
    // The same party, standing there, starts over.
    expect(e.apply({ type: "survey", faction: me, city: "s_gate", unit: scout.id }).ok).toBe(true);
    e.run(total);
    expect(scout.survey).toBeUndefined();
    expect(e.state.factions[me].surveyed).toContain("s_gate");
  });

  it("a queued order starts after the survey in front of it", () => {
    const e = solo();
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    e.apply({ type: "move", faction: me, unit: scout.id, city: "s_gate" });
    expect(e.apply({ type: "move", faction: me, unit: scout.id, city: "s_stormwind", queue: true }).ok).toBe(true);
    e.run(scout.leg!.daysTotal);
    expect(scout.survey).toBeDefined();
    expect(scout.leg).toBeUndefined();
    e.run(e.content.rules.survey.days);
    expect(e.state.factions[me].surveyed).toContain("s_gate");
    expect(scout.leg?.to).toBe("s_stormwind");
  });

  it("retimes an in-progress trip from a save made at the old travel scale only once", () => {
    const data = kraina();
    const oldData = { ...data, content: { ...data.content, rules: { ...data.content.rules, unitDaysFactor: 10 } } };
    const old = Engine.newGame(oldData);
    const scout = old.unitsOf(me).find((unit) => unit.kind === "scout")!;
    expect(old.apply({ type: "move", faction: me, unit: scout.id, city: "s_gate" }).ok).toBe(true);
    const leg = scout.leg!;
    expect(leg.daysTotal).toBeGreaterThanOrEqual(100);
    leg.daysLeft = Math.floor(leg.daysTotal / 2);
    const save = toSave(old.state);
    delete save.state.unitDaysFactor;
    const loaded = fromSave(save, data).state!;
    const retimed = loaded.units.find((unit) => unit.id === scout.id)!.leg!;
    expect(retimed).toMatchObject({ to: "s_gate", daysLeft: 26, daysTotal: 51 });
    expect(fromSave(toSave(loaded), data).state).toEqual(loaded);
  });

  it("a claim needs a builder who walks there first; work starts on arrival", () => {
    const e = solo();
    e.state.factions[me].surveyed.push("s_gate");
    const builder = e.unitsOf(me).find((u) => u.kind === "builder")!;
    expect(e.apply({ type: "claim", faction: me, city: "s_gate" }).ok).toBe(true);
    const p = e.state.factions[me].projects[0];
    expect(p.builder).toBe(builder.id);
    expect(builder.leg).toBeDefined();
    expect(e.pickBuilder(me, "s_gate")).toBeUndefined(); // the only builder is busy
    const total = p.daysLeft;
    e.run(1);
    expect(p.daysLeft).toBe(total); // still walking
    e.run(builder.leg!.daysLeft + 2);
    expect(builder.at).toBe("s_gate");
    expect(p.daysLeft).toBeLessThan(total);
    until(e, () => e.ownerOf("s_gate") === me);
  });

  it("new parties can be raised and units can be stopped", () => {
    const e = solo();
    e.state.factions[me].resources.gold = 500;
    expect(e.apply({ type: "scout", faction: me }).reason).toMatch(/przywódc/);
    expect(e.apply({ type: "hire", faction: me }).ok).toBe(true);
    expect(e.apply({ type: "scout", faction: me }).ok).toBe(true);
    expect(e.apply({ type: "builder", faction: me }).ok).toBe(true);
    e.run(e.content.rules.builder.days + 1);
    expect(e.unitsOf(me).length).toBe(4);
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    e.apply({ type: "move", faction: me, unit: scout.id, city: "s_goldshire" });
    expect(scout.route.length).toBeGreaterThan(0);
    e.apply({ type: "stop", faction: me, unit: scout.id });
    expect(scout.route.length).toBe(0);
  });

  it("parties need a building (and scouts a hired leader)", () => {
    const e = solo();
    e.state.factions[me].resources.gold = 500;
    const cap = e.capitalCity(me)!;
    expect(e.state.cities[cap].buildings).toEqual(expect.arrayContaining(["builders_yard", "scout_lodge"]));
    e.state.cities[cap].buildings = e.state.cities[cap].buildings.filter((b) => b !== "builders_yard");
    expect(e.apply({ type: "builder", faction: me }).reason).toMatch(/Warsztat/);
    e.state.cities[cap].buildings = e.state.cities[cap].buildings.filter((b) => b !== "scout_lodge");
    expect(e.apply({ type: "hire", faction: me }).ok).toBe(false);
  });

  it("hires priced specialists, assigns a compatible councillor and keeps the office in a save", () => {
    const e = solo();
    const f = e.state.factions[me];
    const capital = e.capitalCity(me)!;
    const before = e.buildDays(capital, 100);
    f.resources.gold = 10;
    expect(e.apply({ type: "hire", faction: me, candidate: "cassian" }).ok).toBe(false);
    f.resources.gold = 150;
    const offer = e.leaderCandidates(me).find((candidate) => candidate.key === "cassian")!;
    expect(e.apply({ type: "hire", faction: me, candidate: offer.key }).ok).toBe(true);
    expect(f.resources.gold).toBe(150 - offer.cost.gold!);
    expect(e.apply({ type: "hire", faction: me, candidate: offer.key }).ok).toBe(false);
    const leader = f.leaders.find((item) => item.candidate === offer.key)!;
    expect(leaderRank(leader).level).toBe(2);
    expect(e.apply({ type: "appoint", faction: me, seat: "marshal", leader: leader.id }).ok).toBe(false);
    expect(e.apply({ type: "appoint", faction: me, seat: "steward", leader: leader.id }).ok).toBe(true);
    expect(e.buildDays(capital, 100)).toBeLessThan(before);
    e.run(e.content.rules.calendar.daysPerMonth);
    expect(leader.xp).toBe(offer.xp + 2);
    const loaded = new Engine(kraina(), fromSave(toSave(e.state), kraina()).state!);
    expect(loaded.councillor(me, "steward")).toEqual(leader);
    expect(loaded.apply({ type: "appoint", faction: me, seat: "steward", leader: null }).ok).toBe(true);
    expect(loaded.buildDays(capital, 100)).toBe(before);
  });

  it("rotates at most one epic offer through the second quarter of each year", () => {
    const e = solo();
    const epicOffers = () => e.leaderCandidates(me).filter((candidate) => candidate.rarity === "epic").map(({ key }) => key);
    expect(epicOffers()).toEqual([]);
    const rotation = ["bolvar_fordragon", "khadgar", "varian_wrynn", "mathias_shaw", "gryan_stoutmantle", "jaina_proudmoore", "althea_ebonlocke"];
    for (const [index, key] of [...rotation, rotation[0]].entries()) {
      const year = index + 1;
      e.state.date = { year, month: 3, day: 1 };
      expect(e.canHire(me, key).reason).toBe("Ten kandydat jest niedostępny.");
      e.state.date.month = 4;
      expect(epicOffers()).toEqual([key]);
      e.state.date.month = 6;
      expect(epicOffers()).toEqual([key]);
      e.state.date.month = 7;
      expect(epicOffers()).toEqual([]);
    }
  });

  it("charges for an epic candidate once and preserves the stronger trait on reload", () => {
    const e = solo();
    const f = e.state.factions[me];
    e.state.date.month = 4;
    const offer = e.leaderCandidates(me).find((candidate) => candidate.rarity === "epic")!;
    const hire = { type: "hire", faction: me, candidate: offer.key } as const;
    expect(e.canHire(me, offer.key).reason).toBe("Brak zasobów.");
    f.resources.gold = 300;
    f.resources.influence = 100;
    expect(e.apply(hire).ok).toBe(true);
    expect(f.resources.gold).toBe(300 - offer.cost.gold!);
    expect(f.resources.influence).toBe(100 - offer.cost.influence!);
    expect(e.apply(hire).ok).toBe(false);
    expect(e.leaderCandidates("f_bandits").some(({ rarity }) => rarity === "epic")).toBe(false);
    const leader = f.leaders.find(({ candidate }) => candidate === offer.key)!;
    expect(leaderRank(leader).level).toBe(4);
    expect(leaderBonus(leader, "training")).toBeCloseTo(1.5 * leaderBonus({ ...leader, rarity: undefined }, "training"));
    expect(e.apply({ type: "appoint", faction: me, seat: "marshal", leader: leader.id }).ok).toBe(true);
    const loaded = new Engine(kraina(), fromSave(toSave(e.state), kraina()).state!);
    expect(loaded.councillor(me, "marshal")).toEqual(leader);
    expect(leaderBonus(loaded.councillor(me, "marshal"), "training")).toBeCloseTo(.315);
  });

  it("ages candidates and hired leaders together and fills in birth years in old saves", () => {
    const data = kraina();
    const e = solo();
    const f = e.state.factions[me];
    const scout = f.leaders[0];
    const offer = e.leaderCandidates(me).find(({ key }) => key === "corren")!;
    expect(leaderAge(scout, e.state.date.year)).toBe(31);
    expect(leaderAge(offer, e.state.date.year)).toBe(33);
    Object.assign(e.state.date, { month: e.content.rules.calendar.monthsPerYear, day: e.content.rules.calendar.daysPerMonth });
    e.step();
    const stillAvailable = e.leaderCandidates(me).find(({ key }) => key === offer.key)!;
    expect(leaderAge(stillAvailable, e.state.date.year)).toBe(34);
    expect(e.apply({ type: "hire", faction: me, candidate: stillAvailable.key }).ok).toBe(true);
    const hired = f.leaders.find(({ candidate }) => candidate === stillAvailable.key)!;
    expect(hired.birthYear).toBe(offer.birthYear);
    const save = toSave(e.state);
    for (const leader of save.state.factions[me].leaders) Reflect.deleteProperty(leader, "birthYear");
    const loaded = fromSave(save, data).state!;
    expect(loaded.factions[me].leaders.map((leader) => leaderAge(leader, loaded.date.year))).toEqual([32, 34]);
    expect(fromSave(toSave(loaded), data).state?.factions[me].leaders).toEqual(loaded.factions[me].leaders);
  });

  it("reserves the chosen scout leader and awards experience on a new discovery", () => {
    const e = solo();
    const faction = e.state.factions[me];
    expect(e.apply({ type: "hire", faction: me, candidate: "tamsin" }).ok).toBe(true);
    const leader = faction.leaders.find((item) => item.candidate === "tamsin")!;
    expect(e.apply({ type: "scout", faction: me, leader: leader.id }).ok).toBe(true);
    expect(e.freeLeader(me, leader.id)).toBeUndefined();
    until(e, () => e.unitsOf(me).some((unit) => unit.leader === leader.id));
    const scout = e.unitsOf(me).find((unit) => unit.leader === leader.id)!;
    expect(e.apply({ type: "survey", faction: me, city: "s_gate", unit: scout.id }).ok).toBe(true);
    until(e, () => e.isSurveyed(me, "s_gate"));
    expect(leader.xp).toBe(6);
  });

  it("saves from before ownership by city are refused", () => {
    const data = kraina();
    const raw: any = JSON.parse(JSON.stringify(toSave(Engine.newGame(data).state)));
    const r = fromSave({ ...raw, saveVersion: 5 }, data);
    expect(r.error).toBeTruthy();
    const ok = fromSave(raw, data);
    expect(ok.error).toBeUndefined();
    // Every landed faction starts with a scout and a builder party; nomads (bandits) start with none.
    expect(ok.state?.units.length).toBe(data.scenario.factions.filter((f) => !f.nomadic).length * 2);
  });
});

describe("points of interest in Regions 18 and 27", () => {
  it("uses the same eight authored points in the separate maps and the combined campaign", () => {
    const data = kraina();
    // The old portals (docs/systems/PORTALS.md) came later and have tests of their own.
    const points = data.content.pointsOfInterest!.filter((point) => point.building !== "portal_keep");
    const originalCities = new Set(["kraina-18", "kraina-27"].flatMap((id) =>
      migrateWorld(load<unknown>(`worlds/${id}.json`)).settlements.map((city) => city.id)));
    const originalPoints = points.filter((point) => originalCities.has(point.city));
    expect(originalPoints).toHaveLength(8);
    expect(Engine.newGame(data).housing("s_eastvale_logging_camp")).toBeGreaterThan(0);
    for (const [id, count] of [["kraina-18", 4], ["kraina-27", 4], ["continent-1", 8], ["test-start", 0]] as const) {
      const world = ensureCities(migrateWorld(load<unknown>(`worlds/${id}.json`)));
      const scenario = load<ScenarioDef>(`scenarios/${id}.json`);
      const engine = Engine.newGame({ ...data, world, scenario });
      const faction = scenario.playerFaction;
      engine.state.factions[faction].surveyed.push(...world.settlements.map((city) => city.id));
      expect(world.settlements.filter((city) => originalCities.has(city.id)).flatMap((city) => engine.pointsOfInterest(faction, city.id)).filter((point) => point.building !== "portal_keep"), id).toHaveLength(count);
    }
    expect(validateContent(data.content)).toEqual([]);
    originalPoints[0].building = "missing";
    expect(validateContent(data.content).some((issue) => issue.field === `pointsOfInterest.${originalPoints[0].id}`)).toBe(true);
  });

  it("discovers the Azora archive only once per faction, including after loading a save", () => {
    const e = solo();
    const city = "s_tower_of_azora";
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    const neighbour = e.graph.neighbours(city)[0].to;
    scout.at = neighbour;
    e.state.factions[me].surveyed.push(neighbour);
    e.content.rules.anomalyChance = 0;
    e.content.rules.calendar.daysPerMonth = 100000;
    expect(e.pointsOfInterest(me, city)).toEqual([]);
    expect(e.apply({ type: "survey", faction: me, city, unit: scout.id }).ok).toBe(true);
    until(e, () => e.isSurveyed(me, city));
    expect(e.pointsOfInterest(me, city).map((point) => point.id)).toEqual(["azora_archive"]);
    expect(e.state.factions[me].resources.research).toBe(24);
    expect(e.state.log.some((entry) => entry.text.includes("Archiwum Wieży Azory"))).toBe(true);

    const data = { world: e.world, scenario: e.scenario, content: e.content };
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.apply({ type: "move", faction: me, city: neighbour, unit: scout.id }).ok).toBe(true);
    until(loaded, () => loaded.unitsOf(me).find((u) => u.id === scout.id)?.at === neighbour);
    expect(loaded.apply({ type: "move", faction: me, city, unit: scout.id }).ok).toBe(true);
    until(loaded, () => loaded.unitsOf(me).find((u) => u.id === scout.id)?.at === city);
    expect(loaded.state.factions[me].resources.research).toBe(24);
  });

  it("builds a local foundry, consumes inputs, pauses on a shortage and resumes after restocking", () => {
    const e = solo();
    const city = "s_stormwind";
    const building = "stormwind_foundry";
    const resources = e.state.factions[me].resources;
    const cs = e.state.cities[city];
    expect(e.canBuild(me, city, "eastvale_joinery").ok).toBe(false);
    expect(e.apply({ type: "build", faction: me, city, building }).ok).toBe(true);
    until(e, () => cs.buildings.includes(building));

    cs.buildings = [building];
    cs.pop = 100;
    resources.ore = 0;
    resources.wood = 20;
    resources.alloys = 0;
    resources.food = 1000;
    expect(e.monthlyBalance(me).recipes[0].blocked).toBe("inputs");
    const month = e.content.rules.calendar.daysPerMonth;
    e.run(month);
    expect(resources.alloys).toBe(0);
    expect(resources.wood).toBe(20);

    resources.ore = 10;
    expect(e.monthlyBalance(me).recipes[0]).toMatchObject({ inputs: { ore: 3, wood: 2 }, outputs: { alloys: 2 } });
    e.run(month);
    expect(resources).toMatchObject({ ore: 7, wood: 18, alloys: 2 });
  });

  it("keeps the Jangolode processing plant and its monthly balance after reloading Region 27", () => {
    const world = ensureCities(migrateWorld(load<unknown>("worlds/kraina-27.json")));
    const scenario = load<ScenarioDef>("scenarios/kraina-27.json");
    const data = { ...kraina(), world, scenario };
    const engine = Engine.newGame(data);
    const faction = scenario.playerFaction;
    const city = "s_jangolode_mine";
    const building = "jangolode_assay_office";
    expect(engine.pointsOfInterest(faction, city).map((point) => point.id)).toEqual(["jangolode_ore_yard"]);
    expect(engine.apply({ type: "build", faction, city, building }).ok).toBe(true);
    until(engine, () => engine.state.cities[city].buildings.includes(building));
    engine.state.factions[faction].resources.ore += 20;

    const loaded = new Engine(data, fromSave(toSave(engine.state), data).state!);
    expect(loaded.monthlyBalance(faction)).toEqual(engine.monthlyBalance(faction));
    const balance = loaded.monthlyBalance(faction);
    expect(balance.recipes[0].blocked).toBeUndefined();
    expect(balance.recipes[0].outputs.gold).toBeGreaterThan(0);
    expect(balance.lines.find((line) => line.label === "Surowce zużyte w placówkach")?.bag.ore).toBeLessThan(0);
  });

  it("builds local housing, settles workers at Saldean's Farm, and keeps the extra capacity in a save", () => {
    const world = ensureCities(migrateWorld(load<unknown>("worlds/kraina-27.json")));
    const scenario = load<ScenarioDef>("scenarios/kraina-27.json");
    const data = { ...kraina(), world, scenario };
    const engine = Engine.newGame(data);
    const city = "s_saldean_s_farm";
    const building = "workers_housing";
    const capital = engine.capitalCity(me)!;
    expect(engine.canBuild(me, capital, building).ok).toBe(false);
    expect(engine.canBuild(me, city, building).ok).toBe(false);
    for (const faction of scenario.factions) if (faction.id !== me) faction.ai = "none";
    takeCity(engine, city);
    expect(engine.housing(city)).toBe(0);
    expect(engine.popOf(city)).toBe(0);
    Object.assign(engine.state.factions[me].resources, { food: 1000, wood: 200 });

    expect(engine.apply({ type: "build", faction: me, city, building }).ok).toBe(true);
    expect(engine.housing(city)).toBe(0);
    until(engine, () => engine.state.cities[city].buildings.includes(building));
    expect(engine.housing(city)).toBe(24);
    engine.run(4 * engine.content.rules.calendar.daysPerMonth);
    expect(engine.popOf(city)).toBeGreaterThan(0);
    expect(engine.canBuild(me, city, building).ok).toBe(false);

    const loaded = new Engine(data, fromSave(toSave(engine.state), data).state!);
    expect(loaded.housing(city)).toBe(24);
    expect(loaded.popOf(city)).toBe(engine.popOf(city));
  });
});

describe("city development", () => {
  it("adds a district sector with housing and parcels while keeping the district level", () => {
    const e = solo();
    const city = "s_stormwind";
    const district = "district_housing";
    const state = e.state.cities[city];
    state.buildings.push(district);
    const housing = e.housing(city);
    const initial = e.buildingZones(city).find((zone) => zone.id === district)!;
    expect(initial.capacity).toBe(3);

    expect(e.apply({ type: "expandDistrict", city, building: district, faction: me }).ok).toBe(true);
    expect(e.districtSlots(city)).toEqual({ built: 1, queued: 1, limit: 3 });
    expect(e.buildingZones(city).find((zone) => zone.id === district)?.capacity).toBe(initial.capacity);
    until(e, () => e.districtSectors(city, district) === 2);
    expect(e.districtSlots(city)).toEqual({ built: 2, queued: 0, limit: 3 });
    expect(e.buildingProfile(city, district).level).toBe(1);
    expect(e.housing(city)).toBe(housing + 36);
    expect(e.buildingZones(city).find((zone) => zone.id === district)?.capacity).toBe(4);
  });

  it("enforces district profiles and reserves and persists a building parcel", () => {
    const e = solo();
    const city = "s_stormwind";
    const district = "district_farm";
    const state = e.state.cities[city];
    const center = e.buildingZones(city)[0];
    expect(center.buildings).toContain("builders_yard"); // A legacy building stays in the city center.
    state.buildings = state.buildings.filter((id) => !["farmstead", "workshop"].includes(id));
    state.buildings.push(district);
    const definition = e.content.buildings.find((b) => b.id === district)!.district!;
    definition.buildingSlots = 1;
    expect(e.canBuild(me, city, "workshop", undefined, district).reason).toContain("parceli");

    expect(e.apply({ type: "build", city, building: "farmstead", faction: me, district }).ok).toBe(true);
    expect(e.buildingZones(city).find((zone) => zone.id === district)?.pending.map((p) => p.building)).toEqual(["farmstead"]);
    definition.accepts?.push("workshop");
    expect(e.canBuild(me, city, "workshop", undefined, district).reason).toContain("parceli");
    until(e, () => state.buildingDistricts?.farmstead === district);
    const data = { world: e.world, scenario: e.scenario, content: e.content };
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.buildingZones(city).find((zone) => zone.id === district)?.buildings).toEqual(["farmstead"]);
    expect(loaded.buildingZones(city)[0].buildings).toContain("builders_yard");
  });

  it("opens two specialization slots, the second with a higher outpost, and keeps older towns whole", () => {
    const e = solo();
    const city = "s_stormwind";
    const state = e.state.cities[city];
    state.buildings = state.buildings.filter((id) => !id.startsWith("district_"));
    Object.assign(e.state.factions[me].resources, { gold: 500, wood: 300, stone: 300 });
    state.level = 1;
    state.clearedLand = true; // room for a second sector
    expect(e.specializations(city)).toEqual({ taken: [], open: 1 });
    state.buildings.push("district_military");
    expect(e.canBuild(me, city, "district_magic").reason).toContain("Drugą specjalizację");
    state.level = 2;
    expect(e.canBuild(me, city, "district_magic").reason ?? "").not.toContain("specjaliz");
    state.buildings.push("district_magic", "district_administration"); // three, as an older campaign may have
    expect(e.specializations(city).taken).toHaveLength(3);
    expect(e.districtSectors(city, "district_administration")).toBe(1);
  });

  it("reserves a district slot during construction and preserves the district in a save", () => {
    const e = solo();
    const city = "s_stormwind";
    const state = e.state.cities[city];
    state.level = 1;
    const originalHousing = e.housing(city);
    e.world.regions.find((region) => region.id === e.regionOf(city))!.terrain = "plains";
    // Every land has some room for each raw district; only how much differs.
    expect(e.districtMax(city, "district_farm")).toBeGreaterThanOrEqual(5);
    expect(e.districtMax(city, "district_mining")).toBeGreaterThanOrEqual(1);
    expect(e.districtMax(city, "district_mining")).toBeLessThan(e.districtMax(city, "district_farm"));
    const command = { type: "build", faction: me, city, building: "district_housing" } as const;
    expect(e.apply(command).ok).toBe(true);
    expect(e.districtSlots(city)).toEqual({ built: 0, queued: 1, limit: 1 });
    expect(e.canBuild(me, city, "district_farm").reason).toContain("Brak wolnych miejsc");
    expect(e.housing(city)).toBe(originalHousing);
    const project = e.state.factions[me].projects.find((item) => item.building === command.building)!;
    expect(e.apply({ type: "cancel", faction: me, project: project.id }).ok).toBe(true);
    expect(e.districtSlots(city).queued).toBe(0);
    Object.assign(e.state.factions[me].resources, { gold: 150, wood: 80, stone: 60 });
    expect(e.apply(command).ok).toBe(true);
    until(e, () => e.state.cities[city].buildings.includes(command.building));
    expect(e.housing(city)).toBe(originalHousing + 36);
    expect(e.districtSlots(city)).toEqual({ built: 1, queued: 0, limit: 1 });

    const data = { world: e.world, scenario: e.scenario, content: e.content };
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.housing(city)).toBe(originalHousing + 36);
    expect(loaded.districtSlots(city)).toEqual(e.districtSlots(city));
  });

  it("assigns whole workers, changes district production with a priority and saves that choice", () => {
    const e = solo();
    const city = "s_stormwind";
    const region = e.regionOf(city);
    e.content.rules.pop.workerShare = 0.5;
    e.state.cities[city].pop = 8;
    e.state.cities[city].buildings = ["district_farm", "stormwind_foundry"];
    Object.assign(e.state.factions[me].resources, { ore: 30, wood: 30 });
    const workforce = e.workforce(region, me);
    expect(workforce).toMatchObject({ pop: 8, workers: 4, employed: 4, capacity: 10 });
    expect(workforce.places.map((place) => place.filled)).toEqual([2, 2]);
    expect(e.monthlyBalance(me).recipes[0].outputs.alloys).toBe(1);
    expect(e.monthlyBalance(me).lines.find((entry) => entry.label.includes("Produkcja dzielnic"))?.bag.food).toBe(4);
    expect(e.apply({ type: "workPriority", faction: "f_bandits", region, occupation: "smith" }).ok).toBe(false);
    expect(e.apply({ type: "workPriority", faction: me, region, occupation: "mage" }).ok).toBe(false);
    expect(e.apply({ type: "workPriority", faction: me, region, occupation: "smith" }).ok).toBe(true);
    expect(e.workforce(region, me).places.map((place) => place.filled)).toEqual([0, 4]);
    expect(e.monthlyBalance(me).recipes[0].outputs.alloys).toBe(2);
    expect(e.monthlyBalance(me).lines.some((entry) => entry.label.includes("Produkcja dzielnic"))).toBe(false);

    const data = { world: e.world, scenario: e.scenario, content: e.content };
    const old = toSave(e.state);
    delete old.state.factions[me].workPriorities;
    expect(new Engine(data, fromSave(old, data).state!).workforce(region, me)).toEqual(workforce);
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.workforce(region, me).priority).toBe("smith");
    expect(loaded.apply({ type: "workPriority", faction: me, region, occupation: null }).ok).toBe(true);
    expect(loaded.workforce(region, me)).toEqual(workforce);
  });

  it("upgrades the same district through five levels, without reserving another slot", () => {
    const e = solo();
    const city = "s_stormwind";
    const district = "district_housing";
    const state = e.state.cities[city];
    state.buildings.push(district);
    state.level = 1;
    const baseHousing = e.housing(city);
    expect(e.canUpgradeBuilding(me, city, district).reason).toContain("poziomie 2");
    state.level = 5;
    const builder = e.unitsOf(me).find((unit) => unit.kind === "builder")!;
    const command = { type: "upgradeBuilding", faction: me, city, building: district, unit: builder.id } as const;
    for (let level = 2; level <= 5; level++) {
      Object.assign(e.state.factions[me].resources, { gold: 1000, wood: 500, stone: 500, food: 1000 });
      expect(e.apply(command).ok).toBe(true);
      expect(e.districtSlots(city)).toMatchObject({ built: 1, queued: 0 });
      expect(e.buildingProfile(city, district).level).toBe(level - 1);
      expect(e.apply(command).ok).toBe(false);
      until(e, () => e.buildingProfile(city, district).level === level);
    }
    expect(e.housing(city)).toBeGreaterThan(baseHousing);
    expect(e.canUpgradeBuilding(me, city, district).reason).toContain("najwyższy");
    const data = { world: e.world, scenario: e.scenario, content: e.content };
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.housing(city)).toBe(e.housing(city));
    expect(loaded.buildingProfile(city, district).level).toBe(5);
  });
});
