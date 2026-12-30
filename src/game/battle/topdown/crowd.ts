import type { Field } from "../../../core/battle/field";
import { nearestWalkable, walkable, clearLine, wayToward } from "../../../core/battle/paths";
import { isRanged, profileOf } from "../../../core/battle/profiles";
import { CONTACT, STATE_CODE, type BattleResult, type Frame, type Placement, type Shot } from "../../../core/battle/sim";
import type { CompanyDef } from "../../../core/data/types";
import { isBossCompany } from "../../../core/sim/foes";

/**
 * The soldiers of a top-down battle: one figure per man. The simulation says where each company
 * stands, how many are left and in what state; this decides how every man of it walks, fights,
 * shoots, falls and runs. Nothing here changes the outcome. No drawing, so it can be tested.
 */

export type Kind = "inf" | "cav" | "arc" | "mag" | "priest" | "siege" | "boss";

export function kindOf(c: CompanyDef): Kind {
  if (isBossCompany(c.id)) return "boss";
  if (c.role === "cavalry") return "cav";
  if (c.role === "siege") return "siege";
  if (c.role === "support") return "priest";
  if (c.role === "ranged") return profileOf(c).magic ? "mag" : "arc";
  return "inf";
}

/** Size of a figure's picture and the room a man keeps, metres. */
export const SIZE: Record<Kind, { art: number; gap: number }> = {
  inf: { art: 4.1, gap: 2 }, cav: { art: 6.6, gap: 3.3 }, arc: { art: 4.1, gap: 2.3 }, mag: { art: 4.3, gap: 2.7 },
  priest: { art: 4.2, gap: 2.5 }, siege: { art: 7, gap: 3 }, boss: { art: 14, gap: 6 },
};

/** How big a company's figures are drawn and how much room they keep: monsters by their threat. */
export function sizeOf(c: CompanyDef, kind: Kind): { art: number; gap: number } {
  if (!c.figure) return SIZE[kind];
  const art = SIZE.inf.art * c.figure.size;
  return { art, gap: kind === "boss" ? art * 0.45 : SIZE.inf.gap * Math.max(0.8, c.figure.size) };
}

export interface Man {
  g: number;
  /** Place in the formation: x forward, y to the right, metres. */
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
  alive: boolean;
  /** Left the field with a company that fled. */
  left: boolean;
  foe: Man | null;
  pace: number;
  phase: number;
  /** Walked distance, for the step animation. */
  walk: number;
  /** Seconds the blow or shot pose still shows. */
  pose: number;
  hit: number;
  look: number;
  way: [number, number] | null;
}

export interface Company {
  side: 0 | 1;
  kind: Kind;
  men: Man[];
  alive: number;
  cx: number;
  cy: number;
  dir: number;
  state: number;
  /** Men the simulation says are left. */
  strength: number;
  moving: boolean;
}

export type Effect =
  | { kind: "corpse"; x: number; y: number; dir: number; g: number }
  | { kind: "spark" | "dust" | "flash" | "boom" | "stuck"; x: number; y: number; side: 0 | 1; dir?: number };

export interface Missile { kind: Shot["kind"]; side: 0 | 1; x0: number; y0: number; x1: number; y1: number; t: number; dur: number }

export interface Regiment { side: 0 | 1; company: CompanyDef; men: number }

/** A company's numbers at playback time t: x, y, men, morale, state. */
export function sample(frames: Frame[], t: number, i: number): number[] {
  let lo = 0, hi = frames.length - 1;
  if (t <= frames[0].t) return frames[0].u[i];
  if (t >= frames[hi].t) return frames[hi].u[i];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (frames[mid].t <= t) lo = mid; else hi = mid; }
  const a = frames[lo].u[i], b = frames[hi].u[i];
  const k = (t - frames[lo].t) / (frames[hi].t - frames[lo].t || 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3], k < 0.5 ? a[4] : b[4]];
}

const noise = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
const ROUT = STATE_CODE.routing, GONE = STATE_CODE.gone, FIGHT = STATE_CODE.fighting;

export class Crowd {
  companies: Company[];
  missiles: Missile[] = [];
  /** What happened since the last `update`, for the painter. */
  effects: Effect[] = [];
  time = 0;
  private frames: Frame[] = [];
  private result: BattleResult | null = null;
  private shot = 0;
  private lastTick = 0;
  private seed = 1;
  private hash = new Map<number, Man[]>();

  constructor(private field: Field, private regs: Regiment[]) {
    this.companies = regs.map((r, g) => {
      const kind = kindOf(r.company);
      const n = kind === "boss" ? 1 : Math.round(r.men);
      const gap = sizeOf(r.company, kind).gap;
      const cols = Math.max(1, Math.ceil(Math.sqrt(n * 2))), rows = Math.ceil(n / cols);
      const men: Man[] = Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols;
        return {
          g,
          ox: ((rows - 1) / 2 - row) * gap + (noise(i, g) - 0.5) * gap * 0.35,
          oy: ((i % cols) - (inRow - 1) / 2) * gap + (noise(g, i + 5) - 0.5) * gap * 0.35,
          x: 0, y: 0, vx: 0, vy: 0, dir: 0, alive: true, left: false, foe: null,
          pace: 0.85 + noise(i + 2, g) * 0.3, phase: noise(i, g + 9) * 6.28, walk: 0, pose: 0, hit: noise(g + 1, i), look: 0, way: null,
        };
      });
      return { side: r.side, kind, men, alive: n, cx: 0, cy: 0, dir: r.side ? Math.PI : 0, state: 0, strength: r.men, moving: false };
    });
  }

  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  /** Everybody straight to their places (before the battle, while the player drags companies about). */
  place(at: Placement[]) {
    this.companies.forEach((c, g) => {
      const p = at[g];
      // Face the nearest enemy company.
      let best = Infinity;
      this.companies.forEach((o, k) => {
        if (o.side === c.side) return;
        const d = Math.hypot(at[k].x - p.x, at[k].y - p.y);
        if (d < best) { best = d; c.dir = Math.atan2(at[k].y - p.y, at[k].x - p.x); }
      });
      if (p.x === c.cx && p.y === c.cy && c.alive === c.men.length) return;
      c.cx = p.x; c.cy = p.y; c.alive = c.men.length;
      for (const m of c.men) {
        const [x, y] = this.slot(c, m);
        m.x = x; m.y = y; m.dir = c.dir; m.alive = true; m.left = false; m.foe = null; m.vx = m.vy = 0;
      }
    });
  }

  /** Start replaying a battle from its beginning. */
  begin(result: BattleResult, at: Placement[]) {
    this.result = result;
    this.frames = [result.start, ...result.frames];
    this.companies.forEach((c) => { c.cx = NaN; c.alive = c.men.length; c.state = 0; });
    this.place(at);
    this.missiles = []; this.effects = []; this.shot = 0; this.lastTick = 0;
  }

  end() { this.result = null; this.missiles = []; this.effects = []; this.companies.forEach((c) => (c.cx = NaN)); }

  private slot(c: Company, m: Man): [number, number] {
    const fighting = c.state === FIGHT;
    const long = c.moving && !fighting ? 1.35 : 1, wide = c.moving && !fighting ? 0.75 : fighting ? 1.15 : 1;
    const sway = c.moving ? 0.5 : 0.18;
    const ox = m.ox * long + Math.sin(this.time * 0.9 + m.phase) * sway, oy = m.oy * wide + Math.cos(this.time * 0.7 + m.phase * 2) * sway;
    const cos = Math.cos(c.dir), sin = Math.sin(c.dir);
    const x = c.cx + cos * ox - sin * oy, y = c.cy + sin * ox + cos * oy;
    return walkable(this.field, x, y) ? [x, y] : nearestWalkable(this.field, x, y) ?? [c.cx, c.cy];
  }

  private kill(c: Company, m: Man, corpse = true) {
    m.alive = false; m.foe = null; c.alive--;
    if (!corpse) return;
    this.effects.push({ kind: "corpse", x: m.x, y: m.y, dir: m.dir, g: m.g });
  }

  /** Move the battle on to tick `tick`, over `dt` seconds of animation. */
  update(dt: number, tick: number) {
    const result = this.result;
    if (!result || dt <= 0) return;
    this.time += dt;
    const jumped = tick - this.lastTick > 12;
    this.lastTick = tick;

    // What the simulation says about each company now.
    this.companies.forEach((c, g) => {
      const u = sample(this.frames, tick, g);
      const moved = Math.hypot(u[0] - c.cx, u[1] - c.cy);
      c.moving = moved > dt * 1.2;
      const heading = c.moving ? Math.atan2(u[1] - c.cy, u[0] - c.cx) : null;
      c.cx = u[0]; c.cy = u[1]; c.strength = u[2]; c.state = u[4];
      let near: Company | undefined, nd = 60;
      for (const o of this.companies) if (o.side !== c.side && o.alive > 0 && o.state < ROUT) {
        const d = Math.hypot(o.cx - c.cx, o.cy - c.cy);
        if (d < nd) { nd = d; near = o; }
      }
      const face = c.state === ROUT ? heading : near ? Math.atan2(near.cy - c.cy, near.cx - c.cx) : heading;
      if (face != null) c.dir = turn(c.dir, face, dt * 3);

      // Men fall as the company's numbers drop; those in the thick of it first.
      const destroyed = c.state === GONE && result.regiments[g].destroyed;
      const target = destroyed ? 0 : c.kind === "boss" ? (c.strength > 0.5 ? 1 : 0) : Math.min(c.men.length, Math.ceil(c.strength - 0.5));
      while (c.alive > Math.max(0, target)) {
        const living = c.men.filter((m) => m.alive && !m.left);
        if (!living.length) break;
        const front = living.filter((m) => m.foe);
        const pool = front.length && this.rnd() < 0.8 ? front : living;
        this.kill(c, pool[Math.floor(this.rnd() * pool.length)]);
      }
      // A company that got away leaves the field with its living.
      if (c.state === GONE && !destroyed) for (const m of c.men) if (m.alive) m.left = true;
    });

    this.hash.clear();
    for (const c of this.companies) for (const m of c.men) if (m.alive && !m.left) {
      const k = Math.floor(m.x / 4) * 1000 + Math.floor(m.y / 4);
      const list = this.hash.get(k);
      if (list) list.push(m); else this.hash.set(k, [m]);
    }

    this.companies.forEach((c, g) => this.moveCompany(c, g, dt, tick));

    // Volleys and spells, as the simulation fired them.
    while (this.shot < result.shots.length && result.shots[this.shot].t <= tick) {
      const s = result.shots[this.shot++];
      if (!jumped) this.fire(s);
    }
    for (const m of this.missiles) {
      m.t += dt;
      if (m.t >= m.dur) {
        this.effects.push({ kind: m.kind === "arrow" ? "stuck" : "boom", x: m.x1, y: m.y1, side: m.side, dir: Math.atan2(m.y1 - m.y0, m.x1 - m.x0) });
      }
    }
    this.missiles = this.missiles.filter((m) => m.t < m.dur);
  }

  private fire(s: Shot) {
    const from = this.companies[s.from], to = this.companies[s.to];
    const shooters = from.men.filter((m) => m.alive && !m.left && !m.foe), targets = to.men.filter((m) => m.alive && !m.left);
    if (!shooters.length || !targets.length) return;
    const count = s.kind === "arrow" ? Math.min(14, shooters.length) : s.kind === "bolt" ? 1 : Math.min(2, shooters.length);
    for (let i = 0; i < count; i++) {
      const a = shooters[Math.floor(this.rnd() * shooters.length)], b = targets[Math.floor(this.rnd() * targets.length)];
      a.pose = 0.3;
      a.dir = Math.atan2(b.y - a.y, b.x - a.x);
      const x1 = b.x + (this.rnd() - 0.5) * 2.4, y1 = b.y + (this.rnd() - 0.5) * 2.4;
      const d = Math.hypot(x1 - a.x, y1 - a.y);
      // Not all loose at once: a later arrow starts a moment behind.
      this.missiles.push({ kind: s.kind, side: from.side, x0: a.x, y0: a.y, x1, y1, t: -this.rnd() * 0.45, dur: Math.max(0.25, d / (s.kind === "arrow" ? 62 : s.kind === "magic" ? 48 : 40)) });
    }
  }

  private moveCompany(c: Company, g: number, dt: number, tick: number) {
    if (!c.alive) return;
    const f = this.field, p = profileOf(this.regs[g].company);
    // The company it is at blows with, if any.
    let foes: Company | undefined;
    if (c.state === FIGHT) {
      let nd = CONTACT + 8;
      for (const o of this.companies) if (o.side !== c.side && o.alive > 0 && o.state !== GONE) {
        const d = Math.hypot(o.cx - c.cx, o.cy - c.cy);
        if (d < nd) { nd = d; foes = o; }
      }
    }
    const size = sizeOf(this.regs[g].company, c.kind);
    const reach = size.art * 0.45 + 0.7;
    const top = Math.max(5, p.speed * 8 * 1.9);
    const shooting = !foes && isRanged(p) && c.state < ROUT && !c.moving;
    for (const m of c.men) {
      if (!m.alive || m.left) continue;
      m.pose -= dt; m.hit -= dt; m.look -= dt;
      let tx: number, ty: number, speed = top * m.pace;
      if (foes && m.look <= 0) {
        m.look = 0.25 + this.rnd() * 0.25;
        let best = m.foe && m.foe.alive && !m.foe.left ? Math.hypot(m.foe.x - m.x, m.foe.y - m.y) : 16;
        if (!m.foe?.alive) m.foe = null;
        for (let i = 0; i < 6; i++) {
          const o = foes.men[Math.floor(this.rnd() * foes.men.length)];
          if (!o.alive || o.left) continue;
          const d = Math.hypot(o.x - m.x, o.y - m.y);
          if (d < best) { best = d; m.foe = o; }
        }
      }
      if (!foes || (m.foe && (!m.foe.alive || m.foe.left))) m.foe = null;
      if (c.state >= ROUT) {
        // Every man for himself: away from where he was, scattering.
        const [sx, sy] = this.slot(c, m);
        tx = sx + Math.sin(m.phase * 3) * 6; ty = sy + Math.cos(m.phase * 5) * 6;
        speed *= 1.2;
      } else if (m.foe) {
        const d = Math.hypot(m.foe.x - m.x, m.foe.y - m.y);
        if (d > reach) { tx = m.foe.x; ty = m.foe.y; speed *= 0.8; }
        else {
          // Circling the man in front of him, and striking.
          const a = Math.atan2(m.y - m.foe.y, m.x - m.foe.x) + Math.sin(this.time * 1.7 + m.phase) * 0.5;
          tx = m.foe.x + Math.cos(a) * reach * 0.9; ty = m.foe.y + Math.sin(a) * reach * 0.9;
          speed *= 0.35;
          if (m.hit <= 0) {
            m.hit = 0.6 + this.rnd() * 0.9; m.pose = 0.22;
            const x = (m.x + m.foe.x) / 2, y = (m.y + m.foe.y) / 2;
            if (this.rnd() < 0.5) this.effects.push({ kind: "spark", x, y, side: c.side });
            if (this.rnd() < 0.1) this.effects.push({ kind: "flash", x, y, side: c.side });
            if (this.rnd() < 0.12) this.effects.push({ kind: "dust", x, y, side: c.side });
          }
        }
      } else {
        [tx, ty] = this.slot(c, m);
      }
      let dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
      // Round the houses and the water, not through them.
      if (d > 3 && ((tick + m.phase * 3) | 0) % 5 === 0) m.way = clearLine(f, m.x, m.y, tx, ty) ? null : wayToward(f, m.x, m.y, c.cx, c.cy);
      if (m.way && d > 3) { dx = m.way[0] - m.x; dy = m.way[1] - m.y; d = Math.hypot(dx, dy); } else m.way = null;
      const idle = m.foe || c.moving ? 0.15 : 0.5;
      const want = d < idle ? 0 : Math.min(speed * (d > 6 ? 1.6 : 1), d * 3.5);
      let ax = d ? (dx / d) * want : 0, ay = d ? (dy / d) * want : 0;
      // Room for the neighbour.
      const room = size.gap * 0.75;
      const hx = Math.floor(m.x / 4), hy = Math.floor(m.y / 4);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.hash.get((hx + i) * 1000 + hy + j) ?? []) {
        if (o === m) continue;
        const ex = m.x - o.x, ey = m.y - o.y, q = Math.hypot(ex, ey);
        if (q > 0.01 && q < room) { const push = ((room - q) / room) * 5; ax += (ex / q) * push; ay += (ey / q) * push; }
      }
      const k = Math.min(1, dt * 7);
      m.vx += (ax - m.vx) * k; m.vy += (ay - m.vy) * k;
      const nx = m.x + m.vx * dt, ny = m.y + m.vy * dt, stuck = !walkable(f, m.x, m.y);
      if (stuck || walkable(f, nx, ny)) { m.x = nx; m.y = ny; }
      else if (walkable(f, nx, m.y)) { m.x = nx; m.vy = 0; }
      else if (walkable(f, m.x, ny)) { m.y = ny; m.vx = 0; }
      else m.vx = m.vy = 0;
      if (stuck) { const q = nearestWalkable(f, m.x, m.y); if (q) { m.x = q[0]; m.y = q[1]; } }
      const sp = Math.hypot(m.vx, m.vy);
      m.walk += sp * dt;
      const face = m.foe ? Math.atan2(m.foe.y - m.y, m.foe.x - m.x) : sp > 1.2 ? Math.atan2(m.vy, m.vx) : shooting && m.pose > 0 ? m.dir : c.dir;
      m.dir = turn(m.dir, face, dt * 8);
      if (c.kind === "cav" && sp > 6 && this.rnd() < dt * 1.6) this.effects.push({ kind: "dust", x: m.x, y: m.y, side: c.side });
    }
  }
}

