import type { Id } from "../data/types";
import type { Succession, WarVote } from "../data/diplomacy";
import type { CommandResult } from "./engine";
import { addBag, canAfford, type GameDate } from "./state";
import type { DiplomacySystem, Evaluation, Line, WarState } from "./diplomacy";

/**
 * Federations (GDD 18.1): the Alliance and the Horde are blocs of autonomous states, and players
 * can found their own. A federation has a leader, members, a level of centralization (1–5, each
 * level adds a shared benefit), laws (succession, war vote), cohesion (a meter) and a common war
 * chest. Every member can leave (with notice, or at once at a price) and members can vote to
 * invite, expel, centralize or change a law.
 */

export type FedVoteKind = "invite" | "expel" | "centralize" | "succession" | "warVote";

export interface FederationVote {
  kind: FedVoteKind;
  by: Id;
  target?: Id;
  succession?: Succession;
  warVote?: WarVote;
  votes: Record<Id, boolean>;
  monthsLeft: number;
}

export interface Federation {
  id: number;
  name: string;
  bloc?: Id;
  leader: Id;
  members: Id[];
  centralization: number;
  succession: Succession;
  warVote: WarVote;
  cohesion: number;
  budget: number;
  founded: GameDate;
  /** Months to the next change of leader under rotation. */
  rotationIn?: number;
  /** Members leaving with notice: months left. */
  leaving?: Record<Id, number>;
  vote?: FederationVote;
}

export type FedAct =
  | { op: "found"; partner: Id; name?: string }
  | { op: "leave"; mode: "notice" | "now" }
  | { op: "vote"; vote: FedVoteKind; target?: Id; succession?: Succession; warVote?: WarVote }
  | { op: "cast"; yes: boolean };

const ROTATION_MONTHS = 120;

export class FederationSystem {
  constructor(private d: DiplomacySystem) {}

  private get e() {
    return this.d.engine;
  }

  all(): Federation[] {
    return this.e.state.diplomacy?.federations ?? [];
  }

  of(f: Id): Federation | undefined {
    return this.all().find((x) => x.members.includes(f));
  }

  together(a: Id, b: Id, level = 1) {
    const x = this.of(a);
    return !!x && x.members.includes(b) && x.centralization >= level;
  }

  /** Bloc federations that exist from the start (Alliance, Horde) when two of their members are in play. */
  initialize() {
    const s = this.d.state;
    s.federations ??= [];
    for (const [bloc, def] of Object.entries(this.d.def.blocs)) {
      if (!def.federation || s.federations.some((x) => x.bloc === bloc)) continue;
      const members = this.e.state.factionOrder.filter((f) => this.d.bloc(f) === bloc && !this.d.landless(f));
      if (members.length < 2) continue;
      const tagged = members.find((f) => this.d.profileId(f) === def.federation!.leaderTag);
      s.federations.push({
        id: this.e.state.nextId++, name: def.federation.name, bloc, leader: tagged ?? members[0], members,
        centralization: def.federation.centralization, succession: def.federation.succession, warVote: def.federation.warVote,
        cohesion: 60, budget: 0, founded: { ...this.e.state.date },
      });
    }
  }

  // ------------------------------------------------------------- meters

  cohesionTarget(x: Federation): Line[] {
    const lines: Line[] = [{ label: "Podstawa", value: 40 }, { label: `Centralizacja (${x.centralization})`, value: 8 * x.centralization }];
    let sum = 0, n = 0;
    for (const a of x.members) for (const b of x.members) if (a !== b) { sum += this.d.opinion(a, b); n++; }
    if (n) lines.push({ label: "Wzajemna opinia członków", value: Math.round(sum / n / 5) });
    const leaving = Object.keys(x.leaving ?? {}).length;
    if (leaving) lines.push({ label: "Członkowie odchodzą", value: -15 * leaving });
    const common = this.d.wars().filter((w) => x.members.filter((m) => this.d.sideOf(w, m)).length >= 2).length;
    if (common) lines.push({ label: "Wspólne wojny", value: 10 });
    return lines;
  }

  weight(f: Id) {
    return Math.max(1, Math.round(this.d.power(f) / 100));
  }

  // ------------------------------------------------------------- checks and evaluations

  evaluateJoin(f: Id, x: Federation | undefined, inviter: Id): Evaluation {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Podstawa", -10);
    push("Opinia o zapraszającym", this.d.opinion(f, inviter) / 4);
    push("Zaufanie", this.d.trust(f, inviter) / 3);
    if (x) {
      const others = x.members.filter((m) => m !== inviter);
      if (others.length) push("Opinia o członkach", others.reduce((s, m) => s + this.d.opinion(f, m), 0) / others.length / 5);
      if (x.bloc && this.d.bloc(f) === x.bloc) push(`Swój blok: ${this.d.def.blocs[x.bloc]?.name}`, 30);
      push("Centralizacja (utrata swobody)", -5 * x.centralization);
    }
    if (this.d.has(f, inviter, "alliance")) push("Już sojusznicy", 20);
    const threat = Math.max(0, ...this.d.contacts(f).map((o) => this.d.fear(f, o)));
    push("Szuka ochrony", threat / 4);
    if (this.d.traits(f).includes("isolationist")) push("Izolacja", -40);
    if (this.d.traits(f).includes("mercantile")) push("Kupcy nie lubią zobowiązań", -15);
    if (this.d.hasTrait(f, "noDiplomacy")) push("Nie rozmawia z żywymi", -1000);
    if (this.d.overlordOf(f)) push("Podlega seniorowi", -1000);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  /** How a member would vote. */
  evaluateVote(voter: Id, x: Federation, v: Omit<FederationVote, "votes" | "monthsLeft">): Evaluation {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Opinia o wnioskodawcy", this.d.opinion(voter, v.by) / 5);
    push(`Spójność federacji (${Math.round(x.cohesion)})`, (x.cohesion - 50) / 5);
    switch (v.kind) {
      case "invite":
        if (v.target) push("Opinia o kandydacie", this.d.opinion(voter, v.target) / 4);
        break;
      case "expel":
        push("Niechęć do wykluczania", -20);
        if (v.target) push("Opinia o wykluczanym", -this.d.opinion(voter, v.target) / 3);
        break;
      case "centralize":
        push("Utrata swobody", -10 - 5 * x.centralization);
        push("Siła razem", Math.max(0, ...this.d.contacts(voter).filter((o) => !x.members.includes(o)).map((o) => this.d.fear(voter, o))) / 3);
        break;
      default:
        push("Zmiana praw", -5);
    }
    if (voter === v.by) push("Własny wniosek", 1000);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  canFound(f: Id, partner: Id): CommandResult {
    if (this.of(f)) return { ok: false, reason: "Już należymy do federacji." };
    if (this.of(partner)) return { ok: false, reason: "Oni należą już do federacji." };
    if (!this.d.has(f, partner, "alliance")) return { ok: false, reason: "Federację zakłada się z sojusznikiem." };
    if (!canAfford(this.e.state.factions[f].resources, this.d.def.rules.federationFoundCost)) return { ok: false, reason: "Brak wpływów." };
    return { ok: true };
  }

  canVote(f: Id, kind: FedVoteKind, target?: Id): CommandResult {
    const x = this.of(f);
    if (!x) return { ok: false, reason: "Nie należymy do federacji." };
    if (x.vote) return { ok: false, reason: "Trwa już głosowanie." };
    if (kind === "invite") {
      if (!target || x.members.includes(target)) return { ok: false, reason: "Wskaż frakcję spoza federacji." };
      if (this.of(target)) return { ok: false, reason: "Należą już do innej federacji." };
      if (!this.d.contact(f, target)) return { ok: false, reason: "Nie znamy ich." };
    }
    if (kind === "expel" && (!target || !x.members.includes(target) || target === f)) return { ok: false, reason: "Wskaż członka federacji." };
    if (kind === "centralize") {
      if (x.centralization >= 5) return { ok: false, reason: "Najwyższy poziom centralizacji." };
      if (!canAfford(this.e.state.factions[f].resources, this.d.def.rules.federationCentralizeCost)) return { ok: false, reason: "Brak wpływów." };
    }
    return { ok: true };
  }

  // ------------------------------------------------------------- acts

  apply(f: Id, a: FedAct): CommandResult & { evaluation?: Evaluation } {
    switch (a.op) {
      case "found": return this.found(f, a.partner, a.name);
      case "leave": return this.leave(f, a.mode);
      case "vote": return this.startVote(f, a.vote, a.target, a.succession, a.warVote);
      case "cast": {
        const x = this.of(f);
        if (!x?.vote || x.vote.votes[f] !== undefined) return { ok: false, reason: "Nie ma głosowania, w którym możemy głosować." };
        x.vote.votes[f] = a.yes;
        this.e.state.diplomacy!.proposals = this.e.state.diplomacy!.proposals.filter((p) => !(p.kind === "fedVote" && p.to === f));
        this.tally(x);
        return { ok: true };
      }
    }
  }

  found(f: Id, partner: Id, name?: string): CommandResult & { evaluation?: Evaluation } {
    const r = this.canFound(f, partner);
    if (!r.ok) return r;
    if (this.d.isPlayer(partner)) {
      this.d.ask({ kind: "fedFound", from: f, to: partner, name });
      return { ok: true, reason: "Propozycja wysłana." };
    }
    const ev = this.evaluateJoin(partner, undefined, f);
    if (!ev.accept) return { ok: false, reason: `${this.d.name(partner)} nie chce federacji (${ev.score}).`, evaluation: ev };
    this.create(f, partner, name);
    return { ok: true, evaluation: ev, reason: "Federacja założona." };
  }

  create(f: Id, partner: Id, name?: string) {
    addBag(this.e.state.factions[f].resources, this.d.def.rules.federationFoundCost, -1);
    const s = this.d.state;
    s.federations ??= [];
    const x: Federation = {
      id: this.e.state.nextId++, name: name ?? `Liga ${this.d.factionDef(f)?.adjective ?? this.d.name(f)}`, leader: f, members: [f, partner],
      centralization: 1, succession: "strongest", warVote: "majority", cohesion: 55, budget: 0, founded: { ...this.e.state.date },
    };
    s.federations.push(x);
    for (const m of x.members) this.e.log(m, `Powstała federacja: ${x.name}.`);
  }

  leave(f: Id, mode: "notice" | "now"): CommandResult {
    const x = this.of(f);
    if (!x) return { ok: false, reason: "Nie należymy do federacji." };
    if (mode === "notice") {
      (x.leaving ??= {})[f] = 12;
      for (const m of x.members) if (m !== f) this.d.notify(m, `${this.d.name(f)} opuszcza federację`, `${x.name}: odejdą za 12 mies.`, []);
      return { ok: true };
    }
    this.remove(x, f);
    this.d.changeReputation(f, -10 * this.d.traitMul(f, "reputationLossMul"));
    for (const m of x.members) { this.d.addMod(m, f, "leftFederation"); this.d.rel(m, f).trust = Math.max(0, this.d.trust(m, f) - 25); }
    return { ok: true };
  }

  remove(x: Federation, f: Id, expelled = false) {
    x.members = x.members.filter((m) => m !== f);
    if (x.leaving) delete x.leaving[f];
    if (expelled) for (const m of x.members) this.d.addMod(f, m, "expelledUs");
    this.e.log(f, expelled ? `Wykluczono nas z federacji ${x.name}.` : `Opuściliśmy federację ${x.name}.`);
    if (x.members.length < 2) {
      const s = this.d.state;
      s.federations = (s.federations ?? []).filter((y) => y !== x);
      for (const m of x.members) this.e.log(m, `Federacja ${x.name} rozpada się.`);
      return;
    }
    if (x.leader === f) x.leader = this.strongest(x);
  }

  strongest(x: Federation) {
    return [...x.members].sort((a, b) => this.d.power(b) - this.d.power(a) || (a < b ? -1 : 1))[0];
  }

  startVote(f: Id, kind: FedVoteKind, target?: Id, succession?: Succession, warVote?: WarVote): CommandResult {
    const r = this.canVote(f, kind, target);
    if (!r.ok) return r;
    const x = this.of(f)!;
    if (kind === "centralize") addBag(this.e.state.factions[f].resources, this.d.def.rules.federationCentralizeCost, -1);
    const v: FederationVote = { kind, by: f, target, succession, warVote, votes: {}, monthsLeft: this.d.def.rules.federationVoteMonths };
    for (const m of x.members) {
      if (m === target && kind === "expel") continue;
      if (this.d.isPlayer(m) && m !== f) this.d.ask({ kind: "fedVote", from: f, to: m });
      else v.votes[m] = this.evaluateVote(m, x, v).accept;
    }
    x.vote = v;
    this.tally(x);
    return { ok: true };
  }

  /** Votes weighed by power; resolved when everyone has voted or the time runs out. */
  tally(x: Federation, force = false) {
    const v = x.vote;
    if (!v) return;
    const voters = x.members.filter((m) => !(m === v.target && v.kind === "expel"));
    if (!force && voters.some((m) => v.votes[m] === undefined)) return;
    let yes = 0, no = 0;
    for (const m of voters) { if (v.votes[m]) yes += this.weight(m); else no += this.weight(m); }
    const pass = x.warVote === "unanimous" && v.kind === "expel" ? no === 0 : yes > no;
    x.vote = undefined;
    const what: Record<FedVoteKind, string> = { invite: "zaproszenie", expel: "wykluczenie", centralize: "centralizacja", succession: "sukcesja", warVote: "zasady wojny" };
    for (const m of x.members) this.e.log(m, `${x.name}: ${what[v.kind]} ${pass ? "przyjęte" : "odrzucone"} (${yes}:${no}).`);
    for (const m of voters) if (v.votes[m] === false && v.target && v.kind === "invite") this.d.addMod(v.target, m, "votedAgainstUs");
    if (!pass) return;
    switch (v.kind) {
      case "invite": {
        const t = v.target!;
        if (this.d.isPlayer(t)) { this.d.ask({ kind: "fedFound", from: v.by, to: t, federation: x.id }); return; }
        if (this.evaluateJoin(t, x, v.by).accept) this.admit(x, t);
        else this.e.log(v.by, `${this.d.name(t)} nie przyjmuje zaproszenia do ${x.name}.`);
        return;
      }
      case "expel": this.remove(x, v.target!, true); return;
      case "centralize": x.centralization = Math.min(5, x.centralization + 1); return;
      case "succession": if (v.succession) x.succession = v.succession; return;
      case "warVote": if (v.warVote) x.warVote = v.warVote; return;
    }
  }

  admit(x: Federation, f: Id) {
    if (x.members.includes(f) || this.of(f)) return;
    x.members.push(f);
    for (const m of x.members) this.e.log(m, `${this.d.name(f)} wstępuje do federacji ${x.name}.`);
  }

  /** A member went to war: the federation follows by its war law. Returns members who join. */
  warCall(w: WarState, caller: Id, defensive: boolean): Id[] {
    const x = this.of(caller);
    if (!x) return [];
    const others = x.members.filter((m) => m !== caller && !this.d.sideOf(w, m) && !this.d.enemiesIn(w, caller).includes(m));
    if (defensive || x.centralization >= 5) return others;
    if (x.warVote === "leader") {
      if (x.leader === caller) return others;
      return this.d.evaluateCallToArms(caller, x.leader, w).accept ? others : [];
    }
    let yes = this.weight(caller), no = 0;
    for (const m of others) { if (this.d.evaluateCallToArms(caller, m, w).accept) yes += this.weight(m); else no += this.weight(m); }
    if (x.warVote === "unanimous") return no === 0 ? others : [];
    return yes > no ? others : [];
  }

  // ------------------------------------------------------------- the month

  budgetShare(x: Federation) {
    return this.d.def.rules.federationBudgetShare[x.centralization] ?? 0;
  }

  incomeLines(f: Id) {
    const x = this.of(f);
    if (!x) return [];
    const lines: { label: string; bag: Record<Id, number> }[] = [];
    const due = Math.round(Math.max(0, this.e.state.factions[f]?.income.gold ?? 0) * this.budgetShare(x) * 10) / 10;
    if (due) lines.push({ label: `Składka: ${x.name}`, bag: { gold: -due } });
    const atWar = x.members.filter((m) => this.d.wars().some((w) => this.d.sideOf(w, m)));
    if (atWar.includes(f) && x.budget > 0) lines.push({ label: `Fundusz wojenny: ${x.name}`, bag: { gold: Math.round(x.budget / atWar.length / 6 * 10) / 10 } });
    if (x.centralization >= 4) {
      const research: Record<Id, number> = {};
      for (const m of x.members) if (m !== f) for (const [k, v] of Object.entries(this.e.state.factions[m]?.income ?? {})) if (k.startsWith("research") && v > 0) research[k] = (research[k] ?? 0) + v * 0.05;
      if (Object.keys(research).length) lines.push({ label: `Wspólna nauka: ${x.name}`, bag: research });
    }
    return lines;
  }

  monthly() {
    const s = this.e.state.diplomacy;
    if (!s?.federations) return;
    for (const x of [...s.federations]) {
      x.members = x.members.filter((m) => this.d.alive(m));
      if (x.members.length < 2) { s.federations = s.federations.filter((y) => y !== x); continue; }
      // Contributions in, war chest out.
      for (const m of x.members) x.budget += Math.max(0, this.e.state.factions[m]?.income.gold ?? 0) * this.budgetShare(x);
      const atWar = x.members.filter((m) => this.d.wars().some((w) => this.d.sideOf(w, m)));
      if (atWar.length && x.budget > 0) x.budget -= x.budget / 6;
      x.budget = Math.round(x.budget * 10) / 10;
      // Cohesion moves towards its target.
      const target = Math.max(0, Math.min(100, this.cohesionTarget(x).reduce((a, l) => a + l.value, 0)));
      x.cohesion = Math.round((x.cohesion + Math.sign(target - x.cohesion) * Math.min(2, Math.abs(target - x.cohesion))) * 10) / 10;
      // Leaving with notice.
      for (const [m, left] of Object.entries(x.leaving ?? {})) {
        if (left <= 1) this.remove(x, m);
        else x.leaving![m] = left - 1;
      }
      if (!s.federations.includes(x)) continue;
      // Leadership.
      if (!x.members.includes(x.leader) || x.succession === "strongest") x.leader = this.strongest(x);
      else if (x.succession === "rotation") {
        x.rotationIn = (x.rotationIn ?? ROTATION_MONTHS) - 1;
        if (x.rotationIn <= 0) {
          x.leader = x.members[(x.members.indexOf(x.leader) + 1) % x.members.length];
          x.rotationIn = ROTATION_MONTHS;
          for (const m of x.members) this.e.log(m, `${x.name}: przywództwo przechodzi na ${this.d.name(x.leader)}.`);
        }
      }
      // Shared maps from level 3.
      if (x.centralization >= 3) {
        const all = new Set<Id>();
        for (const m of x.members) for (const c of this.e.state.factions[m]?.surveyed ?? []) all.add(c);
        for (const m of x.members) { const f = this.e.state.factions[m]; if (f) for (const c of all) if (!f.surveyed.includes(c)) f.surveyed.push(c); }
      }
      if (x.vote && --x.vote.monthsLeft <= 0) this.tally(x, true);
    }
  }
}
