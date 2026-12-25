import type { ShipKind, Ships } from "../data/naval";
import { countShips, shipClasses, type ShipClass } from "./shipClasses";

/**
 * Sea battles: fully automatic and deterministic. The campaign runs one to its end at once; the view
 * steps the same simulation from the same setup, so what is watched is exactly what happened.
 *
 * Every ship has a captain of its own: warships look for a broadside and close in to board weakened
 * enemies, transports keep behind the line, a beaten side runs for the edge of the map. What a type of
 * ship is good at comes from shipClasses.ts. Fires spread until the crew puts them out or the powder
 * goes, masts are shot away one by one, and a burning ship is dangerous to its neighbours.
 */
export const SEA_W = 1200;
export const SEA_H = 720;
export const SEA_DT = 0.1;
const MAX_TIME = 210;
const BOARD = 34;
/** Chains with hooks reach this much further than a jump. */
const HOOKS = 1.9;
/** Reach of the thrown fire, the least and the most of a mortar, the rune gun. */
const THROW = 105;
const LOB = [95, 390] as const;
/** Bombs fall on what is nearly underneath. */
const DROP = 75;
/** Guns on a deck do not elevate well: an airship is that much harder to hit from below. */
const FROM_BELOW = 0.72;
const BEAM = 250;
const MAX_FIRES = 5;
/** Seconds a ship takes to go under. */
export const SINK_TIME = 11;
/** Ships are drawn a little larger than the rules see them, so the crews can be told apart. */
export const SHIP_DRAW = 1.28;

/** Where gun number `g` of a side stands, measured from the middle of the ship on the map. */
export const gunAlong = (cls: ShipClass, guns: number, g: number) => (g - (guns - 1) / 2) * Math.min(5.2, cls.long * SHIP_DRAW * 0.72 / guns);
/** How far apart two ships lie when they are fast to each other. */
export const alongside = (a: ShipClass, b: ShipClass) => (a.wide + b.wide) / 2 * SHIP_DRAW + 3;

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
  /** Colour of the canvas, for those with a taste of their own. */
  sails?: string;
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
  cls: ShipClass;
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
  /** Seconds since it began to sink, how it goes and the side it leans to. */
  sinking: number;
  end?: "founder" | "break" | "blast";
  list: 1 | -1;
  /** Fires on deck: place as a share of length and width, size 0..1. */
  fires: { x: number; y: number; size: number }[];
  /** Masts or chimneys shot away: which, over which side, when. */
  fallen: { mast: number; side: 1 | -1; time: number }[];
  /** Seconds until the special weapon is ready. */
  special: number;
  /** Personal habits: turning side, liked distance, haste. */
  bent: 1 | -1;
  liking: number;
  haste: number;
  /** Heart in hand-to-hand fighting. */
  nerve: number;
  phase: number;
}

export interface SeaShot {
  kind: "ball" | "jar" | "shell";
  /** Who fired, from which gun of which side. */
  ship: number;
  gun: number;
  side: 1 | -1;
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
export type SeaEvent =
  | { kind: "volley"; ship: number; side: 1 | -1 }
  | { kind: "splash" | "burst"; x: number; y: number }
  | { kind: "hit"; x: number; y: number; ship: number; heavy: boolean }
  | { kind: "beam"; ship: number; x: number; y: number }
  | { kind: "ram"; ship: number; target: number }
  | { kind: "fire" | "mast" | "blast" | "sink" | "board" | "taken"; ship: number };

export interface SeaResult {
  winner: 0 | 1;
  /** Ships each side sails away with, prizes included. */
  left: [Ships, Ships];
  /** Enemy ships taken by the winner. */
  prizes: Ships;
  seconds: number;
}

/** How far apart two hulls just touch: a ship takes up its length ahead and only its width abeam. */
const touching = (s: SeaShip, o: SeaShip) => {
  const to = Math.atan2(o.y - s.y, o.x - s.x);
  const room = (x: SeaShip) => (Math.abs(Math.cos(to - x.dir)) * x.cls.long + Math.abs(Math.sin(to - x.dir)) * x.cls.wide) * SHIP_DRAW * 0.5;
  return Math.min(room(s) + room(o), 70) + 2;
};

/** Whether one ship can get its hands on another: the same height, or hooks thrown up at an airship. */
const reaches = (s: ShipClass, o: ShipClass) => !!s.flies === !!o.flies || (s.special === "hooks" && !!o.flies);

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
      const list = shipClasses.filter((c) => c.role === "warship").concat(shipClasses.filter((c) => c.role === "transport")).flatMap((c) => Array<ShipClass>(side.ships[c.id] ?? 0).fill(c));
      const front = countShips(side.ships, "warship") || list.length;
      // The strongest in the middle of the line, the light ones on its wings.
      const middle = [...Array(front).keys()].sort((a, b) => Math.abs(a - (front - 1) / 2) - Math.abs(b - (front - 1) / 2) || a - b);
      const fighters = list.slice(0, front).sort((a, b) => b.power - a.power || a.id.localeCompare(b.id));
      [...fighters, ...list.slice(front)].forEach((cls, i) => {
        // A loose line of warships, the transports in a loose group behind it.
        const line = i < front;
        const n = line ? front : list.length - front, at = line ? middle[i] : i - front;
        const gap = Math.min(95, 560 / Math.max(1, n));
        // Ships without an escort are caught in the open, far from the edge they would run to.
        const caught = !countShips(side.ships, "warship") && side.look !== "beast" ? 330 : 0;
        const depth = (line ? 175 : 70) + caught + (this.random() - 0.5) * 46;
        const look = side.look ?? "ship";
        const hull = cls.hull * (look === "beast" ? 1.75 : 1), crew = cls.crew * (look === "beast" ? 1.6 : 1);
        this.ships.push({
          id: this.ships.length, side: s as 0 | 1, kind: cls.id, cls, look,
          x: s ? SEA_W - depth : depth,
          y: clamp(SEA_H / 2 + (at - (n - 1) / 2) * gap + (this.random() - 0.5) * 26, 50, SEA_H - 50),
          dir: (s ? Math.PI : 0) + (this.random() - 0.5) * 0.5, speed: cls.speed * 0.6,
          hull, maxHull: hull, crew, maxCrew: crew,
          reload: [this.random() * 4, this.random() * 4], state: "fight", sinking: 0, list: this.random() < 0.5 ? 1 : -1, fires: [], fallen: [], special: 3 + this.random() * 6,
          bent: this.random() < 0.5 ? 1 : -1, liking: 0.55 + this.random() * 0.35, haste: 0.88 + this.random() * 0.24, nerve: 0.8 + this.random() * 0.4, phase: this.random() * 6.28,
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
      ? a + (s.hull / s.cls.hull) * (0.4 + 0.6 * s.crew / s.cls.crew) * s.cls.power * this.setup.sides[side].skill : a, 0);
  }

  step() {
    this.events = [];
    this.time += SEA_DT;
    for (const s of this.ships) if (s.state === "sinking" && (s.sinking += SEA_DT) > SINK_TIME) s.state = "sunk";
    if (this.result) {
      // It is decided. Wrecks still go down and the last fires are put out, but nobody is hurt any more.
      this.shots = [];
      for (const s of this.ships) if (s.state !== "sinking") s.fires = s.fires.filter((f) => (f.size -= SEA_DT * 0.06) > 0);
      return;
    }
    for (const s of this.ships) if (this.active(s)) this.steer(s);
    this.burn();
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
      if (o.cls.role === "transport" && s.cls.role === "warship") d += 70; // the guns first
      if (o.state === "board") d += 40;
      if (o.hull < o.maxHull * 0.4) d -= 40;
      if (d < bd) (bd = d), (best = o);
    }
    return best;
  }

  private steer(s: SeaShip) {
    s.reload[0] -= SEA_DT;
    s.reload[1] -= SEA_DT;
    s.special -= SEA_DT;
    if (s.state === "board") {
      s.speed *= 0.9;
      return;
    }
    const foe = this.foeOf(s);
    let want = s.dir, haste = 1;
    const RANGE = s.cls.special === "mortar" ? 300 : s.cls.special === "fire" ? 125 : s.cls.range;
    const home = s.side ? 0 : Math.PI;
    if (s.state === "flee") {
      want = home;
      haste = 1.12;
    } else if (foe) {
      const to = Math.atan2(foe.y - s.y, foe.x - s.x), d = Math.hypot(foe.x - s.x, foe.y - s.y);
      if (s.cls.role === "transport") {
        // Keep behind the line and away from the guns.
        const post = s.side ? SEA_W - 110 : 110;
        want = d < 230 ? to + Math.PI : Math.atan2(Math.sin(this.time / 9 + s.phase) * 40, post - s.x + Math.cos(this.time / 7 + s.phase) * 30);
        haste = d < 230 ? 1 : 0.45;
      } else {
        const skill = this.setup.sides[s.side].skill;
        const board = reaches(s.cls, foe.cls) && (s.cls.special === "ram" || s.cls.special === "hooks" || s.look === "beast" || foe.cls.role === "transport" || foe.hull < foe.maxHull * 0.45 || s.crew * skill > foe.crew * 1.7);
        const liked = RANGE * s.liking;
        // With the baskets full an airship makes straight for the deck below.
        if (s.cls.special === "bombs" && s.special <= 0 && !foe.cls.flies && d < s.cls.range * 1.6) (want = to), (haste = 1.15);
        else if (board && s.cls.special !== "mortar" && d < s.cls.range * 1.1) (want = to), (haste = 1.1);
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
      this.unleash(s);
    }
    // Skerries, the edges and other ships bend the course.
    let ax = Math.cos(want), ay = Math.sin(want);
    for (const [x, y, r] of s.cls.flies ? [] : SKERRIES) {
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
      if (o === s || o.state === "sunk" || o.state === "away" || !o.cls.flies !== !s.cls.flies) continue;
      const dx = s.x - o.x, dy = s.y - o.y, d = Math.hypot(dx, dy) || 1;
      // Friends, wrecks, prizes and ships already fast to another are passed at a distance.
      const reach = o.side === s.side || o.state !== "fight" && o.state !== "flee" ? 44 + (o.cls.long + s.cls.long) / 5 : 0;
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
    s.dir = wrap(s.dir + clamp(turn, -1, 1) * s.cls.turn * SEA_DT * (0.5 + s.speed / s.cls.speed) * 1.25);
    // Canvas is all a sailing ship has; an engine pulls on with one chimney less.
    const drive = 1 - (s.cls.style === "dwarf" ? 0.25 : 0.55) * s.fallen.length / s.cls.masts;
    const top = s.cls.speed * drive * s.haste * haste * wreck * (1 - Math.min(0.45, Math.abs(turn) * 0.22));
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
      let foe: SeaShip | undefined, bd = s.cls.range;
      for (const o of this.ships) {
        if (o.side === s.side || !this.active(o) || o.state === "board") continue;
        const d = Math.hypot(o.x - s.x, o.y - s.y);
        if (d < bd && Math.abs(wrap(Math.atan2(o.y - s.y, o.x - s.x) - abeam)) < 0.55) (bd = d), (foe = o);
      }
      if (!foe) continue;
      s.reload[side] = (6.5 + this.random() * 3) * s.cls.reload / (0.6 + 0.4 * s.crew / s.maxCrew);
      this.events.push({ kind: "volley", ship: s.id, side: side ? 1 : -1 });
      const guns = Math.max(1, Math.round(s.cls.guns * (0.5 + 0.5 * s.crew / s.maxCrew)));
      const chance = clamp((0.78 - bd / s.cls.range * 0.42) * skill * (foe.cls.flies && !s.cls.flies ? FROM_BELOW : 1), 0.1, 0.9);
      for (let g = 0; g < guns; g++) {
        const along = gunAlong(s.cls, guns, g);
        const x = s.x + Math.cos(s.dir) * along, y = s.y + Math.sin(s.dir) * along;
        const hit = this.random() < chance;
        const lead = bd / 165;
        const spread = hit ? 9 : 34;
        this.shots.push({
          kind: "ball", ship: s.id, gun: along, side: side ? 1 : -1,
          // The guns go off one after another along the side.
          x, y, t: -g * 0.07 - this.random() * 0.05, time: lead, hit, target: foe.id, damage: (2.6 + this.random() * 3.4) * s.cls.shot,
          tx: foe.x + Math.cos(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread + (hit ? 0 : Math.cos(abeam) * 26),
          ty: foe.y + Math.sin(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread + (hit ? 0 : Math.sin(abeam) * 26),
        });
      }
    }
  }

  /** The weapon that only this type of ship has. */
  private unleash(s: SeaShip) {
    if (s.special > 0 || !s.cls.special || s.cls.special === "ram" || s.cls.special === "hooks") return;
    const what = s.cls.special, skill = this.setup.sides[s.side].skill;
    const [least, most] = what === "mortar" ? LOB : [0, what === "fire" ? THROW : what === "bombs" ? DROP : BEAM];
    // What is lobbed, thrown or dropped never reaches an airship.
    const lobbed = what === "mortar" || what === "fire" || what === "bombs";
    let foe: SeaShip | undefined, bd: number = most;
    for (const o of this.ships) {
      if (o.side === s.side || !this.active(o) || (o.state === "board" && what !== "bombs") || (lobbed && o.cls.flies)) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (d < bd && d >= least) (bd = d), (foe = o);
    }
    if (!foe) return;
    const to = Math.atan2(foe.y - s.y, foe.x - s.x), side = wrap(to - s.dir) > 0 ? 1 : -1;
    if (what === "rune") {
      s.special = 15 + this.random() * 5;
      this.events.push({ kind: "beam", ship: s.id, x: foe.x, y: foe.y });
      // Armour is no help against it.
      this.hurt(foe, (20 + this.random() * 10) / (1 - foe.cls.armor));
      this.kindle(foe, 0.7);
      foe.crew = Math.max(1, foe.crew - 3 - this.random() * 4);
      return;
    }
    if (what === "storm") {
      // Lightning called down on the enemy, and a second bolt on whoever sails too near to them.
      s.special = 13 + this.random() * 5;
      const near = this.ships.find((o) => o !== foe && o.side !== s.side && this.active(o) && Math.hypot(o.x - foe!.x, o.y - foe!.y) < 90);
      for (const [o, share] of [[foe, 1], [near, 0.5]] as const) if (o) {
        this.events.push({ kind: "beam", ship: s.id, x: o.x, y: o.y });
        this.hurt(o, (14 + this.random() * 8) * share);
        this.kindle(o, 0.55 * share);
        o.crew = Math.max(1, o.crew - (2 + this.random() * 3) * share);
        // Torn canvas and frightened hands: the target loses its way.
        o.speed *= 1 - 0.35 * share;
      }
      return;
    }
    if (what === "bombs") {
      // Boulders and burning pots, straight down.
      s.special = 8 + this.random() * 3;
      for (let i = 0; i < (s.cls.power > 1.5 ? 3 : 2); i++) {
        const time = 0.8, hit = this.random() < clamp(0.74 * skill, 0.1, 0.92), spread = hit ? 10 : 40;
        this.shots.push({
          kind: "shell", ship: s.id, gun: (i - 1) * 6, side, x: s.x, y: s.y, t: -i * 0.3, time, hit, target: foe.id, damage: 9 + this.random() * 8,
          tx: foe.x + Math.cos(foe.dir) * foe.speed * time + (this.random() - 0.5) * spread, ty: foe.y + Math.sin(foe.dir) * foe.speed * time + (this.random() - 0.5) * spread,
        });
      }
      return;
    }
    const jars = what === "fire" ? 4 : 2;
    s.special = what === "fire" ? 6 + this.random() * 2 : 8.5 + this.random() * 3;
    for (let i = 0; i < jars; i++) {
      const lead = what === "fire" ? 0.5 + bd / 110 : 1.6 + bd / 190;
      const hit = this.random() < clamp((what === "fire" ? 0.72 : 0.62) * skill * (foe.speed < 8 ? 1.2 : 1), 0.1, 0.92), spread = hit ? 12 : 58, along = (i - (jars - 1) / 2) * 7;
      this.shots.push({
        kind: what === "fire" ? "jar" : "shell", ship: s.id, gun: along, side, x: s.x + Math.cos(s.dir) * along, y: s.y + Math.sin(s.dir) * along,
        t: -i * 0.35 - this.random() * 0.1, time: lead, hit, target: foe.id, damage: what === "fire" ? 2 + this.random() * 2 : 11 + this.random() * 9,
        tx: foe.x + Math.cos(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread, ty: foe.y + Math.sin(foe.dir) * foe.speed * lead + (this.random() - 0.5) * spread,
      });
    }
  }

  /** Sets a ship on fire, if it burns at all. */
  private kindle(s: SeaShip, chance: number) {
    if (s.look !== "ship" || !this.active(s) || s.fires.length >= MAX_FIRES || this.random() > chance * s.cls.tinder) return;
    s.fires.push({ x: (this.random() - 0.5) * 0.76, y: (this.random() - 0.5) * 0.5, size: 0.28 });
    this.events.push({ kind: "fire", ship: s.id });
  }

  /** Fires grow and spread; the crew fights them with what hands it can spare. */
  private burn() {
    for (const s of this.ships) {
      if (!s.fires.length) continue;
      if (s.state === "taken" || s.state === "away") {
        s.fires = s.fires.filter((f) => (f.size -= SEA_DT * 0.12) > 0);
        continue;
      }
      if (!this.active(s)) continue;
      const hands = s.crew * this.setup.sides[s.side].skill * (0.0008 + 0.0004 * Math.min(3, s.fires.length)) * (s.state === "board" ? 0.3 : 1);
      let blaze = 0;
      for (const f of s.fires) {
        f.size = Math.min(1, f.size + (0.045 * s.cls.tinder * (0.4 + this.random() * 1.2) - hands / s.fires.length) * SEA_DT);
        if (f.size > 0) blaze += f.size;
      }
      s.fires = s.fires.filter((f) => f.size > 0);
      s.crew = Math.max(1, s.crew - blaze * 0.22 * SEA_DT);
      if (blaze > 0.9) {
        this.kindle(s, 0.05 * blaze * SEA_DT);
        const near = s.grapple === undefined ? undefined : this.ships[s.grapple];
        if (near) this.kindle(near, 0.05 * blaze * SEA_DT);
      }
      if (blaze > 2.6 && this.random() < 0.05 * SEA_DT) s.end = "blast", s.hull = 0;
      this.hurt(s, blaze * 0.95 * SEA_DT / (1 - s.cls.armor));
    }
  }

  private fly() {
    for (const shot of this.shots) {
      shot.t += SEA_DT;
      if (shot.t < shot.time) continue;
      const o = this.ships[shot.target];
      if (shot.hit && this.active(o)) {
        this.events.push({ kind: "hit", x: shot.tx, y: shot.ty, ship: o.id, heavy: shot.kind === "shell" });
        if (shot.kind === "shell") this.events.push({ kind: "burst", x: shot.tx, y: shot.ty });
        this.kindle(o, shot.kind === "jar" ? 0.7 : shot.kind === "shell" ? 0.16 : 0.045);
        const felled = o.fallen.length;
        if (o.look !== "beast" && felled < o.cls.masts && this.random() < (shot.kind === "ball" ? 0.03 : 0.07) * shot.damage / 4) {
          const mast = [...Array(o.cls.masts).keys()].filter((m) => !o.fallen.some((f) => f.mast === m));
          o.fallen.push({ mast: mast[Math.floor(this.random() * mast.length)], side: this.random() < 0.5 ? 1 : -1, time: this.time });
          this.events.push({ kind: "mast", ship: o.id });
        }
        this.hurt(o, shot.damage);
        if (this.random() < 0.3) o.crew = Math.max(1, o.crew - 1 - this.random() * 2);
      } else this.events.push({ kind: "splash", x: shot.tx, y: shot.ty });
    }
    this.shots = this.shots.filter((shot) => shot.t < shot.time);
  }

  /** Nobody sails over a rock, not even two ships locked together. */
  private aground() {
    for (const s of this.ships) if (s.state !== "sunk" && s.state !== "away" && !s.cls.flies) for (const [x, y, r] of SKERRIES) {
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1, least = r + 24;
      if (d < least) (s.x = x + dx / d * least), (s.y = y + dy / d * least);
    }
    // Nor through another ship.
    for (const s of this.ships) if (this.active(s) || s.state === "taken") for (const o of this.ships) {
      if (o.id <= s.id || o.id === s.grapple || !o.cls.flies !== !s.cls.flies || !(this.active(o) || o.state === "taken" || o.state === "sinking")) continue;
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy) || 1, least = touching(s, o);
      if (d >= least) continue;
      const push = (least - d) * 0.5 * Math.min(1, SEA_DT * 6);
      s.x -= dx / d * push; s.y -= dy / d * push; o.x += dx / d * push; o.y += dy / d * push;
    }
  }

  private hurt(s: SeaShip, damage: number) {
    if (!this.active(s)) return;
    s.hull -= damage * (1 - s.cls.armor);
    if (s.hull > 0) return;
    s.hull = 0;
    if (s.grapple !== undefined) this.release(s);
    this.sink(s);
  }

  private sink(s: SeaShip) {
    s.state = "sinking";
    const blaze = s.fires.reduce((a, f) => a + f.size, 0), roll = this.random();
    // Fire that finds the powder tears the ship apart, and whatever lies too close.
    s.end = s.look === "beast" ? "founder" : s.end ?? (roll < (s.look === "ship" ? 0.1 + blaze * 0.22 : 0) ? "blast" : roll < 0.62 ? "break" : "founder");
    this.events.push({ kind: "sink", ship: s.id });
    if (s.end !== "blast") return;
    this.events.push({ kind: "blast", ship: s.id });
    for (const o of this.ships) {
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (o === s || d > 78 || !this.active(o)) continue;
      this.kindle(o, 0.6);
      this.hurt(o, 24 * (1 - d / 78) + 3);
    }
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
      if (s.state === "fight" && s.cls.role === "warship") {
        const o = this.ships.find((x) => x.side !== s.side && (x.state === "fight" || x.state === "flee") && reaches(s.cls, x.cls) && Math.hypot(x.x - s.x, x.y - s.y) < Math.max(BOARD * (s.cls.special === "hooks" ? HOOKS : 1), touching(s, x) + 5));
        if (o) {
          // Iron first, questions later: a ram strikes before anybody jumps over.
          for (const [a, b] of [[s, o], [o, s]] as const) if (a.cls.special === "ram" && a.special <= 0 && this.active(a)) {
            a.special = 9;
            this.events.push({ kind: "ram", ship: a.id, target: b.id });
            b.crew = Math.max(1, b.crew * 0.87);
            this.hurt(b, 22 + a.speed * 0.6);
          }
          if (!this.active(s) || !this.active(o)) continue;
          s.state = o.state = "board";
          s.grapple = o.id;
          o.grapple = s.id;
          this.events.push({ kind: "board", ship: s.id });
        }
      }
      if (s.state !== "board" || s.grapple === undefined || s.grapple < s.id) continue;
      const o = this.ships[s.grapple];
      // Alongside: the hulls drift together and turn side by side.
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy) || 1, gap = (d - alongside(s.cls, o.cls)) * 0.5 * SEA_DT;
      s.x += dx / d * gap; s.y += dy / d * gap; o.x -= dx / d * gap; o.y -= dy / d * gap;
      const line = Math.atan2(dy, dx) + Math.PI / 2;
      for (const x of [s, o]) {
        const near = Math.abs(wrap(line - x.dir)) < Math.PI / 2 ? line : line + Math.PI;
        x.dir = wrap(x.dir + clamp(wrap(near - x.dir), -0.6, 0.6) * SEA_DT * 1.6);
      }
      const hit = (a: SeaShip, b: SeaShip) => a.crew * a.nerve * this.setup.sides[a.side].skill * 0.062 * (0.5 + this.random()) * SEA_DT * (b.look === "beast" ? 0.8 : 1);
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
        this.sink(loser);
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
      const guns = this.ships.some((s) => s.side === side && s.cls.role === "warship" && (s.state === "fight" || s.state === "board"));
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
    const count = (test: (s: SeaShip) => boolean): Ships => {
      const out: Ships = {};
      for (const s of this.ships) if (test(s)) out[s.kind] = (out[s.kind] ?? 0) + 1;
      return out;
    };
    const prizes = count((s) => s.side !== winner && s.state === "taken" && s.look === "ship" && s.hull > s.maxHull * 0.5);
    const own = (side: 0 | 1) => count((s) => s.side === side && (this.active(s) || s.state === "away" || (side === winner && s.state === "taken" && this.setup.sides[1 - winner].look !== "beast")));
    const kept = [own(0), own(1)] as [Ships, Ships];
    for (const [k, n] of Object.entries(prizes)) kept[winner][k] = (kept[winner][k] ?? 0) + n;
    this.result = { winner, left: kept, prizes, seconds: Math.round(this.time) };
  }
}

/** Fights a sea battle to its end. */
export function runSeaBattle(setup: SeaBattleSetup): SeaResult {
  const sim = new SeaSim(setup);
  while (!sim.result) sim.step();
  return sim.result;
}
