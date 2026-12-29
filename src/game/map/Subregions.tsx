import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { edgeOwners } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { geometryFrom, polygonGeometry, ribbon } from "./meshes";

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
