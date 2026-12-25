import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import { validateContent, validateScenario } from "../src/core/data/validate";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";
import { DIG_PHASES, type WildsDef } from "../src/core/data/wilds";
import type { Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (world = "continent-1"): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.wilds.monsters.push(...load<WildsDef>("content/wilds-places.json").monsters);
  return { world: ensureCities(migrateWorld(load<unknown>(`worlds/${world}.json`))), content, scenario: load<ScenarioDef>(`scenarios/${world}.json`) };
};
const me = "f_crown";
const quiet = (e: Engine) => {
  for (const f of e.scenario.factions) if (f.id !== me) f.ai = "none";
  return e;
};
function until(e: Engine, cond: () => boolean, max = 4000) {
  for (let i = 0; i < max && !cond(); i++) e.step();
  expect(cond()).toBe(true);
}
/** Puts an army of the given companies at a city. */
function army(e: Engine, faction: string, city: string, companies: string[]) {
  const unit = { id: e.state.nextId++, faction, kind: "army" as const, name: "Testowa armia", companies, at: city, route: [] };
  e.state.units.push(unit);
  return unit;
}

describe("wilds content", () => {
  it("validates and covers every subregion of the named regions with 1–3 rare monsters", () => {
    const d = data();
    expect(validateContent(d.content).filter((i) => i.severity === "error")).toEqual([]);
    expect(validateScenario(d.scenario, d.world, d.content)).toEqual([]);
    const k18 = data("kraina-18");
    expect(validateScenario(k18.scenario, k18.world, k18.content)).toEqual([]);
    const cityRegion = new Map(d.world.settlements.map((s) => [s.id, s.region]));
    const wild = d.content.wilds!;
    const west = new Set(data("kalimdor").world.settlements.map((s) => s.id));
    for (const m of [...wild.monsters, ...wild.dungeons]) expect(cityRegion.has(m.city) || west.has(m.city), m.id).toBe(true);
    // Elwynn, Westfall and the seven regions added after them (Duskwood, Redridge, Burning Steppes…).
    const areas = new Set(["a_region_18", "a_region_27", "a_region_22", "a_region_26", "a_region_17", "a_region_30_ii", "a_region_28_ii", "a_region_25", "a_region_28_iii"]);
    const covered = new Set(d.world.regions.filter((r) => areas.has(r.area ?? "")).map((r) => r.id));
    const named = new Set(d.world.settlements.filter((s) => !s.id.startsWith("s_auto_") && covered.has(s.region)).map((s) => s.region));
    expect(named.size).toBeGreaterThan(0);
    // Elwynn's 40 small subregions keep enemies only here and there: each has at most three,
    // and each of the six districts they were cut from still has at least one.
    const parentOf = new Map(d.world.regions.map((r) => [r.id, r.parent ?? r.id]));
    const split = new Set(d.world.regions.filter((r) => r.parent).map((r) => r.parent!));
    const count = (inRegion: (r: string) => boolean) => wild.monsters.filter((m) => inRegion(cityRegion.get(m.city) ?? "")).length;
    for (const region of named) {
      const group = parentOf.get(region)!;
      expect(count((r) => r === region), region).toBeLessThanOrEqual(3);
      if (split.has(group)) expect(count((r) => parentOf.get(r) === group), group).toBeGreaterThanOrEqual(1);
      else expect(count((r) => r === region), region).toBeGreaterThanOrEqual(1);
    }
    expect(wild.monsters.some((m) => !m.hostile)).toBe(true);
  });

  it("every dig site has 15 scenarios over four phases, with rare raid stages", () => {
    const wild = data().content.wilds!;
    expect(wild.dungeons.length).toBeGreaterThanOrEqual(5);
    for (const d of wild.dungeons) {
      expect(d.stages.length, d.id).toBe(15);
      for (let phase = 1; phase <= DIG_PHASES; phase++) expect(d.stages.some((s) => s.phase === phase && !s.raid), `${d.id} ${phase}`).toBe(true);
      const raids = d.stages.filter((s) => s.raid).length;
      expect(raids).toBeGreaterThanOrEqual(1);
      expect(raids).toBeLessThanOrEqual(2);
    }
  });
});

describe("nomadic bandits", () => {
  it("hold no land, keep one camp that cannot be claimed, and raid nearby towns", () => {
    const e = quiet(Engine.newGame(data()));
    expect(e.owned("f_bandits")).toEqual([]);
    expect(e.unitsOf("f_bandits")).toEqual([]);
    const camp = e.state.wilds!.camps.f_bandits;
    expect(camp.city).toBe("s_jangolode_mine");
    expect(e.wilds.campAt("s_jangolode_mine")?.faction).toBe("f_bandits");
    e.state.factions[me].surveyed.push(camp.city);
    expect(e.canClaim(me, camp.city).reason).toContain("obóz");
    // Bandits never claim: months pass, they still hold nothing.
    e.run(30 * 3);
    expect(e.owned("f_bandits")).toEqual([]);

    const targets = e.wilds.raidTargets("f_bandits");
    expect(targets.length).toBeGreaterThan(0);
    const victim = e.ownerOf(targets[0])!;
    e.state.factions[victim].resources.gold = 300;
    camp.nextRaid = 1;
    until(e, () => e.unitsOf("f_bandits").some((u) => u.kind === "raiders"), 40);
    const band = e.unitsOf("f_bandits").find((u) => u.kind === "raiders")!;
    const target = band.raid!.target;
    expect(targets).toContain(target);
    until(e, () => !!band.raid!.back);
    expect(e.state.wilds!.plundered[target]).toBeGreaterThan(0);
    expect(Object.values(band.raid!.loot ?? {}).some((v) => (v ?? 0) > 0)).toBe(true);
    until(e, () => !e.unitsOf("f_bandits").some((u) => u.kind === "raiders"));
    expect(e.state.wilds!.camps.f_bandits.raiders).toBeGreaterThan(e.content.wilds!.bandits.raiderStrength);
  });

  it("an army in the town fights the band; an army storms the camp in battle", () => {
    const e = quiet(Engine.newGame(data()));
    const camp = e.state.wilds!.camps.f_bandits;
    camp.nextRaid = 1;
    until(e, () => e.unitsOf("f_bandits").some((u) => u.kind === "raiders"), 40);
    const band = e.unitsOf("f_bandits").find((u) => u.kind === "raiders")!;
    const owner = e.ownerOf(band.raid!.target)!;
    army(e, owner, band.raid!.target, ["royal_guard", "royal_guard", "royal_guard"]);
    // A battle with the player waits for the player and holds the clock.
    until(e, () => !e.state.units.includes(band) || !!e.war.pending);
    if (e.war.pending) {
      const tick = e.state.tick;
      e.step();
      expect(e.state.tick).toBe(tick);
      expect(e.apply({ type: "fightBattle", faction: owner }).ok).toBe(true);
    }
    expect(e.state.units.includes(band)).toBe(false);
    expect(e.state.wilds!.plundered[band.raid!.target]).toBeUndefined();
    const fought = e.war.state.history.at(-1)!;
    expect(fought.sides[fought.winner!].faction).toBe(owner);

    // A weak army may storm the camp, but the battle goes against it.
    const weak = army(e, me, camp.city, ["militia"]);
    expect(e.apply({ type: "assault", faction: me, camp: "f_bandits", unit: weak.id }).ok).toBe(true);
    expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
    expect(e.state.wilds!.camps.f_bandits).toBeTruthy();
    const strong = army(e, me, camp.city, Array(6).fill("royal_guard"));
    const gold = e.state.factions[me].resources.gold;
    expect(e.apply({ type: "assault", faction: me, camp: "f_bandits", unit: strong.id }).ok).toBe(true);
    expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
    expect(e.state.wilds!.camps.f_bandits).toBeUndefined();
    expect(e.state.factions[me].resources.gold).toBeGreaterThan(gold);
    expect(e.state.factions[me].notices?.some((n) => n.title === "Księga Bractwa")).toBe(true);
    // A destroyed camp stays destroyed after save and load.
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e);
    expect(new Engine(e, loaded.state!).state.wilds!.camps.f_bandits).toBeUndefined();
  });
});

describe("rare monsters", () => {
  it("hostile ones block claims until an army strong enough slays them; slaying may fire an event", () => {
    const d = data();
    d.content.wilds!.slayEventChance = 1;
    const e = quiet(Engine.newGame(d));
    const m = e.wilds.monstersAt("s_maclure_vineyards").find((x) => x.hostile)!;
    expect(m).toBeTruthy();
    e.state.factions[me].surveyed.push(m.city);
    expect(e.canClaim(me, m.city).reason).toContain(m.name);
    const a = army(e, me, m.city, ["militia"]);
    expect(e.apply({ type: "slay", faction: me, monster: m.id }).reason).toContain("Za słaba");
    a.companies = ["footmen", "footmen", "militia"];
    expect(e.apply({ type: "slay", faction: me, monster: m.id }).ok).toBe(true);
    expect(e.wilds.monstersAt(m.city).some((x) => x.id === m.id)).toBe(false);
    expect(e.canClaim(me, m.city).reason ?? "").not.toContain(m.name);
    const notices = e.state.factions[me].notices ?? [];
    expect(notices.length).toBe(1);
    expect(m.events.map((id) => e.wilds.eventById.get(id)!.title)).toContain(notices[0].title);
    expect(e.apply({ type: "dismiss", faction: me, notice: notices[0].id }).ok).toBe(true);
    expect(e.state.factions[me].notices).toEqual([]);
  });

  it("events add deposits, timed bonuses and technologies", () => {
    const e = quiet(Engine.newGame(data()));
    const f = e.state.factions[me];
    const before = e.deposits("s_goldshire").find((x) => x.resource === "food")?.amount ?? 0;
    e.wilds.fire(f, e.wilds.eventById.get("ev_murloc_fishery")!, "s_goldshire");
    expect(e.deposits("s_goldshire").find((x) => x.resource === "food")?.amount).toBe(before + 2);
    const food = e.monthlyBalance(me).total.food ?? 0;
    e.wilds.fire(f, e.wilds.eventById.get("ev_gnoll_farmers")!, "s_goldshire");
    expect(e.monthlyBalance(me).total.food).toBeCloseTo(food + 3);
    e.run(30 * 24);
    expect(f.modifiers).toEqual([]);
    e.wilds.fire(f, e.wilds.eventById.get("ev_spider_venom")!, "s_goldshire");
    expect(f.research?.slots.magic.discoveries).toContain("magic.alchemy.01");
  });
});

describe("dungeons", () => {
  it("scouts find a dig site when surveying, work it stage by stage, and raid stages need an army", () => {
    const e = quiet(Engine.newGame(data()));
    const f = e.state.factions[me];
    const dungeon = e.wilds.dungeonAt("s_fargodeep_mine")!;
    expect(dungeon.id).toBe("d_fargodeep");
    // Known lands reach the farm by road.
    for (const edge of e.graph.neighbours(dungeon.city)) f.surveyed.push(edge.to);
    expect(e.apply({ type: "survey", faction: me, city: dungeon.city }).reason).toBeUndefined();
    until(e, () => e.isSurveyed(me, dungeon.city));
    const dig = f.digs![dungeon.id];
    expect(dig.plan.length).toBe(DIG_PHASES);
    expect(dig.plan.map((id) => e.wilds.stage(dungeon, id)!.phase)).toEqual([1, 2, 3, 4]);
    // Make the last stage the raid, to see both kinds of work.
    dig.plan[3] = dungeon.stages.find((s) => s.raid)!.id;
    expect(e.apply({ type: "excavate", faction: me, dungeon: dungeon.id }).ok).toBe(true);
    until(e, () => dig.stage === 3);
    expect(f.notices!.filter((n) => n.title.startsWith(dungeon.name)).length).toBe(3);
    expect(e.apply({ type: "excavate", faction: me, dungeon: dungeon.id }).reason).toContain("rajd");
    e.run(60);
    expect(dig.stage).toBe(3);
    army(e, me, dungeon.city, Array(6).fill("royal_guard"));
    until(e, () => dig.stage === 4);
    expect(e.wilds.currentStage(me, dungeon)).toBeUndefined();
  });
});

describe("computer realms in the wilds", () => {
  const ai = "f_hills";

  it("slay monsters their armies can beat and hunt the ones near their lands", () => {
    const e = Engine.newGame(data());
    const own = e.owned(ai);
    const m = e.wilds.monsters.find((x) => own.includes(x.city) || (e.ownerOf(x.city) === null && e.graph.neighbours(x.city).some((n) => own.includes(n.to))))!;
    expect(m).toBeTruthy();
    // A weak army does nothing.
    const home = e.graph.neighbours(m.city)[0].to;
    const a: Unit = army(e, ai, home, ["militia"]);
    expect(e.wilds.aiTurn(ai) && a.route.length > 0).toBe(false);
    // A strong one marches there, then slays it.
    a.companies = Array(4).fill("royal_guard");
    expect(e.wilds.aiTurn(ai)).toBe(true);
    expect(a.route.at(-1) ?? a.leg?.to).toBe(m.city);
    until(e, () => e.state.wilds!.slain.includes(m.id) || (!a.leg && !a.route.length && a.at === m.city));
    for (let i = 0; i < 5 && !e.state.wilds!.slain.includes(m.id); i++) e.wilds.aiTurn(ai);
    expect(e.state.wilds!.slain).toContain(m.id);
  });

  it("keep their dig sites going with scouts, and send an army to raid stages", () => {
    const e = Engine.newGame(data());
    const f = e.state.factions[ai];
    const d = e.wilds.dungeonAt("s_fargodeep_mine")!;
    const first = (phase: number) => d.stages.find((s) => s.phase === phase && !s.raid)!.id;
    f.digs = { [d.id]: { plan: [first(1), first(2), first(3), d.stages.find((s) => s.raid)!.id], stage: 0, progress: 0 } };
    const scout = e.unitsOf(ai).find((u) => u.kind === "scout") ?? { id: e.state.nextId++, faction: ai, kind: "scout" as const, name: "Zwiadowcy", at: e.owned(ai)[0], route: [] };
    if (!e.state.units.includes(scout)) e.state.units.push(scout);
    if (scout.leader === undefined && f.leaders[0]) scout.leader = f.leaders[0].id;
    let ordered = false;
    for (let i = 0; i < 3000 && f.digs[d.id].stage < 3; i++) {
      if (e.wilds.aiTurn(ai)) ordered = true;
      e.step();
    }
    expect(ordered).toBe(true);
    expect(f.digs[d.id].stage).toBe(3);
    // Only this dig site (the scouts may have found others on the way).
    for (const id of Object.keys(f.digs)) if (id !== d.id) delete f.digs[id];
    const a: Unit = army(e, ai, e.owned(ai)[0], Array(6).fill("royal_guard"));
    expect(e.wilds.aiTurn(ai)).toBe(true);
    expect(a.route.at(-1) ?? a.leg?.to).toBe(d.city);
    for (let i = 0; i < 3000 && f.digs[d.id].stage < 4; i++) e.step();
    expect(f.digs[d.id].stage).toBe(4);
  });
});
