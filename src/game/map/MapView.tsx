import { DEFAULT_ENCLAVES } from "../../core/sim/enclaves";
import type { Engine } from "../../core/sim/engine";
import { armyPower, formatPower } from "../../core/battle/profiles";
import { equippedCompany } from "../../core/sim/armory";
import { companyProfile } from "../../core/sim/companies";
import { leaderRank } from "../../core/sim/leaders";
import { legProgress, pointAlong, remainingRoute, travelLine } from "../../core/geo/unitPos";
import { queueBadgeTexture, unitBadgeTexture } from "./unitBadges";
import { Course, Fleets, seaScale } from "./Fleets";
import { WildMarkers } from "./WildMarkers";
import { Portals } from "./Portals";
import { CityGraph } from "../../core/geo/cityGraph";
import { cityCells } from "../../core/geo/cities";
import { seenCities, sightCities } from "../../core/sim/vision";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { GameData, Id, RegionDef, SettlementDef, SketchDef, Vec2, WorldDef } from "../../core/data/types";
import { distToSegment, edgeOwners, pointInRing, pointInRegion, regionRings, bbox } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { CameraRig, type CameraFocus } from "./CameraRig";
import { UnitBoxSelection, unitMarkerName } from "./UnitBoxSelection";
import { MapMarkers } from "./MapMarkers";
import { FogOfWar } from "./FogOfWar";
import { FactionBorders } from "./FactionBorders";
import { MarchRoutes } from "./MarchRoutes";
import { MarchingSquad } from "./MarchingSquad";
import { LocationView } from "../location/LocationView";
import { Woodlands } from "./Woodlands";
import { atlasLavaTexture, atlasSeaTexture, dashes, geometryFrom, SKETCH_KINDS, sketchTexture, parchmentTexture, polygonGeometry, ribbon, textTexture } from "./meshes";
import { HILL_GLYPHS, MOUNTAIN_GLYPHS, RELIEF_GLYPHS, SCREE_GLYPHS, reliefTexture } from "./relief";
import { AtlasRegionLabels } from "./AtlasRegionLabels";
import { CITADEL_ASPECT, citadelTexture } from "./citadel";
import { dryTerrainBorders, isWaterTerrain, PAPER_SCALE, terrainPaletteTexture, type TerrainBorders } from "./terrainTransitions";
import { ELWYNN_AREA } from "./ElwynnPencilMap";
import { canDrawInk, InkAtlas } from "./ink/InkAtlas";
import { PENCIL_AREAS, PencilAtlases } from "./PencilAtlases";
import { TerrainHoldings } from "./Subregions";

const NO_AREAS: ReadonlySet<Id> = new Set();

export type MapMode = "political" | "terrain" | "regions" | "logistics";

interface Props {
  /** The outpost badge or name plate of an own place was clicked. */
  onOutpost: (city: Id) => void;
  /** Fog of war over the land out of sight. */
  fog: boolean;
  data: GameData;
  state: GameState;
  engine: Engine;
  mode: MapMode;
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  focus?: CameraFocus;
  regional: Id | null;
  onRegionView: (region: Id | null) => void;
  atlasOpen: boolean;
  onElwynnMap?: () => void;
  dayFraction: (tick?: number) => number;
  selectedUnits: number[];
  onBoxSelectUnits: (ids: number[]) => void;
  onSelectUnit?: (id: number | null, add?: boolean) => void;
  selectedCity?: Id | null;
  onSelectCity?: (id: Id | null) => void;
  /** Double click on a town: open its 3D view. */
  onEnterCity?: (id: Id) => void;
  /** Right click on a city's territory. */
  onOrder?: (city: Id, at: OrderPoint) => void;
  /** A click on an own ship at sea. */
  onFleets?: () => void;
  /** Right click on a unit. */
  onContext?: (m: MapMenu) => void;
}

/** Where an order was given, and with which keys held. */
export interface OrderPoint {
  x: number;
  y: number;
  /** Shift: add to the orders already given. */
  queue?: boolean;
  /** Alt: always show the list of orders. */
  menu?: boolean;
}

/** Where a context menu opens and what it is about. */
export interface MapMenu {
  x: number;
  y: number;
  city?: Id;
  unit?: number;
  site?: { resource?: Id };
  /** On a location map: walk the picked units to the clicked point. */
  here?: () => void;
}

/** Things every layer needs: the road network between cities, the cities the player has heard of, the territory of each city. */
const MapCtx = createContext<{ graph: CityGraph; seen: Set<Id>; cells: Map<Id, Vec2[][]>; cityRegion: Map<Id, Id> } | null>(null);
const useMap = () => useContext(MapCtx)!;

// Layer heights. Flat layers are a few units apart (not fractions): with the camera hundreds of
// units away, smaller gaps fall inside one step of the depth buffer and the layers flicker when zooming.
// Roads lie on top of every border and every river (bridges and fords cross them).
const H = { ground: -6, fill: 0, water: 1, edge: 2, areaEdge: 2.5, border: 3.5, road: 5, select: 6.5, label: 9 };
const worldRouteHeight = () => H.road + 1.1;
const OWN_GREEN = "#46d878";
const SEA_COLOR = "#7d9d97";
const ENGRAVED_SEA = "#335d6a";
const SEA_TEXTURE_SCALE = 360;
/** Worlds drawn as continents in the sea, and where the camera starts. */
const OVERVIEW: Record<Id, { x: number; z: number; distance: number }> = {
  "continent-1": { x: 2450, z: 7050, distance: 1640 },
  kalimdor: { x: 3350, z: 3150, distance: 1900 },
  azeroth: { x: 2450, z: 7050, distance: 1640 },
};
const originOf = (world: WorldDef): Vec2 => world.origin ?? [0, 0];
export const isContinental = (world: WorldDef) => world.id in OVERVIEW;

export function MapView(props: Props) {
  const [w, h] = props.data.world.size;
  const box = useRef<HTMLDivElement>(null);
  const ocean = props.data.world.id in OVERVIEW;
  // The geographic map of a continent is engraved: three hand-finished atlases, and the ink painter
  // drawing the same style from the world data everywhere else.
  const engraved = ocean && props.mode === "terrain";
  const [inkFailed, setInkFailed] = useState(false);
  const failInk = useCallback(() => setInkFailed(true), []);
  const ink = engraved && !inkFailed && canDrawInk();
  const allAreas = useMemo(() => new Set(props.data.world.areas.map((a) => a.id)), [props.data.world]);
  const pencil: ReadonlySet<Id> = ink ? allAreas : engraved ? PENCIL_AREAS : NO_AREAS;
  const landBorders = useMemo(() => dryTerrainBorders(props.data.world), [props.data.world]);
  const graph = useMemo(() => new CityGraph(props.data.world, props.data.content), [props.data.world, props.data.content]);
  const cells = useMemo(() => cityCells(props.data.world), [props.data.world]);
  const cityRegion = useMemo(() => new Map(props.data.world.settlements.map((c) => [c.id, c.region])), [props.data.world]);
  const seen = useMemo(() => seenCities(graph, props.state, props.state.player), [graph, props.state]);
  // With the fog of war off (testing) everything is in sight.
  const visible = useMemo(() => props.fog ? sightCities(graph, props.state, props.state.player)
    : new Set(props.data.world.settlements.map((s) => s.id)), [props.fog, props.data.world, props.state, graph]);
  const ctx = useMemo(() => ({ graph, seen: visible, cells, cityRegion }), [graph, visible, cells, cityRegion]);
  // Own fleets light up the water around them (in coarse steps, so the fog is not repainted daily).
  const ships = useMemo(() => {
    const me = props.state.player, { naval } = props.engine;
    const afloat = [
      ...(props.state.naval?.voyages ?? []).filter((v) => v.faction === me).map((v) => naval.position(v)),
      ...(props.state.naval?.ferries ?? []).filter((x) => x.faction === me).map((x) => pointAlong(x.path, 1 - x.daysLeft / Math.max(1, x.daysTotal))),
    ];
    return afloat.map(([x, z]): Vec2 => [Math.round(x / 40) * 40, Math.round(z / 40) * 40]);
  }, [props.state, props.engine]);
  const region = props.data.world.regions.find((entry) => entry.id === props.regional);
  const origin = originOf(props.data.world);
  // On the joined map the camera starts over the player's own capital.
  const overview = useMemo(() => {
    const start = OVERVIEW[props.data.world.id];
    if (!start || !props.data.world.parts) return start;
    const capital = props.engine.capitalCity(props.data.scenario.playerFaction);
    const pos = props.data.world.settlements.find((s) => s.id === capital)?.pos;
    return pos ? { ...start, x: pos[0], z: pos[1] } : start;
  }, [props.data, props.engine]);
  const routes = useMemo(() => props.state.units.flatMap((unit) => {
    if (unit.faction !== props.state.player || !props.selectedUnits.includes(unit.id)) return [];
    const paths = remainingRoute(graph, props.data.world, unit, props.dayFraction(props.state.tick), (a, b) => !!props.engine.portals.step(unit, a, b)?.portal);
    const last = unit.route.at(-1) ?? unit.leg?.to;
    return last ? [{ unit: unit.id, paths, destination: props.data.world.settlements.find((s) => s.id === last)?.pos }] : [];
  }), [graph, props.data.world, props.state, props.engine, props.selectedUnits, props.dayFraction]);
  const selectedRegion = props.data.world.regions.find((entry) => entry.id === props.selected);
  const { onRegionView } = props;
  const zoomIn = useCallback((point: Vec2) => {
    const target = props.data.world.regions.find((entry) => pointInRegion(props.data.world, entry, point));
    if (!target) return false;
    onRegionView(target.id);
    return true;
  }, [props.data.world, onRegionView]);
  const zoomOut = useCallback(() => onRegionView(null), [onRegionView]);
  // The place shown when inside a subregion: its main town, or one reached by a road sign.
  const [picked, setPicked] = useState<Id | null>(null);
  const settlementsById = useMemo(() => new Map(props.data.world.settlements.map((s) => [s.id, s])), [props.data.world]);
  const place = region && (picked && settlementsById.get(picked)?.region === region.id ? picked
    : (props.data.world.settlements.find((s) => s.region === region.id && s.role === "center") ?? props.data.world.settlements.find((s) => s.region === region.id))?.id);
  const centreOf = useCallback((regionId: Id) => (props.data.world.settlements.find((s) => s.region === regionId && s.role === "center")
    ?? props.data.world.settlements.find((s) => s.region === regionId))?.id, [props.data.world]);
  const goToPlace = useCallback((id: Id) => {
    const s = settlementsById.get(id);
    if (!s) return;
    setPicked(id);
    if (s.region !== props.regional) onRegionView(s.region);
  }, [settlementsById, props.regional, onRegionView]);
  return (
    <MapCtx.Provider value={ctx}>
    {region && place ? (
      <LocationView key={place} data={props.data} state={props.state} engine={props.engine} region={region} place={place} graph={graph} seen={seen}
        dayFraction={props.dayFraction} selectedUnits={props.selectedUnits} onSelectUnit={props.onSelectUnit} onBoxSelectUnits={props.onBoxSelectUnits}
        onPlace={goToPlace} onSelectCity={props.onSelectCity} onOrder={props.onOrder}
        onContext={props.onContext} onZoomOut={zoomOut} />
    ) : (
    <Canvas
        frameloop={props.atlasOpen ? "never" : "always"}
        camera={{ fov: 38, near: 20, far: 8000, position: [origin[0] + w / 2, 900, origin[1] + h / 2 + 300] }}
        gl={{ antialias: true, logarithmicDepthBuffer: true }}
        onPointerMissed={(e) => { if (e.type === "click") props.onSelect(null); }}
        style={{ position: "absolute", inset: 0 }}
      >
        <UnitBoxSelection state={props.state} selected={props.selectedUnits} box={box} onSelect={props.onBoxSelectUnits} />
        <CameraRig size={[w, h]} origin={origin} focus={props.focus} active onZoomIn={zoomIn} aerial={engraved}
          initialView={engraved ? overview : undefined} />
        <>
          <color attach="background" args={[engraved ? "#264e5d" : ocean ? "#688781" : "#1b140d"]} />
          <Ground size={[w, h]} origin={origin} ocean={ocean} engraved={engraved} />
          <Regions {...props} onEnterCity={goToPlace} landBorders={landBorders} engraved={engraved} blank={ink} />
          <Features data={props.data} ocean={ocean} engraved={engraved} />
          {ink && <InkAtlas world={props.data.world} height={H.road - .2} lettered={PENCIL_AREAS} onFail={failInk} />}
          {pencil.size > 0 && <PencilAtlases world={props.data.world} height={H.road - .3} />}
          {!engraved && <Woodlands world={props.data.world} landBorders={landBorders} height={H.water + 0.8} subdued={props.mode !== "terrain"} />}
          {props.mode === "terrain" && <AtlasRegionLabels world={props.data.world} height={H.label + 0.4} waters={!ink} />}
          {!engraved && <Sketches data={props.data} />}
          <RegionEdges data={props.data} terrain={props.mode === "terrain"} />
          {props.mode !== "terrain" && <HierarchyBorders data={props.data} />}
          <Roads data={props.data} mode={props.mode} engraved={engraved} pencil={pencil} />
          <MarchRoutes routes={routes} height={worldRouteHeight} />
          {props.mode === "terrain" && <TerrainHoldings data={props.data} state={props.state} cells={cells} height={H.road + .4} />}
          {props.selectedCity && <Selection data={props.data} id={props.selectedCity} />}
          <Settlements data={props.data} state={props.state} pencil={pencil} />
          <FactionBorders data={props.data} state={props.state} cells={cells} visible={visible} height={H.road + 1.2} />
          {props.fog && <FogOfWar cells={cells} visible={visible} ships={ships} origin={origin} size={[w, h]} height={H.road + .9} />}
          <MapMarkers data={props.data} state={props.state} engine={props.engine} visible={visible} onOutpost={props.onOutpost} />
          <WildMarkers data={props.data} state={props.state} seen={visible} />
          <Portals data={props.data} state={props.state} engine={props.engine} seen={seen} selected={props.selectedCity ?? null} selectedUnits={props.selectedUnits} />
          <UnitMarkers data={props.data} state={props.state} dayFraction={props.dayFraction} selectedUnits={props.selectedUnits} onSelectUnit={props.onSelectUnit} onContext={props.onContext} />
          <SeaLabels world={props.data.world} />
          <Harbors data={props.data} state={props.state} />
          <Fleets data={props.data} state={props.state} engine={props.engine} height={H.road + 1} dayFraction={props.dayFraction} onOpen={props.onFleets} />
        </>
      </Canvas>
    )}
    <div ref={box} className="unit-selection-box" aria-hidden="true" />
    {region && place ? (
      <div className="region-view-controls">
        <label>
          <span>{region.name}</span>
          <select aria-label="Miejsce w podregionie" value={place} onChange={(event) => goToPlace(event.currentTarget.value)}>
            {props.data.world.settlements.filter((entry) => entry.region === region.id).map((entry) =>
              <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn" onClick={zoomOut}>Wróć na mapę świata</button>
        {region.area === ELWYNN_AREA && props.onElwynnMap && <button type="button" className="btn" onClick={props.onElwynnMap}>Mapa Elwynn Forest</button>}
      </div>
    ) : selectedRegion && (
      <RegionBar data={props.data} state={props.state} region={selectedRegion} canEnter={!!centreOf(selectedRegion.id)}
        onElwynnMap={selectedRegion.area === ELWYNN_AREA ? props.onElwynnMap : undefined}
        onEnter={() => { setPicked(null); onRegionView(selectedRegion.id); }} />
    )}
    </MapCtx.Provider>
  );
}

function paperUV(geo: THREE.BufferGeometry, scale: number) {
  const points = geo.getAttribute("position");
  const uv = new Float32Array(points.count * 2);
  for (let i = 0; i < points.count; i++) {
    uv[2 * i] = points.getX(i) / scale;
    uv[2 * i + 1] = -points.getZ(i) / scale;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

function Ground({ size: [w, h], origin: [ox, oz], ocean, engraved }: { size: Vec2; origin: Vec2; ocean: boolean; engraved: boolean }) {
  const aspect = useThree((state) => state.viewport.aspect);
  const tex = useMemo(() => {
    if (ocean) return atlasSeaTexture();
    const t = parchmentTexture();
    t.repeat.set(8, 8);
    return t;
  }, [ocean]);
  const geometry = useMemo(() => {
    const pad = ocean ? Math.max(w, h) * 2 * Math.max(2, aspect) : 2000;
    const plane = new THREE.PlaneGeometry(w + pad, h + pad);
    plane.rotateX(-Math.PI / 2);
    plane.translate(ox + w / 2, H.ground, oz + h / 2);
    return ocean ? paperUV(plane, SEA_TEXTURE_SCALE) : plane;
  }, [w, h, ox, oz, ocean, aspect]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial map={tex} color={engraved ? ENGRAVED_SEA : ocean ? SEA_COLOR : "#e2c99e"} />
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
const TERRAIN_HOVER = new THREE.Color(1.13, 1.10, 1.02);

function cityOwner(state: GameState, city: Id): Id | null {
  return state.cities[city]?.owner ?? null;
}

type Ground = { region: RegionDef; terrain: GameData["content"]["terrains"][number] | undefined };

/** The subregion and terrain under each city, looked up once: searching the lists for every cell froze the map. */
function cityGrounds(data: GameData): Map<Id, Ground> {
  const terrains = new Map(data.content.terrains.map((t) => [t.id, t]));
  const regions = new Map(data.world.regions.map((r) => [r.id, r]));
  return new Map(data.world.settlements.map((s) => {
    const region = regions.get(s.region)!;
    return [s.id, { region, terrain: terrains.get(region.terrain) }];
  }));
}

function isUnowned(state: GameState, city: Id, { terrain }: Ground, mode: MapMode): boolean {
  return mode === "political" && !cityOwner(state, city) && !terrain?.impassable;
}

function cellColor(data: GameData, state: GameState, city: Id, { region, terrain }: Ground, regionKnown: boolean, mode: MapMode, hovered: boolean): THREE.Color {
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
  if (!regionKnown && !terrain?.impassable && !(mode === "political" && !owner)) c.multiplyScalar(0.55);
  if (hovered) c.lerp(tmpA.set("#fff3d0"), 0.22);
  return c;
}

/** The land, drawn in cells: each city's part of its subregion (the whole subregion where it has one city). */
function Regions({ data, state, mode, onSelect, onSelectCity, onEnterCity, onOrder, landBorders, engraved, blank }: Props & { landBorders: TerrainBorders; engraved: boolean; blank: boolean }) {
  const { cells, seen, cityRegion } = useMap();
  const paper = useMemo(() => parchmentTexture("#f6eedb"), []);
  const palette = useMemo(() => terrainPaletteTexture(data.world, data.content, landBorders), [data.world, data.content, landBorders]);
  const [w, h] = data.world.size, [ox, oz] = originOf(data.world);
  useEffect(() => () => palette.dispose(), [palette]);
  const applyPalette = useCallback<THREE.MeshBasicMaterial["onBeforeCompile"]>((shader) => {
    shader.uniforms.atlasPalette = { value: palette };
    shader.uniforms.atlasOrigin = { value: new THREE.Vector2(ox / w, oz / h) };
    shader.uniforms.atlasScale = { value: new THREE.Vector2(PAPER_SCALE / w, PAPER_SCALE / h) };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D atlasPalette;\nuniform vec2 atlasScale;\nuniform vec2 atlasOrigin;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        diffuseColor.rgb *= texture2D(atlasPalette, vec2(vMapUv.x * atlasScale.x - atlasOrigin.x, 1.0 + vMapUv.y * atlasScale.y + atlasOrigin.y)).rgb;`);
  }, [palette, w, h, ox, oz]);
  const geos = useMemo(
    () => [...cells].filter(([, rings]) => rings.length).map(([id, rings]) =>
      ({ id, region: cityRegion.get(id)!, geo: paperUV(polygonGeometry(rings, H.fill), PAPER_SCALE) })),
    [cells, cityRegion],
  );
  const knownRegions = useMemo(() => {
    const k = new Set<Id>();
    for (const c of seen) k.add(cityRegion.get(c)!);
    return k;
  }, [seen, cityRegion]);
  const [hover, setHover] = useState<Id | null>(null);
  const grounds = useMemo(() => cityGrounds(data), [data]);
  const boxes = useMemo(() => new Map([...cells].filter(([, rings]) => rings.length).map(([id, rings]) => [id, bbox(rings.flat())])), [cells]);
  const land = useMemo(() => bbox([...cells.values()].flat(2)), [cells]);
  /** The city whose territory holds the point: by the cells, else the nearest city of the subregion under it. */
  const hit = (x: number, y: number): { id: Id; region: Id } | null => {
    for (const [id, [x0, y0, x1, y1]] of boxes) if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && cells.get(id)!.some((r) => pointInRing([x, y], r))) return { id, region: cityRegion.get(id)! };
    if (x < land[0] || y < land[1] || x > land[2] || y > land[3]) return null;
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
        <mesh key={id} geometry={geo} position-y={engraved && hover === id ? H.road - .45 : 0} renderOrder={engraved && hover === id ? 1.6 : 0}>
          {engraved && hover === id
            ? <meshBasicMaterial key="hover" color="#e8d596" transparent opacity={.13} depthWrite={false} side={THREE.DoubleSide} />
            : blank
            // Bare parchment until the engraving is painted over it: no second look flashes by while it loads.
            ? <meshBasicMaterial key="blank" map={paper} color={hover === id ? TERRAIN_HOVER : "#d9c594"} side={THREE.DoubleSide} />
            : mode === "terrain"
            ? <meshBasicMaterial key="terrain" map={paper} onBeforeCompile={applyPalette} color={hover === id ? TERRAIN_HOVER : "#fff"} side={THREE.DoubleSide} />
            : <meshBasicMaterial key="overlay" color={cellColor(data, state, id, grounds.get(id)!, knownRegions.has(region), mode, hover === id)} side={THREE.DoubleSide}
                transparent opacity={isUnowned(state, id, grounds.get(id)!, mode) ? UNOWNED_OPACITY : 0.95} />}
        </mesh>
      ))}
      {/* One invisible plane takes the clicks, so a gap in the drawn cells never swallows an order. */}
      <mesh
        position={[ox + w / 2, H.fill + 0.2, oz + h / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          if (e.delta > 6) return; // was a drag
          const c = at(e);
          if (!c) return;
          e.stopPropagation();
          onSelect(c.region);
          onSelectCity?.(c.id);
        }}
        onDoubleClick={(e) => {
          const c = at(e);
          if (!c) return;
          e.stopPropagation();
          onEnterCity?.(c.id);
        }}
        onContextMenu={(e) => {
          e.nativeEvent.preventDefault();
          if (e.delta > 6) return; // the map was dragged with the right button
          const c = at(e);
          if (!c) return;
          e.stopPropagation();
          const { clientX: x, clientY: y, shiftKey: queue, altKey: menu } = e.nativeEvent;
          onOrder?.(c.id, { x, y, queue, menu });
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

function RegionEdges({ data, terrain }: { data: GameData; terrain: boolean }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const waterRegions = new Set(data.world.regions.filter((region) => isWaterTerrain(region.terrain)).map((region) => region.id));
    for (const [edge, owners] of edgeOwners(data.world)) {
      if (terrain && owners.length > 1 && !owners.some((owner) => waterRegions.has(owner))) continue;
      const [a, b] = edge.split("|");
      ribbon([data.world.vertices[a], data.world.vertices[b]], 1.1, terrain ? H.water - 0.5 : H.edge, pos);
    }
    return geometryFrom(pos);
  }, [data.world, terrain]);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial color="#2b1f12" transparent opacity={terrain ? 0.26 : 0.55} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Roads drawn in the style of their kind (content.roadKinds). Cross-country "wild" ways show only in the roads map mode. */
function Roads({ data, mode, engraved, pencil }: { data: GameData; mode: MapMode; engraved: boolean; pencil: ReadonlySet<Id> }) {
  const groups = useMemo(() => {
    const by = new Map<Id, number[]>();
    const regionAreas = new Map(data.world.regions.map(({ id, area }) => [id, area]));
    const blendedRoads = new Set<string>();
    for (const r of data.world.roads) {
      const k = data.content.roadKinds.find((x) => x.id === r.kind);
      if (!k) continue;
      if (k.id === "wild" && mode !== "logistics") continue;
      if (engraved && ["highway", "road", "track", "pass"].includes(k.id)) {
        const areas = [regionAreas.get(r.a), regionAreas.get(r.b)];
        if (areas.some((area) => area && pencil.has(area))) {
          // The engraving already draws roads within a province. Draw its actual connections to adjacent provinces.
          if (areas[0] === areas[1] || areas.every((area) => area && pencil.has(area))) continue;
          const color = "#c0a475";
          const road = by.get(color) ?? [];
          ribbon(softenedRoad(r.points), k.id === "highway" ? 2.45 : k.id === "road" ? 1.8 : 1.25, H.road, road);
          by.set(color, road);
          blendedRoads.add(color);
          continue;
        }
        const [width, color] = k.id === "highway" ? [3.65, "#bda375"] : k.id === "road" ? [2.65, "#b39b74"] : [1.95, "#a89467"];
        const shoulder = by.get("#514730") ?? [];
        const road = by.get(color) ?? [];
        const centerline = softenedRoad(r.points);
        ribbon(centerline, width + 1.4, H.road - .3, shoulder);
        ribbon(centerline, width, H.road, road);
        by.set("#514730", shoulder);
        by.set(color, road);
        continue;
      }
      const atlas = mode === "terrain" && ["highway", "road", "track", "pass"].includes(k.id);
      const color = atlas ? (r.id.startsWith("burning_") ? "#bba081" : "#493623") : k.color;
      const list = by.get(color) ?? [];
      const w = mode === "logistics" ? k.width * 1.3 : atlas ? (k.id === "highway" ? 2.8 : 1.7) : k.width;
      const dash = atlas ? (k.id === "highway" ? [3.2, 3.9] : [1.7, 3.1]) : k.dash;
      if (dash) for (const d of dashes(r.points, dash[0], dash[1])) {
        const [[x, z]] = d;
        const width = atlas ? w * (0.85 + Math.sin(x * 17 + z * 3) * 0.14) : w;
        ribbon(d, width, H.road, list);
        if (atlas) for (const [cx, cz] of [d[0], d.at(-1)!]) {
          for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3, b = a + Math.PI / 3;
            const radius = width / 2;
            list.push(cx, H.road, cz, cx + Math.cos(a) * radius, H.road, cz + Math.sin(a) * radius,
              cx + Math.cos(b) * radius, H.road, cz + Math.sin(b) * radius);
          }
        }
      }
      else ribbon(r.points, w, H.road - 0.4, list);
      by.set(color, list);
    }
    return [...by].map(([color, pos]) => ({ color, geo: geometryFrom(pos), blend: blendedRoads.has(color) }));
  }, [data.world, data.content, mode, engraved, pencil]);
  return (
    <group>
      {groups.map((g) => (
        <mesh key={g.color} geometry={g.geo} renderOrder={g.blend ? 1.9 : 0}>
          <meshBasicMaterial color={g.color} side={THREE.DoubleSide} transparent={g.blend} opacity={g.blend ? .52 : 1} depthWrite={!g.blend} />
        </mesh>
      ))}
    </group>
  );
}

// Round drawn corners within a few units of each road point, without moving its junctions.
function softenedRoad(path: Vec2[]): Vec2[] {
  if (path.length < 3) return path;
  const points: Vec2[] = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const [x, z] = path[i];
    const cut = ([px, pz]: Vec2): Vec2 => {
      const step = Math.min(.25, 4 / Math.hypot(px - x, pz - z));
      return [x + step * (px - x), z + step * (pz - z)];
    };
    const a = cut(path[i - 1]), b = cut(path[i + 1]);
    points.push(a, [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * z + b[1]) / 4], b);
  }
  points.push(path[path.length - 1]);
  return points;
}

/**
 * Lakes and rivers (water over the land; a river is a line with a width) and
 * mountains: a painted base with hand-drawn peaks lying on the map, like on a paper map.
 */
function Features({ data, ocean, engraved }: { data: GameData; ocean: boolean; engraved: boolean }) {
  const built = useMemo(() => {
    const feats = data.world.features ?? [];
    // In an ocean world the open sea is the ground itself; only the bays cut into the land are drawn, above it.
    const seas = feats.filter((f) => f.kind === "sea" && !f.width && (!ocean || f.id.startsWith("bay_")));
    const water = feats.filter((f) => f.kind === "lake" || f.kind === "river");
    const lava = feats.filter((f) => f.kind === "lava");
    const mountains = engraved ? [] : feats.filter((f) => f.kind === "mountains" && !f.width);
    const passes = data.world.roads.filter((r) => r.kind === "pass");
    // Ridges (escarpments): a thin line with short hatching on the downhill side.
    const ridge: number[] = [], ticks: number[] = [];
    for (const f of engraved ? [] : feats.filter((x) => x.kind === "ridge")) {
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
    const waterLayers = [false, true].flatMap((swamp) => {
      const features = water.filter((f) => f.id.startsWith("sos_") === swamp);
      if (!features.length) return [];
      const areas = features.filter((f) => !f.width);
      const shore: number[] = [], lines: number[] = [];
      // Draw the banks below the water so converging streams share an unbroken surface.
      const bank = swamp ? 3.8 : 2.6;
      for (const f of areas) for (const ring of [f.points, ...(f.holes ?? [])])
        ribbon([...ring, ring[0], ring[1]], bank, H.water - 0.4, shore);
      for (const f of features) {
        if (!f.width) continue;
        ribbon(f.points, f.width, H.water, lines);
        ribbon(f.points, f.width + bank, H.water - 0.4, shore);
      }
      return [{
        swamp,
        areas: areas.length ? paperUV(polygonGeometry(areas.map((f) => f.points), H.water, areas.map((f) => f.holes)), 250) : null,
        lines: paperUV(geometryFrom(lines), 250),
        shore: geometryFrom(shore),
      }];
    });
    const molten = lava.length ? (() => {
      const basin = lava.filter((f) => !f.width);
      const crust: number[] = [], flows: number[] = [], embers: number[] = [];
      for (const f of basin) for (const bank of [f.points, ...(f.holes ?? [])])
        ribbon([...bank, bank[0], bank[1]], 6.6, H.water - 0.3, crust);
      for (const flow of lava) {
        if (!flow.width) continue;
        ribbon(flow.points, flow.width + 6.6, H.water - 0.3, crust);
        ribbon(flow.points, flow.width, H.water, flows);
        ribbon(flow.points, Math.max(0.9, flow.width * 0.21), H.water + 0.15, embers);
      }
      return {
        basin: paperUV(polygonGeometry(basin.map((f) => f.points), H.water, basin.map((f) => f.holes)), 115),
        flows: paperUV(geometryFrom(flows), 115), crust: geometryFrom(crust), embers: geometryFrom(embers),
      };
    })() : null;
    // Peaks: a loose grid inside each mountain outline, jittered deterministically,
    // drawn from the back (north) to the front so nearer peaks overlap farther ones.
    const peaks: { x: number; z: number; w: number; h: number; g: number; tint?: "ash" | "rust" | "ochre" | "soot" }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const f of mountains) {
      const [x0, y0, x1, y1] = bbox(f.points);
      const tint = f.id.startsWith("deadwind_") ? "ash" : f.id.startsWith("blasted_") ? "rust"
        : f.id.startsWith("redridge_") ? "ochre" : f.id.startsWith("burning_") ? "soot" : undefined;
      const step = tint ? 22 : 26;
      for (let y = y0 + step / 2; y < y1; y += step * 0.8)
        for (let x = x0 + step / 2; x < x1; x += step) {
          const p: Vec2 = [x + (rnd() - 0.5) * step, y + (rnd() - 0.5) * step * 0.8];
          if (pointInRing(p, f.points) && !passes.some((r) => r.points.some((b, i) => i > 0 && distToSegment(p, r.points[i - 1], b) < 20))) {
            peaks.push({ x: p[0], z: p[1], w: 29 + rnd() * 37, h: 24 + rnd() * 38, g: Math.floor(rnd() * MOUNTAIN_GLYPHS), tint });
          }
        }
    }
    for (const region of engraved ? [] : data.world.regions.filter((r) => r.terrain === "hills" || r.terrain === "redridge" || r.id === "r_northshire")) {
      const western = region.area === "a_region_27";
      const autumn = region.terrain === "redridge";
      const localRoads = data.world.roads.filter((r) => r.a === region.id || r.b === region.id);
      const step = western || autumn ? 55 : 42;
      for (const ring of regionRings(data.world, region)) {
        const [x0, y0, x1, y1] = bbox(ring);
        for (let y = y0 + step / 2; y < y1; y += step * 0.56) {
          for (let x = x0 + step / 2; x < x1; x += step) {
            const p: Vec2 = [x + (rnd() - 0.5) * step, y + (rnd() - 0.5) * step * 0.7];
            if (rnd() > (western || autumn ? 0.42 : 0.69) || !pointInRing(p, ring) || mountains.some((f) => pointInRing(p, f.points))) continue;
            if (water.some((f) => f.width ? f.points.some((b, i) => i > 0 && distToSegment(p, f.points[i - 1], b) < f.width! / 2 + 8)
              : pointInRing(p, f.points) && !(f.holes ?? []).some((hole) => pointInRing(p, hole)))) continue;
            if (localRoads.some((r) => r.points.some((b, i) => i > 0 && distToSegment(p, r.points[i - 1], b) < 12))) continue;
            peaks.push({ x: p[0], z: p[1], w: 39 + rnd() * 36, h: 16 + rnd() * 14, g: MOUNTAIN_GLYPHS + Math.floor(rnd() * HILL_GLYPHS) });
          }
        }
      }
    }
    for (const region of engraved ? [] : data.world.regions.filter((r) => r.terrain === "barren" || r.terrain === "blasted" || r.terrain === "volcanic")) {
      const localRoads = data.world.roads.filter((r) => r.a === region.id || r.b === region.id);
      const settlements = data.world.settlements.filter((s) => s.region === region.id);
      for (const ring of regionRings(data.world, region)) {
        const [x0, z0, x1, z1] = bbox(ring);
        for (let z = z0 + 8; z < z1; z += 16) for (let x = x0 + 8; x < x1; x += 16) {
          const p: Vec2 = [x + (rnd() - 0.5) * 16, z + (rnd() - 0.5) * 16];
          const density = 0.49 + Math.sin(p[0] / 29) * Math.cos(p[1] / 22) * 0.36;
          if (rnd() > density || !pointInRing(p, ring) || mountains.some((f) => pointInRing(p, f.points))) continue;
          if (region.terrain === "volcanic" && lava.some((f) => f.width
            ? f.points.some((b, i) => i > 0 && distToSegment(p, f.points[i - 1], b) < f.width! / 2 + 5)
            : pointInRing(p, f.points))) continue;
          if (localRoads.some((r) => r.points.some((b, i) => i > 0 && distToSegment(p, r.points[i - 1], b) < 7))) continue;
          if (settlements.some((s) => Math.hypot(s.pos[0] - p[0], s.pos[1] - p[1]) < 12)) continue;
          peaks.push({ x: p[0], z: p[1], w: 17 + rnd() * 20, h: 15 + rnd() * 15, g: MOUNTAIN_GLYPHS + HILL_GLYPHS + Math.floor(rnd() * SCREE_GLYPHS),
            tint: region.terrain === "blasted" ? "rust" : region.terrain === "volcanic" ? "soot" : undefined });
        }
      }
    }
    peaks.sort((a, b) => a.z - b.z);
    const pos: number[] = [], uv: number[] = [], colors: number[] = [];
    const tints = { ash: new THREE.Color("#b5bbc1"), rust: new THREE.Color("#e2af97"), ochre: new THREE.Color("#efd0a0"), soot: new THREE.Color("#919797") };
    peaks.forEach((p) => {
      const { w, h } = p;
      const y = H.border + 0.5; // above borders: peaks may overlap the edge of a subregion
      const l = p.x - w / 2, r = p.x + w / 2, top = p.z - h * 0.88, bot = p.z + h * 0.12;
      const u0 = (p.g + 0.004) / RELIEF_GLYPHS, u1 = (p.g + 0.996) / RELIEF_GLYPHS;
      pos.push(l, y, bot, r, y, bot, r, y, top, l, y, bot, r, y, top, l, y, top);
      uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      const tint = p.tint ? tints[p.tint] : undefined;
      for (let i = 0; i < 6; i++) colors.push(tint?.r ?? 1, tint?.g ?? 1, tint?.b ?? 1);
    });
    const peakGeo = geometryFrom(pos);
    peakGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    peakGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return {
      ridge: geometryFrom(ridge),
      ticks: geometryFrom(ticks),
      waterLayers,
      molten,
      sea: seas.length ? paperUV(polygonGeometry(seas.map((f) => f.points), ocean ? H.water : H.fill - 0.35, seas.map((f) => f.holes)), SEA_TEXTURE_SCALE) : null,
      peakGeo,
      hasPeaks: peaks.length > 0,
    };
  }, [data.world, ocean, engraved]);
  const peakTex = useMemo(reliefTexture, []);
  const waterTexture = useMemo(() => parchmentTexture("#f5f7ea", "45,107,117"), []);
  const swampTexture = useMemo(() => parchmentTexture("#edf1da", "41,79,59"), []);
  const seaTexture = built.sea ? atlasSeaTexture() : null;
  const lavaMat = built.molten ? { map: atlasLavaTexture(), color: "#fc9048", side: THREE.DoubleSide } : null;
  return (
    <group>
      {built.sea && <mesh geometry={built.sea}>
        <meshBasicMaterial map={seaTexture} color={engraved ? ENGRAVED_SEA : SEA_COLOR} side={THREE.DoubleSide} />
      </mesh>}
      {built.hasPeaks && (
        <mesh geometry={built.peakGeo} renderOrder={1}>
          <meshBasicMaterial map={peakTex} vertexColors transparent opacity={0.95} alphaTest={0.05} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      {built.waterLayers.map(({ swamp, areas, lines, shore }) => {
        const color = engraved ? (swamp ? "#465d4a" : "#387283") : (swamp ? "#779592" : "#789fa1");
        const waterMat = { map: swamp ? swampTexture : waterTexture, color, side: THREE.DoubleSide } as const;
        return <group key={swamp ? "swamp" : "freshwater"}>
          <mesh geometry={shore}>
            <meshBasicMaterial color={engraved ? (swamp ? "#626950" : "#63867c") : (swamp ? "#4c5740" : "#4d543f")} side={THREE.DoubleSide} />
          </mesh>
          {areas && <mesh geometry={areas}><meshBasicMaterial {...waterMat} /></mesh>}
          <mesh geometry={lines}><meshBasicMaterial {...waterMat} /></mesh>
        </group>;
      })}
      {built.molten && lavaMat && <group>
        <mesh geometry={built.molten.crust}><meshBasicMaterial color="#6e3728" side={THREE.DoubleSide} /></mesh>
        <mesh geometry={built.molten.basin}><meshBasicMaterial {...lavaMat} /></mesh>
        <mesh geometry={built.molten.flows}><meshBasicMaterial {...lavaMat} /></mesh>
        <mesh geometry={built.molten.embers}><meshBasicMaterial color="#ffad54" side={THREE.DoubleSide} /></mesh>
      </group>}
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
  const layers = useMemo(() => {
    const sketchesLayer = { pos: [] as number[], uv: [] as number[] };
    const volcanoLayer = { pos: [] as number[], uv: [] as number[] };
    const n = SKETCH_KINDS.length;
    const decorative = data.world.sketches ?? [];
    const glyphs: Partial<Record<Id, SketchDef["kind"]>> = {
      village: "hut", major_site: "fort", lumber: "camp", mine: "camp", quarry: "camp", temple: "temple",
      ruins: "tower", watchtower: "tower", port: "hut", camp: "camp",
    };
    const places = data.world.settlements.flatMap((s): SketchDef[] => {
      const kind = glyphs[s.kind];
      if (!kind || s.id.startsWith("s_auto_") || decorative.some((item) => Math.hypot(s.pos[0] - item.pos[0], s.pos[1] - item.pos[1]) < 22)) return [];
      return [{ id: s.id, kind, size: s.kind === "major_site" ? 43 : 27, pos: [s.pos[0], s.pos[1] - 4] }];
    });
    const sketches = [...decorative, ...places].sort((a, b) => a.pos[1] - b.pos[1]);
    sketches.forEach((s, i) => {
      const w = s.size ?? 24, h = w;
      const a = ((s.angle ?? 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const g = Math.max(0, SKETCH_KINDS.indexOf(s.kind));
      const y = (s.kind === "spire" || s.kind === "portal" || s.kind === "volcano" ? H.road + 0.3 : H.water + 0.7) + i * 0.002;
      // Corners (local, y down) rotated about the centre; a building's base sits on its position.
      const base = s.kind === "field" || s.kind === "vineyard" ? 0.5 : 0.88;
      const c = (lx: number, ly: number): [number, number] => [s.pos[0] + lx * ca - ly * sa, s.pos[1] + lx * sa + ly * ca];
      const bl = c(-w / 2, h * (1 - base)), br = c(w / 2, h * (1 - base)), tr = c(w / 2, -h * base), tl = c(-w / 2, -h * base);
      const u0 = g / n, u1 = (g + 1) / n;
      const { pos, uv } = s.kind === "volcano" ? volcanoLayer : sketchesLayer;
      pos.push(bl[0], y, bl[1], br[0], y, br[1], tr[0], y, tr[1], bl[0], y, bl[1], tr[0], y, tr[1], tl[0], y, tl[1]);
      uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    });
    return [sketchesLayer, volcanoLayer].map(({ pos, uv }) => {
      const geometry = geometryFrom(pos);
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      return geometry;
    });
  }, [data.world]);
  return (
    <group>
      <mesh geometry={layers[0]} renderOrder={1}>
        <meshBasicMaterial map={tex} transparent opacity={0.9} alphaTest={0.04} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {layers[1].getAttribute("position").count > 0 && <mesh geometry={layers[1]}>
        <meshBasicMaterial map={tex} alphaTest={0.35} side={THREE.DoubleSide} />
      </mesh>}
    </group>
  );
}

/** Names of the seas, lettered on the open water and readable from far above. */
function SeaLabels({ world }: { world: WorldDef }) {
  const items = useMemo(() => (world.seas ?? []).map((sea) => ({ ...sea, ...textTexture(sea.name, { italic: true, color: "#cfe0dc", stroke: "rgba(16,38,46,0.75)" }) })), [world]);
  return <group>
    {items.map((sea) => <mesh key={sea.name} position={[sea.pos[0], H.fill + 0.4, sea.pos[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[sea.width, sea.width / sea.aspect]} />
      <meshBasicMaterial map={sea.tex} transparent opacity={0.62} depthWrite={false} />
    </mesh>)}
  </group>;
}

/** Sea ports: a pier from the town to its mooring and an anchor sign in the owner's colour, kept readable from afar. */
function Harbors({ data, state }: { data: GameData; state: GameState }) {
  const { graph } = useMap();
  const items = useMemo(() => data.world.settlements.flatMap((s) => {
    const harbor = data.content.naval?.harbors[s.id];
    return harbor && graph.adj.has(s.id) ? [{ id: s.id, size: harbor.size, town: s.pos, dock: [s.pos[0] + harbor.dock[0], s.pos[1] + harbor.dock[1]] as Vec2 }] : [];
  }), [data, graph]);
  const piers = useMemo(() => {
    const pos: number[] = [];
    for (const { town, dock } of items) {
      ribbon([town, dock], 3.2, H.road + 0.35, pos);
      const dx = dock[0] - town[0], dz = dock[1] - town[1], len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      // Two jetties near the end, where the ships lie.
      for (const back of [2, 9]) {
        const x = dock[0] - dx / len * back, z = dock[1] - dz / len * back;
        ribbon([[x - nx * 8, z - nz * 8], [x + nx * 8, z + nz * 8]], 2, H.road + 0.35, pos);
      }
    }
    return geometryFrom(pos);
  }, [items]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ camera }) => {
    const k = THREE.MathUtils.clamp(camera.position.y / 700, 1, 9);
    meshes.current.forEach((m) => m?.scale.set(k, k, 1));
  });
  return <group>
    <mesh geometry={piers}><meshBasicMaterial color="#6b4c2c" side={THREE.DoubleSide} /></mesh>
    {items.map((it, i) => {
      const owner = state.cities[it.id]?.owner;
      const badge = unitBadgeTexture("port", data.scenario.factions.find((f) => f.id === owner)?.color ?? "#c9a24a");
      const size = it.size === 2 ? 21 : 15;
      return <mesh key={it.id} ref={(m) => void (meshes.current[i] = m)} position={[it.dock[0], H.label - 0.5, it.dock[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={badge.tex} transparent depthWrite={false} />
      </mesh>;
    })}
  </group>;
}

/** What a place yields, under its name, once the subregion is known to the player. */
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
        <meshBasicMaterial color="#403722" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={contGeo}>
        <meshBasicMaterial color="#1a120a" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Thick faction-coloured border on each side of an edge where ownership changes. */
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

/** Campaign parties follow their road polylines between simulation ticks. */
function UnitMarkers({ data, state, dayFraction, selectedUnits, onSelectUnit, onContext }: { data: GameData; state: GameState; dayFraction: (tick?: number) => number; selectedUnits: number[]; onSelectUnit?: (id: number | null, add?: boolean) => void; onContext?: (m: MapMenu) => void }) {
  const { seen: known } = useMap();
  const shown = state.units.filter((u) => u.faction === state.player || known.has(u.at) || (u.leg && (known.has(u.leg.from) || known.has(u.leg.to))));
  return (
    <group>
      {shown.map((u) => {
        // Idle parties standing in the same town are lined up side by side.
        const mates = u.leg ? [u] : shown.filter((o) => !o.leg && o.at === u.at);
        const slot = (mates.indexOf(u) - (mates.length - 1) / 2) * 34;
        return <UnitMarker key={u.id} data={data} state={state} unit={u} slot={slot} dayFraction={dayFraction} selected={selectedUnits.includes(u.id)} onSelect={onSelectUnit} onContext={onContext} />;
      })}
    </group>
  );
}

function UnitMarker({ data, state, unit, slot, dayFraction, selected, onSelect, onContext }: { data: GameData; state: GameState; dayFraction: (tick?: number) => number; slot: number; unit: GameState["units"][number]; selected: boolean; onSelect?: (id: number | null, add?: boolean) => void; onContext?: (m: MapMenu) => void }) {
  const ref = useRef<THREE.Group>(null);
  const { graph } = useMap();
  const from = unit.leg?.from, to = unit.leg?.to;
  const flies = !!data.content.naval?.styles && Object.entries(data.content.naval.styles).some(([style, def]) => def.flies
    && (def.factions.includes(unit.faction) || (data.scenario.factions.find((f) => f.id === unit.faction) as { race?: Id } | undefined)?.race === style));
  const sea = unit.leg?.sea, portal = unit.leg?.portal;
  // The course is rebuilt only when it changes, not with every day of the game.
  const line = useMemo(() => from && to ? travelLine(graph, data.world, { from, to, sea, portal }) : [], [graph, data.world, from, to, !!sea, portal]); // eslint-disable-line react-hooks/exhaustive-deps
  const parked = data.world.settlements.find((city) => city.id === unit.at)?.pos ?? [0, 0];
  const color = unit.faction === state.player ? OWN_GREEN : data.scenario.factions.find((f) => f.id === unit.faction)?.color ?? "#ccc";
  // Army power under the icon, like fleet power in Stellaris.
  const leader = unit.leader != null ? state.factions[unit.faction]?.leaders.find((l) => l.id === unit.leader) : undefined;
  const power = unit.kind === "army" && unit.companies?.length
    ? armyPower(unit.companies.flatMap((id, slot) => {
        const definition = (data.content.companies?.find((company) => company.id === id) ?? DEFAULT_ENCLAVES.companies.find((company) => company.id === id));
        return definition ? [{ company: equippedCompany(companyProfile(definition, unit.companyLevels?.[slot] ?? 1), unit.companyKits?.[slot]?.gear), men: unit.companyMen?.[slot] }] : [];
      }), leader ? leaderRank(leader).level : 0)
    : 0;
  // The badge: same glossy style as the wild monsters, strength in a pill underneath.
  const shownPower = unit.kind === "raiders" ? unit.raid?.strength ?? 0 : power;
  const pill = shownPower ? formatPower(shownPower) : undefined;
  const badge = useMemo(() => unitBadgeTexture(sea ? (flies ? "airship" : "ship") : unit.kind, color, sea ? undefined : pill), [!!sea, flies, unit.kind, color, pill]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  // Where the sign stood when its road changed: it slides over from there instead of hopping.
  const course = useRef(""), slip = useRef<Vec2>([0, 0]);
  const heading = useRef<[number, number]>([0, 0]);
  useFrame(({ camera }, dt) => {
    const g = ref.current;
    if (!g) return;
    const zoomed = THREE.MathUtils.clamp(camera.position.y / 700, 0.7, 2.4);
    g.scale.setScalar(sea ? seaScale(camera.position.y) : zoomed);
    const target: Vec2 = [parked[0] + (19 + slot) * zoomed, parked[1] - 15 * zoomed];
    if (unit.leg) {
      const p = legProgress(unit.leg, dayFraction(state.tick));
      if (unit.leg.portal) {
        // Gone in at one end, and in the second half of the passage already coming out at the other.
        const [x, z] = line[p < 0.5 ? 0 : line.length - 1] ?? parked;
        g.position.set(x, H.label, z + 18);
        first.current = false;
        return;
      }
      const [x, z] = pointAlong(line, p);
      const [ax, az] = pointAlong(line, Math.min(1, p + 0.02));
      if (ax !== x || az !== z) heading.current = [ax - x, az - z];
      const key = `${unit.leg.from}>${unit.leg.to}`;
      if (course.current !== key) {
        const jump: Vec2 = [g.position.x - x, g.position.z - z];
        slip.current = !first.current && Math.hypot(...jump) < 120 ? jump : [0, 0];
        course.current = key;
      }
      const fade = Math.exp(-dt * 5);
      slip.current = [slip.current[0] * fade, slip.current[1] * fade];
      g.position.set(x + slip.current[0], H.label, z + slip.current[1]);
      first.current = false;
    } else if (first.current) {
      course.current = "";
      g.position.set(target[0], H.label, target[1]);
      first.current = false;
    } else {
      course.current = "";
      const k = 1 - Math.exp(-dt * 2.5);
      g.position.x += (target[0] - g.position.x) * k;
      g.position.z += (target[1] - g.position.z) * k;
    }
  });
  // A working party shows it: the survey or the construction on a bar above the badge, and how many orders wait.
  const own = unit.faction === state.player;
  const projects = own && unit.kind === "builder" ? state.factions[unit.faction].projects : [];
  const build = projects.find((p) => p.builder === unit.id);
  const waiting = own ? projects.filter((p) => p.queuedFor === unit.id).length + (unit.after?.length ?? 0) : 0;
  const onSite = !!build && !unit.leg && unit.at === build.city;
  const work = unit.survey ?? build;
  const count = useMemo(() => waiting ? queueBadgeTexture(waiting) : null, [waiting]);
  const bar = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const fill = bar.current;
    if (!work || !fill) return;
    // On the way to the site there is nothing done yet.
    const ticking = unit.survey || onSite ? dayFraction(state.tick) : 0;
    const done = Math.min(1, (work.daysTotal - work.daysLeft + ticking) / work.daysTotal);
    fill.scale.x = Math.max(0.02, done);
    fill.position.x = -(1 - fill.scale.x) * 16;
  });
  const size = selected ? 25 : 20;
  return (
    <>
    {sea && unit.faction === state.player && <Course path={line} color="#ffe7a3" height={H.road + 1} />}
    <group
      ref={ref}
      name={unitMarkerName(unit.id)}
      onClick={(e) => {
        if (e.delta > 6) return;
        e.stopPropagation();
        if (e.nativeEvent.shiftKey) onSelect?.(unit.id, true);
        else onSelect?.(selected ? null : unit.id);
      }}
      onContextMenu={(e) => {
        e.nativeEvent.preventDefault();
        e.stopPropagation();
        if (e.delta > 6) return; // the map was dragged with the right button
        onContext?.({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, unit: unit.id });
      }}
    >
      {selected && (
        <mesh position={[0, -1, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={19}>
          <ringGeometry args={[size * 0.56, size * 0.7, 32]} />
          <meshBasicMaterial color="#ffe9a8" side={THREE.DoubleSide} depthTest={false} transparent />
        </mesh>
      )}
      {(unit.kind === "army" || unit.kind === "raiders") && !sea && (
        <MarchingSquad companies={unit.companies?.length ?? 3} color={color} moving={() => !!unit.leg} heading={() => heading.current} />
      )}
      <mesh position={[0, 0, (size / badge.aspect - size) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={20}>
        <planeGeometry args={[size, size / badge.aspect]} />
        <meshBasicMaterial map={badge.tex} transparent depthTest={false} depthWrite={false} />
      </mesh>
      {work && <group name={unit.survey ? "survey-progress" : "build-progress"} position={[0, 1, -size * 0.78]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={21}>
          <planeGeometry args={[35, 7]} />
          <meshBasicMaterial color="#14100a" transparent depthTest={false} depthWrite={false} />
        </mesh>
        <mesh ref={bar} position-y={0.1} rotation={[-Math.PI / 2, 0, 0]} renderOrder={22}>
          <planeGeometry args={[32, 4.4]} />
          <meshBasicMaterial color={unit.survey ? "#6fd3e8" : "#ffb63d"} transparent depthTest={false} depthWrite={false} />
        </mesh>
      </group>}
      {count && <mesh name="queued-orders" position={[size * 0.55, 2, -size * 0.35]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={23}>
        <planeGeometry args={[size * 0.62, size * 0.62]} />
        <meshBasicMaterial map={count} transparent depthTest={false} depthWrite={false} />
      </mesh>}
    </group>
    </>
  );
}

function Settlements({ data, state, pencil }: { data: GameData; state: GameState; pencil: ReadonlySet<Id> }) {
  const fort = useMemo(() => {
    const geo = new THREE.PlaneGeometry(32, 32);
    const uv = geo.getAttribute("uv");
    const glyph = SKETCH_KINDS.indexOf("fort");
    for (let i = 0; i < uv.count; i++) uv.setX(i, (glyph + uv.getX(i)) / SKETCH_KINDS.length);
    return geo;
  }, []);
  const ink = useMemo(sketchTexture, []);
  const areas = useMemo(() => new Map(data.world.regions.map(({ id, area }) => [id, area])), [data.world]);
  return (
    <group>
      {data.world.settlements.filter((s) => !s.id.startsWith("s_auto_")).map((s) => {
        const owner = state.cities[s.id]?.owner;
        const color = owner ? data.scenario.factions.find((f) => f.id === owner)?.color ?? "#ccc" : "#d9cba8";
        const palisade = s.kind === "crossroads" && state.cities[s.id]?.buildings.includes("crossroads_palisade");
        const painted = pencil.has(areas.get(s.region) ?? "");
        if (painted && !palisade) return null;
        if (s.kind === "capital") return <City key={s.id} world={data.world} settlement={s} />;
        if (s.kind === "crossroads") return (
          <group key={s.id} position={[s.pos[0], H.road + 0.4, s.pos[1]]}>
            {!painted && <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[5.8, 24]} />
              <meshBasicMaterial color="#3a3023" />
            </mesh>}
            {!painted && <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.5, 4.5, 24]} />
              <meshBasicMaterial color={color} />
            </mesh>}
            {palisade && (
              <mesh geometry={fort} position={[0, 0.3, -13]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
                <meshBasicMaterial map={ink} transparent alphaTest={0.04} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
        return null;
      })}
    </group>
  );
}

function capitalPlacement(world: WorldDef, settlement: SettlementDef): { center: Vec2; width: number } {
  const region = world.regions.find((r) => r.id === settlement.region);
  if (region?.id !== "r_stormwind") return { center: settlement.pos, width: 190 };
  const [x0, z0, x1, z1] = bbox(regionRings(world, region).flat());
  return {
    center: [(x0 + x1) / 2, (z0 + z1) / 2 + (z1 - z0) * 0.025],
    width: Math.min((x1 - x0) * 0.98, (z1 - z0) * CITADEL_ASPECT * 0.94),
  };
}

function City({ world, settlement }: { world: WorldDef; settlement: SettlementDef }) {
  const tex = useMemo(citadelTexture, []);
  const { center, width } = capitalPlacement(world, settlement);
  return (
    <mesh position={[center[0], H.road + 0.6, center[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <planeGeometry args={[width, width / CITADEL_ASPECT]} />
      <meshBasicMaterial map={tex} transparent alphaTest={0.05} depthWrite={false} />
    </mesh>
  );
}

/** The short card of a selected subregion, glued to the bottom edge: what it is, who holds it, and the way in. */
function RegionBar({ data, state, region, canEnter, onEnter, onElwynnMap }: { data: GameData; state: GameState; region: RegionDef; canEnter: boolean; onEnter: () => void; onElwynnMap?: () => void }) {
  const parentArea = data.world.areas?.find((a) => a.id === region.area), area = parentArea?.name;
  const places = data.world.settlements.filter((s) => s.region === region.id && !s.id.startsWith("s_auto_") && s.kind !== "crossroads");
  const owners = [...new Set(places.map((s) => state.cities[s.id]?.owner).filter(Boolean))] as Id[];
  const factions = owners.map((id) => data.scenario.factions.find((f) => f.id === id)).filter(Boolean);
  const terrain = data.content.terrains.find((t) => t.id === region.terrain)?.name ?? region.terrain;
  return (
    <div className="region-bar">
      <div className="region-bar-text">
        <strong>{region.name}</strong>
        <small title={[parentArea?.climate, region.note, places.map((s) => s.name).join(", ")].filter(Boolean).join("\n")}>{[area, terrain].filter(Boolean).join(" · ")}</small>
        <small>{factions.length ? factions.map((f) => <span key={f!.id}><span className="chip" style={{ background: f!.color }} /> {f!.name} </span>) : "Ziemia niczyja"}</small>
      </div>
      <div className="region-bar-actions">
        {onElwynnMap && <button type="button" className="rbtn" onClick={onElwynnMap}>Mapa Elwynn Forest</button>}
        <button type="button" className="rbtn" disabled={!canEnter} onClick={onEnter} title={canEnter ? undefined : "Brak osady w tym podregionie"}>
          {canEnter ? "Wejdź do podregionu" : "Brak osady"}
        </button>
      </div>
    </div>
  );
}
