import type { Id, ResourceBag } from "./types";

/**
 * The wilds: everything on the map that is not a playable realm.
 *  - rare monsters lairing at cities (hostile ones block claims, neutral ones only roam),
 *  - events (Stellaris-like pop-ups) rolled when a monster is slain or a place is surveyed,
 *  - dungeons: places scout parties explore, with their own scenes (rules in core/sim/delves.ts),
 *  - rules for nomadic factions (bandits): one camp, no territory, raids on nearby towns.
 * Data lives in public/data/content/wilds.json; the logic in core/sim/wilds.ts.
 */

/** What an event or a dungeon scene does. */
export type WildEffect =
  /** One-time gain (or loss, with negative numbers). */
  | { kind: "resources"; bag: ResourceBag }
  /** A permanent extra deposit in the city where it happened (needs the usual building to be worked). */
  | { kind: "deposit"; bag: ResourceBag }
  /** A realm-wide monthly bonus for a number of months. */
  | { kind: "modifier"; name: string; income: ResourceBag; months: number }
  /** A technology card becomes available to research. */
  | { kind: "tech"; id: Id }
  /** Experience for the leader of the party that was there. */
  | { kind: "xp"; amount: number };

export interface WildEventDef {
  id: Id;
  title: string;
  /** The story shown in the pop-up. */
  text: string;
  /** Label of the pop-up's button. */
  button?: string;
  effects: WildEffect[];
}

/** What a monster looks like on the map: the glyph of its icon. */
export type MonsterKind = "beast" | "humanoid" | "undead" | "construct" | "aquatic" | "elemental" | "spider" | "dragonkin" | "demon";

export interface MonsterDef {
  id: Id;
  name: string;
  kind: MonsterKind;
  /** The city it lairs at. */
  city: Id;
  /**
   * Hostile (red) monsters fall on every army that arrives and block outposts and settlers;
   * neutral (yellow) ones only live there until somebody attacks them.
   */
  hostile: boolean;
  /** A neutral that can turn red: when somebody settles next door or attacks it and loses. */
  turns?: boolean;
  /** Army power (Engine.armyPower) needed to slay it. */
  strength: number;
  description: string;
  /** Short events written for this monster, told now and then instead of a story with choices. */
  events: Id[];
  /**
   * A lesser enemy: it attacks every army that enters, leaves small spoils and comes back while
   * nobody claims the land. Without it: a single boss, which has to be attacked and dies for good.
   */
  pack?: boolean;
  /** Names of its two kinds of guards, when they are not the usual ones of its kind. */
  guards?: [string, string];
}

/** A scene that can only happen in this dungeon. Expeditions draw their stories from these and from the shared pool. */
export interface DigStageDef {
  id: Id;
  /** 1 = entrance … 4 = heart of the dungeon: deeper scenes hurt more when they go wrong. */
  phase: number;
  title: string;
  text: string;
  /** Closes an expedition: the dungeon's strongest foes. The number is their strength, kept for reference. */
  raid?: number;
  /** Days from the time of dig sites; not used any more. */
  days?: number;
  effects: WildEffect[];
}

export interface DungeonDef {
  id: Id;
  name: string;
  city: Id;
  description: string;
  /** Party level it is meant for, 1..30. */
  level: number;
  /** Stories told on one expedition, 3..15. */
  stories: number;
  /** What kind of place it is: picks stories from the shared pool. */
  tags: Id[];
  /** Gold one entry is worth in a deal. */
  value: number;
  stages: DigStageDef[];
}

export interface BanditRulesDef {
  /** Raids reach towns at most this many roads from the camp. */
  raidRange: number;
  /** Months between two raids of one band. */
  raidEveryMonths: number;
  /** Share of the victim's gold and food carried away. */
  lootShare: number;
  /** Most of each resource one raid can carry. */
  lootCap: number;
  /** A plundered town works at this share of its output... */
  plunderOutput: number;
  /** ...for this many months. */
  plunderMonths: number;
  /** Army power of a raiding band at the start. */
  raiderStrength: number;
  /** Army power of a camp's defenders at the start. */
  campStrength: number;
  /** Power a band gains with every successful raid. */
  growth: number;
  /** Event when a camp is destroyed. */
  campEvent?: Id;
}

export interface WildsDef {
  /** Chance that surveying a city triggers one of `surveyEvents` (besides the anomaly roll). */
  surveyEventChance: number;
  surveyEvents: Id[];
  events: WildEventDef[];
  monsters: MonsterDef[];
  dungeons: DungeonDef[];
  bandits: BanditRulesDef;
}
