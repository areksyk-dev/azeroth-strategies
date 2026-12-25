import type { SeaBattleRecord } from "../../core/sim/naval";
import { alongside, gunAlong, SEA_DT, SEA_H, SEA_W, SeaSim, SHIP_DRAW, SINK_TIME, type SeaShip } from "../../core/battle/seaSim";
import type { ShipStyle } from "../../core/battle/shipClasses";
import { barrel, beastPicture, dice, hullPicture, paintSea, rigOf, sailorPicture, sailPicture, SCALE, spot, stackPicture, wheels, type SeaLook } from "./seaArt";

/** One man of a crew. He exists only in the picture: the rules know a crew by its number. */
interface Man {
  /** Place on the deck, in the ship's own directions. */
  x: number; y: number; tx: number; ty: number;
  wait: number; pace: number; step: number; hat: number; face: number; blow: number;
  /** Aboard the enemy during a boarding. */
  across: number;
  bold: number;
  /** Carries a full bucket to the fire. */
  bucket: boolean;
}
interface Fallen { x: number; y: number; dir: number; hat: number; side: 0 | 1; style: ShipStyle; look: SeaLook }
type PuffKind = "smoke" | "fire" | "flame" | "foam" | "dark" | "mist" | "blue";
interface Puff { kind: PuffKind; x: number; y: number; vx: number; vy: number; r: number; grow: number; life: number; max: number; a: number }
interface Bit { x: number; y: number; vx: number; vy: number; h: number; vh: number; life: number; color: string; long: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; fast: number }
interface Drift { x: number; y: number; dir: number; life: number; kind: "plank" | "barrel" | "man" | "boat"; side: 0 | 1 }
/** Somebody in the air between the rail and the water. */
interface Leap { x: number; y: number; X: number; Y: number; t: number; hat: number; side: 0 | 1; style: ShipStyle; look: SeaLook }
interface Tracer { x: number; y: number; X: number; Y: number; life: number }
interface Beam { ship: number; x: number; y: number; life: number }
interface Mark { x: number; y: number; r: number; turn: number }
type Place = { x: number; y: number; dir: number };

const SHOWN = 0.46;
const TAU = Math.PI * 2;
/** Slices a sinking hull is cut into, so the water can close over it bit by bit. */
const SLICES = 16;
const BEAM_TIME = 0.9;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Everything that moves on the picture. It only watches the simulation, so it can never change the result. */
export class SeaStage {
  sim: SeaSim;
  acc = 0;
  private before: Place[] = [];
  private crews: Man[][] = [];
  private fallen: Fallen[][] = [];
  private puffs: Puff[] = [];
  private bits: Bit[] = [];
  private rings: Ring[] = [];
  private drift: Drift[] = [];
  private leaps: Leap[] = [];
  private tracers: Tracer[] = [];
  private beams: Beam[] = [];
  /** Per ship: shot holes and burns, when each gun last fired, how it reels, when it was tied to another. */
  private marks: Mark[][] = [];
  private kicks: Map<number, number>[] = [];
  private reel: number[] = [];
  private tied: number[] = [];
  private turn: number[] = [];
  /** Water still troubled over a wreck. */
  private graves: { x: number; y: number; life: number; burning: boolean }[] = [];
  private quake = 0;
  private flash = 0;
  private readonly calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  private wakes: { x: number; y: number; dir: number }[][] = [];
  private rnd: () => number;
  private time = 0;
  private readonly sea = paintSea();
  private readonly art = {
    smoke: spot([[0, "rgba(236,232,220,.85)"], [0.5, "rgba(206,204,196,.42)"], [1, "rgba(180,184,182,0)"]]),
    dark: spot([[0, "rgba(38,34,32,.8)"], [0.55, "rgba(52,48,46,.36)"], [1, "rgba(60,58,56,0)"]]),
    fire: spot([[0, "rgba(255,246,190,1)"], [0.3, "rgba(255,186,74,.85)"], [0.65, "rgba(226,84,24,.4)"], [1, "rgba(150,40,10,0)"]]),
    // Flames lie over each other in dozens, so each is thin and red, or the fire would be a white blot.
    flame: spot([[0, "rgba(255,186,84,.6)"], [0.35, "rgba(240,112,32,.42)"], [0.7, "rgba(176,44,12,.2)"], [1, "rgba(110,20,6,0)"]]),
    foam: spot([[0, "rgba(240,252,250,.75)"], [0.5, "rgba(214,240,238,.32)"], [1, "rgba(200,232,232,0)"]]),
    blue: spot([[0, "rgba(236,252,255,1)"], [0.3, "rgba(134,220,255,.8)"], [0.65, "rgba(52,128,220,.35)"], [1, "rgba(30,70,180,0)"]]),
    mist: spot([[0, "rgba(168,240,222,.5)"], [0.6, "rgba(130,214,196,.18)"], [1, "rgba(120,200,190,0)"]]),
  };
  private readonly glow: HTMLCanvasElement[];
  readonly colors: [string, string];
  cam = { x: SEA_W / 2, y: SEA_H / 2, z: 1 };
  free = false;
  /** The ship the picture stays with, and until when. */
  private eye = -1;
  private look = 0;

  constructor(readonly record: SeaBattleRecord) {
    this.sim = new SeaSim(record.setup);
    this.rnd = dice(record.setup.seed ^ 0x51f);
    const [a, b] = record.setup.sides;
    this.colors = [a.color, b.color];
    this.glow = this.colors.map((c) => {
      const n = c.replace("#", ""), h = n.length === 3 ? [...n].map((x) => x + x).join("") : n;
      // Very dark flags get a lighter glow, or it would be lost on the water.
      const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0), dark = Math.max(...rgb) < 90;
      const col = (dark ? [206, 74, 62] : rgb).join(",");
      return spot([[0, `rgba(${col},.95)`], [0.4, `rgba(${col},.5)`], [1, `rgba(${col},0)`]]);
    });
    this.sim.ships.forEach((s) => {
      this.crews.push(s.look === "beast" ? [] : Array.from({ length: Math.round(s.maxCrew * SHOWN) }, () => this.man(s)));
      this.fallen.push([]);
      this.wakes.push([]);
      this.marks.push([]);
      this.kicks.push(new Map());
      this.reel.push(0);
      this.tied.push(-9);
      this.turn.push(this.rnd() * 6);
    });
    this.remember();
  }

  private remember() {
    this.before = this.sim.ships.map(({ x, y, dir }) => ({ x, y, dir }));
  }

  private man(s: SeaShip): Man {
    const [x, y] = this.place(s);
    return { x, y, tx: x, ty: y, wait: this.rnd() * 4, pace: 5 + this.rnd() * 5, step: this.rnd() * 6, hat: Math.floor(this.rnd() * 6), face: this.rnd() * TAU, blow: 0, across: 0, bold: this.rnd(), bucket: false };
  }

  /** A free spot on the deck. */
  private place(s: SeaShip): [number, number] {
    const { long, wide } = s.cls, x = (this.rnd() - 0.52) * long * 0.8;
    const room = wide * 0.34 * (x > long * 0.2 ? 0.55 : 1);
    return [x, (this.rnd() * 2 - 1) * room];
  }

  /** Plays the battle on by `dt` seconds of its own time. */
  advance(dt: number) {
    this.time += dt;
    this.acc += dt;
    while (this.acc >= SEA_DT) {
      this.remember();
      this.sim.step();
      this.watch();
      this.acc -= SEA_DT;
    }
    this.live(dt);
  }

  /** To the end at once: what is left on the water. */
  finish() {
    while (!this.sim.result) this.sim.step();
    this.sim.ships.forEach((s) => { if (s.state === "sinking") s.state = "sunk"; });
    this.remember();
    this.puffs = []; this.leaps = []; this.tracers = []; this.beams = []; this.graves = []; this.bits = []; this.rings = []; this.wakes = this.wakes.map(() => []);
    this.sim.ships.forEach((s, i) => { this.crews[i].length = Math.min(this.crews[i].length, Math.round(s.crew * SHOWN)); this.crews[i].forEach((m) => (m.across = 0)); });
  }

  private at(i: number) {
    const s = this.sim.ships[i], b = this.before[i], t = Math.min(1, this.acc / SEA_DT);
    return { x: lerp(b.x, s.x, t), y: lerp(b.y, s.y, t), dir: b.dir + Math.atan2(Math.sin(s.dir - b.dir), Math.cos(s.dir - b.dir)) * t };
  }

  private puff(kind: Puff["kind"], x: number, y: number, r: number, life: number, vx = 0, vy = 0, grow = 6, a = 1) {
    if (this.puffs.length < 1300) this.puffs.push({ kind, x, y, r, life, max: life, vx, vy, grow, a });
  }

  private splinters(x: number, y: number, n: number, of: 0 | 1 | 2 = 0) {
    for (let i = 0; i < n && this.bits.length < 500; i++) {
      const a = this.rnd() * TAU, v = 8 + this.rnd() * 34;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, h: 2, vh: 14 + this.rnd() * 26, life: 1.1, color: [["#8b6036", "#c59a5e", "#4a2c13"], ["#9fe6d6"], ["#8d959c", "#3c4248", "#e0b469"]][of][i % (of === 1 ? 1 : 3)], long: 1 + this.rnd() * 2.2 });
    }
  }

  /** A point of a ship's deck on the map. */
  private spot(p: Place, x: number, y: number): [number, number] {
    return [p.x + (Math.cos(p.dir) * x - Math.sin(p.dir) * y) * SHIP_DRAW, p.y + (Math.sin(p.dir) * x + Math.cos(p.dir) * y) * SHIP_DRAW];
  }

  /** Turns what happened in the last step into smoke, fire and water. */
  private watch() {
    const ships = this.sim.ships;
    // Every gun speaks for itself, at the moment its ball leaves.
    for (const shot of this.sim.shots) if (shot.t >= 0 && shot.t < SEA_DT) this.muzzle(shot);
    for (const e of this.sim.events) {
      if (e.kind === "volley") {
        // The gun crews of that side jump back and reload.
        for (const m of this.crews[e.ship]) if (m.bold < 0.6 && !m.bucket) { m.ty = e.side * ships[e.ship].cls.wide * 0.3; m.tx = m.x; m.wait = 2 + this.rnd() * 2; m.blow = 0.3; }
      } else if (e.kind === "splash") {
        this.plume(e.x, e.y, 1);
      } else if (e.kind === "burst") {
        for (let i = 0; i < 7; i++) this.puff("fire", e.x + (this.rnd() - 0.5) * 8, e.y + (this.rnd() - 0.5) * 8, 5 + this.rnd() * 4, 0.3 + this.rnd() * 0.3, 0, 0, 22);
        for (let i = 0; i < 6; i++) this.puff("dark", e.x, e.y, 4, 2 + this.rnd() * 1.6, (this.rnd() - 0.5) * 16, (this.rnd() - 0.5) * 16 - 5, 7, 0.8);
        this.splinters(e.x, e.y, 16);
        this.shakes(1.6);
      } else if (e.kind === "hit") {
        const s = ships[e.ship], c = Math.cos(-s.dir), n = Math.sin(-s.dir), dx = (e.x - s.x) / SHIP_DRAW, dy = (e.y - s.y) / SHIP_DRAW;
        const x = Math.max(-s.cls.long * 0.44, Math.min(s.cls.long * 0.4, dx * c - dy * n)), y = Math.max(-s.cls.wide * 0.4, Math.min(s.cls.wide * 0.4, dx * n + dy * c));
        if (s.look !== "beast" && this.marks[e.ship].length < 26) this.marks[e.ship].push({ x, y, r: (e.heavy ? 2.6 : 1.1) + this.rnd() * 0.9, turn: this.rnd() * 6 });
        this.splinters(e.x, e.y, 9, s.look === "ghost" ? 1 : s.cls.style === "dwarf" ? 2 : 0);
        this.puff("fire", e.x, e.y, 3.4, 0.24, 0, 0, 18);
        this.puff("dark", e.x, e.y, 2.5, 1.5, 4, -3, 5, 0.7);
        this.reel[e.ship] += (y > 0 ? -1 : 1) * (e.heavy ? 0.1 : 0.035);
      } else if (e.kind === "fire") {
        for (let i = 0; i < 4; i++) this.puff("fire", ships[e.ship].x + (this.rnd() - 0.5) * 16, ships[e.ship].y + (this.rnd() - 0.5) * 8, 4, 0.5, 0, -4, 14);
      } else if (e.kind === "mast") {
        this.splinters(ships[e.ship].x, ships[e.ship].y, 14, ships[e.ship].cls.style === "dwarf" ? 2 : 0);
      } else if (e.kind === "beam") {
        this.beams.push({ ship: e.ship, x: e.x, y: e.y, life: BEAM_TIME });
        for (let i = 0; i < 12; i++) this.puff("blue", e.x + (this.rnd() - 0.5) * 24, e.y + (this.rnd() - 0.5) * 12, 4 + this.rnd() * 5, 0.5 + this.rnd() * 0.7, (this.rnd() - 0.5) * 24, (this.rnd() - 0.5) * 24, 12);
        this.splinters(e.x, e.y, 18);
        this.shakes(2);
      } else if (e.kind === "ram") {
        const s = ships[e.ship], [x, y] = this.spot(s, s.cls.long * 0.55, 0);
        this.splinters(x, y, 34);
        for (let i = 0; i < 10; i++) this.puff("foam", x, y, 3, 1 + this.rnd() * 0.7, (this.rnd() - 0.5) * 34, (this.rnd() - 0.5) * 34, 9);
        for (let i = 0; i < 5; i++) this.puff("smoke", x, y, 3, 1.6, (this.rnd() - 0.5) * 18, (this.rnd() - 0.5) * 18, 7, 0.8);
        this.reel[e.target] += 0.3;
        this.shakes(3);
        for (const m of this.crews[e.target]) if (m.bold > 0.86) this.leap(ships[e.target], this.at(e.target), m);
      } else if (e.kind === "blast") {
        this.blast(ships[e.ship]);
      } else if (e.kind === "sink") {
        const s = ships[e.ship];
        this.splinters(s.x, s.y, 34, s.look === "ghost" ? 1 : 0);
        for (let i = 0; i < 4; i++) this.puff("dark", s.x + (this.rnd() - 0.5) * 34, s.y + (this.rnd() - 0.5) * 14, 5, 2 + this.rnd() * 2, 8, -9, 6, 0.4);
        if (s.look !== "ship") continue;
        for (let i = 0; i < 12; i++) this.drift.push({ x: s.x + (this.rnd() - 0.5) * 58, y: s.y + (this.rnd() - 0.5) * 34, dir: this.rnd() * TAU, life: 26 + this.rnd() * 40, kind: i < 4 ? "barrel" : "plank", side: s.side });
        // A boat got away in time.
        if (s.end !== "blast") this.drift.push({ x: s.x + Math.sin(s.dir) * s.cls.wide * -s.list * 1.2, y: s.y - Math.cos(s.dir) * s.cls.wide * -s.list * 1.2, dir: s.side ? 0 : Math.PI, life: 70, kind: "boat", side: s.side });
      } else if (e.kind === "board") {
        const a = e.ship, b = ships[a].grapple;
        for (const id of b === undefined ? [a] : [a, b]) { this.tied[id] = this.time; for (const m of this.crews[id]) m.wait = 1 + this.rnd() * 1.8; }
      }
    }
  }

  private muzzle(shot: SeaSim["shots"][number]) {
    const s = this.sim.ships[shot.ship], out = s.dir + shot.side * Math.PI / 2, ghost = s.look === "ghost";
    if (shot.kind === "shell") {
      for (let i = 0; i < 8; i++) { const a = this.rnd() * TAU; this.puff("smoke", shot.x, shot.y, 3, 1.6 + this.rnd(), Math.cos(a) * 15, Math.sin(a) * 15, 6, 0.8); }
      this.puff("fire", shot.x, shot.y, 7, 0.3, 0, 0, 26);
      this.reel[shot.ship] += 0.05;
      return this.shakes(0.8);
    }
    if (shot.kind === "jar") return this.puff("fire", shot.x, shot.y, 4, 0.4, 0, 0, 10);
    const wide = s.cls.wide * SHIP_DRAW / 2 + 2, x = shot.x + Math.cos(out) * wide, y = shot.y + Math.sin(out) * wide, big = s.cls.shot;
    this.kicks[shot.ship].set(Math.round(shot.gun * 10) * shot.side + (shot.side > 0 ? 1e5 : 0), this.time);
    this.puff(ghost ? "mist" : "fire", x, y, 4.6 * big, 0.16 + this.rnd() * 0.12, Math.cos(out) * 26, Math.sin(out) * 26, 12);
    this.puff(ghost ? "mist" : "fire", x + Math.cos(out) * 4, y + Math.sin(out) * 4, 2.6 * big, 0.12, Math.cos(out) * 50, Math.sin(out) * 50, 4);
    for (let i = 0; i < 3; i++) this.puff(ghost ? "mist" : "smoke", x, y, (2.2 + this.rnd() * 2) * big, 1.8 + this.rnd() * 2.6, Math.cos(out) * (8 + this.rnd() * 20) + 3, Math.sin(out) * (8 + this.rnd() * 20) - 1, 4 + this.rnd() * 3, 0.42);
    this.reel[shot.ship] -= shot.side * 0.012 * big;
  }

  /** A column of water where a ball missed. */
  private plume(x: number, y: number, size: number) {
    this.rings.push({ x, y, r: 1.5, life: 1.4, max: 1.4, fast: 11 });
    for (let i = 0; i < 7; i++) this.puff("foam", x + (this.rnd() - 0.5) * 2, y - i * 1.5 * size, (2.4 - i * 0.2) * size, 0.55 + this.rnd() * 0.4, (this.rnd() - 0.5) * 6, -10 - i * 2.2, 4);
    for (let i = 0; i < 6 && this.bits.length < 500; i++) { const a = this.rnd() * TAU; this.bits.push({ x, y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, h: 3, vh: 22 + this.rnd() * 24, life: 0.9, color: "#e4f5f3", long: 0.9 }); }
  }

  private shakes(n: number) {
    if (!this.calm) this.quake = Math.min(7, this.quake + n);
  }

  /** The powder goes. */
  private blast(s: SeaShip) {
    this.shakes(6);
    if (!this.calm) this.flash = 0.5;
    this.rings.push({ x: s.x, y: s.y, r: 8, life: 0.9, max: 0.9, fast: 130 }, { x: s.x, y: s.y, r: 5, life: 1.8, max: 1.8, fast: 52 });
    for (let i = 0; i < 46; i++) {
      const a = this.rnd() * TAU, v = 10 + this.rnd() * 80;
      this.puff(i % 4 ? "flame" : "fire", s.x + Math.cos(a) * 5, s.y + Math.sin(a) * 5, 6 + this.rnd() * 9, 0.4 + this.rnd() * 0.9, Math.cos(a) * v, Math.sin(a) * v, 14);
      if (i % 2) this.puff("dark", s.x + Math.cos(a) * 9, s.y + Math.sin(a) * 9, 8 + this.rnd() * 7, 3.5 + this.rnd() * 4, Math.cos(a) * v * 0.35 + 5, Math.sin(a) * v * 0.35 - 6, 9, 0.5);
    }
    for (let i = 0; i < 70; i++) { const a = this.rnd() * TAU, v = 25 + this.rnd() * 95; this.bits.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, h: 4, vh: 30 + this.rnd() * 60, life: 2, color: ["#8b6036", "#c59a5e", "#2a190c", "#ff9d3c"][i % 4], long: 1.5 + this.rnd() * 5 }); }
    for (const m of [...this.crews[s.id]]) if (this.rnd() < 0.5) this.leap(s, s, m, 26 + this.rnd() * 34);
  }

  /** Over the rail, wanting to or not. */
  private leap(s: SeaShip, p: Place, m: Man, far = 9 + this.rnd() * 13) {
    const crew = this.crews[s.id], at = crew.indexOf(m);
    if (at < 0) return;
    crew.splice(at, 1);
    const [x, y] = this.spot(p, m.x, m.y), side = m.y === 0 ? 1 : Math.sign(m.y), a = p.dir + side * Math.PI / 2 + (this.rnd() - 0.5) * 0.9, d = s.cls.wide * SHIP_DRAW / 2 + far;
    this.leaps.push({ x, y, X: x + Math.cos(a) * d, Y: y + Math.sin(a) * d, t: 0, hat: m.hat, side: s.side, style: s.cls.style, look: s.look });
  }

  /** The crews go about their work and the smoke drifts, between and during the steps. */
  private live(dt: number) {
    const ships = this.sim.ships;
    ships.forEach((s, i) => {
      if (s.state === "sunk" || s.state === "away") { this.crews[i].length = 0; return; }
      const crew = this.crews[i], p = this.at(i), { long, wide } = s.cls;
      const foe = s.state === "board" && s.grapple !== undefined ? ships[s.grapple] : undefined;
      this.reel[i] *= Math.exp(-dt * 2.2);
      this.turn[i] += dt * (0.4 + s.speed * 0.22);
      this.hands(s, i, p, dt, foe);
      const side = foe && Math.sin(Math.atan2(foe.y - s.y, foe.x - s.x) - s.dir) > 0 ? 1 : -1;
      for (const m of crew) {
        m.blow -= dt;
        m.wait -= dt;
        // The bold go over the rail, the rest hold it.
        const over = foe && m.bold > 0.5 && m.wait < 0 ? 1 : 0;
        if (over || !foe) m.across += Math.sign(over - m.across) * Math.min(Math.abs(over - m.across), dt / 1.1);
        if (m.wait < 0) this.task(s, m, foe, side);
        const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
        if (d > 0.4) {
          const v = Math.min(d, m.pace * (foe || m.bucket || s.state === "sinking" ? 1.7 : s.fires.length ? 1.4 : 1) * dt);
          m.x += dx / d * v; m.y += dy / d * v; m.step += v * 1.9;
          m.face += turnTo(m.face, Math.atan2(dy, dx)) * Math.min(1, dt * 9);
        } else if (foe) m.face += turnTo(m.face, side * Math.PI / 2) * Math.min(1, dt * 7);
      }
      if (foe && i < foe.id) this.melee(s, foe, p, this.at(foe.id), dt);
      this.weather(s, i, p, dt, long, wide);
    });
    // Men with muskets, once the ships are close enough to see faces.
    ships.forEach((s, i) => {
      if (s.look === "beast" || (s.state !== "fight" && s.state !== "board" && s.state !== "flee") || this.rnd() > dt * 3.4) return;
      const near = ships.filter((o) => o.side !== s.side && o.state !== "sunk" && o.state !== "away" && o.state !== "taken" && o.state !== "sinking" && Math.hypot(o.x - s.x, o.y - s.y) < 92)[0];
      const men = this.crews[i].filter((m) => m.across < 0.1 && !m.bucket);
      if (!near || !men.length) return;
      const m = men[Math.floor(this.rnd() * men.length)], [x, y] = this.spot(this.at(i), m.x, m.y), X = near.x + (this.rnd() - 0.5) * 24, Y = near.y + (this.rnd() - 0.5) * 12;
      m.face = Math.atan2(Y - y, X - x) - s.dir; m.blow = 0.2;
      this.tracers.push({ x, y, X, Y, life: 0.12 });
      this.puff("fire", x + Math.cos(m.face + s.dir) * 2.6, y + Math.sin(m.face + s.dir) * 2.6, 1.3, 0.1, 0, 0, 4);
      this.puff("smoke", x, y, 1, 1, Math.cos(m.face + s.dir) * 9, Math.sin(m.face + s.dir) * 9, 3, 0.6);
    });
    // Fire and smoke behind what is thrown.
    for (const shot of this.sim.shots) if (shot.t > 0 && shot.kind !== "ball" && this.rnd() < dt * 40) {
      const t = Math.min(1, shot.t / shot.time), x = lerp(shot.x, shot.tx, t), y = lerp(shot.y, shot.ty, t) - Math.sin(t * Math.PI) * (shot.kind === "shell" ? 26 : 9);
      this.puff(shot.kind === "jar" ? "fire" : "smoke", x, y, shot.kind === "jar" ? 1.8 : 1.3, shot.kind === "jar" ? 0.35 : 0.9, 0, -2, 3, 0.7);
    }
    for (const l of this.leaps) l.t += dt / 0.85;
    for (const l of this.leaps) if (l.t >= 1 && l.look !== "ghost") {
      this.rings.push({ x: l.X, y: l.Y, r: 1, life: 1, max: 1, fast: 7 });
      for (let i = 0; i < 4; i++) this.puff("foam", l.X, l.Y, 1.4, 0.6, (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 8 - 4, 4);
      this.drift.push({ x: l.X, y: l.Y, dir: this.rnd() * TAU, life: 18 + this.rnd() * 26, kind: "man", side: l.side });
    }
    this.leaps = this.leaps.filter((l) => l.t < 1);
    for (const g of this.graves) {
      g.life -= dt;
      if (this.rnd() < dt * g.life * 2) this.puff("foam", g.x + (this.rnd() - 0.5) * 26, g.y + (this.rnd() - 0.5) * 16, 1.6, 1.1, 0, 0, 5, 0.8);
      if (this.rnd() < dt * 0.8) this.rings.push({ x: g.x, y: g.y, r: 4, life: 2.6, max: 2.6, fast: 9 });
      if (g.burning && this.rnd() < dt * 9) { const x = g.x + (this.rnd() - 0.5) * 34, y = g.y + (this.rnd() - 0.5) * 20; this.puff("fire", x, y, 2.4, 0.6, 1, -4, 3, 0.9); if (this.rnd() < 0.4) this.puff("dark", x, y, 3, 2.6, 5, -6, 5, 0.5); }
    }
    this.graves = this.graves.filter((g) => g.life > 0);
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
    for (const l of this.tracers) l.life -= dt;
    this.tracers = this.tracers.filter((l) => l.life > 0);
    this.quake *= Math.exp(-dt * 4);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    for (const p of this.puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 0.9; p.vy *= 1 - dt * 0.9; p.r += p.grow * dt; }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.h = Math.max(0, b.h + b.vh * dt); b.vh -= 70 * dt; if (!b.h) (b.vx *= 0.9), (b.vy *= 0.9); }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const r of this.rings) { r.life -= dt; r.r += dt * r.fast; }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const d of this.drift) {
      d.life -= dt; d.x += dt * 1.2;
      if (d.kind === "boat") d.x += Math.cos(d.dir) * dt * 5, d.y += Math.sin(this.time * 0.3 + d.y) * dt;
      else d.dir += dt * 0.05;
    }
    this.drift = this.drift.filter((d) => d.life > 0);
  }

  /** Keeps as many men on the picture as the rules say are left; where the others went depends on how. */
  private hands(s: SeaShip, i: number, p: Place, dt: number, foe?: SeaShip) {
    const crew = this.crews[i];
    if (s.state === "sinking") {
      // First the lee rail, then everybody.
      const rush = 0.15 + (s.sinking / SINK_TIME) * 1.5;
      for (const m of [...crew]) if (this.rnd() < dt * rush && !m.across) this.leap(s, p, m);
      return;
    }
    const want = Math.round(s.crew * SHOWN);
    while (crew.length > want) {
      const m = crew[Math.floor(this.rnd() * crew.length)], gone = this.rnd();
      if (s.look === "ship" && !m.across && gone < (s.fires.length ? 0.45 : foe ? 0.25 : 0.12)) { this.leap(s, p, m); continue; }
      crew.splice(crew.indexOf(m), 1);
      const body = { x: m.x, y: m.y, dir: this.rnd() * TAU, hat: m.hat, side: s.side, style: s.cls.style, look: s.look };
      // Those who boarded fall on the enemy's deck.
      const deck = m.across > 0.5 && foe && foe.look !== "beast" ? this.fallen[foe.id] : m.across ? undefined : this.fallen[i];
      if (deck && deck.length < 22) deck.push(deck === this.fallen[i] ? body : { ...body, x: m.x * 0.8, y: Math.sin(m.bold * 90) * 3 });
    }
  }

  /** What a man does next. */
  private task(s: SeaShip, m: Man, foe: SeaShip | undefined, side: number) {
    const { long, wide } = s.cls, fire = s.fires[Math.floor(m.bold * 97) % Math.max(1, s.fires.length)];
    if (foe) {
      m.bucket = false;
      m.tx = Math.max(-long * 0.36, Math.min(long * 0.32, m.x + (this.rnd() - 0.5) * 9));
      m.ty = side * wide * (0.12 + this.rnd() * 0.24);
      m.wait = -0.01;
      if (this.rnd() < 0.06) m.blow = 0.3;
    } else if (s.state === "sinking") {
      m.tx = (this.rnd() - 0.2) * long * 0.7; m.ty = s.list * wide * 0.42; m.wait = 0.8 + this.rnd();
    } else if (fire && s.state !== "taken" && m.bold < 0.62) {
      // Water from the rail to the fire, and back for more.
      if (m.bucket) {
        m.bucket = false; m.blow = 0.35;
        const [x, y] = this.spot(s, fire.x * long, fire.y * wide);
        for (let i = 0; i < 2; i++) this.puff("smoke", x + (this.rnd() - 0.5) * 5, y + (this.rnd() - 0.5) * 5, 1.8, 1, 0, -7, 5, 0.75);
        m.tx = fire.x * long + (this.rnd() - 0.5) * 14; m.ty = (this.rnd() < 0.5 ? -1 : 1) * wide * 0.38; m.wait = 0.9 + this.rnd() * 0.7;
      } else {
        m.bucket = true;
        const a = this.rnd() * TAU; m.tx = fire.x * long + Math.cos(a) * 4.5; m.ty = Math.max(-wide * 0.38, Math.min(wide * 0.38, fire.y * wide + Math.sin(a) * 3)); m.wait = 1 + this.rnd() * 0.7;
      }
    } else {
      m.bucket = false;
      [m.tx, m.ty] = this.place(s);
      m.wait = 1.5 + this.rnd() * 6;
      if (s.state === "taken") m.blow = this.rnd() < 0.5 ? 0.5 : 0;
    }
  }

  /** Hand to hand: blows, sparks, smoke, and men going over the side. */
  private melee(a: SeaShip, b: SeaShip, p: Place, q: Place, dt: number) {
    if (this.time - this.tied[a.id] < 1.2) return;
    for (const [s, from, to] of [[a, p, q], [b, q, p]] as const) {
      const men = this.crews[s.id].filter((m) => m.across > 0.9 || (m.across < 0.1 && m.wait < 0));
      for (let n = men.length * dt * 1.3; n > 0; n--) {
        if (n < 1 && this.rnd() > n) break;
        const m = men[Math.floor(this.rnd() * men.length)];
        m.blow = 0.28;
        const [x, y] = m.across > 0.9 ? this.boarder(m, to) : this.spot(from, m.x, m.y);
        if (this.rnd() < 0.55) for (let i = 0; i < 3 && this.bits.length < 500; i++) { const w = this.rnd() * TAU; this.bits.push({ x, y, vx: Math.cos(w) * 16, vy: Math.sin(w) * 16, h: 1, vh: 10, life: 0.3, color: "#ffe7a0", long: 0.7 }); }
        else if (this.rnd() < 0.3) this.puff("smoke", x, y, 1.2, 0.8, 2, -3, 3, 0.7);
      }
    }
  }

  /** Where a man stands on the enemy's deck. */
  private boarder(m: Man, q: Place): [number, number] {
    return this.spot(q, m.x * 0.8 + Math.sin(this.time * 0.7 + m.bold * 40) * 2, Math.sin(m.bold * 90) * 4.2 + Math.cos(this.time * 0.9 + m.bold * 70));
  }

  /** Foam, steam, smoke and flames of one ship. */
  private weather(s: SeaShip, i: number, p: Place, dt: number, long: number, wide: number) {
    const moving = s.state === "fight" || s.state === "flee";
    // Nothing that flies leaves foam behind.
    if (moving && s.look !== "beast" && !s.cls.flies) {
      const wake = this.wakes[i], last = wake[wake.length - 1];
      const x = p.x - Math.cos(p.dir) * long * 0.6, y = p.y - Math.sin(p.dir) * long * 0.6;
      if (!last || Math.hypot(last.x - x, last.y - y) > 5) wake.push({ x, y, dir: p.dir });
      if (wake.length > 26) wake.shift();
      if (this.rnd() < dt * s.speed * 0.5) this.puff("foam", p.x + Math.cos(p.dir) * long * 0.62, p.y + Math.sin(p.dir) * long * 0.62, 2.2, 0.8, Math.sin(p.dir) * 7 * (this.rnd() < 0.5 ? 1 : -1), Math.cos(p.dir) * 7, 5, 0.8);
      const wheel = rigOf(s.kind).wheel;
      if (wheel && this.rnd() < dt * s.speed * 0.8) { const [x, y] = this.spot(p, wheel[0] - wheel[1] / 2, (this.rnd() < 0.5 ? -1 : 1) * (wide / 2 + 2)); this.puff("foam", x, y, 2, 1.1, -Math.cos(p.dir) * 9, -Math.sin(p.dir) * 9, 4, 0.8); }
    } else if (this.wakes[i].length && this.rnd() < dt * 5) this.wakes[i].shift();
    // The boilers breathe; a broken chimney hisses.
    rigOf(s.kind).stacks?.forEach(([x, y], n) => {
      const down = s.fallen.some((f) => f.mast === n), [X, Y] = this.spot(p, x, y);
      if (s.state !== "sinking" && s.state !== "taken" && this.rnd() < dt * (down ? 9 : 3.5 + s.speed * 0.14)) this.puff(down || this.rnd() < 0.3 ? "smoke" : "dark", X, Y, down ? 1.6 : 2.4, 2.2 + this.rnd() * 1.8, 6 + this.rnd() * 3, -7 - this.rnd() * 4, 4.5, down ? 0.6 : 0.55);
      if (this.rnd() < dt * 1.2 && !down && moving) this.puff("fire", X, Y, 1.2, 0.5, 3, -9, 1, 0.8);
    });
    for (const f of s.fires) {
      if (this.rnd() < dt * (5 + f.size * 16)) { const [x, y] = this.spot(p, f.x * long + (this.rnd() - 0.5) * 11 * f.size, f.y * wide + (this.rnd() - 0.5) * 7 * f.size); this.puff("flame", x, y, 1.6 + f.size * 2.4, 0.45 + this.rnd() * 0.45, 3, -9 - f.size * 7, 2.5, 0.95); }
      if (this.rnd() < dt * (1.5 + f.size * 5)) { const [x, y] = this.spot(p, f.x * long, f.y * wide); this.puff("dark", x + 2, y - 5, 3 + f.size * 2, 2.4 + this.rnd() * 2, 10, -14, 5, 0.18 + f.size * 0.24); }
      if (this.rnd() < dt * f.size * 5 && this.bits.length < 500) { const [x, y] = this.spot(p, f.x * long, f.y * wide); this.bits.push({ x, y, vx: 6 + this.rnd() * 12, vy: -8 - this.rnd() * 14, h: 2, vh: 20, life: 1, color: "#ffb04a", long: 0.5 }); }
      if (this.rnd() < dt * f.size && this.marks[i].length < 26) this.marks[i].push({ x: f.x * long + (this.rnd() - 0.5) * 8, y: f.y * wide + (this.rnd() - 0.5) * 4, r: 1.6 + this.rnd() * 2, turn: this.rnd() * 6 });
    }
    const hurt = 1 - s.hull / s.maxHull;
    if (s.look === "ship" && hurt > 0.4 && s.state !== "sinking" && this.rnd() < dt * hurt * 5) { const [x, y] = this.spot(p, Math.sin(i * 7.3) * long * 0.36, 0); this.puff("dark", x, y, 3, 2.6 + this.rnd() * 2, 6, -6, 5, 0.25 * hurt + 0.1); }
    if (s.look === "ghost" && this.rnd() < dt * 5) this.puff("mist", p.x + (this.rnd() - 0.5) * 60, p.y + (this.rnd() - 0.5) * 30, 9, 3.4, 2, 0, 5, 0.5);
    if (s.look === "beast" && this.rnd() < dt * 12) this.puff("foam", p.x + (this.rnd() - 0.5) * 62, p.y + (this.rnd() - 0.5) * 50, 3, 1.2, 0, 0, 5, 0.8);
    if (s.state === "sinking") {
      const d = s.sinking / SINK_TIME;
      for (let n = dt * 26; n > 0; n--) if (this.rnd() < n) { const u = (this.rnd() - 0.5) * long, [x, y] = this.spot(p, u, (this.rnd() - 0.5) * wide * (1.1 + d * 0.6)); this.puff("foam", x, y, 1.8 + d * 1.6, 1.3, 0, 0, 6); }
      if (this.rnd() < dt * 1.6) this.rings.push({ x: p.x, y: p.y, r: 12, life: 2.4, max: 2.4, fast: 11 });
      if (d < 0.6 && s.look === "ship" && s.end !== "founder" && this.rnd() < dt * 9) this.puff("flame", p.x + (this.rnd() - 0.5) * 24, p.y + (this.rnd() - 0.5) * 12, 3, 0.6, 3, -7, 3, 0.9);
      if (s.sinking > SINK_TIME - 0.4 && !this.graves.some((g) => g.x === s.x && g.y === s.y)) this.graves.push({ x: s.x, y: s.y, life: 9, burning: s.end === "blast" });
    }
  }

  /** Follows the fighting ships unless the player moved the picture. */
  frame(dt: number, vw: number, vh: number) {
    const fit = this.fit(vw, vh);
    if (!this.free) {
      let live = this.sim.ships.map((s, i) => ({ s, p: this.at(i) })).filter(({ s }) => s.state !== "sunk" && s.state !== "away");
      // Where the guns are: transports waiting behind the line need not be in the picture.
      const near = live.filter(({ s, p }) => s.state === "sinking" ? s.sinking < 7 : s.state !== "taken" && live.some((o) => o.s.side !== s.side && o.s.state !== "taken" && o.s.state !== "sinking" && Math.hypot(o.p.x - p.x, o.p.y - p.y) < 330));
      if (near.length > 1) live = near;
      const wide = (list: typeof live) => Math.max((Math.max(...list.map((e) => e.p.x)) - Math.min(...list.map((e) => e.p.x))) / vw, (Math.max(...list.map((e) => e.p.y)) - Math.min(...list.map((e) => e.p.y))) / vh) * fit;
      if (live.length > 2 && wide(live) > 0.3) {
        // Too spread out to see any man: stay with one fight for a while, then look at the next hot spot.
        const heat = (s: SeaShip) => (s.state === "sinking" ? 5 : s.state === "board" ? 4 : 1) + s.fires.length * 1.2 + Math.max(0, ...[...this.kicks[s.id].values()].map((t) => 2.5 - (this.time - t) * 0.7));
        const watched = live.find((e) => e.s.id === this.eye);
        if (!watched || this.time > this.look) {
          const next = live.map((e) => ({ e, h: heat(e.s) + (e.s.id === this.eye ? -1.5 : 0) })).sort((a, b) => b.h - a.h)[0].e;
          this.eye = next.s.id;
          this.look = this.time + 9;
        }
        const at = live.find((e) => e.s.id === this.eye)!;
        live = live.filter((e) => e === at || Math.hypot(e.p.x - at.p.x, e.p.y - at.p.y) < 125);
      }
      if (live.length) {
        const xs = live.map((e) => e.p.x), ys = live.map((e) => e.p.y);
        const x0 = Math.max(0, Math.min(...xs) - 55), x1 = Math.min(SEA_W, Math.max(...xs) + 55), y0 = Math.max(0, Math.min(...ys) - 55), y1 = Math.min(SEA_H + 40, Math.max(...ys) + 85);
        const z = Math.min(3.1, Math.max(1, Math.min(vw / (x1 - x0), vh / (y1 - y0)) / fit)), k = 1 - Math.exp(-dt * 0.9);
        this.cam.x += ((x0 + x1) / 2 - this.cam.x) * k;
        this.cam.y += ((y0 + y1) / 2 - this.cam.y) * k;
        this.cam.z += (z - this.cam.z) * k;
      }
    }
    this.cam.z = Math.max(0.9, Math.min(6, this.cam.z));
    const s = fit * this.cam.z, mx = vw / 2 / s, my = vh / 2 / s;
    this.cam.x = mx * 2 >= SEA_W + 160 ? SEA_W / 2 : Math.max(mx - 80, Math.min(SEA_W + 80 - mx, this.cam.x));
    this.cam.y = my * 2 >= SEA_H + 160 ? SEA_H / 2 : Math.max(my - 80, Math.min(SEA_H + 80 - my, this.cam.y));
  }

  fit(vw: number, vh: number) {
    return Math.max(vw / (SEA_W + 60), vh / (SEA_H + 60));
  }

  draw(k: CanvasRenderingContext2D, vw: number, vh: number, dpr: number) {
    const s = this.fit(vw, vh) * this.cam.z * dpr;
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.fillStyle = "#123b4c";
    k.fillRect(0, 0, vw * dpr, vh * dpr);
    k.setTransform(s, 0, 0, s, vw * dpr / 2 - (this.cam.x + Math.sin(this.time * 61) * this.quake * 0.5) * s, vh * dpr / 2 - (this.cam.y + Math.cos(this.time * 53) * this.quake * 0.5) * s);
    k.drawImage(this.sea, -160, -160, SEA_W + 320, SEA_H + 320);
    this.glints(k);
    const ships = this.sim.ships;
    ships.forEach((_, i) => this.wake(k, i));
    for (const r of this.rings) { k.strokeStyle = `rgba(226,244,242,${0.6 * r.life / r.max})`; k.lineWidth = 0.8; k.beginPath(); k.ellipse(r.x, r.y, r.r, r.r * 0.92, 0, 0, TAU); k.stroke(); }
    for (const p of this.puffs) if (p.kind === "foam") this.cloud(k, p);
    k.globalAlpha = 1;
    for (const d of this.drift) this.flotsam(k, d);
    const places = ships.map((_, i) => this.at(i));
    ships.forEach((x, i) => { if (x.state === "sinking") this.ship(k, x, i, places); });
    ships.forEach((x, i) => { if (x.state !== "sinking" && x.state !== "sunk" && x.state !== "away") this.ship(k, x, i, places); });
    // Those who went over the rail are drawn on top of both ships.
    ships.forEach((x, i) => { if (x.state === "board") this.boarders(k, i, places); });
    for (const l of this.leaps) this.leaper(k, l);
    for (const p of this.puffs) if (p.kind !== "fire" && p.kind !== "flame" && p.kind !== "foam" && p.kind !== "blue") this.cloud(k, p);
    k.globalCompositeOperation = "lighter";
    for (const p of this.puffs) if (p.kind === "fire" || p.kind === "flame" || p.kind === "blue") this.cloud(k, p);
    this.blazes(k, places);
    this.rays(k, places);
    k.globalCompositeOperation = "source-over";
    k.globalAlpha = 1;
    for (const shot of this.sim.shots) {
      if (shot.t < 0) continue;
      if (shot.kind !== "ball") { this.thrown(k, shot); continue; }
      const t = Math.min(1, (shot.t + this.acc) / shot.time), x = lerp(shot.x, shot.tx, t), y = lerp(shot.y, shot.ty, t), h = Math.sin(t * Math.PI) * 9;
      k.fillStyle = "rgba(0,14,22,.35)"; k.beginPath(); k.ellipse(x + h * 0.5, y + h * 0.7, 1.1, 0.8, 0, 0, TAU); k.fill();
      k.fillStyle = "#17191b"; k.beginPath(); k.arc(x, y - h * 0.4, 1.25, 0, TAU); k.fill();
      k.fillStyle = "rgba(255,226,170,.75)"; k.beginPath(); k.arc(x - 0.35, y - h * 0.4 - 0.4, 0.4, 0, TAU); k.fill();
    }
    for (const b of this.bits) {
      k.globalAlpha = Math.min(1, b.life * 2);
      k.strokeStyle = b.color; k.lineWidth = 0.7;
      const a = b.x * 3 + b.life * 9;
      k.beginPath(); k.moveTo(b.x - Math.cos(a) * b.long / 2, b.y - b.h * 0.4 - Math.sin(a) * b.long / 2); k.lineTo(b.x + Math.cos(a) * b.long / 2, b.y - b.h * 0.4 + Math.sin(a) * b.long / 2); k.stroke();
    }
    k.globalAlpha = 1;
    this.shade(k);
    if (this.flash > 0) { k.fillStyle = `rgba(255,236,190,${this.flash * 0.7})`; k.fillRect(-160, -160, SEA_W + 320, SEA_H + 320); }
  }

  /** Fire jars and mortar bombs: high over the water, with their shadow under them. */
  private thrown(k: CanvasRenderingContext2D, shot: SeaSim["shots"][number]) {
    const t = Math.min(1, (shot.t + this.acc) / shot.time), x = lerp(shot.x, shot.tx, t), y = lerp(shot.y, shot.ty, t), shell = shot.kind === "shell", h = Math.sin(t * Math.PI) * (shell ? 60 : 20), r = shell ? 1.9 + h * 0.03 : 1.3 + h * 0.02;
    k.fillStyle = "rgba(0,14,22,.38)"; k.beginPath(); k.ellipse(x + h * 0.35, y + h * 0.5, r * 1.1, r * 0.8, 0, 0, TAU); k.fill();
    const Y = y - h * 0.42;
    k.globalCompositeOperation = "lighter";
    k.globalAlpha = shell ? 0.5 : 0.95; k.drawImage(this.art.fire, x - r * 3, Y - r * 3, r * 6, r * 6);
    k.globalAlpha = 1; k.globalCompositeOperation = "source-over";
    k.fillStyle = shell ? "#15171a" : "#5a2412"; k.beginPath(); k.arc(x, Y, r, 0, TAU); k.fill();
    k.fillStyle = shell ? "rgba(255,196,120,.9)" : "rgba(255,226,140,.95)"; k.beginPath(); k.arc(x - r * 0.3, Y - r * 0.35, r * 0.36, 0, TAU); k.fill();
  }

  /** The burning places themselves: a pool of light and tongues of flame that never stand still. */
  private blazes(k: CanvasRenderingContext2D, places: Place[]) {
    const img = this.art.flame;
    this.sim.ships.forEach((s, i) => {
      if (s.state === "sunk" || s.state === "away" || !s.fires.length) return;
      const dim = s.state === "sinking" ? 1 - s.sinking / SINK_TIME : 1;
      s.fires.forEach((f, n) => {
        const [x, y] = this.spot(places[i], f.x * s.cls.long, f.y * s.cls.wide), z = f.size * dim, pulse = 0.85 + Math.sin(this.time * 17 + n * 2) * 0.09 + Math.sin(this.time * 29 + n) * 0.06;
        k.globalAlpha = 0.5 * dim; k.drawImage(img, x - 15 * z * pulse - 4, y - 13 * z * pulse - 4, 30 * z * pulse + 8, 26 * z * pulse + 8);
        for (let j = 0; j < 7; j++) {
          const at = ((this.time * (1.5 + j * 0.13) + j * 0.37 + n * 0.6) % 1), w = (3 + (j % 3)) * (0.5 + z) * (1 - at * 0.75), h = w * 2.1;
          const X = x + Math.sin(j * 2.4 + n) * 6 * z + Math.sin(this.time * 6 + j) * 0.9 + at * 3, Y = y + Math.cos(j * 2.4 + n) * 3.6 * z - at * 11 * (0.4 + z);
          k.globalAlpha = (1 - at) * 0.95 * dim; k.drawImage(img, X - w, Y - h, w * 2, h * 1.7);
        }
      });
    });
    k.globalAlpha = 1;
  }

  /** The rune gun and the musket balls. */
  private rays(k: CanvasRenderingContext2D, places: Place[]) {
    k.lineCap = "round";
    this.sim.ships.forEach((s, i) => {
      if ((s.cls.special !== "rune" && s.cls.special !== "storm") || (s.state !== "fight" && s.state !== "board" && s.state !== "flee")) return;
      // The crystal gathers light before it strikes.
      const [x, y] = this.spot(places[i], 3, 0), r = (5 + 9 * clamp01(1 - s.special / 6)) * (1 + Math.sin(this.time * 9) * 0.07);
      k.globalAlpha = 0.35 + 0.6 * clamp01(1 - s.special / 6); k.drawImage(this.art.blue, x - r, y - r, r * 2, r * 2);
    });
    for (const b of this.beams) {
      const [x, y] = this.spot(places[b.ship], 3, 0), a = Math.min(1, b.life / BEAM_TIME * 1.6), n = 14, dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1;
      for (const [w, color, wild] of [[7, "rgba(60,140,240,.28)", 0.4], [3, "rgba(120,214,255,.65)", 1], [1.1, "rgba(240,253,255,1)", 0.7]] as const) {
        k.globalAlpha = a; k.strokeStyle = color; k.lineWidth = w * (0.8 + Math.sin(this.time * 40) * 0.2);
        k.beginPath(); k.moveTo(x, y);
        for (let j = 1; j <= n; j++) { const j1 = j / n, off = j === n ? 0 : Math.sin(j * 5.1 + Math.floor(this.time * 24) * 2.7) * 3.4 * wild; k.lineTo(x + dx * j1 - dy / d * off, y + dy * j1 + dx / d * off); }
        k.stroke();
      }
      for (const [X, Y, r] of [[x, y, 18], [b.x, b.y, 22]]) k.drawImage(this.art.blue, X - r, Y - r, r * 2, r * 2);
    }
    k.globalAlpha = 0.8; k.strokeStyle = "#ffe9b0"; k.lineWidth = 0.35;
    for (const l of this.tracers) { k.beginPath(); k.moveTo(l.x, l.y); k.lineTo(l.X, l.Y); k.stroke(); }
    k.globalAlpha = 1;
  }

  private leaper(k: CanvasRenderingContext2D, l: Leap) {
    const h = Math.sin(l.t * Math.PI) * 7, x = lerp(l.x, l.X, l.t), y = lerp(l.y, l.Y, l.t), z = 5 * (1 + h * 0.03);
    k.fillStyle = "rgba(0,16,24,.3)"; k.beginPath(); k.ellipse(x + 1, y + 1.5, 1.7, 1.2, 0, 0, TAU); k.fill();
    this.figure(k, x, y - h, Math.atan2(l.Y - l.y, l.X - l.x) + l.t * 4, sailorPicture(this.colors[l.side], l.look, l.t < 0.8 ? 2 : 3, l.hat, l.style), z);
  }

  /** Light running over the waves. */
  private glints(k: CanvasRenderingContext2D) {
    k.lineCap = "round";
    for (let i = 0; i < 240; i++) {
      const life = (this.time * (0.16 + (i % 7) * 0.02) + i * 0.618) % 1, n = Math.floor(this.time * (0.16 + (i % 7) * 0.02) + i * 0.618);
      const h = Math.sin((i + 1) * 91.7 + n * 47.3) * 43758.5, g = Math.sin((i + 1) * 17.9 + n * 71.1) * 24634.6;
      const x = (h - Math.floor(h)) * (SEA_W + 200) - 100 + life * 10, y = (g - Math.floor(g)) * (SEA_H + 200) - 100, l = 4 + (i % 9);
      k.strokeStyle = `rgba(206,238,232,${Math.sin(life * Math.PI) * 0.3})`; k.lineWidth = 0.7;
      k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + l / 2, y - 1.6, x + l, y); k.stroke();
    }
  }

  private wake(k: CanvasRenderingContext2D, i: number) {
    const w = this.wakes[i];
    if (w.length < 2) return;
    const wide = this.sim.ships[i].cls.wide;
    k.lineCap = "butt";
    for (const side of [-1, 1]) for (let j = 1; j < w.length; j++) {
      const age = 1 - j / w.length, spread = (p: { x: number; y: number; dir: number }, a: number) => [p.x - Math.sin(p.dir) * side * wide * (0.3 + a * 1.1), p.y + Math.cos(p.dir) * side * wide * (0.3 + a * 1.1)];
      const a = spread(w[j - 1], age + 1 / w.length), b = spread(w[j], age);
      k.strokeStyle = `rgba(224,244,242,${(1 - age) * 0.38})`; k.lineWidth = 1 + age * 1.6;
      k.beginPath(); k.moveTo(a[0], a[1]); k.lineTo(b[0], b[1]); k.stroke();
    }
    for (let j = 1; j < w.length; j++) {
      const age = 1 - j / w.length;
      const p = w[j - 1], q = w[j], a = wide * (0.35 + (age + 1 / w.length) * 0.9), b = wide * (0.35 + age * 0.9);
      k.fillStyle = `rgba(190,228,228,${(1 - age) * 0.15})`;
      k.beginPath(); k.moveTo(p.x - Math.sin(p.dir) * a, p.y + Math.cos(p.dir) * a); k.lineTo(q.x - Math.sin(q.dir) * b, q.y + Math.cos(q.dir) * b);
      k.lineTo(q.x + Math.sin(q.dir) * b, q.y - Math.cos(q.dir) * b); k.lineTo(p.x + Math.sin(p.dir) * a, p.y - Math.cos(p.dir) * a); k.fill();
    }
  }

  private flotsam(k: CanvasRenderingContext2D, d: Drift) {
    k.save();
    k.globalAlpha = Math.min(1, d.life / 5);
    k.translate(d.x, d.y + Math.sin(this.time * 1.7 + d.x) * 0.5);
    k.rotate(d.dir);
    if (d.kind === "plank") { k.fillStyle = "#6e4a26"; k.fillRect(-3.2, -0.6, 6.4, 1.2); }
    else if (d.kind === "barrel") { k.fillStyle = "#8a5d30"; k.beginPath(); k.ellipse(0, 0, 1.8, 1.3, 0, 0, TAU); k.fill(); k.strokeStyle = "#33200f"; k.lineWidth = 0.35; k.stroke(); }
    else if (d.kind === "boat") {
      const row = Math.sin(this.time * 3 + d.x * 0.1);
      k.strokeStyle = "#d8bd8a"; k.lineWidth = 0.45;
      for (const x of [-1.6, 1.4]) for (const s of [-1, 1]) { k.beginPath(); k.moveTo(x, s * 1.4); k.lineTo(x - row * 2.2, s * 5.4); k.stroke(); }
      k.fillStyle = "#2b1a0c"; k.beginPath(); k.ellipse(0, 0, 5.6, 2.4, 0, 0, TAU); k.fill(); k.fillStyle = "#b08a55"; k.beginPath(); k.ellipse(0, 0, 4.9, 1.8, 0, 0, TAU); k.fill();
      for (const x of [-2.6, 0, 2.4]) { k.fillStyle = this.colors[d.side]; k.beginPath(); k.ellipse(x + row * 0.3, 0, 0.9, 1.4, 0, 0, TAU); k.fill(); k.fillStyle = "#d9ab82"; k.beginPath(); k.arc(x + row * 0.4, 0, 0.75, 0, TAU); k.fill(); }
    } else {
      // Arms beat the water.
      const s = Math.sin(this.time * 6 + d.y); k.strokeStyle = "#e0b48c"; k.lineWidth = 0.55; k.beginPath(); k.moveTo(0, -0.8); k.lineTo(1.5 + s, -2); k.moveTo(0, 0.8); k.lineTo(1.5 - s, 2); k.stroke();
      k.fillStyle = "rgba(226,246,244,.4)"; k.beginPath(); k.arc(0, 0, 2.1 + Math.sin(this.time * 4 + d.y) * 0.5, 0, TAU); k.fill();
      k.fillStyle = this.colors[d.side]; k.beginPath(); k.ellipse(-0.6, 0, 0.9, 1.3, 0, 0, TAU); k.fill();
      k.fillStyle = "#e0b48c"; k.beginPath(); k.arc(0.4, 0, 0.8, 0, TAU); k.fill();
    }
    k.restore();
  }

  private cloud(k: CanvasRenderingContext2D, p: Puff) {
    k.globalAlpha = Math.min(1, p.life / p.max * 1.4) * p.a;
    k.drawImage(this.art[p.kind], p.x - p.r * 1.6, p.y - p.r * 1.6, p.r * 3.2, p.r * 3.2);
  }

  private put(k: CanvasRenderingContext2D, img: HTMLCanvasElement, x = 0, y = 0) {
    k.drawImage(img, x - img.width / SCALE / 2, y - img.height / SCALE / 2, img.width / SCALE, img.height / SCALE);
  }

  /** How deep the water stands over a part of a sinking ship: `u` runs from -0.5 at the stern to 0.5 at the bow. */
  private drowned(s: SeaShip, u: number) {
    if (s.state !== "sinking") return 0;
    const d = s.sinking / SINK_TIME;
    // It goes down by the stern or by the bow; a broken ship by its middle.
    return clamp01(d * 2.35 - (s.end === "founder" ? (s.list > 0 ? 0.5 + u : 0.5 - u) : Math.abs(u) * 2) * 1.3);
  }

  private ship(k: CanvasRenderingContext2D, s: SeaShip, i: number, places: Place[]) {
    const p = places[i], color = this.colors[s.side], { long, wide } = s.cls, d = s.state === "sinking" ? Math.min(1, s.sinking / SINK_TIME) : 0;
    // An airship hangs over the sea, rising and falling; shot down, it drops towards its shadow.
    const height = s.cls.flies ? (1 - d) : 0;
    k.save();
    k.translate(p.x, p.y + Math.sin(this.time * 1.1 + s.phase) * (s.cls.flies ? 1.8 : 0.5));
    k.rotate(p.dir);
    // Glow of the side, as under the soldiers on land.
    if (s.state !== "taken") { k.globalAlpha = Math.max(0, 1 - d * 1.6) * 0.55; k.drawImage(this.glow[s.side], -long * 1.05, -wide * 1.9, long * 2.1, wide * 3.8); }
    if (s.look === "beast") { k.globalAlpha = 1 - d; this.beast(k, s); k.restore(); return; }
    k.scale(SHIP_DRAW, SHIP_DRAW * (1 + Math.sin(this.time * 1.4 + s.phase) * 0.018 - Math.min(0.12, Math.abs(this.reel[i]))));
    // Shadow on the water.
    k.globalAlpha = 1 - d;
    k.save(); k.rotate(-p.dir); k.translate(2.4 + height * 17, 4 + height * 24); k.rotate(p.dir);
    k.fillStyle = s.cls.flies ? "rgba(2,20,30,.3)" : "rgba(2,20,30,.38)"; k.beginPath(); k.ellipse(0, 0, long * (0.54 - height * 0.08), wide * (0.58 - height * 0.08), 0, 0, TAU); k.fill(); k.restore();
    const ghost = s.look === "ghost" ? 0.72 + Math.sin(this.time * 2.2 + s.phase) * 0.12 : 1;
    k.rotate(this.reel[i] * 0.25);
    if (!d) { k.globalAlpha = ghost; this.deck(k, s, i, -0.5, 0.5); this.rigging(k, s, ghost); }
    else if (s.end === "founder") this.half(k, s, i, -0.5, 0.5, d, ghost, 0);
    else {
      // Broken in two: the halves lean apart as they fill.
      const crack = s.end === "blast" ? 0.06 : -0.02;
      this.half(k, s, i, -0.5, crack, d, ghost, -1);
      this.half(k, s, i, crack, 0.5, d, ghost, 1);
    }
    // The flag at the stern; a taken ship flies the victor's.
    k.globalAlpha = Math.max(0, 1 - this.drowned(s, -0.5) * 1.2) * (s.end === "blast" ? 0 : 1);
    const flag = s.state === "taken" ? this.colors[1 - s.side] : color, wave = this.time * 5 + s.phase;
    k.fillStyle = flag; k.strokeStyle = "rgba(250,235,200,.8)"; k.lineWidth = 0.35;
    k.beginPath(); k.moveTo(-long / 2, -1.6); k.quadraticCurveTo(-long / 2 - 3, -1.6 + Math.sin(wave) * 1.4, -long / 2 - 7, -1.6 + Math.sin(wave + 1) * 1.5);
    // Dwarven banners end in two tails.
    if (s.cls.style === "dwarf") k.lineTo(-long / 2 - 4.6, Math.sin(wave + 0.6) * 1.5);
    k.lineTo(-long / 2 - 7, 1.8 + Math.sin(wave + 1) * 1.5); k.quadraticCurveTo(-long / 2 - 3, 1.8 + Math.sin(wave) * 1.4, -long / 2, 1.6); k.closePath(); k.fill(); k.stroke();
    k.restore();
    if (s.state === "fight" || s.state === "board" || s.state === "flee") this.bar(k, s, p);
  }

  /** Part of a sinking ship with everything on it, leaning and filling with water. */
  private half(k: CanvasRenderingContext2D, s: SeaShip, i: number, from: number, to: number, d: number, ghost: number, end: -1 | 0 | 1) {
    const { long } = s.cls, wild = s.end === "blast" ? 1.7 : 1, ease = 1 - (1 - d) ** 2;
    k.save();
    k.translate(end * ease * 9 * wild, end * ease * 3 * s.list);
    k.rotate(end * ease * 0.34 * wild * s.list + (end ? 0 : ease * 0.12 * s.list));
    k.scale(1, 1 - ease * 0.42);
    const step = 1 / SLICES;
    for (let u = from; u < to - 1e-6; u += step) {
      const v = Math.min(to, u + step), wet = this.drowned(s, (u + v) / 2);
      if (wet >= 1) continue;
      k.globalAlpha = ghost * (1 - wet) ** 0.8;
      this.deck(k, s, i, u, v);
    }
    // The torn edge.
    if (end) {
      const x = (end < 0 ? to : from) * long; k.globalAlpha = 1 - this.drowned(s, 0); k.fillStyle = s.cls.style === "dwarf" ? "#191c1f" : "#24150a";
      k.beginPath(); k.moveTo(x, -s.cls.wide / 2);
      for (let n = 0; n <= 8; n++) k.lineTo(x - end * (n % 2 ? 2.6 : 0.4), (n / 8 - 0.5) * s.cls.wide);
      k.lineTo(x + end * 1.2, s.cls.wide / 2); k.lineTo(x + end * 1.2, -s.cls.wide / 2); k.fill();
    }
    this.rigging(k, s, ghost, from, to);
    k.restore();
  }

  /** Hull, scars, guns and men between two points of the ship's length. */
  private deck(k: CanvasRenderingContext2D, s: SeaShip, i: number, from: number, to: number) {
    const { cls } = s, { long } = cls, color = this.colors[s.side], hull = hullPicture(s.kind, color, s.look), w = hull.width / SCALE, h = hull.height / SCALE;
    const x0 = from <= -0.5 ? -w / 2 : from * long, x1 = to >= 0.5 ? w / 2 : to * long, inside = (x: number) => x >= x0 && x < x1;
    if (from <= -0.5 && to >= 0.5) wheels(k, cls, color, this.turn[i]);
    k.drawImage(hull, (x0 + w / 2) * SCALE, 0, (x1 - x0) * SCALE, hull.height, x0, -h / 2, x1 - x0, h);
    for (const m of this.marks[i]) if (inside(m.x)) {
      k.fillStyle = "rgba(14,9,6,.55)"; k.beginPath(); k.ellipse(m.x, m.y, m.r * 1.35, m.r, m.turn, 0, TAU); k.fill();
      k.fillStyle = "#0b0806"; k.beginPath();
      for (let n = 0; n < 7; n++) { const a = n / 7 * TAU + m.turn, r = m.r * (n % 2 ? 0.75 : 0.36); k.lineTo(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r); }
      k.fill();
    }
    for (let g = 0; g < cls.guns; g++) for (const side of [-1, 1] as const) {
      const along = gunAlong(cls, cls.guns, g);
      if (!inside(along / SHIP_DRAW)) continue;
      // Fewer hands serve fewer guns, so look for the nearest one that fired.
      let last = -9;
      for (const [key, t] of this.kicks[i]) { const right = key > 5e4; if (right === side > 0 && Math.abs((right ? key - 1e5 : -key) / 10 - along) < 2.7 && t > last) last = t; }
      const since = this.time - last;
      barrel(k, cls, s.look === "ghost", along / SHIP_DRAW, side, since < 1.6 ? 1.9 * Math.min(1, since * 14) * (1 - clamp01((since - 0.35) / 1.2)) : 0);
    }
    for (const f of this.fallen[i]) if (inside(f.x)) this.figure(k, f.x, f.y, f.dir, sailorPicture(this.colors[f.side], f.look, 3, f.hat, f.style), 3.6);
    for (const m of this.crews[i]) if (m.across < 0.08 && inside(m.x)) this.sailor(k, s, m, m.x, m.y, m.face);
  }

  /** Masts and chimneys: standing, falling or lying over the side. */
  private rigging(k: CanvasRenderingContext2D, s: SeaShip, ghost: number, from = -0.5, to = 0.5) {
    const rig = rigOf(s.kind), { long, wide } = s.cls, color = this.colors[s.side], down = s.state === "sinking" ? s.sinking / SINK_TIME : 0;
    const blaze = s.fires.reduce((a, f) => a + f.size, 0), torn = s.hull < s.maxHull * 0.55 || s.look === "ghost" || blaze > 1;
    const sails = this.record.setup.sides[s.side].sails;
    for (let m = 0; m < s.cls.masts; m++) {
      const x = rig.masts?.[m]?.[0] ?? rig.stacks?.[m]?.[0] ?? 0, y = rig.stacks?.[m]?.[1] ?? 0, dry = 1 - this.drowned(s, x / long);
      if (x < from * long || x >= to * long || dry <= 0) continue;
      const felled = s.fallen.find((f) => f.mast === m), since = felled ? this.sim.time + this.acc - felled.time : 0, fall = clamp01(since / 1.5) ** 2;
      if (rig.stacks) {
        const r = rig.stacks[m][2];
        k.globalAlpha = dry;
        if (felled) {
          // The chimney lies across the deck with its end in the water.
          const l = (wide * 0.5 + 5) * fall; k.save(); k.translate(x, y); k.rotate(felled.side * 0.25);
          k.fillStyle = "#1b1e21"; k.fillRect(-r, felled.side > 0 ? 0 : -l, r * 2, l); k.fillStyle = "rgba(255,240,210,.16)"; k.fillRect(-r * 0.6, felled.side > 0 ? 0 : -l, r * 0.6, l);
          k.fillStyle = "#b9803f"; k.fillRect(-r - 0.3, felled.side * l - 0.7, r * 2 + 0.6, 1.4);
          k.fillStyle = "#050505"; k.beginPath(); k.ellipse(0, 0, r * 0.9, r * 0.7, 0, 0, TAU); k.fill(); k.restore();
        } else this.put(k, stackPicture(r, color), x + down * 2, y);
        continue;
      }
      const half = rig.masts![m][1], sail = sailPicture(s.kind, m, color, s.look, torn, sails);
      k.save(); k.translate(x, 0);
      if (felled) {
        // Over the side it goes: the pole swings out, the canvas trails in the water.
        const l = half * 2.1 * fall, side = felled.side;
        k.rotate(side * 0.3 * Math.sin(m * 5 + 1));
        k.globalAlpha = 0.72 * dry * (1 - clamp01((since - 1) / 9) * 0.35);
        k.save(); k.translate(0, side * l * 0.62); k.rotate(side * fall * 0.5); k.scale(1 - fall * 0.35, 1 - fall * 0.45); this.put(k, sail); k.restore();
        k.globalAlpha = dry; k.strokeStyle = "#2f1c0d"; k.lineWidth = 1.7; k.lineCap = "butt"; k.beginPath(); k.moveTo(0, 0); k.lineTo(0, side * l); k.stroke();
        k.strokeStyle = "#7a5430"; k.lineWidth = 0.7; k.beginPath(); k.moveTo(-0.3, 0); k.lineTo(-0.3, side * l); k.stroke();
        k.fillStyle = "#d3a86c"; k.beginPath(); k.arc(0, 0, 1.1, 0, TAU); k.fill();
      } else {
        // Gas bags stay full: nobody takes them in for a fight.
        const furled = s.cls.flies ? 1 : s.state === "taken" ? 0.35 : s.state === "board" ? 0.6 : 0.88 + Math.sin(this.time * 1.9 + s.phase + m) * 0.06;
        // During hand-to-hand fighting the sails are half lowered and thin, so the deck can be seen.
        k.globalAlpha = ghost * dry * (s.state === "board" ? 0.34 : s.state === "taken" ? 0.5 : s.cls.flies ? 0.8 : 0.88);
        k.translate(0, s.list * down * half * 0.9);
        k.rotate(Math.sin(this.time * 0.6 + s.phase + m) * 0.05 + down * s.list * 0.5);
        k.scale(1 + Math.sin(this.time * 2.3 + s.phase + m * 2) * 0.05, furled * (1 - down * 0.4));
        this.put(k, sail);
      }
      k.restore();
    }
    if (rig.masts && !s.cls.flies && s.look !== "beast" && !down && to >= 0.5 && s.state !== "board") {
      // Jib: a small three-cornered sail at the bow.
      const fill = Math.sin(this.time * 2 + s.phase) * 0.5;
      k.globalAlpha = ghost * (s.fallen.length === s.cls.masts ? 0 : 0.9); k.fillStyle = s.look === "ghost" ? "rgba(169,216,204,.7)" : sails ?? "#f4e9cc";
      k.beginPath(); k.moveTo(long / 2 + 8, 0); k.quadraticCurveTo(long / 2 - 2, 3.4 + fill, long / 2 - 7, 1.2); k.closePath(); k.fill();
    }
  }

  private bar(k: CanvasRenderingContext2D, s: SeaShip, p: { x: number; y: number }) {
    const w = 26, y = p.y - 17 - s.cls.long * 0.21, hull = s.hull / s.maxHull, crew = s.crew / s.maxCrew;
    k.fillStyle = "rgba(8,14,18,.68)"; k.fillRect(p.x - w / 2 - 0.7, y - 0.7, w + 1.4, 5);
    k.fillStyle = hull > 0.5 ? "#d9b765" : hull > 0.25 ? "#d98a3c" : "#cf4a34"; k.fillRect(p.x - w / 2, y, w * hull, 2);
    k.fillStyle = "#8fc2d8"; k.fillRect(p.x - w / 2, y + 2.6, w * crew, 1);
  }

  private figure(k: CanvasRenderingContext2D, x: number, y: number, dir: number, img: HTMLCanvasElement, size: number) {
    k.save(); k.translate(x, y); k.rotate(dir); k.drawImage(img, -size / 2, -size / 2, size, size); k.restore();
  }

  private sailor(k: CanvasRenderingContext2D, s: SeaShip, m: Man, x: number, y: number, face: number) {
    const a = k.globalAlpha;
    k.globalAlpha = a * 0.7; k.drawImage(this.glow[s.side], x - 2, y - 2, 4, 4); k.globalAlpha = a;
    this.figure(k, x, y, face, sailorPicture(this.colors[s.side], s.look, m.blow > 0 ? 2 : Math.floor(m.step) % 2, m.hat, s.cls.style), m.blow > 0 ? 4.4 : 3.9);
    if (m.bucket) { k.fillStyle = "#8fc6d6"; k.strokeStyle = "#4a2f17"; k.lineWidth = 0.25; k.beginPath(); k.arc(x + Math.cos(face) * 1.5, y + Math.sin(face) * 1.5, 0.6, 0, TAU); k.fill(); k.stroke(); }
  }

  private boarders(k: CanvasRenderingContext2D, i: number, places: { x: number; y: number; dir: number }[]) {
    const s = this.sim.ships[i], o = s.grapple;
    if (o === undefined) return;
    const a = places[i], b = places[o], foe = this.sim.ships[o];
    // First the hooks fly over on their ropes, then the planks fall across.
    const since = this.time - this.tied[i], throwing = clamp01(since / 0.8), planks = clamp01((since - 0.9) / 0.5);
    if (i < o && foe.look !== "beast" && s.look !== "beast") {
      const to = Math.atan2(b.y - a.y, b.x - a.x), gap = Math.max(12, alongside(s.cls, foe.cls) * 0.62);
      const reach = Math.min(s.cls.long, foe.cls.long) * 0.34;
      for (let n = 0; n < 5; n++) {
        const l = (n / 2 - 1) * reach, x = (a.x + b.x) / 2 + Math.cos(a.dir) * l, y = (a.y + b.y) / 2 + Math.sin(a.dir) * l;
        k.save(); k.translate(x, y); k.rotate(to);
        k.strokeStyle = "#d9c08e"; k.lineWidth = 0.45; k.beginPath(); k.moveTo(-gap * 0.7, 0); k.quadraticCurveTo(-gap * 0.7 + gap * 0.7 * throwing, (1 - throwing) * 6 + 0.8, -gap * 0.7 + gap * 1.4 * throwing, 0); k.stroke();
        k.fillStyle = "#23272b"; k.beginPath(); k.arc(-gap * 0.7 + gap * 1.4 * throwing, 0, 0.8, 0, TAU); k.fill();
        if (n % 2 && planks > 0) { k.fillStyle = "#4b2f16"; k.fillRect(-gap / 2, -1.5, gap * planks, 3); k.fillStyle = "#b08a52"; k.fillRect(-gap / 2 + 0.2, -1.1, (gap - 0.4) * planks, 2.2); k.fillStyle = "rgba(60,34,14,.5)"; for (let q = 2; q < gap * planks; q += 2.4) k.fillRect(-gap / 2 + q, -1.1, 0.3, 2.2); }
        k.restore();
      }
    }
    for (const m of this.crews[i]) {
      if (m.across < 0.08) continue;
      const own = this.spot(a, m.x, m.y), there = this.boarder(m, b), t = m.across;
      const rush = t < 1 ? Math.atan2(there[1] - own[1], there[0] - own[0]) : Math.sin(this.time * 0.8 + m.bold * 50) * 2 + m.bold * TAU;
      // A blow is a step forward.
      const lunge = t >= 1 && m.blow > 0 ? Math.sin(m.blow / 0.28 * Math.PI) * 1.7 : 0;
      const x = lerp(own[0], there[0], t) + Math.cos(rush) * lunge, y = lerp(own[1], there[1], t) - Math.sin(t * Math.PI) * 5 + Math.sin(rush) * lunge;
      k.save(); k.translate(x, y); k.scale(SHIP_DRAW, SHIP_DRAW);
      this.sailor(k, s, m, 0, 0, rush);
      k.restore();
    }
  }

  private beast(k: CanvasRenderingContext2D, s: SeaShip) {
    const color = this.colors[s.side], reach = s.state === "board" ? 1.25 : 0.95;
    for (let i = 0; i < 9; i++) {
      const base = (i / 9) * TAU + 0.3, n = 13;
      let x = Math.cos(base) * 15, y = Math.sin(base) * 8, a = base;
      for (let j = 0; j < n; j++) {
        a += Math.sin(this.time * 1.5 + i * 1.9 + j * 0.42) * 0.24;
        x += Math.cos(a) * 3.1 * reach; y += Math.sin(a) * 3.1 * reach;
        const r = 3.5 * (1 - j / n) + 0.5;
        k.fillStyle = "rgba(3,22,20,.75)"; k.beginPath(); k.arc(x, y, r + 0.6, 0, TAU); k.fill();
        k.fillStyle = color; k.beginPath(); k.arc(x, y, r, 0, TAU); k.fill();
        k.fillStyle = "rgba(226,255,216,.3)"; k.beginPath(); k.arc(x - r * 0.3, y - r * 0.35, r * 0.42, 0, TAU); k.fill();
      }
    }
    const img = beastPicture(color), z = 1.5 + Math.sin(this.time * 1.3) * 0.03;
    k.drawImage(img, -img.width / SCALE / 2 * z, -img.height / SCALE / 2 * z, img.width / SCALE * z, img.height / SCALE * z);
    k.rotate(-this.at(s.id).dir);
    this.bar(k, s, { x: 0, y: -6 });
  }

  private shade(k: CanvasRenderingContext2D) {
    // A slow cloud over the water.
    const x = (this.time * 7) % (SEA_W + 900) - 450;
    const g = k.createRadialGradient(x, SEA_H * 0.4, 40, x, SEA_H * 0.4, 380);
    g.addColorStop(0, "rgba(4,18,28,.2)"); g.addColorStop(1, "rgba(4,18,28,0)");
    k.fillStyle = g; k.fillRect(-160, -160, SEA_W + 320, SEA_H + 320);
  }

  strength(side: 0 | 1) {
    return this.sim.strength(side);
  }

  afloat(side: 0 | 1) {
    return this.sim.ships.filter((s) => s.side === side && (s.state === "fight" || s.state === "board" || s.state === "flee")).length;
  }
}

