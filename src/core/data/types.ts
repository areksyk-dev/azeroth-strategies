import type { PaceDef } from "./pace";
import type { ResearchDef } from "./research";
import type { SpoilsDef } from "./spoils";
import type { WildsDef } from "./wilds";

/**
 * Data model for everything the engine loads from files.
 *
 * Three layers, kept strictly apart:
 *  - WorldDef     static geography (vertices, regions, roads, settlements)
 *  - ContentDef   rules and catalogues (resources, terrains, settlement kinds, rules)
 *  - ScenarioDef  starting situation (factions, who owns what, start stockpiles)
 * Campaign state (what changes during play) lives in core/sim/state.ts.
 *
 * Map hierarchy (three levels, as shown to the player):
 *   continent (ContinentDef)  →  region (AreaDef)  →  subregion (RegionDef).
 * The smallest unit, RegionDef, is what is owned, claimed and moved through;
 * in the UI it is called a "podregion". AreaDef groups subregions into a
 * "region"; ContinentDef groups regions.
 *
 * Coordinates: map units, x to the right, y downwards (like an image), so
 * a reference picture can be traced 1:1. The 3D renderer maps (x, y) to (X, Z).
 */

export type Vec2 = [number, number];
export type Id = string;

export const WORLD_SCHEMA_VERSION = 2;

export interface WorldDef {
  schemaVersion: number;
  id: Id;
  name: string;
  /** Bumped by the editor on every export; saves record it. */
  dataVersion: number;
  /** Map extent in map units: [width, height]. */
  size: Vec2;
  /** North-west corner of the map (default [0, 0]). */
  origin?: Vec2;
  /** A joined world: the world files it is made of and where each lies (core/data/compose.ts). */
  parts?: { id: Id; offset: Vec2; size: Vec2; areas: Id[] }[];
  /** Names lettered on the open sea. */
  seas?: { name: string; pos: Vec2; width: number }[];
  /** Shared vertices. Regions reference them, so a moved vertex moves every border that uses it. */
  vertices: Record<Id, Vec2>;
  continents: ContinentDef[];
  /** Regions of a continent (middle level). */
  areas: AreaDef[];
  /** Subregions: the smallest map unit. */
  regions: RegionDef[];
  /** Roads are the movement graph: every road joins two regions (Stellaris hyperlanes). */
  roads: RoadDef[];
  settlements: SettlementDef[];
  /** Lakes, rivers and mountains drawn on the map (look only; movement is by roads). */
  features?: FeatureDef[];
  /** Light sketches of buildings and farmland (look only). */
  sketches?: SketchDef[];
  /** Optional editor-only info about the tracing image (never the image itself). */
  reference?: { x: number; y: number; scale: number; opacity: number };
}

/** Top level of the map: a continent made of regions. */
export interface ContinentDef {
  id: Id;
  name: string;
}

/** Middle level ("region" in the UI): a group of subregions on one continent. */
export interface AreaDef {
  id: Id;
  name: string;
  continent?: Id;
  /** Colour in the "regions" map mode. */
  color?: string;
  /** Climate and look of the land, one sentence shown to the player. */
  climate?: string;
}

/** Smallest map unit ("subregion" in the UI). */
export interface RegionDef {
  id: Id;
  name: string;
  area?: Id;
  terrain: Id;
  /** One or more closed rings of vertex ids (several rings = islands / exclaves). No holes. */
  parts: Id[][];
  /** Optional label position; defaults to the polygon's visual centre. */
  label?: Vec2;
  /** The larger subregion this one was cut from (Elwynn's 40 from its 6): paintings and terrain go by it. */
  parent?: Id;
  /** What this place looks like, one sentence shown to the player. */
  note?: string;
}

/**
 * A road between two regions. Roads ARE the connections: two regions are linked
 * for movement exactly when a road joins them. The kind (from content.roadKinds)
 * sets speed; the drawn line sets length, so travel time = length / speed.
 * Kinds such as "wild" (no road, cross-country), "sea" or "portal" cover
 * links that are not built roads. A road with a === b is a local road inside
 * one region (between its settlements): drawn, but not a connection.
 */
export interface RoadDef {
  id: Id;
  a: Id;
  b: Id;
  kind: Id;
  /** Drawn line from a point in region a to a point in region b. */
  points: Vec2[];
  name?: string;
}

/** "ridge": a faint escarpment drawn as a line with hatching (look only). */
export type FeatureKind = "lake" | "sea" | "river" | "lava" | "mountains" | "ridge";

/**
 * A small sketch drawn lightly on the map, like pencil on a paper map: fields,
 * vineyards, towers, camps. Look only: places that matter are settlements.
 */
export type SketchKind = "field" | "vineyard" | "tower" | "fort" | "camp" | "temple" | "hut" | "grove" | "arena" | "harbor" | "terrace" | "spire" | "portal" | "volcano";

export interface SketchDef {
  id: Id;
  kind: SketchKind;
  pos: Vec2;
  /** Width on the map in map units (default 24). */
  size?: number;
  /** Rotation in degrees (fields and vineyards follow the lie of the land). */
  angle?: number;
}

/**
 * A map feature: water or mountains. Without `width` it is a closed outline;
 * with `width` it is a line of that width (a river drawn along its course).
 */
export interface FeatureDef {
  id: Id;
  kind: FeatureKind;
  /** Closed outline in map units, or the course of a line when `width` is set. */
  points: Vec2[];
  /** Line width in map units: the feature is a ribbon along `points`. */
  width?: number;
  /** Islands: closed outlines cut out of the feature (outline features only). */
  holes?: Vec2[][];
  name?: string;
}

/**
 * A place that can hold its own part of a subregion. The main town
 * ("center") is its geographic hub; other places have role "site".
 */
export type SettlementRole = "center" | "site";

export interface SettlementDef {
  id: Id;
  name: string;
  region: Id;
  kind: Id;
  pos: Vec2;
  /** Main town or a site. Missing: the first settlement of the subregion is its main town. */
  role?: SettlementRole;
  /** Hand-set deposits of this place (lore: one mine is rich, another poor). Replaces the kind's and terrain's yields. */
  deposits?: ResourceBag;
}

export interface ResourceDef {
  id: Id;
  name: string;
  description?: string;
  icon: string;
  color: string;
  /** Shown in the top bar. */
  topBar: boolean;
  /** Folded into a drop-down of the top bar instead of a place of its own. A race's own materials (`usedBy`) go to "special". */
  barGroup?: "research" | "special";
  /** Races that have a use for it. Others can only dig it up and sell it; missing: everyone. */
  usedBy?: Id[];
}

export type ResourceBag = Partial<Record<Id, number>>;

export interface TerrainDef {
  id: Id;
  name: string;
  color: string;
  /** Monthly yield of a region with this terrain once an outpost holds it. */
  yields: ResourceBag;
  /** Cross-country movement multiplier (applies to road kinds with terrainAffected). */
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
  /** Population the place can house (main towns only; sites have none). */
  housing?: number;
  /** Work places: the yields above need them staffed from the subregion's population. */
  jobs?: number;
}

export interface RoadKindDef {
  id: Id;
  name: string;
  /** Map units travelled per day. */
  speed: number;
  /** Off-road kinds are slowed by the terrain of the regions they cross. */
  terrainAffected?: boolean;
  /** Look on the map. */
  color: string;
  width: number;
  dash?: [number, number];
  /** Colour that marks this kind in an imported map picture (#rrggbb). */
  imageColor?: string;
}

export interface OutpostLevelDef {
  level: number;
  name: string;
  upgradeCost: ResourceBag;
  upgradeDays: number;
  upkeep: ResourceBag;
  districtSlots?: number;
  centerBuildingSlots?: number;
}

export interface PopRulesDef {
  /** Starting population of a main town as a share of its housing. */
  startShare: number;
  /** Share of the population that works. */
  workerShare: number;
  /** Monthly growth (share of population) while fed and below housing. */
  growth: number;
  /** Monthly loss (share of population) while the faction's food runs out. */
  starvation: number;
  /** Food eaten per inhabitant per month. */
  foodPerPop: number;
  /** Population of a newly founded outpost's main town. */
  colonists: number;
  /** Housing bonus per outpost level above 1 (0.25 = +25 %). */
  housingPerLevel: number;
}

export interface RulesDef {
  calendar: { daysPerMonth: number; monthsPerYear: number; monthNames: string[] };
  /** Real milliseconds per game day for speeds 1..5. */
  speedsMs: number[];
  baseIncome: ResourceBag;
  /** Added every month to realms led by the computer, which plan their towns more simply than a player. */
  aiIncome?: ResourceBag;
  /** Sending scouts to a region costs supplies; `days` is no longer used (the trip takes as long as the road). */
  survey: { cost: ResourceBag; days: number };
  /** Chance (0..1) that surveying a city finds an anomaly. */
  anomalyChance: number;
  /** Share of a subregion's deposits that lie in its main town. */
  centerShare: number;
  /** Units walk this many times slower than the road's nominal travel time (so their march is visible). */
  unitDaysFactor: number;
  /** Stellaris-like durations: multipliers on the days and research costs in the content (see pace.ts). */
  pace?: PaceDef;
  /** Raising a new scout party at the capital. */
  scout: { cost: ResourceBag; days: number };
  /** Hiring a leader (a named person) for a scout party. */
  leader: { cost: ResourceBag };
  /** Raising a new builder party at the capital (outposts, stations and upgrades are built by builders on the spot). */
  builder: { cost: ResourceBag; days: number };
  /** A settler caravan, raised at an outpost with a barracks: it turns an outpost into a settlement. */
  settlers: { cost: ResourceBag; days: number };
  outpost: { cost: ResourceBag; costPerDistance: ResourceBag; days: number };
  outpostLevels: OutpostLevelDef[];
  buildingLevels?: BuildingLevelDef[];
  /** A sub-outpost (station) at a site in your own subregion. */
  station: { cost: ResourceBag; days: number; upkeep: ResourceBag };
  /** Population of main towns (M2): growth, food, workforce. */
  pop: PopRulesDef;
  /** How many projects of each kind may run at the same time per faction. */
  maxParallelProjects: number;
}

export interface BuildingLevelDef {
  level: number;
  cost: number;
  days: number;
  output: number;
  jobs: number;
  housing: number;
  upkeep: number;
  training: number;
}

/** A building that works a deposit, trains parties, houses people or runs a local recipe. */
export interface BuildingDef {
  id: Id;
  /** The resource of the deposit it works. */
  resource?: Id;
  /** A building that raises this kind of party, like a shipyard in Stellaris. */
  trains?: "scout" | "builder";
  name: string;
  description?: string;
  cost: ResourceBag;
  days: number;
  /** Work places it needs staffed from the subregion's population. */
  jobs: number;
  /** Occupation of workers at this building. */
  occupation?: Id;
  upkeep: ResourceBag;
  /** Wakes the old portal of its place; days a passage takes at each building level. */
  portal?: { days: number[] };
  /** Additional residents this building can house. */
  housing?: number;
  /** Basic structures unlocked by a completed district. */
  requiresDistrict?: Id;
  /** Districts reserve a slot and may provide local, staffed production. */
  district?: {
    terrains?: Id[];
    output?: ResourceBag;
    outputTerrains?: Partial<Record<Id, Id[]>>;
    occupationByTerrain?: Partial<Record<Id, Id>>;
    buildingSlots?: number;
    accepts?: Id[];
    maxSectors?: number;
    /** Retired district ids merged into this one (old saves). */
    replaces?: Id[];
  };
  /** Raised only by this race (content/races.json); missing: human or shared. */
  race?: Id;
  /** The human building this one stands in for: shared rules treat them alike, captured towns swap them. */
  counterpart?: Id;
  /** Monthly inputs and outputs at full staffing. */
  recipe?: { inputs: ResourceBag; outputs: ResourceBag };
}

export interface DistrictSpecializationDef {
  id: Id;
  /** The shared district role it belongs to; every race's district of that role can take it. */
  district: Id;
  name: string;
  description: string;
  technology: Id;
  cost: ResourceBag;
  days: number;
  /** Share added to the district's output. */
  bonus?: number;
  /** Extra output of every sector. */
  output?: ResourceBag;
}

export type PointOfInterestDef = {
  id: Id;
  city: Id;
  name: string;
  description: string;
} & ({ building: Id; reward?: never } | { reward: ResourceBag; building?: never });

/** Something a scout may find when a city is surveyed: a one-time reward or a permanent extra deposit. */
export interface AnomalyDef {
  id: Id;
  name: string;
  weight: number;
  reward?: ResourceBag;
  deposit?: ResourceBag;
}

export interface ContentDef {
  powers?: import("./powers").PowersDef;
  governments?: import("./governments").GovernmentsDef;
  resources: ResourceDef[];
  terrains: TerrainDef[];
  settlementKinds: SettlementKindDef[];
  roadKinds: RoadKindDef[];
  buildings: BuildingDef[];
  /** What a raw district can be turned to, each behind a technology (Stellaris district specializations). */
  districtSpecializations?: DistrictSpecializationDef[];
  anomalies: AnomalyDef[];
  pointsOfInterest?: PointOfInterestDef[];
  occupations?: { id: Id; name: string }[];
  research?: ResearchDef;
  /** Monsters, events, dungeons and bandit rules (content/wilds.json). */
  wilds?: WildsDef;
  /** Scout parties, gear and dungeon stories (content/delves.json). */
  delves?: import("./delves").DelvesDef;
  /** Stories after slain bosses, elder bosses and packs (content/spoils.json). */
  spoils?: SpoilsDef;
  /** Raids, their artifacts and trophies (public/data/content/raids.json). */
  raids?: import("./raids").RaidsDef;
  companies?: CompanyDef[];
  /** Relics realms can own (content/items.json). */
  items?: import("./items").ItemDef[];
  /** Ports and the sea (content/naval.json). */
  naval?: import("./naval").NavalDef;
  /** Extra deposits by settlement, on top of what the map gives (raw materials of the races). */
  deposits?: Record<Id, ResourceBag>;
  /** Playable races, merged in by core/data/races.ts. */
  races?: import("./races").RaceDef[];
  /** Relations, treaties and wars (content/diplomacy.json). */
  diplomacy?: import("./diplomacy").DiplomacyDef;
  rules: RulesDef;
}

export interface CompanyDef {
  /** Monsters only: the sheet of figures and how big they are drawn, in footmen (sim/monsterForms.ts). */
  figure?: { sheet: string; size: number };
  id: Id;
  name: string;
  /** Names for levels 2–5. Level 1 uses name. */
  rankNames?: [string, string, string, string];
  role: "infantry" | "ranged" | "cavalry" | "support" | "siege";
  /** Missing: human. */
  race?: Id;
  /** Equipment family, when the role and combat values do not tell it. */
  style?: import("./armory").GearStyle;
  /** False for reserve designs that still exist in old armies and training queues. */
  recruitable?: boolean;
  /** Capacity points used by this company at every training level. Older content defaults to 1. */
  commandCost?: number;
  tactics?: { strength: string; weakness: string };
  soldiers: number;
  barracksLevel: number;
  days: number;
  cost: ResourceBag;
  /** Sappers: share by which this company shortens the taking of a town. */
  sapping?: number;
  /** Battle values over the role's defaults (src/core/battle/profiles.ts). */
  combat?: Partial<import("../battle/profiles").CombatProfile>;
}

export interface FactionDef {
  id: Id;
  name: string;
  adjective: string;
  color: string;
  playable: boolean;
  /** Missing: human. */
  race?: Id;
  ai: "none" | "expander" | "turtle";
  capital: Id;
  regions: Id[];
  resources: ResourceBag;
  /** A nomadic faction (bandits) holds no land: one camp, from which it raids nearby towns. */
  nomadic?: { camp: Id };
  /** A shipyard the realm starts with, in one of its starting towns, and the ships lying there. */
  harbor?: { city: Id; yard: number; ships?: Record<Id, number> };
  /** A neutral enclave: lives in one town without owning it and stays there whoever holds it (content/enclaves.json). */
  enclave?: { city: Id };
  /**
   * A sleeping power: developed and heavily armed from the first day, but it neither grows, settles, researches
   * nor starts anything. Its armies stand in its capital. `heir` is the young realm of the same people.
   */
  /** Places this realm may begin in; the first is the default. */
  startChoices?: StartChoice[];
  sleeping?: { armies: number; companies: Id[]; level: 1 | 2 | 3 | 4 | 5; heir?: Id;
    /** Other peoples who count this power as their own. */
    kinRaces?: Id[];
   
    /** What the power sends its heir every month while it holds its capital. */
    allowance?: ResourceBag };
  /** Lore profile in content/diplomacy.json (bloc, ideology, traits). */
  profile?: Id;
}

export interface StartChoice {
  /** Capital subregion of this start. */
  region: Id;
  name: string;
  difficulty: "łatwy" | "średni" | "trudny";
  blurb: string;
  harbor?: FactionDef["harbor"];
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
  /** Realms begin among strangers: only their own people's old power is known, the rest needs a first contact. */
  firstContact?: boolean;
  /** Young realms get a government and a drawn lore name (content/governments.json). */
  realmNames?: boolean;
  /** Computer realms claim, offer treaties, wage wars and make peace. */
  aiWars?: boolean;
  /** The government and name the player chose on the start screen. */
  playerRealm?: import("./governments").RealmName;
  /** The realm the scenario was written for, when the player chose another: it then plays itself. */
  originalPlayer?: Id;
}

export interface GameData {
  world: WorldDef;
  content: ContentDef;
  scenario: ScenarioDef;
  /** Hand-made battlefields by settlement id (public/data/battlesites). */
  battlesites?: Record<Id, import("../battle/field").BattleSiteDef>;
}
