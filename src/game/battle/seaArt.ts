import type { ShipKind } from "../../core/data/naval";
import { shipClass, type ShipClass, type ShipStyle } from "../../core/battle/shipClasses";
import { hordeDeck, hordeEmblem, hordeHull, hordeOutside, hordeSail, hordeWood } from "./hordeShips";
import { gunAlong, SEA_H, SHIP_DRAW, SEA_W, SKERRIES } from "../../core/battle/seaSim";

/**
 * Pictures of the sea battle, all drawn in code: the sea with its skerries, hulls and sails from above,
 * the crews, the ghosts and the beast. Every picture is painted once at SCALE pixels per unit and reused.
 */
export const SCALE = 4;
export type SeaLook = "ship" | "ghost" | "beast";

/**
 * What stands on a deck: masts [place along the ship, half of the yard], or the chimneys [along, across,
 * radius] and paddle wheels [along, length] of the dwarven steamers. As many as `masts` in shipClasses.ts.
 */
interface Rig { masts?: readonly (readonly [number, number])[]; lateen?: boolean; stacks?: readonly (readonly [number, number, number])[]; wheel?: readonly [number, number] }
const RIGS: Record<ShipKind, Rig> = {
  transport: { masts: [[-9, 9.5], [9.5, 10.5]] },
  caravel: { masts: [[-9, 8], [5, 10]], lateen: true },
  galleon: { masts: [[-18, 10.5], [-1, 14], [16, 11.5]] },
  cutter: { masts: [[-1, 11.5]], lateen: true },
  warship: { masts: [[-13.5, 9.2], [0.5, 12], [13, 10]] },
  fireship: { masts: [[-12, 9.6], [9.5, 10.6]] },
  liner: { masts: [[-20, 11.5], [0, 15], [19, 12.5]] },
  barge: { stacks: [[-13.5, 0, 2.5]] },
  steamer: { stacks: [[-3, 0, 2.2]], wheel: [-2, 11] },
  ark: { stacks: [[-18.5, -4.6, 2.5], [-18.5, 4.6, 2.5]], wheel: [-4, 14] },
  ram: { stacks: [[-9, 0, 2.3]], wheel: [-7, 11] },
  ironclad: { stacks: [[-13, 0, 3]] },
  mortar: { stacks: [[-15, 0, 2.4]] },
  runeship: { stacks: [[-18, -5, 2.8], [-18, 5, 2.8]], wheel: [-8, 15] },
  or_hauler: { masts: [[-1, 11]] },
  or_wolfboat: { masts: [[-2, 9.5]] },
  or_camp: { masts: [[-6, 12], [15, 10]] },
  or_reaver: { masts: [[-9, 9], [7, 9.6]] },
  or_spikeship: { masts: [[-12, 9.6], [7, 11.4]] },
  or_catapult: { masts: [[2, 9.5]] },
  or_dread: { masts: [[-20, 11.5], [-5, 14.5], [16, 12]] },
  ta_raft: { masts: [[-4, 11.5]], lateen: true },
  ta_canoe: { masts: [[0, 9.5]], lateen: true },
  ta_village: { masts: [[-9, 11.5], [9, 11.5]], lateen: true },
  ta_outrigger: { masts: [[-2, 11]], lateen: true },
  ta_hornship: { masts: [[-12, 10], [4, 11.5]] },
  ta_totemship: { masts: [[-11, 11.5]] },
  ta_mesa: { masts: [[-17, 12], [19, 11]] },
};
export const rigOf = (kind: ShipKind): Rig => RIGS[kind] ?? RIGS.warship;

/** A small repeatable stream of numbers for the paintings and the crews; never touches the rules. */
export function dice(seed: number) {
  let s = seed | 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext("2d")!];
}

export function tint(color: string, other: string, t: number) {
  const parse = (c: string) => {
    let h = c.replace("#", "");
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(color), b = parse(other);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

/** Soft round spot: smoke, glow, foam. */
export function spot(stops: [number, string][], size = 64): HTMLCanvasElement {
  const [c, k] = sheet(size, size);
  const g = k.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) g.addColorStop(p, col);
  k.fillStyle = g;
  k.fillRect(0, 0, size, size);
  return c;
}

/** The one shared sea: depth, swell, shallows and skerries. */
export function paintSea(scale = 2): HTMLCanvasElement {
  const margin = 160;
  const [c, k] = sheet((SEA_W + margin * 2) * scale, (SEA_H + margin * 2) * scale);
  const r = dice(77);
  k.scale(scale, scale);
  k.translate(margin, margin);
  const deep = k.createLinearGradient(0, -margin, SEA_W * 0.4, SEA_H + margin);
  deep.addColorStop(0, "#1f5a68");
  deep.addColorStop(0.5, "#174a5b");
  deep.addColorStop(1, "#113a4c");
  k.fillStyle = deep;
  k.fillRect(-margin, -margin, SEA_W + margin * 2, SEA_H + margin * 2);
  // Broad patches of lighter and darker water.
  for (let i = 0; i < 90; i++) {
    const x = r() * (SEA_W + margin * 2) - margin, y = r() * (SEA_H + margin * 2) - margin, s = 60 + r() * 170;
    const g = k.createRadialGradient(x, y, 0, x, y, s), light = r() < 0.5;
    g.addColorStop(0, light ? "rgba(74,148,152,.16)" : "rgba(6,28,42,.2)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    k.fillStyle = g;
    k.save(); k.translate(x, y); k.scale(1.8, 0.7); k.translate(-x, -y); k.fillRect(x - s, y - s, s * 2, s * 2); k.restore();
  }
  // The swell: thousands of short, broken crests running the same way.
  k.lineCap = "round";
  for (let i = 0; i < 9500; i++) {
    const x = r() * (SEA_W + margin * 2) - margin, y = r() * (SEA_H + margin * 2) - margin, l = 4 + r() * 15, up = r() * 2.4;
    k.strokeStyle = r() < 0.62 ? `rgba(150,206,204,${0.05 + r() * 0.12})` : `rgba(4,26,38,${0.08 + r() * 0.16})`;
    k.lineWidth = 0.4 + r() * 0.9;
    k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + l / 2, y - up, x + l, y + up * 0.3); k.stroke();
  }
  for (const [x, y, rad] of SKERRIES) skerry(k, x, y, rad, r);
  return c;
}

function blob(k: CanvasRenderingContext2D, x: number, y: number, rad: number, rough: number, r: () => number) {
  const n = 18, pts = Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2, d = rad * (1 - rough / 2 + r() * rough);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  k.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (!i) k.moveTo(mx, my);
    else k.quadraticCurveTo(p[0], p[1], mx, my);
  }
  k.closePath();
}

function skerry(k: CanvasRenderingContext2D, x: number, y: number, rad: number, r: () => number) {
  const shoal = k.createRadialGradient(x, y, rad * 0.5, x, y, rad * 2.1);
  shoal.addColorStop(0, "rgba(120,196,178,.62)");
  shoal.addColorStop(0.5, "rgba(84,164,158,.34)");
  shoal.addColorStop(1, "rgba(60,130,140,0)");
  k.fillStyle = shoal;
  k.beginPath(); k.arc(x, y, rad * 2.1, 0, 7); k.fill();
  // Surf, rock, moss and the lit side.
  for (const [grow, a] of [[1.2, 0.2], [1.1, 0.45], [1.03, 0.8]] as const) { blob(k, x, y, rad * grow, 0.2, r); k.fillStyle = `rgba(232,246,240,${a})`; k.fill(); }
  blob(k, x + 1, y + 2, rad * 0.98, 0.28, r); k.fillStyle = "#2f3431"; k.fill();
  blob(k, x, y, rad * 0.9, 0.3, r); k.fillStyle = "#6d7065"; k.fill();
  k.save(); k.clip();
  for (let i = 0; i < rad * 3; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * rad * 0.85, s = 2 + r() * rad * 0.2;
    blob(k, x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0.6, r);
    k.fillStyle = ["#8c8d7e", "#565a51", "#7d7f71", "#5c6b43", "#6f7f4c", "#a3a28f"][Math.floor(r() * 6)];
    k.fill();
  }
  const light = k.createLinearGradient(x - rad, y - rad, x + rad, y + rad);
  light.addColorStop(0, "rgba(255,246,214,.3)");
  light.addColorStop(0.5, "rgba(0,0,0,0)");
  light.addColorStop(1, "rgba(0,10,16,.5)");
  k.fillStyle = light;
  k.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  k.restore();
}

/** Outline of a hull lying along x, bow to the right: round and sharp ones of wood, angular ones of iron. */
function hullPath(k: CanvasRenderingContext2D, cls: ShipClass, grow = 0) {
  const a = cls.long / 2 + grow, b = cls.wide / 2 + grow;
  const sides = (points: [number, number][]) => {
    k.moveTo(...points[0]);
    for (const p of points.slice(1)) k.lineTo(...p);
    for (const [x, y] of [...points].reverse()) k.lineTo(x, -y);
  };
  k.beginPath();
  const horde = hordeHull(cls);
  if (horde) sides(horde.map(([x, y]) => [x * a, y * b]));
  else if (cls.style === "dwarf") {
    if (cls.id === "ram") sides([[a, -b * 0.12], [a * 0.42, -b * 0.8], [a * 0.1, -b], [-a * 0.82, -b], [-a, -b * 0.55]]);
    else if (cls.id === "barge") sides([[a, -b * 0.62], [a * 0.82, -b * 0.96], [-a * 0.86, -b], [-a, -b * 0.72]]);
    else if (cls.id === "steamer") sides([[a, -b * 0.2], [a * 0.62, -b * 0.86], [a * 0.3, -b], [-a * 0.8, -b], [-a, -b * 0.6]]);
    else sides([[a, -b * 0.3], [a * 0.76, -b * 0.84], [a * 0.52, -b], [-a * 0.8, -b], [-a, -b * 0.62]]);
  } else if (cls.role === "warship" || cls.id === "caravel") {
    k.moveTo(a, 0);
    k.bezierCurveTo(a * 0.82, -b * 0.75, a * 0.5, -b, a * 0.1, -b);
    k.lineTo(-a * 0.78, -b * 0.86);
    k.quadraticCurveTo(-a, -b * 0.8, -a, -b * 0.55);
    k.lineTo(-a, b * 0.55);
    k.quadraticCurveTo(-a, b * 0.8, -a * 0.78, b * 0.86);
    k.lineTo(a * 0.1, b);
    k.bezierCurveTo(a * 0.5, b, a * 0.82, b * 0.75, a, 0);
  } else {
    k.moveTo(a, 0);
    k.bezierCurveTo(a * 0.98, -b * 0.6, a * 0.75, -b, a * 0.35, -b);
    k.lineTo(-a * 0.7, -b * 0.95);
    k.quadraticCurveTo(-a, -b * 0.8, -a, -b * 0.4);
    k.lineTo(-a, b * 0.4);
    k.quadraticCurveTo(-a, b * 0.8, -a * 0.7, b * 0.95);
    k.lineTo(a * 0.35, b);
    k.bezierCurveTo(a * 0.75, b, a * 0.98, b * 0.6, a, 0);
  }
  k.closePath();
}

const PAD = 12;
const cache = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement) {
  let c = cache.get(key);
  if (!c) cache.set(key, (c = make()));
  return c;
}

const BRONZE = "#b9803f", BRASS = "#e0b469", IRON = "#454b52";

/** Hatches with what lies under them. */
function cargo(k: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number) {
  k.fillStyle = "#22160b"; k.fillRect(x, y, w, h);
  for (let px = x + 0.6; px + 2 < x + w; px += 2.4) for (let py = y + 0.6; py + 2 < y + h; py += 2.5) {
    k.fillStyle = ["#c7a468", "#8d6a3c", "#a8553c", "#b8ab86", "#6f7f56"][Math.floor(r() * 5)];
    if (r() < 0.7) k.fillRect(px, py, 2, 2);
    else { k.beginPath(); k.arc(px + 1, py + 1, 1, 0, 7); k.fill(); }
  }
}
function grating(k: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, line: string) {
  k.fillStyle = "#23150a"; k.fillRect(x, y, w, h);
  k.strokeStyle = line; k.lineWidth = 0.28;
  for (let i = 1; i < w; i++) { k.beginPath(); k.moveTo(x + i, y); k.lineTo(x + i, y + h); k.stroke(); }
  for (let i = 1; i < h; i++) { k.beginPath(); k.moveTo(x, y + i); k.lineTo(x + w, y + i); k.stroke(); }
}
/** Signs of our own making, straight strokes as if cut with a chisel. */
function rune(k: CanvasRenderingContext2D, x: number, y: number, size: number, n: number) {
  const marks = [[0, -1, 0, 1, 0, -1, 0.7, -0.3, 0, 0.1, 0.7, 0.8], [-0.6, -1, -0.6, 1, 0.6, -1, 0.6, 1, -0.6, 0, 0.6, -0.4], [0, -1, 0, 1, -0.7, -0.4, 0.7, 0.4], [-0.6, 1, 0, -1, 0, -1, 0.6, 1, -0.3, 0.2, 0.3, 0.2], [-0.6, -1, 0.6, 0, 0.6, 0, -0.6, 1]][n % 5];
  k.beginPath();
  for (let i = 0; i < marks.length; i += 4) { k.moveTo(x + marks[i] * size, y + marks[i + 1] * size); k.lineTo(x + marks[i + 2] * size, y + marks[i + 3] * size); }
  k.stroke();
}
function bolts(k: CanvasRenderingContext2D, points: [number, number][], size = 0.32) {
  for (const [x, y] of points) {
    k.fillStyle = "rgba(0,0,0,.45)"; k.beginPath(); k.arc(x + 0.12, y + 0.16, size, 0, 7); k.fill();
    k.fillStyle = BRASS; k.beginPath(); k.arc(x, y, size, 0, 7); k.fill();
  }
}

/** Decks of the dwarven ships: plates, rivets, bronze, and the machine each of them is built around. */
function ironDeck(k: CanvasRenderingContext2D, cls: ShipClass, color: string, r: () => number) {
  const { long, wide, id } = cls, a = long / 2, b = wide / 2;
  for (let x = -a; x < a; x += 4.6) for (let y = -b; y < b; y += 4.2) {
    k.fillStyle = tint(IRON, r() < 0.5 ? "#6b7178" : "#2c3136", 0.12 + r() * 0.4);
    k.fillRect(x + 0.12, y + 0.12, 4.4, 4);
    bolts(k, [[x + 0.7, y + 0.7], [x + 4, y + 0.7], [x + 0.7, y + 3.5], [x + 4, y + 3.5]], 0.17);
  }
  // A strip of dark oak amidships, for warm feet.
  for (let y = -b * 0.42; y < b * 0.42; y += 1.1) { k.fillStyle = tint("#5b3d24", "#2a1a0e", r() * 0.5); k.fillRect(-a * 0.86, y, long * 0.78, 0.95); }
  const box = (x: number, y: number, w: number, h: number, fill: string, trim = BRONZE) => {
    k.fillStyle = "rgba(0,0,0,.42)"; k.fillRect(x + 0.7, y + 1, w, h);
    k.fillStyle = fill; k.fillRect(x, y, w, h);
    k.fillStyle = "rgba(255,240,210,.16)"; k.fillRect(x, y, w, 0.7);
    k.strokeStyle = trim; k.lineWidth = 0.55; k.strokeRect(x, y, w, h);
  };
  // Boiler house round the chimneys.
  for (const [x, y, rad] of rigOf(id).stacks ?? []) {
    box(x - rad - 1.6, y - rad - 1.1, rad * 2 + 3.2, rad * 2 + 2.2, "#34383d");
    bolts(k, [[x - rad - 1, y - rad - 0.5], [x + rad + 1, y - rad - 0.5], [x - rad - 1, y + rad + 0.5], [x + rad + 1, y + rad + 0.5]]);
  }
  if (id === "barge") for (const x of [-7, 2, 10]) cargo(k, x, -5.2, 7, 10.4, r);
  if (id === "steamer") { cargo(k, 3.5, -3, 7.5, 6, r); box(-14.5, -3, 6, 6, tint(color, "#1b1d20", 0.35)); }
  if (id === "ark") {
    // A long hall with a ridged roof: a clan travels under it.
    box(-11.5, -7, 27, 14, "#59616a");
    for (let x = -10; x < 15; x += 3) { k.strokeStyle = "rgba(0,0,0,.35)"; k.lineWidth = 0.35; k.beginPath(); k.moveTo(x, -7); k.lineTo(x, 7); k.stroke(); }
    k.fillStyle = "rgba(255,244,214,.13)"; k.fillRect(-11.5, -7, 27, 7);
    k.strokeStyle = BRASS; k.lineWidth = 0.8; k.beginPath(); k.moveTo(-11.5, 0); k.lineTo(15.5, 0); k.stroke();
    k.fillStyle = color; k.fillRect(-1, -7, 5, 14); k.strokeStyle = BRASS; k.lineWidth = 0.6; rune(k, 1.5, -3.4, 1.9, 1); rune(k, 1.5, 3.6, 1.9, 3);
  }
  if (id === "ram") {
    k.fillStyle = "#23272b"; k.beginPath(); k.moveTo(a, 0); k.lineTo(a * 0.36, -b * 0.72); k.lineTo(a * 0.2, 0); k.lineTo(a * 0.36, b * 0.72); k.fill();
    k.strokeStyle = BRONZE; k.lineWidth = 0.7; for (const x of [0.42, 0.56, 0.7]) { k.beginPath(); k.moveTo(a * x, -b * (1 - x) * 1.1); k.lineTo(a * (x + 0.14), 0); k.lineTo(a * x, b * (1 - x) * 1.1); k.stroke(); }
    box(-2.5, -3, 6, 6, tint(color, "#1b1d20", 0.25));
  }
  if (id === "ironclad" || id === "runeship") {
    // Sloping armour over the battery.
    const x0 = -a * 0.36, x1 = a * 0.5, y = b * 0.68;
    k.fillStyle = "rgba(0,0,0,.4)"; k.fillRect(x0 + 0.8, -y + 1.2, x1 - x0, y * 2);
    k.beginPath(); k.moveTo(x0, -y); k.lineTo(x1 - 2.5, -y); k.lineTo(x1, -y * 0.5); k.lineTo(x1, y * 0.5); k.lineTo(x1 - 2.5, y); k.lineTo(x0, y); k.closePath();
    k.fillStyle = "#5c646c"; k.fill(); k.strokeStyle = BRONZE; k.lineWidth = 0.8; k.stroke();
    k.fillStyle = "rgba(255,244,214,.14)"; k.fillRect(x0, -y, x1 - x0 - 2.5, y * 0.45);
    k.fillStyle = "rgba(0,0,0,.24)"; k.fillRect(x0, y * 0.55, x1 - x0 - 2.5, y * 0.45);
    for (let x = x0 + 1.5; x < x1 - 3; x += 2.4) bolts(k, [[x, -y + 0.9], [x, y - 0.9]], 0.3);
    if (id === "ironclad") { k.fillStyle = color; k.fillRect(x0 + 5, -y, 4, y * 2); k.strokeStyle = BRASS; k.lineWidth = 0.7; rune(k, x0 + 7, 0, 2.3, 0); }
    else {
      // The rune gun: a ring of signs round a crystal.
      k.fillStyle = "#262b31"; k.beginPath(); k.arc(3, 0, 6.6, 0, 7); k.fill(); k.strokeStyle = BRASS; k.lineWidth = 0.8; k.stroke();
      k.strokeStyle = "#86dcff"; k.lineWidth = 0.42;
      for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2; rune(k, 3 + Math.cos(w) * 4.8, Math.sin(w) * 4.8, 0.95, i); }
      k.fillStyle = "#3b7fae"; k.beginPath(); k.moveTo(6, 0); k.lineTo(3, -2.4); k.lineTo(0, 0); k.lineTo(3, 2.4); k.fill();
      k.fillStyle = "#c9f3ff"; k.beginPath(); k.moveTo(5, 0); k.lineTo(3, -1.3); k.lineTo(2, 0); k.fill();
      for (const y2 of [-1, 1]) { k.fillStyle = color; k.fillRect(-a * 0.33, y2 * b * 0.45 - 1.6, 5, 3.2); }
    }
  }
  if (id === "mortar") for (const x of [-3.5, 8.5]) {
    k.fillStyle = "#24282c"; k.beginPath(); k.arc(x, 0, 5.2, 0, 7); k.fill(); k.strokeStyle = BRONZE; k.lineWidth = 0.9; k.stroke();
    k.fillStyle = "#6f5430"; k.beginPath(); k.arc(x, 0, 3.3, 0, 7); k.fill(); k.strokeStyle = BRASS; k.lineWidth = 0.6; k.stroke();
    k.fillStyle = "#0c0c0d"; k.beginPath(); k.arc(x + 0.5, 0, 2, 0, 7); k.fill();
    for (const [dx, dy] of [[-5.6, -5.4], [-4, -6.3], [-5.8, 5.6]]) { k.fillStyle = "#17191b"; k.beginPath(); k.arc(x + dx, dy, 1.05, 0, 7); k.fill(); }
  }
}

/** The hull and deck, bow to the right. The guns are drawn live, because they kick (see `barrel`). */
export function hullPicture(kind: ShipKind, color: string, look: SeaLook) {
  return once(`hull:${kind}:${color}:${look}`, () => {
    const cls = shipClass(kind), { long, wide } = cls, id = cls.id, dwarf = cls.style === "dwarf", horde = !!hordeWood(cls);
    const [c, k] = sheet((long + PAD * 2) * SCALE, (wide + PAD * 2) * SCALE);
    const r = dice(long * 7 + wide);
    k.scale(SCALE, SCALE);
    k.translate(long / 2 + PAD, wide / 2 + PAD);
    const ghost = look === "ghost", a = long / 2, stern = -a;
    const wood = ghost ? ["#31534f", "#5f8f86", "#44706a"] : dwarf ? ["#1f2327", "#6b7178", IRON] : hordeWood(cls)
      ?? { transport: ["#43290f", "#bb8f58", "#9c7243"], caravel: ["#4a3116", "#d0ab72", "#b58c55"], galleon: ["#3b2310", "#b98a4d", "#94683a"], cutter: ["#33241a", "#9c7a56", "#7c5d3f"], fireship: ["#241712", "#8a5a3e", "#694130"], liner: ["#2e1a0e", "#b07d45", "#8a5c30"] }[id] ?? ["#38200f", "#a87a48", "#8b6036"];
    // Bowsprit or beak, side of the hull, wale in the team colour, deck.
    if (id === "ram") {
      k.fillStyle = "#15181b"; k.beginPath(); k.moveTo(a + 10, 0); k.lineTo(a - 7, -4); k.lineTo(a - 7, 4); k.closePath(); k.fill();
      k.fillStyle = "#8d959c"; k.beginPath(); k.moveTo(a + 9, -0.2); k.lineTo(a - 6, -3); k.lineTo(a - 6, -0.2); k.closePath(); k.fill();
      k.strokeStyle = BRONZE; k.lineWidth = 0.8; k.beginPath(); k.moveTo(a + 1, -2.2); k.lineTo(a + 1, 2.2); k.moveTo(a + 4, -1.4); k.lineTo(a + 4, 1.4); k.stroke();
    } else if (dwarf) {
      // A bronze face looks out from every bow: brow, nose and a square beard.
      k.fillStyle = "#6d4a21"; k.fillRect(a - 2, -3, 5.4, 6); k.fillStyle = BRONZE; k.fillRect(a - 2, -2.5, 4.7, 5);
      k.fillStyle = BRASS; k.fillRect(a + 0.4, -0.6, 3.4, 1.2); k.fillStyle = "#1c1206"; k.fillRect(a + 0.6, -1.9, 0.9, 0.9); k.fillRect(a + 0.6, 1, 0.9, 0.9);
    } else if (horde) hordeOutside(k, cls, color);
    else {
      k.strokeStyle = wood[0]; k.lineCap = "round";
      k.lineWidth = 1.5; k.beginPath(); k.moveTo(a - 3, 0); k.lineTo(a + (cls.role === "warship" || id === "caravel" ? 10 : 6), 0); k.stroke();
    }
    hullPath(k, cls, 0.9); k.fillStyle = wood[0]; k.fill();
    hullPath(k, cls, 0.1); k.strokeStyle = ghost ? tint(color, "#dffcf4", 0.3) : tint(color, "#ffffff", 0.12); k.lineWidth = 1.3; k.stroke();
    if (dwarf) { hullPath(k, cls, -0.75); k.strokeStyle = BRONZE; k.lineWidth = 0.7; k.stroke(); }
    hullPath(k, cls, -0.9); k.fillStyle = wood[2]; k.fill();
    k.save();
    k.clip();
    if (dwarf) ironDeck(k, cls, color, r);
    else {
      for (let y = -wide / 2; y < wide / 2; y += 1.15) {
        let x = -a - r() * 8;
        while (x < a) {
          const l = 6 + r() * 9;
          k.fillStyle = tint(wood[2], r() < 0.5 ? wood[1] : wood[0], 0.1 + r() * 0.4);
          k.fillRect(x, y, l - 0.18, 1);
          x += l;
        }
      }
      if (horde) hordeDeck(k, cls, color, (x, y, w, h) => cargo(k, x, y, w, h, r));
      // Quarterdeck, hatches, rails.
      const raised = (from: number, to: number, edge: number, lift: number) => {
        k.fillStyle = tint(wood[1], wood[0], lift); k.fillRect(from, -wide / 2, to - from, wide);
        k.fillStyle = "rgba(20,10,4,.5)"; k.fillRect(edge, -wide / 2, 0.8, wide);
        k.fillStyle = "rgba(20,10,4,.28)"; k.fillRect(edge + (edge > from ? 0.8 : -1.2), -wide / 2, 1.2, wide);
      };
      if (id === "liner" || id === "galleon") raised(stern, stern + long * 0.3, stern + long * 0.3, 0.2);
      if (!horde) raised(stern, stern + long * (id === "caravel" || id === "cutter" ? 0.16 : 0.2), stern + long * (id === "caravel" || id === "cutter" ? 0.16 : 0.2), 0.06);
      if (id === "liner" || id === "galleon") raised(a - long * 0.17, a, a - long * 0.17, 0.12);
      const line = ghost ? "#7ab8ac" : "#c39a5f";
      if (horde) { /* its own deck, above */ }
      else if (id === "transport") for (const x of [-8.5, 2.5]) cargo(k, x, -4.2, 8, 8.4, r);
      else if (id === "caravel") cargo(k, -2.5, -2.3, 6, 4.6, r);
      else if (id === "galleon") for (const x of [-9.5, 2, 10]) cargo(k, x, -5, x === 10 ? 5 : 9, 10, r);
      else if (id === "fireship") {
        // The fire kettles, on sand, as far from the sails as a small ship allows.
        k.fillStyle = "#a08a5c"; k.beginPath(); k.ellipse(-1.5, 0, 7.5, 4.4, 0, 0, 7); k.fill();
        for (const [x, y] of [[-5.5, 0], [-1.5, -2], [-1.5, 2], [2.5, 0]]) {
          k.fillStyle = "#17120f"; k.beginPath(); k.arc(x, y, 1.75, 0, 7); k.fill();
          const g = k.createRadialGradient(x, y, 0, x, y, 1.3); g.addColorStop(0, "#fff0a8"); g.addColorStop(0.5, "#ff9a35"); g.addColorStop(1, "#a32c0c");
          k.fillStyle = g; k.beginPath(); k.arc(x, y, 1.25, 0, 7); k.fill();
        }
      } else if (id === "cutter") grating(k, 4, -1.6, 4, 3.2, line);
      else if (id === "liner") { for (const x of [-13, 6]) grating(k, x, -2.6, 7, 5.2, line); k.fillStyle = "#6d4a28"; k.fillRect(-4, -2.2, 7, 4.4); k.fillStyle = "#a47a49"; k.fillRect(-3.4, -1.6, 5.8, 3.2); }
      else for (const x of [-7, 5]) grating(k, x, -2, 5, 4, line);
    }
    const shade = k.createLinearGradient(0, -wide / 2, 0, wide / 2);
    shade.addColorStop(0, "rgba(255,240,200,.18)"); shade.addColorStop(0.5, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.32)");
    k.fillStyle = shade; k.fillRect(-a, -wide / 2, long, wide);
    k.restore();
    // Boats on the big ships.
    if (id === "liner" || id === "galleon" || id === "ark") for (const y of [-1, 1]) {
      const x = id === "ark" ? 21 : -12, w = id === "ark" ? 0 : wide * 0.33;
      if (id === "ark" && y > 0) continue;
      k.fillStyle = "#2b1a0c"; k.beginPath(); k.ellipse(x, y * w, 4, 1.7, 0, 0, 7); k.fill(); k.fillStyle = "#c39c63"; k.beginPath(); k.ellipse(x, y * w, 3.4, 1.15, 0, 0, 7); k.fill();
      k.fillStyle = "#5d3f20"; for (const d of [-1.5, 0.3]) k.fillRect(x + d, y * w - 1, 0.7, 2);
    }
    // Wheel and stern lantern.
    k.strokeStyle = ghost ? "#a9e8da" : dwarf ? BRASS : "#2c180a"; k.lineWidth = 0.5; k.beginPath(); k.arc(stern + long * 0.09, 0, 1.3, 0, 7); k.stroke();
    k.fillStyle = ghost ? "#c9fff0" : "#ffd989"; k.beginPath(); k.arc(stern + 0.8, 0, 0.9, 0, 7); k.fill();
    return c;
  });
}

/** One gun at the rail, `back` units driven in by its own shot. `x` along the deck, `s` the side. */
export function barrel(k: CanvasRenderingContext2D, cls: ShipClass, ghost: boolean, x: number, s: number, back: number) {
  const y = s * (cls.wide / 2 - 1.5 - back), fat = cls.style === "dwarf" ? 1.45 : 1;
  k.fillStyle = ghost ? "#24413d" : cls.style === "dwarf" ? BRONZE : "#5a3a1e"; k.fillRect(x - 0.9 * fat, y - 1, 1.8 * fat, 2);
  k.fillStyle = ghost ? "#a9e8da" : "#1b1d20"; k.fillRect(x - 0.5 * fat, Math.min(y, y + s * 2.7), fat, 2.7);
}
export function guns(k: CanvasRenderingContext2D, cls: ShipClass, ghost: boolean, back: (g: number, s: 1 | -1) => number = () => 0) {
  for (let g = 0; g < cls.guns; g++) for (const s of [-1, 1] as const) barrel(k, cls, ghost, gunAlong(cls, cls.guns, g) / SHIP_DRAW, s, back(g, s));
}

/** An airship carries gas bags where others carry sails: stitched hides, a band in the team colour. */
function gasBag(k: CanvasRenderingContext2D, cls: ShipClass, color: string, half: number, torn: boolean, r: () => number) {
  const rx = half * 1.12, ry = half * 0.82;
  const shade = k.createRadialGradient(-rx * 0.25, -ry * 0.45, 1, 0, 0, rx * 1.1);
  shade.addColorStop(0, "#f6e3b8"); shade.addColorStop(0.55, "#d3ac74"); shade.addColorStop(1, "#7d5530");
  const shape = () => { k.beginPath(); k.ellipse(0, 0, rx, ry, 0, 0, 7); };
  shape(); k.fillStyle = shade; k.fill();
  k.save(); shape(); k.clip();
  k.strokeStyle = "rgba(70,42,18,.55)"; k.lineWidth = 0.35;
  for (const f of [-0.66, -0.3, 0.3, 0.66]) { k.beginPath(); k.ellipse(0, 0, rx * Math.abs(f), ry * 1.02, 0, 0, 7); k.stroke(); }
  k.globalAlpha = 0.88; k.fillStyle = color; k.fillRect(-rx, -ry * 0.16, rx * 2, ry * 0.32);
  k.globalAlpha = 0.95; hordeEmblem(k, cls, half * 0.9);
  if (torn) {
    k.globalAlpha = 1; k.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 7; i++) { k.beginPath(); k.ellipse((r() - 0.5) * rx * 1.5, (r() - 0.5) * ry * 1.5, 0.6 + r() * 1.6, 0.5 + r() * 1.2, r() * 3, 0, 7); k.fill(); }
  }
  k.restore();
  shape(); k.strokeStyle = "#3b2310"; k.lineWidth = 0.8; k.stroke();
  // Ropes down to the gondola.
  k.lineWidth = 0.3; k.beginPath();
  for (const s of [-1, 1]) for (const x of [-0.5, 0.5]) { k.moveTo(rx * x, s * ry * 0.86); k.lineTo(rx * x * 1.35, s * (ry + 2.6)); }
  k.stroke();
}

/** One mast with its sail seen from above, the mast in the middle of the picture. */
export function sailPicture(kind: ShipKind, mast: number, color: string, look: SeaLook, torn: boolean, canvas?: string) {
  return once(`sail:${kind}:${mast}:${color}:${look}:${torn}:${canvas}`, () => {
    const rig = rigOf(kind), half = rig.masts![mast][1], size = half * 2 + 22;
    const [c, k] = sheet(size * SCALE, size * SCALE), r = dice(mast * 7 + (torn ? 31 : 3));
    k.scale(SCALE, SCALE);
    k.translate(size / 2, size / 2);
    const ghost = look === "ghost", belly = half * 0.56;
    if (shipClass(kind).flies && !ghost) {
      gasBag(k, shipClass(kind), color, half, torn, r);
      return c;
    }
    const base = ghost ? "#a9d8cc" : canvas ?? hordeSail(shipClass(kind)) ?? (kind === "fireship" ? "#a5583c" : kind === "cutter" ? "#e6e2d4" : "#efe2c2");
    const cloth = k.createLinearGradient(-1, 0, belly + 1, 0);
    cloth.addColorStop(0, tint(base, "#5a4a30", ghost ? 0.1 : 0.3));
    cloth.addColorStop(0.45, base);
    cloth.addColorStop(1, tint(base, "#ffffff", canvas ? 0.2 : 0.45));
    const yard = rig.lateen ? 0.5 : 0;
    const shape = () => {
      k.beginPath();
      if (rig.lateen) {
        // A three-cornered sail on a slanting yard.
        k.moveTo(half * 0.75, -half * 0.8); k.quadraticCurveTo(half * 0.5, half * 0.35, -half * 0.62, half * 0.98); k.quadraticCurveTo(-half * 0.25, half * 0.05, half * 0.75, -half * 0.8);
        k.moveTo(half * 0.75, -half * 0.8); k.quadraticCurveTo(half * 0.95, half * 0.2, -half * 0.62, half * 0.98); k.lineTo(half * 0.75, -half * 0.8);
      } else {
        k.moveTo(0, -half);
        k.quadraticCurveTo(belly * 1.9, 0, 0, half);
        k.quadraticCurveTo(-0.6, 0, 0, -half);
      }
      k.closePath();
    };
    k.save();
    k.shadowColor = "rgba(0,0,0,.5)"; k.shadowBlur = 6; k.shadowOffsetX = 5; k.shadowOffsetY = 8;
    shape(); k.fillStyle = cloth; k.globalAlpha = ghost ? 0.62 : 0.93; k.fill();
    k.restore();
    k.save(); shape(); k.clip();
    // A band in the team colour across every sail, seams along the cloth.
    k.fillStyle = color; k.globalAlpha = ghost ? 0.35 : 0.82;
    if (rig.lateen) { k.save(); k.rotate(0.6); k.fillRect(-half, -half * 0.12, half * 2, half * 0.3); k.restore(); } else k.fillRect(-2, -half * 0.17, 14, half * 0.34);
    if (!ghost && !canvas && hordeSail(shipClass(kind))) { k.globalAlpha = 0.9; k.save(); if (rig.lateen) k.translate(-half * 0.12, half * 0.1); hordeEmblem(k, shipClass(kind), half); k.restore(); }
    k.globalAlpha = 0.25; k.strokeStyle = "#4b3a20"; k.lineWidth = 0.25;
    for (let y = -half; y < half; y += 2.1) { k.beginPath(); k.moveTo(-half * yard, y); k.lineTo(half, y * 0.86); k.stroke(); }
    if (torn) {
      k.globalAlpha = 1; k.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 8; i++) { k.beginPath(); k.ellipse(r() * 5, (r() - 0.5) * half * 1.7, 0.5 + r() * 1.7, 0.4 + r() * 1.2, r() * 3, 0, 7); k.fill(); }
    }
    k.restore();
    k.strokeStyle = ghost ? "#8fcabd" : "#3b2310"; k.lineCap = "round"; k.lineWidth = 0.95;
    k.beginPath();
    if (rig.lateen) k.moveTo(half * 0.8, -half * 0.85), k.lineTo(-half * 0.66, half * 1.02); else k.moveTo(0, -half - 0.6), k.lineTo(0, half + 0.6);
    k.stroke();
    k.fillStyle = ghost ? "#d5fff4" : "#5e3c1d"; k.beginPath(); k.arc(0, 0, 1.25, 0, 7); k.fill();
    k.strokeStyle = "rgba(255,235,190,.6)"; k.lineWidth = 0.3; k.beginPath(); k.arc(0, 0, 0.8, 3.4, 5.2); k.stroke();
    return c;
  });
}

/** A chimney from above: bronze collar, soot and the glow at the bottom. */
export function stackPicture(rad: number, color: string) {
  return once(`stack:${rad}:${color}`, () => {
    const size = rad * 2 + 10, [c, k] = sheet(size * SCALE, size * SCALE);
    k.scale(SCALE, SCALE); k.translate(size / 2, size / 2);
    k.save(); k.shadowColor = "rgba(0,0,0,.6)"; k.shadowBlur = 5; k.shadowOffsetX = 6; k.shadowOffsetY = 9;
    k.fillStyle = "#2a2e33"; k.beginPath(); k.arc(0, 0, rad + 0.7, 0, 7); k.fill(); k.restore();
    k.strokeStyle = color; k.lineWidth = 0.9; k.beginPath(); k.arc(0, 0, rad + 0.1, 0, 7); k.stroke();
    k.strokeStyle = BRASS; k.lineWidth = 0.55; k.beginPath(); k.arc(0, 0, rad + 0.75, 0, 7); k.stroke();
    const g = k.createRadialGradient(0, 0, 0, 0, 0, rad); g.addColorStop(0, "#a8481c"); g.addColorStop(0.45, "#3a1a10"); g.addColorStop(1, "#070707");
    k.fillStyle = g; k.beginPath(); k.arc(0, 0, rad - 0.35, 0, 7); k.fill();
    return c;
  });
}

/** The paddle wheels in their boxes, `turn` in radians. */
export function wheels(k: CanvasRenderingContext2D, cls: ShipClass, color: string, turn: number) {
  const wheel = rigOf(cls.id).wheel;
  if (!wheel) return;
  const [x, l] = wheel, y0 = cls.wide / 2 - 0.4, deep = 4;
  for (const s of [-1, 1]) {
    const top = s > 0 ? y0 : -y0 - deep;
    k.fillStyle = "#14171a"; k.fillRect(x - l / 2, top, l, deep);
    for (let i = 0; i < 6; i++) {
      const w = (i / 6 + (turn / (Math.PI * 2))) % 1, px = x + Math.cos(w * Math.PI) * l / 2;
      k.fillStyle = tint("#8a5d33", "#e2c08c", Math.sin(w * Math.PI) * 0.6); k.fillRect(px - 0.55, top + 0.35, 1.1, deep - 0.7);
    }
    k.fillStyle = tint(color, "#23272b", 0.25); k.fillRect(x - 1.5, top, 3, deep);
    k.strokeStyle = BRONZE; k.lineWidth = 0.6; k.strokeRect(x - l / 2, top, l, deep);
  }
}

/** A whole ship at rest, for the shipyard. */
export function shipPortrait(kind: ShipKind, color: string): string {
  const cls = shipClass(kind), rig = rigOf(kind), w = 88, h = 39;
  const c = once(`portrait:${kind}:${color}`, () => {
    const [c, k] = sheet(w * SCALE, h * SCALE);
    k.scale(SCALE, SCALE); k.translate(w / 2, h / 2); k.rotate(-0.06);
    k.fillStyle = "rgba(2,20,30,.35)"; k.beginPath(); k.ellipse(2, 4, cls.long * 0.54, cls.wide * 0.6, 0, 0, 7); k.fill();
    wheels(k, cls, color, 1);
    const put = (img: HTMLCanvasElement, x = 0, y = 0) => k.drawImage(img, x - img.width / SCALE / 2, y - img.height / SCALE / 2, img.width / SCALE, img.height / SCALE);
    put(hullPicture(kind, color, "ship"));
    guns(k, cls, false);
    k.globalAlpha = 0.94;
    rig.masts?.forEach(([x], i) => put(sailPicture(kind, i, color, "ship", false), x));
    rig.stacks?.forEach(([x, y, r]) => put(stackPicture(r, color), x, y));
    return c;
  });
  return urls.get(c) ?? (urls.set(c, c.toDataURL()), urls.get(c)!);
}
const urls = new WeakMap<HTMLCanvasElement, string>();

const BEARDS = ["#b5562a", "#6b4425", "#b9b2a4"];
/** A crewman from above; frame 0/1 = strides, 2 = blow, 3 = fallen. */
export function sailorPicture(color: string, look: SeaLook, frame: number, hat: number, style: ShipStyle = "human") {
  const dwarf = style === "dwarf" && look !== "ghost";
  const horde = look === "ghost" ? undefined : style === "orc" || style === "tauren" ? style : undefined;
  return once(`man:${color}:${look}:${frame}:${hat}:${look === "ghost" ? "" : style}`, () => {
    const S = 48, [c, k] = sheet(S, S);
    k.translate(S / 2, S / 2);
    const ghost = look === "ghost", line = ghost ? "#17403a" : "#150d07";
    const el = (x: number, y: number, a: number, b: number, fill: string, rot = 0) => {
      k.beginPath(); k.ellipse(x, y, a, b, rot, 0, 7); k.fillStyle = fill; k.fill(); k.strokeStyle = line; k.lineWidth = 1.6; k.stroke();
    };
    const limb = (x: number, y: number, X: number, Y: number, w: number, fill: string) => {
      k.lineCap = "round"; k.strokeStyle = line; k.lineWidth = w + 2.2; k.beginPath(); k.moveTo(x, y); k.lineTo(X, Y); k.stroke();
      k.strokeStyle = fill; k.lineWidth = w; k.beginPath(); k.moveTo(x, y); k.lineTo(X, Y); k.stroke();
    };
    const coat = ghost ? tint(color, "#dffff6", 0.55) : color, skin = ghost ? "#d9fff4" : (horde === "orc" ? ["#6f8f4a", "#587a3d", "#86a05c"] : horde ? ["#7a5434", "#4d3a2c", "#b08a5e"] : ["#e2b48c", "#b97f55", "#d6a077"])[hat % 3];
    const boots = ghost ? "#5fa395" : "#3a2716", steel = ghost ? "#eafffa" : "#d8dee2";
    if (frame === 3) {
      limb(-3, -4, -9, -10, 4, boots); limb(2, -4, 6, -11, 4, boots);
      el(0, 2, 7.5, 9, tint(color, "#1a120a", 0.35)); el(2, 13, 5, 5, skin);
      if (dwarf) el(2, 7.5, 4, 5, BEARDS[hat % 3]);
      return c;
    }
    const s = frame === 0 ? 1 : frame === 1 ? -1 : 0;
    // Facing right (x+).
    limb(-1, -4, s * 5, -4, 4, boots); limb(-1, 4, -s * 5, 4, 4, boots);
    limb(0, -8, frame === 2 ? 11 : 6 - s * 3, -9, 3.6, skin); limb(0, 8, frame === 2 ? 12 : 6 + s * 3, frame === 2 ? 5 : 9, 3.6, skin);
    if (frame === 2) limb(12, 5, 21, -1, 1.8, steel); else limb(6 + s * 3, 9, 15 + s * 2, 12, 1.6, steel);
    if (dwarf) {
      // An axe head instead of a point, broad shoulders, a beard down to the belt and an iron cap.
      const [ax, ay] = frame === 2 ? [20, -0.5] : [14 + s * 2, 11.6];
      el(ax, ay, 2.6, 3.8, steel, 0.3);
      el(-0.5, 0, 6.5, 11, coat); el(5.5, 0, 5, 4.2, BEARDS[hat % 3]);
      el(0, 0, 5.4, 5.4, hat % 2 ? "#8b9299" : "#6d5a3a");
      k.fillStyle = hat % 2 ? BRASS : color; k.fillRect(-5, -0.9, 10, 1.8);
      return c;
    }
    if (horde) {
      // Bare broad shoulders; tusks and a topknot, or a muzzle and horns.
      const big = horde === "tauren" ? 1.2 : 1.08;
      el(0, 0, 6.4 * big, 10.4 * big, skin); el(-1, 0, 4.4, 6, coat);
      if (horde === "tauren") for (const side of [-1, 1]) limb(1, side * 4, 7, side * 9, 1.9, "#eadfc4");
      el(1.5, 0, 5 * big, 4.8 * big, skin);
      if (horde === "tauren") el(6.6, 0, 2.7, 2.6, tint(skin, "#ffffff", 0.25));
      else { limb(-3, 0, -7, 0, 2, "#1d1612"); for (const side of [-1, 1]) limb(5, side * 1.6, 7.6, side * 2, 1, "#f0e6c8"); }
      return c;
    }
    el(0, 0, 6, 9.5, coat);
    k.fillStyle = "rgba(255,255,255,.22)"; k.beginPath(); k.ellipse(1.5, -3.5, 2.5, 4, 0, 0, 7); k.fill();
    el(1, 0, 5, 5, hat % 2 ? skin : ghost ? "#bff3e6" : "#7b2f22");
    if (hat % 2) { k.fillStyle = ghost ? "#9adccd" : ["#33231a", "#6d4a26", "#1d1a18"][hat % 3]; k.beginPath(); k.arc(0, 0, 4.4, 1.2, 5.1); k.fill(); }
    return c;
  });
}

/** The beast's back, drawn over its waving arms (those are live, see SeaBattleView). */
export function beastPicture(color: string) {
  return once(`beast:${color}`, () => {
    const S = 60, [c, k] = sheet(S * SCALE, S * SCALE), r = dice(12);
    k.scale(SCALE, SCALE); k.translate(S / 2, S / 2);
    const g = k.createRadialGradient(-3, -5, 2, 0, 0, 22);
    g.addColorStop(0, tint(color, "#e6ffd8", 0.45)); g.addColorStop(0.55, color); g.addColorStop(1, tint(color, "#02110f", 0.7));
    k.fillStyle = g;
    k.beginPath(); k.moveTo(15, 0); k.bezierCurveTo(13, -11, -4, -12, -20, -5); k.quadraticCurveTo(-26, 0, -20, 5); k.bezierCurveTo(-4, 12, 13, 11, 15, 0); k.fill();
    k.save(); k.clip();
    for (let i = 0; i < 70; i++) {
      k.fillStyle = r() < 0.5 ? "rgba(6,28,24,.35)" : "rgba(214,255,206,.2)";
      k.beginPath(); k.ellipse(-22 + r() * 36, (r() - 0.5) * 20, 0.5 + r() * 1.6, 0.4 + r(), r() * 3, 0, 7); k.fill();
    }
    k.restore();
    k.strokeStyle = "rgba(5,24,20,.6)"; k.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) { k.beginPath(); k.moveTo(-17 + i * 4.4, -6 - Math.sin(i / 5 * 3) * 3); k.quadraticCurveTo(-14 + i * 4.4, 0, -17 + i * 4.4, 6 + Math.sin(i / 5 * 3) * 3); k.stroke(); }
    for (const s of [-1, 1]) {
      k.fillStyle = "#ffd667"; k.beginPath(); k.ellipse(9, s * 5.6, 2.3, 1.7, s * 0.5, 0, 7); k.fill();
      k.fillStyle = "#160e04"; k.beginPath(); k.ellipse(9.4, s * 5.6, 0.6, 1.5, 0, 0, 7); k.fill();
    }
    return c;
  });
}
