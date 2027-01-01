import { regionCenter } from "../geo/geometry";
import type { PowersDef, PowerTask } from "../data/powers";
import type { Id, ResourceBag } from "../data/types";
import type { CommandResult, Engine } from "./engine";
import type { Stance } from "./awakening";
import { nextRandom } from "./engine";
import { RESEARCH_FIELDS } from "../data/research";
import { addBag, canAfford, type Unit } from "./state";

/** What the player's realm has with one power. */
export interface PowerState {
  trust: number;
  /** The task taken up, with the count it is measured from. */
  task?: { from: number };
  /** Tasks done so far: picks the next one. */
  done: number;
  /** A demand waiting for an answer. */
  demand?: Demand;
  /** Months until the next demand. */
  wait: number;
  /** Months of repayment left on a loan. */
  loan?: number;
  /** Months before the power's help can come again. */
  rest?: number;
  /** Great tasks done, and the one under way. */
  great?: number;
  greatTask?: { from: number };
  /** Months until the agents are ready; 0: they wait for the word. */
  coup?: number;
  /** The coup has begun: their gates are open to us. */
  struck?: boolean;
}

export interface Demand { kind: "tribute" | "withdraw"; gold?: number; city?: Id; months: number }

export type PowerAct = "accept" | "complete" | "pay" | "refuse" | "loan" | "hire" | "unique"
  | "greatAccept" | "greatComplete" | "inherit" | "coup" | "strike"
  | "submit" | "tribute" | "resist" | "side";
export type PowerCommand = { type: "power"; faction: Id; power: Id; act: PowerAct };

const STANCES: Partial<Record<PowerAct, Stance>> = { submit: "vassal", tribute: "tribute", resist: "resist" };

/** Trust, tasks, favours, demands and punitive expeditions between the sleeping powers and the player. */
export class PowerSystem {
  constructor(private engine: Engine) {}

  get def(): PowersDef | undefined { return this.engine.content.powers; }

  private profile(power: Id) { return this.engine.scenario.factions.find((f) => f.id === power)?.profile ?? ""; }
  private info(power: Id) { return this.def?.powers[this.profile(power)]; }
  private name(power: Id) { return this.engine.scenario.factions.find((f) => f.id === power)?.name ?? power; }

  /** The powers the player deals with: standing, and met (their own people's power is always known). */
  known(): Id[] {
    const e = this.engine, me = e.state.player;
    if (!this.def) return [];
    return e.scenario.factions.filter((f) => f.sleeping && this.info(f.id) && e.owned(f.id).length
      && (f.sleeping.heir === me || e.diplomacy.contact(me, f.id))).map((f) => f.id);
  }

  /** The state with a power, made on first use. */
  with(power: Id): PowerState {
    const all = (this.engine.state.powers ??= {});
    return (all[power] ??= this.fresh(power));
  }

  /** The state without creating it (for views). */
  peek(power: Id): PowerState { return this.engine.state.powers?.[power] ?? this.fresh(power); }

  private fresh(power: Id): PowerState {
    const e = this.engine, rules = this.def!.rules, me = e.state.player;
    const def = e.scenario.factions.find((f) => f.id === power);
    const kin = def?.sleeping?.heir === me, bloc = e.diplomacy.bloc(power) === e.diplomacy.bloc(me);
    return { trust: kin ? rules.startTrust.heir : bloc ? rules.startTrust.bloc : rules.startTrust.other, done: 0, wait: rules.demand.first };
  }

  private change(power: Id, by: number) {
    const s = this.with(power);
    s.trust = Math.max(0, Math.min(100, s.trust + by));
  }

  /** The task on offer or under way, grown by the rounds already done. */
  task(power: Id): PowerTask | undefined {
    const tasks = this.info(power)?.tasks;
    if (!tasks?.length) return undefined;
    const done = this.peek(power).done, grow = 1 + this.def!.rules.repeatGrowth * Math.floor(done / tasks.length);
    const t = tasks[done % tasks.length];
    const scale = (bag: ResourceBag) => Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, Math.round(v! * grow)]));
    const amount = typeof t.amount !== "number" ? scale(t.amount) : t.kind === "outpost" ? t.amount : Math.round(t.amount * grow);
    return { ...t, amount, reward: scale(t.reward) };
  }

  /** The great task on offer or under way, until all are done. */
  greatTask(power: Id): PowerTask | undefined {
    return this.def?.rules.succession.great[this.peek(power).great ?? 0];
  }

  greatProgress(power: Id): { have: number; need: number } | undefined {
    const t = this.greatTask(power), taken = this.peek(power).greatTask;
    return t && taken ? this.count(t, taken.from) : undefined;
  }

  /** What a counting task reads right now. */
  private measure(kind: PowerTask["kind"]): number {
    const e = this.engine, me = e.state.player;
    if (kind === "slay") return e.state.wilds?.slain.length ?? 0;
    if (kind === "towns") return e.owned(me).length;
    if (kind === "outpost") return Math.max(0, ...e.owned(me).map((c) => e.state.cities[c].level));
    if (kind === "power") return e.unitsOf(me).filter((u) => u.kind === "army" && !u.lent && !u.contract).reduce((a, u) => a + e.armyPower(u), 0);
    return 0;
  }

  /** How far the task under way has got. */
  progress(power: Id): { have: number; need: number } | undefined {
    const t = this.task(power), taken = this.peek(power).task;
    if (!t || !taken || typeof t.amount !== "number") return undefined;
    return this.count(t, taken.from);
  }

  private count(t: PowerTask, from: number) {
    const now = this.measure(t.kind);
    return { have: t.kind === "slay" || t.kind === "towns" ? Math.max(0, now - from) : now, need: t.amount as number };
  }

  /** The seat the power began with: taking it is taking the power. */
  private seat(power: Id): Id {
    return regionCenter(this.engine.world, this.engine.scenario.factions.find((f) => f.id === power)!.capital!)!.id;
  }

  private heir(power: Id) { return this.engine.scenario.factions.find((f) => f.id === power)?.sleeping?.heir === this.engine.state.player; }

  private hosts(power: Id) { return this.engine.unitsOf(power).filter((u) => u.kind === "army"); }

  /** War on a power needs far more soldiers than it has, unless our agents have opened the way. */
  mayAttack(power: Id): CommandResult {
    const force = this.def?.rules.succession.conquest.force;
    if (force === undefined || this.peek(power).struck) return { ok: true };
    const need = Math.ceil(force * this.hosts(power).reduce((a, u) => a + this.engine.armyPower(u), 0));
    return this.measure("power") >= need ? { ok: true } : { ok: false, reason: `Na potęgę trzeba mocy ${need} (${force}× ich armii).` };
  }

  gatesOpen(power: Id): boolean { return !!this.engine.state.powers?.[power]?.struck; }

  can(power: Id, act: PowerAct): CommandResult {
    const e = this.engine, def = this.def, me = e.state.player;
    if (!def || !this.known().includes(power)) return { ok: false, reason: "Nie znamy tej potęgi." };
    const s = this.peek(power), rules = def.rules, res = e.state.factions[me].resources;
    const reply = STANCES[act];
    if (reply) return e.awakening.can(power, reply);
    if (e.diplomacy.atWar(me, power)) return { ok: false, reason: "Jesteśmy w stanie wojny." };
    const need = (level: number) => s.trust >= level ? undefined : { ok: false, reason: `Wymaga zaufania ${level}.` };
    const afford = (cost: ResourceBag) => canAfford(res, cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
    const ways = rules.succession;
    if (act === "side") return e.awakening.canSide(power);
    if (e.awakening.awake(power) && (act === "inherit" || act === "coup" || act === "strike")) return { ok: false, reason: "Przebudzonej potęgi nie da się przejąć po cichu." };
    if (act === "greatAccept" || act === "greatComplete" || act === "inherit" || act === "coup" || act === "strike") {
      if (!this.heir(power)) return { ok: false, reason: "To nie jest potęga naszego ludu." };
      if (e.ownerOf(this.seat(power)) !== power) return { ok: false, reason: "Ich stolica jest w obcych rękach." };
      if (act === "inherit") return need(ways.inherit.trust) ?? ((s.great ?? 0) >= ways.great.length ? { ok: true } : { ok: false, reason: "Najpierw trzy wielkie zadania." });
      if (act === "coup") return s.coup !== undefined ? { ok: false, reason: "Agenci już działają." } : need(ways.coup.trust) ?? afford(ways.coup.cost);
      if (act === "strike") {
        if (s.coup !== 0) return { ok: false, reason: s.coup ? `Agenci będą gotowi za ${s.coup} mies.` : "Nie mamy tam agentów." };
        return afford(e.diplomacy.def.casusBelli.none.cost);
      }
      const t = this.greatTask(power);
      if (!t) return { ok: false, reason: "Wielkie zadania wykonane." };
      if (act === "greatAccept") return need(ways.inherit.trust) ?? (s.greatTask ? { ok: false, reason: "Zadanie już trwa." } : { ok: true });
      if (!s.greatTask) return { ok: false, reason: "Nie ma przyjętego zadania." };
      if (t.kind === "deliver") return afford(t.amount as ResourceBag);
      const p = this.greatProgress(power)!;
      return p.have >= p.need ? { ok: true } : { ok: false, reason: "Zadanie jeszcze niewykonane." };
    }
    if (act === "accept") return s.task ? { ok: false, reason: "Zadanie już trwa." } : { ok: true };
    if (act === "complete") {
      const t = this.task(power);
      if (!t || !s.task) return { ok: false, reason: "Nie ma przyjętego zadania." };
      if (t.kind === "deliver") return afford(t.amount as ResourceBag);
      const p = this.progress(power)!;
      return p.have >= p.need ? { ok: true } : { ok: false, reason: "Zadanie jeszcze niewykonane." };
    }
    if (act === "pay") return !s.demand ? { ok: false, reason: "Nie ma żądania." } : s.demand.kind === "tribute" ? afford({ gold: s.demand.gold }) : { ok: true };
    if (act === "refuse") return s.demand ? { ok: true } : { ok: false, reason: "Nie ma żądania." };
    if (act === "loan") return need(rules.levels.aid) ?? (s.loan ? { ok: false, reason: "Najpierw spłać poprzednią pożyczkę." } : { ok: true });
    if (!e.homeCity(me)) return { ok: false, reason: "Nie mamy osady, do której mogłoby przyjść wojsko." };
    if (act === "hire") {
      if (e.unitsOf(me).some((u) => u.lent?.power === power && u.lent.kind === "mercenaries")) return { ok: false, reason: "Ich wojsko już u nas służy." };
      return need(rules.levels.aid) ?? afford(rules.mercenaries.cost);
    }
    const unique = this.info(power)!.unique;
    const have = e.unitsOf(me).reduce((a, u) => a + (u.companies ?? []).filter((c) => c === unique).length, 0);
    if (have >= rules.unique.max) return { ok: false, reason: `Potęga nie da więcej niż ${rules.unique.max} takie oddziały.` };
    return need(rules.levels.unique) ?? afford(rules.unique.cost);
  }

  apply(cmd: PowerCommand): CommandResult {
    const e = this.engine, check = cmd.faction === e.state.player ? this.can(cmd.power, cmd.act) : { ok: false, reason: "Potęgi rozmawiają tylko z graczem." };
    if (!check.ok) return check;
    const s = this.with(cmd.power), rules = this.def!.rules, res = e.state.factions[cmd.faction].resources;
    const who = this.name(cmd.power), stance = STANCES[cmd.act];
    if (stance) {
      e.awakening.answer(cmd.power, stance);
      return { ok: true };
    }
    if (cmd.act === "side") {
      e.awakening.side(cmd.power);
      return { ok: true };
    }
    if (cmd.act === "accept") s.task = { from: this.measure(this.task(cmd.power)!.kind) };
    else if (cmd.act === "complete") {
      const t = this.task(cmd.power)!;
      if (t.kind === "deliver") addBag(res, t.amount as ResourceBag, -1);
      addBag(res, t.reward);
      this.change(cmd.power, t.trust);
      s.done++;
      delete s.task;
      e.log(cmd.faction, `${who}: zadanie „${t.title}” wykonane.`);
    } else if (cmd.act === "pay") this.comply(cmd.power);
    else if (cmd.act === "refuse") this.defy(cmd.power);
    else if (cmd.act === "greatAccept") s.greatTask = { from: this.measure(this.greatTask(cmd.power)!.kind) };
    else if (cmd.act === "greatComplete") {
      const t = this.greatTask(cmd.power)!;
      if (t.kind === "deliver") addBag(res, t.amount as ResourceBag, -1);
      addBag(res, t.reward);
      s.great = (s.great ?? 0) + 1;
      delete s.greatTask;
      e.log(cmd.faction, `${who}: wielkie zadanie „${t.title}” wykonane.`);
    } else if (cmd.act === "inherit") this.takeOver(cmd.power, rules.succession.inherit.keepArmies, "dziedzictwo");
    else if (cmd.act === "coup") {
      addBag(res, rules.succession.coup.cost, -1);
      s.coup = rules.succession.coup.months;
    } else if (cmd.act === "strike") return this.strike(cmd.power);
    else if (cmd.act === "loan") {
      addBag(res, { gold: rules.loan.gold });
      s.loan = rules.loan.months;
    } else if (cmd.act === "hire") {
      addBag(res, rules.mercenaries.cost, -1);
      this.send(cmd.power, "mercenaries", rules.mercenaries.months, rules.mercenaries.wage);
    } else {
      addBag(res, rules.unique.cost, -1);
      const id = e.state.nextId++;
      e.state.units.push({ id, faction: cmd.faction, kind: "army", name: `Dar: ${who}`, at: e.homeCity(cmd.faction)!, route: [], companies: [this.info(cmd.power)!.unique], companyLevels: { 0: rules.unique.level } });
    }
    return { ok: true };
  }

  /** The coup: war, their gates opened, and half their hosts come over to us. */
  private strike(power: Id): CommandResult {
    const e = this.engine, s = this.with(power), me = e.state.player;
    const hosts = this.hosts(power), join = Math.floor(hosts.length * this.def!.rules.succession.coup.keepArmies);
    s.struck = true;
    const war = e.diplomacy.declareWar(me, power, "none", e.diplomacy.def.casusBelli.none.goals.find((g) => g !== "conquest")!);
    if (!war.ok) {
      delete s.struck;
      return war;
    }
    for (const u of hosts.slice(0, join)) this.adopt(u, me);
    e.diplomacy.notify(me, `${this.name(power)}: przewrót`, "Agenci otworzyli bramy, a część wojska przeszła na naszą stronę. Teraz trzeba pobić wiernych i zająć miasto.", [`Armie po naszej stronie: ${join}`, `Armie wierne władcom: ${hosts.length - join}`]);
    return { ok: true };
  }

  private adopt(u: Unit, to: Id) {
    u.faction = to;
    u.route = [];
    delete u.leg;
    delete u.expedition;
  }

  /** The seat and its lands pass to the player without a war; part of the hosts follows. */
  private takeOver(power: Id, keep: number, how: string) {
    const e = this.engine, me = e.state.player, seat = this.seat(power);
    const hosts = this.hosts(power);
    hosts.slice(0, Math.ceil(hosts.length * keep)).forEach((u) => this.adopt(u, me));
    for (const city of e.owned(power)) e.diplomacy.transferCity(city, me, true);
    this.crown(power, seat);
    e.diplomacy.notify(me, `${this.name(power)} jest nasze`, `Przez ${how} przejmujemy stolicę i jej budynki.`, [`Armie pod naszą chorągwią: ${Math.ceil(hosts.length * keep)}`]);
  }

  /** The seat of our own people's power becomes our capital and what is left of the power is gone. */
  private crown(power: Id, seat: Id) {
    const e = this.engine;
    e.state.factions[e.state.player].capital = e.regionOf(seat);
    this.dissolve(power);
  }

  private dissolve(power: Id) {
    const e = this.engine;
    e.state.units = e.state.units.filter((u) => u.faction !== power);
    if (e.state.powers) delete e.state.powers[power];
  }

  /** The player's army has taken a power's seat. */
  seized(power: Id, city: Id) {
    const e = this.engine, me = e.state.player, ways = this.def?.rules.succession;
    if (!ways || city !== this.seat(power)) return;
    const coup = this.peek(power).struck;
    for (const town of e.owned(power)) e.diplomacy.transferCity(town, me, true);
    if (coup) {
      e.state.cities[city].pop = Math.round(e.state.cities[city].pop * (1 - ways.coup.popLoss));
      this.crown(power, city);
      e.diplomacy.notify(me, `${this.name(power)}: władza przejęta`, "Miasto jest nasze i staje się naszą stolicą. Część mieszkańców uciekła przed nową władzą.", []);
      return;
    }
    addBag(e.state.factions[me].resources, ways.conquest.loot);
    this.dissolve(power);
    e.diplomacy.notify(me, `${this.name(power)} zdobyte`, "Potęga upadła. Miasto i łupy są nasze.", [`Złoto: ${ways.conquest.loot.gold}`]);
  }

  /** A power's army destroyed in battle by the player leaves knowledge behind, and sometimes its guard. */
  broken(power: Id) {
    const e = this.engine, me = e.state.player, spoils = this.def?.rules.succession.spoils, info = this.info(power);
    if (!spoils || !info) return;
    const res = e.state.factions[me].resources;
    for (const field of Object.values(RESEARCH_FIELDS)) addBag(res, { [field.resource]: spoils.research });
    const home = e.homeCity(me);
    const guard = home !== undefined && nextRandom(e.state) < spoils.guardChance;
    if (guard) e.state.units.push({ id: e.state.nextId++, faction: me, kind: "army", name: `Jeńcy: ${this.name(power)}`, at: home!, route: [], companies: [info.unique] });
    e.diplomacy.notify(me, `${this.name(power)}: armia rozbita`, "Wśród zdobyczy są ich księgi i warsztaty.", [`Badania: +${spoils.research} w każdej dziedzinie`, ...(guard ? ["Ich gwardziści przeszli na naszą służbę."] : [])]);
  }

  /** An army of the power, without its chosen guard, serving the player for a while. */
  private send(power: Id, kind: "mercenaries" | "help", months: number, wage: number) {
    const e = this.engine, me = e.state.player, roster = e.scenario.factions.find((f) => f.id === power)!.sleeping!.companies;
    const companies = roster.filter((c) => c !== this.info(power)!.unique);
    e.state.units.push({
      id: e.state.nextId++, faction: me, kind: "army", name: `${this.name(power)}: ${kind === "help" ? "odsiecz" : "najemna armia"}`, at: e.homeCity(me)!, route: [],
      companies, companyLevels: Object.fromEntries(companies.map((_, i) => [i, this.def!.rules.mercenaries.level])),
      lent: { power, kind, months, wage },
    });
  }

  private comply(power: Id) {
    const e = this.engine, s = this.with(power), d = s.demand!;
    if (d.kind === "tribute") addBag(e.state.factions[e.state.player].resources, { gold: d.gold }, -1);
    else if (d.city && e.ownerOf(d.city) === e.state.player) e.state.cities[d.city] = { owner: null, level: 0, pop: 0, buildings: [] };
    delete s.demand;
    this.change(power, this.def!.rules.demand.accept);
  }

  private defy(power: Id) {
    const e = this.engine, s = this.with(power), me = e.state.player;
    delete s.demand;
    this.change(power, -this.def!.rules.demand.refuse);
    const target = e.homeCity(me), army = e.unitsOf(power).find((u) => u.kind === "army" && !u.expedition && !u.leg);
    if (!target || !army) return;
    army.expedition = { target };
    e.orderMove(army, target);
    e.diplomacy.notify(me, `${this.name(power)}: wyprawa karna`, "Odmowa nie została zapomniana. Ich armia rusza po haracz. Jeśli w celu będzie stało równie silne wojsko, zawróci z niczym.", [`Moc wyprawy: ⚔ ${e.armyPower(army)}`, `Cel: ${e.cityById.get(target)!.name}`]);
  }

  /** The next thing a power wants: by turns gold, and the town that stands closest to its walls. */
  private demand(power: Id) {
    const e = this.engine, s = this.with(power), me = e.state.player, rules = this.def!.rules.demand;
    const seat = e.capitalCity(power)!;
    const near = new Set(e.graph.neighbours(seat).flatMap((a) => [a.to, ...e.graph.neighbours(a.to).map((b) => b.to)]));
    const close = e.owned(me).filter((c) => near.has(c) && c !== e.capitalCity(me)).sort()[0];
    const kin = e.scenario.factions.find((f) => f.id === power)!.sleeping!.heir === me;
    // Only their own people and their neighbours are asked for anything.
    if (!kin && !close) return;
    const turn = Math.round(e.state.date.year + e.state.date.month);
    s.demand = close && (!kin || turn % 2 === 0) ? { kind: "withdraw", city: close, months: rules.answer }
      : { kind: "tribute", gold: rules.tribute + 10 * e.owned(me).length, months: rules.answer };
    const what = s.demand.kind === "tribute" ? `Żądają daniny: ${s.demand.gold} złota.` : `Żądają, byśmy opuścili ${e.cityById.get(s.demand.city!)!.name}.`;
    e.diplomacy.notify(me, `${this.name(power)}: żądanie`, `${what} Czekają ${rules.answer} miesięcy. Odpowiedź w panelu Potęgi.`, ["Odmowa albo milczenie: wyprawa karna i utrata zaufania."]);
  }

  daily() {
    if (!this.def) return;
    const e = this.engine, me = e.state.player;
    for (const u of e.state.units) {
      if (!u.expedition || u.leg || u.route.length) continue;
      const power = u.faction, home = e.capitalCity(power)!;
      if (u.expedition.back || u.at !== u.expedition.target) {
        // Home again, or the road was lost: the expedition is over.
        if (u.at !== home) e.orderMove(u, home);
        if (u.at === home || (!u.leg && !u.route.length)) delete u.expedition;
        continue;
      }
      const guard = e.armiesAt(me, u.at).reduce((a, x) => a + e.armyPower(x), 0);
      if (guard >= e.armyPower(u)) {
        this.change(power, -this.def.rules.demand.repelled);
        e.diplomacy.notify(me, `${this.name(power)}: wyprawa odparta`, "Zobaczyli nasze szeregi i zawrócili z pustymi wozami. Urazy nie zapomną.", []);
      } else {
        const res = e.state.factions[me].resources;
        const taken = Object.fromEntries((["gold", "food"] as const).map((k) => [k, Math.floor(Math.max(0, res[k] ?? 0) * this.def!.rules.demand.share)]));
        addBag(res, taken, -1);
        e.diplomacy.notify(me, `${this.name(power)}: haracz zabrany`, "Wyprawa wzięła, po co przyszła, i wraca do domu.", [`Złoto: ${taken.gold}`, `Żywność: ${taken.food}`]);
      }
      u.expedition.back = true;
      e.orderMove(u, home);
    }
  }

  monthly() {
    const def = this.def;
    if (!def) return;
    const e = this.engine, me = e.state.player, rules = def.rules, res = e.state.factions[me].resources;
    // Lent armies go home when their time or, for mercenaries, the gold runs out.
    e.state.units = e.state.units.filter((u) => {
      if (u.faction !== me || !u.lent || u.inRaid) return true;
      const paid = (res.gold ?? 0) >= u.lent.wage;
      if (paid) addBag(res, { gold: u.lent.wage }, -1);
      if (--u.lent.months > 0 && paid) return true;
      e.log(me, `${u.name} wraca do domu.`);
      return false;
    });
    for (const power of this.known()) {
      const s = this.with(power);
      if (s.rest) s.rest--;
      if (s.coup && --s.coup === 0) e.diplomacy.notify(me, `${this.name(power)}: agenci gotowi`, "Wystarczy słowo w panelu Potęgi, a bramy się otworzą.", []);
      // A coup ended by peace has to be prepared anew.
      if (s.struck && !e.diplomacy.atWar(me, power)) {
        delete s.struck;
        delete s.coup;
      }
      if (s.loan) {
        addBag(res, { gold: rules.loan.repay }, -1);
        s.loan--;
      }
      if (e.diplomacy.atWar(me, power)) continue;
      if (s.demand) {
        if (--s.demand.months <= 0) this.defy(power);
      } else if (!e.awakening.awake(power) && --s.wait <= 0) {
        s.wait = rules.demand.every;
        this.demand(power);
      }
      if (s.trust >= rules.levels.protect && !s.rest && e.homeCity(me) && this.invaded()) {
        s.rest = rules.protect.rest;
        this.send(power, "help", rules.protect.months, 0);
        e.diplomacy.notify(me, `${this.name(power)}: odsiecz`, "Wróg stoi na naszej ziemi, więc przysłali armię. Zostanie z nami przez rok.", []);
      }
    }
  }

  private invaded(): boolean {
    const e = this.engine, me = e.state.player;
    const lands = new Set(e.owned(me).map((c) => e.regionOf(c)));
    return e.state.units.some((u: Unit) => u.kind === "army" && u.faction !== me && e.diplomacy.atWar(me, u.faction) && lands.has(e.regionOf(u.at)));
  }
}
