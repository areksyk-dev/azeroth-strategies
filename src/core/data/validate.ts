import type { ContentDef, Id, ScenarioDef, WorldDef } from "./types";
import { WORLD_SCHEMA_VERSION } from "./types";
import { edgeOwners, pointInRegion, regionRings, segmentsIntersect, area, bbox } from "../geo/geometry";

export interface Issue {
  severity: "error" | "warning";
  file: "world" | "content" | "scenario";
  /** Record id the issue belongs to (region, settlement, …), for "jump to" in the editor. */
  record?: Id;
  kind?: "region" | "settlement" | "road" | "link" | "vertex" | "faction" | "area";
  field?: string;
  message: string;
}

const LINK_KINDS = new Set(["land", "road", "pass", "ford", "bridge", "sea", "tunnel", "portal"]);
const ROAD_KINDS = new Set(["main", "local", "path", "pass", "bridge", "tunnel"]);

function dupes(ids: Id[]): Id[] {
  const seen = new Set<Id>(), d = new Set<Id>();
  for (const id of ids) (seen.has(id) ? d : seen).add(id);
  return [...d];
}

/** Geometry and reference checks of a world file. `content` enables terrain/kind checks. */
export function validateWorld(world: WorldDef, content?: ContentDef): Issue[] {
  const out: Issue[] = [];
  const err = (i: Omit<Issue, "severity" | "file">) => out.push({ severity: "error", file: "world", ...i });
  const warn = (i: Omit<Issue, "severity" | "file">) => out.push({ severity: "warning", file: "world", ...i });

  if (world.schemaVersion !== WORLD_SCHEMA_VERSION)
    err({ field: "schemaVersion", message: `Nieobsługiwana wersja schematu ${world.schemaVersion} (oczekiwano ${WORLD_SCHEMA_VERSION}).` });
  if (!world.id) err({ field: "id", message: "Świat nie ma identyfikatora." });

  for (const d of dupes(world.regions.map((r) => r.id))) err({ kind: "region", record: d, message: `Zdublowany identyfikator regionu „${d}”.` });
  for (const d of dupes(world.settlements.map((s) => s.id))) err({ kind: "settlement", record: d, message: `Zdublowany identyfikator osady „${d}”.` });
  for (const d of dupes(world.roads.map((s) => s.id))) err({ kind: "road", record: d, message: `Zdublowany identyfikator drogi „${d}”.` });
  for (const d of dupes(world.areas.map((s) => s.id))) err({ kind: "area", record: d, message: `Zdublowany identyfikator obszaru „${d}”.` });

  const regionIds = new Set(world.regions.map((r) => r.id));
  const areaIds = new Set(world.areas.map((a) => a.id));
  const terrainIds = content ? new Set(content.terrains.map((t) => t.id)) : null;
  const kindIds = content ? new Set(content.settlementKinds.map((t) => t.id)) : null;
  const usedVertices = new Set<Id>();

  for (const r of world.regions) {
    if (!r.name?.trim()) warn({ kind: "region", record: r.id, field: "name", message: `Region „${r.id}” nie ma nazwy.` });
    if (r.area && !areaIds.has(r.area)) err({ kind: "region", record: r.id, field: "area", message: `Region „${r.id}” wskazuje nieistniejący obszar „${r.area}”.` });
    if (terrainIds && !terrainIds.has(r.terrain)) err({ kind: "region", record: r.id, field: "terrain", message: `Region „${r.id}” ma nieznany teren „${r.terrain}”.` });
    if (!r.parts.length) err({ kind: "region", record: r.id, field: "parts", message: `Region „${r.id}” nie ma kształtu.` });
    r.parts.forEach((ring, pi) => {
      if (ring.length < 3) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Region „${r.id}”: obwiednia ${pi + 1} ma mniej niż 3 wierzchołki.` });
      if (dupes(ring).length) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Region „${r.id}”: obwiednia ${pi + 1} przechodzi dwa razy przez ten sam wierzchołek.` });
      for (const v of ring) {
        usedVertices.add(v);
        if (!world.vertices[v]) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Region „${r.id}” używa nieistniejącego wierzchołka „${v}”.` });
      }
    });
    // Self-intersection of each ring.
    for (const pts of regionRings(world, r)) {
      const n = pts.length;
      let bad = false;
      for (let i = 0; i < n && !bad; i++)
        for (let j = i + 2; j < n && !bad; j++) {
          if (i === 0 && j === n - 1) continue;
          if (segmentsIntersect(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) bad = true;
        }
      if (bad) err({ kind: "region", record: r.id, field: "parts", message: `Region „${r.id}”: granica przecina samą siebie.` });
      if (n >= 3 && area(pts) < 1e-6) err({ kind: "region", record: r.id, field: "parts", message: `Region „${r.id}” ma zerową powierzchnię.` });
    }
  }

  // An edge shared by more than two regions means overlapping shapes.
  for (const [key, owners] of edgeOwners(world)) {
    if (owners.length > 2)
      err({ kind: "region", record: owners[0], message: `Krawędź ${key.replace("|", "–")} należy do ${owners.length} regionów (${owners.join(", ")}): regiony się nakładają.` });
  }
  // Overlap check: a vertex of one region strictly inside another region (bbox-filtered).
  const boxes = new Map(world.regions.map((r) => [r.id, bbox(regionRings(world, r).flat())]));
  const overlaps = (p: [number, number, number, number], q: [number, number, number, number]) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  for (const a of world.regions) {
    const aVerts = new Set(a.parts.flat());
    for (const b of world.regions) {
      if (a === b || !overlaps(boxes.get(a.id)!, boxes.get(b.id)!)) continue;
      for (const v of b.parts.flat()) {
        if (aVerts.has(v)) continue;
        const p = world.vertices[v];
        if (p && pointInRegion(world, a, p)) {
          err({ kind: "region", record: b.id, message: `Regiony „${a.id}” i „${b.id}” nachodzą na siebie (wierzchołek ${v}).` });
          break;
        }
      }
    }
  }

  for (const id of Object.keys(world.vertices)) {
    if (!usedVertices.has(id)) warn({ kind: "vertex", record: id, message: `Wierzchołek „${id}” nie jest używany przez żaden region.` });
  }

  for (const s of world.settlements) {
    if (!regionIds.has(s.region)) {
      err({ kind: "settlement", record: s.id, field: "region", message: `Osada „${s.id}” wskazuje nieistniejący region „${s.region}”.` });
      continue;
    }
    if (kindIds && !kindIds.has(s.kind)) err({ kind: "settlement", record: s.id, field: "kind", message: `Osada „${s.id}” ma nieznany typ „${s.kind}”.` });
    const region = world.regions.find((r) => r.id === s.region)!;
    if (!pointInRegion(world, region, s.pos)) err({ kind: "settlement", record: s.id, field: "pos", message: `Osada „${s.id}” leży poza swoim regionem „${s.region}”.` });
  }

  for (const r of world.roads) {
    if (!ROAD_KINDS.has(r.kind)) err({ kind: "road", record: r.id, field: "kind", message: `Droga „${r.id}” ma nieznany rodzaj „${r.kind}”.` });
    if (r.points.length < 2) err({ kind: "road", record: r.id, field: "points", message: `Droga „${r.id}” ma mniej niż 2 punkty.` });
  }

  const linkKeys = new Set<string>();
  world.links.forEach((l) => {
    const rec = `${l.a}–${l.b}`;
    if (!regionIds.has(l.a) || !regionIds.has(l.b)) err({ kind: "link", record: rec, message: `Połączenie ${rec} wskazuje nieistniejący region.` });
    if (l.a === l.b) err({ kind: "link", record: rec, message: `Połączenie ${rec} łączy region z samym sobą.` });
    if (!LINK_KINDS.has(l.kind)) err({ kind: "link", record: rec, field: "kind", message: `Połączenie ${rec} ma nieznany rodzaj „${l.kind}”.` });
    const key = l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`;
    if (linkKeys.has(key)) err({ kind: "link", record: rec, message: `Połączenie ${rec} jest zdublowane.` });
    linkKeys.add(key);
  });

  const linked = new Set(world.links.flatMap((l) => [l.a, l.b]));
  for (const r of world.regions) {
    const impassable = content?.terrains.find((t) => t.id === r.terrain)?.impassable;
    if (!impassable && !linked.has(r.id)) warn({ kind: "region", record: r.id, message: `Region „${r.id}” nie ma żadnego połączenia – armie nie wejdą do niego.` });
  }
  return out;
}

export function validateScenario(s: ScenarioDef, world: WorldDef, content: ContentDef): Issue[] {
  const out: Issue[] = [];
  const err = (i: Omit<Issue, "severity" | "file">) => out.push({ severity: "error", file: "scenario", ...i });
  if (s.world !== world.id) err({ field: "world", message: `Scenariusz jest dla świata „${s.world}”, a wczytano „${world.id}”.` });
  const regionIds = new Set(world.regions.map((r) => r.id));
  const resIds = new Set(content.resources.map((r) => r.id));
  const owner = new Map<Id, Id>();
  for (const d of dupes(s.factions.map((f) => f.id))) err({ kind: "faction", record: d, message: `Zdublowana frakcja „${d}”.` });
  for (const f of s.factions) {
    if (!regionIds.has(f.capital)) err({ kind: "faction", record: f.id, field: "capital", message: `Stolica frakcji „${f.id}” („${f.capital}”) nie istnieje.` });
    if (!f.regions.includes(f.capital)) err({ kind: "faction", record: f.id, field: "capital", message: `Stolica frakcji „${f.id}” nie należy do jej regionów.` });
    for (const r of f.regions) {
      if (!regionIds.has(r)) err({ kind: "faction", record: f.id, field: "regions", message: `Frakcja „${f.id}” posiada nieistniejący region „${r}”.` });
      if (owner.has(r)) err({ kind: "faction", record: f.id, field: "regions", message: `Region „${r}” jest przypisany do „${owner.get(r)}” i „${f.id}”.` });
      owner.set(r, f.id);
    }
    for (const k of Object.keys(f.resources)) if (!resIds.has(k)) err({ kind: "faction", record: f.id, field: "resources", message: `Frakcja „${f.id}” ma nieznany zasób „${k}”.` });
  }
  if (!s.factions.some((f) => f.id === s.playerFaction)) err({ field: "playerFaction", message: `Frakcja gracza „${s.playerFaction}” nie istnieje.` });
  return out;
}

export function validateContent(c: ContentDef): Issue[] {
  const out: Issue[] = [];
  const resIds = new Set(c.resources.map((r) => r.id));
  const check = (where: string, bag: Record<string, number | undefined>) => {
    for (const k of Object.keys(bag)) if (!resIds.has(k)) out.push({ severity: "error", file: "content", field: where, message: `${where}: nieznany zasób „${k}”.` });
  };
  for (const d of dupes(c.resources.map((r) => r.id))) out.push({ severity: "error", file: "content", message: `Zdublowany zasób „${d}”.` });
  for (const t of c.terrains) check(`terrains.${t.id}.yields`, t.yields);
  for (const k of c.settlementKinds) check(`settlementKinds.${k.id}.yields`, k.yields);
  check("rules.baseIncome", c.rules.baseIncome);
  check("rules.outpost.cost", c.rules.outpost.cost);
  check("rules.survey.cost", c.rules.survey.cost);
  for (const l of c.rules.outpostLevels) {
    check(`rules.outpostLevels[${l.level}].upgradeCost`, l.upgradeCost);
    check(`rules.outpostLevels[${l.level}].upkeep`, l.upkeep);
  }
  if (c.rules.speedsMs.length !== 5) out.push({ severity: "error", file: "content", field: "rules.speedsMs", message: "Potrzeba dokładnie 5 prędkości gry." });
  return out;
}

export function validateAll(world: WorldDef, content: ContentDef, scenario: ScenarioDef): Issue[] {
  return [...validateContent(content), ...validateWorld(world, content), ...validateScenario(scenario, world, content)];
}
