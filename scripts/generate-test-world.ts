/**
 * Generates the placeholder starting-area world (original geometry, neutral names).
 * Run: npx tsx scripts/generate-test-world.ts
 *
 * Arek replaces this with his own traced map from the editor; the engine only
 * reads public/data/worlds/<id>.json, so nothing else depends on this script.
 */
import { Delaunay } from "d3-delaunay";
import { writeFileSync } from "node:fs";
import type { RegionDef, SettlementDef, Vec2 } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";

/** Written in the old (schema 1) shape and migrated, which cuts the drawn roads at borders. */
type LinkDef = { a: string; b: string; kind: string };
type RoadDef = { id: string; kind: string; name?: string; points: Vec2[] };

let seed = 20261204;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const W = 1200, H = 800;

// Hand-placed seeds for the playable regions + a frame of edge regions.
const inner: { name: string; terrain: string; p: Vec2; settlement?: [string, string] }[] = [
  { name: "Grodzisko", terrain: "plains", p: [560, 380], settlement: ["Gród Królewski", "capital"] },
  { name: "Dąbrowa", terrain: "forest", p: [430, 300], settlement: ["Dąbrówka", "village"] },
  { name: "Brzezina", terrain: "forest", p: [690, 290], settlement: ["Brzeziny", "village"] },
  { name: "Polana Kmieca", terrain: "farmland", p: [470, 460], settlement: ["Kmiecie", "farm"] },
  { name: "Młynówka", terrain: "farmland", p: [650, 470], settlement: ["Młyny", "major_site"] },
  { name: "Klasztorne Wzgórze", terrain: "hills", p: [560, 220], settlement: ["Opactwo", "temple"] },
  { name: "Kamionka", terrain: "hills", p: [800, 380], settlement: ["Łom", "quarry"] },
  { name: "Jezioro Głębokie", terrain: "lake", p: [790, 520] },
  { name: "Olszyna", terrain: "forest", p: [330, 410], settlement: ["Tartak Olszyński", "lumber"] },
  { name: "Wrzosowisko", terrain: "plains", p: [360, 560], settlement: ["Wieża Strażnicza", "watchtower"] },
  { name: "Głuchy Bór", terrain: "forest", p: [560, 590], settlement: ["Ruiny Kurhanu", "ruins"] },
  { name: "Przesmyk", terrain: "hills", p: [900, 260], settlement: ["Kopalnia Miedzi", "mine"] },
  { name: "Leśny Kąt", terrain: "forest", p: [920, 470], settlement: ["Leśniczówka", "village"] },
  { name: "Mokradła", terrain: "marsh", p: [700, 640], settlement: ["Grobla", "village"] },
  { name: "Zachodni Bród", terrain: "plains", p: [250, 300], settlement: ["Przewóz", "major_site"] },
  { name: "Sosnowe Zbocza", terrain: "forest", p: [430, 160], settlement: ["Obóz Drwali", "lumber"] },
];

// Frame: west = sea coast, north/east/south = border lands (mountains impassable / neighbouring zones).
const frame: { name: string; terrain: string; p: Vec2 }[] = [];
for (let i = 0; i < 6; i++) frame.push({ name: `Morze ${i + 1}`, terrain: "sea", p: [70 + rnd() * 30, 60 + i * 135] });
for (let i = 0; i < 6; i++) frame.push({ name: `Północne Turnie ${i + 1}`, terrain: "peaks", p: [230 + i * 170, 45 + rnd() * 20] });
for (let i = 0; i < 4; i++) frame.push({ name: `Wschodnie Granie ${i + 1}`, terrain: "peaks", p: [1140 + rnd() * 20, 180 + i * 160] });
for (let i = 0; i < 5; i++) frame.push({ name: `Południowe Pogórze ${i + 1}`, terrain: i % 2 ? "hills" : "forest", p: [260 + i * 200, 750 + rnd() * 20] });

const cells = [...inner, ...frame];
const delaunay = Delaunay.from(cells.map((c) => c.p));
const vor = delaunay.voronoi([0, 0, W, H]);

// Shared vertex table keyed by rounded coordinate.
const vertices: Record<string, Vec2> = {};
const keyToId = new Map<string, string>();
let vCount = 0;
const vid = (p: Vec2) => {
  const k = `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  let id = keyToId.get(k);
  if (!id) {
    id = `v${++vCount}`;
    keyToId.set(k, id);
    vertices[id] = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
  }
  return id;
};

// Raw rings.
const rawRings: string[][] = cells.map((_, i) => {
  const poly = vor.cellPolygon(i) as Vec2[];
  const ring = poly.slice(0, -1).map(vid);
  return ring.filter((v, j) => v !== ring[(j + 1) % ring.length]);
});

// Make borders organic: subdivide every edge with deterministic midpoint displacement.
// Each edge is subdivided once and the result is shared by both regions using it.
const edgeCache = new Map<string, string[]>();
const onFrameEdge = (p: Vec2) => p[0] <= 0.01 || p[1] <= 0.01 || p[0] >= W - 0.01 || p[1] >= H - 0.01;
function subdivide(a: string, b: string): string[] {
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  let mids = edgeCache.get(key);
  if (!mids) {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const pa = vertices[lo], pb = vertices[hi];
    const straight = onFrameEdge(pa) && onFrameEdge(pb);
    let pts: Vec2[] = [pa, pb];
    if (!straight) {
      for (let depth = 0; depth < 3; depth++) {
        const next: Vec2[] = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i - 1], q = pts[i];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (len < 14) {
            next.push(q);
            continue;
          }
          const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
          const off = (rnd() - 0.5) * len * 0.35;
          next.push([(p[0] + q[0]) / 2 + nx * off, (p[1] + q[1]) / 2 + ny * off], q);
        }
        pts = next;
      }
    }
    mids = pts.slice(1, -1).map(vid);
    edgeCache.set(key, mids);
  }
  return a < b ? mids : [...mids].reverse();
}

const regions: RegionDef[] = cells.map((c, i) => {
  const ring = rawRings[i];
  const full: string[] = [];
  for (let j = 0; j < ring.length; j++) {
    full.push(ring[j], ...subdivide(ring[j], ring[(j + 1) % ring.length]));
  }
  const slug = c.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return { id: `r_${slug}`, name: c.name, area: i < inner.length ? "a_start" : "a_border", terrain: c.terrain, parts: [full] };
});

// Links: every geometric neighbour pair, minus impassable terrain; sea handled by the engine (impassable).
const links: LinkDef[] = [];
const neighbours = new Set<string>();
for (let i = 0; i < cells.length; i++) {
  for (const j of delaunay.neighbors(i)) {
    if (j <= i) continue;
    // Only real shared borders (Delaunay neighbours can touch at a single point at the frame).
    const a = new Set(regions[i].parts[0]);
    const shared = regions[j].parts[0].filter((v) => a.has(v)).length;
    if (shared < 2) continue;
    neighbours.add(`${i}|${j}`);
  }
}
const blocked = new Set(["sea", "peaks", "lake"]);
for (const k of neighbours) {
  const [i, j] = k.split("|").map(Number);
  if (blocked.has(cells[i].terrain) || blocked.has(cells[j].terrain)) continue;
  links.push({ a: regions[i].id, b: regions[j].id, kind: "land" });
}

// Settlements: placed at the cell seed (always inside its Voronoi cell, and well inside after displacement).
const settlements: SettlementDef[] = [];
inner.forEach((c, i) => {
  if (!c.settlement) return;
  settlements.push({ id: `s_${regions[i].id.slice(2)}`, name: c.settlement[0], kind: c.settlement[1], region: regions[i].id, pos: [c.p[0] + 18, c.p[1] + 20] });
});

// Roads: a main road west→east and north→south through the capital, local roads to some villages.
const pos = (name: string): Vec2 => {
  const i = inner.findIndex((c) => c.name === name);
  return [inner[i].p[0] + 18, inner[i].p[1] + 20];
};
const wiggle = (pts: Vec2[]): Vec2[] => {
  const out: Vec2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    out.push([(p[0] + q[0]) / 2 + (rnd() - 0.5) * 30, (p[1] + q[1]) / 2 + (rnd() - 0.5) * 30], q);
  }
  return out.map(([x, y]) => [Math.round(x), Math.round(y)]);
};
const roads: RoadDef[] = [
  { id: "road_main_we", kind: "main", name: "Trakt Królewski", points: wiggle([pos("Zachodni Bród"), pos("Olszyna"), pos("Grodzisko"), pos("Młynówka"), pos("Kamionka"), pos("Leśny Kąt")]) },
  { id: "road_main_ns", kind: "main", name: "Gościniec Południowy", points: wiggle([pos("Klasztorne Wzgórze"), pos("Grodzisko"), pos("Polana Kmieca"), pos("Wrzosowisko")]) },
  { id: "road_local_1", kind: "local", points: wiggle([pos("Grodzisko"), pos("Dąbrowa"), pos("Sosnowe Zbocza")]) },
  { id: "road_local_2", kind: "local", points: wiggle([pos("Młynówka"), pos("Głuchy Bór"), pos("Mokradła")]) },
  { id: "road_pass_1", kind: "pass", points: wiggle([pos("Brzezina"), pos("Przesmyk")]) },
  { id: "road_local_3", kind: "local", points: wiggle([pos("Grodzisko"), pos("Brzezina")]) },
];
// Links crossed by a road become road links (faster).
const regionOfPoint = (p: Vec2) => {
  let best = 0, bd = Infinity;
  cells.forEach((c, i) => {
    const d = Math.hypot(c.p[0] - p[0], c.p[1] - p[1]);
    if (d < bd) { bd = d; best = i; }
  });
  return regions[best].id;
};
for (const road of roads) {
  for (let i = 1; i < road.points.length; i++) {
    const a = regionOfPoint(road.points[i - 1]), b = regionOfPoint(road.points[i]);
    const l = links.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    if (l) l.kind = road.kind === "pass" ? "pass" : "road";
  }
}

const world = migrateWorld({
  schemaVersion: 1,
  id: "test-start",
  name: "Kraina testowa (placeholder)",
  dataVersion: 1,
  size: [W, H],
  vertices,
  areas: [
    { id: "a_start", name: "Strefa startowa", continent: "Kontynent testowy" },
    { id: "a_border", name: "Ziemie graniczne", continent: "Kontynent testowy" },
  ],
  regions,
  roads,
  settlements,
  links,
});

writeFileSync(new URL("../public/data/worlds/test-start.json", import.meta.url), JSON.stringify(world, null, 1));
console.log(`regions=${regions.length} vertices=${vCount} roads=${world.roads.length} settlements=${settlements.length}`);
