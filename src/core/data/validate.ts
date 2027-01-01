import { isShipClass, shipClass } from "../battle/shipClasses";
import { validateStories } from "../sim/stories";
import { gearById, gearLevels, gearRequirements } from "./armory";
import { BASE_ARMY_CAPACITY } from "../sim/companies";
import type { ContentDef, Id, ResourceBag, ScenarioDef, WorldDef } from "./types";
import { WORLD_SCHEMA_VERSION } from "./types";
import { FLAT_BONUSES, PLAIN_BONUSES, RESEARCH_TIERS, RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchPoints } from "./research";
import { raceTechnologies, type RaceDef, type RealmEvents } from "./races";
import type { WildEffect } from "./wilds";
import { foesOf } from "./spoils";
import { RAID_BONUS_KEYS } from "./raids";
import { HERO_ROLES, PERKS, PARTY_SIZE, RARITIES, SKILLS, SLOTS, STATS } from "./delves";
import { edgeOwners, pointInRegion, regionRings, segmentsIntersect, area, bbox } from "../geo/geometry";

export interface Issue {
  severity: "error" | "warning";
  file: "world" | "content" | "scenario";
  /** Record id the issue belongs to (region, settlement, …), for "jump to" in the editor. */
  record?: Id;
  kind?: "region" | "settlement" | "road" | "vertex" | "faction" | "area" | "continent";
  field?: string;
  message: string;
}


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

  for (const d of dupes(world.regions.map((r) => r.id))) err({ kind: "region", record: d, message: `Zdublowany identyfikator podregionu „${d}”.` });
  for (const d of dupes(world.settlements.map((s) => s.id))) err({ kind: "settlement", record: d, message: `Zdublowany identyfikator osady „${d}”.` });
  for (const d of dupes(world.roads.map((s) => s.id))) err({ kind: "road", record: d, message: `Zdublowany identyfikator drogi „${d}”.` });
  for (const d of dupes(world.areas.map((s) => s.id))) err({ kind: "area", record: d, message: `Zdublowany identyfikator regionu „${d}”.` });

  for (const d of dupes((world.continents ?? []).map((s) => s.id))) err({ kind: "continent", record: d, message: `Zdublowany identyfikator kontynentu „${d}”.` });
  const continentIds = new Set((world.continents ?? []).map((c) => c.id));
  for (const a of world.areas) {
    if (a.continent && !continentIds.has(a.continent))
      err({ kind: "area", record: a.id, field: "continent", message: `Region „${a.id}” wskazuje nieistniejący kontynent „${a.continent}”.` });
  }

  const regionIds = new Set(world.regions.map((r) => r.id));
  const areaIds = new Set(world.areas.map((a) => a.id));
  const terrainIds = content ? new Set(content.terrains.map((t) => t.id)) : null;
  const kindIds = content ? new Set(content.settlementKinds.map((t) => t.id)) : null;
  const usedVertices = new Set<Id>();

  for (const r of world.regions) {
    if (!r.name?.trim()) warn({ kind: "region", record: r.id, field: "name", message: `Podregion „${r.id}” nie ma nazwy.` });
    if (r.area && !areaIds.has(r.area)) err({ kind: "region", record: r.id, field: "area", message: `Podregion „${r.id}” wskazuje nieistniejący region „${r.area}”.` });
    if (terrainIds && !terrainIds.has(r.terrain)) err({ kind: "region", record: r.id, field: "terrain", message: `Podregion „${r.id}” ma nieznany teren „${r.terrain}”.` });
    if (!r.parts.length) err({ kind: "region", record: r.id, field: "parts", message: `Podregion „${r.id}” nie ma kształtu.` });
    r.parts.forEach((ring, pi) => {
      if (ring.length < 3) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Podregion „${r.id}”: obwiednia ${pi + 1} ma mniej niż 3 wierzchołki.` });
      if (dupes(ring).length) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Podregion „${r.id}”: obwiednia ${pi + 1} przechodzi dwa razy przez ten sam wierzchołek.` });
      for (const v of ring) {
        usedVertices.add(v);
        if (!world.vertices[v]) err({ kind: "region", record: r.id, field: `parts[${pi}]`, message: `Podregion „${r.id}” używa nieistniejącego wierzchołka „${v}”.` });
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
      if (bad) err({ kind: "region", record: r.id, field: "parts", message: `Podregion „${r.id}”: granica przecina samą siebie.` });
      if (n >= 3 && area(pts) < 1e-6) err({ kind: "region", record: r.id, field: "parts", message: `Podregion „${r.id}” ma zerową powierzchnię.` });
    }
  }

  // An edge shared by more than two regions means overlapping shapes.
  for (const [key, owners] of edgeOwners(world)) {
    if (owners.length > 2)
      err({ kind: "region", record: owners[0], message: `Krawędź ${key.replace("|", "–")} należy do ${owners.length} podregionów (${owners.join(", ")}): podregiony się nakładają.` });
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
          err({ kind: "region", record: b.id, message: `Podregiony „${a.id}” i „${b.id}” nachodzą na siebie (wierzchołek ${v}).` });
          break;
        }
      }
    }
  }

  for (const id of Object.keys(world.vertices)) {
    if (!usedVertices.has(id)) warn({ kind: "vertex", record: id, message: `Wierzchołek „${id}” nie jest używany przez żaden podregion.` });
  }

  for (const s of world.settlements) {
    if (!regionIds.has(s.region)) {
      err({ kind: "settlement", record: s.id, field: "region", message: `Osada „${s.id}” wskazuje nieistniejący podregion „${s.region}”.` });
      continue;
    }
    if (kindIds && !kindIds.has(s.kind)) err({ kind: "settlement", record: s.id, field: "kind", message: `Osada „${s.id}” ma nieznany typ „${s.kind}”.` });
    const region = world.regions.find((r) => r.id === s.region)!;
    if (!pointInRegion(world, region, s.pos)) err({ kind: "settlement", record: s.id, field: "pos", message: `Osada „${s.id}” leży poza swoim podregionem „${s.region}”.` });
  }
  // One main town per subregion (the outpost there takes the whole subregion).
  for (const r of world.regions) {
    const centres = world.settlements.filter((s) => s.region === r.id && s.role === "center");
    if (centres.length > 1) err({ kind: "region", record: r.id, message: `Podregion „${r.name}” ma kilka miast głównych: ${centres.map((s) => s.name).join(", ")}.` });
    const here = world.settlements.filter((s) => s.region === r.id);
    if (here.length && !here.some((s) => s.role !== "site"))
      warn({ kind: "region", record: r.id, message: `Podregion „${r.name}” ma tylko podlokacje, bez miasta głównego.` });
  }

  const roadKindIds = content ? new Set(content.roadKinds.map((k) => k.id)) : null;
  const roadKeys = new Set<string>();
  const regionById = new Map(world.regions.map((r) => [r.id, r]));
  for (const r of world.roads) {
    const rec = r.id;
    if (!regionIds.has(r.a) || !regionIds.has(r.b)) err({ kind: "road", record: rec, message: `Droga „${rec}” wskazuje nieistniejący podregion (${r.a} – ${r.b}).` });
    if (roadKindIds && !roadKindIds.has(r.kind)) err({ kind: "road", record: rec, field: "kind", message: `Droga „${rec}” ma nieznany rodzaj „${r.kind}”.` });
    if (r.points.length < 2) err({ kind: "road", record: rec, field: "points", message: `Droga „${rec}” ma mniej niż 2 punkty.` });
    const ends = r.points.length ? [r.points[0], r.points[r.points.length - 1]].map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).sort().join("|") : "";
    const key = `${r.a < r.b ? r.a + "|" + r.b : r.b + "|" + r.a}|${r.kind}|${ends}`;
    if (roadKeys.has(key)) warn({ kind: "road", record: rec, message: `Droga „${rec}” dubluje inną drogę (ten sam rodzaj, podregiony i końce).` });
    roadKeys.add(key);
    const ra = regionById.get(r.a), rb = regionById.get(r.b);
    const first = r.points[0], last = r.points[r.points.length - 1];
    // A local road (a === b) may lead out of the map, towards a region not drawn yet: one end inside is enough.
    const endsOk = r.a === r.b
      ? !!ra && (pointInRegion(world, ra, first) || pointInRegion(world, ra, last))
      : !!ra && !!rb && pointInRegion(world, ra, first) && pointInRegion(world, rb, last);
    if (ra && rb && r.points.length >= 2 && !endsOk)
      warn({ kind: "road", record: rec, message: `Droga „${rec}” nie zaczyna się w „${r.a}” albo nie kończy w „${r.b}”.` });
  }

  const linked = new Set(world.roads.filter((l) => l.a !== l.b).flatMap((l) => [l.a, l.b]));
  for (const r of world.regions) {
    const impassable = content?.terrains.find((t) => t.id === r.terrain)?.impassable;
    if (!impassable && !linked.has(r.id)) warn({ kind: "region", record: r.id, message: `Podregion „${r.id}” nie ma żadnej drogi – armie nie wejdą do niego.` });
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
    if (f.enclave) {
      if (!world.settlements.some((c) => c.id === f.enclave!.city)) err({ kind: "faction", record: f.id, field: "enclave", message: `Miasto enklawy „${f.id}” („${f.enclave.city}”) nie istnieje.` });
      if (f.regions.length) err({ kind: "faction", record: f.id, field: "regions", message: `Enklawa „${f.id}” nie może posiadać podregionów.` });
    } else if (f.nomadic) {
      // Bandits hold no land: the camp must be a real place, and the "capital" is just the subregion of the camp.
      const camp = world.settlements.find((c) => c.id === f.nomadic!.camp);
      if (!camp) err({ kind: "faction", record: f.id, field: "nomadic", message: `Obóz frakcji „${f.id}” („${f.nomadic.camp}”) nie istnieje.` });
      if (f.regions.length) err({ kind: "faction", record: f.id, field: "regions", message: `Frakcja koczownicza „${f.id}” nie może posiadać podregionów.` });
    } else if (!f.regions.includes(f.capital)) err({ kind: "faction", record: f.id, field: "capital", message: `Stolica frakcji „${f.id}” nie należy do jej podregionów.` });
    for (const r of f.regions) {
      if (!regionIds.has(r)) err({ kind: "faction", record: f.id, field: "regions", message: `Frakcja „${f.id}” posiada nieistniejący podregion „${r}”.` });
      if (owner.has(r)) err({ kind: "faction", record: f.id, field: "regions", message: `Podregion „${r}” jest przypisany do „${owner.get(r)}” i „${f.id}”.` });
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
  const checkAmounts = (field: string, bag: Record<string, number | undefined>) => {
    check(field, bag);
    const amounts = Object.values(bag);
    if (!amounts.length || amounts.some((n) => typeof n !== "number" || !Number.isFinite(n) || n <= 0))
      out.push({ severity: "error", file: "content", field, message: "Wymagany jest co najmniej jeden zasób w dodatniej, skończonej ilości." });
  };
  for (const d of dupes(c.resources.map((r) => r.id))) out.push({ severity: "error", file: "content", message: `Zdublowany zasób „${d}”.` });
  for (const t of c.terrains) check(`terrains.${t.id}.yields`, t.yields);
  for (const k of c.settlementKinds) check(`settlementKinds.${k.id}.yields`, k.yields);
  check("rules.baseIncome", c.rules.baseIncome);
  check("rules.aiIncome", c.rules.aiIncome ?? {});
  check("rules.outpost.cost", c.rules.outpost.cost);
  check("rules.survey.cost", c.rules.survey.cost);
  check("rules.scout.cost", c.rules.scout.cost);
  check("rules.leader.cost", c.rules.leader.cost);
  check("rules.builder.cost", c.rules.builder.cost);
  check("rules.settlers.cost", c.rules.settlers.cost);
  for (const l of c.rules.outpostLevels) {
    check(`rules.outpostLevels[${l.level}].upgradeCost`, l.upgradeCost);
    check(`rules.outpostLevels[${l.level}].upkeep`, l.upkeep);
    if (l.districtSlots != null && (!Number.isInteger(l.districtSlots) || l.districtSlots < 0))
      out.push({ severity: "error", file: "content", field: `rules.outpostLevels[${l.level}].districtSlots`, message: "Limit dzielnic musi być liczbą całkowitą większą lub równą zero." });
    if (l.centerBuildingSlots != null && (!Number.isInteger(l.centerBuildingSlots) || l.centerBuildingSlots < 0))
      out.push({ severity: "error", file: "content", field: `rules.outpostLevels[${l.level}].centerBuildingSlots`, message: "Limit parcel centrum musi być liczbą całkowitą większą lub równą zero." });
  }
  for (const [index, profile] of (c.rules.buildingLevels ?? []).entries()) {
    const factors = [profile.cost, profile.days, profile.output, profile.jobs, profile.housing, profile.upkeep, profile.training];
    if (profile.level !== index + 1 || factors.some((factor) => !Number.isFinite(factor) || factor <= 0))
      out.push({ severity: "error", file: "content", field: `rules.buildingLevels[${index}]`, message: "Poziomy budynków muszą być kolejne od 1 i mieć dodatnie mnożniki." });
  }
  const localBuildingIds = new Set(c.buildings.filter((b) => !b.district && (b.recipe || b.housing != null || b.portal)).map((b) => b.id));
  const companies = c.companies ?? [];
  for (const id of dupes(companies.map((company) => company.id)))
    out.push({ severity: "error", file: "content", field: "companies", message: `Zdublowany oddział „${id}”.` });
  for (const company of companies) {
    const field = `companies.${company.id}`;
    checkAmounts(`${field}.cost`, company.cost);
    if (!company.name.trim() || !["infantry", "ranged", "cavalry", "support", "siege"].includes(company.role)
      || [company.soldiers, company.days, company.barracksLevel].some((value) => !Number.isInteger(value) || value <= 0)
      || company.barracksLevel > (c.rules.buildingLevels?.length ?? 1))
      out.push({ severity: "error", file: "content", field, message: "Nieprawidłowa rola, liczebność, czas lub poziom koszar." });
    if (company.commandCost !== undefined && (!Number.isInteger(company.commandCost) || company.commandCost < 1 || company.commandCost > BASE_ARMY_CAPACITY))
      out.push({ severity: "error", file: "content", field: `${field}.commandCost`, message: `Koszt dowodzenia musi być całkowity, od 1 do ${BASE_ARMY_CAPACITY}.` });
    const combat = company.combat;
    if (combat && ([combat.brace, combat.armorPierce, combat.meleeArmorPierce, combat.magicWardPierce, combat.projectileWardPierce, combat.chill, combat.wardAura, combat.splash].some((value) =>
      value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1))
      || [combat.rally, combat.shock].some((value) => value !== undefined && (!Number.isFinite(value) || value < 0))
      || [combat.meleeVs, combat.rangedVs].some((table) => Object.entries(table ?? {}).some(([role, factor]) =>
        !["infantry", "ranged", "cavalry", "support", "siege"].includes(role) || !Number.isFinite(factor) || factor <= 0))))
      out.push({ severity: "error", file: "content", field: `${field}.combat`, message: "Nieprawidłowy parametr taktyczny oddziału." });
    const ranks = company.rankNames;
    if (ranks !== undefined && (!Array.isArray(ranks) || ranks.length !== 4
      || ranks.some((name) => typeof name !== "string" || !name.trim())
      || dupes([company.name, ...ranks].map((name) => name.trim().toLowerCase())).length > 0))
      out.push({ severity: "error", file: "content", field: `${field}.rankNames`, message: "Podaj cztery różne nazwy poziomów od 2 do 5, inne niż nazwa podstawowa." });
  }
  const terrainIds = new Set(c.terrains.map((terrain) => terrain.id));
  const occupations = c.occupations ?? [];
  const occupationIds = new Set(occupations.map((occupation) => occupation.id));
  const retiredDistricts = c.buildings.flatMap((building) => building.district?.replaces ?? []);
  if (dupes(retiredDistricts).length || retiredDistricts.some((id) => !id || localBuildingIds.has(id)))
    out.push({ severity: "error", file: "content", field: "buildings", message: "Scalane dzielnice wymagają unikalnych, wycofanych identyfikatorów." });
  for (const id of dupes(occupations.map((occupation) => occupation.id)))
    out.push({ severity: "error", file: "content", field: "occupations", message: `Zdublowany zawód „${id}”.` });
  for (const b of c.buildings) {
    if (!Number.isInteger(b.jobs) || b.jobs < 0 || (b.occupation != null && (!occupationIds.has(b.occupation) || b.jobs === 0)))
      out.push({ severity: "error", file: "content", field: `buildings.${b.id}.occupation`, message: "Stanowiska wymagają całkowitej liczby miejsc pracy oraz poprawnego zawodu, jeśli go określono." });
    if (b.housing != null && (!Number.isInteger(b.housing) || b.housing <= 0 || b.resource || b.trains || b.recipe)) {
      out.push({ severity: "error", file: "content", field: `buildings.${b.id}.housing`, message: "Budynek mieszkalny wymaga dodatniej całkowitej pojemności i jest osobną placówką." });
    }
    if (b.portal && (b.portal.days.length !== (c.rules.buildingLevels?.length ?? 1) || b.portal.days.some((d) => !Number.isInteger(d) || d < 1) || b.resource || b.trains || b.recipe || b.district))
      out.push({ severity: "error", file: "content", field: `buildings.${b.id}.portal`, message: "Portal wymaga liczby dni przejścia dla każdego poziomu i jest osobną placówką." });
    if (b.district) {
      const field = `buildings.${b.id}.district`;
      if (b.district.output) checkAmounts(`${field}.output`, b.district.output);
      const allowedTerrain = (terrain: Id) => terrainIds.has(terrain) && (b.district?.terrains?.includes(terrain) ?? true);
      if (Object.entries(b.district.outputTerrains ?? {}).some(([resource, terrains]) =>
        b.district?.output?.[resource] == null || !terrains?.length || terrains.some((terrain) => !allowedTerrain(terrain))))
        out.push({ severity: "error", file: "content", field: `${field}.outputTerrains`, message: "Wskaż dozwolony teren dla produkowanego surowca." });
      if (Object.entries(b.district.occupationByTerrain ?? {}).some(([terrain, occupation]) =>
        !allowedTerrain(terrain) || !occupation || !occupationIds.has(occupation) || b.jobs === 0))
        out.push({ severity: "error", file: "content", field: `${field}.occupationByTerrain`, message: "Wskaż dozwolony teren i istniejący zawód." });
      if (b.resource || b.trains || b.recipe || (!b.housing && !b.district.output) || b.district.terrains?.some((terrain) => !terrainIds.has(terrain)))
        out.push({ severity: "error", file: "content", field, message: "Dzielnica wymaga efektu oraz prawidłowych typów terenu." });
      if ([b.district.buildingSlots, b.district.maxSectors].some((value) => value != null && (!Number.isInteger(value) || value <= 0))
        || b.district.accepts?.some((id) => !c.buildings.some((building) => building.id === id && !building.district)))
        out.push({ severity: "error", file: "content", field, message: "Dzielnica wymaga poprawnych limitów i identyfikatorów budynków." });
    }
    if (b.requiresDistrict && (b.district || !c.buildings.some((district) =>
      district.id === b.requiresDistrict && district.district
      && (!district.district.accepts || district.district.accepts.includes(b.id)))))
      out.push({ severity: "error", file: "content", field: `buildings.${b.id}.requiresDistrict`, message: "Wskaż dzielnicę, która dopuszcza ten budynek." });
    if (!b.recipe) continue;
    const field = `buildings.${b.id}.recipe`;
    if (!b.requiresDistrict || Object.keys(b.recipe.inputs).length > 0) checkAmounts(`${field}.inputs`, b.recipe.inputs);
    checkAmounts(`${field}.outputs`, b.recipe.outputs);
    if (b.resource || b.trains)
      out.push({ severity: "error", file: "content", field, message: "Budynek z recepturą jest osobną placówką." });
  }
  const points = c.pointsOfInterest ?? [];
  for (const id of dupes(points.map((p) => p.id)))
    out.push({ severity: "error", file: "content", field: "pointsOfInterest", message: `Zdublowany punkt zainteresowania „${id}”.` });
  for (const p of points) {
    const field = `pointsOfInterest.${p.id}`;
    if (!p.city || !p.name?.trim() || !p.description?.trim() || !!p.building === !!p.reward)
      out.push({ severity: "error", file: "content", field, message: "Punkt wymaga miejsca, nazwy, opisu i jednego efektu." });
    if (p.building && !localBuildingIds.has(p.building))
      out.push({ severity: "error", file: "content", field, message: `Nieznana placówka „${p.building}”.` });
    if (p.reward) checkAmounts(`${field}.reward`, p.reward);
  }
  for (const key of dupes(points.filter((p) => p.building).map((p) => `${p.city}/${p.building}`)))
    out.push({ severity: "error", file: "content", field: "pointsOfInterest", message: `Placówka przypisana dwukrotnie do tego samego miejsca „${key}”.` });
  for (const d of dupes(c.roadKinds.map((r) => r.id))) out.push({ severity: "error", file: "content", message: `Zdublowany rodzaj drogi „${d}”.` });
  for (const k of c.roadKinds) if (!(k.speed > 0)) out.push({ severity: "error", file: "content", field: `roadKinds.${k.id}.speed`, message: `Rodzaj drogi „${k.id}” musi mieć dodatnią prędkość.` });
  if (c.rules.speedsMs.length !== 5) out.push({ severity: "error", file: "content", field: "rules.speedsMs", message: "Potrzeba dokładnie 5 prędkości gry." });
  return [...out, ...validateResearch(c), ...(c.races ?? []).flatMap((race) => [...validateRace(c, race), ...(race.research ? validateResearch(c, race) : [])]), ...validateWilds(c), ...validateDelves(c), ...validateSpoils(c), ...validateRaids(c)];
}

function validateWilds(content: ContentDef): Issue[] {
  const data = content.wilds;
  if (!data) return [];
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  const resources = new Set(content.resources.map((resource) => resource.id));
  const techs = content.research ? new Set(content.research.technologies.map((t) => t.id)) : null;
  const events = new Set(data.events.map((e) => e.id));
  const bag = (field: string, b: ResourceBag) => {
    for (const k of Object.keys(b)) if (!resources.has(k)) err(field, `Nieznany zasób „${k}”.`);
  };
  const effects = (field: string, list: WildEffect[]) => {
    for (const fx of list) {
      if (fx.kind === "resources" || fx.kind === "deposit") bag(field, fx.bag);
      if (fx.kind === "modifier") bag(field, fx.income);
      if (fx.kind === "tech" && techs && !techs.has(fx.id)) err(field, `Nieznana technologia „${fx.id}”.`);
    }
  };
  for (const d of dupes([...data.events.map((e) => e.id), ...data.monsters.map((m) => m.id), ...data.dungeons.map((d) => d.id)])) err(`wilds.${d}`, `Zdublowany identyfikator „${d}”.`);
  for (const e of data.events) effects(`wilds.events.${e.id}`, e.effects);
  for (const id of [...data.surveyEvents, ...(data.bandits.campEvent ? [data.bandits.campEvent] : [])]) if (!events.has(id)) err("wilds.surveyEvents", `Nieznane wydarzenie „${id}”.`);
  for (const m of data.monsters) {
    if (!(m.strength > 0)) err(`wilds.monsters.${m.id}`, `Potwór „${m.id}” musi mieć dodatnią siłę.`);
    for (const id of m.events) if (!events.has(id)) err(`wilds.monsters.${m.id}`, `Nieznane wydarzenie „${id}”.`);
  }
  for (const d of data.dungeons) {
    for (const id of dupes(d.stages.map((s) => s.id))) err(`wilds.dungeons.${d.id}`, `Zdublowany etap „${id}”.`);
    if (!(d.level >= 1 && d.level <= 30)) err(`wilds.dungeons.${d.id}`, `Dungeon „${d.id}” musi mieć poziom od 1 do 30.`);
    if (!(d.stories >= 3 && d.stories <= 15)) err(`wilds.dungeons.${d.id}`, `Dungeon „${d.id}” musi mieć od 3 do 15 wydarzeń.`);
    if (!d.stages.some((s) => s.raid)) err(`wilds.dungeons.${d.id}`, `Dungeon „${d.id}” nie ma sceny finałowej.`);
    for (const s of d.stages) effects(`wilds.dungeons.${d.id}.${s.id}`, s.effects);
  }
  return out;
}

/** A race needs its own stand-in for every shared rule, and references that exist. */
function validateRace(c: ContentDef, race: RaceDef): Issue[] {
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field: `races.${race.id}.${field}`, message });
  const resources = new Set(c.resources.map((r) => r.id)), terrains = new Set(c.terrains.map((t) => t.id));
  const shared = new Set(c.buildings.filter((b) => !b.race).map((b) => b.id));
  const targets = new Set<string>([...PLAIN_BONUSES, ...RESEARCH_AREAS.map((f) => `research:${f}`), ...[...resources].map((id) => `yield:${id}`)]);
  const bag = (field: string, amounts: Record<Id, number | undefined> = {}) => {
    for (const id of Object.keys(amounts)) if (!resources.has(id)) err(field, `Nieznany zasób „${id}”.`);
  };
  for (const id of dupes(c.buildings.map((b) => b.id))) err("buildings", `Zdublowany budynek „${id}”.`);
  const own = c.buildings.filter((b) => b.race === race.id);
  for (const id of dupes(own.flatMap((b) => b.counterpart ?? []))) err("buildings", `Budynek „${id}” ma więcej niż jeden odpowiednik.`);
  for (const b of own) if (b.counterpart && !shared.has(b.counterpart)) err(`buildings.${b.id}`, `Nieznany odpowiednik „${b.counterpart}”.`);
  // Works that dig a race's raw material serve everyone.
  const open = new Set(c.resources.filter((r) => r.usedBy).map((r) => r.id));
  // A race with stand-ins needs all of them; the humans only add a few works to the shared set.
  if (own.some((b) => b.counterpart)) for (const b of c.buildings) {
    if (!b.race && !open.has(b.resource ?? "") && (b.district || b.requiresDistrict || b.resource || b.trains) && !own.some((x) => x.counterpart === b.id))
      err("buildings", `Brak odpowiednika budynku „${b.id}”.`);
  }
  for (const set of [...race.traits, ...race.clans?.list ?? []]) for (const bonus of set.bonuses)
    if (!targets.has(bonus.target) || !Number.isFinite(bonus.amount) || !bonus.amount) err(set.id, "Nieprawidłowa premia.");
  for (const t of [...race.terrain?.favoured ?? [], ...race.terrain?.poor ?? [], ...race.deeps?.terrains ?? []]) if (!terrains.has(t)) err("terrain", `Nieznany teren „${t}”.`);
  const bonusSets = (where: string, sets: { bonuses: { target: string; amount: number }[] }[]) => {
    for (const set of sets) for (const bonus of set.bonuses) if (!targets.has(bonus.target) || !Number.isFinite(bonus.amount) || !bonus.amount) err(where, `Nieprawidłowa premia „${bonus.target}”.`);
  };
  const standing = new Set(c.buildings.map((b) => b.id));
  const bands = (where: string, list: { from: number }[]) => {
    if (list[0]?.from !== 0 || list.some((b, i) => i && b.from <= list[i - 1].from)) err(where, "Progi muszą zaczynać się od 0 i rosnąć.");
  };
  const realmEvents = (where: string, events: RealmEvents, trophies: { id: Id }[] = []) => {
    for (const id of dupes(events.list.map((ev) => ev.id))) err(where, `Zdublowane wydarzenie „${id}”.`);
    for (const ev of events.list) for (const o of ev.options) {
      bag(`${where}.${ev.id}`, o.cost);
      if (o.risk && !o.failure) err(`${where}.${ev.id}`, "Ryzykowna decyzja musi mieć opis niepowodzenia.");
      for (const fx of [...o.success.effects, ...o.failure?.effects ?? []]) {
        if (fx.kind === "resources" || fx.kind === "deposit") bag(`${where}.${ev.id}`, fx.bag);
        if (fx.kind === "modifier") bag(`${where}.${ev.id}`, fx.income);
        if (fx.kind === "trophy" && !trophies.some((t) => t.id === fx.trophy)) err(`${where}.${ev.id}`, `Nieznane trofeum „${fx.trophy}”.`);
      }
    }
  };
  const warpath = race.warpath;
  if (warpath) {
    bands("warpath.bands", warpath.bands);
    bonusSets("warpath", [...warpath.bands, ...warpath.cries.list]);
    for (const custom of warpath.customs) bag("warpath.customs", custom.upkeep);
    for (const { cost: { glory, ...rest }, id } of warpath.cries.list) {
      if (!(glory > 0 && glory <= warpath.max)) err(`warpath.${id}`, "Okrzyk musi kosztować chwałę.");
      bag(`warpath.${id}`, rest);
    }
    for (const t of warpath.trophies.list) bag(`warpath.${t.id}`, t.output);
    bag("warpath.set", warpath.trophies.set.output);
    if (!standing.has(warpath.arena.building)) err("warpath.arena", "Nieznany budynek areny.");
    for (const t of [...warpath.trophies.start, ...Object.values(warpath.deeds).flatMap((d) => d.trophy ?? [])])
      if (!warpath.trophies.list.some((x) => x.id === t)) err("warpath.trophies", `Nieznane trofeum „${t}”.`);
    realmEvents("warpath.events", warpath.events, warpath.trophies.list);
  }
  const earth = race.earth;
  if (earth) {
    bands("earth.bands", earth.bands);
    bonusSets("earth", [...earth.bands, ...earth.ways, ...earth.rites.list]);
    for (const id of Object.keys(earth.weights)) if (!standing.has(id)) err("earth.weights", `Nieznany budynek „${id}”.`);
    for (const season of [0, 1, 2, 3]) if (!earth.rites.list.some((r) => r.season === season)) err("earth.rites", "Każda pora roku potrzebuje rytuału.");
    for (const r of earth.rites.list) bag(`earth.${r.id}`, r.cost);
    bag("earth.totems", earth.totems.cost);
    for (const t of earth.totems.list) { bag(`earth.${t.id}`, t.output); bag(`earth.${t.id}`, t.share); }
    realmEvents("earth.events", earth.events);
  }
  const loa = race.loa;
  if (loa) {
    bands("loa.bands", loa.bands);
    bonusSets("loa", [...loa.bands, ...loa.loas]);
    bag("loa.offering", loa.offering.cost);
    realmEvents("loa.events", loa.events);
  }
  const workshop = race.workshop;
  if (workshop) {
    bonusSets("workshop", workshop.inventions);
    for (const item of workshop.inventions) bag(`workshop.${item.id}`, item.cost);
    if (workshop.reclaim) bag("workshop.reclaim", workshop.reclaim.cost);
    realmEvents("workshop.events", workshop.events);
  }
  const estates = race.estates;
  if (estates) {
    const known = new Set(estates.list.map((estate) => estate.id));
    const ids = [estates.list, estates.laws, estates.charters.list, estates.petitions.list].flatMap((list) => list.map((x) => x.id));
    for (const id of dupes(ids)) err("estates", `Zdublowany identyfikator „${id}”.`);
    for (const estate of estates.list) {
      bag(`estates.${estate.id}`, estate.pledge);
      for (const id of estate.power) if (!shared.has(id)) err(`estates.${estate.id}`, `Nieznany budynek „${id}”.`);
    }
    for (const set of [...estates.laws, ...estates.list.flatMap((x) => [{ id: x.id, bonuses: x.content }, { id: x.id, bonuses: x.angry }])]) for (const bonus of set.bonuses)
      if (!targets.has(bonus.target) || !Number.isFinite(bonus.amount) || !bonus.amount) err(`estates.${set.id}`, "Nieprawidłowa premia.");
    for (const law of estates.laws) for (const [id, stance] of Object.entries(law.stances))
      if (!known.has(id) || !Number.isInteger(stance) || Math.abs(stance) > 2) err(`estates.${law.id}`, "Nieprawidłowe stanowisko stanu.");
    for (const charter of estates.charters.list) {
      if (!known.has(charter.estate)) err(`estates.${charter.id}`, `Nieznany stan „${charter.estate}”.`);
      bag(`estates.${charter.id}`, charter.output);
    }
    for (const petition of estates.petitions.list) {
      if (!known.has(petition.estate)) err(`estates.${petition.id}`, `Nieznany stan „${petition.estate}”.`);
      for (const option of petition.options) {
        bag(`estates.${petition.id}`, option.cost);
        if (option.risk && !option.failure) err(`estates.${petition.id}`, "Ryzykowna decyzja wymaga skutku porażki.");
        for (const fx of [...option.success.effects, ...option.failure?.effects ?? []]) {
          if (fx.kind === "favour" && !known.has(fx.estate)) err(`estates.${petition.id}`, `Nieznany stan „${fx.estate}”.`);
          if (fx.kind === "resources") bag(`estates.${petition.id}`, fx.bag);
          if (fx.kind === "modifier") bag(`estates.${petition.id}`, fx.income);
        }
      }
    }
  }
  const deeps = race.deeps;
  if (deeps) {
    if (!shared.has(deeps.calm.ward) && !own.some((b) => b.id === deeps.calm.ward)) err("deeps.calm", "Nieznany budynek.");
    deeps.tiers.forEach((tier, i) => {
      if (tier.level !== i + 1) err("deeps.tiers", "Poziomy muszą być kolejne od 1.");
      bag(`deeps.tiers.${tier.level}`, { ...tier.cost, ...tier.output });
    });
    for (const event of deeps.events) for (const option of event.options) {
      bag(`deeps.events.${event.id}`, option.cost);
      if (option.risk && !option.failure) err(`deeps.events.${event.id}`, "Ryzykowna decyzja wymaga skutku porażki.");
      for (const fx of [...option.success.effects, ...option.failure?.effects ?? []])
        bag(`deeps.events.${event.id}`, fx.kind === "modifier" ? fx.income : "bag" in fx ? fx.bag : {});
    }
  }
  bag("clans", race.clans?.cost);
  return out;
}

/** Every boss must have at least this many different events that may follow its death. */
export const EVENTS_PER_BOSS = 20;
/** And at least this many of them belong to that boss alone. */
export const OWN_EVENTS_PER_BOSS = 6;

function validateSpoils(content: ContentDef): Issue[] {
  const data = content.spoils;
  if (!data) return [];
  const resources = new Set(content.resources.map((r) => r.id)), relics = new Map((content.items ?? []).map((i) => [i.id, i]));
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  out.push(...validateStories("spoils.stories", data.stories, [], (field, list) => {
    for (const fx of list) {
      const bag = fx.kind === "modifier" ? fx.income : "bag" in fx ? fx.bag : {};
      for (const k of Object.keys(bag)) if (!resources.has(k)) err(field, `Nieznany zasób „${k}”.`);
      if (fx.kind === "relic" && fx.id && !relics.has(fx.id)) err(field, `Nieznany relikt „${fx.id}”.`);
      if (fx.kind === "hurt" && !(fx.share > 0 && fx.share < 1)) err(field, "Straty muszą być ułamkiem armii.");
    }
  }));
  for (const id of dupes(foesOf(content).map((m) => m.id))) err(`spoils.${id}`, `Zdublowany identyfikator „${id}”.`);
  const packs = new Set(data.packs.map((p) => p.id));
  for (const p of data.packPlaces) {
    if (!packs.has(p.pack)) err(`spoils.packPlaces.${p.city}`, `Nieznany przeciwnik „${p.pack}”.`);
    if (!(p.strength > 0)) err(`spoils.packPlaces.${p.city}`, "Przeciwnik musi mieć dodatnią siłę.");
  }
  for (const m of data.elders) {
    if (!relics.has(m.relic)) err(`spoils.elders.${m.id}`, `Nieznany relikt „${m.relic}”.`);
    if (!m.area === !m.wakesAfter) err(`spoils.elders.${m.id}`, `„${m.name}” budzi się albo z krainą, albo po śmierci władców.`);
  }
  // How many stories may follow a boss of this kind on any land, without counting those written for it alone.
  const shared = (tag: string) => data.stories.filter((s) => !s.scope && (s.tags ?? []).includes(tag)).length;
  const any = data.stories.filter((s) => !s.scope && !s.tags?.length).length;
  for (const kind of new Set(content.wilds?.monsters.map((m) => m.kind)))
    if (any + shared(`kind:${kind}`) < EVENTS_PER_BOSS) err("spoils.stories", `Za mało wydarzeń dla gatunku „${kind}”.`);
  const own = new Map<string, number>();
  for (const s of data.stories) if (s.scope && !s.chained) own.set(s.scope, (own.get(s.scope) ?? 0) + 1);
  for (const m of foesOf(content)) if (!m.pack && (own.get(m.id) ?? 0) < OWN_EVENTS_PER_BOSS) err(`spoils.${m.id}`, `Za mało własnych wydarzeń bossa „${m.name}”.`);
  return out;
}

/** Between any two bosses of a raid at least this many different events may happen. */
export const EVENTS_PER_PASSAGE = 8;
/** The last boss of every raid has at least this many artifacts to give. */
export const ARTIFACTS_PER_RAID = 5;

function validateRaids(content: ContentDef): Issue[] {
  const data = content.raids;
  if (!data) return [];
  const resources = new Set(content.resources.map((r) => r.id)), buildings = new Set(content.buildings.map((b) => b.id));
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  const bag = (field: string, b: ResourceBag = {}) => { for (const k of Object.keys(b)) if (!resources.has(k)) err(field, `Nieznany zasób „${k}”.`); };
  const known = (key: string) => {
    const [kind, id] = key.split(":");
    return id === undefined ? RAID_BONUS_KEYS.includes(key) : kind === "yield" ? resources.has(id) : kind === "output" ? buildings.has(id) : kind === "research" && id in RESEARCH_FIELDS;
  };
  const gift = (field: string, g: { bonuses?: Record<string, number>; income?: ResourceBag }) => {
    bag(field, g.income);
    for (const k of Object.keys(g.bonuses ?? {})) if (!known(k)) err(field, `Nieznana premia „${k}”.`);
    if (!Object.keys(g.bonuses ?? {}).length && !Object.keys(g.income ?? {}).length) err(field, "Zdobycz musi coś dawać.");
  };
  out.push(...validateStories("raids.stories", data.stories, [], (field, list) => {
    for (const fx of list) {
      if (fx.kind === "loot") bag(field, fx.bag);
      else if (fx.kind === "modifier") bag(field, fx.income);
      else if ((fx.kind === "hurt" || fx.kind === "heal" || fx.kind === "might") && !(fx.share > 0 && fx.share < 1)) err(field, "Udział musi być ułamkiem.");
    }
  }));
  for (const id of dupes(data.raids.map((r) => r.id))) err(`raids.${id}`, `Zdublowany rajd „${id}”.`);
  for (const id of dupes(data.raids.flatMap((r) => r.bosses.map((b) => b.id)))) err(`raids.${id}`, `Zdublowany boss „${id}”.`);
  for (const id of dupes(data.raids.flatMap((r) => r.artifacts.map((a) => a.id)))) err(`raids.${id}`, `Zdublowany artefakt „${id}”.`);
  const dungeons = new Set(content.wilds?.dungeons.map((d) => d.id));
  if (content.wilds) for (const id of data.replaces) if (!dungeons.has(id)) err("raids.replaces", `Nieznany dungeon „${id}”.`);
  const events = (scope: Id) => data.stories.filter((s) => s.scope === scope && !s.chained).length;
  for (const r of data.raids) {
    const field = `raids.${r.id}`;
    if (!r.bosses.length || !(r.power > 0) || !(r.room > 0)) err(field, `Rajd „${r.name}” musi mieć bossów, siłę i miejsce na armię.`);
    if (r.artifacts.length < ARTIFACTS_PER_RAID) err(field, `Ostatni boss rajdu „${r.name}” ma za mało artefaktów.`);
    for (const a of r.artifacts) {
      gift(`${field}.${a.id}`, a.passive);
      gift(`${field}.${a.id}`, a.active);
      bag(`${field}.${a.id}`, a.cost);
      if (!(a.active.months > 0 && a.cooldown > a.active.months)) err(`${field}.${a.id}`, "Artefakt musi spać dłużej, niż działa.");
    }
    r.bosses.forEach((b, i) => {
      // The id travels inside company ids, split at colons.
      if (b.id.includes(":")) err(`${field}.${b.id}`, "Identyfikator bossa nie może mieć dwukropka.");
      if (!b.trophy === i < r.bosses.length - 1) err(`${field}.${b.id}`, "Trofeum ma każdy boss poza ostatnim.");
      if (b.trophy) gift(`${field}.${b.id}`, b.trophy);
      if ((i > 0 || r.bosses.length === 1) && events(`${r.id}:${i}`) < EVENTS_PER_PASSAGE) err(`${field}.${b.id}`, `Za mało wydarzeń przed bossem „${b.name}”.`);
    });
  }
  return out;
}

function validateDelves(content: ContentDef): Issue[] {
  const data = content.delves;
  if (!data) return [];
  const resources = new Set(content.resources.map((r) => r.id));
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  out.push(...validateStories("delves.stories", data.stories, SKILLS, (field, list) => {
    for (const fx of list) {
      const bag = fx.kind === "modifier" ? fx.income : "bag" in fx ? fx.bag : {};
      for (const k of Object.keys(bag)) if (!resources.has(k)) err(field, `Nieznany zasób „${k}”.`);
    }
  }));
  const dungeons = new Set(content.wilds?.dungeons.map((d) => d.id));
  for (const id of dupes([...data.items.map((i) => i.id), ...data.specs.map((s) => s.id)])) err(`delves.${id}`, `Zdublowany identyfikator „${id}”.`);
  for (const i of data.items) {
    const field = `delves.items.${i.id}`;
    if (!SLOTS.includes(i.slot) || !RARITIES.includes(i.rarity) || !HERO_ROLES.includes(i.role)) err(field, `Przedmiot „${i.id}” ma nieznane miejsce, jakość lub rolę.`);
    if (!Object.values(i.stats).some((v) => v > 0) || Object.keys(i.stats).some((k) => !(STATS as readonly string[]).includes(k))) err(field, `Przedmiot „${i.id}” ma błędne statystyki.`);
    if (i.dungeon && content.wilds && !dungeons.has(i.dungeon)) err(field, `Nieznany dungeon „${i.dungeon}”.`);
  }
  const classes = new Set(data.classes.map((c) => c.id));
  for (const c of data.classes) {
    if (![...c.strong, ...c.weak].every((s) => SKILLS.includes(s)) || !PERKS.includes(c.perk.kind)) err(`delves.classes.${c.id}`, `Klasa „${c.name}” ma nieznaną umiejętność lub perk.`);
    if (!data.specs.some((s) => s.class === c.id)) err(`delves.classes.${c.id}`, `Klasa „${c.name}” nie ma specjalizacji.`);
  }
  for (const s of data.specs) if (!classes.has(s.class)) err(`delves.specs.${s.id}`, `Nieznana klasa „${s.class}”.`);
  const races = new Set(data.races.map((r) => r.id));
  for (const r of data.races) if (![...r.classes].every((c) => classes.has(c)) || !r.allies.every((a) => races.has(a))) err(`delves.races.${r.id}`, `Rasa „${r.name}” ma nieznaną klasę lub sojusznika.`);
  // Every realm must be able to fill a party from its own people.
  for (const id of new Set(["human", ...Object.values(data.folk)])) for (const role of HERO_ROLES)
    if (!data.specs.some((s) => s.role === role && data.races.find((r) => r.id === id)?.classes.includes(s.class))) err("delves.races", `Lud „${id}” nie ma nikogo do roli „${role}”.`);
  if (data.names.default.length < PARTY_SIZE) err("delves.names", "Za mało imion.");
  return out;
}

/** The tree is checked as each race sees it: a race hides, renames and adds cards. */
function validateResearch(content: ContentDef, race?: RaceDef): Issue[] {
  if (!content.research) return [];
  const data = { ...content.research, technologies: raceTechnologies(content, race) };
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  const byId = new Map(data.technologies.map((technology) => [technology.id, technology]));
  const buildings = new Set(content.buildings.map((building) => building.id));
  const resources = new Set(content.resources.map((resource) => resource.id));
  const targets = new Set<string>([...PLAIN_BONUSES,
    ...RESEARCH_AREAS.map((field) => `research:${field}`), ...[...resources].map((id) => `yield:${id}`),
    ...content.buildings.filter((building) => building.resource || building.recipe || building.district?.output || data.buildings[building.id])
      .map((building) => `output:${building.id}`)]);
  const checkBag = (field: string, points: ResearchPoints) => {
    for (const [area, value] of Object.entries(points)) {
      if (!RESEARCH_AREAS.some((id) => id === area) || typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        err(field, `Nieprawidłowe punkty badań: „${area}”.`);
    }
  };
  if (!Number.isInteger(data.choices) || data.choices < 1 || !Number.isInteger(data.previousTier) || data.previousTier < 1)
    err("research", "Nieprawidłowa liczba kart lub próg poziomu badań.");
  for (const field of RESEARCH_AREAS) {
    if (!resources.has(RESEARCH_FIELDS[field].resource)) err("research", `Brakuje zasobu dla dziedziny „${field}”.`);
  }
  checkBag("research.baseIncome", data.baseIncome);
  for (const [id, points] of Object.entries(data.buildings)) {
    if (!buildings.has(id)) err("research.buildings", `Nieznany budynek „${id}”.`);
    checkBag(`research.buildings.${id}`, points);
  }
  for (const site of data.sites) {
    const field = `research.sites.${site.city}`;
    if (!site.city || (site.building && !buildings.has(site.building))) err(field, "Źródło wymaga miejsca i istniejącego budynku, jeśli go określono.");
    if (site.unlock && !byId.get(site.unlock)?.discoveryOnly && !race) err(field, "Odkrycie musi wskazywać technologię odkrywczą.");
    if (site.income) checkBag(field, site.income);
    if (site.discovery) checkBag(field, site.discovery);
  }
  for (const id of dupes(data.technologies.map((tech) => tech.id))) err("research.technologies", `Powtórzony identyfikator „${id}”.`);
  for (const tech of data.technologies) {
    const field = `research.technologies.${tech.id}`;
    if (!RESEARCH_AREAS.includes(tech.field) || !Number.isInteger(tech.tier) || tech.tier < 1 || tech.tier > RESEARCH_TIERS
      || !Number.isFinite(tech.cost) || tech.cost <= 0 || !Number.isFinite(tech.weight) || tech.weight <= 0 || !tech.effects.length)
      err(field, "Nieprawidłowa dziedzina, poziom, koszt, waga lub brak efektów.");
    for (const id of [...(tech.requires ?? []), ...(tech.requiresAny ?? [])]) {
      if (!byId.has(id) || id === tech.id) err(field, `Nieprawidłowe wymaganie „${id}”.`);
    }
    if (tech.discoveryOnly && !data.sites.some((site) => site.unlock === tech.id)) err(field, "Brak źródła odkrycia tej technologii.");
    for (const effect of tech.effects) {
      if (effect.kind === "bonus") {
        const capacity = FLAT_BONUSES.has(effect.target);
        if (!targets.has(effect.target) || !Number.isFinite(effect.amount) || (effect.target === "deepUnrest" ? effect.amount >= 0 : effect.amount <= 0) || (capacity && !Number.isInteger(effect.amount)))
          err(field, "Nieprawidłowy cel lub wartość premii.");
      }
      if (effect.kind === "gear") {
        const definition = gearById.get(effect.id);
        if (!definition || !gearLevels.includes(effect.level) || gearRequirements(definition, effect.level).at(-1) !== tech.id)
          err(field, "Equipment unlock must match the item's technology and level.");
      }
      if (effect.kind === "building" && !buildings.has(effect.id)) err(field, `Nieznany budynek „${effect.id}”.`);
      if (effect.kind === "unit" && (!effect.id || !effect.name.trim() || (content.companies && !content.companies.some((company) => company.id === effect.id))))
        err(field, "Nieznany oddział lub brak jego nazwy.");
    }
  }
  const reachable = new Set<Id>();
  const tiers = new Map<string, number>();
  let added = true;
  while (added) {
    added = false;
    for (const tech of data.technologies) {
      if (reachable.has(tech.id) || tech.discoveryOnly) continue;
      if (tech.tier > 1 && (tiers.get(`${tech.field}:${tech.tier - 1}`) ?? 0) < data.previousTier) continue;
      if (tech.requires?.some((id) => !reachable.has(id)) || (tech.requiresAny?.length && !tech.requiresAny.some((id) => reachable.has(id)))) continue;
      reachable.add(tech.id);
      const tier = `${tech.field}:${tech.tier}`;
      tiers.set(tier, (tiers.get(tier) ?? 0) + 1);
      added = true;
    }
  }
  for (const tech of data.technologies) {
    if (!tech.discoveryOnly && !reachable.has(tech.id))
      err(`research.technologies.${tech.id}`, "Nieosiągalna karta bez odkryć specjalnych. Sprawdź cykle, wymagania i próg poziomu.");
  }
  return out;
}

/** Relics: unique ids, texts and known resources. */
export function validateItems(content: ContentDef): Issue[] {
  const out: Issue[] = [];
  const known = new Set(content.resources.map((r) => r.id)), seen = new Set<Id>();
  for (const item of content.items ?? []) {
    const err = (message: string) => out.push({ severity: "error", file: "content", field: `items.${item.id}`, message });
    if (seen.has(item.id)) err(`Zdublowany relikt „${item.id}”.`);
    seen.add(item.id);
    if (!item.name || !item.text) err(`Relikt „${item.id}” musi mieć nazwę i opis.`);
    for (const r of Object.keys(item.income ?? {})) if (!known.has(r)) err(`Relikt „${item.id}”: nieznany surowiec „${r}”.`);
  }
  return out;
}

/** The sea: expeditions, foes and the stories told there. */
export function validateNaval(content: ContentDef): Issue[] {
  const naval = content.naval;
  if (!naval) return [];
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  const known = new Set(content.resources.map((r) => r.id));
  const bag = (field: string, b: ResourceBag) => { for (const k of Object.keys(b)) if (!known.has(k)) err(field, `Nieznany surowiec „${k}”.`); };
  for (const s of naval.ships ?? []) {
    bag(`naval.ships.${s.id}`, s.cost);
    if (!isShipClass(s.id)) err(`naval.ships.${s.id}`, "Brak danych bojowych statku w shipClasses.ts.");
    else if (shipClass(s.id).style !== s.style) err(`naval.ships.${s.id}`, "Styl statku nie zgadza się z shipClasses.ts.");
    else if (shipClass(s.id).role === "transport" && !(s.troops && s.troops > 0)) err(`naval.ships.${s.id}`, "Statek transportowy musi zabierać wojsko (troops).");
    if (!(naval.yards ?? [])[s.yard - 1]) err(`naval.ships.${s.id}`, "Nieznany poziom stoczni.");
  }
  for (const y of naval.yards ?? []) bag("naval.yards", y.cost);
  for (const e of naval.expeditions ?? []) {
    bag(`naval.expeditions.${e.id}`, e.cost);
    bag(`naval.expeditions.${e.id}`, e.costPerShip);
    for (const p of e.ports ?? []) if (!naval.harbors[p]) err(`naval.expeditions.${e.id}`, `Nieznany port „${p}”.`);
    if (!(e.range[0] < e.range[1]) || !(e.min.transport + e.min.warship > 0)) err(`naval.expeditions.${e.id}`, "Zły zasięg albo brak wymaganych statków.");
  }
  const items = new Set(content.items?.map((i) => i.id)), foes = new Set(naval.foes?.map((f) => f.id));
  const marks = new Set<Id>(), wanted: [Id, Id][] = [];
  out.push(...validateStories("naval.stories", naval.stories ?? [], [], (field, list) => {
    for (const fx of list) {
      if (fx.kind === "loot" || fx.kind === "gain") bag(field, fx.bag);
      if (fx.kind === "modifier") bag(field, fx.income);
      if (fx.kind === "item" && content.items && !items.has(fx.id)) err(field, `Nieznany relikt „${fx.id}”.`);
      if (fx.kind === "battle" && !foes.has(fx.foe)) err(field, `Nieznany przeciwnik „${fx.foe}”.`);
      if (fx.kind === "mark") marks.add(fx.id);
    }
  }));
  for (const s of naval.stories ?? []) {
    for (const o of s.choices.flatMap((c) => [c.success, c.failure ?? []].flat())) for (const f of o.flags ?? []) marks.add(f);
    for (const t of s.when?.all ?? []) wanted.push([s.id, t]);
  }
  for (const [story, tag] of wanted) if (!marks.has(tag) && !["rival", "armed", "laden"].includes(tag)) err(`naval.stories.${story}`, `Nic nie nadaje znacznika „${tag}”.`);
  return out;
}

export function validateAll(world: WorldDef, content: ContentDef, scenario: ScenarioDef): Issue[] {
  return [...validateContent(content), ...validateItems(content), ...validateNaval(content), ...validateWorld(world, content), ...validateScenario(scenario, world, content)];
}
