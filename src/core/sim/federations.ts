import type { Id } from "../data/types";
import type { Succession, WarVote } from "../data/diplomacy";
import { nextRandom, type CommandResult } from "./engine";
import { addBag, canAfford, type GameDate } from "./state";
import type { AllianceNeed, AllianceTypeDef } from "../data/alliances";
import type { DiplomacySystem, Evaluation, Line, WarState } from "./diplomacy";
import { emptySenate, type SenateState } from "./senate";

/**
 * Alliances (GDD 18.1, docs/systems/ALLIANCES.md): the Alliance and the Horde are leagues of
 * autonomous states, and any realm can found its own. An alliance has a type (what it is for),
 * a level that grows with cohesion and opens the gifts of its type, a leader, members, a degree
 * of centralization (1–5: shared passage, maps, learning, wars), laws of succession and war, a
 * common chest, and a senate (senate.ts) that passes resolutions binding all who sit in it.
 * Every member can leave (with notice, or at once at a price), and the leader can be challenged.
 */

export type FedVoteKind = "invite" | "expel" | "centralize" | "succession" | "warVote" | "reform" | "law";

export interface FederationVote {
  kind: FedVoteKind;
  by: Id;
  target?: Id;
  succession?: Succession;
  warVote?: WarVote;
  type?: Id;
  votes: Record<Id, boolean>;
  monthsLeft: number;
  law?: Id;
  option?: Id;
}

export interface Federation {
  id: number;
  name: string;
  bloc?: Id;
  /** What the alliance is for (content alliances.json). */
  type: Id;
  /** 1–5: opens the gifts of its type. */
  level: number;
  experience: number;
  senate: SenateState;
  leader: Id;
  members: Id[];
  centralization: number;
  succession: Succession;
  warVote: WarVote;
  /** Laws changed from their first option. */
  laws?: Record<Id, Id>;
  /** Months before a changed law may be moved again. */
  lawWait?: Record<Id, number>;
  cohesion: number;
  budget: number;
  founded: GameDate;
  /** Months to the next change of leader under rotation. */
  rotationIn?: number;
  /** Members leaving with notice: months left. */
  leaving?: Record<Id, number>;
  vote?: FederationVote;
  /** The leader keeps the seat this long, whoever is stronger: by the founding oath or a won challenge. */
  mandate?: number;
  /** Months until the leader may be challenged again. */
  challengeIn?: number;
}

export type FedAct =
  | { op: "found"; partner: Id; name?: string; type?: Id }
  | { op: "leave"; mode: "notice" | "now" }
  | { op: "vote"; vote: FedVoteKind; target?: Id; succession?: Succession; warVote?: WarVote; type?: Id; law?: Id; option?: Id }
  | { op: "challenge" }
  | { op: "cast"; yes: boolean };

const ROTATION_MONTHS = 120;

export class FederationSystem {
  constructor(private d: DiplomacySystem) {}

  private get e() {
    return this.d.engine;
  }

  all(): Federation[] {
    const list = this.e.state.diplomacy?.federations ?? [];
    for (const x of list) if (!x.senate) this.upgrade(x);
    return list;
  }

  /** Federations of older saves had no type, level or senate. */
  private upgrade(x: Federation) {
    x.type ??= (x.bloc && this.d.def.blocs[x.bloc]?.federation?.type) ?? "war_pact";
    x.level ??= x.bloc ? 2 : 1;
    x.experience ??= this.d.alliances.rules.levels[x.level - 1];
    x.senate ??= emptySenate(this.d.alliances.rules.recessMonths);
  }

  type(x: Federation): AllianceTypeDef {
    return this.d.alliances.types.find((t) => t.id === x.type) ?? this.d.alliances.types[0];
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
      const members = this.e.state.factionOrder.filter((f) => this.d.bloc(f) === bloc && !this.d.landless(f) && !this.e.sleeping(f));
      this.raise(bloc, members);
    }
  }

  /** Swears a bloc's federation (the Alliance, the Horde) with these members. */
  raise(bloc: Id, members: Id[]) {
    const s = this.d.state, def = this.d.def.blocs[bloc];
    members = members.filter((f) => !this.of(f));
    if (!def?.federation || members.length < 2 || this.all().some((x) => x.bloc === bloc)) return;
    const tagged = members.find((f) => this.d.profileId(f) === def.federation!.leaderTag);
    (s.federations ??= []).push({
        id: this.e.state.nextId++, name: def.federation.name, bloc, type: def.federation.type, level: 2, experience: this.d.alliances.rules.levels[1],
        senate: emptySenate(this.d.alliances.rules.recessMonths), leader: tagged ?? members[0], members,
        centralization: def.federation.centralization, succession: def.federation.succession, warVote: def.federation.warVote,
        cohesion: 60, budget: 0, founded: { ...this.e.state.date },
        // The oath was sworn to this crown: a stronger member takes over only once the years pass, or by a challenge.
        ...(def.federation.succession === "strongest" ? { mandate: this.d.alliances.rules.mandateMonths } : {}),
    });
  }

  /** Two realms of one bloc have just met: they raise its federation, or the newcomer is asked in. */
  meet(a: Id, b: Id) {
    const bloc = this.d.bloc(a), def = this.d.def.blocs[bloc]?.federation;
    if (!def || bloc !== this.d.bloc(b) || [a, b].some((f) => this.d.landless(f) || this.e.sleeping(f))) return;
    const x = this.all().find((y) => y.bloc === bloc);
    const player = this.e.state.player;
    if (!x) {
      if (a !== player && b !== player) this.raise(bloc, [a, b]);
      else if (!this.of(a) && !this.of(b)) this.d.ask({ kind: "fedFound", from: a === player ? b : a, to: player, bloc, name: def.name });
      return;
    }
    const newcomer = x.members.includes(a) ? b : x.members.includes(b) ? a : null;
    if (!newcomer || this.of(newcomer)) return;
    if (newcomer === player) this.d.ask({ kind: "fedFound", from: x.leader, to: player, federation: x.id, name: x.name });
    else this.admit(x, newcomer);
  }

  /** The option of a law in force. */
  law(x: Federation, id: Id) {
    const def = this.d.alliances.laws.find((l) => l.id === id)!;
    return def.options.find((o) => o.id === x.laws?.[id]) ?? def.options[0];
  }

  laws(x: Federation) {
    return this.d.alliances.laws.map((def) => ({ def, option: this.law(x, def.id) }));
  }

  // ------------------------------------------------------------- meters

  cohesionTarget(x: Federation): Line[] {
    const lines: Line[] = [{ label: "Podstawa", value: 40 }, { label: `Centralizacja (${x.centralization})`, value: 8 * x.centralization }];
    for (const { option } of this.laws(x)) if (option.cohesion) lines.push({ label: `Prawo: ${option.name}`, value: option.cohesion });
    let sum = 0, n = 0;
    for (const a of x.members) for (const b of x.members) if (a !== b) { sum += this.d.opinion(a, b); n++; }
    if (n) lines.push({ label: "Wzajemna opinia członków", value: Math.round(sum / n / 5) });
    const leaving = Object.keys(x.leaving ?? {}).length;
    if (leaving) lines.push({ label: "Członkowie odchodzą", value: -15 * leaving });
    const common = this.d.wars().filter((w) => x.members.filter((m) => this.d.sideOf(w, m)).length >= 2).length;
    if (common) lines.push({ label: "Wspólne wojny", value: 10 });
    const type = this.type(x);
    if (type.cohesion) lines.push({ label: `Typ: ${type.name}`, value: type.cohesion });
    lines.push(...this.d.senate.standing(x, "cohesion"));
    const broken = x.senate.passed.reduce((s, p) => s + p.defiers.length, 0);
    if (broken) lines.push({ label: `Łamane uchwały (${broken})`, value: -this.d.alliances.rules.defianceCohesion * broken });
    return lines;
  }

  /** Matters of the alliance itself are weighed like any vote of its senate. */
  weight(f: Id) {
    const x = this.of(f);
    return x ? this.d.senate.weight(x, f) : 1;
  }

  /** Do these realms make an alliance of this kind? */
  meets(members: Id[], leader: Id, need: AllianceNeed): CommandResult {
    const d = this.d;
    switch (need.kind) {
      case "bloc":
        return members.every((m) => d.bloc(m) === need.bloc) ? { ok: true } : { ok: false, reason: `Tylko dla frakcji bloku: ${d.def.blocs[need.bloc]?.name ?? need.bloc}.` };
      case "ethos": {
        const axis = d.def.ethos.find((a) => a.id === need.axis)!;
        const fit = members.filter((m) => (d.profile(m).ethos[need.axis] ?? 0) >= need.min).length;
        return fit * 2 >= members.length ? { ok: true } : { ok: false, reason: `Co najmniej połowa członków musi cenić: ${axis.high.toLocaleLowerCase("pl")}.` };
      }
      case "trade":
      case "research": {
        const kind = need.kind === "trade" ? "tradeAgreement" : "researchAgreement";
        const fits = (need.kind === "trade" && members.some((m) => d.traits(m).includes("mercantile"))) || members.some((a) => members.some((b) => a !== b && d.has(a, b, kind)));
        return fits ? { ok: true } : { ok: false, reason: `Potrzebny układ między członkami: ${d.def.treaties[kind].name}${need.kind === "trade" ? " (albo członek z cechą Kupcy)" : ""}.` };
      }
      case "power": {
        const strongest = Math.max(0, ...members.filter((m) => m !== leader).map((m) => d.power(m)));
        return d.power(leader) >= need.ratio * strongest ? { ok: true } : { ok: false, reason: `Przywódca musi być co najmniej ${String(need.ratio).replace(".", ",")} raza silniejszy od każdego z członków.` };
      }
    }
  }

  canBe(typeId: Id, members: Id[], leader: Id): CommandResult {
    const type = this.d.alliances.types.find((t) => t.id === typeId);
    if (!type) return { ok: false, reason: "Nieznany typ sojuszu." };
    return this.meets(members, leader, type.needs);
  }

  /** The first type these two could found. */
  defaultType(f: Id, partner: Id) {
    return this.d.alliances.types.find((t) => this.canBe(t.id, [f, partner], f).ok)?.id;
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
    push(`Spójność sojuszu (${Math.round(x.cohesion)})`, (x.cohesion - 50) / 5);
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
      case "reform": {
        const type = this.d.alliances.types.find((t) => t.id === v.type);
        push("Stary porządek był wygodny", -15);
        if (type?.needs.kind === "ethos") push(`Ideologia: ${type.name}`, (this.d.profile(voter).ethos[type.needs.axis] ?? 0) * 12);
        if (type?.needs.kind === "power") push("Nikt nie lubi klękać", voter === x.leader ? 60 : -40);
        if (type?.needs.kind === "bloc") push("Swoi ze swoimi", 20);
        if (type?.needs.kind === "trade" && this.d.traits(voter).includes("mercantile")) push("Kupcy", 30);
        if (type?.needs.kind === "research" && this.d.traits(voter).some((t) => t === "inventive" || t === "arcane_pride")) push("Uczeni", 30);
        break;
      }
      case "law": {
        const def = this.d.alliances.laws.find((l) => l.id === v.law);
        const next = def?.options.find((o) => o.id === v.option);
        if (!def || !next) break;
        const now = this.law(x, def.id);
        const ethos = this.d.profile(voter).ethos;
        for (const axis of this.d.def.ethos) push(`Ideologia: ${axis.name}`, ((next.ethos?.[axis.id] ?? 0) - (now.ethos?.[axis.id] ?? 0)) * (ethos[axis.id] ?? 0));
        for (const t of this.d.traits(voter)) push(`Cecha: ${this.d.def.traits[t]?.name ?? t}`, (next.traits?.[t] ?? 0) - (now.traits?.[t] ?? 0));
        // Nobody likes to hear less loudly than before.
        if (def.id === "weights") push("Waga naszego głosu", (this.voteShare(x, voter, next.id) - this.voteShare(x, voter, now.id)) * 200);
        if (next.dues || now.dues) push("Składka", -((next.dues ?? 0) - (now.dues ?? 0)) * 200);
        push("Zmiana praw", -5);
        break;
      }
      default:
        push("Zmiana praw", -5);
    }
    if (voter === v.by) push("Własny wniosek", 1000);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  canFound(f: Id, partner: Id, type = this.defaultType(f, partner)): CommandResult {
    if (this.of(f)) return { ok: false, reason: "Już należymy do sojuszu." };
    if (this.of(partner)) return { ok: false, reason: "Oni należą już do sojuszu." };
    if (!this.d.has(f, partner, "alliance")) return { ok: false, reason: "Sojusz zakłada się z sojusznikiem." };
    if (!type) return { ok: false, reason: "Nic nas jeszcze nie łączy: żaden typ sojuszu do nas nie pasuje." };
    const fit = this.canBe(type, [f, partner], f);
    if (!fit.ok) return fit;
    if (!canAfford(this.e.state.factions[f].resources, this.d.alliances.rules.foundCost)) return { ok: false, reason: `Brak wpływów (${this.d.alliances.rules.foundCost.influence}).` };
    return { ok: true };
  }

  canVote(f: Id, kind: FedVoteKind, target?: Id, type?: Id, law?: Id, option?: Id): CommandResult {
    const x = this.of(f);
    if (!x) return { ok: false, reason: "Nie należymy do sojuszu." };
    if (x.vote) return { ok: false, reason: "Trwa już głosowanie." };
    if (kind === "invite") {
      if (!target || x.members.includes(target)) return { ok: false, reason: "Wskaż frakcję spoza sojuszu." };
      if (this.of(target)) return { ok: false, reason: "Należą już do innej sojuszu." };
      if (!this.d.contact(f, target)) return { ok: false, reason: "Nie znamy ich." };
    }
    if (kind === "invite" && this.law(x, "admission").id === "leader" && x.leader !== f) return { ok: false, reason: "Nowych przyjmuje u nas tylko przywódca." };
    if (kind === "law") {
      const def = this.d.alliances.laws.find((l) => l.id === law);
      if (!def || !def.options.some((o) => o.id === option)) return { ok: false, reason: "Wskaż prawo." };
      if (this.law(x, def.id).id === option) return { ok: false, reason: "To prawo już obowiązuje." };
      const wait = x.lawWait?.[def.id];
      if (wait) return { ok: false, reason: `To prawo niedawno zmienialiśmy: jeszcze ${wait} mies.` };
      if (!canAfford(this.e.state.factions[f].resources, this.d.alliances.rules.lawCost)) return { ok: false, reason: `Brak wpływów (${this.d.alliances.rules.lawCost.influence}).` };
    }
    if (kind === "expel" && (!target || !x.members.includes(target) || target === f)) return { ok: false, reason: "Wskaż członka sojuszu." };
    if (kind === "centralize") {
      if (x.centralization >= 5) return { ok: false, reason: "Najwyższy poziom centralizacji." };
      if (x.centralization > x.level) return { ok: false, reason: `Sojusz musi najpierw osiągnąć poziom ${x.centralization}.` };
      if (!canAfford(this.e.state.factions[f].resources, this.d.def.rules.federationCentralizeCost)) return { ok: false, reason: "Brak wpływów." };
    }
    if (kind === "reform") {
      if (!type || type === x.type) return { ok: false, reason: "Wskaż nowy typ sojuszu." };
      const fit = this.canBe(type, x.members, x.leader);
      if (!fit.ok) return fit;
      if (!canAfford(this.e.state.factions[f].resources, this.d.alliances.rules.reformCost)) return { ok: false, reason: `Brak wpływów (${this.d.alliances.rules.reformCost.influence}).` };
    }
    return { ok: true };
  }

  /** How a challenge to the leader would go: the members' votes, or the odds of a duel. */
  challengeOdds(x: Federation, f: Id): { mode: "vote" | "duel"; chance: number; lines: Line[]; yes: number; no: number } {
    const chamber = this.type(x).chamber;
    if (chamber.challenge === "duel") {
      const lines: Line[] = [{ label: "Podstawa", value: 50 }];
      const ratio = this.d.power(f) / Math.max(1, this.d.power(x.leader));
      lines.push({ label: "Siła za plecami", value: Math.round(Math.max(-25, Math.min(25, Math.log2(ratio) * 12))) });
      lines.push({ label: "Reputacja obu stron", value: Math.round((this.d.reputation(f) - this.d.reputation(x.leader)) / 3) });
      const chance = Math.max(10, Math.min(85, lines.reduce((s, l) => s + l.value, 0)));
      return { mode: "duel", chance, lines, yes: 0, no: 0 };
    }
    const lines: Line[] = [];
    let yes = 0, no = 0;
    for (const m of x.members) {
      const lean = m === f ? 1 : m === x.leader ? -1 : (this.d.opinion(m, f) - this.d.opinion(m, x.leader)) / 4 + (50 - x.cohesion) / 5 - 5;
      const weight = this.weight(m);
      if (lean > 0) yes += weight; else no += weight;
      lines.push({ label: this.d.name(m), value: lean > 0 ? weight : -weight });
    }
    return { mode: "vote", chance: yes > no ? 100 : 0, lines, yes, no };
  }

  canChallenge(f: Id): CommandResult {
    const x = this.of(f);
    const r = this.d.alliances.rules;
    if (!x) return { ok: false, reason: "Nie należymy do sojuszu." };
    if (x.leader === f) return { ok: false, reason: "To my przewodzimy sojuszowi." };
    if (x.challengeIn) return { ok: false, reason: `Przywódcę można wyzwać znów za ${x.challengeIn} mies.` };
    if (!canAfford(this.e.state.factions[f].resources, r.challengeCost)) return { ok: false, reason: `Brak wpływów (${r.challengeCost.influence}).` };
    return { ok: true };
  }

  private challenge(f: Id): CommandResult {
    const r = this.canChallenge(f);
    if (!r.ok) return r;
    const x = this.of(f)!, rules = this.d.alliances.rules, old = x.leader;
    const name = this.type(x).chamber.challengeName;
    const odds = this.challengeOdds(x, f);
    addBag(this.e.state.factions[f].resources, rules.challengeCost, -1);
    const won = odds.mode === "vote" ? odds.yes > odds.no : nextRandom(this.e.state) * 100 < odds.chance;
    x.challengeIn = rules.challengeEveryMonths;
    this.d.addMod(old, f, "challengedUs");
    if (won) {
      x.leader = f;
      x.mandate = rules.mandateMonths;
      delete x.rotationIn;
      x.cohesion = Math.max(0, x.cohesion - 5);
    } else {
      x.cohesion = Math.max(0, x.cohesion - 10);
      this.d.changeReputation(f, -5);
    }
    for (const m of x.members) this.e.log(m, `${x.name}, ${name}: ${won ? `przywództwo obejmuje ${this.d.name(f)}` : `${this.d.name(old)} utrzymuje przywództwo`}.`);
    return { ok: true, reason: won ? "Przywództwo jest nasze." : "Wyzwanie przegrane." };
  }

  // ------------------------------------------------------------- acts

  apply(f: Id, a: FedAct): CommandResult & { evaluation?: Evaluation } {
    switch (a.op) {
      case "found": return this.found(f, a.partner, a.name, a.type);
      case "leave": return this.leave(f, a.mode);
      case "vote": return this.startVote(f, a.vote, a.target, a.succession, a.warVote, a.type, a.law, a.option);
      case "challenge": return this.challenge(f);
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

  found(f: Id, partner: Id, name?: string, type = this.defaultType(f, partner)): CommandResult & { evaluation?: Evaluation } {
    const r = this.canFound(f, partner, type);
    if (!r.ok) return r;
    if (this.d.isPlayer(partner)) {
      this.d.ask({ kind: "fedFound", from: f, to: partner, name, allianceType: type });
      return { ok: true, reason: "Propozycja wysłana." };
    }
    const ev = this.evaluateJoin(partner, undefined, f);
    if (!ev.accept) return { ok: false, reason: `${this.d.name(partner)} nie chce sojuszu (${ev.score}).`, evaluation: ev };
    this.create(f, partner, name, type);
    return { ok: true, evaluation: ev, reason: "Sojusz założony." };
  }

  create(f: Id, partner: Id, name?: string, type = this.defaultType(f, partner) ?? "war_pact") {
    addBag(this.e.state.factions[f].resources, this.d.alliances.rules.foundCost, -1);
    const s = this.d.state;
    s.federations ??= [];
    const x: Federation = {
      id: this.e.state.nextId++, name: name ?? `Liga ${this.d.factionDef(f)?.adjective ?? this.d.name(f)}`, leader: f, members: [],
      type, level: 1, experience: 0, senate: emptySenate(this.d.alliances.rules.recessMonths),
      centralization: 1, succession: "strongest", warVote: "majority", cohesion: 55, budget: 0, founded: { ...this.e.state.date },
    };
    s.federations.push(x);
    for (const m of [f, partner]) { this.standDown(m); x.members.push(m); }
    for (const m of x.members) this.e.log(m, `Powstał sojusz: ${x.name}.`);
  }

  leave(f: Id, mode: "notice" | "now"): CommandResult {
    const x = this.of(f);
    if (!x) return { ok: false, reason: "Nie należymy do sojuszu." };
    if (mode === "notice") {
      (x.leaving ??= {})[f] = 12;
      for (const m of x.members) if (m !== f) this.d.notify(m, `${this.d.name(f)} opuszcza sojusz`, `${x.name}: odejdą za 12 mies.`, []);
      return { ok: true };
    }
    this.remove(x, f);
    this.d.changeReputation(f, -10 * this.d.traitMul(f, "reputationLossMul"));
    for (const m of x.members) { this.d.addMod(m, f, "leftFederation"); this.d.rel(m, f).trust = Math.max(0, this.d.trust(m, f) - 25); }
    return { ok: true };
  }

  /** A delegate who joins an alliance gives up the chair it had elsewhere. */
  private standDown(f: Id) {
    const old = this.d.senate.of(f);
    if (old && !old.members.includes(f)) this.d.senate.dismiss(old, f);
  }

  remove(x: Federation, f: Id, expelled = false) {
    this.d.senate.dismiss(x, f);
    x.members = x.members.filter((m) => m !== f);
    if (x.leaving) delete x.leaving[f];
    if (expelled) for (const m of x.members) this.d.addMod(f, m, "expelledUs");
    this.e.log(f, expelled ? `Wykluczono nas z sojuszu ${x.name}.` : `Opuściliśmy sojusz ${x.name}.`);
    if (x.members.length < 2) {
      this.dissolve(x);
      for (const m of x.members) this.e.log(m, `Sojusz ${x.name} rozpada się.`);
      return;
    }
    if (x.leader === f) x.leader = this.strongest(x);
  }

  private dissolve(x: Federation) {
    for (const f of this.d.senate.sitting(x)) this.d.senate.dismiss(x, f);
    const s = this.d.state;
    s.federations = (s.federations ?? []).filter((y) => y !== x);
  }

  strongest(x: Federation) {
    return [...x.members].sort((a, b) => this.d.power(b) - this.d.power(a) || (a < b ? -1 : 1))[0];
  }

  startVote(f: Id, kind: FedVoteKind, target?: Id, succession?: Succession, warVote?: WarVote, type?: Id, law?: Id, option?: Id): CommandResult {
    const r = this.canVote(f, kind, target, type, law, option);
    if (!r.ok) return r;
    const x = this.of(f)!;
    if (kind === "centralize") addBag(this.e.state.factions[f].resources, this.d.def.rules.federationCentralizeCost, -1);
    if (kind === "reform") addBag(this.e.state.factions[f].resources, this.d.alliances.rules.reformCost, -1);
    if (kind === "law") addBag(this.e.state.factions[f].resources, this.d.alliances.rules.lawCost, -1);
    const v: FederationVote = { ...(law ? { law, option } : {}), kind, by: f, target, succession, warVote, ...(type ? { type } : {}), votes: {}, monthsLeft: this.d.def.rules.federationVoteMonths };
    // A leader who alone decides who joins does not ask anyone.
    const alone = kind === "invite" && this.law(x, "admission").id === "leader";
    for (const m of alone ? [f] : x.members) {
      if (m === target && kind === "expel") continue;
      if (this.d.isPlayer(m) && m !== f) this.d.ask({ kind: "fedVote", from: f, to: m });
      else v.votes[m] = this.evaluateVote(m, x, v).accept;
    }
    x.vote = v;
    this.tally(x, alone);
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
    const admission = v.kind === "invite" ? this.law(x, "admission").id : undefined;
    const pass = admission === "leader" ? v.votes[x.leader] === true
      : admission === "unanimous" || (x.warVote === "unanimous" && v.kind === "expel") ? no === 0 : yes > no;
    x.vote = undefined;
    const what: Record<FedVoteKind, string> = { invite: "zaproszenie", expel: "wykluczenie", centralize: "centralizacja", succession: "sukcesja", warVote: "zasady wojny", reform: "nowy typ sojuszu", law: "zmiana prawa" };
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
      case "reform": this.reform(x, v.type!); return;
      case "succession": if (v.succession) x.succession = v.succession; return;
      case "warVote": if (v.warVote) x.warVote = v.warVote; return;
      case "law":
        (x.laws ??= {})[v.law!] = v.option!;
        (x.lawWait ??= {})[v.law!] = this.d.alliances.rules.lawWaitMonths;
        return;
    }
  }

  /** A new purpose: a level is lost, and laws the new kind does not know fall away. */
  private reform(x: Federation, type: Id) {
    if (!this.canBe(type, x.members, x.leader).ok) return;
    x.type = type;
    x.level = Math.max(1, x.level - 1);
    x.experience = this.d.alliances.rules.levels[x.level - 1];
    x.cohesion = Math.max(0, x.cohesion - 15);
    const foreign = (id: Id) => { const types = this.d.senate.def(id)?.types; return !!types && !types.includes(type); };
    x.senate.passed = x.senate.passed.filter((p) => !foreign(p.id));
    x.senate.motions = x.senate.motions.filter((m) => !foreign(m.id));
    if (x.senate.vote && foreign(x.senate.vote.id)) x.senate.vote = undefined;
    if (x.senate.pending && foreign(x.senate.pending.id)) x.senate.pending = undefined;
    for (const m of x.members) this.e.log(m, `${x.name}: od dziś to ${this.type(x).name}.`);
  }

  admit(x: Federation, f: Id) {
    if (x.members.includes(f) || this.of(f)) return;
    this.standDown(f);
    x.members.push(f);
    for (const m of x.members) this.e.log(m, `${this.d.name(f)} wstępuje do sojuszu ${x.name}.`);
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

  /** A member's part of all members' votes if the law on weights read this way. */
  private voteShare(x: Federation, f: Id, option: Id) {
    const as = { ...x, laws: { ...x.laws, weights: option } };
    const all = x.members.reduce((s, m) => s + this.d.senate.weight(as, m), 0);
    return all ? this.d.senate.weight(as, f) / all : 0;
  }

  // ------------------------------------------------------------- the month

  budgetShare(x: Federation) {
    return Math.max(0, (this.d.def.rules.federationBudgetShare[x.centralization] ?? 0) + (this.law(x, "dues").dues ?? 0)
      + this.d.senate.standing(x, "dues").reduce((s, l) => s + l.value, 0));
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
    for (const x of [...this.all()]) {
      for (const m of x.members) if (!this.d.alive(m)) this.d.senate.dismiss(x, m);
      x.members = x.members.filter((m) => this.d.alive(m));
      if (x.members.length < 2) { this.dissolve(x); continue; }
      // Contributions in, war chest out.
      for (const m of x.members) x.budget += Math.max(0, this.e.state.factions[m]?.income.gold ?? 0) * this.budgetShare(x);
      const atWar = x.members.filter((m) => this.d.wars().some((w) => this.d.sideOf(w, m)));
      if (atWar.length && x.budget > 0) x.budget -= x.budget / 6;
      x.budget = Math.round(x.budget * 10) / 10;
      // Cohesion moves towards its target.
      const target = Math.max(0, Math.min(100, this.cohesionTarget(x).reduce((a, l) => a + l.value, 0)));
      x.cohesion = Math.round((x.cohesion + Math.sign(target - x.cohesion) * Math.min(2, Math.abs(target - x.cohesion))) * 10) / 10;
      // A close alliance learns to work together; a quarrelling one forgets.
      const rules = this.d.alliances.rules;
      x.experience = Math.max(0, Math.min(rules.levels[4], Math.round((x.experience + (x.cohesion - rules.experienceAt) * rules.experiencePer) * 100) / 100));
      const level = rules.levels.filter((need) => x.experience >= need).length;
      if (level > x.level) { x.level++; for (const m of x.members) this.e.log(m, `${x.name} osiąga poziom ${x.level}: ${this.type(x).perks[x.level - 1].name}.`); }
      // A level once won is lost only after a real slide.
      else if (level < x.level && x.experience < rules.levels[x.level - 1] - 40) { x.level--; for (const m of x.members) this.e.log(m, `${x.name} słabnie do poziomu ${x.level}.`); }
      if (x.challengeIn && --x.challengeIn <= 0) delete x.challengeIn;
      for (const [law, left] of Object.entries(x.lawWait ?? {})) { if (left <= 1) delete x.lawWait![law]; else x.lawWait![law] = left - 1; }
      if (x.mandate && --x.mandate <= 0) delete x.mandate;
      // Leaving with notice.
      for (const [m, left] of Object.entries(x.leaving ?? {})) {
        if (left <= 1) this.remove(x, m);
        else x.leaving![m] = left - 1;
      }
      if (!s.federations.includes(x)) continue;
      // Leadership.
      if (!x.members.includes(x.leader)) { x.leader = this.strongest(x); delete x.mandate; }
      else if (x.mandate) { /* sworn or won in a challenge */ }
      else if (x.succession === "strongest") {
        // A crown does not change hands over a single new farm.
        const first = this.strongest(x);
        if (this.d.power(first) > this.d.power(x.leader) * 1.25) x.leader = first;
      }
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
        for (const m of x.members) { const f = this.e.state.factions[m]; if (f) this.e.learnPlaces(f, all); }
      }
      if (x.vote && --x.vote.monthsLeft <= 0) this.tally(x, true);
      this.d.senate.monthly(x);
    }
    this.d.senate.delegatesMonth();
  }
}
