import type { BandDef, CryDef, Deed, RaceBonus, RealmEventDef, TrophyDef, WarpathDef } from "../data/races";
import type { Id, ResourceBag } from "../data/types";
import { nextRandom, type CommandResult, type Engine } from "./engine";
import { leaderBonus } from "./leaders";
import { addBag, canAfford, type FactionState, type WarpathState } from "./state";

export type WarpathCommand =
  | { type: "warCry"; faction: Id; cry: Id }
  | { type: "warCustom"; faction: Id; custom: Id }
  | { type: "hangTrophy"; faction: Id; city: Id; trophy: Id }
  | { type: "takeTrophy"; faction: Id; city: Id; trophy: Id }
  | { type: "meltTrophy"; faction: Id; trophy: Id };

/** Glory for a trophy given back to the ancestors. */
export const MELT_GLORY = 5;
const clamp = (n: number, max = 100) => Math.max(0, Math.min(max, Math.round(n * 10) / 10));
const signed = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n)}`;

/** The stretch of a meter it stands in now. */
export const bandAt = <T extends BandDef>(bands: T[], value: number): T => [...bands].reverse().find((b) => value >= b.from) ?? bands[0];

/**
 * The orcs live off war (docs/systems/ORCS_AND_TAURENS.md). Deeds heat the blood and bring glory;
 * glory pays for war cries, mighty for some months. Trophies hung in the towns yield every month
 * and are lost with the town. Peace cools the blood, and both cold and boiling blood have a price.
 */
export class WarpathSystem {
  constructor(private readonly engine: Engine) {}

  def(faction: Id): WarpathDef | undefined {
    return this.engine.races.of(faction)?.warpath;
  }

  /** Created when first needed, so older campaigns get theirs too. */
  state(faction: Id): WarpathState | undefined {
    const def = this.def(faction), f = this.engine.state.factions[faction];
    return !def || !f ? undefined : f.warpath ?? { blood: 40, glory: def.start, cries: [], store: [...def.trophies.start] };
  }

  private open(f: FactionState): WarpathState {
    return f.warpath ??= this.state(f.id)!;
  }

  band(faction: Id): BandDef | undefined {
    const def = this.def(faction);
    return def && bandAt(def.bands, this.state(faction)!.blood);
  }

  custom(faction: Id): WarpathDef["customs"][number] | undefined {
    const def = this.def(faction), id = this.state(faction)?.custom;
    return def?.customs.find((c) => c.id === id) ?? def?.customs.find((c) => !c.blood);
  }

  cry(faction: Id, id: Id): CryDef | undefined {
    return this.def(faction)?.cries.list.find((c) => c.id === id);
  }

  sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const band = this.band(faction);
    return band ? [band, ...this.state(faction)!.cries.flatMap((c) => this.cry(faction, c.id) ?? [])] : [];
  }

  // ---------------------------------------------------------------- blood and glory

  private atWar(faction: Id): boolean {
    const d = this.engine.diplomacy;
    return d.wars().some((w) => d.sideOf(w, faction));
  }

  private arena(faction: Id): number {
    const e = this.engine, id = this.def(faction)!.arena.building;
    return e.owned(faction).reduce((sum, city) => sum + (e.state.cities[city].buildings.includes(id) && !e.state.cities[city].suspendedBuildings?.includes(id) ? e.buildingProfile(city, id).level : 0), 0);
  }

  /** What moves the blood each month, one line per cause. */
  bloodLines(faction: Id): { label: string; amount: number }[] {
    const def = this.def(faction);
    if (!def) return [];
    const { blood } = this.state(faction)!, { rest, step, war } = def.drift;
    const lines: { label: string; amount: number }[] = [];
    const settle = Math.max(-step, Math.min(step, rest - blood));
    if (settle) lines.push({ label: settle < 0 ? "Krew stygnie sama" : "Krew budzi się sama", amount: Math.round(settle * 10) / 10 });
    const custom = this.custom(faction);
    if (custom?.blood) lines.push({ label: custom.name, amount: custom.blood });
    if (this.atWar(faction)) lines.push({ label: "Trwa wojna", amount: war });
    const arena = this.arena(faction);
    if (arena) lines.push({ label: "Areny", amount: Math.round(arena * def.arena.blood * 10) / 10 });
    return lines;
  }

  gloryLines(faction: Id): { label: string; amount: number }[] {
    const def = this.def(faction);
    if (!def) return [];
    const { glory } = this.state(faction)!;
    const lines: { label: string; amount: number }[] = [];
    const arena = this.arena(faction);
    if (arena) lines.push({ label: "Areny", amount: Math.round(arena * def.arena.glory * this.gain(faction) * 10) / 10 });
    if (glory > 0) lines.push({ label: "Pieśni cichną", amount: -Math.round(glory * def.decay * 10) / 10 });
    return lines;
  }

  private gain(faction: Id): number {
    return 1 + this.engine.bonus(faction, "gloryGain") + leaderBonus(this.engine.councillor(faction, "marshal"), "glory");
  }

  shiftBlood(f: FactionState, amount: number): string[] {
    if (!this.def(f.id)) return [];
    const s = this.open(f);
    s.blood = clamp(s.blood + amount);
    return [`${signed(amount)} żaru krwi`];
  }

  shiftGlory(f: FactionState, amount: number): string[] {
    const def = this.def(f.id);
    if (!def) return [];
    const s = this.open(f), change = amount > 0 ? amount * this.gain(f.id) : amount;
    s.glory = clamp(s.glory + change, def.max);
    return [`${signed(change)} chwały`];
  }

  addTrophy(f: FactionState, id: Id): string[] {
    const trophy = this.trophy(f.id, id);
    if (!trophy) return [];
    this.open(f).store.push(id);
    return [`Nowe trofeum: ${trophy.name}`];
  }

  /** Something worth a song happened to this realm. Realms of other races shrug. */
  deed(faction: Id, kind: Deed, city?: Id) {
    const def = this.def(faction), f = this.engine.state.factions[faction];
    if (!def || !f) return;
    const deed = def.deeds[kind];
    const lines = [...this.shiftGlory(f, deed.glory), ...this.shiftBlood(f, deed.blood)];
    if (deed.trophy && nextRandom(this.engine.state) < (def.trophyChance[kind] ?? 0)) lines.push(...this.addTrophy(f, deed.trophy));
    this.engine.log(faction, `${deed.name}: ${lines.join(", ")}.`, city && this.engine.regionOf(city));
  }

  // ---------------------------------------------------------------- war cries

  crySlots(faction: Id): number {
    return (this.def(faction)?.cries.slots ?? 0) + this.engine.bonus(faction, "warCries");
  }

  canCry(faction: Id, id: Id): CommandResult {
    const s = this.state(faction), cry = this.cry(faction, id);
    if (!s || !cry) return { ok: false, reason: "Twój lud nie zna takiego okrzyku." };
    if (s.cries.some((c) => c.id === id)) return { ok: false, reason: "Ten okrzyk jeszcze niesie się po stepie." };
    if (s.cries.length >= this.crySlots(faction)) return { ok: false, reason: "Naraz nie da się krzyczeć więcej. Poczekaj, aż poprzedni okrzyk ucichnie." };
    const { glory, ...goods } = cry.cost;
    if (s.glory < glory) return { ok: false, reason: `Za mało chwały (${Math.floor(s.glory)} z ${glory}).` };
    return canAfford(this.engine.state.factions[faction].resources, goods) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  // ---------------------------------------------------------------- trophies

  trophy(faction: Id, id: Id): TrophyDef | undefined {
    return this.def(faction)?.trophies.list.find((t) => t.id === id);
  }

  trophies(city: Id): TrophyDef[] {
    const cs = this.engine.state.cities[city];
    return cs?.owner ? (cs.trophies ?? []).flatMap((id) => this.trophy(cs.owner!, id) ?? []) : [];
  }

  slots(faction: Id, city: Id): number {
    const def = this.def(faction), level = this.engine.state.cities[city]?.level ?? 0;
    if (!def || !level || this.engine.isCrossroads(city)) return 0;
    return def.trophies.slotsPerLevel[Math.min(level, def.trophies.slotsPerLevel.length) - 1] + this.engine.bonus(faction, "trophySlots");
  }

  canHang(faction: Id, city: Id, id: Id): CommandResult {
    const e = this.engine, cs = e.state.cities[city];
    if (!this.def(faction)) return { ok: false, reason: "Twój lud nie stawia słupów trofeów." };
    if (cs?.owner !== faction || e.isCrossroads(city)) return { ok: false, reason: "Trofea wiesza się we własnych osadach." };
    if (!this.state(faction)!.store.includes(id)) return { ok: false, reason: "Nie masz takiego trofeum." };
    if (cs.trophies?.includes(id)) return { ok: false, reason: "Takie trofeum już tu wisi." };
    return (cs.trophies?.length ?? 0) < this.slots(faction, city) ? { ok: true } : { ok: false, reason: "Słupy są pełne. Większa osada ma ich więcej." };
  }

  full(city: Id): boolean {
    const owner = this.engine.state.cities[city]?.owner;
    return !!owner && new Set(this.trophies(city).map((t) => t.id)).size >= (this.def(owner)?.trophies.set.kinds ?? Infinity);
  }

  output(city: Id): ResourceBag {
    const bag: Record<Id, number> = {};
    for (const t of this.trophies(city)) addBag(bag, t.output);
    if (this.full(city)) addBag(bag, this.def(this.engine.state.cities[city].owner!)!.trophies.set.output);
    return bag;
  }

  // ---------------------------------------------------------------- months, orders and the computer

  event(faction: Id, id: Id): RealmEventDef | undefined {
    return this.def(faction)?.events.list.find((ev) => ev.id === id);
  }

  monthly(f: FactionState) {
    const e = this.engine, def = this.def(f.id);
    if (!def || !e.owned(f.id).length) return;
    const s = this.open(f);
    const blood = this.bloodLines(f.id).reduce((sum, line) => sum + line.amount, 0);
    const glory = this.gloryLines(f.id).reduce((sum, line) => sum + line.amount, 0);
    s.blood = clamp(s.blood + blood);
    s.glory = clamp(s.glory + glory, def.max);
    for (const cry of s.cries) cry.left--;
    s.cries = s.cries.filter((cry) => cry.left > 0);
    e.races.stirRealm(f, def.events, s, s.blood);
  }

  apply(cmd: WarpathCommand): CommandResult {
    const e = this.engine, f = e.state.factions[cmd.faction];
    if (!f || !this.def(cmd.faction)) return { ok: false, reason: "Twój lud nie zna Wojennej Ścieżki." };
    const s = this.open(f);
    switch (cmd.type) {
      case "warCry": {
        const check = this.canCry(f.id, cmd.cry);
        if (!check.ok) return check;
        const cry = this.cry(f.id, cmd.cry)!, { glory, ...goods } = cry.cost;
        addBag(f.resources, goods, -1);
        s.glory = clamp(s.glory - glory, this.def(f.id)!.max);
        s.blood = clamp(s.blood + cry.blood);
        s.cries.push({ id: cry.id, left: cry.months });
        e.log(f.id, `Okrzyk wojenny: ${cry.name}. ${cry.shout}`);
        break;
      }
      case "warCustom":
        if (!this.def(f.id)!.customs.some((c) => c.id === cmd.custom)) return { ok: false, reason: "Nieznany obyczaj." };
        s.custom = cmd.custom;
        break;
      case "hangTrophy": {
        const check = this.canHang(f.id, cmd.city, cmd.trophy);
        if (!check.ok) return check;
        s.store.splice(s.store.indexOf(cmd.trophy), 1);
        (e.state.cities[cmd.city].trophies ??= []).push(cmd.trophy);
        break;
      }
      case "takeTrophy": {
        const cs = e.state.cities[cmd.city];
        if (cs?.owner !== f.id || !cs.trophies?.includes(cmd.trophy)) return { ok: false, reason: "Tu nie wisi takie trofeum." };
        cs.trophies.splice(cs.trophies.indexOf(cmd.trophy), 1);
        if (!cs.trophies.length) delete cs.trophies;
        s.store.push(cmd.trophy);
        break;
      }
      case "meltTrophy": {
        const at = s.store.indexOf(cmd.trophy);
        if (at < 0) return { ok: false, reason: "Nie masz takiego trofeum." };
        s.store.splice(at, 1);
        this.shiftGlory(f, MELT_GLORY);
      }
    }
    f.income = e.monthlyBalance(f.id).total;
    return { ok: true };
  }

  /** The computer hangs what it has, keeps the blood warm and shouts when it can afford to. */
  aiTurn(faction: Id) {
    const s = this.state(faction), def = this.def(faction), e = this.engine;
    if (!s || !def) return;
    for (const trophy of [...new Set(s.store)]) {
      const city = e.owned(faction).find((c) => this.canHang(faction, c, trophy).ok);
      if (city) this.apply({ type: "hangTrophy", faction, city, trophy });
      else if (this.state(faction)!.store.length > 6) this.apply({ type: "meltTrophy", faction, trophy });
    }
    const calm = def.customs.find((c) => c.blood < 0), wild = def.customs.find((c) => c.blood > 0), plain = def.customs.find((c) => !c.blood);
    const custom = s.blood >= 72 ? calm : s.blood < 40 && (e.state.factions[faction].income.food ?? 0) > 6 ? wild : plain;
    if (custom && custom.id !== this.custom(faction)?.id) this.apply({ type: "warCustom", faction, custom: custom.id });
    const cries = def.cries.list.filter((c) => this.canCry(faction, c.id).ok && s.blood + c.blood < 75);
    if (cries.length) this.apply({ type: "warCry", faction, cry: cries[Math.floor(nextRandom(e.state) * cries.length)].id });
  }
}
