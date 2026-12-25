import type { Id } from "../data/types";
import type { Engine } from "./engine";
import type { Unit } from "./state";

/** Share of its soldiers an army loses on entering each subregion of a realm it is at war with. */
const HOSTILE_LAND_LOSS = 0.03;
/** Trust lost with every border crossed without leave. */
const TRUST_LOST = 8;
/** What the same trespass costs in opinion when the border was closed as well, and in good name everywhere. */
const CLOSED_OPINION = -30;
const CLOSED_REPUTATION = -3;
/** An owner's army goes out to meet an intruder only when it is about as strong. */
const MEETS_INTRUDER = 0.9;

export interface Crossing {
  /** Realms whose land lies on the way without their leave, and in how many subregions. */
  trespass: { owner: Id; regions: number; closed: boolean }[];
  /** Subregions of realms we are at war with. */
  hostile: number;
}

/**
 * Borders between realms (docs/systems/DIPLOMACY.md): armies may cross any of them, but every
 * subregion entered without leave costs a lot of goodwill, and in war it is hostile ground.
 * A realm may close its borders: then nobody but armies gets in.
 */
export class BorderSystem {
  constructor(private readonly engine: Engine) {}

  private get d() {
    return this.engine.diplomacy;
  }

  /** Has the owner shut its border to this realm? A treaty that opens it stands above the ban. */
  closedTo(owner: Id, faction: Id): boolean {
    return owner !== faction && !!this.d.peek(owner, faction)?.closed && !this.d.hasAccess(faction, owner);
  }

  /** The roads a party of this kind may not take: into closed land. Whoever is already inside may walk out. */
  private shut(faction: Id, kind: Unit["kind"]): ((from: Id, to: Id) => boolean) | undefined {
    if (kind === "army" || kind === "raiders") return undefined;
    const relations = this.engine.state.diplomacy?.relations;
    const closed = new Set<Id>();
    for (const f of this.engine.state.factionOrder) if (relations?.[`${f}>${faction}`]?.closed && this.closedTo(f, faction)) closed.add(f);
    if (!closed.size) return undefined;
    return (from, to) => {
      const owner = this.engine.ownerOf(to);
      return !!owner && closed.has(owner) && this.engine.ownerOf(from) !== owner;
    };
  }

  blocked(u: Pick<Unit, "faction" | "kind">, from: Id, to: Id): boolean {
    return !!this.shut(u.faction, u.kind)?.(from, to);
  }

  /** The way a party would take, by road and through portals: past closed borders, unless it is an army. */
  path(u: Pick<Unit, "faction" | "kind">, from: Id, to: Id) {
    return this.engine.graph.path(from, to, this.shut(u.faction, u.kind), this.engine.portals.jumps(u));
  }

  private foreign(faction: Id, city: Id): Id | undefined {
    const owner = this.engine.ownerOf(city);
    return owner && owner !== faction && !this.d.nomadic(owner) ? owner : undefined;
  }

  /** What an army's way through these cities would cost. */
  crossing(faction: Id, cities: readonly Id[], already: readonly string[] = []): Crossing {
    const met = new Map<Id, Set<Id>>();
    const hostile = new Set<Id>();
    for (const c of cities) {
      const owner = this.foreign(faction, c), region = this.engine.regionOf(c);
      if (!owner || already.includes(`${owner}:${region}`)) continue;
      if (this.d.atWar(faction, owner)) hostile.add(region);
      else if (!this.d.hasAccess(faction, owner)) (met.get(owner) ?? met.set(owner, new Set()).get(owner)!).add(region);
    }
    return { trespass: [...met].map(([owner, regions]) => ({ owner, regions: regions.size, closed: this.closedTo(owner, faction) })), hostile: hostile.size };
  }

  /** The same in words, for the order menu. */
  warning(faction: Id, cities: readonly Id[], already?: readonly string[]): string | undefined {
    const { trespass, hostile } = this.crossing(faction, cities, already);
    const each = this.d.def.modifiers.borderViolation?.value ?? 0;
    const parts = trespass.map((t) => `Naruszymy granice: ${this.d.name(t.owner)} (podregiony: ${t.regions}, opinia ${(t.closed ? CLOSED_OPINION : each) * Math.min(t.regions, this.d.def.modifiers.borderViolation?.stack ?? 1)}${t.closed ? ", granica zamknięta" : ""}).`);
    if (hostile) parts.push(`Wrogie ziemie: ${hostile} podreg., w każdym tracimy ${Math.round(HOSTILE_LAND_LOSS * 100)}% ludzi.`);
    return parts.length ? parts.join(" ") : undefined;
  }

  /** Is this ground hostile to the unit: land of a realm it is at war with? */
  hostileGround(u: Unit): boolean {
    const owner = u.kind === "army" ? this.foreign(u.faction, u.leg?.to ?? u.at) : undefined;
    return !!owner && this.d.atWar(u.faction, owner);
  }

  /** An army has come to a city: a border may have been crossed. */
  arrive(u: Unit) {
    if (u.kind !== "army") return;
    const owner = this.foreign(u.faction, u.at), war = !!owner && this.d.atWar(u.faction, owner);
    if (!owner || (!war && this.d.hasAccess(u.faction, owner))) {
      delete u.trespass;
      return;
    }
    const region = this.engine.regionOf(u.at), key = `${owner}:${region}`;
    if (u.trespass?.includes(key)) return;
    const first = !u.trespass?.length;
    (u.trespass ??= []).push(key);
    if (war) this.enterHostile(u, owner, region);
    else this.violate(u, owner, region, first);
  }

  private regionName(region: Id) {
    return this.engine.world.regions.find((r) => r.id === region)?.name ?? region;
  }

  private violate(u: Unit, owner: Id, region: Id, first: boolean) {
    const e = this.engine, d = this.d, closed = this.closedTo(owner, u.faction), name = this.regionName(region);
    d.addMod(owner, u.faction, "borderViolation", closed ? CLOSED_OPINION : undefined);
    const rel = d.rel(owner, u.faction);
    rel.trust = Math.max(0, rel.trust - TRUST_LOST);
    d.addGrievance(owner, u.faction, "borderViolation");
    if (closed) d.changeReputation(u.faction, CLOSED_REPUTATION);
    e.log(u.faction, `${u.name} narusza granice: ${d.name(owner)} (${name}).`, region);
    e.log(owner, `Obca armia na naszej ziemi: ${d.name(u.faction)} (${name}).`, region);
    if (!first) return;
    d.notify(owner, `Naruszona granica: ${name}`, `${u.name} (${d.name(u.faction)}) weszła na nasze ziemie bez pozwolenia. Straż graniczna mogła tylko patrzeć i liczyć tarcze.`,
      ["Mamy powód do wojny: Naruszenie granic.", closed ? "Granica była zamknięta: świat to zapamięta." : "Możemy zamknąć granice w panelu Dyplomacji. Wojsk to nie zatrzyma, ale cenę wejścia podniesie."]);
  }

  private enterHostile(u: Unit, owner: Id, region: Id) {
    const e = this.engine, name = this.regionName(region);
    const lost = e.war.wound(u, HOSTILE_LAND_LOSS);
    e.log(u.faction, `${u.name} wchodzi na wrogą ziemię: ${name}. Zasadzki kosztują ${lost} żołnierzy.`, region);
    e.log(owner, `Wroga armia wkracza: ${name} (${this.d.name(u.faction)}).`, region);
    if (owner === e.state.player) {
      this.d.notify(owner, `Wróg w granicach: ${name}`, `${u.name} (${this.d.name(u.faction)}) przekracza granicę. Chłopi palą mosty, a zza każdego płotu lecą kamienie.`, [`Miejscowi zabili ${lost} żołnierzy.`, `Moc wroga: ⚔ ${e.armyPower(u)}`]);
      return;
    }
    // The lord of the land sends whoever stands in the same subregion.
    const need = e.armyPower(u) * MEETS_INTRUDER;
    const near = e.unitsOf(owner).filter((x) => x.kind === "army" && !x.inRaid && !x.leg && !x.route.length && x.at !== u.at && e.regionOf(x.at) === region);
    if (near.reduce((a, x) => a + e.armyPower(x), 0) >= need) for (const x of near) e.orderMove(x, u.at);
  }

  /** Every month: computer realms shut the border to whoever trampled it, and open it once that is forgotten. */
  monthly() {
    const e = this.engine;
    for (const owner of e.state.factionOrder) {
      if (owner === e.state.player || this.d.nomadic(owner) || this.d.hasTrait(owner, "noDiplomacy")) continue;
      for (const other of e.state.factionOrder) {
        const rel = this.d.peek(owner, other);
        if (!rel) continue;
        const wronged = !!rel.mods?.some((m) => m.id === "borderViolation");
        if (wronged && !rel.closed && this.d.canAct(owner, other, "closeBorders").ok) this.d.apply(owner, { kind: "action", target: other, action: "closeBorders" });
        else if (!wronged && rel.closed && this.d.canAct(owner, other, "openBorders").ok) this.d.apply(owner, { kind: "action", target: other, action: "openBorders" });
      }
    }
  }
}
