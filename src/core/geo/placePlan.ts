/**
 * The simple drawn plan of one place (a town, a farm, a tower) on a 2D location map.
 *
 * The march roads are cut from the world map, so they leave the picture exactly where the game's roads
 * go; buildings stand beside the roads, landmarks near the centre; side spots (farms, camps, glades)
 * fill the countryside. Used two ways: tools/maps2d/place.ts gives it (with a prompt) to Arek for the
 * image model, and the game shows it as the location map of every place that has no painting yet.
 * view = [x0, y0, W, H] in world units: where the picture lies on the world map.
 */
import type { Vec2, WorldDef, SettlementDef, RoadDef } from "../data/types";

/** Picture size: 3:2 like Arek's reference images. */
export const PX: [number, number] = [1536, 1024];
/** World units the picture spans across. A village fills the middle, its roads run out to the edges. */
export const SPAN = 280;

/** A building of the plan: centre and size in world units, rotation in radians. */
interface Building { at: Vec2; size: [number, number]; rot: number; label?: string; kind: "landmark" | "house" | "square" | "tents" | "yard" | "glade"; door?: Vec2; garden?: { at: Vec2; size: [number, number] } }

/** Hand-written landmarks of key places: name, footprint (world units), where from the centre (bearing in degrees, 0 = north), how far. */
type Landmark = { label: string; size: [number, number]; bearing: number; dist: number; kind?: Building["kind"] };
const LANDMARKS: Record<string, Landmark[]> = {
  s_goldshire: [
    { label: "Fountain square", size: [16, 16], bearing: 0, dist: 0, kind: "square" },
    { label: "Lion's Pride Inn", size: [22, 15], bearing: 200, dist: 18 },
    { label: "Blacksmith", size: [12, 9], bearing: 345, dist: 16 },
    { label: "Town Hall", size: [15, 11], bearing: 70, dist: 20 },
    { label: "Stables", size: [13, 8], bearing: 250, dist: 26 },
    { label: "Market stalls", size: [12, 8], bearing: 40, dist: 13, kind: "tents" },
    { label: "Chapel", size: [9, 13], bearing: 140, dist: 24 },
  ],
};
/** Side spots by zone: what the countryside round a place holds. */
const SIDE: Record<string, string[]> = {
  "elwynn forest": ["Farmstead with wheat field", "Woodcutter's camp", "Sheep pasture", "Hunter's lodge", "Pond with a fishing hut", "Old standing stones"],
  westfall: ["Abandoned farm", "Windmill", "Haystacks and a barn", "Scarecrow field", "Dry well", "Bandit camp"],
  duskwood: ["Abandoned cottage", "Old graveyard", "Woodcutter's camp", "Spider-webbed glade", "Hunter's lodge", "Ruined watchpost"],
  "redridge mountains": ["Farmstead", "Lumber mill", "Fishing hut", "Rocky outcrop", "Hunter's lodge", "Watch fire"],
  default: ["Farmstead", "Woodcutter's camp", "Hunter's lodge", "Glade", "Pond", "Old ruins"],
};
/** A side spot on the plan: a clearing with a small sign of what it is. */
function gladeSvg(label: string, [x, y]: Vec2, r: number, u: number, rnd: () => number): string {
  const l = label.toLowerCase(), o: string[] = [];
  const hut = (dx: number, dy: number, w = 6, h = 4.5) => o.push(`<rect x="${x + dx - w / 2}" y="${y + dy - h / 2}" width="${w}" height="${h}" fill="#9a6a42" stroke="#2a1608" stroke-width="${3 * u}" transform="rotate(${(rnd() - 0.5) * 40} ${x + dx} ${y + dy})"/>`);
  if (/field|farm|scarecrow|hay/.test(l)) { o.push(`<rect x="${x - r * 0.7}" y="${y}" width="${r * 1.4}" height="${r * 0.6}" fill="url(#crop)" stroke="#7a5a32" stroke-width="${2 * u}"/>`); hut(-r * 0.3, -r * 0.35); }
  else if (/pond|fishing/.test(l)) { o.push(`<ellipse cx="${x + r * 0.15}" cy="${y + r * 0.2}" rx="${r * 0.55}" ry="${r * 0.4}" fill="#3f86c0" stroke="#2a5a80" stroke-width="${2 * u}"/>`); hut(-r * 0.55, -r * 0.4, 4, 3.5); }
  else if (/stones|ruin|graveyard/.test(l)) for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; o.push(`<rect x="${x + Math.cos(a) * r * 0.5 - 1}" y="${y + Math.sin(a) * r * 0.5 - 1.5}" width="2" height="3" fill="#9a9a90" stroke="#3a3a36" stroke-width="${2 * u}"/>`); }
  else if (/sheep|pasture/.test(l)) { o.push(`<circle cx="${x}" cy="${y}" r="${r * 0.65}" fill="none" stroke="#7a5a32" stroke-width="${3 * u}" stroke-dasharray="${6 * u} ${3 * u}"/>`); for (let k = 0; k < 6; k++) o.push(`<circle cx="${x + (rnd() - 0.5) * r}" cy="${y + (rnd() - 0.5) * r}" r="0.9" fill="#fff"/>`); }
  else if (/woodcutter|lumber/.test(l)) { hut(-r * 0.3, -r * 0.2); for (let k = 0; k < 4; k++) o.push(`<rect x="${x + r * 0.1}" y="${y + k * 1.6}" width="${r * 0.5}" height="1.1" fill="#7a5030" stroke="#3a2010" stroke-width="${1.5 * u}"/>`); }
  else if (/windmill/.test(l)) { o.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="#9a6a42" stroke="#2a1608" stroke-width="${3 * u}"/><path d="M${x - 6},${y - 6}L${x + 6},${y + 6}M${x + 6},${y - 6}L${x - 6},${y + 6}" stroke="#5a3a20" stroke-width="${6 * u}"/>`); }
  else if (/camp|fire/.test(l)) { for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; o.push(`<path d="M${x + Math.cos(a) * r * 0.45 - 2.5},${y + Math.sin(a) * r * 0.45 + 2}l2.5,-4l2.5,4z" fill="#d8c8a0" stroke="#4a3a20" stroke-width="${2 * u}"/>`); } o.push(`<circle cx="${x}" cy="${y}" r="1.2" fill="#e0602a"/>`); }
  else hut(0, 0);
  return o.join("");
}

/** How many plain houses a place of this kind gets. */
const HOUSES: Record<string, number> = { capital: 60, major_site: 26, village: 22, port: 18, temple: 5, watchtower: 3, farm: 4, lumber: 5, mine: 4, quarry: 3, ruins: 6, crossroads: 2 };

const ROAD_PX: Record<string, number> = { highway: 30, road: 22, track: 12, pass: 20, bridge: 26, ford: 26, sea: 0 };
const GROUND: Record<string, string> = {
  plains: "#9cc46e", forest: "#9cc46e", hills: "#aab86e", farmland: "#d9c86e", redridge: "#c08458", volcanic: "#4a4040",
  marsh: "#7a8a5a", barren: "#a39d90", blasted: "#c0684a", tainted: "#6a5a48", jungle: "#4f9a50",
};
const WOODS: Record<string, string> = { forest: "#3f7a34", plains: "#4f8a3e", hills: "#5a8a44", jungle: "#2f6a30", tainted: "#3a3a2c", redridge: "#8a5a2c", farmland: "#6a8a3e" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pts = (p: Vec2[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const ring = (p: Vec2[]) => `M${pts(p).replace(/ /g, " L")}Z`;

function segDist(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const lineDist = (p: Vec2, line: Vec2[]) => line.slice(1).reduce((m, q, i) => Math.min(m, segDist(p, line[i], q)), Infinity);
function inRing(p: Vec2, r: Vec2[]) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  }
  return inside;
}
/** Direction of the nearest road at p (radians), so houses face the street. */
function roadAngle(p: Vec2, lines: Vec2[][]) {
  let best = Infinity, ang = 0;
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const d = segDist(p, l[i - 1], l[i]);
    if (d < best) { best = d; ang = Math.atan2(l[i][1] - l[i - 1][1], l[i][0] - l[i - 1][0]); }
  }
  return ang;
}
/** Seeded random numbers, so a plan is the same on every run. */
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

export interface PlaceExit { to: string; toId: string; kind: string; at: Vec2 }
export interface PlacePlan {
  id: string;
  svg: string;
  /** The same plan as a walk mask: black blocked, #555 road, #aaa open, white woods. */
  walkSvg: string;
  meta: { place: string; region: string; view: [number, number, number, number]; px: [number, number]; exits: PlaceExit[] };
  /** For every road end: the way in from the edge to the centre, in world units (the roads of the plan). */
  routes: (PlaceExit & { path: Vec2[] })[];
}

export function placePlan(world: WorldDef, place: SettlementDef, span = SPAN, opts: { labels?: boolean } = {}): PlacePlan {
  const [cx, cy] = place.pos;
  const W = span, H = (span * PX[1]) / PX[0];
  const x0 = cx - W / 2, y0 = cy - H / 2;
  const u = W / PX[0]; // world units per pixel
  const region = world.regions.find((r) => r.id === place.region)!;
  const area = world.areas?.find((a) => a.id === region.area);
  const rnd = rng(place.id);
  const inView = (p: Vec2, m = 0) => p[0] > x0 + m && p[0] < x0 + W - m && p[1] > y0 + m && p[1] < y0 + H - m;

  // The roads that reach the picture, and where each leaves it.
  const near = (p: Vec2) => world.settlements.reduce((a, b) => (Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1]) < Math.hypot(a.pos[0] - p[0], a.pos[1] - p[1]) ? b : a));
  const roads: (RoadDef & { to: string; toId: string })[] = [];
  for (const r of world.roads ?? []) {
    if (!r.points.some((p) => inView(p, -40)) || r.kind === "sea") continue;
    let line = r.points;
    const a = near(line[0]), b = near(line[line.length - 1]);
    if (b.id === place.id) line = [...line].reverse();
    const far = b.id === place.id ? a : b.id === place.id ? a : Math.hypot(line[0][0] - cx, line[0][1] - cy) < Math.hypot(line[line.length - 1][0] - cx, line[line.length - 1][1] - cy) ? b : a;
    roads.push({ ...r, points: line, to: far.name, toId: far.id });
  }
  const exits: { to: string; toId: string; kind: string; at: Vec2 }[] = [];
  for (const r of roads) {
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1], b = r.points[i];
      if (inView(a) && !inView(b)) {
        // Step along the segment to the frame.
        let t = 0;
        while (t < 1 && inView([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) t += 0.01;
        exits.push({ to: r.to, toId: r.toId, kind: r.kind, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] });
        break;
      }
    }
  }
  const roadLines = roads.map((r) => r.points);
  const water = (world.features ?? []).filter((f) => f.kind === "lake" || f.kind === "sea" || f.kind === "lava" || f.kind === "mountains");
  const ridges = (world.features ?? []).filter((f) => f.kind === "ridge");
  const rivers = (world.features ?? []).filter((f) => f.width);

  // Lay out the buildings: landmarks first, then houses along the roads near the centre.
  const placed: Building[] = [];
  const clear = (p: Vec2, r: number) =>
    inView(p, r + 4)
    && roadLines.every((l) => lineDist(p, l) > r + 4.5)
    && rivers.every((f) => lineDist(p, f.points) > r + (f.width ?? 0) / 2 + 2)
    && water.every((f) => !inRing(p, f.points) && lineDist(p, f.points) > r + 2)
    && ridges.every((f) => lineDist(p, f.points) > r + 3)
    && placed.every((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) > r + Math.max(...b.size) / 2 + 2.5);
  for (const lm of LANDMARKS[place.id] ?? []) {
    const r = Math.max(...lm.size) / 2;
    const want: Vec2 = [cx + Math.sin((lm.bearing * Math.PI) / 180) * lm.dist, cy - Math.cos((lm.bearing * Math.PI) / 180) * lm.dist];
    if (lm.kind === "square") { placed.push({ at: [cx, cy], size: lm.size, rot: 0, label: lm.label, kind: "square" }); continue; }
    let spot: Vec2 | undefined;
    for (let k = 0; k < 4000 && !spot; k++) {
      const a = k * 2.399, d = Math.sqrt(k) * 0.9;
      const p: Vec2 = [want[0] + Math.cos(a) * d, want[1] + Math.sin(a) * d];
      if (clear(p, r)) spot = p;
    }
    if (spot) placed.push({ at: spot, size: lm.size, rot: roadAngle(spot, roadLines), label: lm.label, kind: lm.kind ?? "landmark" });
  }
  const houses = HOUSES[place.kind] ?? 6;
  // The settlement keeps to the middle, at most about a fifth of the picture (Arek): the rest is woods, glades and side spots.
  const reach = place.kind === "capital" ? 70 : place.kind === "village" || place.kind === "major_site" ? 46 : 26;
  for (let n = 0, tries = 0; n < houses && tries < 6000; tries++) {
    // Houses cling to the roads: pick a road point near the centre and step to one side.
    const l = roadLines[Math.floor(rnd() * roadLines.length)];
    if (!l) break;
    const i = 1 + Math.floor(rnd() * (l.length - 1)), t = rnd();
    const a = l[i - 1], b = l[i];
    const q: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (Math.hypot(q[0] - cx, q[1] - cy) > reach * (0.4 + rnd() * 0.6)) continue;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), side = rnd() < 0.5 ? -1 : 1;
    const size: [number, number] = [6 + rnd() * 4, 5 + rnd() * 2.5];
    const off = 4 + size[1] / 2 + 3 + rnd() * 6;
    const p: Vec2 = [q[0] - Math.sin(ang) * off * side, q[1] + Math.cos(ang) * off * side];
    if (!clear(p, Math.max(...size) / 2)) continue;
    // A garden plot behind some houses, away from the street.
    const back = off + size[1] / 2 + 4.5;
    const g: Vec2 = [q[0] - Math.sin(ang) * back * side, q[1] + Math.cos(ang) * back * side];
    const garden = rnd() < 0.55 && clear(g, 4) ? { at: g, size: [size[0] * 0.9, 5] as [number, number] } : undefined;
    placed.push({ at: p, size, rot: ang + (rnd() - 0.5) * 0.15, kind: "house", door: q, garden });
    if (garden) placed.push({ at: g, size: [garden.size[0], 4], rot: ang, kind: "yard" });
    n++;
  }

  // Side spots out in the countryside, so the land round the settlement is never empty.
  const sideKinds = SIDE[(area?.name ?? "").toLowerCase()] ?? SIDE.default;
  const glades: { at: Vec2; r: number; label: string }[] = [];
  for (let k = 0, i = 0; k < 3000 && glades.length < 6; k++) {
    const p: Vec2 = [x0 + 16 + rnd() * (W - 32), y0 + 16 + rnd() * (H - 32)];
    const r = 10 + rnd() * 5;
    if (Math.hypot(p[0] - cx, p[1] - cy) < reach + r + 14 || glades.some((g) => Math.hypot(g.at[0] - p[0], g.at[1] - p[1]) < g.r + r + 18) || !clear(p, r - 3)) continue;
    const label = sideKinds[i++ % sideKinds.length];
    glades.push({ at: p, r, label });
    placed.push({ at: p, size: [r * 2, r * 2], rot: 0, label, kind: "glade" });
  }

  // Draw. Ground, woods outside a clearing round the place and along the roads, water, fields, roads, buildings.
  const ground = GROUND[region.terrain] ?? "#9cc46e";
  const woods = WOODS[region.terrain];
  const out: string[] = [];
  out.push(`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${woods ?? ground}"/>`);
  if (woods) {
    // The clearing: round the houses, and a band along every road.
    out.push(`<g fill="${ground}" stroke="${ground}" stroke-linecap="round" stroke-linejoin="round">`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${reach * 0.95}"/>`);
    for (const l of roadLines) out.push(`<polyline points="${pts(l)}" fill="none" stroke-width="${24}"/>`);
    for (const b of placed) out.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${b.kind === "glade" ? b.size[0] / 2 : Math.max(...b.size) * 0.9}"/>`);
    out.push(`</g>`);
  }
  for (const s of world.sketches ?? []) {
    if (!inView(s.pos, -30)) continue;
    const size = s.size ?? 24, t = `translate(${s.pos[0]} ${s.pos[1]}) rotate(${s.angle ?? 0})`;
    if (s.kind === "field") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#crop)" stroke="#7a5a32" stroke-width="${2 * u}" transform="${t}"/>`);
    else if (s.kind === "vineyard") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#vine)" stroke="#5a4a2a" stroke-width="${2 * u}" transform="${t}"/>`);
  }
  for (const f of water) {
    const fill = ({ sea: "#2f74b0", lake: "#3f86c0", lava: "#ff6a1a", mountains: "#8a8070" } as Record<string, string>)[f.kind] ?? "#888";
    out.push(`<path d="${ring(f.points)}${(f.holes ?? []).map(ring).join("")}" fill="${fill}" fill-rule="evenodd" stroke="${f.kind === "mountains" ? "#4a4036" : "#2a5a80"}" stroke-width="${3 * u}"/>`);
    if (f.kind === "mountains") out.push(`<path d="${ring(f.points)}" fill="url(#peaks)"/>`);
  }
  for (const f of rivers) out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="${f.kind === "lava" ? "#ff6a1a" : "#3f86c0"}" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const f of (world.features ?? []).filter((f) => f.kind === "ridge")) out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="#6d5a44" stroke-width="${8 * u}" stroke-dasharray="${6 * u} ${4 * u}" stroke-linecap="round"/>`);
  for (const r of roads) {
    const w = (ROAD_PX[r.kind] ?? 22) * u;
    out.push(`<polyline points="${pts(r.points)}" fill="none" stroke="#5a3e22" stroke-width="${w + 6 * u}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<polyline points="${pts(r.points)}" fill="none" stroke="${r.kind === "highway" ? "#e8dcc0" : "#d4b27a"}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  // Small paths from the doors to the street, under the houses.
  for (const b of placed) if (b.door) out.push(`<line x1="${b.door[0]}" y1="${b.door[1]}" x2="${b.at[0]}" y2="${b.at[1]}" stroke="#c9a86a" stroke-width="${8 * u}" stroke-linecap="round"/>`);
  // Lone trees and bushes in the open ground, so the plan is not bare.
  const trees: Vec2[] = [];
  for (let k = 0; k < 400 && trees.length < 70; k++) {
    const p: Vec2 = [x0 + rnd() * W, y0 + rnd() * H];
    const d = Math.hypot(p[0] - cx, p[1] - cy);
    if (d < 10 || !clear(p, 2.5) || trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 5)) continue;
    trees.push(p);
  }
  for (const t of trees) out.push(`<circle cx="${t[0]}" cy="${t[1]}" r="${2 + rnd() * 1.6}" fill="#2f6a2a" stroke="#1f4a1a" stroke-width="${2 * u}"/>`);
  const labels: string[] = [];
  for (const b of placed) {
    const [w, h] = b.size;
    const t = `translate(${b.at[0]} ${b.at[1]}) rotate(${(b.rot * 180) / Math.PI})`;
    if (b.kind === "glade") out.push(gladeSvg(b.label ?? "", b.at, b.size[0] / 2, u, rnd));
    else if (b.kind === "square") out.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${w / 2}" fill="#c9c0ad" stroke="#5a4a3a" stroke-width="${3 * u}"/><circle cx="${b.at[0]}" cy="${b.at[1]}" r="${w / 9}" fill="#3f86c0" stroke="#5a4a3a" stroke-width="${2 * u}"/>`);
    else if (b.kind === "yard") out.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="url(#garden)" stroke="#6a5030" stroke-width="${2 * u}" transform="${t}"/>`);
    else if (b.kind === "tents") for (let k = 0; k < 3; k++) out.push(`<rect x="${-w / 2 + (k * w) / 3 + 0.4}" y="${-h / 2}" width="${w / 3 - 0.8}" height="${h}" fill="${["#c0453a", "#e8dcc0", "#3a6ab0"][k]}" stroke="#3a2a1a" stroke-width="${2 * u}" transform="${t}"/>`);
    else out.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${b.kind === "landmark" ? "#7a4a2a" : "#9a6a42"}" stroke="#2a1608" stroke-width="${3 * u}" transform="${t}"/><line x1="${-w / 2}" y1="0" x2="${w / 2}" y2="0" stroke="#2a1608" stroke-width="${2 * u}" transform="${t}"/>`);
    if (b.label) labels.push(`<text x="${Math.min(x0 + W - 90 * u, Math.max(x0 + 90 * u, b.at[0]))}" y="${Math.max(y0 + 20 * u, b.at[1] - Math.max(w, h) / 2 - 6 * u)}" font-size="${17 * u}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#111" stroke="#fff" stroke-width="${4 * u}" paint-order="stroke">${esc(b.label)}</text>`);
  }
  for (const e of exits) {
    const fx = (e.at[0] - x0) / W, fy = (e.at[1] - y0) / H;
    const anchor = fx < 0.02 ? "start" : fx > 0.98 ? "end" : "middle";
    const lx = e.at[0] + (fx < 0.02 ? 6 * u : fx > 0.98 ? -6 * u : 0), ly = e.at[1] + (fy < 0.02 ? 28 * u : fy > 0.98 ? -14 * u : -16 * u);
    labels.push(`<text x="${lx}" y="${ly}" font-size="${17 * u}" text-anchor="${anchor}" font-family="sans-serif" font-weight="bold" fill="#7a0010" stroke="#fff" stroke-width="${4 * u}" paint-order="stroke">to ${esc(e.to)}</text>`);
  }
  const defs = `<defs>
    <pattern id="crop" width="${8 * u}" height="${8 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="${8 * u}" height="${8 * u}" fill="#e8d46a"/><rect width="${3 * u}" height="${8 * u}" fill="#c7a94a"/></pattern>
    <pattern id="garden" width="${6 * u}" height="${6 * u}" patternUnits="userSpaceOnUse"><rect width="${6 * u}" height="${6 * u}" fill="#7a8a3a"/><rect width="${3 * u}" height="${6 * u}" fill="#5a6a2a"/></pattern>
    <pattern id="vine" width="${8 * u}" height="${8 * u}" patternUnits="userSpaceOnUse"><rect width="${8 * u}" height="${8 * u}" fill="#b8c47a"/><rect width="${3 * u}" height="${8 * u}" fill="#6a4a7a"/></pattern>
    <pattern id="peaks" width="${24 * u}" height="${18 * u}" patternUnits="userSpaceOnUse"><path d="M0,${18 * u} L${12 * u},0 L${24 * u},${18 * u}" fill="none" stroke="#4a4036" stroke-width="${2 * u}"/></pattern>
  </defs>`;
  if (opts.labels === false) labels.length = 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${W} ${H}" width="${PX[0]}" height="${PX[1]}">${defs}${out.join("")}${labels.join("")}</svg>`;

  // The walk mask: the same shapes in the colours of walk.png. Roads go over water, so they bridge it.
  const mask: string[] = [`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${woods ? "#fff" : "#aaa"}"/>`];
  if (woods) {
    mask.push(`<g fill="#aaa" stroke="#aaa" stroke-linecap="round" stroke-linejoin="round"><circle cx="${cx}" cy="${cy}" r="${reach * 0.95}"/>`);
    for (const l of roadLines) mask.push(`<polyline points="${pts(l)}" fill="none" stroke-width="${24}"/>`);
    for (const b of placed) mask.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${b.kind === "glade" ? b.size[0] / 2 : Math.max(...b.size) * 0.9}"/>`);
    mask.push(`</g>`);
  }
  for (const t of trees) mask.push(`<circle cx="${t[0]}" cy="${t[1]}" r="3" fill="#fff"/>`);
  for (const f of water) mask.push(`<path d="${ring(f.points)}${(f.holes ?? []).map(ring).join("")}" fill="#000" fill-rule="evenodd"/>`);
  for (const f of [...rivers, ...ridges]) mask.push(`<polyline points="${pts(f.points)}" fill="none" stroke="#000" stroke-width="${f.width ?? 8 * u}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const r of roads) mask.push(`<polyline points="${pts(r.points)}" fill="none" stroke="#555" stroke-width="${(ROAD_PX[r.kind] ?? 22) * u}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const b of placed) {
    const [w, h] = b.size;
    if (b.kind === "square") mask.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${w / 9}" fill="#000"/>`);
    else if (b.kind === "house" || b.kind === "landmark" || b.kind === "tents") mask.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="#000" transform="translate(${b.at[0]} ${b.at[1]}) rotate(${(b.rot * 180) / Math.PI})"/>`);
  }
  const walkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${W} ${H}" width="${PX[0]}" height="${PX[1]}">${mask.join("")}</svg>`;

  // Ways in: along each road from its edge point to the point nearest the centre, then to the centre.
  const routes = exits.map((e) => {
    const r = roads.find((x) => x.toId === e.toId && x.kind === e.kind) ?? roads[0];
    const inside = r.points.filter((p) => inView(p));
    const near = inside.reduce((a, b, i) => (Math.hypot(b[0] - cx, b[1] - cy) < Math.hypot(inside[a][0] - cx, inside[a][1] - cy) ? i : a), 0);
    const start = inside.findIndex((p) => Math.hypot(p[0] - e.at[0], p[1] - e.at[1]) === Math.min(...inside.map((q) => Math.hypot(q[0] - e.at[0], q[1] - e.at[1]))));
    const part = start <= near ? inside.slice(start, near + 1) : inside.slice(near, start + 1).reverse();
    return { ...e, path: [e.at, ...part, place.pos] as Vec2[] };
  });
  return { id: place.id, svg, walkSvg, meta: { place: place.id, region: region.id, view: [x0, y0, W, H], px: PX, exits }, routes };
}

/** "top-left", "middle"... of the picture, for prompts. */
export function edgeWord(p: Vec2, [x0, y0, W, H]: [number, number, number, number]) {
  const fx = (p[0] - x0) / W, fy = (p[1] - y0) / H;
  const v = fy < 0.33 ? "top" : fy > 0.67 ? "bottom" : "", h = fx < 0.33 ? "left" : fx > 0.67 ? "right" : "";
  return v || h ? `${v}${v && h ? "-" : ""}${h}` : "middle";
}
