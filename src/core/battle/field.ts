import type { Id, Vec2 } from "../data/types";

/**
 * Battlefield of one town (the sector where two armies meet). Pure data, no rendering:
 * the simulation reads it for movement, cover and height; the 3D view draws the same features.
 * Coordinates are field units, x to the east, y to the south (y = 0 is the north edge).
 */
export type Ground = "open" | "road" | "forest" | "hill" | "ford" | "bridge" | "water" | "building" | "rock" | "wall";

export type SiteFeature =
  | { kind: "forest"; poly: Vec2[] }
  | { kind: "hill"; at: Vec2; r: number; h: number }
  /**
   * A mountain ridge along a line: slopes count as hill, the rocky crest cannot be crossed except
   * through its passes (saddles where the crest drops low enough to walk over).
   */
  | { kind: "ridge"; path: Vec2[]; width: number; h: number; passes?: Vec2[] }
  /** A river, or with `lava` a flow of molten rock (crossed the same way: by bridge only). */
  | { kind: "river"; path: Vec2[]; width: number; lava?: boolean }
  | { kind: "road"; path: Vec2[]; width: number }
  | { kind: "bridge"; at: Vec2; r: number }
  | { kind: "ford"; at: Vec2; r: number }
  /** Town walls along a closed ring, with towers; gates are gaps that the street runs through. */
  | { kind: "walls"; poly: Vec2[]; gates: Vec2[]; width: number; wood?: boolean }
  /** Open water: a lake, a bay, the sea along a coast. */
  | { kind: "sea"; poly: Vec2[] }
  /** A house, or with `style` a landmark (built in code, not from the house kit). */
  | { kind: "building"; at: Vec2; size: Vec2; rot?: number; label?: string; style?: LandmarkStyle }
  /** Crop fields and fences: look only, the ground stays open. */
  | { kind: "farm"; poly: Vec2[] };

export type LandmarkStyle =
  | "keep" | "church" | "chapel" | "hall" | "portal" | "spire" | "watchtower" | "lighthouse" | "ziggurat" | "altar"
  | "mine" | "ruin" | "grave" | "pier" | "logs" | "stones" | "brazier" | "tent" | "post" | "statue" | "hut";

/** Who built a place: picks its houses (human kit, orc and ogre huts, troll huts, goblin shacks). */
export type Culture = "human" | "orc" | "troll" | "goblin" | "dwarf";

/** Hand-made battlefield (public/data/battlesites/<settlement id>.json). */
export interface BattleSiteDef {
  id: Id;
  name: string;
  size: Vec2;
  features: SiteFeature[];
  /** A great town (stone houses, slate roofs) rather than a village. */
  town?: boolean;
  /** The subregion's terrain, for the look of the ground (rock colour, grass). */
  terrain?: Id;
  /** The zone it lies in (lower-case name, e.g. "westfall"): picks the look of the land. */
  look?: string;
  culture?: Culture;
  /** A painted top-down picture stretched over the field (paths under public/), with its tree crowns. */
  painted?: { map: string; canopy?: string };
  /** The ground traced from that picture: one character per cell (see RASTER). Replaces the features' ground. */
  raster?: { cell: number; rows: string[] };
}

const RASTER: Record<string, Ground> = { ".": "open", r: "road", f: "forest", W: "water", B: "building", R: "rock" };

export const CELL = 4;
/** Half the width of a gate in a town wall, metres. */
export const GATE_HALF_WIDTH = 7;
/** Half the width of a bridge deck, metres. */
export const BRIDGE_HALF_WIDTH = 4.5;

export interface Field {
  site: BattleSiteDef;
  cols: number;
  rows: number;
  ground: Ground[];
  height: Float32Array;
  /** 1 for cells inside a town's walls: only the town's defender may deploy there. */
  walled: Uint8Array;
}

/** Movement cost per cell. Infinity = impassable. */
export const MOVE_COST: Record<Ground, number> = {
  open: 1, road: 0.8, forest: 1.7, hill: 1.3, ford: 2.6, bridge: 1, water: Infinity, building: Infinity, rock: Infinity, wall: Infinity,
};

export const GROUND_NAME: Record<Ground, string> = {
  open: "otwarty teren", road: "droga", forest: "las", hill: "wzgórze", ford: "bród", bridge: "most", water: "rzeka", building: "zabudowa", rock: "skały", wall: "mury",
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
const distRing = (p: Vec2, poly: Vec2[]) => distPath(p, [...poly, poly[0]]);
export const inPoly = (p: Vec2, poly: Vec2[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inBox = (p: Vec2, f: { at: Vec2; size: Vec2; rot?: number }, margin = 0) => {
  const c = Math.cos(-(f.rot ?? 0)), s = Math.sin(-(f.rot ?? 0));
  const dx = p[0] - f.at[0], dy = p[1] - f.at[1];
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= f.size[0] / 2 + margin && Math.abs(ly) <= f.size[1] / 2 + margin;
};

/**
 * A cell counts as built over when a house (with its eaves) comes within this many metres of the
 * cell's middle: companies then go round the house, between the houses, instead of brushing its walls.
 */
export const CELL_HOUSE_MARGIN = 1;

/** Height of the ground at a point (smooth hills). Used for the line of sight bonus and by the 3D view. */
export function siteHeight(site: BattleSiteDef, p: Vec2): number {
  let h = 0;
  for (const f of site.features) {
    if (f.kind === "hill") {
      const d = Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) / f.r;
      if (d < 1) h += f.h * (0.5 + 0.5 * Math.cos(Math.PI * d));
    } else if (f.kind === "ridge") h = Math.max(h, ridgeHeight(f, p));
  }
  return h;
}

/** The point of a line nearest to p. */
const nearestOnPath = (p: Vec2, path: Vec2[]): Vec2 => {
  let best: Vec2 = path[0], bd = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const q: Vec2 = [a[0] + t * dx, a[1] + t * dy];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
};

/** How deep in a pass a point lies: 1 in its middle, 0 outside it. A pass cuts right across the ridge. */
export function inPass(f: { path: Vec2[]; width: number; passes?: Vec2[] }, p: Vec2) {
  if (!f.passes?.length) return 0;
  const on = nearestOnPath(p, f.path);
  let k = 0;
  for (const q of f.passes) {
    const d = Math.hypot(on[0] - q[0], on[1] - q[1]) / passRadius(f);
    if (d < 1) k = Math.max(k, 0.5 + 0.5 * Math.cos(Math.PI * d));
  }
  return k;
}
/** Half the width of a pass, metres: wide enough for a company in column, not for a battle line. */
const passRadius = (f: { width: number }) => Math.max(14, f.width * 0.32);

/** A ridge: a bell across it, peaks and saddles along it, crags on the crest; a pass is a deep saddle. */
function ridgeHeight(f: { path: Vec2[]; width: number; h: number; passes?: Vec2[] }, p: Vec2) {
  const d = distPath(p, f.path) / (f.width / 2);
  if (d >= 1) return 0;
  const along = 0.72 + 0.28 * Math.sin(p[0] * 0.031 + p[1] * 0.017) * Math.sin(p[0] * 0.013 + 1.7);
  const crag = 1 + 0.12 * Math.sin(p[0] * 0.21 + p[1] * 0.13) * Math.sin(p[1] * 0.19 - p[0] * 0.07) * (1 - d);
  const saddle = 1 - 0.72 * inPass(f, p);
  return f.h * along * crag * saddle * (0.5 + 0.5 * Math.cos(Math.PI * d)) ** 1.25;
}

/** Is a point inside a town's walls? */
export function insideWalls(site: BattleSiteDef, p: Vec2) {
  return site.features.some((f) => f.kind === "walls" && inPoly(p, f.poly) && distRing(p, f.poly) >= f.width / 2);
}

/** Ground type at a point; later features win (a bridge over a river, a road through a forest). */
export function siteGround(site: BattleSiteDef, p: Vec2): Ground {
  let g: Ground = "open";
  if (site.raster) {
    const { cell, rows } = site.raster;
    const row = rows[Math.min(rows.length - 1, Math.max(0, Math.floor(p[1] / cell)))];
    g = RASTER[row[Math.min(row.length - 1, Math.max(0, Math.floor(p[0] / cell)))]] ?? "open";
  }
  for (const f of site.features) {
    switch (f.kind) {
      case "forest": if (inPoly(p, f.poly)) g = "forest"; break;
      case "hill": if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r * 0.7 && g === "open") g = "hill"; break;
      case "ridge": {
        // The steep crest of a high ridge is rock; its flanks are hillside.
        const d = distPath(p, f.path) / (f.width / 2);
        // Through a pass the crest is only a steep slope: armies cross it there and nowhere else.
        if (d < 0.42 && f.h >= 18 && inPass(f, p) < 0.35) g = "rock";
        else if (d < 0.8 && (g === "open" || g === "forest")) g = g === "forest" ? "forest" : "hill";
        break;
      }
      case "river": if (distPath(p, f.path) < f.width / 2) g = "water"; break;
      case "sea": if (inPoly(p, f.poly)) g = "water"; break;
      case "road": if (distPath(p, f.path) < f.width / 2 && g !== "water") g = "road"; break;
      case "bridge": {
        // The deck follows the road over the river: as wide as the bridge, not a disc.
        const roads = site.features.filter((r) => r.kind === "road") as { path: Vec2[] }[];
        const onRoad = !roads.length || roads.some((r) => distPath(p, r.path) < BRIDGE_HALF_WIDTH);
        if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r && onRoad) g = "bridge";
        break;
      }
      case "ford": if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r && g === "water") g = "ford"; break;
      case "walls": {
        if (distRing(p, f.poly) < f.width / 2) g = f.gates.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < GATE_HALF_WIDTH) ? "road" : "wall";
        break;
      }
      case "building": if (inBox(p, f)) g = "building"; break;
    }
  }
  return g;
}

export function buildField(site: BattleSiteDef): Field {
  const cols = Math.ceil(site.size[0] / CELL), rows = Math.ceil(site.size[1] / CELL);
  const ground: Ground[] = new Array(cols * rows);
  const height = new Float32Array(cols * rows);
  const walled = new Uint8Array(cols * rows);
  const buildings = site.features.filter((f): f is Extract<SiteFeature, { kind: "building" }> => f.kind === "building");
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const p: Vec2 = [(c + 0.5) * CELL, (r + 0.5) * CELL];
    const g = siteGround(site, p);
    ground[r * cols + c] = MOVE_COST[g] < Infinity && buildings.some((f) => inBox(p, f, CELL_HOUSE_MARGIN)) ? "building" : g;
    height[r * cols + c] = siteHeight(site, p);
    walled[r * cols + c] = insideWalls(site, p) ? 1 : 0;
  }
  return { site, cols, rows, ground, height, walled };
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
export function generateSite(id: Id, name: string, terrain: Id, hasRoad = true, houses = 10, look?: string): BattleSiteDef {
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) % 100003;
  const W = 360, H = 248;
  const rnd = (() => { let i = 0; return () => hash(i++, seed % 997, seed); })();
  const features: SiteFeature[] = [];
  // The zone shapes the land too: open golden plains in Westfall, no woods in the burnt and blasted lands, jungle in Stranglethorn.
  const zone = look ?? "";
  const bare = zone === "burning steppes" || zone === "blasted lands" || zone === "deadwind pass" || terrain === "volcanic";
  const lava = zone === "burning steppes" || terrain === "volcanic";
  const forestShare = bare ? 0 : zone === "westfall" ? 1 : terrain === "forest" || terrain === "jungle" ? 6 : terrain === "marsh" ? 3 : terrain === "hills" || terrain === "mountains" ? 2 : 1;
  // Relief by terrain: mountain lands get ridges along the north and south edges (the armies meet
  // in the valley between them), hill lands one lower ridge and many rolling hills.
  const mountains = terrain === "peaks" || terrain === "mountains" || terrain === "volcanic";
  const highland = terrain === "hills" || terrain === "redridge" || terrain === "barren" || terrain === "blasted";
  const hills = mountains ? 3 : highland ? 6 : terrain === "plains" || terrain === "farmland" ? 1 : 2;
  for (let i = 0; i < hills; i++) {
    const big = highland && i < 2;
    features.push({ kind: "hill", at: [40 + rnd() * (W - 80), 30 + rnd() * (H - 60)], r: (big ? 40 : 22) + rnd() * 30, h: (big ? 10 : 5) + rnd() * (big ? 12 : 9) });
  }
  for (let i = 0; i < forestShare; i++) {
    const cx = 20 + rnd() * (W - 40), cy = 20 + rnd() * (H - 40), r = 18 + rnd() * 26;
    const poly: Vec2[] = [];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, rr = r * (0.7 + rnd() * 0.5); poly.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]); }
    features.push({ kind: "forest", poly });
  }
  const ridges: { path: Vec2[]; width: number; h: number }[] = [];
  const edges = mountains ? [0, 1] : highland ? [rnd() < 0.5 ? 0 : 1] : [];
  for (const e of edges) {
    const y0 = e === 0 ? 4 + rnd() * 14 : H - 4 - rnd() * 14;
    const path: Vec2[] = [];
    for (let k = 0; k <= 6; k++) path.push([-140 + k * ((W + 280) / 6), y0 + (rnd() - 0.5) * 30]);
    const r = { path, width: (mountains ? 70 : 56) + rnd() * 20, h: mountains ? 34 + rnd() * 22 : 18 + rnd() * 9 };
    ridges.push(r);
    features.push({ kind: "ridge", ...r });
  }
  if (rnd() < (lava ? 0.75 : 0.45) || terrain === "marsh") {
    const x0 = 90 + rnd() * 180;
    const path: Vec2[] = [[x0, -2], [x0 + (rnd() - 0.5) * 90, H * 0.5], [x0 + (rnd() - 0.5) * 110, H + 2]];
    features.push({ kind: "river", path, width: (lava ? 8 : 10) + rnd() * 5, lava });
    // Lava has no ford: only the bridge crosses it.
    if (!lava) features.push({ kind: "ford", at: path[1], r: 12 });
  }
  // Pools: black water in the swamps, lava in the burning lands. Short, wide "rivers" that nobody wades.
  const pools = lava ? 3 : terrain === "marsh" ? 5 : 0;
  for (let i = 0; i < pools; i++) {
    const at: Vec2 = [30 + rnd() * (W - 60), 24 + rnd() * (H - 48)];
    if (Math.abs(at[0] - W / 2) < 40 && Math.abs(at[1] - H / 2) < 30) continue;
    // A crooked pool: a short bent line, so its shore is not a neat capsule.
    const a = rnd() * Math.PI, len = 6 + rnd() * 10;
    const path: Vec2[] = [];
    for (let k = -1.5; k <= 1.5; k++) {
      const b = a + (rnd() - 0.5) * 1.6;
      path.push([at[0] + Math.cos(b) * len * k * 0.7 + (rnd() - 0.5) * 6, at[1] + Math.sin(b) * len * k * 0.7 + (rnd() - 0.5) * 6]);
    }
    features.push({ kind: "river", path, width: 7 + rnd() * 8, lava });
  }
  const road: Vec2[] = [[-2, H * (0.4 + rnd() * 0.2)], [W / 2, H / 2], [W + 2, H * (0.4 + rnd() * 0.2)]];
  if (hasRoad) features.push({ kind: "road", path: road, width: 7 });
  // In the mountains a spur often runs down from one of the edge ridges across the valley: the road
  // crosses it by a pass, and the way round lies beyond the spur's foot.
  if (mountains && ridges.length && rnd() < 0.6) {
    const north = ridges[0].path[0][1] < H / 2;
    const x0 = W * (0.36 + rnd() * 0.28), lean = (rnd() - 0.5) * 40;
    const foot = H * (0.6 + rnd() * 0.08);
    const path: Vec2[] = north ? [[x0 - lean, -30], [x0, H * 0.3], [x0 + lean * 0.5, foot]] : [[x0 - lean, H + 30], [x0, H * 0.7], [x0 + lean * 0.5, H - foot]];
    // The pass lies where the road meets the spur (or halfway along it where there is no road).
    const along = (y: number): Vec2 => {
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]];
        if ((y - a[1]) * (y - b[1]) <= 0) { const t = (y - a[1]) / (b[1] - a[1] || 1); return [a[0] + (b[0] - a[0]) * t, y]; }
      }
      return path[1];
    };
    let pass = along(H * (north ? 0.3 : 0.7));
    if (hasRoad) {
      let bd = Infinity;
      for (let i = 1; i < road.length; i++) for (let k = 0; k <= 60; k++) {
        const t = k / 60, q: Vec2 = [road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t, road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t];
        const d = distPath(q, path);
        if (d < bd) { bd = d; pass = q; }
      }
    }
    const spur = { path, width: 44 + rnd() * 10, h: 26 + rnd() * 12, passes: [pass] };
    ridges.push(spur);
    features.push({ kind: "ridge", ...spur });
  }
  const river = features.find((f) => f.kind === "river" && f.path[0][1] < 0) as { path: Vec2[]; width: number } | undefined;
  // Where the road meets the river there is a bridge.
  if (hasRoad && river) {
    let best: Vec2 | null = null, bd = Infinity;
    for (let i = 1; i < road.length; i++) for (let k = 0; k <= 60; k++) {
      const t = k / 60, p: Vec2 = [road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t, road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t];
      const d = distPath(p, river.path);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd < river.width) features.push({ kind: "bridge", at: best, r: river.width / 2 + 4 });
  }
  // The village: houses along the road near the middle, clear of the road, the river and each other.
  const built: { at: Vec2; r: number }[] = [];
  // Houses and fields want level ground: not more than a metre and a half of fall across a house, four across a field.
  const relief = { features } as BattleSiteDef;
  const level = (pts: Vec2[], fall = 1.5) => { const hs = pts.map((q) => siteHeight(relief, q)); return Math.max(...hs) - Math.min(...hs) < fall; };
  const near = (p: Vec2, d: number) => built.some((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < b.r + d);
  for (let tries = 0; built.length < houses && tries < houses * 40; tries++) {
    const spread = 40 + built.length * 6;
    const p: Vec2 = [W / 2 + (rnd() - 0.5) * 2 * spread, H / 2 + (rnd() - 0.5) * 1.4 * spread];
    const dRoad = hasRoad ? distPath(p, road) : 99;
    if (dRoad < 10 || dRoad > 40) continue;
    if (features.some((f) => f.kind === "river" && distPath(p, f.path) < f.width / 2 + 10)) continue;
    if (features.some((f) => f.kind === "forest" && inPoly(p, f.poly))) continue;
    if (ridges.some((r) => distPath(p, r.path) < r.width * 0.45)) continue;
    const w = 8 + rnd() * 5, d = 6 + rnd() * 2.5;
    if (near(p, Math.max(w, d) * 0.6 + 4)) continue;
    const e = Math.max(w, d) * 0.6;
    if (!level([p, [p[0] - e, p[1] - e], [p[0] + e, p[1] - e], [p[0] - e, p[1] + e], [p[0] + e, p[1] + e]])) continue;
    // Houses face the road: their long side runs along it.
    const seg = road[p[0] < W / 2 ? 0 : 1], seg2 = road[p[0] < W / 2 ? 1 : 2];
    const rot = -Math.atan2(seg2[1] - seg[1], seg2[0] - seg[0]) + (rnd() - 0.5) * 0.25;
    features.push({ kind: "building", at: p, size: [w, d], rot });
    built.push({ at: p, r: Math.max(w, d) * 0.6 });
  }
  // Fields around the village on open farmland.
  const farms = bare ? 0 : zone === "westfall" ? 5 : terrain === "plains" || terrain === "farmland" || terrain === "hills" ? 2 : 0;
  for (let i = 0; i < farms; i++) {
    const cx = W / 2 + (rnd() < 0.5 ? -1 : 1) * (70 + rnd() * 60), cy = H / 2 + (rnd() < 0.5 ? -1 : 1) * (40 + rnd() * 30);
    const fw = 30 + rnd() * 25, fh = 20 + rnd() * 18;
    const poly: Vec2[] = [[cx - fw, cy - fh], [cx + fw, cy - fh], [cx + fw, cy + fh], [cx - fw, cy + fh]];
    if (river && poly.some((q) => distPath(q, river.path) < river.width)) continue;
    if (hasRoad && poly.some((q) => distPath(q, road) < 8)) continue;
    if (ridges.some((r) => poly.some((q) => distPath(q, r.path) < r.width * 0.55))) continue;
    if (!level([[cx, cy], ...poly], 4)) continue;
    if (features.some((f) => f.kind === "farm" && Math.abs(f.poly[0][0] + f.poly[2][0] - 2 * cx) < f.poly[2][0] - f.poly[0][0] + 2 * fw && Math.abs(f.poly[0][1] + f.poly[2][1] - 2 * cy) < f.poly[2][1] - f.poly[0][1] + 2 * fh)) continue;
    features.push({ kind: "farm", poly });
  }
  return { id, name, size: [W, H], features, town: houses >= 16, terrain, ...(look ? { look } : {}) };
}
