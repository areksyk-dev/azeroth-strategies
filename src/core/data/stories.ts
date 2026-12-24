import type { Id } from "./types";

/**
 * Choice events shared by every expedition (scouts in dungeons, ships at sea).
 * A story shows a situation and two or three choices; each choice leads to an outcome with
 * effects, and an outcome may lead straight into another story (a chain). Turning back is not
 * written into the data: every expedition offers it at every story.
 *
 * `E` is the system's own effect type: the engine only carries effects, it never applies them.
 */
export interface StoryDef<E> {
  id: Id;
  title: string;
  /** The situation shown above the choices. */
  text: string;
  /** Drawn only where at least one of these tags holds. Missing = anywhere. */
  tags?: Id[];
  /** Belongs to one place only (a dungeon id, a port id…). */
  scope?: Id;
  /** Drawn only on expeditions of this difficulty. */
  minLevel?: number;
  maxLevel?: number;
  /** Never drawn: only reached through an outcome's `next`. */
  chained?: boolean;
  /** Closes an expedition instead of happening on the way. */
  finale?: boolean;
  /** Relative chance to be drawn (default 1). */
  weight?: number;
  choices: StoryChoice<E>[];
}

export interface StoryChoice<E> {
  label: string;
  /** What is tested. Missing = the choice always succeeds. */
  check?: StoryCheck;
  /** Shown only when one of these tags holds (a crew member, an upgrade, earlier knowledge). */
  needs?: Id[];
  /** One outcome, or several drawn by weight. */
  success: StoryOutcome<E> | StoryOutcome<E>[];
  /** Used when the check fails; missing = nothing happens. */
  failure?: StoryOutcome<E> | StoryOutcome<E>[];
}

export interface StoryCheck {
  /** A skill known to the system that runs the expedition. */
  skill: Id;
  /** Added to the chance: 0.15 = easier by 15 percentage points. */
  ease?: number;
}

export interface StoryOutcome<E> {
  text: string;
  effects?: E[];
  /** The next story in the chain, told at once and on top of the planned number of stories. */
  next?: Id;
  /** The expedition is over and turns home. */
  end?: boolean;
  weight?: number;
}

/** What an expedition remembers about its stories. Plain JSON, saved with the game. */
export interface StoryProgress {
  /** The story waiting for a decision. */
  current?: Id;
  /** Stories told on this expedition. */
  told: Id[];
}
