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
export function parchmentTexture(base = "#cdb98f", stain = "120,90,50"): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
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
  for (let i = 0; i < 76; i++) {
    const x = rnd() * s, y = rnd() * s, radius = 30 + rnd() * 80;
    const copiesX = x < radius ? [x, x + s] : x + radius > s ? [x, x - s] : [x];
    const copiesY = y < radius ? [y, y + s] : y + radius > s ? [y, y - s] : [y];
    for (const px of copiesX) for (const py of copiesY) {
      const g = ctx.createRadialGradient(px, py, 0, px, py, radius);
      g.addColorStop(0, `rgba(${stain},0.12)`);
      g.addColorStop(1, `rgba(${stain},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let seaTexture: THREE.CanvasTexture | undefined;

export function atlasSeaTexture(): THREE.CanvasTexture {
  if (seaTexture) return seaTexture;
  const tex = parchmentTexture("#d7decf", "47,81,75");
  const ctx = (tex.image as HTMLCanvasElement).getContext("2d")!;
  ctx.strokeStyle = "rgba(54,85,80,0.22)";
  ctx.lineWidth = 0.9;
  for (let y = 10; y < 512; y += 7) {
    for (let x = ((y * 17) % 35) - 25; x < 512; x += 38 + (y % 13)) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 6, y - 1, x + 24 + (y % 9), y + 0.4);
      ctx.stroke();
    }
  }
  tex.needsUpdate = true;
  seaTexture = tex;
  return tex;
}

let lavaTexture: THREE.CanvasTexture | undefined;

export function atlasLavaTexture(): THREE.CanvasTexture {
  if (lavaTexture) return lavaTexture;
  const tex = parchmentTexture("#fff1d2", "191,69,32");
  const ink = (tex.image as HTMLCanvasElement).getContext("2d")!;
  ink.lineCap = "round";
  for (let i = 0; i < 145; i++) {
    const x = (i * 331) % 512, y = (i * 173) % 512, span = 15 + i % 23;
    ink.beginPath();
    ink.moveTo(x, y);
    ink.quadraticCurveTo(x + span * 0.53, y + Math.sin(i * 5) * 12, x + span, y + 3);
    ink.lineWidth = i % 3 ? 1.7 : 3.2;
    ink.strokeStyle = i % 3 ? "rgba(255,235,143,0.44)" : "rgba(140,46,26,0.34)";
    ink.stroke();
  }
  tex.needsUpdate = true;
  lavaTexture = tex;
  return tex;
}

/**
 * Light pencil sketches (original art, painted at runtime): one cell per kind.
 * Thin brown ink and a barely-there wash, so they read on every region colour
 * without competing with roads, rivers and towns.
 */
export const SKETCH_KINDS = ["field", "vineyard", "tower", "fort", "camp", "temple", "hut", "grove", "arena", "harbor", "terrace", "spire", "portal", "volcano"] as const;
let sketchTex: THREE.CanvasTexture | null = null;
export function sketchTexture(): THREE.CanvasTexture {
  if (sketchTex) return sketchTex;
  const cell = 256;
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
    ctx.scale(cell / 128, cell / 128);
    if (kind === "field" || kind === "vineyard") {
      const q: P[] = [[14, 44], [104, 28], [118, 92], [24, 108]];
      path([q[0], [42, 37], [76, 33], [99, 28], [108, 38], [111, 58], q[2], [95, 98], [65, 101], [35, 108], [24, 104], [18, 82]],
        true, kind === "field" ? "rgba(204,179,98,0.64)" : "rgba(133,125,66,0.38)", "rgba(89,76,45,0.54)", 1.8);
      const rows = kind === "field" ? 9 : 7;
      for (let i = 1; i < rows; i++) {
        const t = i / rows;
        const a = lerp(q[0], q[3], t), b = lerp(q[1], q[2], t);
        const start = lerp(a, b, 0.06 + rnd() * 0.11), end = lerp(a, b, 0.82 + rnd() * 0.12);
        path([start, [a[0] + (b[0] - a[0]) * 0.55, (a[1] + b[1]) / 2 + rnd() * 5], end], false, undefined, thin, 1.2 + rnd() * 0.7);
        if (kind === "vineyard") for (let s = 0.08; s < 1; s += 0.1) {
          const p = lerp(start, end, s);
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
    } else if (kind === "arena") {
      const perimeter: P[] = [[13, 61], [28, 43], [54, 35], [89, 39], [112, 52], [119, 70], [109, 94], [84, 105], [45, 104], [19, 89]];
      path(perimeter.map(([x, y]) => [x, y + 9]), true, "#8f7350", ink, 2.4);
      path(perimeter, true, "#c8aa77", ink, 2.4);
      path([[29, 68], [43, 55], [72, 49], [99, 59], [104, 71], [87, 87], [58, 93], [36, 84]], true, "#a7835b", ink, 1.8);
      for (const [x, y] of perimeter.slice(5)) {
        path([[x, y], [x, y + 8]], false, undefined, ink, 1.5);
        path([[x - 3, y], [x - 3, y - 5], [x + 4, y - 5], [x + 4, y]], false, "#d5bb8b");
      }
      path([[57, 98], [57, 108], [66, 111], [66, 98]], true, "#4e3924", ink, 1.7);
    } else if (kind === "harbor") {
      path([[14, 102], [19, 77], [43, 58], [91, 61], [116, 90], [104, 106], [42, 116]], true, "#8d7952", ink, 1.8);
      path([[51, 100], [53, 117], [15, 123], [11, 115], [31, 111], [30, 103]], true, "#a77a4d", ink, 1.5);
      for (const [x, y, s] of [[15, 90, 0.82], [43, 84, 1.1], [78, 88, 0.8], [72, 106, 0.85], [101, 100, 0.65]]) {
        path([[x, y], [x, y - 13 * s], [x + 21 * s, y - 12 * s], [x + 20 * s, y + 2 * s]], true, "#d8bf82", ink, 1.6);
        path([[x - 2, y - 13 * s], [x + 6 * s, y - 25 * s], [x + 24 * s, y - 22 * s], [x + 23 * s, y - 11 * s]], true, "#8f5740", ink, 1.6);
      }
    } else if (kind === "terrace") {
      for (let level = 0; level < 4; level++) {
        const x = 14 + level * 10, y = 110 - level * 14, width = 100 - level * 21;
        path([[x, y], [x + width, y], [x + width, y - 11], [x + width - 9, y - 17], [x + 7, y - 17], [x, y - 10]], true, level % 2 ? "#b19461" : "#c7ac76", ink, 1.8);
        path([[x + 4, y - 9], [x + width - 3, y - 9]], false, undefined, thin, 1.4);
      }
      path([[54, 111], [54, 67], [60, 58], [69, 58], [76, 67], [76, 111]], true, "#97805b", ink, 1.9);
      for (let row = 73; row < 109; row += 6) path([[55, row], [75, row]], false, undefined, thin, 1.25);
      path([[54, 52], [54, 33], [63, 23], [73, 33], [73, 52]], true, "#886e4c", ink, 2);
    } else if (kind === "volcano") {
      const outline: P[] = [[4, 109], [13, 98], [22, 79], [31, 72], [36, 57], [45, 50], [43, 42], [51, 30], [49, 25], [58, 18],
        [64, 21], [71, 16], [78, 20], [87, 13], [94, 24], [90, 38], [98, 50], [96, 62], [107, 73], [111, 90], [123, 108],
        [114, 117], [90, 116], [75, 120], [52, 118], [36, 121], [15, 116]];
      path(outline, true, "#3f3c3a", "#292524", 1.8);
      ctx.save();
      ctx.clip();
      const slope = ctx.createLinearGradient(0, 15, 0, 121);
      slope.addColorStop(0, "#989085");
      slope.addColorStop(0.60, "#57544e");
      slope.addColorStop(1, "#3b3937");
      ctx.fillStyle = slope;
      ctx.fillRect(0, 0, 128, 128);
      path([[4, 109], [31, 72], [45, 50], [45, 38], [58, 18], [63, 26], [57, 48], [45, 69], [42, 87], [28, 109]],
        true, "#68635b", "#49423a", 0.8);
      path([[87, 13], [94, 24], [90, 38], [98, 50], [96, 62], [112, 80], [123, 108], [90, 116], [95, 96],
        [85, 77], [83, 60], [72, 43], [78, 27]], true, "#393735", "#302d2b", 1.5);
      path([[36, 112], [41, 101], [47, 87], [49, 73], [56, 70], [60, 53], [68, 34], [77, 41], [78, 58],
        [88, 83], [87, 97], [97, 112]], true, "#57514a", "#3b3532", 1.3);
      for (let i = 0; i < 23; i++) {
        const x = 10 + rnd() * 107, y = 55 + rnd() * 63;
        const lean = x < 67 ? -1 : 1, length = 6 + rnd() * 18;
        path([[x, y], [x + lean * 3, y + length * 0.35], [x + lean * (4 + rnd() * 5), y + length]],
          false, undefined, i % 3 ? "rgba(36,34,32,0.65)" : "rgba(182,166,143,0.62)", 0.6 + rnd() * 0.65);
      }
      for (let i = 0; i < 310; i++) {
        const x = rnd() * 128, y = 18 + rnd() * 104, grain = 0.32 + rnd() * 0.7;
        ctx.fillStyle = i % 2 ? "rgba(208,188,164,0.20)" : "rgba(31,28,26,0.24)";
        ctx.fillRect(x, y, grain, grain * 0.72);
      }
      path([[51, 28], [59, 20], [70, 21], [78, 24], [87, 18], [85, 31], [78, 37], [66, 34], [60, 36]], true, "#362c2b", "#4d3831", 1.5);
      path([[56, 28], [63, 24], [73, 26], [80, 31], [76, 33], [67, 31], [61, 33]], true, "#b94c2e", "#6e392d", 0.8);
      const streams: P[][] = [
        [[59, 30], [55, 39], [56, 47], [51, 53], [48, 62], [41, 68], [37, 76], [29, 83], [26, 92]],
        [[74, 31], [78, 43], [80, 48], [78, 53], [82, 64], [88, 69], [92, 80]],
        [[45, 65], [48, 74], [46, 82], [41, 87]],
      ];
      for (const stream of streams) {
        path(stream, false, undefined, "#73392e", 4);
        path(stream, false, undefined, "#ca542d", 2.45);
        path(stream, false, undefined, "#eda553", 0.85);
      }
      ctx.restore();
      path([[43, 109], [49, 102], [49, 92], [57, 86], [72, 85], [81, 92], [82, 104], [90, 109], [89, 113], [42, 114]],
        true, "#827566", "#352e2a", 1.5);
      path([[54, 105], [54, 96], [60, 91], [69, 90], [76, 95], [77, 105], [69, 108]], true, "#302b29", "#483c33", 1.2);
      path([[44, 109], [57, 107], [83, 108], [90, 111]], false, undefined, "#b0a08a", 1);
      path([[43, 112], [62, 111], [89, 112]], false, undefined, "#544941", 0.9);
    } else if (kind === "portal") {
      const base = "#7a574c", shadow = "#4a3935", face = "#9c7864", lit = "#bb9e7f";
      path([[8, 111], [26, 93], [105, 92], [120, 110], [105, 120], [23, 120]], true, shadow, ink, 2.4);
      for (let step = 0; step < 3; step++) {
        const x = 20 + step * 6, y = 116 - step * 5;
        path([[x, y], [128 - x, y], [122 - x, y - 9], [x + 5, y - 9]], true, step % 2 ? base : face, ink, 1.7);
      }
      const aperture: P[] = [[43, 101], [42, 48], [49, 37], [63, 30], [79, 37], [87, 47], [86, 101]];
      const glow = ctx.createRadialGradient(65, 77, 3, 65, 77, 45);
      glow.addColorStop(0, "#abc45f");
      glow.addColorStop(0.52, "#5b8149");
      glow.addColorStop(1, "#284a42");
      path(aperture, true, "#33634a", ink, 2.4);
      ctx.fillStyle = glow;
      ctx.fill();
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(46 + k * 5, 96);
        ctx.bezierCurveTo(45 + k * 5, 76, 80 - k * 3, 66, 75 - k * 4, 43);
        ctx.strokeStyle = "rgba(201,221,125,0.6)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      for (const [left, right] of [[22, 43], [86, 107]]) {
        path([[left - 3, 100], [left, 49], [left - 4, 27], [left + 6, 18], [right + 3, 26], [right, 46], [right + 2, 101]], true, face, ink, 2.4);
        path([[right - 6, 100], [right - 3, 47], [right + 3, 26], [right + 2, 101]], true, base, ink, 1.4);
        for (let y = 50; y < 97; y += 9) path([[left + 1, y], [right - 5, y + 1]], false, undefined, "#5c453b", 1.15);
        path([[left + 6, 78], [left + 7, 68], [left + 9, 63], [left + 11, 68], [left + 11, 76]], false, undefined, "#c8bf82", 1.2);
      }
      path([[21, 33], [27, 24], [41, 22], [50, 15], [62, 16], [68, 11], [88, 21], [107, 24],
        [111, 32], [101, 46], [87, 49], [81, 37], [63, 31], [51, 36], [44, 49], [26, 46]], true, face, ink, 2.6);
      path([[24, 31], [43, 29], [53, 21], [65, 24], [69, 16], [95, 29], [105, 30]], false, undefined, lit, 1.8);
      path([[61, 29], [58, 24], [61, 20], [67, 21], [70, 27], [66, 30]], true, "#c1a482", ink, 1.1);
    } else if (kind === "spire") {
      const rock = "#71655a", shade = "#514942", ash = "#a59785", edge = "#c8baa5";
      path([[8, 109], [18, 88], [39, 82], [68, 87], [98, 79], [122, 94], [116, 113], [72, 120], [31, 117]],
        true, "#8c7c69", ink, 2.2);
      const pillar = (x: number, y: number, width: number, height: number) => {
        const top = y - height, far = x + width;
        path([[x, y], [x, top], [far, top - 4], [far, y - 3], [x + width * 0.65, y + 3]], true, ash, ink, 2);
        path([[x + width * 0.65, y + 3], [x + width * 0.65, top], [far, top - 4], [far, y - 3]], true, rock, ink, 1.4);
        for (let row = y - 9; row > top + 5; row -= 7) {
          path([[x + 1, row - 1], [x + width * 0.65, row + 1], [far - 1, row - 3]], false, undefined, thin, 0.95);
          const block = x + width * (row % 2 ? 0.26 : 0.42);
          path([[block, row], [block + 0.3, row + 6]], false, undefined, thin, 0.85);
          path([[x + 2, row + 1.5], [x + width * 0.55, row + 2]], false, undefined, edge, 0.48);
        }
        for (let row = y - 17; row > top + 3; row -= 14) {
          path([[x + width * 0.25, row + 2], [x + width * 0.25, row - 2], [x + width * 0.36, row - 5],
            [x + width * 0.48, row - 2], [x + width * 0.48, row + 2]], true, shade, ink, 0.85);
        }
      };
      pillar(17, 107, 21, 33);
      path([[15, 75], [20, 66], [28, 62], [37, 65], [40, 74], [33, 78], [22, 79]], true, rock, ink, 1.6);
      pillar(87, 107, 23, 56);
      path([[85, 52], [90, 43], [97, 39], [105, 45], [111, 51], [104, 55], [94, 56]], true, shade, ink, 1.7);
      pillar(45, 114, 32, 84);
      path([[41, 31], [51, 24], [73, 24], [82, 29], [80, 35], [55, 39], [42, 35]], true, edge, ink, 1.9);
      path([[47, 27], [52, 18], [60, 13], [64, 4], [69, 13], [77, 25], [73, 28], [59, 31]], true, rock, ink, 1.9);
      path([[58, 25], [62, 18], [64, 8]], false, undefined, "#c8baa5", 1.15);
      path([[61, 26], [64, 20], [65, 12], [69, 24]], false, undefined, thin, 1.2);
      path([[51, 113], [51, 100], [56, 95], [62, 99], [62, 115]], true, shade, ink, 1.7);
      path([[34, 114], [43, 107], [52, 104], [53, 114], [44, 118]], true, "#a79883", ink, 1.7);
      path([[77, 97], [86, 93], [88, 98], [91, 101], [79, 105]], true, "#91806a", ink, 1.6);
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

export function bannerTexture(name: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 144;
  const ink = canvas.getContext("2d")!;
  ink.lineJoin = "round";
  const draw = (points: [number, number][], color: string | CanvasGradient) => {
    ink.beginPath();
    ink.moveTo(...points[0]);
    for (const point of points.slice(1)) ink.lineTo(...point);
    ink.closePath();
    ink.fillStyle = color;
    ink.fill();
    ink.lineWidth = 3.5;
    ink.strokeStyle = "#5e4d32";
    ink.stroke();
  };
  draw([[102, 43], [18, 54], [47, 86], [19, 122], [121, 106]], "#a5936b");
  draw([[536, 44], [620, 55], [596, 90], [621, 121], [523, 105]], "#a5936b");
  const paper = ink.createLinearGradient(0, 17, 0, 110);
  paper.addColorStop(0, "#e5d6ac");
  paper.addColorStop(0.55, "#cdbb8e");
  paper.addColorStop(1, "#b4a077");
  draw([[87, 30], [187, 20], [306, 18], [446, 19], [554, 32], [565, 98], [472, 91], [329, 87], [205, 91], [76, 104]], paper);
  ink.fillStyle = "#352b1e";
  ink.font = '600 60px "Palatino Linotype", Palatino, Georgia, serif';
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillText(name, 320, 58, 450);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
