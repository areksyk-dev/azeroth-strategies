import type { Id } from "./types";

/**
 * Choice events shared by every expedition (scouts in dungeons, ships at sea).
 * A story shows a situation and two or three choices; each choice leads to an outcome with
 * effects, and an outcome may name the next story of a chain. Turning back is not written
 * into the data: every expedition offers it at every story (`retreat` only renames it).
 *
 * `E` is the system's own effect type: the engine only carries effects, it never applies them.
 * Tags and numbers are supplied by the system that runs the expedition (see StoryContext).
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
  /** Further conditions, all of which must hold. */
  when?: StoryConditions;
  /** Never drawn: only reached through an outcome's `next`. */
  chained?: boolean;
  /** Closes an expedition instead of happening on the way. */
  finale?: boolean;
  /** Relative chance to be drawn (default 1). */
  weight?: number;
  /** Label of the way home, when "Zawracamy" does not fit. */
  retreat?: string;
  choices: StoryChoice<E>[];
}

export interface StoryConditions {
  /** Every one of these tags must hold. */
  all?: Id[];
  /** None of these tags may hold. */
  none?: Id[];
  /** Ranges for named numbers. A number the caller does not supply counts as 0. */
  numbers?: Record<Id, { min?: number; max?: number }>;
}

export interface StoryChoice<E> {
  label: string;
  /** What is tested. Missing = the choice always succeeds. */
  check?: StoryCheck;
  /** Hidden unless these hold (a crew member, an upgrade, earlier knowledge). */
  when?: StoryConditions;
  /** One outcome, or several drawn by weight. */
  success: StoryOutcome<E> | StoryOutcome<E>[];
  /** Used when the check fails. */
  failure?: StoryOutcome<E> | StoryOutcome<E>[];
}

export interface StoryCheck {
  /** A skill known to the system that runs the expedition: the caller turns it into a chance. */
  skill?: Id;
  /** Or a plain chance, 0..1. */
  chance?: number;
  /** Added to the chance: 0.15 = easier by 15 percentage points. */
  ease?: number;
  /** Added to the chance per unit of a named number, e.g. { warships: 0.05 }. */
  per?: Record<Id, number>;
}

export interface StoryOutcome<E> {
  text: string;
  effects?: E[];
  /** The next story of the chain. The engine only returns it: the caller decides when to tell it. */
  next?: Id;
  /** The expedition is over and turns home. */
  end?: boolean;
  /** Tags the caller should remember, for later conditions. */
  flags?: Id[];
  weight?: number;
  /** Added to the weight per unit of a named number. The weight never falls below 0. */
  weightPer?: Record<Id, number>;
}
