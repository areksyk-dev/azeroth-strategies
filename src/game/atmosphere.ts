/**
 * The look of a zone over its maps and battlefields (Arek 2026-12-29): Westfall is dry and yellow,
 * with cloud shadows and blowing dust; Duskwood is grey and full of drifting mist. The colour grade
 * covers the whole picture, soldiers included, so that troops sit in the land instead of standing out.
 *
 * Shared by the 2D location map (Pixi) and the top-down battle (canvas 2D). Sizes are given for a map
 * 1536 wide and scaled to the real one; all motion is a function of time, so nothing keeps state.
 */
import type { GameData, Id } from "../core/data/types";
import { WIND } from "./location/effects";

export type Mood = "westfall" | "duskwood";

/** The mood of the zone a town or subregion lies in; none for zones that look as painted. */
export function moodOf(data: GameData, settlement: Id): Mood | null {
  const region = data.world.settlements.find((s) => s.id === settlement)?.region;
  const area = data.world.regions.find((r) => r.id === region)?.area;
  const zone = data.world.areas?.find((a) => a.id === area)?.name.toLowerCase();
  return zone === "westfall" || zone === "duskwood" ? zone : null;
}

/** CSS filter for the drawing canvas. Team colours stay apart, only quieter. */
export const GRADE: Record<Mood, string> = {
  westfall: "sepia(0.42) saturate(1.3) hue-rotate(-10deg) brightness(1.04)",
  duskwood: "saturate(0.48) brightness(0.86) contrast(1.05)",
};

/** A sheet that slides over the whole map: cloud shadows or mist. */
export interface Drift { kind: "shadow" | "mist"; x: number; y: number; scale: number; alpha: number }

export function drifts(mood: Mood, time: number, width: number): Drift[] {
  const k = width / 1536;
  const move = (speed: number, side: number) => ({ x: (WIND[0] * speed - WIND[1] * side) * time * k, y: (WIND[1] * speed + WIND[0] * side) * time * k });
  if (mood === "westfall") return [{ kind: "shadow", ...move(22, 0), scale: 2.2 * k, alpha: 0.6 }];
  return [
    { kind: "mist", ...move(9, 2), scale: 1.5 * k, alpha: 0.6 },
    { kind: "mist", ...move(-5, 4), scale: 2.6 * k, alpha: 0.42 },
  ];
}

export interface Puff { x: number; y: number; r: number; alpha: number }

const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Dust devils: here and there a short gust lifts a trail of dust and carries it downwind. */
export function dust(time: number, width: number, height: number): Puff[] {
  const out: Puff[] = [], k = width / 1536;
  for (let i = 0; i < 14; i++) {
    const period = 7 + hash(i) * 6;
    const turn = Math.floor(time / period + hash(i + 40));
    const age = (time / period + hash(i + 40)) % 1;
    if (age > 0.6) continue; // quiet between gusts
    const life = age / 0.6;
    // A new place for every gust.
    const x = hash(i * 17 + turn) * width, y = hash(i * 31 + turn * 7) * height;
    for (let j = 0; j < 7; j++) {
      const along = (life * 190 - j * 13) * k;
      if (along < 0) continue;
      const wave = Math.sin(j * 1.7 + time * 2 + i) * 7 * k;
      out.push({
        x: x + WIND[0] * along - WIND[1] * wave, y: y + WIND[1] * along + WIND[0] * wave,
        r: (13 + j * 4 + life * 16) * k, alpha: 0.75 * Math.sin(life * Math.PI) * (1 - j / 9),
      });
    }
  }
  return out;
}

const SIZE = 512;

/** Soft blotches on a square that repeats without a seam. Browser only. */
function blotches(count: number, radius: [number, number], rgb: string, alpha: number, seed: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d")!;
  for (let i = 0; i < count; i++) {
    const x = hash(seed + i) * SIZE, y = hash(seed + i + 0.37) * SIZE, r = radius[0] + hash(seed + i + 0.73) * (radius[1] - radius[0]);
    for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      grad.addColorStop(0, `rgba(${rgb},${alpha})`);
      grad.addColorStop(0.6, `rgba(${rgb},${alpha * 0.55})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  return c;
}

export const shadowTile = () => blotches(9, [45, 100], "35,22,8", 0.62, 3);
export const mistTile = () => blotches(38, [30, 95], "176,186,194", 0.34, 11);
export const dustTile = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(232,204,142,0.9)");
  grad.addColorStop(0.5, "rgba(214,182,118,0.45)");
  grad.addColorStop(1, "rgba(214,182,118,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
};

/** The canvas-2D painter; draw it in map units, above the soldiers and the tree crowns. */
export function canvasAtmosphere(mood: Mood) {
  const tiles = { shadow: shadowTile(), mist: mistTile() }, puff = dustTile();
  const patterns = new Map<Drift["kind"], CanvasPattern>();
  return (g: CanvasRenderingContext2D, time: number, width: number, height: number) => {
    for (const d of drifts(mood, time, width)) {
      let p = patterns.get(d.kind);
      if (!p) patterns.set(d.kind, (p = g.createPattern(tiles[d.kind], "repeat")!));
      p.setTransform(new DOMMatrix().translate(d.x, d.y).scale(d.scale));
      g.globalAlpha = d.alpha;
      g.fillStyle = p;
      g.fillRect(0, 0, width, height);
    }
    if (mood === "westfall") for (const q of dust(time, width, height)) {
      g.globalAlpha = q.alpha;
      g.drawImage(puff, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
    }
    g.globalAlpha = 1;
  };
}
