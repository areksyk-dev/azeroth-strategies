import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Houses of the human lands, put together from the modular pieces of Quaternius' CC0 Medieval
 * Village MegaKit (public/assets/kits/CREDITS.md): walls 2 m wide and 3 m high, corner posts,
 * gables and tiled roofs. Every house of a battlefield is planned from its seed and size, and all
 * of them are merged into one mesh per material, so a whole village is a handful of draw calls.
 */

export interface VillageKit {
  /** Each piece: its geometries (in piece space) by material name. */
  pieces: Map<string, { geo: THREE.BufferGeometry; mat: string }[]>;
  materials: Map<string, THREE.MeshStandardMaterial>;
  /** Bounds of each piece (roofs are not all centred the same way). */
  bounds: Map<string, THREE.Box3>;
}

let loading: Promise<VillageKit> | null = null;
export function loadVillage(): Promise<VillageKit> {
  if (loading) return loading;
  loading = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/kits/human/village.glb`).then((gltf) => {
    const pieces = new Map<string, { geo: THREE.BufferGeometry; mat: string }[]>();
    const materials = new Map<string, THREE.MeshStandardMaterial>();
    const bounds = new Map<string, THREE.Box3>();
    gltf.scene.updateMatrixWorld(true);
    for (const root of gltf.scene.children) {
      const name = root.name.replace(/_\d+$/, "");
      const list: { geo: THREE.BufferGeometry; mat: string }[] = [];
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const base = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        const parts = mats.length > 1 && base.groups.length ? base.groups.map((g) => ({ g, m: mats[g.materialIndex ?? 0] })) : [{ g: null, m: mats[0] }];
        for (const { g, m } of parts) {
          let geo = base;
          if (g) {
            geo = new THREE.BufferGeometry();
            const idx = base.index!.array.slice(g.start, g.start + g.count);
            for (const k of Object.keys(base.attributes)) geo.setAttribute(k, base.attributes[k]);
            geo.setIndex(Array.from(idx));
          }
          geo = clean(geo);
          const mat = m as THREE.MeshStandardMaterial;
          if (!materials.has(mat.name)) materials.set(mat.name, mat);
          list.push({ geo, mat: mat.name });
        }
      });
      if (!list.length) continue;
      pieces.set(name, [...(pieces.get(name) ?? []), ...list]);
      const b = new THREE.Box3();
      for (const { geo } of list) { geo.computeBoundingBox(); b.union(geo.boundingBox!); }
      bounds.set(name, b);
    }
    return { pieces, materials, bounds };
  });
  return loading;
}

/** Same attributes everywhere, so pieces merge: position, normal, uv; no index. */
function clean(g: THREE.BufferGeometry) {
  const geo = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
  if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

/** A piece at a place: x, y, z in the house's frame, turned ry radians about y. */
export interface Placed { piece: string; x: number; y: number; z: number; ry: number }

const ROOF_LENGTHS: Record<number, number[]> = { 4: [6, 8], 6: [6, 8, 10, 12, 14], 8: [8, 10, 12, 14] };

export interface HouseStyle {
  /** Chance that the ground floor is stone, and that a house has an upper storey. */
  stone: number;
  upper: number;
}

/**
 * Plans one house in its own frame: it is `w` metres along x (its long side, the front at +z) and
 * `d` deep along z; both are snapped to the 2 m grid of the kit.
 */
export function planHouse(seed: number, w: number, d: number, style: HouseStyle): { parts: Placed[]; size: [number, number] } {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const span = d < 7.2 ? 6 : 8;
  const lengths = ROOF_LENGTHS[span];
  const len = lengths.reduce((best, l) => (Math.abs(l - w) < Math.abs(best - w) ? l : best), lengths[0]);
  const storeys = rnd() < style.upper ? 2 : 1;
  const stone = rnd() < style.stone;
  // Kit frame: span along x, ridge along z; the house is turned at the end so the ridge runs along x.
  const parts: Placed[] = [];
  const add = (piece: string, x: number, y: number, z: number, ry: number) => parts.push({ piece, x, y, z, ry });
  const doorAt = Math.floor(len / 4 - 0.5 + rnd());
  for (let st = 0; st < storeys; st++) {
    const y = st * 3;
    const mat = st === 0 && stone ? "UnevenBrick" : "Plaster";
    // Long sides (x = ±span/2): the +x side becomes the front.
    for (const side of [1, -1]) for (let i = 0; i < len / 2; i++) {
      const z = -len / 2 + 1 + i * 2, x = (side * span) / 2, ry = (side * Math.PI) / 2;
      const front = side === 1;
      if (st === 0 && front && i === doorAt) {
        add(`Wall_${mat}_Door_Round`, x, y, z, ry);
        // The door hangs on its left hinge: half a door to the left of the opening, set into the wall.
        const lx = -0.53, lz = -0.08;
        add("Door_1_Round", x + lx * Math.cos(ry) + lz * Math.sin(ry), y, z - lx * Math.sin(ry) + lz * Math.cos(ry), ry);
        continue;
      }
      const r = rnd();
      if (r < 0.45) {
        const wide = r < 0.25;
        add(`Wall_${mat}_Window_${wide ? "Wide" : "Thin"}_Round`, x, y, z, ry);
        add(wide ? "Window_Wide_Round1" : "Window_Thin_Round1", x, y, z, ry);
        if (rnd() < 0.5) add(wide ? "WindowShutters_Wide_Round_Open" : "WindowShutters_Thin_Round_Open", x, y, z, ry);
      } else add(mat === "Plaster" && st > 0 && rnd() < 0.5 ? "Wall_Plaster_WoodGrid" : `Wall_${mat}_Straight`, x, y, z, ry);
    }
    // Gable ends (z = ±len/2).
    for (const end of [1, -1]) for (let i = 0; i < span / 2; i++) {
      const x = -span / 2 + 1 + i * 2, z = (end * len) / 2, ry = end === 1 ? 0 : Math.PI;
      if (rnd() < 0.35) {
        add(`Wall_${mat}_Window_Thin_Round`, x, y, z, ry);
        add("Window_Thin_Round1", x, y, z, ry);
      } else add(`Wall_${mat}_Straight`, x, y, z, ry);
    }
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add("Corner_Exterior_Wood", (cx * span) / 2, y, (cz * len) / 2, 0);
    if (st > 0) for (const side of [1, -1]) for (let i = 0; i < len / 2; i++) add("Wall_BottomCover", (side * span) / 2, y, -len / 2 + 1 + i * 2, (side * Math.PI) / 2);
  }
  const top = storeys * 3;
  add(`Roof_Front_Brick${span}`, 0, top, len / 2, 0);
  add(`Roof_Front_Brick${span}`, 0, top, -len / 2, Math.PI);
  add(`Roof_RoundTiles_${span}x${len}`, 0, top, 0, 0);
  if (rnd() < 0.8) add("Prop_Chimney2", span / 4 * (rnd() < 0.5 ? 1 : -1), top + 0.6, (rnd() - 0.5) * (len - 3), 0);
  // Turn the kit frame so the ridge runs along x and the front (+x) faces +z.
  const turned = parts.map((p) => ({ ...p, x: -p.z, z: p.x, ry: p.ry - Math.PI / 2 }));
  return { parts: turned, size: [len, span] };
}

/** All houses of a field merged by material. `place` gives each house's frame in the world. */
export function buildVillage(kit: VillageKit, houses: { plan: Placed[]; at: THREE.Matrix4 }[], tint: { roof: string; plaster: string; slate?: boolean }) {
  const byMat = new Map<string, THREE.BufferGeometry[]>();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (const h of houses) for (const p of h.plan) {
    const list = kit.pieces.get(p.piece);
    if (!list) continue;
    const b = kit.bounds.get(p.piece)!;
    // Roofs come centred differently: centre them on the house.
    const off = p.piece.startsWith("Roof_RoundTiles") ? new THREE.Vector3(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2) : new THREE.Vector3();
    m.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.ry), one).premultiply(h.at).multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
    for (const { geo, mat } of list) {
      const arr = byMat.get(mat) ?? [];
      arr.push(geo.clone().applyMatrix4(m));
      byMat.set(mat, arr);
    }
  }
  const meshes: THREE.Mesh[] = [];
  for (const [name, geos] of byMat) {
    const geo = mergeGeometries(geos);
    if (!geo) continue;
    const src = kit.materials.get(name)!;
    const mat = src.clone();
    mat.metalness = 0; mat.roughness = 0.9;
    if (/RoundTiles/.test(name)) {
      mat.color.set(tint.roof);
      // Slate roofs of the great towns: the tiles' own light and shade, recoloured.
      if (tint.slate && mat.map) mat.map = greyscale(mat.map);
    }
    if (/Plaster/.test(name)) mat.color.set(tint.plaster);
    if (/Glass/.test(name)) { mat.color.set("#2a3440"); mat.map = null; mat.roughness = 0.3; mat.transparent = false; }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = name;
    meshes.push(mesh);
  }
  return meshes;
}

const greyCache = new WeakMap<THREE.Texture, THREE.Texture>();
/** A grey copy of a texture (its luminance), so a tint gives it any colour. */
export function greyscale(tex: THREE.Texture): THREE.Texture {
  const hit = greyCache.get(tex);
  if (hit) return hit;
  const img = tex.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement("canvas");
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = Math.min(255, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 1.5);
    d[i] = d[i + 1] = d[i + 2] = l;
  }
  ctx.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(canvas);
  out.colorSpace = tex.colorSpace; out.flipY = tex.flipY; out.wrapS = tex.wrapS; out.wrapT = tex.wrapT;
  greyCache.set(tex, out);
  return out;
}
