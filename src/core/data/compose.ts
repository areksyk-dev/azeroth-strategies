import type { FactionDef, FeatureDef, Id, ScenarioDef, Vec2, WorldDef } from "./types";
import { WORLD_SCHEMA_VERSION } from "./types";
import { migrateWorld } from "./migrate";

/**
 * A world made of other world files laid on one sea (worlds/azeroth.json). Each continent keeps its own
 * file as the only source of its geography; here it only gets its place on the common map. All ids stay
 * as they are (except vertices, which are private to a file), so content and saves of a single continent
 * fit the joined world.
 */
export interface ComposedWorldFile {
  schemaVersion: number;
  id: Id;
  name: string;
  dataVersion: number;
  parts: { world: Id; offset: Vec2 }[];
  origin: Vec2;
  size: Vec2;
  seas?: WorldDef["seas"];
  /** Bays and inlets cut into a continent's coast, in that continent's own coordinates. */
  inlets?: Record<Id, FeatureDef[]>;
}

/** A scenario that joins the starting situations of several others (scenarios/azeroth.json). */
export interface ComposedScenarioFile extends Omit<ScenarioDef, "factions"> {
  parts: Id[];
  /** Where realms begin in this campaign instead of where their own continent's file puts them. */
  starts?: Record<Id, Partial<FactionDef>>;
  /** Sleeping powers holding the old capitals (see FactionDef.sleeping). */
  powers?: FactionDef[];
}

export const isComposedWorld = (raw: unknown): raw is ComposedWorldFile => Array.isArray((raw as ComposedWorldFile)?.parts);
export const isComposedScenario = (raw: unknown): raw is ComposedScenarioFile => Array.isArray((raw as ComposedScenarioFile)?.parts);

export function composeWorld(file: ComposedWorldFile, raw: Record<Id, unknown>): WorldDef {
  const out: WorldDef = {
    schemaVersion: WORLD_SCHEMA_VERSION, id: file.id, name: file.name, dataVersion: file.dataVersion,
    origin: file.origin, size: file.size, seas: file.seas, parts: [],
    vertices: {}, continents: [], areas: [], regions: [], roads: [], settlements: [], features: [], sketches: [],
  };
  file.parts.forEach(({ world: id, offset: [dx, dy] }, index) => {
    const w = migrateWorld(structuredClone(raw[id]));
    const move = ([x, y]: Vec2): Vec2 => (dx || dy ? [x + dx, y + dy] : [x, y]);
    const vertex = (v: Id) => (index ? `${id}:${v}` : v);
    out.dataVersion += w.dataVersion;
    out.parts!.push({ id, offset: [dx, dy], size: w.size, areas: w.areas.map((a) => a.id) });
    for (const [v, p] of Object.entries(w.vertices)) out.vertices[vertex(v)] = move(p);
    out.continents.push(...w.continents);
    out.areas.push(...w.areas);
    out.regions.push(...w.regions.map((r) => ({ ...r, parts: r.parts.map((ring) => ring.map(vertex)), ...(r.label ? { label: move(r.label) } : {}) })));
    out.roads.push(...w.roads.map((r) => ({ ...r, points: r.points.map(move) })));
    out.settlements.push(...w.settlements.map((s) => ({ ...s, pos: move(s.pos) })));
    out.features!.push(...[...(w.features ?? []), ...(file.inlets?.[id] ?? [])].map((f) =>
      ({ ...f, points: f.points.map(move), ...(f.holes ? { holes: f.holes.map((h) => h.map(move)) } : {}) })));
    out.sketches!.push(...(w.sketches ?? []).map((s) => ({ ...s, pos: move(s.pos) })));
  });
  return out;
}

export function composeScenario(file: ComposedScenarioFile, parts: ScenarioDef[]): ScenarioDef {
  const { parts: _parts, starts, powers, ...rest } = file;
  // Each part was made with its own player's realm standing idle; here the realms the player does not pick lead themselves.
  const factions: FactionDef[] = parts.flatMap((p) => p.factions).map((f) => (f.playable && f.ai === "none" ? { ...f, ai: "expander" as const } : f))
    // A start replaces the realm's harbour too: a village has none unless the start names one.
    .map((f) => (starts?.[f.id] ? { ...f, harbor: undefined, ...starts[f.id] } : f));
  return { ...rest, factions: [...factions, ...(powers ?? [])] };
}

/** Reads a scenario and its world through `get`, joining their parts where a file names some. */
export async function readCampaign(id: Id, get: <T>(path: string) => T | Promise<T>): Promise<{ scenario: ScenarioDef; world: WorldDef }> {
  const rawScenario = await get<ScenarioDef | ComposedScenarioFile>(`scenarios/${id}.json`);
  const scenario = isComposedScenario(rawScenario)
    ? composeScenario(rawScenario, await Promise.all(rawScenario.parts.map((p) => get<ScenarioDef>(`scenarios/${p}.json`))))
    : rawScenario;
  const rawWorld = await get<unknown>(`worlds/${scenario.world}.json`);
  if (!isComposedWorld(rawWorld)) return { scenario, world: migrateWorld(rawWorld) };
  const parts = await Promise.all(rawWorld.parts.map(async (p) => [p.world, await get<unknown>(`worlds/${p.world}.json`)] as const));
  return { scenario, world: composeWorld(rawWorld, Object.fromEntries(parts)) };
}
