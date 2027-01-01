import {
  canonicalBuilding, HUMAN, raceBuilding, raceBuildings, raceOfFaction,
  type ClanDef, type DeepEffect, type DeepEventDef, type DeepOptionDef, type DeepStance, type DeepTierDef, type RaceBonus, type RaceDef, type RealmEvents,
} from "../data/races";
import type { BonusTarget } from "../data/research";
import type { BuildingDef, ContentDef, Id, ResourceBag } from "../data/types";
import { nextRandom, type CommandResult, type Engine } from "./engine";
import { leaderBonus } from "./leaders";
import { EstateSystem, type EstateCommand } from "./estates";
import { EarthSystem, type EarthCommand } from "./earth";
import { LoaSystem, type LoaCommand } from "./loa";
import { WorkshopSystem, type WorkshopCommand } from "./workshop";
import { WarpathSystem, type WarpathCommand } from "./warpath";
import type { Workplace } from "./pop";
import { addBag, canAfford, type CityState, type DeepState, type FactionState, type Project } from "./state";

export type RaceCommand =
  | { type: "deepen"; faction: Id; city: Id; unit?: number }
  | { type: "deepStance"; faction: Id; city: Id; stance: DeepStance }
  | { type: "deepChoice"; faction: Id; notice: number; option: number }
  | { type: "leadClan"; faction: Id; clan: Id }
  | EstateCommand
  | WarpathCommand
  | EarthCommand
  | LoaCommand
  | WorkshopCommand;

/** Anything that waits for a decision: what stirs in the deeps, a petition of the estates, a matter of the whole realm. */
type Question = { id: Id; title: string; text: string; options: DeepOptionDef[] };

/** Workplace id of the diggers in the deeps (not a building). */
export const DEEP_WORKPLACE = "deeps";
/** Months of quiet after anything stirs. */
const QUIET_MONTHS = 3;

/** A town's buildings pass to the new owners' own kind: levels, quarters, sectors and pauses stay. */
export function convertBuildings(content: ContentDef, race: Id, cs: CityState) {
  const swap = (id: Id) => raceBuilding(content, race, id);
  if (cs.buildings.every((id) => swap(id) === id)) return;
  cs.buildings = [...new Set(cs.buildings.map(swap))];
  const keys = <T>(table: Record<Id, T> | undefined) => table && Object.fromEntries(Object.entries(table).map(([id, value]) => [swap(id), value]));
  if (cs.buildingLevels) cs.buildingLevels = keys(cs.buildingLevels);
  if (cs.districtSectors) cs.districtSectors = keys(cs.districtSectors);
  if (cs.buildingDistricts) cs.buildingDistricts = Object.fromEntries(Object.entries(cs.buildingDistricts).map(([id, quarter]) => [swap(id), quarter && swap(quarter)]));
  if (cs.suspendedBuildings) cs.suspendedBuildings = cs.suspendedBuildings.map(swap);
}

export function convertProjects(content: ContentDef, race: Id, projects: Project[]) {
  for (const p of projects) {
    if (p.building) p.building = raceBuilding(content, race, p.building);
    if (p.district) p.district = raceBuilding(content, race, p.district);
  }
}

/**
 * What sets the races apart: their traits, their building sets, the dwarves' two own systems,
 * the deeps (halls dug under a town, richer and more dangerous the lower they go) and the clan moot,
 * the humans' estates (sim/estates.ts), the orcs' warpath (sim/warpath.ts) and the tauren's
 * bond with the earth (sim/earth.ts).
 */
export class RaceSystem {
  private readonly raceByFaction = new Map<Id, RaceDef | undefined>();
  private readonly buildingsByRace = new Map<Id, BuildingDef[]>();

  readonly estates: EstateSystem;
  readonly warpath: WarpathSystem;
  readonly earth: EarthSystem;
  readonly loa: LoaSystem;
  readonly workshop: WorkshopSystem;

  constructor(private readonly engine: Engine) {
    this.estates = new EstateSystem(engine);
    this.warpath = new WarpathSystem(engine);
    this.earth = new EarthSystem(engine);
    this.loa = new LoaSystem(engine);
    this.workshop = new WorkshopSystem(engine);
  }

  private get content() {
    return this.engine.content;
  }

  of(faction: Id): RaceDef | undefined {
    if (!this.raceByFaction.has(faction)) this.raceByFaction.set(faction, raceOfFaction(this.content, this.engine.scenario, faction));
    return this.raceByFaction.get(faction);
  }

  id(faction: Id): Id {
    return this.of(faction)?.id ?? HUMAN;
  }

  /** Everything this faction's people know how to raise. */
  buildings(faction: Id): BuildingDef[] {
    const race = this.id(faction);
    let list = this.buildingsByRace.get(race);
    if (!list) this.buildingsByRace.set(race, list = raceBuildings(this.content, race));
    return list;
  }

  /** The faction's own building for a shared role, such as "barracks". */
  building(faction: Id, id: Id): Id {
    return this.content.races ? raceBuilding(this.content, this.id(faction), id) : id;
  }

  /** The shared role a building plays: a dwarven war hall is "barracks". */
  role(id: Id): Id {
    return canonicalBuilding(this.content, id);
  }

  /** The town's building for a shared role, whoever raised it. */
  standing(city: Id, role: Id): Id | undefined {
    return this.engine.state.cities[city]?.buildings.find((id) => id === role || this.role(id) === role);
  }

  // ---------------------------------------------------------------- traits

  private sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const race = this.of(faction);
    const clan = this.clan(faction);
    return race ? [...race.traits, ...(clan ? [clan] : []), ...this.estates.sets(faction), ...this.warpath.sets(faction), ...this.earth.sets(faction), ...this.loa.sets(faction), ...this.workshop.sets(faction)] : [];
  }

  bonus(faction: Id, target: BonusTarget): number {
    let total = 0;
    for (const set of this.sets(faction)) for (const b of set.bonuses) if (b.target === target) total += b.amount;
    return total;
  }

  /** How well this land suits the town's owners. */
  terrainFactor(faction: Id, city: Id): number {
    const land = this.of(faction)?.terrain;
    if (!land) return 0;
    const terrain = this.terrain(city);
    return land.favoured.includes(terrain) ? land.bonus : land.poor.includes(terrain) ? -land.penalty : 0;
  }

  private terrain(city: Id): Id {
    const region = this.engine.regionOf(city);
    return this.engine.world.regions.find((r) => r.id === region)?.terrain ?? "";
  }

  outpostName(faction: Id, level: number): string {
    return this.of(faction)?.outpostNames?.[level - 1]
      ?? this.content.rules.outpostLevels.find((l) => l.level === level)?.name ?? String(level);
  }

  /** After a town changed hands. */
  takeOver(city: Id) {
    const cs = this.engine.state.cities[city];
    // A charter was the old crown's word.
    if (cs) {
      delete cs.charter;
      // So were the trophies and the totem of its people.
      delete cs.trophies;
      delete cs.totem;
    }
    if (cs?.owner && this.content.races) convertBuildings(this.content, this.id(cs.owner), cs);
  }

  // ---------------------------------------------------------------- the clan moot

  clan(faction: Id): ClanDef | undefined {
    const lead = this.engine.state.factions[faction]?.clan?.id;
    return lead ? this.of(faction)?.clans?.list.find((c) => c.id === lead) : undefined;
  }

  /** Months until the moot may be called again. */
  mootIn(faction: Id): number {
    const lead = this.engine.state.factions[faction]?.clan;
    const rules = this.of(faction)?.clans;
    if (!lead || !rules) return 0;
    const months = (this.engine.state.tick - lead.since) / this.content.rules.calendar.daysPerMonth;
    return Math.max(0, Math.ceil(rules.cooldownMonths - months));
  }

  canLeadClan(faction: Id, clan: Id): CommandResult {
    const f = this.engine.state.factions[faction];
    const rules = this.of(faction)?.clans;
    if (!f || !rules?.list.some((c) => c.id === clan)) return { ok: false, reason: "Nieznany klan." };
    if (f.clan?.id === clan) return { ok: false, reason: "Ten klan już przewodzi radzie." };
    const wait = this.mootIn(faction);
    if (wait) return { ok: false, reason: `Rada zbierze się ponownie za ${wait} mies.` };
    if (f.clan && !canAfford(f.resources, rules.cost)) return { ok: false, reason: "Brak zasobów na zwołanie rady." };
    return { ok: true };
  }

  // ---------------------------------------------------------------- the deeps

  deep(city: Id): DeepState | undefined {
    return this.engine.state.cities[city]?.deep;
  }

  tier(city: Id): DeepTierDef | undefined {
    const cs = this.engine.state.cities[city];
    if (!cs?.owner || !cs.deep) return undefined;
    return this.of(cs.owner)?.deeps?.tiers.find((t) => t.level === cs.deep!.level);
  }

  /** Whether halls can be dug here at all (the race knows how, and the rock allows it). */
  diggable(faction: Id, city: Id): boolean {
    const deeps = this.of(faction)?.deeps;
    return !!deeps && !this.engine.isCrossroads(city) && deeps.terrains.includes(this.terrain(city));
  }

  nextTier(faction: Id, city: Id): DeepTierDef | undefined {
    return this.of(faction)?.deeps?.tiers.find((t) => t.level === (this.deep(city)?.level ?? 0) + 1);
  }

  canDelve(faction: Id, city: Id, unit?: number): CommandResult {
    const e = this.engine;
    const cs = e.state.cities[city];
    if (!cs || cs.owner !== faction) return { ok: false, reason: "Drążyć można tylko pod własną osadą." };
    if (!this.of(faction)?.deeps) return { ok: false, reason: "Twój lud nie zna sztuki drążenia głębi." };
    if (!this.diggable(faction, city)) return { ok: false, reason: "Głębie wymagają skały: gór, wzgórz, śniegów lub skalnych pustkowi." };
    const next = this.nextTier(faction, city);
    if (!next) return { ok: false, reason: "Osiągnięto najniższy poziom głębi." };
    if (e.hasProject(faction, city, "delve")) return { ok: false, reason: "Górnicy już drążą." };
    if (cs.level < next.outpost) return { ok: false, reason: `Wymaga osady na poziomie ${next.outpost}: ${this.outpostName(faction, next.outpost)}.` };
    const builder = e.needBuilder(faction, city, unit, true);
    if (!builder.ok) return builder;
    if (!canAfford(e.state.factions[faction].resources, next.cost)) return { ok: false, reason: "Brak zasobów." };
    return { ok: true };
  }

  completeDelve(f: FactionState, p: Project) {
    const e = this.engine;
    const cs = e.state.cities[p.city];
    const tier = this.of(f.id)?.deeps?.tiers.find((t) => t.level === p.level);
    if (cs.owner !== f.id || !tier || (cs.deep?.level ?? 0) + 1 !== p.level) return;
    if (cs.deep) cs.deep.level = tier.level;
    else cs.deep = { level: tier.level, unrest: 0, stance: "steady" };
    const city = e.cityById.get(p.city)!;
    e.log(f.id, `Przebito się głębiej pod ${city.name}: ${tier.name}.`, city.region);
  }

  workplace(city: Id): Workplace | undefined {
    const tier = this.tier(city);
    const owner = this.engine.ownerOf(city);
    return tier && owner ? { city, building: DEEP_WORKPLACE, occupation: this.of(owner)?.deeps?.occupation, capacity: tier.jobs, filled: 0 } : undefined;
  }

  /** Monthly yield of the halls below, before the realm's yield bonuses. */
  output(city: Id, places: Workplace[]): ResourceBag {
    const tier = this.tier(city);
    const cs = this.engine.state.cities[city];
    if (!tier || !cs.owner) return {};
    const place = places.find((p) => p.city === city && p.building === DEEP_WORKPLACE);
    const staffing = place ? place.filled / place.capacity : 0;
    const rate = staffing * (this.of(cs.owner)!.deeps!.stances[cs.deep!.stance].output)
      * (1 + this.engine.bonus(cs.owner, "deepYield") + leaderBonus(this.engine.governor(city), "deeps"));
    return Object.fromEntries(Object.entries(tier.output).map(([id, n]) => [id, (n ?? 0) * rate]));
  }

  /** What moves the unrest under a town each month, one line per cause. */
  unrestLines(city: Id): { label: string; amount: number }[] {
    const tier = this.tier(city);
    const cs = this.engine.state.cities[city];
    if (!tier || !cs.owner) return [];
    const e = this.engine;
    const def = this.of(cs.owner)!.deeps!;
    const stance = def.stances[cs.deep!.stance];
    const lines = [{ label: `${tier.name}, ${stance.name.toLocaleLowerCase("pl")}`, amount: tier.unrest * stance.unrest }];
    const skill = e.bonus(cs.owner, "deepUnrest");
    if (skill) lines.push({ label: "Wiedza i obyczaje ludu", amount: Math.max(-.8, skill) * tier.unrest * stance.unrest });
    lines.push({ label: "Góra zasypia sama", amount: -def.calm.base });
    if (cs.buildings.includes(def.calm.ward) && !cs.suspendedBuildings?.includes(def.calm.ward))
      lines.push({ label: this.content.buildings.find((b) => b.id === def.calm.ward)?.name ?? "", amount: -def.calm.perWardLevel * e.buildingProfile(city, def.calm.ward).level });
    if (e.armiesAt(cs.owner, city).length) lines.push({ label: "Armia w osadzie", amount: -def.calm.army });
    const governor = leaderBonus(e.governor(city), "deeps");
    if (governor) lines.push({ label: "Gubernator zna sztolnie", amount: -Math.round(governor * 100) / 10 });
    return lines;
  }

  unrestChange(city: Id): number {
    return this.unrestLines(city).reduce((sum, line) => sum + line.amount, 0);
  }

  event(faction: Id, id: Id): Question | undefined {
    return this.of(faction)?.deeps?.events.find((ev) => ev.id === id) ?? this.estates.petition(faction, id)
      ?? this.warpath.event(faction, id) ?? this.earth.event(faction, id) ?? this.loa.def(faction)?.events.list.find((ev) => ev.id === id)
      ?? this.workshop.def(faction)?.events.list.find((ev) => ev.id === id);
  }

  monthly(faction: Id) {
    const e = this.engine;
    const f = e.state.factions[faction];
    if (f) {
      this.estates.monthly(f);
      this.warpath.monthly(f);
      this.earth.monthly(f);
      this.loa.monthly(f);
      this.workshop.monthly(f);
    }
    const def = this.of(faction)?.deeps;
    if (!f || !def) return;
    for (const city of e.owned(faction)) {
      const deep = this.deep(city);
      if (!deep || !this.tier(city)) continue;
      deep.unrest = Math.max(0, Math.min(100, Math.round((deep.unrest + this.unrestChange(city)) * 10) / 10));
      if (deep.quiet) {
        deep.quiet--;
        continue;
      }
      if (deep.unrest < def.threshold || f.notices?.some((n) => n.deep)) continue;
      const chance = deep.unrest >= 100 ? 1 : .12 + .5 * (deep.unrest - def.threshold) / (100 - def.threshold);
      if (nextRandom(e.state) < chance) this.stir(f, city, deep, def.events);
    }
  }

  private stir(f: FactionState, city: Id, deep: DeepState, events: DeepEventDef[]) {
    const e = this.engine;
    const pool = events.filter((ev) => ev.minLevel <= deep.level && !(ev.once && deep.seen?.includes(ev.id)));
    let roll = nextRandom(e.state) * pool.reduce((sum, ev) => sum + ev.weight, 0);
    const ev = pool.find((x) => (roll -= x.weight) < 0);
    if (!ev) return;
    deep.quiet = QUIET_MONTHS;
    if (ev.once) (deep.seen ??= []).push(ev.id);
    this.ask(f, city, ev);
  }

  /** What a town yields each month by its people's own custom: a charter, trophies or totems. */
  customOutput(city: Id): ResourceBag {
    const owner = this.engine.state.cities[city]?.owner;
    const race = owner ? this.of(owner) : undefined;
    return race?.warpath ? this.warpath.output(city) : race?.earth ? this.earth.output(city) : this.estates.output(city);
  }

  customName(faction: Id): string {
    const race = this.of(faction);
    return race?.warpath ? "Słupy trofeów" : race?.earth ? "Totemy żywiołów" : "Przywileje miejskie";
  }

  /** Now and then something comes up for the whole realm. `value`: where its meter stands. */
  stirRealm(f: FactionState, events: RealmEvents, memory: { quiet?: number; seen?: Id[] }, value: number) {
    const e = this.engine;
    if (memory.quiet) {
      memory.quiet--;
      return;
    }
    const capital = e.capitalCity(f.id);
    if (!capital || f.notices?.some((n) => n.deep) || nextRandom(e.state) >= events.chance) return;
    const pool = events.list.filter((ev) => !(ev.once && memory.seen?.includes(ev.id))
      && (ev.when === "low" ? value < events.low : ev.when === "high" ? value >= events.high : true));
    let roll = nextRandom(e.state) * pool.reduce((sum, ev) => sum + ev.weight, 0);
    const ev = pool.find((x) => (roll -= x.weight) < 0);
    if (!ev) return;
    memory.quiet = events.quietMonths;
    if (ev.once) (memory.seen ??= []).push(ev.id);
    this.ask(f, capital, ev);
  }

  /** Puts a question to the player; a computer realm answers at once with what it can afford. */
  ask(f: FactionState, city: Id, ev: Question) {
    if (f.id === this.engine.state.player) this.engine.wilds.notify(f, { title: ev.title, text: ev.text, lines: [], city, deep: ev.id });
    else this.resolve(f, city, ev, Math.max(0, ev.options.findIndex((o) => canAfford(f.resources, o.cost ?? {}))));
  }

  /** Chance (0..1) that a risky decision ends well, with the troops now in the town. */
  optionChance(faction: Id, city: Id, ev: Question, option: number): number {
    const risk = ev.options[option]?.risk;
    if (!risk) return 1;
    return Math.min(.95, risk.chance + (this.engine.armiesAt(faction, city).length ? risk.army ?? 0 : 0));
  }

  canChoose(faction: Id, ev: Question, option: number): CommandResult {
    const choice = ev.options[option];
    if (!choice) return { ok: false, reason: "Nie ma takiej decyzji." };
    // A way out is always open: with nothing affordable the last option comes free.
    const f = this.engine.state.factions[faction];
    if (canAfford(f.resources, choice.cost ?? {})) return { ok: true };
    const broke = ev.options.every((o) => !canAfford(f.resources, o.cost ?? {}));
    return broke && option === ev.options.length - 1 ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  private resolve(f: FactionState, city: Id, ev: Question, option: number): { text: string; lines: string[] } {
    const e = this.engine;
    const choice = ev.options[option];
    if (choice.cost && canAfford(f.resources, choice.cost)) addBag(f.resources, choice.cost, -1);
    const won = !choice.risk || nextRandom(e.state) < this.optionChance(f.id, city, ev, option);
    const outcome = won ? choice.success : choice.failure!;
    const lines = outcome.effects.flatMap((fx) => this.applyEffect(f, city, fx));
    const c = e.cityById.get(city)!;
    const place = this.estates.petition(f.id, ev.id) ? "Dwór" : this.warpath.event(f.id, ev.id) ? "Klany" : this.earth.event(f.id, ev.id) ? "Starsi" : `Głębie pod ${c.name}`;
    e.log(f.id, `${place}: ${ev.title}. ${choice.label}.`, c.region);
    return { text: outcome.text, lines };
  }

  private applyEffect(f: FactionState, city: Id, fx: DeepEffect): string[] {
    const e = this.engine;
    const cs = e.state.cities[city];
    switch (fx.kind) {
      case "unrest": {
        if (!cs.deep) return [];
        cs.deep.unrest = Math.max(0, Math.min(100, cs.deep.unrest + fx.amount));
        return [`${fx.amount > 0 ? "+" : ""}${fx.amount} niepokoju głębi`];
      }
      case "people": {
        // A negative share: people come to stay.
        const lost = fx.share < 0 ? -Math.ceil(cs.pop * -fx.share) : Math.min(cs.pop, Math.ceil(cs.pop * fx.share));
        cs.pop -= lost;
        return lost ? [`${lost > 0 ? "-" : "+"}${Math.abs(lost)} mieszkańców`] : [];
      }
      case "favour":
        return this.estates.shift(f, fx.estate, fx.amount);
      case "blood":
        return this.warpath.shiftBlood(f, fx.amount);
      case "glory":
        return this.warpath.shiftGlory(f, fx.amount);
      case "trophy":
        return this.warpath.addTrophy(f, fx.trophy);
      case "harmony":
        return this.earth.shift(f, fx.amount);
      case "loaFavor":
        return this.loa.shift(f, fx.amount);
      case "collapse":
        if (!cs.deep) return [];
        if (--cs.deep.level <= 0) delete cs.deep;
        return ["- Najniższy poziom głębi zawalił się"];
      default:
        return e.wilds.applyEffects(f, [fx], city);
    }
  }

  // ---------------------------------------------------------------- orders

  apply(cmd: RaceCommand): CommandResult {
    const e = this.engine;
    const f = e.state.factions[cmd.faction];
    switch (cmd.type) {
      case "warCry":
      case "warCustom":
      case "hangTrophy":
      case "takeTrophy":
      case "meltTrophy":
        return this.warpath.apply(cmd);
      case "holdRite":
      case "repeatRites":
      case "wayOfLife":
      case "raiseTotem":
        return this.earth.apply(cmd);
      case "chooseLoa":
      case "offerLoa":
      case "voodoo":
        return this.loa.apply(cmd);
      case "invent":
      case "reclaim":
        return this.workshop.apply(cmd);
    }
    if (cmd.type === "deepen") {
      const r = this.canDelve(cmd.faction, cmd.city, cmd.unit);
      if (!r.ok) return r;
      const tier = this.nextTier(cmd.faction, cmd.city)!;
      addBag(f.resources, tier.cost, -1);
      e.addBuildProject(f, "delve", cmd.city, e.buildDays(cmd.city, tier.days), { level: tier.level, paid: { ...tier.cost } }, cmd.unit, true);
      return r;
    }
    if (cmd.type === "deepStance") {
      const deep = this.deep(cmd.city);
      const stances = this.of(cmd.faction)?.deeps?.stances;
      if (e.ownerOf(cmd.city) !== cmd.faction || !deep || !stances || !Object.hasOwn(stances, cmd.stance))
        return { ok: false, reason: "Pod tą osadą nie ma głębi." };
      deep.stance = cmd.stance;
    } else if (cmd.type !== "leadClan" && cmd.type !== "deepChoice") {
      return this.estates.apply(cmd);
    } else if (cmd.type === "leadClan") {
      const r = this.canLeadClan(cmd.faction, cmd.clan);
      if (!r.ok) return r;
      // The first moot is free: the clans have already gathered for the coming war.
      if (f.clan) addBag(f.resources, this.of(cmd.faction)!.clans!.cost, -1);
      f.clan = { id: cmd.clan, since: e.state.tick };
      e.log(cmd.faction, `Radzie klanów przewodzi teraz ${this.clan(cmd.faction)!.name}.`);
    } else {
      const notice = f.notices?.find((n) => n.id === cmd.notice);
      const ev = notice?.deep ? this.event(cmd.faction, notice.deep) : undefined;
      if (!notice?.city || !ev) return { ok: false, reason: "Ta sprawa jest już zamknięta." };
      const lost = e.ownerOf(notice.city) !== cmd.faction;
      const r = this.canChoose(cmd.faction, ev, cmd.option);
      if (!r.ok) return r;
      f.notices = f.notices!.filter((n) => n !== notice);
      if (lost) return { ok: true };
      const outcome = this.resolve(f, notice.city, ev, cmd.option);
      e.wilds.notify(f, { title: ev.title, ...outcome, city: notice.city });
      // The answer follows its question, ahead of whatever else waits.
      f.notices.unshift(f.notices.pop()!);
    }
    f.income = e.monthlyBalance(cmd.faction).total;
    return { ok: true };
  }

  /** The AI calls its moot, keeps the deeps calm and digs on when it can afford to. True when it gave an order. */
  aiTurn(faction: Id): boolean {
    const e = this.engine;
    const race = this.of(faction);
    const f = e.state.factions[faction];
    if (race?.clans?.list.length && !f.clan) {
      const list = race.clans.list;
      this.apply({ type: "leadClan", faction, clan: list[Math.floor(nextRandom(e.state) * list.length)].id });
    }
    this.estates.aiTurn(faction);
    this.warpath.aiTurn(faction);
    this.earth.aiTurn(faction);
    this.loa.aiTurn(faction);
    this.workshop.aiTurn(faction);
    if (!race?.deeps) return false;
    for (const city of e.owned(faction)) {
      const deep = this.deep(city);
      if (deep) deep.stance = deep.unrest > race.deeps.threshold ? "careful" : "steady";
    }
    return e.owned(faction).some((city) => (this.deep(city)?.unrest ?? 0) < race.deeps!.threshold && this.canDelve(faction, city).ok
      && this.apply({ type: "deepen", faction, city }).ok);
  }
}
