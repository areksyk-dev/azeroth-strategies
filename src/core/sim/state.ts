import type { Id, ResourceBag } from "../data/types";

export const SAVE_SCHEMA_VERSION = 5;

export interface GameDate {
  year: number;
  month: number; // 1-based
  day: number; // 1-based
}

export type ProjectKind = "survey" | "outpost" | "upgrade" | "station" | "scout" | "builder";

export interface Project {
  id: number;
  kind: ProjectKind;
  region: Id;
  daysLeft: number;
  daysTotal: number;
  /** Target outpost level for "upgrade". */
  level?: number;
  /** The site (settlement id) for "station". */
  site?: Id;
  /** The builder party doing the work: construction only advances while it stands at the site. */
  builder?: number;
}

export type UnitKind = "scout" | "builder";

/** A small party sent out by a faction (M2: scouts; armies later). Moves along roads, region to region. */
export interface Unit {
  id: number;
  faction: Id;
  kind: UnitKind;
  name: string;
  /** The region it stands in (or has just left, while on a leg). */
  at: Id;
  /** Regions still to visit after `at` (or after the end of the current leg). */
  route: Id[];
  /** The road it is walking now. */
  leg?: { road: Id; from: Id; to: Id; daysLeft: number; daysTotal: number };
}

export interface FactionState {
  id: Id;
  resources: Record<Id, number>;
  /** Last computed monthly balance per resource (for the top bar). */
  income: Record<Id, number>;
  surveyed: Id[];
  projects: Project[];
}

export interface RegionState {
  owner: Id | null;
  outpost: number; // 0 = none, 1..6 = level
}

export interface LogEntry {
  date: GameDate;
  faction: Id | null;
  text: string;
  region?: Id;
}

/** Everything that changes during a campaign. Plain JSON: saved as-is. */
export interface GameState {
  saveVersion: number;
  worldId: Id;
  worldDataVersion: number;
  scenarioId: Id;
  tick: number;
  date: GameDate;
  rng: number;
  nextId: number;
  player: Id;
  factions: Record<Id, FactionState>;
  /** Fixed iteration order (scenario order) for determinism. */
  factionOrder: Id[];
  regions: Record<Id, RegionState>;
  units: Unit[];
  /** Population of the main town of each owned subregion (M2). */
  pop: Record<Id, number>;
  /** Stations (sub-outposts) at sites: settlement id -> owning faction. */
  stations: Record<Id, Id>;
  log: LogEntry[];
}

export function addBag(target: Record<Id, number>, bag: ResourceBag, mul = 1) {
  for (const [k, v] of Object.entries(bag)) target[k] = (target[k] ?? 0) + (v ?? 0) * mul;
}

export function canAfford(have: Record<Id, number>, cost: ResourceBag): boolean {
  return Object.entries(cost).every(([k, v]) => (have[k] ?? 0) >= (v ?? 0));
}

