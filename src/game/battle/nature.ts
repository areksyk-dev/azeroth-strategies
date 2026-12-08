import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Trees, bushes and rocks of the human lands: Quaternius' CC0 Ultimate Nature Pack
 * (public/assets/kits/CREDITS.md), thinned out for thousands of instances. Each model becomes one
 * geometry with its material colours baked into the vertices, so a forest is one draw call per model.
 */
export type NatureKit = Map<string, THREE.BufferGeometry>;

let loading: Promise<NatureKit> | null = null;
export function loadNature(): Promise<NatureKit> {
  if (loading) return loading;
  loading = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/kits/human/nature.glb`).then((gltf) => {
    const kit: NatureKit = new Map();
    gltf.scene.updateMatrixWorld(true);
    for (const root of gltf.scene.children) {
      const parts: THREE.BufferGeometry[] = [];
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const base = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        base.applyMatrix4(mesh.matrixWorld);
        const groups = base.groups.length ? base.groups : [{ start: 0, count: base.attributes.position.count, materialIndex: 0 }];
        const n = base.attributes.position.count;
        const col = new Float32Array(n * 3);
        for (const g of groups) {
          const c = (mats[g.materialIndex ?? 0] as THREE.MeshStandardMaterial).color.clone();
          // A brighter, fresher green than the pack's: the human lands are lush.
          if (c.g > c.r && c.g > c.b) c.offsetHSL(0.01, 0.12, 0.06);
          for (let i = g.start; i < Math.min(n, g.start + g.count); i++) col.set([c.r, c.g, c.b], i * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", base.attributes.position);
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.computeVertexNormals();
        parts.push(geo);
      });
      if (parts.length) kit.set(root.name, mergeGeometries(parts)!);
    }
    return kit;
  });
  return loading;
}

/** Models by kind, for scattering. */
export const NATURE = {
  broadleaf: ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_4", "CommonTree_5"],
  pine: ["PineTree_1", "PineTree_2", "PineTree_3", "PineTree_4", "PineTree_5"],
  birch: ["BirchTree_1", "BirchTree_2", "BirchTree_3"],
  dead: ["CommonTree_Dead_1", "CommonTree_Dead_2", "CommonTree_Dead_3", "Willow_Dead_1"],
  bush: ["Bush_1", "Bush_2", "BushBerries_1"],
  rock: ["Rock_Moss_1", "Rock_Moss_2", "Rock_Moss_3"],
  wood: ["TreeStump_Moss", "WoodLog_Moss"],
} as const;
