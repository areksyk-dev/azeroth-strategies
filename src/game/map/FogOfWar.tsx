import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Id, Vec2 } from "../../core/data/types";
import { polygonGeometry } from "./meshes";

/** Darkness over the land out of sight: every place's ground that the realm neither holds, knows nor neighbours. */
export function FogOfWar({ cells, visible, height }: { cells: Map<Id, Vec2[][]>; visible: ReadonlySet<Id>; height: number }) {
  const hidden = useMemo(() => [...cells.keys()].filter((c) => !visible.has(c)), [cells, visible]);
  const key = hidden.join(",");
  const geo = useMemo(() => polygonGeometry(hidden.flatMap((c) => cells.get(c) ?? []), height), [cells, key, height]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh name="fog-of-war" geometry={geo} renderOrder={7}>
      <meshBasicMaterial color="#07101c" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
