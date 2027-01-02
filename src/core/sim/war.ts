import type { EquippedKit } from "../data/armory";
import type { CompanyDef, Id } from "../data/types";
import type { MonsterDef } from "../data/wilds";
import { buildField, type Field } from "../battle/field";
import { raidSite, siteFor } from "../battle/places";
import { armyPower } from "../battle/profiles";
import { runBattle, sideEdges, type BattleSetup, type Edge, type Placement } from "../battle/sim";
import { equippedCompany } from "./armory";
import { companyProfile } from "./companies";
import { foeCompany, foeRoster, isFoeCompany, WILD } from "./foes";
import { leaderRank } from "./leaders";
import type { Engine } from "./engine";
import type { GameDate, Unit } from "./state";

/**
 * Battles in the campaign. When an army or a raiding band arrives in a town where hostile
 * armed forces stand, or an army storms a bandit camp, the two sides fight a field battle on
 * that town's battlefield (core/battle/sim). The battle decides: losses stay in the companies,
 * the loser retreats, a broken company is gone. A battle the player takes part in waits for the
 * player (deploy the troops, or let it be fought at once) and stops the clock meanwhile. The
 * record is kept so the battle can be watched again: the same setup always gives the same battle.
 *
 * Who fights whom is diplomacy's call (core/sim/diplomacy.ts): factions at war, and nomadic
 * bands against everyone who does not pay them off. Battles and taken towns count in the war.
 */

export interface BattleCompanyRecord {
  id: Id;
  level: number;
  kit?: EquippedKit;
  men: number;
  /** Where it serves: the unit and its roster slot (none for a camp's garrison). */
  unit?: number;
  slot?: number;
}

export interface BattleSideRecord {
  faction: Id;
  name: string;
  attacker: boolean;
  edge: Edge;
  general?: { name: string; level: number };
  companies: BattleCompanyRecord[];
  /** A bandit camp's garrison defends. */
  camp?: Id;
  /** The defensive works of an outpost fight on this side. */
  works?: boolean;
  /** A monster of the wilds: a boss with its retinue, or a pack. */
  foe?: Id;
  /** How much better (0.1 = by a tenth) this side fights thanks to its realm's artifacts and trophies. */
  might?: number;
}

export interface BattleRecord {
  id: number;
  city: Id;
  date: GameDate;
  seed: number;
  /** The player's side is always first, so the battle view replays exactly what was fought. */
  sides: [BattleSideRecord, BattleSideRecord];
  /** Where the attacker came from (it falls back there if beaten). */
  from?: Id;
  /** The first side's placements, when it was deployed by hand. */
  deploy?: (Placement | undefined)[];
  winner?: 0 | 1;
  losses?: [number, number];
  /** Fought inside a raid, against this boss (its place on the way). */
  raid?: { id: Id; boss: number };
}

/** An army taking over a hostile town: it must stand there, unbeaten, for the given days. */
export interface Occupation {
  unit: number;
  city: Id;
  daysLeft: number;
  daysTotal: number;
}

export interface WarState {
  pending?: BattleRecord;
  history: BattleRecord[];
  occupations?: Occupation[];
}

const HISTORY = 8;
/** Days to take over a town: a base, more for every outpost level, doubled behind walls. */
const OCCUPY_BASE_DAYS = 6;
const OCCUPY_DAYS_PER_LEVEL = 3;
/** How a bandit band or a camp's garrison is made up (cycled until the strength is reached). */
const BANDIT_ROSTER = ["militia", "militia", "longbow_company", "footmen", "militia", "mounted_patrol", "longbow_company", "footmen"];
const MAX_BANDIT_COMPANIES = 12;
/** Share of a company's full strength it regains each month in its own lands. */
const REFILL = 0.25;

export class WarSystem {
  private fields = new Map<Id, Field>();
  constructor(private engine: Engine) {}

  get state(): WarState {
    return (this.engine.state.war ??= { history: [] });
  }

  get pending() {
    return this.engine.state.war?.pending;
  }

  // ------------------------------------------------------------- rosters

  company(id: Id, level: number, kit?: EquippedKit): CompanyDef | undefined {
    if (isFoeCompany(id)) return foeCompany(id, (monster) => this.engine.spoils.foeById.get(monster) ?? this.engine.raids.monsters.get(monster));
    const base = this.engine.companyById.get(id);
    return base && equippedCompany(companyProfile(base, level), kit?.gear);
  }

  /** Soldiers a company has now (full unless it has losses). */
  men(unit: Unit, slot: number) {
    const full = this.company(unit.companies![slot], unit.companyLevels?.[slot] ?? 1, unit.companyKits?.[slot])?.soldiers ?? 0;
    return Math.min(full, unit.companyMen?.[slot] ?? full);
  }

  /** Bandit companies making up a given strength. */
  banditRoster(strength: number): Id[] {
    const out: Id[] = [];
    const power = () => armyPower(out.map((id) => ({ company: this.engine.companyById.get(id)! })));
    while (out.length < MAX_BANDIT_COMPANIES && (out.length === 0 || power() < strength)) out.push(BANDIT_ROSTER[out.length % BANDIT_ROSTER.length]);
    return out.filter((id) => this.engine.companyById.has(id));
  }

  /** A raiding band gets its companies when it first needs them. */
  armUnit(u: Unit) {
    if (u.kind === "raiders" && !u.companies?.length) u.companies = this.banditRoster(u.raid?.strength ?? 300);
  }

  private sideOf(units: Unit[], attacker: boolean, edge: Edge): BattleSideRecord {
    const e = this.engine;
    const faction = units[0].faction;
    let general: BattleSideRecord["general"];
    const companies: BattleCompanyRecord[] = [];
    for (const u of units) {
      this.armUnit(u);
      const leader = e.unitLeader(u);
      if (leader && (!general || leaderRank(leader).level > general.level)) general = { name: leader.name, level: leaderRank(leader).level };
      (u.companies ?? []).forEach((id, slot) => {
        const men = this.men(u, slot);
        if (men > 0) companies.push({ id, level: u.companyLevels?.[slot] ?? 1, kit: u.companyKits?.[slot], men, unit: u.id, slot });
      });
    }
    const might = e.raids.bonus(e.state.factions[faction], "war");
    return { faction, ...(might ? { might } : {}), name: e.scenario.factions.find((f) => f.id === faction)?.name ?? faction, attacker, edge, general, companies };
  }

  // ------------------------------------------------------------- battlefield

  field(city: Id, raid?: BattleRecord["raid"]): Field {
    const key = raid ? `${raid.id}:${raid.boss}` : city;
    let f = this.fields.get(key);
    if (!f) {
      const def = raid && this.engine.raids.byId.get(raid.id);
      f = buildField(def ? raidSite(def.id, raid.boss, def.name, def.theme) : siteFor(this.engine.data, city));
      this.fields.set(key, f);
    }
    return f;
  }

  /** The edge of the town's field a force comes in from: the side its road leads in from. */
  edgeFrom(city: Id, from?: Id): Edge {
    const a = this.engine.cityById.get(city)?.pos, b = from ? this.engine.cityById.get(from)?.pos : undefined;
    if (!a || !b) return "W";
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "W" : "E") : (dy < 0 ? "N" : "S");
  }

  setup(rec: BattleRecord, deploy = rec.deploy): BattleSetup {
    return {
      field: this.field(rec.city, rec.raid),
      seed: rec.seed,
      sides: rec.sides.map((s) => ({
        faction: s.faction, name: s.name, edge: s.edge, attacker: s.attacker, general: s.general,
        companies: s.companies.map((c) => ({ company: this.mighty(this.company(c.id, c.level, c.kit)!, s.might), men: c.men })),
      })) as BattleSetup["sides"],
      deploy: deploy ? [deploy] : undefined,
    };
  }

  private mighty(company: CompanyDef, might = 0): CompanyDef {
    return might ? { ...company, combat: { ...company.combat, ferocity: (company.combat?.ferocity ?? 1) * (1 + might) } } : company;
  }

  // ------------------------------------------------------------- starting a battle

  hostile(a: Unit, b: Unit) {
    return a.faction !== b.faction && (a.kind === "army" || a.kind === "raiders") && (b.kind === "army" || b.kind === "raiders")
      && this.engine.diplomacy.hostile(a.faction, b.faction);
  }

  /** A unit has just arrived in a town (from `from`): if hostile forces stand there, they fight. True when a battle began. */
  encounter(u: Unit, from?: Id): boolean {
    if (u.kind !== "army" && u.kind !== "raiders") return false;
    // One battle at a time: a waiting battle must be fought before another can start.
    if (this.pending) return false;
    const e = this.engine;
    const foes = e.state.units.filter((x) => x !== u && !x.leg && !x.inRaid && x.at === u.at && this.hostile(u, x));
    // The works of the town fight for its owner, with or without troops at their side.
    const owner = this.garrisonAgainst(u);
    if (!foes.length && !owner) return false;
    const enemy = owner ?? foes[0].faction;
    const attackers = [u];
    const defenders = foes.filter((x) => x.faction === enemy);
    return this.begin(u.at, attackers, defenders, from, undefined, owner ?? undefined);
  }

  /** The owner of a town whose defensive works stand against this party, if any. */
  private garrisonAgainst(u: Unit): Id | null {
    const e = this.engine;
    const owner = e.ownerOf(u.at);
    if (!owner || owner === u.faction || !e.starbase.garrison(u.at).length) return null;
    const raider = u.kind === "raiders";
    return raider || e.diplomacy.atWar(u.faction, owner) ? owner : null;
  }

  /** An army storms a bandit camp: the garrison (and the band, when home) defends it. */
  assaultCamp(army: Unit, campFaction: Id): boolean {
    const camp = this.engine.wilds.state.camps[campFaction];
    if (!camp) return false;
    this.engine.diplomacy.onHostileAct(army.faction, campFaction);
    const home = this.engine.state.units.filter((x) => x.faction === campFaction && x.kind === "raiders" && !x.leg && x.at === camp.city);
    const garrison: Unit = { id: -1, faction: campFaction, kind: "raiders", name: "Obóz", at: camp.city, route: [], companies: this.banditRoster(camp.strength) };
    return this.begin(camp.city, [army], [garrison, ...home], undefined, campFaction);
  }

  /** Armies of one realm fight a monster in its lair: they storm it, or (a pack) it falls on them as they come in. */
  fightFoe(armies: Unit[], m: MonsterDef, ambush: boolean, from?: Id): boolean {
    const [near, far] = sideEdges(this.edgeFrom(m.city, from), this.edgeFrom(m.city, from), 1);
    const mine = this.sideOf(armies, !ambush, near);
    if (!mine.companies.length) return false;
    const foe: BattleSideRecord = {
      faction: WILD, name: m.name, attacker: ambush, edge: far, foe: m.id,
      companies: foeRoster(m).map((id) => ({ id, level: 1, men: this.company(id, 1)!.soldiers })),
    };
    return this.open(m.city, ambush ? foe : mine, ambush ? mine : foe, from);
  }

  /** Armies inside a raid storm the hall of its boss. */
  fightRaid(armies: Unit[], m: MonsterDef, raid: { id: Id; boss: number }, might: number): boolean {
    const mine = this.sideOf(armies, true, "W");
    if (!mine.companies.length) return false;
    if (might) mine.might = (mine.might ?? 0) + might;
    const foe: BattleSideRecord = { faction: WILD, name: m.name, attacker: false, edge: "E", foe: m.id, companies: foeRoster(m).map((id) => ({ id, level: 1, men: this.company(id, 1)!.soldiers })) };
    return this.open(m.city, mine, foe, undefined, raid);
  }

  private begin(city: Id, attackers: Unit[], defenders: Unit[], from?: Id, camp?: Id, works?: Id): boolean {
    const [aEdge, dEdge] = sideEdges(this.edgeFrom(city, from), this.edgeFrom(city, from), 1);
    const att = this.sideOf(attackers, true, aEdge);
    const def = { ...this.sideOf(defenders, false, dEdge), ...(camp ? { camp } : {}) };
    if (works) {
      // Defence works join the defenders; they are no unit of their own.
      if (!defenders.length) {
        def.faction = works;
        def.name = `Umocnienia ${this.engine.cityById.get(city)!.name}`;
      }
      def.works = true;
      def.companies.push(...this.engine.starbase.garrison(city).map((g) => ({ ...g, men: this.company(g.id, g.level)!.soldiers })));
    }
    // A camp's garrison is not a real unit: keep it out of the loss bookkeeping.
    for (const c of def.companies) if (c.unit === -1) { delete c.unit; delete c.slot; }
    if (!att.companies.length || !def.companies.length) return false;
    return this.open(city, att, def, from);
  }

  /** The battle starts: it waits for the player when their troops are in it, else it is fought at once. */
  private open(city: Id, att: BattleSideRecord, def: BattleSideRecord, from?: Id, raid?: BattleRecord["raid"]): boolean {
    const e = this.engine;
    const player = e.state.player;
    if (att.faction === player && def.foe) e.spoils.reveal(def.foe);
    if (def.faction === player && att.foe) e.spoils.reveal(att.foe);
    const sides: [BattleSideRecord, BattleSideRecord] = def.faction === player ? [def, att] : [att, def];
    const rec: BattleRecord = { id: e.state.nextId++, city, date: { ...e.state.date }, seed: 1 + (e.state.tick * 7919 + city.length * 104729 + e.state.nextId) % 2147483646, sides, from, ...(raid ? { raid } : {}) };
    if (att.faction === player || def.faction === player) {
      this.state.pending = rec;
      const c = e.cityById.get(city)!;
      e.log(player, raid ? `${e.raids.byId.get(raid.id)?.name ?? "Rajd"}: do walki staje ${def.name}.` : `Bitwa pod ${c.name}: ${att.name} przeciw ${def.name}.`, c.region);
      return true;
    }
    this.resolve(rec);
    return true;
  }

  // ------------------------------------------------------------- the outcome

  /** The player's answer to a waiting battle: fight it now, deployed by hand or not. */
  fight(deploy?: (Placement | undefined)[]) {
    const rec = this.pending;
    if (!rec) return { ok: false, reason: "Żadna bitwa nie czeka." } as const;
    this.state.pending = undefined;
    if (deploy?.length) rec.deploy = deploy.map((p) => (p ? { x: p.x, y: p.y } : undefined));
    this.resolve(rec);
    return { ok: true } as const;
  }

  resolve(rec: BattleRecord) {
    const e = this.engine;
    const result = runBattle(this.setup(rec));
    rec.winner = result.winner;
    rec.losses = result.losses;
    e.diplomacy.onBattle(rec);
    const city = e.cityById.get(rec.city)!;
    // Losses go back into the companies, side by side, in roster order.
    const left = rec.sides.map(() => new Map<number, Map<number, number>>());
    let r = 0;
    rec.sides.forEach((side, s) => side.companies.forEach((c) => {
      const reg = result.regiments[r++];
      if (c.unit === undefined || c.slot === undefined) return;
      const men = reg.destroyed || reg.men < 1 ? 0 : Math.round(reg.men);
      (left[s].get(c.unit) ?? left[s].set(c.unit, new Map()).get(c.unit)!).set(c.slot, men);
    }));
    const power = rec.sides.map((side) => armyPower(side.companies.map((c) => ({ company: this.company(c.id, c.level, c.kit)!, men: c.men })), side.general?.level ?? 0));
    const units = (s: number) => [...left[s].keys()].map((id) => e.state.units.find((u) => u.id === id)).filter((u): u is Unit => !!u);
    rec.sides.forEach((_, s) => units(s).forEach((u) => this.applyLosses(u, left[s].get(u.id)!)));

    const w = result.winner, l = (1 - w) as 0 | 1;
    const winner = rec.sides[w], loser = rec.sides[l];
    for (const u of units(w)) { const g = e.unitLeader(u); if (g) g.xp = (g.xp ?? 0) + 10 * (1 + e.bonus(u.faction, "experience")); }
    for (const u of units(l)) { const g = e.unitLeader(u); if (g) g.xp = (g.xp ?? 0) + 3; }
    const kept = (s: number) => armyPower(rec.sides[s].companies.map((c, i) => ({ company: this.company(c.id, c.level, c.kit)!, men: result.regiments.filter((g) => g.side === s)[i].men }))) / Math.max(1, power[s]);
    // A computer realm learns what beat it, and does not throw the same army at it again.
    if (winner.foe && !loser.foe && !rec.raid && loser.faction !== e.state.player)
      (((e.state.ai ??= {})[loser.faction] ??= {}).beaten ??= {})[winner.foe] = { power: power[l], tick: e.state.tick };
    if (rec.raid) {
      this.remember(rec);
      e.raids.onBattle(rec, w === 0 ? 0 : kept(1), units(0));
      return;
    }
    const lines = [`Straty: ${rec.sides[0].name} ${result.losses[0]}, ${rec.sides[1].name} ${result.losses[1]}.`];
    if (!winner.foe) e.log(winner.faction, `Zwycięstwo pod ${city.name} nad ${loser.name}.`, city.region);
    if (!loser.foe) e.log(loser.faction, `Klęska pod ${city.name}: ${winner.name} wygrywa.`, city.region);

    if (!winner.foe) e.races.warpath.deed(winner.faction, !loser.foe ? "battleWon" : e.spoils.foeById.get(loser.foe)?.pack ? "beast" : "boss", rec.city);
    if (!loser.foe) e.races.warpath.deed(loser.faction, "battleLost", rec.city);

    // Lost works lie in ruins.
    if (loser.works) e.starbase.wreck(rec.city);

    // The camp.
    if (loser.camp) e.wilds.campFalls(winner.faction, loser.camp, units(w)[0]);
    else if (winner.camp) {
      const camp = e.wilds.state.camps[winner.camp];
      const kept = result.regiments.filter((g) => g.side === w).reduce((a, g) => a + g.men, 0) / Math.max(1, result.regiments.filter((g) => g.side === w).reduce((a, g) => a + g.startMen, 0));
      if (camp) camp.strength = Math.max(200, Math.round(camp.strength * kept));
    }
    if (loser.foe) lines.push(...e.spoils.beaten(winner.faction, loser.foe, units(w)));
    else if (winner.foe) lines.push(...e.spoils.holds(winner.foe, kept(w)));
    // The loser falls back; a beaten band breaks up.
    for (const u of units(l)) {
      if (!e.state.units.includes(u)) continue;
      if (u.kind === "raiders") {
        e.wilds.bandBroken(u);
        continue;
      }
      this.retreat(u, loser.attacker || winner.foe ? rec.from : undefined, rec.city);
    }
    // The winners go on their way; a band that won its raid plunders the town.
    for (const u of units(w)) {
      if (!e.state.units.includes(u)) continue;
      if (u.kind === "raiders") {
        u.raid && (u.raid.strength = e.armyPower(u));
        if (u.raid && !u.raid.back && u.at === u.raid.target) e.wilds.onArrive(u);
        else e.resumeMarch(u);
      } else e.resumeMarch(u);
    }
    for (const side of rec.sides) {
      if (side.foe) continue;
      const won = side === winner;
      e.wilds.notify(e.state.factions[side.faction], {
        title: won ? `Zwycięstwo pod ${city.name}` : `Klęska pod ${city.name}`,
        text: loser.foe ? `${loser.name} ${e.spoils.foeById.get(loser.foe)?.pack ? "idzie w rozsypkę. Droga jest wolna, dopóki nikt nowy się tu nie zalęgnie" : "nie żyje i już nie wróci"}.`
          : winner.foe ? `${winner.name} zostaje na placu. Ocalali cofają się.`
          : won
          ? `${winner.name} utrzymuje pole. ${loser.name} ${loser.camp ? "traci obóz" : loser.attacker ? "cofa się drogą, którą przyszła" : "opuszcza miasto"}.`
          : `${winner.name} okazuje się silniejsza. Ocalali ${side.attacker ? "cofają się drogą, którą przyszli" : "opuszczają miasto"}.`,
        lines,
        city: rec.city,
        button: "Rozumiem",
        battle: rec.id,
      });
    }
    if (loser.foe) e.spoils.aftermath(winner.faction, loser.foe, units(w)[0], power[w], power[l]);
    this.remember(rec);
  }

  private remember(rec: BattleRecord) {
    this.state.history.push(rec);
    // The player's own battles are the ones worth watching again: the others make room first.
    while (this.state.history.length > HISTORY) {
      const other = this.state.history.findIndex((b) => !b.sides.some((s) => s.faction === this.engine.state.player));
      this.state.history.splice(Math.max(0, other), 1);
    }
  }

  /** Survivors stay in their companies; companies with no one left are struck from the roster. */
  private applyLosses(u: Unit, men: Map<number, number>) {
    const e = this.engine;
    const roster = u.companies ?? [];
    const levels = u.companyLevels, kits = u.companyKits, had = u.companyMen, xp = u.companyXp;
    const remap = new Map<number, number>();
    u.companies = [];
    u.companyLevels = undefined;
    u.companyKits = undefined;
    u.companyMen = undefined;
    u.companyXp = undefined;
    roster.forEach((id, slot) => {
      const now = men.has(slot) ? men.get(slot)! : (had?.[slot] ?? Infinity);
      if (now <= 0) return;
      const at = u.companies!.push(id) - 1;
      remap.set(slot, at);
      if ((levels?.[slot] ?? 1) > 1) (u.companyLevels ??= {})[at] = levels![slot];
      if (kits?.[slot]) (u.companyKits ??= {})[at] = kits[slot];
      if (xp?.[slot]) (u.companyXp ??= {})[at] = xp[slot];
      const full = this.company(id, levels?.[slot] ?? 1, kits?.[slot])?.soldiers ?? now;
      if (now < full) (u.companyMen ??= {})[at] = now;
    });
    const f = e.state.factions[u.faction];
    if (f) f.projects = f.projects.filter((p) => {
      if (p.kind !== "company" || p.army !== u.id || p.companySlot === undefined) return true;
      if (!remap.has(p.companySlot)) return false;
      p.companySlot = remap.get(p.companySlot);
      return true;
    });
    if (!u.companies.length) {
      e.state.units = e.state.units.filter((x) => x !== u);
      const c = e.cityById.get(u.at);
      if (e.scenario.factions.some((x) => x.id === u.faction && x.sleeping) && e.diplomacy.atWar(e.state.player, u.faction)) e.powers.broken(u.faction);
      e.log(u.faction, `${u.name} została rozbita${c ? ` pod ${c.name}` : ""}.`, c?.region);
    }
  }

  /** Every company loses this share of its soldiers, but none dies out. Returns how many fell. */
  wound(u: Unit, share: number): number {
    let lost = 0;
    (u.companies ?? []).forEach((_, slot) => {
      const men = this.men(u, slot), now = Math.max(1, Math.round(men * (1 - share)));
      if (now >= men) return;
      lost += men - now;
      (u.companyMen ??= {})[slot] = now;
    });
    return lost;
  }

  /** Every company gets back this share of its missing soldiers. Returns how many came back. */
  heal(u: Unit, share: number): number {
    let back = 0;
    for (const slot of Object.keys(u.companyMen ?? {}).map(Number)) {
      const now = u.companyMen![slot], full = this.company(u.companies![slot], u.companyLevels?.[slot] ?? 1, u.companyKits?.[slot])?.soldiers ?? 0;
      const next = Math.min(full, now + Math.ceil((full - now) * share));
      back += next - now;
      if (next >= full) delete u.companyMen![slot];
      else u.companyMen![slot] = next;
    }
    if (u.companyMen && !Object.keys(u.companyMen).length) u.companyMen = undefined;
    return back;
  }

  /** A beaten army falls back: the way it came, else to a neighbouring town of its own, else anywhere away from the fight. */
  private retreat(u: Unit, back: Id | undefined, city: Id) {
    const e = this.engine;
    u.route = [];
    if (back && back !== city) {
      if (e.borders.path(u, city, back)) return e.orderMove(u, back);
      e.naval.withdraw(u, back); // it had landed from the sea
      if (u.leg) return;
    }
    // No way back (a portal may have gone dark behind it): anywhere out of the fight.
    const ways = e.graph.neighbours(city).map((x) => x.to).filter((id) => !e.isImpassable(id));
    const to = ways.find((id) => e.ownerOf(id) === u.faction) ?? ways[0];
    if (to) e.orderMove(u, to);
  }

  // ------------------------------------------------------------- taking a town

  /** Days an army needs to take a town over. */
  occupyDays(city: Id, unit?: Unit) {
    const level = Math.max(1, this.engine.state.cities[city]?.level ?? 1);
    const walled = this.field(city).site.features.some((f) => f.kind === "walls");
    const sappers = Math.max(0, ...(unit?.companies ?? []).map((id) => this.engine.companyById.get(id)?.sapping ?? 0));
    const haste = sappers + (unit ? this.engine.bonus(unit.faction, "occupy") : 0);
    return Math.max(1, Math.round((OCCUPY_BASE_DAYS + OCCUPY_DAYS_PER_LEVEL * level) * (walled ? 2 : 1) * this.engine.starbase.siegeFactor(city) / (1 + haste)));
  }

  occupation(unit: number) {
    return this.state.occupations?.find((o) => o.unit === unit);
  }

  /** Hostile armed forces standing in the town (they must be beaten first). */
  private defendersOf(city: Id, faction: Id) {
    return this.engine.state.units.filter((x) => x.at === city && !x.leg && !x.inRaid && x.faction !== faction && (x.kind === "army" || x.kind === "raiders")
      && this.engine.diplomacy.hostile(faction, x.faction));
  }

  canOccupy(faction: Id, unitId: number): { ok: boolean; reason?: string } {
    const e = this.engine;
    const u = e.state.units.find((x) => x.id === unitId);
    if (!u || u.faction !== faction) return { ok: false, reason: "To nie jest Twoja armia." };
    if (u.kind !== "army") return { ok: false, reason: "Miasto zajmuje tylko armia." };
    if (u.leg || u.route.length || u.inRaid) return { ok: false, reason: "Armia musi stać w mieście." };
    const owner = e.ownerOf(u.at);
    if (!owner) return { ok: false, reason: "To miejsce nie ma właściciela: zajmują je budowniczowie." };
    if (owner === faction) return { ok: false, reason: "To już Twoje miasto." };
    if (!e.diplomacy.atWar(faction, owner)) return { ok: false, reason: `Nie jesteśmy w stanie wojny z ${e.diplomacy.name(owner)}: wypowiedz wojnę w panelu Dyplomacji.` };
    if (this.occupation(u.id)) return { ok: false, reason: "Armia już zajmuje to miasto." };
    if (this.defendersOf(u.at, faction).length) return { ok: false, reason: "W mieście stoją wrogie oddziały: najpierw trzeba je pobić." };
    return { ok: true };
  }

  occupy(faction: Id, unitId: number) {
    const r = this.canOccupy(faction, unitId);
    if (!r.ok) return r;
    const e = this.engine;
    const u = e.state.units.find((x) => x.id === unitId)!;
    const owning = e.ownerOf(u.at)!;
    const days = e.powers.gatesOpen(owning) ? e.powers.def!.rules.succession.coup.siegeDays : this.occupyDays(u.at, u);
    // The works of the town must be stormed first.
    if (e.starbase.garrison(u.at).length) {
      if (this.pending) return { ok: false, reason: "Najpierw rozstrzygnij czekającą bitwę." };
      this.begin(u.at, [u], this.defendersOf(u.at, faction), undefined, undefined, e.ownerOf(u.at)!);
      return { ok: true };
    }
    (this.state.occupations ??= []).push({ unit: u.id, city: u.at, daysLeft: days, daysTotal: days });
    const c = e.cityById.get(u.at)!;
    e.log(faction, `${u.name} zajmuje ${c.name} (${days} dni).`, c.region);
    const owner = e.ownerOf(u.at)!;
    e.log(owner, `${u.name} (${e.scenario.factions.find((f) => f.id === faction)?.name ?? faction}) zajmuje ${c.name}.`, c.region);
    return r;
  }

  /** Each day: occupations go on while the army stands in the town and nobody fights it there. */
  daily() {
    const list = this.state.occupations;
    if (!list?.length) return;
    const e = this.engine;
    this.state.occupations = list.filter((o) => {
      const u = e.state.units.find((x) => x.id === o.unit);
      // Gone, beaten, marched off, or the town changed hands meanwhile: it is over.
      if (!u || u.leg || u.route.length || u.at !== o.city || e.ownerOf(o.city) === u.faction || !e.ownerOf(o.city)) return false;
      // Peace was made meanwhile.
      if (!e.diplomacy.atWar(u.faction, e.ownerOf(o.city)!)) return false;
      // Hostile troops in the town hold it up until the battle is fought.
      if (this.defendersOf(o.city, u.faction).length) return true;
      if (--o.daysLeft > 0) return true;
      this.capture(o.city, u);
      return false;
    });
    if (!this.state.occupations.length) this.state.occupations = undefined;
  }

  /** The town changes hands: buildings and people stay; the old owner's work there stops. */
  capture(city: Id, u: Unit) {
    const e = this.engine;
    const cs = e.state.cities[city];
    const c = e.cityById.get(city);
    if (!cs || !c) return;
    const old = cs.owner;
    cs.owner = u.faction;
    e.races.takeOver(city);
    e.races.warpath.deed(u.faction, "townTaken", city);
    if (old) e.races.warpath.deed(old, "townLost", city);
    delete cs.governor;
    e.diplomacy.onCapture(city, u.faction, old);
    if (old && u.faction === e.state.player && e.sleeping(old)) e.powers.seized(old, city);
    const of = old ? e.state.factions[old] : undefined;
    if (of) of.projects = of.projects.filter((p) => p.city !== city);
    const g = e.unitLeader(u);
    if (g) g.xp = (g.xp ?? 0) + 8;
    const name = (f: Id | null) => e.scenario.factions.find((x) => x.id === f)?.name ?? f ?? "";
    e.log(u.faction, `${c.name} należy teraz do nas: ${u.name} zajęła miasto.`, c.region);
    if (old) e.log(old, `Utraciliśmy ${c.name}: miasto zajęła ${name(u.faction)}.`, c.region);
    for (const [f, won] of [[u.faction, true], [old, false]] as const) {
      const fs = f ? e.state.factions[f] : undefined;
      if (fs) e.wilds.notify(fs, {
        title: won ? `Zajęto ${c.name}` : `Utracono ${c.name}`,
        text: won
          ? `${u.name} wkracza na rynek ${c.name}. Mieszkańcy i budynki zostają; miasto płaci teraz nam.`
          : `${name(u.faction)} zajmuje ${c.name}. Budowy, które tam prowadziliśmy, przepadły.`,
        lines: [`Dawny właściciel: ${name(old)}.`],
        city,
        button: "Rozumiem",
      });
    }
  }

  /** Each month, companies in their own lands fill their ranks again. */
  monthly() {
    const e = this.engine;
    for (const u of e.state.units) {
      const refill = REFILL * Math.max(.2, 1 + e.bonus(u.faction, "recovery") + e.raids.bonus(e.state.factions[u.faction], "refill"));
      if (u.kind !== "army" || u.leg || u.inRaid || !u.companyMen || e.ownerOf(u.at) !== u.faction) continue;
      for (const key of Object.keys(u.companyMen)) {
        const slot = Number(key);
        const full = this.company(u.companies![slot], u.companyLevels?.[slot] ?? 1, u.companyKits?.[slot])?.soldiers ?? 0;
        const now = u.companyMen[slot] + Math.ceil(full * refill);
        if (now >= full) delete u.companyMen[slot];
        else u.companyMen[slot] = now;
      }
      if (!Object.keys(u.companyMen).length) u.companyMen = undefined;
    }
  }
}
