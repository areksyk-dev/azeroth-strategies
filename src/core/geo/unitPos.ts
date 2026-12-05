import type { Id, Vec2, WorldDef } from "../data/types";
import type { Unit } from "../sim/state";
import type { CityGraph } from "./cityGraph";
import { polylineLength } from "./roads";

/** Point at a fraction (0..1) of a polyline's length. */
export function pointAlong(pts: Vec2[], t: number): Vec2 {
  const total = polylineLength(pts);
  if (!pts.length) return [0, 0];
  if (pts.length === 1 || total === 0) return pts[0];
  let d = Math.min(1, Math.max(0, t)) * total;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= seg || i === pts.length - 1) {
      const k = seg ? Math.min(1, d / seg) : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
    }
    d -= seg;
  }
  return pts[pts.length - 1];
}

/** Where a unit is drawn: in its city, or on the road stretch it is walking. */
export function unitPos(graph: CityGraph, world: WorldDef, u: Pick<Unit, "at" | "leg">): Vec2 {
  const city = (id: Id) => world.settlements.find((s) => s.id === id)?.pos ?? [0, 0];
  if (!u.leg) return city(u.at);
  const edge = graph.neighbours(u.leg.from).find((e) => e.to === u.leg!.to);
  const line: Vec2[] = edge ? edge.points : [city(u.leg.from), city(u.leg.to)];
  return pointAlong(line, 1 - u.leg.daysLeft / u.leg.daysTotal);
}
