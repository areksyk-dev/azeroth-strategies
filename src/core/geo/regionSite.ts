import { generateSite, type BattleSiteDef, type SiteFeature } from "../battle/field";
import type { GameData, RegionDef, Vec2 } from "../data/types";
import { bbox, pointInRing, regionRings } from "./geometry";

const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];

/** Keep pieces inside any ring, even when both segment endpoints are outside. */
export function clipRegionPath(path: Vec2[], rings: Vec2[][]): Vec2[][] {
  const pieces: Vec2[][] = [];
  let current: Vec2[] | undefined;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], d = minus(path[i], a);
    if (!d[0] && !d[1]) continue;
    const cuts = [0, 1];
    for (const ring of rings) for (let j = 0; j < ring.length; j++) {
      const p = ring[j], edge = minus(ring[(j + 1) % ring.length], p);
      const denom = cross(d, edge);
      if (Math.abs(denom) < 1e-9) continue;
      const offset = minus(p, a);
      const t = cross(offset, edge) / denom, u = cross(offset, d) / denom;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
    }
    cuts.sort((x, y) => x - y);
    const at = (t: number): Vec2 => [a[0] + d[0] * t, a[1] + d[1] * t];
    for (let j = 1; j < cuts.length; j++) {
      const from = cuts[j - 1], to = cuts[j];
      if (to - from < 1e-9) continue;
      const mid = at((from + to) / 2);
      if (!rings.some((ring) => pointInRing(mid, ring))) {
        current = undefined;
        continue;
      }
      if (!current) {
        current = [at(from)];
        pieces.push(current);
      }
      current.push(at(to));
    }
  }
  return pieces;
}

export function buildRegionSite(data: GameData, region: RegionDef) {
  const rings = regionRings(data.world, region).filter((ring) => ring.length >= 3);
  if (!rings.length) return null;
  const [x0, y0, x1, y1] = bbox(rings.flat());
  const scale = 360 / Math.max(x1 - x0, y1 - y0, 1);
  const size: Vec2 = [(x1 - x0) * scale, (y1 - y0) * scale];
  if (!size[0] || !size[1]) return null;
  const local = ([x, y]: Vec2): Vec2 => [(x - x0) * scale, (y - y0) * scale];
  const overlaps = (path: Vec2[]) => {
    const [a, b, c, d] = bbox(path);
    return a <= x1 && b <= y1 && c >= x0 && d >= y0;
  };
  const wet = region.terrain === "sea" || region.terrain === "lake";
  const biome = ({ jungle: "forest", redridge: "hills", volcanic: "mountains", blasted: "hills" } as Record<string, string>)[region.terrain] ?? region.terrain;
  const relief = generateSite(region.id, region.name, biome, false).features.flatMap<SiteFeature>((feature) => {
    if (wet) return [];
    const fit = ([x, y]: Vec2): Vec2 => [x * size[0] / 360, y * size[1] / 248];
    if (feature.kind === "forest" && !["barren", "blasted", "volcanic"].includes(region.terrain)) return [{ ...feature, poly: feature.poly.map(fit) }];
    if (feature.kind === "hill") return [{ ...feature, at: fit(feature.at), r: feature.r * Math.min(1, Math.min(...size) / 190) }];
    return [];
  });
  const roads = data.world.roads.filter((road) => overlaps(road.points)).flatMap((road) => {
    const kind = data.content.roadKinds.find((item) => item.id === road.kind);
    return clipRegionPath(road.points, rings).map((path) => ({
      path: path.map(local), width: Math.max(2.5, Math.min(6.5, (kind?.width ?? 2) * scale)),
      kind: road.kind, color: kind?.color ?? "#ab8e62",
    }));
  });
  const water = (data.world.features ?? []).filter((feature) => feature.kind === "river" && overlaps(feature.points))
    .flatMap<SiteFeature>((feature) => clipRegionPath(feature.points, rings)
      .map((path) => ({ kind: "river", path: path.map(local), width: Math.max(3, (feature.width ?? 2) * scale) })));
  const cities = data.world.settlements.filter((city) => city.region === region.id).map((city) => ({ ...city, pos: local(city.pos) }));
  const site: BattleSiteDef = {
    id: region.id, name: region.name, size,
    features: [
      ...relief,
      ...water,
      ...roads.filter((road) => !["portal", "sea"].includes(road.kind)).map((road): SiteFeature => ({ kind: "road", path: road.path, width: road.width })),
    ],
  };
  return { site, local, rings: rings.map((ring) => ring.map(local)), roads, cities, wet };
}
