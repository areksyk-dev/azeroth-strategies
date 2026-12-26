import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GameData, Id, SettlementDef, Vec2 } from "../../core/data/types";
import { edgeOwners } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { geometryFrom, polygonGeometry, ribbon } from "./meshes";

/** The town a subregion is gathered around: its main town, else the first place in it. */
export function centreSettlements(data: GameData): SettlementDef[] {
  const impassable = new Set(data.content.terrains.filter((t) => t.impassable).map((t) => t.id));
  const land = new Set(data.world.regions.filter((r) => !impassable.has(r.terrain)).map((r) => r.id));
  const centres = new Map<Id, SettlementDef>();
  for (const s of data.world.settlements) {
    if (!land.has(s.region)) continue;
    const known = centres.get(s.region);
    if (!known || (s.role === "center" && known.role !== "center")) centres.set(s.region, s);
  }
  return [...centres.values()];
}

/** Subregion borders over the geographic map, and a light wash of its owner's colour on held land. */
export function TerrainHoldings({ data, state, cells, height }: { data: GameData; state: GameState; cells: Map<Id, Vec2[][]>; height: number }) {
  const borders = useMemo(() => {
    const pos: number[] = [];
    for (const [edge] of edgeOwners(data.world)) {
      const [a, b] = edge.split("|");
      ribbon([data.world.vertices[a], data.world.vertices[b]], 1.6, height + 0.1, pos);
    }
    return geometryFrom(pos);
  }, [data.world, height]);
  const ownerKey = Object.keys(state.cities).map((c) => state.cities[c].owner ?? "-").join(",");
  const washes = useMemo(() => {
    const byFaction = new Map<Id, Vec2[][]>();
    for (const [city, rings] of cells) {
      const owner = state.cities[city]?.owner;
      if (!owner || !rings.length) continue;
      byFaction.set(owner, [...(byFaction.get(owner) ?? []), ...rings]);
    }
    return [...byFaction].map(([faction, rings]) => ({
      faction,
      geo: polygonGeometry(rings, height),
      color: data.scenario.factions.find((f) => f.id === faction)?.color ?? "#fff",
    }));
  }, [ownerKey, cells, height]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => borders.dispose(), [borders]);
  useEffect(() => () => washes.forEach((w) => w.geo.dispose()), [washes]);
  return (
    <group>
      {washes.map((w) => (
        <mesh key={w.faction} geometry={w.geo} renderOrder={2}>
          <meshBasicMaterial color={w.color} transparent opacity={0.26} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={borders} renderOrder={2.1}>
        <meshBasicMaterial color="#1f160c" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const NEUTRAL = new THREE.Color("#f4ead0");

/** A dot on the centre of every subregion, in its owner's colour, readable at any zoom. */
export function CentrePoints({ data, state, height }: { data: GameData; state: GameState; height: number }) {
  const centres = useMemo(() => centreSettlements(data), [data]);
  const rim = useRef<THREE.InstancedMesh>(null);
  const dot = useRef<THREE.InstancedMesh>(null);
  const flat = useMemo(() => new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), []);
  useEffect(() => () => flat.dispose(), [flat]);
  const shown = useRef(0);
  useEffect(() => {
    const mesh = dot.current;
    if (!mesh) return;
    const color = new THREE.Color();
    centres.forEach((s, i) => {
      const owner = state.cities[s.id]?.owner;
      mesh.setColorAt(i, owner ? color.set(data.scenario.factions.find((f) => f.id === owner)?.color ?? "#fff") : NEUTRAL);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [centres, state, data]);
  useEffect(() => { shown.current = 0; }, [centres]);
  useFrame(({ camera }) => {
    const k = Math.round(THREE.MathUtils.clamp(camera.position.y / 700, 0.6, 3) * 20) / 20;
    if (k === shown.current || !rim.current || !dot.current) return;
    shown.current = k;
    const m = new THREE.Matrix4();
    centres.forEach((s, i) => {
      rim.current!.setMatrixAt(i, m.makeScale(4.6 * k, 1, 4.6 * k).setPosition(s.pos[0], height, s.pos[1]));
      dot.current!.setMatrixAt(i, m.makeScale(3 * k, 1, 3 * k).setPosition(s.pos[0], height + 0.1, s.pos[1]));
    });
    rim.current.instanceMatrix.needsUpdate = true;
    dot.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group name="subregion-centres">
      <instancedMesh ref={rim} args={[flat, undefined, centres.length]} renderOrder={8} frustumCulled={false}>
        <meshBasicMaterial color="#1c130a" depthTest={false} transparent depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={dot} args={[flat, undefined, centres.length]} renderOrder={8.1} frustumCulled={false}>
        <meshBasicMaterial depthTest={false} transparent depthWrite={false} />
      </instancedMesh>
    </group>
  );
}
