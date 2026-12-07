import type { Id, Vec2 } from "../data/types";
import { generateSite, inPoly, type BattleSiteDef, type SiteFeature } from "./field";

/**
 * Key towns: walled cities and keeps planned by hand on top of the terrain generator. The plan
 * is ours (no layout is copied from anywhere): a ring of walls with towers and gates, a main
 * street from the west gate to a market square, a cathedral and a hall on the square, the keep
 * at the back, a walled garden, and the rest of the town packed into blocks of houses between
 * narrow streets. The defender of the town deploys inside the walls; the attacker comes in
 * from outside and has to take the gates.
 */

interface WallPlan {
  /** Walls as a rectangle with cut corners: x0, y0, x1, y1 (field units). */
  rect: [number, number, number, number];
  chamfer: number;
  gates: ("W" | "N" | "S")[];
  /** x of the north-south street and its gates. */
  gx?: number;
  square?: boolean;
  church?: boolean;
  hall?: boolean;
  garden?: boolean;
  /** Share of house lots that are built on. */
  density: number;
}

const KEY_TOWNS: Record<Id, WallPlan> = {
  // The capital: a great walled city filling most of the field.
  s_stormwind: { rect: [128, 26, 344, 222], chamfer: 20, gates: ["W", "N", "S"], gx: 262, square: true, church: true, hall: true, garden: true, density: 0.93 },
  // Border keeps: a small stone fort with a few houses inside.
  s_stonewatch_keep: { rect: [214, 74, 322, 174], chamfer: 12, gates: ["W"], density: 0.55 },
  s_nethergarde_keep: { rect: [214, 74, 322, 174], chamfer: 12, gates: ["W"], density: 0.45 },
};

export const isKeyTown = (id: Id) => id in KEY_TOWNS;

/** The battlefield of a town: a key town's plan when it has one, else the generator's. */
export function townSite(id: Id, name: string, terrain: Id, major: boolean, look?: string): BattleSiteDef {
  const plan = KEY_TOWNS[id];
  const base = { ...generateSite(id, name, terrain, true, major ? 16 : 9, look), look };
  return plan ? walledTown(base, plan) : base;
}

function walledTown(base: BattleSiteDef, plan: WallPlan): BattleSiteDef {
  const [W, H] = base.size;
  const [x0, y0, x1, y1] = plan.rect;
  const ch = plan.chamfer;
  let seed = 0;
  for (const c of base.id) seed = (seed * 31 + c.charCodeAt(0)) % 100003;
  let s = seed + 7;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const near = (p: Vec2, m: number) => p[0] > x0 - m && p[0] < x1 + m && p[1] > y0 - m && p[1] < y1 + m;

  // Keep the land around (ridges, far woods and hills); clear everything the town stands on.
  const features: SiteFeature[] = base.features.filter((f) => {
    switch (f.kind) {
      case "ridge": return true;
      case "hill": return !near(f.at, f.r * 0.8 + 10);
      case "forest": return !f.poly.some((p) => near(p, 14));
      default: return false;
    }
  });
  const cy = (y0 + y1) / 2, gx = plan.gx ?? (x0 + x1) / 2;
  const poly: Vec2[] = [[x0 + ch, y0], [x1 - ch, y0], [x1, y0 + ch], [x1, y1 - ch], [x1 - ch, y1], [x0 + ch, y1], [x0, y1 - ch], [x0, y0 + ch]];
  const gates: Vec2[] = plan.gates.map((g) => (g === "W" ? [x0, cy] : g === "N" ? [gx, y0] : [gx, y1]));

  // Roads: in from the west to the west gate, then the main street; north and south through their gates.
  const roadY = cy + (rnd() - 0.5) * 30;
  features.push({ kind: "road", path: [[-2, roadY], [x0 - 30, cy], [x0, cy], [plan.square ? (x0 + gx) / 2 + 10 : x1 - 40, cy]], width: plan.square ? 12 : 8 });
  if (plan.gates.includes("N")) features.push({ kind: "road", path: [[gx + (rnd() - 0.5) * 40, -2], [gx, y0 - 20], [gx, cy]], width: 9 });
  if (plan.gates.includes("S")) features.push({ kind: "road", path: [[gx, cy], [gx, y1 + 20], [gx + (rnd() - 0.5) * 40, H + 2]], width: 9 });
  if (plan.square) features.push({ kind: "road", path: [[gx, cy], [x1 - 40, cy]], width: 10 });
  features.push({ kind: "walls", poly, gates, width: plan.square ? 6 : 5 });

  // Landmarks, each with the open ground in front of it kept free.
  const keep: Vec2 = [x1 - 26, cy];
  const keepSize: Vec2 = plan.square ? [30, 34] : [24, 26];
  const sq = { x: (x0 + gx) / 2 + 10, y: cy, w: 50, h: 34 };
  const landmarks: { at: Vec2; size: Vec2; rot: number; style: "keep" | "church" | "hall"; label: string; pad: number }[] = [
    { at: keep, size: keepSize, rot: Math.PI / 2, style: "keep", label: "Twierdza", pad: 10 },
  ];
  if (plan.church) landmarks.push({ at: [sq.x, sq.y - sq.h / 2 - 12], size: [40, 18], rot: 0, style: "church", label: "Katedra", pad: 5 });
  if (plan.hall) landmarks.push({ at: [sq.x - 2, sq.y + sq.h / 2 + 10], size: [26, 13], rot: Math.PI, style: "hall", label: "Ratusz", pad: 5 });
  for (const l of landmarks) features.push({ kind: "building", at: l.at, size: l.size, rot: l.rot, style: l.style, label: l.label });
  const garden: Vec2[] | null = plan.garden ? [[x1 - 70, y0 + 16], [x1 - 22, y0 + 16], [x1 - 14, y0 + 30], [x1 - 14, cy - 34], [x1 - 70, cy - 34]] : null;
  if (garden) features.push({ kind: "forest", poly: garden });

  // House lots: blocks of three by two between streets, kept off the walk behind the walls.
  const inset = 12, lotW = 11.5, lotD = 10, street = 8;
  const free = (p: Vec2, w: number, d: number) => {
    const corners: Vec2[] = [[p[0] - w / 2, p[1] - d / 2], [p[0] + w / 2, p[1] - d / 2], [p[0] - w / 2, p[1] + d / 2], [p[0] + w / 2, p[1] + d / 2]];
    const innerPoly: Vec2[] = poly.map(([x, y]) => [x + Math.sign((x0 + x1) / 2 - x) * inset, y + Math.sign(cy - y) * inset]);
    if (!corners.every((q) => inPoly(q, innerPoly))) return false;
    if (Math.abs(p[1] - cy) < (plan.square ? 6 : 4) + d / 2 + 1.5) return false;
    if (plan.gates.includes("N") && Math.abs(p[0] - gx) < 4.5 + w / 2 + 1.5) return false;
    if (plan.square && Math.abs(p[0] - sq.x) < sq.w / 2 + w / 2 && Math.abs(p[1] - sq.y) < sq.h / 2 + d / 2) return false;
    for (const l of landmarks) {
      const lw = (l.rot % Math.PI ? l.size[1] : l.size[0]) / 2 + l.pad, ld = (l.rot % Math.PI ? l.size[0] : l.size[1]) / 2 + l.pad;
      if (Math.abs(p[0] - l.at[0]) < lw + w / 2 && Math.abs(p[1] - l.at[1]) < ld + d / 2) return false;
    }
    if (garden && corners.some((q) => inPoly(q, garden)) || garden && inPoly(p, garden)) return false;
    return true;
  };
  for (let bx = x0 + inset, col = 0; bx < x1 - inset; col++) {
    const x = bx + lotW / 2;
    bx += lotW + (col % 4 === 3 ? street : 0);
    for (let by = y0 + inset, row = 0; by < y1 - inset; row++) {
      const y = by + lotD / 2;
      by += lotD + (row % 2 === 1 ? street : 0);
      if (rnd() > plan.density) continue;
      const w = 9 + rnd() * 2, d = 7 + rnd() * 1.5;
      if (!free([x, y], w, d)) continue;
      // The front row of a block faces the street to the north, the back row the one to the south.
      features.push({ kind: "building", at: [x, y], size: [w, d], rot: row % 2 === 0 ? Math.PI : 0 });
    }
  }

  // Outside the walls: a few farms on the approach.
  for (let i = 0; i < 2; i++) {
    const fx = 30 + rnd() * Math.max(10, x0 - 110), fy = i === 0 ? 20 + rnd() * 50 : H - 80 + rnd() * 40;
    const fw = 22 + rnd() * 14, fh = 14 + rnd() * 10;
    const farm: Vec2[] = [[fx, fy], [fx + fw * 2, fy], [fx + fw * 2, fy + fh * 2], [fx, fy + fh * 2]];
    if (farm.some((p) => near(p, 20) || Math.abs(p[1] - roadY) < 12 || Math.abs(p[1] - cy) < 12)) continue;
    features.push({ kind: "farm", poly: farm });
  }
  return { ...base, size: [W, H], features, town: true };
}
