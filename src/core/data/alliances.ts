import type { RaceBonus } from "./races";
import type { EthosAxis } from "./diplomacy";
import { PLAIN_BONUSES, RESEARCH_AREAS } from "./research";
import type { Id, ResourceBag } from "./types";

/**
 * Alliances and their senates (public/data/content/alliances.json, docs/systems/ALLIANCES.md).
 * An alliance has a type: what it is for, what its five levels bring and what its senate looks
 * like. The senate passes resolutions, and every resolution gives something at a price.
 */

/** What the share of votes is counted from: points per 100 of each. */
export type WeightSource = "gold" | "power" | "people" | "reputation" | "towns";

export interface ChamberDef {
  /** "Wysoka Rada Przymierza". */
  name: string;
  /** Genitive, for sentences: "uchwały Wysokiej Rady". */
  of: string;
  seat: string;
  description: string;
  /** What a senator is called, plural. */
  senators: string;
  /** Votes every member has whatever its size. */
  equal: number;
  weights: Partial<Record<WeightSource, number>>;
  /** The leader's votes are multiplied. */
  leaderFactor: number;
  /** Delegates (not members of the alliance) vote with this part of their weight. */
  delegateFactor: number;
  /** Share of the votes cast that a motion needs. */
  threshold: number;
  /** The leader may strike down a passed resolution before it takes force. */
  veto?: boolean;
  /** The leader may impose a resolution without a vote. */
  decree?: boolean;
  /** How the leader is challenged: a vote of the members, or a duel (mak'gora). */
  challenge: "vote" | "duel";
  challengeName: string;
  /** Look of the chamber in the panel. */
  style: "crowns" | "horde" | "guild" | "war" | "temple" | "tower" | "throne" | "grove";
}

export interface AlliancePerk {
  name: string;
  /** Every member. */
  bonuses: RaceBonus[];
  /** The leader on top of it. */
  leader?: RaceBonus[];
}

export interface AllianceTypeDef {
  id: Id;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  color: string;
  /** Only realms of this bloc may found it or turn an alliance into it. */
  bloc?: Id;
  needs: AllianceNeed;
  /** Added to the monthly target of cohesion. */
  cohesion: number;
  chamber: ChamberDef;
  /** Five levels, the first at once. */
  perks: AlliancePerk[];
}

/** What the founders must be. */
export type AllianceNeed =
  | { kind: "bloc"; bloc: Id }
  | { kind: "ethos"; axis: EthosAxis; min: number }
  | { kind: "trade" }
  | { kind: "research" }
  | { kind: "power"; ratio: number };

export type SenateEffect =
  /** Opinion of everyone bound, about holders of a trait or a whole bloc. */
  | { kind: "opinionTrait"; trait: Id; value: number }
  | { kind: "opinionBloc"; bloc: Id | "opposed"; value: number }
  /** Opinion of each other. */
  | { kind: "brotherhood"; value: number }
  /** Income of trade agreements. */
  | { kind: "trade"; value: number }
  /** Free passage, and the bound come to each other's defence. */
  | { kind: "commonDefense" }
  /** Members may not attack without a reason. */
  | { kind: "noAggression" }
  /** Infamy of the wars they start, multiplied. */
  | { kind: "infamy"; factor: number }
  /** War exhaustion each month, multiplied. */
  | { kind: "exhaustion"; factor: number }
  /** An occupier tires as well. */
  | { kind: "civilians" }
  /** Added to the dues paid to the common chest. */
  | { kind: "dues"; value: number }
  /** Added to the target of cohesion. */
  | { kind: "cohesion"; value: number }
  /** Aimed at one realm. */
  | { kind: "sanctions"; value: number }
  | { kind: "recognize"; value: number }
  | { kind: "detente"; value: number }
  | { kind: "censure"; value: number }
  /** Done once, never in force. */
  | { kind: "mobilize" }
  | { kind: "aid"; share: number };

export type TargetRule = "outsider" | "opposed" | "member" | "defiant" | "enemy";

export interface SenateResolutionDef {
  id: Id;
  /** Resolutions of one line replace each other: the second step needs the first. */
  line: Id;
  tier: number;
  name: string;
  description: string;
  /** Only for these alliance types (none: for all). */
  types?: Id[];
  target?: TargetRule;
  gains: RaceBonus[];
  costs: RaceBonus[];
  /** Each month from every realm bound by it: negative is paid. */
  monthly?: ResourceBag;
  effects?: SenateEffect[];
  /** How realms lean: points per step on an axis of ideology, points per trait. */
  ethos?: Partial<Record<EthosAxis, number>>;
  traits?: Record<Id, number>;
}

export interface LawOption {
  id: Id;
  name: string;
  desc: string;
  /** Added to the cohesion the alliance drifts towards. */
  cohesion?: number;
  /** Added to the share of gold income paid into the chest. */
  dues?: number;
  /** How the senate weighs votes under this law. */
  votes?: "equal" | "power";
  /** For every member. */
  bonuses?: RaceBonus[];
  ethos?: Partial<Record<EthosAxis, number>>;
  traits?: Record<Id, number>;
}

/** A standing rule of an alliance its members can change; the first option is the one it starts with. */
export interface LawDef {
  id: Id;
  name: string;
  options: LawOption[];
}

export interface AlliancesDef {
  rules: {
    foundCost: ResourceBag;
    /** Experience an alliance needs for each level. */
    levels: number[];
    /** Cohesion above this gives experience each month, below it takes. */
    experienceAt: number;
    experiencePer: number;
    /** The alliance changes its type: the cost, and the level it loses. */
    reformCost: ResourceBag;
    motionCost: ResourceBag;
    maxMotions: number;
    voteMonths: number;
    recessMonths: number;
    /** A passed resolution takes force after these months; the leader may veto it till then. */
    promulgateMonths: number;
    /** Before a step can be taken back. */
    settledMonths: number;
    /** A rejected motion may not come back sooner. */
    rejectedMonths: number;
    lobbyCost: ResourceBag;
    lobbyValue: number;
    vetoCost: ResourceBag;
    vetoCohesion: number;
    decreeCost: ResourceBag;
    decreeCohesion: number;
    decreeEveryMonths: number;
    challengeCost: ResourceBag;
    challengeEveryMonths: number;
    /** A leader who won a challenge keeps the seat this long, whoever is stronger. */
    mandateMonths: number;
    /** Cohesion lost for each resolution someone openly breaks. */
    defianceCohesion: number;
    defianceOpinion: number;
    /** A realm votes no at or below minus this, yes at or above it. */
    conviction: number;
    /** What it takes to move a realm from the way things are. */
    inertia: number;
    /** Changing a law: the price of the motion, and how long the law then rests. */
    lawCost: ResourceBag;
    lawWaitMonths: number;
    /** Help from the chest: the least it must hold, and how often it may be sent. */
    aidChest: number;
    aidEveryMonths: number;
    delegateOpinion: number;
  };
  types: AllianceTypeDef[];
  lines: { id: Id; name: string; icon: string }[];
  resolutions: SenateResolutionDef[];
  laws: LawDef[];
}

/** Mistakes in the data, in words (empty: all is well). */
export function checkAlliances(def: AlliancesDef, resources: Id[], traits: Id[], blocs: Id[]): string[] {
  const out: string[] = [];
  const targets = new Set<string>([...PLAIN_BONUSES, ...RESEARCH_AREAS.map((f) => `research:${f}`), ...resources.map((r) => `yield:${r}`)]);
  const bonuses = (where: string, list: RaceBonus[] | undefined) => {
    for (const b of list ?? []) if (!targets.has(b.target) || !b.amount) out.push(`${where}: zła premia ${b.target}`);
  };
  const types = new Set(def.types.map((t) => t.id)), lines = new Set(def.lines.map((l) => l.id));
  if (def.rules.levels.length !== 5) out.push("Sojusz ma pięć poziomów.");
  for (const t of def.types) {
    if (t.perks.length !== 5) out.push(`${t.id}: potrzeba pięciu poziomów`);
    if (t.bloc && !blocs.includes(t.bloc)) out.push(`${t.id}: nieznany blok ${t.bloc}`);
    for (const p of t.perks) { bonuses(t.id, p.bonuses); bonuses(t.id, p.leader); }
  }
  const seen = new Set<string>();
  for (const r of def.resolutions) {
    if (seen.has(r.id)) out.push(`${r.id}: powtórzone id`);
    seen.add(r.id);
    if (!lines.has(r.line)) out.push(`${r.id}: nieznany dział ${r.line}`);
    for (const t of r.types ?? []) if (!types.has(t)) out.push(`${r.id}: nieznany typ sojuszu ${t}`);
    for (const t of Object.keys(r.traits ?? {})) if (!traits.includes(t)) out.push(`${r.id}: nieznana cecha ${t}`);
    for (const id of Object.keys(r.monthly ?? {})) if (!resources.includes(id)) out.push(`${r.id}: nieznany surowiec ${id}`);
    bonuses(r.id, r.gains); bonuses(r.id, r.costs);
    if (r.tier > 1 && !def.resolutions.some((x) => x.line === r.line && x.tier === r.tier - 1)) out.push(`${r.id}: brak poprzedniego kroku`);
    // Something for something: a standing law always has both sides.
    if (!r.target && (!r.gains.length && !r.effects?.length || !r.costs.length && !Object.values(r.monthly ?? {}).some((v) => v! < 0))) out.push(`${r.id}: uchwała musi coś dawać i coś kosztować`);
  }
  for (const law of def.laws) {
    if (law.options.length < 2) out.push(`${law.id}: prawo potrzebuje dwóch opcji`);
    for (const o of law.options) {
      bonuses(`${law.id}.${o.id}`, o.bonuses);
      for (const t of Object.keys(o.traits ?? {})) if (!traits.includes(t)) out.push(`${law.id}: nieznana cecha ${t}`);
    }
  }
  return out;
}
