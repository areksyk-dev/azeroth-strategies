import type { Id, ResourceBag } from "./types";

/** What can wake a sleeping power. */
export type WakeSign = "foreignTown" | "foreignArmy" | "foreignMines" | "strongNeighbour" | "rivalGreat" | "weakKin" | "demons";

/** What the sleeping powers ask and give (public/data/content/powers.json). */
export interface PowerTask {
  title: string;
  text: string;
  kind: "deliver" | "slay" | "towns" | "power" | "outpost";
  /** Resources for "deliver", a number for the rest. */
  amount: number | ResourceBag;
  trust: number;
  reward: ResourceBag;
}

export interface PowersDef {
  rules: {
    startTrust: { heir: number; bloc: number; other: number };
    /** Trust at which each favour opens. */
    levels: { trade: number; aid: number; unique: number; protect: number };
    loan: { gold: number; repay: number; months: number };
    mercenaries: { cost: ResourceBag; wage: number; months: number; level: number };
    unique: { cost: ResourceBag; level: number; max: number };
    protect: { months: number; rest: number };
    demand: { first: number; every: number; answer: number; tribute: number; accept: number; refuse: number; share: number; repelled: number };
    /** How much every further round of tasks asks for on top. */
    repeatGrowth: number;
    /** The three ways to take a power over. */
    succession: {
      inherit: { trust: number; keepArmies: number };
      coup: { trust: number; cost: ResourceBag; months: number; keepArmies: number; popLoss: number; siegeDays: number };
      conquest: { force: number; loot: ResourceBag };
      spoils: { research: number; guardChance: number };
      /** The great tasks before an inheritance, in order. */
      great: PowerTask[];
    };
    awakening: {
      /** No power wakes in this campaign year or earlier. */
      notBefore: number;
      /** How many roads from the seat count as its borders. */
      hops: number;
      neighbourForce: number;
      greatTowns: number;
      weakKin: number;
      answer: number;
      hoard: ResourceBag;
      tribute: { share: number; months: number };
      extraArmies: number;
      recruitMonths: number;
      rebuildMonths: number;
      guard: number;
      titans: { notBefore: number; profiles: [Id, Id] };
    };
  };
  /** Keyed by the power's diplomatic profile. */
  powers: Record<Id, { unique: Id; tasks: PowerTask[]; wake: WakeSign[] }>;
}
