import type { Id } from "../data/types";
import type { TreatyKind } from "../data/diplomacy";
import type { Engine } from "./engine";
import type { WarState } from "./diplomacy";
import type { Unit } from "./state";

/** No wars between young realms before this many months; none on the player before the second number. */
const GRACE = 36, GRACE_PLAYER = 120;
/** A player smaller than this is left alone: losing the only town is no war but the end of the game. */
const PLAYER_TOWNS = 4;
/** Realms this many roads away still count as neighbours. */
const REACH = 20;
/** Days a realm rests after a war, wars it may see at once in the world, and armies worth sending to one. */
const REST_DAYS = 5 * 360, SAME_FOE_DAYS = 12 * 360, WORLD_WARS = 4, WAR_ARMY = 1500;
/** Months a war may last before both sides sign a peace of exhaustion. */
const LONGEST_WAR = 72;
const FRIENDLY: TreatyKind[] = ["embassy", "nonAggression", "tradeAgreement", "researchAgreement", "defensivePact", "alliance"];

export interface Character { name: string; desc: string; aggression: number; greed: number; caution: number; honor: number }

/** What kind of neighbour a realm is: its lore profile, bent by how it is ruled. */
export function character(engine: Engine, f: Id): Character {
  const ai = { ...engine.diplomacy.profile(f).ai };
  const rule = engine.state.factions[f]?.realm?.government;
  if (rule === "dictatorship") ai.aggression += 0.2;
  else if (rule === "council") ai.aggression -= 0.1;
  else if (rule === "merchant") ai.greed += 0.2;
  else if (rule === "theocracy") ai.honor += 0.1;
  else if (rule === "confederation") ai.caution += 0.1;
  const [name, desc] = ai.aggression >= 0.7 ? ["Zdobywcy", "Szukają pretekstu do wojny ze słabszymi sąsiadami."]
    : ai.greed >= 0.7 ? ["Chciwi kupcy", "Lubią układy, które się opłacają, i daniny od słabszych."]
    : ai.caution >= 0.7 ? ["Izolacjoniści", "Trzymają się swoich ziem i wolą pakty o nieagresji."]
    : ai.honor >= 0.7 ? ["Honorowi strażnicy", "Dotrzymują słowa i chętnie zawierają sojusze."]
    : ["Pragmatycy", "Idą tam, gdzie widzą korzyść."];
  return { name, desc, ...ai };
}

/** How computer realms deal with each other and with the player: claims, offers, wars and peace. */
export class StrategistSystem {
  constructor(private e: Engine) {}

  private get d() {
    return this.e.diplomacy;
  }

  private realm(f: Id) {
    return this.e.aiOf(f) === "expander" && !this.e.sleeping(f) && !this.d.landless(f) && !this.d.hasTrait(f, "noDiplomacy") && this.e.owned(f).length > 0;
  }

  private memory(f: Id) {
    return ((this.e.state.ai ??= {})[f] ??= {});
  }

  private months() {
    const s = this.e.scenario.startDate, now = this.e.state.date;
    return (now.year - s.year) * this.e.content.rules.calendar.monthsPerYear + now.month - s.month;
  }

  monthly() {
    if (!this.e.scenario.aiWars) return;
    const month = this.months();
    this.e.state.factionOrder.forEach((f, i) => {
      if (!this.realm(f)) return;
      const wars = this.d.wars().filter((w) => this.d.sideOf(w, f));
      if (wars.length) {
        const memory = this.memory(f);
        memory.foughtAt = this.e.state.tick;
        for (const w of wars) for (const foe of this.d.enemiesIn(w, f)) (memory.foes ??= {})[foe] = this.e.state.tick;
        this.march(f);
        for (const w of wars) this.settle(f, w);
      } else if ((month + i) % 3 === 0) {
        this.grudges(f);
        if (!this.attack(f)) this.offer(f);
      }
    });
  }

  private strength(f: Id) {
    return this.e.unitsOf(f).filter((u) => u.kind === "army").reduce((sum, u) => sum + this.e.armyPower(u), 0);
  }

  /** How badly A has to think of B before it moves against them. */
  private hostile(f: Id, t: Id) {
    return this.d.opinion(f, t) < character(this.e, f).aggression * 60 - 20;
  }

  private bound(f: Id, t: Id) {
    return this.d.fed.together(f, t) || this.d.pactsBetween(f, t).some((p) => p.kind !== "embassy");
  }

  /** Realms with a town within reach of ours. */
  private near(f: Id): Set<Id> {
    const e = this.e, seen = new Set<Id>(e.owned(f)), out = new Set<Id>();
    for (let ring = [...seen], step = 0; step < REACH; step++) {
      ring = ring.flatMap((c) => e.graph.neighbours(c).map((x) => x.to)).filter((c) => !seen.has(c) && !!seen.add(c));
      for (const c of ring) {
        const o = e.ownerOf(c);
        if (o && o !== f) out.add(o);
      }
    }
    return out;
  }

  private targets(f: Id) {
    return this.d.contacts(f).filter((t) => !this.e.sleeping(t) && !this.d.landless(t) && this.e.owned(t).length > 0 && !this.d.atWar(f, t) && !this.bound(f, t));
  }

  /** Rivalries and claims on the neighbours' border towns. */
  private grudges(f: Id) {
    const c = character(this.e, f);
    if (c.aggression < 0.5) return;
    const near = this.near(f);
    for (const t of this.targets(f)) {
      if (!this.hostile(f, t) || !near.has(t)) continue;
      if (c.aggression >= 0.65 && this.d.opinion(f, t) <= -30 && !this.d.peek(f, t)?.rival) this.d.apply(f, { kind: "action", target: t, action: "rival" });
      if (this.d.claimsOf(f).filter((x) => this.e.ownerOf(x.city) !== f).length >= 2) return;
      const town = this.e.owned(t).sort().find((x) => this.d.canClaim(f, x).ok);
      if (town) this.d.apply(f, { kind: "action", target: t, action: "claim", city: town });
    }
  }

  private attack(f: Id): boolean {
    const month = this.months(), memory = this.memory(f), c = character(this.e, f), player = this.e.state.player;
    if (month < GRACE || this.d.wars().length >= WORLD_WARS || this.d.overlordOf(f)) return false;
    if (memory.foughtAt !== undefined && this.e.state.tick - memory.foughtAt < REST_DAYS) return false;
    const mine = this.strength(f);
    if (mine < WAR_ARMY) return false;
    const margin = 1.6 - c.aggression * 0.5, near = this.near(f);
    const prey = this.targets(f)
      .filter((t) => (t !== player || (month >= GRACE_PLAYER && this.e.owned(player).length >= PLAYER_TOWNS)) && !this.d.truce(f, t) && this.hostile(f, t) && this.e.state.tick - (memory.foes?.[t] ?? -SAME_FOE_DAYS) >= SAME_FOE_DAYS
        && (near.has(t) || this.d.claimsOn(f, t).length > 0) && !this.d.wars().some((w) => this.d.sideOf(w, t)))
      .map((t) => ({ t, need: (this.strength(t) + this.d.defenders(t).filter((x) => x !== f && x !== t).reduce((sum, x) => sum + this.strength(x) / 2, 0)) * margin }))
      .filter((x) => mine >= x.need)
      .sort((a, b) => this.d.opinion(f, a.t) - this.d.opinion(f, b.t) || (a.t < b.t ? -1 : 1));
    for (const { t } of prey) for (const cb of this.d.casusBelli(f, t)) {
      // Only the most warlike march without any excuse.
      if (cb === "none" && c.aggression < 0.85) continue;
      for (const goal of [...this.d.def.casusBelli[cb].goals].sort((a) => (a === "conquest" ? -1 : 1))) {
        if (!this.d.declareWar(f, t, cb, goal).ok) continue;
        this.d.notify(t, "Wojna", `${this.d.name(f)} wypowiada nam wojnę (${this.d.def.casusBelli[cb].name}).`, []);
        this.march(f);
        return true;
      }
    }
    return false;
  }

  /** At most one letter a year: friends are offered treaties, the weak are asked to pay. */
  private offer(f: Id) {
    const memory = this.memory(f), c = character(this.e, f), player = this.e.state.player;
    if (memory.offeredAt !== undefined && this.e.state.tick - memory.offeredAt < 360) return;
    const inbox = (this.e.state.diplomacy?.proposals ?? []).filter((p) => p.to === player);
    const open = (t: Id) => t !== player || (inbox.length < 2 && !inbox.some((p) => p.from === f));
    const others = this.d.contacts(f).filter((t) => !this.d.atWar(f, t) && !this.d.enclave(t) && !this.e.sleeping(t) && this.e.owned(t).length > 0 && open(t))
      .sort((a, b) => this.d.opinion(f, b) - this.d.opinion(f, a) || (a < b ? -1 : 1));
    if (c.aggression >= 0.65 || c.greed >= 0.7) for (const t of [...others].reverse()) {
      if (!this.hostile(f, t) || this.bound(f, t) || !this.near(f).has(t) || this.d.power(f) < this.d.power(t) * 1.5) continue;
      if (!this.d.canAct(f, t, "demandTribute").ok) continue;
      this.d.apply(f, { kind: "action", target: t, action: "demandTribute" });
      memory.offeredAt = this.e.state.tick;
      return;
    }
    const near = c.aggression >= 0.6 ? this.near(f) : undefined;
    for (const t of others) for (const kind of FRIENDLY) {
      // The warlike tie no hands towards those next door, beyond an embassy.
      if (near?.has(t) && kind !== "embassy") continue;
      if (this.d.has(f, t, kind) || this.d.opinion(f, t) < Math.max(0, this.d.def.treaties[kind].minOpinion)) continue;
      if (!this.d.canPropose(f, t, kind).ok) continue;
      if (t !== player && !this.d.evaluateTreaty(f, t, kind).accept) continue;
      this.d.propose(f, t, kind);
      memory.offeredAt = this.e.state.tick;
      return;
    }
  }

  /** Armies retake what was lost, then go for the nearest enemy town they can beat. */
  private march(f: Id) {
    const e = this.e;
    const armies = e.unitsOf(f).filter((u) => u.kind === "army");
    const idle = armies.filter((u) => !u.leg && !u.route.length && !u.inRaid && !u.expedition && !e.war.occupation(u.id));
    const out = idle.filter((u) => {
      const owner = e.ownerOf(u.at);
      if (!owner || !this.d.atWar(f, owner) || (owner === e.state.player && e.owned(owner).length <= 1)) return true;
      e.war.occupy(f, u.id);
      return false;
    });
    // With three armies or more, one stays at home.
    const marching = armies.length > 2 ? out.slice(1) : out;
    if (!marching.length) return;
    const target = this.target(f, marching);
    if (target) for (const u of marching) if (u.at !== target) e.orderMove(u, target);
  }

  private target(f: Id, marching: Unit[]): Id | undefined {
    const e = this.e, from = marching[0].at, seen = new Set([from]);
    const force = marching.reduce((sum, u) => sum + e.armyPower(u), 0);
    for (let ring = [from]; ring.length;) {
      ring = ring.flatMap((c) => e.graph.neighbours(c).map((x) => x.to)).filter((c) => !seen.has(c) && !!seen.add(c)).sort();
      const found = ring.find((c) => {
        const owner = e.ownerOf(c);
        if (!owner || !this.d.atWar(f, owner)) return false;
        if (owner === e.state.player && e.owned(owner).length <= 1) return false;
        const there = e.state.units.filter((u) => u.at === c && u.kind === "army" && this.d.atWar(f, u.faction)).reduce((sum, u) => sum + e.armyPower(u), 0);
        return force >= there && !!e.borders.path(marching[0], from, c);
      });
      if (found) return found;
    }
    return undefined;
  }

  /** The side's leader offers peace: demands when winning, a way out when tired. */
  private settle(f: Id, w: WarState) {
    if (w.attackers[0] !== f && w.defenders[0] !== f) return;
    const months = this.d.monthsSince(w.start);
    if (months >= LONGEST_WAR) return void this.d.makePeace(w, f, []);
    if (months < 6 || months % 6 !== 0) return;
    const other = this.d.otherLeader(w, f);
    if ((this.e.state.diplomacy?.proposals ?? []).some((p) => p.kind === "peace" && p.from === f && p.to === other)) return;
    const score = this.d.scoreFor(w, f);
    if (score >= 20) {
      let terms: Parameters<typeof this.d.offerPeace>[2] = [];
      const wanted = this.d.peaceOptions(f, w).map((o) => o.term).filter((t) => t.by === "receiver" && (t.kind === "cede" || t.kind === "reparations" || t.kind === "humiliate"));
      for (const term of wanted) {
        const more = [...terms, term];
        if (this.d.canPeace(f, w.id, more).ok && this.d.evaluatePeace(f, w, more).accept) terms = more;
      }
      this.d.offerPeace(f, w.id, terms);
    } else if (score <= -20 || (w.exhaustion[f] ?? 0) >= 60 || months >= 36) {
      if (!this.d.offerPeace(f, w.id, []).ok && score < 0) this.d.offerPeace(f, w.id, [{ kind: "reparations", by: "proposer" }]);
    }
  }
}
