import type { Id, ResourceBag } from "../data/types";
import type { DiplomacyDef, OneSidedAction, ProfileDef, TraitEffects, TreatyDef, TreatyKind } from "../data/diplomacy";
import DEFAULT_DIPLOMACY from "../../../public/data/content/diplomacy.json";
import type { CommandResult, Engine } from "./engine";
import type { TradeOffer } from "./trade";
import { addBag, canAfford, type GameDate } from "./state";
import type { BattleRecord } from "./war";
import { FederationSystem, type Federation, type FedAct } from "./federations";
import { EspionageSystem, type Operation } from "./espionage";
import { SenateSystem, type SenateAct } from "./senate";
import type { AlliancesDef } from "../data/alliances";
import ALLIANCES from "../../../public/data/content/alliances.json";

/**
 * Diplomacy (docs/systems/DIPLOMACY.md). Every faction sees every other through a set of
 * meters, all of them explained line by line:
 *  - opinion   (−300..300): what they think of us: lore, ideology, treaties, deeds, borders...
 *  - trust     (0..100): grows month by month under treaties up to a ceiling the treaties set;
 *              a betrayal throws it to the ground. Higher treaties need it.
 *  - fear      (0..100): how much they fear our power, borders and reputation for conquest.
 *  - intel     (0..100): how much they know about us (what the panel lets them see).
 *  - favors:   debts that can be called in to sway a decision.
 * and two meters each faction has before the whole world:
 *  - reputation (0..100): its word: drops with every broken treaty, slowly recovers.
 *  - infamy     (0..100): fear of its conquests: wars, claims, ultimatums; fades in peace.
 *
 * Nothing is iron: any treaty can be ended, with notice (honourably) or at once (betrayal, with
 * its price in trust, reputation and opinion, and a casus belli for the betrayed).
 *
 * Wars need a casus belli (or are naked aggression, with its price), have a war goal, a war
 * score from battles and occupied towns, exhaustion that grows each month, and end in a peace
 * deal whose terms the war score must pay for; a truce follows. Towns taken in war are only
 * occupied: at peace they go back unless the deal cedes them.
 *
 * The AI is deferred: the same checks and evaluations (acceptance with all its reasons) that
 * the player sees are public here, for the future AI to call. Factions the player proposes to
 * answer by the acceptance rule; proposals to the player wait in the panel.
 */

// ------------------------------------------------------------------- state

export interface OpinionMod {
  id: Id;
  value: number;
  monthsLeft?: number;
}

/** What faction A holds towards faction B (stored under "A>B"). */
export interface RelationState {
  trust: number;
  mods?: OpinionMod[];
  /** Favors B owes A. */
  favors?: number;
  rival?: boolean;
  embargo?: boolean;
  /** A's borders are shut to B: only B's armies get in (core/sim/borders.ts). */
  closed?: boolean;
  /** A's envoy working on B. */
  envoy?: EnvoyTask;
  cooldowns?: Record<string, number>;
  /** Wrongs B did to A: each a casus belli for A, for some months. */
  grievances?: { cb: Id; monthsLeft: number }[];
  /** A's spy network inside B (0–100). */
  network?: number;
  /** A sees everything about B for these months (a successful reconnaissance). */
  exposed?: number;
}

export type EnvoyTask = "improve" | "smear" | "spy";

export interface Pact {
  id: number;
  kind: TreatyKind;
  /** Mutual: both alike. Directed: a gives (guarantor, payer, overlord), b receives. */
  a: Id;
  b: Id;
  since: GameDate;
  /** Notice given: ends after these months. */
  endsIn?: number;
  noticeBy?: Id;
  /** Imposed by a peace deal. */
  forced?: boolean;
  /** A vassal being folded into its overlord: months left. */
  integrating?: number;
}

export interface WarState {
  id: number;
  name: string;
  attackers: Id[];
  defenders: Id[];
  cb: Id;
  goal: Id;
  /** Cities the attacker claims in a war of conquest. */
  targets?: Id[];
  start: GameDate;
  /** Score from battles, from the attackers' side (occupation is added when the score is read). */
  battleScore: number;
  battles: number;
  exhaustion: Record<Id, number>;
  /** Towns taken in this war: city → the owner it belongs to. */
  occupied: Record<Id, Id>;
}

export interface PeaceTerm {
  kind: Id;
  /** Who gives: "receiver" (the side being offered the peace) or "proposer". */
  by: "receiver" | "proposer";
  city?: Id;
}

export type ProposalKind = "treaty" | "peace" | "callToArms" | "protection" | "tribute" | "ultimatum" | "fedFound" | "fedVote" | "trade";

export interface Proposal {
  id: number;
  kind: ProposalKind;
  from: Id;
  to: Id;
  treaty?: TreatyKind;
  war?: number;
  terms?: PeaceTerm[];
  gold?: number;
  city?: Id;
  /** An exchange, seen from the proposer's side. */
  offer?: TradeOffer;
  /** The proposer would be the subject (a request for protection). */
  inverse?: boolean;
  /** Federation: a name for a new one, or the one we are invited to. */
  name?: string;
  federation?: number;
  /** What kind of alliance they propose to found. */
  allianceType?: Id;
  /** A bloc's federation (Alliance, Horde) they propose to raise. */
  bloc?: Id;
  monthsLeft: number;
  date: GameDate;
}

export interface Claim {
  city: Id;
  /** A historic claim on a town lost in war: months it still holds. */
  historicMonths?: number;
}

export interface DiplomacyState {
  relations: Record<string, RelationState>;
  pacts: Pact[];
  wars: WarState[];
  truces: { a: Id; b: Id; monthsLeft: number }[];
  claims: Record<Id, Claim[]>;
  reputation: Record<Id, number>;
  infamy: Record<Id, number>;
  proposals: Proposal[];
  /** War tribute and reparations by instalments. */
  tributes: { from: Id; to: Id; share: number; monthsLeft: number }[];
  /** Months until each racketeer sends its next demand. */
  racket?: Record<Id, number>;
  federations?: Federation[];
  operations?: Operation[];
  /** Bands paid to raid someone: band → target faction. */
  hired?: Record<Id, Id>;
  /** Pairs that finished their first contact. Present only in campaigns that begin among strangers. */
  met?: Record<string, true>;
  /** First contacts under way, by pair. */
  encounters?: Record<string, Encounter>;
}

export type Stance = "friendly" | "cautious" | "hostile";

export interface Encounter {
  a: Id;
  b: Id;
  progress: number;
  /** Who has put a diplomat on it. */
  envoys: Id[];
  /** How each side means to greet the other. */
  stance?: Record<Id, Stance>;
}

export type DiplomacyAct =
  | { kind: "propose"; target: Id; treaty: TreatyKind; favors?: number; inverse?: boolean }
  | { kind: "break"; pact: number; mode: "notice" | "now" }
  | { kind: "withdrawNotice"; pact: number }
  | { kind: "action"; target: Id; action: OneSidedAction; gold?: number; city?: Id }
  | { kind: "envoy"; target: Id; task: EnvoyTask | null }
  | { kind: "declareWar"; target: Id; cb: Id; goal: Id; targets?: Id[] }
  | { kind: "peace"; war: number; terms: PeaceTerm[] }
  | { kind: "leaveWar"; war: number }
  | { kind: "answer"; proposal: number; accept: boolean }
  | { kind: "integrate"; subject: Id }
  | { kind: "operation"; target: Id; op: Id; third?: Id }
  | { kind: "hireRaiders"; band: Id; against: Id }
  | { kind: "mediate"; war: number }
  /** Put a diplomat on a first contact (or take them off) and choose how to greet the strangers. */
  | { kind: "firstContact"; target: Id; envoy: boolean; stance?: Stance }
  | ({ kind: "federation" } & FedAct)
  | ({ kind: "senate" } & SenateAct);

export const SUBJECT_KINDS: readonly TreatyKind[] = ["vassal", "protectorate", "tributary"];

export interface Line {
  label: string;
  value: number;
}

export interface Evaluation {
  score: number;
  lines: Line[];
  accept: boolean;
}

export type Attitude = "friendly" | "cordial" | "neutral" | "wary" | "hostile" | "threatened" | "warring" | "fanatic";

export const ATTITUDE_NAMES: Record<Attitude, string> = {
  friendly: "Przyjazna",
  cordial: "Życzliwa",
  neutral: "Obojętna",
  wary: "Nieufna",
  hostile: "Wroga",
  threatened: "Zastraszona",
  warring: "Wojna",
  fanatic: "Fanatyczna",
};

const BIG = 1000;
/** What a sleeping power will sign: talk and trade, never a bond that wakes it. */
const AWAKE_ONLY_TREATIES = new Set<TreatyKind>(["embassy", "tradeAgreement", "nonAggression"]);
const SLEEPING = "Śpiąca potęga nie wiąże się sojuszami ani hołdem.";
const NEUTRAL = "To neutralna enklawa: nie zawiera sojuszy, nie bierze stron i nikt z nią nie walczy.";
const MAX_TRUST = 100;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number) => Math.round(v * 10) / 10;
const key = (a: Id, b: Id) => `${a}>${b}`;
const pairKey = (a: Id, b: Id) => (a < b ? key(a, b) : key(b, a));

const NO_PROFILE: ProfileDef = { name: "", bloc: "neutral", desc: "", ethos: {}, traits: [], ai: { aggression: .5, honor: .5, greed: .5, caution: .5, loyalty: .5 } };

export class DiplomacySystem {
  readonly def: DiplomacyDef;
  readonly fed: FederationSystem;
  readonly spy: EspionageSystem;
  readonly senate: SenateSystem;
  readonly alliances = ALLIANCES as unknown as AlliancesDef;
  constructor(readonly engine: Engine) {
    this.def = engine.content.diplomacy ?? (DEFAULT_DIPLOMACY as unknown as DiplomacyDef);
    this.fed = new FederationSystem(this);
    this.spy = new EspionageSystem(this);
    this.senate = new SenateSystem(this);
  }

  get state(): DiplomacyState {
    const s = this.engine.state;
    if (!s.diplomacy) {
      s.diplomacy = { relations: {}, pacts: [], wars: [], truces: [], claims: {}, reputation: {}, infamy: {}, proposals: [], tributes: [] };
      for (const fid of s.factionOrder) s.diplomacy.reputation[fid] = this.def.rules.reputationStart;
      if (this.engine.scenario.firstContact) Object.assign(s.diplomacy, { met: {}, federations: [] });
      else {
        this.fed.initialize();
        this.firstRelations();
      }
    }
    return s.diplomacy;
  }

  /** Old enemies and old friends of the campaign's first day (`start` in diplomacy.json). */
  private firstRelations() {
    const realms = (profile: Id) => this.engine.state.factionOrder.filter((f) => this.profileId(f) === profile && !this.landless(f));
    const pairs = (list: [Id, Id][] = []) => list.flatMap(([a, b]) => realms(a).flatMap((x) => realms(b).map((y) => [x, y] as const)));
    for (const pair of pairs(this.def.start?.rivals)) for (const [f, foe] of [pair, [pair[1], pair[0]] as const]) {
      this.rel(f, foe).rival = true;
      this.addMod(foe, f, "rival");
    }
    for (const [a, b] of pairs(this.def.start?.allies)) {
      for (const kind of ["embassy", "nonAggression", "defensivePact", "alliance", "militaryAccess"] as const) this.signPact(kind, a, b);
      for (const [f, friend] of [[a, b], [b, a]]) this.rel(f, friend).trust = 60;
    }
  }

  // ------------------------------------------------------------------- who is who

  name(f: Id) {
    return this.engine.scenario.factions.find((x) => x.id === f)?.name ?? f;
  }

  factionDef(f: Id) {
    return this.engine.scenario.factions.find((x) => x.id === f);
  }

  profileId(f: Id): Id | undefined {
    return this.factionDef(f)?.profile;
  }

  profile(f: Id): ProfileDef {
    const id = this.profileId(f);
    return (id && this.def.profiles[id]) || { ...NO_PROFILE, name: this.name(f) };
  }

  traits(f: Id): Id[] {
    return this.profile(f).traits;
  }

  effects(f: Id): TraitEffects[] {
    return this.traits(f).map((t) => this.def.traits[t]?.effects).filter((x): x is TraitEffects => !!x);
  }

  traitMul(f: Id, k: "reputationLossMul" | "trustGainMul" | "tradeMul" | "infamyMul" | "ethosWeight") {
    return this.effects(f).reduce((m, e) => m * (e[k] ?? 1), 1);
  }

  traitAdd(f: Id, k: "trustCapAdd") {
    return this.effects(f).reduce((m, e) => m + (e[k] ?? 0), 0);
  }

  hasTrait(f: Id, flag: "noDiplomacy" | "totalWar" | "racketeer" | "outlaw") {
    return this.effects(f).some((e) => e[flag]);
  }

  bloc(f: Id) {
    return this.profile(f).bloc;
  }

  nomadic(f: Id) {
    return !!this.factionDef(f)?.nomadic;
  }

  /** A neutral enclave in someone's town: no wars, no sides, only business. */
  enclave(f: Id) {
    return !!this.factionDef(f)?.enclave;
  }

  /** Holds no towns by nature: nobody can take, sell or claim any from it. */
  landless(f: Id) {
    return this.nomadic(f) || this.enclave(f);
  }

  /** Factions still in the game (holding a town, or a camp for a nomadic one). */
  alive(f: Id) {
    if (this.enclave(f)) return true;
    return this.nomadic(f) ? !!this.engine.state.wilds?.camps[f] : this.engine.owned(f).length > 0;
  }

  others(f: Id) {
    return this.engine.state.factionOrder.filter((x) => x !== f);
  }

  /**
   * Has A met B. In campaigns that begin among strangers only the power of one's own kin is known at
   * the start, and everyone else after a first contact; elsewhere seeing them is enough.
   */
  contact(a: Id, b: Id): boolean {
    if (a === b) return false;
    const met = this.state.met;
    if (!met) return this.sighted(a, b);
    if (this.kin(a, b) || this.kin(b, a)) return true;
    return !!met[pairKey(a, b)] || this.pactsBetween(a, b).length > 0 || this.atWar(a, b);
  }

  /** `power` is the sleeping realm of `f`'s own people. */
  private kin(f: Id, power: Id) {
    const s = this.engine.sleeping(power);
    const race = this.factionDef(f)?.race;
    return !!s && (s.heir === f || (!!race && (this.factionDef(power)?.race === race || !!s.kinRaces?.includes(race))));
  }

  /** Has A seen one of B's towns, its camp or its troops, or dealt with it. */
  sighted(a: Id, b: Id, seen = this.engine.seen(a)): boolean {
    if (a === b) return false;
    if (this.pactsBetween(a, b).length || this.atWar(a, b) || this.senate.together(a, b)) return true;
    if (this.engine.state.diplomacy?.relations[key(a, b)]?.rival) return true;
    // A people always knows the power of its own kin.
    if (this.engine.sleeping(b)?.heir === a || this.engine.sleeping(a)?.heir === b) return true;
    for (const c of seen) if (this.engine.ownerOf(c) === b) return true;
    const camp = this.engine.state.wilds?.camps[b];
    if (camp && seen.has(camp.city)) return true;
    // An enclave is known to whoever has seen its town, and its merchants call at every sea port.
    for (const [x, y] of [[a, b], [b, a]]) if (this.enclave(y)) {
      if ((x === a ? seen : this.engine.seen(x)).has(this.engine.enclaves.seat(y)!) || this.engine.owned(x).some((c) => this.engine.harbor(c))) return true;
    }
    return this.engine.state.units.some((u) => u.faction === b && seen.has(u.at));
  }

  contacts(a: Id) {
    return this.others(a).filter((b) => this.contact(a, b));
  }

  // ------------------------------------------------------------------- first contact

  /** Strangers A has come across (or who have come across A), with how far the first contact has gone. */
  strangers(a: Id): { faction: Id; encounter?: Encounter }[] {
    if (!this.state.met) return [];
    const seen = this.engine.seen(a);
    return this.others(a).flatMap((b) => {
      if (this.contact(a, b) || !this.alive(b)) return [];
      const encounter = this.state.encounters?.[pairKey(a, b)];
      return encounter || this.sighted(a, b, seen) ? [{ faction: b, encounter }] : [];
    });
  }

  /** B's name as A knows it. */
  knownName(a: Id, b: Id) {
    return a === b || !this.state.met || this.contact(a, b) ? this.name(b) : "Nieznana frakcja";
  }

  private encounter(a: Id, b: Id): Encounter {
    const [x, y] = a < b ? [a, b] : [b, a];
    return ((this.state.encounters ??= {})[pairKey(a, b)] ??= { a: x, b: y, progress: 0, envoys: [] });
  }

  private setFirstContact(f: Id, target: Id, envoy: boolean, stance?: Stance): CommandResult {
    if (!this.strangers(f).some((x) => x.faction === target)) return { ok: false, reason: "Nie ma tu kogo poznawać." };
    const x = this.encounter(f, target);
    const there = x.envoys.includes(f);
    if (envoy && !there) {
      if (this.envoysUsed(f) >= this.envoys(f)) return { ok: false, reason: `Wszyscy dyplomaci (${this.envoys(f)}) są zajęci.` };
      x.envoys.push(f);
    } else if (!envoy && there) x.envoys = x.envoys.filter((y) => y !== f);
    if (stance) (x.stance ??= {})[f] = stance;
    return { ok: true };
  }

  /** New sightings open a first contact; diplomats push it on; a finished one introduces the two. */
  private encounterMonth() {
    const s = this.state;
    if (!s.met) return;
    const e = this.engine;
    // Blood, treaties and war need no introductions, and stay known after they end.
    for (const w of s.wars) for (const a of w.attackers) for (const b of w.defenders) s.met[pairKey(a, b)] = true;
    for (const p of s.pacts) s.met[pairKey(p.a, p.b)] = true;
    for (const a of e.state.factionOrder) for (const b of e.state.factionOrder) if (a !== b && this.kin(a, b)) s.met[pairKey(a, b)] = true;
    const realms = e.state.factionOrder.filter((f) => this.alive(f));
    const seen = new Map(realms.map((f) => [f, e.seen(f)]));
    // Sleeping powers send nobody out: others have to come to them.
    for (const a of realms) if (!e.sleeping(a)) for (const b of realms) {
      if (a === b || this.contact(a, b) || !this.sighted(a, b, seen.get(a))) continue;
      // The Plague takes no envoys: whoever sees it knows it.
      if (this.hasTrait(a, "noDiplomacy") || this.hasTrait(b, "noDiplomacy")) { this.meet(a, b); continue; }
      const x = this.encounter(a, b);
      if (!this.isPlayer(a)) {
        if (!x.envoys.includes(a) && this.envoysUsed(a) < this.envoys(a)) x.envoys.push(a);
      } else if (!x.stance?.[a]) {
        (x.stance ??= {})[a] = "cautious";
        this.notify(a, "Nieznajomi", "Nasi ludzie natknęli się na obcych. Wyślij dyplomatę w panelu Dyplomacji, aby nawiązać pierwszy kontakt.", []);
      }
    }
    const r = this.def.rules.firstContact;
    for (const x of Object.values(s.encounters ?? {})) {
      if (!this.alive(x.a) || !this.alive(x.b)) { delete s.encounters![pairKey(x.a, x.b)]; continue; }
      x.progress = Math.min(r.need, x.progress + r.perEnvoy * x.envoys.length);
      if (x.progress >= r.need) this.meet(x.a, x.b);
    }
  }

  /** The two now know each other: greetings, old scores and old friendships, and their bloc's alliance. */
  meet(a: Id, b: Id) {
    const s = this.state;
    if (!s.met || s.met[pairKey(a, b)]) return;
    const x = s.encounters?.[pairKey(a, b)];
    delete s.encounters?.[pairKey(a, b)];
    s.met[pairKey(a, b)] = true;
    for (const [f, other] of [[a, b], [b, a]]) {
      const stance = x?.stance?.[f] ?? "cautious";
      if (stance === "friendly") this.addMod(other, f, "warmGreeting");
      if (stance === "hostile") {
        this.addMod(other, f, "coldGreeting");
        addBag(this.engine.state.factions[f].resources, { influence: this.def.rules.firstContact.hostileInfluence }, 1);
      }
      this.notify(f, "Pierwszy kontakt", `Poznaliśmy: ${this.name(other)}.`, []);
    }
    const is = (f: Id, profile: Id) => this.profileId(f) === profile && !this.landless(f);
    const listed = (list: [Id, Id][] = []) => list.some(([p, q]) => (is(a, p) && is(b, q)) || (is(a, q) && is(b, p)));
    if (listed(this.def.start?.rivals)) for (const [f, foe] of [[a, b], [b, a]]) {
      this.rel(f, foe).rival = true;
      this.addMod(foe, f, "rival");
    }
    if (listed(this.def.start?.allies)) {
      // The player decides about treaties themselves; their old friends only greet them warmly.
      if (!this.isPlayer(a) && !this.isPlayer(b)) for (const kind of ["embassy", "nonAggression", "defensivePact", "alliance", "militaryAccess"] as const) this.signPact(kind, a, b);
      for (const [f, friend] of [[a, b], [b, a]]) this.rel(f, friend).trust = 60;
    }
    this.fed.meet(a, b);
  }

  // ------------------------------------------------------------------- relation records

  rel(a: Id, b: Id): RelationState {
    const s = this.state;
    return (s.relations[key(a, b)] ??= { trust: 0 });
  }

  peek(a: Id, b: Id): RelationState | undefined {
    return this.engine.state.diplomacy?.relations[key(a, b)];
  }

  addMod(a: Id, b: Id, id: Id, value?: number) {
    const def = this.def.modifiers[id];
    const r = this.rel(a, b);
    const mods = (r.mods ??= []);
    const v = value ?? def?.value ?? 0;
    const same = mods.filter((m) => m.id === id);
    if (def?.stack && same.length >= def.stack) mods.splice(mods.indexOf(same[0]), 1);
    else if (!def?.stack && same.length) mods.splice(mods.indexOf(same[0]), 1);
    mods.push({ id, value: v, ...(def?.months ? { monthsLeft: def.months } : {}) });
  }

  removeMods(a: Id, b: Id, id: Id) {
    const r = this.peek(a, b);
    if (r?.mods) r.mods = r.mods.filter((m) => m.id !== id);
  }

  addGrievance(a: Id, b: Id, cb: Id, months = this.def.rules.grievanceMonths) {
    const r = this.rel(a, b);
    const list = (r.grievances ??= []);
    const g = list.find((x) => x.cb === cb);
    if (g) g.monthsLeft = Math.max(g.monthsLeft, months);
    else list.push({ cb, monthsLeft: months });
  }

  trust(a: Id, b: Id) {
    return this.peek(a, b)?.trust ?? 0;
  }

  favors(a: Id, b: Id) {
    return this.peek(a, b)?.favors ?? 0;
  }

  reputation(f: Id) {
    return this.engine.state.diplomacy?.reputation[f] ?? this.def.rules.reputationStart;
  }

  infamy(f: Id) {
    return this.engine.state.diplomacy?.infamy[f] ?? 0;
  }

  changeReputation(f: Id, delta: number) {
    const s = this.state;
    const now = s.reputation[f] ?? this.def.rules.reputationStart;
    s.reputation[f] = clamp(now + delta, 0, delta > 0 ? Math.max(now, this.def.rules.reputationMax) : 100);
  }

  changeInfamy(f: Id, delta: number) {
    const s = this.state;
    if (delta > 0) delta *= this.traitMul(f, "infamyMul");
    s.infamy[f] = clamp((s.infamy[f] ?? 0) + delta, 0, 100);
  }

  // ------------------------------------------------------------------- treaties

  between(p: Pact, a: Id, b: Id) {
    return (p.a === a && p.b === b) || (p.a === b && p.b === a);
  }

  pactsBetween(a: Id, b: Id) {
    return (this.engine.state.diplomacy?.pacts ?? []).filter((p) => this.between(p, a, b));
  }

  /** The pact of a kind between them. Directed kinds: `a` must be the giver. */
  pact(a: Id, b: Id, kind: TreatyKind, directed = false) {
    return (this.engine.state.diplomacy?.pacts ?? []).find((p) => p.kind === kind && (directed ? p.a === a && p.b === b : this.between(p, a, b)));
  }

  has(a: Id, b: Id, kind: TreatyKind) {
    return !!this.pact(a, b, kind);
  }

  pactsOf(f: Id) {
    return (this.engine.state.diplomacy?.pacts ?? []).filter((p) => p.a === f || p.b === f);
  }

  partner(p: Pact, f: Id) {
    return p.a === f ? p.b : p.a;
  }

  /** May armies of A cross B's lands. */
  hasAccess(a: Id, b: Id) {
    if (a === b) return true;
    return this.atWar(a, b) || this.has(a, b, "militaryAccess") || this.has(a, b, "alliance") || !!this.pact(a, b, "vassal") || !!this.pact(a, b, "protectorate")
      || this.fed.together(a, b, 2) || this.senate.commonDefense(a, b);
  }

  allies(f: Id) {
    return this.pactsOf(f).filter((p) => p.kind === "alliance").map((p) => this.partner(p, f));
  }

  // ------------------------------------------------------------------- subjects

  subjectPact(f: Id) {
    return (this.engine.state.diplomacy?.pacts ?? []).find((p) => p.b === f && SUBJECT_KINDS.includes(p.kind));
  }

  overlordOf(f: Id) {
    return this.subjectPact(f)?.a;
  }

  subjectsOf(f: Id) {
    return (this.engine.state.diplomacy?.pacts ?? []).filter((p) => p.a === f && SUBJECT_KINDS.includes(p.kind)).map((p) => p.b);
  }

  subjectTerms(kind: TreatyKind) {
    return this.def.subjects[kind as "vassal"];
  }

  /** How loyal a subject is to its overlord. Low loyalty: it may rise (a hook for the AI). */
  loyaltyLines(f: Id): Line[] {
    const p = this.subjectPact(f);
    if (!p) return [];
    const terms = this.subjectTerms(p.kind);
    const lines: Line[] = [{ label: `Podstawa: ${this.def.treaties[p.kind].name}`, value: terms.loyaltyBase }];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Opinia o seniorze", this.opinion(f, p.a) / 5);
    const ratio = this.power(p.a) / Math.max(1, this.power(f));
    push(`Przewaga seniora (×${round(ratio)})`, clamp((ratio - 1) * 5, -20, 20));
    if (terms.tributeShare) push("Ciężar daniny", -terms.tributeShare * 60);
    push("Lata pod opieką", Math.min(15, this.monthsSince(p.since) / 12));
    const losing = this.wars().some((w) => this.sideOf(w, p.a) && this.scoreFor(w, p.a) < -20);
    if (losing) push("Senior przegrywa wojnę", -10);
    return lines;
  }

  loyalty(f: Id) {
    return clamp(this.loyaltyLines(f).reduce((s, l) => s + l.value, 0), 0, 100);
  }

  canIntegrate(f: Id, subject: Id): CommandResult {
    const p = this.pact(f, subject, "vassal", true);
    const r = this.def.rules;
    if (!p) return { ok: false, reason: "Wcielić można tylko własnego wasala." };
    if (p.integrating !== undefined) return { ok: false, reason: "Wcielanie już trwa." };
    const months = this.monthsSince(p.since);
    if (months < r.integrateAfterMonths) return { ok: false, reason: `Za wcześnie: wasalstwo trwa ${months} z ${r.integrateAfterMonths} mies.` };
    if (this.loyalty(subject) < r.integrateLoyalty) return { ok: false, reason: `Za mała lojalność (${Math.round(this.loyalty(subject))} z ${r.integrateLoyalty}).` };
    if (!canAfford(this.engine.state.factions[f].resources, r.integrateCost)) return { ok: false, reason: "Brak wpływów." };
    return { ok: true };
  }

  /** The vassal becomes part of the overlord: its towns, troops and people. */
  private absorb(overlord: Id, subject: Id) {
    const e = this.engine;
    for (const c of e.owned(subject)) this.transferCity(c, overlord, true);
    for (const u of e.state.units) if (u.faction === subject) { u.faction = overlord; delete u.leader; }
    const s = this.state;
    s.pacts = s.pacts.filter((p) => p.a !== subject && p.b !== subject);
    for (const w of s.wars) { w.attackers = w.attackers.filter((x) => x !== subject); w.defenders = w.defenders.filter((x) => x !== subject); }
    e.log(overlord, `${this.name(subject)} zostaje wcielona do naszego państwa.`);
    e.log(subject, `Zostaliśmy wcieleni do ${this.name(overlord)}.`);
  }

  /** Those bound to come when f is attacked. */
  defenders(f: Id) {
    const out = new Set<Id>();
    for (const p of this.pactsOf(f)) {
      if (p.kind === "alliance" || p.kind === "defensivePact") out.add(this.partner(p, f));
      if ((p.kind === "guarantee" || p.kind === "protectorate" || p.kind === "vassal") && p.b === f) out.add(p.a);
    }
    for (const m of this.fed.of(f)?.members ?? []) if (m !== f) out.add(m);
    return [...out];
  }

  signPact(kind: TreatyKind, a: Id, b: Id, forced = false) {
    const s = this.state;
    if (this.pact(a, b, kind, this.def.treaties[kind].shape === "directed")) return;
    s.pacts.push({ id: this.engine.state.nextId++, kind, a, b, since: { ...this.engine.state.date }, ...(forced ? { forced } : {}) });
    if (kind === "tradeAgreement" || kind === "embassy") return;
    // A signed treaty is worth a little trust at once.
    for (const [x, y] of [[a, b], [b, a]]) this.rel(x, y).trust = clamp(this.trust(x, y) + 2, 0, MAX_TRUST);
  }

  dropPact(p: Pact) {
    const s = this.state;
    s.pacts = s.pacts.filter((x) => x !== p);
    // Treaties that rest on it go with it.
    for (const q of [...s.pacts]) {
      if (!this.between(q, p.a, p.b)) continue;
      if (this.def.treaties[q.kind].requires?.includes(p.kind)) this.dropPact(q);
    }
  }

  // ------------------------------------------------------------------- opinion

  matches(f: Id, pattern: Id) {
    if (pattern === "*") return true;
    if (pattern.startsWith("bloc:")) return this.bloc(f) === pattern.slice(5);
    return this.profileId(f) === pattern;
  }

  private ethosCompat(a: Id, b: Id) {
    const ea = this.profile(a).ethos, eb = this.profile(b).ethos;
    if (!Object.keys(ea).length || !Object.keys(eb).length) return 0;
    let diff = 0;
    for (const axis of this.def.ethos) diff += Math.abs((ea[axis.id] ?? 0) - (eb[axis.id] ?? 0));
    return Math.round((15 - diff * 4) * this.traitMul(a, "ethosWeight"));
  }

  /** What A thinks of B, line by line. */
  opinionLines(a: Id, b: Id): Line[] {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    const pa = this.profileId(a), pb = this.profileId(b);
    if (pa || pb) {
      for (const l of this.def.lore) {
        if (this.matches(a, l.a) && this.matches(b, l.b) && (l.a !== "*" || l.b !== "*")) push(l.reason, l.opinion);
        else if (!l.oneWay && this.matches(a, l.b) && this.matches(b, l.a) && l.a !== l.b) push(l.reason, l.opinion);
      }
    }
    const ba = this.bloc(a), bb = this.bloc(b);
    if (ba === bb && (ba === "alliance" || ba === "horde")) push(`Wspólny blok: ${this.def.blocs[ba]?.name ?? ba}`, 25);
    const ethos = this.ethosCompat(a, b);
    if (ethos) push(ethos > 0 ? "Zgodność ideologii" : "Rozbieżność ideologii", ethos);
    for (const e of this.effects(a)) for (const o of e.opinionOf ?? []) {
      const hit = (o.bloc && (o.bloc === "*" || this.bloc(b) === o.bloc)) || (o.trait && this.traits(b).includes(o.trait)) || (o.tag && this.profileId(b) === o.tag)
        || (o.atWarWithTrait && this.wars().some((w) => this.sideOf(w, b) && this.enemiesIn(w, b).some((x) => this.traits(x).includes(o.atWarWithTrait!))));
      if (hit) push(o.reason, o.value);
    }
    for (const p of this.pactsBetween(a, b)) push(this.def.treaties[p.kind]?.name ?? p.kind, this.def.treaties[p.kind]?.opinion ?? 0);
    if (this.fed.together(a, b)) push(`Sojusz: ${this.fed.of(a)!.name}`, this.def.modifiers.federationBrother?.value ?? 30);
    for (const l of this.senate.opinionLines(a, b)) push(l.label, l.value);
    const r = this.peek(a, b);
    const mods = new Map<string, number>();
    for (const m of r?.mods ?? []) {
      const label = this.def.modifiers[m.id]?.name ?? m.id;
      mods.set(label, (mods.get(label) ?? 0) + m.value);
    }
    for (const [label, v] of mods) push(label, v);
    if (this.atWar(a, b)) push(this.def.modifiers.atWar?.name ?? "Wojna", this.def.modifiers.atWar?.value ?? -60);
    const claims = this.claimsOn(b, a).length;
    if (claims) push(this.def.modifiers.claimsOurLands?.name ?? "Roszczenia", (this.def.modifiers.claimsOurLands?.value ?? -15) * Math.min(5, claims));
    const occupied = this.occupiedBy(b, a).length;
    if (occupied) push(this.def.modifiers.occupiesOurLand?.name ?? "Okupacja", (this.def.modifiers.occupiesOurLand?.value ?? -10) * Math.min(5, occupied));
    if (this.border(a, b) && !this.has(a, b, "nonAggression") && !this.has(a, b, "alliance")) push("Wspólna granica bez paktu", -10);
    const common = this.commonEnemies(a, b);
    if (common.length) push(`Wspólny wróg: ${common.map((x) => this.name(x)).join(", ")}`, 20);
    push("Udane interesy", this.engine.trade.tiesOpinion(a, b));
    push("Zaufanie", this.trust(a, b) / 4);
    push(`Reputacja (${Math.round(this.reputation(b))})`, (this.reputation(b) - 50) * 0.4);
    if (this.infamy(b) > 5) push(`Postrach (${Math.round(this.infamy(b))})`, -this.infamy(b) * 0.5);
    if (this.peek(b, a)?.rival) push("Ogłosili nas rywalem", -25);
    return lines;
  }

  opinion(a: Id, b: Id) {
    return clamp(this.opinionLines(a, b).reduce((s, l) => s + l.value, 0), -300, 300);
  }

  /** Both at war with the same faction, on the same side, or rivals of the same faction. */
  commonEnemies(a: Id, b: Id): Id[] {
    const out = new Set<Id>();
    for (const w of this.engine.state.diplomacy?.wars ?? []) {
      const sa = this.sideOf(w, a), sb = this.sideOf(w, b);
      if (sa && sa === sb) for (const x of this.enemiesIn(w, a)) out.add(x);
    }
    return [...out];
  }

  /** B holds a town next (by road) to one of A's. */
  border(a: Id, b: Id) {
    const e = this.engine;
    for (const c of e.owned(a)) for (const n of e.graph.neighbours(c)) if (e.ownerOf(n.to) === b) return true;
    return false;
  }

  // ------------------------------------------------------------------- fear, power, intel

  /** Military and territorial weight of a faction: armies' power plus towns. */
  power(f: Id) {
    const e = this.engine;
    let p = 0;
    for (const u of e.state.units) if (u.faction === f && (u.kind === "army" || u.kind === "raiders")) p += e.armyPower(u);
    for (const c of e.owned(f)) p += 60 * Math.max(1, e.state.cities[c].level);
    const camp = e.state.wilds?.camps[f];
    if (camp) p += camp.strength;
    return Math.round(p);
  }

  /** How much A fears B. */
  fearLines(a: Id, b: Id): Line[] {
    const lines: Line[] = [];
    if (this.enclave(a) || this.enclave(b)) return lines;
    const ratio = this.power(b) / Math.max(1, this.power(a));
    const byPower = clamp((ratio - 0.6) * 40, 0, 60);
    if (byPower) lines.push({ label: `Siła (×${round(ratio)})`, value: Math.round(byPower) });
    if (this.border(a, b)) lines.push({ label: "Wspólna granica", value: 10 });
    if (this.infamy(b) > 0) lines.push({ label: "Postrach", value: Math.round(this.infamy(b) * 0.4) });
    if (this.claimsOn(b, a).length) lines.push({ label: "Roszczenia do naszych ziem", value: 10 });
    if (this.nomadic(b) && !this.pact(a, b, "protection", true)) lines.push({ label: "Najazdy band", value: 15 });
    return lines;
  }

  fear(a: Id, b: Id) {
    return clamp(this.fearLines(a, b).reduce((s, l) => s + l.value, 0), 0, 100);
  }

  /** How much A knows about B. */
  intelLines(a: Id, b: Id): Line[] {
    const i = this.def.rules.intel;
    const lines: Line[] = [{ label: "Podstawa", value: i.base }];
    if (this.border(a, b)) lines.push({ label: "Sąsiedztwo", value: i.neighbour });
    if (this.has(a, b, "embassy")) lines.push({ label: "Ambasada", value: i.embassy });
    if (this.has(a, b, "intelSharing")) lines.push({ label: "Wymiana informacji", value: i.intelSharing });
    if (this.has(a, b, "alliance")) lines.push({ label: "Sojusz", value: i.alliance });
    if (this.atWar(a, b)) lines.push({ label: "Wojna (jeńcy, zwiad)", value: i.war });
    const net = this.peek(a, b)?.network ?? 0;
    if (net >= 1) lines.push({ label: `Sieć informatorów (${Math.round(net)})`, value: Math.round(net / 4) });
    if (this.peek(a, b)?.envoy === "spy") lines.push({ label: "Dyplomata-szpieg na dworze", value: 10 });
    if (this.peek(a, b)?.exposed) lines.push({ label: `Rozpoznanie (${this.peek(a, b)!.exposed} mies.)`, value: 50 });
    if (this.fed.together(a, b, 3)) lines.push({ label: "Sojusz: wspólne mapy", value: 15 });
    return lines;
  }

  intel(a: Id, b: Id) {
    return clamp(this.intelLines(a, b).reduce((s, l) => s + l.value, 0), 0, 100);
  }

  /** What A may see about B in the panel. */
  sees(a: Id, b: Id, what: keyof DiplomacyDef["rules"]["intelLevels"]) {
    return a === b || this.enclave(b) || this.intel(a, b) >= this.def.rules.intelLevels[what];
  }

  trustCap(a: Id, b: Id) {
    if (this.peek(a, b)?.rival || this.peek(b, a)?.rival || this.atWar(a, b)) return 0;
    let cap = this.def.rules.trustCapBase + this.traitAdd(a, "trustCapAdd");
    for (const p of this.pactsBetween(a, b)) cap += this.def.treaties[p.kind]?.trustCap ?? 0;
    return clamp(cap, 0, MAX_TRUST);
  }

  attitude(a: Id, b: Id): Attitude {
    if (this.atWar(a, b)) return "warring";
    if (this.hasTrait(a, "noDiplomacy")) return "fanatic";
    const o = this.opinion(a, b), f = this.fear(a, b);
    if (f >= 60 && o < 50) return "threatened";
    if (o >= 100) return "friendly";
    if (o >= 30) return "cordial";
    if (o > -30) return "neutral";
    if (o > -100) return "wary";
    return "hostile";
  }

  // ------------------------------------------------------------------- envoys

  envoys(f: Id) {
    const done = this.engine.state.factions[f]?.research?.completed ?? [];
    const techs = this.engine.content.research?.technologies ?? [];
    const extra = techs.filter((t) => t.branch === "Diplomacy" && (t.tier ?? 0) >= 3 && done.includes(t.id)).length;
    return this.def.rules.envoys + Math.min(2, extra);
  }

  envoysUsed(f: Id) {
    return this.others(f).filter((b) => this.peek(f, b)?.envoy).length
      + Object.values(this.engine.state.diplomacy?.encounters ?? {}).filter((x) => x.envoys.includes(f)).length;
  }

  // ------------------------------------------------------------------- claims

  claimsOf(f: Id) {
    return this.engine.state.diplomacy?.claims[f] ?? [];
  }

  /** A's claims on towns B holds now. */
  claimsOn(a: Id, b: Id) {
    return this.claimsOf(a).filter((c) => this.engine.ownerOf(c.city) === b);
  }

  claimCost(f: Id, city: Id): ResourceBag {
    const r = this.def.rules;
    const bag = { ...r.claimCost };
    bag.influence = (bag.influence ?? 0) + r.claimCostPerLevel * Math.max(1, this.engine.state.cities[city]?.level ?? 1);
    if (this.traits(f).length === 0) return bag;
    return bag;
  }

  canClaim(f: Id, city: Id): CommandResult {
    const e = this.engine;
    const owner = e.ownerOf(city);
    if (!owner || owner === f) return { ok: false, reason: "Roszczenie można ogłosić tylko do cudzego miasta." };
    if (this.claimsOf(f).some((c) => c.city === city)) return { ok: false, reason: "Już mamy roszczenie do tego miasta." };
    if (!this.contact(f, owner)) return { ok: false, reason: "Nie znamy jeszcze tej frakcji." };
    const range = this.def.rules.claimRange;
    const dist = new Map<Id, number>();
    const queue = e.owned(f);
    for (const c of queue) dist.set(c, 0);
    for (let i = 0; i < queue.length; i++) {
      const d = dist.get(queue[i])!;
      if (d >= range) continue;
      for (const n of e.graph.neighbours(queue[i])) if (!dist.has(n.to)) (dist.set(n.to, d + 1), queue.push(n.to));
    }
    if (!dist.has(city)) return { ok: false, reason: `Miasto jest za daleko: najwyżej ${range} drogi od naszych ziem.` };
    const cost = this.claimCost(f, city);
    if (!canAfford(e.state.factions[f].resources, cost)) return { ok: false, reason: `Brak wpływów (potrzeba ${cost.influence}).` };
    return { ok: true };
  }

  // ------------------------------------------------------------------- war basics

  wars() {
    return this.engine.state.diplomacy?.wars ?? [];
  }

  sideOf(w: WarState, f: Id): "attackers" | "defenders" | undefined {
    return w.attackers.includes(f) ? "attackers" : w.defenders.includes(f) ? "defenders" : undefined;
  }

  enemiesIn(w: WarState, f: Id) {
    const s = this.sideOf(w, f);
    return s === "attackers" ? w.defenders : s === "defenders" ? w.attackers : [];
  }

  warBetween(a: Id, b: Id) {
    return this.wars().find((w) => { const s = this.sideOf(w, a); return !!s && this.enemiesIn(w, a).includes(b); });
  }

  atWar(a: Id, b: Id) {
    return !!this.warBetween(a, b);
  }

  /** Armed forces of A and B fight on sight: at war, or one of them is a nomadic band not paid off. */
  hostile(a: Id, b: Id) {
    if (a === b) return false;
    if (this.atWar(a, b)) return true;
    if (this.nomadic(a)) return !this.pact(b, a, "protection", true);
    if (this.nomadic(b)) return !this.pact(a, b, "protection", true);
    return false;
  }

  truce(a: Id, b: Id) {
    return (this.engine.state.diplomacy?.truces ?? []).find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
  }

  cityValue(city: Id) {
    const e = this.engine;
    const r = this.def.rules;
    const level = Math.max(1, e.state.cities[city]?.level ?? 1);
    const capital = e.scenario.factions.some((f) => e.capitalCity(f.id) === city);
    return (r.cityScore + r.cityScorePerLevel * level) * (capital ? 2 : 1);
  }

  /** Towns of B occupied by A in any war. */
  occupiedBy(a: Id, b: Id) {
    const out: Id[] = [];
    for (const w of this.wars()) for (const [city, owner] of Object.entries(w.occupied)) if (owner === b && this.engine.ownerOf(city) === a) out.push(city);
    return out;
  }

  /** War score from the attackers' side, line by line. */
  scoreLines(w: WarState): Line[] {
    const lines: Line[] = [];
    if (w.battleScore) lines.push({ label: `Bitwy (${w.battles})`, value: Math.round(w.battleScore) });
    let occ = 0;
    for (const [city, owner] of Object.entries(w.occupied)) {
      const holder = this.engine.ownerOf(city);
      if (!holder) continue;
      const v = this.cityValue(city);
      if (w.attackers.includes(holder) && w.defenders.includes(owner)) occ += v;
      else if (w.defenders.includes(holder) && w.attackers.includes(owner)) occ -= v;
    }
    if (occ) lines.push({ label: "Okupowane miasta", value: occ });
    if (w.goal === "conquest" && w.targets?.length) {
      const held = w.targets.filter((c) => w.attackers.includes(this.engine.ownerOf(c) ?? "")).length;
      if (held) lines.push({ label: "Cele wojny w naszych rękach", value: held * 5 });
    }
    const months = this.monthsSince(w.start);
    if (months >= 12 && w.goal !== "totalWar") lines.push({ label: "Upór obrońców", value: -Math.min(20, Math.floor(months / 12) * 2) });
    return lines;
  }

  warScore(w: WarState) {
    return clamp(this.scoreLines(w).reduce((s, l) => s + l.value, 0), -100, 100);
  }

  /** War score from f's side. */
  scoreFor(w: WarState, f: Id) {
    return this.sideOf(w, f) === "defenders" ? -this.warScore(w) : this.warScore(w);
  }

  leader(w: WarState, side: "attackers" | "defenders") {
    return w[side][0];
  }

  monthsSince(d: GameDate) {
    const now = this.engine.state.date;
    const per = this.engine.content.rules.calendar.monthsPerYear;
    return (now.year - d.year) * per + (now.month - d.month);
  }

  // ------------------------------------------------------------------- casus belli

  /** Reasons A has to wage war on B. "none" (naked aggression) is always there. */
  casusBelli(a: Id, b: Id): Id[] {
    const out: Id[] = [];
    const claims = this.claimsOn(a, b);
    if (claims.some((c) => !c.historicMonths)) out.push("claim");
    if (claims.some((c) => c.historicMonths)) out.push("historic");
    for (const g of this.peek(a, b)?.grievances ?? []) if (!out.includes(g.cb)) out.push(g.cb);
    const opposed = this.def.blocs[this.bloc(a)]?.opposes?.includes(this.bloc(b));
    if (opposed && this.bloc(a) !== "scourge" && !this.senate.detente(a, b)) out.push("bloodFeud");
    if (this.peek(a, b)?.rival) out.push("rivalry");
    if (this.hasTrait(b, "totalWar")) out.push("plague");
    if (this.hasTrait(b, "outlaw")) out.push("outlaws");
    if (this.overlordOf(a) === b) out.push("independence");
    if (!this.overlordOf(b) && !this.subjectsOf(a).includes(b) && this.power(b) * 1.5 < this.power(a) && !this.nomadic(b)) out.push("subjugation");
    if (this.senate.sanctioned(a, b)) out.push("councilSanctions");
    for (const w of this.wars()) {
      const side = this.sideOf(w, b);
      if (side !== "attackers") continue;
      if (w.defenders.some((d) => this.defenders(a).includes(d) || this.defenders(d).includes(a))) { out.push("defendAlly"); break; }
    }
    out.push("none");
    return out.filter((x, i) => out.indexOf(x) === i && this.def.casusBelli[x]);
  }

  // ------------------------------------------------------------------- acceptance

  private commonThreat(a: Id, exclude: Id) {
    let worst = 0;
    for (const x of this.contacts(a)) if (x !== exclude) worst = Math.max(worst, this.fear(a, x));
    return worst;
  }

  /** Would `to` accept treaty `kind` from `from`? Every reason with its weight. */
  /** With `inverse`, `from` asks to be the receiving side of a directed treaty (to be protected, guaranteed). */
  evaluateTreaty(from: Id, to: Id, kind: TreatyKind, favors = 0, inverse = false): Evaluation {
    const t = this.def.treaties[kind];
    if (t.subject) return this.evaluateSubject(from, to, kind, favors, inverse);
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    if (this.hasTrait(to, "noDiplomacy")) push("Nie rozmawia z żywymi", -BIG);
    const only = this.effects(to).flatMap((e) => e.onlyTreaties ?? []);
    const onlyFrom = this.effects(from).flatMap((e) => e.onlyTreaties ?? []);
    if ((only.length && !only.includes(kind)) || (onlyFrom.length && !onlyFrom.includes(kind))) push("Taki układ nie wchodzi w grę", -BIG);
    push("Podstawa", t.acceptBase);
    const op = this.opinion(to, from);
    push(`Opinia o nas (${Math.round(op)})`, op / 4);
    if (op < t.minOpinion) push(`Za niska opinia (wymagane ${t.minOpinion})`, (op - t.minOpinion) / 2);
    const tr = this.trust(to, from);
    if (tr < t.minTrust) push(`Za małe zaufanie (${Math.round(tr)} z ${t.minTrust})`, (tr - t.minTrust) * 1.5);
    else if (t.minTrust > 0) push(`Zaufanie (${Math.round(tr)})`, (tr - t.minTrust) / 3);
    const fear = this.fear(to, from);
    if (kind === "nonAggression" || kind === "guarantee" || kind === "protection") push("Strach przed nami", fear / 2);
    if (kind === "alliance" || kind === "defensivePact" || kind === "guarantee") {
      const threat = this.commonThreat(to, from);
      if (threat) push("Wspólne zagrożenie", threat / 3);
      if (this.bloc(to) === this.bloc(from) && (this.bloc(to) === "alliance" || this.bloc(to) === "horde")) push("Ten sam blok", 15);
    }
    if (kind !== "embassy" && kind !== "protection" && this.def.blocs[this.bloc(to)]?.opposes?.includes(this.bloc(from))) push("Przeciwne bloki", -30);
    if (this.commonEnemies(to, from).length) push("Wspólny wróg", 20);
    push(`Nasza reputacja (${Math.round(this.reputation(from))})`, (this.reputation(from) - 50) / 2);
    if (kind !== "protection" && this.infamy(from) > 0) push("Nasz postrach", -this.infamy(from) / 2);
    for (const e of this.effects(to)) if (e.accept?.[kind]) push(`Cechy: ${this.traitNames(to)}`, e.accept[kind]!);
    if (kind === "tradeAgreement" && (this.peek(to, from)?.embargo || this.peek(from, to)?.embargo)) push("Embargo", -BIG);
    if (favors) push(`Przysługi (${favors})`, favors * this.def.rules.favorAccept);
    if (kind === "protection" && this.hasTrait(to, "racketeer")) push("Złoto to złoto", 40);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  traitNames(f: Id) {
    return this.traits(f).map((t) => this.def.traits[t]?.name ?? t).join(", ");
  }

  /** Would `ally` answer `caller`'s call to war? */
  evaluateCallToArms(caller: Id, ally: Id, w: WarState): Evaluation {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Obowiązek sojusznika", 30);
    push("Opinia o wzywającym", this.opinion(ally, caller) / 4);
    push("Zaufanie", this.trust(ally, caller) / 3);
    const foes = this.enemiesIn(w, caller);
    const hate = Math.min(...foes.map((f) => this.opinion(ally, f)));
    if (Number.isFinite(hate)) push("Opinia o wrogu", -hate / 4);
    const fear = Math.max(0, ...foes.map((f) => this.fear(ally, f)));
    push("Strach przed wrogiem", -fear / 3);
    if (foes.some((f) => this.pactsBetween(ally, f).some((p) => p.kind === "nonAggression"))) push("Pakt o nieagresji z wrogiem", -25);
    if (this.traits(ally).includes("loyal_kin") || this.traits(ally).includes("honor_bound")) push("Słowo i honor", 20);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  /** Costs of the terms in war score: positive what the receiver gives. */
  termCost(w: WarState, proposer: Id, terms: PeaceTerm[]) {
    let cost = 0;
    for (const t of terms) {
      const def = this.def.peaceTerms[t.kind];
      if (!def) continue;
      let c = def.cost;
      if (t.kind === "cede" && t.city) {
        const claimant = t.by === "receiver" ? proposer : this.otherLeader(w, proposer);
        c = this.claimsOf(claimant).some((x) => x.city === t.city) ? this.def.peaceTerms.cedeClaimed.cost : def.cost;
        c += this.cityValue(t.city) / 2;
      }
      cost += t.by === "receiver" ? c : -c;
    }
    return Math.round(cost);
  }

  otherLeader(w: WarState, f: Id) {
    return this.sideOf(w, f) === "attackers" ? w.defenders[0] : w.attackers[0];
  }

  /** Would the other side take this peace from `proposer`? */
  evaluatePeace(proposer: Id, w: WarState, terms: PeaceTerm[]): Evaluation {
    const receiver = this.otherLeader(w, proposer);
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    if (this.def.warGoals[w.goal]?.total) push("Wojna totalna: bez pokoju", -BIG);
    push("Wynik wojny", this.scoreFor(w, proposer));
    const cost = this.termCost(w, proposer, terms);
    if (cost) push(cost > 0 ? "Nasze żądania" : "Nasze ustępstwa", -cost);
    const exR = w.exhaustion[receiver] ?? 0, exP = w.exhaustion[proposer] ?? 0;
    if (exR) push(`Ich wyczerpanie wojną (${Math.round(exR)}%)`, exR / 2);
    if (exP) push(`Nasze wyczerpanie (${Math.round(exP)}%)`, -exP / 4);
    if (exR >= 100 && cost <= this.def.peaceTerms.cede.cost * 3) push("Nie mogą dalej walczyć", BIG / 2);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  /** Would `to` give in to a demand of gold or a claimed town? */
  evaluateDemand(from: Id, to: Id, kind: "tribute" | "ultimatum" | "protection"): Evaluation {
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    push("Duma", kind === "ultimatum" ? -60 : kind === "tribute" ? -30 : -15);
    push("Strach przed żądającym", this.fear(to, from));
    const ratio = this.power(from) / Math.max(1, this.power(to));
    push(`Siła żądającego (×${round(ratio)})`, clamp((ratio - 1) * 20, -40, 40));
    push("Opinia o żądającym", this.opinion(to, from) / 10);
    if (this.traits(to).includes("honor_bound") || this.traits(to).includes("stubborn")) push("Nie ugną się", -25);
    const allies = this.defenders(to).filter((x) => x !== from);
    if (allies.length) push("Mają obrońców", -15 * allies.length);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  // ------------------------------------------------------------------- checks

  /** Would `to` accept a subject treaty: to become our subject, or (inverse) to take us under its wing. */
  evaluateSubject(from: Id, to: Id, kind: TreatyKind, favors = 0, inverse = false): Evaluation {
    const t = this.def.treaties[kind];
    const lines: Line[] = [];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    if (this.hasTrait(to, "noDiplomacy")) push("Nie rozmawia z żywymi", -BIG);
    const op = this.opinion(to, from);
    push(`Opinia o nas (${Math.round(op)})`, op / 4);
    if (inverse) {
      push("Nowy podopieczny", 10);
      const foes = this.contacts(from).filter((x) => x !== to && this.atWar(from, x));
      if (foes.length) push("Wciągnie nas w swoje wojny", -15 * foes.length);
      if (this.bloc(to) === this.bloc(from)) push("Ten sam blok", 15);
      push(`Nasza reputacja (${Math.round(this.reputation(from))})`, (this.reputation(from) - 50) / 2);
    } else {
      push(`Utrata wolności: ${t.name}`, t.acceptBase);
      push("Strach przed nami", this.fear(to, from));
      const ratio = this.power(from) / Math.max(1, this.power(to));
      push(`Nasza przewaga (×${round(ratio)})`, clamp((ratio - 2) * 15, -40, 45));
      const threat = this.commonThreat(to, from);
      if (threat && kind === "protectorate") push("Szukają opiekuna", threat / 2);
      if (this.traits(to).includes("honor_bound") || this.traits(to).includes("stubborn") || this.traits(to).includes("isolationist")) push("Duma", -30);
      if (this.subjectsOf(to).length) push("Sami mają wasali", -30);
      if (this.fed.of(to)) push("Należą do sojuszu", -40);
    }
    const tr = this.trust(to, from);
    if (tr < t.minTrust) push(`Za małe zaufanie (${Math.round(tr)} z ${t.minTrust})`, (tr - t.minTrust) * 1.5);
    if (favors) push(`Przysługi (${favors})`, favors * this.def.rules.favorAccept);
    const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
    return { score, lines, accept: score >= 0 };
  }

  /** Who gives and who receives a treaty proposed by f (directed treaties; inverse = f receives). */
  sides(f: Id, target: Id, kind: TreatyKind, inverse = false): [Id, Id] {
    return this.def.treaties[kind].shape === "directed" && inverse ? [target, f] : [f, target];
  }

  canPropose(f: Id, target: Id, kind: TreatyKind, inverse = false): CommandResult {
    const t = this.def.treaties[kind];
    if (!t) return { ok: false, reason: "Nieznany układ." };
    if (inverse && t.shape !== "directed") return { ok: false, reason: "Tego układu nie da się odwrócić." };
    if (f === target || !this.engine.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    for (const x of [f, target]) if (this.enclave(x) && !this.engine.enclaves.def(x)?.treaties.includes(kind)) return { ok: false, reason: NEUTRAL };
    if ((this.engine.sleeping(f) || this.engine.sleeping(target)) && !AWAKE_ONLY_TREATIES.has(kind)) return { ok: false, reason: SLEEPING };
    const powers = this.engine.powers;
    const sleeper = this.engine.sleeping(target) ? target : this.engine.sleeping(f) ? f : undefined;
    if (sleeper && kind === "tradeAgreement" && powers.def && powers.peek(sleeper).trust < powers.def.rules.levels.trade) return { ok: false, reason: `Wymaga zaufania ${powers.def.rules.levels.trade} (panel Potęgi).` };
    const lord = this.overlordOf(f);
    if (lord && lord !== target && !this.subjectTerms(this.subjectPact(f)!.kind).ownTreaties) return { ok: false, reason: `Polityką zagraniczną kieruje nasz senior: ${this.name(lord)}.` };
    const theirLord = this.overlordOf(target);
    if (theirLord && theirLord !== f && !this.subjectTerms(this.subjectPact(target)!.kind).ownTreaties) return { ok: false, reason: `Ich polityką kieruje ${this.name(theirLord)}.` };
    if (t.subject) {
      const [lordSide, subjectSide] = this.sides(f, target, kind, inverse);
      if (this.overlordOf(subjectSide)) return { ok: false, reason: "Ta strona ma już seniora." };
      if (this.overlordOf(lordSide)) return { ok: false, reason: "Podległy nie może mieć własnych wasali." };
      if (this.subjectsOf(subjectSide).length) return { ok: false, reason: "Kto ma wasali, sam wasalem nie zostanie." };
      if (this.nomadic(subjectSide)) return { ok: false, reason: "Koczownicy nie składają hołdu." };
    }
    if (!this.contact(f, target)) return { ok: false, reason: "Nie nawiązaliśmy jeszcze kontaktu." };
    if (this.hasTrait(target, "noDiplomacy") || this.hasTrait(f, "noDiplomacy")) return { ok: false, reason: "Plaga nie prowadzi rozmów." };
    if (this.atWar(f, target)) return { ok: false, reason: "Jesteśmy w stanie wojny." };
    const directed = t.shape === "directed";
    const [ga, gb] = this.sides(f, target, kind, inverse);
    if (this.pact(ga, gb, kind, directed)) return { ok: false, reason: "Ten układ już obowiązuje." };
    for (const r of t.requires ?? []) if (!this.has(f, target, r)) return { ok: false, reason: `Najpierw potrzebny układ: ${this.def.treaties[r].name}.` };
    if ((this.peek(f, target)?.rival || this.peek(target, f)?.rival) && kind !== "embassy") return { ok: false, reason: "Rywale nie zawierają takich układów." };
    if (kind === "tradeAgreement" && (this.peek(f, target)?.embargo || this.peek(target, f)?.embargo)) return { ok: false, reason: "Obowiązuje embargo." };
    if (kind === "protection" && !this.hasTrait(target, "racketeer")) return { ok: false, reason: "Ta frakcja nie bierze haraczu." };
    if (!canAfford(this.engine.state.factions[f].resources, t.cost)) return { ok: false, reason: `Brak wpływów (potrzeba ${t.cost.influence ?? 0}).` };
    return { ok: true };
  }

  canBreak(f: Id, pactId: number, mode: "notice" | "now"): CommandResult {
    const p = this.engine.state.diplomacy?.pacts.find((x) => x.id === pactId);
    if (!p || (p.a !== f && p.b !== f)) return { ok: false, reason: "Nie ma takiego układu." };
    const t = this.def.treaties[p.kind];
    // A subject without a notice period can only rise: "now" is a war of independence.
    if (t.subject && p.b === f && mode === "notice" && !t.noticeMonths) return { ok: false, reason: "Wasal nie wypowiada hołdu: może ogłosić niepodległość (wojna)." };
    if (t.subject && p.b === f && mode === "now" && this.atWar(f, p.a)) return { ok: false, reason: "Wojna o niepodległość już trwa." };
    if (mode === "notice" && p.endsIn !== undefined) return { ok: false, reason: "Układ już wypowiedziano." };
    return { ok: true };
  }

  canAct(f: Id, target: Id, action: OneSidedAction, gold?: number, city?: Id): CommandResult {
    const a = this.def.actions[action];
    if (!a) return { ok: false, reason: "Nieznane działanie." };
    const e = this.engine;
    const res = e.state.factions[f].resources;
    if (action === "claim" || action === "dropClaim") {
      if (!city) return { ok: false, reason: "Wskaż miasto." };
      if (action === "dropClaim") return this.claimsOf(f).some((c) => c.city === city) ? { ok: true } : { ok: false, reason: "Nie mamy roszczenia do tego miasta." };
      return this.canClaim(f, city);
    }
    if (f === target || !e.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    if (this.enclave(target) && !this.engine.enclaves.def(target)?.actions.includes(action)) return { ok: false, reason: NEUTRAL };
    if (!this.contact(f, target)) return { ok: false, reason: "Nie nawiązaliśmy jeszcze kontaktu." };
    if (this.hasTrait(target, "noDiplomacy") && action !== "rival" && action !== "denounce") return { ok: false, reason: "Plaga nie słucha." };
    const cd = this.peek(f, target)?.cooldowns?.[action];
    if (cd && cd > 0) return { ok: false, reason: `Możliwe znów za ${cd} mies.` };
    if (!canAfford(res, a.cost)) return { ok: false, reason: `Brak wpływów (potrzeba ${a.cost.influence ?? 0}).` };
    const r = this.peek(f, target);
    switch (action) {
      case "gift":
        if (!gold || gold <= 0) return { ok: false, reason: "Podaj kwotę daru." };
        if ((res.gold ?? 0) < gold) return { ok: false, reason: "Brak złota." };
        return { ok: true };
      case "rival":
        if (r?.rival) return { ok: false, reason: "Już są naszym rywalem." };
        if (this.pactsBetween(f, target).some((p) => p.kind !== "embassy")) return { ok: false, reason: "Nie można rywalizować z partnerem: najpierw zerwij układy." };
        return { ok: true };
      case "unrival":
        return r?.rival ? { ok: true } : { ok: false, reason: "To nie jest nasz rywal." };
      case "embargo":
        if (r?.embargo) return { ok: false, reason: "Embargo już obowiązuje." };
        if (this.has(f, target, "tradeAgreement")) return { ok: false, reason: "Najpierw zerwij umowę handlową." };
        return { ok: true };
      case "unembargo":
        return r?.embargo ? { ok: true } : { ok: false, reason: "Nie ma embarga." };
      case "closeBorders": {
        if (r?.closed) return { ok: false, reason: "Nasza granica jest już dla nich zamknięta." };
        if (this.nomadic(target)) return { ok: false, reason: "Koczownicy nie pytają o granice." };
        const open = this.pactsBetween(f, target).find((p) => p.kind === "tradeAgreement" || p.kind === "migrationPact");
        if (open) return { ok: false, reason: `Najpierw zakończ układ: ${this.def.treaties[open.kind].name}.` };
        return this.hasAccess(target, f) && !this.atWar(f, target) ? { ok: false, reason: "Układ daje im prawo przejścia: najpierw go zakończ." } : { ok: true };
      }
      case "openBorders":
        return r?.closed ? { ok: true } : { ok: false, reason: "Nasza granica jest dla nich otwarta." };
      case "apologize":
        return this.grudges(target, f).length ? { ok: true } : { ok: false, reason: "Nie mają do nas żalu, za który można przeprosić." };
      case "demandTribute":
        if (this.atWar(f, target)) return { ok: false, reason: "Jesteśmy w stanie wojny." };
        return { ok: true };
      case "ultimatum":
        if (this.atWar(f, target)) return { ok: false, reason: "Jesteśmy w stanie wojny." };
        if (!city || e.ownerOf(city) !== target || !this.claimsOf(f).some((c) => c.city === city)) return { ok: false, reason: "Ultimatum dotyczy miasta, do którego mamy roszczenie." };
        return { ok: true };
      default:
        return { ok: true };
    }
  }

  /** Wrongs `by` did to `to` that an apology can soothe. */
  grudges(to: Id, by: Id) {
    const r = this.peek(to, by);
    return (r?.mods ?? []).filter((m) => ["insulted", "denounced", "betrayed", "aggressor", "refusedCall", "envoyHarm", "humiliatedUs", "borderViolation"].includes(m.id));
  }

  canDeclareWar(f: Id, target: Id, cb: Id, goal: Id, targets?: Id[]): CommandResult & { breaks?: Pact[]; truce?: boolean } {
    const e = this.engine;
    if (f === target || !e.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    if (this.enclave(target) || this.enclave(f)) return { ok: false, reason: NEUTRAL };
    if (this.atWar(f, target)) return { ok: false, reason: "Już jesteśmy w stanie wojny." };
    if (e.sleeping(target)) {
      if (f !== e.state.player) return { ok: false, reason: SLEEPING };
      const may = e.powers.mayAttack(target);
      if (!may.ok) return may;
    }
    if (!this.contact(f, target)) return { ok: false, reason: "Nie nawiązaliśmy jeszcze kontaktu." };
    if (this.hasTrait(f, "noDiplomacy")) return { ok: true };
    const lord = this.overlordOf(f);
    if (lord && cb !== "independence" && !this.subjectTerms(this.subjectPact(f)!.kind).ownTreaties) return { ok: false, reason: `Wojny wypowiada nasz senior: ${this.name(lord)}.` };
    const barred = cb === "none" ? this.senate.barsAggression(f) : undefined;
    if (barred) return { ok: false, reason: `Uchwała senatu zabrania napaści bez powodu: ${barred}. Można ją jawnie złamać.` };
    if (this.fed.together(f, target)) return { ok: false, reason: "Członkowie sojuszu nie walczą ze sobą: najpierw go opuść." };
    if (this.subjectsOf(f).includes(target)) return { ok: false, reason: "To nasz podległy: możemy go uwolnić albo wcielić." };
    const cbs = this.casusBelli(f, target);
    if (!cbs.includes(cb)) return { ok: false, reason: "Nie mamy takiego powodu do wojny." };
    const def = this.def.casusBelli[cb];
    if (!def.goals.includes(goal)) return { ok: false, reason: "Ten cel nie pasuje do powodu wojny." };
    if (goal === "conquest") {
      const claimed = this.claimsOn(f, target).map((c) => c.city);
      if (!claimed.length) return { ok: false, reason: "Podbój wymaga roszczeń do ich miast." };
      if (targets?.some((c) => !claimed.includes(c))) return { ok: false, reason: "Cel podboju musi być miastem z roszczeniem." };
    }
    if (!canAfford(e.state.factions[f].resources, def.cost)) return { ok: false, reason: `Brak wpływów (potrzeba ${def.cost.influence ?? 0}).` };
    const breaks = this.pactsBetween(f, target).filter((p) => this.def.treaties[p.kind].peaceOnly);
    return { ok: true, breaks, truce: !!this.truce(f, target) };
  }

  canPeace(f: Id, warId: number, terms: PeaceTerm[]): CommandResult {
    const w = this.wars().find((x) => x.id === warId);
    if (!w) return { ok: false, reason: "Nie ma takiej wojny." };
    if (w.attackers[0] !== f && w.defenders[0] !== f) return { ok: false, reason: "Pokój negocjują przywódcy stron. Możesz wycofać się z wojny." };
    const other = this.otherLeader(w, f);
    const ownSide = w[this.sideOf(w, f)!];
    const otherSide = this.enemiesIn(w, f);
    for (const t of terms) {
      if (!this.def.peaceTerms[t.kind]) return { ok: false, reason: "Nieznany warunek pokoju." };
      if (t.kind === "cede") {
        const giverSide = t.by === "receiver" ? otherSide : ownSide;
        const taker = t.by === "receiver" ? ownSide : otherSide;
        if (!t.city) return { ok: false, reason: "Wskaż miasto." };
        const owner = w.occupied[t.city] ?? this.engine.ownerOf(t.city);
        if (!owner || !giverSide.includes(owner)) return { ok: false, reason: "To miasto nie należy do strony, która miałaby je oddać." };
        const holder = this.engine.ownerOf(t.city)!;
        const claimed = taker.some((x) => this.claimsOf(x).some((c) => c.city === t.city));
        if (!taker.includes(holder) && !claimed) return { ok: false, reason: "Oddać można miasto okupowane albo objęte roszczeniem." };
      }
    }
    if (!this.engine.state.factions[other]) return { ok: false, reason: "Druga strona już nie istnieje." };
    return { ok: true };
  }

  /** The terms a war leader may put on the table: demands from the other side, concessions from ours. */
  peaceOptions(f: Id, w: WarState): { term: PeaceTerm; label: string }[] {
    const e = this.engine;
    const out: { term: PeaceTerm; label: string }[] = [];
    const ours = w[this.sideOf(w, f) ?? "attackers"], theirs = this.enemiesIn(w, f);
    const cityName = (c: Id) => e.cityById.get(c)?.name ?? c;
    const seen = new Set<Id>();
    for (const [city, owner] of Object.entries(w.occupied)) {
      const holder = e.ownerOf(city) ?? "";
      if (theirs.includes(owner) && ours.includes(holder)) { out.push({ term: { kind: "cede", by: "receiver", city }, label: `Oddanie ${cityName(city)} (okupowane)` }); seen.add(city); }
      if (ours.includes(owner) && theirs.includes(holder)) out.push({ term: { kind: "cede", by: "proposer", city }, label: `Ustąpienie ${cityName(city)} (okupują je)` });
    }
    for (const x of ours) for (const c of this.claimsOf(x)) {
      const holder = e.ownerOf(c.city) ?? "";
      if (theirs.includes(holder) && !seen.has(c.city)) { out.push({ term: { kind: "cede", by: "receiver", city: c.city }, label: `Oddanie ${cityName(c.city)} (roszczenie)` }); seen.add(c.city); }
    }
    for (const k of ["reparations", "tribute", "humiliate", "revokeClaims", "breakAlliances", "forcedAccess"]) if (this.def.peaceTerms[k]) out.push({ term: { kind: k, by: "receiver" }, label: this.def.peaceTerms[k].name });
    for (const k of ["reparations", "tribute"]) if (this.def.peaceTerms[k]) out.push({ term: { kind: k, by: "proposer" }, label: `My płacimy: ${this.def.peaceTerms[k].name.toLowerCase()}` });
    return out;
  }

  /** What tearing up a pact at once would cost f. */
  betrayalPrice(f: Id, p: Pact) {
    const b = this.def.treaties[p.kind].betrayal;
    return { trust: b.trust, reputation: Math.round(b.reputation * this.traitMul(f, "reputationLossMul")), opinion: b.opinion, casusBelli: b.reputation >= 5 };
  }

  // ------------------------------------------------------------------- the command

  apply(f: Id, act: DiplomacyAct): CommandResult & { evaluation?: Evaluation } {
    switch (act.kind) {
      case "propose": return this.propose(f, act.target, act.treaty, act.favors ?? 0, act.inverse);
      case "break": return this.breakPact(f, act.pact, act.mode);
      case "withdrawNotice": {
        const p = this.state.pacts.find((x) => x.id === act.pact);
        if (!p || p.noticeBy !== f) return { ok: false, reason: "Nie wypowiadaliśmy tego układu." };
        p.endsIn = undefined;
        p.noticeBy = undefined;
        return { ok: true };
      }
      case "action": return this.act(f, act.target, act.action, act.gold, act.city);
      case "envoy": return this.setEnvoy(f, act.target, act.task);
      case "firstContact": return this.setFirstContact(f, act.target, act.envoy, act.stance);
      case "declareWar": return this.declareWar(f, act.target, act.cb, act.goal, act.targets);
      case "peace": return this.offerPeace(f, act.war, act.terms);
      case "leaveWar": return this.leaveWar(f, act.war);
      case "answer": return this.answer(f, act.proposal, act.accept);
      case "integrate": {
        const r = this.canIntegrate(f, act.subject);
        if (!r.ok) return r;
        addBag(this.engine.state.factions[f].resources, this.def.rules.integrateCost, -1);
        this.pact(f, act.subject, "vassal", true)!.integrating = this.def.rules.integrateMonths;
        this.notify(act.subject, "Wcielenie", `${this.name(f)} zaczyna wcielać nas do swojego państwa (${this.def.rules.integrateMonths} mies.).`, []);
        return { ok: true, reason: `Wcielanie: ${this.def.rules.integrateMonths} mies.` };
      }
      case "operation": return this.spy.start(f, act.target, act.op, act.third);
      case "hireRaiders": return this.hireRaiders(f, act.band, act.against);
      case "mediate": return this.mediate(f, act.war);
      case "federation": return this.fed.apply(f, act);
      case "senate": return this.senate.apply(f, act);
    }
    return { ok: false, reason: "Nieznane działanie." };
  }

  isPlayer(f: Id) {
    return f === this.engine.state.player;
  }

  /** A proposal to the player waits in the panel; anyone else answers by the acceptance rule. */
  ask(p: Omit<Proposal, "id" | "monthsLeft" | "date">): Proposal {
    // Whoever writes to us has introduced themselves.
    this.meet(p.from, p.to);
    const full: Proposal = { ...p, id: this.engine.state.nextId++, monthsLeft: this.def.rules.proposalMonths, date: { ...this.engine.state.date } };
    this.state.proposals.push(full);
    const title: Record<ProposalKind, string> = {
      treaty: `${this.name(p.from)} proponuje: ${p.treaty ? this.def.treaties[p.treaty].name : "układ"}`,
      peace: `${this.name(p.from)} proponuje pokój`,
      callToArms: `${this.name(p.from)} wzywa nas do wojny`,
      protection: `${this.name(p.from)} żąda haraczu`,
      tribute: `${this.name(p.from)} żąda daniny`,
      ultimatum: `${this.name(p.from)} stawia ultimatum`,
      fedFound: `${this.name(p.from)} zaprasza nas do sojuszu`,
      fedVote: `Głosowanie w sojuszu`,
      trade: `${this.name(p.from)} proponuje wymianę`,
    };
    this.notify(p.to, title[p.kind], "Odpowiedz w panelu Dyplomacji, zanim minie termin.", [`Termin: ${full.monthsLeft} mies.`]);
    return full;
  }

  propose(f: Id, target: Id, kind: TreatyKind, favors = 0, inverse = false): CommandResult & { evaluation?: Evaluation } {
    const r = this.canPropose(f, target, kind, inverse);
    if (!r.ok) return r;
    favors = clamp(Math.floor(favors), 0, this.favors(f, target));
    if (this.isPlayer(target)) {
      this.ask({ kind: "treaty", from: f, to: target, treaty: kind, ...(inverse ? { inverse } : {}) });
      return { ok: true };
    }
    const ev = this.evaluateTreaty(f, target, kind, favors, inverse);
    if (!ev.accept) return { ok: false, reason: `${this.name(target)} odmawia (${ev.score}).`, evaluation: ev };
    this.conclude(f, target, kind, favors, inverse);
    return { ok: true, evaluation: ev, reason: `${this.name(target)} przyjmuje: ${this.def.treaties[kind].name}.` };
  }

  private conclude(f: Id, target: Id, kind: TreatyKind, favors = 0, inverse = false) {
    const t = this.def.treaties[kind];
    addBag(this.engine.state.factions[f].resources, t.cost, -1);
    if (favors) this.rel(f, target).favors = this.favors(f, target) - favors;
    const [a, b] = this.sides(f, target, kind, inverse);
    this.signPact(kind, a, b);
    // A new subject leaves the treaties its overlord would now hold for it.
    if (t.subject && !this.subjectTerms(kind).ownTreaties) for (const p of this.pactsOf(b)) if (p.a !== a && p.b !== a && p.kind !== "embassy") this.dropPact(p);
    this.engine.log(f, `${t.name}: zawarto z ${this.name(target)}.`);
    this.engine.log(target, `${t.name}: zawarto z ${this.name(f)}.`);
  }

  breakPact(f: Id, pactId: number, mode: "notice" | "now"): CommandResult {
    const r = this.canBreak(f, pactId, mode);
    if (!r.ok) return r;
    const p = this.state.pacts.find((x) => x.id === pactId)!;
    const t = this.def.treaties[p.kind];
    const other = this.partner(p, f);
    if (t.subject && p.a === f) {
      // The overlord sets the subject free: no betrayal, gratitude instead.
      this.dropPact(p);
      this.addMod(other, f, "released");
      this.engine.log(f, `Uwolniliśmy ${this.name(other)} spod naszej zwierzchności.`);
      this.notify(other, "Wolność", `${this.name(f)} zwalnia nas z ${t.name.toLowerCase()}.`, []);
      return { ok: true };
    }
    if (t.subject && mode === "now") {
      // The subject rises: a war of independence; the bond holds until the peace says otherwise.
      this.startWar(f, other, "independence", "independence");
      this.addMod(other, f, "rebelled");
      this.notify(other, `Bunt: ${this.name(f)}`, `${this.name(f)} ogłasza niepodległość. Wojna!`, []);
      return { ok: true };
    }
    if (mode === "notice" && t.noticeMonths > 0) {
      p.endsIn = t.noticeMonths;
      p.noticeBy = f;
      this.addMod(other, f, "noticeGiven");
      this.rel(other, f).trust = Math.max(0, this.trust(other, f) - 5);
      this.engine.log(f, `Wypowiedzieliśmy układ „${t.name}” z ${this.name(other)}: wygaśnie za ${t.noticeMonths} mies.`);
      this.notify(other, `${this.name(f)} wypowiada układ`, `${t.name} wygaśnie za ${t.noticeMonths} mies.`, []);
      return { ok: true };
    }
    if (mode === "notice") {
      this.dropPact(p);
      this.engine.log(f, `Układ „${t.name}” z ${this.name(other)} wygasł.`);
      return { ok: true };
    }
    this.betray(f, other, t);
    this.dropPact(p);
    this.engine.log(f, `Zerwaliśmy układ „${t.name}” z ${this.name(other)}. Świat to zapamięta.`);
    this.notify(other, `Zdrada: ${this.name(f)}`, `${this.name(f)} zrywa ${t.name.toLowerCase()} bez wypowiedzenia.`, [`Zaufanie −${t.betrayal.trust}`, "Mamy powód do wojny: Kara za zdradę"]);
    return { ok: true };
  }

  /** The price of breaking one's word. */
  betray(f: Id, other: Id, t: Pick<TreatyDef, "betrayal">) {
    const b = t.betrayal;
    this.rel(other, f).trust = Math.max(0, this.trust(other, f) - b.trust);
    if (b.opinion) this.addMod(other, f, "betrayed", b.opinion);
    this.changeReputation(f, -b.reputation * this.traitMul(f, "reputationLossMul"));
    if (b.reputation >= 5) this.addGrievance(other, f, "treachery");
    if (b.reputation >= 10) for (const x of this.contacts(f)) if (x !== other && this.contact(x, other)) this.addMod(x, f, "heardOfBetrayal");
  }

  private act(f: Id, target: Id, action: OneSidedAction, gold?: number, city?: Id): CommandResult & { evaluation?: Evaluation } {
    const r = this.canAct(f, target, action, gold, city);
    if (!r.ok) return r;
    const a = this.def.actions[action];
    const e = this.engine;
    const me = e.state.factions[f];
    const cool = () => { if (a.cooldown) (this.rel(f, target).cooldowns ??= {})[action] = a.cooldown; };
    addBag(me.resources, a.cost, -1);
    if (a.infamy) this.changeInfamy(f, a.infamy);
    switch (action) {
      case "gift": {
        const big = gold! >= this.def.rules.giftFavorGold;
        me.resources.gold -= gold!;
        e.state.factions[target].resources.gold = (e.state.factions[target].resources.gold ?? 0) + gold!;
        this.addMod(target, f, big ? "bigGift" : "gift");
        if (big) this.rel(f, target).favors = this.favors(f, target) + 1;
        e.log(f, `Wysłaliśmy dar ${gold} złota do ${this.name(target)}${big ? " (winni nam przysługę)" : ""}.`);
        break;
      }
      case "insult":
        this.addMod(target, f, "insulted");
        this.addGrievance(target, f, "humiliation", 60);
        me.resources.unity = (me.resources.unity ?? 0) + 10;
        this.notify(target, `${this.name(f)} nas znieważa`, "Mamy powód do wojny: Zemsta za zniewagę.", []);
        break;
      case "denounce":
        this.addMod(target, f, "denounced");
        for (const x of this.contacts(f)) if (x !== target && this.pactsBetween(x, f).some((p) => p.kind !== "embassy")) this.addMod(x, target, "denounced", -10);
        break;
      case "rival":
        this.rel(f, target).rival = true;
        this.addMod(target, f, "rival");
        break;
      case "unrival":
        this.rel(f, target).rival = false;
        this.removeMods(target, f, "rival");
        break;
      case "embargo":
        this.rel(f, target).embargo = true;
        this.addMod(target, f, "embargo");
        break;
      case "unembargo":
        this.rel(f, target).embargo = false;
        this.removeMods(target, f, "embargo");
        break;
      case "closeBorders":
        this.rel(f, target).closed = true;
        this.addMod(target, f, "closedBorders");
        e.log(f, `Zamknęliśmy granice: ${this.name(target)}.`);
        this.notify(target, `${this.name(f)} zamyka granice`, "Szlabany opadły, a na drogach stoją straże. Nasi zwiadowcy i budowniczowie tam nie przejdą.", ["Armia może wejść siłą, ale takie wejście kosztuje więcej niż zwykle."]);
        break;
      case "openBorders":
        this.rel(f, target).closed = false;
        this.removeMods(target, f, "closedBorders");
        e.log(f, `Otworzyliśmy granice: ${this.name(target)}.`);
        this.notify(target, `${this.name(f)} otwiera granice`, "Szlabany poszły w górę. Drogi znów są dla nas wolne.", []);
        break;
      case "apologize": {
        const g = this.grudges(target, f).sort((x, y) => x.value - y.value)[0];
        const rel = this.rel(target, f);
        rel.mods = rel.mods!.filter((m) => m !== g);
        rel.grievances = rel.grievances?.filter((x) => !(x.cb === "humiliation" || x.cb === "treachery")).slice();
        rel.trust = clamp(rel.trust + 5, 0, MAX_TRUST);
        this.addMod(target, f, "apology");
        this.changeReputation(f, 1);
        break;
      }
      case "claim":
        (this.state.claims[f] ??= []).push({ city: city! });
        { const owner = e.ownerOf(city!)!; this.notify(owner, `${this.name(f)} rości sobie ${e.cityById.get(city!)?.name}`, "Roszczenie daje im powód do wojny o podbój.", []); }
        e.log(f, `Ogłoszono roszczenie do ${e.cityById.get(city!)?.name}.`);
        return { ok: true };
      case "dropClaim":
        this.state.claims[f] = this.claimsOf(f).filter((c) => c.city !== city);
        return { ok: true };
      case "demandTribute": {
        const amount = this.tributeAmount(target);
        cool();
        if (this.isPlayer(target)) { this.ask({ kind: "tribute", from: f, to: target, gold: amount }); return { ok: true }; }
        const ev = this.evaluateDemand(f, target, "tribute");
        this.resolveDemand(f, target, "tribute", ev.accept, amount);
        return { ok: true, evaluation: ev, reason: ev.accept ? `${this.name(target)} płaci ${amount} złota.` : `${this.name(target)} odmawia: mamy powód do wojny.` };
      }
      case "ultimatum": {
        cool();
        if (this.isPlayer(target)) { this.ask({ kind: "ultimatum", from: f, to: target, city }); return { ok: true }; }
        const ev = this.evaluateDemand(f, target, "ultimatum");
        this.resolveDemand(f, target, "ultimatum", ev.accept, undefined, city);
        return { ok: true, evaluation: ev, reason: ev.accept ? `${this.name(target)} oddaje miasto.` : `${this.name(target)} odrzuca ultimatum: mamy powód do wojny.` };
      }
    }
    cool();
    return { ok: true };
  }

  tributeAmount(target: Id) {
    const gold = this.engine.state.factions[target]?.resources.gold ?? 0;
    return Math.max(30, Math.round(gold * 0.25));
  }

  private resolveDemand(from: Id, to: Id, kind: "tribute" | "ultimatum" | "protection", accept: boolean, gold?: number, city?: Id) {
    const e = this.engine;
    if (kind === "protection") {
      if (accept) {
        this.signPact("protection", to, from);
        e.log(to, `Płacimy haracz ${this.name(from)}: bandy omijają nasze miasta.`);
      } else {
        this.addMod(from, to, "refusedDemand");
        e.log(to, `Odmówiliśmy haraczu ${this.name(from)}.`);
      }
      return;
    }
    if (accept) {
      if (kind === "tribute" && gold) {
        const pay = Math.min(gold, Math.max(0, e.state.factions[to].resources.gold ?? 0));
        e.state.factions[to].resources.gold -= pay;
        e.state.factions[from].resources.gold = (e.state.factions[from].resources.gold ?? 0) + pay;
      }
      if (kind === "ultimatum" && city && e.ownerOf(city) === to) this.transferCity(city, from);
      this.addMod(from, to, "metDemand");
      this.addMod(to, from, "humiliatedUs");
      e.log(from, `${this.name(to)} ugina się przed naszym żądaniem.`);
      e.log(to, `Ugięliśmy się przed żądaniem ${this.name(from)}.`);
    } else {
      this.addMod(to, from, "refusedDemand");
      this.addGrievance(from, to, "refusedDemand", 60);
      e.log(from, `${this.name(to)} odrzuca nasze żądanie. Mamy powód do wojny.`);
      e.log(to, `Odrzuciliśmy żądanie ${this.name(from)}.`);
    }
  }

  private setEnvoy(f: Id, target: Id, task: EnvoyTask | null): CommandResult {
    if (f === target || !this.engine.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    if (task && !this.contact(f, target)) return { ok: false, reason: "Nie nawiązaliśmy jeszcze kontaktu." };
    if (task && this.hasTrait(target, "noDiplomacy") && task !== "spy") return { ok: false, reason: "Plaga nie przyjmuje posłów." };
    const r = this.rel(f, target);
    if (task && !r.envoy && this.envoysUsed(f) >= this.envoys(f)) return { ok: false, reason: `Wszyscy dyplomaci (${this.envoys(f)}) są zajęci.` };
    if (task) r.envoy = task;
    else delete r.envoy;
    return { ok: true };
  }

  // ------------------------------------------------------------------- war and peace

  declareWar(f: Id, target: Id, cb: Id, goal: Id, targets?: Id[]): CommandResult {
    const r = this.canDeclareWar(f, target, cb, goal, targets);
    if (!r.ok) return r;
    const e = this.engine;
    const def = this.def.casusBelli[cb];
    addBag(e.state.factions[f].resources, def.cost, -1);
    // Treaties that forbid this war are broken: a betrayal.
    for (const p of r.breaks ?? []) {
      this.betray(f, target, this.def.treaties[p.kind]);
      this.dropPact(p);
    }
    const truce = this.truce(f, target);
    if (truce) {
      this.betray(f, target, { betrayal: { trust: 40, reputation: 15, opinion: -40 } });
      this.changeInfamy(f, 15);
      this.state.truces = this.state.truces.filter((t) => t !== truce);
    }
    this.changeInfamy(f, def.infamy * this.senate.infamyFactor(f));
    if (def.reputation) this.changeReputation(f, -def.reputation * this.traitMul(f, "reputationLossMul"));
    if (def.worldOpinion) for (const x of this.contacts(f)) if (x !== target) this.addMod(x, f, "aggressor");
    this.addMod(target, f, "aggressor", cb === "none" ? undefined : -10);
    // The grievance is used up.
    const rel = this.peek(f, target);
    if (rel?.grievances) rel.grievances = rel.grievances.filter((g) => g.cb !== cb);
    const goalTargets = goal === "conquest" ? (targets?.length ? targets : this.claimsOn(f, target).map((c) => c.city)) : undefined;
    const w = this.startWar(f, target, cb, goal, goalTargets);
    this.notify(target, `Wojna: ${this.name(f)}`, `${this.name(f)} wypowiada nam wojnę. Powód: ${def.name}. Cel: ${this.def.warGoals[goal]?.name ?? goal}.`, (r.breaks ?? []).map((p) => `Zerwany układ: ${this.def.treaties[p.kind].name}`));
    // Defenders' allies come: pacts bind them. The attacker's allies are called and may refuse.
    for (const d of this.defenders(target)) if (d !== f && !this.sideOf(w, d) && !this.fed.together(d, f)) this.join(w, d, "defenders", true);
    // The attacker's federation follows by its war law; allies are called and may refuse.
    for (const m of this.fed.warCall(w, f, false)) if (m !== target && !this.sideOf(w, m)) this.join(w, m, "attackers", true);
    for (const a of this.allies(f)) if (a !== target && !this.sideOf(w, a)) this.callToArms(f, a, w);
    this.pullSubjects(w);
    return { ok: true };
  }

  /** Vassals follow their overlords into war. */
  pullSubjects(w: WarState) {
    for (const side of ["attackers", "defenders"] as const) for (const f of [...w[side]]) for (const sub of this.subjectsOf(f)) {
      const p = this.subjectPact(sub)!;
      if (this.subjectTerms(p.kind).followsWars && !this.sideOf(w, sub)) this.join(w, sub, side, true);
    }
  }

  /** Opens a war with no checks and no price: for declareWar, scripted events and the future AI's tests. */
  startWar(f: Id, target: Id, cb: Id = "none", goal: Id = "humiliation", goalTargets?: Id[]): WarState {
    const e = this.engine;
    const def = this.def.casusBelli[cb] ?? this.def.casusBelli.none;
    const w: WarState = {
      id: e.state.nextId++,
      name: `${def.name}: ${this.name(f)} przeciw ${this.name(target)}`,
      attackers: [f],
      defenders: [target],
      cb,
      goal,
      ...(goalTargets ? { targets: goalTargets } : {}),
      start: { ...e.state.date },
      battleScore: 0,
      battles: 0,
      exhaustion: { [f]: 0, [target]: 0 },
      occupied: {},
    };
    this.state.wars.push(w);
    e.log(f, `Wypowiedzieliśmy wojnę ${this.name(target)}. Cel: ${this.def.warGoals[goal]?.name ?? goal}.`);
    e.log(target, `${this.name(f)} wypowiada nam wojnę (${def.name}).`);
    return w;
  }

  /** A joins a war on a side. Defensive joining dissolves treaties with the enemy without blame. */
  join(w: WarState, f: Id, side: "attackers" | "defenders", bound: boolean) {
    if (this.sideOf(w, f)) return;
    const enemies = side === "attackers" ? w.defenders : w.attackers;
    for (const x of enemies) for (const p of this.pactsBetween(f, x)) {
      if (!this.def.treaties[p.kind].peaceOnly) continue;
      if (!bound) this.betray(f, x, this.def.treaties[p.kind]);
      this.dropPact(p);
    }
    w[side].push(f);
    w.exhaustion[f] = 0;
    if (!bound) this.changeReputation(f, 2);
    for (const sub of this.subjectsOf(f)) if (this.subjectTerms(this.subjectPact(sub)!.kind).followsWars && !this.sideOf(w, sub)) this.join(w, sub, side, true);
    const leader = w[side][0];
    this.addMod(leader, f, "honouredCall");
    this.rel(leader, f).favors = this.favors(leader, f) + this.def.rules.callToArmsFavors;
    this.engine.log(f, `Przystępujemy do wojny: ${w.name}.`);
    this.engine.log(leader, `${this.name(f)} staje u naszego boku.`);
  }

  callToArms(caller: Id, ally: Id, w: WarState) {
    if (this.isPlayer(ally)) {
      this.ask({ kind: "callToArms", from: caller, to: ally, war: w.id });
      return;
    }
    const ev = this.evaluateCallToArms(caller, ally, w);
    if (ev.accept) this.join(w, ally, this.sideOf(w, caller)!, false);
    else this.refuseCall(caller, ally);
  }

  private refuseCall(caller: Id, ally: Id) {
    this.addMod(caller, ally, "refusedCall");
    this.rel(caller, ally).trust = Math.max(0, this.trust(caller, ally) - 20);
    this.changeReputation(ally, -3);
    this.engine.log(caller, `${this.name(ally)} nie odpowiada na wezwanie do wojny.`);
    this.engine.log(ally, `Odmówiliśmy ${this.name(caller)} udziału w wojnie.`);
  }

  offerPeace(f: Id, warId: number, terms: PeaceTerm[]): CommandResult & { evaluation?: Evaluation } {
    const r = this.canPeace(f, warId, terms);
    if (!r.ok) return r;
    const w = this.wars().find((x) => x.id === warId)!;
    const other = this.otherLeader(w, f);
    if (this.isPlayer(other)) {
      this.ask({ kind: "peace", from: f, to: other, war: w.id, terms });
      return { ok: true };
    }
    const ev = this.evaluatePeace(f, w, terms);
    if (!ev.accept) return { ok: false, reason: `${this.name(other)} odrzuca pokój (${ev.score}).`, evaluation: ev };
    this.makePeace(w, f, terms);
    return { ok: true, evaluation: ev, reason: `${this.name(other)} przyjmuje pokój.` };
  }

  /** Peace is signed: terms apply, occupied towns not ceded go back, a truce follows. */
  makePeace(w: WarState, proposer: Id, terms: PeaceTerm[]) {
    const e = this.engine;
    const s = this.state;
    const proposerSide = w[this.sideOf(w, proposer)!];
    const receiverSide = this.enemiesIn(w, proposer);
    const receiver = receiverSide[0];
    const lines: string[] = [];
    const ceded = new Set<Id>();
    for (const t of terms) {
      const giver = t.by === "receiver" ? receiver : proposer;
      const taker = t.by === "receiver" ? proposer : receiver;
      const takerSide = t.by === "receiver" ? proposerSide : receiverSide;
      switch (t.kind) {
        case "cede":
          if (t.city) {
            const holder = e.ownerOf(t.city);
            const to = holder && takerSide.includes(holder) ? holder : taker;
            this.transferCity(t.city, to, false, w.occupied[t.city] ?? holder ?? undefined);
            ceded.add(t.city);
            lines.push(`${e.cityById.get(t.city)?.name}: przechodzi do ${this.name(to)}`);
          }
          break;
        case "reparations": {
          const gold = Math.min(Math.max(0, e.state.factions[giver].resources.gold ?? 0), 100 + 20 * e.owned(giver).length);
          e.state.factions[giver].resources.gold -= gold;
          e.state.factions[taker].resources.gold = (e.state.factions[taker].resources.gold ?? 0) + gold;
          lines.push(`Reparacje: ${gold} złota`);
          break;
        }
        case "tribute":
          s.tributes.push({ from: giver, to: taker, share: 0.15, monthsLeft: 60 });
          lines.push("Danina: 15% dochodu złota przez 5 lat");
          break;
        case "humiliate":
          e.state.factions[giver].resources.influence = Math.max(0, (e.state.factions[giver].resources.influence ?? 0) - 50);
          this.changeReputation(giver, -5);
          this.changeReputation(taker, 3);
          this.addMod(giver, taker, "humiliatedUs");
          lines.push(`${this.name(giver)} upokorzony`);
          break;
        case "revokeClaims":
          s.claims[giver] = this.claimsOf(giver).filter((c) => e.ownerOf(c.city) !== taker && !takerSide.includes(e.ownerOf(c.city) ?? ""));
          lines.push("Roszczenia porzucone");
          break;
        case "breakAlliances":
          for (const p of [...this.pactsOf(giver)]) if ((p.kind === "alliance" || p.kind === "defensivePact") && !takerSide.includes(this.partner(p, giver))) this.dropPact(p);
          lines.push("Sojusze zerwane");
          break;
        case "vassalize":
          if (!this.overlordOf(giver) && !this.subjectsOf(giver).length) {
            for (const p of [...this.pactsOf(giver)]) if (p.a !== taker && p.b !== taker && p.kind !== "embassy" && !this.def.treaties[p.kind].subject) this.dropPact(p);
            this.signPact("vassal", taker, giver, true);
            lines.push(`${this.name(giver)} zostaje wasalem ${this.name(taker)}`);
          }
          break;
        case "independence": {
          const sp = this.subjectPact(taker);
          if (sp && sp.a === giver) { this.dropPact(sp); lines.push(`${this.name(taker)} odzyskuje niepodległość`); }
          break;
        }
        case "forcedAccess":
          this.signPact("militaryAccess", giver, taker, true);
          lines.push("Przymusowy dostęp wojskowy");
          break;
      }
    }
    // What was occupied and not ceded goes back.
    for (const [city, owner] of Object.entries(w.occupied)) {
      if (ceded.has(city) || !e.state.factions[owner]) continue;
      if (e.ownerOf(city) !== owner) this.transferCity(city, owner, true);
    }
    for (const a of w.attackers) for (const d of w.defenders) {
      s.truces = s.truces.filter((t) => !((t.a === a && t.b === d) || (t.a === d && t.b === a)));
      s.truces.push({ a, b: d, monthsLeft: this.def.rules.truceMonths });
      this.addMod(a, d, "peaceSigned");
      this.addMod(d, a, "peaceSigned");
    }
    s.wars = s.wars.filter((x) => x !== w);
    for (const f of [...w.attackers, ...w.defenders]) {
      e.log(f, `Pokój: ${w.name} dobiega końca.`);
      this.notify(f, "Pokój zawarty", `${w.name} dobiega końca. Rozejm na ${this.def.rules.truceMonths / 12} lat.`, lines.length ? lines : ["Pokój bez zmian granic"]);
    }
  }

  leaveWar(f: Id, warId: number): CommandResult {
    const w = this.wars().find((x) => x.id === warId);
    if (!w || !this.sideOf(w, f)) return { ok: false, reason: "Nie bierzemy udziału w tej wojnie." };
    if (w.attackers[0] === f || w.defenders[0] === f) return { ok: false, reason: "Przywódca strony kończy wojnę pokojem." };
    const side = this.sideOf(w, f)!;
    const leader = w[side][0];
    w[side] = w[side].filter((x) => x !== f);
    delete w.exhaustion[f];
    for (const [city, owner] of Object.entries(w.occupied)) {
      if (owner === f && this.engine.ownerOf(city) !== f) this.transferCity(city, f, true);
      else if (this.engine.ownerOf(city) === f && owner !== f) this.transferCity(city, owner, true);
      if (owner === f || this.engine.ownerOf(city) === owner) delete w.occupied[city];
    }
    for (const x of this.enemiesIn(w, leader)) this.state.truces.push({ a: f, b: x, monthsLeft: this.def.rules.truceMonths });
    this.addMod(leader, f, "refusedCall");
    this.engine.log(f, `Wycofaliśmy się z wojny: ${w.name}.`);
    this.engine.log(leader, `${this.name(f)} porzuca nas w wojnie.`);
    return { ok: true };
  }

  /** A town changes hands by diplomacy (a peace deal, an ultimatum). */
  transferCity(city: Id, to: Id, returned = false, loser?: Id) {
    const e = this.engine;
    const cs = e.state.cities[city];
    if (!cs) return;
    const holder = cs.owner;
    const old = loser && loser !== to ? loser : holder !== to ? holder : null;
    cs.owner = to;
    e.races.takeOver(city);
    delete cs.governor;
    if (holder && holder !== to && e.state.factions[holder]) e.state.factions[holder].projects = e.state.factions[holder].projects.filter((p) => p.city !== city);
    if (!returned && old) {
      this.addMod(old, to, "tookOurCity");
      (this.state.claims[old] ??= []).push({ city, historicMonths: this.def.rules.historicClaimMonths });
    }
    this.state.claims[to] = this.claimsOf(to).filter((c) => c.city !== city);
    if (cs.level < 1) cs.level = 1;
  }

  answer(f: Id, proposalId: number, accept: boolean): CommandResult {
    const s = this.state;
    const p = s.proposals.find((x) => x.id === proposalId && x.to === f);
    if (!p) return { ok: false, reason: "Ta propozycja już nie obowiązuje." };
    s.proposals = s.proposals.filter((x) => x !== p);
    this.settle(p, accept);
    return { ok: true };
  }

  private settle(p: Proposal, accept: boolean) {
    const e = this.engine;
    switch (p.kind) {
      case "treaty":
        if (!accept) { e.log(p.from, `${this.name(p.to)} odrzuca naszą propozycję.`); return; }
        if (this.canPropose(p.from, p.to, p.treaty!, p.inverse).ok) this.conclude(p.from, p.to, p.treaty!, 0, p.inverse);
        return;
      case "peace": {
        const w = this.wars().find((x) => x.id === p.war);
        if (!w) return;
        if (accept && this.canPeace(p.from, w.id, p.terms ?? []).ok) this.makePeace(w, p.from, p.terms ?? []);
        else e.log(p.from, `${this.name(p.to)} odrzuca pokój.`);
        return;
      }
      case "callToArms": {
        const w = this.wars().find((x) => x.id === p.war);
        if (!w) return;
        if (accept) this.join(w, p.to, this.sideOf(w, p.from)!, false);
        else this.refuseCall(p.from, p.to);
        return;
      }
      case "protection":
        this.resolveDemand(p.from, p.to, "protection", accept);
        return;
      case "tribute":
        this.resolveDemand(p.from, p.to, "tribute", accept, p.gold);
        return;
      case "ultimatum":
        this.resolveDemand(p.from, p.to, "ultimatum", accept, undefined, p.city);
        return;
      case "fedFound": {
        if (!accept) { e.log(p.from, `${this.name(p.to)} nie przystępuje do sojuszu.`); return; }
        const x = p.federation ? this.fed.all().find((y) => y.id === p.federation) : undefined;
        if (x) this.fed.admit(x, p.to);
        else if (p.bloc) this.fed.raise(p.bloc, [p.from, p.to]);
        else if (this.fed.canFound(p.from, p.to, p.allianceType).ok) this.fed.create(p.from, p.to, p.name, p.allianceType);
        return;
      }
      case "fedVote": {
        const x = this.fed.of(p.to);
        if (x?.vote && x.vote.votes[p.to] === undefined) { x.vote.votes[p.to] = accept; this.fed.tally(x); }
        return;
      }
      case "trade":
        if (!accept || !this.engine.trade.conclude(p.from, p.to, p.offer!)) e.log(p.from, `${this.name(p.to)}: do wymiany nie doszło.`);
        return;
    }
  }

  // ------------------------------------------------------------------- mercenaries and mediation

  canHireRaiders(f: Id, band: Id, against: Id): CommandResult {
    if (!this.hasTrait(band, "racketeer") || !this.engine.state.wilds?.camps[band]) return { ok: false, reason: "Ta frakcja nie wynajmuje band." };
    if (!this.contact(f, band)) return { ok: false, reason: "Nie znamy ich obozu." };
    if (against === f || against === band || !this.engine.state.factions[against]) return { ok: false, reason: "Wskaż cel." };
    if (this.engine.state.diplomacy?.hired?.[band]) return { ok: false, reason: "Banda ma już zlecenie." };
    if (!this.engine.wilds.raidTargets(band).some((c) => this.engine.ownerOf(c) === against)) return { ok: false, reason: `Miasta ${this.name(against)} są poza zasięgiem band.` };
    if ((this.engine.state.factions[f].resources.gold ?? 0) < this.def.rules.mercenaryGold) return { ok: false, reason: `Brak złota (${this.def.rules.mercenaryGold}).` };
    return { ok: true };
  }

  hireRaiders(f: Id, band: Id, against: Id): CommandResult {
    const r = this.canHireRaiders(f, band, against);
    if (!r.ok) return r;
    const e = this.engine;
    const gold = this.def.rules.mercenaryGold;
    e.state.factions[f].resources.gold -= gold;
    e.state.factions[band].resources.gold = (e.state.factions[band].resources.gold ?? 0) + gold;
    (this.state.hired ??= {})[band] = against;
    const camp = e.state.wilds!.camps[band];
    camp.nextRaid = Math.min(camp.nextRaid, 1);
    // One in four: the hire leaks out.
    if ((e.state.tick + f.length * 3 + against.length) % 4 === 0) {
      this.addMod(against, f, "hiredBandits");
      this.addGrievance(against, f, "espionage", 60);
      this.notify(against, `${this.name(f)} nasyła bandytów`, `Schwytany bandyta zeznał, kto zapłacił za napad. Mamy powód do wojny.`, []);
    }
    return { ok: true, reason: `${this.name(band)} bierze złoto. Następny napad uderzy w ${this.name(against)}.` };
  }

  /** The band's paid target, used once by the wilds when it picks the next raid. */
  takeHire(band: Id): Id | undefined {
    const h = this.engine.state.diplomacy?.hired;
    const t = h?.[band];
    if (t) delete h![band];
    return t;
  }

  /** A third party offers its good offices: both leaders weigh a white peace, the mediator's word helps. */
  mediationLines(f: Id, w: WarState): { a: Evaluation; d: Evaluation } {
    const extra = (receiver: Id): Line[] => {
      const l: Line[] = [{ label: `Słowo mediatora (${this.name(f)})`, value: Math.round(this.opinion(receiver, f) / 4 + (this.traits(f).includes("mediator") ? 15 : 0)) }];
      return l;
    };
    const mk = (proposer: Id, receiver: Id): Evaluation => {
      const base = this.evaluatePeace(proposer, w, []);
      const lines = [...base.lines, ...extra(receiver)];
      const score = Math.round(lines.reduce((s, l) => s + l.value, 0));
      return { score, lines, accept: score >= 0 };
    };
    return { a: mk(w.defenders[0], w.attackers[0]), d: mk(w.attackers[0], w.defenders[0]) };
  }

  canMediate(f: Id, warId: number): CommandResult {
    const w = this.wars().find((x) => x.id === warId);
    if (!w) return { ok: false, reason: "Nie ma takiej wojny." };
    if (this.sideOf(w, f)) return { ok: false, reason: "Nie można pośredniczyć we własnej wojnie." };
    if (this.def.warGoals[w.goal]?.total) return { ok: false, reason: "Wojny totalnej nie da się zakończyć rozmowami." };
    for (const l of [w.attackers[0], w.defenders[0]]) if (!this.has(f, l, "embassy")) return { ok: false, reason: `Potrzebna ambasada u ${this.name(l)}.` };
    if ((this.engine.state.factions[f].resources.influence ?? 0) < 30) return { ok: false, reason: "Brak wpływów (30)." };
    return { ok: true };
  }

  mediate(f: Id, warId: number): CommandResult {
    const r = this.canMediate(f, warId);
    if (!r.ok) return r;
    const w = this.wars().find((x) => x.id === warId)!;
    this.engine.state.factions[f].resources.influence -= 30;
    const ev = this.mediationLines(f, w);
    const human = [w.attackers[0], w.defenders[0]].find((x) => this.isPlayer(x));
    if (human) {
      this.ask({ kind: "peace", from: this.otherLeader(w, human), to: human, war: w.id, terms: [] });
      return { ok: true, reason: "Pośrednik przekazał propozycję białego pokoju." };
    }
    if (!ev.a.accept || !ev.d.accept) return { ok: false, reason: `Strony nie chcą pokoju (${ev.a.score} / ${ev.d.score}).` };
    this.makePeace(w, w.attackers[0], []);
    for (const l of [w.attackers[0], w.defenders[0]]) this.addMod(l, f, "mediatedPeace");
    this.changeReputation(f, this.def.rules.mediationReputation);
    return { ok: true, reason: "Pokój wynegocjowany." };
  }

  // ------------------------------------------------------------------- hooks from battles and occupation

  /** A battle was fought: it counts in the war between the two. */
  onBattle(rec: BattleRecord) {
    if (rec.winner === undefined) return;
    const a = rec.sides[0].faction, b = rec.sides[1].faction;
    const w = this.warBetween(a, b);
    if (!w) return;
    const winner = rec.sides[rec.winner].faction;
    const losses = rec.losses ?? [0, 0];
    const lost = (i: number) => losses[i] / Math.max(1, rec.sides[i].companies.reduce((s, c) => s + c.men, 0));
    const r = this.def.rules;
    const pts = r.battleScore + 5 * Math.max(lost(1 - rec.winner), 0);
    w.battleScore += w.attackers.includes(winner) ? pts : -pts;
    w.battles++;
    rec.sides.forEach((side, i) => {
      if (w.exhaustion[side.faction] !== undefined) w.exhaustion[side.faction] = Math.min(100, w.exhaustion[side.faction] + losses[i] / 100 * r.exhaustionPerHundredLost);
    });
  }

  /** A town was taken by an army: in a war it is occupied until the peace. */
  onCapture(city: Id, by: Id, from: Id | null) {
    if (!from) return;
    const w = this.warBetween(by, from);
    if (!w) return;
    const original = w.occupied[city];
    if (original === by) delete w.occupied[city]; // liberated
    else if (!original) w.occupied[city] = from;
  }

  /** The player storms a camp of a band he pays: that is breaking the deal. */
  onHostileAct(f: Id, target: Id) {
    const p = this.pact(f, target, "protection", true);
    if (p) {
      this.betray(f, target, this.def.treaties.protection);
      this.dropPact(p);
    }
  }

  // ------------------------------------------------------------------- income

  incomeLines(f: Id): { label: string; bag: ResourceBag }[] {
    const s = this.engine.state.diplomacy;
    if (!s) return [];
    const e = this.engine;
    const lines: { label: string; bag: ResourceBag }[] = [];
    const upkeep: Record<Id, number> = {}, trade: Record<Id, number> = {}, research: Record<Id, number> = {}, migration: Record<Id, number> = {};
    const r = this.def.rules;
    for (const p of s.pacts) {
      if (p.a !== f && p.b !== f) continue;
      const t = this.def.treaties[p.kind];
      const other = this.partner(p, f);
      if (t.shape === "mutual" || p.a === f) addBag(upkeep, t.upkeep, -1);
      if (p.kind === "tradeAgreement") {
        const scale = Math.min(3, 1 + e.owned(other).length / 4) * this.traitMul(f, "tradeMul") * (1 + this.senate.tradeBonus(f));
        addBag(trade, r.tradeIncome, scale);
      }
      if (p.kind === "researchAgreement") {
        const inc = e.state.factions[other]?.income ?? {};
        for (const id of Object.keys(inc)) if (id.startsWith("research") && inc[id] > 0) research[id] = (research[id] ?? 0) + inc[id] * r.researchShare;
      }
      if (p.kind === "migrationPact") addBag(migration, { unity: 1 });
      if (this.def.treaties[p.kind].subject) {
        const terms = this.subjectTerms(p.kind);
        const sub = p.b, lord = p.a;
        const g = Math.round(Math.max(0, e.state.factions[sub]?.income.gold ?? 0) * terms.tributeShare * 10) / 10;
        if (g) lines.push({ label: sub === f ? `Danina lenna dla ${this.name(lord)}` : `Danina lenna od ${this.name(sub)}`, bag: { gold: sub === f ? -g : g } });
        if (terms.researchShare && sub === f) {
          const share: Record<Id, number> = {};
          for (const [k, v] of Object.entries(e.state.factions[lord]?.income ?? {})) if (k.startsWith("research") && v > 0) share[k] = Math.round(v * terms.researchShare * 10) / 10;
          if (Object.keys(share).length) lines.push({ label: `Wiedza opiekuna: ${this.name(lord)}`, bag: share });
        }
      }
      if (p.kind === "protection") {
        const gold = this.protectionGold(p.a);
        lines.push({ label: p.a === f ? `Haracz dla ${this.name(p.b)}` : `Haracz od ${this.name(p.a)}`, bag: { gold: p.a === f ? -gold : gold } });
      }
    }
    if (Object.keys(upkeep).length) lines.push({ label: "Utrzymanie układów", bag: upkeep });
    if (Object.keys(trade).length) lines.push({ label: "Umowy handlowe", bag: trade });
    if (Object.keys(research).length) lines.push({ label: "Wspólne badania", bag: research });
    if (Object.keys(migration).length) lines.push({ label: "Pakty migracyjne", bag: migration });
    lines.push(...this.fed.incomeLines(f), ...this.senate.incomeLines(f));
    const rivals = this.others(f).filter((b) => this.peek(f, b)?.rival).length;
    if (rivals) lines.push({ label: "Rywalizacja", bag: { influence: rivals } });
    for (const t of s.tributes) {
      if (t.from !== f && t.to !== f) continue;
      const g = Math.round(Math.max(0, e.state.factions[t.from]?.income.gold ?? 0) * t.share * 10) / 10;
      if (g) lines.push({ label: t.from === f ? `Danina dla ${this.name(t.to)}` : `Danina od ${this.name(t.from)}`, bag: { gold: t.from === f ? -g : g } });
    }
    return lines;
  }

  protectionGold(payer: Id) {
    return this.def.rules.protectionGold + Math.ceil(this.engine.owned(payer).length / 2);
  }

  /** Towns of factions paying this band are spared. */
  spared(band: Id, city: Id) {
    const owner = this.engine.ownerOf(city);
    return !!owner && !!this.pact(owner, band, "protection", true);
  }

  // ------------------------------------------------------------------- the month

  monthly() {
    const s = this.state;
    const r = this.def.rules;
    const e = this.engine;
    // Notice periods run out.
    for (const p of [...s.pacts]) {
      if (p.endsIn === undefined) continue;
      if (--p.endsIn <= 0) {
        this.dropPact(p);
        const t = this.def.treaties[p.kind];
        e.log(p.a, `Wygasł układ „${t.name}” z ${this.name(p.b)}.`);
        e.log(p.b, `Wygasł układ „${t.name}” z ${this.name(p.a)}.`);
      }
    }
    // Treaties with a faction that is gone end.
    s.pacts = s.pacts.filter((p) => this.alive(p.a) && this.alive(p.b));
    // Shared maps: partners learn what the other's scouts have surveyed.
    for (const p of s.pacts) if (p.kind === "intelSharing") {
      const fa = e.state.factions[p.a], fb = e.state.factions[p.b];
      if (!fa || !fb) continue;
      for (const [x, y] of [[fa, fb], [fb, fa]]) e.learnPlaces(x, y.surveyed);
    }
    // Every pair bound by a treaty keeps a record (trust lives there).
    for (const p of s.pacts) { this.rel(p.a, p.b); this.rel(p.b, p.a); }
    // Relations: modifiers fade, trust moves towards its ceiling, envoys work.
    for (const [k, rel] of Object.entries(s.relations)) {
      const [a, b] = k.split(">");
      if (rel.mods) rel.mods = rel.mods.filter((m) => m.monthsLeft === undefined || --m.monthsLeft > 0);
      if (rel.cooldowns) for (const c of Object.keys(rel.cooldowns)) if (--rel.cooldowns[c] <= 0) delete rel.cooldowns[c];
      if (rel.grievances) rel.grievances = rel.grievances.filter((g) => --g.monthsLeft > 0);
      const cap = this.trustCap(a, b);
      let gain = 0;
      for (const p of this.pactsBetween(a, b)) gain += this.def.treaties[p.kind]?.trustGain ?? 0;
      if (this.peek(b, a)?.envoy === "improve") gain += 0.5;
      gain *= this.traitMul(a, "trustGainMul") * (this.traits(b).includes("mediator") ? 1.25 : 1);
      if (this.atWar(a, b)) rel.trust = Math.max(0, rel.trust - 3);
      else if (rel.trust < cap) rel.trust = Math.min(cap, rel.trust + gain);
      else if (rel.trust > cap) rel.trust = Math.max(cap, rel.trust - r.trustDecay);
      rel.trust = round(rel.trust);
      if (rel.envoy) this.envoyMonth(a, b, rel.envoy);
    }
    // Reputation recovers slowly, infamy fades.
    for (const f of e.state.factionOrder) {
      // A broken word is slowly forgotten; a good name above the start is only earned by deeds.
      const rep = s.reputation[f] ?? r.reputationStart;
      if (rep < r.reputationStart) s.reputation[f] = Math.min(r.reputationStart, rep + r.reputationRecovery);
      const atWar = this.wars().some((w) => this.sideOf(w, f));
      if (s.infamy[f]) s.infamy[f] = Math.max(0, s.infamy[f] - (atWar ? r.infamyDecayWar : r.infamyDecayPeace));
    }
    // Claims on lost towns fade.
    for (const f of Object.keys(s.claims)) {
      s.claims[f] = s.claims[f].filter((c) => {
        if (c.historicMonths === undefined) return e.ownerOf(c.city) !== f;
        return --c.historicMonths > 0 && e.ownerOf(c.city) !== f;
      });
    }
    // Truces, tributes.
    s.truces = s.truces.filter((t) => --t.monthsLeft > 0);
    s.tributes = s.tributes.filter((t) => --t.monthsLeft > 0 && e.state.factions[t.from] && e.state.factions[t.to]);
    // Wars: exhaustion grows; a side with no one left loses.
    for (const w of [...s.wars]) {
      for (const f of [...w.attackers, ...w.defenders]) {
        const occupied = Object.entries(w.occupied).filter(([c, o]) => o === f && e.ownerOf(c) !== f).length;
        // Under the senate's protection of civilians an occupier tires as well.
        const held = this.senate.protectsCivilians(f) ? Object.entries(w.occupied).filter(([c, o]) => o !== f && e.ownerOf(c) === f).length : 0;
        w.exhaustion[f] = Math.min(100, (w.exhaustion[f] ?? 0) + (r.exhaustionPerMonth + (occupied + held) * r.exhaustionPerOccupied) * this.senate.exhaustionFactor(f));
      }
      w.attackers = w.attackers.filter((f) => this.alive(f));
      w.defenders = w.defenders.filter((f) => this.alive(f));
      if (!w.attackers.length || !w.defenders.length) {
        s.wars = s.wars.filter((x) => x !== w);
        for (const f of [...w.attackers, ...w.defenders]) e.log(f, `${w.name}: przeciwnik przestał istnieć. Wojna skończona.`);
      }
    }
    // Proposals run out: silence is a no.
    for (const p of [...s.proposals]) if (--p.monthsLeft <= 0) {
      s.proposals = s.proposals.filter((x) => x !== p);
      this.settle(p, false);
    }
    // Vassals being folded in.
    for (const p of [...s.pacts]) {
      if (p.integrating === undefined) continue;
      if (this.loyalty(p.b) < 40) { p.integrating = undefined; e.log(p.a, `Wcielanie ${this.name(p.b)} wstrzymane: lojalność za niska.`); continue; }
      if (--p.integrating <= 0) this.absorb(p.a, p.b);
    }
    this.fed.monthly();
    this.spy.monthly();
    this.racketMonth();
    this.encounterMonth();
  }

  private envoyMonth(a: Id, b: Id, task: EnvoyTask) {
    const r = this.def.rules;
    if (task === "improve") {
      const rel = this.rel(b, a);
      const mod = rel.mods?.find((m) => m.id === "envoyImprove");
      if (mod) mod.value = Math.min(r.envoyOpinionMax, mod.value + r.envoyOpinionStep);
      else (rel.mods ??= []).push({ id: "envoyImprove", value: r.envoyOpinionStep });
    } else if (task === "smear") {
      this.changeReputation(b, -0.25);
      // Rumours may be traced back: 1 in 20 each month.
      if ((this.engine.state.tick * 31 + a.length * 7 + b.length * 13 + this.engine.state.date.month) % 20 === 0) {
        this.addMod(b, a, "envoyHarm", -30);
        this.addGrievance(b, a, "humiliation", 60);
        delete this.rel(a, b).envoy;
        this.notify(b, `Oszczerstwa ${this.name(a)}`, "Nasi ludzie wykryli, kto szerzy o nas plotki. Mamy powód do wojny.", []);
        this.notify(a, "Dyplomata zdemaskowany", `${this.name(b)} odkryła nasze oszczerstwa.`, []);
      }
    }
  }

  /** Bands that live off protection money send their demands. */
  private racketMonth() {
    const e = this.engine;
    for (const f of e.state.factionOrder) {
      if (!this.hasTrait(f, "racketeer") || !e.state.wilds?.camps[f]) continue;
      const s = this.state;
      const racket = (s.racket ??= {});
      racket[f] = (racket[f] ?? this.def.rules.racketEveryMonths) - 1;
      if (racket[f] > 0) continue;
      racket[f] = this.def.rules.racketEveryMonths;
      const counts = new Map<Id, number>();
      for (const c of e.wilds.raidTargets(f)) {
        const o = e.ownerOf(c);
        if (o && !this.pact(o, f, "protection", true) && !s.proposals.some((p) => p.from === f && p.to === o)) counts.set(o, (counts.get(o) ?? 0) + 1);
      }
      const victim = [...counts.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]?.[0];
      if (!victim) continue;
      if (this.isPlayer(victim)) this.ask({ kind: "protection", from: f, to: victim });
      else this.resolveDemand(f, victim, "protection", this.evaluateDemand(f, victim, "protection").accept);
    }
  }

  notify(f: Id, title: string, text: string, lines: string[]) {
    const fs = this.engine.state.factions[f];
    if (fs) this.engine.wilds.notify(fs, { title, text, lines, button: "Rozumiem" });
  }

  // ------------------------------------------------------------------- for the future AI

  /** Everything an AI needs to weigh its neighbours, in one list (read-only). */
  brief(f: Id) {
    return this.contacts(f).map((b) => ({
      faction: b,
      attitude: this.attitude(f, b),
      opinion: this.opinion(f, b),
      theirOpinion: this.opinion(b, f),
      trust: this.trust(f, b),
      fear: this.fear(f, b),
      powerRatio: this.power(b) / Math.max(1, this.power(f)),
      border: this.border(f, b),
      pacts: this.pactsBetween(f, b).map((p) => p.kind),
      atWar: this.atWar(f, b),
      truce: !!this.truce(f, b),
      casusBelli: this.casusBelli(f, b),
      personality: this.profile(b).ai,
    }));
  }
}
