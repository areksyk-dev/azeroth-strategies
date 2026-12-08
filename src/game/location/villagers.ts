/**
 * Townsfolk on a painted location map: look only, the sim does not know them.
 *
 * Arek (2026-12-08): "when there is no battle, if there are buildings, add some people who stroll
 * the streets and work in the fields". So, while no foreign army is in the place:
 *  - walkers stroll the traced roads near the village centre, stop now and then, walk on;
 *  - field hands stand in the open ground round the village, stoop and shuffle along a row;
 *  - a few idlers loiter at a fountain (or the centre) and chat.
 * When a foreign army comes into the picture everyone runs to the nearest house and is gone; a few
 * seconds after it has left they come out again.
 *
 * Drawn as simple figures for now; Arek is making sprite sheets (assets/MIESZKANCY.md), which will
 * replace drawVillagers() without changing the logic.
 */
import type { Graphics } from "pixi.js";
import type { Vec2 } from "../../core/data/types";
import { Track } from "./locationData";

export type Role = "walker" | "field" | "idler";

export interface Villager {
  role: Role;
  /** Clothing colour. */
  color: number;
  p: Vec2;
  dir: number;
  /** 0 hidden (indoors) .. 1 out. */
  shown: number;
  /** Walking right now (legs move). */
  moving: boolean;
  /** Stooping over work (field hands). */
  work: number;
  // Internals.
  track?: number;
  d: number;
  target: number;
  side: number;
  wait: number;
  anchor: Vec2;
  home: Vec2;
  phase: number;
  /** Walking back to work after hiding. */
  back: boolean;
}

export interface VillageGround {
  px: [number, number];
  centre: Vec2;
  /** Paths from the edges to the centre, picture pixels. */
  paths: Vec2[][];
  /** Walk map (0 blocked, 85 road, 170 open, 255 woods), any size. */
  walk?: { width: number; height: number; data: Uint8ClampedArray };
  /** Spots where people gather: fountains. */
  gather?: Vec2[];
}

const CLOTHES = [0x7a5a3a, 0x8b3a2e, 0x46607a, 0x5f6e3a, 0xb8a27a, 0x6b4c6e, 0x9a7b4f, 0x3f5a4a, 0xa8553a, 0xd8cdb0];

/** How many people a place shows: by its kind (an empty village still looks lived in), more with population. */
export function villagerCount(kind: string | undefined, pop: number | undefined): number {
  const base: Record<string, number> = { capital: 26, major_site: 18, village: 16, port: 14, temple: 8 };
  return Math.min(30, Math.round((base[kind ?? ""] ?? 8) + Math.sqrt(Math.max(0, pop ?? 0)) * 0.5));
}

/** Small seeded random numbers, so a place always gets the same people. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class Villagers {
  readonly people: Villager[] = [];
  private readonly tracks: Track[] = [];
  /** For each track: the distance from which it is inside the village. */
  private readonly from: number[] = [];
  private calm = 0;

  constructor(private readonly g: VillageGround, count: number, seed = 1) {
    const r = rng(seed);
    const [pw] = g.px;
    const reach = 0.2 * pw;
    for (const path of g.paths) {
      const t = new Track(path);
      let from = t.length;
      for (let d = 0; d <= t.length; d += 4) if (dist(t.at(d).p, g.centre) < reach) { from = d; break; }
      if (t.length - from > 30) { this.tracks.push(t); this.from.push(from); }
    }
    const fields = this.sample(r, 170, reach * 0.45, reach * 1.5, 60);
    const homes = this.sample(r, 0, 0, reach * 1.1, 80, true);
    const gather = g.gather?.length ? g.gather : [g.centre];
    for (let i = 0; i < count; i++) {
      const role: Role = i % 5 === 4 ? "idler" : i % 5 >= 2 && fields.length ? "field" : this.tracks.length ? "walker" : "idler";
      const v: Villager = {
        role, color: CLOTHES[Math.floor(r() * CLOTHES.length)], p: [...g.centre] as Vec2, dir: r() * Math.PI * 2,
        shown: 1, moving: false, work: 0, d: 0, target: 0, side: (r() - 0.5) * 8, wait: r() * 3,
        anchor: g.centre, home: g.centre, phase: r() * 10, back: false,
      };
      if (role === "walker") {
        v.track = Math.floor(r() * this.tracks.length);
        const t = this.tracks[v.track];
        v.d = v.target = this.from[v.track] + r() * (t.length - this.from[v.track]);
        v.p = t.at(v.d).p;
      } else if (role === "field") {
        v.anchor = fields[Math.floor(r() * fields.length)];
        v.p = [...v.anchor] as Vec2;
      } else {
        const c = gather[Math.floor(r() * gather.length)];
        const a = r() * Math.PI * 2, rr = 14 + r() * 16;
        v.anchor = [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr];
        v.p = [...v.anchor] as Vec2;
        v.dir = Math.atan2(c[1] - v.p[1], c[0] - v.p[0]);
      }
      v.home = nearest(homes, v.p) ?? g.centre;
      this.people.push(v);
    }
  }

  /** Random walk-map points of one kind within a ring round the centre. */
  private sample(r: () => number, value: number, rMin: number, rMax: number, n: number, near = false): Vec2[] {
    const w = this.g.walk;
    if (!w) return [];
    const [pw, ph] = this.g.px;
    const out: Vec2[] = [];
    for (let k = 0; k < n * 40 && out.length < n; k++) {
      const a = r() * Math.PI * 2, rr = rMin + Math.sqrt(r()) * (rMax - rMin);
      const x = this.g.centre[0] + Math.cos(a) * rr, y = this.g.centre[1] + Math.sin(a) * rr;
      if (x < 0 || y < 0 || x >= pw || y >= ph) continue;
      const v = w.data[(Math.floor((y / ph) * w.height) * w.width + Math.floor((x / pw) * w.width)) * 4];
      if (near ? v < 40 : Math.abs(v - value) < 30) out.push([x, y]);
    }
    return out;
  }

  /** Advance by dt seconds. alarm: a foreign army is in the place. */
  update(dt: number, time: number, alarm: boolean) {
    this.calm = alarm ? 0 : this.calm + dt;
    const out = this.calm > 4;
    for (const v of this.people) {
      if (!out) { this.flee(v, dt); continue; }
      if (v.shown < 1) {
        // Coming back out: appear at the door, then walk to work.
        if (v.shown === 0) { v.p = [...v.home] as Vec2; v.back = true; }
        v.shown = Math.min(1, v.shown + dt * 0.8);
      }
      if (v.back) {
        const goal = v.role === "walker" ? this.tracks[v.track!].at(v.d).p : v.anchor;
        if (walkTo(v, goal, 14 * dt) < 1.5) v.back = false;
        continue;
      }
      if (v.role === "walker") this.stroll(v, dt);
      else if (v.role === "field") this.toil(v, dt, time);
      else this.loiter(v, dt, time);
    }
  }

  private flee(v: Villager, dt: number) {
    v.work = 0;
    if (v.shown <= 0) return;
    const dx = v.home[0] - v.p[0], dy = v.home[1] - v.p[1], l = Math.hypot(dx, dy);
    if (l < 3) { v.shown = Math.max(0, v.shown - dt * 3); v.moving = false; return; }
    const step = Math.min(l, 34 * dt);
    v.p = [v.p[0] + (dx / l) * step, v.p[1] + (dy / l) * step];
    v.dir = Math.atan2(dy, dx);
    v.moving = true;
  }

  private stroll(v: Villager, dt: number) {
    const t = this.tracks[v.track!];
    if (v.wait > 0) {
      v.wait -= dt;
      v.moving = false;
      if (v.wait <= 0) v.target = this.from[v.track!] + Math.random() * (t.length - this.from[v.track!]);
      // Back on the road if they were sent home.
      const at = t.at(v.d).p;
      v.p = [at[0], at[1]];
      return;
    }
    const left = v.target - v.d, step = Math.sign(left) * Math.min(Math.abs(left), 9 * dt);
    v.d += step;
    const here = t.at(v.d);
    // Keep to one side of the road.
    v.p = [here.p[0] - Math.sin(here.dir) * v.side, here.p[1] + Math.cos(here.dir) * v.side];
    v.dir = here.dir + (step < 0 ? Math.PI : 0);
    v.moving = true;
    if (Math.abs(left) < 0.5) v.wait = 1 + Math.random() * 5;
  }

  private toil(v: Villager, dt: number, time: number) {
    // Work along a short row: stoop a while, take a few steps, stoop again.
    const cycle = (time * 0.12 + v.phase) % 1;
    const row = Math.sin((time * 0.12 + v.phase) * Math.PI * 2 / 3) * 10;
    const goal: Vec2 = [v.anchor[0] + row, v.anchor[1] + row * 0.3];
    const dx = goal[0] - v.p[0], dy = goal[1] - v.p[1], l = Math.hypot(dx, dy);
    if (cycle > 0.8 && l > 0.3) {
      const step = Math.min(l, 6 * dt);
      v.p = [v.p[0] + (dx / l) * step, v.p[1] + (dy / l) * step];
      v.dir = Math.atan2(dy, dx);
      v.moving = true;
      v.work = 0;
    } else {
      v.moving = false;
      v.work = 0.5 + 0.5 * Math.sin(time * 3 + v.phase * 7);
    }
  }

  private loiter(v: Villager, dt: number, time: number) {
    const dx = v.anchor[0] - v.p[0], dy = v.anchor[1] - v.p[1], l = Math.hypot(dx, dy);
    if (l > 1) {
      const step = Math.min(l, 8 * dt);
      v.p = [v.p[0] + (dx / l) * step, v.p[1] + (dy / l) * step];
      v.dir = Math.atan2(dy, dx);
      v.moving = true;
    } else {
      v.moving = false;
      // Turn now and then, as if talking to someone else.
      v.dir += Math.sin(time * 0.7 + v.phase) * 0.004;
    }
  }
}

/** Stand-in figures until the sprite sheets come: a smaller, plainer version of the soldiers. */
export function drawVillagers(g: Graphics, people: readonly Villager[], time: number, scale: number) {
  for (const v of people) {
    if (v.shown <= 0) continue;
    const a = v.shown;
    const f = scale * 0.85;
    const [x, y0] = v.p;
    const y = y0 + (v.moving ? Math.abs(Math.sin(time * 8 + v.phase)) * -0.6 : 0);
    const c = Math.cos(v.dir), s = Math.sin(v.dir);
    const lean = v.work * 1.4;
    g.ellipse(x + 1.1 * f, y + 1.4 * f, 2.8 * f, 2.2 * f).fill({ color: 0x000000, alpha: 0.28 * a });
    g.ellipse(x, y, 2.5 * f, 2.5 * f).fill({ color: v.color, alpha: a }).stroke({ width: 0.8, color: 0x1a120a, alpha: a });
    g.circle(x + c * (0.5 + lean) * f, y + s * (0.5 + lean) * f, 1.35 * f).fill({ color: 0xd9b48c, alpha: a }).stroke({ width: 0.5, color: 0x1a120a, alpha: a });
    if (v.role === "field") g.moveTo(x + c * 1.5 * f, y + s * 1.5 * f).lineTo(x + c * (4 + lean * 2) * f, y + s * (4 + lean * 2) * f).stroke({ width: 0.9, color: 0x5a4028, alpha: a });
  }
}

/** Step towards a point; returns the distance left. */
function walkTo(v: Villager, goal: Vec2, step: number): number {
  const dx = goal[0] - v.p[0], dy = goal[1] - v.p[1], l = Math.hypot(dx, dy);
  if (l > 0.01) {
    const k = Math.min(l, step) / l;
    v.p = [v.p[0] + dx * k, v.p[1] + dy * k];
    v.dir = Math.atan2(dy, dx);
  }
  v.moving = l > 0.5;
  return l - Math.min(l, step);
}

function dist(a: Vec2, b: Vec2) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

function nearest(pts: Vec2[], p: Vec2): Vec2 | undefined {
  let best: Vec2 | undefined, bd = Infinity;
  for (const q of pts) { const d = dist(p, q); if (d < bd) { bd = d; best = q; } }
  return best;
}
