import type { BandDef, EnclaveDef, EnclavesDef } from "../data/enclaves";
import type { ShipKind } from "../data/naval";
import type { Id, ResourceBag } from "../data/types";
import ENCLAVES from "../../../public/data/content/enclaves.json";
import { shipClass, type ShipRole } from "../battle/shipClasses";
import type { CommandResult, Engine } from "./engine";
import { addBag, canAfford, type Unit } from "./state";

export const DEFAULT_ENCLAVES = ENCLAVES as unknown as EnclavesDef;

export const SHIP_ROLES: Record<ShipRole, string> = { transport: "Wszystkie statki transportowe", warship: "Wszystkie okręty wojenne" };

export type EnclaveAct =
  | { kind: "hire"; enclave: Id; band: Id }
  /** The next term, for a part of the hire price. */
  | { kind: "renew"; unit: number }
  /** Sends the band away before its time; nothing is paid back. */
  | { kind: "release"; unit: number };

/** A mercenary army's contract. The band stays whole: it is not split, merged, trained or re-armed. */
export interface Contract {
  enclave: Id;
  band: Id;
  wage: number;
  monthsLeft: number;
}

export interface EnclaveState {
  /** Who holds its town, as it last saw. */
  host: Id | null;
  /** Months until each band can be hired again (it counts once the band is back, or lost). */
  rest: Record<Id, number>;
}

/**
 * Enclaves (docs/systems/ENCLAVES.md): neutral factions living in one town without owning it, like the
 * enclaves of Stellaris. Whoever takes the town, they stay and stay neutral: nobody can make war on them,
 * they take no sides. They trade with everyone, and serve the realm holding their town.
 */
export class EnclaveSystem {
  constructor(private readonly engine: Engine) {}

  private state(f: Id): EnclaveState {
    return ((this.engine.state.enclaves ??= {})[f] ??= { host: null, rest: {} });
  }

  /** The town an enclave lives in; undefined for every other faction. */
  seat(f: Id): Id | undefined {
    return this.engine.scenario.factions.find((x) => x.id === f)?.enclave?.city;
  }

  is(f: Id) {
    return this.seat(f) !== undefined;
  }

  def(f: Id): EnclaveDef | undefined {
    const faction = this.engine.scenario.factions.find((x) => x.id === f);
    return faction?.enclave && faction.profile ? DEFAULT_ENCLAVES.enclaves[faction.profile] : undefined;
  }

  all(): Id[] {
    return this.engine.state.factionOrder.filter((f) => this.is(f));
  }

  /** The enclave living in a town. */
  at(city: Id): Id | undefined {
    return this.all().find((f) => this.seat(f) === city);
  }

  /** The realm holding the enclave's town. */
  host(f: Id): Id | null {
    const seat = this.seat(f);
    return seat ? this.engine.ownerOf(seat) ?? null : null;
  }

  /** Does the enclave serve this realm as its host? */
  serves(enclave: Id, f: Id): CommandResult {
    const def = this.def(enclave), town = this.engine.cityById.get(this.seat(enclave) ?? "")?.name ?? "";
    if (!def) return { ok: false, reason: "Ta frakcja nie jest enklawą." };
    if (this.host(enclave) !== f) return { ok: false, reason: `Tylko dla właściciela ${town}.` };
    const d = this.engine.diplomacy;
    if (d.peek(f, enclave)?.embargo || d.peek(enclave, f)?.embargo) return { ok: false, reason: "Obowiązuje embargo." };
    if (d.opinion(enclave, f) < def.minOpinion) return { ok: false, reason: `Wymaga opinii co najmniej ${def.minOpinion}.` };
    return { ok: true };
  }

  private hosted(f: Id) {
    return this.all().filter((x) => this.host(x) === f && this.serves(x, f).ok);
  }

  /** Price and time multipliers of a ship in this realm's yards. */
  shipTerms(f: Id, kind: ShipKind) {
    const out = { cost: 1, days: 1 };
    for (const x of this.hosted(f)) {
      const t = this.def(x)?.ships?.[shipClass(kind).role];
      if (t) { out.cost *= t.cost; out.days *= t.days; }
    }
    return out;
  }

  /** Cut off the market fee, by enclave. */
  marketCuts(f: Id) {
    return this.hosted(f).flatMap((x) => {
      const share = this.def(x)?.marketFee ?? 0;
      return share ? [{ label: `Gospodarz ${this.engine.cityById.get(this.seat(x)!)?.name}`, share }] : [];
    });
  }

  // ------------------------------------------------------------------- mercenaries

  band(enclave: Id, id: Id): BandDef | undefined {
    return this.def(enclave)?.bands.find((b) => b.id === id);
  }

  /** The army of a hired band, wherever it is. */
  hired(enclave: Id, band: Id): Unit | undefined {
    return this.engine.state.units.find((u) => u.contract?.enclave === enclave && u.contract.band === band);
  }

  rest(enclave: Id, band: Id) {
    return this.engine.state.enclaves?.[enclave]?.rest[band] ?? 0;
  }

  canHire(f: Id, enclave: Id, bandId: Id): CommandResult {
    const serves = this.serves(enclave, f);
    if (!serves.ok) return serves;
    const band = this.band(enclave, bandId), e = this.engine;
    if (!band) return { ok: false, reason: "Nie ma takiej kompanii najemnej." };
    const army = this.hired(enclave, bandId);
    if (army) return { ok: false, reason: army.faction === f ? "Już służy pod naszymi sztandarami." : `Służy teraz: ${e.diplomacy.name(army.faction)}.` };
    const rest = this.rest(enclave, bandId);
    if (rest > 0) return { ok: false, reason: `Zbiera ludzi: jeszcze ${rest} mies.` };
    if (e.diplomacy.opinion(enclave, f) < band.minOpinion) return { ok: false, reason: `Wymaga opinii co najmniej ${band.minOpinion}.` };
    if (!canAfford(e.state.factions[f].resources, band.hire)) return { ok: false, reason: "Brak złota." };
    return { ok: true };
  }

  renewCost(c: Contract): ResourceBag {
    const share = this.def(c.enclave)?.renew ?? 1;
    return Object.fromEntries(Object.entries(this.band(c.enclave, c.band)?.hire ?? {}).map(([id, n]) => [id, Math.ceil((n ?? 0) * share)]));
  }

  private own(f: Id, unit: number) {
    const u = this.engine.state.units.find((x) => x.id === unit);
    return u?.faction === f && u.contract ? u : undefined;
  }

  canRenew(f: Id, unit: number): CommandResult {
    const c = this.own(f, unit)?.contract;
    if (!c) return { ok: false, reason: "To nie są nasi najemnicy." };
    const serves = this.serves(c.enclave, f);
    if (!serves.ok) return serves;
    if (c.monthsLeft > 12) return { ok: false, reason: "Kontrakt można przedłużyć w ostatnim roku służby." };
    return canAfford(this.engine.state.factions[f].resources, this.renewCost(c)) ? { ok: true } : { ok: false, reason: "Brak złota." };
  }

  canRelease(f: Id, unit: number): CommandResult {
    const u = this.own(f, unit);
    if (!u) return { ok: false, reason: "To nie są nasi najemnicy." };
    if (this.engine.state.war?.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    return u.leg ? { ok: false, reason: "Oddział jest w drodze." } : { ok: true };
  }

  apply(f: Id, act: EnclaveAct): CommandResult {
    const e = this.engine, res = e.state.factions[f].resources;
    if (act.kind === "hire") {
      const can = this.canHire(f, act.enclave, act.band);
      if (!can.ok) return can;
      const band = this.band(act.enclave, act.band)!, at = this.seat(act.enclave)!;
      addBag(res, band.hire, -1);
      this.pay(act.enclave, band.hire);
      const levels = Object.fromEntries(band.companies.flatMap((c, slot) => (c.level > 1 ? [[slot, c.level]] : [])));
      e.state.units.push({
        id: e.state.nextId++, faction: f, kind: "army", name: band.name, companies: band.companies.map((c) => c.company), companyLevels: levels,
        at, route: [], contract: { enclave: act.enclave, band: band.id, wage: band.wage, monthsLeft: band.months },
      });
      this.state(act.enclave).rest[band.id] = this.def(act.enclave)!.rest;
      e.log(f, `${band.name} wchodzi do służby na ${band.months} mies.`, e.regionOf(at));
      return { ok: true, reason: `${band.name} czeka na rozkazy w ${e.cityById.get(at)?.name}.` };
    }
    const u = this.own(f, act.unit);
    const can = act.kind === "renew" ? this.canRenew(f, act.unit) : this.canRelease(f, act.unit);
    if (!can.ok || !u) return can;
    if (act.kind === "release") {
      this.leave(u, "zwolnieni ze służby");
      return { ok: true };
    }
    const c = u.contract!, cost = this.renewCost(c);
    addBag(res, cost, -1);
    this.pay(c.enclave, cost);
    c.monthsLeft += this.band(c.enclave, c.band)?.months ?? 0;
    return { ok: true, reason: `Kontrakt przedłużony: jeszcze ${c.monthsLeft} mies.` };
  }

  private pay(enclave: Id, bag: ResourceBag) {
    const f = this.engine.state.factions[enclave];
    if (f) addBag(f.resources, bag);
  }

  private leave(u: Unit, why: string) {
    const e = this.engine;
    e.state.units = e.state.units.filter((x) => x !== u);
    e.log(u.faction, `${u.name}: ${why}.`, e.regionOf(u.at));
  }

  // ------------------------------------------------------------------- time

  incomeLines(f: Id): { label: string; bag: ResourceBag }[] {
    const wages = this.engine.unitsOf(f).reduce((s, u) => s + (u.contract?.wage ?? 0), 0);
    return wages ? [{ label: "Żołd najemników", bag: { gold: -wages } }] : [];
  }

  /** The enclave greets whoever takes its town. */
  daily() {
    for (const f of this.all()) {
      const host = this.host(f);
      if (host === (this.engine.state.enclaves?.[f]?.host ?? null)) continue;
      this.state(f).host = host;
      if (!host) continue;
      const def = this.def(f), town = this.engine.cityById.get(this.seat(f)!)?.name, d = this.engine.diplomacy;
      const ships = Object.entries(def?.ships ?? {}).map(([kind, t]) => `${SHIP_ROLES[kind as ShipRole]} tańsze o ${Math.round((1 - t!.cost) * 100)}%`);
      if (def) d.notify(host, `${d.name(f)} zostaje w ${town}`, def.welcome, [...ships, ...(def.bands.length ? ["Kompanie najemne do wynajęcia w panelu Dyplomacja"] : [])]);
    }
  }

  monthly() {
    const e = this.engine;
    for (const f of this.all()) {
      const def = this.def(f);
      if (!def) continue;
      const stock = e.state.factions[f].resources;
      for (const [id, full] of Object.entries(def.stock)) if (id in stock) {
        const gap = full! - stock[id];
        // Whatever it earned above its usual stores goes to its other towns.
        stock[id] = Math.round(stock[id] + gap * def.restock);
      }
      const rest = e.state.enclaves?.[f]?.rest ?? {};
      for (const id of Object.keys(rest)) if (!this.hired(f, id) && --rest[id] <= 0) delete rest[id];
    }
    for (const u of [...e.state.units]) {
      if (!u.contract) continue;
      const broke = (e.state.factions[u.faction]?.resources.gold ?? 0) < 0;
      if (u.contract.monthsLeft > 0) u.contract.monthsLeft--;
      // Nobody jumps off a ship, leaves in the middle of a march or walks out of a raid.
      if (u.leg || u.inRaid) continue;
      if (broke) this.leave(u, "odchodzą, bo nie dostali żołdu");
      else if (!u.contract.monthsLeft) this.leave(u, "koniec kontraktu");
    }
  }
}
