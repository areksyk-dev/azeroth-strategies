import type { HeroRole, Slot } from "../data/delves";
import type { StoryMemory } from "./stories";
import type { WarState } from "./war";
import type { RaidRealmState } from "./raids";
import type { DiplomacyState } from "./diplomacy";
import type { NavalState, SeaLeg } from "./naval";
import type { TradeState } from "./trade";
import type { Contract, EnclaveState } from "./enclaves";
import type { CompanyTemplate, EquippedKit } from "../data/armory";
import type { OwnedItem } from "../data/items";
import type { DeepStance } from "../data/races";
import type { FoeState } from "../data/spoils";
import type { Id, ResourceBag } from "../data/types";
import type { ResearchState } from "./research";
import type { CouncilSeat, LeaderCareer, LeaderTrait } from "./leaders";
import type { CitySpecialization } from "./cityPolicy";

export const SAVE_SCHEMA_VERSION = 6;

export interface GameDate {
  year: number;
  month: number; // 1-based
  day: number; // 1-based
}

export type ProjectKind = "outpost" | "upgrade" | "building" | "scout" | "builder" | "company" | "clearLand" | "delve" | "module" | "settlers" | "specialize";

export interface Project {
  id: number;
  kind: ProjectKind;
  /** The city it is about (where it is built, or where a new party is raised). */
  city: Id;
  daysLeft: number;
  daysTotal: number;
  /** Target level for an outpost or building upgrade. */
  level?: number;
  /** Building id for "building". */
  building?: Id;
  /** Quarter reserved for a new building. Null refers to the city center. */
  district?: Id | null;
  /** Adds a sector. A migrated project can also complete the first sector. */
  districtExpansion?: boolean;
  /** The leader a scout party is raised with. */
  leader?: number;
  /** The builder party doing the work: construction only advances while it stands at the city. */
  builder?: number;
  waitingForBuilder?: boolean;
  /** What the order cost; handed back when it is cancelled. Missing in older saves. */
  paid?: ResourceBag;
  /** Work ordered from a particular busy builder party: it takes it up after the earlier ones. */
  queuedFor?: number;
  company?: Id;
  /** Outpost module being raised. */
  module?: Id;
  /** District specialization being set up ("specialize"). */
  specialization?: Id;
  army?: number;
  companySlot?: number;
  kit?: EquippedKit;
}

export type UnitKind = "scout" | "builder" | "army" | "raiders" | "settlers";

/** A small party sent out by a faction (M2: scouts; armies later). Moves along roads, region to region. */
export interface Unit {
  id: number;
  faction: Id;
  kind: UnitKind;
  name: string;
  /** Scout captain or assigned general. */
  leader?: number;
  companies?: Id[];
  /** Company levels keyed by roster slot. Missing entries start at level 1. */
  companyLevels?: Record<number, number>;
  companyKits?: Record<number, EquippedKit>;
  /** Soldiers left in companies that took losses, keyed by roster slot. Missing entries are at full strength. */
  companyMen?: Record<number, number>;
  /** Experience companies gathered in raids towards their next level, keyed by roster slot. */
  companyXp?: Record<number, number>;
  /** The city it stands in (or has just left, while on a leg). */
  at: Id;
  /** Cities still to visit after `at` (or after the end of the current leg). */
  route: Id[];
  /** The road it is walking now. */
  leg?: { from: Id; to: Id; daysLeft: number; daysTotal: number; sea?: SeaLeg; /** Through a portal, not along a road. */ portal?: boolean };
  /** A scout party surveying the place it stands in. */
  survey?: { daysLeft: number; daysTotal: number };
  /** Queued destinations on the way where a scout party stays to survey before going on. */
  stops?: Id[];
  /** Marches ordered from a working builder party, done once its works are finished. */
  after?: Id[];
  /** A raiding band of a nomadic faction: where it strikes, where it returns, how strong it is and what it carries. */
  raid?: { target: Id; home: Id; strength: number; back?: boolean; loot?: ResourceBag };
  /** Mercenaries: a hired army that leaves when its time or the gold runs out. */
  contract?: Contract;
  /** An army lent by a sleeping power to the player, until its months run out. */
  lent?: { power: Id; kind: "mercenaries" | "help"; months: number; wage: number };
  /** A sleeping power's army out to collect what was refused. */
  expedition?: { target: Id; back?: boolean };
  /** The raid the army is inside of: until it comes out it takes no other orders. */
  inRaid?: Id;
  /** Foreign subregions entered on this march ("owner:region"): each is a crossed border. */
  trespass?: string[];
  /** Called off on the road: free for new work although still walking to the end of the stretch. */
  halted?: boolean;
  /** Days a beaten scout party still recovers: until then it takes no orders. */
  rest?: number;
}

export interface FactionState {
  /** Government and drawn name, in campaigns that have them. */
  realm?: import("../data/governments").RealmName;
  id: Id;
  /** Capital subregion of this campaign: the start chosen or drawn, or the old capital in saves older than the sleeping powers. */
  capital?: Id;
  resources: Record<Id, number>;
  /** Last computed monthly balance per resource (for the top bar). */
  income: Record<Id, number>;
  /** Cities a scout party has visited (fully surveyed: deposits and anomalies are known). */
  surveyed: Id[];
  projects: Project[];
  /** Hired people: scout parties need one each. */
  leaders: Leader[];
  council?: Partial<Record<CouncilSeat, number>>;
  /** Preferred occupation in each subregion. Missing means balanced staffing. */
  workPriorities?: Record<Id, Id>;
  research?: ResearchState;
  templates?: CompanyTemplate[];
  /** Event bonuses running out after some months. */
  modifiers?: ActiveModifier[];
  /** Scout parties, their gear and their dungeon expeditions. */
  delves?: FactionDelves;
  /** Dungeons found in saves from before the expeditions; taken over into `delves` on load. */
  digs?: Record<Id, unknown>;
  /** Raids: armies inside, what opens when, artifacts and trophies. */
  raids?: RaidRealmState;
  /** Relics in the treasury. */
  items?: OwnedItem[];
  /** Stories after beaten bosses, waiting for the player's choice (or to be read to the end). */
  tales?: BossTale[];
  /** How often this realm has met each boss story. */
  talesTold?: Record<Id, number>;
  /** Event pop-ups waiting for the player to read them. */
  notices?: WildNotice[];
  /** The clan leading the moot, and the tick it took the lead (races with clans). */
  clan?: { id: Id; since: number };
  /** Parliament of the estates (races with estates). */
  court?: CourtState;
  /** Blood, glory and war cries (races with a warpath). */
  warpath?: WarpathState;
  /** Harmony, way of life and rites (races bound to the earth). */
  earth?: EarthState;
  loa?: LoaState;
  workshop?: WorkshopState;
}

export interface ActiveModifier {
  name: string;
  income: ResourceBag;
  monthsLeft: number;
}

/** One scout: a member of a party of five. Never dies; a beaten party only needs time. */
export interface Hero {
  id: number;
  name: string;
  role: HeroRole;
  /** Class and the way it is played (content.delves.specs). */
  spec: Id;
  /** People (content.delves.races). */
  race?: Id;
  level: number;
  /** Experience gathered on the current level. */
  xp: number;
  gear: Partial<Record<Slot, Id>>;
  /** The scout party it belongs to; missing = in reserve. */
  unit?: number;
  /** The hired leader this captain is. */
  leader?: number;
}

/** An expedition into a dungeon, from the order to the way home. */
export interface DelveRun {
  dungeon: Id;
  unit: number;
  phase: "travel" | "inside";
  /** The captain decides instead of the player. */
  auto?: boolean;
  /** Planned stories told so far (chained ones do not count). */
  step: number;
  /** Chained stories told since the last planned one. */
  chain: number;
  /** Days until the next story. */
  daysLeft: number;
  /** 100 = fresh, 0 = beaten. */
  condition: number;
  /** Goods and gear carried home. */
  haul: ResourceBag;
  items: Id[];
  xp: number;
  /** The story waiting for a decision. */
  story?: Id;
  told: Id[];
  flags: Id[];
  /** Once-per-run class perks already spent. */
  used?: string[];
  log: { title: string; success: boolean }[];
  /** What came of the last choice, until the player has read it. */
  last?: { title: string; choice: string; checked: boolean; success: boolean; text: string; lines: string[] };
}

/** Entries to a dungeon given to another realm in a deal; the owner stays out until they are used. */
export interface DelveLoan {
  dungeon: Id;
  from: Id;
  to: Id;
  entries: number;
  monthsLeft: number;
}

export interface FactionDelves {
  heroes: Hero[];
  /** Gear nobody wears: copies by item id. */
  spare: Record<Id, number>;
  told: StoryMemory;
  /** Scouts looking for work, renewed every quarter. */
  offers: { hero: Hero; cost: ResourceBag }[];
  /** Dungeons found, by id: when they open again (tick), how often they were cleared, one-time finds taken. */
  places: Record<Id, { ready: number; cleared: number; finds?: Id[] }>;
  runs: DelveRun[];
}

/** A story told after a boss fell. */
export interface BossTale {
  id: number;
  date: GameDate;
  /** Id of the story in content/spoils.json. */
  story: Id;
  monster: Id;
  city: Id;
  /** Strength of the beaten boss: spoils grow with it. */
  strength: number;
  /** The army that won. */
  unit?: number;
  /** By how much the army was stronger than the boss (0.5 = by half): it makes the rest safer. */
  edge: number;
  /** What came of the choice made. */
  result?: { success: boolean; checked: boolean; choice: string; text: string; lines: string[] };
}

export interface WildNotice {
  id: number;
  date: GameDate;
  title: string;
  text: string;
  /** What happened, one line each ("+40 Złoto", "Nowe złoże: Ruda +2"). */
  lines: string[];
  button?: string;
  city?: Id;
  /** A battle report: the battle can be watched again. */
  battle?: number;
  /** A sea battle report: the battle can be watched. */
  seaBattle?: number;
  /** A decision (the deeps under `city`, or a petition of the estates): closed by choosing, not by dismissing. */
  deep?: Id;
}

/** The estates of the realm: their favour, the laws in force and the sitting of Parliament. */
export interface CourtState {
  /** 0..100 per estate. */
  favour: Record<Id, number>;
  laws: Id[];
  /** The open sitting: the bills on the table and the estates already won over with a pledge. */
  session?: { bills: Id[]; pledged: Id[] };
  /** Tick of the last vote. */
  last?: number;
  /** Months before anyone petitions again. */
  quiet?: number;
}

/** How the orcs fare: blood 0..100, glory to spend, cries still ringing (months left) and trophies not yet hung. */
export interface WarpathState {
  blood: number;
  glory: number;
  custom?: Id;
  cries: { id: Id; left: number }[];
  store: Id[];
  quiet?: number;
  seen?: Id[];
}

/** The tauren's bond with the land: harmony 0..100, the way they live, rites in force (their strength and months left). */
export interface EarthState {
  harmony: number;
  way?: Id;
  wayTick?: number;
  rites: { id: Id; left: number; power: number }[];
  /** Repeat last year's rites on their own. */
  repeat?: boolean;
  /** Per season, the number of the month it was last celebrated in. */
  held?: Record<number, number>;
  quiet?: number;
  seen?: Id[];
}

/** The trolls' standing with their loa: favour 0..100, the patron, months until the next offering. */
export interface LoaState {
  favor: number;
  patron?: Id;
  wait?: number;
  quiet?: number;
  seen?: Id[];
}

/** The gnomes' workshop: what works, what is being built and what blew up how often. */
export interface WorkshopState {
  done: Id[];
  active?: { id: Id; left: number };
  failed?: Record<Id, number>;
  quiet?: number;
  seen?: Id[];
}

/** Halls dug under a town (races with deeps). They stay when the town changes hands. */
export interface DeepState {
  level: number;
  /** 0..100: how much has been woken down there. */
  unrest: number;
  stance: DeepStance;
  /** Months until something may stir again. */
  quiet?: number;
  /** One-time events that already happened here. */
  seen?: Id[];
}

/** The wilds' shared state: slain monsters, bandit camps, plundered towns, deposits found by events. */
export interface WildsState extends FoeState {
  /** Months until an elder that is awake raids again. */
  menace?: Record<Id, number>;
  /** Camps of nomadic factions, by faction. */
  camps: Record<Id, { city: Id; strength: number; raiders: number; nextRaid: number }>;
  /** Towns recently plundered: months they still work at reduced output. */
  plundered: Record<Id, number>;
  /** Extra deposits found by events, by city. */
  deposits: Record<Id, ResourceBag>;
}

export interface Leader {
  id: number;
  name: string;
  birthYear: number;
  career?: LeaderCareer;
  trait?: LeaderTrait;
  xp?: number;
  candidate?: string;
  rarity?: "epic";
}

/** A city (settlement) in play: who holds it, its outpost level, its people and buildings. */
export interface CityState {
  owner: Id | null;
  /** 0 = not held, 1..6 = outpost level. */
  level: number;
  pop: number;
  /** Ids of the buildings standing here. */
  buildings: Id[];
  /** Existing buildings without an entry are level 1. */
  buildingLevels?: Record<Id, number>;
  /** Old buildings without a recorded quarter belong to the city center. */
  buildingDistricts?: Record<Id, Id | null>;
  /** A built district without a recorded sector count has one sector. */
  districtSectors?: Record<Id, number>;
  governor?: number;
  specialization?: CitySpecialization;
  automated?: boolean;
  /** Chosen specialization of each raw district, by district role. */
  districtSpecializations?: Record<Id, Id>;
  clearedLand?: boolean;
  /** Modules and defensive works of the outpost, in the order they were raised. */
  modules?: Id[];
  suspendedBuildings?: Id[];
  /** The charter a human town holds. */
  charter?: Id;
  deep?: DeepState;
  /** Trophies on the poles of an orcish town. */
  trophies?: Id[];
  /** The totem of a tauren town, and the tick it was raised. */
  totem?: { id: Id; since: number };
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
  /** Travel scale used when saved in-progress road legs were timed. */
  unitDaysFactor?: number;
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
  cities: Record<Id, CityState>;
  units: Unit[];
  log: LogEntry[];
  wilds?: WildsState;
  /** Dungeon entries lent between realms. */
  delveLoans?: DelveLoan[];
  /** Battles: the one waiting for the player, and the last few fought. */
  war?: WarState;
  /** Shipyards, ships, expeditions and sea battles. Created on first use. */
  naval?: NavalState;
  /** Relations, treaties, claims, wars and peace. Created on first use. */
  diplomacy?: DiplomacyState;
  /** Market prices, contracts and trade ties. Created on first use. */
  trade?: TradeState;
  /** Neutral enclaves, by faction. Created on first use. */
  enclaves?: Record<Id, EnclaveState>;
  /** The player's standing with each sleeping power. Created on first use. */
  /** Powers that have woken, and what came of it. */
  awakening?: import("./awakening").AwakeningState;
  powers?: Record<Id, import("./powers").PowerState>;
  /** What the computer realms remember between months. Created on first use. */
  ai?: Record<Id, AiMemory>;
}

export interface AiMemory {
  /** Last month spent at war, and last letter sent (ticks). */
  foughtAt?: number;
  offeredAt?: number;
  /** When each old enemy was last fought. */
  foes?: Record<Id, number>;

  /** Monsters that have beaten this realm's armies: the power it lost with, and when. */
  beaten?: Record<Id, { power: number; tick: number }>;
}

export function addBag(target: Record<Id, number>, bag: ResourceBag, mul = 1) {
  for (const [k, v] of Object.entries(bag)) target[k] = (target[k] ?? 0) + (v ?? 0) * mul;
}

export function canAfford(have: Record<Id, number>, cost: ResourceBag): boolean {
  return Object.entries(cost).every(([k, v]) => (have[k] ?? 0) >= (v ?? 0));
}
