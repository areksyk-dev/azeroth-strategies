import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildField } from "../../core/battle/field";
import type { GameData, Id, RegionDef, Vec2 } from "../../core/data/types";
import type { CityGraph } from "../../core/geo/cityGraph";
import { pointInRing } from "../../core/geo/geometry";
import { polylineLength } from "../../core/geo/roads";
import { buildRegionSite, clipRegionPath } from "../../core/geo/regionSite";
import { legProgress, pointAlong, travelLine } from "../../core/geo/unitPos";
import type { GameState, Unit, UnitKind } from "../../core/sim/state";
import { Terrain, Trees, Water, surfaceY } from "../battle/BattleScene";
import { unitMarkerName } from "./UnitBoxSelection";
import { MarchRoutes, type MarchRoute } from "./MarchRoutes";
import { CameraRig, type CameraFocus } from "./CameraRig";
import type { MapMenu } from "./MapView";
import { geometryFrom, ribbon, textTexture } from "./meshes";

type RegionLandscape = NonNullable<ReturnType<typeof buildRegionSite>>;

interface Props {
  data: GameData;
  state: GameState;
  region: RegionDef;
  graph: CityGraph;
  seen: Set<Id>;
  routes: MarchRoute[];
  dayFraction: () => number;
  focus?: CameraFocus;
  selectedUnits: number[];
  onSelectCity?: (id: Id) => void;
  /** Double click on a town: open its own 3D view. */
  onEnterCity?: (id: Id) => void;
  onOrder?: (city: Id, at: { x: number; y: number }) => void;
  onSelectUnit?: (id: number | null) => void;
  onContext?: (menu: MapMenu) => void;
  onZoomOut: () => void;
}

export function RegionView(props: Props) {
  const landscape = useMemo(() => buildRegionSite(props.data, props.region), [props.data, props.region]);
  return landscape && <RegionalScene {...props} landscape={landscape} />;
}

function roadHeight(site: RegionLandscape["site"], x: number, z: number) {
  return Math.max(-0.65, surfaceY(site, x, z)) + 0.18;
}

function RegionalScene({ data, state, region, landscape, graph, seen, routes, dayFraction, focus, selectedUnits, onSelectCity, onEnterCity, onSelectUnit, onOrder, onContext, onZoomOut }: Props & { landscape: RegionLandscape }) {
  const { site, local, rings, roads, cities, wet } = landscape;
  const [width, depth] = site.size;
  const localRoutes = useMemo(() => routes.flatMap((route) => {
    const paths = route.paths.flatMap((path) => clipRegionPath(path.map(local), rings));
    const end = route.destination && local(route.destination);
    return paths.length ? [{ unit: route.unit, paths, destination: end && rings.some((ring) => pointInRing(end, ring)) ? end : undefined }] : [];
  }), [routes, local, rings]);
  const routeHeight = useMemo(() => (x: number, z: number) => roadHeight(site, x, z) + 0.45, [site]);
  const entryFocus = useRef(focus?.n);
  const localFocus = focus && focus.n !== entryFocus.current ? local([focus.x, focus.y]) : undefined;
  const field = useMemo(() => buildField(site), [site]);
  const tint = data.content.terrains.find((terrain) => terrain.id === region.terrain)?.color;
  const passages = useMemo(() => roads.map((road) => {
    const points: Vec2[] = [road.path[0]];
    for (let i = 1; i < road.path.length; i++) {
      const [x, z] = road.path[i - 1], [endX, endZ] = road.path[i];
      const steps = Math.ceil(Math.hypot(endX - x, endZ - z) / 1.5);
      for (let step = 1; step <= steps; step++) points.push([x + (endX - x) * step / steps, z + (endZ - z) * step / steps]);
    }
    const vertices: number[] = [];
    ribbon(points, road.width, 0, vertices);
    for (let i = 0; i < vertices.length; i += 3) vertices[i + 1] = roadHeight(site, vertices[i], vertices[i + 2]);
    return { geometry: geometryFrom(vertices), color: road.kind === "wild" ? "#93865e" : ["sea", "portal"].includes(road.kind) ? road.color : "#a78056" };
  }), [roads, site]);
  useEffect(() => () => passages.forEach(({ geometry }) => geometry.dispose()), [passages]);
  const colors = useMemo(() => new Map(data.scenario.factions.map((faction) => [faction.id, faction.color])), [data.scenario]);
  const settlements = useMemo(() => new Map(data.world.settlements.map((city) => [city.id, city])), [data.world]);
  const slain = new Set(state.wilds?.slain ?? []);
  const monsters = (data.content.wilds?.monsters ?? []).filter((monster) => settlements.get(monster.city)?.region === region.id && seen.has(monster.city) && !slain.has(monster.id));
  const units = state.units.filter((unit) => unit.faction === state.player || seen.has(unit.at) ||
    (unit.leg && (seen.has(unit.leg.from) || seen.has(unit.leg.to))));

  return (
    <>
      <CameraRig size={site.size} regional focus={localFocus && focus && { x: localFocus[0], y: localFocus[1], n: focus.n }} onZoomOut={onZoomOut} />
      <color attach="background" args={[wet ? "#395963" : "#3e4835"]} />
      <hemisphereLight args={["#fff3d4", "#52523e", 1.6]} />
      <directionalLight position={[width * 0.3, 180, depth * 0.2]} color="#ffe7bc" intensity={2} />
      <group position={[width / 2, 0, depth / 2]}>
        <Terrain field={field} boundary={rings} tint={wet ? "#39636f" : tint} />
        {!wet && <Trees field={field} boundary={rings} />}
        {site.features.some((feature) => feature.kind === "river") && <Water site={site} />}
      </group>
      {passages.map(({ geometry, color }, index) => (
        <mesh key={index} geometry={geometry}>
          <meshStandardMaterial color={color} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <MarchRoutes routes={localRoutes} height={routeHeight} regional />
      {cities.filter((city) => !city.id.startsWith("s_auto_") || state.cities[city.id]?.owner).map((city) => {
        const [x, z] = city.pos;
        const owner = state.cities[city.id]?.owner;
        const color = colors.get(owner ?? "") ?? "#9a7651";
        return (
          <group key={city.id} name={city.id} position={[x, roadHeight(site, x, z), z]}
            onClick={(event) => {
              if (event.delta > 6) return;
              event.stopPropagation();
              onSelectCity?.(city.id);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onEnterCity?.(city.id);
            }}
            onContextMenu={(event) => {
              event.stopPropagation();
              onOrder?.(city.id, { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY });
            }}>
            <mesh position={[0, 3, 0]}>
              <boxGeometry args={[9, 6, 8]} />
              <meshStandardMaterial color="#b4a184" />
            </mesh>
            <mesh position={[0, 7.8, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[7.4, 4, 4]} />
              <meshStandardMaterial color={color} />
            </mesh>
            <Nameplate name={city.name} height={13} />
          </group>
        );
      })}
      {units.map((unit) => {
        const city = settlements.get(unit.at);
        if (!unit.leg && city?.region !== region.id) return null;
        return (
          <TravelParty key={unit.id} unit={unit} landscape={landscape} data={data} graph={graph}
            at={city?.pos} color={colors.get(unit.faction) ?? "#b98c65"} dayFraction={dayFraction}
            selected={selectedUnits.includes(unit.id)} onSelect={onSelectUnit} onContext={onContext} />
        );
      })}
      {monsters.map((monster, index) => {
        const [x, z] = local(settlements.get(monster.city)!.pos);
        const offsetX = x + (index % 2 ? -1 : 1) * 10;
        const offsetZ = z - 7;
        const [px, pz] = rings.some((ring) => pointInRing([offsetX, offsetZ], ring)) ? [offsetX, offsetZ] : [x, z];
        return (
          <group key={monster.id} name={monster.id} position={[px, roadHeight(site, px, pz), pz]}>
            <MonsterModel color={monster.hostile ? "#8f4042" : "#748651"} spider={monster.kind === "spider"} />
            <Nameplate name={monster.name} height={9} />
          </group>
        );
      })}
    </>
  );
}

function Nameplate({ name, height }: { name: string; height: number }) {
  const { tex, aspect } = useMemo(() => textTexture(name, { size: 48, color: "#fff1cd", stroke: "#261f17" }), [name]);
  return (
    <sprite position={[0, height, 0]} scale={[Math.min(42, 4.3 * aspect), 4.3, 1]}>
      <spriteMaterial map={tex} transparent depthWrite={false} />
    </sprite>
  );
}

function TravelParty({ unit, landscape, data, graph, at, dayFraction, color, selected, onSelect, onContext }: {
  unit: Unit;
  landscape: RegionLandscape;
  data: GameData;
  graph: CityGraph;
  at?: Vec2;
  dayFraction: () => number;
  color: string;
  selected: boolean;
  onSelect?: (id: number | null) => void;
  onContext?: (menu: MapMenu) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const legs = useRef(new Map<string, THREE.Group>());
  const leg = unit.leg;
  const from = leg?.from, to = leg?.to;
  const { local, rings, site } = landscape;
  const line = useMemo(() => from && to
    ? travelLine(graph, data.world, { from, to }).map(local)
    : [], [graph, data.world, local, from, to]);
  const length = useMemo(() => polylineLength(line), [line]);
  const parked = at && local(at);
  useFrame(() => {
    const party = group.current!;
    const progress = leg ? legProgress(leg, dayFraction()) : 0;
    const pos = leg ? pointAlong(line, progress) : parked;
    party.visible = !!pos && (!leg || rings.some((ring) => pointInRing(pos, ring)));
    if (!pos || !party.visible) return;
    const [x, z] = leg ? pos : [pos[0] + (unit.id % 3 - 1) * 7, pos[1] + 8];
    const inside = rings.some((ring) => pointInRing([x, z], ring));
    const px = inside ? x : pos[0], pz = inside ? z : pos[1];
    party.position.set(px, roadHeight(site, px, pz), pz);
    if (leg) {
      const a = pointAlong(line, progress - 0.002), b = pointAlong(line, progress + 0.002);
      party.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    }
    const stride = leg ? Math.sin(progress * length * Math.PI / 3) : 0;
    for (const [key, pivot] of legs.current) pivot.rotation.x = stride * (key.endsWith("left") ? 0.38 : -0.38);
  });
  const slots = unit.kind === "army" ? [-3.6, 0, 3.6] : unit.kind === "raiders" ? [-1.9, 1.9] : [0];
  return (
    <group ref={group} name={unitMarkerName(unit.id)} visible={false}
      onClick={(event) => {
        if (!group.current?.visible || event.delta > 6) return;
        event.stopPropagation();
        onSelect?.(selected ? null : unit.id);
      }}
      onContextMenu={(event) => {
        if (!group.current?.visible) return;
        event.stopPropagation();
        onContext?.({ x: event.nativeEvent.clientX, y: event.nativeEvent.clientY, unit: unit.id });
      }}>
      <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.2, 4.8, 24]} />
        <meshBasicMaterial color={selected ? "#fff0a1" : color} side={THREE.DoubleSide} />
      </mesh>
      <group scale={1.18}>
        {slots.map((slot) => (
          <group key={slot} position={[slot, 0, slot === 0 ? 1 : -1]}>
            <PartyFigure kind={unit.kind} color={color} legRef={(side, pivot) => {
              const key = `${slot}-${side}`;
              if (pivot) legs.current.set(key, pivot);
              else legs.current.delete(key);
            }} />
          </group>
        ))}
      </group>
      <Nameplate name={unit.name} height={10} />
    </group>
  );
}

function PartyFigure({ kind, color, legRef }: {
  kind: UnitKind; color: string; legRef: (side: "left" | "right", pivot: THREE.Group | null) => void;
}) {
  const scout = kind === "scout", builder = kind === "builder", raider = kind === "raiders";
  return (
    <group>
      {[-0.65, 0.65].map((x) => (
        <group key={x} position={[x, 1.8, 0]} ref={(pivot) => legRef(x < 0 ? "left" : "right", pivot)}>
          <mesh position={[0, -0.9, 0]}>
            <boxGeometry args={[0.8, 1.8, 1]} />
            <meshStandardMaterial color="#352c23" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.65, 0]}>
        <cylinderGeometry args={[1.15, 0.82, 2, 6]} />
        <meshStandardMaterial color={raider ? "#6d4438" : color} />
      </mesh>
      <mesh position={[0, 4.25, 0]}>
        {scout || raider ? <coneGeometry args={[1, 1.65, 7]} /> : <sphereGeometry args={[0.75, 8, 6]} />}
        <meshStandardMaterial color={scout ? "#3d644d" : builder ? "#c09045" : raider ? "#342d27" : "#a4a8aa"} />
      </mesh>
      {builder ? (
        <group position={[1.45, 2.7, 0.55]} rotation={[0, 0, -0.27]}>
          <mesh><cylinderGeometry args={[0.17, 0.17, 3, 5]} /><meshStandardMaterial color="#57361f" /></mesh>
          <mesh position={[0, 1.35, 0]}><boxGeometry args={[1.6, 0.6, 0.7]} /><meshStandardMaterial color="#86847e" /></mesh>
          <mesh position={[-1.45, 0, -1.6]}><boxGeometry args={[1.8, 1.9, 1.2]} /><meshStandardMaterial color="#a47c45" /></mesh>
        </group>
      ) : scout ? (
        <mesh position={[0, 2.3, -0.9]} rotation={[-0.15, 0, 0]}>
          <boxGeometry args={[2, 2.9, 0.5]} />
          <meshStandardMaterial color="#445b42" />
        </mesh>
      ) : (
        <mesh position={[-1.3, 2.4, 0.65]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1, 0.85, 0.35, 6]} />
          <meshStandardMaterial color={raider ? "#52372c" : "#b5a171"} />
        </mesh>
      )}
    </group>
  );
}

function MonsterModel({ color, spider }: { color: string; spider: boolean }) {
  return (
    <group>
      <mesh position={[0, 2.6, 0]} scale={[1, 0.85, 1.35]}>
        <icosahedronGeometry args={[2.8, 0]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
      <mesh position={[0, 3.5, 2.7]}>
        <icosahedronGeometry args={[1.65, 0]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
      {(spider ? [-2.4, -0.9, 0.6, 2.1] : [-1.6, 1.7]).flatMap((z) => [-1, 1].map((side) => (
        <mesh key={`${side}:${z}`} position={[side * 1.85, 1.35, z]} rotation={[0, 0, side * (spider ? 0.85 : 0.3)]}>
          <cylinderGeometry args={[0.5, 0.35, 2.9, 5]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
      )))}
    </group>
  );
}
