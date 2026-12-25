import type { Id, ResourceBag } from "./types";

/**
 * Diplomacy definitions (public/data/content/diplomacy.json). Everything that is a number or a
 * piece of lore lives in the data: the engine (src/core/sim/diplomacy.ts) only knows the rules.
 * Spec: docs/systems/DIPLOMACY.md.
 */

/** The ideology axes of the GDD (17): each faction sits between −2 and +2 on each. */
export type EthosAxis = "militarism" | "tradition" | "openness" | "authority" | "spirituality" | "nature";

export type TreatyKind =
  | "embassy" | "nonAggression" | "tradeAgreement" | "researchAgreement" | "militaryAccess"
  | "defensivePact" | "alliance" | "guarantee" | "migrationPact" | "intelSharing" | "protection"
  | "vassal" | "protectorate" | "tributary";

export type OneSidedAction =
  | "gift" | "insult" | "denounce" | "rival" | "unrival" | "embargo" | "unembargo" | "closeBorders" | "openBorders" | "apologize"
  | "claim" | "dropClaim" | "demandTribute" | "ultimatum";

export interface TraitEffects {
  /** Betrayals cost this many times the usual reputation. */
  reputationLossMul?: number;
  trustGainMul?: number;
  trustCapAdd?: number;
  /** Takes no part in diplomacy at all (the Scourge). */
  noDiplomacy?: boolean;
  /** The only treaties it ever signs. */
  onlyTreaties?: TreatyKind[];
  /** Acceptance bonus or malus per treaty it is offered. */
  accept?: Partial<Record<TreatyKind, number>>;
  /** Income of its trade agreements, multiplied. */
  tradeMul?: number;
  /** Wars against it never end in peace. */
  totalWar?: boolean;
  infamyMul?: number;
  /** How much ideology matters to it (1 = normal). */
  ethosWeight?: number;
  /** It demands protection money from its neighbours. */
  racketeer?: boolean;
  /** Everyone may wage war on it with the "outlaws" casus belli. */
  outlaw?: boolean;
  /** Opinion it has of others by what they are. */
  opinionOf?: { bloc?: Id; trait?: Id; tag?: Id; atWarWithTrait?: Id; value: number; reason: string }[];
  /** Covert operations succeed this many times more often. */
  opsMul?: number;
  /** Its agents are caught this many times as often. */
  detectMul?: number;
}

export interface TraitDef {
  name: string;
  desc: string;
  effects: TraitEffects;
}

/** Hints for the future AI (Arek builds it): 0..1 each. The engine itself never reads them. */
export interface AiPersonality {
  aggression: number;
  honor: number;
  greed: number;
  caution: number;
  loyalty: number;
}

export interface ProfileDef {
  name: string;
  bloc: Id;
  desc: string;
  leader?: string;
  ethos: Partial<Record<EthosAxis, number>>;
  traits: Id[];
  ai: AiPersonality;
}

export interface BlocDef {
  name: string;
  desc: string;
  color: string;
  /** Blocs that stand against this one. */
  opposes?: Id[];
  /** A bloc that is a federation from the start when two of its members are in play. */
  federation?: { name: string; succession: Succession; warVote: WarVote; centralization: number; leaderTag?: Id };
}

export type Succession = "strongest" | "rotation" | "fixed";
export type WarVote = "leader" | "majority" | "unanimous";

export interface SubjectTermsDef {
  /** Share of the subject's gold income paid to the overlord. */
  tributeShare: number;
  /** Share of the overlord's research the subject gets. */
  researchShare: number;
  /** The subject joins the overlord's wars. */
  followsWars: boolean;
  /** The subject keeps its own foreign policy. */
  ownTreaties: boolean;
  loyaltyBase: number;
}

export interface OperationDef {
  name: string;
  desc: string;
  cost: ResourceBag;
  /** Spy network needed in the target. */
  network: number;
  months: number;
  difficulty: number;
  /** Base chance to be caught. */
  detection: number;
}

export interface ResolutionDef {
  name: string;
  desc: string;
  effect: "opinion" | "commonDefense" | "trade" | "civilians" | "sanctions" | "magic" | "recognize";
  /** For "opinion": "trait:<id>" whose holders it is about. */
  target?: string;
  needsTarget?: boolean;
  value: number;
  /** How factions lean: "trait:<id>", "bloc:<id>" or "*" → weight. */
  prefer: Record<string, number>;
}

export interface LoreRelationDef {
  /** A profile tag, or "bloc:<id>", or "*" for everyone. */
  a: Id;
  b: Id;
  opinion: number;
  reason: string;
  /** Both ways (default) or only a→b. */
  oneWay?: boolean;
}

export interface TreatyDef {
  name: string;
  desc: string;
  icon: string;
  /** "mutual" treaties bind both alike; "directed" ones have a giver and a receiver. */
  shape: "mutual" | "directed";
  /** Part of the subject treaties (stage 2): overlord first, subject second. */
  subject?: boolean;
  minTrust: number;
  minOpinion: number;
  /** Influence paid once when signed. */
  cost: ResourceBag;
  /** Paid every month by each signatory (directed: by the first). */
  upkeep: ResourceBag;
  /** Raises the ceiling trust can grow to between the two. */
  trustCap: number;
  /** Trust gained each month while it holds. */
  trustGain: number;
  /** Opinion each side has of the other while it holds. */
  opinion: number;
  /** Months of notice to end it honourably. */
  noticeMonths: number;
  /** What tearing it up at once costs the one who does it. */
  betrayal: { trust: number; reputation: number; opinion: number };
  /** Base acceptance before anything else is counted. */
  acceptBase: number;
  requires?: TreatyKind[];
  excludes?: TreatyKind[];
  /** Cannot be held with someone you are at war with (it breaks when war is declared). */
  peaceOnly: boolean;
}

export interface ActionDef {
  name: string;
  desc: string;
  cost: ResourceBag;
  /** Months before it can be used again on the same faction. */
  cooldown: number;
  /** Opinion modifier given to the target. */
  modifier?: Id;
  infamy?: number;
  reputation?: number;
}

export interface OpinionModifierDef {
  name: string;
  value: number;
  /** Months it lasts (none: until removed). */
  months?: number;
  /** Stacks up to this many times. */
  stack?: number;
}

export interface CasusBelliDef {
  name: string;
  desc: string;
  goals: Id[];
  /** Influence to declare war with it. */
  cost: ResourceBag;
  infamy: number;
  /** Reputation lost when it is used. */
  reputation: number;
  /** Opinion of the target's friends and of everyone who sees it ("napaść bez powodu"). */
  worldOpinion?: number;
}

export interface WarGoalDef {
  name: string;
  desc: string;
  /** War score the attacker needs to force it. */
  score: number;
  /** A war with it never ends in a negotiated peace (Scourge). */
  total?: boolean;
}

export interface PeaceTermDef {
  name: string;
  desc: string;
  /** War score it costs (per city where it applies). */
  cost: number;
}

export interface DiplomacyRules {
  trustCapBase: number;
  trustDecay: number;
  reputationStart: number;
  reputationMax: number;
  reputationRecovery: number;
  infamyDecayPeace: number;
  infamyDecayWar: number;
  envoys: number;
  envoyOpinionStep: number;
  envoyOpinionMax: number;
  truceMonths: number;
  claimRange: number;
  claimCost: ResourceBag;
  claimCostPerLevel: number;
  historicClaimMonths: number;
  grievanceMonths: number;
  proposalMonths: number;
  exhaustionPerMonth: number;
  exhaustionPerOccupied: number;
  exhaustionPerHundredLost: number;
  battleScore: number;
  cityScore: number;
  cityScorePerLevel: number;
  tradeIncome: ResourceBag;
  researchShare: number;
  protectionGold: number;
  racketEveryMonths: number;
  giftFavorGold: number;
  favorAccept: number;
  callToArmsFavors: number;
  intel: { base: number; neighbour: number; embassy: number; intelSharing: number; alliance: number; war: number };
  intelLevels: { opinion: number; economy: number; treaties: number; armies: number };
  integrateAfterMonths: number;
  integrateLoyalty: number;
  integrateMonths: number;
  integrateCost: ResourceBag;
  federationFoundCost: ResourceBag;
  federationVoteMonths: number;
  federationBudgetShare: number[];
  federationCentralizeCost: ResourceBag;
  councilFoundCost: ResourceBag;
  councilMinMembers: number;
  councilVoteMonths: number;
  networkGrowth: number;
  networkDecay: number;
  mercenaryGold: number;
  mediationReputation: number;
}

export interface DiplomacyDef {
  rules: DiplomacyRules;
  ethos: { id: EthosAxis; name: string; low: string; high: string }[];
  blocs: Record<Id, BlocDef>;
  traits: Record<Id, TraitDef>;
  profiles: Record<Id, ProfileDef>;
  lore: LoreRelationDef[];
  /** How a campaign begins, by profile: sworn enemies (rivals of each other, not at war yet) and full allies. */
  start?: { rivals: [Id, Id][]; allies: [Id, Id][] };
  modifiers: Record<Id, OpinionModifierDef>;
  treaties: Record<TreatyKind, TreatyDef>;
  actions: Record<OneSidedAction, ActionDef>;
  casusBelli: Record<Id, CasusBelliDef>;
  warGoals: Record<Id, WarGoalDef>;
  peaceTerms: Record<Id, PeaceTermDef>;
  subjects: Record<"vassal" | "protectorate" | "tributary", SubjectTermsDef>;
  federationLevels: { level: number; name: string; desc: string }[];
  federationLaws: { succession: Record<Succession, string>; warVote: Record<WarVote, string> };
  operations: Record<Id, OperationDef>;
  resolutions: Record<Id, ResolutionDef>;
}
