import { useEffect, useMemo } from "react";
import { DoubleSide } from "three";
import type { Vec2 } from "../../core/data/types";
import { pointAlong } from "../../core/geo/unitPos";
import { polylineLength } from "../../core/geo/roads";
import { geometryFrom, ribbon } from "./meshes";

export interface MarchRoute {
  unit: number;
  paths: Vec2[][];
  destination?: Vec2;
}

export function MarchRoutes({ routes, height, regional = false }: {
  routes: MarchRoute[];
  height: (x: number, z: number) => number;
  regional?: boolean;
}) {
  const meshes = useMemo(() => routes.map(({ unit, paths, destination }, index) => {
    const vertices: number[] = [];
    const marks: number[] = [];
    const size = regional ? 2 : 5;
    for (const path of paths) {
      // Subdivide long road segments so the ribbon follows the regional relief.
      const surface: Vec2[] = [path[0]];
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1], [endX, endZ] = path[i];
        const steps = regional ? Math.ceil(Math.hypot(endX - x, endZ - z) / 2) : 1;
        for (let step = 1; step <= steps; step++) surface.push([x + (endX - x) * step / steps, z + (endZ - z) * step / steps]);
      }
      ribbon(surface, size, 0, vertices);
      const length = polylineLength(path);
      for (let dist = size * 4; dist < length - size; dist += size * 7) {
        const [x, z] = pointAlong(path, dist / length);
        const [nx, nz] = pointAlong(path, Math.min(1, (dist + size) / length));
        const norm = Math.hypot(nx - x, nz - z) || 1;
        const dx = (nx - x) / norm * size, dz = (nz - z) / norm * size;
        marks.push(x + 1.4 * dx, 0, z + 1.4 * dz, x - dx - dz, 0, z - dz + dx, x - dx + dz, 0, z - dz - dx);
      }
    }
    for (let i = 0; i < vertices.length; i += 3) vertices[i + 1] = height(vertices[i], vertices[i + 2]);
    for (let i = 0; i < marks.length; i += 3) marks[i + 1] = height(marks[i], marks[i + 2]) + (regional ? 0.18 : 0.5);
    return { unit, geometry: geometryFrom(vertices), arrows: geometryFrom(marks), destination, color: ["#ffe196", "#83e5ed", "#b8ec9e", "#efb0e1"][index % 4] };
  }), [routes, height, regional]);
  useEffect(() => () => meshes.forEach(({ geometry, arrows }) => { geometry.dispose(); arrows.dispose(); }), [meshes]);
  return <group name="march-routes">
    {meshes.map(({ unit, geometry, arrows, color, destination }) => <group key={unit}>
      <mesh geometry={geometry} renderOrder={16}><meshBasicMaterial color={color} side={DoubleSide} transparent opacity={0.78} depthTest={regional} depthWrite={false} /></mesh>
      <mesh geometry={arrows} renderOrder={16.1}><meshBasicMaterial color={color} side={DoubleSide} transparent depthTest={regional} /></mesh>
      {destination && <mesh position={[destination[0], height(...destination) + 0.3, destination[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={16.2}>
        <ringGeometry args={regional ? [4, 5, 24] : [9, 12, 24]} />
        <meshBasicMaterial color={color} side={DoubleSide} transparent depthTest={regional} />
      </mesh>}
    </group>)}
  </group>;
}
