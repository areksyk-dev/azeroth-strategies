import { armyPower, formatPower } from "../../core/battle/profiles";
import { leaderRank } from "../../core/sim/leaders";
import { unitPos } from "../../core/geo/unitPos";
import { WildMarkers } from "./WildMarkers";
import { CityGraph } from "../../core/geo/cityGraph";
import { cityCells, depositsOf } from "../../core/geo/cities";
import { seenCities } from "../../core/sim/vision";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { createContext, useContext, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { CompanyDef, GameData, Id, Vec2 } from "../../core/data/types";
import { RESEARCH_AREAS, RESEARCH_FIELDS } from "../../core/data/research";
import { edgeOwners, isSite, pointInRing, regionLabelPoint, regionRings, area, bbox } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { CameraRig, type CameraFocus } from "./CameraRig";
import { CITY_ASPECT, cityTexture, dashes, geometryFrom, MOUNTAIN_GLYPHS, mountainTexture, SKETCH_KINDS, sketchTexture, parchmentTexture, polygonGeometry, ribbon, textTexture, unitIconTexture, yieldsTexture } from "./meshes";

export type MapMode = "political" | "terrain" | "regions" | "logistics";

interface Props {
  data: GameData;
  state: GameState;
  mode: MapMode;
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  focus?: CameraFocus;
  selectedUnit?: number | null;
  onSelectUnit?: (id: number | null) => void;
  selectedCity?: Id | null;
  onSelectCity?: (id: Id | null) => void;
  /** Right click on a city's territory. */
  onOrder?: (city: Id, at: { x: number; y: number }) => void;
  /** Right click on a unit. */
  onContext?: (m: MapMenu) => void;
}

/** Where a context menu opens and what it is about. */
export interface MapMenu {
  x: number;
  y: number;
  city?: Id;
  unit?: number;
}

/** Things every layer needs: the road network between cities, the cities the player has heard of, the territory of each city. */
const MapCtx = createContext<{ graph: CityGraph; seen: Set<Id>; cells: Map<Id, Vec2[][]>; cityRegion: Map<Id, Id> } | null>(null);
const useMap = () => useContext(MapCtx)!;

// Layer heights. Flat layers are a few units apart (not fractions): with the camera hundreds of
// units away, smaller gaps fall inside one step of the depth buffer and the layers flicker when zooming.
// Roads lie on top of every border and every river (bridges and fords cross them).
const H = { ground: -6, mountainBase: -3, fill: 0, water: 1, edge: 2, areaEdge: 2.5, border: 3.5, road: 5, select: 6.5, label: 9 };

export function MapView(props: Props) {
  const [w, h] = props.data.world.size;
  const graph = useMemo(() => new CityGraph(props.data.world, props.data.content), [props.data.world, props.data.content]);
  const cells = useMemo(() => cityCells(props.data.world), [props.data.world]);
  const cityRegion = useMemo(() => new Map(props.data.world.settlements.map((c) => [c.id, c.region])), [props.data.world]);
  const seen = useMemo(() => seenCities(graph, props.state, props.state.player), [graph, props.state]);
  const ctx = useMemo(() => ({ graph, seen, cells, cityRegion }), [graph, seen, cells, cityRegion]);
  return (
    <MapCtx.Provider value={ctx}>
    <Canvas
      camera={{ fov: 38, near: 20, far: 8000, position: [w / 2, 900, h / 2 + 300] }}
      gl={{ antialias: true, logarithmicDepthBuffer: true }}
      onPointerMissed={() => props.onSelect(null)}
      style={{ position: "absolute", inset: 0 }}
    >
      <color attach="background" args={["#1b140d"]} />
      <CameraRig size={[w, h]} focus={props.focus} />
      <Ground size={[w, h]} />
      <Regions {...props} />
      <Features data={props.data} />
      <Sketches data={props.data} />
      <RegionEdges data={props.data} />
      <HierarchyBorders data={props.data} />
      <Roads data={props.data} mode={props.mode} />
      <FactionBorders data={props.data} state={props.state} />
      {props.selectedCity && <Selection data={props.data} id={props.selectedCity} />}
      <Settlements data={props.data} state={props.state} />
      <Outposts data={props.data} state={props.state} />
      <WildMarkers data={props.data} state={props.state} seen={seen} />
      <UnitMarkers data={props.data} state={props.state} selectedUnit={props.selectedUnit ?? null} onSelectUnit={props.onSelectUnit} onContext={props.onContext} />
      <Labels data={props.data} state={props.state} />
      <SettlementLabels data={props.data} />
      <SettlementYields data={props.data} state={props.state} />
      <AreaLabels data={props.data} />
    </Canvas>
    </MapCtx.Provider>
  );
}

function Ground({ size }: { size: [number, number] }) {
  const tex = useMemo(() => {
    const t = parchmentTexture();
    t.repeat.set(8, 8);
    return t;
  }, []);
  const pad = 2000;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[size[0] / 2, H.ground, size[1] / 2]}>
      <planeGeometry args={[size[0] + pad, size[1] + pad]} />
      <meshBasicMaterial map={tex} color="#6d5a3f" />
    </mesh>
  );
}

const tmpA = new THREE.Color(), tmpB = new THREE.Color();

const AREA_PALETTE = ["#c9a24a", "#7fa35a", "#b4664a", "#6c8fb3", "#a77bb0", "#5fa39a", "#c7865a", "#8f9c4f", "#b5577a", "#7a83c4"];

/** Colour of a region (middle level) in the "regions" map mode: its own colour, else one from the palette. */
function areaColor(data: GameData, areaId: Id | undefined): THREE.Color {
  const i = data.world.areas.findIndex((a) => a.id === areaId);
  const a = data.world.areas[i];
  return new THREE.Color(a?.color ?? (i >= 0 ? AREA_PALETTE[i % AREA_PALETTE.length] : "#9a8f78"));
}

/** Political map: land nobody owns yet is a translucent grey; it takes its owner's colour once claimed. */
const UNOWNED_GREY = "#9b9b97";
const UNOWNED_OPACITY = 0.55;

function cityOwner(state: GameState, city: Id): Id | null {
  return state.cities[city]?.owner ?? null;
}

function isUnowned(data: GameData, state: GameState, city: Id, mode: MapMode): boolean {
  const region = data.world.regions.find((r) => r.id === data.world.settlements.find((s) => s.id === city)?.region);
  const terrain = data.content.terrains.find((t) => t.id === region?.terrain);
  return mode === "political" && !cityOwner(state, city) && !terrain?.impassable;
}

function cellColor(data: GameData, state: GameState, city: Id, regionKnown: boolean, mode: MapMode, hovered: boolean): THREE.Color {
  const region = data.world.regions.find((r) => r.id === data.world.settlements.find((s) => s.id === city)?.region)!;
  const terrain = data.content.terrains.find((t) => t.id === region.terrain);
  const c = new THREE.Color(terrain?.color ?? "#888");
  const owner = cityOwner(state, city);
  if (mode === "political") {
    if (owner) {
      const fc = data.scenario.factions.find((f) => f.id === owner)?.color ?? "#fff";
      c.lerp(tmpA.set(fc), 0.62);
    } else if (!terrain?.impassable) {
      c.set(UNOWNED_GREY); // unclaimed land stays grey until someone takes it
    }
  } else if (mode === "regions") {
    if (!terrain?.impassable) c.copy(areaColor(data, region.area)).lerp(tmpB.set(terrain?.color ?? "#888"), 0.2);
  } else if (mode === "logistics") {
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s * 0.35, Math.min(0.75, hsl.l + 0.15));
  }
  if (!regionKnown && !terrain?.impassable && !(mode === "political" && !owner)) c.multiplyScalar(0.55); // fog of the unknown
  if (hovered) c.lerp(tmpA.set("#fff3d0"), 0.22);
  return c;
}

/** The land, drawn in cells: each city's part of its subregion (the whole subregion where it has one city). */
function Regions({ data, state, mode, onSelect, onSelectCity, onOrder }: Props) {
  const { cells, seen, cityRegion } = useMap();
  const geos = useMemo(
    () => [...cells].filter(([, rings]) => rings.length).map(([id, rings]) => ({ id, region: cityRegion.get(id)!, geo: polygonGeometry(rings, H.fill) })),
    [cells, cityRegion],
  );
  const knownRegions = useMemo(() => {
    const k = new Set<Id>();
    for (const c of seen) k.add(cityRegion.get(c)!);
    return k;
  }, [seen, cityRegion]);
  const [hover, setHover] = useState<Id | null>(null);
  const [w, h] = data.world.size;
  /** The city whose territory holds the point: by the cells, else the nearest city of the subregion under it. */
  const hit = (x: number, y: number): { id: Id; region: Id } | null => {
    for (const [id, rings] of cells) if (rings.some((r) => pointInRing([x, y], r))) return { id, region: cityRegion.get(id)! };
    for (const r of data.world.regions) {
      if (!regionRings(data.world, r).some((ring) => pointInRing([x, y], ring))) continue;
      let best: { id: Id; d: number } | null = null;
      for (const c of data.world.settlements) {
        if (c.region !== r.id) continue;
        const d = Math.hypot(c.pos[0] - x, c.pos[1] - y);
        if (!best || d < best.d) best = { id: c.id, d };
      }
      if (best) return { id: best.id, region: r.id };
    }
    return null;
  };
  const at = (e: ThreeEvent<MouseEvent | PointerEvent>) => hit(e.point.x, e.point.z);
  return (
    <group>
      {geos.map(({ id, region, geo }) => (
        <mesh key={id} geometry={geo}>
          <meshBasicMaterial color={cellColor(data, state, id, knownRegions.has(region), mode, hover === id)} side={THREE.DoubleSide} transparent opacity={isUnowned(data, state, id, mode) ? UNOWNED_OPACITY : 0.9} />
        </mesh>
      ))}
      {/* One invisible plane takes the clicks, so a gap in the drawn cells never swallows an order. */}
      <mesh
        position={[w / 2, H.fill + 0.2, h / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          if (e.delta > 6) return; // was a drag
          const c = at(e);
          if (!c) return;
          e.stopPropagation();
          onSelect(c.region);
          onSelectCity?.(c.id);
        }}
        onContextMenu={(e) => {
          e.nativeEvent.preventDefault();
          const c = at(e);
          if (!c) return;
          e.stopPropagation();
          onOrder?.(c.id, { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
        }}
        onPointerMove={(e) => setHover(at(e)?.id ?? null)}
        onPointerOut={() => setHover(null)}
      >
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function RegionEdges({ data }: { data: GameData }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const done = new Set<string>();
    for (const r of data.world.regions) {
      for (const ring of r.parts) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          const k = a < b ? a + b : b + a;
          if (done.has(k)) continue;
          done.add(k);
          ribbon([data.world.vertices[a], data.world.vertices[b]], 1.1, H.edge, pos);
        }
      }
    }
    return geometryFrom(pos);
  }, [data.world]);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial color="#2b1f12" transparent opacity={0.55} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Roads drawn in the style of their kind (content.roadKinds). Cross-country "wild" ways show only in the roads map mode. */
function Roads({ data, mode }: { data: GameData; mode: MapMode }) {
  const groups = useMemo(() => {
    const by = new Map<Id, number[]>();
    for (const r of data.world.roads) {
      const k = data.content.roadKinds.find((x) => x.id === r.kind);
      if (!k) continue;
      if (k.id === "wild" && mode !== "logistics") continue;
      const list = by.get(k.id) ?? [];
      const w = mode === "logistics" ? k.width * 1.3 : k.width;
      if (k.dash) for (const d of dashes(r.points, k.dash[0], k.dash[1])) ribbon(d, w, H.road, list);
      else ribbon(r.points, w, H.road - 0.4, list);
      by.set(k.id, list);
    }
    return [...by].map(([id, pos]) => ({ id, geo: geometryFrom(pos), color: data.content.roadKinds.find((x) => x.id === id)!.color }));
  }, [data.world, data.content, mode]);
  return (
    <group>
      {groups.map((g) => (
        <mesh key={g.id} geometry={g.geo}>
          <meshBasicMaterial color={g.color} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Lakes and rivers (water over the land; a river is a line with a width) and
 * mountains: a painted base with hand-drawn peaks lying on the map, like on a paper map.
 */
function Features({ data }: { data: GameData }) {
  const built = useMemo(() => {
    const feats = data.world.features ?? [];
    const water = feats.filter((f) => f.kind === "lake" || f.kind === "river");
    const areas = water.filter((f) => !f.width);
    const lines = water.filter((f) => f.width);
    const mountains = feats.filter((f) => f.kind === "mountains" && !f.width);
    // Ridges (escarpments): a thin line with short hatching on the downhill side.
    const ridge: number[] = [], ticks: number[] = [];
    for (const f of feats.filter((x) => x.kind === "ridge")) {
      ribbon(f.points, 1.3, H.water + 0.5, ridge);
      let carry = 0;
      for (let i = 1; i < f.points.length; i++) {
        const [ax, ay] = f.points[i - 1], [bx, by] = f.points[i];
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 1e-6) continue;
        const dx = (bx - ax) / len, dy = (by - ay) / len;
        let nx = -dy, ny = dx;
        if (ny < 0) (nx = -nx), (ny = -ny); // hatching points south, down the page
        for (let d = carry; d < len; d += 7) {
          const x = ax + dx * d, y = ay + dy * d;
          ribbon([[x, y], [x + nx * 5 + dx * 1.5, y + ny * 5 + dy * 1.5]], 0.9, H.water + 0.5, ticks);
        }
        carry = ((carry - len) % 7 + 7) % 7;
      }
    }
    const shore: number[] = [];
    const lineWater: number[] = [];
    // Shore lines sit under the water (drawn first, pushed back), so where a river runs into a lake
    // the water covers them and only the outer rim shows.
    for (const f of areas) for (const r of [f.points, ...(f.holes ?? [])]) ribbon([...r, r[0], r[1]], 2.6, H.water - 0.4, shore);
    for (const f of lines) {
      ribbon(f.points, f.width!, H.water, lineWater);
      ribbon(f.points, f.width! + 2.4, H.water - 0.4, shore);
    }
    // Peaks: a loose grid inside each mountain outline, jittered deterministically,
    // drawn from the back (north) to the front so nearer peaks overlap farther ones.
    const peaks: { x: number; z: number; s: number; g: number }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const f of mountains) {
      const [x0, y0, x1, y1] = bbox(f.points);
      const step = 24;
      for (let y = y0 + step / 2; y < y1; y += step * 0.8)
        for (let x = x0 + step / 2; x < x1; x += step) {
          const p: Vec2 = [x + (rnd() - 0.5) * step * 0.8, y + (rnd() - 0.5) * step * 0.5];
          if (pointInRing(p, f.points)) peaks.push({ x: p[0], z: p[1], s: 0.75 + rnd() * 0.55, g: Math.floor(rnd() * MOUNTAIN_GLYPHS) });
        }
    }
    peaks.sort((a, b) => a.z - b.z);
    const pos: number[] = [], uv: number[] = [];
    peaks.forEach((p, i) => {
      const w = 25 * p.s, h = 25 * p.s;
      const y = H.border + 0.5; // above borders: peaks may overlap the edge of a subregion
      const l = p.x - w / 2, r = p.x + w / 2, top = p.z - h * 0.88, bot = p.z + h * 0.12;
      const u0 = p.g / MOUNTAIN_GLYPHS, u1 = (p.g + 1) / MOUNTAIN_GLYPHS;
      pos.push(l, y, bot, r, y, bot, r, y, top, l, y, bot, r, y, top, l, y, top);
      uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    });
    const peakGeo = geometryFrom(pos);
    peakGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return {
      ridge: geometryFrom(ridge),
      ticks: geometryFrom(ticks),
      water: areas.length ? polygonGeometry(areas.map((f) => f.points), H.water, areas.map((f) => f.holes)) : null,
      lineWater: geometryFrom(lineWater),
      shore: geometryFrom(shore),
      mountains: mountains.length ? polygonGeometry(mountains.map((f) => f.points), H.mountainBase) : null,
      peakGeo,
      hasPeaks: peaks.length > 0,
    };
  }, [data.world]);
  const peakTex = useMemo(() => mountainTexture(), []);
  const waterMat = { color: "#4f86a8", side: THREE.DoubleSide } as const;
  return (
    <group>
      {built.mountains && (
        <mesh geometry={built.mountains}>
          <meshBasicMaterial color="#a08660" side={THREE.DoubleSide} />
        </mesh>
      )}
      {built.hasPeaks && (
        <mesh geometry={built.peakGeo} renderOrder={1}>
          <meshBasicMaterial map={peakTex} transparent opacity={0.78} alphaTest={0.05} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh geometry={built.shore}>
        <meshBasicMaterial color="#a9c8d2" side={THREE.DoubleSide} />
      </mesh>
      {built.water && (
        <mesh geometry={built.water}>
          <meshBasicMaterial {...waterMat} />
        </mesh>
      )}
      <mesh geometry={built.lineWater}>
        <meshBasicMaterial {...waterMat} />
      </mesh>
      <mesh geometry={built.ridge} renderOrder={1}>
        <meshBasicMaterial color="#33220f" transparent opacity={0.42} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={built.ticks} renderOrder={1}>
        <meshBasicMaterial color="#33220f" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Light pencil sketches of fields, vineyards and buildings lying on the land. */
function Sketches({ data }: { data: GameData }) {
  const tex = useMemo(() => sketchTexture(), []);
  const geo = useMemo(() => {
    const pos: number[] = [], uv: number[] = [];
    const n = SKETCH_KINDS.length;
    const sketches = [...(data.world.sketches ?? [])].sort((a, b) => a.pos[1] - b.pos[1]);
    sketches.forEach((s, i) => {
      const w = s.size ?? 24, h = w;
      const a = ((s.angle ?? 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const g = Math.max(0, SKETCH_KINDS.indexOf(s.kind));
      const y = H.water + 0.7 + i * 0.002;
      // Corners (local, y down) rotated about the centre; a building's base sits on its position.
      const base = s.kind === "field" || s.kind === "vineyard" ? 0.5 : 0.88;
      const c = (lx: number, ly: number): [number, number] => [s.pos[0] + lx * ca - ly * sa, s.pos[1] + lx * sa + ly * ca];
      const bl = c(-w / 2, h * (1 - base)), br = c(w / 2, h * (1 - base)), tr = c(w / 2, -h * base), tl = c(-w / 2, -h * base);
      const u0 = g / n, u1 = (g + 1) / n;
      pos.push(bl[0], y, bl[1], br[0], y, br[1], tr[0], y, tr[1], bl[0], y, bl[1], tr[0], y, tr[1], tl[0], y, tl[1]);
      uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    });
    const g = geometryFrom(pos);
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }, [data.world]);
  if (!(data.world.sketches ?? []).length) return null;
  return (
    <mesh geometry={geo} renderOrder={1}>
      <meshBasicMaterial map={tex} transparent opacity={0.9} alphaTest={0.04} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Settlement names next to their markers, shown when zoomed in. */
function SettlementLabels({ data }: { data: GameData }) {
  const items = useMemo(
    () =>
      data.world.settlements
        .filter((s) => !s.id.startsWith("s_auto_"))
        .map((s) => {
          const { tex, aspect } = textTexture(s.name, { color: "#fff6dc", stroke: "rgba(20,12,4,0.9)" });
          const h = isSite(data.world, s) ? 7 : 9;
          return { id: s.id, p: s.pos, tex, aspect, h, dy: s.kind === "capital" ? h + 34 : h + 7 };
        })
        // Names that would overlap (at a typical zoom) are moved down one line.
        .sort((a, b) => a.p[0] - b.p[0])
        .map((it, i, all) => {
          const k = 1.5;
          for (let guard = 0; guard < 4; guard++) {
            const hit = all.slice(0, i).some((o) => Math.abs(o.p[0] - it.p[0]) < ((o.h * o.aspect + it.h * it.aspect) * k) / 2 && Math.abs(o.p[1] + o.dy - (it.p[1] + it.dy)) < it.h * k);
            if (!hit) break;
            it.dy += it.h * k * 1.05;
          }
          return it;
        }),
    [data.world],
  );
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ camera }) => {
    const y = camera.position.y;
    // Same fade as the subregion names (see Labels): towns are named whenever subregions are.
    const o = THREE.MathUtils.clamp((1300 - y) / 500, 0, 1);
    // A little larger when the camera is high, so the names stay readable.
    const k = THREE.MathUtils.clamp(y / 650, 1, 1.9);
    mats.current.forEach((m) => m && (m.opacity = o));
    meshes.current.forEach((m) => m && m.scale.set(k, k, 1));
  });
  return (
    <group>
      {items.map((it, i) => (
        <mesh
          key={it.id}
          ref={(m) => void (meshes.current[i] = m)}
          position={[it.p[0], H.label + 0.6, it.p[1] + it.dy]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={12}
        >
          <planeGeometry args={[it.h * it.aspect, it.h]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** What a place yields, under its name, once the subregion is known to the player. */
function SettlementYields({ data, state }: { data: GameData; state: GameState }) {
  const me = state.factions[state.player];
  const surveyed = new Set([...(me?.surveyed ?? []), ...Object.keys(state.cities).filter((c) => state.cities[c].owner === state.player)]);
  const items = data.world.settlements
    .filter((s) => surveyed.has(s.id))
    .map((s) => {
      const built = new Set(state.cities[s.id]?.buildings ?? []);
      const rows: Parameters<typeof yieldsTexture>[0] = depositsOf(data.world, data.content, data.scenario.seed, s).map((d) => {
        const resource = data.content.research && d.resource === "research" ? RESEARCH_FIELDS.society.resource : d.resource;
        const r = data.content.resources.find((x) => x.id === resource);
        const b = data.content.buildings.find((x) => x.resource === d.resource);
        return { icon: r?.icon ?? "coin", color: r?.color ?? "#888", value: d.amount, built: !!b && built.has(b.id) };
      });
      for (const site of data.content.research?.sites ?? []) {
        if (site.city !== s.id || !site.income) continue;
        for (const field of RESEARCH_AREAS) {
          const value = site.income[field];
          if (!value) continue;
          const { icon, color } = RESEARCH_FIELDS[field];
          rows.push({ icon, color, value, built: !!state.cities[s.id]?.owner && (!site.building || built.has(site.building)) });
        }
      }
      for (const point of data.content.pointsOfInterest ?? []) {
        if (point.city !== s.id) continue;
        const building = data.content.buildings.find((b) => b.id === point.building);
        rows.push({ icon: point.reward ? "scroll" : building?.housing ? "people" : "gear", color: "#e7bb72", built: !point.building || built.has(point.building) });
      }
      if (!rows.length) return null;
      const { tex, aspect } = yieldsTexture(rows);
      const h = isSite(data.world, s) ? 11 : 13;
      return { id: s.id, p: s.pos, tex, aspect, h, dy: (s.kind === "capital" ? 34 + 9 + 7 : 9 + 7) + (isSite(data.world, s) ? 12 : 14) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ camera }) => {
    const y = camera.position.y;
    const o = THREE.MathUtils.clamp((1000 - y) / 350, 0, 1);
    const k = THREE.MathUtils.clamp(y / 650, 1, 1.9);
    mats.current.forEach((m) => m && (m.opacity = o));
    meshes.current.forEach((m) => m && m.scale.set(k, k, 1));
  });
  return (
    <group>
      {items.map((it, i) => (
        <mesh key={it.id} ref={(m) => void (meshes.current[i] = m)} position={[it.p[0], H.label + 0.7, it.p[1] + it.dy]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={12}>
          <planeGeometry args={[it.h * it.aspect, it.h]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Heavier lines where the region (middle level) changes, heaviest where the continent changes. */
function HierarchyBorders({ data }: { data: GameData }) {
  const { areaGeo, contGeo } = useMemo(() => {
    const areaOf = new Map(data.world.regions.map((r) => [r.id, r.area]));
    const contOf = new Map(data.world.areas.map((a) => [a.id, a.continent]));
    const areaPos: number[] = [], contPos: number[] = [];
    for (const [key, owners] of edgeOwners(data.world)) {
      if (owners.length !== 2) continue;
      const [ra, rb] = owners.map((o) => areaOf.get(o));
      if (ra === rb) continue;
      const [a, b] = key.split("|");
      const seg = [data.world.vertices[a], data.world.vertices[b]];
      if (contOf.get(ra ?? "") !== contOf.get(rb ?? "")) ribbon(seg, 4, H.areaEdge, contPos);
      else ribbon(seg, 2.4, H.areaEdge, areaPos);
    }
    return { areaGeo: geometryFrom(areaPos), contGeo: geometryFrom(contPos) };
  }, [data.world]);
  return (
    <group>
      <mesh geometry={areaGeo}>
        <meshBasicMaterial color="#2b1f12" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={contGeo}>
        <meshBasicMaterial color="#1a120a" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Thick faction-coloured border on each side of an edge where ownership changes. */
function FactionBorders({ data, state }: { data: GameData; state: GameState }) {
  const { cells } = useMap();
  const ownerKey = Object.keys(state.cities).map((c) => state.cities[c].owner ?? "-").join(",");
  const meshes = useMemo(() => {
    const byFaction = new Map<Id, number[]>();
    for (const [city, rings] of cells) {
      const own = state.cities[city]?.owner;
      if (!own) continue;
      const list = byFaction.get(own) ?? [];
      for (const ring of rings) ribbon([...ring, ring[0], ring[1]], 3.2, H.border, list);
      byFaction.set(own, list);
    }
    return [...byFaction].map(([f, pos]) => ({ f, geo: geometryFrom(pos), color: data.scenario.factions.find((x) => x.id === f)?.color ?? "#fff" }));
  }, [ownerKey, cells]);
  return (
    <group>
      {meshes.map((m) => (
        <mesh key={m.f} geometry={m.geo}>
          <meshBasicMaterial color={new THREE.Color(m.color).multiplyScalar(0.8)} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}


function Selection({ data, id }: { data: GameData; id: Id }) {
  const { cells } = useMap();
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const geo = useMemo(() => {
    const pos: number[] = [];
    for (const ring of cells.get(id) ?? []) ribbon([...ring, ring[0], ring[1]], 3, H.select, pos);
    return geometryFrom(pos);
  }, [id, cells, data.world]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.opacity = 0.65 + Math.sin(clock.elapsedTime * 4) * 0.3;
  });
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial ref={ref} color="#ffe9a8" transparent side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Scout parties walking the roads. They glide towards their position, which only changes once a day. */
function UnitMarkers({ data, state, selectedUnit, onSelectUnit, onContext }: { data: GameData; state: GameState; selectedUnit: number | null; onSelectUnit?: (id: number | null) => void; onContext?: (m: MapMenu) => void }) {
  const { seen: known } = useMap();
  const shown = state.units.filter((u) => u.faction === state.player || known.has(u.at) || (u.leg && (known.has(u.leg.from) || known.has(u.leg.to))));
  return (
    <group>
      {shown.map((u) => {
        // Idle parties standing in the same town are lined up side by side.
        const mates = u.leg ? [u] : shown.filter((o) => !o.leg && o.at === u.at);
        const slot = (mates.indexOf(u) - (mates.length - 1) / 2) * 34;
        return <UnitMarker key={u.id} data={data} state={state} unit={u} slot={slot} selected={u.id === selectedUnit} onSelect={onSelectUnit} onContext={onContext} />;
      })}
    </group>
  );
}

function UnitMarker({ data, state, unit, slot, selected, onSelect, onContext }: { data: GameData; state: GameState; slot: number; unit: GameState["units"][number]; selected: boolean; onSelect?: (id: number | null) => void; onContext?: (m: MapMenu) => void }) {
  const ref = useRef<THREE.Group>(null);
  const { graph } = useMap();
  const pos = unitPos(graph, data.world, unit);
  const target: [number, number] = [pos[0] + slot, pos[1] + (unit.leg ? 0 : 18)];
  const color = data.scenario.factions.find((f) => f.id === unit.faction)?.color ?? "#ccc";
  const tex = useMemo(() => unitIconTexture(unit.kind, color), [unit.kind, color]);
  // Army power under the icon, like fleet power in Stellaris.
  const leader = unit.leader != null ? state.factions[unit.faction]?.leaders.find((l) => l.id === unit.leader) : undefined;
  const power = unit.kind === "army" && unit.companies?.length
    ? armyPower(unit.companies.map((id) => data.content.companies?.find((c) => c.id === id)).filter((c): c is CompanyDef => !!c).map((company) => ({ company })), leader ? leaderRank(leader).level : 0)
    : 0;
  const label = useMemo(() => (power ? textTexture(`⚔ ${formatPower(power)}`, { size: 44, color: "#f3e6c4", stroke: "rgba(30,18,8,0.9)" }) : null), [power]);
  const first = useRef(true);
  useFrame((_s, dt) => {
    const g = ref.current;
    if (!g) return;
    if (first.current) {
      g.position.set(target[0], H.label, target[1]);
      first.current = false;
    } else {
      const k = 1 - Math.exp(-dt * 2.5);
      g.position.x += (target[0] - g.position.x) * k;
      g.position.z += (target[1] - g.position.z) * k;
    }
  });
  const size = selected ? 29 : 24;
  return (
    <group
      ref={ref}
      onClick={(e) => {
        if (e.delta > 6) return;
        e.stopPropagation();
        onSelect?.(selected ? null : unit.id);
      }}
      onContextMenu={(e) => {
        e.nativeEvent.preventDefault();
        e.stopPropagation();
        onContext?.({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, unit: unit.id });
      }}
    >
      {selected && (
        <mesh position={[0, -1, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={19}>
          <ringGeometry args={[size * 0.56, size * 0.7, 32]} />
          <meshBasicMaterial color="#ffe9a8" side={THREE.DoubleSide} depthTest={false} transparent />
        </mesh>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={20}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={tex} transparent depthTest={false} depthWrite={false} />
      </mesh>
      {label && (
        <mesh position={[0, 0, size * 0.72]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={21}>
          <planeGeometry args={[11 * label.aspect, 11]} />
          <meshBasicMaterial map={label.tex} transparent depthTest={false} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function Settlements({ data, state }: { data: GameData; state: GameState }) {
  return (
    <group>
      {data.world.settlements.filter((s) => !s.id.startsWith("s_auto_")).map((s) => {
        const kind = data.content.settlementKinds.find((k) => k.id === s.kind);
        const owner = state.cities[s.id]?.owner;
        const color = owner ? data.scenario.factions.find((f) => f.id === owner)?.color ?? "#ccc" : "#d9cba8";
        if (s.kind === "capital") return <City key={s.id} pos={s.pos} />;
        // Sites (farms, camps…) are small; the main town of a subregion is a full marker.
        const big = kind?.major;
        if (isSite(data.world, s))
          return (
            <mesh key={s.id} position={[s.pos[0], H.road + 1.5, s.pos[1]]}>
              <cylinderGeometry args={[3, 3.4, 4, 8]} />
              <meshBasicMaterial color={owner ? color : "#5a4126"} />
            </mesh>
          );
        return (
          <group key={s.id} position={[s.pos[0], 0, s.pos[1]]}>
            <mesh position={[0, 3, 0]}>
              <cylinderGeometry args={[big ? 5.5 : 4, big ? 6.5 : 4.6, 6, 6]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <mesh position={[0, 7.5, 0]}>
              <coneGeometry args={[5, 5, 6]} />
              <meshBasicMaterial color="#3a2a1a" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** The capital, drawn like the mountains: a big painted city lying on the map. */
function City({ pos }: { pos: Vec2 }) {
  const tex = useMemo(() => cityTexture(), []);
  const w = 190, h = w / CITY_ASPECT;
  return (
    <mesh position={[pos[0], H.road + 0.6, pos[1] - h * 0.08]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent alphaTest={0.05} depthWrite={false} />
    </mesh>
  );
}

function Outposts({ data, state }: { data: GameData; state: GameState }) {
  return (
    <group>
      {data.world.settlements.map((c) => {
        const cs = state.cities[c.id];
        if (!cs?.owner || !cs.level) return null;
        const color = data.scenario.factions.find((f) => f.id === cs.owner)?.color ?? "#fff";
        const hgt = 10 + cs.level * 3;
        return (
          <group key={c.id} position={[c.pos[0] - 14, 0, c.pos[1] + 6]}>
            <mesh position={[0, hgt / 2, 0]}>
              <cylinderGeometry args={[0.7, 0.7, hgt, 5]} />
              <meshBasicMaterial color="#2a1c10" />
            </mesh>
            <mesh position={[4.5, hgt - 3, 0]}>
              <boxGeometry args={[9, 6, 0.6]} />
              <meshBasicMaterial color={color} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Region names lying on the map; size follows region size, fading with zoom (CK3-like). */
function Labels({ data, state }: { data: GameData; state: GameState }) {
  const items = useMemo(
    () =>
      data.world.regions.map((r) => {
        const rings = regionRings(data.world, r);
        const biggest = rings.reduce((a, b) => (area(a) >= area(b) ? a : b), rings[0] ?? []);
        const [x0, , x1] = bbox(biggest as Vec2[]);
        const p = regionLabelPoint(data.world, r);
        const imp = data.content.terrains.find((t) => t.id === r.terrain)?.impassable;
        const { tex, aspect } = textTexture(r.name, { italic: imp, color: imp ? "#e8dcc0" : "#24180c", stroke: imp ? "rgba(30,24,16,0.7)" : undefined });
        const width = Math.min((x1 - x0) * 0.7, r.name.length * 9);
        return { id: r.id, p, tex, aspect, width };
      }),
    [data.world],
  );
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ camera }) => {
    const y = camera.position.y;
    const o = THREE.MathUtils.clamp((1300 - y) / 500, 0, 1);
    for (const m of mats.current) if (m) m.opacity = o;
  });
  void state;
  return (
    <group>
      {items.map((it, i) => (
        <mesh key={it.id} position={[it.p[0], H.label, it.p[1] - 14]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
          <planeGeometry args={[it.width, it.width / it.aspect]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Names of regions (middle level), shown when zoomed out, where subregion names fade. */
function AreaLabels({ data }: { data: GameData }) {
  const items = useMemo(() => {
    const out: { id: Id; p: Vec2; tex: THREE.Texture; aspect: number; width: number }[] = [];
    for (const a of data.world.areas) {
      const subs = data.world.regions.filter((r) => r.area === a.id && !data.content.terrains.find((t) => t.id === r.terrain)?.impassable);
      if (!subs.length) continue;
      let sx = 0, sy = 0, sw = 0;
      const pts: Vec2[] = [];
      for (const r of subs) {
        const rings = regionRings(data.world, r);
        const w = rings.reduce((s, ring) => s + Math.abs(area(ring)), 0);
        const p = regionLabelPoint(data.world, r);
        sx += p[0] * w;
        sy += p[1] * w;
        sw += w;
        pts.push(...rings.flat());
      }
      const [x0, , x1] = bbox(pts);
      const { tex, aspect } = textTexture(a.name.toUpperCase(), { color: "#2a1a0a" });
      out.push({ id: a.id, p: [sx / sw, sy / sw], tex, aspect, width: Math.min((x1 - x0) * 0.6, a.name.length * 40) });
    }
    return out;
  }, [data.world, data.content]);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ camera }) => {
    const o = THREE.MathUtils.clamp((camera.position.y - 1150) / 300, 0, 0.85);
    for (const m of mats.current) if (m) m.opacity = o;
  });
  return (
    <group>
      {items.map((it, i) => (
        <mesh key={it.id} position={[it.p[0], H.label + 0.3, it.p[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={11}>
          <planeGeometry args={[it.width, it.width / it.aspect]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
