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

export interface HeroSpecDef {
  id: Id;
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
  hire: { gold: number; goldPerLevel: number; offers: number };
}

export interface DelvesDef {
  rules: DelveRulesDef;
  specs: HeroSpecDef[];
  /** Names of people met on the way. Lists by race where the scenario names one. */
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
