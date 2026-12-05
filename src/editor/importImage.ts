/**
 * Turns a flat-colour map picture into world data.
 *
 * Picture rules (see docs/MAP_IMAGE_FORMAT.md):
 *  - every region one unique flat colour, no antialiasing
 *  - #1E3A5F = sea / impassable (each separate blob becomes its own region)
 *  - #000000 lines = main roads, #808080 lines = local roads
 *  - #FFFFFF dots = settlements
 * Optional CSV "colour,name,terrain[,area]" names regions by colour.
 *
 * Borders are traced on the pixel-corner lattice, so two neighbours see the very
 * same corner points; every border run between two junctions is simplified once
 * (in a canonical direction) and reused by both sides, which keeps vertices shared.
 */
import type { LinkDef, RegionDef, RoadDef, SettlementDef, Vec2, WorldDef } from "../core/data/types";
import { WORLD_SCHEMA_VERSION } from "../core/data/types";
import { autoLinks, slugId } from "./model";

export interface RasterImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface ImportOptions {
  csv?: string;
  /** Douglas–Peucker tolerance in pixels for borders. */
  simplify?: number;
  /** Blobs smaller than this many pixels are merged into a neighbour (stray pixels). */
  minRegionPx?: number;
  worldId?: string;
  worldName?: string;
}

export interface ImportReport {
  regions: number;
  seaRegions: number;
  roads: number;
  settlements: number;
  mergedSpecks: number;
  /** Regions with another region inside them: holes are not supported yet, the inner one overlaps. */
  withHoles: string[];
  /** Colours without a CSV entry (named "Region N"). */
  unnamedColors: string[];
  /** CSV rows whose colour was not found in the picture. */
  unusedCsv: string[];
}

export const SEA_COLOR = 0x1e3a5f;
const MAIN = 1, LOCAL = 2, DOT = 3;

const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

export function parseColorCsv(csv: string): Map<number, { name: string; terrain?: string; area?: string }> {
  const out = new Map<number, { name: string; terrain?: string; area?: string }>();
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    const cells = line.split(/[;,\t]/).map((c) => c.trim());
    const m = /^#?([0-9a-fA-F]{6})$/.exec(cells[0]);
    if (!m) continue; // header or junk
    out.set(parseInt(m[1], 16), { name: cells[1] || "", terrain: cells[2] || undefined, area: cells[3] || undefined });
  }
  return out;
}

function classify(r: number, g: number, b: number): number {
  if (r <= 24 && g <= 24 && b <= 24) return MAIN;
  if (r >= 236 && g >= 236 && b >= 236) return DOT;
  if (Math.abs(r - 128) <= 12 && Math.abs(g - 128) <= 12 && Math.abs(b - 128) <= 12) return LOCAL;
  return 0;
}

export function importImage(img: RasterImage, opts: ImportOptions = {}): { world: WorldDef; report: ImportReport } {
  const W = img.width, H = img.height, N = W * H;
  const eps = opts.simplify ?? 1.2;
  const minPx = opts.minRegionPx ?? 24;
  const csv = opts.csv ? parseColorCsv(opts.csv) : new Map();

  // 1. Classify pixels: overlay kind, or a colour label.
  const overlay = new Uint8Array(N);
  const color = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const r = img.data[i * 4], g = img.data[i * 4 + 1], b = img.data[i * 4 + 2], a = img.data[i * 4 + 3];
    if (a < 128) {
      color[i] = SEA_COLOR; // transparent = outside the world, treat as sea
      continue;
    }
    const k = classify(r, g, b);
    if (k) overlay[i] = k;
    else color[i] = (r << 16) | (g << 8) | b;
  }

  // 2. Pixels under roads and dots take the colour of the nearest region pixel (multi-source BFS).
  fillFromNeighbours(color, W, H);

  // 3. Connected blobs (4-connectivity); tiny blobs merged into their most common neighbour.
  let comp = components(color, W, H);
  let mergedSpecks = 0;
  {
    const size = new Map<number, number>();
    for (let i = 0; i < N; i++) size.set(comp[i], (size.get(comp[i]) ?? 0) + 1);
    const tiny = new Set([...size].filter(([, s]) => s < minPx).map(([c]) => c));
    if (tiny.size) {
      mergedSpecks = tiny.size;
      for (let pass = 0; pass < 6; pass++) {
        let changed = false;
        for (let i = 0; i < N; i++) {
          if (!tiny.has(comp[i])) continue;
          const x = i % W, y = (i / W) | 0;
          const votes = new Map<number, number>();
          for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
            if (j >= 0 && !tiny.has(comp[j])) votes.set(color[j], (votes.get(color[j]) ?? 0) + 1);
          }
          if (votes.size) {
            color[i] = [...votes].sort((p, q) => q[1] - p[1])[0][0];
            changed = true;
          }
        }
        if (!changed) break;
        comp = components(color, W, H);
        const size2 = new Map<number, number>();
        for (let i = 0; i < N; i++) size2.set(comp[i], (size2.get(comp[i]) ?? 0) + 1);
        tiny.clear();
        for (const [c, s] of size2) if (s < minPx) tiny.add(c);
        if (!tiny.size) break;
      }
    }
  }

  // Region per colour (several blobs = several parts); each sea blob its own region.
  const compColor = new Map<number, number>();
  const compSize = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    compColor.set(comp[i], color[i]);
    compSize.set(comp[i], (compSize.get(comp[i]) ?? 0) + 1);
  }
  const compIds = [...compColor.keys()].sort((a, b) => a - b);
  const regionOfComp = new Map<number, number>();
  const regionColor: number[] = [];
  const colorRegion = new Map<number, number>();
  for (const c of compIds) {
    const col = compColor.get(c)!;
    if (col !== SEA_COLOR && colorRegion.has(col)) {
      regionOfComp.set(c, colorRegion.get(col)!);
      continue;
    }
    const ri = regionColor.length;
    regionColor.push(col);
    if (col !== SEA_COLOR) colorRegion.set(col, ri);
    regionOfComp.set(c, ri);
  }

  // 4. Junction corners: where 3+ blobs (or the outside) meet, or diagonal pinches.
  const C = (x: number, y: number) => y * (W + 1) + x;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : comp[y * W + x]);
  const isFixed = (cx: number, cy: number) => {
    const a = at(cx - 1, cy - 1), b = at(cx, cy - 1), c = at(cx - 1, cy), d = at(cx, cy);
    const s = new Set([a, b, c, d]);
    if (s.size >= 3) return true;
    return s.size === 2 && a === d && b === c;
  };

  // 5. Outer contour of every blob on the corner lattice.
  const enclosedComps: number[] = [];
  const loops = new Map<number, number[]>();
  {
    const out = new Map<number, Map<number, number[]>>();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const c = comp[y * W + x];
        let m = out.get(c);
        const add = (from: number, to: number) => {
          if (!m) out.set(c, (m = new Map()));
          const l = m.get(from);
          if (l) l.push(to);
          else m.set(from, [to]);
        };
        if (at(x, y - 1) !== c) add(C(x, y), C(x + 1, y));
        if (at(x + 1, y) !== c) add(C(x + 1, y), C(x + 1, y + 1));
        if (at(x, y + 1) !== c) add(C(x + 1, y + 1), C(x, y + 1));
        if (at(x - 1, y) !== c) add(C(x, y + 1), C(x, y));
      }
    const cx = (k: number) => k % (W + 1), cy = (k: number) => (k / (W + 1)) | 0;
    for (const [c, m] of out) {
      const used = new Set<string>();
      const found: number[][] = [];
      for (const [start, ends] of m) {
        for (const first of ends) {
          if (used.has(`${start}>${first}`)) continue;
          const loop: number[] = [start];
          let prev = start, cur = first;
          used.add(`${start}>${first}`);
          let guard = 0;
          while (cur !== start && guard++ < 4 * N) {
            loop.push(cur);
            const opts2 = (m.get(cur) ?? []).filter((n) => !used.has(`${cur}>${n}`));
            if (!opts2.length) break;
            let next = opts2[0];
            if (opts2.length > 1) {
              // Prefer a right turn (screen coords), then straight, then left.
              const dx = Math.sign(cx(cur) - cx(prev)), dy = Math.sign(cy(cur) - cy(prev));
              const rank = (n: number) => {
                const ex = Math.sign(cx(n) - cx(cur)), ey = Math.sign(cy(n) - cy(cur));
                if (ex === -dy && ey === dx) return 0;
                if (ex === dx && ey === dy) return 1;
                return 2;
              };
              next = opts2.sort((p, q) => rank(p) - rank(q))[0];
            }
            used.add(`${cur}>${next}`);
            prev = cur;
            cur = next;
          }
          found.push(loop);
        }
      }
      const areaOf = (loop: number[]) => {
        let s = 0;
        for (let i = 0; i < loop.length; i++) {
          const p = loop[i], q = loop[(i + 1) % loop.length];
          s += cx(p) * cy(q) - cx(q) * cy(p);
        }
        return Math.abs(s / 2);
      };
      found.sort((p, q) => areaOf(q) - areaOf(p));
      loops.set(c, found[0]);
      if (found.length > 1) {
        // Inner loops are holes: some other blob lies inside this one.
        for (let i = 1; i < found.length; i++) enclosedComps.push(c);
      }
    }
  }

  // 6. Simplify each border run once, shared by both sides.
  const cache = new Map<string, number[]>();
  const pt = (k: number): Vec2 => [k % (W + 1), (k / (W + 1)) | 0];
  const ringFor = (loop: number[]): number[] => {
    const fixedKey = new Set<number>();
    // Drop straight-line corners; keep turns and junctions.
    const n = loop.length;
    const kept: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = pt(loop[(i - 1 + n) % n]), q = pt(loop[i]), r = pt(loop[(i + 1) % n]);
      const fixed = isFixed(q[0], q[1]);
      if (fixed) fixedKey.add(loop[i]);
      const straight = (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) === 0;
      if (fixed || !straight) kept.push(loop[i]);
    }
    if (!kept.length) return [];
    let fixedIdx = kept.map((k, i) => (fixedKey.has(k) ? i : -1)).filter((i) => i >= 0);
    if (!fixedIdx.length) {
      let m = 0;
      for (let i = 1; i < kept.length; i++) if (kept[i] < kept[m]) m = i;
      fixedIdx = [m];
    }
    const ring: number[] = [];
    for (let f = 0; f < fixedIdx.length; f++) {
      const s = fixedIdx[f], e = fixedIdx[(f + 1) % fixedIdx.length];
      const seg: number[] = [];
      for (let i = s; ; i = (i + 1) % kept.length) {
        seg.push(kept[i]);
        if (i === e && seg.length > 1) break;
        if (seg.length > kept.length + 1) break;
      }
      const a = seg[0], b = seg[seg.length - 1];
      const forward = a !== b ? a < b : seg[1] <= seg[seg.length - 2];
      const canon = forward ? seg : [...seg].reverse();
      const key = `${canon[0]},${canon[1]},${canon[canon.length - 2]},${canon[canon.length - 1]},${canon.length}`;
      let simp = cache.get(key);
      if (!simp) {
        simp = douglasPeucker(canon, pt, eps);
        cache.set(key, simp);
      }
      const oriented = forward ? simp : [...simp].reverse();
      ring.push(...oriented.slice(0, -1));
    }
    return ring;
  };

  const vertexId = new Map<number, string>();
  const vertices: Record<string, Vec2> = {};
  const vid = (k: number) => {
    let id = vertexId.get(k);
    if (!id) {
      id = `v${vertexId.size + 1}`;
      vertexId.set(k, id);
      vertices[id] = pt(k);
    }
    return id;
  };

  const parts: string[][][] = regionColor.map(() => []);
  for (const c of compIds) {
    const loop = loops.get(c);
    if (!loop) continue;
    const ring = ringFor(loop).map(vid);
    if (ring.length >= 3) parts[regionOfComp.get(c)!].push(ring);
  }

  // 7. Regions.
  const regions: RegionDef[] = [];
  const unnamed: string[] = [];
  let seaN = 0, landN = 0;
  const areas = new Map<string, string>();
  regionColor.forEach((col, ri) => {
    if (!parts[ri].length) return;
    const isSea = col === SEA_COLOR;
    const meta = isSea ? undefined : csv.get(col);
    let name: string;
    if (isSea) name = `Morze ${++seaN}`;
    else if (meta?.name) name = meta.name;
    else {
      name = `Region ${++landN}`;
      unnamed.push(hex(col));
    }
    let area: string | undefined;
    if (meta?.area) {
      if (!areas.has(meta.area)) areas.set(meta.area, slugId("a_", meta.area, areas.values()));
      area = areas.get(meta.area);
    }
    const id = slugId("r_", name, regions.map((r) => r.id));
    regions.push({ id, name, terrain: isSea ? "sea" : meta?.terrain ?? "plains", area: area ?? (isSea ? "a_sea" : "a_main"), parts: parts[ri] });
  });
  const regionIdByIndex = new Map<number, string>();
  {
    let k = 0;
    regionColor.forEach((_, ri) => {
      if (parts[ri].length) regionIdByIndex.set(ri, regions[k++].id);
    });
  }
  const pixelRegion = (x: number, y: number) => regionIdByIndex.get(regionOfComp.get(comp[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))])!);

  // 8. Settlements: white blobs.
  const settlements: SettlementDef[] = [];
  for (const blob of blobs(overlay, W, H, DOT)) {
    if (blob.length < 4) continue;
    let sx = 0, sy = 0;
    for (const i of blob) {
      sx += i % W;
      sy += (i / W) | 0;
    }
    const pos: Vec2 = [Math.round((sx / blob.length + 0.5) * 10) / 10, Math.round((sy / blob.length + 0.5) * 10) / 10];
    const region = pixelRegion(Math.floor(pos[0]), Math.floor(pos[1]));
    if (!region) continue;
    const n = settlements.length + 1;
    settlements.push({ id: `s_${n}`, name: `Osada ${n}`, kind: blob.length > 120 ? "major_site" : "village", region, pos });
  }

  // 9. Roads: thin each road mask to a 1-px skeleton and trace polylines.
  const roads: RoadDef[] = [];
  for (const [kind, k] of [["main", MAIN], ["local", LOCAL]] as const) {
    const mask = new Uint8Array(N);
    let any = false;
    for (let i = 0; i < N; i++) if (overlay[i] === k) (mask[i] = 1), (any = true);
    if (!any) continue;
    // Dots sitting on a road belong to it, so roads run up to the settlement.
    for (let i = 0; i < N; i++) if (overlay[i] === DOT) mask[i] = 1;
    thin(mask, W, H);
    for (const line of traceSkeleton(mask, W, H)) {
      const pts = douglasPeuckerPts(line.map((i) => [(i % W) + 0.5, ((i / W) | 0) + 0.5] as Vec2), 1.5);
      if (polyLength(pts) < 12) continue;
      roads.push({ id: `road_${roads.length + 1}`, kind, points: pts.map(([x, y]) => [Math.round(x), Math.round(y)]) });
    }
  }

  const areaDefs = [
    { id: "a_main", name: "Obszar główny" },
    { id: "a_sea", name: "Morza i nieprzebyte" },
    ...[...areas].map(([name, id]) => ({ id, name })),
  ].filter((a) => regions.some((r) => r.area === a.id));

  let world: WorldDef = {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: opts.worldId ?? "imported-world",
    name: opts.worldName ?? "Świat z obrazka",
    dataVersion: 1,
    size: [W, H],
    vertices,
    areas: areaDefs,
    regions,
    roads,
    settlements,
    links: [] as LinkDef[],
  };
  world = autoLinks(world);

  const withHoles = [...new Set(enclosedComps)].map((c) => regionIdByIndex.get(regionOfComp.get(c)!) ?? "?");
  const usedColors = new Set(regionColor);
  return {
    world,
    report: {
      regions: regions.length - seaN,
      seaRegions: seaN,
      roads: roads.length,
      settlements: settlements.length,
      mergedSpecks,
      withHoles,
      unnamedColors: unnamed,
      unusedCsv: [...csv.keys()].filter((c) => !usedColors.has(c)).map(hex),
    },
  };
}

function fillFromNeighbours(color: Int32Array, W: number, H: number) {
  const N = W * H;
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) if (color[i] >= 0) queue[tail++] = i;
  while (head < tail) {
    const i = queue[head++];
    const x = i % W, y = (i / W) | 0;
    const ns = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of ns) {
      if (j >= 0 && color[j] < 0) {
        color[j] = color[i];
        queue[tail++] = j;
      }
    }
  }
  for (let i = 0; i < N; i++) if (color[i] < 0) color[i] = SEA_COLOR;
}

function components(color: Int32Array, W: number, H: number): Int32Array {
  const N = W * H;
  const comp = new Int32Array(N).fill(-1);
  const stack = new Int32Array(N);
  let n = 0;
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0) continue;
    let top = 0;
    stack[top++] = s;
    comp[s] = n;
    while (top) {
      const i = stack[--top];
      const x = i % W, y = (i / W) | 0;
      const ns = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of ns) {
        if (j >= 0 && comp[j] < 0 && color[j] === color[i]) {
          comp[j] = n;
          stack[top++] = j;
        }
      }
    }
    n++;
  }
  return comp;
}

function blobs(grid: Uint8Array, W: number, H: number, value: number): number[][] {
  const seen = new Uint8Array(W * H);
  const out: number[][] = [];
  for (let s = 0; s < W * H; s++) {
    if (grid[s] !== value || seen[s]) continue;
    const blob: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      blob.push(i);
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (!seen[j] && grid[j] === value) {
            seen[j] = 1;
            stack.push(j);
          }
        }
    }
    out.push(blob);
  }
  return out;
}

/** Zhang–Suen thinning, in place. */
function thin(m: Uint8Array, W: number, H: number) {
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : m[y * W + x]);
  let changed = true;
  const del: number[] = [];
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      del.length = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          if (!m[y * W + x]) continue;
          const p2 = get(x, y - 1), p3 = get(x + 1, y - 1), p4 = get(x + 1, y), p5 = get(x + 1, y + 1);
          const p6 = get(x, y + 1), p7 = get(x - 1, y + 1), p8 = get(x - 1, y), p9 = get(x - 1, y - 1);
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          let a = 0;
          for (let i = 0; i < 8; i++) if (seq[i] === 0 && seq[i + 1] === 1) a++;
          if (a !== 1) continue;
          if (step === 0 ? p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0 : p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) del.push(y * W + x);
        }
      for (const i of del) m[i] = 0;
      if (del.length) changed = true;
    }
  }
}

/** Splits a 1-px skeleton into polylines between end points and junctions. */
function traceSkeleton(m: Uint8Array, W: number, H: number): number[][] {
  const nb = (i: number) => {
    const x = i % W, y = (i / W) | 0;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && m[ny * W + nx]) out.push(ny * W + nx);
      }
    return out;
  };
  const isNode = (i: number) => nb(i).length !== 2;
  const usedEdge = new Set<string>();
  const ek = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const lines: number[][] = [];
  const walk = (start: number, next: number) => {
    const line = [start, next];
    usedEdge.add(ek(start, next));
    let prev = start, cur = next;
    while (!isNode(cur)) {
      const n = nb(cur).find((j) => j !== prev && !usedEdge.has(ek(cur, j)));
      if (n === undefined) break;
      usedEdge.add(ek(cur, n));
      line.push(n);
      prev = cur;
      cur = n;
      if (cur === start) break;
    }
    lines.push(line);
  };
  for (let i = 0; i < W * H; i++) if (m[i] && isNode(i)) for (const j of nb(i)) if (!usedEdge.has(ek(i, j))) walk(i, j);
  for (let i = 0; i < W * H; i++) if (m[i]) for (const j of nb(i)) if (!usedEdge.has(ek(i, j))) walk(i, j);
  return lines;
}

function polyLength(p: Vec2[]) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
}

function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function douglasPeucker<T>(items: T[], pos: (t: T) => Vec2, eps: number): T[] {
  if (items.length <= 2) return items.slice();
  const keep = new Uint8Array(items.length);
  keep[0] = keep[items.length - 1] = 1;
  const stack: [number, number][] = [[0, items.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let md = -1, mi = -1;
    const a = pos(items[s]), b = pos(items[e]);
    for (let i = s + 1; i < e; i++) {
      const d = segDist(pos(items[i]), a, b);
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    // A closed run (start = end) must keep at least its farthest point.
    if (mi > 0 && (md > eps || (a[0] === b[0] && a[1] === b[1] && e - s > 2))) {
      keep[mi] = 1;
      stack.push([s, mi], [mi, e]);
    }
  }
  return items.filter((_, i) => keep[i]);
}

function douglasPeuckerPts(p: Vec2[], eps: number): Vec2[] {
  return douglasPeucker(p, (x) => x, eps);
}
