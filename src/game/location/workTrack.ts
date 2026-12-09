import type { Vec2 } from "../../core/data/types";
import { Track } from "./locationData";

/** Short walk from the settlement to a resource. Use the same mask as roofs, trees and water. */
export function workTrack(from: Vec2, to: Vec2, size: Vec2, groundAt?: (x: number, y: number) => number) {
  if (!groundAt) return new Track([from, to]);
  const step = 8;
  const width = Math.ceil(size[0] / step), height = Math.ceil(size[1] / step);
  const n = width * height;
  const point = (index: number): Vec2 => [(index % width + 0.5) * step, (Math.floor(index / width) + 0.5) * step];
  const open = new Uint8Array(n);
  let seed = -1, startDistance = Infinity;
  for (let index = 0; index < n; index++) {
    const p = point(index);
    if (!groundAt(...p)) continue;
    open[index] = 1;
    const distance = Math.hypot(p[0] - from[0], p[1] - from[1]);
    if (distance < startDistance) { seed = index; startDistance = distance; }
  }
  if (seed === -1) return new Track([from]);
  const parent = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  queue[0] = seed;
  parent[seed] = seed;
  let length = 1, nearest = seed, best = Infinity;
  for (let i = 0; i < length; i++) {
    const index = queue[i], x = index % width, y = Math.floor(index / width);
    const p = point(index);
    const distance = Math.hypot(p[0] - to[0], p[1] - to[1]);
    if (distance < best) { nearest = index; best = distance; }
    if (distance < step * Math.SQRT1_2) break;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const col = x + dx, row = y + dy;
      if (col < 0 || col >= width || row < 0 || row >= height) continue;
      const next = row * width + col;
      if (!open[next] || parent[next] !== -1) continue;
      if (!groundAt(p[0] + dx * step / 2, p[1] + dy * step / 2)) continue;
      queue[length++] = next;
      parent[next] = index;
    }
  }
  const path = [point(nearest)];
  while (nearest !== seed) { nearest = parent[nearest]; path.push(point(nearest)); }
  if (startDistance <= step) path.push(from);
  return new Track(path.reverse());
}
