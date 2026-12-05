import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { edgeOwners, pointInRing, regionLabelPoint, regionRings, area, bbox } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { CameraRig, type CameraFocus } from "./CameraRig";
import { dashes, geometryFrom, parchmentTexture, polygonGeometry, ribbon, textTexture } from "./meshes";

export type MapMode = "political" | "terrain" | "regions" | "logistics";

interface Props {
  data: GameData;
  state: GameState;
  mode: MapMode;
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  focus?: CameraFocus;
}

const H = { ground: -0.5, mountainBase: -0.2, fill: 0, water: 0.08, edge: 0.15, areaEdge: 0.2, road: 0.3, border: 0.45, select: 0.6, label: 0.9 };

export function MapView(props: Props) {
  const [w, h] = props.data.world.size;
  return (
    <Canvas
      camera={{ fov: 38, near: 1, far: 8000, position: [w / 2, 900, h / 2 + 300] }}
      gl={{ antialias: true }}
      onPointerMissed={() => props.onSelect(null)}
      style={{ position: "absolute", inset: 0 }}
    >
      <color attach="background" args={["#1b140d"]} />
      <ambientLight intensity={1.6} />
      <directionalLight position={[-400, 600, -200]} intensity={1.8} />
      <CameraRig size={[w, h]} focus={props.focus} />
      <Ground size={[w, h]} />
      <Regions {...props} />
      <Features data={props.data} />
      <RegionEdges data={props.data} />
      <HierarchyBorders data={props.data} />
      <Roads data={props.data} mode={props.mode} />
      <FactionBorders data={props.data} state={props.state} />
      {props.selected && <Selection data={props.data} id={props.selected} />}
      <Settlements data={props.data} state={props.state} />
      <Outposts data={props.data} state={props.state} />
      <Labels data={props.data} state={props.state} />
      <SettlementLabels data={props.data} />
      <AreaLabels data={props.data} />
    </Canvas>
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

function regionColor(data: GameData, state: GameState, id: Id, mode: MapMode, hovered: boolean): THREE.Color {
  const region = data.world.regions.find((r) => r.id === id)!;
  const terrain = data.content.terrains.find((t) => t.id === region.terrain);
  const c = new THREE.Color(terrain?.color ?? "#888");
  const rs = state.regions[id];
  const player = state.factions[state.player];
  const known = player?.surveyed.includes(id) || rs?.owner === state.player;
  if (mode === "political") {
    if (rs?.owner) {
      const fc = data.scenario.factions.find((f) => f.id === rs.owner)?.color ?? "#fff";
      c.lerp(tmpA.set(fc), 0.62);
    } else if (!terrain?.impassable) {
      c.lerp(tmpB.set("#d8c8a0"), 0.25);
    }
  } else if (mode === "regions") {
    if (!terrain?.impassable) c.copy(areaColor(data, region.area)).lerp(tmpB.set(terrain?.color ?? "#888"), 0.2);
  } else if (mode === "logistics") {
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s * 0.35, Math.min(0.75, hsl.l + 0.15));
  }
  if (!known && !terrain?.impassable) c.multiplyScalar(0.55); // fog of the unknown
  if (hovered) c.lerp(tmpA.set("#fff3d0"), 0.22);
  return c;
}

function Regions({ data, state, mode, onSelect }: Props) {
  const geos = useMemo(
    () => data.world.regions.map((r) => ({ id: r.id, geo: polygonGeometry(regionRings(data.world, r), H.fill) })),
    [data.world],
  );
  const [hover, setHover] = useState<Id | null>(null);
  const click = (id: Id) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // was a drag
    e.stopPropagation();
    onSelect(id);
  };
  return (
    <group>
      {geos.map(({ id, geo }) => (
        <mesh
          key={id}
          geometry={geo}
          onClick={click(id)}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(id);
          }}
          onPointerOut={() => setHover((h) => (h === id ? null : h))}
        >
          <meshBasicMaterial color={regionColor(data, state, id, mode, hover === id)} side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      ))}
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
      else ribbon(r.points, w, H.road - 0.05, list);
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

/** Lakes and rivers (water over the land) and mountains (relief with little peaks). */
function Features({ data }: { data: GameData }) {
  const built = useMemo(() => {
    const feats = data.world.features ?? [];
    const water = feats.filter((f) => f.kind !== "mountains");
    const mountains = feats.filter((f) => f.kind === "mountains");
    const shore: number[] = [];
    for (const f of water) ribbon([...f.points, f.points[0], f.points[1]], 1.4, H.water + 0.02, shore);
    // Peaks: a loose grid inside each mountain outline, jittered deterministically.
    const peaks: { x: number; z: number; s: number }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const f of mountains) {
      const [x0, y0, x1, y1] = bbox(f.points);
      const step = 16;
      for (let y = y0 + step / 2; y < y1; y += step)
        for (let x = x0 + step / 2; x < x1; x += step) {
          const p: Vec2 = [x + (rnd() - 0.5) * step * 0.7, y + (rnd() - 0.5) * step * 0.7];
          if (pointInRing(p, f.points)) peaks.push({ x: p[0], z: p[1], s: 0.7 + rnd() * 0.6 });
        }
    }
    return {
      water: water.length ? polygonGeometry(water.map((f) => f.points), H.water) : null,
      shore: geometryFrom(shore),
      mountains: mountains.length ? polygonGeometry(mountains.map((f) => f.points), H.mountainBase) : null,
      peaks,
    };
  }, [data.world]);
  const peakRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = peakRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    built.peaks.forEach((p, i) => {
      o.position.set(p.x, 4 * p.s, p.z);
      o.scale.set(p.s, p.s, p.s);
      o.rotation.y = (i * 1.7) % Math.PI;
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [built]);
  return (
    <group>
      {built.mountains && (
        <mesh geometry={built.mountains}>
          <meshBasicMaterial color="#6e5b44" side={THREE.DoubleSide} />
        </mesh>
      )}
      {built.peaks.length > 0 && (
        <instancedMesh ref={peakRef} args={[undefined, undefined, built.peaks.length]}>
          <coneGeometry args={[7, 8, 4]} />
          <meshLambertMaterial color="#9a8a72" flatShading />
        </instancedMesh>
      )}
      {built.water && (
        <mesh geometry={built.water}>
          <meshBasicMaterial color="#4f86a8" side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
        </mesh>
      )}
      <mesh geometry={built.shore}>
        <meshBasicMaterial color="#cfe3ea" transparent opacity={0.55} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-5} polygonOffsetUnits={-5} />
      </mesh>
    </group>
  );
}

/** Settlement names next to their markers, shown when zoomed in. */
function SettlementLabels({ data }: { data: GameData }) {
  const items = useMemo(
    () =>
      data.world.settlements.map((s) => {
        const { tex, aspect } = textTexture(s.name, { color: "#fff6dc", stroke: "rgba(20,12,4,0.9)" });
        const h = s.kind === "capital" ? 11 : 8;
        return { id: s.id, p: s.pos, tex, aspect, h };
      }),
    [data.world],
  );
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ camera }) => {
    const o = THREE.MathUtils.clamp((900 - camera.position.y) / 300, 0, 1);
    for (const m of mats.current) if (m) m.opacity = o;
  });
  return (
    <group>
      {items.map((it, i) => (
        <mesh key={it.id} position={[it.p[0], H.label + 0.1, it.p[1] + it.h + 6]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={12}>
          <planeGeometry args={[it.h * it.aspect, it.h]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent depthWrite={false} />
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
  const ownerKey = data.world.regions.map((r) => state.regions[r.id]?.owner ?? "-").join(",");
  const edges = useMemo(() => edgeOwners(data.world), [data.world]);
  const meshes = useMemo(() => {
    const byFaction = new Map<Id, number[]>();
    const ringOf = new Map<Id, Id[][]>(data.world.regions.map((r) => [r.id, r.parts]));
    for (const [key, owners] of edges) {
      const [a, b] = key.split("|");
      const sides = owners.length === 1 ? [owners[0], null] : owners;
      for (const rid of sides) {
        if (!rid) continue;
        const own = state.regions[rid]?.owner;
        if (!own) continue;
        const other = sides.find((x) => x !== rid);
        if (other && state.regions[other]?.owner === own) continue;
        // Direction of the edge as it runs in this region's ring decides which side is "inside".
        let pa = data.world.vertices[a], pb = data.world.vertices[b];
        for (const ring of ringOf.get(rid) ?? []) {
          const i = ring.indexOf(a);
          if (i >= 0 && ring[(i + 1) % ring.length] === b) break;
          if (i >= 0 && ring[(i - 1 + ring.length) % ring.length] === b) {
            [pa, pb] = [pb, pa];
            break;
          }
        }
        const ccw = isCcw(data, rid);
        const list = byFaction.get(own) ?? [];
        ribbon([pa, pb], 3.2, H.border, list, ccw ? 1.8 : -1.8);
        byFaction.set(own, list);
      }
    }
    return [...byFaction].map(([f, pos]) => ({ f, geo: geometryFrom(pos), color: data.scenario.factions.find((x) => x.id === f)?.color ?? "#fff" }));
  }, [ownerKey, edges]);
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

const ccwCache = new WeakMap<object, Map<Id, boolean>>();
function isCcw(data: GameData, rid: Id): boolean {
  let m = ccwCache.get(data.world);
  if (!m) ccwCache.set(data.world, (m = new Map()));
  if (!m.has(rid)) {
    const r = data.world.regions.find((x) => x.id === rid)!;
    const pts = regionRings(data.world, r)[0];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      s += p[0] * q[1] - q[0] * p[1];
    }
    // y points down in map space, so positive shoelace sum = clockwise on screen.
    m.set(rid, s > 0);
  }
  return m.get(rid)!;
}

function Selection({ data, id }: { data: GameData; id: Id }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const geo = useMemo(() => {
    const r = data.world.regions.find((x) => x.id === id);
    const pos: number[] = [];
    if (r) for (const ring of regionRings(data.world, r)) ribbon([...ring, ring[0], ring[1]], 3, H.select, pos);
    return geometryFrom(pos);
  }, [id, data.world]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.opacity = 0.65 + Math.sin(clock.elapsedTime * 4) * 0.3;
  });
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial ref={ref} color="#ffe9a8" transparent side={THREE.DoubleSide} />
    </mesh>
  );
}

function Settlements({ data, state }: { data: GameData; state: GameState }) {
  return (
    <group>
      {data.world.settlements.map((s) => {
        const kind = data.content.settlementKinds.find((k) => k.id === s.kind);
        const owner = state.regions[s.region]?.owner;
        const color = owner ? data.scenario.factions.find((f) => f.id === owner)?.color ?? "#ccc" : "#d9cba8";
        const big = kind?.major;
        const isCapital = s.kind === "capital";
        return (
          <group key={s.id} position={[s.pos[0], 0, s.pos[1]]}>
            <mesh position={[0, isCapital ? 5 : 3, 0]}>
              <cylinderGeometry args={[isCapital ? 7 : big ? 5.5 : 4, isCapital ? 8 : big ? 6.5 : 4.6, isCapital ? 10 : 6, isCapital ? 8 : 6]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <mesh position={[0, isCapital ? 13 : 7.5, 0]}>
              <coneGeometry args={[isCapital ? 8 : 5, isCapital ? 8 : 5, isCapital ? 8 : 6]} />
              <meshBasicMaterial color="#3a2a1a" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Outposts({ data, state }: { data: GameData; state: GameState }) {
  const spots = useMemo(() => new Map(data.world.regions.map((r) => [r.id, regionLabelPoint(data.world, r)])), [data.world]);
  return (
    <group>
      {data.world.regions.map((r) => {
        const rs = state.regions[r.id];
        if (!rs?.owner || !rs.outpost) return null;
        const p = spots.get(r.id)!;
        const color = data.scenario.factions.find((f) => f.id === rs.owner)?.color ?? "#fff";
        const hgt = 10 + rs.outpost * 3;
        return (
          <group key={r.id} position={[p[0] - 26, 0, p[1] + 12]}>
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
        <mesh key={it.id} position={[it.p[0], H.label + 0.05, it.p[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={11}>
          <planeGeometry args={[it.width, it.width / it.aspect]} />
          <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} map={it.tex} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
