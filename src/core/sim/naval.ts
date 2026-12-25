import type { ExpeditionDef, NavalDef, SeaEffect, SeaFoeDef, ShipDef, ShipKind, Ships, YardLevelDef } from "../data/naval";
import type { StoryChoice, StoryDef, StoryOutcome } from "../data/stories";
import type { Id, ResourceBag, Vec2 } from "../data/types";
import { countShips, shipClass, type ShipRole, type ShipStyle } from "../battle/shipClasses";
import { runSeaBattle, type SeaBattleSetup, type SeaResult, type SeaSideSetup } from "../battle/seaSim";
import { polylineLength } from "../geo/roads";
import { seaOf } from "../geo/seaGrid";
import { pointAlong } from "../geo/unitPos";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { grantItem, itemDef, itemFree } from "./items";
import { addBag, canAfford, type GameDate, type Unit } from "./state";
import { plainChance, StoryBook, type StoryContext, type StoryMemory } from "./stories";

/** Orders about the sea. They go through Engine.apply like every other command. */
export type NavalCommand =
  /** Lays the foundations of a shipyard in an own port, or enlarges it. */
  | { type: "shipyard"; faction: Id; city: Id }
  | { type: "buildShip"; faction: Id; city: Id; ship: ShipKind }
  /** Sends ships from a port on one of the expeditions it offers. */
  | { type: "expedition"; faction: Id; city: Id; offer: number; ships: Ships }
  /** The answer to a story at sea: the choice's index, or null to turn home. */
  | { type: "seaChoice"; faction: Id; voyage: number; choice: number | null }
  | { type: "recallShips"; faction: Id; voyage: number }
  /** A party standing in a port crosses the sea to another port. */
  | { type: "sail"; faction: Id; unit: number; city: Id }
  /** Moves empty ships between own ports. */
  | { type: "ferryShips"; faction: Id; from: Id; city: Id; ships: Ships };

export interface PortOffer {
  id: number;
  def: Id;
  target: Vec2;
  /** Days of sailing one way. */
  days: number;
  /** Way to the spot in map units. */
  length: number;
  monthsLeft: number;
}

export interface PortOrder {
  what: "yard" | ShipKind;
  daysLeft: number;
  daysTotal: number;
}

/** A port's waterside: its yard, the ships lying in it and the expeditions it offers. All of it goes with the town. */
export interface PortState {
  yard: number;
  ships: Ships;
  orders: PortOrder[];
  offers: PortOffer[];
  /** Months until the next offer turns up. */
  nextOffer: number;
}

export interface VoyagePage {
  date: GameDate;
  title: string;
  text: string;
  lines: string[];
}

/** An expedition at sea. */
export interface Voyage {
  id: number;
  faction: Id;
  port: Id;
  def: Id;
  target: Vec2;
  /** The course from the port to the spot. */
  path: Vec2[];
  sent: Ships;
  ships: Ships;
  /** Damage gathered so far: every HULL points sink a ship. */
  damage: number;
  /** Sailing there, waiting on the spot, waiting for an answer, sailing home. */
  phase: "out" | "stay" | "decision" | "back";
  daysLeft: number;
  daysTotal: number;
  story?: Id;
  /** The next story of a chain, told after the wait. */
  next?: Id;
  told: Id[];
  tags: Id[];
  /** Another realm's expedition in sight. */
  rival?: number;
  hold: Record<Id, number>;
  items: Id[];
  diary: VoyagePage[];
  /** Pirates have already tried on the way home. */
  chased?: boolean;
}

/** Empty ships on their way to an own port. */
export interface Ferry {
  id: number;
  faction: Id;
  to: Id;
  ships: Ships;
  path: Vec2[];
  daysLeft: number;
  daysTotal: number;
}

/** A party carried over the sea: its course, the ships under it and the port they belong to. */
export interface SeaLeg {
  path: Vec2[];
  ships: Ships;
  home: Id;
}

export interface SeaBattleRecord {
  id: number;
  date: GameDate;
  place: string;
  setup: SeaBattleSetup;
  result: SeaResult;
}

export interface NavalState {
  ports: Record<Id, PortState>;
  voyages: Voyage[];
  ferries: Ferry[];
  /** The player's last sea battles, to be watched. */
  battles: SeaBattleRecord[];
  /** How often each story was told, by realm. */
  memory: Record<Id, StoryMemory>;
  /** What earlier expeditions found out, by realm: tags for later stories. */
  marks: Record<Id, Id[]>;
}

/** Map units a ship sails in a day. */
const SEA_SPEED = 50;
/** Stories one expedition can live through. */
export const MAX_STORIES = 5;
/** Chance that something more happens after the first, second… story. */
const MORE = [0, 0.55, 0.45, 0.35, 0.25];
/** Expeditions this near can meet. */
const MEET = 2600;
/** How far foreign ships are seen from a port or an own expedition. */
const SIGHT = 1500;
const BATTLES = 8;
/** Damage that sinks a ship. */
export const HULL = 80;
/** Computer realms pay this share for ships, in gold alone: their towns live poorer than the player's. */
const AI_COST = 0.4;
const ROLES: ShipRole[] = ["transport", "warship"];
const ROLE_NAMES: Record<ShipRole, string> = { transport: "statków transportowych", warship: "okrętów wojennych" };
const AI_LEAST_CHANCE = 0.45;

export { countShips };
const add = (to: Ships, ships: Ships, sign = 1) => {
  for (const [k, n] of Object.entries(ships)) {
    const left = (to[k] ?? 0) + n * sign;
    if (left > 0) to[k] = left;
    else delete to[k];
  }
};
/** A sensible order: whole numbers, nothing negative, something at all. */
const orderly = (s: Ships) => Object.values(s).every((n) => Number.isInteger(n) && n >= 0) && countShips(s) > 0;

/**
 * Shipyards, ships, crossings and expeditions. Pure logic over GameState.naval; the Engine calls its hooks.
 * Stories come from content/sea-stories.json through the shared StoryBook, battles from core/battle/seaSim.
 */
export class NavalSystem {
  readonly def: NavalDef | undefined;
  readonly book: StoryBook<SeaEffect>;
  private readonly depths = new Map<Id, number>();

  constructor(private readonly engine: Engine) {
    this.def = engine.content.naval;
    this.book = new StoryBook(this.def?.stories ?? []);
  }

  get state(): NavalState {
    return (this.engine.state.naval ??= { ports: {}, voyages: [], ferries: [], battles: [], memory: {}, marks: {} });
  }

  private random = () => nextRandom(this.engine.state);

  // ------------------------------------------------------------- queries

  ship(kind: ShipKind): ShipDef | undefined {
    return this.def?.ships?.find((s) => s.id === kind);
  }

  /** The fleet a realm builds: its race's own, or the human one. */
  style(faction: Id): ShipStyle {
    const race = (this.engine.scenario.factions.find((f) => f.id === faction) as { race?: Id } | undefined)?.race;
    for (const [style, def] of Object.entries(this.def?.styles ?? {})) if (race === style || def.factions.includes(faction)) return style as ShipStyle;
    return "human";
  }

  /** Airships: the realm's "ships" fly straight over land and sea, and need no harbour to board. */
  flies(faction: Id) {
    return !!this.def?.styles?.[this.style(faction)]?.flies;
  }

  /** Where a realm can keep a fleet: any sea port; airships also moor over their own capital. */
  moorage(faction: Id, city: Id): { size: 1 | 2 } | undefined {
    return this.engine.harbor(city) ?? (this.flies(faction) && city === this.engine.capitalCity(faction) ? { size: 2 } : undefined);
  }

  /** The way a fleet goes: round the land by sea, or straight through the air. */
  course(faction: Id, from: Vec2, to: Vec2): Vec2[] | null {
    return this.flies(faction) ? [from, to] : seaOf(this.engine.world).path(from, to);
  }

  /** Ship types the realm's shipwrights know. */
  shipsOf(faction: Id): ShipDef[] {
    const style = this.style(faction);
    return (this.def?.ships ?? []).filter((s) => s.style === style);
  }

  yardName(faction: Id, level: number) {
    return this.def?.styles?.[this.style(faction)]?.yards[level - 1] ?? this.yardDef(level)?.name ?? "Stocznia";
  }

  /** Sailing speed of a fleet: that of its slowest ship. */
  pace(ships: Ships) {
    return Math.min(...Object.keys(ships).filter((k) => ships[k] > 0).map((k) => this.ship(k)?.speed ?? 1), 9) % 9 || 1;
  }

  expedition(id: Id): ExpeditionDef | undefined {
    return this.def?.expeditions?.find((e) => e.id === id);
  }

  foe(id: Id): SeaFoeDef {
    return this.def?.foes?.find((f) => f.id === id) ?? { id, name: "Piraci", color: "#333", skill: 1 };
  }

  /** The waterside of a port as it is now (a port nobody touched yet has nothing). */
  port(city: Id): PortState {
    return this.engine.state.naval?.ports[city] ?? { yard: 0, ships: {}, orders: [], offers: [], nextOffer: 1 };
  }

  private touch(city: Id): PortState {
    return (this.state.ports[city] ??= { yard: 0, ships: {}, orders: [], offers: [], nextOffer: 1 });
  }

  /** Where ships moor at a port; airships hang over any town. */
  dock(city: Id): Vec2 | undefined {
    const harbor = this.engine.harbor(city), town = this.engine.cityById.get(city);
    return town && [town.pos[0] + (harbor?.dock[0] ?? 0), town.pos[1] + (harbor?.dock[1] ?? 0)];
  }

  /** The realm's own sea ports and mooring masts. */
  portsOf(faction: Id): Id[] {
    return this.engine.owned(faction).filter((c) => this.moorage(faction, c));
  }

  /** A realm with a port can found an outpost in any free port. */
  reaches(faction: Id, city: Id) {
    return !!this.engine.harbor(city) && this.portsOf(faction).length > 0;
  }

  voyage(id: number) {
    return this.engine.state.naval?.voyages.find((v) => v.id === id);
  }

  voyagesOf(faction: Id) {
    return (this.engine.state.naval?.voyages ?? []).filter((v) => v.faction === faction);
  }

  yardDef(level: number): YardLevelDef | undefined {
    return this.def?.yards?.[level - 1];
  }

  /** Monthly gold for all the realm's ships, wherever they are. */
  upkeep(faction: Id): number {
    const naval = this.engine.state.naval;
    if (!naval) return 0;
    const all: Ships = {};
    for (const c of Object.keys(naval.ports)) if (this.engine.ownerOf(c) === faction) add(all, naval.ports[c].ships);
    for (const v of naval.voyages) if (v.faction === faction) add(all, v.ships);
    for (const f of naval.ferries) if (f.faction === faction) add(all, f.ships);
    for (const u of this.engine.state.units) if (u.faction === faction && u.leg?.sea) add(all, u.leg.sea.ships);
    return Object.entries(all).reduce((a, [k, n]) => a + n * (this.ship(k)?.upkeep ?? 0), 0);
  }

  /** How much the ships can carry. */
  capacity(ships: Ships) {
    return Object.entries(ships).reduce((a, [k, n]) => a + n * (this.ship(k)?.hold ?? 0), 0);
  }

  cargo(v: Voyage) {
    return Object.values(v.hold).reduce((a, n) => a + n, 0);
  }

  /** Where an expedition is on the map. */
  position(v: Voyage, dayFraction = 0): Vec2 {
    if (v.phase === "stay" || v.phase === "decision") return v.target;
    const done = 1 - (v.daysLeft - dayFraction) / Math.max(1, v.daysTotal);
    return pointAlong(v.path, v.phase === "out" ? done : 1 - done);
  }

  /** Foreign ships the realm can see: near its ports or its own expeditions. */
  sees(faction: Id, at: Vec2) {
    const near = (p: Vec2 | undefined) => !!p && Math.hypot(p[0] - at[0], p[1] - at[1]) < SIGHT;
    return this.portsOf(faction).some((c) => near(this.dock(c))) || this.voyagesOf(faction).some((v) => near(this.position(v)));
  }

  expeditionCost(def: ExpeditionDef, ships: Ships): ResourceBag {
    const bag: Record<Id, number> = {};
    addBag(bag, def.cost);
    addBag(bag, def.costPerShip, countShips(ships));
    return bag;
  }

  canShipyard(faction: Id, city: Id): CommandResult {
    if (!this.moorage(faction, city)) return { ok: false, reason: this.flies(faction) ? "Przystań statków powietrznych stoi w stolicy albo w porcie morskim." : "Stocznia może stanąć tylko w porcie morskim." };
    if (this.engine.ownerOf(city) !== faction) return { ok: false, reason: "To nie jest Twój port." };
    const port = this.port(city), next = this.yardDef(port.yard + 1);
    if (!next) return { ok: false, reason: port.yard ? "Stocznia ma już najwyższy poziom." : "Brak stoczni w danych gry." };
    if (port.orders.some((o) => o.what === "yard")) return { ok: false, reason: "Budowa stoczni już trwa." };
    if (!canAfford(this.engine.state.factions[faction].resources, next.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  /** Price of a ship for this realm: the goblins of a neutral enclave build cheaper for the host of their town. */
  shipCost(faction: Id, kind: ShipKind): ResourceBag {
    const { cost } = this.engine.enclaves.shipTerms(faction, kind);
    return Object.fromEntries(Object.entries(this.ship(kind)?.cost ?? {}).map(([id, n]) => [id, Math.ceil((n ?? 0) * cost)]));
  }

  shipDays(city: Id, kind: ShipKind) {
    const owner = this.engine.ownerOf(city);
    return Math.max(1, Math.round((this.ship(kind)?.days ?? 30) * (owner ? this.engine.enclaves.shipTerms(owner, kind).days : 1) * (this.yardDef(this.port(city).yard)?.pace ?? 1)));
  }

  canBuildShip(faction: Id, city: Id, kind: ShipKind): CommandResult {
    const def = this.ship(kind);
    if (!def) return { ok: false, reason: "Nieznany typ statku." };
    if (this.engine.ownerOf(city) !== faction) return { ok: false, reason: "To nie jest Twój port." };
    const port = this.port(city);
    if (def.style !== this.style(faction)) return { ok: false, reason: "Te statki budują tylko szkutnicy innego ludu." };
    if (!port.yard) return { ok: false, reason: "Najpierw zbuduj stocznię." };
    if (port.yard < def.yard) return { ok: false, reason: `Wymaga: ${this.yardName(faction, def.yard)}.` };
    if (port.orders.filter((o) => o.what !== "yard").length >= 8) return { ok: false, reason: "Stocznia ma już pełną kolejkę." };
    if (!canAfford(this.engine.state.factions[faction].resources, this.shipCost(faction, kind))) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  canExpedition(faction: Id, city: Id, offerId: number, ships: Ships): CommandResult {
    if (this.engine.ownerOf(city) !== faction) return { ok: false, reason: "To nie jest Twój port." };
    const port = this.port(city), offer = port.offers.find((o) => o.id === offerId), def = offer && this.expedition(offer.def);
    if (!offer || !def) return { ok: false, reason: "Ta wyprawa jest już nieaktualna." };
    if (!orderly(ships)) return { ok: false, reason: "Wybierz statki." };
    for (const k of Object.keys(ships)) if (ships[k] > (port.ships[k] ?? 0)) return { ok: false, reason: `W porcie brakuje ${this.ship(k)?.many ?? k}.` };
    for (const role of ROLES) if (countShips(ships, role) < def.min[role]) return { ok: false, reason: `Ta wyprawa wymaga co najmniej ${def.min[role]} ${ROLE_NAMES[role]}.` };
    if (!canAfford(this.engine.state.factions[faction].resources, this.expeditionCost(def, ships))) return { ok: false, reason: "Brak zasobów na wyposażenie wyprawy." };
    return { ok: true };
  }

  canRecall(faction: Id, id: number): CommandResult {
    const v = this.voyage(id);
    if (!v || v.faction !== faction) return { ok: false, reason: "Nie ma takiej wyprawy." };
    return v.phase === "back" ? { ok: false, reason: "Wyprawa już wraca." } : { ok: true };
  }

  /** The ships that carry a party: as few as will do, the quick ones where they are enough. */
  transportsFor(u: Unit, docked: Ships): Ships | undefined {
    let left = u.kind === "army" ? Math.max(1, u.companies?.length ?? 1) : 1;
    const carriers = Object.keys(docked).filter((k) => docked[k] > 0 && this.ship(k)?.troops)
      .sort((a, b) => this.ship(b)!.troops! - this.ship(a)!.troops! || a.localeCompare(b));
    const taken: Ships = {};
    while (left > 0) {
      const free = carriers.filter((k) => docked[k] > (taken[k] ?? 0));
      if (!free.length) return undefined;
      // The smallest ship that takes all who are left, else the largest there is.
      const pick = [...free].reverse().find((k) => this.ship(k)!.troops! >= left) ?? free[0];
      taken[pick] = (taken[pick] ?? 0) + 1;
      left -= this.ship(pick)!.troops!;
    }
    return taken;
  }

  /** The crossing of a party to a port: course, days and the port that lends the transports. */
  crossing(faction: Id, unitId: number, city: Id): CommandResult & { days?: number; need?: number; ships?: Ships; home?: Id; path?: Vec2[] } {
    const e = this.engine;
    const u = e.state.units.find((x) => x.id === unitId);
    if (!u || u.faction !== faction) return { ok: false, reason: "To nie jest Twój oddział." };
    if (e.state.war?.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    if (u.leg || u.route.length) return { ok: false, reason: "Oddział musi stać w porcie." };
    // Airships take a party from any town to any town; ships only from harbour to harbour.
    const flies = this.flies(faction);
    const from = flies || e.harbor(u.at) ? this.dock(u.at) : undefined, to = flies || e.harbor(city) ? this.dock(city) : undefined;
    if (!from) return { ok: false, reason: "Oddział musi stać w porcie morskim." };
    if (!to || u.at === city) return { ok: false, reason: flies ? "Wybierz inne miejsce." : "Wybierz inny port." };
    if (e.isImpassable(city)) return { ok: false, reason: "Teren nie do przebycia." };
    if (u.kind === "army" && e.state.factions[faction].projects.some((p) => p.kind === "company" && p.army === u.id && p.companySlot !== undefined))
      return { ok: false, reason: "Armia szkoli oddział w koszarach." };
    const busy = e.delves.busy(u) ?? e.raids.busy(u);
    if (busy) return { ok: false, reason: busy };
    // Borders work as on land: an army may go ashore anywhere, at a price; a closed port turns the others away.
    if (e.borders.blocked(u, u.at, city)) return { ok: false, reason: "Granice są zamknięte: przejdzie tam tylko wojsko." };
    const warning = u.kind === "army" ? e.borders.warning(faction, [city], u.trespass) : undefined;
    const lenders = this.portsOf(faction).flatMap((c) => { const ships = this.transportsFor(u, this.port(c).ships); return ships ? [{ c, ships }] : []; })
      .map(({ c, ships }) => ({ c, ships, way: c === u.at ? 0 : Math.hypot(this.dock(c)![0] - from[0], this.dock(c)![1] - from[1]) }))
      .sort((a, b) => a.way - b.way || a.c.localeCompare(b.c));
    if (!lenders.length) return { ok: false, reason: flies ? "Żadna z Twoich przystani nie ma dość powietrznych transportowców." : "Żaden z Twoich portów nie ma dość statków transportowych." };
    const { c: home, ships } = lenders[0], speed = SEA_SPEED * this.pace(ships);
    const path = this.course(faction, from, to);
    if (!path) return { ok: false, reason: "Nie ma drogi morskiej." };
    const fetch = home === u.at ? 0 : polylineLength(this.course(faction, this.dock(home)!, from) ?? []);
    return { ok: true, ...(warning ? { warning } : {}), need: countShips(ships), ships, home, path, days: Math.max(2, Math.round((polylineLength(path) + fetch) / speed)) };
  }

  canFerry(faction: Id, from: Id, city: Id, ships: Ships): CommandResult {
    if (this.engine.ownerOf(from) !== faction || this.engine.ownerOf(city) !== faction || !this.moorage(faction, city) || from === city) return { ok: false, reason: "Statki można przesunąć tylko między własnymi portami." };
    if (!orderly(ships)) return { ok: false, reason: "Wybierz statki." };
    if (Object.keys(ships).some((k) => ships[k] > (this.port(from).ships[k] ?? 0))) return { ok: false, reason: "W porcie nie ma tylu statków." };
    return { ok: true };
  }

  /** Days of sailing a way of this length. */
  daysOut(length: number, ships: Ships) {
    return Math.max(1, Math.round(length / SEA_SPEED / this.pace(ships)));
  }

  // ------------------------------------------------------------- commands

  apply(cmd: NavalCommand): CommandResult {
    const f = this.engine.state.factions[cmd.faction];
    switch (cmd.type) {
      case "shipyard": {
        const r = this.canShipyard(cmd.faction, cmd.city);
        if (!r.ok) return r;
        const port = this.touch(cmd.city), next = this.yardDef(port.yard + 1)!;
        addBag(f.resources, next.cost, -1);
        port.orders.unshift({ what: "yard", daysLeft: next.days, daysTotal: next.days });
        return r;
      }
      case "buildShip": {
        const r = this.canBuildShip(cmd.faction, cmd.city, cmd.ship);
        if (!r.ok) return r;
        addBag(f.resources, this.shipCost(cmd.faction, cmd.ship), -1);
        const days = this.shipDays(cmd.city, cmd.ship);
        this.touch(cmd.city).orders.push({ what: cmd.ship, daysLeft: days, daysTotal: days });
        return r;
      }
      case "expedition": {
        const ships = Object.fromEntries(Object.entries(cmd.ships).filter(([, n]) => n !== 0));
        const r = this.canExpedition(cmd.faction, cmd.city, cmd.offer, ships);
        if (r.ok) this.depart(cmd.faction, cmd.city, cmd.offer, ships);
        return r;
      }
      case "seaChoice": {
        const v = this.voyage(cmd.voyage);
        if (!v || v.faction !== cmd.faction || v.phase !== "decision") return { ok: false, reason: "Ta wyprawa na nic nie czeka." };
        return this.choose(v, cmd.choice);
      }
      case "recallShips": {
        const r = this.canRecall(cmd.faction, cmd.voyage);
        if (r.ok) this.turnHome(this.voyage(cmd.voyage)!);
        return r;
      }
      case "sail": {
        const r = this.crossing(cmd.faction, cmd.unit, cmd.city);
        if (!r.ok) return r;
        const u = this.engine.state.units.find((x) => x.id === cmd.unit)!;
        add(this.touch(r.home!).ships, r.ships!, -1);
        u.route = [];
        u.leg = { from: u.at, to: cmd.city, daysLeft: r.days!, daysTotal: r.days!, sea: { path: r.path!, ships: r.ships!, home: r.home! } };
        return { ok: true };
      }
      case "ferryShips": {
        const ships = Object.fromEntries(Object.entries(cmd.ships).filter(([, n]) => n !== 0));
        const r = this.canFerry(cmd.faction, cmd.from, cmd.city, ships);
        if (!r.ok) return r;
        const port = this.touch(cmd.from);
        add(port.ships, ships, -1);
        this.ferry(cmd.faction, this.dock(cmd.from)!, cmd.city, ships);
        return r;
      }
    }
  }

  private depart(faction: Id, city: Id, offerId: number, ships: Ships, paid = false) {
    const e = this.engine;
    const port = this.touch(city), offer = port.offers.find((o) => o.id === offerId)!, def = this.expedition(offer.def)!;
    if (!paid) addBag(e.state.factions[faction].resources, this.expeditionCost(def, ships), -1);
    add(port.ships, ships, -1);
    const days = this.daysOut(offer.length, ships);
    port.offers = port.offers.filter((o) => o !== offer);
    const path = this.course(faction, this.dock(city)!, offer.target) ?? [this.dock(city)!, offer.target];
    this.state.voyages.push({
      id: e.state.nextId++, faction, port: city, def: def.id, target: offer.target, path, sent: { ...ships }, ships: { ...ships },
      damage: 0, phase: "out", daysLeft: days, daysTotal: days, told: [], tags: [], hold: {}, items: [], diary: [],
    });
    e.log(faction, `Wyprawa „${def.name}” wypływa z portu ${this.name(city)}.`, e.cityById.get(city)?.region);
  }

  private name(city: Id) {
    return this.engine.cityById.get(city)?.name ?? city;
  }

  // ------------------------------------------------------------- crossings

  /** Empty ships sail to an own port. */
  private ferry(faction: Id, from: Vec2, to: Id, ships: Ships) {
    const path = this.course(faction, from, this.dock(to)!) ?? [from, this.dock(to)!];
    const days = this.daysOut(polylineLength(path), ships);
    this.state.ferries.push({ id: this.engine.state.nextId++, faction, to, ships: { ...ships }, path, daysLeft: days, daysTotal: days });
  }

  /** The own port nearest to a point, for ships that lost theirs. */
  private haven(faction: Id, at: Vec2): Id | undefined {
    return this.portsOf(faction).map((c) => ({ c, d: Math.hypot(this.dock(c)![0] - at[0], this.dock(c)![1] - at[1]) })).sort((a, b) => a.d - b.d || a.c.localeCompare(b.c))[0]?.c;
  }

  /** A party has gone ashore: its transports stay in an own port, else they sail back to theirs. */
  landed(u: Unit, _from: Id, sea: SeaLeg) {
    const { ships } = sea;
    if (!countShips(ships)) return;
    if (this.engine.ownerOf(u.at) === u.faction && this.moorage(u.faction, u.at)) {
      add(this.touch(u.at).ships, ships);
      return;
    }
    const at = this.dock(u.at) ?? sea.path[sea.path.length - 1];
    const home = this.engine.ownerOf(sea.home) === u.faction ? sea.home : this.haven(u.faction, at);
    if (home) this.ferry(u.faction, at, home, ships);
  }

  /** An army beaten on the shore takes to the boats and sails back where it came from. */
  withdraw(u: Unit, to: Id) {
    const a = this.dock(u.at), b = this.dock(to);
    const path = a && b && this.course(u.faction, a, b);
    if (!path) return;
    const days = Math.max(1, Math.round(polylineLength(path) / SEA_SPEED));
    u.leg = { from: u.at, to, daysLeft: days, daysTotal: days, sea: { path, ships: {}, home: to } };
  }

  // ------------------------------------------------------------- time

  daily() {
    const e = this.engine, naval = e.state.naval;
    if (!naval) return;
    for (const city of Object.keys(naval.ports)) this.work(city, naval.ports[city]);
    for (const f of [...naval.ferries]) {
      if (--f.daysLeft > 0) continue;
      naval.ferries = naval.ferries.filter((x) => x !== f);
      if (e.ownerOf(f.to) === f.faction) add(this.touch(f.to).ships, f.ships);
      else {
        const haven = this.haven(f.faction, f.path[f.path.length - 1]);
        if (haven) this.ferry(f.faction, f.path[f.path.length - 1], haven, f.ships);
      }
    }
    for (const v of [...naval.voyages]) if (naval.voyages.includes(v)) this.sail(v);
  }

  private work(city: Id, port: PortState) {
    if (!port.orders.length) return;
    const owner = this.engine.ownerOf(city);
    if (!owner) return;
    let slips = this.yardDef(port.yard)?.slips ?? 0;
    for (const o of [...port.orders]) {
      if (o.what !== "yard" && slips-- <= 0) continue;
      if (--o.daysLeft > 0) continue;
      port.orders = port.orders.filter((x) => x !== o);
      const region = this.engine.cityById.get(city)?.region;
      if (o.what === "yard") {
        port.yard++;
        this.engine.log(owner, `${this.name(city)}: gotowe: ${this.yardName(owner, port.yard)}.`, region);
      } else {
        add(port.ships, { [o.what]: 1 });
        this.engine.log(owner, `${this.name(city)}: zwodowano: ${this.ship(o.what)?.name ?? "statek"}.`, region);
      }
    }
  }

  /** Every month: new offers turn up in the ports of living realms, old ones lapse. */
  monthly() {
    if (!this.def?.expeditions?.length) return;
    // Sea ports, and the masts where flying realms keep their fleets inland.
    const masts = this.engine.state.factionOrder.filter((f) => this.flies(f)).map((f) => this.engine.capitalCity(f));
    for (const city of new Set([...Object.keys(this.def.harbors), ...masts.filter((c): c is Id => !!c)])) {
      const owner = this.engine.ownerOf(city);
      if (!owner || !this.engine.cityById.has(city) || !this.moorage(owner, city)) continue;
      const port = this.touch(city), size = this.moorage(owner, city)!.size;
      for (const o of port.offers) o.monthsLeft--;
      port.offers = port.offers.filter((o) => o.monthsLeft > 0);
      if (--port.nextOffer > 0) continue;
      port.nextOffer = size === 2 ? 1 + Math.floor(this.random() * 3) : 2 + Math.floor(this.random() * 4);
      if (port.offers.length >= (size === 2 ? 3 : 2)) continue;
      const offer = this.makeOffer(city, port);
      if (offer) port.offers.push(offer);
    }
  }

  private makeOffer(city: Id, port: PortState): PortOffer | undefined {
    const owner = this.engine.ownerOf(city)!, size = this.moorage(owner, city)!.size;
    const fits = this.def!.expeditions!.filter((d) => (!d.ports || d.ports.includes(city)) && (!d.great || size === 2) && !port.offers.some((o) => o.def === d.id));
    if (!fits.length) return undefined;
    // What only some ports offer turns up more often there: every port keeps its own character.
    const weight = (d: ExpeditionDef) => (d.weight ?? 1) * (d.ports ? 3 : 1);
    let roll = this.random() * fits.reduce((a, d) => a + weight(d), 0);
    const def = fits.find((d) => (roll -= weight(d)) < 0) ?? fits[fits.length - 1];
    const sea = seaOf(this.engine.world), dock = this.dock(city)!;
    const target = sea.randomSpot(dock, def.range, this.random);
    const path = target && this.course(owner, dock, target);
    if (!path) return undefined;
    const length = polylineLength(path);
    return { id: this.engine.state.nextId++, def: def.id, target, length: Math.round(length), days: Math.max(4, Math.round(length / SEA_SPEED)), monthsLeft: 4 + Math.floor(this.random() * 4) };
  }

  // ------------------------------------------------------------- expeditions

  private sail(v: Voyage) {
    if (v.phase === "decision") {
      if (v.faction !== this.engine.state.player) this.answer(v);
      return;
    }
    v.daysLeft--;
    if (v.phase === "back" && !v.chased && v.daysLeft <= v.daysTotal / 2) this.chase(v);
    if (!this.voyage(v.id) || v.daysLeft > 0) return;
    if (v.phase === "back") return this.arrive(v);
    const def = this.expedition(v.def);
    if (v.phase === "out") {
      const [a, b] = def?.stay ?? [10, 18];
      this.wait(v, a + Math.floor(this.random() * (b - a + 1)));
      return;
    }
    this.happen(v);
  }

  private wait(v: Voyage, days: number) {
    v.phase = "stay";
    v.daysLeft = v.daysTotal = Math.max(1, days);
  }

  /** The wait on the spot is over: a story, a meeting with rivals, or nothing at all. */
  private happen(v: Voyage) {
    const def = this.expedition(v.def);
    if (v.next) {
      const next = this.book.byId.get(v.next);
      v.next = undefined;
      if (next) return this.open(v, next);
    }
    const chance = v.told.length ? MORE[Math.min(v.told.length, MORE.length - 1)] : def?.luck ?? 0.8;
    if (v.told.length >= MAX_STORIES || this.random() >= chance) return this.turnHome(v);
    const rival = this.rivalOf(v);
    if (rival && this.enemies(v.faction, rival.faction) && this.random() < 0.6) {
      this.clash(v, rival);
      return;
    }
    v.rival = rival?.id;
    const story = this.draw(v);
    if (!story) return this.turnHome(v);
    this.open(v, story);
  }

  /** The nearest expedition of another realm in sight. */
  private rivalOf(v: Voyage) {
    const at = this.position(v);
    return this.state.voyages.filter((o) => o.faction !== v.faction && countShips(o.ships) > 0)
      .map((o) => ({ o, d: Math.hypot(this.position(o)[0] - at[0], this.position(o)[1] - at[1]) }))
      .filter((x) => x.d < MEET).sort((a, b) => a.d - b.d || a.o.id - b.o.id)[0]?.o;
  }

  /** Out at sea nobody watches: realms at war fight, and those that hate each other do too. */
  private enemies(a: Id, b: Id) {
    const d = this.engine.diplomacy;
    return d.hostile(a, b) || (!d.pactsBetween(a, b).length && d.opinion(a, b) <= -30);
  }

  context(v: Voyage): StoryContext {
    const tags = [...(this.expedition(v.def)?.tags ?? ["open"]), ...v.tags, ...(this.engine.state.naval?.marks[v.faction] ?? []), `port:${v.port}`];
    if (v.rival !== undefined && this.voyage(v.rival)) tags.push("rival");
    if (countShips(v.ships, "warship")) tags.push("armed");
    if (this.cargo(v)) tags.push("laden");
    return { tags, told: v.told, numbers: { warships: countShips(v.ships, "warship"), transports: countShips(v.ships, "transport"), ships: countShips(v.ships), distance: polylineLength(v.path) / 1000, stories: v.told.length, damage: v.damage } };
  }

  /** Stories a chain may still go through from this one on. */
  private depth(id: Id, seen: Id[] = []): number {
    const known = this.depths.get(id);
    if (known) return known;
    if (seen.includes(id)) return 0;
    const story = this.book.byId.get(id);
    const next = (story?.choices ?? []).flatMap((c) => [c.success, c.failure ?? []].flat()).flatMap((o) => (o.next ? [o.next] : []));
    const depth = 1 + Math.max(0, ...next.map((n) => this.depth(n, [...seen, id])));
    this.depths.set(id, depth);
    return depth;
  }

  private draw(v: Voyage): StoryDef<SeaEffect> | undefined {
    const ctx = this.context(v);
    const left = MAX_STORIES - v.told.length;
    const tooLong = this.book.stories.filter((s) => !s.chained && this.depth(s.id) > left).map((s) => s.id);
    const memory = (this.state.memory[v.faction] ??= {});
    const all = { ...ctx, told: [...ctx.told, ...tooLong] };
    // Mostly what the expedition was sent for, sometimes what the sea brings to anyone.
    if (this.random() < 0.7) {
      const themed = this.book.draw({ ...all, tags: all.tags.filter((t) => t !== "open") , told: [...all.told, ...this.untagged()] }, memory, this.random);
      if (themed) return themed;
    }
    return this.book.draw(all, memory, this.random);
  }

  private plain?: Id[];
  /** Stories without any theme (they fit every expedition). */
  private untagged() {
    return (this.plain ??= this.book.stories.filter((s) => !s.tags?.length).map((s) => s.id));
  }

  private open(v: Voyage, story: StoryDef<SeaEffect>) {
    v.phase = "decision";
    v.story = story.id;
    v.told.push(story.id);
    if (v.faction !== this.engine.state.player) this.answer(v);
    else this.engine.log(v.faction, `Wyprawa „${this.expedition(v.def)?.name ?? ""}” czeka na decyzję: ${story.title}.`);
  }

  chance(v: Voyage, choice: StoryChoice<SeaEffect>) {
    return choice.check ? plainChance(choice.check, this.context(v).numbers) : 1;
  }

  /** A computer realm answers at once: the likeliest choice, or home when all are too risky. */
  private answer(v: Voyage) {
    const story = v.story ? this.book.byId.get(v.story) : undefined;
    const pick = story && this.book.pick(story, this.context(v), (c) => this.chance(v, c), AI_LEAST_CHANCE);
    this.choose(v, pick ?? null);
  }

  private choose(v: Voyage, index: number | null): CommandResult {
    const story = v.story ? this.book.byId.get(v.story) : undefined;
    if (index === null || !story) {
      if (story) this.page(v, story.title, "Dowódca wyprawy każe zawrócić. Nikt nie protestuje zbyt głośno.", []);
      this.turnHome(v);
      return { ok: true };
    }
    const ctx = this.context(v);
    const choice = this.book.choices(story, ctx).find((c) => c.index === index)?.choice;
    if (!choice) return { ok: false, reason: "Tego wyboru nie ma." };
    const { outcome } = this.book.resolve(choice, this.chance(v, choice), this.random, ctx.numbers);
    v.story = undefined;
    this.follow(v, story, outcome);
    return { ok: true };
  }

  private follow(v: Voyage, story: StoryDef<SeaEffect>, outcome: StoryOutcome<SeaEffect>) {
    v.tags.push(...(outcome.flags ?? []).filter((t) => !v.tags.includes(t)));
    const lines: string[] = [];
    let record: SeaBattleRecord | undefined, beaten = false, delay = 0;
    const effects = outcome.effects ?? [];
    for (const fx of [...effects.filter((x) => x.kind === "battle"), ...effects.filter((x) => x.kind !== "battle")]) {
      if (beaten) break;
      if (fx.kind === "battle") {
        const foe = this.foe(fx.foe);
        const fought = this.fight(v, { name: foe.name, color: foe.color, skill: foe.skill, look: foe.look, sails: foe.sails, ships: this.foeShips(foe, fx.warship, fx.transport) }, lines);
        record = fought.record;
        beaten = !fought.won;
        if (fought.won && fx.prize) lines.push(...this.load(v, fx.prize));
      } else if (fx.kind === "delay") delay += fx.days;
      else lines.push(...this.effect(v, fx));
    }
    const alive = countShips(v.ships) > 0;
    this.page(v, story.title, outcome.text, lines);
    if (!alive) lines.push("Żaden statek nie ocalał.");
    this.report(v, { title: story.title, text: outcome.text, lines, seaBattle: record?.id });
    if (!alive) return this.lose(v);
    if (beaten || outcome.end) return this.turnHome(v);
    v.next = outcome.next;
    this.wait(v, (outcome.next ? 2 + Math.floor(this.random() * 4) : 5 + Math.floor(this.random() * 8)) + delay);
  }

  private page(v: Voyage, title: string, text: string, lines: string[]) {
    v.diary.push({ date: { ...this.engine.state.date }, title, text, lines: [...lines] });
  }

  private report(v: Voyage, n: { title: string; text: string; lines: string[]; seaBattle?: number; button?: string }) {
    this.engine.wilds.notify(this.engine.state.factions[v.faction], n);
  }

  /** Farther seas are richer, and a larger expedition gathers more. */
  private richness(v: Voyage) {
    return (1.65 + polylineLength(v.path) / 1000 * 0.2) * Math.min(1.7, 0.85 + 0.15 * countShips(v.ships));
  }

  private load(v: Voyage, bag: ResourceBag): string[] {
    const mul = this.richness(v);
    const got: Record<Id, number> = {};
    let room = Math.max(0, this.capacity(v.ships) - this.cargo(v)), full = false;
    for (const [k, n] of Object.entries(bag)) {
      const want = Math.round((n ?? 0) * mul), take = Math.min(want, Math.floor(room));
      if (take < want) full = true;
      if (take <= 0) continue;
      got[k] = take;
      room -= take;
    }
    addBag(v.hold, got);
    return [...this.engine.wilds.bagText(got).map((t) => `${t} do ładowni`), ...(full ? ["Ładownie są pełne: reszta zostaje na miejscu."] : [])];
  }

  private effect(v: Voyage, fx: Exclude<SeaEffect, { kind: "battle" } | { kind: "delay" }>): string[] {
    const e = this.engine, f = e.state.factions[v.faction];
    switch (fx.kind) {
      case "loot":
        return this.load(v, fx.bag);
      case "gain":
        return e.wilds.applyEffects(f, [{ kind: "resources", bag: fx.bag }], v.port);
      case "modifier":
        return e.wilds.applyEffects(f, [fx], v.port);
      case "item": {
        const item = itemDef(e.content, fx.id);
        if (!item || v.items.includes(fx.id) && item.unique || !itemFree(e.content, e.state, fx.id)) return this.load(v, { gold: 40 });
        v.items.push(fx.id);
        return [`Relikt na pokładzie: ${item.name}`];
      }
      case "damage": {
        if (fx.amount < 0) {
          const repaired = Math.min(v.damage, -fx.amount);
          v.damage -= repaired;
          return repaired ? [`+${repaired} do stanu kadłubów`] : [];
        }
        v.damage += fx.amount;
        const lines = [`-${fx.amount} do stanu kadłubów`];
        while (v.damage >= HULL && countShips(v.ships) > 0) {
          v.damage -= HULL;
          lines.push(...this.sink(v, 1));
        }
        return lines;
      }
      case "ships": {
        const lines: string[] = [];
        for (const role of ROLES) {
          const n = fx[role] ?? 0;
          if (n < 0) lines.push(...this.sink(v, -n, role));
          // Ships that join are of the plain sort their role is known by.
          const joined = this.shipsOf(v.faction).find((x) => shipClass(x.id).role === role)?.id ?? role;
          if (n > 0) add(v.ships, { [joined]: n }), lines.push(`+${n} ${this.shipName(joined, n)}`);
        }
        return lines;
      }
      case "survey": {
        const near = Object.values(e.world.settlements).filter((s) => !f.surveyed.includes(s.id) && !e.isImpassable(s.id) && !s.id.startsWith("s_auto_"))
          .map((s) => ({ s, d: Math.hypot(s.pos[0] - v.target[0], s.pos[1] - v.target[1]) })).sort((a, b) => a.d - b.d || a.s.id.localeCompare(b.s.id)).slice(0, fx.count);
        e.learnPlaces(f, near.map(({ s }) => s.id));
        f.surveyed.sort();
        return near.map(({ s }) => `Opisano wybrzeże: ${s.name}`);
      }
      case "mark": {
        const marks = (this.state.marks[v.faction] ??= []);
        if (!marks.includes(fx.id)) marks.push(fx.id);
        return [];
      }
    }
  }

  /** "2 okrętów wojennych", "karawela". */
  private shipName(k: ShipKind, n: number) {
    return (n === 1 ? this.ship(k)?.name.toLowerCase() : this.ship(k)?.many) ?? "statek";
  }

  /** Ships go down; which one is drawn, and the stout ones rarely. */
  private sink(v: Voyage, count: number, only?: ShipRole): string[] {
    const lines: string[] = [];
    for (let i = 0; i < count && countShips(v.ships) > 0; i++) {
      const all = Object.keys(v.ships).sort(), fit = only ? all.filter((k) => shipClass(k).role === only) : all, from = fit.length ? fit : all;
      const weight = (k: ShipKind) => v.ships[k] * 100 / (shipClass(k).hull * (1 + shipClass(k).armor));
      let roll = this.random() * from.reduce((a, k) => a + weight(k), 0);
      const kind = from.find((k) => (roll -= weight(k)) < 0) ?? from[from.length - 1];
      add(v.ships, { [kind]: 1 }, -1);
      lines.push(`-1 ${this.shipName(kind, 1)}`);
    }
    this.trim(v);
    return lines;
  }

  /** What `strength` ordinary warships of a foe look like this time: small packs, or one large ship. */
  private foeShips(foe: SeaFoeDef, strength: number, transport = 0): Ships {
    const ships: Ships = transport ? { transport } : {};
    if (foe.look === "beast") return { ...ships, warship: strength };
    for (let left = strength; left > 0;) {
      const roll = this.random();
      const kind = left >= 2 && roll < 0.22 ? "liner" : left >= 2 && roll < 0.42 ? "fireship" : roll < 0.66 ? "cutter" : "warship";
      if (kind === "cutter") add(ships, { cutter: this.random() < 0.6 ? 2 : 1 });
      else add(ships, { [kind]: 1 });
      left -= kind === "liner" ? 2 : 1;
    }
    return ships;
  }

  /** Cargo beyond what the remaining ships carry is gone. */
  private trim(v: Voyage) {
    const cargo = this.cargo(v), room = this.capacity(v.ships);
    if (cargo > room) for (const k of Object.keys(v.hold)) v.hold[k] = Math.floor(v.hold[k] * room / cargo);
  }

  // ------------------------------------------------------------- battles

  private sideOf(v: Voyage): SeaSideSetup {
    const def = this.engine.diplomacy.factionDef(v.faction);
    return { name: def?.name ?? v.faction, color: def?.color ?? "#888", ships: { ...v.ships }, skill: 1 };
  }

  private fight(v: Voyage, foe: SeaSideSetup, lines: string[]): { won: boolean; record?: SeaBattleRecord; result: SeaResult } {
    const e = this.engine;
    const setup: SeaBattleSetup = { seed: 1 + Math.floor(this.random() * 2147483000), sides: [this.sideOf(v), foe] };
    const result = runSeaBattle(setup), won = result.winner === 0;
    const before = v.ships;
    v.ships = { ...result.left[0] };
    this.trim(v);
    lines.push(won ? `Zwycięstwo na morzu: ${foe.name}` : `Klęska na morzu: ${foe.name}`);
    for (const k of Object.keys(before)) {
      const lost = before[k] - ((result.left[0][k] ?? 0) - (won ? result.prizes[k] ?? 0 : 0));
      if (lost > 0) lines.push(`-${lost} ${this.shipName(k, lost)}`);
    }
    if (won) for (const [k, n] of Object.entries(result.prizes)) lines.push(`+${n} zdobyte: ${this.shipName(k, n)}`);
    if (won) e.races.warpath.deed(v.faction, "seaBattle");
    let record: SeaBattleRecord | undefined;
    if (v.faction === e.state.player) {
      record = { id: e.state.nextId++, date: { ...e.state.date }, place: this.expedition(v.def)?.name ?? "Otwarte morze", setup, result };
      this.state.battles.push(record);
      if (this.state.battles.length > BATTLES) this.state.battles.splice(0, this.state.battles.length - BATTLES);
    }
    return { won, record, result };
  }

  /** Two realms' expeditions meet and fight. The player's side always comes first, so the view shows it on the left. */
  private clash(a: Voyage, b: Voyage) {
    const e = this.engine;
    const [v, o] = b.faction === e.state.player ? [b, a] : [a, b];
    const lines: string[] = [];
    const { won, record, result } = this.fight(v, this.sideOf(o), lines);
    o.ships = { ...result.left[1] };
    this.trim(o);
    const [winner, loser] = won ? [v, o] : [o, v];
    // The beaten throw their cargo overboard to get away; the victors fish it out.
    const spoils = Object.fromEntries(Object.entries(loser.hold).map(([k, n]) => [k, Math.floor(n * 0.7)]));
    for (const k of Object.keys(spoils)) loser.hold[k] -= spoils[k];
    let room = Math.max(0, this.capacity(winner.ships) - this.cargo(winner));
    const taken: Record<Id, number> = {};
    for (const [k, n] of Object.entries(spoils)) {
      const take = Math.min(n, Math.floor(room));
      if (take > 0) (taken[k] = take), (room -= take);
    }
    addBag(winner.hold, taken);
    if (won) lines.push(...e.wilds.bagText(taken).map((t) => `${t} do ładowni`));
    const war = e.diplomacy.warBetween(v.faction, o.faction);
    if (war) (war.battleScore += war.attackers.includes(winner.faction) ? 3 : -3), war.battles++;
    e.log(winner.faction, `Zwycięstwo na morzu nad wyprawą: ${e.diplomacy.name(loser.faction)}.`);
    e.log(loser.faction, `Klęska na morzu: ${e.diplomacy.name(winner.faction)} rozbija naszą wyprawę.`);
    const title = `Bitwa morska: ${e.diplomacy.name(o.faction)}`;
    const text = won
      ? "Obce żagle okazały się wrogie. Po godzinie dymu i krzyku horyzont należy do Was."
      : "Obce żagle okazały się wrogie, a ich działa celniejsze. Kto mógł, uciekł w noc.";
    this.page(v, title, text, lines);
    this.report(v, { title, text, lines, seaBattle: record?.id });
    for (const x of [winner, loser]) {
      x.told.push("clash");
      if (!countShips(x.ships)) this.lose(x);
      else if (x === loser || x.phase === "back") { if (x.phase !== "back") this.turnHome(x); }
      else if (x.phase === "stay") this.wait(x, 5 + Math.floor(this.random() * 6));
    }
  }

  /** On the way home with a full hold: pirates know what a low-lying ship means. */
  private chase(v: Voyage) {
    v.chased = true;
    const cargo = this.cargo(v) + v.items.length * 60, danger = this.expedition(v.def)?.danger ?? 0.1;
    if (cargo < 40 || this.random() >= danger) return;
    const foe = this.foe(this.random() < 0.3 ? "corsairs" : "pirates");
    const lines: string[] = [];
    const ships = this.foeShips(foe, 1 + Math.min(4, Math.floor(this.random() * (1 + cargo / 140))));
    const { won, record } = this.fight(v, { name: foe.name, color: foe.color, skill: foe.skill, look: foe.look, sails: foe.sails, ships }, lines);
    if (!won) {
      for (const k of Object.keys(v.hold)) v.hold[k] = Math.floor(v.hold[k] * 0.4);
      if (countShips(v.ships)) lines.push("Większość ładunku przepadła.");
      if (v.items.length && this.random() < 0.5) lines.push(`Piraci zabrali: ${itemDef(this.engine.content, v.items.pop()!)?.name}`);
    }
    const title = "Czarne żagle na kursie powrotnym";
    const text = won ? "Piraci czekali w cieniu wyspy na statki, które wracają z pełnymi ładowniami. Tym razem trafili na złe statki." : "Piraci czekali w cieniu wyspy na statki, które wracają z pełnymi ładowniami. Doczekali się.";
    this.page(v, title, text, lines);
    this.report(v, { title, text, lines, seaBattle: record?.id });
    if (!countShips(v.ships)) this.lose(v);
  }

  // ------------------------------------------------------------- the way home

  private turnHome(v: Voyage) {
    if (v.phase === "back") return;
    const full = this.daysOut(polylineLength(v.path), v.ships);
    const left = v.phase === "out" ? Math.max(1, Math.round(full * (1 - v.daysLeft / v.daysTotal))) : full;
    v.phase = "back";
    v.story = v.next = undefined;
    v.daysTotal = full;
    v.daysLeft = Math.min(full, left);
  }

  /** Nobody comes back. */
  private lose(v: Voyage) {
    const e = this.engine, def = this.expedition(v.def);
    this.state.voyages = this.state.voyages.filter((x) => x !== v);
    e.log(v.faction, `Wyprawa „${def?.name ?? ""}” przepadła bez śladu.`, e.cityById.get(v.port)?.region);
    this.report(v, { title: "Zaginieni na morzu", text: `W porcie ${this.name(v.port)} czekano jeszcze dwa tygodnie. Potem ktoś zgasił światło na końcu mola.`, lines: [`Wyprawa „${def?.name ?? ""}” nie wróci.`], button: "Zapamiętamy ich" });
  }

  private arrive(v: Voyage) {
    const e = this.engine, f = e.state.factions[v.faction], def = this.expedition(v.def);
    if (e.ownerOf(v.port) !== v.faction) {
      const haven = this.haven(v.faction, v.path[0]);
      if (!haven) return this.lose(v);
      // The home port fell while they were away: on to the nearest one.
      const path = seaOf(e.world).path(this.dock(haven)!, v.path[0]) ?? [this.dock(haven)!, v.path[0]];
      v.port = haven;
      v.path = path;
      v.daysLeft = v.daysTotal = this.daysOut(polylineLength(path), v.ships);
      return;
    }
    this.state.voyages = this.state.voyages.filter((x) => x !== v);
    const port = this.touch(v.port);
    add(port.ships, v.ships);
    addBag(f.resources, v.hold);
    const lines = e.wilds.bagText(v.hold);
    for (const id of v.items) {
      const item = grantItem(e.content, e.state, v.faction, id, `Wyprawa: ${def?.name ?? "morze"}`);
      lines.push(item ? `Nowy relikt w skarbcu: ${item.name}` : "Relikt okazał się falsyfikatem.");
    }
    const lost = countShips(v.sent) - countShips(v.ships);
    if (lost > 0) lines.push(`Nie wróciło statków: ${lost}`);
    const empty = !v.told.length;
    e.log(v.faction, `Wyprawa „${def?.name ?? ""}” wraca do portu ${this.name(v.port)}${empty ? " z niczym" : ""}.`, e.cityById.get(v.port)?.region);
    this.report(v, {
      title: empty ? "Puste morze" : `Powrót wyprawy: ${def?.name ?? ""}`,
      text: empty
        ? "Tygodnie wody, wiatru i sucharów. Żadnego lądu, żadnego wraku, żadnego obcego żagla. Załoga schodzi na ląd bez słowa i idzie prosto do karczmy."
        : v.told.length >= 3 ? "Kiedy statki wchodzą do portu, całe nabrzeże już zna połowę opowieści. Druga połowa jest lepsza." : "Dzwon portowy bije na powitanie. Tragarze pytają o ładunek, żony o załogę.",
      lines: lines.length ? lines : ["Ładownie są puste."],
      button: "Dobra robota",
    });
  }

  // ------------------------------------------------------------- computer realms

  /** Once a month: a yard in the best port, a few ships, and now and then an expedition. */
  aiTurn(faction: Id) {
    if (!this.def?.ships || !this.def.expeditions) return;
    const e = this.engine, f = e.state.factions[faction];
    const ports = this.portsOf(faction).sort((a, b) => this.port(b).yard - this.port(a).yard || this.moorage(faction, b)!.size - this.moorage(faction, a)!.size || a.localeCompare(b));
    if (!ports.length) return;
    // The land comes first: ships are paid from what is left.
    const price = (cost: ResourceBag): ResourceBag => ({ gold: Math.round(Object.values(cost).reduce((a, n) => a! + n!, 0)! * AI_COST) });
    const pay = (cost: ResourceBag) => {
      const bag = price(cost);
      if ((f.resources.gold ?? 0) < bag.gold! + 20) return false;
      addBag(f.resources, bag, -1);
      return true;
    };
    const home = ports[0], port = this.port(home);
    if (!port.yard) {
      const yard = this.yardDef(1);
      if (yard && !port.orders.length && pay(yard.cost)) this.touch(home).orders.push({ what: "yard", daysLeft: yard.days, daysTotal: yard.days });
      return;
    }
    const away = this.voyagesOf(faction);
    if (!away.length) for (const offer of port.offers) {
      const have = port.ships, def = this.expedition(offer.def);
      // Never everything: about three carriers and four fighting ships.
      const ships: Ships = {};
      for (const [role, most] of [["transport", 3], ["warship", 4]] as const) {
        let left: number = most;
        for (const k of Object.keys(have).sort()) if (shipClass(k).role === role && left > 0 && have[k]) (ships[k] = Math.min(have[k], left)), (left -= ships[k]);
      }
      if (!def || !countShips(ships, "warship") || ROLES.some((r) => countShips(ships, r) < def.min[r]) || this.random() < 0.3) continue;
      if (!pay(this.expeditionCost(def, ships))) break;
      this.depart(faction, home, offer.id, ships, true);
      return;
    }
    const fleet: Ships = { ...port.ships };
    for (const o of port.orders) if (o.what !== "yard") add(fleet, { [o.what]: 1 });
    for (const v of away) add(fleet, v.ships);
    const carriers = countShips(fleet, "transport"), fighters = countShips(fleet, "warship");
    const role: ShipRole | undefined = carriers < 1 ? "transport" : fighters < 2 ? "warship" : carriers < 2 ? "transport" : fighters < 4 ? "warship" : undefined;
    if (port.orders.length) return;
    if (!role) {
      // A full fleet: now and then the yard grows, so later ships can be larger.
      const yard = this.yardDef(port.yard + 1);
      if (yard && pay(yard.cost)) this.touch(home).orders.push({ what: "yard", daysLeft: yard.days, daysTotal: yard.days });
      return;
    }
    const known = this.shipsOf(faction).filter((x) => x.yard <= port.yard && shipClass(x.id).role === role);
    const kind = known[Math.floor(this.random() * known.length)]?.id;
    if (!kind || !pay(this.shipCost(faction, kind))) return;
    const days = this.shipDays(home, kind);
    this.touch(home).orders.push({ what: kind, daysLeft: days, daysTotal: days });
  }
}
