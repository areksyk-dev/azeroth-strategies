import * as THREE from "three";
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
    ctx.fillStyle = "#d4b072";
    ctx.beginPath();
    ctx.moveTo(...L);
    ctx.lineTo(L[0] + (P[0] - L[0]) * 0.5, L[1] + (P[1] - L[1]) * 0.5 - 3);
    ctx.lineTo(...P);
    ctx.lineTo(...mid);
    ctx.lineTo(...foot);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#8c6030";
    ctx.beginPath();
    ctx.moveTo(...P);
    ctx.lineTo(R[0] - (R[0] - P[0]) * 0.45, R[1] - (R[1] - P[1]) * 0.45 + 2);
    ctx.lineTo(...R);
    ctx.lineTo(...foot);
    ctx.lineTo(...mid);
    ctx.closePath();
    ctx.fill();
    // Hatching on the shaded face.
    ctx.strokeStyle = "rgba(70,44,18,0.75)";
    ctx.lineWidth = 2.2;
    for (let i = 1; i <= 3; i++) {
      const t = 0.25 + i * 0.17;
      const sx = P[0] + (R[0] - P[0]) * t, sy = P[1] + (R[1] - P[1]) * t;
      ctx.beginPath();
      ctx.moveTo(sx - 2, sy + 3);
      ctx.lineTo(sx - 9 - rnd() * 5, sy + 12 + rnd() * 6);
      ctx.stroke();
    }
    // Ridge and ink outline.
    ctx.strokeStyle = "#5b3b19";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(...P);
    ctx.lineTo(...mid);
    ctx.lineTo(foot[0], foot[1] - 4);
    ctx.stroke();
    ctx.strokeStyle = "#3a2510";
    ctx.lineWidth = 4;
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
    ctx.fillStyle = "rgba(60,38,14,0.22)";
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
