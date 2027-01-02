import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import { validateContent, validateScenario } from "../src/core/data/validate";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";
import type { DelvesDef } from "../src/core/data/delves";
import type { ItemDef } from "../src/core/data/items";
import type { SpoilsDef } from "../src/core/data/spoils";
import type { WildsDef } from "../src/core/data/wilds";
import type { Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (world = "continent-1"): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.wilds.monsters.push(...load<WildsDef>("content/wilds-places.json").monsters);
  content.delves = load<DelvesDef>("content/delves.json");
  content.spoils = load<SpoilsDef>("content/spoils.json");
  content.items = [...load<ItemDef[]>("content/items.json"), ...load<ItemDef[]>("content/relics.json")];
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

  it("every dungeon has scenes of its own over four depths, and a finale", () => {
    const wild = data().content.wilds!;
    expect(wild.dungeons.length).toBeGreaterThanOrEqual(5);
    for (const d of wild.dungeons) {
      expect(d.stages.length, d.id).toBeGreaterThanOrEqual(4);
      for (let phase = 1; phase <= 4; phase++) expect(d.stages.some((s) => s.phase === phase), `${d.id} ${phase}`).toBe(true);
      expect(d.stages.filter((s) => s.raid).length, d.id).toBeGreaterThanOrEqual(1);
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
  it("hostile ones block claims until they are beaten in a real battle", () => {
    const e = quiet(Engine.newGame(data()));
    const m = e.wilds.monstersAt("s_maclure_vineyards").find((x) => x.hostile)!;
    expect(m).toBeTruthy();
    e.state.factions[me].surveyed.push(m.city);
    expect(e.canClaim(me, m.city).reason).toContain(m.name);
    expect(e.apply({ type: "slay", faction: me, monster: m.id }).ok).toBe(false);
    army(e, me, m.city, Array(8).fill("royal_guard"));
    expect(e.apply({ type: "slay", faction: me, monster: m.id }).ok).toBe(true);
    // The player may deploy first: the battle waits.
    expect(e.state.war!.pending!.sides[1].foe).toBe(m.id);
    expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
    expect(e.wilds.monstersAt(m.city).some((x) => x.id === m.id)).toBe(false);
    expect(e.canClaim(me, m.city).reason ?? "").not.toContain(m.name);
    const notice = e.state.factions[me].notices!.at(-1)!;
    expect(e.apply({ type: "dismiss", faction: me, notice: notice.id }).ok).toBe(true);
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

describe("computer realms in the wilds", () => {
  const ai = "f_hills";

  it("slay monsters their armies can beat and hunt the ones near their lands", () => {
    const e = Engine.newGame(data());
    const m = e.wilds.aiPrey(ai)[0];
    const gone = () => !e.spoils.living().some((x) => x.id === m.id);
    expect(m).toBeTruthy();
    // A weak army does nothing.
    const home = e.graph.neighbours(m.city)[0].to;
    const a: Unit = army(e, ai, home, ["militia"]);
    e.wilds.aiTurn(ai);
    expect(a.route.at(-1) ?? a.leg?.to).not.toBe(m.city);
    // A strong one marches there, then slays it. (Stop the march home the weak one was given.)
    Object.assign(a, { leg: undefined, route: [] });
    a.companies = Array(16).fill("royal_guard");
    expect(e.wilds.aiTurn(ai)).toBe(true);
    expect(a.route.at(-1) ?? a.leg?.to).toBe(m.city);
    until(e, () => gone() || (!a.leg && !a.route.length && a.at === m.city));
    for (let i = 0; i < 5 && !gone(); i++) e.wilds.aiTurn(ai);
    expect(gone()).toBe(true);
  });
});
