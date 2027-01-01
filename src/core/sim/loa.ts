import type { LoaDef, RaceBonus } from "../data/races";
import type { Id } from "../data/types";
import type { CommandResult, Engine } from "./engine";
import { addBag, canAfford, type FactionState, type LoaState } from "./state";
import { bandAt } from "./warpath";

export type LoaCommand =
  | { type: "chooseLoa"; faction: Id; loa: Id }
  | { type: "offerLoa"; faction: Id }
  | { type: "voodoo"; faction: Id; unit: number };

/**
 * The trolls bargain with their loa (docs/systems/TROLLS_AND_GNOMES.md). One patron at a time gives its
 * gift, stronger the more favour it holds; favour drains each month, is bought back with offerings and
 * is spent on voodoo against an enemy army.
 */
export class LoaSystem {
  constructor(private readonly engine: Engine) {}

  def(faction: Id): LoaDef | undefined { return this.engine.races.of(faction)?.loa; }

  state(faction: Id): LoaState | undefined {
    const def = this.def(faction), f = this.engine.state.factions[faction];
    return !def || !f ? undefined : f.loa ?? { favor: def.start };
  }

  private open(f: FactionState): LoaState { return f.loa ??= this.state(f.id)!; }

  band(faction: Id): LoaDef["bands"][number] | undefined {
    const def = this.def(faction);
    return def && bandAt(def.bands, this.state(faction)!.favor);
  }

  patron(faction: Id): LoaDef["loas"][number] | undefined {
    return this.def(faction)?.loas.find((l) => l.id === this.state(faction)?.patron);
  }

  sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const band = this.band(faction), patron = this.patron(faction);
    if (!band) return [];
    return patron ? [band, { name: patron.name, bonuses: patron.bonuses.map((b) => ({ ...b, amount: b.amount * band.power })) }] : [band];
  }

  shift(f: FactionState, amount: number): string[] {
    if (!this.def(f.id)) return [];
    const s = this.open(f);
    s.favor = Math.max(0, Math.min(100, s.favor + amount));
    return [`${amount > 0 ? "+" : ""}${amount} łaski loa`];
  }

  canChoose(faction: Id, loa: Id): CommandResult {
    const def = this.def(faction), s = this.state(faction);
    if (!def || !s || !def.loas.some((l) => l.id === loa)) return { ok: false, reason: "Twój lud nie zna tego loa." };
    if (s.patron === loa) return { ok: false, reason: "Ten loa już nas prowadzi." };
    return s.patron && s.favor < def.change ? { ok: false, reason: `Zmiana patrona kosztuje ${def.change} łaski.` } : { ok: true };
  }

  canOffer(faction: Id): CommandResult {
    const def = this.def(faction), s = this.state(faction);
    if (!def || !s) return { ok: false, reason: "Twój lud nie składa ofiar loa." };
    if (s.wait) return { ok: false, reason: `Następna ofiara za ${s.wait} mies.` };
    return canAfford(this.engine.state.factions[faction].resources, def.offering.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  /** Enemy armies voodoo can reach: those of realms we are at war with. */
  targets(faction: Id) {
    return this.engine.state.units.filter((u) => u.kind === "army" && u.faction !== faction && this.engine.diplomacy.atWar(faction, u.faction));
  }

  canCurse(faction: Id, unit: number): CommandResult {
    const def = this.def(faction), s = this.state(faction);
    if (!def || !s) return { ok: false, reason: "Twój lud nie zna voodoo." };
    if (!this.targets(faction).some((u) => u.id === unit)) return { ok: false, reason: "Klątwa dosięga tylko armii wroga." };
    return s.favor >= def.curse.favor ? { ok: true } : { ok: false, reason: `Klątwa wymaga ${def.curse.favor} łaski.` };
  }

  apply(cmd: LoaCommand): CommandResult {
    const e = this.engine, f = e.state.factions[cmd.faction], def = this.def(cmd.faction);
    if (!f || !def) return { ok: false, reason: "Twój lud nie rozmawia z loa." };
    const check = cmd.type === "chooseLoa" ? this.canChoose(f.id, cmd.loa) : cmd.type === "offerLoa" ? this.canOffer(f.id) : this.canCurse(f.id, cmd.unit);
    if (!check.ok) return check;
    const s = this.open(f);
    if (cmd.type === "chooseLoa") {
      if (s.patron) s.favor -= def.change;
      s.patron = cmd.loa;
      e.log(f.id, `Naszym patronem jest teraz ${this.patron(f.id)!.name}.`);
    } else if (cmd.type === "offerLoa") {
      addBag(f.resources, def.offering.cost, -1);
      this.shift(f, def.offering.favor);
      s.wait = def.offering.wait;
    } else {
      const target = e.state.units.find((u) => u.id === cmd.unit)!;
      s.favor -= def.curse.favor;
      const fallen = e.war.wound(target, def.curse.share);
      e.log(f.id, `Klątwa spada na ${target.name}: ${fallen} poległych.`);
      e.log(target.faction, `${target.name}: czarna gorączka zabrała ${fallen} ludzi.`);
    }
    f.income = e.monthlyBalance(f.id).total;
    return { ok: true };
  }

  monthly(f: FactionState) {
    const e = this.engine, def = this.def(f.id);
    if (!def || !e.owned(f.id).length) return;
    const s = this.open(f);
    s.favor = Math.max(0, Math.round((s.favor - def.decay) * 10) / 10);
    if (s.wait) s.wait--;
    e.races.stirRealm(f, def.events, s, s.favor);
  }

  /** The computer keeps one patron and feeds it. */
  aiTurn(faction: Id) {
    const def = this.def(faction);
    if (!def) return;
    if (!this.state(faction)!.patron) this.apply({ type: "chooseLoa", faction, loa: def.loas[this.engine.state.date.year % def.loas.length].id });
    if (this.state(faction)!.favor < 50 && this.canOffer(faction).ok) this.apply({ type: "offerLoa", faction });
  }
}
