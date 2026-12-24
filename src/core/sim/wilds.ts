import type { Id, ResourceBag } from "../data/types";
import { type DungeonDef, type MonsterDef, type WildEffect, type WildEventDef, type WildsDef } from "../data/wilds";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { addBag, type FactionState, type Unit, type WildsState } from "./state";

/** Orders about the wilds. They go through Engine.apply like every other command. */
export type WildsCommand =
  /** An army standing at the monster's city slays it. */
  | { type: "slay"; faction: Id; monster: Id; unit?: number }
  /** An army standing at a bandit camp storms it. */
  | { type: "assault"; faction: Id; camp: Id; unit?: number }
  /** The player has read an event pop-up. */
  | { type: "dismiss"; faction: Id; notice: number };

const MAX_NOTICES = 12;
/** Computer realms send an army after a monster only this many days away. */
const AI_HUNT_DAYS = 120;

/**
 * Monsters, events, dungeons and nomadic bandits. Pure logic over GameState.wilds and
 * the faction fields it owns (modifiers, notices); the Engine calls its hooks.
 */
export class WildsSystem {
  readonly def: WildsDef | undefined;
  readonly monsters: MonsterDef[];
  readonly dungeons: DungeonDef[];
  readonly eventById: ReadonlyMap<Id, WildEventDef>;

  constructor(private readonly engine: Engine) {
    this.def = engine.content.wilds;
    // Content is shared by all worlds: only what lies in this world takes part.
    this.monsters = (this.def?.monsters ?? []).filter((m) => engine.cityById.has(m.city));
    this.dungeons = (this.def?.dungeons ?? []).filter((d) => engine.cityById.has(d.city));
    this.eventById = new Map(this.def?.events.map((e) => [e.id, e]));
  }

  get state(): WildsState {
    const s = this.engine.state;
    return (s.wilds ??= { slain: [], camps: {}, plundered: {}, deposits: {} });
  }

  /** New game (or a save from before the wilds): set up the camps of nomadic factions. */
  initialize() {
    const wilds = this.state;
    for (const f of this.engine.scenario.factions) {
      if (!f.nomadic || wilds.camps[f.id] || !this.engine.cityById.has(f.nomadic.camp)) continue;
      const rules = this.def?.bandits;
      wilds.camps[f.id] = { city: f.nomadic.camp, strength: rules?.campStrength ?? 720, raiders: rules?.raiderStrength ?? 360, nextRaid: (rules?.raidEveryMonths ?? 4) + 2 };
    }
  }

  // ------------------------------------------------------------- queries

  monstersAt(city: Id): MonsterDef[] {
    const slain = this.state.slain;
    return this.monsters.filter((m) => m.city === city && !slain.includes(m.id));
  }

  hostileAt(city: Id) {
    return this.monstersAt(city).find((m) => m.hostile);
  }

  /** The nomadic faction camping at a city, if any. */
  campAt(city: Id): { faction: Id; city: Id; strength: number; raiders: number } | undefined {
    for (const [faction, camp] of Object.entries(this.state.camps)) if (camp.city === city) return { faction, ...camp };
    return undefined;
  }

  dungeonAt(city: Id) {
    return this.dungeons.find((d) => d.city === city);
  }

  /** Output share of a plundered town (1 = untouched). */
  outputShare(city: Id) {
    return this.state.plundered[city] ? this.def?.bandits.plunderOutput ?? 0.5 : 1;
  }

  /** Extra deposits found by events in a city. */
  extraDeposits(city: Id): ResourceBag | undefined {
    return this.engine.state.wilds?.deposits[city];
  }

  /** Strongest army of the faction standing at the city (or the one asked for). */
  private armyAt(faction: Id, city: Id, only?: number): Unit | undefined {
    const armies = this.engine.armiesAt(faction, city).filter((u) => only === undefined || u.id === only);
    return armies.sort((a, b) => this.engine.armyPower(b) - this.engine.armyPower(a))[0];
  }

  canSlay(faction: Id, monsterId: Id, unit?: number): CommandResult {
    const m = this.monsters.find((x) => x.id === monsterId);
    if (!m || this.state.slain.includes(m.id)) return { ok: false, reason: "Tego potwora już nie ma." };
    const army = this.armyAt(faction, m.city, unit);
    if (!army) return { ok: false, reason: "Armia musi stać w tym miejscu." };
    const power = this.engine.armyPower(army);
    if (power < m.strength) return { ok: false, reason: `Za słaba armia: ${power} / ${m.strength}.` };
    return { ok: true };
  }

  canAssault(faction: Id, campFaction: Id, unit?: number): CommandResult {
    const camp = this.state.camps[campFaction];
    if (!camp) return { ok: false, reason: "Tego obozu już nie ma." };
    if (campFaction === faction) return { ok: false, reason: "To Twój obóz." };
    const army = this.armyAt(faction, camp.city, unit);
    if (!army) return { ok: false, reason: "Armia musi stać przy obozie." };
    if (this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    // The battle decides: a weaker army may still win with good ground and a good plan.
    return { ok: true };
  }

  /** Defenders of a camp: its garrison, plus the band when it is at home. */
  campDefence(campFaction: Id) {
    const camp = this.state.camps[campFaction];
    if (!camp) return 0;
    const out = this.engine.state.units.some((u) => u.faction === campFaction && u.kind === "raiders");
    return camp.strength + (out ? 0 : camp.raiders);
  }

  // ------------------------------------------------------------- orders

  apply(cmd: WildsCommand): CommandResult {
    const e = this.engine;
    const f = e.state.factions[cmd.faction];
    if (!f) return { ok: false, reason: "Nieznana frakcja." };
    switch (cmd.type) {
      case "slay": {
        const r = this.canSlay(cmd.faction, cmd.monster, cmd.unit);
        if (!r.ok) return r;
        const m = this.monsters.find((x) => x.id === cmd.monster)!;
        const city = e.cityById.get(m.city)!;
        this.state.slain.push(m.id);
        const army = this.armyAt(cmd.faction, m.city, cmd.unit);
        const general = army && e.unitLeader(army);
        if (general) general.xp = (general.xp ?? 0) + 8;
        e.log(cmd.faction, `Pokonano potwora: ${m.name} (${city.name}).`, city.region);
        const chance = this.def?.slayEventChance ?? 0.5;
        if (m.events.length && nextRandom(e.state) < chance) {
          const ev = this.eventById.get(m.events[Math.floor(nextRandom(e.state) * m.events.length)]);
          if (ev) this.fire(f, ev, m.city, army);
        }
        return { ok: true };
      }
      case "assault": {
        const r = this.canAssault(cmd.faction, cmd.camp, cmd.unit);
        if (!r.ok) return r;
        this.engine.war.assaultCamp(this.armyAt(cmd.faction, this.state.camps[cmd.camp].city, cmd.unit)!, cmd.camp);
        return { ok: true };
      }
      case "dismiss": {
        f.notices = (f.notices ?? []).filter((n) => n.id !== cmd.notice);
        return { ok: true };
      }
    }
  }

  // ------------------------------------------------------------- AI

  /**
   * A computer realm's turn in the wilds: slay monsters its armies can beat and send an idle army after
   * the nearest such monster near its lands. Gives at most one order; true when it did.
   */
  aiTurn(fid: Id): boolean {
    const e = this.engine;
    const f = e.state.factions[fid];
    if (!f) return false;
    const live = this.monsters.filter((m) => !this.state.slain.includes(m.id));
    for (const m of live) if (this.canSlay(fid, m.id).ok && e.apply({ type: "slay", faction: fid, monster: m.id }).ok) return true;
    // Hunt: monsters in its own towns or in free towns next to them, hostile ones first.
    const own = new Set(e.owned(fid));
    const near = (city: Id) => own.has(city) || (e.ownerOf(city) === null && e.graph.neighbours(city).some((n) => own.has(n.to)));
    const prey = live.filter((m) => near(m.city)).sort((a, b) => Number(b.hostile) - Number(a.hostile) || a.strength - b.strength || a.id.localeCompare(b.id));
    for (const m of prey) if (this.aiSendArmy(fid, m.city, m.strength)) return true;
    return false;
  }

  /** Sends the nearest idle army of at least this power to the city. */
  private aiSendArmy(fid: Id, city: Id, power: number): boolean {
    const e = this.engine;
    // Already there or on the way.
    if (e.unitsOf(fid).some((u) => u.kind === "army" && (u.leg?.to === city || u.route.at(-1) === city))) return false;
    let best: Unit | undefined, bestDays = Infinity;
    for (const u of e.unitsOf(fid)) {
      if (u.kind !== "army" || u.leg || u.route.length || u.at === city || e.armyPower(u) < power) continue;
      const days = e.graph.path(u.at, city)?.days ?? Infinity;
      if (days < bestDays) { best = u; bestDays = days; }
    }
    if (!best || bestDays > AI_HUNT_DAYS) return false;
    e.orderMove(best, city);
    return true;
  }

  // ------------------------------------------------------------- hooks

  /** A scout party surveyed a city: dungeons there are found, an event may happen. Returns text for the log. */
  onSurvey(u: Unit, city: Id): string {
    const e = this.engine;
    const f = e.state.factions[u.faction];
    let text = e.delves.onSurvey(f, city);
    const pool = this.def?.surveyEvents ?? [];
    if (pool.length && nextRandom(e.state) < (this.def?.surveyEventChance ?? 0)) {
      const ev = this.eventById.get(pool[Math.floor(nextRandom(e.state) * pool.length)]);
      if (ev) {
        this.fire(f, ev, city, u);
        text += ` Wydarzenie: ${ev.title}.`;
      }
    }
    return text;
  }

  /** Every month: event bonuses run out, plundered towns recover, bandits raid. */
  monthly() {
    const e = this.engine;
    for (const fid of e.state.factionOrder) {
      const f = e.state.factions[fid];
      if (!f.modifiers?.length) continue;
      for (const m of f.modifiers) m.monthsLeft--;
      f.modifiers = f.modifiers.filter((m) => m.monthsLeft > 0);
    }
    const plundered = this.state.plundered;
    for (const c of Object.keys(plundered)) if (--plundered[c] <= 0) delete plundered[c];
    for (const fid of e.state.factionOrder) this.banditMonth(fid);
  }

  /** Income lines of running event bonuses. */
  incomeLines(faction: Id) {
    return (this.engine.state.factions[faction]?.modifiers ?? []).map((m) => ({ label: `Wydarzenie: ${m.name} (${m.monthsLeft} mies.)`, bag: m.income }));
  }

  // ------------------------------------------------------------- bandits

  private banditMonth(fid: Id) {
    const e = this.engine;
    const camp = this.state.camps[fid];
    if (!camp) return;
    if (e.state.units.some((u) => u.faction === fid && u.kind === "raiders")) return;
    if (--camp.nextRaid > 0) return;
    const rules = this.def?.bandits;
    camp.nextRaid = rules?.raidEveryMonths ?? 4;
    let targets = this.raidTargets(fid);
    if (!targets.length) return;
    // Paid to strike someone: their towns first.
    const hired = e.diplomacy.takeHire(fid);
    const paid = hired ? targets.filter((c) => e.ownerOf(c) === hired) : [];
    if (paid.length) targets = paid;
    // Richer towns tempt more: weight by outpost level.
    const total = targets.reduce((a, c) => a + e.state.cities[c].level, 0);
    let roll = nextRandom(e.state) * total;
    let target = targets[targets.length - 1];
    for (const c of targets) if ((roll -= e.state.cities[c].level) < 0) { target = c; break; }
    const name = e.scenario.factions.find((x) => x.id === fid)?.name ?? "Bandyci";
    const band: Unit = { id: e.state.nextId++, faction: fid, kind: "raiders", name: `Banda: ${name}`, at: camp.city, route: [], raid: { target, home: camp.city, strength: camp.raiders } };
    e.state.units.push(band);
    e.orderMove(band, target);
    const victim = e.ownerOf(target);
    const c = e.cityById.get(target)!;
    if (victim && victim === e.state.player && e.seen(victim).has(camp.city)) e.log(victim, `Zwiadowcy donoszą: ${band.name} wyrusza z obozu na ${c.name}.`, c.region);
  }

  /** Held towns of other factions within reach of the camp. */
  raidTargets(fid: Id): Id[] {
    const e = this.engine;
    const camp = this.state.camps[fid];
    if (!camp) return [];
    const range = this.def?.bandits.raidRange ?? 3;
    const dist = new Map<Id, number>([[camp.city, 0]]);
    const queue = [camp.city];
    for (let i = 0; i < queue.length; i++) {
      const d = dist.get(queue[i])!;
      if (d >= range) continue;
      for (const edge of e.graph.neighbours(queue[i])) if (!dist.has(edge.to)) (dist.set(edge.to, d + 1), queue.push(edge.to));
    }
    return queue.filter((c) => c !== camp.city && e.ownerOf(c) && e.ownerOf(c) !== fid && !e.isImpassable(c) && !e.diplomacy.spared(fid, c)).sort();
  }

  /** A raiding band reached a town: the target, or home with the loot. Returns true when the unit is gone. */
  onArrive(u: Unit): boolean {
    const e = this.engine;
    const raid = u.raid;
    if (!raid) return false;
    if (raid.back) {
      if (u.at !== raid.home) return false;
      const f = e.state.factions[u.faction];
      if (raid.loot && f) addBag(f.resources, raid.loot);
      const camp = this.state.camps[u.faction];
      if (camp && raid.loot && Object.keys(raid.loot).length) camp.raiders += this.def?.bandits.growth ?? 0;
      e.state.units = e.state.units.filter((x) => x !== u);
      return true;
    }
    if (u.at !== raid.target) return false;
    const victim = e.ownerOf(u.at);
    const c = e.cityById.get(u.at)!;
    if (!victim || victim === u.faction) {
      raid.back = true;
      e.orderMove(u, raid.home);
      return false;
    }
    // Armies standing in the town have already fought the band (see WarSystem): it got through.
    const rules = this.def?.bandits;
    const vf = e.state.factions[victim];
    const loot: ResourceBag = {};
    for (const res of ["gold", "food"]) {
      const take = Math.min(rules?.lootCap ?? 50, Math.floor(Math.max(0, vf.resources[res] ?? 0) * (rules?.lootShare ?? 0.15)));
      if (take > 0) {
        vf.resources[res] -= take;
        loot[res] = take;
      }
    }
    raid.loot = loot;
    this.state.plundered[u.at] = rules?.plunderMonths ?? 3;
    const lost = this.bagText(loot, -1);
    e.log(victim, `${u.name} splądrowała ${c.name}${lost.length ? `: ${lost.join(", ")}` : ""}.`, c.region);
    if (victim === e.state.player)
      this.notify(vf, { title: `Napad na ${c.name}`, text: `${u.name} spadła na ${c.name} jak burza: spalone stodoły, rozbite skrzynie, uprowadzone konie. Zanim straż zdążyła się zebrać, bandyci znikli na drodze do obozu.`, lines: [...lost, `${c.name} pracuje na ${Math.round((rules?.plunderOutput ?? 0.5) * 100)}% przez ${rules?.plunderMonths ?? 3} mies.`, "Armia stojąca w mieście odeprze następny napad, jeśli dorówna mocy bandy."], city: u.at, button: "Zapłacą za to" });
    raid.back = true;
    e.orderMove(u, raid.home);
    return false;
  }

  // ------------------------------------------------------------- events

  /** Runs an event for a faction: effects now, a pop-up for the player. */
  fire(f: FactionState, ev: WildEventDef, city: Id, party?: Unit) {
    const lines = this.applyEffects(f, ev.effects, city, party);
    const c = this.engine.cityById.get(city);
    this.engine.log(f.id, `Wydarzenie: ${ev.title}${c ? ` (${c.name})` : ""}.`, c?.region);
    this.notify(f, { title: ev.title, text: ev.text, lines, city, button: ev.button });
  }

  applyEffects(f: FactionState, effects: WildEffect[], city: Id, party?: Unit): string[] {
    const e = this.engine;
    const lines: string[] = [];
    for (const fx of effects) {
      if (fx.kind === "resources") {
        addBag(f.resources, fx.bag);
        for (const k of Object.keys(fx.bag)) if (f.resources[k] < 0 && k !== "gold") f.resources[k] = 0;
        lines.push(...this.bagText(fx.bag));
      } else if (fx.kind === "deposit") {
        const extra = (this.state.deposits[city] ??= {});
        addBag(extra as Record<Id, number>, fx.bag);
        lines.push(`Nowe złoże w ${e.cityById.get(city)?.name ?? city}: ${this.bagText(fx.bag).join(", ")}`);
      } else if (fx.kind === "modifier") {
        (f.modifiers ??= []).push({ name: fx.name, income: fx.income, monthsLeft: fx.months });
        lines.push(`${fx.name}: ${this.bagText(fx.income).map((t) => `${t}/mies.`).join(", ")} przez ${fx.months} mies.`);
      } else if (fx.kind === "tech") {
        const tech = e.research.byId.get(fx.id);
        if (tech && !f.research?.completed.includes(fx.id)) {
          e.research.discover(f, fx.id);
          lines.push(`Nowa technologia do zbadania: ${tech.name}`);
        }
      } else if (fx.kind === "xp") {
        const leader = party && e.unitLeader(party);
        if (leader) {
          leader.xp = (leader.xp ?? 0) + fx.amount;
          lines.push(`${leader.name}: +${fx.amount} doświadczenia`);
        }
      }
    }
    return lines;
  }

  /** A camp taken in battle: its hoard goes to the victors, its bands scatter. */
  campFalls(faction: Id, campFaction: Id, army?: Unit) {
    const e = this.engine;
    const f = e.state.factions[faction];
    const camp = this.state.camps[campFaction];
    if (!camp || !f) return;
    const city = e.cityById.get(camp.city)!;
    const bandits = e.state.factions[campFaction];
    const name = e.scenario.factions.find((x) => x.id === campFaction)?.name ?? campFaction;
    const hoard: ResourceBag = { gold: Math.floor(bandits?.resources.gold ?? 0), food: Math.floor(bandits?.resources.food ?? 0) };
    if (bandits) {
      bandits.resources.gold = 0;
      bandits.resources.food = 0;
    }
    addBag(f.resources, hoard);
    delete this.state.camps[campFaction];
    e.state.units = e.state.units.filter((u) => !(u.faction === campFaction && u.kind === "raiders"));
    const general = army && e.unitLeader(army);
    if (general) general.xp = (general.xp ?? 0) + 15;
    e.log(faction, `Zniszczono obóz: ${name} (${city.name}). Łupy: ${this.bagText(hoard).join(", ") || "brak"}.`, city.region);
    const ev = this.def?.bandits.campEvent ? this.eventById.get(this.def.bandits.campEvent) : undefined;
    if (ev) this.fire(f, ev, camp.city, army);
  }

  /** A band beaten in battle breaks up; its camp recruits fewer for the next raid. */
  bandBroken(u: Unit) {
    const e = this.engine;
    const camp = this.state.camps[u.faction];
    if (camp) camp.raiders = Math.max(this.def?.bandits.raiderStrength ?? 240, Math.round(camp.raiders * 0.7));
    e.state.units = e.state.units.filter((x) => x !== u);
  }

  notify(f: FactionState, n: { title: string; text: string; lines: string[]; city?: Id; button?: string; battle?: number }) {
    const e = this.engine;
    if (f.id !== e.state.player) return;
    const list = (f.notices ??= []);
    list.push({ id: e.state.nextId++, date: { ...e.state.date }, ...n });
    if (list.length > MAX_NOTICES) list.splice(0, list.length - MAX_NOTICES);
  }

  bagText(bag: ResourceBag, mul = 1): string[] {
    const names = new Map(this.engine.content.resources.map((r) => [r.id, r.name]));
    return Object.entries(bag).filter(([, v]) => v).map(([k, v]) => {
      const n = Math.round((v ?? 0) * mul);
      return `${n > 0 ? "+" : ""}${n} ${names.get(k) ?? k}`;
    });
  }
}
