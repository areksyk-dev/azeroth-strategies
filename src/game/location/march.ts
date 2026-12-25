/**
 * Where a unit stands on a location map: parked in the place, or walking one of its ways in or out.
 *
 * The world map says how far along its road a unit is (leg progress). On the location map the same
 * share of the stretch between the centre and the picture's edge is laid onto the way in traced on
 * the painting, so a column leaves the picture just as it leaves this part of the world map.
 */
import type { GameData, Id, Vec2 } from "../../core/data/types";
import type { CityGraph } from "../../core/geo/cityGraph";
import { legProgress, travelLine } from "../../core/geo/unitPos";
import type { Unit } from "../../core/sim/state";
import type { LocationData } from "./locationData";

export type Placement = { parked: true } | { parked: false; route: number; /** 0 = just outside the edge, 1 = at the centre. */ s: number; outbound: boolean };

/** Length of a line from its start until it first leaves the view (or its whole length). */
export function lengthInside(line: Vec2[], [x0, y0, W, H]: [number, number, number, number]): { d: number; at: Vec2 } {
  const inside = (p: Vec2) => p[0] >= x0 && p[0] <= x0 + W && p[1] >= y0 && p[1] <= y0 + H;
  let d = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!inside(b)) {
      // Find where the segment crosses the frame.
      let lo = 0, hi = 1;
      for (let k = 0; k < 24; k++) {
        const m = (lo + hi) / 2;
        if (inside([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m])) lo = m; else hi = m;
      }
      return { d: d + seg * lo, at: [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo] };
    }
    d += seg;
  }
  return { d, at: line[line.length - 1] };
}

export function placeUnit(unit: Pick<Unit, "at" | "leg">, loc: LocationData, graph: CityGraph, data: GameData, dayFraction: number): Placement | null {
  const leg = unit.leg;
  if (!leg) return unit.at === loc.place ? { parked: true } : null;
  if (leg.portal) return (legProgress(leg, dayFraction) < 0.5 ? leg.from : leg.to) === loc.place ? { parked: true } : null;
  const outbound = leg.from === loc.place;
  if (!outbound && leg.to !== loc.place) return null;
  const line = travelLine(graph, data.world, leg);
  if (line.length < 2) return null;
  const progress = legProgress(leg, dayFraction);
  let total = 0;
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  // Measure from the place outwards either way.
  const fromPlace = outbound ? line : [...line].reverse();
  const edge = lengthInside(fromPlace, loc.view);
  const walked = outbound ? progress * total : (1 - progress) * total; // distance from the place
  if (edge.d <= 0 || walked > edge.d) return null;
  const other: Id = outbound ? leg.to : leg.from;
  const route = pickRoute(loc, other, edge.at);
  return route < 0 ? null : { parked: false, route, s: 1 - walked / edge.d, outbound };
}

/** The way in that leads to `other`, else the one whose edge point is nearest to where the world road leaves the picture. */
export function pickRoute(loc: LocationData, other: Id, worldAt: Vec2): number {
  const named = loc.routes.findIndex((r) => r.toId === other);
  if (named >= 0) return named;
  const [x0, y0, W, H] = loc.view;
  const p: Vec2 = [((worldAt[0] - x0) / W) * loc.px[0], ((worldAt[1] - y0) / H) * loc.px[1]];
  let best = -1, bestD = Infinity;
  loc.routes.forEach((r, i) => {
    const q = r.path[1] ?? r.path[0];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
