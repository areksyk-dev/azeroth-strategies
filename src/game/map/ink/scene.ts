import type { Id, Vec2, WorldDef } from "../../../core/data/types";
import { bbox, edgeOwners, regionLabelPoint, regionRings } from "../../../core/geo/geometry";
import { climateOf, landmarksOf, PLACE_WIDTH, slug, type Climate, type Weighted } from "./styles";

/**
 * Everything on the engraved map that does not depend on the zoom: what lies where, the places and
 * their names. Pure data, so it runs in the painter's worker and in tests. Plants and mountains are
 * not listed: `stampsIn` answers for any rectangle and always gives the same ones for the same
 * spot, so neighbouring tiles and different zooms agree.
 */

/** World units per cell of the ground raster. */
const CELL = 4;
const ROAD = 1, WATER = 2, PLACE = 4, MOUNTAIN = 8, FIELD = 16, LAVA = 32;

export type Box = [x0: number, y0: number, x1: number, y1: number];
export interface Sprite { w: number; h: number; anchor: number }
/** A drawing standing at (x, y) = the middle of its foot, `w` world units wide. */
export interface Stamp { name: string; x: number; y: number; w: number; flip: boolean; alpha: number }
export interface Line { points: Vec2[]; box: Box; kind: string; width: number }
export interface Shape { rings: Vec2[][]; box: Box; kind: string }
export interface Parcel { x: number; y: number; w: number; h: number; angle: number; tone: number }
export interface Lettering { text: string; x: number; y: number; size: number; style: "primary" | "place" | "water" | "land"; }

export interface Scene {
  origin: Vec2;
  size: Vec2;
  /** `own`: drawn by an atlas of its own; the painter leaves it open and only colours the ground under its edge. */
  regions: { rings: Vec2[][]; box: Box; climate: Climate; own: boolean }[];
  coast: Vec2[][];
  roads: Line[];
  rivers: Line[];
  lakes: Shape[];
  seas: Shape[];
  ridges: Line[];
  bridges: { x: number; y: number; angle: number; length: number }[];
  parcels: Parcel[];
  places: (Stamp & { id: Id; kind: Id })[];
  letters: Lettering[];
  regionAt(x: number, y: number): number;
  /** The look of a spot; near a border it may be the neighbour's. */
  climateAt(x: number, y: number): Climate | null;
  stampsIn(box: Box): { floor: Stamp[]; peaks: Stamp[]; stands: Stamp[] };
}

const hash = (a: number, b: number, c: number) => {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise with an even spread of values, 0 to 1. */
function noise(x: number, y: number, scale: number, seed: number) {
  const at = (s: number, k: number) => {
    const gx = Math.floor(x / s), gy = Math.floor(y / s);
    let fx = x / s - gx, fy = y / s - gy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const top = hash(gx, gy, k) * (1 - fx) + hash(gx + 1, gy, k) * fx;
    return top * (1 - fy) + (hash(gx, gy + 1, k) * (1 - fx) + hash(gx + 1, gy + 1, k) * fx) * fy;
  };
  const v = at(scale, seed) * .68 + at(scale * .42, seed + 1) * .32;
  const t = Math.min(1, Math.max(0, (v - .14) / .72));
  return t * t * (3 - 2 * t);
}
/** Nature knows no straight borders: shores and the edges of climates bend by this much at a spot. */
const bend = (x: number, y: number, scale: number, by: number, seed: number): Vec2 =>
  [x + (noise(x, y, scale, seed) - .5) * by, y + (noise(x, y, scale, seed + 5) - .5) * by];
export const shoreBend = ([x, y]: Vec2): Vec2 => {
  const [a, b] = bend(x, y, 62, 17, 301);
  return bend(a, b, 21, 7, 311);
};
const pick = (list: Weighted, r: number) => {
  let total = 0;
  for (const [, w] of list) total += w;
  for (const [name, w] of list) if ((r -= w / total) < 0) return name;
  return list[list.length - 1][0];
};
const textHash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const grow = ([a, b, c, d]: Box, m: number): Box => [a - m, b - m, c + m, d + m];
export const overlap = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** `lettered`: areas with an atlas of their own (Elwynn and its two followers), left open here. */
export function buildScene(world: WorldDef, sprites: Record<string, Sprite>, lettered: ReadonlySet<Id>): Scene {
  const [ox, oy] = world.origin ?? [0, 0];
  const cols = Math.ceil(world.size[0] / CELL) + 1, rows = Math.ceil(world.size[1] / CELL) + 1;
  const owner = new Int16Array(cols * rows).fill(-1);
  const flags = new Uint8Array(cols * rows);

  const fill = (rings: Vec2[][], put: (cell: number) => void) => {
    const edges = rings.flatMap((ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]] as const)).filter(([a, b]) => a[1] !== b[1]);
    if (!edges.length) return;
    const [, y0, , y1] = bbox(rings.flat());
    for (let r = Math.max(0, Math.floor((y0 - oy) / CELL)); r <= Math.min(rows - 1, Math.ceil((y1 - oy) / CELL)); r++) {
      const y = oy + (r + .5) * CELL;
      const xs = edges.filter(([a, b]) => a[1] <= y !== b[1] <= y).map(([a, b]) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])).sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let c = Math.max(0, Math.round((xs[i] - ox) / CELL)); c < Math.min(cols, Math.round((xs[i + 1] - ox) / CELL)); c++) put(r * cols + c);
      }
    }
  };
  const disc = (x: number, y: number, rx: number, ry: number, flag: number) => {
    for (let r = Math.max(0, Math.floor((y - ry - oy) / CELL)); r <= Math.min(rows - 1, Math.floor((y + ry - oy) / CELL)); r++) {
      const dy = (oy + (r + .5) * CELL - y) / ry;
      if (dy * dy > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      for (let c = Math.max(0, Math.round((x - half - ox) / CELL)); c < Math.min(cols, Math.round((x + half - ox) / CELL)); c++) flags[r * cols + c] |= flag;
    }
  };
  const trail = (points: Vec2[], radius: number, flag: number) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / CELL));
      for (let k = 0; k <= n; k++) disc(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, radius, radius, flag);
    }
  };
  const cellAt = (x: number, y: number) => {
    const c = Math.floor((x - ox) / CELL), r = Math.floor((y - oy) / CELL);
    return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c;
  };
  const regionAt = (x: number, y: number) => { const i = cellAt(x, y); return i < 0 ? -1 : owner[i]; };
  const climateAt = (x: number, y: number) => {
    const here = regionAt(x, y);
    if (here < 0) return null;
    const near = regionAt(...bend(x, y, 74, 88, 401));
    return regions[near < 0 ? here : near].climate;
  };
  const flagAt = (x: number, y: number) => { const i = cellAt(x, y); return i < 0 ? 0 : flags[i]; };

  // The three older atlases keep the outline they were drawn for: their corners stay where they are.
  const own = (area: Id | undefined) => lettered.has(area ?? "");
  const spot = ([x, y]: Vec2) => `${x},${y}`;
  const still = new Set(world.regions.filter((r) => own(r.area)).flatMap((r) => regionRings(world, r).flat().map(spot)));
  /** The outline in short steps, each bent; the same line drawn from either side comes out the same. */
  const roughen = (a: Vec2, b: Vec2, step = 13): Vec2[] => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)), ka = still.has(spot(a)) ? 0 : 1, kb = still.has(spot(b)) ? 0 : 1;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, k = ka + (kb - ka) * t, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const [bx, by] = shoreBend([x, y]);
      return [x + (bx - x) * k, y + (by - y) * k];
    });
  };
  const roughRing = (ring: Vec2[]) => ring.flatMap((p, i) => roughen(p, ring[(i + 1) % ring.length]).slice(0, -1));

  const regions = world.regions.map((region, index) => {
    const rings = regionRings(world, region).filter((r) => r.length > 2);
    const shown = rings.map(roughRing);
    for (const ring of shown) fill([ring], (i) => { owner[i] = index; });
    return { rings: shown, box: bbox(shown.flat()) as Box, climate: climateOf(region.area, region.terrain), own: own(region.area) };
  });
  const coast: Vec2[][] = [];
  const shore = (from: Vec2, to: Vec2) => {
    // Two lands may touch along a border whose points differ, and a bay is cut wider than its mouth:
    // only a line with land on one side and sea on the other is a shore.
    const points = roughen(from, to);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l * 9, ny = (a[0] - b[0]) / l * 9;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      const one = regionAt(x + nx, y + ny), two = regionAt(x - nx, y - ny);
      if (one < 0 === two < 0 || regions[Math.max(one, two)].own) continue;
      // A crack narrower than this between two lands is no water, only outlines that do not quite meet.
      const side = one < 0 ? 2.4 : -2.4;
      if (regionAt(x + nx * side, y + ny * side) < 0) coast.push([a, b]);
    }
  };
  const lines = (list: { points: Vec2[]; kind: string; width: number }[]): Line[] => list.map((l) => ({ ...l, box: grow(bbox(l.points) as Box, l.width + 4) }));
  const features = world.features ?? [];
  const roads = lines(world.roads.filter((r) => r.kind !== "sea").map((r) => ({ points: r.points, kind: r.kind, width: r.kind === "highway" ? 6.7 : r.kind === "track" ? 3.3 : 4.8 })));
  const rivers = lines(features.filter((f) => f.width && (f.kind === "river" || f.kind === "lava")).map((f) => ({ points: f.points, kind: f.kind, width: f.width! })));
  const ridges = lines(features.filter((f) => f.kind === "ridge").map((f) => ({ points: f.points, kind: f.kind, width: 10 })));
  const shapes = (kinds: string[]): Shape[] => features.filter((f) => !f.width && kinds.includes(f.kind)).map((f) => {
    const rings = [f.points, ...(f.holes ?? [])];
    return { rings, box: bbox(f.points) as Box, kind: f.kind };
  });
  const lakes = shapes(["lake", "lava"]), seas = shapes(["sea"]).map((s) => ({ ...s, rings: s.rings.map(roughRing) }));
  for (const f of features) if (f.kind === "mountains") {
    if (f.width) trail(f.points, f.width / 2, MOUNTAIN);
    else fill([f.points], (i) => { flags[i] |= MOUNTAIN; });
  }
  for (const s of [...lakes, ...seas]) {
    fill(s.rings, (i) => { flags[i] |= s.kind === "lava" ? LAVA | WATER : WATER; });
    for (const ring of s.rings) trail([...ring, ring[0]], 5, WATER);
  }
  for (const s of seas) fill(s.rings, (i) => { owner[i] = -1; });
  for (const [key, owners] of edgeOwners(world)) if (owners.length === 1) {
    const [a, b] = key.split("|").map((id) => world.vertices[id]);
    if (a && b) shore(a, b);
  }
  for (const f of features) if (f.kind === "sea") f.points.forEach((p, i) => shore(p, f.points[(i + 1) % f.points.length]));
  for (const r of roads) trail(r.points, r.width / 2 + 3, ROAD);
  for (const r of rivers) trail(r.points, r.width / 2 + 3.5, WATER);

  // Bridges where a road crosses a river.
  const bridges: Scene["bridges"] = [];
  for (const road of roads) for (const river of rivers) if (overlap(road.box, river.box)) {
    for (let i = 1; i < road.points.length; i++) for (let k = 1; k < river.points.length; k++) {
      const [a, b] = [road.points[i - 1], road.points[i]], [c, d] = [river.points[k - 1], river.points[k]];
      const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], cross = rx * sy - ry * sx;
      if (!cross) continue;
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / cross, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / cross;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = a[0] + rx * t, y = a[1] + ry * t;
      if (bridges.some((o) => Math.hypot(o.x - x, o.y - y) < 14)) continue;
      const slant = Math.min(2, Math.hypot(rx, ry) * Math.hypot(sx, sy) / Math.abs(cross));
      bridges.push({ x, y, angle: Math.atan2(ry, rx), length: river.width * slant + 5 });
    }
  }

  // Places: each gets a drawing that differs from its neighbours'.
  const regionOf = new Map(world.regions.map((r, i) => [r.id, i]));
  const places: Scene["places"] = [];
  const has = (name: string) => name in sprites;
  const order: Record<string, number> = { capital: 0, major_site: 1, village: 2, crossroads: 9 };
  for (const s of [...world.settlements].sort((a, b) => (order[a.kind] ?? 5) - (order[b.kind] ?? 5))) {
    const region = world.regions[regionOf.get(s.region) ?? 0];
    const options = landmarksOf(s, region.area, has);
    const near = places.map((p) => [Math.hypot(p.x - s.pos[0], p.y - s.pos[1]), p] as const).sort((a, b) => a[0] - b[0]).slice(0, 3);
    const seed = Math.abs(textHash(s.id));
    const name = options.map((_, i) => options[(seed + i) % options.length]).find((o) => !near.some(([, p]) => p.name === o)) ?? options[seed % options.length];
    let w = PLACE_WIDTH[s.kind] ?? 46;
    for (const other of world.settlements) if (other !== s && other.kind !== "crossroads") {
      const d = Math.hypot(other.pos[0] - s.pos[0], other.pos[1] - s.pos[1]);
      w = Math.min(w, Math.max(26, d * (s.kind === "capital" ? 1.5 : other.kind === "capital" ? .55 : .86)));
    }
    const sprite = sprites[name];
    if (sprite && sprite.h > sprite.w * .95 && s.kind !== "capital") w *= .84;
    const h = sprite ? w * sprite.h / sprite.w : w;
    // The road reaches the middle of the drawing, not its foot.
    if (!own(region.area)) places.push({ id: s.id, kind: s.kind, name, x: s.pos[0], y: s.pos[1] + h * .34, w, flip: false, alpha: 1 });
    if (s.kind === "crossroads") disc(s.pos[0], s.pos[1], 9, 7, PLACE);
    else disc(s.pos[0], s.pos[1], w * .56, h * .5 + 2, PLACE);
  }

  // Ploughed strips round farms and over farmland.
  const parcels: Parcel[] = [];
  const clear = (x: number, y: number, w: number, h: number) => {
    const region = regionAt(x, y);
    if (region < 0) return false;
    for (let i = 0; i <= 4; i++) for (let k = 0; k <= 3; k++) {
      const px = x + (i / 4 - .5) * w, py = y + (k / 3 - .5) * h;
      if (regionAt(px, py) < 0 || flagAt(px, py) & (ROAD | WATER | PLACE | MOUNTAIN | FIELD)) return false;
    }
    return true;
  };
  const sow = (x: number, y: number, seed: number) => {
    const w = 20 + hash(seed, 1, 5) * 20, h = 14 + hash(seed, 2, 5) * 12;
    if (!clear(x, y, w + 4, h + 4)) return;
    if (!regions[regionAt(x, y)].own) parcels.push({ x, y, w, h, angle: (hash(seed, 3, 5) - .5) * .34, tone: Math.floor(hash(seed, 4, 5) * 4) });
    disc(x, y, w * .56, h * .62, FIELD);
  };
  for (const s of world.settlements) if (s.kind === "farm") {
    const region = regions[regionOf.get(s.region) ?? 0];
    if (region.climate.massif === "_snow" || region.climate.massif === "_ash" && !region.climate.fields) continue;
    for (let i = 0; i < 14; i++) {
      const seed = textHash(s.id) + i * 7, a = i / 14 * Math.PI * 2 + hash(seed, 0, 6);
      const d = 38 + hash(seed, 1, 6) * 34;
      sow(s.pos[0] + Math.cos(a) * d * 1.15, s.pos[1] + Math.sin(a) * d, seed);
    }
  }
  regions.forEach((region, index) => {
    if (!region.climate.fields) return;
    const [x0, y0, x1, y1] = region.box;
    for (let gx = Math.floor(x0 / 42); gx <= x1 / 42; gx++) for (let gy = Math.floor(y0 / 30); gy <= y1 / 30; gy++) {
      if (hash(gx, gy, 71) > .62) continue;
      const x = (gx + .3 + hash(gx, gy, 72) * .4) * 42, y = (gy + .3 + hash(gx, gy, 73) * .4) * 30;
      if (regionAt(x, y) === index) sow(x, y, gx * 7919 + gy);
    }
  });

  // --- names -------------------------------------------------------------------------------------
  const letters: Lettering[] = [];
  const taken: Box[] = places.filter((p) => p.kind !== "crossroads").map((p) => {
    const s = sprites[p.name], h = s ? p.w * s.h / s.w : p.w;
    return [p.x - p.w * .4, p.y - h * .85, p.x + p.w * .4, p.y];
  });
  const letter = (text: string, size: number, style: Lettering["style"], spots: Vec2[], force: boolean) => {
    const w = text.length * size * .52, h = size * 1.1;
    const boxes = spots.map(([x, y]): Box => [x - w / 2, y - h * .8, x + w / 2, y + h * .2]);
    const free = boxes.findIndex((b) => !taken.some((t) => overlap(t, b)));
    if (free < 0 && !force) return;
    const at = Math.max(0, free);
    taken.push(boxes[at]);
    letters.push({ text, x: spots[at][0], y: spots[at][1], size, style });
  };
  for (const p of places) {
    const s = world.settlements.find((q) => q.id === p.id)!;
    if (s.id.startsWith("s_auto_")) continue;
    const primary = s.kind === "capital" || s.kind === "major_site";
    const size = s.kind === "capital" ? 17 : primary ? 11 : s.kind === "village" || s.kind === "port" ? 9.2 : 8;
    const sprite = sprites[p.name], h = sprite ? p.w * sprite.h / sprite.w : p.w;
    const side = p.w * .42 + s.name.length * size * .26;
    letter(s.name, size, primary ? "primary" : "place", [
      [p.x, p.y + size * 1.05], [p.x, p.y - h * .92], [p.x, p.y + size * 2], [p.x + side, p.y - h * .3], [p.x - side, p.y - h * .3],
      [p.x + side * .7, p.y + size * .9], [p.x - side * .7, p.y + size * .9],
    ], true);
  }
  for (const f of features) if (f.name && f.kind === "lake") {
    if (!f.points.some(([x, y]) => regionAt(x, y) >= 0 && !regions[regionAt(x, y)].own)) continue;
    const [x0, y0, x1, y1] = bbox(f.points);
    letter(f.name, Math.min(9, Math.max(6, (x1 - x0) / f.name.length * 1.5)), "water", [[(x0 + x1) / 2, (y0 + y1) / 2 + 2], [(x0 + x1) / 2, y0 + (y1 - y0) * .3], [(x0 + x1) / 2, y1 + 8]], false);
  }
  world.regions.forEach((region) => {
    if (!region.area || own(region.area)) return;
    const name = slug(region.name);
    if (world.settlements.some((s) => s.region === region.id && (name.startsWith(slug(s.name)) || slug(s.name).startsWith(name)))) return;
    const [x, y] = regionLabelPoint(world, region);
    letter(region.name, 8.2, "land", [[x, y], [x, y - 22], [x, y + 22], [x - 26, y + 10], [x + 26, y - 10], [x, y + 40], [x, y - 40]], false);
  });

  // --- plants, rocks, mountains ------------------------------------------------------------------
  // Every candidate decides alone, from its own spot only.
  const fits = (x: number, y: number, w: number, h: number, bad: number, crown: number) => {
    for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) {
      const px = x + (i / 4 - .5) * w * (k === 3 ? .6 : .92), py = y - k / 3 * h * crown;
      const cell = cellAt(px, py);
      if (cell < 0 || owner[cell] < 0 || flags[cell] & bad) return false;
    }
    return true;
  };
  const aspect = (name: string) => { const s = sprites[name]; return s ? s.h / s.w : .7; };
  const stampsIn = ([x0, y0, x1, y1]: Box) => {
    const floor: Stamp[] = [], peaks: Stamp[] = [], stands: Stamp[] = [];
    const each = (gw: number, gh: number, seed: number, reach: number, down: number, put: (x: number, y: number, r: (k: number) => number, land: Climate, mountain: boolean) => void) => {
      for (let gy = Math.floor((y0 - 8) / gh); gy <= (y1 + down) / gh; gy++) for (let gx = Math.floor((x0 - reach) / gw); gx <= (x1 + reach) / gw; gx++) {
        const r = (k: number) => hash(gx, gy, seed + k);
        const x = (gx + (gy & 1 ? .5 : 0) + .15 + r(1) * .7) * gw, y = (gy + .15 + r(2) * .7) * gh;
        const here = regionAt(x, y);
        if (here < 0 || regions[here].own) continue;
        const climate = climateAt(x + (r(3) - .5) * 20, y + (r(4) - .5) * 20) ?? climateAt(x, y);
        if (climate) put(x, y, r, climate, !!(flagAt(x, y) & MOUNTAIN));
      }
    };
    each(56, 40, 1000, 40, 40, (x, y, r, land) => {
      if (r(5) > .62) return;
      const name = pick(land.floor, r(6)), w = 26 + r(7) * 22;
      if (fits(x, y, w * .7, w * aspect(name) * .7, ROAD | WATER | PLACE | FIELD, 1)) floor.push({ name, x, y, w, flip: r(8) < .5, alpha: .5 });
    });
    each(52, 28, 2000, 90, 90, (x, y, r, land, mountain) => {
      if (r(5) > (mountain ? .94 : land.peaks ?? 0)) return;
      const name = `massif${land.massif}_${r(6) < .55 ? 1 : 2}`;
      const full = (mountain || (land.peaks ?? 0) > .5 ? 108 : 66) * (.8 + r(7) * .5);
      for (const k of [1, .7, .48]) {
        const w = full * k;
        if (!fits(x, y, w * .8, w * aspect(name) * .7, ROAD | WATER | PLACE | FIELD, 1)) continue;
        peaks.push({ name, x, y, w, flip: r(8) < .5, alpha: 1 });
        break;
      }
    });
    each(17, 12.5, 3000, 24, 40, (x, y, r, land, mountain) => {
      const cover = mountain ? land.cover * .3 : land.cover;
      const wood = noise(x, y, 105, 17) * .94;
      if (wood > cover || r(5) > .96 || (wood > cover - .05 && r(9) < .5)) return;
      const name = pick(land.trees, r(6)), full = (name.endsWith("_2") ? 21 : 27) + r(7) * 9;
      for (const k of [1, .72, .52]) {
        const w = full * k;
        if (!fits(x, y, w * .84, w * aspect(name) * .8, ROAD | WATER | PLACE | FIELD, 1)) continue;
        stands.push({ name, x, y, w, flip: r(8) < .5, alpha: 1 });
        break;
      }
    });
    each(40, 32, 4000, 34, 50, (x, y, r, land, mountain) => {
      if (!land.scatter || r(5) > (land.scatterRate ?? .3) || mountain) return;
      const name = pick(land.scatter, r(6));
      const w = (name === "volcano" ? 64 : name === "mesa" || name === "needles" ? 38 : name === "dunes" ? 34 : 24) * (.8 + r(7) * .5);
      if (fits(x, y, w * .84, w * aspect(name) * .8, ROAD | WATER | PLACE | FIELD, 1)) stands.push({ name, x, y, w, flip: r(8) < .5, alpha: 1 });
    });
    // Single trees and bushes soften the edges of woods and roads.
    each(24, 19, 5000, 20, 30, (x, y, r, land, mountain) => {
      if (mountain || r(5) > land.cover * .42) return;
      const name = pick(land.trees, r(6)), w = 11 + r(7) * 6;
      if (fits(x, y, w * .9, w * aspect(name) * .8, ROAD | WATER | PLACE | FIELD, 1)) stands.push({ name, x, y, w, flip: r(8) < .5, alpha: 1 });
    });
    return { floor, peaks: peaks.sort((a, b) => a.y - b.y), stands: stands.sort((a, b) => a.y - b.y) };
  };

  return { origin: [ox, oy], size: world.size, regions, coast, roads, rivers, lakes, seas, ridges, bridges, parcels, places, letters, regionAt, climateAt, stampsIn };
}
