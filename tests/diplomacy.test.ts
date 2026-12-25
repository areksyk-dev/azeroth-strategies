import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";
import type { WildsDef } from "../src/core/data/wilds";
import type { DiplomacyDef } from "../src/core/data/diplomacy";
import type { DiplomacyAct } from "../src/core/sim/diplomacy";
import type { Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.diplomacy = load<DiplomacyDef>("content/diplomacy.json");
  return { world: ensureCities(migrateWorld(load<unknown>("worlds/continent-1.json"))), content, scenario: load<ScenarioDef>("scenarios/continent-1.json") };
};
const me = "f_crown", hills = "f_hills", coast = "f_coast", defias = "f_bandits";

function game(raids = false) {
  const e = Engine.newGame(data());
  for (const f of e.scenario.factions) f.ai = "none";
  if (!raids) e.state.wilds!.camps = {};
  return e;
}
/** A learns of B: its scouts have been to B's main town. */
function meet(e: Engine, a: string, b: string) {
  for (const c of e.owned(b)) e.state.factions[a].surveyed.push(c);
  for (const c of e.owned(a)) e.state.factions[b].surveyed.push(c);
}
const act = (e: Engine, faction: string, a: DiplomacyAct) => e.apply({ type: "diplomacy", faction, act: a });
const months = (e: Engine, n: number) => e.run(n * e.content.rules.calendar.daysPerMonth);
function army(e: Engine, faction: string, city: string, companies: string[]): Unit {
  const unit: Unit = { id: e.state.nextId++, faction, kind: "army", name: `Armia ${faction}`, companies, at: city, route: [] };
  e.state.units.push(unit);
  return unit;
}

describe("diplomacy: meters", () => {
  it("opinion is explained line by line, lore first", () => {
    const e = game();
    const lines = e.diplomacy.opinionLines(me, defias);
    expect(lines.find((l) => l.label.includes("Murarzy"))?.value).toBe(-80);
    expect(e.diplomacy.opinion(me, defias)).toBeLessThan(-60);
    // Defias are outlaws: anyone may hunt them; they are hostile to all who do not pay.
    expect(e.diplomacy.hostile(me, defias)).toBe(true);
    expect(e.diplomacy.hostile(me, hills)).toBe(false);
  });

  it("no contact, no diplomacy; scouting brings contact", () => {
    const e = game();
    expect(act(e, me, { kind: "propose", target: hills, treaty: "embassy" }).ok).toBe(false);
    meet(e, me, hills);
    expect(e.diplomacy.contact(me, hills)).toBe(true);
    expect(act(e, me, { kind: "propose", target: hills, treaty: "embassy" }).ok).toBe(true);
    expect(e.diplomacy.has(me, hills, "embassy")).toBe(true);
  });

  it("trust grows under treaties up to their ceiling, never past it", () => {
    const e = game();
    meet(e, me, hills);
    e.state.factions[me].resources.influence = 500;
    act(e, me, { kind: "propose", target: hills, treaty: "embassy" });
    months(e, 200);
    const cap = e.diplomacy.trustCap(hills, me);
    expect(cap).toBe(e.diplomacy.def.rules.trustCapBase + e.diplomacy.def.treaties.embassy.trustCap);
    expect(e.diplomacy.trust(hills, me)).toBeCloseTo(cap, 0);
  });

  it("fear follows power and borders; intel follows embassies", () => {
    const e = game();
    meet(e, me, hills);
    const before = e.diplomacy.fear(hills, me);
    for (let i = 0; i < 4; i++) army(e, me, e.owned(me)[0], ["royal_guard", "royal_guard", "footmen"]);
    expect(e.diplomacy.fear(hills, me)).toBeGreaterThan(before);
    const i0 = e.diplomacy.intel(me, hills);
    act(e, me, { kind: "propose", target: hills, treaty: "embassy" });
    expect(e.diplomacy.intel(me, hills)).toBeGreaterThan(i0);
  });
});

describe("diplomacy: nothing is iron", () => {
  it("a treaty ended with notice runs out honourably; reputation stays", () => {
    const e = game();
    meet(e, me, hills);
    act(e, me, { kind: "propose", target: hills, treaty: "embassy" });
    const pact = e.diplomacy.pactsBetween(me, hills)[0];
    const rep = e.diplomacy.reputation(me);
    expect(act(e, me, { kind: "break", pact: pact.id, mode: "notice" }).ok).toBe(true);
    expect(e.diplomacy.has(me, hills, "embassy")).toBe(true);
    months(e, 4);
    expect(e.diplomacy.has(me, hills, "embassy")).toBe(false);
    expect(e.diplomacy.reputation(me)).toBeGreaterThanOrEqual(rep);
  });

  it("tearing up a treaty at once is a betrayal: trust, reputation, and a casus belli for the betrayed", () => {
    const e = game();
    meet(e, me, hills);
    e.state.factions[me].resources.influence = 500;
    const d = e.diplomacy;
    d.rel(hills, me).trust = 30;
    d.rel(hills, me).mods = [{ id: "bigGift", value: 40 }];
    expect(act(e, me, { kind: "propose", target: hills, treaty: "nonAggression" }).ok).toBe(true);
    const pact = d.pact(me, hills, "nonAggression")!;
    const rep = d.reputation(me);
    expect(act(e, me, { kind: "break", pact: pact.id, mode: "now" }).ok).toBe(true);
    expect(d.has(me, hills, "nonAggression")).toBe(false);
    expect(d.trust(hills, me)).toBeLessThan(10);
    expect(d.reputation(me)).toBeLessThan(rep);
    expect(d.casusBelli(hills, me)).toContain("treachery");
  });

  it("refusals come with every reason: a low-trust alliance is turned down", () => {
    const e = game();
    meet(e, me, hills);
    e.state.factions[me].resources.influence = 500;
    const ev = e.diplomacy.evaluateTreaty(me, hills, "alliance");
    expect(ev.accept).toBe(false);
    expect(ev.lines.some((l) => l.label.startsWith("Za małe zaufanie"))).toBe(true);
    // Treaty chain: an alliance needs a defensive pact, which needs non-aggression.
    expect(act(e, me, { kind: "propose", target: hills, treaty: "alliance" }).reason).toMatch(/Pakt obronny/);
  });
});

describe("diplomacy: war and peace", () => {
  it("an army may cross foreign lands without leave, at the price of goodwill, and is warned first", () => {
    const e = game();
    meet(e, me, hills);
    const town = e.owned(hills)[0];
    const near = e.graph.neighbours(town).map((n) => n.to).find((c) => !e.ownerOf(c) && !e.isImpassable(c))!;
    const mine = army(e, me, near, ["footmen"]);
    const before = e.diplomacy.opinion(hills, me), check = e.canMove(me, mine.id, town);
    expect(check).toMatchObject({ ok: true, warning: expect.stringMatching(/Naruszymy granice/) });
    expect(e.apply({ type: "move", faction: me, unit: mine.id, city: town }).ok).toBe(true);
    while (mine.leg) e.step();
    expect(e.diplomacy.opinion(hills, me)).toBeLessThanOrEqual(before - 20);
    expect(e.diplomacy.rel(hills, me).grievances?.some((g) => g.cb === "borderViolation")).toBe(true);
    // The same land costs once per visit, not once per town.
    const paid = e.diplomacy.opinion(hills, me);
    e.borders.arrive(mine);
    expect(e.diplomacy.opinion(hills, me)).toBe(paid);
  });

  it("closed borders stop everyone but armies, and make the army's trespass dearer", () => {
    const e = game();
    meet(e, me, hills);
    const town = e.owned(hills)[0];
    const near = e.graph.neighbours(town).map((n) => n.to).find((c) => !e.ownerOf(c) && !e.isImpassable(c))!;
    const scout: Unit = { id: e.state.nextId++, faction: me, kind: "scout", name: "Zwiad", at: near, route: [] };
    e.state.units.push(scout);
    expect(e.canMove(me, scout.id, town).ok).toBe(true);
    expect(act(e, hills, { kind: "action", target: me, action: "closeBorders" }).ok).toBe(true);
    expect(e.canMove(me, scout.id, town)).toMatchObject({ ok: false, reason: expect.stringMatching(/zamknięte/) });
    const mine = army(e, me, near, ["footmen"]);
    expect(e.canMove(me, mine.id, town).warning).toMatch(/granica zamknięta/);
    const before = e.diplomacy.opinion(hills, me);
    mine.at = town;
    e.borders.arrive(mine);
    expect(e.diplomacy.opinion(hills, me)).toBeLessThanOrEqual(before - 30);
    expect(act(e, hills, { kind: "action", target: me, action: "openBorders" }).ok).toBe(true);
    expect(e.canMove(me, scout.id, town).ok).toBe(true);
  });

  it("in war every subregion of the enemy is hostile ground for the army that enters it", () => {
    const e = game();
    meet(e, me, hills);
    const town = e.owned(hills)[0];
    const mine = army(e, me, e.graph.neighbours(town)[0].to, Array(5).fill("footmen"));
    expect(act(e, me, { kind: "declareWar", target: hills, cb: "none", goal: "humiliation" }).ok).toBe(true);
    const men = e.armyStrength(mine);
    mine.at = town;
    e.borders.arrive(mine);
    expect(e.armyStrength(mine)).toBeLessThan(men);
    expect(e.borders.hostileGround(mine)).toBe(true);
  });

  it("war without a reason costs infamy and reputation; occupied towns go back at a white peace; a truce follows", () => {
    const e = game();
    meet(e, me, hills);
    const d = e.diplomacy;
    e.state.factions[me].resources.influence = 500;
    const town = e.owned(hills)[0];
    const mine = army(e, me, town, ["royal_guard", "footmen"]);
    expect(e.war.canOccupy(me, mine.id).ok).toBe(false); // no war yet
    const rep = d.reputation(me);
    expect(act(e, me, { kind: "declareWar", target: hills, cb: "none", goal: "humiliation" }).ok).toBe(true);
    expect(d.infamy(me)).toBeGreaterThanOrEqual(25);
    expect(d.reputation(me)).toBeLessThan(rep);
    expect(e.apply({ type: "occupy", faction: me, unit: mine.id }).ok).toBe(true);
    e.run(e.war.occupyDays(town) + 1);
    expect(e.ownerOf(town)).toBe(me);
    const w = d.warBetween(me, hills)!;
    expect(w.occupied[town]).toBe(hills);
    expect(d.warScore(w)).toBeGreaterThan(0);
    // The beaten side cannot keep fighting forever: white peace is taken when we are ahead.
    expect(act(e, me, { kind: "peace", war: w.id, terms: [] }).ok).toBe(true);
    expect(d.atWar(me, hills)).toBe(false);
    expect(e.ownerOf(town)).toBe(hills);
    expect(d.truce(me, hills)).toBeTruthy();
  });

  it("a peace deal can cede an occupied town; the loser keeps a historic claim", () => {
    const e = game();
    meet(e, me, coast);
    const d = e.diplomacy;
    e.state.factions[me].resources.influence = 500;
    const w = d.startWar(me, coast);
    const town = e.owned(coast)[0];
    e.war.capture(town, army(e, me, town, ["footmen"]));
    w.exhaustion[coast] = 100;
    const ev = d.evaluatePeace(me, w, [{ kind: "cede", by: "receiver", city: town }]);
    expect(ev.accept).toBe(true);
    expect(act(e, me, { kind: "peace", war: w.id, terms: [{ kind: "cede", by: "receiver", city: town }] }).ok).toBe(true);
    expect(e.ownerOf(town)).toBe(me);
    expect(d.casusBelli(coast, me)).toContain("historic");
  });

  it("allies bound by a defensive pact join the defence; declaring on a truce partner is a betrayal", () => {
    const e = game();
    const d = e.diplomacy;
    meet(e, me, hills); meet(e, me, coast); meet(e, hills, coast);
    d.startWar(hills, coast);
    const w = d.warBetween(hills, coast)!;
    // Make peace, then the crown and the clan sign a defensive pact.
    d.makePeace(w, hills, []);
    expect(d.truce(hills, coast)).toBeTruthy();
    (d as unknown as { signPact: (k: string, a: string, b: string) => void }).signPact("nonAggression", me, hills);
    (d as unknown as { signPact: (k: string, a: string, b: string) => void }).signPact("defensivePact", me, hills);
    e.state.factions[coast].resources.influence = 500;
    const rep = d.reputation(coast);
    expect(act(e, coast, { kind: "declareWar", target: hills, cb: "none", goal: "humiliation" }).ok).toBe(true);
    const w2 = d.warBetween(coast, hills)!;
    expect(w2.defenders).toContain(me);
    expect(d.reputation(coast)).toBeLessThan(rep - 15);
  });

  it("a battle counts in the war score", () => {
    const e = game();
    meet(e, me, coast);
    const d = e.diplomacy;
    const w = d.startWar(me, coast);
    const town = e.owned(coast)[0];
    army(e, coast, town, ["militia"]);
    const mine = army(e, me, e.graph.neighbours(town)[0].to, ["royal_guard", "royal_guard", "footmen"]);
    e.apply({ type: "move", faction: me, unit: mine.id, city: town });
    for (let i = 0; i < 200 && !e.state.war?.pending; i++) e.step();
    e.apply({ type: "fightBattle", faction: me });
    expect(w.battles).toBe(1);
    expect(d.warScore(w)).not.toBe(0);
  });
});

describe("diplomacy: lore mechanics", () => {
  it("the Defias demand protection money; a payer's towns are spared the raids", () => {
    const e = game(true);
    const d = e.diplomacy;
    months(e, 8);
    const offer = e.state.diplomacy?.proposals.find((p) => p.from === defias && p.to === me);
    const payers = e.state.diplomacy?.pacts.filter((p) => p.kind === "protection") ?? [];
    expect(offer || payers.length).toBeTruthy();
    if (offer) {
      expect(act(e, me, { kind: "answer", proposal: offer.id, accept: true }).ok).toBe(true);
      expect(d.pact(me, defias, "protection", true)).toBeTruthy();
      expect(d.hostile(me, defias)).toBe(false);
      for (const c of e.wilds.raidTargets(defias)) expect(e.ownerOf(c)).not.toBe(me);
      expect(e.monthlyBalance(me).lines.some((l) => l.label.startsWith("Haracz"))).toBe(true);
    }
  });

  it("the Scourge does not talk", () => {
    const e = game();
    const d = e.diplomacy;
    e.scenario.factions.find((f) => f.id === hills)!.profile = "scourge";
    meet(e, me, hills);
    expect(act(e, me, { kind: "propose", target: hills, treaty: "embassy" }).ok).toBe(false);
    expect(d.casusBelli(me, hills)).toContain("plague");
    const w = d.startWar(me, hills, "plague", "totalWar");
    expect(d.evaluatePeace(me, w, []).accept).toBe(false);
  });
});

describe("diplomacy: saves and determinism", () => {
  it("the same orders give the same world; diplomacy survives a save", () => {
    const run = () => {
      const e = game(true);
      meet(e, me, hills); meet(e, me, coast);
      act(e, me, { kind: "propose", target: hills, treaty: "embassy" });
      act(e, me, { kind: "envoy", target: coast, task: "improve" });
      act(e, me, { kind: "action", target: coast, action: "gift", gold: 20 });
      months(e, 14);
      return e;
    };
    const a = run(), b = run();
    expect(stateHash(a.state)).toBe(stateHash(b.state));
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(a.state))), data());
    expect(loaded.state?.diplomacy?.pacts.length).toBe(a.state.diplomacy!.pacts.length);
    expect(a.diplomacy.opinionLines(coast, me).some((l) => l.label === "Starania dyplomaty")).toBe(true);
  });
});

describe("diplomacy: data", () => {
  it("every reference in diplomacy.json points at something that exists", () => {
    const def = load<DiplomacyDef>("content/diplomacy.json");
    for (const [id, p] of Object.entries(def.profiles)) {
      expect(def.blocs[p.bloc], `${id}.bloc`).toBeTruthy();
      for (const t of p.traits) expect(def.traits[t], `${id} trait ${t}`).toBeTruthy();
      for (const axis of Object.keys(p.ethos)) expect(def.ethos.some((x) => x.id === axis), `${id} ethos ${axis}`).toBe(true);
    }
    const tag = (x: string) => x === "*" || (x.startsWith("bloc:") ? !!def.blocs[x.slice(5)] : !!def.profiles[x]);
    for (const l of def.lore) expect(tag(l.a) && tag(l.b), `${l.a}–${l.b}`).toBe(true);
    for (const [id, t] of Object.entries(def.treaties)) for (const r of t.requires ?? []) expect(def.treaties[r as keyof typeof def.treaties], `${id} requires ${r}`).toBeTruthy();
    for (const [id, cb] of Object.entries(def.casusBelli)) for (const g of cb.goals) expect(def.warGoals[g], `${id} goal ${g}`).toBeTruthy();
    for (const [id, a] of Object.entries(def.actions)) if (a.modifier) expect(def.modifiers[a.modifier], `${id} modifier`).toBeTruthy();
    for (const s of ["continent-1", "kraina-18", "kraina-27", "test-start"]) for (const f of load<ScenarioDef>(`scenarios/${s}.json`).factions) if (f.profile) expect(def.profiles[f.profile], `${s} ${f.id}`).toBeTruthy();
  });
});
