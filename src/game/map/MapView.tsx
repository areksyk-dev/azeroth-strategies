import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { edgeOwners, regionLabelPoint, regionRings, area, bbox } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { CameraRig, type CameraFocus } from "./CameraRig";
import { dashes, geometryFrom, parchmentTexture, polygonGeometry, ribbon, textTexture } from "./meshes";

export type MapMode = "political" | "terrain" | "logistics";

interface Props {
  data: GameData;
  state: GameState;
  mode: MapMode;
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  focus?: CameraFocus;
}

const H = { ground: -0.5, fill: 0, edge: 0.15, road: 0.3, border: 0.45, select: 0.6, link: 0.7, label: 0.9 };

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
      <CameraRig size={[w, h]} focus={props.focus} />
      <Ground size={[w, h]} />
      <Regions {...props} />
      <RegionEdges data={props.data} />
      <Roads data={props.data} />
      <FactionBorders data={props.data} state={props.state} />
      {props.selected && <Selection data={props.data} id={props.selected} />}
      {props.mode === "logistics" && <Links data={props.data} />}
      <Settlements data={props.data} state={props.state} />
      <Outposts data={props.data} state={props.state} />
      <Labels data={props.data} state={props.state} />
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

function Roads({ data }: { data: GameData }) {
  const { main, minor } = useMemo(() => {
    const main: number[] = [], minor: number[] = [];
    for (const r of data.world.roads) {
      if (r.kind === "main") {
        ribbon(r.points, 5, H.road - 0.05, main);
      } else {
        for (const d of dashes(r.points, 9, 6)) ribbon(d, r.kind === "path" ? 2 : 3, H.road, minor);
      }
    }
    return { main: geometryFrom(main), minor: geometryFrom(minor) };
  }, [data.world]);
  return (
    <group>
      <mesh geometry={main}>
        <meshBasicMaterial color="#e9d6a6" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={minor}>
        <meshBasicMaterial color="#dcc490" side={THREE.DoubleSide} />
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

const LINK_COLORS: Record<string, string> = { land: "#f4ead2", road: "#ffd36b", pass: "#d98b4a", ford: "#7fc3e0", bridge: "#c8c8c8", sea: "#5fa8ff", tunnel: "#a07ad0", portal: "#d070ff" };

function Links({ data }: { data: GameData }) {
  const groups = useMemo(() => {
    const centre = new Map(data.world.regions.map((r) => [r.id, regionLabelPoint(data.world, r)]));
    const by = new Map<string, number[]>();
    for (const l of data.world.links) {
      const a = centre.get(l.a), b = centre.get(l.b);
      if (!a || !b) continue;
      const list = by.get(l.kind) ?? [];
      ribbon([a, b], l.kind === "road" ? 3 : 2, H.link, list);
      by.set(l.kind, list);
    }
    return [...by].map(([k, pos]) => ({ k, geo: geometryFrom(pos) }));
  }, [data.world]);
  return (
    <group>
      {groups.map((g) => (
        <mesh key={g.k} geometry={g.geo}>
          <meshBasicMaterial color={LINK_COLORS[g.k] ?? "#fff"} side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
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
