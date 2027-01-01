import { armyPower } from "../battle/profiles";
import { companyProfile } from "./companies";
import { moduleKind, moduleSlots, outpostModule, OUTPOST_MODULES, type GarrisonRole, type ModuleKind, type OutpostModuleDef } from "../data/starbase";
import type { CompanyDef, Id, ResourceBag } from "../data/types";
import type { Engine } from "./engine";
import { canAfford, addBag } from "./state";

/** Companies that stand in for a role a people does not field itself. */
const FALLBACK: Record<GarrisonRole, Id> = { ranged: "longbow_company", siege: "bolt_thrower_crew", mage: "field_mages" };

/** Outposts as starbases: their modules, defensive works and the garrison that mans them. */
export class StarbaseSystem {
  constructor(private engine: Engine) {}

  modules(city: Id): OutpostModuleDef[] {
    return (this.engine.state.cities[city]?.modules ?? []).flatMap((id) => outpostModule(id) ?? []);
  }

  /** The works of one kind waiting to be finished. */
  private queued(city: Id) {
    const owner = this.engine.state.cities[city]?.owner;
    return this.engine.state.factions[owner ?? ""]?.projects.filter((p) => p.kind === "module" && p.city === city) ?? [];
  }

  slots(city: Id, kind: ModuleKind) {
    const of = (id: Id | undefined) => { const def = outpostModule(id ?? ""); return !!def && moduleKind(def) === kind; };
    return {
      used: this.modules(city).filter((m) => moduleKind(m) === kind).length,
      queued: this.queued(city).filter((p) => of(p.module)).length,
      limit: moduleSlots(this.engine.state.cities[city]?.level ?? 0, kind),
    };
  }

  canBuild(faction: Id, city: Id, id: Id): { ok: boolean; reason?: string } {
    const cs = this.engine.state.cities[city];
    const def = outpostModule(id);
    if (!cs || !def) return { ok: false, reason: "Nieznana rozbudowa." };
    if (cs.owner !== faction) return { ok: false, reason: "Najpierw załóż posterunek w tym mieście." };
    if (cs.level < def.minLevel) return { ok: false, reason: `Wymaga posterunku na poziomie ${def.minLevel}.` };
    const { used, queued, limit } = this.slots(city, moduleKind(def));
    if (used + queued >= limit) return { ok: false, reason: "Brak wolnych miejsc. Rozbuduj posterunek." };
    if (def.unique && (cs.modules?.includes(id) || this.queued(city).some((p) => p.module === id))) return { ok: false, reason: "Już tu stoi." };
    if (!canAfford(this.engine.state.factions[faction].resources, def.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  /** The company that mans a defensive work: the realm's own, its level growing with the outpost. */
  private crew(faction: Id, role: GarrisonRole): CompanyDef | undefined {
    const own = this.engine.recruitableCompanies(faction)
      .filter((c) => role === "mage" ? c.id === FALLBACK.mage || c.role === "support" : c.role === role)
      .sort((a, b) => a.barracksLevel - b.barracksLevel)[0];
    return own ?? this.engine.companyById.get(FALLBACK[role]);
  }

  /** The defenders the works of a town put into a battle. */
  garrison(city: Id): { id: Id; level: number }[] {
    const cs = this.engine.state.cities[city];
    // A coup has opened the gates: nobody mans the works.
    if (!cs?.owner || this.engine.powers.gatesOpen(cs.owner)) return [];
    const level = Math.max(1, Math.min(5, cs.level));
    return this.modules(city).flatMap((m) => {
      const crew = m.garrison && this.crew(cs.owner!, m.garrison);
      return crew ? [{ id: crew.id, level }] : [];
    });
  }

  /** Military power of the outpost's works, counted like an army's. */
  power(city: Id): number {
    const companies = this.garrison(city).map((g) => ({ company: companyProfile(this.engine.companyById.get(g.id)!, g.level as 1) }));
    return companies.length ? armyPower(companies) : 0;
  }

  /** What one finished work of this kind would add in this town. */
  modulePower(city: Id, id: Id): number {
    const cs = this.engine.state.cities[city], role = outpostModule(id)?.garrison;
    const crew = cs?.owner && role ? this.crew(cs.owner, role) : undefined;
    return crew ? armyPower([{ company: companyProfile(crew, Math.max(1, Math.min(5, cs.level)) as 1) }]) : 0;
  }

  /** How much longer an enemy needs to take this town over. */
  siegeFactor(city: Id): number {
    return 1 + this.modules(city).reduce((sum, m) => sum + (m.siege ?? 0), 0);
  }

  trainingBonus(city: Id): number {
    return this.modules(city).reduce((sum, m) => sum + (m.training ?? 0), 0);
  }

  /** Monthly income and upkeep of the modules of a town. */
  balance(city: Id): { income: ResourceBag; upkeep: ResourceBag } {
    const income: Record<Id, number> = {}, upkeep: Record<Id, number> = {};
    for (const m of this.modules(city)) {
      addBag(income, m.income ?? {});
      addBag(upkeep, m.upkeep);
    }
    return { income, upkeep };
  }

  /** The works fall with the lost battle; the rest passes to whoever takes the town. */
  wreck(city: Id) {
    const cs = this.engine.state.cities[city];
    if (cs?.modules) cs.modules = cs.modules.filter((id) => !outpostModule(id)?.garrison && id !== "ramparts");
  }

  get all() {
    return OUTPOST_MODULES;
  }
}
