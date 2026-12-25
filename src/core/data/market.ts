import type { Id } from "./types";

/**
 * Trade definitions (public/data/content/market.json): prices, fees and the terms factions ask for.
 * The rules that use them are in src/core/sim/trade.ts. Spec: docs/systems/TRADE.md.
 */
export interface GoodDef {
  /** Usual price of one unit in gold: where the market price returns to. */
  price: number;
  /** How much the market takes in: selling this many units divides the price by e (2.72). */
  depth: number;
  /** Races that have a use for it (FactionDef.race). Missing: everyone. For the others it is only merchandise. */
  usedBy?: Id[];
  /** Never sold to an enemy at war. */
  warGood?: boolean;
}

export interface MarketRules {
  /** Price limits as multiples of the usual price. */
  minPrice: number;
  maxPrice: number;
  /** Share of the way back to the usual price made each month. */
  recovery: number;
  historyMonths: number;
  /** The trader's cut on every purchase and sale, and what lowers it. */
  fee: number;
  feeMin: number;
  feePerMarket: number;
  feeMarketMax: number;
  /** Per size of each sea port held. */
  feePerPort: number;
  feePortMax: number;
  feePerAgreement: number;
  feeAgreementMax: number;
  feeMerchants: number;
  /** What a faction asks on top of the value of what it gives, in percent. */
  margin: {
    base: number;
    max: number;
    badOpinion: number;
    goodOpinion: number;
    goodOpinionMax: number;
    trust: number;
    badReputation: number;
    opposedBloc: number;
    war: number;
    raiders: number;
    tradeAgreement: number;
    merchants: number;
    ties: number;
  };
  /** Below this opinion a faction does not deal with us at all (merchants and raiders still do). */
  refuseOpinion: number;
  /** Below this opinion it does not sell its towns to us. */
  cityMinOpinion: number;
  contractMonths: number[];
  /** Goods promised for later are worth this share of goods in hand. */
  contractDiscount: number;
  /** Missed deliveries in a row that end a contract. */
  contractMaxMissed: number;
  /** Trade ties (0–100) between two factions: gained by the gold value of deals, fading monthly. */
  tiesPerGold: number;
  tiesMaxPerDeal: number;
  tiesDecay: number;
  tiesOpinion: number;
  /** Most entries to a dungeon in one deal. */
  entriesMax: number;
  /** Gear and dungeon entries: what each side counts of their worth. */
  findsBuyer: number;
  findsSeller: number;
  cityYieldMonths: number;
  cityInfluencePrice: number;
  /** Gold a sea port adds to the worth of its town, per size. */
  cityPort: number;
  cityBuyer: number;
  cityBuyerFar: number;
  citySeller: number;
}

export interface MarketDef {
  name: string;
  trader: string;
  desc: string;
  goods: Record<Id, GoodDef>;
  /** Used for any resource without an entry in `goods`. */
  defaultGood: GoodDef;
  untradable: Id[];
  rules: MarketRules;
  /** How factions without a player use the market: sell what piles up, buy what runs out. With less gold than `poor` they sell down to `keepPoor`. */
  ai: { keep: number; sellShare: number; poor: number; keepPoor: number; low: number; buy: number; goldReserve: number; maxBuyPrice: number };
}
