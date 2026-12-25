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

/** The exact road stretch used by the simulation, oriented in the direction of travel. */
export function travelLine(graph: CityGraph, world: WorldDef, leg: Pick<NonNullable<Unit["leg"]>, "from" | "to" | "sea" | "portal">): Vec2[] {
  if (leg.portal) return [settlementPos(world, leg.from), settlementPos(world, leg.to)];
  return leg.sea?.path ?? graph.neighbours(leg.from).find((edge) => edge.to === leg.to)?.points ??
    [settlementPos(world, leg.from), settlementPos(world, leg.to)];
}

const settlementPos = (world: WorldDef, id: Id): Vec2 => world.settlements.find((s) => s.id === id)?.pos ?? [0, 0];

export function legProgress(leg: NonNullable<Unit["leg"]>, dayFraction: number) {
  return 1 - (leg.daysLeft - dayFraction) / leg.daysTotal;
}

/** Where a unit is drawn: in its city, or along the road at a fractional game day. */
export function unitPos(graph: CityGraph, world: WorldDef, u: Pick<Unit, "at" | "leg">, dayFraction = 0): Vec2 {
  if (!u.leg) return settlementPos(world, u.at);
  if (u.leg.portal) return settlementPos(world, legProgress(u.leg, dayFraction) < 0.5 ? u.leg.from : u.leg.to);
  return pointAlong(travelLine(graph, world, u.leg), legProgress(u.leg, dayFraction));
}

/**
 * Road geometry for the untraveled part of the current order, including all queued legs. One line per
 * stretch of road: a passage through a portal (`portal`) breaks the line.
 */
export function remainingRoute(graph: CityGraph, world: WorldDef, unit: Pick<Unit, "at" | "leg" | "route">, dayFraction = 0, portal: (from: Id, to: Id) => boolean = () => false): Vec2[][] {
  const paths: Vec2[][] = [[]];
  const add = (...points: Vec2[]) => {
    const path = paths[paths.length - 1];
    for (const p of points) if (!path.length || p[0] !== path[path.length - 1][0] || p[1] !== path[path.length - 1][1]) path.push(p);
  };
  if (unit.leg && !unit.leg.portal) {
    const line = travelLine(graph, world, unit.leg);
    const progress = Math.max(0, Math.min(1, legProgress(unit.leg, dayFraction)));
    add(pointAlong(line, progress));
    const passed = polylineLength(line) * progress;
    let distance = 0;
    for (let i = 1; i < line.length; i++) {
      distance += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      if (distance > passed) add(line[i]);
    }
  }
  let from = unit.leg?.to ?? unit.at;
  for (const to of unit.route) {
    if (portal(from, to)) paths.push([]);
    else add(...travelLine(graph, world, { from, to }));
    from = to;
  }
  return paths.filter((path) => path.length >= 2);
}
