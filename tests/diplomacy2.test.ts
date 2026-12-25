import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { stateHash } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ResearchDef } from "../src/core/data/research";
import type { WildsDef } from "../src/core/data/wilds";
import type { DiplomacyDef, TreatyKind } from "../src/core/data/diplomacy";
import type { DiplomacyAct } from "../src/core/sim/diplomacy";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.diplomacy = load<DiplomacyDef>("content/diplomacy.json");
  return { world: ensureCities(migrateWorld(load<unknown>("worlds/continent-1.json"))), content, scenario: load<ScenarioDef>("scenarios/continent-1.json") };
};
const me = "f_crown", hills = "f_hills", coast = "f_coast", defias = "f_bandits";

function game(raids = false, profiles?: Record<string, string>) {
  const d = data();
  for (const f of d.scenario.factions) { f.ai = "none"; if (profiles?.[f.id]) f.profile = profiles[f.id]; }
  const e = Engine.newGame(d);
  if (!raids) e.state.wilds!.camps = {};
  for (const f of e.state.factionOrder) e.state.factions[f].resources.influence = 1000;
  return e;
}
function meetAll(e: Engine) {
  const ids = e.state.factionOrder.filter((f) => e.owned(f).length);
  for (const a of ids) for (const b of ids) if (a !== b) for (const c of e.owned(b)) e.state.factions[a].surveyed.push(c);
}
const act = (e: Engine, faction: string, a: DiplomacyAct) => e.apply({ type: "diplomacy", faction, act: a });
const months = (e: Engine, n: number) => e.run(n * e.content.rules.calendar.daysPerMonth);
const sign = (e: Engine, kind: TreatyKind, a: string, b: string) => e.diplomacy.signPact(kind, a, b);

describe("subjects", () => {
  it("a beaten foe becomes a vassal by the peace; it pays tribute, follows into war and has no foreign policy of its own", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    const w = d.startWar(me, hills, "subjugation", "subjugation");
    w.exhaustion[hills] = 100;
    w.battleScore = 60;
    const r = act(e, me, { kind: "peace", war: w.id, terms: [{ kind: "vassalize", by: "receiver" }] });
    expect(r.reason ?? "").toMatch(/przyjmuje/);
    expect(d.overlordOf(hills)).toBe(me);
    months(e, 1);
    e.state.factions[hills].income.gold = 20;
    expect(e.monthlyBalance(hills).lines.some((l) => l.label.startsWith("Danina lenna"))).toBe(true);
    expect(act(e, hills, { kind: "propose", target: coast, treaty: "embassy" }).reason).toMatch(/senior/);
    e.state.diplomacy!.truces = [];
    d.startWar(me, coast);
    d.pullSubjects(d.warBetween(me, coast)!);
    expect(d.warBetween(me, coast)!.attackers).toContain(hills);
    expect(d.loyalty(hills)).toBeGreaterThanOrEqual(0);
  });

  it("a vassal cannot give notice, but can rise; an overlord can set it free", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    sign(e, "vassal", me, hills);
    const p = d.subjectPact(hills)!;
    expect(act(e, hills, { kind: "break", pact: p.id, mode: "notice" }).ok).toBe(false);
    expect(act(e, hills, { kind: "break", pact: p.id, mode: "now" }).ok).toBe(true);
    const w = d.warBetween(hills, me)!;
    expect(w.cb).toBe("independence");
    // Independence won at the table.
    w.exhaustion[me] = 100; w.battleScore = 80;
    // The crown is the player: the offer waits in its inbox.
    expect(act(e, hills, { kind: "peace", war: w.id, terms: [{ kind: "independence", by: "receiver" }] }).ok).toBe(true);
    const offer = e.state.diplomacy!.proposals.find((p) => p.kind === "peace" && p.to === me)!;
    expect(act(e, me, { kind: "answer", proposal: offer.id, accept: true }).ok).toBe(true);
    expect(d.overlordOf(hills)).toBeUndefined();
    sign(e, "protectorate", me, coast);
    expect(act(e, me, { kind: "break", pact: d.subjectPact(coast)!.id, mode: "now" }).ok).toBe(true);
    expect(d.overlordOf(coast)).toBeUndefined();
    expect(d.opinionLines(coast, me).some((l) => l.label === "Dali nam wolność")).toBe(true);
  });

  it("a loyal vassal of long standing can be folded into the realm", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    sign(e, "vassal", me, hills);
    const p = d.subjectPact(hills)!;
    p.since = { year: e.state.date.year - 20, month: 1, day: 1 };
    d.rel(hills, me).mods = [{ id: "bigGift", value: 200 }];
    const towns = e.owned(hills);
    expect(act(e, me, { kind: "integrate", subject: hills }).ok).toBe(true);
    months(e, d.def.rules.integrateMonths + 1);
    for (const c of towns) expect(e.ownerOf(c)).toBe(me);
    expect(d.alive(hills)).toBe(false);
  });

  it("a weak faction may ask to be taken under protection (inverse proposal)", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    const ev = d.evaluateTreaty(hills, me, "protectorate", 0, true);
    expect(ev.lines.some((l) => l.label === "Nowy podopieczny")).toBe(true);
  });
});

describe("federations", () => {
  it("the Alliance exists from the start when two of its kingdoms are in play", () => {
    const e = game(false, { f_hills: "ironforge" });
    months(e, 1);
    const x = e.diplomacy.fed.of(me)!;
    expect(x.name).toBe("Przymierze");
    expect(x.members).toContain(hills);
    expect(x.leader).toBe(me);
  });

  it("allies found a league; members defend each other, vote, and may always leave", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    sign(e, "nonAggression", me, hills); sign(e, "defensivePact", me, hills); sign(e, "alliance", me, hills);
    e.state.diplomacy!.federations = []; // the crown and Ironforge start in the Alliance
    d.rel(hills, me).mods = [{ id: "bigGift", value: 120 }];
    expect(act(e, me, { kind: "federation", op: "found", partner: hills }).ok).toBe(true);
    const x = d.fed.of(me)!;
    expect(x.members).toEqual([me, hills]);
    // Defence: an attack on the clan brings the crown in.
    d.startWar(coast, hills);
    const w = d.warBetween(coast, hills)!;
    expect(d.defenders(hills)).toContain(me);
    expect(w.defenders.length).toBe(1); // startWar is bare; declareWar pulls the federation
    e.state.diplomacy!.wars = [];
    expect(act(e, coast, { kind: "declareWar", target: hills, cb: "none", goal: "humiliation" }).ok).toBe(true);
    expect(d.warBetween(coast, hills)!.defenders).toContain(me);
    // Members cannot fight each other.
    expect(d.canDeclareWar(me, hills, "none", "humiliation").ok).toBe(false);
    // Centralization vote.
    expect(act(e, me, { kind: "federation", op: "vote", vote: "centralize" }).ok).toBe(true);
    // Leaving with notice.
    expect(act(e, hills, { kind: "federation", op: "leave", mode: "notice" }).ok).toBe(true);
    months(e, 13);
    expect(d.fed.of(me)).toBeUndefined();
  });
});

describe("espionage, mercenaries, mediation", () => {
  it("a diplomat builds a spy network; an operation resolves with success or failure, deterministically", () => {
    const run = () => {
      const e = game();
      meetAll(e);
      act(e, me, { kind: "envoy", target: hills, task: "spy" });
      months(e, 12);
      expect(e.diplomacy.spy.network(me, hills)).toBeGreaterThanOrEqual(30);
      e.state.factions[me].resources.gold = 500;
      expect(act(e, me, { kind: "operation", target: hills, op: "sabotage" }).ok).toBe(true);
      months(e, 4);
      expect(e.diplomacy.spy.running(me).length).toBe(0);
      return stateHash(e.state);
    };
    expect(run()).toBe(run());
  });

  it("a neutral court with embassies on both sides can broker a peace", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    sign(e, "embassy", me, hills); sign(e, "embassy", me, coast);
    const w = d.startWar(hills, coast);
    w.exhaustion[hills] = 60; w.exhaustion[coast] = 60;
    const r = act(e, me, { kind: "mediate", war: w.id });
    if (r.ok) {
      expect(d.atWar(hills, coast)).toBe(false);
      expect(d.opinionLines(hills, me).some((l) => l.label === "Wynegocjowali nam pokój")).toBe(true);
    } else expect(r.reason).toMatch(/nie chcą/);
  });

  it("bands can be paid to strike a rival", () => {
    const e = game(true);
    meetAll(e);
    for (const c of Object.values(e.state.wilds!.camps)) e.state.factions[me].surveyed.push(c.city);
    const victims = [...new Set(e.wilds.raidTargets(defias).map((c) => e.ownerOf(c)))].filter((f) => f && f !== me) as string[];
    if (!victims.length) return;
    e.state.factions[me].resources.gold = 500;
    expect(act(e, me, { kind: "hireRaiders", band: defias, against: victims[0] }).ok).toBe(true);
    expect(e.state.diplomacy!.hired![defias]).toBe(victims[0]);
  });
});

describe("Council of Azeroth", () => {
  it("is called by a court with embassies, votes by weight, and its resolutions bind members", () => {
    const e = game();
    meetAll(e);
    const d = e.diplomacy;
    sign(e, "embassy", me, hills); sign(e, "embassy", me, coast);
    for (const f of [hills, coast]) d.rel(f, me).mods = [{ id: "bigGift", value: 100 }];
    expect(act(e, me, { kind: "council", op: "found" }).ok).toBe(true);
    const c = d.council.state!;
    expect(c.members.length).toBeGreaterThanOrEqual(3);
    expect(act(e, me, { kind: "council", op: "propose", resolution: "commonDefense" }).ok).toBe(true);
    expect(d.council.inForce("commonDefense")).toBe(true);
    expect(d.hasAccess(hills, coast)).toBe(true);
    // Leaving is always possible.
    expect(act(e, coast, { kind: "council", op: "leave" }).ok).toBe(true);
    expect(d.council.member(coast)).toBe(false);
  });
});
