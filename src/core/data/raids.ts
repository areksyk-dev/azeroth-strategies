import type { StoryDef } from "./stories";
import type { ContentDef, Id, ResourceBag } from "./types";
import type { DungeonDef, MonsterKind } from "./wilds";

/**
 * Raids: great strongholds that only armies can take (docs/systems/RAIDS.md). Data lives in
 * public/data/content/raids.json, written from the sheets in scripts/raids; the rules in core/sim/raids.ts.
 */

export type RaidDifficulty = "normal" | "heroic";

/**
 * Bonuses of trophies and artifacts, as shares (0.1 = +10%) unless noted. The research targets
 * (yield:gold, output:barracks, research:magic, training, growth, armyCapacity, militaryCapacity…) and:
 *  - war: battle strength of the realm's troops,  - march: speed of armies,
 *  - refill: monthly recovery of companies,       - upkeep: cost of armies (0.2 = 20% less),
 *  - raid: battle strength inside raids only,     - xp: experience of companies.
 */
export type RaidBonuses = Record<string, number>;

export interface TrophyDef {
  id: Id;
  name: string;
  text: string;
  bonuses?: RaidBonuses;
  /** Fixed monthly income while on display. */
  income?: ResourceBag;
}

export interface RaidBossDef {
  id: Id;
  name: string;
  kind: MonsterKind;
  /** What the army sees at the door. */
  text: string;
  /** What the hall looks like after the fight. */
  fall: string;
  /** Every boss but the last may leave a trophy for the realm's gallery. */
  trophy?: TrophyDef;
}

export interface ArtifactDef {
  id: Id;
  name: string;
  text: string;
  /** What it gives just by being held. */
  passive: { bonuses?: RaidBonuses; income?: ResourceBag };
  /** The great power, once invoked: for `months`, then it sleeps until `cooldown` months have passed since. */
  active: { name: string; bonuses?: RaidBonuses; income?: ResourceBag; months: number };
  cost: ResourceBag;
  cooldown: number;
}

export interface RaidDef {
  id: Id;
  name: string;
  city: Id;
  /** Picks the look of the raid window and of the battlefield. */
  theme: "fire" | "dragon" | "jungle" | "sand" | "tower" | "sun" | "time" | "temple" | "hive" | "cave";
  tagline: string;
  description: string;
  /** Suggested army power for the first boss on Normal. */
  power: number;
  /** Companies that fit inside at one time: the smaller old raids take a smaller army. */
  room: number;
  /** Names of the two kinds of guards around every boss. */
  guards: [string, string];
  bosses: RaidBossDef[];
  artifacts: ArtifactDef[];
}

/** What a raid event does. */
export type RaidEffect =
  | { kind: "loot"; bag: ResourceBag }
  | { kind: "modifier"; name: string; income: ResourceBag; months: number }
  /** Share of the missing soldiers of standing companies that come back. */
  | { kind: "heal"; share: number }
  /** Share of every company's soldiers lost. */
  | { kind: "hurt"; share: number }
  /** The next boss: 0.1 = weaker by a tenth, negative = stronger. */
  | { kind: "weaken"; share: number }
  /** The army fights this much better against the next boss. */
  | { kind: "might"; share: number }
  /** Days gained (negative) or lost on the way. */
  | { kind: "days"; amount: number }
  /** Experience for every company and the generals. */
  | { kind: "xp"; amount: number }
  | { kind: "item"; rarity?: "rare" }
  | { kind: "relic" }
  | { kind: "scout" };

/** Scope: "<raid id>:<n>", told on the way to boss n (0 = the way to the first one). */
export type RaidStory = StoryDef<RaidEffect> & { scope: Id };

export interface GalleryDef {
  name: string;
  place: string;
  text: string;
}

export interface RaidRules {
  /** Heroic bosses are this many times stronger. */
  heroic: number;
  /** Every boss is stronger than the last by a share rolled from this range. */
  growth: [number, number];
  /** Months until a raid fills again, rolled at the first entry. */
  renewal: [number, number];
  /** Days of the way to a boss's door, and events told on it. */
  passageDays: [number, number];
  passageEvents: [number, number];
  /** Days to walk back to where the army stopped last time. */
  returnDays: number;
  /** Reinforcements allowed for every company lost. */
  reinforce: number;
  /** Chance of a trophy from a boss that is not the last. */
  trophyChance: Record<RaidDifficulty, number>;
  /** Share of the fallen of standing companies that are only wounded, after a won battle. */
  woundedReturn: number;
  /** A beaten army leaves the boss with this share of the wounds it dealt. */
  woundsKept: number;
  /** A camp: its days, the food per company, the share of missing soldiers healed, how many on one way. */
  camp: { days: number; food: number; heal: number; limit: number };
  /** Room in the gallery at the start and at most; every raid cleared adds one. */
  gallery: [number, number];
}

export interface RaidsDef {
  rules: RaidRules;
  /** Scout dungeons these raids stand in place of. */
  replaces: Id[];
  raids: RaidDef[];
  stories: RaidStory[];
  /** Where each realm shows its trophies; "default" for the rest. */
  galleries: Record<Id, GalleryDef>;
}

export const RAID_DIFFICULTIES: Record<RaidDifficulty, string> = { normal: "Normal", heroic: "Heroic" };

/** Dungeons left for scout parties. */
export const scoutDungeons = (content: ContentDef): DungeonDef[] =>
  (content.wilds?.dungeons ?? []).filter((d) => !content.raids?.replaces.includes(d.id));

/** Every bonus key a trophy or an artifact may use, besides the ones with an id after a colon. */
export const RAID_BONUS_KEYS = ["war", "march", "refill", "upkeep", "raid", "xp", "training", "growth", "construction", "housing", "claim", "armyCapacity", "militaryCapacity"];
