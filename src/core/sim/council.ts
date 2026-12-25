import type { Id } from "../data/types";
import type { CommandResult } from "./engine";
import { addBag, canAfford, type GameDate } from "./state";
import type { DiplomacySystem, Evaluation, Line } from "./diplomacy";

/**
 * The Council of Azeroth (GDD 18.2), the Galactic Community of this world. It does not exist at
 * the start: a faction with embassies at enough courts can call it, and those who accept are its
 * first members (anyone known to a member may join later; anyone may leave). One resolution is
 * voted at a time; votes are weighed by economy, power and reputation. Passed resolutions bind
 * the members (opinion, embargo, trade, occupation rules...) until repealed.
 */

export interface CouncilVote {
  resolution: Id;
  target?: Id;
  repeal?: boolean;
  by: Id;
  votes: Record<Id, boolean>;
  monthsLeft: number;
}

export interface CouncilState {
  founded: GameDate;
  founder: Id;
  members: Id[];
  passed: { id: Id; target?: Id; since: GameDate }[];
  vote?: CouncilVote;
}

export type CouncilAct =
  | { op: "found" }
  | { op: "join" }
  | { op: "leave" }
  | { op: "propose"; resolution: Id; target?: Id; repeal?: boolean }
  | { op: "cast"; yes: boolean };

const PROPOSE_COST = { influence: 30 };

export class CouncilSystem {
  constructor(private d: DiplomacySystem) {}

  private get e() {
    return this.d.engine;
  }

  get state(): CouncilState | undefined {
    return this.e.state.diplomacy?.council;
  }

  member(f: Id) {
    return !!this.state?.members.includes(f);
  }

  /** A resolution in force (for a target, when it has one). */
  inForce(id: Id, target?: Id) {
    return !!this.state?.passed.some((p) => p.id === id && (target === undefined || p.target === target));
  }

  weightLines(f: Id): Line[] {
    const fs = this.e.state.factions[f];
    const pop = this.e.owned(f).reduce((s, c) => s + (this.e.state.cities[c]?.pop ?? 0), 0);
    return [
      { label: "Gospodarka (złoto/mies.)", value: Math.max(0, Math.round(fs?.income.gold ?? 0)) },
      { label: "Siła", value: Math.round(this.d.power(f) / 50) },
      { label: "Ludność", value: Math.round(pop / 20) },
      { label: "Reputacja", value: Math.round(this.d.reputation(f) / 5) },
    ];
  }

  weight(f: Id) {
    return Math.max(1, this.weightLines(f).reduce((s, l) => s + l.value, 0));
  }

  private preference(voter: Id, prefer: Record<string, number>) {
    let v = 0;
    for (const [k, w] of Object.entries(prefer)) {
      if (k === "*") v += w;
      else if (k.startsWith("trait:") && this.d.traits(voter).includes(k.slice(6))) v += w;
      else if (k.startsWith("bloc:") && this.d.bloc(voter) === k.slice(5)) v += w;
    }
    return v;
  }

  evaluateVote(voter: Id, v: Omit<CouncilVote, "votes" | "monthsLeft">): Evaluation {
    const def = this.d.def.resolutions[v.resolution];
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Opinia o wnioskodawcy", this.d.opinion(voter, v.by) / 5);
    const pref = this.preference(voter, def.prefer);
    if (pref) push(`Przekonania (${this.d.traitNames(voter) || "ogólne"})`, pref);
    if (v.target) {
      if (v.target === voter) push("To o nas", def.effect === "recognize" ? 100 : -1000);
      else if (def.effect === "sanctions") push(`Opinia o ${this.d.name(v.target)}`, -this.d.opinion(voter, v.target) / 3);
      else if (def.effect === "recognize") push(`Opinia o ${this.d.name(v.target)}`, this.d.opinion(voter, v.target) / 3);
    }
    if (def.effect === "opinion" && def.target?.startsWith("trait:") && this.d.traits(voter).includes(def.target.slice(6))) push("Uderza w nas", -100);
    if (v.repeal) lines.forEach((l) => (l.value = -l.value));
    if (voter === v.by) push("Własny wniosek", 1000);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  evaluateJoin(f: Id, founder: Id): Evaluation {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Głos w sprawach świata", 15);
    if (this.d.enclave(f)) push("Neutralna enklawa", -1000);
    push("Opinia o zwołującym", this.d.opinion(f, founder) / 4);
    if (this.d.traits(f).includes("isolationist")) push("Izolacja", -40);
    if (this.d.hasTrait(f, "outlaw")) push("Wyjęci spod prawa", -1000);
    if (this.d.hasTrait(f, "noDiplomacy")) push("Plaga nie zasiada z żywymi", -1000);
    if (this.d.traits(f).includes("mediator")) push("Mediator", 25);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  canFound(f: Id): CommandResult {
    if (this.state) return { ok: false, reason: "Rada Azeroth już obraduje." };
    const courts = this.d.others(f).filter((o) => this.d.has(f, o, "embassy")).length;
    const need = this.d.def.rules.councilMinMembers - 1;
    if (courts < need) return { ok: false, reason: `Potrzeba ambasad na ${need} dworach (mamy ${courts}).` };
    if (!canAfford(this.e.state.factions[f].resources, this.d.def.rules.councilFoundCost)) return { ok: false, reason: "Brak wpływów." };
    return { ok: true };
  }

  canPropose(f: Id, resolution: Id, target?: Id, repeal?: boolean): CommandResult {
    const c = this.state;
    if (!c || !c.members.includes(f)) return { ok: false, reason: "Nie zasiadamy w Radzie." };
    if (c.vote) return { ok: false, reason: "Trwa głosowanie." };
    const def = this.d.def.resolutions[resolution];
    if (!def) return { ok: false, reason: "Nieznana uchwała." };
    if (target && this.d.enclave(target)) return { ok: false, reason: "Rada nie rozstrzyga o neutralnych enklawach." };
    if (def.needsTarget && (!target || !this.e.state.factions[target])) return { ok: false, reason: "Wskaż frakcję." };
    const exists = this.inForce(resolution, def.needsTarget ? target : undefined);
    if (repeal && !exists) return { ok: false, reason: "Ta uchwała nie obowiązuje." };
    if (!repeal && exists) return { ok: false, reason: "Ta uchwała już obowiązuje." };
    if (!canAfford(this.e.state.factions[f].resources, PROPOSE_COST)) return { ok: false, reason: "Brak wpływów (30)." };
    return { ok: true };
  }

  apply(f: Id, a: CouncilAct): CommandResult {
    switch (a.op) {
      case "found": return this.found(f);
      case "join": {
        const c = this.state;
        if (!c) return { ok: false, reason: "Rada nie istnieje." };
        if (c.members.includes(f)) return { ok: false, reason: "Już zasiadamy w Radzie." };
        if (!c.members.some((m) => this.d.contact(f, m))) return { ok: false, reason: "Nie znamy nikogo w Radzie." };
        if (this.d.hasTrait(f, "outlaw") || this.d.hasTrait(f, "noDiplomacy")) return { ok: false, reason: "Rada nas nie przyjmie." };
        c.members.push(f);
        for (const m of c.members) this.e.log(m, `${this.d.name(f)} zasiada w Radzie Azeroth.`);
        return { ok: true };
      }
      case "leave": {
        const c = this.state;
        if (!c?.members.includes(f)) return { ok: false, reason: "Nie zasiadamy w Radzie." };
        c.members = c.members.filter((m) => m !== f);
        this.d.changeReputation(f, -2);
        for (const m of c.members) this.e.log(m, `${this.d.name(f)} opuszcza Radę Azeroth.`);
        if (c.vote) delete c.vote.votes[f];
        return { ok: true };
      }
      case "propose": return this.propose(f, a.resolution, a.target, a.repeal);
      case "cast": {
        const c = this.state;
        if (!c?.vote || !c.members.includes(f) || c.vote.votes[f] !== undefined) return { ok: false, reason: "Nie ma głosowania, w którym możemy głosować." };
        c.vote.votes[f] = a.yes;
        this.e.state.diplomacy!.proposals = this.e.state.diplomacy!.proposals.filter((p) => !(p.kind === "councilVote" && p.to === f));
        this.tally();
        return { ok: true };
      }
    }
  }

  found(f: Id): CommandResult {
    const r = this.canFound(f);
    if (!r.ok) return r;
    const invited = this.d.others(f).filter((o) => this.d.has(f, o, "embassy"));
    const joining = invited.filter((o) => !this.d.isPlayer(o) && this.evaluateJoin(o, f).accept);
    const players = invited.filter((o) => this.d.isPlayer(o));
    if (1 + joining.length + players.length < this.d.def.rules.councilMinMembers) return { ok: false, reason: "Za mało chętnych dworów, by zwołać Radę." };
    addBag(this.e.state.factions[f].resources, this.d.def.rules.councilFoundCost, -1);
    this.d.state.council = { founded: { ...this.e.state.date }, founder: f, members: [f, ...joining], passed: [] };
    for (const p of players) this.d.ask({ kind: "councilJoin", from: f, to: p });
    for (const m of this.d.state.council.members) this.e.log(m, `Zwołano Radę Azeroth. Zasiadają: ${this.d.state.council.members.map((x) => this.d.name(x)).join(", ")}.`);
    this.d.changeReputation(f, 3);
    return { ok: true, reason: "Rada Azeroth zwołana." };
  }

  propose(f: Id, resolution: Id, target?: Id, repeal?: boolean): CommandResult {
    const r = this.canPropose(f, resolution, target, repeal);
    if (!r.ok) return r;
    const c = this.state!;
    addBag(this.e.state.factions[f].resources, PROPOSE_COST, -1);
    const v: CouncilVote = { resolution, target, repeal, by: f, votes: {}, monthsLeft: this.d.def.rules.councilVoteMonths };
    for (const m of c.members) {
      if (this.d.isPlayer(m) && m !== f) this.d.ask({ kind: "councilVote", from: f, to: m });
      else v.votes[m] = this.evaluateVote(m, v).accept;
    }
    c.vote = v;
    this.tally();
    return { ok: true };
  }

  tally(force = false) {
    const c = this.state;
    const v = c?.vote;
    if (!c || !v) return;
    if (!force && c.members.some((m) => v.votes[m] === undefined)) return;
    let yes = 0, no = 0;
    for (const m of c.members) { if (v.votes[m]) yes += this.weight(m); else no += this.weight(m); }
    c.vote = undefined;
    const def = this.d.def.resolutions[v.resolution];
    const pass = yes > no;
    const title = `${v.repeal ? "Uchylenie: " : ""}${def.name}${v.target ? ` (${this.d.name(v.target)})` : ""}`;
    for (const m of c.members) this.e.log(m, `Rada Azeroth: ${title} ${pass ? "przyjęta" : "odrzucona"} (${yes}:${no}).`);
    if (v.target) for (const m of c.members) if (v.votes[m] !== (def.effect === "recognize")) this.d.addMod(v.target, m, "votedAgainstUs");
    if (!pass) return;
    if (v.repeal) {
      c.passed = c.passed.filter((p) => !(p.id === v.resolution && p.target === v.target));
      if (def.effect === "sanctions" && v.target) for (const m of c.members) { const r = this.d.peek(m, v.target); if (r) r.embargo = false; }
      return;
    }
    c.passed.push({ id: v.resolution, ...(v.target ? { target: v.target } : {}), since: { ...this.e.state.date } });
    if (def.effect === "sanctions" && v.target) {
      for (const m of c.members) {
        if (m === v.target) continue;
        this.d.rel(m, v.target).embargo = true;
        for (const p of this.d.pactsBetween(m, v.target)) if (p.kind === "tradeAgreement") this.d.dropPact(p);
      }
      this.d.notify(v.target, "Sankcje Rady Azeroth", "Członkowie Rady nakładają na nas embargo.", []);
    }
    if (def.effect === "recognize" && v.target) this.d.changeReputation(v.target, 10);
  }

  // ------------------------------------------------------------- effects, read by diplomacy

  /** Extra opinion A has of B because of the Council's resolutions. */
  opinionLines(a: Id, b: Id): Line[] {
    const c = this.state;
    if (!c || !c.members.includes(a)) return [];
    const out: Line[] = [];
    for (const p of c.passed) {
      const def = this.d.def.resolutions[p.id];
      if (!def) continue;
      if (def.effect === "opinion" && def.target?.startsWith("trait:") && this.d.traits(b).includes(def.target.slice(6))) out.push({ label: `Rada: ${def.name}`, value: def.value });
      if (def.effect === "commonDefense" && c.members.includes(b)) out.push({ label: `Rada: ${def.name}`, value: def.value });
      if (def.effect === "sanctions" && p.target === b) out.push({ label: "Sankcje Rady", value: def.value });
      if (def.effect === "recognize" && p.target === b) out.push({ label: "Uznani przez Radę", value: def.value });
    }
    return out;
  }

  commonDefense(a: Id, b: Id) {
    return this.member(a) && this.member(b) && this.inForce("commonDefense");
  }

  tradeBonus(f: Id) {
    return this.member(f) ? (this.state!.passed.filter((p) => this.d.def.resolutions[p.id]?.effect === "trade").reduce((s, p) => s + this.d.def.resolutions[p.id].value, 0)) : 0;
  }

  civiliansFactor(f: Id) {
    return this.member(f) && this.state!.passed.some((p) => this.d.def.resolutions[p.id]?.effect === "civilians") ? 2 : 1;
  }

  sanctioned(member: Id, target: Id) {
    return this.member(member) && this.inForce("sanctions", target);
  }

  incomeLines(f: Id) {
    if (!this.member(f) || !this.state!.passed.some((p) => this.d.def.resolutions[p.id]?.effect === "magic")) return [];
    const mana = Math.max(0, this.e.state.factions[f]?.income.mana ?? 0);
    return [{ label: "Rada: ograniczenie magii", bag: { mana: -Math.round(mana * 0.2 * 10) / 10, unity: 1 } }];
  }

  monthly() {
    const c = this.state;
    if (!c) return;
    c.members = c.members.filter((m) => this.d.alive(m));
    if (c.vote && --c.vote.monthsLeft <= 0) this.tally(true);
  }
}
