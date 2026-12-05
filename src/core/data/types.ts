/**
 * Data model for everything the engine loads from files.
 *
 * Three layers, kept strictly apart:
 *  - WorldDef     static geography (vertices, regions, roads, settlements, links)
 *  - ContentDef   rules and catalogues (resources, terrains, settlement kinds, rules)
 *  - ScenarioDef  starting situation (factions, who owns what, start stockpiles)
 * Campaign state (what changes during play) lives in core/sim/state.ts.
 *
 * Coordinates: map units, x to the right, y downwards (like an image), so
 * a reference picture can be traced 1:1. The 3D renderer maps (x, y) to (X, Z).
 */

export type Vec2 = [number, number];
export type Id = string;

export const WORLD_SCHEMA_VERSION = 1;

export interface WorldDef {
  schemaVersion: number;
  id: Id;
  name: string;
  /** Bumped by the editor on every export; saves record it. */
  dataVersion: number;
  /** Map extent in map units: [width, height]. */
  size: Vec2;
  /** Shared vertices. Regions reference them, so a moved vertex moves every border that uses it. */
  vertices: Record<Id, Vec2>;
  areas: AreaDef[];
  regions: RegionDef[];
  roads: RoadDef[];
  settlements: SettlementDef[];
  links: LinkDef[];
  /** Optional editor-only info about the tracing image (never the image itself). */
  reference?: { x: number; y: number; scale: number; opacity: number };
}

/** Group of regions, e.g. a zone/province of a continent (GDD 3.2). */
export interface AreaDef {
  id: Id;
  name: string;
  continent?: string;
}

export interface RegionDef {
  id: Id;
  name: string;
  area?: Id;
  terrain: Id;
  /** One or more closed rings of vertex ids (several rings = islands / exclaves). No holes. */
  parts: Id[][];
  /** Optional label position; defaults to the polygon's visual centre. */
  label?: Vec2;
}

export type RoadKind = "main" | "local" | "path" | "pass" | "bridge" | "tunnel";

export interface RoadDef {
  id: Id;
  kind: RoadKind;
  name?: string;
  points: Vec2[];
}

export interface SettlementDef {
  id: Id;
  name: string;
  region: Id;
  kind: Id;
  pos: Vec2;
}

/**
 * A movement link between two regions (the "hyperlane"). Geometric adjacency and
 * movement are separate: two regions can touch with no link (impassable peaks),
 * or be linked without touching (sea lane, portal).
 */
export type LinkKind = "land" | "road" | "pass" | "ford" | "bridge" | "sea" | "tunnel" | "portal";

export interface LinkDef {
  a: Id;
  b: Id;
  kind: LinkKind;
}

export interface ResourceDef {
  id: Id;
  name: string;
  icon: string;
  color: string;
  /** Shown in the top bar. */
  topBar: boolean;
}

export type ResourceBag = Partial<Record<Id, number>>;

export interface TerrainDef {
  id: Id;
  name: string;
  color: string;
  /** Monthly yield of a region with this terrain once an outpost holds it. */
  yields: ResourceBag;
  /** Movement cost multiplier, for the path-finder. */
  moveCost: number;
  /** Not claimable, not passable (deep sea, impassable peaks). */
  impassable?: boolean;
}

export interface SettlementKindDef {
  id: Id;
  name: string;
  icon: string;
  /** Monthly yield added to the owning faction. */
  yields: ResourceBag;
  /** A large settlement site (GDD 3.4) – a future colony. */
  major?: boolean;
}

export interface LinkKindDef {
  id: LinkKind;
  name: string;
  moveCost: number;
}

export interface OutpostLevelDef {
  level: number;
  name: string;
  upgradeCost: ResourceBag;
  upgradeDays: number;
  upkeep: ResourceBag;
}

export interface RulesDef {
  calendar: { daysPerMonth: number; monthsPerYear: number; monthNames: string[] };
  /** Real milliseconds per game day for speeds 1..5. */
  speedsMs: number[];
  baseIncome: ResourceBag;
  survey: { cost: ResourceBag; days: number };
  outpost: { cost: ResourceBag; costPerDistance: ResourceBag; days: number };
  outpostLevels: OutpostLevelDef[];
  /** How many projects of each kind may run at the same time per faction. */
  maxParallelProjects: number;
}

export interface ContentDef {
  resources: ResourceDef[];
  terrains: TerrainDef[];
  settlementKinds: SettlementKindDef[];
  linkKinds: LinkKindDef[];
  rules: RulesDef;
}

export interface FactionDef {
  id: Id;
  name: string;
  adjective: string;
  color: string;
  playable: boolean;
  ai: "none" | "expander" | "turtle";
  capital: Id;
  regions: Id[];
  resources: ResourceBag;
}

export interface ScenarioDef {
  schemaVersion: number;
  id: Id;
  name: string;
  world: Id;
  startDate: { year: number; month: number; day: number };
  seed: number;
  factions: FactionDef[];
  playerFaction: Id;
}

export interface GameData {
  world: WorldDef;
  content: ContentDef;
  scenario: ScenarioDef;
}
