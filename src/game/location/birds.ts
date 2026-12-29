/**
 * Small flocks crossing a location map now and then (Arek 2026-12-30). Pure functions of time: a
 * flock enters at one side, flies a gently bending line across and is gone until its next turn.
 */
import type { Vec2 } from "../../core/data/types";

export interface Bird { p: Vec2; /** Heading, radians. */ dir: number; /** Wings: -1 folded back .. 1 spread. */ wing: number }

const FLOCKS = 3, SPEED = 34, MARGIN = 60;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Every bird in sight at `time` seconds on a picture of pw x ph pixels. */
export function birds(time: number, pw: number, ph: number): Bird[] {
  const out: Bird[] = [];
  for (let f = 0; f < FLOCKS; f++) {
    const crossing = (pw + MARGIN * 2) / SPEED;
    const period = crossing + 14 + f * 17;
    const shifted = time + f * 29 + 8;
    const turn = Math.floor(shifted / period), t = shifted - turn * period;
    if (t > crossing) continue;
    const r = (k: number) => hash(turn * 13 + f * 101 + k);
    const east = r(1) < 0.5 ? 1 : -1;
    const slope = (r(2) - 0.5) * 0.5;
    const x = (east > 0 ? -MARGIN : pw + MARGIN) + east * SPEED * t;
    const y = ph * (0.12 + r(3) * 0.76) + slope * SPEED * t * 0.6 + Math.sin(t * 0.21 + r(4) * 6.28) * 24;
    const dir = Math.atan2(slope * 0.6 + Math.cos(t * 0.21 + r(4) * 6.28) * 0.15, east);
    const count = 3 + Math.floor(r(5) * 5);
    for (let k = 0; k < count; k++) {
      // A loose V behind the leader, everyone drifting a little on their own.
      const rank = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
      const back = rank * 11 + (hash(k + r(6) * 50) - 0.5) * 6;
      const across = side * rank * 8 + Math.sin(time * 1.3 + k * 2.1) * 2;
      const p: Vec2 = [x - Math.cos(dir) * back - Math.sin(dir) * across, y - Math.sin(dir) * back + Math.cos(dir) * across];
      // Flapping in bursts, gliding between them.
      const beat = Math.sin(time * 11 + k * 1.9 + f);
      const gliding = Math.sin(time * 0.9 + k * 0.7 + f) > 0.6;
      out.push({ p, dir, wing: gliding ? 0.8 : beat });
    }
  }
  return out;
}
