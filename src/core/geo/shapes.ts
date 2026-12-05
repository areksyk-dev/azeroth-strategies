import type { Id, Vec2, WorldDef } from "../data/types";
import { edgeOwners, edgeKey } from "./geometry";

/** Chaikin corner cutting on an open polyline; the end points stay put. */
export function smoothLine(points: Vec2[], iterations = 2): Vec2[] {
  let pts = points;
  for (let k = 0; k < iterations; k++) {
    if (pts.length < 3) return pts;
    const out: Vec2[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

/** Shifts an open polyline sideways by `d` (positive = left of travel, in y-down map space: towards -normal). */
export function offsetLine(points: Vec2[], d: number): Vec2[] {
  const n = points.length;
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [p[0] + (dy / len) * d, p[1] - (dx / len) * d] as Vec2;
  });
}

/**
 * The longest stretch of a subregion's outline whose edges pass `keep`
 * (given the edge's end points and the subregions on its sides), as points.
 * Used to run a river along a border or along the outer edge of the map.
 */
export function outlineRun(world: Pick<WorldDef, "regions" | "vertices">, regionId: Id, keep: (a: Vec2, b: Vec2, owners: Id[]) => boolean): Vec2[] {
  const region = world.regions.find((r) => r.id === regionId);
  if (!region) return [];
  const owners = edgeOwners(world);
  let best: Vec2[] = [];
  for (const ring of region.parts) {
    const n = ring.length;
    const ok = ring.map((v, i) => {
      const w = ring[(i + 1) % n];
      return keep(world.vertices[v], world.vertices[w], owners.get(edgeKey(v, w)) ?? []);
    });
    if (ok.every(Boolean)) return [...ring, ring[0]].map((v) => world.vertices[v]);
    // Walk runs starting just after a rejected edge, so a run never wraps unseen.
    const start = ok.indexOf(false);
    let run: Vec2[] = [];
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (ok[i]) {
        if (!run.length) run.push(world.vertices[ring[i]]);
        run.push(world.vertices[ring[(i + 1) % n]]);
      } else {
        if (run.length > best.length) best = run;
        run = [];
      }
    }
    if (run.length > best.length) best = run;
  }
  return best;
}

/** Outline scaled towards (or away from) a point. */
export function scaleAbout(points: Vec2[], c: Vec2, f: number): Vec2[] {
  return points.map(([x, y]) => [c[0] + (x - c[0]) * f, c[1] + (y - c[1]) * f] as Vec2);
}

/** Closed ellipse outline. */
export function ellipse(c: Vec2, rx: number, ry: number, n = 16): Vec2[] {
  return Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * Math.PI * 2) * rx, c[1] + Math.sin((i / n) * Math.PI * 2) * ry] as Vec2);
}

export function roundPts(points: Vec2[]): Vec2[] {
  return points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Vec2);
}
