import * as THREE from "three";
import type { Vec2 } from "../../core/data/types";

/** Map data (x, y) lies on the ground plane as world (X = x, Z = y), Y is height. */

export function polygonGeometry(rings: Vec2[][], height: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const ring of rings) {
    if (ring.length < 3) continue;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const t of tris) for (const i of t) pos.push(ring[i][0], height, ring[i][1]);
  }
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
