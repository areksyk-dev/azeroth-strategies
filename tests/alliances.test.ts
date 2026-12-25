import { describe, expect, it } from "vitest";
import { Engine } from "../src/core/sim/engine";
import { checkAlliances } from "../src/core/data/alliances";
import { fromSave, toSave } from "../src/core/sim/save";
import type { DiplomacyAct } from "../src/core/sim/diplomacy";
import { fullData } from "./races.helpers";

const crown = "f_crown", iron = "f_ironforge", under = "f_undercity", silver = "f_silvermoon", coast = "f_coast";

function game(me = crown) {
  const data = fullData(me);
  for (const f of data.scenario.factions) f.ai = "none";
  const e = Engine.newGame(data);
  e.state.wilds!.camps = {};
  for (const f of e.state.factionOrder) Object.assign(e.state.factions[f].resources, { influence: 1000, gold: 1000 });
  return e;
}
const act = (e: Engine, faction: string, a: DiplomacyAct) => e.apply({ type: "diplomacy", faction, act: a });
function months(e: Engine, n: number) {
  for (let i = 0; i < n; i++) {
    if (++e.state.date.month > 12) { e.state.date.month = 1; e.state.date.year++; }
    e.diplomacy.monthly();
  }
}
/** Puts a resolution in force at once. */
const pass = (e: Engine, f: string, id: string, target?: string) =>
  e.diplomacy.senate.of(f)!.senate.passed.push({ id, ...(target ? { target } : {}), since: { ...e.state.date }, defiers: [] });

describe("alliance data", () => {
  it("is sound: at least six types, and every law gives something for something", () => {
    const e = game(), d = e.diplomacy;
    expect(checkAlliances(d.alliances, e.content.resources.map((r) => r.id), Object.keys(d.def.traits), Object.keys(d.def.blocs))).toEqual([]);
    expect(d.alliances.types.length).toBeGreaterThanOrEqual(6);
    expect(new Set(d.alliances.types.map((t) => t.chamber.name)).size).toBe(d.alliances.types.length);
  });
});

describe("alliances", () => {
  it("the Alliance and the Horde stand from the first day, each with a senate of its own", () => {
    const d = game().diplomacy;
    const a = d.fed.of(crown)!, h = d.fed.of(under)!;
    expect([a.type, h.type]).toEqual(["crowns", "blood_oath"]);
    expect(d.senate.sitting(a)).toEqual(expect.arrayContaining([crown, iron]));
    expect(d.senate.chamber(a).name).not.toBe(d.senate.chamber(h).name);
    expect(d.contact(crown, iron)).toBe(true);
    expect([a.leader, a.mandate]).toEqual([crown, d.alliances.rules.mandateMonths]);
    // The Alliance knows no laws of the Horde.
    expect(d.senate.canPropose(crown, "new_home1").ok).toBe(false);
  });

  it("levels open the gifts of the type to members, and cohesion earns them", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    const before = e.bonus(crown, "militaryCapacity");
    x.cohesion = 100; x.experience = d.alliances.rules.levels[2] - 1;
    months(e, 1);
    expect(x.level).toBe(3);
    expect(e.bonus(crown, "militaryCapacity")).toBe(before + 2);
    expect(d.senate.bonus(coast, "militaryCapacity")).toBe(0);
  });

  it("a type asks for fitting founders", () => {
    const e = game(), d = e.diplomacy;
    d.state.federations = [];
    d.signPact("alliance", crown, iron);
    expect(d.fed.canFound(crown, iron, "crowns").ok).toBe(true);
    expect(d.fed.canFound(crown, iron, "blood_oath").ok).toBe(false);
    expect(d.fed.canFound(crown, iron, "war_pact").ok).toBe(true);
    expect(d.fed.canFound(crown, iron, "wild_circle").ok).toBe(false);
    d.rel(iron, crown).mods = [{ id: "bigGift", value: 200 }];
    expect(act(e, crown, { kind: "federation", op: "found", partner: iron, type: "war_pact" }).ok).toBe(true);
    expect(d.fed.of(iron)!.type).toBe("war_pact");
  });

  it("the Warchief can be challenged to a duel, the High King by a vote; the winner keeps the seat", () => {
    const e = game(), d = e.diplomacy;
    const h = d.fed.of(silver)!;
    expect(d.fed.challengeOdds(h, silver).mode).toBe("duel");
    const x = d.fed.of(crown)!, rival = x.leader === crown ? iron : crown;
    expect(d.fed.challengeOdds(x, rival).mode).toBe("vote");
    const chance = d.fed.challengeOdds(h, silver).chance;
    expect(chance).toBeGreaterThanOrEqual(10);
    expect(chance).toBeLessThanOrEqual(85);
    let won = false;
    for (let i = 0; i < 60 && !won; i++) {
      delete h.challengeIn;
      e.state.factions[silver].resources.influence = 1000;
      if (h.leader === silver) break;
      expect(act(e, silver, { kind: "federation", op: "challenge" }).ok).toBe(true);
      won = h.leader === silver;
    }
    expect(won).toBe(true);
    months(e, 1);
    expect(h.leader).toBe(silver);
  });
});

describe("the senate", () => {
  it("debates a motion, counts the votes and puts the law in force for all who sit there", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    for (const m of x.members) if (m !== crown) d.rel(m, crown).mods = [{ id: "bigGift", value: 300 }];
    x.senate.recess = 0;
    expect(act(e, crown, { kind: "senate", op: "propose", resolution: "war1" }).ok).toBe(true);
    expect(act(e, crown, { kind: "senate", op: "propose", resolution: "lore1" }).ok).toBe(false);
    const upkeep = e.bonus(iron, "upkeep"), food = e.bonus(iron, "yield:food");
    months(e, 1);
    expect(x.senate.vote?.id).toBe("war1");
    months(e, d.alliances.rules.voteMonths + d.alliances.rules.promulgateMonths);
    expect(x.senate.log[0].result).toBe("passed");
    expect(e.bonus(iron, "upkeep")).toBeCloseTo(upkeep + 0.08);
    expect(e.bonus(iron, "yield:food")).toBeCloseTo(food - 0.05);
    expect(e.bonus(under, "upkeep") - e.bonus(silver, "upkeep")).toBe(0);
  });

  it("steps come in order, and the next one replaces the last", () => {
    const e = game(), d = e.diplomacy;
    expect(d.senate.canPropose(crown, "trade2").ok).toBe(false);
    pass(e, crown, "trade1");
    expect(d.senate.canPropose(crown, "trade1").ok).toBe(false);
    expect(d.senate.canPropose(crown, "trade2").ok).toBe(true);
    expect(d.senate.canPropose(crown, "trade1", undefined, true).reason).toMatch(/najwcześniej/);
  });

  it("persuasion moves a voter, once", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    x.senate.vote = { id: "war1", by: iron, cast: {}, sway: {}, monthsLeft: 3 };
    const other = x.members.find((m) => m !== crown)!;
    const score = () => d.senate.tally(x, x.senate.vote!).ballots.find((b) => b.voter === other)!.evaluation.score;
    const before = score();
    expect(act(e, crown, { kind: "senate", op: "lobby", voter: other, yes: false }).ok).toBe(true);
    expect(score()).toBe(before - d.alliances.rules.lobbyValue);
    expect(act(e, crown, { kind: "senate", op: "lobby", voter: other, yes: false }).ok).toBe(false);
    // The player's own vote is his: silence is abstention.
    expect(d.senate.tally(x, x.senate.vote!).ballots.find((b) => b.voter === crown)!.choice).toBe("abstain");
  });

  it("anyone may openly break a law: no gain, no price, but half a voice and worse opinions", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    pass(e, crown, "war2");
    const loyal = e.bonus(crown, "upkeep"), weight = d.senate.weight(x, crown), opinion = d.opinion(iron, crown);
    expect(act(e, crown, { kind: "senate", op: "defy", resolution: "war2" }).ok).toBe(true);
    expect(e.bonus(crown, "upkeep")).toBeCloseTo(loyal - 0.08);
    expect(d.senate.weight(x, crown)).toBeLessThan(weight);
    expect(d.opinion(iron, crown)).toBeLessThan(opinion);
    expect(d.fed.cohesionTarget(x).some((l) => l.label.startsWith("Łamane"))).toBe(true);
    expect(d.senate.targets(x, "defiant", iron)).toEqual([crown]);
    pass(e, crown, "censure", crown);
    expect(d.senate.weight(x, crown)).toBe(0);
    expect(act(e, crown, { kind: "senate", op: "comply", resolution: "war2" }).ok).toBe(true);
    expect(x.senate.passed.map((p) => p.id)).toEqual(["war2"]);
  });

  it("the Warchief may command or veto; the High King may not", () => {
    const e = game(under), d = e.diplomacy, h = d.fed.of(under)!;
    h.leader = under;
    const cohesion = h.cohesion;
    expect(act(e, under, { kind: "senate", op: "decree", resolution: "apothecary1" }).ok).toBe(true);
    expect(h.senate.passed.map((p) => p.id)).toEqual(["apothecary1"]);
    expect(h.cohesion).toBe(cohesion - d.alliances.rules.decreeCohesion);
    expect(act(e, under, { kind: "senate", op: "decree", resolution: "war1" }).ok).toBe(false);
    h.senate.pending = { id: "honor1", by: silver, monthsLeft: 1, yes: [silver] };
    expect(act(e, under, { kind: "senate", op: "veto" }).ok).toBe(true);
    expect(h.senate.pending).toBeUndefined();
    const x = d.fed.of(crown)!;
    expect(d.senate.canDecree(x.leader, "war1").ok).toBe(false);
  });

  it("laws reach diplomacy: sanctions, talks with the enemy, no attacks without a reason", () => {
    const e = game(), d = e.diplomacy;
    for (const c of e.owned(under)) e.state.factions[crown].surveyed.push(c);
    expect(d.casusBelli(crown, under)).toContain("bloodFeud");
    const opinion = d.opinion(under, crown);
    pass(e, crown, "detente", under);
    expect(d.casusBelli(crown, under)).not.toContain("bloodFeud");
    expect(d.opinion(under, crown)).toBe(opinion + 25);
    pass(e, crown, "mercy2");
    expect(d.canDeclareWar(crown, under, "none", "humiliation").reason).toMatch(/Uchwała senatu/);
    pass(e, crown, "sanctions", silver);
    expect(d.casusBelli(crown, silver)).toContain("councilSanctions");
  });

  it("a friendly realm sits as a delegate: it votes and keeps the laws, but gets no gifts of the type", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    for (const c of e.owned(coast)) e.state.factions[x.leader].surveyed.push(c);
    for (const c of e.owned(x.leader)) e.state.factions[coast].surveyed.push(c);
    d.rel(x.leader, coast).mods = [{ id: "bigGift", value: 200 }];
    expect(act(e, coast, { kind: "senate", op: "sit", federation: x.id }).ok).toBe(true);
    pass(e, crown, "war1");
    expect(d.senate.bonus(coast, "upkeep")).toBeCloseTo(0.08);
    expect(d.senate.bonus(coast, "recovery")).toBeCloseTo(0.05);
    expect(d.senate.canPropose(coast, "lore1").ok).toBe(false);
    expect(d.defenders(crown)).not.toContain(coast);
    expect(act(e, coast, { kind: "senate", op: "stand" }).ok).toBe(true);
    expect(d.senate.of(coast)).toBeUndefined();
  });

  it("help from the chest goes once to the one named", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    x.budget = 400; x.senate.recess = 5;
    x.senate.pending = { id: "aid", target: iron, by: iron, monthsLeft: 1, yes: [] };
    e.state.factions[iron].resources.gold = 0;
    months(e, 1);
    expect(e.state.factions[iron].resources.gold).toBeGreaterThan(150);
    expect(x.senate.passed).toEqual([]);
  });

  it("computer realms keep it busy for decades, and not everything passes", () => {
    const e = game(), d = e.diplomacy;
    const results = new Set<string>();
    for (let i = 0; i < 40; i++) { months(e, 6); for (const x of d.fed.all()) for (const l of x.senate.log) results.add(l.result); }
    expect(d.fed.all().every((x) => x.senate.passed.length > 0)).toBe(true);
    expect(results.has("passed")).toBe(true);
    for (const x of d.fed.all()) for (const p of x.senate.passed) expect(d.senate.def(p.id)).toBeDefined();
  });

  it("old saves get a type and a senate, and lose the Council of Azeroth", () => {
    const data = fullData(crown);
    const e = Engine.newGame(data);
    const save = JSON.parse(JSON.stringify(toSave(e.state)));
    for (const x of save.state.diplomacy.federations) for (const k of ["type", "level", "experience", "senate"]) delete x[k];
    save.state.diplomacy.council = { members: [crown], passed: [] };
    const back = new Engine(data, fromSave(save, data).state!);
    const x = back.diplomacy.fed.of(crown)!;
    expect(x.type).toBe("crowns");
    expect(x.level).toBe(2);
    expect(x.senate.passed).toEqual([]);
  });
});

describe("alliance laws", () => {
  const change = (e: Engine, law: string, option: string) => {
    const x = e.diplomacy.fed.of(crown)!;
    const r = act(e, crown, { kind: "federation", op: "vote", vote: "law", law, option });
    // Every member for, to test what the law does rather than how they vote.
    if (x.vote) { for (const m of x.members) x.vote.votes[m] = true; e.diplomacy.fed.tally(x, true); }
    return r;
  };

  it("a changed law costs influence, then rests for a while", () => {
    const e = game(), x = e.diplomacy.fed.of(crown)!;
    const influence = e.state.factions[crown].resources.influence!;
    const cohesion = () => e.diplomacy.fed.cohesionTarget(x).reduce((s, l) => s + l.value, 0);
    const before = cohesion(), dues = e.diplomacy.fed.budgetShare(x);
    expect(change(e, "dues", "high").ok).toBe(true);
    expect(e.state.factions[crown].resources.influence).toBe(influence - e.diplomacy.alliances.rules.lawCost.influence!);
    expect(e.diplomacy.fed.budgetShare(x)).toBeCloseTo(dues + 0.04);
    expect(cohesion()).toBeCloseTo(before - 5, 0);
    expect(change(e, "dues", "low").ok).toBe(false);
  });

  it("laws give their gifts and prices to members, and survive a save", () => {
    const e = game(), capacity = e.bonus(crown, "militaryCapacity");
    change(e, "levy", "common");
    expect(e.bonus(crown, "militaryCapacity")).toBe(capacity + 2);
    const copy = new Engine(fullData(crown), fromSave(JSON.parse(JSON.stringify(toSave(e.state))), fullData(crown)).state!);
    expect(copy.diplomacy.fed.law(copy.diplomacy.fed.of(crown)!, "levy").id).toBe("common");
  });

  it("equal voices make every member weigh the same", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    change(e, "weights", "equal");
    expect(new Set(x.members.map((m) => d.senate.weight(x, m))).size).toBe(1);
  });

  it("when the leader alone admits, members cannot invite", () => {
    const e = game(), d = e.diplomacy, x = d.fed.of(crown)!;
    change(e, "admission", "leader");
    expect(d.fed.canVote(x.members.find((m) => m !== x.leader)!, "invite", coast).ok).toBe(false);
  });
});
