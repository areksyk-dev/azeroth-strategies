import type { Id, RegionDef, SettlementDef, Vec2, WorldDef } from "../data/types";

export function ringPoints(world: Pick<WorldDef, "vertices">, ring: Id[]): Vec2[] {
  const out: Vec2[] = [];
  for (const id of ring) {
    const v = world.vertices[id];
    if (v) out.push(v);
  }
  return out;
}

export function regionRings(world: Pick<WorldDef, "vertices">, region: RegionDef): Vec2[][] {
  return region.parts.map((ring) => ringPoints(world, ring));
}

/** Signed area (positive = counter-clockwise in a y-up frame). */
export function signedArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
  }
  return a / 2;
}

export function area(pts: Vec2[]): number {
  return Math.abs(signedArea(pts));
}

export function pointInRing(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInRegion(world: Pick<WorldDef, "vertices">, region: RegionDef, p: Vec2): boolean {
  return regionRings(world, region).some((r) => pointInRing(p, r));
}

export function bbox(pts: Vec2[]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function distToRingEdge(p: Vec2, pts: Vec2[]): number {
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, distToSegment(p, pts[j], pts[i]));
  return d;
}

/**
 * A good place for a label: the interior point farthest from the border
 * (coarse grid search, refined once). Cheap and robust for concave shapes.
 */
export function poleOfInaccessibility(pts: Vec2[]): Vec2 {
  const [minX, minY, maxX, maxY] = bbox(pts);
  let best: Vec2 = [(minX + maxX) / 2, (minY + maxY) / 2];
  let bestD = pointInRing(best, pts) ? distToRingEdge(best, pts) : -1;
  let step = Math.max(maxX - minX, maxY - minY) / 16;
  let cx = best[0], cy = best[1];
  let span = Math.max(maxX - minX, maxY - minY) / 2;
  for (let pass = 0; pass < 3; pass++) {
    for (let x = cx - span; x <= cx + span; x += step) {
      for (let y = cy - span; y <= cy + span; y += step) {
        const p: Vec2 = [x, y];
        if (!pointInRing(p, pts)) continue;
        const d = distToRingEdge(p, pts);
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    cx = best[0];
    cy = best[1];
    span = step * 1.5;
    step /= 4;
  }
  return best;
}

export function regionLabelPoint(world: Pick<WorldDef, "vertices">, region: RegionDef): Vec2 {
  if (region.label) return region.label;
  const rings = regionRings(world, region).filter((r) => r.length >= 3);
  if (rings.length === 0) return [0, 0];
  const biggest = rings.reduce((a, b) => (area(a) >= area(b) ? a : b));
  return poleOfInaccessibility(biggest);
}

export function segmentsIntersect(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): boolean {
  const d = (a: Vec2, b: Vec2, c: Vec2) => (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1]);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Edge key independent of direction. */
export function edgeKey(a: Id, b: Id): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Edges of every ring of every region: edgeKey -> region ids using it. */
export function edgeOwners(world: Pick<WorldDef, "regions">): Map<string, Id[]> {
  const m = new Map<string, Id[]>();
  for (const r of world.regions) {
    for (const ring of r.parts) {
      for (let i = 0; i < ring.length; i++) {
        const k = edgeKey(ring[i], ring[(i + 1) % ring.length]);
        const list = m.get(k);
        if (list) {
          if (!list.includes(r.id)) list.push(r.id);
        } else m.set(k, [r.id]);
      }
    }
  }
  return m;
}

/** Pairs of regions that share at least one border edge. */
export function geometricNeighbours(world: Pick<WorldDef, "regions">): [Id, Id][] {
  const pairs = new Set<string>();
  for (const owners of edgeOwners(world).values()) {
    for (let i = 0; i < owners.length; i++)
      for (let j = i + 1; j < owners.length; j++) pairs.add(edgeKey(owners[i], owners[j]));
  }
  return [...pairs].map((k) => k.split("|") as [Id, Id]);
}

export function polylineCrossesRing(line: Vec2[], ring: Vec2[]): boolean {
  for (let i = 1; i < line.length; i++)
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++)
      if (segmentsIntersect(line[i - 1], line[i], ring[b], ring[a])) return true;
  return false;
}

/** The main town of a subregion: the settlement marked "center", else its first settlement. */
export function regionCenter(world: Pick<WorldDef, "settlements">, regionId: Id): SettlementDef | undefined {
  const here = world.settlements.filter((s) => s.region === regionId);
  return here.find((s) => s.role === "center") ?? here.find((s) => s.role !== "site");
}

/** Whether a settlement is a site (not the main town of its subregion). */
export function isSite(world: Pick<WorldDef, "settlements">, s: SettlementDef): boolean {
  return regionCenter(world, s.region)?.id !== s.id;
}
