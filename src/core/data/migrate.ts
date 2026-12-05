import type { Id, RoadDef, Vec2, WorldDef } from "./types";
import { WORLD_SCHEMA_VERSION } from "./types";
import { addRoads, RegionLocator, regionHub, sharedBorderPoint, splitIntoRoads } from "../geo/roads";

/** World file as written by schema 1: polyline roads plus a separate list of links. */
interface WorldV1 extends Omit<WorldDef, "roads" | "continents"> {
  roads: { id: Id; kind: string; name?: string; points: Vec2[] }[];
  links: { a: Id; b: Id; kind: string }[];
}

const V1_ROAD_KIND: Record<string, string> = { main: "highway", local: "road", path: "track", pass: "pass", bridge: "bridge", tunnel: "tunnel" };
const V1_LINK_KIND: Record<string, string> = { land: "wild", road: "road", pass: "pass", ford: "ford", bridge: "bridge", sea: "sea", tunnel: "tunnel", portal: "portal" };

/**
 * Brings any older world file up to the current schema. Schema 2 merged
 * "links" into "roads": a road now joins two regions and is the connection,
 * and added the continent level (areas named their continent as free text).
 */
export function migrateWorld(raw: any): WorldDef {
  let w = raw;
  if ((w.schemaVersion ?? 1) < 2) w = v1to2(w as WorldV1);
  w.continents ??= [];
  w.areas ??= [];
  return w as WorldDef;
}

function v1to2(old: WorldV1): WorldDef {
  const { links = [], roads: oldRoads = [], ...rest } = old;
  const world: WorldDef = { ...structuredClone(rest), schemaVersion: WORLD_SCHEMA_VERSION, continents: [], roads: [] };
  // Continent names written on areas become continent records.
  const contIds = new Map<string, Id>();
  for (const a of world.areas) {
    if (!a.continent) continue;
    if (!contIds.has(a.continent)) {
      const id = `c_${contIds.size + 1}`;
      contIds.set(a.continent, id);
      world.continents.push({ id, name: a.continent });
    }
    a.continent = contIds.get(a.continent);
  }
  const locator = new RegionLocator(world);
  // Drawn roads are cut at region borders.
  for (const r of oldRoads) {
    const parts = splitIntoRoads(world, r.points, V1_ROAD_KIND[r.kind] ?? "road", locator);
    addRoads(world, parts.map((p) => ({ ...p, name: r.name })));
  }
  // Links with no drawn road become straight roads of the matching kind.
  const linked = new Set(world.roads.map((r) => [r.a, r.b].sort().join("|")));
  const extra: Omit<RoadDef, "id">[] = [];
  for (const l of links) {
    if (linked.has([l.a, l.b].sort().join("|"))) continue;
    const mid = sharedBorderPoint(world, l.a, l.b);
    const ends = [regionHub(world, l.a), regionHub(world, l.b)];
    extra.push({ a: l.a, b: l.b, kind: V1_LINK_KIND[l.kind] ?? "wild", points: mid ? [ends[0], mid, ends[1]] : ends });
  }
  addRoads(world, extra);
  return world;
}
