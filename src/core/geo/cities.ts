import type { ContentDef, Id, ResourceBag, SettlementDef, Vec2, WorldDef } from "../data/types";
import { regionCenter, regionLabelPoint, regionRings } from "./geometry";
import { regionHub } from "./roads";

/**
 * Cities are the places of the map (every settlement): the Stellaris "systems". Subregions only group them.
 * A subregion with no settlement at all gets one automatic village at the spot its roads start from,
 * so every subregion can be reached and held.
 */
export function ensureCities(world: WorldDef): WorldDef {
  const have = new Set(world.settlements.map((s) => s.region));
  const extra: SettlementDef[] = [];
  for (const r of world.regions) {
    if (have.has(r.id)) continue;
    const pos = world.roads.some((x) => x.a === r.id || x.b === r.id) ? regionHub(world, r.id) : regionLabelPoint(world, r);
    extra.push({ id: `s_auto_${r.id}`, name: r.name, region: r.id, kind: "village", pos, role: "center" });
  }
  return extra.length ? { ...world, settlements: [...world.settlements, ...extra] } : world;
}

export interface Deposit {
  resource: Id;
  amount: number;
}

const bagToDeposits = (bag: ResourceBag): Deposit[] => Object.entries(bag).filter(([, v]) => v).map(([resource, amount]) => ({ resource, amount: amount as number }));

/** Stable 32-bit hash of a string (for anomalies, independent of play order). */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The anomaly of a city, if any: decided by the scenario seed and the city's id alone. */
export function anomalyOf(content: ContentDef, seed: number, cityId: Id) {
  const list = content.anomalies ?? [];
  if (!list.length) return undefined;
  const h = hashString(`${seed}:${cityId}`);
  if ((h % 1000) / 1000 >= (content.rules.anomalyChance ?? 0)) return undefined;
  const total = list.reduce((a, b) => a + b.weight, 0);
  let k = ((h >>> 10) % 10007) / 10007 * total;
  for (const a of list) if ((k -= a.weight) < 0) return a;
  return list[list.length - 1];
}

/**
 * What a city can produce (given the right building): its kind's yields; the main town of a subregion also gets the
 * terrain's yields and is scaled up so it holds about `centerShare` of the subregion's deposits.
 */
export function depositsOf(world: WorldDef, content: ContentDef, seed: number, city: SettlementDef): Deposit[] {
  if (city.kind === "crossroads") return [];
  if (city.deposits) {
    const own = bagToDeposits(city.deposits);
    const an = anomalyOf(content, seed, city.id);
    if (an?.deposit) for (const d of bagToDeposits(an.deposit)) {
      const have = own.find((x) => x.resource === d.resource);
      if (have) have.amount += d.amount;
      else own.push(d);
    }
    return own.sort((a, b) => a.resource.localeCompare(b.resource));
  }
  const kind = content.settlementKinds.find((k) => k.id === city.kind);
  const dep: Record<Id, number> = {};
  const add = (bag: ResourceBag, mul = 1) => {
    for (const [k, v] of Object.entries(bag)) if (v) dep[k] = (dep[k] ?? 0) + (v as number) * mul;
  };
  add(kind?.yields ?? {});
  const center = regionCenter(world, city.region);
  if (center?.id === city.id) {
    const terrain = content.terrains.find((t) => t.id === world.regions.find((r) => r.id === city.region)?.terrain);
    add(terrain?.yields ?? {});
    const others = world.settlements.filter((s) => s.region === city.region && s.id !== city.id);
    const otherTotal = others.reduce((a, s) => a + Object.values(content.settlementKinds.find((k) => k.id === s.kind)?.yields ?? {}).reduce<number>((x, y) => x + (y ?? 0), 0), 0);
    const share = content.rules.centerShare ?? 0.4;
    const own = Object.values(dep).reduce((a, b) => a + b, 0);
    const want = (otherTotal * share) / (1 - share);
    if (own > 0 && own < want) for (const k of Object.keys(dep)) dep[k] = Math.max(1, Math.round((dep[k] * want) / own));
  }
  const an = anomalyOf(content, seed, city.id);
  if (an?.deposit) add(an.deposit);
  return bagToDeposits(dep).sort((a, b) => a.resource.localeCompare(b.resource));
}

// ----------------------------------------------------------------------------- territory

type Ring = Vec2[];

function clipHalfPlane(ring: Ring, nx: number, ny: number, c: number): Ring {
  // Keeps the points with nx*x + ny*y <= c.
  const out: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const ringArea = (r: Ring) => {
  let s = 0;
  for (let i = 0; i < r.length; i++) s += r[i][0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * r[i][1];
  return Math.abs(s) / 2;
};

/** The part of its subregion each city holds when taken: the subregion cut into cells nearest to each city. */
export function cityCells(world: WorldDef): Map<Id, Ring[]> {
  const out = new Map<Id, Ring[]>();
  for (const r of world.regions) {
    const here = world.settlements.filter((s) => s.region === r.id);
    const rings = regionRings(world, r);
    if (here.length <= 1) {
      if (here[0]) out.set(here[0].id, rings);
      continue;
    }
    for (const c of here) {
      const cells: Ring[] = [];
      for (const ring of rings) {
        let poly: Ring = ring;
        for (const o of here) {
          if (o.id === c.id || poly.length < 3) continue;
          const nx = o.pos[0] - c.pos[0], ny = o.pos[1] - c.pos[1];
          poly = clipHalfPlane(poly, nx, ny, (o.pos[0] ** 2 + o.pos[1] ** 2 - c.pos[0] ** 2 - c.pos[1] ** 2) / 2);
        }
        if (poly.length >= 3 && ringArea(poly) > 1) cells.push(poly);
      }
      out.set(c.id, cells);
    }
  }
  return out;
}
