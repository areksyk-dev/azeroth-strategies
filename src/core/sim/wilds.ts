import type { Id, ResourceBag } from "../data/types";
import { type DungeonDef, type MonsterDef, type WildEffect, type WildEventDef, type WildsDef } from "../data/wilds";
import { livingFoes } from "../data/spoils";
import { scoutDungeons } from "../data/raids";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { addBag, type FactionState, type Unit, type WildsState } from "./state";

/** Orders about the wilds. They go through Engine.apply like every other command. */
export type WildsCommand =
  /** The armies standing at a boss's lair attack it. */
  | { type: "slay"; faction: Id; monster: Id; unit?: number }
  /** An army standing at a bandit camp storms it. */
  | { type: "assault"; faction: Id; camp: Id; unit?: number }
  /** The player has read an event pop-up. */
  | { type: "dismiss"; faction: Id; notice: number };

const MAX_NOTICES = 12;
/** Computer realms send an army after a monster only this many days away. */
const AI_HUNT_DAYS = 240;
/** How many kinds of company a computer realm mixes, how many go in one army, and the gold it keeps for building. */
const AI_KINDS = 3;
const AI_COMPANIES = 12;
/** The army a realm wants even with nothing in its way: this much power for every town, up to a ceiling. */
const AI_ARMY_PER_TOWN = 400;
const AI_ARMY_CEILING = 8000;
/** An army that lost to a monster comes back only this much stronger, and forgets after this many days. */
const AI_LEARNED = 1.4;
const AI_MEMORY_DAYS = 1800;
const AI_WAR_CHEST = 70;
/** Every company costs upkeep: none is raised below this monthly surplus of gold. */
const AI_ARMY_INCOME = 1;
/** … unless it has this much saved. */
const AI_SAVINGS = 400;

/**
 * Monsters, events, dungeons and nomadic bandits. Pure logic over GameState.wilds and
 * the faction fields it owns (modifiers, notices); the Engine calls its hooks.
 */
export class WildsSystem {
  readonly def: WildsDef | undefined;
  readonly dungeons: DungeonDef[];
  readonly eventById: ReadonlyMap<Id, WildEventDef>;

  constructor(private readonly engine: Engine) {
    this.def = engine.content.wilds;
    // Content is shared by all worlds: only what lies in this world takes part.
    this.dungeons = scoutDungeons(engine.content).filter((d) => engine.cityById.has(d.city));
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

  /** Foes in their lairs at a city: the bosses, a pack, an elder once awake. */
  monstersAt(city: Id): MonsterDef[] {
    const here = this.engine.spoils.lairsAt(city);
    return here.length ? livingFoes(here, this.state, this.engine.content.spoils?.rules) : [];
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

  /** The battle decides: a weaker army may try, and its enemy keeps the wounds. */
  canSlay(faction: Id, monsterId: Id, unit?: number): CommandResult {
    const def = this.engine.spoils.foeById.get(monsterId);
    const m = def && this.monstersAt(def.city).find((x) => x.id === monsterId);
    if (!m) return { ok: false, reason: "Tego potwora już nie ma." };
    if (!this.armyAt(faction, m.city, unit)?.companies?.length) return { ok: false, reason: "Armia musi stać w tym miejscu." };
    if (faction === this.engine.state.player && this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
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
        const m = this.monstersAt(e.spoils.foeById.get(cmd.monster)!.city).find((x) => x.id === cmd.monster)!;
        // Every army standing there joins, unless one was named.
        const armies = e.armiesAt(cmd.faction, m.city).filter((u) => cmd.unit === undefined || u.id === cmd.unit);
        return e.war.fightFoe(armies, m, false) ? { ok: true } : { ok: false, reason: "Armia nie ma kim walczyć." };
      }
      case "assault": {
        const r = this.canAssault(cmd.faction, cmd.camp, cmd.unit);
        if (!r.ok) return r;
        this.engine.war.assaultCamp(this.armyAt(cmd.faction, this.state.camps[cmd.camp].city, cmd.unit)!, cmd.camp);
        return { ok: true };
      }
      case "dismiss": {
        // What stirs in the deeps wants an answer.
        if (f.notices?.some((n) => n.id === cmd.notice && n.deep && e.ownerOf(n.city ?? "") === cmd.faction)) return { ok: false, reason: "Ta sprawa wymaga decyzji." };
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
    return !!e.state.factions[fid] && this.aiHunt(fid);
  }

  /** The foes in the way of a computer realm: in its own towns or on free land next to them, hostile first, weakest first. */
  aiPrey(fid: Id): MonsterDef[] {
    const e = this.engine;
    const own = new Set(e.owned(fid));
    const near = (city: Id) => own.has(city) || (e.ownerOf(city) === null && e.graph.neighbours(city).some((n) => own.has(n.to)));
    return e.spoils.living().filter((m) => near(m.city)).sort((a, b) => Number(b.hostile) - Number(a.hostile) || a.strength - b.strength || a.id.localeCompare(b.id));
  }

  /** The power a computer realm wants to bring against a foe: a margin over it, and more if it has already lost there. */
  private aiNeed(fid: Id, m: MonsterDef) {
    const e = this.engine, memory = e.state.ai?.[fid]?.beaten?.[m.id];
    const learned = memory && e.state.tick - memory.tick < AI_MEMORY_DAYS ? memory.power * AI_LEARNED : 0;
    return Math.max(m.strength * (e.content.spoils?.rules.aiMargin ?? 1.25), learned);
  }

  /** Clears the way for its settlers: fights what its armies can surely beat, and keeps raising them. */
  private aiHunt(fid: Id): boolean {
    // At war the armies have other work.
    if (this.engine.diplomacy.wars().some((w) => this.engine.diplomacy.sideOf(w, fid))) return this.aiMuster(fid, AI_ARMY_CEILING);
    const e = this.engine;
    const prey = this.aiPrey(fid);
    const powerAt = (city: Id) => e.armiesAt(fid, city).reduce((a, u) => a + e.armyPower(u), 0);
    for (const m of prey) if (powerAt(m.city) >= this.aiNeed(fid, m) && e.apply({ type: "slay", faction: fid, monster: m.id }).ok) return true;
    for (const m of prey) if (this.aiSendArmy(fid, m.city, this.aiNeed(fid, m))) return true;
    // The easiest thing still in the way sets the size of the army, within what a realm can raise.
    const easiest = prey.reduce((best, m) => Math.min(best, this.aiNeed(fid, m)), Infinity);
    const standing = Math.min(AI_ARMY_CEILING, AI_ARMY_PER_TOWN * e.owned(fid).length);
    return this.aiMuster(fid, Math.max(standing, easiest <= AI_ARMY_CEILING ? easiest : 0));
  }

  /**
   * The standing army: a barracks in the capital, then company after company as the treasury allows,
   * more barracks when the military limit is reached, then better training.
   */
  private aiMuster(fid: Id, need: number): boolean {
    const e = this.engine, f = e.state.factions[fid];
    const armies = e.unitsOf(fid).filter((u) => u.kind === "army" && !u.contract && !u.lent);
    const idle = armies.filter((u) => !u.leg && !u.route.length && !u.inRaid);
    const total = armies.reduce((a, u) => a + e.armyPower(u), 0);
    const hall = e.races.building(fid, "barracks");
    const home = e.owned(fid).find((c) => e.state.cities[c].buildings.includes(hall)) ?? e.capitalCity(fid);
    if (!home) return false;
    if (!e.state.cities[home].buildings.includes(hall))
      return !e.hasProject(fid, home) && e.apply({ type: "build", faction: fid, city: home, building: hall }).ok;
    // Tired and scattered troops go home first, where their ranks fill again.
    const away = idle.find((u) => u.at !== home && (e.ownerOf(u.at) !== fid || armies.length > 1));
    if (away) return e.apply({ type: "move", faction: fid, unit: away.id, city: home }).ok;
    // At home they fall in behind the strongest, as far as one general can lead them.
    const camp = idle.filter((u) => u.at === home).sort((a, b) => e.armyPower(b) - e.armyPower(a) || a.id - b.id);
    for (const u of camp.slice(1)) for (let slot = 0; slot < (u.companies?.length ?? 0); slot++)
      if (e.apply({ type: "transferCompanies", faction: fid, source: u.id, target: camp[0].id, slots: [slot] }).ok) return true;
    const here = camp[0];
    if (f.projects.some((p) => p.kind === "company")) return false;
    if (total >= need || ((e.monthlyBalance(fid).total.gold ?? 0) < AI_ARMY_INCOME && (f.resources.gold ?? 0) < AI_SAVINGS)) return false;
    if ((f.resources.gold ?? 0) < AI_WAR_CHEST) return false;
    const military = e.militaryCapacity(fid);
    if (military.used < military.limit) {
      const room = here && (here.companies?.length ?? 0) < AI_COMPANIES ? here.id : undefined;
      // Whatever its people can raise here, a few kinds taken in turn.
      const roster = e.recruitableCompanies(fid).filter((c) => e.canRecruitCompany(fid, home, c.id).ok).slice(0, AI_KINDS);
      const turn = (here?.companies?.length ?? 0) % Math.max(1, roster.length);
      for (const company of [...roster.slice(turn), ...roster.slice(0, turn)]) {
        if (room !== undefined && e.apply({ type: "recruitCompany", faction: fid, city: home, company: company.id, army: room }).ok) return true;
        if (e.apply({ type: "recruitCompany", faction: fid, city: home, company: company.id }).ok) return true;
      }
    } else {
      // The limit grows with barracks: one more, or a better one.
      for (const city of e.owned(fid)) {
        if (e.hasProject(fid, city)) continue;
        if (e.apply({ type: "upgradeBuilding", faction: fid, city, building: hall }).ok) return true;
        if (!e.state.cities[city].buildings.includes(hall) && e.apply({ type: "build", faction: fid, city, building: hall }).ok) return true;
      }
    }
    if (here) for (let slot = 0; slot < (here.companies?.length ?? 0); slot++)
      if (e.apply({ type: "trainCompany", faction: fid, army: here.id, slot }).ok) return true;
    return false;
  }

  /** Sends the nearest idle armies standing together, if they have at least this power, to the city. */
  private aiSendArmy(fid: Id, city: Id, power: number): boolean {
    const e = this.engine;
    // Already there or on the way.
    if (e.unitsOf(fid).some((u) => u.kind === "army" && (u.leg?.to === city || u.route.at(-1) === city))) return false;
    const camps = new Map<Id, Unit[]>();
    for (const u of e.unitsOf(fid)) if (u.kind === "army" && !u.leg && !u.route.length && !u.inRaid && u.at !== city) camps.set(u.at, [...(camps.get(u.at) ?? []), u]);
    let best: Unit[] | undefined, bestDays = Infinity;
    for (const [at, units] of camps) {
      if (units.reduce((a, u) => a + e.armyPower(u), 0) < power) continue;
      const path = e.borders.path(units[0], at, city), days = path?.days ?? Infinity;
      // Nor is it worth walking into something red and stronger on the way.
      const here = units.reduce((a, u) => a + e.armyPower(u), 0);
      if (path?.cities.slice(1, -1).some((c) => (this.hostileAt(c)?.strength ?? 0) > here)) continue;
      // Monsters are not worth a quarrel with a neighbour.
      if (!path || e.borders.crossing(fid, path.cities.slice(1)).trespass.length) continue;
      if (days < bestDays) { best = units; bestDays = days; }
    }
    if (!best || bestDays > AI_HUNT_DAYS) return false;
    for (const u of best) e.orderMove(u, city);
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
        const tech = e.research.technology(f.id, fx.id);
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

  notify(f: FactionState, n: { title: string; text: string; lines: string[]; city?: Id; button?: string; battle?: number; seaBattle?: number; deep?: Id }) {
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
