import type { RaceBonus, WorkshopDef } from "../data/races";
import type { Id } from "../data/types";
import { nextRandom, type CommandResult, type Engine } from "./engine";
import { addBag, canAfford, type FactionState, type WorkshopState } from "./state";

export type WorkshopCommand =
  | { type: "invent"; faction: Id; invention: Id }
  | { type: "reclaim"; faction: Id };

/**
 * The gnomes build inventions (docs/systems/TROLLS_AND_GNOMES.md): one at a time, months of work and a
 * chance that it blows up. What works stays for good. Their lost city can be taken back.
 */
export class WorkshopSystem {
  constructor(private readonly engine: Engine) {}

  def(faction: Id): WorkshopDef | undefined { return this.engine.races.of(faction)?.workshop; }

  state(faction: Id): WorkshopState | undefined {
    const f = this.engine.state.factions[faction];
    return !this.def(faction) || !f ? undefined : f.workshop ?? { done: [] };
  }

  private open(f: FactionState): WorkshopState { return f.workshop ??= { done: [] }; }

  sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const def = this.def(faction), done = this.state(faction)?.done ?? [];
    return def ? def.inventions.filter((i) => done.includes(i.id)) : [];
  }

  chance(faction: Id, invention: Id): number {
    const item = this.def(faction)?.inventions.find((i) => i.id === invention);
    if (!item) return 0;
    // Every failure teaches something.
    return Math.min(.95, item.chance + .15 * (this.state(faction)?.failed?.[invention] ?? 0));
  }

  canInvent(faction: Id, invention: Id): CommandResult {
    const item = this.def(faction)?.inventions.find((i) => i.id === invention), s = this.state(faction);
    if (!item || !s) return { ok: false, reason: "Nie znamy takiego wynalazku." };
    if (s.done.includes(invention)) return { ok: false, reason: "Już działa." };
    if (s.active) return { ok: false, reason: "Warsztat jest zajęty." };
    const missing = item.requires && !s.done.includes(item.requires) ? this.def(faction)!.inventions.find((i) => i.id === item.requires) : undefined;
    if (missing) return { ok: false, reason: `Najpierw: ${missing.name}.` };
    return canAfford(this.engine.state.factions[faction].resources, item.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  /** Our soldiers standing at the lost city. */
  private force(faction: Id, city: Id) {
    return this.engine.armiesAt(faction, city).reduce((a, u) => a + this.engine.armyPower(u), 0);
  }

  canReclaim(faction: Id): CommandResult {
    const e = this.engine, lost = this.def(faction)?.reclaim;
    if (!lost) return { ok: false, reason: "Nie mamy utraconego miasta." };
    if (e.ownerOf(lost.city) === faction) return { ok: false, reason: "Miasto znów jest nasze." };
    if (e.ownerOf(lost.city)) return { ok: false, reason: "Miasto trzyma inne państwo." };
    if (e.wilds.monstersAt(lost.city).length) return { ok: false, reason: "W ruinach wciąż grasują potwory." };
    if (this.force(faction, lost.city) < lost.power) return { ok: false, reason: `W mieście musi stać armia o mocy ${lost.power}.` };
    return canAfford(e.state.factions[faction].resources, lost.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  apply(cmd: WorkshopCommand): CommandResult {
    const e = this.engine, f = e.state.factions[cmd.faction], def = this.def(cmd.faction);
    if (!f || !def) return { ok: false, reason: "Twój lud nie ma warsztatu wynalazców." };
    const check = cmd.type === "invent" ? this.canInvent(f.id, cmd.invention) : this.canReclaim(f.id);
    if (!check.ok) return check;
    if (cmd.type === "invent") {
      const item = def.inventions.find((i) => i.id === cmd.invention)!;
      addBag(f.resources, item.cost, -1);
      this.open(f).active = { id: item.id, left: item.months };
    } else {
      const lost = def.reclaim!, city = lost.city;
      addBag(f.resources, lost.cost, -1);
      const buildings = [...new Set([
        ...e.deposits(city).map((d) => e.buildingFor(d.resource, f.id)?.id).filter((x): x is Id => !!x),
        ...e.races.buildings(f.id).filter((b) => b.trains).map((b) => b.id),
        e.races.building(f.id, "barracks"),
      ])];
      e.state.cities[city] = { owner: f.id, level: lost.level, pop: lost.pop, buildings };
      if (!f.surveyed.includes(city)) f.surveyed.push(city);
      f.capital = e.regionOf(city);
      e.log(f.id, `${e.cityById.get(city)!.name} znów jest nasze. To nasza stolica.`);
    }
    f.income = e.monthlyBalance(f.id).total;
    return { ok: true };
  }

  monthly(f: FactionState) {
    const e = this.engine, def = this.def(f.id);
    if (!def || !e.owned(f.id).length) return;
    const s = this.open(f);
    if (s.active && --s.active.left <= 0) {
      const item = def.inventions.find((i) => i.id === s.active!.id)!;
      const works = nextRandom(e.state) < this.chance(f.id, item.id);
      delete s.active;
      if (works) s.done.push(item.id);
      else (s.failed ??= {})[item.id] = (s.failed?.[item.id] ?? 0) + 1;
      if (f.id === e.state.player) e.diplomacy.notify(f.id, works ? `${item.name}: działa!` : `${item.name}: wybuch`,
        works ? "Nikt nie jest bardziej zdziwiony niż sam wynalazca. Premia zostaje na stałe." : "Warsztat trzeba wietrzyć. Następna próba ma większą szansę.", []);
    }
    e.races.stirRealm(f, def.events, s, s.done.length);
  }

  /** The computer keeps its workshop busy. */
  aiTurn(faction: Id) {
    const def = this.def(faction);
    if (!def) return;
    const next = def.inventions.find((i) => this.canInvent(faction, i.id).ok);
    if (next) this.apply({ type: "invent", faction, invention: next.id });
    if (this.canReclaim(faction).ok) this.apply({ type: "reclaim", faction });
  }
}
