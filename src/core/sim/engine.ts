import type { ContentDef, GameData, Id, RegionDef, ResourceBag, ScenarioDef, TerrainDef, WorldDef } from "../data/types";
import { MoveGraph } from "../geo/graph";
import { isSite } from "../geo/geometry";
import { housingOf, jobsOf, staffingOf, startingPop } from "./pop";
import { addBag, canAfford, SAVE_SCHEMA_VERSION, type FactionState, type GameDate, type GameState, type Project, type Unit } from "./state";

/** Player and AI orders. Both go through exactly the same checks. */
export type Command =
  | { type: "survey"; faction: Id; region: Id }
  | { type: "claim"; faction: Id; region: Id }
  | { type: "upgrade"; faction: Id; region: Id }
  | { type: "station"; faction: Id; site: Id }
  | { type: "move"; faction: Id; unit: number; region: Id }
  | { type: "scout"; faction: Id }
  | { type: "builder"; faction: Id }
  | { type: "stop"; faction: Id; unit: number }
  | { type: "cancel"; faction: Id; project: number };

export interface CommandResult {
  ok: boolean;
  reason?: string;
}

const MAX_LOG = 200;

/** Deterministic PRNG (mulberry32). State lives in GameState.rng so saves resume identically. */
export function nextRandom(state: GameState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createInitialState(world: WorldDef, content: ContentDef, scenario: ScenarioDef): GameState {
  const regions: GameState["regions"] = {};
  for (const r of world.regions) regions[r.id] = { owner: null, outpost: 0 };
  const factions: Record<Id, FactionState> = {};
  for (const f of scenario.factions) {
    const resources: Record<Id, number> = {};
    for (const res of content.resources) resources[res.id] = f.resources[res.id] ?? 0;
    factions[f.id] = { id: f.id, resources, income: {}, surveyed: [...f.regions], projects: [] };
    for (const r of f.regions) regions[r] = { owner: f.id, outpost: r === f.capital ? 2 : 1 };
  }
  const state: GameState = {
    saveVersion: SAVE_SCHEMA_VERSION,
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
    regions,
    pop: {},
    units: [],
    stations: {},
    log: [],
  };
  for (const f of scenario.factions) {
    state.units.push({ id: state.nextId++, faction: f.id, kind: "scout", name: "Zwiadowcy", at: f.capital, route: [] });
    state.units.push({ id: state.nextId++, faction: f.id, kind: "builder", name: "Budowniczowie", at: f.capital, route: [] });
  }
  for (const r of world.regions) if (regions[r.id].owner) state.pop[r.id] = startingPop({ world, content }, r.id, regions[r.id].outpost);
  // Neighbours of owned land start surveyed, as known surroundings.
  const engine = new Engine({ world, content, scenario }, state);
  for (const fid of state.factionOrder) {
    const f = state.factions[fid];
    for (const r of [...f.surveyed]) for (const e of engine.graph.neighbours(r)) if (!f.surveyed.includes(e.to)) f.surveyed.push(e.to);
    f.surveyed.sort();
    f.income = engine.monthlyBalance(fid).total;
  }
  return state;
}

export interface IncomeBreakdown {
  total: Record<Id, number>;
  lines: { label: string; bag: ResourceBag }[];
}

/**
 * The simulation core. Pure TypeScript, no DOM: runs in a Web Worker, in tests
 * and in headless balance runs alike. All mutation goes through apply() and step().
 */
export class Engine {
  readonly world: WorldDef;
  readonly content: ContentDef;
  readonly scenario: ScenarioDef;
  readonly graph: MoveGraph;
  readonly regionById: Map<Id, RegionDef>;
  readonly terrainById: Map<Id, TerrainDef>;
  state: GameState;

  constructor(data: GameData, state: GameState) {
    this.world = data.world;
    this.content = data.content;
    this.scenario = data.scenario;
    this.state = state;
    this.graph = new MoveGraph(data.world, data.content);
    this.regionById = new Map(data.world.regions.map((r) => [r.id, r]));
    this.terrainById = new Map(data.content.terrains.map((t) => [t.id, t]));
  }

  static newGame(data: GameData): Engine {
    return new Engine(data, createInitialState(data.world, data.content, data.scenario));
  }

  // ---------------------------------------------------------------- queries

  owned(faction: Id): Id[] {
    return Object.keys(this.state.regions).filter((r) => this.state.regions[r].owner === faction).sort();
  }

  capital(faction: Id): Id | undefined {
    return this.scenario.factions.find((f) => f.id === faction)?.capital;
  }

  isImpassable(region: Id): boolean {
    const r = this.regionById.get(region);
    return !r || !!this.terrainById.get(r.terrain)?.impassable;
  }

  hasProject(faction: Id, region: Id, kind?: Project["kind"]): boolean {
    return this.state.factions[faction].projects.some((p) => p.region === region && (!kind || p.kind === kind));
  }

  outpostCost(faction: Id, region: Id): ResourceBag {
    const rules = this.content.rules.outpost;
    const own = this.owned(faction);
    const hops = this.graph.hops(own).get(region) ?? 1;
    const bag: Record<Id, number> = {};
    addBag(bag, rules.cost);
    addBag(bag, rules.costPerDistance, Math.max(0, hops - 1));
    return bag;
  }

  canSurvey(faction: Id, region: Id): CommandResult {
    const f = this.state.factions[faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    if (!this.regionById.has(region)) return { ok: false, reason: "Nieznany region." };
    if (this.isImpassable(region)) return { ok: false, reason: "Teren nie do przebycia." };
    if (f.surveyed.includes(region)) return { ok: false, reason: "Region jest już zbadany." };
    if (this.hasProject(faction, region, "survey")) return { ok: false, reason: "Ekspedycja już tam wyruszyła." };
    const known = new Set([...f.surveyed, ...this.owned(faction)]);
    if (!this.graph.neighbours(region).some((e) => known.has(e.to))) return { ok: false, reason: "Region jest poza zasięgiem ekspedycji (brak połączenia z poznanymi ziemiami)." };
    if (this.scoutsEnRoute(faction).some((u) => u.route[u.route.length - 1] === region || u.leg?.to === region)) return { ok: false, reason: "Zwiadowcy już tam idą." };
    if (!this.pickScout(faction, region)) return { ok: false, reason: "Brak wolnych zwiadowców, którzy dotrą do tego regionu." };
    if (!canAfford(f.resources, this.content.rules.survey.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  unitsOf(faction: Id): Unit[] {
    return this.state.units.filter((u) => u.faction === faction);
  }

  private scoutsEnRoute(faction: Id): Unit[] {
    return this.unitsOf(faction).filter((u) => u.kind === "scout" && (u.leg || u.route.length));
  }

  /** The idle scout party that reaches the region soonest. */
  private pickScout(faction: Id, region: Id): Unit | undefined {
    let best: Unit | undefined, bd = Infinity;
    for (const u of this.unitsOf(faction)) {
      if (u.kind !== "scout" || u.leg || u.route.length) continue;
      const p = this.graph.path(u.at, region);
      if (p && p.days < bd) (bd = p.days), (best = u);
    }
    return best;
  }

  /** The idle builder party that reaches the region soonest (one already there wins). */
  pickBuilder(faction: Id, region: Id): Unit | undefined {
    const busy = new Set(this.state.factions[faction].projects.map((p) => p.builder));
    let best: Unit | undefined, bd = Infinity;
    for (const u of this.unitsOf(faction)) {
      if (u.kind !== "builder" || u.leg || u.route.length || busy.has(u.id)) continue;
      const days = u.at === region ? 0 : this.graph.path(u.at, region)?.days;
      if (days !== undefined && days < bd) (bd = days), (best = u);
    }
    return best;
  }

  private needBuilder(faction: Id, region: Id): CommandResult {
    return this.pickBuilder(faction, region) ? { ok: true } : { ok: false, reason: "Brak wolnych budowniczych, którzy dotrą na miejsce. Zwerbuj ich w stolicy." };
  }

  canMove(faction: Id, unitId: number, region: Id): CommandResult {
    const u = this.state.units.find((x) => x.id === unitId);
    if (!u || u.faction !== faction) return { ok: false, reason: "To nie jest Twój oddział." };
    if (!this.regionById.has(region)) return { ok: false, reason: "Nieznany region." };
    if (this.isImpassable(region)) return { ok: false, reason: "Teren nie do przebycia." };
    const from = u.leg ? u.leg.to : u.at;
    if (!u.leg && u.at === region) return { ok: false, reason: "Oddział już tam jest." };
    if (u.leg && (region === u.leg.to || region === u.leg.from)) return { ok: true };
    if (from !== region && !this.graph.path(from, region)) return { ok: false, reason: "Żadna droga tam nie prowadzi." };
    return { ok: true };
  }

  private orderMove(u: Unit, region: Id) {
    if (u.leg && region === u.leg.from && region !== u.leg.to) {
      // Turn back on the road.
      u.leg = { ...u.leg, from: u.leg.to, to: u.leg.from, daysLeft: u.leg.daysTotal - u.leg.daysLeft };
      if (u.leg.daysLeft <= 0) u.leg.daysLeft = 1;
      u.route = [];
      return;
    }
    const from = u.leg ? u.leg.to : u.at;
    const path = from === region ? { regions: [from] } : this.graph.path(from, region)!;
    u.route = path.regions.slice(1);
    if (!u.leg) this.startLeg(u);
  }

  private startLeg(u: Unit) {
    while (!u.leg && u.route.length) {
      const next = u.route[0];
      const e = this.graph.neighbours(u.at).find((x) => x.to === next);
      if (!e) {
        u.route = []; // the road is gone
        return;
      }
      u.route.shift();
      const days = Math.max(1, Math.round(e.cost * (this.content.rules.unitDaysFactor ?? 1)));
      u.leg = { road: e.road, from: u.at, to: next, daysLeft: days, daysTotal: days };
    }
  }

  private moveUnits() {
    for (const u of this.state.units) {
      if (!u.leg) continue;
      u.leg.daysLeft--;
      if (u.leg.daysLeft > 0) continue;
      u.at = u.leg.to;
      u.leg = undefined;
      if (u.kind === "scout") this.reveal(u);
      this.startLeg(u);
    }
  }

  /** A party that enters a region learns it and its surroundings. */
  private reveal(u: Unit) {
    const f = this.state.factions[u.faction];
    const fresh = !f.surveyed.includes(u.at);
    for (const id of [u.at, ...this.graph.neighbours(u.at).map((e) => e.to)]) if (!f.surveyed.includes(id)) f.surveyed.push(id);
    f.surveyed.sort();
    if (fresh) this.log(u.faction, `${u.name} dotarli do regionu ${this.regionById.get(u.at)?.name ?? u.at}.`, u.at);
  }

  canClaim(faction: Id, region: Id): CommandResult {
    const f = this.state.factions[faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    const rs = this.state.regions[region];
    if (!rs) return { ok: false, reason: "Nieznany region." };
    if (this.isImpassable(region)) return { ok: false, reason: "Teren nie do przebycia." };
    if (rs.owner) return { ok: false, reason: rs.owner === faction ? "Region już należy do Ciebie." : "Region należy do innej frakcji." };
    if (!f.surveyed.includes(region)) return { ok: false, reason: "Najpierw zbadaj region ekspedycją." };
    if (this.hasProject(faction, region, "outpost")) return { ok: false, reason: "Posterunek jest już w budowie." };
    if (!this.graph.neighbours(region).some((e) => this.state.regions[e.to]?.owner === faction)) return { ok: false, reason: "Region musi graniczyć (mieć połączenie) z Twoim terytorium." };
    const nb = this.needBuilder(faction, region);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, this.outpostCost(faction, region))) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  canUpgrade(faction: Id, region: Id): CommandResult {
    const f = this.state.factions[faction];
    const rs = this.state.regions[region];
    if (!f || !rs) return { ok: false, reason: "Nieznany region." };
    if (rs.owner !== faction) return { ok: false, reason: "To nie jest Twój region." };
    const next = this.content.rules.outpostLevels.find((l) => l.level === rs.outpost + 1);
    if (!next) return { ok: false, reason: "Osiągnięto najwyższy poziom." };
    if (this.hasProject(faction, region, "upgrade")) return { ok: false, reason: "Rozbudowa już trwa." };
    const nb = this.needBuilder(faction, region);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, next.upgradeCost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  /** A station (sub-outpost) at a site of your own subregion. */
  canStation(faction: Id, site: Id): CommandResult {
    const f = this.state.factions[faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    const s = this.world.settlements.find((x) => x.id === site);
    if (!s) return { ok: false, reason: "Nieznana lokalizacja." };
    if (!isSite(this.world, s)) return { ok: false, reason: "To miasto główne: posterunek obejmuje cały podregion." };
    if (this.state.regions[s.region]?.owner !== faction) return { ok: false, reason: "Najpierw załóż posterunek w mieście głównym podregionu." };
    if (this.state.stations[site]) return { ok: false, reason: "Podposterunek już tu stoi." };
    if (f.projects.some((p) => p.kind === "station" && p.site === site)) return { ok: false, reason: "Podposterunek jest już w budowie." };
    const nb = this.needBuilder(faction, s.region);
    if (!nb.ok) return nb;
    if (!canAfford(f.resources, this.content.rules.station.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  popOf(region: Id): number {
    return this.state.pop[region] ?? 0;
  }

  housing(region: Id): number {
    return housingOf(this, region, this.state.regions[region]?.outpost ?? 0);
  }

  jobs(region: Id): number {
    return jobsOf(this, region, this.state.stations);
  }

  /** Share of the work places staffed from the subregion's population. */
  staffing(region: Id): number {
    return staffingOf(this, region, this.popOf(region), this.state.stations);
  }

  monthlyBalance(faction: Id): IncomeBreakdown {
    const lines: IncomeBreakdown["lines"] = [{ label: "Dochód podstawowy", bag: this.content.rules.baseIncome }];
    const levels = this.content.rules.outpostLevels;
    const terrain: Record<Id, number> = {}, settlements: Record<Id, number> = {}, upkeep: Record<Id, number> = {}, eaten: Record<Id, number> = {};
    for (const rid of this.owned(faction)) {
      eaten.food = (eaten.food ?? 0) - this.popOf(rid) * this.content.rules.pop.foodPerPop;
      const rs = this.state.regions[rid];
      const region = this.regionById.get(rid)!;
      addBag(terrain, this.terrainById.get(region.terrain)?.yields ?? {});
      addBag(upkeep, levels.find((l) => l.level === rs.outpost)?.upkeep ?? {}, -1);
    }
    // The main town yields with its subregion; a site only once it has your station.
    for (const s of this.world.settlements) {
      if (this.state.regions[s.region]?.owner !== faction) continue;
      if (isSite(this.world, s)) {
        if (this.state.stations[s.id] !== faction) continue;
        addBag(upkeep, this.content.rules.station.upkeep, -1);
      }
      addBag(settlements, this.content.settlementKinds.find((k) => k.id === s.kind)?.yields ?? {}, this.staffing(s.region));
    }
    lines.push({ label: "Tereny regionów", bag: terrain }, { label: "Miasta i podposterunki (według obsady)", bag: settlements }, { label: "Utrzymanie posterunków", bag: upkeep }, { label: "Wyżywienie ludności", bag: eaten });
    const total: Record<Id, number> = {};
    for (const l of lines) addBag(total, l.bag);
    return { total, lines };
  }

  // ---------------------------------------------------------------- commands

  apply(cmd: Command): CommandResult {
    const f = this.state.factions[cmd.faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    const rules = this.content.rules;
    switch (cmd.type) {
      case "survey": {
        const r = this.canSurvey(cmd.faction, cmd.region);
        if (!r.ok) return r;
        addBag(f.resources, rules.survey.cost, -1);
        this.orderMove(this.pickScout(cmd.faction, cmd.region)!, cmd.region);
        return r;
      }
      case "move": {
        const r = this.canMove(cmd.faction, cmd.unit, cmd.region);
        if (!r.ok) return r;
        this.orderMove(this.state.units.find((x) => x.id === cmd.unit)!, cmd.region);
        return r;
      }
      case "stop": {
        const u = this.state.units.find((x) => x.id === cmd.unit);
        if (!u || u.faction !== cmd.faction) return { ok: false, reason: "To nie jest Twój oddział." };
        u.route = []; // finishes the stretch of road it is on, then stands
        return { ok: true };
      }
      case "builder": {
        const cap = this.capital(cmd.faction);
        if (!cap || this.state.regions[cap]?.owner !== cmd.faction) return { ok: false, reason: "Brak stolicy, w której można zwerbować budowniczych." };
        if (f.projects.some((p) => p.kind === "builder")) return { ok: false, reason: "Budowniczowie są już werbowani." };
        if (!canAfford(f.resources, rules.builder.cost)) return { ok: false, reason: "Brak zasobów." };
        addBag(f.resources, rules.builder.cost, -1);
        this.addProject(f, "builder", cap, rules.builder.days);
        return { ok: true };
      }
      case "scout": {
        const cap = this.capital(cmd.faction);
        if (!cap || this.state.regions[cap]?.owner !== cmd.faction) return { ok: false, reason: "Brak stolicy, w której można zwerbować zwiadowców." };
        if (f.projects.some((p) => p.kind === "scout")) return { ok: false, reason: "Zwiadowcy są już werbowani." };
        if (!canAfford(f.resources, rules.scout.cost)) return { ok: false, reason: "Brak zasobów." };
        addBag(f.resources, rules.scout.cost, -1);
        this.addProject(f, "scout", cap, rules.scout.days);
        return { ok: true };
      }
      case "claim": {
        const r = this.canClaim(cmd.faction, cmd.region);
        if (!r.ok) return r;
        addBag(f.resources, this.outpostCost(cmd.faction, cmd.region), -1);
        this.addBuildProject(f, "outpost", cmd.region, rules.outpost.days);
        return r;
      }
      case "upgrade": {
        const r = this.canUpgrade(cmd.faction, cmd.region);
        if (!r.ok) return r;
        const next = rules.outpostLevels.find((l) => l.level === this.state.regions[cmd.region].outpost + 1)!;
        addBag(f.resources, next.upgradeCost, -1);
        this.addBuildProject(f, "upgrade", cmd.region, next.upgradeDays, next.level);
        return r;
      }
      case "station": {
        const r = this.canStation(cmd.faction, cmd.site);
        if (!r.ok) return r;
        const s = this.world.settlements.find((x) => x.id === cmd.site)!;
        addBag(f.resources, rules.station.cost, -1);
        this.addBuildProject(f, "station", s.region, rules.station.days, undefined, s.id);
        return r;
      }
      case "cancel": {
        const i = f.projects.findIndex((p) => p.id === cmd.project);
        if (i < 0) return { ok: false, reason: "Nie ma takiego projektu." };
        f.projects.splice(i, 1); // No refund, as in Stellaris.
        return { ok: true };
      }
    }
  }

  /** A building project run by the nearest idle builder party: it walks there first, the work starts on arrival. */
  private addBuildProject(f: FactionState, kind: Project["kind"], region: Id, days: number, level?: number, site?: Id) {
    const u = this.pickBuilder(f.id, region)!;
    this.addProject(f, kind, region, days, level, site);
    f.projects[f.projects.length - 1].builder = u.id;
    if (u.at !== region) this.orderMove(u, region);
  }

  private addProject(f: FactionState, kind: Project["kind"], region: Id, days: number, level?: number, site?: Id) {
    const p: Project = { id: this.state.nextId++, kind, region, daysLeft: days, daysTotal: days };
    if (level !== undefined) p.level = level;
    if (site !== undefined) p.site = site;
    f.projects.push(p);
  }

  // ---------------------------------------------------------------- time

  /** Advance one game day. Order: projects → month rollover (economy, AI). */
  step(): void {
    const s = this.state;
    s.tick++;
    this.moveUnits();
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

  private progressProjects(f: FactionState) {
    const slots = this.content.rules.maxParallelProjects;
    const onSite = (p: Project) => {
      const u = this.state.units.find((x) => x.id === p.builder);
      return !!u && !u.leg && u.at === p.region;
    };
    // Recruiting goes by slots; building goes on only while its builder party stands at the site.
    const active = [...f.projects.filter((p) => p.builder === undefined).slice(0, slots), ...f.projects.filter((p) => p.builder !== undefined && onSite(p))];
    for (const p of active) p.daysLeft--;
    for (const p of active.filter((p) => p.daysLeft <= 0)) {
      f.projects.splice(f.projects.indexOf(p), 1);
      this.complete(f, p);
    }
  }

  private complete(f: FactionState, p: Project) {
    const name = this.regionById.get(p.region)?.name ?? p.region;
    const rs = this.state.regions[p.region];
    if (p.kind === "builder") {
      this.state.units.push({ id: this.state.nextId++, faction: f.id, kind: "builder", name: "Budowniczowie", at: p.region, route: [] });
      this.log(f.id, `Nowi budowniczowie gotowi w regionie ${name}.`, p.region);
    } else if (p.kind === "scout") {
      this.state.units.push({ id: this.state.nextId++, faction: f.id, kind: "scout", name: "Zwiadowcy", at: p.region, route: [] });
      this.log(f.id, `Nowi zwiadowcy gotowi w regionie ${name}.`, p.region);
    } else if (p.kind === "survey") {
      if (!f.surveyed.includes(p.region)) {
        f.surveyed.push(p.region);
        f.surveyed.sort();
      }
      this.log(f.id, `Ekspedycja zbadała region ${name}.`, p.region);
    } else if (p.kind === "outpost") {
      if (rs.owner) {
        this.log(f.id, `Budowa posterunku w regionie ${name} przerwana – region zajęła inna frakcja.`, p.region);
        return;
      }
      rs.owner = f.id;
      rs.outpost = 1;
      this.state.pop[p.region] = this.content.rules.pop.colonists;
      for (const e of this.graph.neighbours(p.region)) if (!f.surveyed.includes(e.to)) f.surveyed.push(e.to);
      f.surveyed.sort();
      this.log(f.id, `Założono posterunek w regionie ${name}.`, p.region);
    } else if (p.kind === "station") {
      const site = this.world.settlements.find((s) => s.id === p.site);
      if (!site || rs.owner !== f.id || this.state.stations[site.id]) return;
      this.state.stations[site.id] = f.id;
      this.log(f.id, `Zbudowano podposterunek: ${site.name} (${name}).`, p.region);
    } else if (p.kind === "upgrade") {
      if (rs.owner !== f.id) return;
      rs.outpost = Math.max(rs.outpost, p.level ?? rs.outpost + 1);
      const lvl = this.content.rules.outpostLevels.find((l) => l.level === rs.outpost);
      this.log(f.id, `Posterunek w regionie ${name} rozbudowano do poziomu: ${lvl?.name ?? rs.outpost}.`, p.region);
    }
  }

  private monthly() {
    for (const fid of this.state.factionOrder) {
      const f = this.state.factions[fid];
      const bal = this.monthlyBalance(fid);
      this.growPopulation(fid, (f.resources.food ?? 0) + (bal.total.food ?? 0) < 0);
      addBag(f.resources, bal.total);
      for (const k of Object.keys(f.resources)) if (f.resources[k] < 0 && k !== "gold") f.resources[k] = 0;
      f.income = bal.total;
    }
    for (const fid of this.state.factionOrder) if (fid !== this.state.player) this.runAi(fid);
  }

  /** Fed towns grow towards their housing; when the faction's food runs out they lose people. */
  private growPopulation(fid: Id, starving: boolean) {
    const rules = this.content.rules.pop;
    for (const rid of this.owned(fid)) {
      const pop = this.popOf(rid), room = this.housing(rid);
      let next = pop;
      if (starving) next = Math.max(0, pop - Math.max(1, Math.floor(pop * rules.starvation)));
      else if (pop < room) next = Math.min(room, pop + Math.max(1, Math.round(pop * rules.growth)));
      else if (pop > room) next = pop - 1;
      this.state.pop[rid] = next;
    }
    if (starving && fid === this.state.player) this.log(fid, "Głód: zapasy żywności się skończyły, ludność maleje.");
  }

  private runAi(fid: Id) {
    const def = this.scenario.factions.find((f) => f.id === fid);
    if (!def || def.ai === "none") return;
    const f = this.state.factions[fid];
    const slots = this.content.rules.maxParallelProjects;
    if (f.projects.length >= slots) return;
    const value = (rid: Id) => {
      const t = this.terrainById.get(this.regionById.get(rid)!.terrain);
      let v = Object.values(t?.yields ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0);
      for (const s of this.world.settlements) if (s.region === rid) v += 2;
      return v + nextRandom(this.state); // random tie-break, deterministic
    };
    const own = new Set(this.owned(fid));
    const frontier = [...new Set([...own].flatMap((r) => this.graph.neighbours(r).map((e) => e.to)))].filter((r) => !own.has(r)).sort();

    if (def.ai === "turtle") {
      const cap = def.capital;
      if (this.canUpgrade(fid, cap).ok) this.apply({ type: "upgrade", faction: fid, region: cap });
      if ((f.resources.influence ?? 0) < 150) return;
    }
    // Builders do the building: raise another party when none is free (at most two).
    if (!this.unitsOf(fid).some((u) => u.kind === "builder" && !u.leg && !u.route.length && !f.projects.some((p) => p.builder === u.id)) && this.unitsOf(fid).filter((u) => u.kind === "builder").length < 2) {
      if (this.apply({ type: "builder", faction: fid }).ok) return;
    }
    const claimable = frontier.filter((r) => this.canClaim(fid, r).ok);
    if (claimable.length) {
      const best = claimable.map((r) => [r, value(r)] as const).sort((a, b) => b[1] - a[1])[0][0];
      this.apply({ type: "claim", faction: fid, region: best });
      return;
    }
    // Nothing to claim: put stations on the sites of your own land.
    const site = this.world.settlements.find((s) => this.canStation(fid, s.id).ok);
    if (site && nextRandom(this.state) < 0.5) {
      this.apply({ type: "station", faction: fid, site: site.id });
      return;
    }
    const surveyable = Object.keys(this.state.regions).filter((r) => this.canSurvey(fid, r).ok).sort();
    if (surveyable.length) this.apply({ type: "survey", faction: fid, region: surveyable[Math.floor(nextRandom(this.state) * surveyable.length)] });
  }

  private log(faction: Id | null, text: string, region?: Id) {
    this.state.log.push({ date: { ...this.state.date }, faction, text, region });
    if (this.state.log.length > MAX_LOG) this.state.log.splice(0, this.state.log.length - MAX_LOG);
  }
}

export function formatDate(d: GameDate, monthNames?: string[]): string {
  const m = monthNames?.[d.month - 1] ?? String(d.month).padStart(2, "0");
  return `${d.day} ${m}, rok ${d.year}`;
}
