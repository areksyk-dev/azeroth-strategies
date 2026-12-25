import type { StoryDef } from "./stories";
import type { Id, ResourceBag } from "./types";
import type { WildEffect } from "./wilds";

/**
 * Dungeon expeditions: parties of five scouts, their gear, and the choice events they meet.
 * Data lives in public/data/content/delves.json, the dungeons themselves in wilds.json;
 * the logic in core/sim/delves.ts. Spec: docs/systems/DELVES.md.
 */

export const HERO_ROLES = ["tank", "healer", "dps"] as const;
export type HeroRole = (typeof HERO_ROLES)[number];
/** A full party: who has to be in it. */
export const PARTY: Record<HeroRole, number> = { tank: 1, healer: 1, dps: 3 };
export const PARTY_SIZE = 5;

export const STATS = ["might", "armor", "vigor", "mending", "cunning", "lore"] as const;
export type Stat = (typeof STATS)[number];
export type StatBag = Partial<Record<Stat, number>>;

/** What a choice can test. Each reads the party's stats in its own way (DelveSystem.skill). */
export const SKILLS = ["fight", "guard", "mend", "sneak", "lore"] as const;
export type Skill = (typeof SKILLS)[number];

export const SLOTS = ["weapon", "offhand", "head", "chest", "hands", "legs", "amulet", "ring", "charm"] as const;
export type Slot = (typeof SLOTS)[number];

export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

export interface GearDef {
  id: Id;
  name: string;
  slot: Slot;
  rarity: Rarity;
  /** Which dungeons give it: about the dungeon's own level. */
  level: number;
  /** Who can wear it. */
  role: HeroRole;
  stats: StatBag;
  /** Only found in this dungeon. */
  dungeon?: Id;
}

/**
 * What a class adds to the whole party. One of a kind: two mages turn back time only once.
 * laststand: a party about to fall keeps `amount` condition, once per run.
 * rescue: when condition drops under 40, `amount` comes back, once per run.
 * trail: the dungeon rests that share shorter. gold: that share more gold. recovery: that share less rest.
 * mending: condition regained after every event. reroll: the first failed check of a run is tried again.
 * pact: goods are never lost, and there is that share more of them. adapt: the weakest skill grows by that share.
 */
export const PERKS = ["laststand", "rescue", "trail", "gold", "recovery", "mending", "reroll", "pact", "adapt"] as const;
export type PerkKind = (typeof PERKS)[number];

export interface HeroClassDef {
  id: Id;
  name: string;
  description: string;
  color: string;
  /** Skills of the whole party this class raises and lowers (rules.classEdge each). */
  strong: Skill[];
  weak: Skill[];
  /** Kind of dungeon (its tags) where the class helps every check, and where it hinders. */
  home: Id;
  dread: Id;
  perk: { name: string; text: string; kind: PerkKind; amount?: number };
}

/** Peoples of Azeroth: which classes they teach and whose scouts they welcome. */
export interface HeroRaceDef {
  id: Id;
  name: string;
  classes: Id[];
  allies: Id[];
}

/** One way to play a class: its role and how its points are spread. */
export interface HeroSpecDef {
  id: Id;
  class: Id;
  name: string;
  role: HeroRole;
  /** Share of the hero's own points in each stat. */
  stats: StatBag;
}

/** Effects of dungeon stories: everything the wilds know, plus what concerns the party. */
export type DelveEffect =
  | WildEffect
  /** Goods to carry home, for a dungeon of level 1; deeper dungeons give more. */
  | { kind: "spoils"; bag: ResourceBag }
  /** Share of the party's condition lost (0..100) or regained. */
  | { kind: "wounds"; amount: number }
  | { kind: "heal"; amount: number }
  /** A piece of gear fit for the dungeon. `unique`: from the dungeon's own finds. */
  | { kind: "gear"; quality?: "fine" | "unique" }
  /** Someone who joins: a scout of the role the realm lacks most, or a general. */
  | { kind: "scout" }
  | { kind: "general" };

export type DelveStory = StoryDef<DelveEffect>;

export interface DelveRulesDef {
  maxLevel: number;
  /** Days between two stories inside. */
  storyDays: [number, number];
  /** Days until a dungeon can be entered again: after a finished run, and after turning back or a defeat. */
  readyDays: { done: number; donePerLevel: number; early: number };
  /** Days a beaten party needs to recover. */
  restDays: { base: number; perLevel: number };
  /** Most stories a chain adds on top of the planned number. */
  chainCap: number;
  /** Change of a party skill for each member whose class is strong or weak in it. */
  classEdge: number;
  /** Change of every chance where a class of the party feels at home, or dreads the place. */
  placeEdge: number;
  hire: { gold: number; goldPerLevel: number; offers: number };
}

export interface DelvesDef {
  rules: DelveRulesDef;
  classes: HeroClassDef[];
  specs: HeroSpecDef[];
  races: HeroRaceDef[];
  /** People of a realm, by faction id, where the scenario does not name its race; others are human. */
  folk: Record<Id, Id>;
  /** Names of people met on the way, by race; `default` is human. */
  names: { default: string[]; [race: string]: string[] };
  items: GearDef[];
  stories: DelveStory[];
}

/** Difficulty bands shown to the player, by dungeon level. */
export const DIFFICULTY = [
  { upTo: 5, name: "Łatwy" },
  { upTo: 11, name: "Średni" },
  { upTo: 18, name: "Trudny" },
  { upTo: 25, name: "Bardzo trudny" },
  { upTo: Infinity, name: "Legendarny" },
] as const;
export const difficultyOf = (level: number) => DIFFICULTY.findIndex((d) => level <= d.upTo);
