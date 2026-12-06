import type { Id, Vec2 } from "../data/types";

/**
 * Battlefield of one town (the sector where two armies meet). Pure data, no rendering:
 * the simulation reads it for movement, cover and height; the 3D view draws the same features.
 * Coordinates are field units, x to the east, y to the south (y = 0 is the north edge).
 */
export type Ground = "open" | "road" | "forest" | "hill" | "ford" | "bridge" | "water" | "building";

export type SiteFeature =
  | { kind: "forest"; poly: Vec2[] }
  | { kind: "hill"; at: Vec2; r: number; h: number }
  | { kind: "river"; path: Vec2[]; width: number }
  | { kind: "road"; path: Vec2[]; width: number }
  | { kind: "bridge"; at: Vec2; r: number }
  | { kind: "ford"; at: Vec2; r: number }
  | { kind: "building"; at: Vec2; size: Vec2; rot?: number; label?: string }
  /** Crop fields and fences: look only, the ground stays open. */
  | { kind: "farm"; poly: Vec2[] };

/** Hand-made battlefield (public/data/battlesites/<settlement id>.json). */
export interface BattleSiteDef {
  id: Id;
  name: string;
  size: Vec2;
  features: SiteFeature[];
}

export const CELL = 4;
/** Half the width of a bridge deck, metres. */
export const BRIDGE_HALF_WIDTH = 4.5;

export interface Field {
  site: BattleSiteDef;
  cols: number;
  rows: number;
  ground: Ground[];
  height: Float32Array;
}

/** Movement cost per cell. Infinity = impassable. */
export const MOVE_COST: Record<Ground, number> = {
  open: 1, road: 0.8, forest: 1.7, hill: 1.3, ford: 2.6, bridge: 1, water: Infinity, building: Infinity,
};

export const GROUND_NAME: Record<Ground, string> = {
  open: "otwarty teren", road: "droga", forest: "las", hill: "wzgórze", ford: "bród", bridge: "most", water: "rzeka", building: "zabudowa",
};

const distSeg = (p: Vec2, a: Vec2, b: Vec2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const distPath = (p: Vec2, path: Vec2[]) => {
  let d = Infinity;
  for (let i = 1; i < path.length; i++) d = Math.min(d, distSeg(p, path[i - 1], path[i]));
  return d;
};
const inPoly = (p: Vec2, poly: Vec2[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inBox = (p: Vec2, f: { at: Vec2; size: Vec2; rot?: number }) => {
  const c = Math.cos(-(f.rot ?? 0)), s = Math.sin(-(f.rot ?? 0));
  const dx = p[0] - f.at[0], dy = p[1] - f.at[1];
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= f.size[0] / 2 && Math.abs(ly) <= f.size[1] / 2;
};

/** Height of the ground at a point (smooth hills). Used for the line of sight bonus and by the 3D view. */
export function siteHeight(site: BattleSiteDef, p: Vec2): number {
  let h = 0;
  for (const f of site.features) if (f.kind === "hill") {
    const d = Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) / f.r;
    if (d < 1) h += f.h * (0.5 + 0.5 * Math.cos(Math.PI * d));
  }
  return h;
}

/** Ground type at a point; later features win (a bridge over a river, a road through a forest). */
export function siteGround(site: BattleSiteDef, p: Vec2): Ground {
  let g: Ground = "open";
  for (const f of site.features) {
    switch (f.kind) {
      case "forest": if (inPoly(p, f.poly)) g = "forest"; break;
      case "hill": if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r * 0.7 && g === "open") g = "hill"; break;
      case "river": if (distPath(p, f.path) < f.width / 2) g = "water"; break;
      case "road": if (distPath(p, f.path) < f.width / 2 && g !== "water") g = "road"; break;
      case "bridge": {
        // The deck follows the road over the river: as wide as the bridge, not a disc.
        const roads = site.features.filter((r) => r.kind === "road") as { path: Vec2[] }[];
        const onRoad = !roads.length || roads.some((r) => distPath(p, r.path) < BRIDGE_HALF_WIDTH);
        if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r && onRoad) g = "bridge";
        break;
      }
      case "ford": if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r && g === "water") g = "ford"; break;
      case "building": if (inBox(p, f)) g = "building"; break;
    }
  }
  return g;
}

export function buildField(site: BattleSiteDef): Field {
  const cols = Math.ceil(site.size[0] / CELL), rows = Math.ceil(site.size[1] / CELL);
  const ground: Ground[] = new Array(cols * rows);
  const height = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const p: Vec2 = [(c + 0.5) * CELL, (r + 0.5) * CELL];
    ground[r * cols + c] = siteGround(site, p);
    height[r * cols + c] = siteHeight(site, p);
  }
  return { site, cols, rows, ground, height };
}

export const cellAt = (f: Field, x: number, y: number) => {
  const c = Math.min(f.cols - 1, Math.max(0, Math.floor(x / CELL)));
  const r = Math.min(f.rows - 1, Math.max(0, Math.floor(y / CELL)));
  return r * f.cols + c;
};
export const groundAt = (f: Field, x: number, y: number) => f.ground[cellAt(f, x, y)];
export const heightAt = (f: Field, x: number, y: number) => f.height[cellAt(f, x, y)];
export const passable = (f: Field, x: number, y: number) =>
  x >= 0 && y >= 0 && x < f.site.size[0] && y < f.site.size[1] && MOVE_COST[groundAt(f, x, y)] < Infinity;

/** Deterministic noise for generated sites. */
function hash(x: number, y: number, seed: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * A battlefield for a town without a hand-made site, from the subregion's terrain.
 * Every town gets its own layout (seeded by its id), so no two fields look alike.
 */
export function generateSite(id: Id, name: string, terrain: Id, hasRoad = true): BattleSiteDef {
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) % 100003;
  const W = 360, H = 248;
  const rnd = (() => { let i = 0; return () => hash(i++, seed % 997, seed); })();
  const features: SiteFeature[] = [];
  const forestShare = terrain === "forest" ? 6 : terrain === "marsh" ? 3 : terrain === "hills" || terrain === "mountains" ? 2 : 1;
  const hills = terrain === "hills" || terrain === "mountains" ? 4 : terrain === "plains" || terrain === "farmland" ? 1 : 2;
  for (let i = 0; i < hills; i++) features.push({ kind: "hill", at: [40 + rnd() * (W - 80), 30 + rnd() * (H - 60)], r: 30 + rnd() * 30, h: 6 + rnd() * 10 });
  for (let i = 0; i < forestShare; i++) {
    const cx = 20 + rnd() * (W - 40), cy = 20 + rnd() * (H - 40), r = 18 + rnd() * 26;
    const poly: Vec2[] = [];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, rr = r * (0.7 + rnd() * 0.5); poly.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]); }
    features.push({ kind: "forest", poly });
  }
  if (rnd() < 0.45 || terrain === "marsh") {
    const x0 = 90 + rnd() * 180;
    const path: Vec2[] = [[x0, -2], [x0 + (rnd() - 0.5) * 90, H * 0.5], [x0 + (rnd() - 0.5) * 110, H + 2]];
    features.push({ kind: "river", path, width: 10 + rnd() * 5 });
    features.push({ kind: "ford", at: path[1], r: 12 });
  }
  if (hasRoad) features.push({ kind: "road", path: [[-2, H * (0.4 + rnd() * 0.2)], [W / 2, H / 2], [W + 2, H * (0.4 + rnd() * 0.2)]], width: 7 });
  return { id, name, size: [W, H], features };
}
