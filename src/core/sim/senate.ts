import type { AllianceTypeDef, ChamberDef, SenateEffect, SenateResolutionDef, TargetRule } from "../data/alliances";
import type { RaceBonus } from "../data/races";
import type { BonusTarget } from "../data/research";
import type { Id, ResourceBag } from "../data/types";
import type { CommandResult } from "./engine";
import { addBag, canAfford, type GameDate } from "./state";
import type { DiplomacySystem, Evaluation, Line } from "./diplomacy";
import type { Federation } from "./federations";

/**
 * The senate of an alliance (docs/systems/ALLIANCES.md): every alliance has its own, in the
 * manner of its side. The Alliance argues at a long table, the Horde stands round a fire and
 * its Warchief may overrule it. Members bring motions, one is debated at a time, votes are
 * weighed by what the chamber respects, and a passed resolution binds everyone who sits here:
 * members and delegates. Each gives something at the price of something else.
 *
 * Nothing is iron here either: anyone may openly break a resolution, and live with the shame.
 */

export interface Motion {
  id: Id;
  target?: Id;
  repeal?: boolean;
  by: Id;
}

export interface SenateVote extends Motion {
  /** Votes cast by hand (the player's). The others make up their minds when the vote closes. */
  cast: Record<Id, "yes" | "no" | "abstain">;
  /** Persuasion: voter → points for (or against) the motion. */
  sway: Record<Id, number>;
  monthsLeft: number;
}

export interface PassedResolution {
  id: Id;
  target?: Id;
  since: GameDate;
  /** Realms that openly break it: neither its gains nor its costs reach them. */
  defiers: Id[];
}

export interface SenateRecord extends Motion {
  date: GameDate;
  result: "passed" | "rejected" | "vetoed" | "decreed";
  yes: number;
  no: number;
}

export interface SenateState {
  /** Realms that sit and vote here without belonging to the alliance. */
  delegates: Id[];
  motions: Motion[];
  vote?: SenateVote;
  /** Passed, but not yet in force: the leader may still veto it. */
  pending?: Motion & { monthsLeft: number; yes: Id[] };
  passed: PassedResolution[];
  recess: number;
  decreeIn?: number;
  log: SenateRecord[];
}

export type SenateAct =
  | { op: "sit"; federation: number }
  | { op: "stand" }
  | { op: "propose"; resolution: Id; target?: Id; repeal?: boolean }
  | { op: "withdraw" }
  | { op: "cast"; vote: "yes" | "no" | "abstain" }
  | { op: "lobby"; voter: Id; yes: boolean; favor?: boolean }
  | { op: "veto" }
  | { op: "decree"; resolution: Id; target?: Id }
  | { op: "defy"; resolution: Id; target?: Id }
  | { op: "comply"; resolution: Id; target?: Id };

export interface Ballot {
  voter: Id;
  weight: number;
  choice: "yes" | "no" | "abstain";
  evaluation: Evaluation;
}

export interface Tally {
  ballots: Ballot[];
  yes: number;
  no: number;
  passes: boolean;
}

const LOG = 16;
const same = (a: { id: Id; target?: Id }, b: { id: Id; target?: Id }) => a.id === b.id && a.target === b.target;

export const emptySenate = (recess: number): SenateState => ({ delegates: [], motions: [], passed: [], recess, log: [] });

export class SenateSystem {
  constructor(private d: DiplomacySystem) {}

  private get e() {
    return this.d.engine;
  }

  private get rules() {
    return this.d.alliances.rules;
  }

  // ------------------------------------------------------------- who sits where

  /** The alliance in whose senate this realm sits, as a member or as a delegate. */
  of(f: Id): Federation | undefined {
    const all = this.d.fed.all();
    return all.find((x) => x.members.includes(f)) ?? all.find((x) => x.senate.delegates.includes(f));
  }

  sitting(x: Federation): Id[] {
    return [...x.members, ...x.senate.delegates];
  }

  together(a: Id, b: Id) {
    const x = this.of(a);
    return !!x && a !== b && this.sitting(x).includes(b);
  }

  chamber(x: Federation): ChamberDef {
    return this.d.fed.type(x).chamber;
  }

  def(id: Id): SenateResolutionDef | undefined {
    return this.d.alliances.resolutions.find((r) => r.id === id);
  }

  title(m: Pick<Motion, "id" | "target" | "repeal">) {
    return `${m.repeal ? "Uchylenie: " : ""}${this.def(m.id)?.name ?? m.id}${m.target ? ` (${this.d.name(m.target)})` : ""}`;
  }

  // ------------------------------------------------------------- what is in force

  /** Resolutions that bind this realm and that it keeps. */
  binding(f: Id): { def: SenateResolutionDef; passed: PassedResolution }[] {
    const x = this.of(f);
    if (!x) return [];
    return x.senate.passed.flatMap((passed) => {
      const def = this.def(passed.id);
      return def && !passed.defiers.includes(f) ? [{ def, passed }] : [];
    });
  }

  /** Everything the alliance and its senate do for a realm, set by set. */
  sets(f: Id): { name: string; bonuses: RaceBonus[] }[] {
    const x = this.of(f);
    if (!x) return [];
    const out: { name: string; bonuses: RaceBonus[] }[] = [];
    if (x.members.includes(f)) {
      const type: AllianceTypeDef = this.d.fed.type(x);
      for (const p of type.perks.slice(0, x.level)) out.push({ name: `${type.name}: ${p.name}`, bonuses: x.leader === f && p.leader ? [...p.bonuses, ...p.leader] : p.bonuses });
      for (const { option } of this.d.fed.laws(x)) if (option.bonuses) out.push({ name: `Prawo: ${option.name}`, bonuses: option.bonuses });
    }
    for (const { def } of this.binding(f)) out.push({ name: `Uchwała: ${def.name}`, bonuses: [...def.gains, ...def.costs] });
    return out;
  }

  bonus(f: Id, target: BonusTarget): number {
    if (!this.e.state.diplomacy?.federations?.length) return 0;
    let total = 0;
    for (const set of this.sets(f)) for (const b of set.bonuses) if (b.target === target) total += b.amount;
    return total;
  }

  private effects<K extends SenateEffect["kind"]>(f: Id, kind: K): { effect: Extract<SenateEffect, { kind: K }>; def: SenateResolutionDef; passed: PassedResolution }[] {
    return this.binding(f).flatMap(({ def, passed }) =>
      (def.effects ?? []).filter((e) => e.kind === kind).map((effect) => ({ effect: effect as Extract<SenateEffect, { kind: K }>, def, passed })));
  }

  /** Extra opinion A has of B because of the resolutions A keeps. */
  opinionLines(a: Id, b: Id): Line[] {
    const x = this.of(a);
    const out: Line[] = [];
    if (x) {
      const here = this.sitting(x).includes(b);
      if (here && !(x.members.includes(a) && x.members.includes(b))) out.push({ label: `Wspólne obrady: ${this.chamber(x).name}`, value: 10 });
      for (const { def, passed } of this.binding(a)) for (const e of def.effects ?? []) {
        const label = `Uchwała: ${def.name}`;
        if (e.kind === "opinionTrait" && this.d.traits(b).includes(e.trait)) out.push({ label, value: e.value });
        if (e.kind === "opinionBloc" && (e.bloc === "opposed" ? this.opposed(a, b) : this.d.bloc(b) === e.bloc)) out.push({ label, value: e.value });
        if (e.kind === "brotherhood" && here) out.push({ label, value: e.value });
        if ((e.kind === "sanctions" || e.kind === "recognize" || e.kind === "detente" || e.kind === "censure") && passed.target === b) out.push({ label, value: e.value });
      }
      if (here) {
        const broken = x.senate.passed.filter((p) => p.defiers.includes(b)).length;
        if (broken) out.push({ label: "Łamią uchwały senatu", value: this.rules.defianceOpinion * broken });
      }
    }
    // Those we reach out to, or strike at, answer in kind.
    for (const { effect, def, passed } of this.effects(b, "detente")) if (passed.target === a) out.push({ label: `Uchwała: ${def.name}`, value: effect.value });
    for (const { effect, def } of this.effects(b, "opinionBloc")) if (effect.bloc === "opposed" && this.opposed(a, b)) out.push({ label: `Ich uchwała: ${def.name}`, value: effect.value });
    for (const { effect, def } of this.effects(b, "opinionTrait")) if (this.d.traits(a).includes(effect.trait)) out.push({ label: `Ich uchwała: ${def.name}`, value: effect.value });
    return out;
  }

  opposed(a: Id, b: Id) {
    return !!this.d.def.blocs[this.d.bloc(a)]?.opposes?.includes(this.d.bloc(b));
  }

  /** Free passage for each other's armies. */
  commonDefense(a: Id, b: Id) {
    return this.together(a, b) && this.effects(a, "commonDefense").length > 0 && this.effects(b, "commonDefense").length > 0;
  }

  tradeBonus(f: Id) {
    return this.effects(f, "trade").reduce((s, x) => s + x.effect.value, 0);
  }

  protectsCivilians(f: Id) {
    return this.effects(f, "civilians").length > 0;
  }

  /** The resolution that forbids this realm to attack without a reason. */
  barsAggression(f: Id): string | undefined {
    return this.effects(f, "noAggression")[0]?.def.name;
  }

  infamyFactor(f: Id) {
    return this.effects(f, "infamy").reduce((m, x) => m * x.effect.factor, 1);
  }

  exhaustionFactor(f: Id) {
    return this.effects(f, "exhaustion").reduce((m, x) => m * x.effect.factor, 1);
  }

  sanctioned(f: Id, target: Id) {
    return this.effects(f, "sanctions").some((x) => x.passed.target === target);
  }

  /** Old blood is no longer a reason for war between them. */
  detente(a: Id, b: Id) {
    return this.effects(a, "detente").some((x) => x.passed.target === b);
  }

  censured(x: Federation, f: Id) {
    return x.senate.passed.some((p) => p.target === f && this.def(p.id)?.effects?.some((e) => e.kind === "censure"));
  }

  /** What the whole alliance feels of its laws: added dues, or cohesion. */
  standing(x: Federation, kind: "dues" | "cohesion"): Line[] {
    return x.senate.passed.flatMap((p) => (this.def(p.id)?.effects ?? []).flatMap((e) => e.kind === kind ? [{ label: `Uchwała: ${this.def(p.id)!.name}`, value: e.value }] : []));
  }

  incomeLines(f: Id) {
    return this.binding(f).flatMap(({ def }) => def.monthly ? [{ label: `Uchwała: ${def.name}`, bag: { ...def.monthly } as Record<Id, number> }] : []);
  }

  // ------------------------------------------------------------- the weight of a vote

  weightLines(x: Federation, f: Id): Line[] {
    const c = this.chamber(x);
    const fs = this.e.state.factions[f];
    const towns = this.e.owned(f);
    const amount = {
      gold: Math.max(0, fs?.income.gold ?? 0) / 100,
      power: this.d.power(f) / 1000,
      people: towns.reduce((s, t) => s + (this.e.state.cities[t]?.pop ?? 0), 0) / 100,
      reputation: this.d.reputation(f) / 100,
      towns: towns.length / 100,
    };
    const names = { gold: "Dochód złota", power: "Siła wojsk i miast", people: "Ludność", reputation: "Reputacja", towns: "Liczba miast" };
    const votes = this.d.fed.law(x, "weights").votes;
    const lines: Line[] = [{ label: "Równy głos każdego", value: votes === "equal" ? c.equal || 10 : c.equal }];
    if (votes !== "equal") for (const [k, w] of Object.entries(c.weights) as [keyof typeof amount, number][]) lines.push({ label: names[k], value: Math.round(amount[k] * w * 10) / 10 });
    if (votes === "power") lines.push({ label: "Prawo: głos według siły", value: Math.round(amount.power * 16 * 10) / 10 });
    const sum = () => lines.reduce((s, l) => s + l.value, 0);
    const times = (label: string, factor: number) => { if (factor !== 1) lines.push({ label: `${label} (×${factor})`, value: Math.round(sum() * (factor - 1) * 10) / 10 }); };
    if (x.leader === f && votes !== "equal") times("Przywódca", c.leaderFactor);
    if (!x.members.includes(f)) times("Delegat", c.delegateFactor);
    if (this.censured(x, f)) times("Nagana senatu", 0);
    else if (x.senate.passed.some((p) => p.defiers.includes(f))) times("Łamie uchwały", 0.5);
    return lines;
  }

  weight(x: Federation, f: Id) {
    if (this.censured(x, f)) return 0;
    return Math.max(1, Math.round(this.weightLines(x, f).reduce((s, l) => s + l.value, 0)));
  }

  // ------------------------------------------------------------- how a realm votes

  evaluateVote(x: Federation, voter: Id, m: Motion, sway = 0): Evaluation {
    const def = this.def(m.id)!;
    const d = this.d;
    const belief: Line[] = [], rest: Line[] = [];
    const push = (to: Line[], label: string, value: number) => { if (Math.round(value)) to.push({ label, value: Math.round(value) }); };
    const ethos = d.profile(voter).ethos;
    for (const axis of d.def.ethos) push(belief, `Ideologia: ${axis.name}`, (def.ethos?.[axis.id] ?? 0) * (ethos[axis.id] ?? 0));
    for (const t of d.traits(voter)) push(belief, `Cecha: ${d.def.traits[t]?.name ?? t}`, def.traits?.[t] ?? 0);
    if (def.tier > 1) push(belief, "Coraz większe wyrzeczenia", -6 * (def.tier - 1));
    const fs = this.e.state.factions[voter];
    const change = (id: Id) => (def.monthly?.[id] ?? 0) + 10 * [...def.gains, ...def.costs].reduce((s, b) => s + (b.target === `yield:${id}` ? b.amount : 0), 0);
    if (fs && (fs.income.food ?? 0) < 0 && change("food")) push(belief, "Brakuje nam żywności", Math.sign(change("food")) * 20);
    if (fs && (fs.income.gold ?? 0) < 0 && change("gold")) push(belief, "Pusty skarbiec", Math.sign(change("gold")) * 20);
    if (def.line === "war" && d.wars().some((w) => d.sideOf(w, voter))) push(belief, "Trwa wojna", 20);
    if (m.target) this.targetLines(x, voter, m.target, def, (label, value) => push(belief, label, value));
    if (m.repeal) belief.forEach((l) => (l.value = -l.value));
    if (voter === m.by) push(rest, "Własny wniosek", 1000);
    else {
      push(rest, "Przywiązanie do tego, co jest", -this.rules.inertia);
      push(rest, "Opinia o wnioskodawcy", d.opinion(voter, m.by) / 10);
    }
    const vote = x.senate.vote;
    const word = vote && same(vote, m) ? vote.cast[x.leader] : undefined;
    if (voter !== x.leader && word && word !== "abstain") push(rest, `Przywódca jest ${word === "yes" ? "za" : "przeciw"}`, (word === "yes" ? 1 : -1) * Math.max(0, d.opinion(voter, x.leader)) / 8);
    push(rest, sway > 0 ? "Nasze zabiegi" : "Zabiegi przeciwników", sway);
    const lines = [...belief, ...rest];
    const score = lines.reduce((s, l) => s + l.value, 0);
    return { score, lines, accept: score >= this.rules.conviction };
  }

  private targetLines(x: Federation, voter: Id, target: Id, def: SenateResolutionDef, push: (label: string, value: number) => void) {
    const d = this.d;
    const opinion = d.opinion(voter, target);
    const about = `Opinia: ${d.name(target)}`;
    for (const e of def.effects ?? []) switch (e.kind) {
      case "sanctions":
        push(about, -opinion / 3);
        push("Kupcy stracą rynek", -10);
        if (d.bloc(voter) === d.bloc(target)) push("Ten sam blok", -40);
        break;
      case "recognize": push(about, opinion / 3); break;
      case "detente":
        push(about, opinion / 5);
        push("Lęk przed wojną", d.fear(voter, target) / 3);
        break;
      case "censure":
        if (voter === target) push("To o nas", -1000);
        push(about, -opinion / 4);
        push("Uchwały są po to, by ich słuchać", 15);
        break;
      case "aid":
        push(about, opinion / 8);
        if (voter === target) push("To dla nas", 25);
        if ((this.e.state.factions[target]?.resources.gold ?? 0) < 50) push("Mają pusty skarbiec", 15);
        if (d.wars().some((w) => d.sideOf(w, target))) push("Walczą", 20);
        break;
      case "mobilize": {
        const w = d.wars().find((w) => d.sideOf(w, target) && x.members.some((m) => d.enemiesIn(w, m).includes(target)));
        if (!w) break;
        const side = d.sideOf(w, target) === "attackers" ? w.defenders : w.attackers;
        if (side.includes(voter)) push("To nasza wojna", 60);
        else push("Wezwanie do wojny", d.evaluateCallToArms(side[0], voter, w).score / 2 - 15);
      }
    }
  }

  tally(x: Federation, m: Motion): Tally {
    const vote = x.senate.vote && same(x.senate.vote, m) ? x.senate.vote : undefined;
    let yes = 0, no = 0;
    const ballots = this.sitting(x).map((voter): Ballot => {
      const evaluation = this.evaluateVote(x, voter, m, vote?.sway[voter] ?? 0);
      const byHand = vote?.cast[voter];
      // The player's vote is never guessed, except for a motion of his own.
      const choice = byHand ?? (this.d.isPlayer(voter) && voter !== m.by ? "abstain"
        : evaluation.accept ? "yes" : evaluation.score <= -this.rules.conviction ? "no" : "abstain");
      const weight = this.weight(x, voter);
      if (choice === "yes") yes += weight;
      if (choice === "no") no += weight;
      return { voter, weight, choice, evaluation };
    });
    return { ballots, yes, no, passes: yes > 0 && yes / (yes + no) > this.chamber(x).threshold };
  }

  // ------------------------------------------------------------- motions

  current(x: Federation, def: SenateResolutionDef, target?: Id) {
    return x.senate.passed.find((p) => (def.target ? p.id === def.id && p.target === target : this.def(p.id)?.line === def.line));
  }

  /** Whom a resolution of this kind may be aimed at. */
  targets(x: Federation, rule: TargetRule, by: Id): Id[] {
    const here = this.sitting(x);
    const known = (f: Id) => this.d.alive(f) && !this.d.enclave(f) && (here.includes(f) || this.d.contact(by, f));
    const outside = this.e.state.factionOrder.filter((f) => !here.includes(f) && known(f));
    switch (rule) {
      case "outsider": return outside;
      case "opposed": return outside.filter((f) => x.members.some((m) => this.opposed(m, f)));
      case "member": return [...x.members];
      case "defiant": return here.filter((f) => x.senate.passed.some((p) => p.defiers.includes(f)));
      case "enemy": return outside.filter((f) => this.d.wars().some((w) => x.members.some((m) => this.d.enemiesIn(w, m).includes(f)) && x.members.some((m) => !this.d.sideOf(w, m))));
    }
  }

  /** May the resolution be laid before this senate at all (whoever does it). */
  private admissible(x: Federation, by: Id, id: Id, target?: Id, repeal?: boolean): CommandResult {
    const def = this.def(id);
    if (!def || (def.types && !def.types.includes(x.type))) return { ok: false, reason: "Ten senat nie zna takiej uchwały." };
    const s = x.senate;
    if ([...s.motions, ...(s.vote ? [s.vote] : []), ...(s.pending ? [s.pending] : [])].some((m) => same(m, { id, target }))) return { ok: false, reason: "Ta sprawa już czeka w senacie." };
    const lost = s.log.find((l) => same(l, { id, target }) && l.result === "rejected" && !!l.repeal === !!repeal);
    const silence = lost ? this.rules.rejectedMonths - this.d.monthsSince(lost.date) : 0;
    if (silence > 0) return { ok: false, reason: `Senat to niedawno odrzucił: wniosek może wrócić za ${silence} mies.` };
    const now = this.current(x, def, target);
    if (repeal) {
      if (now?.id !== id) return { ok: false, reason: "Ta uchwała nie obowiązuje." };
      const months = this.d.monthsSince(now.since);
      return months < this.rules.settledMonths ? { ok: false, reason: `Uchwałę można cofnąć najwcześniej za ${this.rules.settledMonths - months} mies.` } : { ok: true };
    }
    if (def.target) {
      if (!target || !this.targets(x, def.target, by).includes(target)) return { ok: false, reason: "Wskaż frakcję." };
      if (now) return { ok: false, reason: "Ta uchwała już obowiązuje." };
      if (def.effects?.some((e) => e.kind === "aid")) {
        if (x.budget < this.rules.aidChest) return { ok: false, reason: `We wspólnej kasie musi być co najmniej ${this.rules.aidChest} złota.` };
        const last = s.log.find((l) => l.id === id && l.result === "passed");
        const wait = last ? this.rules.aidEveryMonths - this.d.monthsSince(last.date) : 0;
        if (wait > 0) return { ok: false, reason: `Kasa pomagała niedawno: następna pomoc za ${wait} mies.` };
      }
      return { ok: true };
    }
    const tier = now ? this.def(now.id)!.tier : 0;
    if (def.tier <= tier) return { ok: false, reason: "Ta uchwała już obowiązuje." };
    if (def.tier > tier + 1) return { ok: false, reason: "Najpierw trzeba przyjąć poprzedni krok." };
    return { ok: true };
  }

  canPropose(f: Id, id: Id, target?: Id, repeal?: boolean): CommandResult {
    const x = this.d.fed.of(f);
    if (!x) return { ok: false, reason: "Wnioski składają tylko członkowie sojuszu." };
    if (x.senate.motions.some((m) => m.by === f)) return { ok: false, reason: "Nasz wniosek już czeka na obrady." };
    if (x.senate.motions.length >= this.rules.maxMotions) return { ok: false, reason: "Kolejka wniosków jest pełna." };
    const r = this.admissible(x, f, id, target, repeal);
    if (!r.ok) return r;
    if (!canAfford(this.e.state.factions[f].resources, this.rules.motionCost)) return { ok: false, reason: `Brak wpływów (${this.rules.motionCost.influence}).` };
    return { ok: true };
  }

  canDecree(f: Id, id: Id, target?: Id): CommandResult {
    const x = this.d.fed.of(f);
    if (!x || x.leader !== f) return { ok: false, reason: "Rozkazywać może tylko przywódca." };
    if (!this.chamber(x).decree) return { ok: false, reason: "W tym senacie nikt nie rządzi rozkazem." };
    if (x.senate.decreeIn) return { ok: false, reason: `Następny rozkaz możliwy za ${x.senate.decreeIn} mies.` };
    const r = this.admissible(x, f, id, target);
    if (!r.ok) return r;
    if (!canAfford(this.e.state.factions[f].resources, this.rules.decreeCost)) return { ok: false, reason: `Brak wpływów (${this.rules.decreeCost.influence}).` };
    return { ok: true };
  }

  canVeto(f: Id): CommandResult {
    const x = this.d.fed.of(f);
    if (!x?.senate.pending) return { ok: false, reason: "Żadna uchwała nie czeka na ogłoszenie." };
    if (x.leader !== f || !this.chamber(x).veto) return { ok: false, reason: "Nie mamy prawa weta." };
    if (!canAfford(this.e.state.factions[f].resources, this.rules.vetoCost)) return { ok: false, reason: `Brak wpływów (${this.rules.vetoCost.influence}).` };
    return { ok: true };
  }

  canLobby(f: Id, voter: Id, favor = false): CommandResult {
    const x = this.of(f);
    if (!x?.senate.vote) return { ok: false, reason: "Senat teraz nie głosuje." };
    if (voter === f || !this.sitting(x).includes(voter)) return { ok: false, reason: "Wskaż innego senatora." };
    if (x.senate.vote.sway[voter] !== undefined) return { ok: false, reason: "Już z nimi rozmawiano o tej sprawie." };
    if (favor ? this.d.favors(f, voter) < 1 : !canAfford(this.e.state.factions[f].resources, this.rules.lobbyCost)) return { ok: false, reason: favor ? "Nie są nam winni przysługi." : `Brak wpływów (${this.rules.lobbyCost.influence}).` };
    return { ok: true };
  }

  /** Would they let this realm sit with them as a delegate? */
  evaluateSeat(f: Id, x: Federation): Evaluation {
    const lines: Line[] = [{ label: "Próg wpuszczenia do sali", value: -this.rules.delegateOpinion }];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push(`Opinia przywódcy: ${this.d.name(x.leader)}`, this.d.opinion(x.leader, f));
    if (x.bloc && this.d.bloc(f) === x.bloc) push("Swój blok", 30);
    if (this.d.hasTrait(f, "outlaw")) push("Wyjęci spod prawa", -1000);
    if (this.d.hasTrait(f, "noDiplomacy")) push("Plaga nie zasiada z żywymi", -1000);
    const score = lines.reduce((s, l) => s + l.value, 0);
    return { score, lines, accept: score >= 0 };
  }

  canSit(f: Id, x: Federation | undefined): CommandResult {
    if (!x) return { ok: false, reason: "Taki sojusz nie istnieje." };
    const now = this.of(f);
    if (now) return { ok: false, reason: `Zasiadamy już w: ${this.chamber(now).name}.` };
    if (this.d.landless(f)) return { ok: false, reason: "W senacie zasiadają państwa, które mają swoją ziemię." };
    if (!this.d.contact(f, x.leader)) return { ok: false, reason: "Nie znamy przywódcy sojuszu." };
    if (x.members.some((m) => this.d.atWar(f, m))) return { ok: false, reason: "Jesteśmy z nimi w stanie wojny." };
    const ev = this.evaluateSeat(f, x);
    return ev.accept ? { ok: true } : { ok: false, reason: `Nie wpuszczą nas do sali (${ev.score}).` };
  }

  // ------------------------------------------------------------- acts

  apply(f: Id, a: SenateAct): CommandResult {
    const x = this.of(f);
    const pay = (bag: ResourceBag) => addBag(this.e.state.factions[f].resources, bag, -1);
    switch (a.op) {
      case "sit": {
        const there = this.d.fed.all().find((y) => y.id === a.federation);
        const r = this.canSit(f, there);
        if (r.ok) this.seat(there!, f);
        return r;
      }
      case "stand":
        if (!x?.senate.delegates.includes(f)) return { ok: false, reason: "Nie mamy tu miejsca delegata." };
        this.dismiss(x, f);
        for (const m of [...x.members, f]) this.e.log(m, `${this.d.name(f)} opuszcza obrady: ${this.chamber(x).name}.`);
        return { ok: true };
      case "propose": {
        const r = this.canPropose(f, a.resolution, a.target, a.repeal);
        if (!r.ok) return r;
        pay(this.rules.motionCost);
        this.lay(x!, { id: a.resolution, by: f, ...(a.target ? { target: a.target } : {}), ...(a.repeal ? { repeal: true } : {}) });
        return { ok: true, reason: "Wniosek czeka na obrady." };
      }
      case "withdraw":
        if (!x?.senate.motions.some((m) => m.by === f)) return { ok: false, reason: "Nie mamy wniosku w kolejce." };
        x.senate.motions = x.senate.motions.filter((m) => m.by !== f);
        return { ok: true };
      case "cast":
        if (!x?.senate.vote) return { ok: false, reason: "Senat teraz nie głosuje." };
        x.senate.vote.cast[f] = a.vote;
        return { ok: true };
      case "lobby": {
        const r = this.canLobby(f, a.voter, a.favor);
        if (!r.ok) return r;
        if (a.favor) this.d.rel(f, a.voter).favors = this.d.favors(f, a.voter) - 1;
        else pay(this.rules.lobbyCost);
        x!.senate.vote!.sway[a.voter] = (a.yes ? 1 : -1) * this.rules.lobbyValue;
        return { ok: true };
      }
      case "veto": {
        const r = this.canVeto(f);
        if (!r.ok) return r;
        pay(this.rules.vetoCost);
        this.veto(x!);
        return { ok: true, reason: "Uchwała przepada." };
      }
      case "decree": {
        const r = this.canDecree(f, a.resolution, a.target);
        if (!r.ok) return r;
        const m: Motion = { id: a.resolution, by: f, ...(a.target ? { target: a.target } : {}) };
        const against = this.tally(x!, m).ballots.filter((b) => b.voter !== f && b.choice === "no");
        pay(this.rules.decreeCost);
        x!.cohesion = Math.max(0, x!.cohesion - this.rules.decreeCohesion);
        x!.senate.decreeIn = this.rules.decreeEveryMonths;
        for (const b of against) this.d.addMod(b.voter, f, "decreed");
        this.note(x!, m, "decreed", 0, 0);
        this.tell(x!, `${this.d.name(f)} rozkazuje bez głosowania: ${this.title(m)}.`);
        this.enact(x!, m);
        return { ok: true };
      }
      case "defy": case "comply": {
        const p = x?.senate.passed.find((y) => same(y, { id: a.resolution, target: a.target }));
        if (!p) return { ok: false, reason: "Ta uchwała nas nie wiąże." };
        const broken = p.defiers.includes(f);
        if (broken === (a.op === "defy")) return { ok: false, reason: broken ? "Już ją łamiemy." : "Przestrzegamy tej uchwały." };
        if (a.op === "defy") this.defy(x!, p, f);
        else {
          p.defiers = p.defiers.filter((y) => y !== f);
          this.embargo(p, [f], true);
          this.tell(x!, `${this.d.name(f)} znów przestrzega uchwały: ${this.title(p)}.`);
          this.liftCensure(x!);
        }
        return { ok: true };
      }
    }
  }

  private tell(x: Federation, text: string) {
    for (const m of this.sitting(x)) this.e.log(m, `${this.chamber(x).name}: ${text}`);
  }

  private note(x: Federation, m: Motion, result: SenateRecord["result"], yes: number, no: number) {
    const { id, target, repeal, by } = m;
    x.senate.log.unshift({ id, by, ...(target ? { target } : {}), ...(repeal ? { repeal } : {}), date: { ...this.e.state.date }, result, yes, no });
    x.senate.log.length = Math.min(LOG, x.senate.log.length);
  }

  private lay(x: Federation, m: Motion) {
    x.senate.motions.push(m);
    this.tell(x, `${this.d.name(m.by)} składa wniosek: ${this.title(m)}.`);
  }

  seat(x: Federation, f: Id) {
    x.senate.delegates.push(f);
    this.tell(x, `${this.d.name(f)} zasiada jako delegat.`);
  }

  /** A realm leaves the hall: its motions, votes and broken words go with it. */
  dismiss(x: Federation, f: Id) {
    const s = x.senate;
    for (const p of s.passed) { this.embargo(p, [f], false); p.defiers = p.defiers.filter((y) => y !== f); }
    s.delegates = s.delegates.filter((y) => y !== f);
    s.motions = s.motions.filter((m) => m.by !== f);
    if (s.vote) { delete s.vote.cast[f]; delete s.vote.sway[f]; }
    this.liftCensure(x);
  }

  private defy(x: Federation, p: PassedResolution, f: Id) {
    p.defiers.push(f);
    this.embargo(p, [f], false);
    this.d.changeReputation(f, -2 * this.d.traitMul(f, "reputationLossMul"));
    this.tell(x, `${this.d.name(f)} jawnie łamie uchwałę: ${this.title(p)}.`);
  }

  private liftCensure(x: Federation) {
    const guilty = this.targets(x, "defiant", x.leader);
    x.senate.passed = x.senate.passed.filter((p) => !this.def(p.id)?.effects?.some((e) => e.kind === "censure") || guilty.includes(p.target!));
  }

  /** Sanctions close or open the markets of those who keep them. */
  private embargo(p: PassedResolution, realms: Id[], on: boolean) {
    if (!p.target || !this.def(p.id)?.effects?.some((e) => e.kind === "sanctions")) return;
    for (const f of realms) {
      if (f === p.target || p.defiers.includes(f)) continue;
      this.d.rel(f, p.target).embargo = on;
      if (on) for (const pact of this.d.pactsBetween(f, p.target)) if (pact.kind === "tradeAgreement") this.d.dropPact(pact);
    }
  }

  private veto(x: Federation) {
    const p = x.senate.pending!;
    x.senate.pending = undefined;
    x.cohesion = Math.max(0, x.cohesion - this.rules.vetoCohesion);
    for (const f of p.yes) if (f !== x.leader) this.d.addMod(f, x.leader, "vetoedUs");
    this.note(x, p, "vetoed", 0, 0);
    this.tell(x, `${this.d.name(x.leader)} odrzuca uchwałę swoim słowem: ${this.title(p)}.`);
  }

  /** The debate is over: count the votes. */
  private close(x: Federation) {
    const s = x.senate, v = s.vote!;
    const t = this.tally(x, v);
    const { id, target, repeal, by } = v;
    const m: Motion = { id, by, ...(target ? { target } : {}), ...(repeal ? { repeal } : {}) };
    s.vote = undefined;
    s.recess = this.rules.recessMonths;
    this.note(x, m, t.passes ? "passed" : "rejected", t.yes, t.no);
    this.tell(x, `${this.title(m)} ${t.passes ? "przyjęta" : "odrzucona"} (${t.yes}:${t.no}).`);
    const blow = this.def(id)?.effects?.some((e) => e.kind === "sanctions" || e.kind === "censure");
    if (target) for (const b of t.ballots) if (b.voter !== target && b.choice === (blow && !repeal ? "yes" : "no")) this.d.addMod(target, b.voter, "votedAgainstUs");
    if (!t.passes) return;
    s.pending = { ...m, monthsLeft: this.rules.promulgateMonths, yes: t.ballots.filter((b) => b.choice === "yes").map((b) => b.voter) };
    // A leader of a computer realm strikes down what it cannot bear.
    if (!this.d.isPlayer(x.leader) && this.evaluateVote(x, x.leader, m).score <= -40 && this.canVeto(x.leader).ok) {
      addBag(this.e.state.factions[x.leader].resources, this.rules.vetoCost, -1);
      this.veto(x);
    }
  }

  private enact(x: Federation, m: Motion) {
    const s = x.senate, def = this.def(m.id)!;
    const now = this.current(x, def, m.target);
    const date = { ...this.e.state.date };
    if (m.repeal) {
      if (!now) return;
      this.embargo(now, this.sitting(x), false);
      s.passed = s.passed.filter((p) => p !== now);
      // One step back, not all the way.
      const before = def.tier > 1 && this.d.alliances.resolutions.find((r) => r.line === def.line && r.tier === def.tier - 1);
      if (before) s.passed.push({ id: before.id, since: date, defiers: now.defiers });
      return;
    }
    // The world may have moved on while they talked.
    if (def.target && !this.targets(x, def.target, x.leader).includes(m.target!)) return;
    for (const e of def.effects ?? []) {
      if (e.kind === "aid") {
        const sum = Math.round(Math.max(0, x.budget) * e.share);
        x.budget = Math.round((x.budget - sum) * 10) / 10;
        addBag(this.e.state.factions[m.target!].resources, { gold: sum });
        this.d.notify(m.target!, "Pomoc od sojuszu", `${this.chamber(x).name} wysyła nam wsparcie ze wspólnej kasy.`, [`+${sum} złota`]);
      }
      if (e.kind === "mobilize") for (const w of [...this.d.wars()]) {
        const side = this.d.sideOf(w, m.target!) === "attackers" ? "defenders" : "attackers";
        if (!this.d.sideOf(w, m.target!) || !x.members.some((f) => w[side].includes(f))) continue;
        for (const f of x.members) if (!this.d.sideOf(w, f)) this.d.join(w, f, side, true);
      }
      if (e.kind === "recognize") this.d.changeReputation(m.target!, 10);
      if (e.kind === "sanctions") this.d.notify(m.target!, `Sankcje: ${this.chamber(x).name}`, `${x.name} zamyka przed nami swoje targi.`, []);
    }
    if (def.effects?.some((e) => e.kind === "aid" || e.kind === "mobilize")) return;
    if (now) s.passed = s.passed.filter((p) => p !== now);
    const passed: PassedResolution = { id: m.id, ...(m.target ? { target: m.target } : {}), since: date, defiers: [] };
    s.passed.push(passed);
    this.embargo(passed, this.sitting(x), true);
    // Those who cannot stomach it, and whose word is not sacred to them, break it in the open.
    for (const f of this.sitting(x)) {
      if (this.d.isPlayer(f) || f === x.leader || f === m.by || f === m.target) continue;
      if (this.d.traits(f).some((t) => t === "honor_bound" || t === "loyal_kin")) continue;
      if (this.evaluateVote(x, f, m).score <= -60) this.defy(x, passed, f);
    }
  }

  // ------------------------------------------------------------- the month

  monthly(x: Federation) {
    const s = x.senate;
    for (const f of [...s.delegates]) if (!this.d.alive(f) || x.members.includes(f) || x.members.some((m) => this.d.atWar(f, m))) {
      if (x.members.includes(f)) s.delegates = s.delegates.filter((y) => y !== f);
      else this.dismiss(x, f);
    }
    if (s.decreeIn && --s.decreeIn <= 0) delete s.decreeIn;
    for (const p of [...s.passed]) if (p.target && !this.d.alive(p.target)) s.passed = s.passed.filter((y) => y !== p);
    if (s.pending && --s.pending.monthsLeft <= 0) {
      const m = s.pending;
      s.pending = undefined;
      this.enact(x, m);
      this.tell(x, `${this.title(m)} wchodzi w życie.`);
    }
    if (s.vote) {
      if (--s.vote.monthsLeft <= 0) this.close(x);
    } else if (s.recess > 0) s.recess--;
    else this.open(x);
    this.motionOfTheMonth(x);
  }

  /** The motion with the most weight behind it goes to the floor. */
  private open(x: Federation) {
    const s = x.senate;
    let best: Motion | undefined, support = -1;
    for (const m of [...s.motions]) {
      s.motions = s.motions.filter((y) => y !== m);
      if (!x.members.includes(m.by) || !this.admissible(x, m.by, m.id, m.target, m.repeal).ok) continue;
      s.motions.push(m);
      const { yes } = this.tally(x, m);
      if (yes > support) { best = m; support = yes; }
    }
    if (!best) return;
    s.motions = s.motions.filter((m) => m !== best);
    s.vote = { ...best, cast: this.d.isPlayer(best.by) ? { [best.by]: "yes" } : {}, sway: {}, monthsLeft: this.rules.voteMonths };
    this.tell(x, `rozpoczynają się obrady: ${this.title(best)}.`);
  }

  /** Motions a realm may bring now, with how much it wants each itself. */
  wishes(x: Federation, f: Id): { motion: Motion; score: number }[] {
    const out: { motion: Motion; score: number }[] = [];
    const add = (motion: Motion) => {
      if (!this.admissible(x, f, motion.id, motion.target, motion.repeal).ok) return;
      out.push({ motion, score: this.evaluateVote(x, f, motion).score - 1000 });
    };
    for (const def of this.d.alliances.resolutions) {
      if (def.types && !def.types.includes(x.type)) continue;
      if (!def.target) add({ id: def.id, by: f });
      else for (const target of this.targets(x, def.target, f)) add({ id: def.id, target, by: f });
    }
    for (const p of x.senate.passed) add({ id: p.id, by: f, repeal: true, ...(p.target ? { target: p.target } : {}) });
    return out.sort((a, b) => b.score - a.score || (a.motion.id < b.motion.id ? -1 : 1));
  }

  /** Computer realms take turns to bring the motion closest to their heart (a rule, not a
   * strategy). Their turn costs them nothing: the influence they save up is for land. */
  private motionOfTheMonth(x: Federation) {
    const { year, month } = this.e.state.date;
    const f = x.members[(year * this.e.content.rules.calendar.monthsPerYear + month) % x.members.length];
    if (this.d.isPlayer(f) || x.senate.motions.length >= Math.min(3, this.rules.maxMotions) || x.senate.motions.some((m) => m.by === f)) return;
    const wish = this.wishes(x, f)[0];
    if (!wish || wish.score < 15) return;
    this.lay(x, wish.motion);
  }

  /** Friendly realms without an alliance ask for a delegate's chair by themselves. */
  delegatesMonth() {
    for (const f of this.e.state.factionOrder) {
      if (this.d.isPlayer(f) || !this.d.alive(f) || this.of(f) || this.d.traits(f).includes("isolationist")) continue;
      const x = this.d.fed.all().filter((y) => this.canSit(f, y).ok && this.d.opinion(f, y.leader) >= this.rules.delegateOpinion)
        .sort((a, b) => this.d.opinion(f, b.leader) - this.d.opinion(f, a.leader) || a.id - b.id)[0];
      if (x) this.seat(x, f);
    }
  }
}
