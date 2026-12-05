import type { Id, Vec2, WorldDef } from "../data/types";
import type { Unit } from "../sim/state";
import { regionCenter } from "./geometry";
import { polylineLength, regionHub } from "./roads";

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

export function townPos(world: WorldDef, region: Id): Vec2 {
  return regionCenter(world, region)?.pos ?? regionHub(world, region);
}

/** Where a unit is drawn: in its region's main town, or on the road it is walking. */
export function unitPos(world: WorldDef, u: Pick<Unit, "at" | "leg">): Vec2 {
  if (!u.leg) return townPos(world, u.at);
  const road = world.roads.find((r) => r.id === u.leg!.road);
  if (!road) return townPos(world, u.at);
  const pts = road.a === u.leg.from ? road.points : [...road.points].reverse();
  // The road's own ends may not touch the towns, so start at one town and finish at the other.
  const line: Vec2[] = [townPos(world, u.leg.from), ...pts, townPos(world, u.leg.to)];
  return pointAlong(line, 1 - u.leg.daysLeft / u.leg.daysTotal);
}
