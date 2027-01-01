import type { Id } from "../data/types";
import type { WakeSign } from "../data/powers";
import { regionCenter } from "../geo/geometry";
import type { CommandResult, Engine } from "./engine";
import { addBag, type Unit } from "./state";

export interface AwakeState {
  /** Campaign year it woke. */
  since: number;
  /** Months left to answer its ultimatum; gone once answered. */
  choice?: number;
  stance?: "vassal" | "tribute" | "resist";
}

export type Stance = NonNullable<AwakeState["stance"]>;

/** The part of the world state that belongs to waking powers. */
export interface AwakeningState {
  awake: Record<Id, AwakeState>;
  /** Months each power has gone short of its hosts. */
  rebuild: Record<Id, number>;
  /** The war of the titans has broken out (it does only once). */
  titans?: number;
}

/** Sleeping powers that wake late in a campaign, what they demand then, and the war of the titans. */
export class AwakeningSystem {
  constructor(private engine: Engine) {}

  private get rules() { return this.engine.content.powers?.rules.awakening; }
  private get state(): AwakeningState { return (this.engine.state.awakening ??= { awake: {}, rebuild: {} }); }

  awake(power: Id): AwakeState | undefined { return this.engine.state.awakening?.awake[power]; }

  /** Every power of this campaign, asleep or not. */
  private powers() { return this.engine.scenario.factions.filter((f) => f.sleeping && this.engine.state.factions[f.id]); }

  private seat(power: Id): Id {
    return regionCenter(this.engine.world, this.engine.scenario.factions.find((f) => f.id === power)!.capital!)!.id;
  }

  private holdsSeat(power: Id) { return this.engine.ownerOf(this.seat(power)) === power; }
  private name(f: Id) { return this.engine.diplomacy.name(f); }
  private hosts(f: Id) { return this.engine.unitsOf(f).filter((u) => u.kind === "army"); }
  private force(f: Id) { return this.hosts(f).filter((u) => !u.lent && !u.contract).reduce((a, u) => a + this.engine.armyPower(u), 0); }

  /** Towns within so many roads of the seat. */
  private around(power: Id, hops: number): Set<Id> {
    let ring = [this.seat(power)];
    const seen = new Set(ring);
    for (let i = 0; i < hops; i++) {
      ring = ring.flatMap((c) => this.engine.graph.neighbours(c).map((x) => x.to)).filter((c) => !seen.has(c));
      ring.forEach((c) => seen.add(c));
    }
    return seen;
  }

  /** Why a sleeping power would wake now, in the player's words. */
  reason(power: Id): string | undefined {
    const e = this.engine, rules = this.rules, d = e.diplomacy;
    const signs = e.content.powers?.powers[e.scenario.factions.find((f) => f.id === power)?.profile ?? ""]?.wake;
    if (!rules || !signs || e.state.date.year <= rules.notBefore || !this.holdsSeat(power)) return undefined;
    const near = this.around(power, rules.hops), me = e.state.player;
    const foreign = (f: Id | null | undefined) => !!f && f !== power && !e.sleeping(f) && d.bloc(f) !== d.bloc(power);
    const towns = [...near].filter((c) => foreign(e.ownerOf(c)));
    const met: Record<WakeSign, () => string | undefined> = {
      foreignTown: () => towns.length ? `Obce osady pod ich murami: ${e.cityById.get(towns[0])!.name}.` : undefined,
      foreignArmy: () => e.state.units.some((u) => u.kind === "army" && foreign(u.faction) && near.has(u.at)) ? "Obce wojska stanęły u ich granic." : undefined,
      foreignMines: () => towns.some((c) => e.deposits(c).some((x) => x.resource === "ore")) ? "Obcy kopią w ich górach." : undefined,
      strongNeighbour: () => {
        const own = this.force(power) * rules.neighbourForce;
        const strong = towns.map((c) => e.ownerOf(c)!).find((f) => this.force(f) >= own);
        return strong ? `Sąsiad urósł w siłę: ${this.name(strong)}.` : undefined;
      },
      rivalGreat: () => {
        const great = e.state.factionOrder.find((f) => !e.sleeping(f) && d.def.blocs[d.bloc(power)]?.opposes?.includes(d.bloc(f)) && e.owned(f).length >= rules.greatTowns);
        return great ? `Wrogie mocarstwo: ${this.name(great)}.` : undefined;
      },
      weakKin: () => e.scenario.factions.find((f) => f.id === power)!.sleeping!.heir === me && this.force(me) < this.force(power) * rules.weakKin
        ? "Uznali, że ich lud nie umie się sam obronić." : undefined,
      demons: () => [...near].some((c) => e.wilds.monstersAt(c).some((m) => m.kind === "demon")) ? "W pobliżu pojawiły się demony." : undefined,
    };
    for (const sign of signs) {
      const why = met[sign]();
      if (why) return why;
    }
    return undefined;
  }

  /** The power opens its eyes: old hoards, new soldiers, a court that plays the game again. */
  wake(power: Id, why: string) {
    const e = this.engine, rules = this.rules!, me = e.state.player;
    if (this.awake(power)) return;
    const known = e.powers.known().includes(power);
    this.state.awake[power] = { since: e.state.date.year, ...(known ? { choice: rules.answer } : {}) };
    addBag(e.state.factions[power].resources, rules.hoard);
    if (e.state.powers?.[power]) delete e.state.powers[power].demand;
    e.diplomacy.notify(me, `${this.name(power)} się budzi`, why, known
      ? [`Żądają odpowiedzi w ${rules.answer} miesięcy: wasalstwo, neutralność za daninę albo opór.`, "Odpowiedź w panelu Potęgi. Milczenie to opór."]
      : ["Od teraz zbroją się i zajmują ziemie."]);
    e.log(me, `${this.name(power)} przebudziła się po latach bezruchu.`);
  }

  can(power: Id, stance: Stance): CommandResult {
    const s = this.awake(power);
    if (!s || s.choice === undefined) return { ok: false, reason: "Nie czekają na odpowiedź." };
    if (stance === "vassal" && this.engine.diplomacy.overlordOf(this.engine.state.player)) return { ok: false, reason: "Mamy już seniora." };
    return { ok: true };
  }

  answer(power: Id, stance: Stance) {
    const e = this.engine, s = this.awake(power)!, me = e.state.player, d = e.diplomacy, st = e.state.diplomacy!;
    s.stance = stance;
    delete s.choice;
    if (stance === "vassal") d.signPact("vassal", power, me, true);
    else if (stance === "tribute") {
      st.tributes.push({ from: me, to: power, share: this.rules!.tribute.share, monthsLeft: this.rules!.tribute.months });
      d.signPact("nonAggression", me, power, true);
    } else {
      if (!d.atWar(me, power)) d.startWar(power, me);
      d.notify(me, `${this.name(power)}: wojna`, "Odpowiedzieliśmy oporem. Ich armie ruszają.", []);
    }
  }

  /** In the war of the titans the player may take a side. */
  canSide(power: Id): CommandResult {
    const e = this.engine, w = this.titanWar(), me = e.state.player;
    if (!w || !e.diplomacy.sideOf(w, power)) return { ok: false, reason: "Ta potęga nie toczy wojny tytanów." };
    if (e.diplomacy.sideOf(w, me)) return { ok: false, reason: "Już stoimy po jednej ze stron." };
    return e.diplomacy.atWar(me, power) ? { ok: false, reason: "Jesteśmy z nimi w stanie wojny." } : { ok: true };
  }

  side(power: Id) {
    const e = this.engine, w = this.titanWar()!;
    e.diplomacy.join(w, e.state.player, e.diplomacy.sideOf(w, power)!, true);
  }

  titanWar() { return this.engine.diplomacy.wars().find((w) => w.id === this.engine.state.awakening?.titans); }

  monthly() {
    const rules = this.rules, e = this.engine;
    if (!rules || !e.state.diplomacy) return;
    for (const f of this.powers()) {
      const s = this.awake(f.id);
      if (!s) {
        const why = this.reason(f.id);
        if (why) this.wake(f.id, why);
      } else if (s.choice !== undefined && --s.choice <= 0) this.answer(f.id, "resist");
      this.rebuild(f.id);
    }
    this.titans();
    this.scourge();
    for (const f of this.powers()) if (this.awake(f.id)) this.march(f.id);
  }

  /** Lost hosts come back slowly; a waking power raises more than it had. */
  private rebuild(power: Id) {
    const e = this.engine, rules = this.rules!, def = e.scenario.factions.find((f) => f.id === power)!, st = def.sleeping!;
    const woke = !!this.awake(power), want = st.armies + (woke ? rules.extraArmies : 0);
    if (!this.holdsSeat(power) || this.hosts(power).length >= want) {
      if (e.state.awakening) delete e.state.awakening.rebuild[power];
      return;
    }
    const months = (this.state.rebuild[power] ?? 0) + 1;
    if (months < (woke ? rules.recruitMonths : rules.rebuildMonths)) {
      this.state.rebuild[power] = months;
      return;
    }
    delete this.state.rebuild[power];
    e.state.units.push({
      id: e.state.nextId++, faction: power, kind: "army", name: `${def.name}: nowa armia`, at: this.seat(power), route: [],
      companies: [...st.companies], companyLevels: Object.fromEntries(st.companies.map((_, slot) => [slot, st.level])),
    });
  }

  /** Late in the campaign the two greatest powers, both awake, go to war and pull their blocs in. */
  private titans() {
    const e = this.engine, rules = this.rules!, d = e.diplomacy;
    if (this.state.titans !== undefined || e.state.date.year <= rules.titans.notBefore) return;
    const [a, b] = rules.titans.profiles.map((p) => this.powers().find((f) => f.profile === p && this.awake(f.id) && this.holdsSeat(f.id))?.id);
    if (!a || !b || d.atWar(a, b)) return;
    const w = d.startWar(a, b);
    this.state.titans = w.id;
    for (const f of e.state.factionOrder) {
      if (f === e.state.player || f === a || f === b || !e.owned(f).length || d.overlordOf(f)) continue;
      const side = d.bloc(f) === d.bloc(a) ? "attackers" : d.bloc(f) === d.bloc(b) ? "defenders" : undefined;
      if (side) d.join(w, f, side, true);
    }
    d.notify(e.state.player, "Wojna tytanów", `${this.name(a)} i ${this.name(b)} ruszyły na siebie.`, ["Możemy stanąć po jednej ze stron w panelu Potęgi albo zostać z boku."]);
  }

  /** A woken power with no war of its own stands up to the Scourge. */
  private scourge() {
    const d = this.engine.diplomacy, dead = (f: Id) => d.bloc(f) === "scourge";
    const w = d.wars().find((x) => [...x.attackers, ...x.defenders].some(dead));
    if (!w) return;
    const side = w.attackers.some(dead) ? "defenders" : "attackers";
    for (const f of this.powers()) if (this.awake(f.id) && !dead(f.id) && !d.wars().some((x) => d.sideOf(x, f.id))) d.join(w, f.id, side, true);
  }

  /** A waking power's armies go after the nearest enemy town; two stay at home. */
  private march(power: Id) {
    const e = this.engine, d = e.diplomacy;
    if (!d.wars().some((w) => d.sideOf(w, power))) return;
    const idle = this.hosts(power).filter((u) => !u.leg && !u.route.length && !u.inRaid && !u.expedition && !e.war.occupation(u.id));
    const out = idle.filter((u) => {
      const owner = e.ownerOf(u.at);
      if (owner && d.atWar(power, owner)) {
        e.war.occupy(power, u.id);
        return false;
      }
      return true;
    }).slice(this.rules!.guard);
    if (!out.length) return;
    const target = this.target(power, out);
    if (target) for (const u of out) e.orderMove(u, target);
  }

  private target(power: Id, out: Unit[]): Id | undefined {
    const e = this.engine, from = out[0].at, seen = new Set([from]);
    for (let ring = [from]; ring.length;) {
      ring = ring.flatMap((c) => e.graph.neighbours(c).map((x) => x.to)).filter((c) => !seen.has(c) && !!seen.add(c)).sort();
      const found = ring.find((c) => {
        const owner = e.ownerOf(c);
        return !!owner && e.diplomacy.atWar(power, owner) && !!e.borders.path(out[0], from, c);
      });
      if (found) return found;
    }
    return undefined;
  }
}
