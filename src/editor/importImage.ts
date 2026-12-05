/**
 * Turns a map picture into world data. Two modes:
 *
 * "exact"  – flat colours drawn on purpose (docs/MAP_IMAGE_FORMAT.md): every
 *            region one unique colour, #1E3A5F = sea, roads in reserved colours
 *            (content.roadKinds[].imageColor), settlements as white dots.
 * "legend" – painted / textured pictures (JPG, AI-generated art): only the
 *            colours listed in the CSV legend are regions, matched with a
 *            tolerance; everything else is background. Black lines are roads:
 *            solid ones get `solidKind`, dashed ones `dashedKind`.
 *
 * Borders are traced on the pixel-corner lattice, so neighbours see the very
 * same corner points; each border run between two junctions is simplified once
 * and reused by both sides, which keeps vertices shared.
 * Roads are cut at region borders (roads are the connections between regions).
 */
import type { RegionDef, RoadDef, SettlementDef, Vec2, WorldDef } from "../core/data/types";
import { WORLD_SCHEMA_VERSION } from "../core/data/types";
import { addRoads, RegionLocator, splitIntoRoads } from "../core/geo/roads";
import { pointInRegion, regionLabelPoint } from "../core/geo/geometry";
import { slugId } from "./model";

export interface RasterImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface ImportOptions {
  csv?: string;
  /** "auto" picks "legend" for photo-like pictures that come with a CSV. */
  mode?: "auto" | "exact" | "legend";
  /** Douglas–Peucker tolerance in pixels for borders. */
  simplify?: number;
  /** Blobs smaller than this many pixels are merged into a neighbour. */
  minRegionPx?: number;
  worldId?: string;
  worldName?: string;
  /** Map hierarchy: the picture is one region (areaName) of a continent; its colours are subregions. */
  continentName?: string;
  areaName?: string;
  /** Road kind per reserved line colour (exact mode). Default: the shipped road kinds. */
  roadColors?: Record<string, string>;
  /** Legend mode: kinds for solid and dashed black lines. */
  solidKind?: string;
  dashedKind?: string;
  /** Receives intermediate pixel masks (for tuning; not used by the editor). */
  debug?: (name: string, mask: Uint8Array | Int32Array) => void;
  debugLines?: (kind: string, lines: Vec2[][]) => void;
}

export interface ImportReport {
  mode: "exact" | "legend";
  regions: number;
  seaRegions: number;
  roads: number;
  settlements: number;
  mergedSpecks: number;
  /** Regions with another region inside them: holes are not supported yet. */
  withHoles: string[];
  unnamedColors: string[];
  unusedCsv: string[];
}

export const SEA_COLOR = 0x1e3a5f;
export const DEFAULT_ROAD_COLORS: Record<string, string> = {
  "#000000": "highway",
  "#808080": "road",
  "#ff00ff": "track",
  "#ff0000": "pass",
  "#ff8000": "ford",
  "#ffff00": "bridge",
  "#00ffff": "sea",
  "#00ff00": "tunnel",
};
/** Background label in legend mode: not a region. */
const BG = -1;
const UNSET = -2;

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

function countColors(img: RasterImage, limit: number): number {
  const seen = new Set<number>();
  const step = Math.max(1, Math.floor((img.width * img.height) / 200000));
  for (let i = 0; i < img.width * img.height; i += step) {
    seen.add((img.data[i * 4] << 16) | (img.data[i * 4 + 1] << 8) | img.data[i * 4 + 2]);
    if (seen.size > limit) break;
  }
  return seen.size;
}

export function importImage(img: RasterImage, opts: ImportOptions = {}): { world: WorldDef; report: ImportReport } {
  const W = img.width, H = img.height, N = W * H;
  const csv = opts.csv ? parseColorCsv(opts.csv) : new Map<number, { name: string; terrain?: string; area?: string }>();
  const mode: "exact" | "legend" = opts.mode && opts.mode !== "auto" ? opts.mode : csv.size && countColors(img, 4000) > 4000 ? "legend" : "exact";
  const eps = opts.simplify ?? (mode === "legend" ? 2 : 1.2);
  const minPx = opts.minRegionPx ?? (mode === "legend" ? Math.max(60, Math.round(N * 0.0006)) : 24);
  const roadColors = Object.entries(opts.roadColors ?? DEFAULT_ROAD_COLORS).map(([c, kind]) => ({ rgb: parseInt(c.slice(1), 16), kind }));

  // ---------------------------------------------------------------- 1. classify
  const color = new Int32Array(N).fill(UNSET); // region colour label, BG, or UNSET (line/dot, filled later)
  const lineKind = new Int16Array(N).fill(-1); // exact mode: index into roadColors
  const dark = new Uint8Array(N); // legend mode: black line pixels
  const white = new Uint8Array(N);
  const px = (i: number) => [img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2], img.data[i * 4 + 3]];

  if (mode === "exact") {
    for (let i = 0; i < N; i++) {
      const [r, g, b, a] = px(i);
      if (a < 128) {
        color[i] = SEA_COLOR;
        continue;
      }
      if (r >= 236 && g >= 236 && b >= 236) {
        white[i] = 1;
        continue;
      }
      const li = roadColors.findIndex((c) => Math.abs(((c.rgb >> 16) & 255) - r) <= 14 && Math.abs(((c.rgb >> 8) & 255) - g) <= 14 && Math.abs((c.rgb & 255) - b) <= 14);
      if (li >= 0) {
        lineKind[i] = li;
        continue;
      }
      color[i] = (r << 16) | (g << 8) | b;
    }
  } else {
    classifyLegend(img, [...csv.keys()], color, dark, white);
  }

  // ---------------------------------------------------------------- 2. clean up
  fillUnset(color, W, H, mode === "legend" ? Math.max(4, Math.round(Math.min(W, H) * 0.01)) : 0);
  if (mode === "legend") {
    modeFilter(color, W, H, 3);
    modeFilter(color, W, H, 3);
  }
  let mergedSpecks = removeSpecks(color, W, H, minPx, mode === "legend" ? Math.round(N * 0.015) : 0);
  if (mode === "legend") mergedSpecks += dropStrayParts(color, W, H, 0.08);
  const comp = components(color, W, H);

  // Region per colour (several blobs = several parts); each sea blob its own region; background no region.
  const compColor = new Map<number, number>();
  for (let i = 0; i < N; i++) compColor.set(comp[i], color[i]);
  const compIds = [...compColor.keys()].sort((a, b) => a - b);
  const regionOfComp = new Map<number, number>();
  const regionColor: number[] = [];
  const colorRegion = new Map<number, number>();
  for (const c of compIds) {
    const col = compColor.get(c)!;
    if (col === BG) continue;
    if (col !== SEA_COLOR && colorRegion.has(col)) {
      regionOfComp.set(c, colorRegion.get(col)!);
      continue;
    }
    const ri = regionColor.length;
    regionColor.push(col);
    if (col !== SEA_COLOR) colorRegion.set(col, ri);
    regionOfComp.set(c, ri);
  }

  // ---------------------------------------------------------------- 3. borders
  const { parts, vertices, withHolesComps } = traceRegions(comp, W, H, compIds.filter((c) => regionOfComp.has(c)), regionOfComp, regionColor.length, eps);

  const regions: RegionDef[] = [];
  const unnamed: string[] = [];
  let seaN = 0, landN = 0;
  const areas = new Map<string, string>();
  const regionIdByIndex = new Map<number, string>();
  regionColor.forEach((col, ri) => {
    if (!parts[ri].length) return;
    const isSea = col === SEA_COLOR;
    const meta = isSea ? undefined : csv.get(col);
    let name: string;
    if (isSea) name = `Morze ${++seaN}`;
    else if (meta?.name) name = meta.name;
    else {
      name = `Podregion ${++landN}`;
      unnamed.push(hex(col));
    }
    let area: string | undefined;
    if (meta?.area) {
      if (!areas.has(meta.area)) areas.set(meta.area, slugId("a_", meta.area, areas.values()));
      area = areas.get(meta.area);
    }
    const id = slugId("r_", name, regions.map((r) => r.id));
    regionIdByIndex.set(ri, id);
    regions.push({ id, name, terrain: isSea ? "sea" : meta?.terrain ?? "plains", area: area ?? (isSea ? "a_sea" : "a_main"), parts: parts[ri] });
  });
  const regionAtPixel = (x: number, y: number) => {
    const c = comp[Math.min(H - 1, Math.max(0, Math.floor(y))) * W + Math.min(W - 1, Math.max(0, Math.floor(x)))];
    const ri = regionOfComp.get(c);
    return ri === undefined ? undefined : regionIdByIndex.get(ri);
  };

  // ---------------------------------------------------------------- 4. settlements
  const settlements: SettlementDef[] = [];
  for (const blob of blobs(white, W, H)) {
    if (blob.length < (mode === "legend" ? 25 : 4)) continue;
    let sx = 0, sy = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const i of blob) {
      const x = i % W, y = (i / W) | 0;
      sx += x;
      sy += y;
      x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y);
    }
    if (mode === "legend") {
      // Dots are round and filled; text glow and highlights are not.
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (blob.length / (bw * bh) < 0.55 || Math.max(bw, bh) / Math.min(bw, bh) > 1.6 || blob.length > 3000) continue;
    }
    const pos: Vec2 = [Math.round((sx / blob.length + 0.5) * 10) / 10, Math.round((sy / blob.length + 0.5) * 10) / 10];
    // A dot drawn on a border or in a gap belongs to the nearest region (within a few dot sizes).
    let region = regionAtPixel(pos[0], pos[1]);
    for (let r = 2; !region && r <= Math.max(8, Math.sqrt(blob.length) * 2); r += 2)
      for (let k = 0; k < 16 && !region; k++) region = regionAtPixel(pos[0] + r * Math.cos((k * Math.PI) / 8), pos[1] + r * Math.sin((k * Math.PI) / 8));
    if (!region) continue;
    const n = settlements.length + 1;
    settlements.push({ id: `s_${n}`, name: `Osada ${n}`, kind: blob.length > 120 && mode === "exact" ? "major_site" : "village", region, pos });
  }

  const continent = { id: slugId("c_", opts.continentName ?? "Kontynent 1", []), name: opts.continentName ?? "Kontynent 1" };
  const areaDefs = [
    { id: "a_main", name: opts.areaName ?? "Region 1", continent: continent.id },
    { id: "a_sea", name: "Morza i nieprzebyte", continent: continent.id },
    ...[...areas].map(([name, id]) => ({ id, name, continent: continent.id })),
  ].filter((a) => regions.some((r) => r.area === a.id));

  const world: WorldDef = {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: opts.worldId ?? "imported-world",
    name: opts.worldName ?? "Świat z obrazka",
    dataVersion: 1,
    size: [W, H],
    vertices,
    continents: [continent],
    areas: areaDefs,
    regions,
    roads: [],
    settlements,
  };

  // A dot right on a border can fall just outside the simplified outline: move it in.
  for (const st of settlements) {
    const r = regions.find((x) => x.id === st.region)!;
    if (pointInRegion(world, r, st.pos)) continue;
    let best: Vec2 | null = null;
    for (let rad = 1; rad <= 30 && !best; rad += 1)
      for (let k = 0; k < 24 && !best; k++) {
        const p: Vec2 = [Math.round((st.pos[0] + rad * Math.cos((k * Math.PI) / 12)) * 10) / 10, Math.round((st.pos[1] + rad * Math.sin((k * Math.PI) / 12)) * 10) / 10];
        if (pointInRegion(world, r, p)) best = p;
      }
    if (best) st.pos = [Math.round((best[0] + (best[0] - st.pos[0]) * 0.5) * 10) / 10, Math.round((best[1] + (best[1] - st.pos[1]) * 0.5) * 10) / 10];
    if (!pointInRegion(world, r, st.pos) && best) st.pos = best;
  }

  // ---------------------------------------------------------------- 5. roads
  const locator = new RegionLocator(world);
  const addLines = (mask: Uint8Array, kind: string) => {
    for (let i = 0; i < N; i++) if (white[i]) mask[i] = 1; // roads run up to the settlement dots
    thin(mask, W, H);
    opts.debug?.(`thin_${kind}`, mask);
    let lines = traceSkeleton(mask, W, H).map((line) => line.map((i) => [(i % W) + 0.5, ((i / W) | 0) + 0.5] as Vec2));
    opts.debugLines?.(`raw_${kind}`, lines);
    if (mode === "legend") {
      lines = chainLines(bridgeLineEnds(lines, Math.min(W, H) * 0.2)).filter((l) => polyLength(l) >= 6);
      opts.debugLines?.(`chained_${kind}`, lines);
      addRoads(world, roadsFromNetwork(world, lines, kind, locator, Math.max(5, Math.min(W, H) * 0.012)));
      return;
    }
    for (const line of lines) {
      const pts = douglasPeucker(line, (p) => p, 1.5);
      if (polyLength(pts) < 12) continue;
      addRoads(world, splitIntoRoads(world, pts, kind, locator));
    }
  };
  if (mode === "exact") {
    roadColors.forEach((rc, li) => {
      const mask = new Uint8Array(N);
      let any = false;
      for (let i = 0; i < N; i++) if (lineKind[i] === li) (mask[i] = 1), (any = true);
      if (any) addLines(mask, rc.kind);
    });
  } else {
    const { solid, dashed } = splitSolidDashed(dark, W, H);
    opts.debug?.("dark", dark);
    opts.debug?.("solid", solid);
    opts.debug?.("dashed", dashed);
    addLines(solid, opts.solidKind ?? "highway");
    addLines(dashed, opts.dashedKind ?? "road");
  }

  const usedColors = new Set(regionColor);
  return {
    world,
    report: {
      mode,
      regions: regions.length - seaN,
      seaRegions: seaN,
      roads: world.roads.length,
      settlements: settlements.length,
      mergedSpecks,
      withHoles: [...new Set(withHolesComps)].map((c) => regionIdByIndex.get(regionOfComp.get(c)!) ?? "?"),
      unnamedColors: unnamed,
      unusedCsv: [...csv.keys()].filter((c) => !usedColors.has(c)).map(hex),
    },
  };
}

// ==================================================================== legend mode

/**
 * Nearest-prototype classification: every legend colour at several shades
 * (paint texture changes brightness) against background samples taken from the
 * picture's outer margin. Near-black and near-white pixels are lines and dots.
 */
function classifyLegend(img: RasterImage, legend: number[], color: Int32Array, dark: Uint8Array, white: Uint8Array) {
  const W = img.width, H = img.height, N = W * H;
  const protos: { r: number; g: number; b: number; label: number }[] = [];
  for (const c of legend) {
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    for (const k of [0.5, 0.62, 0.75, 0.88, 1, 1.1]) protos.push({ r: Math.min(255, r * k), g: Math.min(255, g * k), b: Math.min(255, b * k), label: c });
  }
  const m = Math.max(4, Math.round(Math.min(W, H) * 0.04));
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 400; k++) {
    const side = Math.floor(rnd() * 4);
    const x = side < 2 ? Math.floor(rnd() * W) : side === 2 ? Math.floor(rnd() * m) : W - 1 - Math.floor(rnd() * m);
    const y = side >= 2 ? Math.floor(rnd() * H) : side === 0 ? Math.floor(rnd() * m) : H - 1 - Math.floor(rnd() * m);
    const i = y * W + x;
    const r = img.data[i * 4], g = img.data[i * 4 + 1], b = img.data[i * 4 + 2];
    // A margin sample that looks like a legend colour is not background.
    if (legend.some((c) => (((c >> 16) & 255) - r) ** 2 + (((c >> 8) & 255) - g) ** 2 + ((c & 255) - b) ** 2 < 900)) continue;
    protos.push({ r, g, b, label: BG });
  }
  for (let i = 0; i < N; i++) {
    const r = img.data[i * 4], g = img.data[i * 4 + 1], b = img.data[i * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 100) {
      dark[i] = mx < 70 ? 2 : 1; // 2: black, 1: dark (blurred line on a light colour)
      continue; // UNSET, filled from neighbours
    }
    if (mx < 105) continue; // anti-aliased line edge or deep shadow: UNSET too
    if (mn > 205) {
      white[i] = 1;
      continue;
    }
    let best = Infinity, label = BG;
    for (const p of protos) {
      const d = (p.r - r) ** 2 + (p.g - g) ** 2 + (p.b - b) ** 2;
      if (d < best) (best = d), (label = p.label);
    }
    color[i] = label;
  }
}

/** Majority filter in a (2r+1)² window, using one integral image per label. */
function modeFilter(color: Int32Array, W: number, H: number, r: number) {
  const labels = [...new Set(color)];
  const best = new Int32Array(W * H);
  const bestLabel = new Int32Array(color);
  const integ = new Int32Array((W + 1) * (H + 1));
  for (const L of labels) {
    for (let y = 0; y < H; y++) {
      let row = 0;
      for (let x = 0; x < W; x++) {
        row += color[y * W + x] === L ? 1 : 0;
        integ[(y + 1) * (W + 1) + x + 1] = integ[y * (W + 1) + x + 1] + row;
      }
    }
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        const n = integ[y1 * (W + 1) + x1] - integ[y0 * (W + 1) + x1] - integ[y1 * (W + 1) + x0] + integ[y0 * (W + 1) + x0];
        const i = y * W + x;
        if (n > best[i]) (best[i] = n), (bestLabel[i] = L);
      }
    }
  }
  color.set(bestLabel);
}

/**
 * Separates solid from dashed black lines. Thin strokes (text) disappear under a
 * 1-px erosion; a blob that survives is either a long solid line or a dash
 * (mostly black pixels).
 * Dashes are then grown to bridge their gaps.
 */
function splitSolidDashed(dark: Uint8Array, W: number, H: number): { solid: Uint8Array; dashed: Uint8Array } {
  const N = W * H;
  // Opening (erode, then grow back inside the dark mask): strokes under 3 px (text, hatching) vanish.
  const eroded = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (dark[i] && dark[i - 1] && dark[i + 1] && dark[i - W] && dark[i + W]) eroded[i] = 1;
    }
  const opened = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!dark[i]) continue;
      if (eroded[i] || eroded[i - 1] || eroded[i + 1] || eroded[i - W] || eroded[i + W] || eroded[i - W - 1] || eroded[i - W + 1] || eroded[i + W - 1] || eroded[i + W + 1]) opened[i] = 1;
    }
  const solid = new Uint8Array(N), dashed = new Uint8Array(N);
  const solidMin = Math.max(250, Math.round(Math.min(W, H) * 0.35));
  const dashMin = Math.max(12, Math.round(Math.min(W, H) * 0.03));
  for (const blob of blobs(opened, W, H)) {
    if (blob.length >= solidMin) for (const i of blob) solid[i] = 1;
    else if (blob.length >= dashMin) {
      // Dashes are printed black; dark shading (shores, shadows) is only "dark".
      let black = 0;
      for (const i of blob) black += dark[i] === 2 ? 1 : 0;
      if (black >= blob.length * 0.5) for (const i of blob) dashed[i] = 1;
    }
  }
  // Bridge the gaps between dashes.
  const gap = Math.max(4, Math.round(Math.min(W, H) * 0.011));
  const grown = new Uint8Array(N);
  const dist = new Int32Array(N).fill(-1);
  const q = new Int32Array(N);
  let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (dashed[i]) (dist[i] = 0), (q[t++] = i), (grown[i] = 1);
  while (h < t) {
    const i = q[h++];
    if (dist[i] >= gap) continue;
    const x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= 0 && dist[j] < 0) (dist[j] = dist[i] + 1), (grown[j] = 1), (q[t++] = j);
    }
  }
  // Isolated grown specks are not roads.
  for (const blob of blobs(grown, W, H)) if (blob.length < gap * gap * 12) for (const i of blob) grown[i] = 0;
  for (let i = 0; i < N; i++) if (solid[i]) grown[i] = 0;
  return { solid, dashed: grown };
}

// ==================================================================== shared steps

/**
 * Gives lines, dots and dark edge pixels the label of their surroundings. With
 * `regionReach`, region labels first spread that far on their own, so a road
 * drawn across a region (with dark anti-aliased edges) does not cut it in two.
 */
function fillUnset(color: Int32Array, W: number, H: number, regionReach = 0) {
  const N = W * H;
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  if (regionReach > 0) {
    const dist = new Int32Array(N);
    for (let i = 0; i < N; i++) if (color[i] !== UNSET && color[i] !== BG) queue[tail++] = i;
    while (head < tail) {
      const i = queue[head++];
      if (dist[i] >= regionReach) continue;
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j >= 0 && color[j] === UNSET) {
          color[j] = color[i];
          dist[j] = dist[i] + 1;
          queue[tail++] = j;
        }
      }
    }
    head = tail = 0;
  }
  for (let i = 0; i < N; i++) if (color[i] !== UNSET) queue[tail++] = i;
  while (head < tail) {
    const i = queue[head++];
    const x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= 0 && color[j] === UNSET) {
        color[j] = color[i];
        queue[tail++] = j;
      }
    }
  }
  for (let i = 0; i < N; i++) if (color[i] === UNSET) color[i] = SEA_COLOR;
}

/**
 * Merges blobs smaller than minPx into the neighbour they touch most, and
 * background pockets (not touching the edge, smaller than maxHole) into the
 * surrounding region. Returns how many blobs were merged.
 */
function removeSpecks(color: Int32Array, W: number, H: number, minPx: number, maxHole: number): number {
  let merged = 0;
  for (let pass = 0; pass < 4; pass++) {
    const comp = components(color, W, H);
    const size = new Map<number, number>();
    const touchesEdge = new Set<number>();
    for (let i = 0; i < W * H; i++) {
      size.set(comp[i], (size.get(comp[i]) ?? 0) + 1);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touchesEdge.add(comp[i]);
    }
    const target = new Set<number>();
    const compLabel = new Map<number, number>();
    for (let i = 0; i < W * H; i++) compLabel.set(comp[i], color[i]);
    for (const [c, s] of size) {
      if (s < minPx) target.add(c);
      else if (maxHole && compLabel.get(c) === BG && !touchesEdge.has(c) && s < maxHole) target.add(c);
    }
    if (!target.size) break;
    const votes = new Map<number, Map<number, number>>();
    for (let i = 0; i < W * H; i++) {
      const c = comp[i];
      if (!target.has(c)) continue;
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || comp[j] === c) continue;
        let v = votes.get(c);
        if (!v) votes.set(c, (v = new Map()));
        v.set(color[j], (v.get(color[j]) ?? 0) + 1);
      }
    }
    const newLabel = new Map<number, number>();
    for (const [c, v] of votes) newLabel.set(c, [...v].sort((p, q) => q[1] - p[1] || p[0] - q[0])[0][0]);
    let changed = 0;
    for (let i = 0; i < W * H; i++) {
      const nl = newLabel.get(comp[i]);
      if (nl !== undefined && nl !== color[i]) (color[i] = nl), changed++;
    }
    merged += newLabel.size;
    if (!changed) break;
  }
  return merged;
}

/**
 * Legend mode: a patch of a legend colour far smaller than that colour's main
 * area (a legend swatch, an icon of similar colour) is not part of the region.
 * Such patches take the label of their surroundings. Returns how many.
 */
function dropStrayParts(color: Int32Array, W: number, H: number, ratio: number): number {
  const comp = components(color, W, H);
  const size = new Map<number, number>(), colOf = new Map<number, number>();
  for (let i = 0; i < comp.length; i++) {
    size.set(comp[i], (size.get(comp[i]) ?? 0) + 1);
    colOf.set(comp[i], color[i]);
  }
  const largest = new Map<number, number>();
  for (const [c, n] of size) {
    const col = colOf.get(c)!;
    if (col !== BG) largest.set(col, Math.max(largest.get(col) ?? 0, n));
  }
  const drop = new Set<number>();
  for (const [c, n] of size) {
    const col = colOf.get(c)!;
    if (col !== BG && n < ratio * largest.get(col)!) drop.add(c);
  }
  if (!drop.size) return 0;
  for (let i = 0; i < comp.length; i++) if (drop.has(comp[i])) color[i] = UNSET;
  fillUnset(color, W, H);
  return drop.size;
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
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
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

function traceRegions(comp: Int32Array, W: number, H: number, regionComps: number[], regionOfComp: Map<number, number>, regionCount: number, eps: number) {
  const C = (x: number, y: number) => y * (W + 1) + x;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : comp[y * W + x]);
  const isFixed = (cx: number, cy: number) => {
    const a = at(cx - 1, cy - 1), b = at(cx, cy - 1), c = at(cx - 1, cy), d = at(cx, cy);
    const s = new Set([a, b, c, d]);
    if (s.size >= 3) return true;
    return s.size === 2 && a === d && b === c;
  };
  const cx = (k: number) => k % (W + 1), cy = (k: number) => (k / (W + 1)) | 0;
  const pt = (k: number): Vec2 => [cx(k), cy(k)];
  const wanted = new Set(regionComps);

  // Directed boundary edges per blob.
  const out = new Map<number, Map<number, number[]>>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = comp[y * W + x];
      if (!wanted.has(c)) continue;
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

  const withHolesComps: number[] = [];
  const loops = new Map<number, number[]>();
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
        while (cur !== start && guard++ < 4 * W * H) {
          loop.push(cur);
          const opts = (m.get(cur) ?? []).filter((n) => !used.has(`${cur}>${n}`));
          if (!opts.length) break;
          let next = opts[0];
          if (opts.length > 1) {
            const dx = Math.sign(cx(cur) - cx(prev)), dy = Math.sign(cy(cur) - cy(prev));
            const rank = (n: number) => {
              const ex = Math.sign(cx(n) - cx(cur)), ey = Math.sign(cy(n) - cy(cur));
              if (ex === -dy && ey === dx) return 0;
              if (ex === dx && ey === dy) return 1;
              return 2;
            };
            next = opts.sort((p, q) => rank(p) - rank(q))[0];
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
    if (found.length > 1) withHolesComps.push(c);
  }

  const cache = new Map<string, number[]>();
  const ringFor = (loop: number[]): number[] => {
    const fixedKey = new Set<number>();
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
  const parts: string[][][] = Array.from({ length: regionCount }, () => []);
  for (const c of regionComps) {
    const loop = loops.get(c);
    if (!loop) continue;
    const ring = dedupe(ringFor(loop).map(vid));
    if (ring.length >= 3) parts[regionOfComp.get(c)!].push(ring);
  }
  return { parts, vertices, withHolesComps };
}

function dedupe(ring: string[]): string[] {
  const out: string[] = [];
  for (const v of ring) if (out[out.length - 1] !== v) out.push(v);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}

function blobs(grid: Uint8Array, W: number, H: number): number[][] {
  const seen = new Uint8Array(W * H);
  const out: number[][] = [];
  for (let s = 0; s < W * H; s++) {
    if (!grid[s] || seen[s]) continue;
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
          if (!seen[j] && grid[j]) {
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
/**
 * Turns a one-pixel skeleton into polylines. Junction pixels (not exactly two
 * neighbours) are grouped into clusters; pieces between clusters are traced and
 * then chained through every cluster that joins just two pieces (thinning leaves
 * such clusters on staircase diagonals). Real forks and line ends stay as ends.
 */
function traceSkeleton(m: Uint8Array, W: number, H: number): number[][] {
  const N = W * H;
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
  // 1. Junction clusters.
  const cluster = new Int32Array(N).fill(-1);
  const clusterPx: number[][] = [];
  for (let i = 0; i < N; i++) {
    if (!m[i] || cluster[i] >= 0 || nb(i).length === 2) continue;
    const id = clusterPx.length, px = [i];
    cluster[i] = id;
    for (let k = 0; k < px.length; k++)
      for (const j of nb(px[k])) if (cluster[j] < 0 && nb(j).length !== 2) (cluster[j] = id), px.push(j);
    clusterPx.push(px);
  }
  // 2. Pieces between clusters.
  type Piece = { a: number; b: number; px: number[] };
  const pieces: Piece[] = [];
  const visited = new Uint8Array(N);
  const direct = new Set<string>();
  for (let c = 0; c < clusterPx.length; c++)
    for (const p of clusterPx[c])
      for (const j of nb(p)) {
        if (cluster[j] === c || visited[j]) continue;
        if (cluster[j] >= 0) {
          const key = c < cluster[j] ? `${c}|${cluster[j]}` : `${cluster[j]}|${c}`;
          if (!direct.has(key)) direct.add(key), pieces.push({ a: c, b: cluster[j], px: [p, j] });
          continue;
        }
        const px = [p, j];
        visited[j] = 1;
        let prev = p, cur = j, end = -1;
        for (;;) {
          const next = nb(cur).find((k) => k !== prev && !visited[k] && !(cluster[k] === c && px.length < 3));
          if (next === undefined) {
            const hit = nb(cur).find((k) => cluster[k] >= 0 && k !== prev);
            if (hit !== undefined) (px.push(hit), (end = cluster[hit]));
            break;
          }
          px.push(next);
          if (cluster[next] >= 0) {
            end = cluster[next];
            break;
          }
          visited[next] = 1;
          prev = cur;
          cur = next;
        }
        pieces.push({ a: c, b: end, px });
      }
  // Closed loops without any junction.
  for (let i = 0; i < N; i++) {
    if (!m[i] || visited[i] || cluster[i] >= 0) continue;
    const px = [i];
    visited[i] = 1;
    let cur = i;
    for (;;) {
      const next = nb(cur).find((k) => !visited[k]);
      if (next === undefined) break;
      visited[next] = 1;
      px.push(next);
      cur = next;
    }
    pieces.push({ a: -1, b: -1, px });
  }
  // 3. Chain pieces through clusters that join exactly two of them.
  const ends = new Map<number, number[]>();
  pieces.forEach((pc, k) => {
    for (const c of [pc.a, pc.b]) if (c >= 0) ends.set(c, [...(ends.get(c) ?? []), k]);
  });
  const used = new Uint8Array(pieces.length);
  const lines: number[][] = [];
  const orient = (k: number, from: number) => (pieces[k].a === from ? pieces[k].px : [...pieces[k].px].reverse());
  const extend = (line: number[], k: number, from: number) => {
    let cur = k, at = from;
    for (;;) {
      const px = orient(cur, at);
      line.push(...px.slice(1));
      used[cur] = 1;
      const next = pieces[cur].a === at ? pieces[cur].b : pieces[cur].a;
      const list = next >= 0 ? ends.get(next)! : [];
      if (next < 0 || list.length !== 2) return;
      const other = list.find((x) => x !== cur);
      if (other === undefined || used[other]) return;
      cur = other;
      at = next;
    }
  };
  // Start at clusters that are line ends or forks, then whatever is left (rings).
  for (let pass = 0; pass < 2; pass++)
    pieces.forEach((pc, k) => {
      if (used[k]) return;
      for (const c of [pc.a, pc.b]) {
        if (used[k]) return;
        if (pass === 0 && c >= 0 && ends.get(c)!.length === 2) continue;
        const line = [orient(k, c)[0]];
        extend(line, k, c);
        lines.push(line);
      }
    });
  return lines;
}

/**
 * Joins line ends that point at each other across a short gap (a road hidden
 * under a map label). Ends must face each other within ~30°.
 */
function bridgeLineEnds(lines: Vec2[][], maxGap: number): Vec2[][] {
  type End = { li: number; atStart: boolean; p: Vec2; dir: Vec2 };
  const endsOf = (li: number): End[] => {
    const l = lines[li];
    if (l.length < 2 || polyLength(l) < 15) return [];
    const back = (pts: Vec2[]): Vec2 => {
      const p = pts[0];
      let q = pts[pts.length - 1];
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc >= 12) {
          q = pts[i];
          break;
        }
      }
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
      return [(p[0] - q[0]) / d, (p[1] - q[1]) / d];
    };
    return [
      { li, atStart: true, p: l[0], dir: back(l) },
      { li, atStart: false, p: l[l.length - 1], dir: back([...l].reverse()) },
    ];
  };
  const all = lines.flatMap((_, i) => endsOf(i));
  const pairs: { e: End; f: End; d: number }[] = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const e = all[i], f = all[j];
      if (e.li === f.li) continue;
      const dx = f.p[0] - e.p[0], dy = f.p[1] - e.p[1], d = Math.hypot(dx, dy);
      if (d < 3 || d > maxGap) continue;
      const ux = dx / d, uy = dy / d;
      if (e.dir[0] * ux + e.dir[1] * uy < 0.87 || -(f.dir[0] * ux + f.dir[1] * uy) < 0.87) continue;
      pairs.push({ e, f, d });
    }
  pairs.sort((x, y) => x.d - y.d);
  const taken = new Set<string>();
  const bridges: Vec2[][] = [];
  for (const { e, f } of pairs) {
    const ke = `${e.li}${e.atStart}`, kf = `${f.li}${f.atStart}`;
    if (taken.has(ke) || taken.has(kf)) continue;
    taken.add(ke);
    taken.add(kf);
    bridges.push([e.p, f.p]);
  }
  // A bridge is its own short line; the road builder chains lines that share ends.
  return [...lines, ...bridges];
}

/**
 * Region-to-region roads from a drawn road network (legend mode). Lines are
 * joined where their ends meet, every network point gets the region it lies in
 * (none in the gaps between regions), and two regions get a road when the
 * network passes from one to the other, directly or across a gap. The road
 * follows the network from the point nearest one region's hub (capital or
 * first settlement) to the point nearest the other's.
 */
function roadsFromNetwork(world: WorldDef, lines: Vec2[][], kind: string, locator: RegionLocator, snap: number) {
  // Nodes: line points about every 3 units.
  const pts: Vec2[] = [];
  const adj: number[][] = [];
  const addNode = (p: Vec2) => (pts.push(p), adj.push([]), pts.length - 1);
  const link = (a: number, b: number) => {
    if (a === b || adj[a].includes(b)) return;
    adj[a].push(b);
    adj[b].push(a);
  };
  const lineEnds: number[] = [];
  for (const l of lines) {
    let prev = addNode(l[0]);
    lineEnds.push(prev);
    let acc = 0;
    for (let i = 1; i < l.length; i++) {
      acc += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
      if (acc < 3 && i < l.length - 1) continue;
      acc = 0;
      const n = addNode(l[i]);
      link(prev, n);
      prev = n;
    }
    lineEnds.push(prev);
  }
  // Line ends join any node nearby (other line ends, or the middle of another line: a fork).
  const cell = snap;
  const grid = new Map<string, number[]>();
  pts.forEach((p, i) => {
    const k = `${Math.floor(p[0] / cell)}|${Math.floor(p[1] / cell)}`;
    grid.set(k, [...(grid.get(k) ?? []), i]);
  });
  for (const e of lineEnds) {
    const [x, y] = pts[e];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        for (const j of grid.get(`${cx + dx}|${cy + dy}`) ?? []) if (Math.hypot(pts[j][0] - x, pts[j][1] - y) <= snap) link(e, j);
  }
  // Settlements are network nodes too: a dot breaks the drawn line, and labels
  // often hide the line next to a dot. A dot joins nodes close to it, and line
  // ends that point at it from further away.
  const endDir = (e: number): Vec2 | null => {
    if (adj[e].length !== 1) return null;
    let prev = e, cur = adj[e][0];
    for (let k = 0; k < 4 && adj[cur].length === 2; k++) {
      const nx = adj[cur][0] === prev ? adj[cur][1] : adj[cur][0];
      prev = cur;
      cur = nx;
    }
    const dx = pts[e][0] - pts[cur][0], dy = pts[e][1] - pts[cur][1], d = Math.hypot(dx, dy);
    return d > 0 ? [dx / d, dy / d] : null;
  };
  const dirs = lineEnds.map((e) => [e, endDir(e)] as const);
  const settlementNode = new Map<number, string>();
  for (const st of world.settlements) {
    const n = addNode(st.pos);
    settlementNode.set(n, st.region);
    for (let i = 0; i < n; i++) if (Math.hypot(pts[i][0] - st.pos[0], pts[i][1] - st.pos[1]) <= snap * 2.5) link(n, i);
    for (const [e, dir] of dirs) {
      if (!dir) continue;
      const dx = st.pos[0] - pts[e][0], dy = st.pos[1] - pts[e][1], d = Math.hypot(dx, dy);
      if (d > snap * 2.5 && d < snap * 9 && (dir[0] * dx + dir[1] * dy) / d > 0.9) link(n, e);
    }
  }
  const label = pts.map((p, i) => settlementNode.get(i) ?? locator.at(p)?.id ?? null);

  // Region pairs the network passes between (directly, or through nodes in no region).
  const pairs = new Set<string>();
  for (let i = 0; i < pts.length; i++) {
    const A = label[i];
    if (!A) continue;
    const seen = new Set([i]);
    const queue = [i];
    while (queue.length) {
      const c = queue.shift()!;
      for (const j of adj[c]) {
        if (seen.has(j)) continue;
        seen.add(j);
        const B = label[j];
        if (B === A) continue;
        if (B) pairs.add(A < B ? `${A}|${B}` : `${B}|${A}`);
        else queue.push(j);
      }
    }
  }

  // Hub of a region: its capital, else the settlement nearest its visual centre, else that centre.
  const hubOf = (id: string): Vec2 => {
    const r = world.regions.find((x) => x.id === id)!;
    const settl = world.settlements.filter((x) => x.region === id);
    const cap = settl.find((x) => x.kind === "capital");
    if (cap) return cap.pos;
    const c = regionLabelPoint(world, r);
    let best: Vec2 | null = null, bd = Infinity;
    for (const x of settl) {
      const d = Math.hypot(x.pos[0] - c[0], x.pos[1] - c[1]);
      if (d < bd) (bd = d), (best = x.pos);
    }
    return best ?? c;
  };
  // Road for each pair: the network path that best joins the two hubs (capital or
  // first settlement). It may start anywhere in A, at the cost of the straight
  // distance from A's hub, and ends where the remaining distance to B's hub is least.
  const out: Omit<RoadDef, "id">[] = [];
  for (const key of [...pairs].sort()) {
    const [A, B] = key.split("|");
    const ha = hubOf(A), hb = hubOf(B);
    const dist = new Float64Array(pts.length).fill(Infinity), prev = new Int32Array(pts.length).fill(-1);
    const done = new Uint8Array(pts.length);
    pts.forEach((p, i) => {
      if (label[i] === A) dist[i] = 2 * Math.hypot(p[0] - ha[0], p[1] - ha[1]);
    });
    let t = -1, tBest = Infinity;
    // Small graphs: a plain O(n²) Dijkstra is fine.
    for (;;) {
      let u = -1, ud = Infinity;
      for (let i = 0; i < pts.length; i++) if (!done[i] && dist[i] < ud) (ud = dist[i]), (u = i);
      if (u < 0 || ud >= tBest) break;
      done[u] = 1;
      if (label[u] === B) {
        const total = ud + 2 * Math.hypot(pts[u][0] - hb[0], pts[u][1] - hb[1]);
        if (total < tBest) (tBest = total), (t = u);
      }
      for (const v of adj[u]) {
        if (label[v] && label[v] !== A && label[v] !== B) continue;
        if (label[u] === B && label[v] !== B) continue; // once in B, stay in B
        const nd = ud + Math.hypot(pts[v][0] - pts[u][0], pts[v][1] - pts[u][1]);
        if (nd < dist[v]) (dist[v] = nd), (prev[v] = u);
      }
    }
    if (t < 0) continue;
    const path: Vec2[] = [];
    for (let v = t; v >= 0; v = prev[v]) path.push(pts[v]);
    path.reverse();
    // Start and end at the hubs themselves when they are close to the network.
    const near = Math.max(snap * 6, 30);
    if (Math.hypot(path[0][0] - ha[0], path[0][1] - ha[1]) < near) path.unshift(ha);
    if (Math.hypot(path[path.length - 1][0] - hb[0], path[path.length - 1][1] - hb[1]) < near) path.push(hb);
    const simple = douglasPeucker(path, (p) => p, 1.5).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Vec2);
    out.push({ a: A, b: B, kind, points: simple });
  }
  return out;
}

/** Chains polylines whose ends touch (within 1.5 px) and no third line meets there. */
function chainLines(lines: Vec2[][]): Vec2[][] {
  const key = (p: Vec2) => `${Math.round(p[0] / 3)}|${Math.round(p[1] / 3)}`;
  const near = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1.5;
  const live = lines.map((l) => l.slice());
  let changed = true;
  while (changed) {
    changed = false;
    const at = new Map<string, number[]>();
    live.forEach((l, i) => {
      if (!l.length) return;
      for (const p of [l[0], l[l.length - 1]]) at.set(key(p), [...(at.get(key(p)) ?? []), i]);
    });
    for (let i = 0; i < live.length && !changed; i++) {
      const l = live[i];
      if (!l.length) continue;
      for (const endAtStart of [false, true]) {
        const p = endAtStart ? l[0] : l[l.length - 1];
        const cand = (at.get(key(p)) ?? []).filter((j) => j !== i && live[j].length && (near(live[j][0], p) || near(live[j][live[j].length - 1], p)));
        const touching = live.filter((o, j) => j !== i && o.length && (near(o[0], p) || near(o[o.length - 1], p))).length;
        if (cand.length !== 1 || touching !== 1) continue;
        const j = cand[0];
        let o = live[j];
        if (endAtStart) {
          if (!near(o[o.length - 1], p)) o = [...o].reverse();
          live[i] = [...o, ...l.slice(1)];
        } else {
          if (!near(o[0], p)) o = [...o].reverse();
          live[i] = [...l, ...o.slice(1)];
        }
        live[j] = [];
        changed = true;
        break;
      }
    }
  }
  return live.filter((l) => l.length >= 2);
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
      if (d > md) (md = d), (mi = i);
    }
    // A closed run (start = end) must keep at least its farthest point.
    if (mi > 0 && (md > eps || (a[0] === b[0] && a[1] === b[1] && e - s > 2))) {
      keep[mi] = 1;
      stack.push([s, mi], [mi, e]);
    }
  }
  return items.filter((_, i) => keep[i]);
}
