import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GATE_HALF_WIDTH, type BattleSiteDef, type SiteFeature } from "../../core/battle/field";
import type { Vec2 } from "../../core/data/types";
import { greyscale, type VillageKit } from "./village";

/**
 * Stone of the great towns, built in code: town walls with merlons, round towers with slate
 * cones, gatehouses, the keep, the cathedral and the town hall. Faced with the village kit's
 * stone and roof tile textures (UVs in metres), merged into one mesh per material.
 */

type Ground = (x: number, y: number) => number;
type Walls = Extract<SiteFeature, { kind: "walls" }>;
type Landmark = Extract<SiteFeature, { kind: "building" }> & { style: "keep" | "church" | "hall" };

const STONE_SCALE = 2.4; // metres per repeat of the stone texture
const TILE_SCALE = 3;

class Builder {
  stone: THREE.BufferGeometry[] = [];
  roof: THREE.BufferGeometry[] = [];
  dark: THREE.BufferGeometry[] = [];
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

function walls(b: Builder, f: Walls, ground: Ground) {
  const ring = [...f.poly, f.poly[0]];
  const H = 8.5, T = f.width;
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i - 1], q = ring[i];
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
    b.tower(p[0], p[1], ground(p[0], p[1]) - 1, T * 0.9 + 1.6, H + 4.5);
    const n = Math.floor(len / 55);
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

function landmark(b: Builder, f: Landmark, ground: Ground) {
  const [w, d] = f.size, [x, y] = f.at, rot = f.rot ?? 0;
  const base = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, c]) => ground(x + a * w / 2, y + c * d / 2))) - 0.5;
  // Local frame: u along the building's width (x), v along its depth (y, front at +v).
  const at = (u: number, v: number): Vec2 => [x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot)];
  if (f.style === "keep") {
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
  if (f.style === "church") {
    // Nave with buttresses and a steep roof; the bell tower and its spire over the front door.
    b.box(b.stone, x, y, base, w, d, 14, rot);
    b.put(b.roof, gable(w, d, 9), x, y, base + 14, rot);
    for (let k = -w / 2 + 4; k <= w / 2 - 4; k += 6) for (const v of [-1, 1]) { const [bx, by] = at(k, v * (d / 2 + 0.9)); b.box(b.stone, bx, by, base, 1.4, 1.8, 11, rot); }
    for (let k = -w / 2 + 7; k <= w / 2 - 7; k += 6) for (const v of [-1, 1]) { const [wx, wy] = at(k, v * (d / 2 + 0.05)); b.box(b.dark, wx, wy, base + 4, 1.6, 0.1, 6.5, rot); }
    const [tx, ty] = at(0, d / 2 + 4);
    b.box(b.stone, tx, ty, base, 10, 10, 30, rot);
    b.put(b.roof, new THREE.ConeGeometry(7.6, 18, 4).rotateY(Math.PI / 4).translate(0, 9, 0), tx, ty, base + 30, rot);
    for (const u of [-1, 1]) { const [px, py] = at(u * 5, d / 2 + 9); b.tower(px, py, base, 1.6, 22); }
    const [dx, dy] = at(0, d / 2 + 9.05);
    b.box(b.dark, dx, dy, base, 3.6, 0.1, 6.5, rot);
    const [rx, ry] = at(0, d / 2 + 9.06);
    b.put(b.dark, new THREE.CylinderGeometry(2.4, 2.4, 0.1, 18).rotateX(Math.PI / 2), rx, ry, base + 19, rot);
    return;
  }
  // Town hall: a stone hall with a slate roof and a small clock tower.
  b.box(b.stone, x, y, base, w, d, 10, rot);
  b.put(b.roof, gable(w, d, 6), x, y, base + 10, rot);
  b.box(b.stone, x, y, base + 10, 5, 5, 10, rot);
  b.put(b.roof, new THREE.ConeGeometry(4.2, 6, 4).rotateY(Math.PI / 4).translate(0, 3, 0), x, y, base + 20, rot);
  const [dx, dy] = at(0, d / 2 + 0.05);
  b.box(b.dark, dx, dy, base, 3, 0.1, 4.5, rot);
}

/** Walls and landmarks of a site, as meshes in scene space. */
export function buildFortress(site: BattleSiteDef, kit: VillageKit, ground: Ground, tint: { stone: string; roof: string }): THREE.Mesh[] {
  const b = new Builder(site.size[0], site.size[1]);
  let any = false;
  for (const f of site.features) {
    if (f.kind === "walls") { walls(b, f, ground); any = true; }
    if (f.kind === "building" && f.style) { landmark(b, f as Landmark, ground); any = true; }
  }
  if (!any) return [];
  const out: THREE.Mesh[] = [];
  const make = (list: THREE.BufferGeometry[], mat: THREE.Material, scale: number, name: string) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(worldUV(mergeGeometries(list)!, scale), mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = name;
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
  make(b.stone, new THREE.MeshStandardMaterial({ map: tex("UnevenBrick"), color: tint.stone, emissive: "#2c2a26", roughness: 0.95 }), STONE_SCALE, "fortress-stone");
  make(b.roof, new THREE.MeshStandardMaterial({ color: tint.roof, roughness: 0.8, flatShading: true }), TILE_SCALE, "fortress-roof");
  make(b.dark, new THREE.MeshStandardMaterial({ color: "#1c1814", roughness: 1 }), 1, "fortress-dark");
  return out;
}
