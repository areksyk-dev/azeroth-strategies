import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GATE_HALF_WIDTH, type BattleSiteDef, type Culture, type LandmarkStyle, type SiteFeature } from "../../core/battle/field";
import type { Vec2 } from "../../core/data/types";
import { greyscale, type VillageKit } from "./village";

/**
 * Stone of the great towns, built in code: town walls with merlons, round towers with slate
 * cones, gatehouses, the keep, the cathedral and the town hall. Faced with the village kit's
 * stone and roof tile textures (UVs in metres), merged into one mesh per material.
 */

type Ground = (x: number, y: number) => number;
type Walls = Extract<SiteFeature, { kind: "walls" }>;
type Landmark = Extract<SiteFeature, { kind: "building" }> & { style: LandmarkStyle };

const STONE_SCALE = 2.4; // metres per repeat of the stone texture
const TILE_SCALE = 3;

class Builder {
  stone: THREE.BufferGeometry[] = [];
  roof: THREE.BufferGeometry[] = [];
  dark: THREE.BufferGeometry[] = [];
  /** Dark stone of the burnt lands and the gate between worlds; old mossy stone of the jungle temples. */
  black: THREE.BufferGeometry[] = [];
  ancient: THREE.BufferGeometry[] = [];
  wood: THREE.BufferGeometry[] = [];
  hide: THREE.BufferGeometry[] = [];
  thatch: THREE.BufferGeometry[] = [];
  fel: THREE.BufferGeometry[] = [];
  fire: THREE.BufferGeometry[] = [];
  constructor(private W: number, private H: number) {}
  /** A geometry in field units (x east, y south, z up as height) placed into world space. */
  put(list: THREE.BufferGeometry[], g: THREE.BufferGeometry, x: number, y: number, h: number, ry = 0) {
    const geo = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x - this.W / 2, h, y - this.H / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ry), new THREE.Vector3(1, 1, 1)));
    for (const k of Object.keys(geo.attributes)) if (k !== "position") geo.deleteAttribute(k);
    list.push(geo);
  }
  box(list: THREE.BufferGeometry[], x: number, y: number, base: number, w: number, d: number, h: number, ry = 0) {
    this.put(list, new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, base, ry);
  }
  tower(x: number, y: number, base: number, r: number, h: number, roof = true) {
    this.put(this.stone, new THREE.CylinderGeometry(r, r * 1.08, h, 14).translate(0, h / 2, 0), x, y, base);
    // Corbelled top and merlons around it.
    this.put(this.stone, new THREE.CylinderGeometry(r + 0.6, r, 1.0, 14).translate(0, h + 0.5, 0), x, y, base);
    for (let k = 0; !roof && k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      this.box(this.stone, x + Math.cos(a) * (r + 0.2), y + Math.sin(a) * (r + 0.2), base + h + 1, 1.1, 0.6, 1.2, -a + Math.PI / 2);
    }
    if (roof) this.put(this.roof, new THREE.ConeGeometry(r + 0.9, r * 1.9, 14).translate(0, r * 0.95, 0), x, y, base + h + 1.0);
  }
}

/** Triplanar-ish UVs: flat faces get (x, z), walls (along-face, height); in metres / scale. */
function worldUV(geo: THREE.BufferGeometry, scale: number) {
  const pos = geo.attributes.position, n = pos.count;
  const uv = new Float32Array(n * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    nrm.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k];
      let u: number, v: number;
      if (Math.abs(nrm.y) > 0.7) { u = p.x; v = p.z; }
      else if (Math.abs(nrm.x) > Math.abs(nrm.z)) { u = p.z; v = p.y; }
      else { u = p.x; v = p.y; }
      uv[(i + k) * 2] = u / scale; uv[(i + k) * 2 + 1] = v / scale;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** A palisade of sharpened logs with two wooden gate towers. */
function palisade(b: Builder, f: Walls, ground: Ground) {
  const ring = [...f.poly, f.poly[0]];
  const log = new THREE.CylinderGeometry(0.32, 0.36, 5, 6).translate(0, 2.5, 0);
  const tip = new THREE.ConeGeometry(0.34, 0.9, 6).translate(0, 5.45, 0);
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i - 1], q = ring[i];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let t = 0; t < len; t += 0.68) {
      const x = p[0] + ((q[0] - p[0]) * t) / len, y = p[1] + ((q[1] - p[1]) * t) / len;
      if (f.gates.some((g) => Math.hypot(g[0] - x, g[1] - y) < GATE_HALF_WIDTH)) continue;
      const k = Math.sin(x * 12.9 + y * 78.2) * 0.5;
      const base = ground(x, y) - 0.6 + k * 0.4;
      b.put(b.wood, log.clone(), x, y, base);
      b.put(b.wood, tip.clone(), x, y, base);
    }
  }
  for (const g of f.gates) for (const s of [-1, 1]) {
    // Gate towers: four posts, a platform and a hide awning.
    let best = 0, bd = Infinity;
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1], q = ring[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const off = Math.abs((g[0] - p[0]) * (q[1] - p[1]) - (g[1] - p[1]) * (q[0] - p[0])) / len;
      if (off < bd) { bd = off; best = Math.atan2(q[1] - p[1], q[0] - p[0]); }
    }
    const x = g[0] + Math.cos(best) * s * (GATE_HALF_WIDTH + 1.5), y = g[1] + Math.sin(best) * s * (GATE_HALF_WIDTH + 1.5), base = ground(x, y) - 0.4;
    for (const [a, c] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) b.put(b.wood, new THREE.CylinderGeometry(0.3, 0.34, 8, 6).translate(0, 4, 0), x + a, y + c, base);
    b.box(b.wood, x, y, base + 6, 4, 4, 0.5, best);
    b.put(b.hide, new THREE.ConeGeometry(3.4, 3.2, 4).rotateY(Math.PI / 4).translate(0, 1.6, 0), x, y, base + 8, best);
  }
}

function walls(b: Builder, f: Walls, ground: Ground, culture: Culture) {
  if (f.wood) { palisade(b, f, ground); return; }
  // Troll walls are old mossy stone under thatch; orc walls black stone under hide.
  const st = culture === "troll" ? b.ancient : culture === "orc" ? b.black : b.stone;
  const rf = culture === "troll" ? b.thatch : culture === "orc" ? b.hide : b.roof;
  const save = { stone: b.stone, roof: b.roof };
  b.stone = st; b.roof = rf;
  try { stoneWalls(b, f, ground); } finally { b.stone = save.stone; b.roof = save.roof; }
}

function stoneWalls(b: Builder, f: Walls, ground: Ground) {
  const ring = [...f.poly, f.poly[0]];
  const H = 8.5, T = f.width;
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i - 1], q = ring[i];
    const prev = ring[(i - 2 + f.poly.length) % f.poly.length];
    // Towers only where the wall turns a corner, so a round wall (an arena) stays smooth.
    const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(p[1] - prev[1], p[0] - prev[0])), Math.cos(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(p[1] - prev[1], p[0] - prev[0]))));
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const dir: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const ry = Math.atan2(dir[1], dir[0]);
    // Cut the run at the gates.
    const cuts: [number, number][] = [];
    for (const g of f.gates) {
      const t = (g[0] - p[0]) * dir[0] + (g[1] - p[1]) * dir[1];
      const off = Math.abs((g[0] - p[0]) * dir[1] - (g[1] - p[1]) * dir[0]);
      if (off < 2 && t > 0 && t < len) cuts.push([t - GATE_HALF_WIDTH, t + GATE_HALF_WIDTH]);
    }
    const runs: [number, number][] = [];
    let from = 0;
    for (const [c0, c1] of cuts.sort((x, y) => x[0] - y[0])) { runs.push([from, c0]); from = c1; }
    runs.push([from, len]);
    for (const [t0, t1] of runs) {
      if (t1 - t0 < 0.5) continue;
      const mid = (t0 + t1) / 2, l = t1 - t0;
      const cx = p[0] + dir[0] * mid, cy = p[1] + dir[1] * mid;
      const base = Math.min(ground(p[0] + dir[0] * t0, p[1] + dir[1] * t0), ground(p[0] + dir[0] * t1, p[1] + dir[1] * t1), ground(cx, cy)) - 1;
      b.box(b.stone, cx, cy, base, l, T, H + 1, ry);
      // Merlons on the outer edge, a low parapet on the inner one.
      const nx = -dir[1], ny = dir[0];
      const out = cross(f.poly, cx + nx, cy + ny) ? -1 : 1;
      for (let t = t0 + 1.2; t < t1 - 0.6; t += 2.4) {
        const mx = p[0] + dir[0] * t + nx * out * (T / 2 - 0.35), my = p[1] + dir[1] * t + ny * out * (T / 2 - 0.35);
        b.box(b.stone, mx, my, base + H + 1, 1.3, 0.7, 1.3, ry);
      }
      b.box(b.stone, cx - nx * out * (T / 2 - 0.25), cy - ny * out * (T / 2 - 0.25), base + H + 1, l, 0.5, 0.6, ry);
    }
    // Towers on the corners and along long runs.
    if (turn > 0.5) b.tower(p[0], p[1], ground(p[0], p[1]) - 1, T * 0.9 + 1.6, H + 4.5);
    const n = turn > 0.5 ? Math.floor(len / 55) : 0;
    for (let k = 1; k <= n; k++) {
      const t = (k * len) / (n + 1);
      const x = p[0] + dir[0] * t, y = p[1] + dir[1] * t;
      if (f.gates.some((g) => Math.hypot(g[0] - x, g[1] - y) < GATE_HALF_WIDTH + 12)) continue;
      b.tower(x, y, ground(x, y) - 1, T * 0.8 + 1.2, H + 3);
    }
  }
  // Gatehouses: square towers either side, an arch over the street, a dark passage under it.
  for (const g of f.gates) {
    let best = 0, bd = Infinity;
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1], q = ring[i];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const off = Math.abs((g[0] - p[0]) * (q[1] - p[1]) - (g[1] - p[1]) * (q[0] - p[0])) / len;
      if (off < bd) { bd = off; best = Math.atan2(q[1] - p[1], q[0] - p[0]); }
    }
    const dx = Math.cos(best), dy = Math.sin(best), base = ground(g[0], g[1]) - 1;
    for (const sgn of [-1, 1]) {
      const x = g[0] + dx * sgn * (GATE_HALF_WIDTH + 3), y = g[1] + dy * sgn * (GATE_HALF_WIDTH + 3);
      b.box(b.stone, x, y, base, 7, T + 4, H + 7, best);
      for (const [a, c] of [[-2.6, -1], [0, -1], [2.6, -1], [-2.6, 1], [0, 1], [2.6, 1]]) b.box(b.stone, x + dx * a - dy * c * (T / 2 + 1.6), y + dy * a + dx * c * (T / 2 + 1.6), base + H + 7, 1.2, 0.7, 1.3, best);
      b.put(b.roof, new THREE.ConeGeometry(5.8, 6, 4).rotateY(Math.PI / 4).translate(0, 3, 0), x, y, base + H + 7, best);
    }
    b.box(b.stone, g[0], g[1], base + H - 1.5, GATE_HALF_WIDTH * 2 + 1, T + 3, 5.5, best);
    for (const sgn of [-1, 1]) b.box(b.dark, g[0] - dy * sgn * (T / 2 + 1.52), g[1] + dx * sgn * (T / 2 + 1.52), base + H - 1.5, GATE_HALF_WIDTH * 2 - 1, 0.05, 0.9, best);
  }
}

function cross(poly: Vec2[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A gabled roof along local x: width w (span along z), length l, rise h. */
function gable(l: number, w: number, h: number) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.6, 0), new THREE.Vector2(w / 2 + 0.6, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: l + 1.2, bevelEnabled: false }).translate(0, 0, -(l + 1.2) / 2).rotateY(Math.PI / 2);
}

function landmark(b: Builder, f: Landmark, ground: Ground, culture: Culture) {
  const [w, d] = f.size, [x, y] = f.at, rot = f.rot ?? 0;
  const base = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, c]) => ground(x + a * w / 2, y + c * d / 2))) - 0.5;
  // Local frame: u along the building's width (x), v along its depth (y, front at +v).
  const at = (u: number, v: number): Vec2 => [x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot)];
  const R = (k: number) => { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453; return s - Math.floor(s); };
  const fire = (fx: number, fy: number, h: number, s = 1) => {
    b.put(b.fire, new THREE.ConeGeometry(0.55 * s, 1.5 * s, 6).translate(0, 0.75 * s, 0), fx, fy, h);
  };
  switch (f.style) {
    case "keep": {
      b.box(b.stone, x, y, base, w, d, 15, rot);
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [tx, ty] = at((u * w) / 2, (v * d) / 2); b.tower(tx, ty, base, 4.2, 20); }
      for (let k = -w / 2 + 2; k < w / 2 - 1; k += 2.6) for (const v of [-1, 1]) { const [mx, my] = at(k, (v * d) / 2 - v * 0.3); b.box(b.stone, mx, my, base + 15, 1.2, 0.6, 1.3, rot); }
      for (let k = -d / 2 + 2; k < d / 2 - 1; k += 2.6) for (const u of [-1, 1]) { const [mx, my] = at((u * w) / 2 - u * 0.3, k); b.box(b.stone, mx, my, base + 15, 0.6, 1.2, 1.3, rot); }
      // The great tower in the middle, with a tall slate roof.
      b.box(b.stone, x, y, base + 15, 13, 13, 15, rot);
      b.put(b.roof, new THREE.ConeGeometry(10.2, 12, 4).rotateY(Math.PI / 4).translate(0, 6, 0), x, y, base + 30, rot);
      const [gx, gy] = at(0, d / 2 + 0.05);
      b.box(b.dark, gx, gy, base, 5, 0.1, 6, rot);
      return;
    }
    case "church": case "chapel": {
      // Nave with buttresses and a steep roof; the bell tower and its spire over the front door.
      const s = f.style === "chapel" ? Math.min(1, d / 18) * 0.75 : 1;
      b.box(b.stone, x, y, base, w, d, 14 * s, rot);
      b.put(b.roof, gable(w, d, 9 * s), x, y, base + 14 * s, rot);
      for (let k = -w / 2 + 4; k <= w / 2 - 4; k += 6) for (const v of [-1, 1]) { const [bx, by] = at(k, v * (d / 2 + 0.9)); b.box(b.stone, bx, by, base, 1.4, 1.8, 11 * s, rot); }
      for (let k = -w / 2 + 7; k <= w / 2 - 7; k += 6) for (const v of [-1, 1]) { const [wx, wy] = at(k, v * (d / 2 + 0.05)); b.box(b.dark, wx, wy, base + 4 * s, 1.6, 0.1, 6.5 * s, rot); }
      const [tx, ty] = at(0, d / 2 + 4 * s);
      b.box(b.stone, tx, ty, base, 10 * s, 10 * s, 30 * s, rot);
      b.put(b.roof, new THREE.ConeGeometry(7.6 * s, 18 * s, 4).rotateY(Math.PI / 4).translate(0, 9 * s, 0), tx, ty, base + 30 * s, rot);
      if (s === 1) for (const u of [-1, 1]) { const [px, py] = at(u * 5, d / 2 + 9); b.tower(px, py, base, 1.6, 22); }
      const [dx, dy] = at(0, d / 2 + 9 * s + 0.05);
      b.box(b.dark, dx, dy, base, 3.6 * s, 0.1, 6.5 * s, rot);
      const [rx, ry] = at(0, d / 2 + 9 * s + 0.06);
      b.put(b.dark, new THREE.CylinderGeometry(2.4 * s, 2.4 * s, 0.1, 18).rotateX(Math.PI / 2), rx, ry, base + 19 * s, rot);
      return;
    }
    case "hall": {
      // A stone hall with a slate roof and a small clock tower.
      b.box(b.stone, x, y, base, w, d, 10, rot);
      b.put(b.roof, gable(w, d, 6), x, y, base + 10, rot);
      b.box(b.stone, x, y, base + 10, 5, 5, 10, rot);
      b.put(b.roof, new THREE.ConeGeometry(4.2, 6, 4).rotateY(Math.PI / 4).translate(0, 3, 0), x, y, base + 20, rot);
      const [dx, dy] = at(0, d / 2 + 0.05);
      b.box(b.dark, dx, dy, base, 3, 0.1, 4.5, rot);
      return;
    }
    case "portal": {
      // Our gate between worlds: a stepped platform of black stone, stairs down to the plain, two
      // leaning pillars crowned with horns, a broken arch, and the rift of green fire between them.
      for (let k = 0; k < 4; k++) b.box(b.black, x, y, base + k * 1.6, w + 26 - k * 7, d + 26 - k * 7, 1.7, rot);
      for (let k = 0; k < 8; k++) { const [sx, sy] = at(0, d / 2 + 13 + k * 1.6); b.box(b.black, sx, sy, base, 22, 1.7, 6.4 - k * 0.8, rot); }
      const top = base + 6.4;
      for (const u of [-1, 1]) {
        const [px, py] = at(u * (w / 2 - 7), 0);
        // Each pillar: a heavy foot, a tapering shaft with ribs, a flared crown.
        b.put(b.black, new THREE.CylinderGeometry(7, 8.5, 6, 6).translate(0, 3, 0), px, py, top, rot);
        b.put(b.black, new THREE.CylinderGeometry(3.6, 6, 30, 6).rotateZ(u * 0.06).translate(0, 21, 0), px, py, top, rot);
        for (let k = 0; k < 3; k++) b.put(b.black, new THREE.CylinderGeometry(5.6 - k * 0.7, 5.6 - k * 0.7, 1.2, 6).translate(0, 12 + k * 8, 0), px, py, top, rot);
        b.put(b.black, new THREE.CylinderGeometry(7.5, 4, 4, 6).translate(0, 2, 0), px, py, top + 35, rot);
        // Horns curling outward from the crowns.
        for (const v of [-1, 1]) { const [hx, hy] = at(u * (w / 2 - 7) + u * 4, v * 4); b.put(b.black, new THREE.ConeGeometry(1.4, 9, 5).rotateZ(-u * 0.6).translate(u * 2, 4, 0), hx, hy, top + 36, rot); }
        // Carved runes glowing on the pillar fronts.
        const [gx, gy] = at(u * (w / 2 - 7), d / 2 - 4.5);
        for (let k = 0; k < 4; k++) b.box(b.fel, gx, gy, top + 5 + k * 6.5, 1.2, 0.2, 3.2, rot);
      }
      // A broken arch: two stubs reaching toward each other.
      for (const u of [-1, 1]) { const [ax, ay] = at(u * (w / 2 - 15), 0); b.box(b.black, ax, ay, top + 30, 14, 8, 4, rot + u * 0.12); }
      // The rift: layered sheets of fel light, wider at the bottom.
      for (let k = 0; k < 3; k++) { const [fx, fy] = at(0, -0.8 + k * 0.8); b.box(b.fel, fx, fy, top + 0.4, w - 22 - k * 4, 0.25, 27 - k * 4, rot); }
      for (const u of [-1, 1]) { const [bx, by] = at(u * (w / 2 + 2), d / 2 + 6); b.box(b.black, bx, by, base + 6.4, 2.4, 2.4, 2, rot); fire(bx, by, base + 8.4, 1.6); }
      return;
    }
    case "spire": {
      // A sorcerer's tower: a broad base, a tall shaft with rings, a turret cluster, a needle roof.
      const r = w / 2, H = w * 2.6, st = culture === "human" && w < 16 ? b.stone : b.black;
      b.put(st, new THREE.CylinderGeometry(r, r * 1.2, 10, 10).translate(0, 5, 0), x, y, base);
      b.put(st, new THREE.CylinderGeometry(r * 0.62, r * 0.75, H, 10).translate(0, H / 2, 0), x, y, base + 10);
      for (let k = 1; k < 4; k++) b.put(st, new THREE.CylinderGeometry(r * 0.72, r * 0.72, 1.2, 10).translate(0, 0, 0), x, y, base + 10 + (H * k) / 4);
      for (const a of [0.4, 2.5, 4.4]) b.put(st, new THREE.CylinderGeometry(r * 0.22, r * 0.25, H * 0.35, 8).translate(Math.cos(a) * r * 0.62, H * 0.82, Math.sin(a) * r * 0.62), x, y, base + 10);
      b.put(b.roof, new THREE.ConeGeometry(r * 0.85, H * 0.45, 10).translate(0, H * 0.225, 0), x, y, base + 10 + H);
      for (const a of [0.4, 2.5, 4.4]) b.put(b.roof, new THREE.ConeGeometry(r * 0.3, r * 1.2, 8).translate(Math.cos(a) * r * 0.62, H * 0.995 + r * 0.6, Math.sin(a) * r * 0.62), x, y, base + 10);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.box(b.dark, x + Math.cos(a) * r * 0.64, y + Math.sin(a) * r * 0.64, base + 10 + H * (0.3 + (k % 3) * 0.2), 0.8, 0.8, 2.2, -a); }
      const [dx, dy] = at(0, r * 1.15);
      b.box(b.dark, dx, dy, base, 3, 0.2, 5, rot);
      return;
    }
    case "watchtower": {
      b.box(b.stone, x, y, base, w, d, 17, rot);
      for (let k = -w / 2 + 0.8; k < w / 2; k += 2.2) for (const v of [-1, 1]) { const [mx, my] = at(k, (v * d) / 2 - v * 0.3); b.box(b.stone, mx, my, base + 17, 1, 0.6, 1.2, rot); }
      for (let k = -d / 2 + 0.8; k < d / 2; k += 2.2) for (const u of [-1, 1]) { const [mx, my] = at((u * w) / 2 - u * 0.3, k); b.box(b.stone, mx, my, base + 17, 0.6, 1, 1.2, rot); }
      for (const u of [-1, 1]) b.put(b.wood, new THREE.CylinderGeometry(0.15, 0.15, 6, 5).translate(u * 1.5, 3, 0), x, y, base + 17);
      b.put(b.roof, new THREE.ConeGeometry(w * 0.55, 4, 4).rotateY(Math.PI / 4).translate(0, 2, 0), x, y, base + 22.5, rot);
      const [dx, dy] = at(0, d / 2 + 0.05);
      b.box(b.dark, dx, dy, base, 2, 0.1, 3.4, rot);
      return;
    }
    case "lighthouse": {
      const r = w / 2;
      for (let k = 0; k < 5; k++) b.put(k % 2 ? b.hide : b.stone, new THREE.CylinderGeometry(r * (1 - (k + 1) * 0.06), r * (1 - k * 0.06), 5.5, 12).translate(0, 2.75, 0), x, y, base + k * 5.5);
      b.put(b.stone, new THREE.CylinderGeometry(r * 0.9, r * 0.68, 1, 12).translate(0, 0.5, 0), x, y, base + 27.5);
      b.put(b.fire, new THREE.CylinderGeometry(r * 0.45, r * 0.45, 3, 8).translate(0, 1.5, 0), x, y, base + 28.5);
      b.put(b.roof, new THREE.ConeGeometry(r * 0.7, 3.2, 8).translate(0, 1.6, 0), x, y, base + 31.5);
      return;
    }
    case "ziggurat": {
      // Stepped temple of old mossy stone, a stair up the front, a shrine on top with a fire.
      const tiers = 5, th = Math.max(3, w / 10);
      for (let k = 0; k < tiers; k++) { const s = 1 - k * 0.15; b.box(b.ancient, x, y, base + k * th, w * s, d * s, th, rot); }
      // A stair up the front: a step block before each tier.
      for (let k = 0; k < tiers; k++) for (let j = 0; j < 3; j++) {
        const [sx, sy] = at(0, (d * (1 - k * 0.15)) / 2 + (2 - j) * (th / 3) * 0.9 + 0.2);
        b.box(b.ancient, sx, sy, base + k * th, w * 0.16, (th / 3) * 0.9 + 0.1, ((j + 1) * th) / 3, rot);
      }
      const s = 1 - tiers * 0.15;
      b.box(b.ancient, x, y, base + tiers * th, w * s * 0.6, d * s * 0.6, th * 1.4, rot);
      b.put(b.thatch, new THREE.ConeGeometry(w * s * 0.55, th * 1.6, 4).rotateY(Math.PI / 4).translate(0, th * 0.8, 0), x, y, base + tiers * th + th * 1.4, rot);
      for (const u of [-1, 1]) { const [bx, by] = at(u * w * s * 0.42, d * s * 0.42); fire(bx, by, base + tiers * th, 1.2); }
      return;
    }
    case "altar": {
      b.box(b.black, x, y, base, w, d, 1.2, rot);
      b.box(b.black, x, y, base + 1.2, w * 0.45, d * 0.3, 1.3, rot);
      for (const u of [-1, 1]) { const [px, py] = at(u * w * 0.38, 0); b.put(b.black, new THREE.CylinderGeometry(0.5, 0.9, 6, 4).translate(0, 3, 0), px, py, base + 1.2, rot); fire(px, py, base + 7.2); }
      b.box(b.fel, x, y, base + 2.5, w * 0.3, d * 0.18, 0.15, rot);
      return;
    }
    case "stones": {
      // A standing stone, a block of cut stone, or a boulder.
      const h = 1.6 + R(1) * 2.6;
      b.put(culture === "orc" ? b.black : b.stone, new THREE.BoxGeometry(w * (0.7 + R(2) * 0.4), h, d * (0.6 + R(3) * 0.4)).rotateZ((R(4) - 0.5) * 0.25).translate(0, h / 2, 0), x, y, base + 0.3, rot);
      return;
    }
    case "mine": {
      // Timber frame set into the hillside, a black mouth, a track of planks running out.
      const [mx, my] = at(0, -d * 0.25);
      const mb = ground(mx, my) - 2;
      b.box(b.dark, mx, my, mb, w * 0.55, d * 0.9, 6.5, rot);
      for (const u of [-1, 1]) { const [px, py] = at(u * w * 0.3, d * 0.2); b.put(b.wood, new THREE.CylinderGeometry(0.35, 0.4, 7, 6).translate(0, 3.5, 0), px, py, base); }
      const [lx, ly] = at(0, d * 0.2);
      b.box(b.wood, lx, ly, base + 6.4, w * 0.75, 0.8, 0.8, rot);
      for (let k = 0; k < 7; k++) { const [tx, ty] = at(0, d * 0.4 + k * 1.4); b.box(b.wood, tx, ty, ground(tx, ty) - 0.05, 2.4, 0.4, 0.2, rot); }
      return;
    }
    case "ruin": {
      // Broken walls standing to different heights, no roof.
      const st = culture === "troll" ? b.ancient : culture === "orc" || culture === "dwarf" ? b.black : b.stone;
      const walls: [number, number, number, number][] = [[0, -d / 2, w, 0.7], [0, d / 2, w, 0.7], [-w / 2, 0, 0.7, d], [w / 2, 0, 0.7, d]];
      walls.forEach(([u, v, ww, dd], k) => {
        if (R(k + 5) < 0.2) return;
        const h = 0.8 + R(k + 9) * 4.5, cut = 0.35 + R(k + 13) * 0.65;
        const [px, py] = at(u * (ww > 1 ? 1 : 1) - (ww > 1 ? (1 - cut) * ww / 2 : 0), v - (dd > 1 ? (1 - cut) * dd / 2 : 0));
        b.box(st, px, py, base, ww > 1 ? ww * cut : ww, dd > 1 ? dd * cut : dd, h, rot);
      });
      for (let k = 0; k < 4; k++) { const [rx, ry] = at((R(k + 20) - 0.5) * w * 1.3, (R(k + 24) - 0.5) * d * 1.3); b.box(st, rx, ry, ground(rx, ry) - 0.2, 0.9 + R(k) * 0.8, 0.7 + R(k + 1) * 0.6, 0.6, R(k + 2) * 3); }
      return;
    }
    case "grave": {
      b.box(b.stone, x, y, base + 0.4, 0.9, 0.25, 1.3, rot);
      b.box(b.dark, x, y + 0.01, base + 0.45, 1.0, 2.0, 0.15, rot);
      return;
    }
    case "pier": {
      // A plank deck on posts over the water.
      const deck = 0.7;
      b.box(b.wood, x, y, deck, w, d, 0.35, rot);
      for (let k = -d / 2 + 1; k <= d / 2 - 1; k += 3) for (const u of [-1, 1]) { const [px, py] = at(u * (w / 2 - 0.3), k); b.put(b.wood, new THREE.CylinderGeometry(0.22, 0.22, 4, 5).translate(0, 0, 0), px, py, deck); }
      return;
    }
    case "logs": {
      for (let k = 0; k < 5; k++) {
        const row = k < 3 ? 0 : 1, i = k < 3 ? k - 1 : k - 3.5;
        const [lx, ly] = at(0, i * 0.8);
        b.put(b.wood, new THREE.CylinderGeometry(0.4, 0.4, w, 7).rotateZ(Math.PI / 2).translate(0, 0.4 + row * 0.7, 0), lx, ly, base + 0.4, rot);
      }
      return;
    }
    case "brazier": {
      b.put(b.black, new THREE.CylinderGeometry(0.9, 0.5, 1.6, 6).translate(0, 0.8, 0), x, y, base + 0.4);
      fire(x, y, base + 2, 1.3);
      return;
    }
    case "tent": {
      b.put(b.hide, new THREE.ConeGeometry(w / 2, 5.5, 5).translate(0, 2.75, 0), x, y, base + 0.4, rot);
      b.put(b.wood, new THREE.CylinderGeometry(0.12, 0.12, 2, 5).translate(0, 1, 0), x, y, base + 5.6);
      return;
    }
    case "post": {
      b.put(b.wood, new THREE.CylinderGeometry(0.16, 0.2, 3.6, 6).translate(0, 1.8, 0), x, y, base + 0.4);
      for (const [h, a] of [[3.1, 0.3], [2.6, 1.9]]) b.box(b.wood, x, y, base + h, 2.2, 0.12, 0.42, rot + a);
      return;
    }
    case "statue": {
      const st = culture === "dwarf" ? b.black : b.stone;
      b.box(st, x, y, base, w, d, 2, rot);
      b.put(st, new THREE.CylinderGeometry(w * 0.16, w * 0.24, 6, 8).translate(0, 3, 0), x, y, base + 2);
      b.put(st, new THREE.SphereGeometry(w * 0.13, 8, 6).translate(0, 6.8, 0), x, y, base + 2);
      for (const u of [-1, 1]) { const [ax, ay] = at(u * w * 0.26, 0); b.put(st, new THREE.CylinderGeometry(w * 0.06, w * 0.07, 4, 6).rotateZ(u * 0.3).translate(0, 4, 0), ax, ay, base + 2, rot); }
      return;
    }
    case "hut": {
      hut(b, x, y, base, w, rot, culture);
      return;
    }
  }
}

/** Huts of the other peoples: orcs and ogres (round hide huts with spiked frames), trolls (on stilts, thatched). */
function hut(b: Builder, x: number, y: number, base: number, w: number, rot: number, culture: Culture) {
  const r = w / 2;
  if (culture === "troll") {
    for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.put(b.wood, new THREE.CylinderGeometry(0.25, 0.3, 2.4, 5).translate(a * r * 0.6, 1.2, c * r * 0.6), x, y, base, rot);
    b.box(b.wood, x, y, base + 2.2, w * 0.95, w * 0.95, 0.4, rot);
    b.put(b.thatch, new THREE.CylinderGeometry(r * 0.75, r * 0.8, 2.6, 8).translate(0, 1.3, 0), x, y, base + 2.6);
    b.put(b.thatch, new THREE.ConeGeometry(r * 1.05, r * 1.3, 8).translate(0, r * 0.65, 0), x, y, base + 5.2);
    return;
  }
  const great = w >= 18;
  const wallH = great ? 5 : 2.8;
  b.put(b.wood, new THREE.CylinderGeometry(r * 0.88, r * 0.95, wallH, 9).translate(0, wallH / 2, 0), x, y, base);
  b.put(b.hide, new THREE.ConeGeometry(r * 1.12, r * (great ? 0.9 : 1.05), 9).translate(0, r * (great ? 0.45 : 0.525), 0), x, y, base + wallH);
  // Tusks and poles sticking out of the roof.
  for (let k = 0; k < (great ? 8 : 4); k++) {
    const a = (k / (great ? 8 : 4)) * Math.PI * 2 + rot;
    b.put(b.wood, new THREE.ConeGeometry(0.22, r * 0.8, 5).rotateZ(-0.7).translate(r * 0.45, r * 0.3, 0).rotateY(-a), x, y, base + wallH + r * 0.4);
  }
  b.box(b.dark, x + Math.cos(rot + Math.PI / 2) * r * 0.9, y + Math.sin(rot + Math.PI / 2) * r * 0.9, base, r * 0.5, 0.3, wallH * 0.75, rot);
  if (great) {
    b.put(b.wood, new THREE.CylinderGeometry(0.2, 0.2, 9, 5).translate(0, 4.5, 0), x, y, base + wallH + r * 0.6);
    b.box(b.hide, x, y, base + wallH + r * 0.6 + 6, 0.1, 3, 2.2, rot);
  }
}

/** Walls, landmarks and the huts of the other peoples, as meshes in scene space. */
export function buildFortress(site: BattleSiteDef, kit: VillageKit, ground: Ground, tint: { stone: string; roof: string }): THREE.Mesh[] {
  const b = new Builder(site.size[0], site.size[1]);
  const culture = site.culture ?? "human";
  const huts = culture === "orc" || culture === "troll";
  let any = false;
  for (const f of site.features) {
    if (f.kind === "walls") { walls(b, f, ground, culture); any = true; }
    if (f.kind === "building" && f.style) { landmark(b, f as Landmark, ground, culture); any = true; }
    else if (f.kind === "building" && huts) {
      // Houses of orcs, ogres and trolls are huts: round, as wide as the house was deep.
      const r = Math.min(f.size[0], f.size[1]) * 1.1;
      hut(b, f.at[0], f.at[1], Math.min(ground(f.at[0] - r / 2, f.at[1]), ground(f.at[0] + r / 2, f.at[1])) - 0.4, r, f.rot ?? 0, culture);
      any = true;
    }
  }
  if (!any) return [];
  const out: THREE.Mesh[] = [];
  const make = (list: THREE.BufferGeometry[], mat: THREE.Material, scale: number, name: string, shadow = true) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(worldUV(mergeGeometries(list)!, scale), mat);
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.name = name;
    out.push(mesh);
  };
  const tex = (name: string) => {
    const t = [...kit.materials.values()].find((m) => m.name.includes(name))?.map ?? null;
    if (!t) return null;
    const c = greyscale(t).clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.needsUpdate = true;
    return c;
  };
  const stoneMap = tex("UnevenBrick");
  make(b.stone, new THREE.MeshStandardMaterial({ map: stoneMap, color: tint.stone, emissive: "#2c2a26", roughness: 0.95 }), STONE_SCALE, "fortress-stone");
  make(b.black, new THREE.MeshStandardMaterial({ map: stoneMap, color: "#5b524e", roughness: 0.95 }), STONE_SCALE * 1.6, "fortress-black");
  make(b.ancient, new THREE.MeshStandardMaterial({ map: stoneMap, color: "#a4a682", emissive: "#1a1c12", roughness: 1 }), STONE_SCALE * 1.4, "fortress-ancient");
  make(b.roof, new THREE.MeshStandardMaterial({ color: tint.roof, roughness: 0.8, flatShading: true }), TILE_SCALE, "fortress-roof");
  make(b.dark, new THREE.MeshStandardMaterial({ color: "#1c1814", roughness: 1 }), 1, "fortress-dark");
  make(b.wood, new THREE.MeshStandardMaterial({ map: tex("WoodTrim"), color: "#8a6a4a", roughness: 1 }), 2, "fortress-wood");
  make(b.hide, new THREE.MeshStandardMaterial({ color: culture === "orc" ? "#8a3a26" : "#c8c0b0", roughness: 1, flatShading: true }), 1, "fortress-hide");
  make(b.thatch, new THREE.MeshStandardMaterial({ color: "#b39a58", roughness: 1, flatShading: true }), 1, "fortress-thatch");
  make(b.fel, new THREE.MeshStandardMaterial({ color: "#ffffff", map: felTexture(), emissive: "#ffffff", emissiveMap: felTexture(), emissiveIntensity: 1.5, roughness: 0.5 }), 30, "fortress-fel", false);
  make(b.fire, new THREE.MeshStandardMaterial({ color: "#3a1000", emissive: "#ff7a1a", emissiveIntensity: 2, roughness: 1 }), 1, "fortress-fire", false);
  return out;
}

let felTex: THREE.CanvasTexture | null = null;
/** Swirling fel fire: bright green whorls over a dark violet void (tiles seamlessly). */
function felTexture() {
  if (felTex) return felTex;
  const N = 256, canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const voidC = new THREE.Color("#1a0626"), mid = new THREE.Color("#1f8a10"), hot = new THREE.Color("#c8ff6a"), c = new THREE.Color();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = (x / N) * Math.PI * 2, b = (y / N) * Math.PI * 2;
    // A few layers of periodic waves bent through each other: swirls that wrap at the edges.
    const w1 = Math.sin(a * 2 + Math.sin(b * 3 + Math.cos(a)) * 1.8);
    const w2 = Math.sin(b * 2 + Math.sin(a * 3 - Math.cos(b * 2)) * 1.6);
    const w3 = Math.sin(a * 5 + b * 4 + w1 * 2);
    const n = (w1 + w2) * 0.35 + w3 * 0.3;
    const glow = Math.max(0, 1 - Math.abs(n) * 2.2);
    c.copy(voidC).lerp(mid, Math.min(1, glow * 1.4)).lerp(hot, Math.max(0, glow - 0.6) * 2.2);
    const i = (y * N + x) * 4;
    img.data[i] = c.r * 255; img.data[i + 1] = c.g * 255; img.data[i + 2] = c.b * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  felTex = new THREE.CanvasTexture(canvas);
  felTex.colorSpace = THREE.SRGBColorSpace;
  felTex.wrapS = felTex.wrapT = THREE.RepeatWrapping;
  return felTex;
}
