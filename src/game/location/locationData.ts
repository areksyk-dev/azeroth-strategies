/**
 * What a 2D location map is made of, loaded for one place.
 *
 * A painted place has public/maps2d/<place>/ (made by tools/maps2d/layers.py from Arek's painting):
 * map.webp, canopy.webp (tree crowns, drawn above soldiers), water.webp (only the water), walk.png, fx.json (chimneys,
 * fires and fountains, placed by hand on the painting; see effects.ts) and place.json with
 * the ways in from every road end to the centre, traced along the painted roads. Every other place
 * shows its drawn plan (core/geo/placePlan.ts), with the ways in along the world map's roads.
 */
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { placePlan } from "../../core/geo/placePlan";

export interface LocationRoute { to: string; toId: Id; kind: string; /** Picture pixels, from just outside the edge to the centre. */ path: Vec2[] }

export interface LocationData {
  place: Id;
  /** Where the picture lies on the world map, world units: [x0, y0, W, H]. */
  view: [number, number, number, number];
  px: [number, number];
  centre: Vec2;
  /** Optional points on the painting keyed by resource id, plus the survey marker. */
  resourceAnchors?: Record<Id, Vec2>;
  routes: LocationRoute[];
  map: string;
  canopy?: string;
  water?: string;
  /** Ground map: 0 blocked, 85 road, 170 open, 255 woods. */
  walk?: string;
  /** Hand-placed chimneys, fires and fountains (fx.json, optional). */
  fx?: string;
  painted: boolean;
  /** canopy.webp and water.webp hold only where they are; their colours come from the map. */
  maskLayers?: boolean;
  /** Release object URLs made for a drawn plan. */
  dispose?: () => void;
}

const base = () => `${import.meta.env.BASE_URL}maps2d/`;

export async function loadLocation(data: GameData, place: Id): Promise<LocationData> {
  try {
    const res = await fetch(`${base()}${place}/place.json`);
    if (res.ok && res.headers.get("content-type")?.includes("json")) {
      const p = await res.json() as { view: LocationData["view"]; px: LocationData["px"]; centre: Vec2; resourceAnchors?: LocationData["resourceAnchors"]; routes: LocationRoute[]; layers?: "mask" };
      const dir = `${base()}${place}/`;
      return { place, view: p.view, px: p.px, centre: p.centre, resourceAnchors: p.resourceAnchors, routes: p.routes, map: `${dir}map.webp`, canopy: `${dir}canopy.webp`, water: `${dir}water.webp`, walk: `${dir}walk.png`, fx: `${dir}fx.json`, painted: true, maskLayers: p.layers === "mask" };
    }
  } catch { /* no painting: draw the plan */ }
  return drawnLocation(data, place);
}

export function drawnLocation(data: GameData, place: Id): LocationData {
  const settlement = data.world.settlements.find((s) => s.id === place)!;
  const plan = placePlan(data.world, settlement, undefined, { labels: false });
  const [x0, y0, W, H] = plan.meta.view;
  const [pw, ph] = plan.meta.px;
  const toPx = (p: Vec2): Vec2 => [((p[0] - x0) / W) * pw, ((p[1] - y0) / H) * ph];
  const url = URL.createObjectURL(new Blob([plan.svg], { type: "image/svg+xml" }));
  const routes = plan.routes.map((r) => {
    const path = r.path.map(toPx);
    // Start just outside the frame, like the painted ways in.
    const [sx, sy] = path[0];
    const out: Vec2 = sx < 2 ? [-30, sy] : sx > pw - 2 ? [pw + 30, sy] : sy < 2 ? [sx, -30] : [sx, ph + 30];
    return { to: r.to, toId: r.toId, kind: r.kind, path: [out, ...path] };
  });
  const walk = URL.createObjectURL(new Blob([plan.walkSvg], { type: "image/svg+xml" }));
  return { place, view: plan.meta.view, px: plan.meta.px, centre: toPx(settlement.pos), routes, map: url, walk, painted: false, dispose: () => { URL.revokeObjectURL(url); URL.revokeObjectURL(walk); } };
}

/** How big a man stands on this map, to suit its houses: a multiplier of the figures' base size. */
export function figureScale(loc: Pick<LocationData, "place">): number {
  // Stormwind's city is drawn smaller than every village round it.
  return loc.place === "s_stormwind" ? 0.42 : 0.5;
}

/** A polyline with its running length, to walk along by distance. */
export class Track {
  readonly length: number;
  private readonly cum: number[];
  constructor(readonly pts: Vec2[]) {
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.length = this.cum[this.cum.length - 1] ?? 0;
  }
  /** Point and heading (radians) at distance d from the start (clamped). */
  at(d: number): { p: Vec2; dir: number } {
    const { pts, cum } = this;
    if (pts.length < 2) return { p: pts[0] ?? [0, 0], dir: 0 };
    const x = Math.max(0, Math.min(this.length, d));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < x) i++;
    const a = pts[i - 1], b = pts[i];
    const t = cum[i] > cum[i - 1] ? (x - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
}
