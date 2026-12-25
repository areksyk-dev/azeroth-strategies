import type { EarthDef, RaceBonus, RealmEventDef, RiteDef, TotemDef } from "../data/races";
import type { Id, ResourceBag } from "../data/types";
import type { CommandResult, Engine } from "./engine";
import { leaderBonus } from "./leaders";
import { addBag, canAfford, type EarthState, type FactionState } from "./state";
import { bandAt } from "./warpath";

export type EarthCommand =
  | { type: "holdRite"; faction: Id; rite: Id }
  | { type: "repeatRites"; faction: Id; on: boolean }
  | { type: "wayOfLife"; faction: Id; way: Id }
  | { type: "raiseTotem"; faction: Id; city: Id; totem: Id };

export const SEASONS = ["Zima", "Wiosna", "Lato", "Jesień"] as const;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

/**
 * The tauren live with the land (docs/systems/ORCS_AND_TAURENS.md). Harmony settles where their
 * buildings, wars and way of life put it, and decides how strong everything else is: the rites,
 * one for each season, and the totems, whose element is felt in the neighbouring towns too.
 */
export class EarthSystem {
  constructor(private readonly engine: Engine) {}

  def(faction: Id): EarthDef | undefined {
    return this.engine.races.of(faction)?.earth;
  }

  /** Created when first needed, so older campaigns get theirs too. */
  state(faction: Id): EarthState | undefined {
    const def = this.def(faction), f = this.engine.state.factions[faction];
    return !def || !f ? undefined : f.earth ?? { harmony: def.start, rites: [] };
  }

  private open(f: FactionState): EarthState {
    return f.earth ??= this.state(f.id)!;
  }

  band(faction: Id): EarthDef["bands"][number] | undefined {
    const def = this.def(faction);
    return def && bandAt(def.bands, this.state(faction)!.harmony);
  }

  way(faction: Id): EarthDef["ways"][number] | undefined {
    const def = this.def(faction), id = this.state(faction)?.way;
    return def?.ways.find((w) => w.id === id) ?? def?.ways.find((w) => !w.harmony);
  }

  sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const band = this.band(faction);
    if (!band) return [];
    return [band, this.way(faction)!, ...this.state(faction)!.rites.flatMap((held) => {
      const rite = this.rite(faction, held.id);
      return rite ? [{ name: rite.name, bonuses: rite.bonuses.map((b) => ({ ...b, amount: b.amount * held.power })) }] : [];
    })];
  }

  // ---------------------------------------------------------------- harmony

  /** What the towns do to the land: positive heals, negative hurts. */
  private works(faction: Id): number {
    const e = this.engine, def = this.def(faction)!, towns = e.owned(faction);
    const sum = towns.reduce((total, city) => {
      const cs = e.state.cities[city];
      return total + cs.buildings.reduce((n, id) => {
        const weight = cs.suspendedBuildings?.includes(id) ? 0 : def.weights[id];
        return weight ? n + weight * (e.content.buildings.find((b) => b.id === id)?.district ? e.districtSectors(city, id) : e.buildingProfile(city, id).level) : n;
      }, 0);
    }, 0);
    return Math.max(-def.limit, Math.min(def.limit, sum * def.perTown / Math.max(1, towns.length)));
  }

  /** Where harmony settles, one line per reason. */
  harmonyLines(faction: Id): { label: string; amount: number }[] {
    const def = this.def(faction), e = this.engine;
    if (!def) return [];
    const lines = [{ label: "Dobra wola ziemi", amount: def.base }];
    const works = Math.round(this.works(faction) * 10) / 10;
    if (works) lines.push({ label: works > 0 ? "Gaje, łąki i ołtarze" : "Kopalnie i piece", amount: works });
    const way = this.way(faction)!;
    if (way.harmony) lines.push({ label: way.name, amount: way.harmony });
    const elements = new Set(e.owned(faction).flatMap((city) => this.totem(city)?.id ?? [])).size;
    if (elements) lines.push({ label: `Totemy różnych żywiołów: ${elements}`, amount: elements * def.totem });
    if (e.diplomacy.wars().some((w) => e.diplomacy.sideOf(w, faction))) lines.push({ label: "Trwa wojna", amount: def.war });
    const lore = e.bonus(faction, "harmony");
    if (lore) lines.push({ label: "Mądrość ludu", amount: lore });
    return lines;
  }

  settles(faction: Id): number {
    return clamp(this.harmonyLines(faction).reduce((sum, line) => sum + line.amount, 0));
  }

  shift(f: FactionState, amount: number): string[] {
    if (!this.def(f.id)) return [];
    const s = this.open(f);
    s.harmony = clamp(s.harmony + amount);
    return [`${amount > 0 ? "+" : ""}${amount} harmonii`];
  }

  /** Months until the people can change their way of life again. */
  wayIn(faction: Id): number {
    const s = this.state(faction), def = this.def(faction), e = this.engine;
    if (!def || s?.wayTick === undefined) return 0;
    return Math.max(0, Math.ceil(def.changeWait - (e.state.tick - s.wayTick) / e.content.rules.calendar.daysPerMonth));
  }

  // ---------------------------------------------------------------- the wheel of the year

  season(): number {
    return Math.floor((this.engine.state.date.month % 12) / 3);
  }

  private month(): number {
    const { year, month } = this.engine.state.date;
    return year * 12 + month;
  }

  rite(faction: Id, id: Id): RiteDef | undefined {
    return this.def(faction)?.rites.list.find((r) => r.id === id);
  }

  ritePower(faction: Id): number {
    return (this.band(faction)?.rites ?? 1) * (1 + this.engine.bonus(faction, "riteStrength") + leaderBonus(this.engine.councillor(faction, "scholar"), "rites"));
  }

  canHold(faction: Id, id: Id): CommandResult {
    const rite = this.rite(faction, id), s = this.state(faction);
    if (!rite || !s) return { ok: false, reason: "Twój lud nie zna tego rytuału." };
    if (rite.season !== this.season()) return { ok: false, reason: `Na ten rytuał jest inna pora: ${SEASONS[rite.season].toLocaleLowerCase("pl")}.` };
    if (s.held?.[rite.season] !== undefined && this.month() - s.held[rite.season] < 6) return { ok: false, reason: "W tej porze roku rytuał już się odbył." };
    return canAfford(this.engine.state.factions[faction].resources, rite.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  private hold(f: FactionState, rite: RiteDef) {
    const s = this.open(f), e = this.engine;
    addBag(f.resources, rite.cost, -1);
    s.rites = s.rites.filter((held) => this.rite(f.id, held.id)?.season !== rite.season);
    s.rites.push({ id: rite.id, left: this.def(f.id)!.rites.months, power: Math.round(this.ritePower(f.id) * 100) / 100 });
    (s.held ??= {})[rite.season] = this.month();
    e.log(f.id, `Koło roku: ${rite.name}.`);
  }

  // ---------------------------------------------------------------- totems

  totem(city: Id): TotemDef | undefined {
    const cs = this.engine.state.cities[city];
    return cs?.totem && cs.owner ? this.def(cs.owner)?.totems.list.find((t) => t.id === cs.totem!.id) : undefined;
  }

  totemPower(faction: Id): number {
    return (this.band(faction)?.totems ?? 1) * (1 + this.engine.bonus(faction, "totemPower"));
  }

  /** The elements felt in a town: its own fully, those of the realm's nearby towns in part. */
  felt(city: Id): Map<Id, number> {
    const e = this.engine, owner = e.state.cities[city]?.owner, def = owner ? this.def(owner) : undefined;
    const out = new Map<Id, number>();
    if (!def || !owner) return out;
    const own = this.totem(city);
    if (own) out.set(own.id, 1);
    let ring = [city];
    const seen = new Set(ring);
    for (let far = def.totems.reach + e.bonus(owner, "totemReach"); far > 0; far--) {
      ring = ring.flatMap((c) => e.graph.neighbours(c).map((x) => x.to)).filter((c) => !seen.has(c) && !!seen.add(c));
      for (const c of ring) {
        const totem = e.ownerOf(c) === owner ? this.totem(c) : undefined;
        if (totem && !out.has(totem.id)) out.set(totem.id, def.totems.neighbour);
      }
    }
    return out;
  }

  circle(city: Id): boolean {
    const owner = this.engine.state.cities[city]?.owner, def = owner ? this.def(owner) : undefined;
    return !!def && this.felt(city).size === def.totems.list.length;
  }

  output(city: Id): ResourceBag {
    const owner = this.engine.state.cities[city]?.owner, def = owner ? this.def(owner) : undefined;
    const bag: Record<Id, number> = {};
    if (def && owner) for (const [id, strength] of this.felt(city)) addBag(bag, def.totems.list.find((t) => t.id === id)!.output, strength * this.totemPower(owner));
    return bag;
  }

  /** By how much a town makes more of each good thanks to the totems; `all` for a full circle. */
  share(city: Id): Record<Id, number> {
    const owner = this.engine.state.cities[city]?.owner, def = owner ? this.def(owner) : undefined;
    const bag: Record<Id, number> = {};
    if (!def || !owner) return bag;
    const felt = this.felt(city), power = this.totemPower(owner);
    for (const [id, strength] of felt) addBag(bag, def.totems.list.find((t) => t.id === id)!.share, strength * power);
    if (felt.size === def.totems.list.length) bag.all = def.totems.circle.share * power;
    return bag;
  }

  canRaise(faction: Id, city: Id, id: Id): CommandResult {
    const e = this.engine, def = this.def(faction), cs = e.state.cities[city];
    if (!def) return { ok: false, reason: "Twój lud nie rzeźbi totemów żywiołów." };
    if (cs?.owner !== faction || e.isCrossroads(city)) return { ok: false, reason: "Totem można postawić tylko we własnej osadzie." };
    if (!def.totems.list.some((t) => t.id === id)) return { ok: false, reason: "Nieznany żywioł." };
    if (cs.totem?.id === id) return { ok: false, reason: "Ten totem już tu stoi." };
    const wait = this.totemIn(city);
    if (wait) return { ok: false, reason: `Obecny duch poprosił o jeszcze ${wait} mies.` };
    return canAfford(e.state.factions[faction].resources, def.totems.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  /** Months before the town's totem may give way to another. */
  totemIn(city: Id): number {
    const e = this.engine, cs = e.state.cities[city], def = cs?.owner ? this.def(cs.owner) : undefined;
    if (!cs?.totem || !def) return 0;
    return Math.max(0, Math.ceil(def.totems.changeMonths - (e.state.tick - cs.totem.since) / e.content.rules.calendar.daysPerMonth));
  }

  // ---------------------------------------------------------------- months, orders and the computer

  event(faction: Id, id: Id): RealmEventDef | undefined {
    return this.def(faction)?.events.list.find((ev) => ev.id === id);
  }

  monthly(f: FactionState) {
    const e = this.engine, def = this.def(f.id);
    if (!def || !e.owned(f.id).length) return;
    const s = this.open(f), goal = this.settles(f.id);
    s.harmony = clamp(s.harmony + Math.max(-def.step, Math.min(def.step, goal - s.harmony)));
    // Last year's rites come round again, before they run out.
    if (s.repeat) {
      const last = s.rites.map((held) => this.rite(f.id, held.id)).find((r) => r?.season === this.season());
      if (last && this.canHold(f.id, last.id).ok) this.hold(f, last);
    }
    for (const held of s.rites) held.left--;
    s.rites = s.rites.filter((held) => held.left > 0);
    e.races.stirRealm(f, def.events, s, s.harmony);
  }

  apply(cmd: EarthCommand): CommandResult {
    const e = this.engine, f = e.state.factions[cmd.faction], def = this.def(cmd.faction);
    if (!f || !def) return { ok: false, reason: "Twój lud nie zna mowy ziemi." };
    const s = this.open(f);
    switch (cmd.type) {
      case "holdRite": {
        const check = this.canHold(f.id, cmd.rite);
        if (!check.ok) return check;
        this.hold(f, this.rite(f.id, cmd.rite)!);
        break;
      }
      case "repeatRites":
        s.repeat = cmd.on;
        break;
      case "wayOfLife": {
        if (!def.ways.some((w) => w.id === cmd.way)) return { ok: false, reason: "Nieznany sposób życia." };
        if (this.way(f.id)!.id === cmd.way) return { ok: false, reason: "Lud już tak żyje." };
        const wait = this.wayIn(f.id);
        if (wait) return { ok: false, reason: `Lud dopiero się urządził. Zmiana możliwa za ${wait} mies.` };
        s.way = cmd.way;
        s.wayTick = e.state.tick;
        e.log(f.id, `Nowy sposób życia: ${this.way(f.id)!.name}.`);
        break;
      }
      case "raiseTotem": {
        const check = this.canRaise(f.id, cmd.city, cmd.totem);
        if (!check.ok) return check;
        addBag(f.resources, def.totems.cost, -1);
        e.state.cities[cmd.city].totem = { id: cmd.totem, since: e.state.tick };
        const place = e.cityById.get(cmd.city)!;
        e.log(f.id, `${place.name}: stanął ${this.totem(cmd.city)!.name.toLocaleLowerCase("pl")}.`, place.region);
      }
    }
    f.income = e.monthlyBalance(f.id).total;
    return { ok: true };
  }

  /** The computer keeps the year's rites and raises the element each town feels least. */
  aiTurn(faction: Id) {
    const def = this.def(faction), e = this.engine;
    if (!def) return;
    const rites = def.rites.list.filter((r) => this.canHold(faction, r.id).ok);
    if (rites.length) this.apply({ type: "holdRite", faction, rite: rites[e.state.date.year % rites.length].id });
    const bare = e.owned(faction).find((city) => !this.totem(city) && !e.isCrossroads(city));
    if (!bare) return;
    const felt = this.felt(bare);
    const next = def.totems.list.find((t) => !felt.has(t.id)) ?? def.totems.list[0];
    this.apply({ type: "raiseTotem", faction, city: bare, totem: next.id });
  }
}
