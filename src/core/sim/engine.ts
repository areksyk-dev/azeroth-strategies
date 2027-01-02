import type { Equipment, EquippedKit } from "../data/armory";
import { StrategistSystem } from "./strategist";
import { drawRealms, nameRealms } from "../data/governments";
import { strengthHidden } from "../data/spoils";
import { checkKit, copyEquipment, equippedCompany, kitSummary } from "./armory";
import type { FactionDef, BuildingDef, BuildingLevelDef, CompanyDef, ContentDef, GameData, Id, PointOfInterestDef, ResourceBag, ScenarioDef, SettlementDef, WorldDef } from "../data/types";
import { RESEARCH_AREAS, RESEARCH_FIELDS, researchBag, type BonusTarget, type ResearchField } from "../data/research";
import { CityGraph } from "../geo/cityGraph";
import { anomalyOf, depositsOf, type Deposit } from "../geo/cities";
import { regionCenter } from "../geo/geometry";
import { HABITABILITY, habitabilityOf, settleable } from "../data/settle";
import { assignWorkers, housingOf, startingPop, type Workplace } from "./pop";
import { seenCities } from "./vision";
import { ResearchSystem } from "./research";
import { BASE_ARMY_CAPACITY, companyCommandCost, companyLevels, companyName, companyProfile } from "./companies";
import { districtRoom, isSpecialization, rawDistrictRoles, secondSpecializationLevel } from "./districtCaps";
import { citySpecializations, landObstacle, specializationBonus, type CitySpecialization } from "./cityPolicy";
import { armyPower } from "../battle/profiles";
import { candidatesFor, initialLeaderBirthYear, leaderBonus, councilSeats, leaderCareer, leaderRank, type CouncilSeat } from "./leaders";
import { itemIncome } from "./items";
import { NavalSystem, type NavalCommand } from "./naval";
import { WildsSystem, type WildsCommand } from "./wilds";
import { DelveSystem, type DelveCommand } from "./delves";
import { SpoilsSystem, type SpoilsCommand } from "./spoils";
import { StarbaseSystem } from "./starbase";
import { outpostModule } from "../data/starbase";
import { WarSystem } from "./war";
import { RaceSystem, type RaceCommand } from "./races";
import { raceOfFaction } from "../data/races";
import { PortalSystem, type PortalStep } from "./portals";
import { BorderSystem } from "./borders";
import { RaidSystem, type RaidCommand } from "./raids";
import { DiplomacySystem, type DiplomacyAct } from "./diplomacy";
import { TradeSystem, type TradeAct } from "./trade";
import { DEFAULT_ENCLAVES, EnclaveSystem, type EnclaveAct } from "./enclaves";
import { AwakeningSystem } from "./awakening";
import { PowerSystem, type PowerCommand } from "./powers";
import type { Placement } from "../battle/sim";
import { addBag, canAfford, SAVE_SCHEMA_VERSION, type FactionState, type GameDate, type GameState, type Leader, type Project, type Unit } from "./state";

/** Player and AI orders. Both go through exactly the same checks. */
export type Command =
  /** `unit`: send this very party (else the nearest free one goes). */
  | { type: "survey"; faction: Id; city: Id; unit?: number }
  | { type: "claim"; faction: Id; city: Id; unit?: number; enqueue?: boolean }
  | { type: "upgrade"; faction: Id; city: Id; unit?: number; enqueue?: boolean }
  | { type: "build"; faction: Id; city: Id; building: Id; unit?: number; district?: Id | null; enqueue?: boolean }
  | { type: "expandDistrict"; faction: Id; city: Id; building: Id; unit?: number; enqueue?: boolean }
  | { type: "upgradeBuilding"; faction: Id; city: Id; building: Id; unit?: number; enqueue?: boolean }
  | { type: "demolish"; faction: Id; city: Id; building: Id }
  | { type: "suspendBuilding"; faction: Id; city: Id; building: Id; suspended: boolean }
  | { type: "clearLand"; faction: Id; city: Id }
  | { type: "specializeDistrict"; faction: Id; city: Id; specialization: Id; unit?: number; enqueue?: boolean }
  | { type: "buildModule"; faction: Id; city: Id; module: Id }
  | { type: "removeModule"; faction: Id; city: Id; index: number }
  | { type: "prioritizeConstruction"; faction: Id; city: Id; project: number }
  | { type: "assignGovernor"; faction: Id; city: Id; leader: number | null }
  | { type: "cityPolicy"; faction: Id; city: Id; specialization: CitySpecialization; automated: boolean }
  | { type: "workPriority"; faction: Id; region: Id; occupation: Id | null }
  | { type: "research"; faction: Id; field: ResearchField; technology: Id | null }
  /** `queue`: go there after the orders the unit already has (Shift, as in Stellaris). */
  | { type: "move"; faction: Id; unit: number; city: Id; queue?: boolean }
  | { type: "moveGroup"; faction: Id; units: number[]; city: Id }
  | { type: "transferCompanies"; faction: Id; source: number; target: number | null; slots: number[] }
  | { type: "scout"; faction: Id; leader?: number }
  | { type: "builder"; faction: Id }
  | { type: "settlers"; faction: Id; city: Id }
  | { type: "settle"; faction: Id; city: Id; unit?: number }
  | { type: "recruitCompany"; faction: Id; city: Id; company: Id; army?: number; level?: number; template?: number }
  | { type: "saveTemplate"; faction: Id; template?: number; company: Id; name: string; gear: Equipment }
  | { type: "deleteTemplate"; faction: Id; template: number }
  | { type: "refitCompany"; faction: Id; army: number; slot: number; template: number | null }
  | { type: "trainCompany"; faction: Id; army: number; slot: number }
  | { type: "assignGeneral"; faction: Id; army: number; leader: number | null }
  | { type: "hire"; faction: Id; candidate?: string; govern?: Id }
  | { type: "appoint"; faction: Id; seat: CouncilSeat; leader: number | null }
  | { type: "stop"; faction: Id; unit: number }
  | { type: "fightBattle"; faction: Id; deploy?: (Placement | undefined)[] }
  | { type: "occupy"; faction: Id; unit: number }
  | { type: "cancel"; faction: Id; project: number }
  | { type: "diplomacy"; faction: Id; act: DiplomacyAct }
  | NavalCommand
  | { type: "trade"; faction: Id; act: TradeAct }
  | { type: "enclave"; faction: Id; act: EnclaveAct }
  | PowerCommand
  | RaceCommand
  | WildsCommand
  | DelveCommand
  | RaidCommand
  | SpoilsCommand;

export interface CommandResult {
  ok: boolean;
  reason?: string;
  /** Allowed, but at a price worth knowing beforehand. */
  warning?: string;
}

const MAX_LOG = 200;
const MERCENARY = "Najemnicy służą w swoim składzie: nie można ich dzielić, łączyć ani przezbrajać.";
const BASE_MILITARY_CAPACITY = 12;
/** However well an army is supplied, it still costs this share less at most. */
const MAX_UPKEEP_SAVING = 0.6;

const LEADER_NAMES = ["Aldric Voss", "Brenna Hale", "Corwin Ash", "Dara Finch", "Edric Thorn", "Fenna Marsh", "Garrick Lowe", "Hilda Crane", "Ivor Stone", "Jessa Reed", "Kellan Rook", "Lysa Dunn"];

/** Deterministic PRNG (mulberry32). State lives in GameState.rng so saves resume identically. */
export function nextRandom(state: GameState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createInitialState(world: WorldDef, content: ContentDef, scenario: ScenarioDef): GameState {
  const cities: GameState["cities"] = {};
  for (const s of world.settlements) cities[s.id] = { owner: null, level: 0, pop: 0, buildings: [] };
  const factions: Record<Id, FactionState> = {};
  const state: GameState = {
    saveVersion: SAVE_SCHEMA_VERSION,
    unitDaysFactor: content.rules.unitDaysFactor ?? 1,
    worldId: world.id,
    worldDataVersion: world.dataVersion,
    scenarioId: scenario.id,
    tick: 0,
    date: { ...scenario.startDate },
    rng: scenario.seed | 0,
    nextId: 1,
    player: scenario.playerFaction,
    factions,
    factionOrder: scenario.factions.map((f) => f.id),
    cities,
    units: [],
    log: [],
  };
  const engine = new Engine({ world, content, scenario }, state);
  for (const f of scenario.factions) {
    const resources: Record<Id, number> = {};
    for (const res of content.resources) resources[res.id] = f.resources[res.id] ?? engine.races.of(f.id)?.start?.[res.id] ?? 0;
    factions[f.id] = { id: f.id, resources, income: {}, surveyed: [], projects: [], leaders: [], ...(f.startChoices ? { capital: f.capital } : {}) };
    // A faction starts holding the main town of each of its starting subregions, fully built.
    // A nomadic faction holds nothing: it lives in its camp (set up by the wilds) and only raids.
    // So does a neutral enclave: it lives in a town that belongs to someone else, or to nobody.
    if (f.nomadic || f.enclave) {
      engine.research.initialize(factions[f.id], true);
      continue;
    }
    if (f.sleeping) {
      raisePower(engine, f);
      continue;
    }
    for (const rid of f.regions) {
      const c = regionCenter(world, rid);
      if (!c) continue;
      const level = rid === f.capital ? 2 : 1;
      cities[c.id] = { owner: f.id, level, pop: startingPop({ world, content }, c, level), buildings: engine.deposits(c.id).map((d) => engine.buildingFor(d.resource, f.id)?.id).filter((x): x is Id => !!x) };
      factions[f.id].surveyed.push(c.id);
      // The capital starts with a builders' yard and a scouts' lodge.
      const halls = engine.races.of(f.id)?.deeps;
      if (halls && rid === f.capital && engine.races.diggable(f.id, c.id)) cities[c.id].deep = { level: 1, unrest: 0, stance: "steady" };
      if (rid === f.capital && !engine.isCrossroads(c.id)) for (const b of engine.races.buildings(f.id)) if (b.trains) cities[c.id].buildings.push(b.id);
      // The first outpost starts with a barracks, so settler caravans can set out from it.
      const hall = engine.races.building(f.id, "barracks");
      if (rid === f.capital && !engine.isCrossroads(c.id) && !cities[c.id].buildings.includes(hall)) cities[c.id].buildings.push(hall);
    }
    engine.research.initialize(factions[f.id], true);
    // The harbour a realm begins with: its yard and the ships already lying there.
    if (f.harbor && cities[f.harbor.city]?.owner === f.id)
      engine.naval.state.ports[f.harbor.city] = { yard: f.harbor.yard, ships: { ...f.harbor.ships }, orders: [], offers: [], nextOffer: 1 };
    const cap = engine.capitalCity(f.id);
    if (cap) {
      const lid = state.nextId++;
      const names = engine.scoutNames(f.id);
      const lname = names[(lid + state.factionOrder.indexOf(f.id)) % names.length];
      factions[f.id].leaders.push({ id: lid, name: lname, birthYear: initialLeaderBirthYear(state.date.year) });
      state.units.push({ id: state.nextId++, faction: f.id, kind: "scout", name: `Zwiadowcy ${lname}`, leader: lid, at: cap, route: [] });
      state.units.push({ id: state.nextId++, faction: f.id, kind: "builder", name: "Budowniczowie", at: cap, route: [] });
    }
  }
  engine.delves.initialize();
  for (const fid of state.factionOrder) factions[fid].income = engine.monthlyBalance(fid).total;
  return state;
}

/** Sets up a sleeping power: the greatest outpost, every building at its best, and its armies at home. */
function raisePower(engine: Engine, f: FactionDef) {
  const { state, world, content } = engine, power = f.sleeping!;
  for (const rid of f.regions) {
    const c = regionCenter(world, rid);
    if (!c) continue;
    const buildings = [...new Set([
      ...engine.deposits(c.id).map((d) => engine.buildingFor(d.resource, f.id)?.id),
      ...engine.races.buildings(f.id).filter((b) => b.trains).map((b) => b.id),
      engine.races.building(f.id, "barracks"),
    ].filter((x): x is Id => !!x))];
    state.cities[c.id] = {
      owner: f.id, level: 6, pop: startingPop({ world, content }, c, 6), buildings,
      buildingLevels: Object.fromEntries(buildings.map((id) => [id, 5])),
      modules: ["ramparts", "archer_tower", "ballista_bastion", "arcane_spire"],
    };
    state.factions[f.id].surveyed.push(c.id);
  }
  engine.research.initialize(state.factions[f.id], true);
  const home = engine.capitalCity(f.id);
  if (!home) return;
  for (let i = 0; i < power.armies; i++) state.units.push({
    id: state.nextId++, faction: f.id, kind: "army", name: `${f.name}: ${i + 1}. armia`, at: home, route: [],
    companies: [...power.companies], companyLevels: Object.fromEntries(power.companies.map((_, slot) => [slot, power.level])),
  });
  if (f.harbor && state.cities[f.harbor.city]?.owner === f.id)
    engine.naval.state.ports[f.harbor.city] = { yard: f.harbor.yard, ships: { ...f.harbor.ships }, orders: [], offers: [], nextOffer: 1 };
}

export interface IncomeBreakdown {
  total: Record<Id, number>;
  lines: { label: string; bag: ResourceBag }[];
  recipes: RecipeStatus[];
  cities: Record<Id, Record<Id, number>>;
}

export interface RecipeStatus {
  city: Id;
  building: Id;
  inputs: ResourceBag;
  outputs: ResourceBag;
  blocked?: "workers" | "inputs";
}

export interface BuildingZone {
  id: Id | null;
  name: string;
  capacity: number;
  buildings: Id[];
  pending: Project[];
  accepts?: Id[];
}

const BASE_BUILDING_LEVEL: BuildingLevelDef = { level: 1, cost: 1, days: 1, output: 1, jobs: 1, housing: 1, upkeep: 1, training: 1 };

/**
 * The simulation core. Pure TypeScript, no DOM: runs in a Web Worker, in tests
 * and in headless balance runs alike. All mutation goes through apply() and step().
 */
/** Monthly surplus a computer realm keeps before it builds anything but farms and markets, and before it takes another town. */
const AI_SPARE = { food: 1, gold: 3, claim: 1 };
/** A realm short of income still takes land while its treasury covers the shortfall for this many months. */
const AI_RUNWAY = 60;
const AI_NEST_EGG = 300;

export class Engine {
  readonly world: WorldDef;
  readonly content: ContentDef;
  readonly scenario: ScenarioDef;
  readonly graph: CityGraph;
  readonly cityById: Map<Id, SettlementDef>;
  readonly research: ResearchSystem;
  readonly companyById: ReadonlyMap<Id, CompanyDef>;
  /** Monsters, events, dungeons and bandit camps. */
  readonly wilds: WildsSystem;
  readonly naval: NavalSystem;
  /** Scout parties and their dungeon expeditions. */
  readonly delves: DelveSystem;
  /** Lesser enemies, bosses, what they leave and whom their death wakes. */
  readonly spoils: SpoilsSystem;
  /** Battles in the campaign. */
  readonly war: WarSystem;
  /** Outpost modules and their garrisons. */
  readonly starbase: StarbaseSystem;
  /** Relations, treaties, claims, wars and peace (docs/systems/DIPLOMACY.md). */
  readonly diplomacy: DiplomacySystem;
  /** The market and deals between factions (docs/systems/TRADE.md). */
  readonly trade: TradeSystem;
  /** Neutral enclaves and their mercenaries (docs/systems/ENCLAVES.md). */
  readonly enclaves: EnclaveSystem;
  readonly powers: PowerSystem;
  readonly awakening: AwakeningSystem;
  readonly strategist: StrategistSystem;
  /** Traits, building sets, the deeps and the clan moot (docs/systems/DWARVES.md). */
  readonly races: RaceSystem;
  /** Crossed and closed borders. */
  readonly borders: BorderSystem;
  /** Old portals between far places (docs/systems/PORTALS.md). */
  readonly portals: PortalSystem;
  /** Strongholds only armies can take (docs/systems/RAIDS.md). */
  readonly raids: RaidSystem;
  readonly data: GameData;
  private depositCache = new Map<Id, Deposit[]>();
  private pointsByCity = new Map<Id, PointOfInterestDef[]>();
  state: GameState;

  constructor(data: GameData, state: GameState) {
    this.data = data;
    this.world = data.world;
    this.content = data.content;
    this.scenario = data.scenario;
    nameRealms(data.scenario, state.factions);
    this.research = new ResearchSystem(data.content.research, data.scenario.seed, data.content, (faction) => raceOfFaction(data.content, data.scenario, faction));
    this.companyById = new Map([...DEFAULT_ENCLAVES.companies, ...(data.content.companies ?? [])].map((company) => [company.id, company]));
    this.state = state;
    this.graph = new CityGraph(data.world, data.content);
    this.cityById = new Map(data.world.settlements.map((s) => [s.id, s]));
    for (const point of data.content.pointsOfInterest ?? []) {
      if (!this.cityById.has(point.city)) continue;
      const points = this.pointsByCity.get(point.city) ?? [];
      points.push(point);
      this.pointsByCity.set(point.city, points);
    }
    this.races = new RaceSystem(this);
    this.wilds = new WildsSystem(this);
    this.naval = new NavalSystem(this);
    this.spoils = new SpoilsSystem(this);
    this.war = new WarSystem(this);
    this.starbase = new StarbaseSystem(this);
    this.diplomacy = new DiplomacySystem(this);
    this.borders = new BorderSystem(this);
    this.trade = new TradeSystem(this);
    this.enclaves = new EnclaveSystem(this);
    this.powers = new PowerSystem(this);
    this.awakening = new AwakeningSystem(this);
    this.strategist = new StrategistSystem(this);
    this.portals = new PortalSystem(this);
    this.raids = new RaidSystem(this);
    this.delves = new DelveSystem(this);
    if (!state.wilds) this.wilds.initialize();
    this.delves.initialize();
    // The Alliance and the Horde stand from the first day.
    void this.diplomacy.state;
  }

  /** `seed` draws which lairs are taken; the scenario's own when none is given. */
  static newGame(data: GameData, seed = data.scenario.seed): Engine {
    const engine = new Engine(data, createInitialState(data.world, data.content, data.scenario));
    engine.spoils.scatter(seed);
    const governments = data.content.governments;
    if (data.scenario.realmNames && governments) {
      let n = seed >>> 0;
      const random = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
      for (const [id, realm] of Object.entries(drawRealms(governments, data.scenario, random))) {
        const f = engine.state.factions[id];
        if (f) f.realm = realm;
      }
      nameRealms(data.scenario, engine.state.factions);
    }
    // Old enemies and allies know each other from the first day.
    if (data.content.diplomacy?.start) void engine.diplomacy.state;
    return engine;
  }

  // ---------------------------------------------------------------- queries

  /** A realm's bonus: what it has researched, what its people are like, who leads them, and what it brought from raids. */
  bonus(faction: Id, target: BonusTarget): number {
    const state = this.state.factions[faction];
    // Raid gifts name buildings by their shared role ("barracks"), whatever each race calls its own.
    const gift = target.startsWith("output:") ? `output:${this.races.role(target.slice(7))}` : target;
    return this.research.bonus(state, target) + this.races.bonus(faction, target) + this.raids.bonus(state, gift)
      + (this.diplomacy?.senate.bonus(faction, target) ?? 0) + this.governmentBonus(faction, target);
  }

  government(faction: Id) {
    const id = this.state.factions[faction]?.realm?.government;
    return id ? this.content.governments?.governments.find((g) => g.id === id) : undefined;
  }

  private governmentBonus(faction: Id, target: BonusTarget) {
    return this.government(faction)?.bonuses.reduce((sum, b) => sum + (b.target === target ? b.amount : 0), 0) ?? 0;
  }

  scoutNames(faction: Id): string[] {
    return this.races.of(faction)?.leaders?.scouts ?? LEADER_NAMES;
  }

  /** How a faction plays itself. A playable realm nobody plays looks after its own affairs. */
  aiOf(faction: Id) {
    const def = this.scenario.factions.find((f) => f.id === faction);
    if (!def || faction === this.state.player) return "none";
    if (this.state.awakening?.awake[faction]) return "expander";
    return def.ai === "none" && def.id === (this.scenario.originalPlayer ?? this.scenario.playerFaction) ? "expander" : def.ai;
  }

  /** Cities held by a faction. */
  owned(faction: Id): Id[] {
    return Object.keys(this.state.cities).filter((c) => this.state.cities[c].owner === faction).sort();
  }

  ownerOf(city: Id): Id | null {
    return this.state.cities[city]?.owner ?? null;
  }

  /** A sea port: its size and mooring (content/naval.json). */
  harbor(city: Id) {
    return this.content.naval?.harbors[city];
  }

  /** What a port brings its owner every month by itself: no building, no workers. */
  portIncome(city: Id): ResourceBag | undefined {
    const harbor = this.harbor(city);
    return harbor && this.content.naval?.portIncome[harbor.size];
  }

  isCrossroads(city: Id): boolean {
    return this.cityById.get(city)?.kind === "crossroads";
  }

  /** A sleeping power: it holds its ground and does nothing else (FactionDef.sleeping). */
  sleeping(faction: Id) {
    if (this.state.awakening?.awake[faction]) return undefined;
    return this.scenario.factions.find((f) => f.id === faction)?.sleeping;
  }

  /** The faction's capital: the main town of its capital subregion. */
  capitalCity(faction: Id): Id | undefined {
    const def = this.scenario.factions.find((f) => f.id === faction);
    const rid = def?.enclave ? undefined : this.state.factions[faction]?.capital ?? def?.capital;
    return rid ? regionCenter(this.world, rid)?.id : undefined;
  }

  /** Where new parties are raised: the capital if it is still held, else any city of the faction. */
  homeCity(faction: Id): Id | undefined {
    const cap = this.capitalCity(faction);
    return cap && this.ownerOf(cap) === faction ? cap : this.owned(faction)[0];
  }

  regionOf(city: Id): Id {
    return this.cityById.get(city)?.region ?? "";
  }

  isImpassable(city: Id): boolean {
    const rid = this.regionOf(city);
    const r = this.world.regions.find((x) => x.id === rid);
    return !r || !!this.content.terrains.find((t) => t.id === r.terrain)?.impassable;
  }

  /** Cities the faction has heard of: surveyed or held ones and their road neighbours. */
  seen(faction: Id): Set<Id> {
    return seenCities(this.graph, this.state, faction);
  }

  isSurveyed(faction: Id, city: Id): boolean {
    return this.state.factions[faction]?.surveyed.includes(city) || this.ownerOf(city) === faction;
  }

  /** What the city can yield (deposits are known to a faction once it has surveyed the city). */
  deposits(city: Id): Deposit[] {
    let d = this.depositCache.get(city);
    if (!d) {
      d = depositsOf(this.world, this.content, this.scenario.seed, this.cityById.get(city)!);
      const more = this.content.deposits?.[city];
      if (more) {
        d = d.map((x) => ({ resource: x.resource, amount: x.amount + (more[x.resource] ?? 0) }));
        for (const [resource, amount] of Object.entries(more)) if (amount && !d.some((x) => x.resource === resource)) d.push({ resource, amount });
        d.sort((a, b) => a.resource.localeCompare(b.resource));
      }
      this.depositCache.set(city, d);
    }
    // Deposits found by events live in the state (the cache only holds what the map itself gives).
    const extra = this.wilds.extraDeposits(city);
    if (!extra) return d;
    const merged = new Map(d.map((x) => [x.resource, x.amount]));
    for (const [k, v] of Object.entries(extra)) if (v) merged.set(k, (merged.get(k) ?? 0) + v);
    return [...merged].map(([resource, amount]) => ({ resource, amount })).sort((a, b) => a.resource.localeCompare(b.resource));
  }

  anomaly(city: Id) {
    if (this.isCrossroads(city)) return undefined;
    return anomalyOf(this.content, this.scenario.seed, city);
  }

  trainerBuilding(faction: Id, kind: "scout" | "builder") {
    return this.races.buildings(faction).find((b) => b.trains === kind);
  }

  /** The held city that raises this kind of party: the capital first. */
  trainingCity(faction: Id, kind: "scout" | "builder"): Id | undefined {
    const b = this.trainerBuilding(faction, kind);
    if (!b) return undefined;
    const cap = this.capitalCity(faction);
    const has = (c: Id) => this.state.cities[c].buildings.includes(b.id);
    if (cap && has(cap)) return cap;
    return this.owned(faction).find(has);
  }

  trainingDays(city: Id, kind: "scout" | "builder"): number {
    const building = this.trainerBuilding(this.ownerOf(city) ?? "", kind);
    const factor = building ? this.buildingProfile(city, building.id).training : 1;
    const bonus = this.trainingBonus(this.ownerOf(city) ?? "") + leaderBonus(this.governor(city), "training");
    const days = Math.ceil(this.content.rules[kind].days * factor);
    return Math.max(1, Math.round(days / (1 + bonus)));
  }

  private trainingBonus(faction: Id) {
    return this.bonus(faction, "training") + leaderBonus(this.councillor(faction, "marshal"), "training");
  }

  companyDays(faction: Id, city: Id, company: CompanyDef) {
    const bonus = this.trainingBonus(faction) + leaderBonus(this.governor(city), "training") + this.starbase.trainingBonus(city);
    return Math.max(1, Math.round(company.days * this.buildingProfile(city, this.races.building(faction, "barracks")).training / (1 + bonus)));
  }

  armiesAt(faction: Id, city: Id) {
    return this.unitsOf(faction).filter((unit) => unit.kind === "army" && unit.at === city && !unit.leg && !unit.route.length && !unit.inRaid);
  }

  armyCapacity(faction: Id, general?: Leader) {
    return BASE_ARMY_CAPACITY + this.bonus(faction, "armyCapacity") +
      (general ? leaderRank(general).level - 1 + (general.trait === "drillmaster" ? 1 : 0) : 0);
  }

  armyCommandCost(army: Unit, slots?: number[]) {
    const roster = army.companies ?? [];
    return (slots ?? roster.map((_, slot) => slot)).reduce((total, slot) => {
      const equipment = army.companyKits?.[slot];
      return total + companyCommandCost(this.companyById.get(roster[slot])) + (equipment ? kitSummary(equipment.gear).extraCommand : 0);
    }, 0);
  }

  militaryCapacity(faction: Id) {
    const marshal = this.councillor(faction, "marshal");
    const hall = this.races.building(faction, "barracks");
    const barracks = this.owned(faction).reduce((total, city) => {
      const settlement = this.state.cities[city];
      return total + (settlement.buildings.includes(hall) && !settlement.suspendedBuildings?.includes(hall)
        ? this.buildingProfile(city, hall).level * 2 : 0);
    }, 0);
    const limit = BASE_MILITARY_CAPACITY + barracks + this.bonus(faction, "militaryCapacity") +
      (marshal ? leaderRank(marshal).level * 2 + (marshal.trait === "recruiter" ? 2 : 0) : 0);
    const used = this.unitsOf(faction).filter((unit) => unit.kind === "army" && !unit.contract && !unit.lent)
      .reduce((total, unit) => total + this.armyCommandCost(unit), 0);
    return { used, limit, surcharge: Math.max(0, used / limit - 1) };
  }

  private armyTransfer(faction: Id, sourceId: number, targetId: number | null, slots: number[]) {
    const source = this.unitsOf(faction).find((unit) => unit.id === sourceId && unit.kind === "army");
    const stationed = source ? this.armiesAt(faction, source.at) : [];
    const target = stationed.find((unit) => unit.id === targetId);
    const size = source?.companies?.length ?? 0;
    let reason: string | undefined;
    if (!source || !stationed.includes(source) || (targetId !== null && (!target || target === source)))
      reason = "Armie muszą pozostawać na postoju w tej samej osadzie.";
    else if (source.contract || target?.contract || source.lent || target?.lent)
      reason = MERCENARY;
    else if (!slots.length || new Set(slots).size !== slots.length || slots.some((slot) => !Number.isInteger(slot) || slot < 0 || slot >= size))
      reason = "Zaznacz kompanie do przeniesienia.";
    else if (targetId === null && slots.length === size)
      reason = "Podział musi pozostawić co najmniej jedną kompanię w armii źródłowej.";
    else if (this.state.factions[faction].projects.some((project) => project.kind === "company" && project.army === sourceId &&
      project.companySlot !== undefined && slots.includes(project.companySlot)))
      reason = "Zaznaczona kompania czeka na szkolenie lub jest w trakcie szkolenia.";
    else if ((target ? this.armyCommandCost(target) : 0) + this.armyCommandCost(source, slots) > this.armyCapacity(faction, target && this.unitLeader(target)))
      reason = "Przeniesienie przekroczyłoby limit armii docelowej.";
    return { source, target, reason };
  }

  canTransferCompanies(faction: Id, source: number, target: number | null, slots: number[]): CommandResult {
    const { reason } = this.armyTransfer(faction, source, target, slots);
    return reason ? { ok: false, reason } : { ok: true };
  }

  private newArmy(faction: Id, city: Id) {
    const id = this.state.nextId++;
    const army: Unit = { id, faction, kind: "army", name: `Armia ${id}`, companies: [], at: city, route: [] };
    this.state.units.push(army);
    return army;
  }

  private addCompany(army: Unit, company: Id, level: number, kit?: EquippedKit, men?: number, xp?: number) {
    const slot = (army.companies ??= []).push(company) - 1;
    if (level > 1) (army.companyLevels ??= {})[slot] = level;
    if (kit) (army.companyKits ??= {})[slot] = kit;
    if (men !== undefined) (army.companyMen ??= {})[slot] = men;
    if (xp) (army.companyXp ??= {})[slot] = xp;
  }

  private transferCompanies(faction: Id, sourceId: number, targetId: number | null, slots: number[]): CommandResult {
    const transfer = this.armyTransfer(faction, sourceId, targetId, slots);
    if (transfer.reason) return { ok: false, reason: transfer.reason };
    const source = transfer.source!;
    const target = transfer.target ?? this.newArmy(faction, source.at);
    const roster = source.companies!;
    const levels = source.companyLevels;
    const kits = source.companyKits;
    const men = source.companyMen, xp = source.companyXp;
    const remap = new Map<number, number>();
    source.companies = [];
    source.companyLevels = undefined;
    source.companyKits = undefined;
    source.companyMen = undefined;
    source.companyXp = undefined;
    roster.forEach((company, slot) => {
      const moving = slots.includes(slot);
      if (!moving) remap.set(slot, source.companies!.length);
      this.addCompany(moving ? target : source, company, levels?.[slot] ?? 1, kits?.[slot], men?.[slot], xp?.[slot]);
    });
    for (const project of this.state.factions[faction].projects) {
      if (project.kind !== "company" || project.army !== source.id) continue;
      if (project.companySlot !== undefined) project.companySlot = remap.get(project.companySlot)!;
      else if (!source.companies.length) project.army = target.id;
    }
    if (!source.companies.length) this.state.units = this.state.units.filter((unit) => unit !== source);
    return { ok: true };
  }

  /** Army power (Stellaris-style single number): see armyPower in core/battle/profiles. */
  armyPower(unit: Unit) {
    const general = this.unitLeader(unit);
    return armyPower((unit.companies ?? []).flatMap((_, slot) => {
      const company = this.armyCompanies(unit)[slot];
      return company ? [{ company, men: this.war.men(unit, slot) }] : [];
    }), general ? leaderRank(general).level : 0);
  }

  armyStrength(unit: Unit) {
    return (unit.companies ?? []).reduce((total, _, slot) => total + this.war.men(unit, slot), 0);
  }

  armyCompanies(unit: Unit) {
    return (unit.companies ?? []).map((id, slot) => {
      const company = this.companyById.get(id);
      return company && equippedCompany(companyProfile(company, unit.companyLevels?.[slot] ?? 1), unit.companyKits?.[slot]?.gear);
    });
  }

  buildingName(id: Id) {
    return this.content.buildings.find((b) => b.id === id)?.name ?? id;
  }

  private canTrainAt(faction: Id, city: Id, company: CompanyDef): CommandResult {
    const f = this.state.factions[faction];
    const state = this.state.cities[city];
    if (!f || state?.owner !== faction) return { ok: false, reason: "Szkolenie wymaga własnej osady." };
    if ((company.race ?? "human") !== this.races.id(faction)) return { ok: false, reason: "Twój lud nie szkoli takich oddziałów." };
    const hall = this.races.building(faction, "barracks");
    if (!state.buildings.includes(hall)) return { ok: false, reason: `Potrzebny budynek: ${this.buildingName(hall)}.` };
    if (this.buildingProfile(city, hall).level < company.barracksLevel)
      return { ok: false, reason: `${this.buildingName(hall)}: potrzebny poziom ${company.barracksLevel}.` };
    const gates = this.research.companyGate(f, company.id);
    if (gates.length) return { ok: false, reason: `Wymaga technologii: ${gates.map((tech) => tech.name).join(" lub ")}.` };
    if (state.suspendedBuildings?.includes(hall)) return { ok: false, reason: `${this.buildingName(hall)}: praca wstrzymana.` };
    return { ok: true };
  }

  templateCheck(faction: Id, companyId: Id, name: string, gear: Equipment, template?: number): CommandResult {
    const company = this.companyById.get(companyId);
    const state = this.state.factions[faction];
    if (!company || !state) return { ok: false, reason: "Nieznany typ kompanii." };
    if (typeof name !== "string" || !name.trim() || name.trim().length > 48)
      return { ok: false, reason: "Nazwa szablonu powinna mieć od 1 do 48 znaków." };
    if (template !== undefined && !state.templates?.some((entry) => entry.id === template && entry.company === companyId))
      return { ok: false, reason: "Nie znaleziono szablonu tego typu kompanii." };
    if (state.templates?.some((entry) => entry.id !== template && entry.company === companyId &&
      entry.name.toLocaleLowerCase("pl") === name.trim().toLocaleLowerCase("pl")))
      return { ok: false, reason: "Ten typ kompanii ma już szablon o tej nazwie." };
    const reason = checkKit(company, gear, state.research?.completed ?? [], (id) => this.research.technology(faction, id)?.name ?? id);
    return reason ? { ok: false, reason } : { ok: true };
  }

  private kitForTemplate(faction: Id, company: Id, template?: number) {
    return this.state.factions[faction]?.templates?.find((entry) => entry.company === company && entry.id === template);
  }

  recruitmentProfile(faction: Id, company: CompanyDef, level: number, template?: number) {
    const profile = companyProfile(company, level);
    const kit = this.kitForTemplate(faction, company.id, template);
    if (!kit) return profile;
    const { cost, load } = kitSummary(kit.gear);
    addBag(profile.cost, cost);
    return { ...equippedCompany(profile, kit.gear), days: profile.days + load };
  }

  refitCompanyCheck(faction: Id, armyId: number, slot: number, template: number | null): CommandResult & { cost?: ResourceBag } {
    const unit = this.unitsOf(faction).find((entry) => entry.id === armyId && entry.kind === "army");
    const definition = unit && this.companyById.get(unit.companies?.[slot] ?? "");
    if (!unit || !definition || !this.armiesAt(faction, unit.at).includes(unit) || this.ownerOf(unit.at) !== faction)
      return { ok: false, reason: "Przezbrojenie wymaga postoju we własnej osadzie." };
    if (unit.contract || unit.lent) return { ok: false, reason: MERCENARY };
    const city = this.state.cities[unit.at];
    const armory = this.races.building(faction, "armory");
    if (!city.buildings.includes(armory) || city.suspendedBuildings?.includes(armory))
      return { ok: false, reason: `Potrzebny czynny budynek w osadzie: ${this.buildingName(armory)}.` };
    const kit = template === null ? undefined : this.kitForTemplate(faction, definition.id, template);
    if (template !== null && !kit) return { ok: false, reason: "Brak szablonu dla tej kompanii." };
    const previous = unit.companyKits?.[slot]?.gear;
    if (kit) {
      const check = this.templateCheck(faction, definition.id, kit.name, kit.gear, kit.id);
      if (!check.ok) return check;
    }
    const { cost, extraCommand } = kitSummary(kit?.gear ?? {}, previous);
    const used = this.armyCommandCost(unit);
    const next = used - kitSummary(previous ?? {}).extraCommand + extraCommand;
    if (next > used && next > this.armyCapacity(faction, this.unitLeader(unit)))
      return { ok: false, reason: "Zestaw przekracza limit dowodzenia armii.", cost };
    if (!canAfford(this.state.factions[faction].resources, cost)) return { ok: false, reason: "Brak surowców do przezbrojenia.", cost };
    return { ok: true, cost };
  }

  /** Companies a faction's people can raise at all (the player's when none is named). */
  recruitableCompanies(faction: Id = this.state.player) {
    const race = this.races.id(faction);
    return [...this.companyById.values()].filter((company) => company.recruitable !== false && (company.race ?? "human") === race);
  }

  canRecruitCompany(faction: Id, city: Id, companyId: Id, target?: number, level = 1, template?: number): CommandResult {
    const definition = this.companyById.get(companyId);
    if (!definition || !companyLevels.some((rank) => rank === level)) return { ok: false, reason: "Wybierz dostępny oddział i poziom od 1 do 5." };
    if (definition.recruitable === false) return { ok: false, reason: "Ta kompania jest wycofana z werbunku." };
    const kit = this.kitForTemplate(faction, companyId, template);
    if (template !== undefined && !kit) return { ok: false, reason: "Brak szablonu dla tej kompanii." };
    if (kit) {
      const check = this.templateCheck(faction, companyId, kit.name, kit.gear, kit.id);
      if (!check.ok) return check;
    }
    const company = this.recruitmentProfile(faction, definition, level, template);
    if (companyCommandCost(company) + (kit ? kitSummary(kit.gear).extraCommand : 0) > BASE_ARMY_CAPACITY)
      return { ok: false, reason: "Kompania musi mieścić się w bazowym limicie dowodzenia armii." };
    const location = this.canTrainAt(faction, city, company);
    if (!location.ok) return location;
    if (target !== undefined) {
      const army = this.armiesAt(faction, city).find((unit) => unit.id === target);
      if (!army) return { ok: false, reason: "Armia musi stacjonować w mieście werbunku." };
      if (army.contract || army.lent) return { ok: false, reason: MERCENARY };
    }
    return canAfford(this.state.factions[faction].resources, company.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów lub rezerw." };
  }

  companyUpgrade(faction: Id, armyId: number, slot: number) {
    const army = this.unitsOf(faction).find((unit) => unit.id === armyId && unit.kind === "army");
    const definition = this.companyById.get(army?.companies?.[slot] ?? "");
    const currentLevel = army?.companyLevels?.[slot] ?? 1;
    const level = companyLevels.find((rank) => rank === currentLevel + 1);
    if (!army || army.contract || army.lent || !definition || level === undefined) return undefined;
    const company = companyProfile(definition, level);
    const current = companyProfile(definition, currentLevel);
    const cost = Object.fromEntries(Object.entries(company.cost).map(([id, value]) => [id, value - (current.cost[id] ?? 0)]));
    const days = this.companyDays(faction, army.at, { ...company, days: Math.ceil(company.days / 2) });
    const alreadyQueued = this.state.factions[faction].projects.some((project) =>
      project.kind === "company" && project.army === armyId && project.companySlot === slot);
    const check = army.leg || army.route.length || army.inRaid ? { ok: false, reason: "Armia musi stacjonować w osadzie." }
      : alreadyQueued ? { ok: false, reason: "Ta kompania ma już zlecenie szkolenia." }
      : this.canTrainAt(faction, army.at, company);
    if (check.ok && !canAfford(this.state.factions[faction].resources, cost)) return {
      company, cost, days, city: army.at, check: { ok: false, reason: "Brak zasobów lub rezerw." },
    };
    return { company, cost, days, city: army.at, check };
  }

  canAssignGeneral(faction: Id, army: number, leader: number | null): CommandResult {
    const unit = this.unitsOf(faction).find((item) => item.id === army && item.kind === "army");
    if (!unit || unit.leg || unit.route.length || unit.inRaid || this.ownerOf(unit.at) !== faction)
      return { ok: false, reason: "Dowódcę można zmienić podczas postoju we własnej osadzie." };
    const person = this.state.factions[faction].leaders.find((item) => item.id === leader);
    if (leader !== null && (!person || leaderCareer(person) !== "marshal")) return { ok: false, reason: "Potrzebny jest generał." };
    if (leader !== unit.leader && this.armyCommandCost(unit) > this.armyCapacity(faction, person))
      return { ok: false, reason: "Armia przekroczyłaby limit dowodzenia po zmianie generała." };
    if (person && this.unitsOf(faction).some((item) => item.id !== army && item.leader === leader))
      return { ok: false, reason: "Ten generał dowodzi już inną armią." };
    return { ok: true };
  }

  /** A hired leader no party or project uses yet. */
  freeLeader(faction: Id, leader?: number) {
    const f = this.state.factions[faction];
    const used = new Set([...this.unitsOf(faction).map((u) => u.leader), ...f.projects.map((p) => p.leader)]);
    return f.leaders.find((l) => leaderCareer(l) === "scout" && (leader === undefined || l.id === leader) && !used.has(l.id));
  }

  /** Raising a party needs the building for it (and, for scouts, a hired leader). */
  canRecruit(faction: Id, kind: "scout" | "builder", leader?: number): CommandResult {
    const f = this.state.factions[faction];
    const rules = this.content.rules;
    const b = this.trainerBuilding(faction, kind);
    if (!this.trainingCity(faction, kind)) return { ok: false, reason: `Potrzebny budynek: ${b?.name ?? "?"}.` };
    if (f.projects.some((p) => p.kind === kind)) return { ok: false, reason: kind === "scout" ? "Zwiadowcy są już werbowani." : "Budowniczowie są już werbowani." };
    if (kind === "scout" && !this.freeLeader(faction, leader))
      return { ok: false, reason: leader === undefined ? "Zatrudnij najpierw przywódcę zwiadowców." : "Ten przywódca zwiadowców jest niedostępny." };
    if (!canAfford(f.resources, rules[kind].cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  leaderCandidates(faction: Id) {
    return candidatesFor(this.state.date, this.state.factions[faction].leaders, this.scenario.startDate.year, this.races.of(faction)?.leaders).filter((candidate) =>
      candidate.rarity !== "epic" || !Object.values(this.state.factions).some((other) =>
        other.leaders.some((leader) => leader.candidate === candidate.key)),
    );
  }

  councillor(faction: Id, seat: CouncilSeat) {
    const state = this.state.factions[faction];
    return state?.leaders.find((leader) => leader.id === state.council?.[seat] && leaderCareer(leader) === seat);
  }

  canHire(faction: Id, key?: string): CommandResult {
    const f = this.state.factions[faction];
    if (key !== undefined) {
      const candidate = this.leaderCandidates(faction).find((item) => item.key === key);
      if (!candidate) return { ok: false, reason: "Ten kandydat jest niedostępny." };
      if (!this.owned(faction).length) return { ok: false, reason: "Potrzebujesz własnej osady." };
      if (!canAfford(f.resources, candidate.cost)) return { ok: false, reason: "Brak zasobów." };
      return { ok: true };
    }
    if (!this.trainingCity(faction, "scout")) return { ok: false, reason: `Potrzebny budynek: ${this.trainerBuilding(faction, "scout")?.name ?? "?"}.` };
    if (this.freeLeader(faction)) return { ok: false, reason: "Masz już wolnego przywódcę." };
    if (!canAfford(f.resources, this.content.rules.leader.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  buildingFor(resource: Id, faction: Id = this.state.player): BuildingDef | undefined {
    return this.races.buildings(faction).find((b) => b.resource === resource);
  }

  pointsOfInterest(faction: Id, city: Id): readonly PointOfInterestDef[] {
    return this.isSurveyed(faction, city) ? this.pointsByCity.get(city) ?? [] : [];
  }

  availableBuildings(faction: Id, city: Id): BuildingDef[] {
    if (!this.cityById.has(city)) return [];
    if (this.isCrossroads(city)) return this.content.buildings.filter((b) => b.id === "crossroads_palisade");
    const points = this.pointsOfInterest(faction, city);
    const deposits = this.deposits(city);
    const barracks = this.races.building(faction, "barracks");
    return this.races.buildings(faction).filter((b) => {
      if (b.district) return this.districtMax(city, b.id) > 0;
      if (b.requiresDistrict) return this.districtSectors(city, b.requiresDistrict) > 0;
      if (b.id === barracks && this.districtSectors(city, this.races.building(faction, "district_military")) > 0) return true;
      if (b.recipe || b.housing != null || b.portal) return points.some((p) => p.building === b.id);
      if (b.id === barracks && this.companyById.size && (this.state.cities[city]?.level ?? 0) >= 2) return true;
      return b.trains || deposits.some((d) => d.resource === b.resource);
    });
  }

  districtSlots(city: Id) {
    const state = this.state.cities[city];
    const districtIds = new Set(this.content.buildings.filter((b) => b.district).map((b) => b.id));
    const built = state?.buildings.reduce((count, id) => count + (districtIds.has(id) ? this.districtSectors(city, id) : 0), 0) ?? 0;
    const queued = this.state.factions[state?.owner ?? ""]?.projects.filter((p) =>
      p.city === city && p.kind === "building" && !p.level && p.building != null && districtIds.has(p.building)).length ?? 0;
    const limit = (this.content.rules.outpostLevels.find((level) => level.level === state?.level)?.districtSlots ?? 0)
      + (state?.clearedLand ? 1 : 0) + (this.races.tier(city)?.districtSlots ?? 0)
      + (state?.level ? this.bonus(state.owner ?? "", "districtSlots") : 0);
    return { built, queued, limit };
  }

  /** The most sectors of one district this place has room for. */
  districtMax(city: Id, district: Id): number {
    const building = this.content.buildings.find((b) => b.id === district);
    const place = this.cityById.get(city);
    if (!building?.district || !place || this.isCrossroads(city)) return 0;
    const role = this.races.role(district);
    const terrain = this.world.regions.find((region) => region.id === this.regionOf(city))?.terrain ?? "";
    const standing = this.districtSectors(city, district);
    if (role === "district_housing" && !settleable(place)) return standing;
    if (!rawDistrictRoles.includes(role) && building.district.terrains && !building.district.terrains.includes(terrain)) return standing;
    return Math.max(standing, districtRoom({ role, building, city, seed: this.scenario.seed, kind: place.kind, terrain, deposits: this.deposits(city) }));
  }

  /**
   * The town's specialization slots: which districts hold them (raised or ordered) and how many are open.
   * Towns of older campaigns may hold more than the slots; they keep them all.
   */
  specializations(city: Id): { taken: Id[]; open: number } {
    const state = this.state.cities[city];
    const ordered = this.state.factions[state?.owner ?? ""]?.projects
      .flatMap((p) => p.city === city && p.kind === "building" && !p.level && p.building != null ? [p.building] : []) ?? [];
    const taken = [...new Set([...state?.buildings ?? [], ...ordered])].filter((id) =>
      this.content.buildings.some((b) => b.id === id && b.district) && isSpecialization(this.races.role(id)));
    return { taken, open: (state?.level ?? 0) >= secondSpecializationLevel ? 2 : 1 };
  }

  districtSectors(city: Id, district: Id): number {
    const state = this.state.cities[city];
    return state?.buildings.includes(district) ? state.districtSectors?.[district] ?? 1 : 0;
  }

  districtOutput(city: Id, building: BuildingDef): ResourceBag | undefined {
    const district = building.district;
    if (!district) return undefined;
    const ground = this.groundOutput(city, building);
    const chosen = this.districtSpecialization(city, building.id);
    if (!chosen) return ground;
    const output: ResourceBag = {};
    for (const [resource, amount] of Object.entries(ground ?? {})) output[resource] = (amount ?? 0) * (1 + (chosen.bonus ?? 0));
    for (const [resource, amount] of Object.entries(chosen.output ?? {})) output[resource] = (output[resource] ?? 0) + (amount ?? 0);
    return output;
  }

  /** What this town's district has been turned to, if anything. */
  districtSpecialization(city: Id, district: Id) {
    const chosen = this.state.cities[city]?.districtSpecializations?.[this.races.role(district)];
    return chosen ? this.content.districtSpecializations?.find((item) => item.id === chosen) : undefined;
  }

  /** The technology a faction still lacks for a specialization, if any. */
  specializationGate(faction: Id, id: Id) {
    const spec = this.content.districtSpecializations?.find((item) => item.id === id);
    if (!spec || this.state.factions[faction]?.research?.completed.includes(spec.technology)) return undefined;
    return this.research.technology(faction, spec.technology);
  }

  canSpecialize(faction: Id, city: Id, id: Id, unit?: number, enqueue = false): CommandResult {
    const f = this.state.factions[faction];
    const spec = this.content.districtSpecializations?.find((item) => item.id === id);
    if (!f || !spec || this.ownerOf(city) !== faction) return { ok: false, reason: "Nieznana specjalizacja." };
    const district = this.races.building(faction, spec.district);
    const standing = this.state.cities[city].buildings.find((item) => this.races.role(item) === spec.district);
    if (!standing) return { ok: false, reason: "Najpierw zbuduj tę dzielnicę." };
    const gate = this.specializationGate(faction, id);
    if (gate) return { ok: false, reason: `Wymaga technologii: ${gate.name}.` };
    if (this.districtSpecialization(city, district)?.id === id) return { ok: false, reason: "Dzielnica ma już tę specjalizację." };
    if (f.projects.some((p) => p.city === city && p.kind === "specialize" && this.races.role(p.building ?? "") === spec.district))
      return { ok: false, reason: "Przebudowa tej dzielnicy już trwa." };
    const builder = this.needBuilder(faction, city, unit, enqueue);
    if (!builder.ok) return builder;
    if (!canAfford(f.resources, spec.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  private groundOutput(city: Id, building: BuildingDef): ResourceBag | undefined {
    const district = building.district;
    if (!district?.outputTerrains || !district.output) return district?.output;
    const terrain = this.world.regions.find((region) => region.id === this.regionOf(city))?.terrain ?? "";
    const native = Object.entries(district.output).filter(([resource]) => district.outputTerrains?.[resource]?.includes(terrain) ?? true);
    // Poor ground (open plains, fields) still gives a little timber and stone.
    return native.length ? Object.fromEntries(native) : Object.fromEntries(Object.entries(district.output)
      .filter(([resource]) => resource !== "ore").map(([resource, amount]) => [resource, (amount ?? 0) / 2]));
  }

  buildingZones(city: Id): BuildingZone[] {
    const state = this.state.cities[city];
    if (!state?.owner) return [];
    const projects = this.state.factions[state.owner].projects
      .filter((p) => p.city === city && p.kind === "building" && !p.level && !p.districtExpansion);
    const level = this.content.rules.outpostLevels.find((profile) => profile.level === state.level);
    const districts = this.content.buildings.filter((b) => b.district);
    const districtIds = new Set(districts.map((b) => b.id));
    const buildings = state.buildings.filter((id) => !districtIds.has(id));
    const createZone = (id: Id | null, name: string, capacity: number, accepts?: Id[]): BuildingZone => ({
      id, name, capacity, accepts,
      buildings: buildings.filter((building) => (state.buildingDistricts?.[building] ?? null) === id),
      pending: projects.filter((p) => p.building != null && !districtIds.has(p.building) && (p.district ?? null) === id),
    });
    const center = createZone(null, "Centrum osady", level?.centerBuildingSlots ?? 6);
    // Works that dig another people's raw material stand at their pit, not in the town; halls below add room of their own.
    const outlying = new Set(this.content.resources.filter((r) => r.usedBy).map((r) => r.id));
    center.capacity += center.buildings.filter((id) => outlying.has(this.content.buildings.find((b) => b.id === id)?.resource ?? "")).length
      + (this.races.tier(city)?.level ?? 0);
    const legacy = center.buildings.filter((id) => state.buildingDistricts?.[id] === undefined).length
      + center.pending.filter((p) => p.district === undefined).length;
    center.capacity = Math.max(center.capacity, legacy);
    // A portal stands on ground of its own and never takes a parcel from the town.
    const portal = this.portals.building?.id;
    if (portal && (center.buildings.includes(portal) || center.pending.some((p) => p.building === portal))) center.capacity++;
    return [center, ...districts.filter((b) => state.buildings.includes(b.id)).map((b) => {
      const zone = createZone(b.id, b.name, (b.district?.buildingSlots ?? 2) + this.districtSectors(city, b.id) - 1
        + Math.floor((this.buildingProfile(city, b.id).level - 1) / 2), b.district?.accepts);
      if (b.district?.replaces?.length) zone.capacity = Math.max(zone.capacity, zone.buildings.length + zone.pending.length);
      return zone;
    })];
  }

  private availableZone(city: Id, building: Id, requested?: Id | null) {
    if (building === this.portals.building?.id) return this.buildingZones(city)[0];
    const required = this.content.buildings.find((item) => item.id === building)?.requiresDistrict;
    const zones = this.buildingZones(city).filter((zone) =>
      (!required || zone.id === required) && (!zone.accepts || zone.accepts.includes(building))
      && zone.buildings.length + zone.pending.length < zone.capacity);
    if (requested !== undefined) return zones.find((zone) => zone.id === requested);
    return zones.find((zone) => zone.accepts) ?? zones[0];
  }

  buildingProfile(city: Id, building: Id): BuildingLevelDef {
    const level = this.state.cities[city]?.buildingLevels?.[building] ?? 1;
    return this.content.rules.buildingLevels?.find((profile) => profile.level === level) ?? BASE_BUILDING_LEVEL;
  }

  buildingUpgrade(city: Id, building: BuildingDef) {
    if (!this.state.cities[city]?.buildings.includes(building.id)) return undefined;
    const next = this.content.rules.buildingLevels?.find((profile) => profile.level === this.buildingProfile(city, building.id).level + 1);
    if (!next) return undefined;
    const cost = Object.fromEntries(Object.entries(building.cost).map(([id, amount]) => [id, Math.ceil((amount ?? 0) * next.cost)]));
    return { level: next.level, cost, days: this.buildDays(city, building.days * next.days) };
  }

  buildDays(city: Id, days: number) {
    const owner = this.ownerOf(city) ?? "";
    const bonus = this.bonus(owner, "construction")
      + leaderBonus(this.councillor(owner, "steward"), "construction") + leaderBonus(this.governor(city), "construction");
    return Math.max(1, Math.round(Math.ceil(days) / (1 + bonus)));
  }

  governor(city: Id) {
    const state = this.state.cities[city];
    return this.state.factions[state?.owner ?? ""]?.leaders.find((leader) => leader.id === state?.governor);
  }

  canAssignGovernor(faction: Id, city: Id, leader: number | null): CommandResult {
    if (this.ownerOf(city) !== faction || this.isCrossroads(city)) return { ok: false, reason: "Gubernator potrzebuje własnej osady." };
    if (leader === null) return { ok: true };
    const state = this.state.factions[faction];
    const person = state.leaders.find((candidate) => candidate.id === leader);
    if (!person || leaderCareer(person) === "scout") return { ok: false, reason: "Wybierz zatrudnionego urzędnika, marszałka lub uczonego." };
    if (this.owned(faction).some((other) => city !== other && this.state.cities[other].governor === leader))
      return { ok: false, reason: "Ten bohater zarządza już inną osadą." };
    return { ok: true };
  }

  canDemolish(faction: Id, city: Id, id: Id): CommandResult {
    const state = this.state.cities[city];
    const definition = this.content.buildings.find((item) => item.id === id);
    if (state?.owner !== faction || !definition || !state.buildings.includes(id))
      return { ok: false, reason: "Wybierz własny ukończony budynek." };
    const projects = this.state.factions[faction].projects.filter((project) => project.city === city);
    if (projects.some((project) => project.building === id || (this.races.role(id) === "barracks" && (project.kind === "company" || project.kind === "settlers"))
      || (definition.trains && project.kind === definition.trains)))
      return { ok: false, reason: "Poczekaj na ukończenie bieżących zleceń." };
    const zone = definition.district && this.buildingZones(city).find((quarter) => quarter.id === id);
    if (zone && (zone.buildings.length || zone.pending.length))
      return { ok: false, reason: "Najpierw zwolnij wszystkie parcele dzielnicy." };
    return { ok: true };
  }

  canSuspendBuilding(faction: Id, city: Id, id: Id): boolean {
    const state = this.state.cities[city];
    const building = this.content.buildings.find((item) => item.id === id);
    return state?.owner === faction && state.buildings.includes(id)
      && !!(building?.recipe || building?.resource) && this.races.role(id) !== "barracks";
  }

  landObstacle(city: Id) {
    if (!this.cityById.has(city) || this.isCrossroads(city)) return undefined;
    return landObstacle(this.world.regions.find((region) => region.id === this.regionOf(city))?.terrain);
  }

  canClearLand(faction: Id, city: Id): CommandResult {
    const state = this.state.cities[city];
    const obstacle = this.landObstacle(city);
    if (!obstacle || state?.owner !== faction || state.clearedLand)
      return { ok: false, reason: "Brak terenu do przygotowania w tej osadzie." };
    if (this.hasProject(faction, city, "clearLand")) return { ok: false, reason: "Prace terenowe już trwają." };
    if (!canAfford(this.state.factions[faction].resources, obstacle.cost)) return { ok: false, reason: "Brak zasobów." };
    return this.needBuilder(faction, city, undefined, true);
  }

  hasProject(faction: Id, city: Id, kind?: Project["kind"]): boolean {
    return this.state.factions[faction].projects.some((p) => p.city === city && (!kind || p.kind === kind));
  }

  popOf(city: Id): number {
    return this.state.cities[city]?.pop ?? 0;
  }

  housing(city: Id): number {
    const c = this.cityById.get(city);
    if (!c) return 0;
    const state = this.state.cities[city];
    let total = housingOf(this, c, state?.level ?? 0);
    for (const id of state?.buildings ?? []) {
      const building = this.content.buildings.find((b) => b.id === id);
      const sectors = building?.district ? this.districtSectors(city, id) : 1;
      total += Math.round((building?.housing ?? 0) * this.buildingProfile(city, id).housing * sectors);
    }
    total += this.races.tier(city)?.housing ?? 0;
    return Math.round(total * (1 + this.bonus(state?.owner ?? "", "housing") + (this.races.estates.charter(city)?.housing ?? 0)));
  }

  /** Only a faction's own inhabitants and workplaces participate in its local workforce. */
  workforce(region: Id, faction: Id) {
    let pop = 0;
    const places: Workplace[] = [];
    const terrain = this.world.regions.find((item) => item.id === region)?.terrain ?? "";
    for (const city of this.owned(faction)) {
      if (this.regionOf(city) !== region) continue;
      const state = this.state.cities[city];
      pop += state.pop;
      const deeps = this.races.workplace(city);
      if (deeps) places.push(deeps);
      for (const id of [...state.buildings].sort()) {
        if (state.suspendedBuildings?.includes(id)) continue;
        const building = this.content.buildings.find((b) => b.id === id);
        if (building && building.jobs > 0) {
          const sectors = building.district ? this.districtSectors(city, id) : 1;
          const capacity = Math.round(building.jobs * this.buildingProfile(city, id).jobs * sectors);
          const occupation = building.district?.occupationByTerrain?.[terrain] ?? building.occupation;
          if (capacity > 0) places.push({ city, building: id, occupation, capacity, filled: 0 });
        }
      }
    }
    const workers = Math.floor(pop * this.content.rules.pop.workerShare);
    const priority = this.state.factions[faction]?.workPriorities?.[region];
    const isPreferred = (place: Workplace) => priority != null && place.occupation === priority;
    const preferredCount = assignWorkers(places.filter(isPreferred), workers);
    const employed = preferredCount + assignWorkers(places.filter((place) => !isPreferred(place)), workers - preferredCount);
    const capacity = places.reduce((sum, place) => sum + place.capacity, 0);
    return { pop, workers, employed, capacity, places, priority };
  }

  /** Share of all work places staffed, 0..1. Production uses each building's own share. */
  staffing(region: Id, faction: Id): number {
    const { capacity, employed } = this.workforce(region, faction);
    return capacity ? employed / capacity : 1;
  }

  /** Cost of founding an outpost at a city: base cost plus more for every road stretch away from your land. */
  outpostCost(faction: Id, city: Id): ResourceBag {
    const rules = this.content.rules.outpost;
    // A port is as near as the fleet makes it.
    const hops = Math.min(this.hopsFromOwned(faction).get(city) ?? 1, this.naval.reaches(faction, city) ? 3 : Infinity);
    const bag: Record<Id, number> = {};
    addBag(bag, rules.cost);
    addBag(bag, rules.costPerDistance, Math.max(0, hops - 1));
    const discount = this.bonus(faction, "claim");
    if (discount) for (const id of Object.keys(bag)) bag[id] = Math.round(bag[id] / (1 + discount));
    return bag;
  }

  private hopsFromOwned(faction: Id): Map<Id, number> {
    const dist = new Map<Id, number>();
    const queue = this.owned(faction);
    for (const c of queue) dist.set(c, 0);
    for (let i = 0; i < queue.length; i++)
      for (const e of this.graph.neighbours(queue[i])) if (!dist.has(e.to)) (dist.set(e.to, dist.get(queue[i])! + 1), queue.push(e.to));
    return dist;
  }

  // ---------------------------------------------------------------- orders: checks

  canSurvey(faction: Id, city: Id, unit?: number): CommandResult {
    const f = this.state.factions[faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    if (!this.cityById.has(city)) return { ok: false, reason: "Nieznane miejsce." };
    if (this.isImpassable(city)) return { ok: false, reason: "Teren nie do przebycia." };
    if (this.isSurveyed(faction, city)) return { ok: false, reason: "Miejsce jest już w pełni rozpoznane." };
    if (!this.seen(faction).has(city)) return { ok: false, reason: "Miejsce jest poza zasięgiem (brak drogi z poznanych ziem)." };
    if (this.scoutsEnRoute(faction).some((u) => u.route[u.route.length - 1] === city || u.leg?.to === city || u.stops?.includes(city))) return { ok: false, reason: "Zwiadowcy już tam idą." };
    if (this.scoutsEnRoute(faction).some((u) => u.survey && u.at === city)) return { ok: false, reason: "Zwiadowcy już je rozpoznają." };
    if (!this.pickScout(faction, city, unit)) return { ok: false, reason: "Brak wolnych zwiadowców, którzy dotrą na miejsce." };
    if (!canAfford(f.resources, this.content.rules.survey.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  /** An outpost holds the land; only a settler caravan makes a settlement of it. */
  unsettled(city: Id): boolean {
    const def = this.cityById.get(city);
    return !!def && settleable(def) && !this.state.cities[city]?.pop;
  }

  canRecruitSettlers(faction: Id, city: Id): CommandResult {
    const f = this.state.factions[faction];
    const cs = this.state.cities[city];
    if (!f || cs?.owner !== faction) return { ok: false, reason: "Karawany wyruszają tylko z Twoich posterunków." };
    const hall = this.races.building(faction, "barracks");
    if (!cs.buildings.includes(hall) || cs.suspendedBuildings?.includes(hall)) return { ok: false, reason: `Potrzebny budynek: ${this.buildingName(hall)}.` };
    if (this.hasProject(faction, city, "settlers")) return { ok: false, reason: "Karawana już się tu zbiera." };
    if (!canAfford(f.resources, this.content.rules.settlers.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  settlersDays(city: Id): number {
    const hall = this.races.building(this.ownerOf(city) ?? "", "barracks");
    const bonus = this.trainingBonus(this.ownerOf(city) ?? "") + leaderBonus(this.governor(city), "training");
    return Math.max(1, Math.round(Math.ceil(this.content.rules.settlers.days * this.buildingProfile(city, hall).training) / (1 + bonus)));
  }

  /** The caravan that would reach the place soonest (one already there wins). */
  pickSettlers(faction: Id, city: Id, only?: number): Unit | undefined {
    let best: Unit | undefined, bd = Infinity;
    for (const u of this.unitsOf(faction)) {
      if (u.kind !== "settlers" || (only === undefined ? u.leg || u.route.length : u.id !== only)) continue;
      const from = u.leg ? u.leg.to : u.at;
      const days = from === city ? 0 : this.borders.path(u, from, city)?.days;
      if (days !== undefined && days < bd) (bd = days), (best = u);
    }
    return best;
  }

  canSettle(faction: Id, city: Id, unit?: number): CommandResult {
    const cs = this.state.cities[city];
    const def = this.cityById.get(city);
    if (!cs || !def) return { ok: false, reason: "Nieznane miejsce." };
    if (cs.owner !== faction) return { ok: false, reason: "Najpierw zbuduj tu posterunek." };
    if (!settleable(def)) return { ok: false, reason: "Tego miejsca nie da się zasiedlić." };
    if (cs.pop > 0) return { ok: false, reason: "To miejsce jest już zasiedlone." };
    const monster = this.wilds.hostileAt(city);
    if (monster) return { ok: false, reason: `Najpierw pokonaj: ${monster.name}.` };
    if (!this.pickSettlers(faction, city, unit)) return { ok: false, reason: "Brak karawany osadników. Zbierz ją w posterunku z koszarami." };
    return { ok: true };
  }

  /** A caravan at its goal founds the settlement and is gone. */
  private settle(u: Unit): boolean {
    const cs = this.state.cities[u.at];
    const def = this.cityById.get(u.at);
    if (u.kind !== "settlers" || u.leg || u.route.length || !def || cs?.owner !== u.faction || !this.unsettled(u.at) || this.wilds.hostileAt(u.at)) return false;
    cs.pop = Math.min(this.content.rules.pop.colonists, this.housing(u.at));
    this.state.units = this.state.units.filter((x) => x.id !== u.id);
    this.log(u.faction, `Osadnicy zasiedlili: ${def.name}.`, def.region);
    return true;
  }

  canClaim(faction: Id, city: Id, unit?: number, enqueue = false): CommandResult {
    const f = this.state.factions[faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    const cs = this.state.cities[city];
    if (!cs) return { ok: false, reason: "Nieznane miejsce." };
    if (this.isImpassable(city)) return { ok: false, reason: "Teren nie do przebycia." };
    if (cs.owner) return { ok: false, reason: cs.owner === faction ? "Miejsce już należy do Ciebie." : "Miejsce należy do innej frakcji." };
    if (!f.surveyed.includes(city)) return { ok: false, reason: "Najpierw rozpoznaj miejsce zwiadowcami." };
    const monster = this.wilds.hostileAt(city);
    if (monster) return { ok: false, reason: `Najpierw pokonaj: ${monster.name} (${strengthHidden(this.state.wilds, monster.id) ? "moc ☠ nieznana" : `moc ${monster.strength}`}).` };
    if (this.wilds.campAt(city)) return { ok: false, reason: "Tu stoi obóz bandytów: najpierw go zniszcz." };
    if (this.hasProject(faction, city, "outpost")) return { ok: false, reason: "Posterunek jest już w budowie." };
    if (!this.graph.neighbours(city).some((e) => this.ownerOf(e.to) === faction) && !this.naval.reaches(faction, city)) return { ok: false, reason: "Miejsce musi leżeć przy drodze z Twojego miasta albo być portem, gdy sam masz port." };
    const nb = this.needBuilder(faction, city, unit, enqueue);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, this.outpostCost(faction, city))) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  canUpgrade(faction: Id, city: Id, unit?: number, enqueue = false): CommandResult {
    const f = this.state.factions[faction];
    const cs = this.state.cities[city];
    if (!f || !cs) return { ok: false, reason: "Nieznane miejsce." };
    if (cs.owner !== faction) return { ok: false, reason: "To nie jest Twoje miasto." };
    if (this.isCrossroads(city)) return { ok: false, reason: "Skrzyżowanie można rozbudować tylko przez ulepszanie fortyfikacji." };
    const next = this.content.rules.outpostLevels.find((l) => l.level === cs.level + 1);
    if (!next) return { ok: false, reason: "Osiągnięto najwyższy poziom." };
    if (this.hasProject(faction, city, "upgrade")) return { ok: false, reason: "Rozbudowa już trwa." };
    const nb = this.needBuilder(faction, city, unit, enqueue);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, next.upgradeCost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  /** A building on one of the city's deposits (like a Stellaris station on a planet's resource). */
  canBuild(faction: Id, city: Id, buildingId: Id, unit?: number, district?: Id | null, enqueue = false): CommandResult {
    const f = this.state.factions[faction];
    const cs = this.state.cities[city];
    const b = this.content.buildings.find((x) => x.id === buildingId);
    if (!f || !cs || !b) return { ok: false, reason: "Nieznany budynek." };
    if (cs.owner !== faction) return { ok: false, reason: "Najpierw załóż posterunek w tym mieście." };
    if (!this.availableBuildings(faction, city).includes(b)) {
      if (this.isCrossroads(city)) return { ok: false, reason: "Na skrzyżowaniu można budować tylko fortyfikacje." };
      return { ok: false, reason: b.district ? "W tej osadzie nie ma miejsca na tę dzielnicę."
        : b.requiresDistrict ? "Najpierw zbuduj wymaganą dzielnicę."
        : b.portal ? "Nie ma tu portalu." : b.recipe || b.housing != null ? "Tu nie ma punktu dla tej placówki." : "Tu nie ma takiego złoża." };
    }
    const gates = this.research.buildingGate(f, buildingId);
    if (gates.length) return { ok: false, reason: `Wymaga technologii: ${gates.map((tech) => tech.name).join(" lub ")}.` };
    if (cs.buildings.includes(b.id)) return { ok: false, reason: "Budynek już stoi." };
    if (f.projects.some((p) => p.kind === "building" && p.city === city && p.building === b.id)) return { ok: false, reason: "Budynek jest już w budowie." };
    if (b.district) {
      if (this.races.role(b.id) === "district_housing" && !settleable(this.cityById.get(city)!)) return { ok: false, reason: "Tego miejsca nie można zasiedlić (tylko miasta i wsie): pracuje tu jedynie załoga." };
      if (this.races.role(b.id) === "district_housing" && this.unsettled(city)) return { ok: false, reason: "Najpierw zasiedl to miejsce karawaną osadników." };
      const { built, queued, limit } = this.districtSlots(city);
      if (built + queued >= limit) return { ok: false, reason: "Brak wolnych miejsc na dzielnice. Rozbuduj posterunek." };
      const { taken, open } = this.specializations(city);
      if (isSpecialization(this.races.role(b.id)) && taken.length >= open) return { ok: false, reason: open < 2
        ? "Drugą specjalizację otwiera wyższy poziom posterunku." : "Obie specjalizacje są zajęte. Rozbierz jedną, aby wybrać inną." };
    } else if (!this.availableZone(city, buildingId, district)) {
      return { ok: false, reason: district === undefined ? "Brak wolnej parceli. Rozwiń dzielnicę." : "Ta dzielnica nie ma wolnej parceli dla tego budynku." };
    }
    const nb = this.needBuilder(faction, city, unit, enqueue);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, b.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  canExpandDistrict(faction: Id, city: Id, buildingId: Id, unit?: number, enqueue = false): CommandResult {
    const builderFaction = this.state.factions[faction];
    const building = this.content.buildings.find((item) => item.id === buildingId);
    const sectors = this.districtSectors(city, buildingId);
    if (this.ownerOf(city) !== faction || !builderFaction || !building?.district || !sectors)
      return { ok: false, reason: "Najpierw załóż własną dzielnicę." };
    if (sectors >= this.districtMax(city, buildingId)) return { ok: false, reason: "Wykorzystano wszystkie miejsca na tę dzielnicę w tej osadzie." };
    const { built, queued, limit } = this.districtSlots(city);
    if (built + queued >= limit) return { ok: false, reason: "Brak wolnych miejsc na dzielnice. Rozbuduj posterunek." };
    if (builderFaction.projects.some((p) => p.city === city && p.kind === "building" && p.building === buildingId))
      return { ok: false, reason: "Prace w tej dzielnicy już trwają." };
    const builder = this.needBuilder(faction, city, unit, enqueue);
    if (!builder.ok) return builder;
    if (!canAfford(builderFaction.resources, building.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  canUpgradeBuilding(faction: Id, city: Id, buildingId: Id, unit?: number, enqueue = false): CommandResult {
    const f = this.state.factions[faction];
    const state = this.state.cities[city];
    const building = this.content.buildings.find((candidate) => candidate.id === buildingId);
    if (!f || state?.owner !== faction || !building || !state.buildings.includes(buildingId))
      return { ok: false, reason: "Rozbudować można tylko własny ukończony budynek." };
    const next = this.buildingUpgrade(city, building);
    if (!next) return { ok: false, reason: "Osiągnięto najwyższy poziom budynku." };
    if (state.level < next.level && !(this.isCrossroads(city) && buildingId === "crossroads_palisade"))
      return { ok: false, reason: `Wymaga posterunku na poziomie ${next.level}.` };
    if (f.projects.some((project) => project.kind === "building" && project.city === city && project.building === buildingId))
      return { ok: false, reason: "Rozbudowa tego budynku już trwa." };
    const builder = this.needBuilder(faction, city, unit, enqueue);
    if (!builder.ok) return builder;
    if (!canAfford(f.resources, next.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  // ---------------------------------------------------------------- units

  unitsOf(faction: Id): Unit[] {
    return this.state.units.filter((u) => u.faction === faction);
  }

  private scoutsEnRoute(faction: Id): Unit[] {
    return this.unitsOf(faction).filter((u) => u.kind === "scout" && (u.leg || u.route.length || u.survey));
  }

  unitLeader(unit: Unit) {
    return this.state.factions[unit.faction].leaders.find((leader) => leader.id === unit.leader);
  }

  /** The idle scout party that reaches the city soonest. */
  pickScout(faction: Id, city: Id, only?: number): Unit | undefined {
    let best: Unit | undefined, bd = Infinity;
    for (const u of this.unitsOf(faction)) {
      // A party busy surveying is only called away by name.
      if (u.kind !== "scout" || this.delves.busy(u) || (only === undefined ? u.leg || u.route.length || u.survey : u.id !== only)) continue;
      const p = this.borders.path(u, u.at, city);
      if (!p) continue;
      const days = p.days / (1 + leaderBonus(this.unitLeader(u), "travel"));
      if (days < bd) (bd = days), (best = u);
    }
    return best;
  }

  /** The idle builder party that reaches the city soonest (one already there wins). */
  pickBuilder(faction: Id, city: Id, only?: number): Unit | undefined {
    const busy = new Set(this.state.factions[faction].projects.map((p) => p.builder));
    let best: Unit | undefined, bd = Infinity;
    for (const u of this.unitsOf(faction)) {
      if (u.kind !== "builder" || (u.leg && !u.halted) || u.route.length || busy.has(u.id) || (only !== undefined && u.id !== only)) continue;
      const from = u.leg?.to ?? u.at;
      const way = from === city ? 0 : this.borders.path(u, from, city)?.days;
      const days = way === undefined ? undefined : way + (u.leg?.daysLeft ?? 0);
      if (days !== undefined && days < bd) (bd = days), (best = u);
    }
    return best;
  }

  needBuilder(faction: Id, city: Id, unit?: number, enqueue = false): CommandResult {
    if (enqueue && unit === undefined && this.unitsOf(faction).some((party) =>
      party.kind === "builder" && (party.at === city || this.borders.path(party, party.at, city)))) return { ok: true };
    if (enqueue && this.unitsOf(faction).some((party) =>
      party.id === unit && party.kind === "builder" && (party.at === city || this.borders.path(party, party.at, city)))) return { ok: true };
    return this.pickBuilder(faction, city, unit) ? { ok: true } : { ok: false, reason: "Brak wolnych budowniczych, którzy dotrą na miejsce. Zwerbuj ich w stolicy." };
  }

  /** Where the unit's orders end: where a queued order starts from. */
  lastStop(u: Unit): Id {
    return u.after?.[u.after.length - 1] ?? u.route[u.route.length - 1] ?? u.leg?.to ?? u.at;
  }

  /** The party is at its building site or on the way there. */
  private atWork(u: Unit): boolean {
    const end = u.route[u.route.length - 1] ?? u.leg?.to ?? u.at;
    return u.kind === "builder" && this.state.factions[u.faction].projects.some((p) => p.builder === u.id && p.city === end);
  }

  canMove(faction: Id, unitId: number, city: Id, queue = false): CommandResult {
    const u = this.state.units.find((x) => x.id === unitId);
    if (!u || u.faction !== faction) return { ok: false, reason: "To nie jest Twój oddział." };
    if (this.state.war?.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    const busy = this.delves.busy(u) ?? this.raids.busy(u);
    if (busy) return { ok: false, reason: busy };
    if (u.kind === "army" && this.state.factions[faction].projects.some((p) => p.kind === "company" && p.army === u.id && p.companySlot !== undefined))
      return { ok: false, reason: "Armia szkoli oddział w koszarach." };
    if (!this.cityById.has(city)) return { ok: false, reason: "Nieznane miejsce." };
    if (this.isImpassable(city)) return { ok: false, reason: "Teren nie do przebycia." };
    const from = queue ? this.lastStop(u) : u.leg ? u.leg.to : u.at;
    if (queue && from === city) return { ok: false, reason: "To już jest ostatni cel oddziału." };
    if (!queue && !u.leg && u.at === city) return { ok: false, reason: "Oddział już tam jest." };
    if (!queue && u.leg && (city === u.leg.to || city === u.leg.from)) return { ok: true };
    const path = from === city ? undefined : this.borders.path(u, from, city);
    if (from !== city && !path) return { ok: false, reason: this.graph.path(from, city) ? "Granice są zamknięte: przejdzie tam tylko wojsko." : this.content.naval ? "Żadna droga tam nie prowadzi. Trzeba przepłynąć morze z portu do portu." : "Żadna droga tam nie prowadzi." };
    // Armies may cross any border; without leave each subregion entered costs goodwill.
    const warning = u.kind === "army" ? this.borders.warning(faction, path?.cities.slice(1) ?? [city], u.trespass) : undefined;
    return warning ? { ok: true, warning } : { ok: true };
  }

  canMoveGroup(faction: Id, units: number[], city: Id): CommandResult {
    let moving = false, warning: string | undefined;
    for (const id of units) {
      const unit = this.state.units.find((item) => item.id === id);
      if (unit?.faction === faction && !unit.leg && unit.at === city) continue;
      const check = this.canMove(faction, id, city);
      if (!check.ok) return { ok: false, reason: unit ? `${unit.name}: ${check.reason}` : check.reason };
      moving = true;
      warning ??= check.warning;
    }
    return moving ? { ok: true, ...(warning ? { warning } : {}) } : { ok: false, reason: "Brak oddziałów do wysłania." };
  }

  orderMove(u: Unit, city: Id, queue = false) {
    delete u.halted;
    if (queue && (u.leg || u.route.length || u.survey)) {
      const from = this.lastStop(u);
      const path = this.borders.path(u, from, city);
      if (!path) return;
      // A queued target is a place to work at, not just to pass through.
      if (u.kind === "scout" && (u.route.length || u.leg)) u.stops = [...(u.stops ?? []), from];
      u.route.push(...path.cities.slice(1));
      return;
    }
    u.survey = undefined;
    u.stops = undefined;
    if (u.leg && city === u.leg.from && city !== u.leg.to) {
      // Turn back on the road.
      u.leg = { ...u.leg, from: u.leg.to, to: u.leg.from, daysLeft: Math.max(1, u.leg.daysTotal - u.leg.daysLeft), ...(u.leg.sea ? { sea: { ...u.leg.sea, path: [...u.leg.sea.path].reverse() } } : {}) };
      u.route = [];
      return;
    }
    const from = u.leg ? u.leg.to : u.at;
    const path = from === city ? { cities: [from] } : this.borders.path(u, from, city) ?? { cities: [from] };
    u.route = path.cities.slice(1);
    if (!u.leg) this.startLeg(u);
  }

  /** After a halt (a battle), a unit goes on along its route. */
  resumeMarch(u: Unit) {
    if (!u.leg) this.startLeg(u);
  }

  private startLeg(u: Unit) {
    while (!u.leg && u.route.length) {
      const next = u.route[0];
      const e = this.portals.step(u, u.at, next);
      if (!e || this.borders.blocked(u, u.at, next)) {
        // The border was closed meanwhile, or a portal went dark: then look for another way.
        const goal = u.route[u.route.length - 1];
        const other = e || goal === u.at ? null : this.borders.path(u, u.at, goal);
        if (!e) this.log(u.faction, `${u.name}: tędy nie da się już przejść, ${other ? "szukamy innej drogi" : "nie ma innej drogi"}.`, this.regionOf(u.at));
        u.route = other?.cities.slice(1) ?? [];
        if (other) continue;
        return;
      }
      u.route.shift();
      const days = this.stepDays(u, u.at, next, e);
      u.leg = { from: u.at, to: next, daysLeft: days, daysTotal: days, ...(e.portal ? { portal: true } : {}) };
    }
  }

  armyMarchBonus(unit: Unit) {
    const general = this.unitLeader(unit);
    if (unit.kind !== "army") return 0;
    return (general ? leaderRank(general).level * .04 : 0) + this.bonus(unit.faction, "march");
  }

  private legDays(unit: Unit, cost: number) {
    const speed = 1 + leaderBonus(this.unitLeader(unit), "travel") + this.armyMarchBonus(unit);
    return Math.max(1, Math.round(cost * (this.content.rules.unitDaysFactor ?? 1) / speed));
  }

  /** Days of one step of a route: a march along a road, or a portal, where nobody hurries. */
  private stepDays(unit: Unit, from: Id, to: Id, step: PortalStep) {
    return step.portal ? this.portals.days(from, to) : this.legDays(unit, step.cost);
  }

  /** Days a unit would need to reach a city, or undefined when no road leads there. */
  marchDays(unit: Unit, city: Id): number | undefined {
    const from = unit.leg?.to ?? unit.at;
    const path = from === city ? { cities: [from] } : this.borders.path(unit, from, city);
    return path ? this.travelDaysRemaining({ ...unit, route: path.cities.slice(1) }) : undefined;
  }

  travelDaysRemaining(unit: Unit) {
    let from = unit.leg?.to ?? unit.at;
    let days = unit.leg?.daysLeft ?? 0;
    for (const to of unit.route) {
      const step = this.portals.step(unit, from, to);
      if (!step) break;
      days += this.stepDays(unit, from, to, step);
      from = to;
    }
    return days;
  }

  /** How long the unit would march to a town by road and portal; undefined when no way leads there. */
  travelDaysTo(unit: Unit, city: Id): number | undefined {
    const leg = unit.leg;
    if (leg && city === leg.from) return Math.max(1, leg.daysTotal - leg.daysLeft);
    const from = leg?.to ?? unit.at;
    const path = from === city ? { cities: [from] } : this.borders.path(unit, from, city);
    return path ? this.travelDaysRemaining({ ...unit, route: path.cities.slice(1) }) : undefined;
  }

  private moveUnits() {
    for (const u of this.state.units) {
      if (!u.leg) continue;
      u.leg.daysLeft--;
      if (u.leg.daysLeft > 0) continue;
      const { from, sea } = u.leg;
      u.at = u.leg.to;
      u.leg = undefined;
      if (sea) this.naval.landed(u, from, sea);
      this.borders.arrive(u);
      if (this.war.encounter(u, from) || this.spoils.ambush(u, from)) continue;
      if (u.kind === "scout" && (!u.route.length || u.stops?.includes(u.at)) && this.beginSurvey(u)) continue;
      if (u.kind === "raiders" && this.wilds.onArrive(u)) continue;
      if (u.kind === "settlers" && this.settle(u)) continue;
      this.startLeg(u);
    }
  }

  /** Set a scout party to work where it stands; false when there is nothing left to learn there. */
  private beginSurvey(u: Unit) {
    u.stops = u.stops?.filter((id) => id !== u.at);
    if (this.state.factions[u.faction].surveyed.includes(u.at)) return false;
    const days = Math.max(0, Math.round(this.content.rules.survey.days));
    if (!days) {
      this.survey(u);
      return false;
    }
    u.survey = { daysLeft: days, daysTotal: days };
    return true;
  }

  private surveyDaily() {
    for (const u of this.state.units) {
      if (!u.survey) continue;
      // Called away (a sea crossing, a dungeon) or someone else brought the news first.
      if (u.leg || this.delves.busy(u) || this.state.factions[u.faction].surveyed.includes(u.at)) {
        u.survey = undefined;
        continue;
      }
      if (--u.survey.daysLeft > 0) continue;
      u.survey = undefined;
      this.survey(u);
      this.startLeg(u);
    }
  }

  /** A scout party that reaches a city surveys it: deposits become known and an anomaly may turn up. */
  private survey(u: Unit) {
    const f = this.state.factions[u.faction];
    if (f.surveyed.includes(u.at)) return;
    f.surveyed.push(u.at);
    f.surveyed.sort();
    const leader = this.unitLeader(u);
    const reward = 1 + leaderBonus(leader, "discoveries");
    if (leader) leader.xp = (leader.xp ?? 0) + 6;
    const c = this.cityById.get(u.at)!;
    const an = this.anomaly(u.at);
    let text = `${u.name} rozpoznali miejsce ${c.name}.`;
    if (an) {
      text += ` Znaleźli: ${an.name}.`;
      if (an.reward) addBag(f.resources, an.reward, reward);
    }
    for (const point of this.pointsOfInterest(u.faction, u.at)) {
      text += ` Odkryto: ${point.name}.`;
      if (point.reward) addBag(f.resources, point.reward, reward);
    }
    for (const site of this.content.research?.sites ?? []) {
      if (site.city !== u.at) continue;
      if (site.discovery) addBag(f.resources, researchBag(site.discovery), reward);
      if (site.unlock) {
        this.research.discover(f, site.unlock);
        const technology = this.research.technology(u.faction, site.unlock);
        if (technology) text += ` Udostępniono badanie: ${technology.name}.`;
      }
    }
    this.research.initialize(f, true);
    text += this.wilds.onSurvey(u, u.at);
    this.log(u.faction, text, c.region);
  }

  /** Places a realm learns of from others' maps: known as if its own scouts had been there, dungeons included. */
  learnPlaces(f: FactionState, cities: Iterable<Id>) {
    const known = new Set(f.surveyed);
    for (const city of cities) {
      if (known.has(city)) continue;
      known.add(city);
      f.surveyed.push(city);
      this.delves.reveal(f, city);
    }
  }

  // ---------------------------------------------------------------- economy

  monthlyBalance(faction: Id): IncomeBreakdown {
    const research = this.content.research;
    const base = { ...this.content.rules.baseIncome };
    if (base.manpower) base.manpower *= 1 + leaderBonus(this.councillor(faction, "marshal"), "manpower");
    const lines: IncomeBreakdown["lines"] = [{ label: "Dochód podstawowy", bag: base }];
    if (this.content.rules.aiIncome && this.aiOf(faction) !== "none") lines.push({ label: "Zaplecze stolicy", bag: { ...this.content.rules.aiIncome } });
    const levels = this.content.rules.outpostLevels;
    const production: Record<Id, number> = {}, upkeep: Record<Id, number> = {}, eaten: Record<Id, number> = {};
    const districtProduction: Record<Id, number> = {}, deepProduction: Record<Id, number> = {}, charterProduction: Record<Id, number> = {}, ports: Record<Id, number> = {};
    const science: Record<Id, number> = {};
    const recipes: RecipeStatus[] = [];
    const cityBalances: IncomeBreakdown["cities"] = {};
    const staffingByRegion = new Map<Id, Workplace[]>();
    const goldBonus = leaderBonus(this.councillor(faction, "steward"), "gold");
    const manpowerBonus = leaderBonus(this.councillor(faction, "marshal"), "manpower");
    const smithing = leaderBonus(this.councillor(faction, "steward"), "smithing");
    const boost = (bag: ResourceBag) => {
      for (const id of Object.keys(bag)) bag[id] = (bag[id] ?? 0) * (1 + this.bonus(faction, `yield:${id}`));
      if (bag.alloys) bag.alloys *= 1 + smithing;
      if (bag.gold) bag.gold *= 1 + goldBonus;
      if (bag.manpower) bag.manpower *= 1 + manpowerBonus;
    };
    const boostScience = (bag: ResourceBag) => {
      for (const field of RESEARCH_AREAS) {
        const id = RESEARCH_FIELDS[field].resource;
        if (bag[id]) bag[id] *= 1 + this.bonus(faction, `research:${field}`) + leaderBonus(this.councillor(faction, "scholar"), field);
      }
    };
    for (const cid of this.owned(faction)) {
      const cs = this.state.cities[cid];
      const city = this.cityById.get(cid)!;
      const local: Record<Id, number> = cityBalances[cid] = {};
      const localProduction: Record<Id, number> = {}, localDistricts: Record<Id, number> = {}, localScience: Record<Id, number> = {};
      const terrainFactor = 1 + this.races.terrainFactor(faction, cid);
      const suitLand = (bag: ResourceBag) => {
        if (terrainFactor !== 1) for (const id of Object.keys(bag)) bag[id] = (bag[id] ?? 0) * terrainFactor;
      };
      const governor = this.governor(cid);
      const specialization = citySpecializations[cs.specialization ?? "balanced"];
      const totems = this.races.earth.share(cid);
      const boostLocal = (bag: ResourceBag, district?: Id | null) => {
        for (const id of Object.keys(bag)) if (totems.all || totems[id]) bag[id] = (bag[id] ?? 0) * (1 + (totems.all ?? 0) + (totems[id] ?? 0));
        const specialized = !!specialization.district && !!district && this.races.role(district) === specialization.district;
        for (const id of specialized ? Object.keys(bag) : specialization.resources) if (bag[id]) bag[id] *= 1 + specializationBonus;
        if (bag.gold) bag.gold *= 1 + leaderBonus(governor, "gold");
        if (bag.manpower) bag.manpower *= 1 + leaderBonus(governor, "manpower");
        if (bag.alloys) bag.alloys *= 1 + leaderBonus(governor, "smithing");
        for (const field of RESEARCH_AREAS) {
          const id = RESEARCH_FIELDS[field].resource;
          if (bag[id]) bag[id] *= 1 + leaderBonus(governor, field);
        }
      };
      const sites = research?.sites.filter((site) => site.city === cid && site.income) ?? [];
      for (const site of sites) if (!site.building) addBag(localScience, researchBag(site.income!));
      // Trade passes through a port by itself; a plundered one loses its share like the workshops do.
      const localPort: Record<Id, number> = {};
      addBag(localPort, this.portIncome(cid) ?? {}, this.wilds.outputShare(cid));
      boost(localPort);
      boostLocal(localPort);
      addBag(ports, localPort);
      const localUpkeep: Record<Id, number> = {};
      addBag(localUpkeep, levels.find((l) => l.level === cs.level)?.upkeep ?? {}, -1);
      const works = this.starbase.balance(cid);
      addBag(localUpkeep, works.upkeep, -1);
      const toll = { ...works.income } as Record<Id, number>;
      boost(toll);
      boostLocal(toll);
      addBag(ports, toll);
      addBag(localPort, toll);
      const food = -cs.pop * this.content.rules.pop.foodPerPop;
      eaten.food = (eaten.food ?? 0) + food;
      local.food = food;
      let places = staffingByRegion.get(city.region);
      if (!places) {
        places = this.workforce(city.region, faction).places;
        staffingByRegion.set(city.region, places);
      }
      for (const bid of cs.buildings) {
        if (cs.suspendedBuildings?.includes(bid)) continue;
        const b = this.content.buildings.find((x) => x.id === bid);
        if (!b) continue;
        const profile = this.buildingProfile(cid, bid);
        const place = places.find((p) => p.city === cid && p.building === bid);
        const staffing = b.jobs ? (place ? place.filled / place.capacity : 0) : 1;
        const productivity = staffing * profile.output;
        const outputRate = productivity * (1 + this.bonus(faction, `output:${bid}`));
        const buildingResearch = research?.buildings[bid];
        if (buildingResearch && staffing > 0) addBag(localScience, researchBag(buildingResearch), outputRate);
        for (const site of sites) if (site.building === bid && staffing > 0) addBag(localScience, researchBag(site.income!), outputRate);
        const sectors = b.district ? this.districtSectors(cid, bid) : 1;
        addBag(localUpkeep, b.upkeep, -profile.upkeep * sectors);
        const districtOutput = this.districtOutput(cid, b);
        if (districtOutput && staffing > 0) addBag(localDistricts, districtOutput, outputRate * sectors);
        if (b.recipe) {
          const inputs: Record<Id, number> = {}, outputs: Record<Id, number> = {};
          if (staffing > 0) {
            addBag(inputs, b.recipe.inputs, productivity);
            addBag(outputs, b.recipe.outputs, outputRate);
            boostLocal(outputs, cs.buildingDistricts?.[bid]);
            boost(outputs);
            boostScience(outputs);
          }
          recipes.push({ city: cid, building: bid, inputs, outputs, blocked: staffing > 0 ? undefined : "workers" });
        }
        if (!b.resource) continue;
        const dep = this.deposits(cid).find((d) => d.resource === b.resource);
        if (dep) localProduction[b.resource] = (localProduction[b.resource] ?? 0) + dep.amount * outputRate * this.wilds.outputShare(cid);
      }
      const localDeeps: Record<Id, number> = { ...this.races.output(cid, places) as Record<Id, number> };
      for (const id of Object.keys(localDeeps)) localDeeps[id] *= this.wilds.outputShare(cid);
      const localCharter: Record<Id, number> = { ...this.races.customOutput(cid) as Record<Id, number> };
      suitLand(localProduction);
      suitLand(localDistricts);
      boost(localProduction);
      boost(localDistricts);
      boost(localDeeps);
      boost(localCharter);
      boostScience(localCharter);
      const society = RESEARCH_FIELDS.society.resource;
      if (research && localProduction.research) {
        localScience[society] = (localScience[society] ?? 0) + localProduction.research;
        delete localProduction.research;
      }
      boostLocal(localProduction);
      boostLocal(localDistricts);
      boostLocal(localDeeps);
      boostLocal(localScience);
      boostScience(localScience);
      for (const bag of [localProduction, localDistricts, localDeeps, localCharter, localScience, localPort, localUpkeep]) addBag(local, bag);
      addBag(production, localProduction);
      addBag(districtProduction, localDistricts);
      addBag(deepProduction, localDeeps);
      addBag(charterProduction, localCharter);
      addBag(upkeep, localUpkeep);
      addBag(science, localScience);
    }
    if (research) {
      const baseScience = { ...researchBag(research.baseIncome) };
      const society = RESEARCH_FIELDS.society.resource;
      baseScience[society] = (baseScience[society] ?? 0) + (base.research ?? 0);
      delete base.research;
      boostScience(baseScience);
      addBag(science, baseScience);
      lines.push({ label: "Zasoby badań z osad i budynków", bag: science });
    }
    lines.push({ label: "Produkcja budynków (według obsady)", bag: production }, { label: "Utrzymanie posterunków i budynków", bag: upkeep }, { label: "Wyżywienie ludności", bag: eaten });
    if (Object.keys(ports).length) lines.push({ label: "Handel w portach (stały dochód)", bag: ports });
    if (Object.keys(districtProduction).length) lines.push({ label: "Produkcja dzielnic (według obsady)", bag: districtProduction });
    if (Object.keys(deepProduction).length) lines.push({ label: "Wydobycie z Głębi (według obsady)", bag: deepProduction });
    if (Object.keys(charterProduction).length) lines.push({ label: this.races.customName(faction), bag: charterProduction });
    const military = this.militaryCapacity(faction);
    // A woken power keeps its hosts from old hoards, as it did asleep.
    if (military.used && !this.state.awakening?.awake[faction]) lines.push({ label: "Utrzymanie armii", bag: { gold: -military.used * (1 - Math.min(MAX_UPKEEP_SAVING, this.bonus(faction, "upkeep"))) } });
    if (military.surcharge > 0) lines.push({
      label: "Przekroczenie limitu wojskowego",
      bag: { gold: -military.used * military.surcharge },
    });
    const custom = this.races.warpath.custom(faction);
    if (custom && Object.keys(custom.upkeep).length) lines.push({ label: custom.name, bag: { ...custom.upkeep } });
    lines.push(...this.wilds.incomeLines(faction));
    const fleet = this.naval.upkeep(faction);
    if (fleet) lines.push({ label: "Utrzymanie okrętów", bag: { gold: -fleet } });
    const relics = itemIncome(this.content, this.state, faction);
    if (relics) lines.push({ label: "Relikty w skarbcu", bag: relics });
    lines.push(...this.raids.incomeLines(faction));
    lines.push(...this.diplomacy.incomeLines(faction));
    lines.push(...this.trade.incomeLines(faction));
    for (const power of this.scenario.factions) {
      const seat = power.sleeping?.heir === faction && power.sleeping.allowance ? this.capitalCity(power.id) : undefined;
      if (seat && this.ownerOf(seat) === power.id && this.owned(faction).length && !this.diplomacy.atWar(faction, power.id))
        lines.push({ label: `Wsparcie: ${power.name}`, bag: power.sleeping!.allowance! });
    }
    lines.push(...this.enclaves.incomeLines(faction));
    const total: Record<Id, number> = {};
    for (const l of lines) addBag(total, l.bag);
    if (recipes.length) {
      this.processRecipes(faction, recipes, total, lines);
      for (const recipe of recipes) if (!recipe.blocked) {
        addBag(cityBalances[recipe.city], recipe.inputs, -1);
        addBag(cityBalances[recipe.city], recipe.outputs);
      }
    }
    return { total, lines, recipes, cities: cityBalances };
  }

  private processRecipes(faction: Id, recipes: RecipeStatus[], total: Record<Id, number>, lines: IncomeBreakdown["lines"]) {
    const available = { ...this.state.factions[faction].resources };
    addBag(available, total);
    const consumed: Record<Id, number> = {}, produced: Record<Id, number> = {};
    // Reserve inputs in city order. Recipe outputs become available next month.
    for (const recipe of recipes) {
      if (recipe.blocked) continue;
      if (!canAfford(available, recipe.inputs)) {
        recipe.blocked = "inputs";
        continue;
      }
      addBag(available, recipe.inputs, -1);
      addBag(consumed, recipe.inputs, -1);
      addBag(produced, recipe.outputs);
    }
    lines.push({ label: "Surowce zużyte w placówkach", bag: consumed }, { label: "Produkcja placówek", bag: produced });
    addBag(total, consumed);
    addBag(total, produced);
  }

  // ---------------------------------------------------------------- commands

  apply(cmd: Command): CommandResult {
    const f = this.state.factions[cmd.faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    const rules = this.content.rules;
    switch (cmd.type) {
      case "survey": {
        const r = this.canSurvey(cmd.faction, cmd.city, cmd.unit);
        if (!r.ok) return r;
        addBag(f.resources, rules.survey.cost, -1);
        const scout = this.pickScout(cmd.faction, cmd.city, cmd.unit)!;
        if (scout.leg || scout.route.length || scout.survey) this.orderMove(scout, cmd.city, true);
        else if (scout.at === cmd.city) {
          scout.stops = undefined;
          this.beginSurvey(scout);
        } else this.orderMove(scout, cmd.city);
        return r;
      }
      case "transferCompanies":
        return this.transferCompanies(cmd.faction, cmd.source, cmd.target, cmd.slots);
      case "moveGroup": {
        const ids = [...new Set(cmd.units)];
        const check = this.canMoveGroup(cmd.faction, ids, cmd.city);
        if (!check.ok) return check;
        for (const id of ids) {
          const unit = this.state.units.find((item) => item.id === id)!;
          unit.after = undefined;
          if (unit.leg || unit.at !== cmd.city) this.orderMove(unit, cmd.city);
        }
        return check;
      }
      case "move": {
        const r = this.canMove(cmd.faction, cmd.unit, cmd.city, cmd.queue);
        if (!r.ok) return r;
        const unit = this.state.units.find((x) => x.id === cmd.unit)!;
        if (cmd.queue && this.atWork(unit)) (unit.after ??= []).push(cmd.city);
        else {
          if (!cmd.queue) unit.after = undefined;
          this.orderMove(unit, cmd.city, cmd.queue);
        }
        return r;
      }
      case "fightBattle": {
        const rec = this.war.pending;
        if (!rec || !rec.sides.some((s) => s.faction === cmd.faction)) return { ok: false, reason: "Żadna bitwa nie czeka." };
        return this.war.fight(rec.sides[0].faction === cmd.faction ? cmd.deploy : undefined);
      }
      case "occupy":
        return this.war.occupy(cmd.faction, cmd.unit);
      case "diplomacy": {
        const r = this.diplomacy.apply(cmd.faction, cmd.act);
        f.income = this.monthlyBalance(cmd.faction).total;
        return r;
      }
      case "trade":
        return this.trade.apply(cmd.faction, cmd.act);
      case "power": {
        const r = this.powers.apply(cmd);
        f.income = this.monthlyBalance(cmd.faction).total;
        return r;
      }
      case "enclave": {
        const r = this.enclaves.apply(cmd.faction, cmd.act);
        f.income = this.monthlyBalance(cmd.faction).total;
        return r;
      }
      case "stop": {
        const u = this.state.units.find((x) => x.id === cmd.unit);
        if (!u || u.faction !== cmd.faction) return { ok: false, reason: "To nie jest Twój oddział." };
        // Calling a party off drops everything it was told to do: works under way and queued are refunded.
        for (const p of f.projects.filter((p) => p.builder === u.id || p.queuedFor === u.id)) this.cancelProject(f, p);
        u.after = undefined;
        this.halt(u);
        return { ok: true };
      }
      case "settlers": {
        const r = this.canRecruitSettlers(cmd.faction, cmd.city);
        if (!r.ok) return r;
        addBag(f.resources, rules.settlers.cost, -1);
        this.addProject(f, "settlers", cmd.city, this.settlersDays(cmd.city), { paid: { ...rules.settlers.cost } });
        return r;
      }
      case "settle": {
        const r = this.canSettle(cmd.faction, cmd.city, cmd.unit);
        if (!r.ok) return r;
        const u = this.pickSettlers(cmd.faction, cmd.city, cmd.unit)!;
        if ((u.leg ? u.leg.to : u.at) !== cmd.city || u.route.length) this.orderMove(u, cmd.city);
        this.settle(u);
        return r;
      }
      case "claim": {
        const r = this.canClaim(cmd.faction, cmd.city, cmd.unit, cmd.enqueue);
        if (!r.ok) return r;
        const paid = this.outpostCost(cmd.faction, cmd.city);
        addBag(f.resources, paid, -1);
        this.addBuildProject(f, "outpost", cmd.city, rules.outpost.days, { paid }, cmd.unit, cmd.enqueue);
        return r;
      }
      case "upgrade": {
        const r = this.canUpgrade(cmd.faction, cmd.city, cmd.unit, cmd.enqueue);
        if (!r.ok) return r;
        const next = rules.outpostLevels.find((l) => l.level === this.state.cities[cmd.city].level + 1)!;
        addBag(f.resources, next.upgradeCost, -1);
        this.addBuildProject(f, "upgrade", cmd.city, this.buildDays(cmd.city, next.upgradeDays), { level: next.level, paid: { ...next.upgradeCost } }, cmd.unit, cmd.enqueue);
        return r;
      }
      case "build": {
        const r = this.canBuild(cmd.faction, cmd.city, cmd.building, cmd.unit, cmd.district, cmd.enqueue);
        if (!r.ok) return r;
        const b = this.content.buildings.find((x) => x.id === cmd.building)!;
        const placement = b.district ? undefined : this.availableZone(cmd.city, b.id, cmd.district);
        addBag(f.resources, b.cost, -1);
        this.addBuildProject(f, "building", cmd.city, this.buildDays(cmd.city, b.days), { building: b.id, district: placement?.id, paid: { ...b.cost } }, cmd.unit, cmd.enqueue);
        return r;
      }
      case "expandDistrict": {
        const r = this.canExpandDistrict(cmd.faction, cmd.city, cmd.building, cmd.unit, cmd.enqueue);
        if (!r.ok) return r;
        const b = this.content.buildings.find((item) => item.id === cmd.building)!;
        addBag(f.resources, b.cost, -1);
        this.addBuildProject(f, "building", cmd.city, this.buildDays(cmd.city, b.days), { building: b.id, districtExpansion: true, paid: { ...b.cost } }, cmd.unit, cmd.enqueue);
        return r;
      }
      case "upgradeBuilding": {
        const result = this.canUpgradeBuilding(cmd.faction, cmd.city, cmd.building, cmd.unit, cmd.enqueue);
        if (!result.ok) return result;
        const building = this.content.buildings.find((candidate) => candidate.id === cmd.building)!;
        const next = this.buildingUpgrade(cmd.city, building)!;
        addBag(f.resources, next.cost, -1);
        this.addBuildProject(f, "building", cmd.city, next.days, { building: building.id, level: next.level, paid: { ...next.cost } }, cmd.unit, cmd.enqueue);
        return result;
      }
      case "demolish": {
        const result = this.canDemolish(cmd.faction, cmd.city, cmd.building);
        if (!result.ok) return result;
        const state = this.state.cities[cmd.city];
        state.buildings = state.buildings.filter((id) => id !== cmd.building);
        if (state.buildingLevels) delete state.buildingLevels[cmd.building];
        if (state.buildingDistricts) delete state.buildingDistricts[cmd.building];
        if (state.districtSectors) delete state.districtSectors[cmd.building];
        if (state.districtSpecializations) delete state.districtSpecializations[this.races.role(cmd.building)];
        if (state.suspendedBuildings) state.suspendedBuildings = state.suspendedBuildings.filter((id) => id !== cmd.building);
        f.income = this.monthlyBalance(cmd.faction).total;
        return result;
      }
      case "suspendBuilding": {
        if (!this.canSuspendBuilding(cmd.faction, cmd.city, cmd.building) || typeof cmd.suspended !== "boolean")
          return { ok: false, reason: "Pracę można wstrzymać tylko w ukończonym zakładzie produkcyjnym." };
        const state = this.state.cities[cmd.city];
        const suspended = new Set(state.suspendedBuildings);
        if (cmd.suspended) suspended.add(cmd.building);
        else suspended.delete(cmd.building);
        state.suspendedBuildings = [...suspended];
        f.income = this.monthlyBalance(cmd.faction).total;
        return { ok: true };
      }
      case "buildModule": {
        const result = this.starbase.canBuild(cmd.faction, cmd.city, cmd.module);
        if (!result.ok) return result;
        const def = outpostModule(cmd.module)!;
        addBag(f.resources, def.cost, -1);
        this.addProject(f, "module", cmd.city, def.days, { module: def.id, paid: { ...def.cost } });
        return result;
      }
      case "removeModule": {
        const cs = this.state.cities[cmd.city];
        if (cs?.owner !== cmd.faction || !cs.modules?.[cmd.index]) return { ok: false, reason: "Nie ma tu takiej rozbudowy." };
        cs.modules.splice(cmd.index, 1);
        return { ok: true };
      }
      case "specializeDistrict": {
        const r = this.canSpecialize(cmd.faction, cmd.city, cmd.specialization, cmd.unit, cmd.enqueue);
        if (!r.ok) return r;
        const spec = this.content.districtSpecializations!.find((item) => item.id === cmd.specialization)!;
        const district = this.state.cities[cmd.city].buildings.find((item) => this.races.role(item) === spec.district)!;
        addBag(f.resources, spec.cost, -1);
        this.addBuildProject(f, "specialize", cmd.city, this.buildDays(cmd.city, spec.days), { building: district, specialization: spec.id, paid: { ...spec.cost } }, cmd.unit, cmd.enqueue);
        return { ok: true };
      }
      case "clearLand": {
        const result = this.canClearLand(cmd.faction, cmd.city);
        if (!result.ok) return result;
        const obstacle = this.landObstacle(cmd.city)!;
        addBag(f.resources, obstacle.cost, -1);
        this.addBuildProject(f, "clearLand", cmd.city, this.buildDays(cmd.city, obstacle.days), { paid: { ...obstacle.cost } }, undefined, true);
        return result;
      }
      case "prioritizeConstruction": {
        if (this.ownerOf(cmd.city) !== cmd.faction) return { ok: false, reason: "Wybierz własną osadę." };
        const index = f.projects.findIndex((project) => project.id === cmd.project && project.city === cmd.city && project.waitingForBuilder);
        if (index < 0) return { ok: false, reason: "To zlecenie jest już w realizacji." };
        const first = f.projects.findIndex((project) => project.waitingForBuilder && project.city === cmd.city);
        const [project] = f.projects.splice(index, 1);
        f.projects.splice(first, 0, project);
        return { ok: true };
      }
      case "assignGovernor": {
        const result = this.canAssignGovernor(cmd.faction, cmd.city, cmd.leader);
        if (!result.ok) return result;
        const state = this.state.cities[cmd.city];
        if (cmd.leader === null) delete state.governor;
        else state.governor = cmd.leader;
        f.income = this.monthlyBalance(cmd.faction).total;
        return result;
      }
      case "cityPolicy": {
        if (this.ownerOf(cmd.city) !== cmd.faction || this.isCrossroads(cmd.city))
          return { ok: false, reason: "Specjalizację można ustawić we własnej osadzie." };
        if (!Object.hasOwn(citySpecializations, cmd.specialization) || typeof cmd.automated !== "boolean")
          return { ok: false, reason: "Nieznana polityka osady." };
        const state = this.state.cities[cmd.city];
        state.specialization = cmd.specialization;
        state.automated = cmd.automated;
        f.income = this.monthlyBalance(cmd.faction).total;
        return { ok: true };
      }
      case "workPriority": {
        if (!this.owned(cmd.faction).some((city) => this.regionOf(city) === cmd.region))
          return { ok: false, reason: "Nie masz żadnej osady w tym podregionie." };
        if (cmd.occupation === null) {
          if (f.workPriorities) delete f.workPriorities[cmd.region];
        } else {
          if (!this.workforce(cmd.region, cmd.faction).places.some((place) => place.occupation === cmd.occupation))
            return { ok: false, reason: "Brak miejsc pracy w tym zawodzie." };
          (f.workPriorities ??= {})[cmd.region] = cmd.occupation;
        }
        return { ok: true };
      }
      case "research":
        return this.research.select(f, cmd.field, cmd.technology)
          ? { ok: true } : { ok: false, reason: "Ta technologia nie jest dostępna do zbadania." };
      case "builder": {
        const r = this.canRecruit(cmd.faction, "builder");
        if (!r.ok) return r;
        const home = this.trainingCity(cmd.faction, "builder")!;
        addBag(f.resources, rules.builder.cost, -1);
        this.addProject(f, "builder", home, this.trainingDays(home, "builder"), { paid: { ...rules.builder.cost } });
        return { ok: true };
      }
      case "scout": {
        const r = this.canRecruit(cmd.faction, "scout", cmd.leader);
        if (!r.ok) return r;
        const home = this.trainingCity(cmd.faction, "scout")!;
        addBag(f.resources, rules.scout.cost, -1);
        this.addProject(f, "scout", home, this.trainingDays(home, "scout"), { leader: this.freeLeader(cmd.faction, cmd.leader)!.id, paid: { ...rules.scout.cost } });
        return { ok: true };
      }
      case "saveTemplate": {
        const check = this.templateCheck(cmd.faction, cmd.company, cmd.name, cmd.gear, cmd.template);
        if (!check.ok) return check;
        const templates = f.templates ??= [];
        const updated = { id: cmd.template ?? this.state.nextId++, company: cmd.company, name: cmd.name.trim(), gear: copyEquipment(cmd.gear) };
        const index = templates.findIndex((entry) => entry.id === cmd.template);
        if (index >= 0) templates[index] = updated;
        else templates.push(updated);
        return check;
      }
      case "deleteTemplate": {
        if (!f.templates?.some((entry) => entry.id === cmd.template)) return { ok: false, reason: "Nie znaleziono szablonu." };
        f.templates = f.templates.filter((entry) => entry.id !== cmd.template);
        return { ok: true };
      }
      case "refitCompany": {
        const check = this.refitCompanyCheck(cmd.faction, cmd.army, cmd.slot, cmd.template);
        if (!check.ok) return check;
        const unit = this.state.units.find((entry) => entry.id === cmd.army)!;
        const kit = cmd.template === null ? undefined : this.kitForTemplate(cmd.faction, unit.companies![cmd.slot], cmd.template);
        if (kit) (unit.companyKits ??= {})[cmd.slot] = { name: kit.name, gear: copyEquipment(kit.gear) };
        else if (unit.companyKits) delete unit.companyKits[cmd.slot];
        addBag(f.resources, check.cost ?? {}, -1);
        return check;
      }
      case "recruitCompany": {
        const level = cmd.level ?? 1;
        const check = this.canRecruitCompany(cmd.faction, cmd.city, cmd.company, cmd.army, level, cmd.template);
        if (!check.ok) return check;
        const company = this.recruitmentProfile(cmd.faction, this.companyById.get(cmd.company)!, level, cmd.template);
        const template = this.kitForTemplate(cmd.faction, cmd.company, cmd.template);
        const kit = template && { name: template.name, gear: copyEquipment(template.gear) };
        addBag(f.resources, company.cost, -1);
        this.addProject(f, "company", cmd.city, this.companyDays(cmd.faction, cmd.city, company), { company: cmd.company, army: cmd.army, level, kit, paid: { ...company.cost } });
        return check;
      }
      case "trainCompany": {
        const upgrade = this.companyUpgrade(cmd.faction, cmd.army, cmd.slot);
        if (!upgrade) return { ok: false, reason: "Brak kolejnego poziomu tego oddziału." };
        if (!upgrade.check.ok) return upgrade.check;
        addBag(f.resources, upgrade.cost, -1);
        this.addProject(f, "company", upgrade.city, upgrade.days, {
          company: upgrade.company.id, army: cmd.army, companySlot: cmd.slot, level: upgrade.company.level, paid: upgrade.cost,
        });
        return upgrade.check;
      }
      case "assignGeneral": {
        const check = this.canAssignGeneral(cmd.faction, cmd.army, cmd.leader);
        if (!check.ok) return check;
        const army = this.unitsOf(cmd.faction).find((unit) => unit.id === cmd.army)!;
        army.leader = cmd.leader ?? undefined;
        return check;
      }
      case "hire": {
        const r = this.canHire(cmd.faction, cmd.candidate);
        if (!r.ok) return r;
        if (cmd.candidate !== undefined) {
          const { key, cost, ...leader } = this.leaderCandidates(cmd.faction).find((item) => item.key === cmd.candidate)!;
          if (cmd.govern !== undefined && (this.ownerOf(cmd.govern) !== cmd.faction || this.isCrossroads(cmd.govern) || leader.career === "scout"))
            return { ok: false, reason: "Ten bohater nie może objąć gubernatorstwa w tej osadzie." };
          addBag(f.resources, cost, -1);
          const id = this.state.nextId++;
          f.leaders.push({ id, ...leader, candidate: key });
          if (cmd.govern !== undefined) {
            this.state.cities[cmd.govern].governor = id;
            f.income = this.monthlyBalance(cmd.faction).total;
          }
          this.log(cmd.faction, `Zatrudniono bohatera: ${leader.name}.`);
          return r;
        }
        addBag(f.resources, rules.leader.cost, -1);
        const id = this.state.nextId++;
        const taken = new Set(f.leaders.map((l) => l.name));
        const names = this.scoutNames(cmd.faction);
        const name = names.find((n, i) => !taken.has(n) && i >= id % names.length) ?? names.find((n) => !taken.has(n)) ?? `Zwiadowca ${id}`;
        f.leaders.push({ id, name, birthYear: initialLeaderBirthYear(this.state.date.year) });
        this.log(cmd.faction, `Zatrudniono przywódcę zwiadowców: ${name}.`);
        return { ok: true };
      }
      case "appoint": {
        if (!councilSeats.includes(cmd.seat)) return { ok: false, reason: "Nieznane stanowisko rady." };
        const leader = f.leaders.find((item) => item.id === cmd.leader);
        if (cmd.leader !== null && (!leader || leaderCareer(leader) !== cmd.seat))
          return { ok: false, reason: "Bohater nie może objąć tego stanowiska." };
        const council = f.council ??= {};
        if (leader) council[cmd.seat] = leader.id;
        else delete council[cmd.seat];
        f.income = this.monthlyBalance(cmd.faction).total;
        return { ok: true };
      }
      case "shipyard":
      case "buildShip":
      case "expedition":
      case "seaChoice":
      case "recallShips":
      case "sail":
      case "ferryShips":
        return this.naval.apply(cmd);
      case "deepen":
      case "deepStance":
      case "deepChoice":
      case "leadClan":
      case "summonParliament":
      case "pledgeEstate":
      case "voteLaw":
      case "repealLaw":
      case "grantCharter":
      case "warCry":
      case "warCustom":
      case "hangTrophy":
      case "takeTrophy":
      case "meltTrophy":
      case "holdRite":
      case "repeatRites":
      case "wayOfLife":
      case "raiseTotem":
      case "chooseLoa":
      case "offerLoa":
      case "voodoo":
      case "invent":
      case "reclaim":
        return this.races.apply(cmd);
      case "slay":
      case "assault":
      case "dismiss":
        return this.wilds.apply(cmd);
      case "delve":
      case "delveChoose":
      case "delveAuto":
      case "delveSeen":
      case "hireHero":
      case "assignHero":
      case "equipHero":
      case "equipParty":
        return this.delves.apply(cmd);
      case "raidEnter":
      case "raidFight":
      case "raidCamp":
      case "raidRetreat":
      case "raidReinforce":
      case "raidChoose":
      case "raidSeen":
      case "invokeArtifact":
      case "showTrophy":
        return this.raids.apply(cmd);
      case "tellTale":
      case "closeTale":
        return this.spoils.apply(cmd);
      case "cancel": {
        const project = f.projects.find((p) => p.id === cmd.project);
        if (!project) return { ok: false, reason: "Nie ma takiego projektu." };
        const builder = this.state.units.find((u) => u.id === project.builder);
        this.cancelProject(f, project);
        if (builder) this.halt(builder);
        return { ok: true };
      }
    }
  }

  /** Takes an order off the list and hands back what was paid for it, as Stellaris does. */
  private cancelProject(f: FactionState, project: Project) {
    f.projects.splice(f.projects.indexOf(project), 1);
    if (project.paid) addBag(f.resources, project.paid, 1);
  }

  /** Drops a unit's orders: it finishes the stretch of road it is on, then stands. */
  private halt(u: Unit) {
    u.route = [];
    u.stops = undefined;
    u.survey = undefined;
    // Not a step taken yet (the order was given just now): it simply stays.
    if (u.leg && !u.leg.sea && u.leg.daysLeft === u.leg.daysTotal) u.leg = undefined;
    if (u.leg && !u.leg.sea) u.halted = true;
  }

  /** A building project run by the nearest idle builder party: it walks there first, the work starts on arrival. */
  addBuildProject(f: FactionState, kind: Project["kind"], city: Id, days: number, extra: Partial<Project> = {}, only?: number, enqueue = false) {
    // Works already waiting for this party go first.
    const behind = only !== undefined && f.projects.some((p) => p.queuedFor === only);
    const builder = behind ? undefined : this.pickBuilder(f.id, city, only);
    this.addProject(f, kind, city, days, extra);
    const project = f.projects[f.projects.length - 1];
    if (builder) this.assignBuilder(project, builder);
    else if (enqueue) {
      project.waitingForBuilder = true;
      if (only !== undefined) project.queuedFor = only;
    }
  }

  private assignBuilder(project: Project, builder: Unit) {
    project.builder = builder.id;
    delete project.waitingForBuilder;
    delete project.queuedFor;
    if (builder.leg || builder.at !== project.city) this.orderMove(builder, project.city);
  }

  private addProject(f: FactionState, kind: Project["kind"], city: Id, days: number, extra: Partial<Project> = {}) {
    f.projects.push({ id: this.state.nextId++, kind, city, daysLeft: days, daysTotal: days, ...extra });
  }

  // ---------------------------------------------------------------- time

  /** Advance one game day. Order: units → projects → month rollover (economy, AI). */
  step(): void {
    const s = this.state;
    // A battle waiting for the player holds the clock.
    if (s.war?.pending) return;
    s.tick++;
    this.surveyDaily(); // before the march, so the day of arrival is not already a day of work
    this.moveUnits();
    this.war.daily();
    this.naval.daily();
    this.enclaves.daily();
    this.powers.daily();
    this.delves.daily();
    this.raids.daily();
    this.spoils.daily();
    for (const fid of s.factionOrder) this.progressProjects(s.factions[fid]);
    const cal = this.content.rules.calendar;
    s.date.day++;
    if (s.date.day > cal.daysPerMonth) {
      s.date.day = 1;
      s.date.month++;
      if (s.date.month > cal.monthsPerYear) {
        s.date.month = 1;
        s.date.year++;
      }
      this.monthly();
    }
  }

  run(days: number) {
    for (let i = 0; i < days; i++) this.step();
  }

  trainingQueue(faction: Id, city: Id) {
    return this.state.factions[faction].projects.filter((project) => project.kind === "company" && project.city === city);
  }

  isProjectQueued(faction: Id, project: Project) {
    if (project.kind === "company") return this.trainingQueue(faction, project.city)[0] !== project;
    if (project.builder !== undefined || project.waitingForBuilder) return false;
    const shared = this.state.factions[faction].projects.filter((item) =>
      item.kind !== "company" && item.kind !== "module" && item.builder === undefined && !item.waitingForBuilder);
    return shared.indexOf(project) >= this.content.rules.maxParallelProjects;
  }

  private progressProjects(f: FactionState) {
    const onSite = (p: Project) => {
      const u = this.state.units.find((x) => x.id === p.builder);
      return !!u && !u.leg && u.at === p.city;
    };
    // A party that stands away from its site goes back to it; when no road leads there, the order waits for another.
    for (const project of f.projects) {
      if (project.builder === undefined) continue;
      const u = this.state.units.find((x) => x.id === project.builder);
      if (u && (u.leg || u.route.length || u.at === project.city)) continue;
      if (u && this.borders.path(u, u.at, project.city)) this.orderMove(u, project.city);
      else {
        delete project.builder;
        project.waitingForBuilder = true;
      }
    }
    for (const project of f.projects) {
      if (!project.waitingForBuilder) continue;
      if (project.queuedFor !== undefined && !this.state.units.some((u) => u.id === project.queuedFor)) delete project.queuedFor;
      const owner = this.ownerOf(project.city);
      // Outposts, and works ordered from a particular party, also start on unclaimed land.
      if (owner !== f.id && (owner || (project.kind !== "outpost" && project.queuedFor === undefined))) continue;
      const builder = this.pickBuilder(f.id, project.city, project.queuedFor);
      if (builder) this.assignBuilder(project, builder);
    }
    // A party with no works left sets off on the marches ordered meanwhile.
    for (const u of this.state.units) {
      if (u.faction !== f.id || !u.after || u.leg || u.route.length || f.projects.some((p) => p.builder === u.id || p.queuedFor === u.id)) continue;
      const next = u.after.shift();
      if (!u.after.length) u.after = undefined;
      if (next && next !== u.at) this.orderMove(u, next);
    }
    const training = new Map<Id, Project>();
    const shared: Project[] = [];
    const construction: Project[] = [];
    const works = new Map<Id, Project>();
    const hall = this.races.building(f.id, "barracks");
    for (const project of f.projects) {
      if (project.kind === "company") {
        if (!training.has(project.city) && !this.state.cities[project.city]?.suspendedBuildings?.includes(hall))
          training.set(project.city, project);
      } else if (project.kind === "module") {
        if (!works.has(project.city)) works.set(project.city, project);
      } else if (project.builder === undefined && !project.waitingForBuilder) shared.push(project);
      else if (project.builder !== undefined && onSite(project)) construction.push(project);
    }
    const active = [...shared.slice(0, this.content.rules.maxParallelProjects), ...construction, ...training.values(), ...works.values()];
    for (const p of active) p.daysLeft--;
    for (const p of active.filter((p) => p.daysLeft <= 0)) {
      f.projects.splice(f.projects.indexOf(p), 1);
      this.complete(f, p);
    }
  }

  private complete(f: FactionState, p: Project) {
    const city = this.cityById.get(p.city);
    if (!city) return;
    const cs = this.state.cities[p.city];
    if (p.kind === "builder") {
      this.state.units.push({ id: this.state.nextId++, faction: f.id, kind: "builder", name: "Budowniczowie", at: p.city, route: [] });
      this.log(f.id, `Nowi budowniczowie gotowi w mieście ${city.name}.`, city.region);
    } else if (p.kind === "settlers") {
      this.state.units.push({ id: this.state.nextId++, faction: f.id, kind: "settlers", name: "Karawana osadników", at: p.city, route: [] });
      this.log(f.id, `Karawana osadników gotowa w: ${city.name}.`, city.region);
    } else if (p.kind === "scout") {
      const leader = f.leaders.find((l) => l.id === p.leader);
      this.state.units.push({ id: this.state.nextId++, faction: f.id, kind: "scout", name: leader ? `Zwiadowcy ${leader.name}` : "Zwiadowcy", leader: p.leader, at: p.city, route: [] });
      this.delves.onRaised(this.state.units[this.state.units.length - 1]);
      this.log(f.id, `Nowi zwiadowcy gotowi w mieście ${city.name}.`, city.region);
    } else if (p.kind === "company") {
      const company = this.companyById.get(p.company ?? "");
      if (cs.owner !== f.id || !company) return;
      const target = this.armiesAt(f.id, p.city).find((unit) => unit.id === p.army);
      const level = p.level ?? 1;
      if (p.companySlot !== undefined) {
        if (!target || target.companies?.[p.companySlot] !== company.id || (target.companyLevels?.[p.companySlot] ?? 1) + 1 !== level) return;
        (target.companyLevels ??= {})[p.companySlot] = level;
        this.log(f.id, `Ukończono szkolenie: ${companyName(company, level - 1)} → ${companyName(company, level)} (poz. ${level}).`, city.region);
        return;
      }
      const points = companyCommandCost(company) + (p.kit ? kitSummary(p.kit.gear).extraCommand : 0);
      const hasRoom = (army: Unit) => this.armyCommandCost(army) + points <= this.armyCapacity(f.id, this.unitLeader(army));
      const receiving = target && hasRoom(target) ? target : this.armiesAt(f.id, p.city).find(hasRoom);
      this.addCompany(receiving ?? this.newArmy(f.id, p.city), company.id, level, p.kit);
      this.log(f.id, `Zwerbowano oddział ${companyName(company, level)} w mieście ${city.name}.`, city.region);
    } else if (p.kind === "outpost") {
      if (cs.owner) {
        if (p.paid) addBag(f.resources, p.paid, 1);
        this.log(f.id, `Budowa posterunku w mieście ${city.name} przerwana – zajęła je inna frakcja.`, city.region);
        return;
      }
      cs.owner = f.id;
      this.races.takeOver(p.city);
      cs.level = 1;
      // Only an outpost: the land is settled later by a caravan.
      cs.pop = 0;
      this.log(f.id, this.isCrossroads(city.id) ? `Zajęto skrzyżowanie ${city.name}.` : `Założono posterunek w mieście ${city.name}.`, city.region);
    } else if (p.kind === "specialize") {
      const spec = this.content.districtSpecializations?.find((item) => item.id === p.specialization);
      if (cs.owner !== f.id || !spec || !cs.buildings.some((item) => this.races.role(item) === spec.district)) return;
      (cs.districtSpecializations ??= {})[spec.district] = spec.id;
      this.log(f.id, `${spec.name}: gotowe w osadzie ${city.name}.`, city.region);
    } else if (p.kind === "clearLand") {
      if (cs.owner !== f.id || !this.landObstacle(p.city)) return;
      cs.clearedLand = true;
      this.log(f.id, `Przygotowano teren pod dodatkowy sektor w osadzie ${city.name}.`, city.region);
    } else if (p.kind === "building") {
      if (cs.owner !== f.id || !p.building) return;
      const name = this.content.buildings.find((b) => b.id === p.building)?.name ?? p.building;
      const built = cs.buildings.includes(p.building);
      if (p.districtExpansion) {
        const sectors = this.districtSectors(p.city, p.building) + 1;
        if (!built) cs.buildings.push(p.building);
        (cs.districtSectors ??= {})[p.building] = sectors;
        this.log(f.id, `${built ? "Dobudowano sektor" : "Zbudowano"}: ${name} (${city.name}).`, city.region);
      } else if (p.level) {
        if (!built || this.buildingProfile(p.city, p.building).level + 1 !== p.level) return;
        (cs.buildingLevels ??= {})[p.building] = p.level;
        this.log(f.id, `Rozbudowano: ${name} (poz. ${p.level}, ${city.name}).`, city.region);
      } else if (!built) {
        cs.buildings.push(p.building);
        if (p.district !== undefined) (cs.buildingDistricts ??= {})[p.building] = p.district;
        this.log(f.id, `Zbudowano: ${name} (${city.name}).`, city.region);
      }
    } else if (p.kind === "upgrade") {
      if (cs.owner !== f.id) return;
      cs.level = Math.max(cs.level, p.level ?? cs.level + 1);
      this.log(f.id, `Posterunek w mieście ${city.name} rozbudowano do poziomu: ${this.races.outpostName(f.id, cs.level)}.`, city.region);
    } else if (p.kind === "module") {
      const def = outpostModule(p.module ?? "");
      if (cs.owner !== f.id || !def) return;
      (cs.modules ??= []).push(def.id);
      this.log(f.id, `Posterunek w mieście ${city.name}: ukończono ${def.name}.`, city.region);
    } else if (p.kind === "delve") {
      this.races.completeDelve(f, p);
    }
  }

  private monthly() {
    this.trade.beginMonth();
    for (const fid of this.state.factionOrder) {
      // A sleeping power neither earns nor spends: its hosts are kept from old hoards.
      if (this.sleeping(fid)) continue;
      const f = this.state.factions[fid];
      const bal = this.monthlyBalance(fid);
      this.growPopulation(fid, (f.resources.food ?? 0) + (bal.total.food ?? 0) < 0);
      addBag(f.resources, bal.total);
      for (const k of Object.keys(f.resources)) if (f.resources[k] < 0 && k !== "gold") f.resources[k] = 0;
      f.income = bal.total;
      for (const technology of this.research.advance(f, this.aiOf(fid) !== "none"))
        this.log(fid, `Ukończono badanie: ${technology.name}.`);
      const learning = 1 + this.bonus(fid, "experience");
      for (const seat of councilSeats) {
        const leader = this.councillor(fid, seat);
        if (leader) leader.xp = (leader.xp ?? 0) + 2 * learning;
      }
      for (const city of this.owned(fid)) {
        const governor = this.governor(city);
        if (governor) governor.xp = (governor.xp ?? 0) + 2 * learning;
        if (this.state.cities[city].automated) this.automateCity(fid, city);
      }
    }
    for (const fid of this.state.factionOrder) if (!this.sleeping(fid)) this.races.monthly(fid);
    this.wilds.monthly();
    this.naval.monthly();
    this.portals.monthly();
    this.delves.monthly();
    this.raids.monthly();
    this.spoils.monthly();
    this.war.monthly();
    this.diplomacy.monthly();
    this.borders.monthly();
    this.trade.monthly();
    this.enclaves.monthly();
    this.powers.monthly();
    this.awakening.monthly();
    this.strategist.monthly();
    for (const fid of this.state.factionOrder) if (fid !== this.state.player) this.runAi(fid);
  }

  private automateCity(faction: Id, city: Id) {
    if (!this.pickBuilder(faction, city) || this.hasProject(faction, city)) return;
    const state = this.state.cities[city];
    const specialization = citySpecializations[state.specialization ?? "balanced"];
    if (state.pop >= this.housing(city) * .9) {
      const homes = this.races.building(faction, "district_housing");
      if (this.apply({ type: "build", faction, city, building: homes }).ok) return;
      if (this.apply({ type: "expandDistrict", faction, city, building: homes }).ok) return;
    }
    const district = specialization.district && this.races.building(faction, specialization.district);
    if (!district) return;
    if (!this.districtSectors(city, district)) {
      if (this.apply({ type: "build", faction, city, building: district }).ok) return;
    } else {
      for (const building of this.availableBuildings(faction, city)) {
        if (building.requiresDistrict === district && this.apply({ type: "build", faction, city, building: building.id, district }).ok) return;
      }
      if (this.apply({ type: "expandDistrict", faction, city, building: district }).ok) return;
    }
    const slots = this.districtSlots(city);
    if (slots.built + slots.queued >= slots.limit && this.availableBuildings(faction, city).some((item) => item.id === district)) {
      if (this.apply({ type: "clearLand", faction, city }).ok) return;
      this.apply({ type: "upgrade", faction, city });
    }
  }

  /** Fed towns grow towards their housing; when the faction's food runs out they lose people. */
  private growPopulation(fid: Id, starving: boolean) {
    for (const city of this.owned(fid)) this.state.cities[city].pop = this.nextPopulation(city, starving);
    if (starving && fid === this.state.player) this.log(fid, "Głód: zapasy żywności się skończyły, ludność maleje.");
  }

  nextPopulation(city: Id, starving: boolean): number {
    const rules = this.content.rules.pop;
    const state = this.state.cities[city];
    const room = this.housing(city);
    const land = HABITABILITY[habitabilityOf(this.races.terrainFactor(state.owner ?? "", city))].growth;
    const growth = rules.growth * land * (1 + this.bonus(state.owner ?? "", "growth") + (this.races.estates.charter(city)?.growth ?? 0) + leaderBonus(this.governor(city), "growth")
      + leaderBonus(this.councillor(state.owner ?? "", "steward"), "growth"));
    // No one moves into an empty outpost by themselves, and a settlement never starves to nothing.
    const def = this.cityById.get(city)!;
    if (settleable(def) && !state.pop) return 0;
    if (starving) return Math.max(settleable(def) ? 1 : 0, state.pop - Math.max(1, Math.floor(state.pop * rules.starvation)));
    if (state.pop < room) return Math.min(room, state.pop + Math.max(1, Math.round(state.pop * growth)));
    return state.pop > room ? state.pop - 1 : state.pop;
  }

  /** Caravans go to the empty outposts; one is raised when there is somewhere to send it. */
  private settleAi(fid: Id): boolean {
    const empty = this.owned(fid).filter((c) => this.unsettled(c));
    if (!empty.length) return false;
    const caravans = this.unitsOf(fid).filter((u) => u.kind === "settlers");
    const headed = new Set(caravans.filter((u) => u.leg || u.route.length).map((u) => this.lastStop(u)));
    for (const u of caravans) {
      if (u.leg || u.route.length) continue;
      const target = empty.find((c) => !headed.has(c) && this.canSettle(fid, c, u.id).ok);
      if (target && this.apply({ type: "settle", faction: fid, city: target, unit: u.id }).ok) headed.add(target);
    }
    if (this.unitsOf(fid).some((u) => u.kind === "settlers") || this.state.factions[fid].projects.some((p) => p.kind === "settlers")) return false;
    const home = this.owned(fid).find((c) => this.canRecruitSettlers(fid, c).ok);
    return !!home && this.apply({ type: "settlers", faction: fid, city: home }).ok;
  }

  private runAi(fid: Id) {
    const def = this.scenario.factions.find((f) => f.id === fid);
    const ai = this.aiOf(fid);
    if (!def || ai === "none") return;
    const f = this.state.factions[fid];
    const own = this.owned(fid);
    if (!own.length) return;
    // The wilds (monsters, dungeons) take their own order, alongside the building below.
    this.wilds.aiTurn(fid);
    this.naval.aiTurn(fid);
    this.delves.aiTurn(fid);
    const idleBuilder = this.unitsOf(fid).some((u) => u.kind === "builder" && !u.leg && !u.route.length && !f.projects.some((p) => p.builder === u.id));
    // Builders do the building: raise another party when none is free (at most two).
    if (!idleBuilder && this.unitsOf(fid).filter((u) => u.kind === "builder").length < 2 && this.apply({ type: "builder", faction: fid }).ok) return;
    if (this.settleAi(fid)) return;
    if (this.portals.aiTurn(fid)) return;
    const need = (cid: Id) => (hungry && this.deposits(cid).some((d) => d.resource === "food") ? 5 : 0) + (poor && this.deposits(cid).some((d) => d.resource === "gold") ? 5 : 0);
    const value = (cid: Id) => need(cid) + this.deposits(cid).reduce((a, d) => a + d.amount, 0) + (this.portIncome(cid)?.gold ?? 0) + nextRandom(this.state); // random tie-break, deterministic

    // Put buildings on the deposits of held cities first, then claim, then survey.
    if (ai === "turtle") {
      const cap = this.capitalCity(fid);
      if (cap && this.canUpgrade(fid, cap).ok) return void this.apply({ type: "upgrade", faction: fid, city: cap });
      if ((f.resources.influence ?? 0) < 150) return;
    }
    // Bread first, then coin, then the rest while the treasury can bear the upkeep.
    const income = this.monthlyBalance(fid).total;
    const hungry = (income.food ?? 0) < AI_SPARE.food, poor = (income.gold ?? 0) < AI_SPARE.gold;
    const sites = own.flatMap((cid) => this.deposits(cid).map((d) => [cid, this.buildingFor(d.resource, fid)] as const))
      .filter(([cid, b]) => b && this.canBuild(fid, cid, b.id).ok);
    const wanted = (hungry && sites.find(([, b]) => b!.resource === "food")) || (poor ? sites.find(([, b]) => b!.resource === "gold") : sites[0]);
    // Building and spreading out are separate work: one does not hold up the other.
    const farms = this.races.building(fid, "district_farm");
    const built = !!wanted && this.apply({ type: "build", faction: fid, city: wanted[0], building: wanted[1]!.id }).ok;
    if (!built && hungry) for (const city of own) {
      if (this.apply({ type: "build", faction: fid, city, building: farms }).ok) break;
      if (this.apply({ type: "expandDistrict", faction: fid, city, building: farms }).ok) break;
    }
    if (this.races.aiTurn(fid)) return;
    const scouts = this.unitsOf(fid).filter((u) => u.kind === "scout");
    if (scouts.length < Math.min(3, 1 + Math.floor(own.length / 4)) && !f.projects.some((p) => p.kind === "scout")) {
      if (!this.freeLeader(fid) && (f.resources.gold ?? 0) >= AI_NEST_EGG) this.apply({ type: "hire", faction: fid });
      this.apply({ type: "scout", faction: fid });
    }
    const frontier = [...new Set(own.flatMap((c) => this.graph.neighbours(c).map((e) => e.to)))].filter((c) => this.ownerOf(c) === null).sort();
    // Every town costs upkeep: a poor realm settles what it has before it takes more, unless its treasury is deep.
    const deficit = Math.max(0, -(income.gold ?? 0));
    const rich = (income.gold ?? 0) >= AI_SPARE.claim || (f.resources.gold ?? 0) >= AI_NEST_EGG + deficit * AI_RUNWAY;
    const claimable = rich ? frontier.filter((c) => this.canClaim(fid, c).ok) : [];
    if (claimable.length) {
      const best = claimable.map((c) => [c, value(c)] as const).sort((a, b) => b[1] - a[1])[0][0];
      this.apply({ type: "claim", faction: fid, city: best });
    }
    // Every idle scout party looks further.
    for (const scout of this.unitsOf(fid)) {
      if (scout.kind !== "scout" || this.delves.run(fid, scout.id)) continue;
      const open = frontier.filter((c) => this.canSurvey(fid, c, scout.id).ok && this.pickScout(fid, c, scout.id));
      if (open.length) this.apply({ type: "survey", faction: fid, city: open[Math.floor(nextRandom(this.state) * open.length)], unit: scout.id });
    }
  }

  log(faction: Id | null, text: string, region?: Id) {
    this.state.log.push({ date: { ...this.state.date }, faction, text, region });
    if (this.state.log.length > MAX_LOG) this.state.log.splice(0, this.state.log.length - MAX_LOG);
  }
}

export function formatDate(d: GameDate, monthNames?: string[]): string {
  const m = monthNames?.[d.month - 1] ?? String(d.month).padStart(2, "0");
  return `${d.day} ${m}, rok ${d.year}`;
}
