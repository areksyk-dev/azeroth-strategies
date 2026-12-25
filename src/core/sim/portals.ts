import type { BuildingDef, Id } from "../data/types";
import type { Engine } from "./engine";
import type { Unit } from "./state";

/** A realm holding a portal reads its runes by itself after this many technologies of magic; sooner when scouts find an old portal in the wild. */
const RUNES_READ = 18;

export interface PortalStep {
  /** The passage, or the stretch of road, in nominal days (before rules.unitDaysFactor). */
  cost: number;
  portal: boolean;
}

/**
 * Old portals standing in a few places of the world, like the gateways of Stellaris
 * (docs/systems/PORTALS.md). A portal works once its place has the portal building; a realm may step
 * through when it knows the technology of that building and both ends are its own or a friend's.
 * Every working portal leads to every other. Nothing is saved: it all follows from towns and treaties.
 */
export class PortalSystem {
  /** The building that wakes a portal. */
  readonly building: BuildingDef | undefined;
  /** Places with a portal, working or not. */
  readonly sites: readonly Id[];
  private readonly siteSet: ReadonlySet<Id>;

  constructor(private readonly engine: Engine) {
    this.building = engine.content.buildings.find((b) => b.portal);
    this.sites = (engine.content.pointsOfInterest ?? []).filter((p) => p.building && p.building === this.building?.id && engine.cityById.has(p.city)).map((p) => p.city).sort();
    this.siteSet = new Set(this.sites);
  }

  isSite(city: Id) {
    return this.siteSet.has(city);
  }

  /** Does the realm know how to step through portals? */
  unlocked(faction: Id): boolean {
    const f = this.engine.state.factions[faction];
    return !!this.building && !!f && !this.engine.research.buildingGate(f, this.building.id).length;
  }

  /** Technologies that open the portals. */
  technologies() {
    return this.building ? this.engine.research.buildingTechnologies(this.building.id) : [];
  }

  /** Is the portal awake: held by someone and with its building standing? */
  working(city: Id): boolean {
    const c = this.engine.state.cities[city], id = this.building?.id;
    return !!id && this.isSite(city) && !!c?.owner && c.buildings.includes(id) && !c.suspendedBuildings?.includes(id);
  }

  /** Own land, or a friend's: a right of way counts, being at war does not. */
  private welcome(faction: Id, city: Id): boolean {
    const owner = this.engine.ownerOf(city), d = this.engine.diplomacy;
    return !!owner && (owner === faction || (!d.atWar(faction, owner) && d.hasAccess(faction, owner)));
  }

  usable(faction: Id, city: Id): boolean {
    return this.working(city) && this.unlocked(faction) && this.welcome(faction, city);
  }

  /** The sites a realm knows of: seen by its scouts, its own, and all of them once it has the technology. */
  known(faction: Id, city: Id): boolean {
    return this.isSite(city) && (this.unlocked(faction) || this.engine.isSurveyed(faction, city));
  }

  /** Why the realm cannot use this portal; undefined when it can. */
  obstacle(faction: Id, city: Id): string | undefined {
    if (!this.isSite(city)) return "Nie ma tu portalu.";
    if (!this.unlocked(faction)) return `Wymaga technologii: ${this.technologies().map((t) => t.name).join(" lub ")}.`;
    const owner = this.engine.ownerOf(city);
    if (!owner) return "Uśpiony: załóż tu posterunek.";
    if (owner === faction && this.engine.state.cities[city].suspendedBuildings?.includes(this.building!.id)) return "Uśpiony: praca strażnicy jest wstrzymana.";
    if (!this.welcome(faction, city)) return "Obca ziemia: potrzebny sojusz albo prawo przejścia.";
    if (!this.working(city)) return owner === faction ? `Uśpiony: potrzebny budynek „${this.building!.name}”.` : "Uśpiony: gospodarz jeszcze go nie obudził.";
    return undefined;
  }

  /** Days inside the portal: the slower of its two ends counts. */
  days(from: Id, to: Id): number {
    const at = (c: Id) => this.building!.portal!.days[this.engine.buildingProfile(c, this.building!.id).level - 1] ?? this.building!.portal!.days.at(-1)!;
    return Math.max(at(from), at(to));
  }

  /** Where this realm can step to from here. */
  links(faction: Id, from: Id): Id[] {
    if (!this.isSite(from) || !this.usable(faction, from)) return [];
    return this.sites.filter((to) => to !== from && this.usable(faction, to));
  }

  /** The same as extra edges for the pathfinder. Raiding bands know no magic. */
  jumps(u: Pick<Unit, "faction" | "kind">): ((from: Id) => { to: Id; cost: number }[]) | undefined {
    if (u.kind === "raiders" || !this.sites.length || !this.unlocked(u.faction)) return undefined;
    const open = this.sites.filter((c) => this.usable(u.faction, c));
    if (open.length < 2) return undefined;
    const factor = this.engine.content.rules.unitDaysFactor ?? 1;
    return (from) => open.includes(from) ? open.filter((to) => to !== from).map((to) => ({ to, cost: this.days(from, to) / factor })) : [];
  }

  /** How a party gets from one stop of its route to the next: by road or, when that is faster or the only way, by portal. */
  step(u: Pick<Unit, "faction" | "kind">, from: Id, to: Id): PortalStep | undefined {
    const road = this.engine.graph.neighbours(from).find((e) => e.to === to);
    const jump = this.isSite(from) && this.isSite(to) ? this.jumps(u)?.(from).find((j) => j.to === to) : undefined;
    if (jump && (!road || jump.cost < road.cost)) return { cost: jump.cost, portal: true };
    return road && { cost: road.cost, portal: false };
  }

  /** The portals a way leads through, as pairs of ends. */
  passages(u: Pick<Unit, "faction" | "kind">, cities: readonly Id[]): [Id, Id][] {
    const out: [Id, Id][] = [];
    for (let i = 1; i < cities.length; i++) if (this.step(u, cities[i - 1], cities[i])?.portal) out.push([cities[i - 1], cities[i]]);
    return out;
  }

  /** The way in words, when it leads through a portal. */
  describe(u: Unit, city: Id): string | undefined {
    const from = u.leg?.to ?? u.at;
    const path = from === city ? null : this.engine.borders.path(u, from, city);
    const name = (c: Id) => this.engine.cityById.get(c)?.name ?? c;
    const through = path ? this.passages(u, path.cities) : [];
    return through.length ? `Przez portal: ${through.map(([a, b]) => `${name(a)} → ${name(b)}`).join(", ")}` : undefined;
  }

  /** Every month: realms versed in magic work out the runes of a portal they hold. */
  monthly() {
    const { research, state } = this.engine;
    for (const id of state.factionOrder) {
      const f = state.factions[id];
      if (!f.research || this.unlocked(id) || !this.sites.some((c) => this.engine.ownerOf(c) === id)) continue;
      if (f.research.completed.filter((t) => research.byId.get(t)?.field === "magic").length < RUNES_READ) continue;
      for (const t of this.technologies()) {
        if (f.research.slots[t.field].discoveries.includes(t.id)) continue;
        research.discover(f, t.id);
        this.engine.log(id, `Nasi magowie odczytali runy portalu. Udostępniono badanie: ${t.name}.`);
      }
    }
  }

  /** A computer realm wakes the portals on its land as soon as it can. */
  aiTurn(faction: Id): boolean {
    if (!this.building || !this.unlocked(faction)) return false;
    return this.sites.some((city) => this.engine.ownerOf(city) === faction
      && this.engine.apply({ type: "build", faction, city, building: this.building!.id }).ok);
  }
}
