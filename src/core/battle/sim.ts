import type { CompanyDef, Id } from "../data/types";
import { CELL, GROUND_NAME, MOVE_COST, cellAt, groundAt, heightAt, passable, type Field, type Ground } from "./field";
import { walkable } from "./paths";
import { attackDefense, isRanged, profileOf, soldierPower, type CombatProfile, type Role } from "./profiles";

/**
 * Field battle between two armies in one town: a small real-time simulation on the town's
 * battlefield. Deterministic for the same field, armies, placements and seed. The 3D view only
 * replays `frames` and `shots`; nothing it draws can change the outcome.
 *
 * Rules in docs/systems/BATTLES.md.
 */

/** The edge of the field a side came in from. Each side deploys in its own half. */
export type Edge = "N" | "S" | "E" | "W";

export interface BattleSideInput {
  faction: Id;
  name: string;
  edge: Edge;
  attacker: boolean;
  companies: { company: CompanyDef; men?: number }[];
  general?: { name: string; level: number };
}

export interface Placement { x: number; y: number }

export interface BattleSetup {
  field: Field;
  sides: [BattleSideInput, BattleSideInput];
  seed: number;
  /** Player or AI placements per side, in company order; missing ones are placed automatically. */
  deploy?: [(Placement | undefined)[]?, (Placement | undefined)[]?];
}

export type RegState = "ready" | "moving" | "fighting" | "routing" | "gone";
export const STATE_CODE: Record<RegState, number> = { ready: 0, moving: 1, fighting: 2, routing: 3, gone: 4 };

export interface Regiment {
  id: number;
  side: 0 | 1;
  company: Id;
  name: string;
  role: Role;
  p: CombatProfile;
  men: number;
  startMen: number;
  maxMen: number;
  morale: number;
  x: number;
  y: number;
  fx: number;
  fy: number;
  state: RegState;
  exposed: boolean;
  /** Ticks in a row it has been moving (a charge needs a run-up). */
  run: number;
  /** Destroyed (all dead) rather than fled. */
  destroyed?: boolean;
  potionUsed?: boolean;
  /** Fatal losses are excluded from normal healing. */
  fallen: number;
  chilled?: { until: number; amount: number };
}

/** Snapshot every FRAME_EVERY ticks: per regiment x, y, men, morale, state code. */
export interface Frame { t: number; u: number[][] }
export interface Shot { t: number; from: number; to: number; kind: "arrow" | "magic" | "bolt"; hit: number }
export interface BattleLogEntry { t: number; side: 0 | 1 | null; text: string }

export interface BattleResult {
  winner: 0 | 1;
  ticks: number;
  days: number;
  regiments: { id: number; side: 0 | 1; company: Id; name: string; role: Role; startMen: number; men: number; state: RegState; destroyed: boolean }[];
  /** Soldiers lost per side. */
  losses: [number, number];
  start: Frame;
  frames: Frame[];
  shots: Shot[];
  log: BattleLogEntry[];
}

export const NEUTRAL = 0.12; // share of each half kept empty between the two deployment zones
export const CONTACT = 8.5;
const SPACING = 7;
const MAX_TICKS = 900;
export const TICKS_PER_DAY = 150;
export const FRAME_EVERY = 2;
const K_MELEE = 0.012;
const K_RANGED = 0.008;
const ROUT_AT = 20;
const TOO_CLOSE = 14;
const AURA = 18;

// ---------- geometry of the two halves ----------

const DIR: Record<Edge, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const OPPOSITE: Record<Edge, Edge> = { N: "S", S: "N", E: "W", W: "E" };

/** Both armies from the same side: the defender takes the far half. */
export function sideEdges(a: Edge, b: Edge, defender: 0 | 1): [Edge, Edge] {
  if (a !== b) return [a, b];
  return defender === 0 ? [OPPOSITE[b], b] : [a, OPPOSITE[a]];
}

function frame(field: Field, edge: Edge) {
  const [w, h] = field.site.size;
  const d = DIR[edge];
  const half = d[0] ? w / 2 : h / 2;
  const lateral = d[0] ? h : w;
  const perp: [number, number] = d[0] ? [0, 1] : [1, 0];
  return { cx: w / 2, cy: h / 2, d, half, lateral, perp };
}

/** How far into its own half (0 at the centre line, 1 at its edge) a point lies. */
export function depthOf(field: Field, edge: Edge, x: number, y: number) {
  const f = frame(field, edge);
  return ((x - f.cx) * f.d[0] + (y - f.cy) * f.d[1]) / f.half;
}

/** Inside a town's walls only its defender may deploy; outside, each side keeps to its own half. */
export function inZone(field: Field, edge: Edge, x: number, y: number, defends = false) {
  if (!passable(field, x, y) || !walkable(field, x, y)) return false;
  if (field.walled[cellAt(field, x, y)]) return defends;
  return depthOf(field, edge, x, y) >= NEUTRAL;
}

/** The deployment zone as a rectangle (for drawing). */
export function zoneRect(field: Field, edge: Edge): { x0: number; y0: number; x1: number; y1: number } {
  const [w, h] = field.site.size;
  const n = NEUTRAL;
  switch (edge) {
    case "N": return { x0: 0, y0: 0, x1: w, y1: h / 2 - n * h / 2 };
    case "S": return { x0: 0, y0: h / 2 + n * h / 2, x1: w, y1: h };
    case "W": return { x0: 0, y0: 0, x1: w / 2 - n * w / 2, y1: h };
    case "E": return { x0: w / 2 + n * w / 2, y0: 0, x1: w, y1: h };
  }
}

function nearestFree(field: Field, edge: Edge, x: number, y: number, taken: Placement[], defends: boolean): Placement {
  const ok = (px: number, py: number) => inZone(field, edge, px, py, defends) && taken.every((t) => Math.hypot(t.x - px, t.y - py) >= SPACING + 2);
  if (ok(x, y)) return { x, y };
  for (let r = CELL; r < 160; r += CELL) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (ok(px, py)) return { x: px, y: py };
  }
  return { x, y };
}

/**
 * Default formation: infantry line in front, archers behind (on the highest ground near their
 * slot), cavalry on the wings, priests and mages in the second line, engines at the back.
 */
export function autoDeploy(field: Field, edge: Edge, companies: CompanyDef[], defends = false): Placement[] {
  const f = frame(field, edge);
  const at = (depth: number, lat: number): [number, number] => {
    const dist = (NEUTRAL + depth) * f.half;
    return [f.cx + f.d[0] * dist + f.perp[0] * lat, f.cy + f.d[1] * dist + f.perp[1] * lat];
  };
  const kind = (c: CompanyDef) => {
    const p = profileOf(c);
    if (c.role === "cavalry") return "wing";
    if (c.role === "siege") return "rear";
    if (isRanged(p)) return "ranged";
    if (c.role === "support") return "second";
    return "line";
  };
  const groups: Record<string, number[]> = { line: [], ranged: [], wing: [], second: [], rear: [] };
  companies.forEach((c, i) => groups[kind(c)].push(i));
  const depthUnits = (u: number) => u / f.half;
  const out: Placement[] = new Array(companies.length);
  const taken: Placement[] = [];
  const row = (ids: number[], depth: number, gap: number, prefHigh = false) => {
    ids.forEach((id, k) => {
      const lat = (k - (ids.length - 1) / 2) * gap;
      let [x, y] = at(depth, lat);
      if (prefHigh) {
        let best = heightAt(field, x, y);
        for (let dx = -10; dx <= 10; dx += CELL) for (let dy = -10; dy <= 10; dy += CELL) {
          const h = heightAt(field, x + dx, y + dy);
          if (h > best + 0.5 && inZone(field, edge, x + dx, y + dy, defends)) { best = h; x += dx; y += dy; }
        }
      }
      const p = nearestFree(field, edge, x, y, taken, defends);
      out[id] = p;
      taken.push(p);
    });
  };
  row(groups.line, depthUnits(10), 12);
  row(groups.ranged, depthUnits(22), 12, true);
  const lineHalf = (Math.max(groups.line.length, 1) * 12) / 2;
  groups.wing.forEach((id, k) => {
    const sideSign = k % 2 === 0 ? -1 : 1;
    const lat = sideSign * (lineHalf + 10 + Math.floor(k / 2) * 12);
    const [x, y] = at(depthUnits(14), lat);
    const p = nearestFree(field, edge, x, y, taken, defends);
    out[id] = p;
    taken.push(p);
  });
  row(groups.second, depthUnits(33), 12);
  row(groups.rear, depthUnits(42), 14);
  return out;
}

// ---------- deployment advice (shown while dragging) ----------

export interface DeployNote { text: string; tone: "good" | "bad" | "info" }
export interface DeployInfo {
  ok: boolean;
  ground: Ground;
  notes: DeployNote[];
  /** Effective range from this spot (ranged companies). */
  range?: number;
  /** Enemy companies within range of this spot at the start. */
  inRange?: number;
}

/** Is a ranged company at `p` standing ahead of every friendly melee company near its flank? */
function exposedAt(field: Field, edge: Edge, p: Placement, friends: { p: Placement; c: CompanyDef }[]) {
  const melee = friends.filter((f) => !isRanged(profileOf(f.c)) && f.c.role !== "support" && f.c.role !== "siege");
  if (!melee.length) return false;
  const depth = depthOf(field, edge, p.x, p.y);
  const fr = frame(field, edge);
  const lat = (q: Placement) => (q.x - fr.cx) * fr.perp[0] + (q.y - fr.cy) * fr.perp[1];
  return !melee.some((m) => Math.abs(lat(m.p) - lat(p)) < 30 && depthOf(field, edge, m.p.x, m.p.y) <= depth + 0.03);
}

export function effectiveRange(field: Field, p: CombatProfile, x: number, y: number) {
  return p.range * (heightAt(field, x, y) > 3 ? 1.2 : 1);
}

/**
 * What a company gains or loses at a spot, given where friends and enemies stand.
 * The same rules as the battle itself, so what the tooltip promises is what happens.
 */
export function deploymentInfo(
  field: Field,
  edge: Edge,
  company: CompanyDef,
  at: Placement,
  friends: { p: Placement; c: CompanyDef }[],
  enemies: { p: Placement; c: CompanyDef }[],
  defends = false,
): DeployInfo {
  const p = profileOf(company);
  const ground = groundAt(field, at.x, at.y);
  const notes: DeployNote[] = [];
  const walled = !!field.walled[cellAt(field, at.x, at.y)];
  const zone = walled ? defends : depthOf(field, edge, at.x, at.y) >= NEUTRAL;
  if (walled && !defends) notes.push({ text: "Za murami miasta: tu staje tylko obrońca", tone: "bad" });
  else if (!zone) notes.push({ text: "Poza strefą rozstawienia: tylko połowa, z której przyszła armia", tone: "bad" });
  if (walled && defends) notes.push({ text: "Za murami: −40% strat od strzał z zewnątrz", tone: "good" });
  if (MOVE_COST[ground] === Infinity) notes.push({ text: `Nie można stanąć: ${GROUND_NAME[ground]}`, tone: "bad" });
  const ok = zone && MOVE_COST[ground] < Infinity;
  const ranged = isRanged(p);
  const high = heightAt(field, at.x, at.y) > 3;
  if (ground === "forest") {
    notes.push({ text: p.magic ? "Las: osłona przed strzałami (−40% strat)" : "Las: −40% strat od strzał", tone: "good" });
    if (company.role === "cavalry") notes.push({ text: "Jazda w lesie: szarża słabnie o 70%, walka −30%", tone: "bad" });
    else notes.push({ text: "Las: jazda wroga szarżuje tu o 70% słabiej", tone: "good" });
  }
  if (high) {
    notes.push({ text: "Wzgórze: +15% w walce w dół, wróg atakuje pod górę z −20%", tone: "good" });
    if (ranged) notes.push({ text: "Wzgórze: +20% zasięgu i +15% skuteczności strzałów", tone: "good" });
  }
  if (ground === "ford") notes.push({ text: "Bród: −30% w walce wręcz, wróg zadaje +20% strat", tone: "bad" });
  if (ground === "bridge") notes.push({ text: "Most: wąskie przejście, mieści się jeden oddział", tone: "info" });
  if (company.role === "cavalry" && (ground === "open" || ground === "road")) notes.push({ text: "Otwarty teren: pełna siła szarży", tone: "good" });
  const info: DeployInfo = { ok, ground, notes };
  if (ranged) {
    const range = effectiveRange(field, p, at.x, at.y);
    info.range = range;
    const inRange = enemies.filter((e) => Math.hypot(e.p.x - at.x, e.p.y - at.y) <= range).length;
    info.inRange = inRange;
    notes.unshift({ text: `Zasięg ${Math.round(range)}`, tone: "info" });
    if (inRange) notes.push({ text: `Na starcie w zasięgu: ${inRange} ${inRange === 1 ? "oddział" : "oddziały"} wroga`, tone: "good" });
    else notes.push({ text: "Żaden wróg w zasięgu: strzelcy czekają, aż wróg podejdzie", tone: "info" });
    if (exposedAt(field, edge, at, friends)) notes.push({ text: "Przed piechotą: −15 morale na starcie i +25% strat w walce wręcz", tone: "bad" });
    const nearMelee = enemies.some((e) => !isRanged(profileOf(e.c)) && Math.hypot(e.p.x - at.x, e.p.y - at.y) < TOO_CLOSE + 12);
    if (nearMelee) notes.push({ text: `Blisko piechoty wroga: ostrzał traci ${Math.round((0.5 - (p.closeShotRelief ?? 0)) * 100)}% skuteczności`, tone: "bad" });
  }
  return info;
}

// ---------- the battle ----------

function mulberry(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Extra cost of walking right next to a house, a rock face, a wall or the water: companies keep to the middle of a street or a pass. */
const WALL_HUG = 1.35;
const hugs = new WeakMap<Field, Float32Array>();
function wallHug(field: Field): Float32Array {
  let h = hugs.get(field);
  if (h) return h;
  h = new Float32Array(field.cols * field.rows).fill(1);
  for (let r = 0; r < field.rows; r++) for (let c = 0; c < field.cols; c++) {
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nc = c + dx, nr = r + dy;
      if (nc < 0 || nr < 0 || nc >= field.cols || nr >= field.rows) continue;
      if (MOVE_COST[field.ground[nr * field.cols + nc]] === Infinity) { near = true; break; }
    }
    if (near) h[r * field.cols + c] = WALL_HUG;
  }
  hugs.set(field, h);
  return h;
}

/** Cheapest walking cost from every cell to the nearest source cell (Dijkstra, 8 neighbours). */
function distanceField(field: Field, sources: number[]): Float64Array {
  const n = field.cols * field.rows;
  const hug = wallHug(field);
  const dist = new Float64Array(n).fill(Infinity);
  const heap: number[] = [];
  const hd: number[] = [];
  const push = (i: number, d: number) => {
    heap.push(i); hd.push(d);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hd[p] <= hd[k]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]]; [hd[p], hd[k]] = [hd[k], hd[p]];
      k = p;
    }
  };
  const pop = () => {
    const i = heap[0], d = hd[0];
    const li = heap.pop()!, ld = hd.pop()!;
    if (heap.length) {
      heap[0] = li; hd[0] = ld;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && hd[l] < hd[m]) m = l;
        if (r < heap.length && hd[r] < hd[m]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; [hd[m], hd[k]] = [hd[k], hd[m]];
        k = m;
      }
    }
    return [i, d] as const;
  };
  for (const s of sources) { dist[s] = 0; push(s, 0); }
  while (heap.length) {
    const [i, d] = pop();
    if (d > dist[i]) continue;
    const c = i % field.cols, r = (i / field.cols) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nc = c + dx, nr = r + dy;
      if (nc < 0 || nr < 0 || nc >= field.cols || nr >= field.rows) continue;
      const j = nr * field.cols + nc;
      const cost = MOVE_COST[field.ground[j]];
      if (cost === Infinity) continue;
      // No squeezing diagonally between two houses (or a house and the river).
      if (dx && dy && (MOVE_COST[field.ground[r * field.cols + nc]] === Infinity || MOVE_COST[field.ground[nr * field.cols + c]] === Infinity)) continue;
      const nd = d + cost * hug[j] * (dx && dy ? 1.414 : 1);
      if (nd < dist[j]) { dist[j] = nd; push(j, nd); }
    }
  }
  return dist;
}

const alive = (r: Regiment) => r.state !== "gone";
const active = (r: Regiment) => r.state !== "gone" && r.state !== "routing";
const isMelee = (r: Regiment) => !isRanged(r.p) && r.role !== "support";

export function placements(setup: BattleSetup): [Placement[], Placement[]] {
  return [0, 1].map((s) => {
    const side = setup.sides[s];
    const auto = autoDeploy(setup.field, side.edge, side.companies.map((c) => c.company), !side.attacker);
    const given = setup.deploy?.[s] ?? [];
    return auto.map((a, i) => {
      const g = given[i];
      return g && inZone(setup.field, side.edge, g.x, g.y, !side.attacker) ? g : a;
    });
  }) as [Placement[], Placement[]];
}

export function runBattle(setup: BattleSetup): BattleResult {
  const { field } = setup;
  const rnd = mulberry(setup.seed);
  const places = placements(setup);
  const regs: Regiment[] = [];
  setup.sides.forEach((side, s) => {
    const gen = side.general?.level ?? 0;
    side.companies.forEach((c, i) => {
      const p = profileOf(c.company);
      const pl = places[s][i];
      const men = c.men ?? c.company.soldiers;
      const enemyEdge = setup.sides[1 - s].edge;
      const f = DIR[enemyEdge];
      regs.push({
        id: regs.length, side: s as 0 | 1, company: c.company.id, name: c.company.name, role: c.company.role, p,
        men, startMen: men, maxMen: c.company.soldiers, morale: Math.min(100, p.morale + gen * 2), x: pl.x, y: pl.y,
        fx: f[0], fy: f[1], state: "ready", exposed: false, run: 0, fallen: 0,
      });
    });
  });
  // Archers ahead of their own infantry start shaken and are easy prey.
  for (const r of regs) if (isRanged(r.p)) {
    const edge = setup.sides[r.side].edge;
    const friends = regs.filter((o) => o.side === r.side && o !== r).map((o) => ({ p: { x: o.x, y: o.y }, c: setup.sides[o.side].companies[o.id - (o.side ? setup.sides[0].companies.length : 0)].company }));
    if (exposedAt(field, edge, { x: r.x, y: r.y }, friends)) { r.exposed = true; r.morale -= 15; }
  }
  const generalBonus = [0, 1].map((s) => 1 + (setup.sides[s].general?.level ?? 0) * 0.03);
  const log: BattleLogEntry[] = [];
  const shots: Shot[] = [];
  const frames: Frame[] = [];
  const snap = (t: number): Frame => ({ t, u: regs.map((r) => [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.men * 10) / 10, Math.round(r.morale), STATE_CODE[r.state]]) });
  const start = snap(0);
  const fields: (Float64Array | null)[] = [null, null];
  const softFields: (Float64Array | null)[] = [null, null];
  const say = (t: number, side: 0 | 1 | null, text: string) => log.push({ t, side, text });

  let t = 0;
  const movementSpeed = (r: Regiment) => r.p.speed * (r.chilled && r.chilled.until >= t ? 1 - r.chilled.amount : 1);
  const step = (r: Regiment, dist: Float64Array | null, toward?: Regiment) => {
    const cost = MOVE_COST[groundAt(field, r.x, r.y)];
    const speed = movementSpeed(r) / Math.min(cost, 3);
    const targets: [number, number][] = [];
    if (toward && Math.hypot(toward.x - r.x, toward.y - r.y) < 16) targets.push([toward.x, toward.y]);
    if (dist) {
      const here = cellAt(field, r.x, r.y);
      const c = here % field.cols, row = (here / field.cols) | 0;
      let best = dist[here], bi = -1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nc = c + dx, nr = row + dy;
        if ((!dx && !dy) || nc < 0 || nr < 0 || nc >= field.cols || nr >= field.rows) continue;
        const j = nr * field.cols + nc;
        if (dist[j] < best) { best = dist[j]; bi = j; }
      }
      if (bi >= 0) targets.push([((bi % field.cols) + 0.5) * CELL, (((bi / field.cols) | 0) + 0.5) * CELL]);
    }
    const free = (nx: number, ny: number) => {
      if (!passable(field, nx, ny)) return false;
      // Not under the eaves of a house nor on a river bank's edge (exact ground, not the 4 m grid).
      if (!walkable(field, nx, ny) && walkable(field, r.x, r.y)) return false;
      // Friends block the way: a bridge or a gap between woods only lets so many through at once.
      if (r.state !== "routing" && regs.some((o) => o !== r && alive(o) && o.side === r.side && o.state !== "routing" && Math.hypot(o.x - nx, o.y - ny) < SPACING && Math.hypot(o.x - nx, o.y - ny) < Math.hypot(o.x - r.x, o.y - r.y))) return false;
      return !regs.some((o) => o.side !== r.side && active(o) && Math.hypot(o.x - nx, o.y - ny) < CONTACT - 1.5);
    };
    for (const [tx, ty] of targets) {
      const dx = tx - r.x, dy = ty - r.y, len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      const m = Math.min(speed, len);
      // Straight on, else slide along a wall or a house.
      for (const [mx, my] of [[(dx / len) * m, (dy / len) * m], [Math.sign(dx) * m, 0], [0, Math.sign(dy) * m]]) {
        if ((mx || my) && free(r.x + mx, r.y + my)) { r.x += mx; r.y += my; return true; }
      }
    }
    return false;
  };

  // Where each side runs to when it breaks: its own edge, around rivers and houses.
  const fleeFields = setup.sides.map((side) => {
    const src: number[] = [];
    for (let row = 0; row < field.rows; row++) for (let c = 0; c < field.cols; c++) {
      const edgeCell = side.edge === "N" ? row === 0 : side.edge === "S" ? row === field.rows - 1 : side.edge === "W" ? c === 0 : c === field.cols - 1;
      if (edgeCell && MOVE_COST[field.ground[row * field.cols + c]] < Infinity) src.push(row * field.cols + c);
    }
    return distanceField(field, src);
  });

  let winner: 0 | 1 | null = null;
  const resurrectionAttempted = [false, false];
  const resurrectionRandom = mulberry(setup.seed ^ 0x7d31ac92);
  const hasResurrection = regs.some((r) => r.p.resurrectionChance);
  for (t = 1; t <= MAX_TICKS; t++) {
    if (t % 4 === 1) for (const s of [0, 1] as const) {
      const foes = regs.filter((r) => r.side !== s && active(r));
      fields[s] = distanceField(field, foes.map((r) => cellAt(field, r.x, r.y)));
      const soft = foes.filter((r) => !isMelee(r));
      softFields[s] = soft.length ? distanceField(field, soft.map((r) => cellAt(field, r.x, r.y))) : null;
    }
    const dmg = new Float64Array(regs.length);
    const chills = new Map<number, number>();
    const wardAuras = regs.filter((r) => active(r) && r.p.wardAura);
    const auraAt = (target: Regiment) => wardAuras.reduce((strongest, ally) =>
      ally !== target && ally.side === target.side && Math.hypot(ally.x - target.x, ally.y - target.y) <= AURA
        ? Math.max(strongest, ally.p.wardAura ?? 0) : strongest, 0);
    const shock = new Float64Array(regs.length).fill(1);
    const engaged = new Set<number>();
    const shotAt = new Set<number>();

    for (const r of regs) {
      if (!alive(r)) continue;
      const side = setup.sides[r.side];
      if (r.state === "routing") {
        const d = DIR[side.edge];
        r.fx = d[0]; r.fy = d[1];
        const ff = fleeFields[r.side];
        if (ff[cellAt(field, r.x, r.y)] < 1.5) { r.state = "gone"; continue; }
        step(r, ff);
        continue;
      }
      let near: Regiment | undefined, nd = Infinity;
      for (const o of regs) if (o.side !== r.side && active(o)) {
        const d = Math.hypot(o.x - r.x, o.y - r.y);
        if (d < nd) { nd = d; near = o; }
      }
      if (!near) continue;
      r.fx = (near.x - r.x) / (nd || 1); r.fy = (near.y - r.y) / (nd || 1);
      const ranged = isRanged(r.p);
      if (nd <= CONTACT) {
        // Melee: everyone fights the nearest enemy in contact, archers too (badly).
        engaged.add(r.id); engaged.add(near.id);
        r.state = "fighting";
        let m = r.men * r.p.melee * K_MELEE * generalBonus[r.side] * (r.p.ferocity ?? 1);
        const ga = groundAt(field, r.x, r.y), gt = groundAt(field, near.x, near.y);

        if (r.run >= 5) {
          let charge = r.p.charge * (1 - (near.p.brace ?? 0));
          if (ga === "forest" || gt === "forest") charge *= 0.3;
          m *= 1 + charge;
          if (charge > 0.5) say(t, r.side, `${r.name} szarżują na ${near.name}`);
        }
        if (r.role === "cavalry" && (ga === "forest" || gt === "forest")) m *= 0.7;
        const dh = heightAt(field, r.x, r.y) - heightAt(field, near.x, near.y);
        if (dh < -1.5) m *= 0.8; else if (dh > 1.5) m *= 1.15;
        if (ga === "ford" || ga === "water") m *= 0.7;
        if (gt === "ford") m *= 1.2;
        if (near.exposed) m *= 1.25;
        // Flank and rear: compare where the target faces with where the blow comes from.
        const vx = (r.x - near.x) / (nd || 1), vy = (r.y - near.y) / (nd || 1);
        const cos = vx * near.fx + vy * near.fy;
        const open = 1 - (near.p.fearless ?? 0);
        if (cos < -0.3) { m *= 1 + 0.7 * open; shock[near.id] = Math.max(shock[near.id], 1 + 0.6 * open); }
        else if (cos < 0.4) { m *= 1 + 0.3 * open; shock[near.id] = Math.max(shock[near.id], 1 + 0.25 * open); }
        dmg[near.id] += m * (0.9 + rnd() * 0.2) * attackDefense(r.p, near.p, near.role, false) / (gt === "forest" ? 1.15 : 1);
        r.run = 0;
        continue;
      }
      if (ranged) {
        const range = effectiveRange(field, r.p, r.x, r.y);
        let target: Regiment | undefined, td = Infinity;
        for (const o of regs) if (o.side !== r.side && active(o)) {
          const d = Math.hypot(o.x - r.x, o.y - r.y);
          if (d <= range && d < td) { td = d; target = o; }
        }
        if (target) {
          r.state = "ready";
          r.run = 0;
          r.fx = (target.x - r.x) / td; r.fy = (target.y - r.y) / td;
          let m = r.men * r.p.ranged * K_RANGED * generalBonus[r.side] * (r.p.ferocity ?? 1);

          if (heightAt(field, r.x, r.y) - heightAt(field, target.x, target.y) > 2) m *= 1.15;
          if (td > range * 0.7) m *= 0.8;
          if (regs.some((o) => o.side !== r.side && active(o) && isMelee(o) && Math.hypot(o.x - r.x, o.y - r.y) < TOO_CLOSE)) m *= 0.5 + (r.p.closeShotRelief ?? 0);
          const against = (enemy: Regiment) => {
            // Woods shield from arrows, and so do town walls from shots fired from outside them.
            const walls = field.walled[cellAt(field, enemy.x, enemy.y)] && !field.walled[cellAt(field, r.x, r.y)];
            const cover = (groundAt(field, enemy.x, enemy.y) === "forest" || walls) && !r.p.magic ? .6 : 1;
            return cover * attackDefense(r.p, enemy.p, enemy.role, true, auraAt(enemy));
          };
          const hit = m * (0.85 + rnd() * 0.3) * against(target);
          if (r.p.chill) chills.set(target.id, Math.max(r.p.chill, chills.get(target.id) ?? 0));
          dmg[target.id] += hit;
          shock[target.id] = Math.max(shock[target.id], r.p.shock ?? 1);
          shotAt.add(target.id);
          if (r.p.splash) {
            const nearby = regs.filter((o) => o !== target && o.side === target.side && active(o) && Math.hypot(o.x - target.x, o.y - target.y) < 14);
            nearby.sort((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y));
            for (const other of nearby.slice(0, 2)) {
              dmg[other.id] += m * r.p.splash * against(other);
              shotAt.add(other.id);
            }
          }
          if (t % 6 === r.id % 6) shots.push({ t, from: r.id, to: target.id, kind: r.p.magic ? "magic" : r.role === "siege" ? "bolt" : "arrow", hit: Math.round(hit * 6 * 10) / 10 });
          continue;
        }
        // Out of range: defenders hold their ground, attackers walk up to shooting distance.
        if (!side.attacker) { r.state = "ready"; r.run = 0; continue; }
        if (regs.some((o) => o.side !== r.side && active(o) && isMelee(o) && Math.hypot(o.x - r.x, o.y - r.y) < 24)) { r.state = "ready"; continue; }
      }
      if (r.role === "support" && !ranged) {
        // Priests follow the army at a distance and keep out of the fight.
        const friends = regs.filter((o) => o.side === r.side && active(o) && o !== r && isMelee(o));
        if (!friends.length) { r.state = "ready"; continue; }
        const cx = friends.reduce((a, o) => a + o.x, 0) / friends.length, cy = friends.reduce((a, o) => a + o.y, 0) / friends.length;
        const back = DIR[side.edge];
        const gx = cx + back[0] * 14, gy = cy + back[1] * 14;
        const d = Math.hypot(gx - r.x, gy - r.y);
        if (d > 3) {
          const nx = r.x + ((gx - r.x) / d) * movementSpeed(r), ny = r.y + ((gy - r.y) / d) * movementSpeed(r);
          if (passable(field, nx, ny) && walkable(field, nx, ny)) { r.x = nx; r.y = ny; r.state = "moving"; } else r.state = "ready";
        } else r.state = "ready";
        continue;
      }
      // Melee companies: the attacker advances; the defender holds until the enemy comes close.
      const holding = !side.attacker && !ranged && t < 160 && nd > 30
        && !regs.some((o) => o.side === r.side && o.state === "fighting" && Math.hypot(o.x - r.x, o.y - r.y) < 22);
      if (holding) { r.state = "ready"; r.run = 0; continue; }
      const dist = r.role === "cavalry" && softFields[r.side] ? softFields[r.side] : fields[r.side];
      if (step(r, dist, near)) { r.state = "moving"; r.run++; } else { r.state = "ready"; r.run = 0; }
    }

    for (const [id, amount] of chills) {
      const current = regs[id].chilled;
      if (!current || current.until < t || current.amount <= amount)
        regs[id].chilled = { until: t + 10, amount };
    }

    // Priests: mend wounds and steady nerves of friends nearby.
    for (const r of regs) if (active(r) && (r.p.heal || r.p.rally)) for (const o of regs) {
      if (o.side !== r.side || !active(o) || o === r || Math.hypot(o.x - r.x, o.y - r.y) > AURA) continue;
      o.morale = Math.min(100, o.morale + (r.p.rally ?? 0.12));
      if (o.men < o.maxMen - o.fallen && engaged.has(o.id)) o.men = Math.min(o.maxMen - o.fallen, o.men + (r.p.heal ?? 0) * (r.men / r.maxMen));
    }

    // Losses land at once for everyone, so turn order never decides a battle.
    for (const r of regs) {
      if (!alive(r)) continue;
      const lost = Math.min(r.men, dmg[r.id]);
      if (lost > 0) {
        r.men -= lost;
        // A fraction of casualties are fatal; the rest can still be treated.
        r.fallen = Math.min(r.maxMen - r.men, r.fallen + lost * .35);
        r.morale -= (lost / r.maxMen) * 85 * shock[r.id] * (1 - 0.5 * (r.p.fearless ?? 0));
      } else if (!engaged.has(r.id) && !shotAt.has(r.id)) r.morale = Math.min(100, r.morale + 0.05);
      if (r.men < 0.5) {
        r.men = 0; r.state = "gone"; r.destroyed = true;
        say(t, r.side, `${r.name} zostali rozbici do ostatniego żołnierza`);
        continue;
      }
      if (!r.potionUsed && r.state !== "routing" && (r.p.potionHeal || r.p.potionMorale) &&
        (r.men < r.maxMen * .72 || r.morale < 42)) {
        r.potionUsed = true;
        r.men = Math.min(r.maxMen - r.fallen, r.men + (r.p.potionHeal ?? 0) * r.maxMen);
        r.morale = Math.min(100, r.morale + (r.p.potionMorale ?? 0));
        say(t, r.side, `${r.name} używają mikstur`);
      }
      if (r.state !== "routing" && r.morale <= ROUT_AT) {
        r.state = "routing";
        say(t, r.side, `${r.name} łamią szyki i uciekają`);
        for (const o of regs) if (o !== r && o.side === r.side && active(o) && Math.hypot(o.x - r.x, o.y - r.y) < 20) o.morale -= 6;
      }
    }
    if (hasResurrection) for (const side of [0, 1] as const) {
      if (resurrectionAttempted[side]) continue;
      const priests = regs.filter((r) => r.side === side && active(r) && r.p.resurrectionChance)
        .sort((a, b) => b.p.resurrectionChance! - a.p.resurrectionChance!);
      for (const priest of priests) {
        const ally = regs.find((r) => r !== priest && r.side === side && active(r) && r.fallen >= 1 &&
          Math.hypot(r.x - priest.x, r.y - priest.y) <= AURA);
        if (!ally) continue;
        resurrectionAttempted[side] = true;
        if (resurrectionRandom() < Math.min(.03, priest.p.resurrectionChance!)) {
          ally.fallen -= 1;
          ally.men += 1;
          say(t, side, `${priest.name}: Resurrection przywraca jednego żołnierza (${ally.name}).`);
        }
        break;
      }
    }
    if (t % FRAME_EVERY === 0) frames.push(snap(t));
    // Priests alone cannot hold a field: a side with no fighting companies left has lost.
    const standing = [0, 1].map((s) => regs.some((r) => r.side === s && active(r) && (isMelee(r) || isRanged(r.p))));
    if (!standing[0] || !standing[1]) {
      winner = standing[0] ? 0 : standing[1] ? 1 : (setup.sides[0].attacker ? 1 : 0);
      break;
    }
  }
  const ticks = Math.min(t, MAX_TICKS);
  if (winner === null) {
    const attacker = setup.sides[0].attacker ? 0 : 1;
    // Scattered remnants out of reach do not hold a field: by dusk it belongs to an attacker at least twice as strong.
    const left = [0, 1].map((s) => regs.reduce((a, r) => a + (r.side === s && active(r) ? r.men * soldierPower(r.p) : 0), 0));
    winner = left[attacker] >= 2 * left[1 - attacker] ? attacker : (1 - attacker) as 0 | 1;
    if (winner !== attacker) say(ticks, attacker, "Atakujący nie przełamali obrony i wycofują się");
  }
  if (frames[frames.length - 1]?.t !== ticks) frames.push(snap(ticks));
  const losses: [number, number] = [0, 0];
  for (const r of regs) losses[r.side] += Math.round(r.startMen - r.men);
  return {
    winner,
    ticks,
    days: Math.max(1, Math.ceil(ticks / TICKS_PER_DAY)),
    regiments: regs.map((r) => ({ id: r.id, side: r.side, company: r.company, name: r.name, role: r.role, startMen: r.startMen, men: Math.round(r.men), state: r.state, destroyed: !!r.destroyed })),
    losses,
    start,
    frames,
    shots,
    log,
  };
}
