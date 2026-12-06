import * as THREE from "three";
import { ICON_PATHS, LINE_ONLY, STROKED } from "../ui/Icon";
import type { Vec2 } from "../../core/data/types";

/** Map data (x, y) lies on the ground plane as world (X = x, Z = y), Y is height. */

export function polygonGeometry(rings: Vec2[][], height: number, holes: (Vec2[][] | undefined)[] = []): THREE.BufferGeometry {
  const pos: number[] = [];
  rings.forEach((ring, k) => {
    if (ring.length < 3) return;
    const hs = (holes[k] ?? []).filter((h) => h.length >= 3);
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, hs.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y))));
    const all = [...ring, ...hs.flat()];
    for (const t of tris) for (const i of t) pos.push(all[i][0], height, all[i][1]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

/**
 * Flat triangle-strip ribbon along a polyline (WebGL ignores line width, so
 * thick borders and roads are geometry). `offset` shifts the ribbon sideways
 * (positive = left of travel direction), used to draw a faction's border inside its region.
 */
export function ribbon(points: Vec2[], width: number, height: number, out: number[], offset = 0) {
  if (points.length < 2) return;
  const n = points.length;
  const normals: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(n - 1, i + 1)];
    let dx = q[0] - p[0], dy = q[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    normals.push([-dy, dx]);
  }
  const h = width / 2;
  for (let i = 1; i < n; i++) {
    const a = points[i - 1], b = points[i], na = normals[i - 1], nb = normals[i];
    const a1: Vec2 = [a[0] + na[0] * (offset + h), a[1] + na[1] * (offset + h)];
    const a2: Vec2 = [a[0] + na[0] * (offset - h), a[1] + na[1] * (offset - h)];
    const b1: Vec2 = [b[0] + nb[0] * (offset + h), b[1] + nb[1] * (offset + h)];
    const b2: Vec2 = [b[0] + nb[0] * (offset - h), b[1] + nb[1] * (offset - h)];
    out.push(a1[0], height, a1[1], a2[0], height, a2[1], b1[0], height, b1[1]);
    out.push(a2[0], height, a2[1], b2[0], height, b2[1], b1[0], height, b1[1]);
  }
}

/** Splits a polyline into dashes (for local roads and paths). */
export function dashes(points: Vec2[], dash: number, gap: number): Vec2[][] {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [points[0]];
  let drawing = true, left = dash;
  for (let i = 1; i < points.length; i++) {
    let [x, y] = points[i - 1];
    const [tx, ty] = points[i];
    let seg = Math.hypot(tx - x, ty - y);
    while (seg > 0) {
      const step = Math.min(seg, left);
      const f = step / seg;
      x += (tx - x) * f;
      y += (ty - y) * f;
      seg -= step;
      left -= step;
      if (drawing) cur.push([x, y]);
      if (left <= 1e-9) {
        if (drawing && cur.length > 1) out.push(cur);
        drawing = !drawing;
        left = drawing ? dash : gap;
        cur = [[x, y]];
      }
    }
  }
  if (drawing && cur.length > 1) out.push(cur);
  return out;
}

export function geometryFrom(pos: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

const textCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

/** Text rendered to a canvas texture, for labels lying flat on the map. */
export function textTexture(text: string, opts: { color?: string; stroke?: string; italic?: boolean; size?: number } = {}) {
  const key = JSON.stringify([text, opts]);
  const hit = textCache.get(key);
  if (hit) return hit;
  const size = opts.size ?? 64;
  const font = `${opts.italic ? "italic " : ""}600 ${size}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + size * 0.6;
  const h = Math.ceil(size * 1.4);
  c.width = w;
  c.height = h;
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = opts.stroke ?? "rgba(245,232,200,0.85)";
  ctx.strokeText(text, w / 2, h / 2);
  ctx.fillStyle = opts.color ?? "#2a1c0e";
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const r = { tex, aspect: w / h };
  textCache.set(key, r);
  return r;
}

/** Procedural parchment for the ground plane (original, generated at runtime). */
export function parchmentTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#cdb98f";
  ctx.fillRect(0, 0, s, s);
  const img = ctx.getImageData(0, 0, s, s);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 22;
    img.data[i] += n;
    img.data[i + 1] += n * 0.9;
    img.data[i + 2] += n * 0.7;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 60; i++) {
    const g = ctx.createRadialGradient(rnd() * s, rnd() * s, 0, rnd() * s, rnd() * s, 40 + rnd() * 120);
    g.addColorStop(0, "rgba(120,90,50,0.10)");
    g.addColorStop(1, "rgba(120,90,50,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hand-drawn mountain glyphs (original, painted at runtime on a canvas): four
 * variants side by side, each a peak with a lit face, a shaded face, an ink
 * outline and a few hatching strokes, in the style of a painted paper map.
 */
export const MOUNTAIN_GLYPHS = 4;
let mountainTex: THREE.CanvasTexture | null = null;
export function mountainTexture(): THREE.CanvasTexture {
  if (mountainTex) return mountainTex;
  const cell = 128;
  const c = document.createElement("canvas");
  c.width = cell * MOUNTAIN_GLYPHS;
  c.height = cell;
  const ctx = c.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const peak = (ox: number, cx: number, top: number, half: number, base: number) => {
    const L: [number, number] = [ox + cx - half, base], R: [number, number] = [ox + cx + half, base];
    const P: [number, number] = [ox + cx + (rnd() - 0.5) * half * 0.3, top];
    const foot: [number, number] = [ox + cx + half * (0.15 + rnd() * 0.2), base];
    const mid: [number, number] = [(P[0] + foot[0]) / 2 + (rnd() - 0.5) * 6, (P[1] + base) / 2];
    // Lit face (left) and shaded face (right), split by a crooked ridge.
    ctx.fillStyle = "#e0c58e";
    ctx.beginPath();
    ctx.moveTo(...L);
    ctx.lineTo(L[0] + (P[0] - L[0]) * 0.5, L[1] + (P[1] - L[1]) * 0.5 - 3);
    ctx.lineTo(...P);
    ctx.lineTo(...mid);
    ctx.lineTo(...foot);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#b08a5a";
    ctx.beginPath();
    ctx.moveTo(...P);
    ctx.lineTo(R[0] - (R[0] - P[0]) * 0.45, R[1] - (R[1] - P[1]) * 0.45 + 2);
    ctx.lineTo(...R);
    ctx.lineTo(...foot);
    ctx.lineTo(...mid);
    ctx.closePath();
    ctx.fill();
    // Hatching on the shaded face.
    ctx.strokeStyle = "rgba(90,60,30,0.42)";
    ctx.lineWidth = 1.6;
    for (let i = 1; i <= 3; i++) {
      const t = 0.25 + i * 0.17;
      const sx = P[0] + (R[0] - P[0]) * t, sy = P[1] + (R[1] - P[1]) * t;
      ctx.beginPath();
      ctx.moveTo(sx - 2, sy + 3);
      ctx.lineTo(sx - 9 - rnd() * 5, sy + 12 + rnd() * 6);
      ctx.stroke();
    }
    // Ridge and ink outline.
    ctx.strokeStyle = "rgba(100,70,38,0.7)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(...P);
    ctx.lineTo(...mid);
    ctx.lineTo(foot[0], foot[1] - 4);
    ctx.stroke();
    ctx.strokeStyle = "rgba(78,52,28,0.8)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(L[0] - 4, L[1]);
    ctx.lineTo(...L);
    ctx.lineTo(L[0] + (P[0] - L[0]) * 0.5, L[1] + (P[1] - L[1]) * 0.5 - 3);
    ctx.lineTo(...P);
    ctx.lineTo(R[0] - (R[0] - P[0]) * 0.45, R[1] - (R[1] - P[1]) * 0.45 + 2);
    ctx.lineTo(...R);
    ctx.lineTo(R[0] + 4, R[1]);
    ctx.stroke();
  };
  for (let g = 0; g < MOUNTAIN_GLYPHS; g++) {
    const ox = g * cell;
    // Soft shadow at the foot.
    ctx.fillStyle = "rgba(60,38,14,0.1)";
    ctx.beginPath();
    ctx.ellipse(ox + 66, 112, 54, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Low, wide ridges: one or two smaller peaks behind the main one.
    if (g !== 0) peak(ox, g === 1 ? 38 : 88, 58 + g * 3, 30, 104);
    if (g === 3) peak(ox, 30, 66, 24, 106);
    peak(ox, g === 1 ? 76 : g === 3 ? 60 : 64, 36 + g * 5, 54 - g * 2, 112);
  }
  mountainTex = new THREE.CanvasTexture(c);
  mountainTex.colorSpace = THREE.SRGBColorSpace;
  mountainTex.anisotropy = 4;
  return mountainTex;
}

/**
 * A capital drawn like the mountains: a walled city painted at runtime (original art):
 * ring of walls with towers, houses with blue roofs and a keep with a tall spire,
 * ink outlines and flat shading, seen from slightly above.
 */
let cityTex: THREE.CanvasTexture | null = null;
export const CITY_ASPECT = 1.25;
export function cityTexture(): THREE.CanvasTexture {
  if (cityTex) return cityTex;
  const W = 640, H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ink = "#2e2014", stone = "#e3d6b6", stoneShade = "#a99878", roof = "#3f62a6", roofShade = "#2a4479";
  const cx = W / 2, cy = H * 0.58, rx = W * 0.42, ry = H * 0.3;
  const poly = (pts: [number, number][], fill: string, line = 3) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = line;
    ctx.stroke();
  };
  // Shadow and the ground inside the walls.
  ctx.fillStyle = "rgba(50,32,12,0.28)";
  ctx.beginPath();
  ctx.ellipse(cx + 8, cy + 14, rx + 10, ry + 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#cdbf98";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  const tower = (x: number, y: number, s: number) => {
    const w = 18 * s, h = 42 * s;
    poly([[x - w, y], [x - w, y - h], [x + w, y - h], [x + w, y]], stone);
    poly([[x + w * 0.2, y], [x + w * 0.2, y - h], [x + w, y - h], [x + w, y]], stoneShade, 2);
    poly([[x - w - 4 * s, y - h], [x, y - h - 34 * s], [x + w + 4 * s, y - h]], roof);
    poly([[x, y - h - 34 * s], [x + w + 4 * s, y - h], [x + w * 0.3, y - h]], roofShade, 2);
  };
  const house = (x: number, y: number, s: number) => {
    const w = 22 * s, h = 18 * s;
    poly([[x - w, y], [x - w, y - h], [x + w, y - h], [x + w, y]], stone, 2.5);
    poly([[x - w - 3, y - h], [x - w * 0.4, y - h - 20 * s], [x + w * 0.6, y - h - 20 * s], [x + w + 3, y - h]], roof, 2.5);
    ctx.fillStyle = ink;
    ctx.fillRect(x - 4 * s, y - 10 * s, 7 * s, 10 * s);
  };
  // Back wall (upper half of the ellipse), then the town, then the front wall.
  const wallAt = (a: number): [number, number] => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  const wallH = 26;
  const back: [number, number][] = [];
  for (let a = Math.PI; a <= Math.PI * 2 + 1e-6; a += Math.PI / 24) back.push(wallAt(a));
  poly([...back, ...[...back].reverse().map(([x, y]) => [x, y - wallH] as [number, number])], stoneShade, 3);
  const towers = 10;
  const towerAngles = Array.from({ length: towers }, (_, i) => (i / towers) * Math.PI * 2 + 0.15);
  for (const a of towerAngles.filter((a) => Math.sin(a) < 0)) tower(...wallAt(a), 0.75);
  // Houses in rows, back to front.
  const homes: [number, number, number][] = [];
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.78;
    homes.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r + 10, 0.8 + rnd() * 0.5]);
  }
  homes.sort((p, q) => p[1] - q[1]);
  const keepY = cy - 6;
  for (const h of homes.filter((h) => h[1] < keepY)) house(...h);
  // The keep with a tall spire.
  const kx = cx, kw = 46;
  poly([[kx - kw, keepY + 30], [kx - kw, keepY - 90], [kx + kw, keepY - 90], [kx + kw, keepY + 30]], stone, 3.5);
  poly([[kx + 10, keepY + 30], [kx + 10, keepY - 90], [kx + kw, keepY - 90], [kx + kw, keepY + 30]], stoneShade, 2.5);
  poly([[kx - kw - 8, keepY - 90], [kx, keepY - 210], [kx + kw + 8, keepY - 90]], roof, 3.5);
  poly([[kx, keepY - 210], [kx + kw + 8, keepY - 90], [kx + 12, keepY - 90]], roofShade, 2.5);
  for (const dx of [-26, 0, 26]) {
    ctx.fillStyle = ink;
    ctx.fillRect(kx + dx - 5, keepY - 60, 10, 18);
  }
  for (const h of homes.filter((h) => h[1] >= keepY)) house(...h);
  // Front wall with a gate.
  const front: [number, number][] = [];
  for (let a = 0; a <= Math.PI + 1e-6; a += Math.PI / 24) front.push(wallAt(a));
  poly([...front, ...[...front].reverse().map(([x, y]) => [x, y - wallH] as [number, number])], stone, 3);
  ctx.strokeStyle = "rgba(46,32,20,0.55)";
  ctx.lineWidth = 2;
  for (let a = 0.1; a < Math.PI; a += 0.12) {
    const [x, y] = wallAt(a);
    ctx.beginPath();
    ctx.moveTo(x, y - wallH);
    ctx.lineTo(x, y - wallH + 7);
    ctx.stroke();
  }
  const [gx, gy] = wallAt(Math.PI / 2);
  poly([[gx - 18, gy], [gx - 18, gy - 20], [gx, gy - 30], [gx + 18, gy - 20], [gx + 18, gy]], "#3a2614", 3);
  for (const a of towerAngles.filter((a) => Math.sin(a) >= 0)) tower(...wallAt(a), 0.9);
  cityTex = new THREE.CanvasTexture(c);
  cityTex.colorSpace = THREE.SRGBColorSpace;
  cityTex.anisotropy = 4;
  return cityTex;
}

/**
 * Light pencil sketches (original art, painted at runtime): one cell per kind.
 * Thin brown ink and a barely-there wash, so they read on every region colour
 * without competing with roads, rivers and towns.
 */
export const SKETCH_KINDS = ["field", "vineyard", "tower", "fort", "camp", "temple", "hut", "grove"] as const;
let sketchTex: THREE.CanvasTexture | null = null;
export function sketchTexture(): THREE.CanvasTexture {
  if (sketchTex) return sketchTex;
  const cell = 128;
  const c = document.createElement("canvas");
  c.width = cell * SKETCH_KINDS.length;
  c.height = cell;
  const ctx = c.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const ink = "rgba(38,26,14,0.78)", thin = "rgba(38,26,14,0.46)", wash = "rgba(255,246,222,0.26)";
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  type P = [number, number];
  const path = (pts: P[], close: boolean, fill?: string, stroke = ink, w = 2) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const tree = (x: number, y: number, r: number) => {
    path([[x, y], [x, y - r * 0.9]], false, undefined, ink, 1.6);
    ctx.beginPath();
    ctx.arc(x, y - r * 1.5, r, 0, Math.PI * 2);
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    path([[x - r * 0.5, y - r * 1.5], [x, y - r * 1.2], [x + r * 0.5, y - r * 1.6]], false, undefined, thin, 1.2);
  };
  const crenels = (x0: number, x1: number, y: number, n: number) => {
    const w = (x1 - x0) / (n * 2 - 1);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w * 2;
      path([[x, y], [x, y - 7], [x + w, y - 7], [x + w, y]], false, wash, ink, 1.8);
    }
  };
  const bricks = (x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0 + 8, k = 0; y < y1; y += 8, k++) {
      path([[x0 + 2, y], [x1 - 2, y]], false, undefined, thin, 1.2);
      for (let x = x0 + 6 + (k % 2) * 6; x < x1 - 3; x += 12) path([[x, y], [x, y + 8]], false, undefined, thin, 1.2);
    }
  };
  SKETCH_KINDS.forEach((kind, g) => {
    const ox = g * cell;
    ctx.save();
    ctx.translate(ox, 0);
    if (kind === "field" || kind === "vineyard") {
      const q: P[] = [[14, 44], [104, 28], [118, 92], [24, 108]];
      path(q, true, wash, ink, 2.2);
      const rows = kind === "field" ? 9 : 7;
      for (let i = 1; i < rows; i++) {
        const t = i / rows;
        const a = lerp(q[0], q[3], t), b = lerp(q[1], q[2], t);
        path([a, b], false, undefined, thin, 1.4);
        if (kind === "vineyard") for (let s = 0.08; s < 1; s += 0.1) {
          const p = lerp(a, b, s);
          ctx.beginPath();
          ctx.arc(p[0], p[1], 2.1, 0, Math.PI * 2);
          ctx.fillStyle = ink;
          ctx.fill();
        }
      }
      if (kind === "vineyard") {
        path([[10, 40], [10, 52]], false, undefined, ink, 2);
        path([[120, 88], [120, 100]], false, undefined, ink, 2);
      }
    } else if (kind === "tower") {
      path([[44, 112], [44, 52], [84, 52], [84, 112]], true, wash, ink, 2.4);
      path([[70, 112], [70, 52]], false, undefined, thin, 1.6);
      bricks(44, 84, 56, 112);
      crenels(42, 86, 52, 4);
      path([[58, 78], [58, 90], [66, 90], [66, 78]], false, "rgba(38,26,14,0.45)", ink, 1.6);
      path([[40, 112], [90, 112]], false, undefined, ink, 2.2);
    } else if (kind === "fort") {
      path([[8, 112], [8, 56], [44, 56], [44, 112]], true, wash, ink, 2.2);
      path([[84, 112], [84, 56], [120, 56], [120, 112]], true, wash, ink, 2.2);
      path([[44, 112], [44, 78], [84, 78], [84, 112]], true, wash, ink, 2);
      path([[56, 112], [56, 94], [64, 88], [72, 94], [72, 112]], false, "rgba(38,26,14,0.45)", ink, 1.6);
      crenels(6, 46, 56, 3);
      crenels(82, 122, 56, 3);
      crenels(44, 84, 78, 3);
      bricks(8, 44, 60, 112);
      bricks(84, 120, 60, 112);
      path([[4, 112], [124, 112]], false, undefined, ink, 2.2);
    } else if (kind === "camp") {
      // Two small huts, a log pile and a stump.
      const hut = (x: number, y: number, s: number) => {
        path([[x - 16 * s, y], [x - 16 * s, y - 16 * s], [x + 16 * s, y - 16 * s], [x + 16 * s, y]], true, wash, ink, 2);
        path([[x - 21 * s, y - 16 * s], [x, y - 36 * s], [x + 21 * s, y - 16 * s]], true, wash, ink, 2);
        path([[x - 4 * s, y], [x - 4 * s, y - 9 * s], [x + 4 * s, y - 9 * s], [x + 4 * s, y]], false, "rgba(38,26,14,0.4)", ink, 1.4);
      };
      hut(40, 78, 1);
      hut(92, 70, 0.8);
      for (let i = 0; i < 3; i++) for (let j = 0; j <= i; j++) {
        const x = 32 + j * 14 - i * 7, y = 114 - i * 9;
        path([[x - 6, y], [x + 6, y]], false, undefined, ink, 2);
        ctx.beginPath();
        ctx.ellipse(x + 6, y, 2.4, 3.6, 0, 0, Math.PI * 2);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      path([[88, 112], [88, 102], [100, 102], [100, 112]], true, wash, ink, 1.8);
      path([[90, 102], [98, 102]], false, undefined, thin, 1.2);
    } else if (kind === "temple") {
      path([[28, 112], [28, 70], [86, 70], [86, 112]], true, wash, ink, 2.2);
      path([[22, 70], [57, 40], [92, 70]], true, wash, ink, 2.2);
      path([[86, 112], [86, 84], [112, 84], [112, 112]], true, wash, ink, 2);
      path([[82, 84], [99, 70], [116, 84]], true, wash, ink, 2);
      path([[57, 40], [57, 14]], false, undefined, ink, 2);
      path([[50, 22], [64, 22]], false, undefined, ink, 2);
      path([[50, 112], [50, 92], [57, 85], [64, 92], [64, 112]], false, "rgba(38,26,14,0.45)", ink, 1.6);
      path([[34, 78], [34, 88]], false, undefined, ink, 2.2);
      path([[78, 78], [78, 88]], false, undefined, ink, 2.2);
      path([[22, 112], [118, 112]], false, undefined, ink, 2.2);
    } else if (kind === "hut") {
      path([[34, 112], [34, 74], [94, 74], [94, 112]], true, wash, ink, 2.2);
      path([[26, 74], [64, 40], [102, 74]], true, wash, ink, 2.2);
      path([[82, 52], [82, 36], [92, 36], [92, 62]], false, wash, ink, 2);
      path([[56, 112], [56, 92], [72, 92], [72, 112]], false, "rgba(38,26,14,0.4)", ink, 1.6);
      path([[40, 84], [40, 94], [50, 94], [50, 84]], true, undefined, ink, 1.4);
      path([[22, 112], [106, 112]], false, undefined, ink, 2);
    } else {
      for (const [x, y, r] of [[34, 98, 13], [70, 84, 15], [100, 100, 12], [54, 114, 11], [88, 118, 10]] as const) tree(x, y, r);
    }
    ctx.restore();
  });
  void rnd;
  sketchTex = new THREE.CanvasTexture(c);
  sketchTex.colorSpace = THREE.SRGBColorSpace;
  sketchTex.anisotropy = 4;
  return sketchTex;
}

const unitIcons = new Map<string, THREE.CanvasTexture>();
/** Round medallion in the faction colour with a drawn glyph: spyglass (scouts) or hammer and trowel (builders). */
export function unitIconTexture(kind: "scout" | "builder" | "army" | "raiders", color: string): THREE.CanvasTexture {
  const key = `${kind}:${color}`;
  const hit = unitIcons.get(key);
  if (hit) return hit;
  const S = 256, c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const ink = "#2e2014", cream = "#f2e4bd", gold = "#d8b04a";
  // Shadow, gold rim, faction ring, parchment centre.
  ctx.fillStyle = "rgba(30,18,6,0.35)";
  ctx.beginPath(); ctx.arc(S / 2 + 6, S / 2 + 9, 112, 0, 7); ctx.fill();
  ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(S / 2, S / 2, 114, 0, 7); ctx.fill();
  ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(S / 2, S / 2, 106, 0, 7); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(S / 2, S / 2, 94, 0, 7); ctx.fill();
  ctx.fillStyle = cream; ctx.beginPath(); ctx.arc(S / 2, S / 2, 74, 0, 7); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(S / 2, S / 2, 74, 0, 7); ctx.stroke();
  const line = (pts: [number, number][], w: number, col = ink) => {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const poly = (pts: [number, number][], fill: string) => {
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.stroke();
  };
  ctx.save();
  ctx.translate(S / 2, S / 2);
  if (kind === "scout") {
    // A spyglass pointing up and to the right: three brass tubes and lens rings.
    ctx.rotate(-Math.PI / 4);
    poly([[-52, -10], [-8, -15], [-8, 15], [-52, 10]], "#8a5a2b");
    poly([[-8, -19], [28, -23], [28, 23], [-8, 19]], "#c9973c");
    poly([[28, -27], [54, -30], [54, 30], [28, 27]], "#8a5a2b");
    line([[54, -30], [54, 30]], 8, ink);
    line([[-8, -17], [-8, 17]], 5); line([[28, -25], [28, 25]], 5);
    ctx.fillStyle = "#9fd0e8"; ctx.beginPath(); ctx.ellipse(55, 0, 6, 24, 0, 0, 7); ctx.fill();
  } else if (kind === "raiders") {
    // A bandit band: two crossed daggers over a red bandana.
    poly([[-50, -12], [50, -12], [40, 14], [-40, 14]], "#9b1c1c");
    for (const dir of [1, -1]) {
      ctx.save();
      ctx.rotate(dir * Math.PI / 4);
      poly([[-6, -56], [6, -56], [5, 14], [-5, 14]], "#cfd3d8");
      line([[-20, 14], [20, 14]], 10, ink);
      line([[0, 16], [0, 44]], 11, ink); line([[0, 16], [0, 44]], 5, "#6b3f1f");
      ctx.restore();
    }
  } else if (kind === "army") {
    poly([[-44, -47], [44, -47], [39, 18], [0, 54], [-39, 18]], color);
    line([[0, -30], [0, 30]], 10, cream);
    line([[-22, -9], [22, -9]], 8, cream);
  } else {
    // A hammer crossed with a trowel.
    ctx.rotate(Math.PI / 4);
    line([[0, -50], [0, 52]], 13, ink); line([[0, -50], [0, 52]], 7, "#8a5a2b");
    poly([[-30, -58], [30, -58], [30, -34], [-30, -34]], "#9aa0a8");
    ctx.rotate(-Math.PI / 2);
    line([[0, 0], [0, 50]], 12, ink); line([[0, 0], [0, 50]], 6, "#8a5a2b");
    poly([[0, -52], [16, -26], [0, -2], [-16, -26]], "#c4c8cc");
  }
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  unitIcons.set(key, t);
  return t;
}

const yieldTex = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
/** Resource yields and discovered points beneath a settlement label. */
export function yieldsTexture(items: { icon: string; color: string; value?: number; built?: boolean }[]): { tex: THREE.CanvasTexture; aspect: number } {
  const key = items.map((i) => `${i.icon}${i.color}${i.value}${i.built ? 1 : 0}`).join("|");
  const hit = yieldTex.get(key);
  if (hit) return hit;
  const H = 72, ico = 60, gap = 16, textW = 44;
  const W = items.reduce((width, item) => width + ico + gap + (item.value == null ? 0 : textW), 0);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  let x0 = 4;
  for (const it of items) {
    const d = ICON_PATHS[it.icon] ?? ICON_PATHS.coin;
    const path = new Path2D(d);
    const stroked = STROKED.has(it.icon), lineOnly = LINE_ONLY.has(it.icon);
    ctx.save();
    ctx.globalAlpha = it.built === false ? 0.5 : 1; // a deposit with no building yet is shown faded
    ctx.translate(x0, (H - ico) / 2);
    ctx.scale(ico / 24, ico / 24);
    // Dark outline underneath, then the colour.
    ctx.strokeStyle = "rgba(20,12,4,.95)"; ctx.lineWidth = stroked ? 4.4 : 3; ctx.stroke(path);
    if (!lineOnly) { ctx.fillStyle = it.color; ctx.fill(path, "evenodd"); }
    if (stroked) { ctx.strokeStyle = it.color; ctx.lineWidth = 1.8; ctx.stroke(path); }
    ctx.restore();
    if (it.value != null) {
      ctx.globalAlpha = it.built === false ? 0.6 : 1;
      ctx.font = "bold 46px Marcellus, serif"; ctx.textAlign = "left"; ctx.fillStyle = "#fff6dc"; ctx.strokeStyle = "rgba(20,12,4,.9)"; ctx.lineWidth = 6;
      ctx.strokeText(String(it.value), x0 + ico + 6, H / 2 + 2); ctx.fillText(String(it.value), x0 + ico + 6, H / 2 + 2);
      x0 += textW;
    }
    x0 += ico + gap;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const r = { tex: t, aspect: W / H };
  yieldTex.set(key, r);
  return r;
}
