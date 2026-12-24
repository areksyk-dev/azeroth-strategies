import type { ShipKind, Ships } from "../data/naval";

/**
 * Sea battles: fully automatic and deterministic. The campaign runs one to its end at once; the view
 * steps the same simulation from the same setup, so what is watched is exactly what happened.
 *
 * Every ship has a captain of its own: warships look for a broadside and close in to board weakened
 * enemies, transports keep behind the line, a beaten side runs for the edge of the map.
 */
export const SEA_W = 1200;
export const SEA_H = 720;
export const SEA_DT = 0.1;
const MAX_TIME = 210;
const RANGE = 185;
const BOARD = 34;

/** The one shared map of sea battles: skerries every ship steers round. x, y, radius. */
export const SKERRIES: readonly (readonly [number, number, number])[] = [
  [600, 120, 46], [664, 152, 24], [430, 610, 40], [382, 640, 22], [845, 520, 30], [355, 205, 20],
];

export interface SeaSideSetup {
  name: string;
  color: string;
  ships: Ships;
  /** Quality of the crews, 1 = ordinary. */
  skill: number;
  look?: "ship" | "ghost" | "beast";
}

export interface SeaBattleSetup {
  seed: number;
  sides: [SeaSideSetup, SeaSideSetup];
}

export type SeaShipState = "fight" | "board" | "flee" | "sinking" | "sunk" | "taken" | "away";

export interface SeaShip {
  id: number;
  side: 0 | 1;
  kind: ShipKind;
  look: "ship" | "ghost" | "beast";
  x: number;
  y: number;
  /** Heading in radians, 0 = east. */
  dir: number;
  speed: number;
  hull: number;
  maxHull: number;
  crew: number;
  maxCrew: number;
  /** Seconds until the port and starboard guns are ready. */
  reload: [number, number];
  state: SeaShipState;
  /** The ship it fights hand to hand. */
  grapple?: number;
  /** Seconds since it began to sink. */
  sinking: number;
  /** Personal habits: turning side, liked distance, haste. */
  bent: 1 | -1;
  liking: number;
  haste: number;
  phase: number;
}

export interface SeaShot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  time: number;
  hit: boolean;
  target: number;
  damage: number;
}

/** What the view should show for the last step. */
export type SeaEvent = { kind: "volley"; ship: number; side: 1 | -1 } | { kind: "splash" | "hit"; x: number; y: number } | { kind: "sink" | "board" | "taken"; ship: number };

export interface SeaResult {
  winner: 0 | 1;
  /** Ships each side sails away with, prizes included. */
  left: [Ships, Ships];
  /** Enemy ships taken by the winner. */
  prizes: Ships;
  seconds: number;
}

const HULL: Record<ShipKind, number> = { transport: 78, warship: 110 };
const CREW: Record<ShipKind, number> = { transport: 22, warship: 56 };
const GUNS: Record<ShipKind, number> = { transport: 2, warship: 7 };
const SPEED: Record<ShipKind, number> = { transport: 19, warship: 25 };
const TURN: Record<ShipKind, number> = { transport: 0.32, warship: 0.46 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class SeaSim {
  readonly ships: SeaShip[] = [];
  shots: SeaShot[] = [];
  events: SeaEvent[] = [];
  time = 0;
  result?: SeaResult;
  /** Sides that have given up. */
  readonly broken: [boolean, boolean] = [false, false];
  private rng: number;
  private readonly start: [number, number];

  constructor(readonly setup: SeaBattleSetup) {
    this.rng = setup.seed | 0;
    setup.sides.forEach((side, s) => {
      const list: ShipKind[] = [...Array<ShipKind>(side.ships.warship).fill("warship"), ...Array<ShipKind>(side.ships.transport).fill("transport")];
      const front = list.filter((k) => k === "warship").length || list.length;
      list.forEach((kind, i) => {
        // A loose line of warships, the transports in a loose group behind it.
        const line = kind === "warship" || front === list.length;
        const n = line ? front : list.length - front, at = line ? i : i - front;
        const gap = Math.min(95, 560 / Math.max(1, n));
        // Ships without an escort are caught in the open, far from the edge they would run to.
        const caught = !side.ships.warship && side.look !== "beast" ? 330 : 0;
        const depth = (line ? 175 : 70) + caught + (this.random() - 0.5) * 46;
        const look = side.look ?? "ship";
        const hull = HULL[kind] * (look === "beast" ? 1.75 : 1), crew = CREW[kind] * (look === "beast" ? 1.6 : 1);
        this.ships.push({
          id: this.ships.length, side: s as 0 | 1, kind, look,
          x: s ? SEA_W - depth : depth,
          y: clamp(SEA_H / 2 + (at - (n - 1) / 2) * gap + (this.random() - 0.5) * 26, 50, SEA_H - 50),
          dir: (s ? Math.PI : 0) + (this.random() - 0.5) * 0.5, speed: SPEED[kind] * 0.6,
          hull, maxHull: hull, crew, maxCrew: crew,
          reload: [this.random() * 4, this.random() * 4], state: "fight", sinking: 0,
          bent: this.random() < 0.5 ? 1 : -1, liking: 0.55 + this.random() * 0.35, haste: 0.88 + this.random() * 0.24, phase: this.random() * 6.28,
        });
      });
    });
    this.start = [this.strength(0), this.strength(1)];
  }

  private random() {
    let t = (this.rng = (this.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private active(s: SeaShip) {
    return s.state === "fight" || s.state === "board" || s.state === "flee";
  }

  /** Fighting strength of a side's ships still in the battle. */
  strength(side: 0 | 1) {
    return this.ships.reduce((a, s) => s.side === side && (s.state === "fight" || s.state === "board")
      ? a + (s.hull / HULL[s.kind]) * (0.4 + 0.6 * s.crew / CREW[s.kind]) * (s.kind === "warship" ? 1 : 0.2) * this.setup.sides[side].skill : a, 0);
  }

  step() {
    if (this.result) return;
    this.events = [];
    this.time += SEA_DT;
    for (const s of this.ships) if (this.active(s)) this.steer(s);
      else if (s.state === "sinking" && (s.sinking += SEA_DT) > 7) s.state = "sunk";
    this.fly();
    this.board();
    this.aground();
    this.morale();
    this.finish();
  }

  private foeOf(s: SeaShip): SeaShip | undefined {
    let best: SeaShip | undefined, bd = Infinity;
    for (const o of this.ships) {
      if (o.side === s.side || !this.active(o)) continue;
      let d = Math.hypot(o.x - s.x, o.y - s.y);
      if (o.kind === "transport" && s.kind === "warship") d += 70; // the guns first
      if (o.state === "board") d += 40;
      if (o.hull < o.maxHull * 0.4) d -= 40;
      if (d < bd) (bd = d), (best = o);
    }
    return best;
  }

  private steer(s: SeaShip) {
    s.reload[0] -= SEA_DT;
    s.reload[1] -= SEA_DT;
    if (s.state === "board") {
      s.speed *= 0.9;
      return;
    }
    const foe = this.foeOf(s);
    let want = s.dir, haste = 1;
    const home = s.side ? 0 : Math.PI;
    if (s.state === "flee") {
      want = home;
      haste = 1.12;
    } else if (foe) {
      const to = Math.atan2(foe.y - s.y, foe.x - s.x), d = Math.hypot(foe.x - s.x, foe.y - s.y);
      if (s.kind === "transport") {
        // Keep behind the line and away from the guns.
        const post = s.side ? SEA_W - 110 : 110;
        want = d < RANGE * 1.25 ? to + Math.PI : Math.atan2(Math.sin(this.time / 9 + s.phase) * 40, post - s.x + Math.cos(this.time / 7 + s.phase) * 30);
        haste = d < RANGE * 1.25 ? 1 : 0.45;
      } else {
        const skill = this.setup.sides[s.side].skill;
        const board = s.look === "beast" || foe.kind === "transport" || foe.hull < foe.maxHull * 0.45 || s.crew * skill > foe.crew * 1.7;
        const liked = RANGE * s.liking;
        if (board && d < RANGE * 1.1) (want = to), (haste = 1.1);
        else if (d > liked * 1.25) want = to + s.bent * 0.22;
        else if (Math.abs(wrap(to - s.dir)) < 0.5 && d < liked * 0.6) want = to + s.bent * 1.9;
        else {
          // Lie broadside on: turn the nearer way to put the enemy abeam.
          const side = wrap(to - s.dir) >= 0 ? 1 : -1;
          want = to - side * (Math.PI / 2 - clamp((d - liked) / liked, -0.4, 0.4));
          haste = 0.75;
        }
      }
      this.fire(s);
    }
    // Skerries, the edges and other ships bend the course.
    let ax = Math.cos(want), ay = Math.sin(want);
    for (const [x, y, r] of SKERRIES) {
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1, reach = r + 62;
      if (d < reach) {
        const push = ((reach - d) / 62) ** 1.3 * 2.4;
        // Round it, not away from it.
        const side = dx * Math.sin(s.dir) - dy * Math.cos(s.dir) > 0 ? 1 : -1;
        ax += (dx / d) * push + (-dy / d) * side * push * -0.5;
        ay += (dy / d) * push + (dx / d) * side * push * -0.5;
      }
    }
    for (const o of this.ships) {
      if (o === s || o.state === "sunk" || o.state === "away") continue;
      const dx = s.x - o.x, dy = s.y - o.y, d = Math.hypot(dx, dy) || 1;
      const reach = o.side === s.side || o.state === "sinking" ? 62 : 0;
      if (d < reach) (ax += dx / d * (1 - d / reach) * 1.7), (ay += dy / d * (1 - d / reach) * 1.7);
    }
    if (s.state !== "flee") {
      if (s.x < 60) ax += (60 - s.x) / 30;
      if (s.x > SEA_W - 60) ax -= (s.x - SEA_W + 60) / 30;
    }
    if (s.y < 55) ay += (55 - s.y) / 25;
    if (s.y > SEA_H - 55) ay -= (s.y - SEA_H + 55) / 25;
    const turn = wrap(Math.atan2(ay, ax) + Math.sin(this.time * 0.7 + s.phase) * 0.06 - s.dir);
    const wreck = 0.55 + 0.45 * s.hull / s.maxHull;
    s.dir = wrap(s.dir + clamp(turn, -1, 1) * TURN[s.kind] * SEA_DT * (0.5 + s.speed / SPEED[s.kind]) * 1.25);
    const top = SPEED[s.kind] * s.haste * haste * wreck * (1 - Math.min(0.45, Math.abs(turn) * 0.22));
    s.speed += (top - s.speed) * SEA_DT * 0.5;
    s.x += Math.cos(s.dir) * s.speed * SEA_DT;
    s.y += Math.sin(s.dir) * s.speed * SEA_DT;
    if (s.state === "flee" && (s.x < -30 || s.x > SEA_W + 30)) s.state = "away";
  }

  private fire(s: SeaShip) {
    const skill = this.setup.sides[s.side].skill;
    for (const side of [0, 1] as const) {
      if (s.reload[side] > 0) continue;
      const abeam = s.dir + (side ? Math.PI / 2 : -Math.PI / 2);
      let foe: SeaShip | undefined, bd = RANGE;
      for (const o of this.ships) {
        if (o.side === s.side || !this.active(o) || o.state === "board") continue;
        const d = Math.hypot(o.x - s.x, o.y - s.y);
        if (d < bd && Math.abs(wrap(Math.atan2(o.y - s.y, o.x - s.x) - abeam)) < 0.55) (bd = d), (foe = o);
      }
      if (!foe) continue;
      s.reload[side] = (6.5 + this.random() * 3) / (0.6 + 0.4 * s.crew / s.maxCrew);
      this.events.push({ kind: "volley", ship: s.id, side: side ? 1 : -1 });
      const guns = Math.max(1, Math.round(GUNS[s.kind] * (0.5 + 0.5 * s.crew / s.maxCrew)));
      const chance = clamp((0.78 - bd / RANGE * 0.42) * skill, 0.1, 0.9);
      for (let g = 0; g < guns; g++) {
        const along = (g - (guns - 1) / 2) * 5.2;
        const x = s.x + Math.cos(s.dir) * along, y = s.y + Math.sin(s.dir) * along;
        const hit = this.random() < chance;
        const lead = bd / 165;
        const spread = hit ? 9 : 34;
        this.shots.push({
          x, y, t: -this.random() * 0.5, time: lead, hit, target: foe.id, damage: 2.6 + this.random() * 3.4,
          tx: foe.x + Math.cos(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread + (hit ? 0 : Math.cos(abeam) * 26),
          ty: foe.y + Math.sin(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread + (hit ? 0 : Math.sin(abeam) * 26),
        });
      }
    }
  }

  private fly() {
    for (const shot of this.shots) {
      shot.t += SEA_DT;
      if (shot.t < shot.time) continue;
      const o = this.ships[shot.target];
      if (shot.hit && this.active(o)) {
        this.events.push({ kind: "hit", x: shot.tx, y: shot.ty });
        this.hurt(o, shot.damage);
        if (this.random() < 0.3) o.crew = Math.max(1, o.crew - 1 - this.random() * 2);
      } else this.events.push({ kind: "splash", x: shot.tx, y: shot.ty });
    }
    this.shots = this.shots.filter((shot) => shot.t < shot.time);
  }

  /** Nobody sails over a rock, not even two ships locked together. */
  private aground() {
    for (const s of this.ships) if (s.state !== "sunk" && s.state !== "away") for (const [x, y, r] of SKERRIES) {
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1, least = r + 24;
      if (d < least) (s.x = x + dx / d * least), (s.y = y + dy / d * least);
    }
  }

  private hurt(s: SeaShip, damage: number) {
    s.hull -= damage;
    if (s.hull > 0) return;
    s.hull = 0;
    if (s.grapple !== undefined) this.release(s);
    s.state = "sinking";
    this.events.push({ kind: "sink", ship: s.id });
  }

  private release(s: SeaShip) {
    const o = s.grapple === undefined ? undefined : this.ships[s.grapple];
    s.grapple = undefined;
    if (o?.grapple === s.id) {
      o.grapple = undefined;
      if (o.state === "board") o.state = this.broken[o.side] ? "flee" : "fight";
    }
  }

  private board() {
    for (const s of this.ships) {
      if (s.state === "fight" && s.kind === "warship") {
        const o = this.ships.find((x) => x.side !== s.side && (x.state === "fight" || x.state === "flee") && Math.hypot(x.x - s.x, x.y - s.y) < BOARD);
        if (o) {
          s.state = o.state = "board";
          s.grapple = o.id;
          o.grapple = s.id;
          this.events.push({ kind: "board", ship: s.id });
        }
      }
      if (s.state !== "board" || s.grapple === undefined || s.grapple < s.id) continue;
      const o = this.ships[s.grapple];
      // Alongside: the hulls drift together and turn side by side.
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy) || 1, gap = (d - 21) * 0.5 * SEA_DT;
      s.x += dx / d * gap; s.y += dy / d * gap; o.x -= dx / d * gap; o.y -= dy / d * gap;
      const line = Math.atan2(dy, dx) + Math.PI / 2;
      for (const x of [s, o]) {
        const near = Math.abs(wrap(line - x.dir)) < Math.PI / 2 ? line : line + Math.PI;
        x.dir = wrap(x.dir + clamp(wrap(near - x.dir), -0.6, 0.6) * SEA_DT);
      }
      const hit = (a: SeaShip, b: SeaShip) => a.crew * this.setup.sides[a.side].skill * 0.062 * (0.5 + this.random()) * SEA_DT * (b.look === "beast" ? 0.8 : 1);
      const lossO = hit(s, o), lossS = hit(o, s);
      o.crew -= lossO;
      s.crew -= lossS;
      if (s.look === "beast") this.hurt(o, 3.2 * SEA_DT);
      if (o.look === "beast") this.hurt(s, 3.2 * SEA_DT);
      if (!this.active(s) || !this.active(o)) continue;
      const loser = s.crew < 4 ? s : o.crew < 4 ? o : undefined;
      if (!loser) continue;
      this.release(loser);
      loser.crew = Math.max(0, loser.crew);
      if (loser.look === "beast") {
        loser.state = "sinking";
        this.events.push({ kind: "sink", ship: loser.id });
      } else {
        loser.state = "taken";
        loser.speed = 0;
        this.events.push({ kind: "taken", ship: loser.id });
      }
    }
  }

  private morale() {
    const now = [this.strength(0), this.strength(1)] as const;
    for (const side of [0, 1] as const) {
      if (this.broken[side]) continue;
      const foe = now[1 - side], beast = this.setup.sides[side].look === "beast";
      const guns = this.ships.some((s) => s.side === side && s.kind === "warship" && (s.state === "fight" || s.state === "board"));
      const beaten = !beast && now[side] < this.start[side] * 0.42 && foe > now[side] * 1.7;
      if (beaten || (!guns && foe > now[side]) || (this.time > MAX_TIME && now[side] <= foe)) {
        this.broken[side] = true;
        for (const s of this.ships) if (s.side === side && s.state === "fight") s.state = "flee";
      }
    }
  }

  private finish() {
    const left = ([0, 1] as const).map((side) => this.ships.some((s) => s.side === side && (s.state === "fight" || s.state === "board")));
    // The pursuit goes on until the last fleeing ship is caught or away.
    const running = this.ships.some((s) => s.state === "flee");
    if (left[0] && left[1]) return;
    if (running && this.time < MAX_TIME + 60) return;
    const winner: 0 | 1 = left[0] === left[1] ? (this.broken[0] && !this.broken[1] ? 1 : 0) : left[0] ? 0 : 1;
    const count = (test: (s: SeaShip) => boolean): Ships => ({
      transport: this.ships.filter((s) => s.kind === "transport" && test(s)).length,
      warship: this.ships.filter((s) => s.kind === "warship" && test(s)).length,
    });
    const prizes = count((s) => s.side !== winner && s.state === "taken" && s.look === "ship" && s.hull > s.maxHull * 0.5);
    const own = (side: 0 | 1) => count((s) => s.side === side && (this.active(s) || s.state === "away" || (side === winner && s.state === "taken" && this.setup.sides[1 - winner].look !== "beast")));
    const kept = [own(0), own(1)] as [Ships, Ships];
    kept[winner].transport += prizes.transport;
    kept[winner].warship += prizes.warship;
    this.result = { winner, left: kept, prizes, seconds: Math.round(this.time) };
  }
}

/** Fights a sea battle to its end. */
export function runSeaBattle(setup: SeaBattleSetup): SeaResult {
  const sim = new SeaSim(setup);
  while (!sim.result) sim.step();
  return sim.result;
}
