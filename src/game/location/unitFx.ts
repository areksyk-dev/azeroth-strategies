/** What shows at a glance what a unit is doing: search pulses and lanterns, the building site, points of interest. */
import type { Graphics } from "pixi.js";
import type { Vec2 } from "../../core/data/types";

/** Rings spreading out from a searching party. */
export function searchPulse(g: Graphics, [x, y]: Vec2, time: number) {
  for (let k = 0; k < 3; k++) {
    const t = (time * 0.6 + k / 3) % 1;
    g.ellipse(x, y, 10 + t * 34, (10 + t * 34) * 0.78).stroke({ width: 1.6 * (1 - t) + 0.5, color: 0xb6ffc4, alpha: 1 - t });
  }
  g.ellipse(x, y, 20, 15).fill({ color: 0xd8ffb0, alpha: 0.08 + 0.06 * Math.sin(time * 5) });
}

/** A man's lantern sweeping from side to side. */
export function lantern(g: Graphics, [x, y]: Vec2, dir: number, time: number, k: number) {
  const aim = dir + Math.sin(time * 1.7 + k * 2.3) * 1.5 + k * 1.26;
  for (const [reach, spread, alpha] of [[40, 0.32, 0.18], [27, 0.24, 0.22], [15, 0.18, 0.28]]) {
    g.poly([x, y, x + Math.cos(aim - spread) * reach, y + Math.sin(aim - spread) * reach, x + Math.cos(aim + spread) * reach, y + Math.sin(aim + spread) * reach])
      .fill({ color: 0xffe59a, alpha });
  }
  g.circle(x + Math.cos(aim) * 4, y + Math.sin(aim) * 4, 1.4).fill({ color: 0xfff6c8, alpha: 0.95 });
}

/** Scaffolding that grows with the work (`done` 0..1), drawn under the builders. */
export function scaffold(g: Graphics, [x, y]: Vec2, done: number) {
  const w = 30, h = 22, x0 = x - w / 2, y0 = y - h / 2;
  g.rect(x0 - 2, y0 - 2, w + 4, h + 4).fill({ color: 0x5a4527, alpha: 0.55 });
  g.rect(x0, y0, w, h * Math.max(0.12, done)).fill({ color: 0xb9925a });
  for (let i = 0; i <= 3; i++) g.moveTo(x0 + (w * i) / 3, y0).lineTo(x0 + (w * i) / 3, y0 + h);
  g.moveTo(x0, y0).lineTo(x0 + w, y0).moveTo(x0, y0 + h).lineTo(x0 + w, y0 + h).moveTo(x0, y0 + h).lineTo(x0 + w, y0).stroke({ width: 1.6, color: 0x3a2812 });
  // Stacked timber beside the site.
  for (let i = 0; i < 4; i++) g.rect(x0 + w + 6, y0 + 4 + i * 4, 14, 2.6).fill({ color: 0x8a6336 }).stroke({ width: 0.6, color: 0x2a1a0a });
}

/** Hammer sparks and saw dust over a builder. */
export function hammering(g: Graphics, [x, y]: Vec2, dir: number, time: number, k: number) {
  const beat = (time * 1.8 + k * 0.37) % 1;
  const hx = x + Math.cos(dir) * 5, hy = y + Math.sin(dir) * 5 - 2;
  const lift = beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3;
  // The hammer: raised, then brought down.
  const a = -1.9 + (1 - lift) * 1.8;
  const tx = x + Math.cos(a) * 5, ty = y - 3 + Math.sin(a) * 5;
  g.moveTo(x, y - 3).lineTo(tx, ty).stroke({ width: 1, color: 0x6a4a24 });
  g.circle(tx, ty, 1.3).fill({ color: 0x8e939b }).stroke({ width: 0.6, color: 0x1a1a1a });
  if (beat >= 0.95 || beat < 0.18) {
    const t = ((beat + 0.05) % 1) / 0.23;
    for (let i = 0; i < 5; i++) {
      const s = -Math.PI / 2 + (i - 2) * 0.55;
      g.moveTo(hx + Math.cos(s) * 3 * t, hy + Math.sin(s) * 3 * t).lineTo(hx + Math.cos(s) * (4 + 7 * t), hy + Math.sin(s) * (4 + 7 * t));
    }
    g.stroke({ width: 1.3, color: 0xffd24a, alpha: 1 - t * 0.6 });
  }
  const puff = (time * 0.7 + k * 0.21) % 1;
  g.circle(hx + Math.sin(k * 3) * 6, hy - puff * 10, 2 + puff * 6).fill({ color: 0xd9c7a2, alpha: 0.35 * (1 - puff) });
}

/** A point the scouts have to visit; `active` is the one they are at or on their way to. */
export function interest(g: Graphics, [x, y]: Vec2, time: number, active: boolean, visited: boolean) {
  const lift = active ? Math.sin(time * 4) * 2 : 0, r = active ? 5 : 3.5;
  if (active) g.ellipse(x, y, 9 + Math.sin(time * 4) * 2, 6.5 + Math.sin(time * 4) * 1.4).stroke({ width: 1.1, color: 0xffe27a, alpha: 0.9 });
  g.poly([x, y - 11 - r + lift, x + r * 0.7, y - 11 + lift, x, y - 11 + r + lift, x - r * 0.7, y - 11 + lift])
    .fill({ color: visited ? 0x7fd08a : 0xffd24a, alpha: active ? 1 : 0.85 }).stroke({ width: 0.9, color: 0x2a1a0a });
}

/** The ground ring that says whose a man is. */
export function footRing(g: Graphics, [x, y]: Vec2, color: number, selected: boolean) {
  g.ellipse(x, y + 1, 6, 4.2).fill({ color, alpha: selected ? 0.35 : 0.14 }).stroke({ width: selected ? 1.6 : 0.9, color: selected ? 0xfff0a1 : color, alpha: 0.85 });
}
