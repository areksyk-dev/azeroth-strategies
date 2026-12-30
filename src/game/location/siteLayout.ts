/**
 * Where buildings go on a location map. The walk mask says what the ground is (0 water, rock and houses,
 * 85 road, 170 open, 255 woods), so nothing is put in a lake, on a roof or among the trees, and each kind
 * looks for its own surroundings: a sawmill by the woods, a quarry by the rocks, a market near the middle.
 */
import type { Vec2 } from "../../core/data/types";

export type Surroundings = "post" | "centre" | "field" | "woods" | "rock" | "beside";

export interface SiteRequest {
  key: string;
  /** Ground the building takes, picture pixels. */
  radius: number;
  near: Surroundings;
  /** A hand-placed point on the painting, used when the ground there is clear. */
  anchor?: Vec2;
  /** For `beside`: the key of the site to stand next to. */
  of?: string;
}

const STEP = 12;
/** How far from the middle of the place each kind likes to be. */
const DISTANCE: Record<Surroundings, number> = { post: 105, centre: 170, field: 300, woods: 300, rock: 300, beside: 0 };

type Ground = (x: number, y: number) => number;

/** Is the whole footprint open ground? Its middle may not lie on a road. */
export function clearGround(ground: Ground, [x, y]: Vec2, radius: number, woodsToo = false): boolean {
  for (const [ring, count] of [[0, 1], [0.55, 8], [1, 12]] as const) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2, g = ground(x + Math.cos(a) * radius * ring, y + Math.sin(a) * radius * ring);
      if (g <= 40 || (!woodsToo && g > 200) || (ring < 1 && g < 120)) return false;
    }
  }
  return true;
}

const around = (ground: Ground, [x, y]: Vec2, radius: number, test: (g: number) => boolean) => {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (test(ground(x + Math.cos(a) * radius, y + Math.sin(a) * radius))) return true;
  }
  return false;
};

/** A point for every request, earlier ones first choice. The same requests give the same points. */
export function layoutSites(ground: Ground, [w, h]: Vec2, centre: Vec2, requests: readonly SiteRequest[]): Map<string, Vec2> {
  const out = new Map<string, Vec2>();
  const taken: { p: Vec2; r: number }[] = [];
  const free = (p: Vec2, r: number) => taken.every((t) => Math.hypot(t.p[0] - p[0], t.p[1] - p[1]) >= t.r + r + 8);
  requests.forEach((request, order) => {
    const host = request.of ? out.get(request.of) : undefined;
    const hostRadius = requests.find((r) => r.key === request.of)?.radius ?? 0;
    let found: Vec2 | undefined, radius = request.radius;
    if (request.anchor && clearGround(ground, request.anchor, radius) && free(request.anchor, radius)) found = request.anchor;
    // A crowded or wooded place: first a smaller plot, then one among the trees.
    for (const [shrink, woodsToo] of [[1, false], [0.65, false], [0.65, true]] as const) {
      if (found) break;
      radius = request.radius * shrink;
      let best = Infinity;
      for (let y = h * 0.13; y <= h * 0.9; y += STEP) for (let x = w * 0.1; x <= w * 0.9; x += STEP) {
        const p: Vec2 = [x, y];
        const d = host ? Math.hypot(x - host[0], y - host[1]) : Math.hypot(x - centre[0], y - centre[1]);
        let score = Math.abs(d - (host ? hostRadius + radius + 10 : DISTANCE[request.near]));
        // Spread the kinds round the place instead of lining them up on one side.
        const turn = Math.atan2(y - centre[1], x - centre[0]) - order * 2.399963;
        if (!host) score += (1 - Math.cos(turn)) * 45;
        if (score >= best || !free(p, radius) || !clearGround(ground, p, radius, woodsToo)) continue;
        if (request.near === "woods" && !around(ground, p, radius + 45, (g) => g > 200)) score += 400;
        if (request.near === "rock" && !around(ground, p, radius + 45, (g) => g <= 40)) score += 400;
        if (score < best) { best = score; found = p; }
      }
    }
    if (!found) return;
    out.set(request.key, found);
    taken.push({ p: found, r: radius });
  });
  return out;
}
