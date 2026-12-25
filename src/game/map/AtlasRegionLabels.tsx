import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { WorldDef } from "../../core/data/types";
import { bbox, regionRings } from "../../core/geo/geometry";
import { bannerTexture, textTexture } from "./meshes";

export function AtlasRegionLabels({ world, height, waters = true }: { world: WorldDef; height: number; /** Names of lakes and bays; the engraved map letters its lakes itself. */ waters?: boolean }) {
  const materials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const labels = useMemo(() => {
    const banners = [
      { id: "a_region_28_iii", name: "Stranglethorn Vale", offsetX: 0.62, offsetZ: 0.085, width: 293, range: 2030 },
      { id: "a_region_28_ii", name: "Deadwind Pass", offsetX: 0.54, offsetZ: 0.12, width: 166, range: 1580 },
      { id: "a_region_25", name: "Swamp of Sorrows", offsetX: 0.51, offsetZ: 0.21, width: 246, range: 1810 },
      { id: "a_region_30_ii", name: "Blasted Lands", offsetX: 0.66, offsetZ: 0.135, width: 233, range: 1840 },
      { id: "a_region_26", name: "Redridge Mountains", offsetX: 0.54, offsetZ: 0.24, width: 249, range: 1840 },
      { id: "a_region_17", name: "Burning Steppes", offsetX: 0.52, offsetZ: 0.31, width: 245, range: 1910 },
    ].flatMap(({ id, name, offsetX, offsetZ, width, range }) => {
      const region = world.areas.find((item) => item.id === id && item.name === name);
      if (!region) return [];
      const [west, north, east, south] = bbox(world.regions.filter((r) => r.area === id).flatMap((r) => regionRings(world, r).flat()));
      return [{ id, tex: bannerTexture(region.name), x: west + (east - west) * offsetX, z: north + (south - north) * offsetZ,
        width, height: width * 144 / 640, range }];
    });
    const features = (waters ? [
      { id: "stv_nazferiti_lake", x: 2435, z: 7955, width: 110, color: "#e5f2d6" },
      { id: "stv_south_seas", x: 3080, z: 8800, width: 218, color: "#d0e0cb" },
      { id: "sos_reedflood", x: 3510, z: 7422, width: 80, color: "#e1ead5" },
      { id: "sos_pool_of_tears", x: 3848, z: 7478, width: 99, color: "#e1ead5" },
      { id: "redridge_lake_everstill", x: 3328, z: 7155, width: 153, color: "#eff1d8" },
    ] : []).flatMap(({ id, x, z, width, color }) => {
      const feature = world.features?.find((f) => f.id === id);
      if (!feature?.name) return [];
      const { tex, aspect } = textTexture(feature.name, { italic: true, color, stroke: "#2c4a46" });
      return [{ id, tex, x, z, width, height: width / aspect, range: 1660 }];
    });
    return [...banners, ...features];
  }, [world, waters]);
  useFrame(({ camera }) => {
    for (const [i, mat] of materials.current.entries()) {
      if (mat) mat.opacity = THREE.MathUtils.clamp(((labels[i]?.range ?? 0) - camera.position.y) / 390, 0, 1);
    }
  });
  return <group>{labels.map((label, index) => (
    <mesh key={label.id} position={[label.x, height, label.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
      <planeGeometry args={[label.width, label.height]} />
      <meshBasicMaterial ref={(material) => void (materials.current[index] = material)} map={label.tex} transparent opacity={0} depthWrite={false} />
    </mesh>
  ))}</group>;
}
