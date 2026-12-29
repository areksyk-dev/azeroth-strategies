import type { Team } from "./sprites";

/**
 * Painted soldiers, for the companies that have a sheet (tools/units/slice.py). Everyone else is
 * still drawn by code (sprites.ts). An atlas is 3 men in rows, the 5 frames of sprites.ts in columns.
 * Their blue cloth is painted over in the other side's colour.
 */
const SHEETS: Record<string, string> = { footmen: "footmen" };
const CELL = 160, FRAMES = 5, MEN = 3;

const images = new Map<string, HTMLImageElement>();
const cache = new Map<string, HTMLCanvasElement[][][]>();

/** [man][frame][small, large], or null while the sheet loads or when there is none. */
export function painted(company: string, team: Team): HTMLCanvasElement[][][] | null {
  const sheet = SHEETS[company];
  if (!sheet) return null;
  const key = sheet + team.main;
  const ready = cache.get(key);
  if (ready) return ready;
  let img = images.get(sheet);
  if (!img) {
    img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/units/topdown/${sheet}.webp`;
    images.set(sheet, img);
  }
  if (!img.complete || !img.naturalWidth) return null;
  const whole = canvas(img.naturalWidth, img.naturalHeight), w = whole.getContext("2d")!;
  w.drawImage(img, 0, 0);
  if (team.rgb[2] < team.rgb[0]) {
    const data = w.getImageData(0, 0, whole.width, whole.height);
    recolour(data.data, team.main);
    w.putImageData(data, 0, 0);
  }
  const pics = Array.from({ length: MEN }, (_, man) => Array.from({ length: FRAMES }, (_, frame) =>
    [48, CELL].map((px) => {
      const c = canvas(px, px), k = c.getContext("2d")!;
      k.imageSmoothingQuality = "high";
      if (frame < FRAMES - 1) {
        k.fillStyle = "#0005"; k.beginPath(); k.ellipse(px * 0.52, px * 0.55, px * 0.27, px * 0.25, 0, 0, Math.PI * 2); k.fill();
      }
      k.drawImage(whole, frame * CELL, man * CELL, CELL, CELL, 0, 0, px, px);
      return c;
    })));
  cache.set(key, pics);
  return pics;
}

const canvas = (width: number, height: number) => Object.assign(document.createElement("canvas"), { width, height });

/** Turns the painted blue into `to`, keeping each pixel's light and shade. */
export function recolour(px: Uint8ClampedArray, to: string) {
  const [tr, tg, tb] = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
  const light = Math.max(tr, tg, tb);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    // Cloth is strongly blue; steel is only faintly so and stays steel.
    if (b < r * 1.35 || b - r < 24 || b < g * 1.08) continue;
    const v = Math.min(1.25, b / 200);
    px[i] = tr * v * (255 / light) * 0.72; px[i + 1] = tg * v * (255 / light) * 0.72; px[i + 2] = tb * v * (255 / light) * 0.72;
  }
}
