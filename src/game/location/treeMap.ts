/**
 * Single trees found in the canopy layer, so the wind can move each tree and its branches on their
 * own (Arek 2026-12-08: "every tree should have its branches animated separately").
 *
 * The canopy is only "where crowns are", not separate trees, so: distance to the canopy's edge,
 * its local peaks become trunks (the middle of a crown is the point furthest from open ground), and
 * every pixel joins its nearest trunk. Pixels just outside the canopy join too, so a crown's edge
 * can swing out over the ground.
 *
 * Output: a texture at picture resolution, read by the wind shader with nearest filtering:
 * R, G = the way from the pixel to its trunk + 128; B = that tree's crown radius in pixels (0 = no
 * tree); A = 255 (kept opaque so the colours are not premultiplied).
 */
import { Texture } from "pixi.js";

/** A canopy pixel: alpha above this. */
const SOLID = 40;
/** How far outside the canopy a crown may still swing (pixels). */
const MARGIN = 4;

export function treeMap(canopy: ImageData): Texture {
  const { width: W, height: H, data } = canopy;
  const N = W * H;
  // 1. Distance (chamfer 3-4, in thirds of a pixel) from every canopy pixel to open ground.
  const dist = new Uint16Array(N);
  const BIG = 60000;
  for (let i = 0; i < N; i++) dist[i] = data[i * 4 + 3] > SOLID ? BIG : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!dist[i]) continue;
    let d = dist[i];
    if (x > 0) d = Math.min(d, dist[i - 1] + 3);
    if (y > 0) {
      d = Math.min(d, dist[i - W] + 3);
      if (x > 0) d = Math.min(d, dist[i - W - 1] + 4);
      if (x < W - 1) d = Math.min(d, dist[i - W + 1] + 4);
    }
    dist[i] = d;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (!dist[i]) continue;
    let d = dist[i];
    if (x < W - 1) d = Math.min(d, dist[i + 1] + 3);
    if (y < H - 1) {
      d = Math.min(d, dist[i + W] + 3);
      if (x < W - 1) d = Math.min(d, dist[i + W + 1] + 4);
      if (x > 0) d = Math.min(d, dist[i + W - 1] + 4);
    }
    dist[i] = d;
  }

  // 2. Trunks: peaks of the distance, at least 3 px inside, strongest first, not too close together.
  // In a solid forest the distance is a broad plateau; the spacing cap splits it into crown-sized trees.
  const cand: number[] = [];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, d = dist[i];
    if (d < 9) continue;
    let peak = true;
    for (let dy = -2; dy <= 2 && peak; dy++) for (let dx = -2; dx <= 2; dx++) if (dist[i + dy * W + dx] > d) { peak = false; break; }
    if (peak) cand.push(i);
  }
  cand.sort((a, b) => dist[b] - dist[a]);
  const CELL = 16;
  const gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
  const grid: number[][] = Array.from({ length: gw * gh }, () => []);
  const trunks: number[] = [];
  for (const i of cand) {
    const x = i % W, y = (i / W) | 0;
    // Crowns are about 2× the distance to their edge across; keep trunks 6–14 px apart.
    const sep = Math.max(6, Math.min(14, (dist[i] / 3) * 1.4));
    const cx = (x / CELL) | 0, cy = (y / CELL) | 0;
    let ok = true;
    for (let gy = cy - 1; gy <= cy + 1 && ok; gy++) for (let gx = cx - 1; gx <= cx + 1 && ok; gx++) {
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) continue;
      for (const j of grid[gy * gw + gx]) if (Math.hypot((j % W) - x, ((j / W) | 0) - y) < sep) { ok = false; break; }
    }
    if (!ok) continue;
    grid[cy * gw + cx].push(i);
    trunks.push(i);
  }

  // 3. Every canopy pixel (and a few beyond its edge) joins its nearest trunk: a flood from all trunks at once.
  const owner = new Int32Array(N).fill(-1);
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  trunks.forEach((i, k) => { owner[i] = k; queue[tail++] = i; });
  const inside = (i: number) => dist[i] > 0;
  // Pixels outside the canopy within MARGIN of it may be reached too.
  const near = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (inside(i)) near[i] = 1;
  for (let pass = 0; pass < MARGIN; pass++) {
    const add: number[] = [];
    for (let i = 0; i < N; i++) if (!near[i]) {
      const x = i % W;
      if ((x > 0 && near[i - 1] === pass + 1) || (x < W - 1 && near[i + 1] === pass + 1) || (i >= W && near[i - W] === pass + 1) || (i < N - W && near[i + W] === pass + 1)) add.push(i);
    }
    for (const i of add) near[i] = pass + 2;
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % W;
    const k = owner[i];
    const push = (j: number) => { if (owner[j] < 0 && near[j]) { owner[j] = k; queue[tail++] = j; } };
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (i >= W) push(i - W);
    if (i < N - W) push(i + W);
  }

  // 4. Crown radius of each tree: its furthest pixel.
  const radius = new Float32Array(trunks.length);
  for (let i = 0; i < N; i++) {
    const k = owner[i];
    if (k < 0) continue;
    const t = trunks[k];
    const r = Math.hypot((i % W) - (t % W), ((i / W) | 0) - ((t / W) | 0));
    if (r > radius[k]) radius[k] = r;
  }

  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const out = g.createImageData(W, H);
  const o = out.data;
  for (let i = 0; i < N; i++) {
    o[i * 4 + 3] = 255;
    const k = owner[i];
    if (k < 0) { o[i * 4] = o[i * 4 + 1] = 128; continue; }
    const t = trunks[k];
    const dx = (t % W) - (i % W), dy = ((t / W) | 0) - ((i / W) | 0);
    if (Math.abs(dx) > 127 || Math.abs(dy) > 127) { o[i * 4] = o[i * 4 + 1] = 128; continue; }
    o[i * 4] = dx + 128;
    o[i * 4 + 1] = dy + 128;
    o[i * 4 + 2] = Math.max(1, Math.min(255, Math.round(radius[k])));
  }
  g.putImageData(out, 0, 0);
  const tex = Texture.from(c);
  tex.source.scaleMode = "nearest";
  return tex;
}
