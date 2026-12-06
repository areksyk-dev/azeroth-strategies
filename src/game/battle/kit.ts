import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../../core/data/types";
import type { Look } from "./figures";

/**
 * Animated soldiers from the CC0 KayKit character pack (public/assets/units/CREDITS.md),
 * drawn by the thousand: every model is merged into one geometry, its animations are baked
 * into a texture of bone matrices, and an InstancedMesh skins each soldier on the GPU from
 * the frame the view picks for it. One draw call per model and army.
 */

const FPS = 30;
/** Height of a soldier in metres (the models are scaled to it). */
const HEIGHT = 1.85;

export type Clip = "idle" | "walk" | "run" | "strike" | "strike2" | "stab" | "shoot" | "cast" | "bless" | "die" | "die2" | "hit" | "cheer";
const CLIP_NAME: Record<Clip, string> = {
  idle: "Idle", walk: "Walking_A", run: "Running_A", strike: "1H_Melee_Attack_Chop", strike2: "1H_Melee_Attack_Slice_Diagonal",
  stab: "1H_Melee_Attack_Stab", shoot: "2H_Ranged_Shoot", cast: "Spellcast_Shoot", bless: "Spellcast_Raise",
  die: "Death_A", die2: "Death_B", hit: "Hit_A", cheer: "Cheer",
};

/** A model with the gear it carries (names of the nodes kept from the file). */
interface VariantDef { file: string; gear: string[] }
export const VARIANTS = {
  footman: { file: "knight", gear: ["1H_Sword", "Badge_Shield", "Knight_Helmet", "Knight_Cape"] },
  guard: { file: "knight", gear: ["1H_Sword", "Rectangle_Shield", "Knight_Helmet", "Knight_Cape"] },
  militia: { file: "barbarian", gear: ["1H_Axe", "Barbarian_Round_Shield", "Barbarian_Cape"] },
  crossbow: { file: "rogue", gear: ["2H_Crossbow", "Rogue_Cape"] },
  mage: { file: "mage", gear: ["2H_Staff", "Mage_Hat", "Mage_Cape"] },
  priest: { file: "mage", gear: ["1H_Wand", "Spellbook_open", "Mage_Cape"] },
  cutthroat: { file: "rogue_hooded", gear: ["Knife", "Knife_Offhand", "Rogue_Cape"] },
  outlawBow: { file: "rogue_hooded", gear: ["2H_Crossbow", "Rogue_Cape"] },
} satisfies Record<string, VariantDef>;
export type Variant = keyof typeof VARIANTS;

/** Which model a company is drawn with; null = the hand-built rig (riders, engine crews). */
export function variantOf(c: CompanyDef, look: Look, outlaw: boolean): Variant | null {
  switch (look) {
    case "foot": return outlaw ? "cutthroat" : c.id.includes("guard") ? "guard" : c.id.includes("militia") ? "militia" : "footman";
    case "bow": return outlaw ? "outlawBow" : "crossbow";
    case "mage": return "mage";
    case "priest": return "priest";
    default: return null;
  }
}

export interface KitModel {
  geometry: THREE.BufferGeometry;
  /** RGBA float texture: row = frame, 4 texels per bone = its matrix by columns. */
  bones: THREE.DataTexture;
  texture: THREE.Texture;
  scale: number;
  file: string;
  clips: Record<Clip, { start: number; frames: number; seconds: number }>;
}

export interface Kit { models: Record<Variant, KitModel>; base: Record<string, THREE.Texture> }

const url = (f: string) => `${import.meta.env.BASE_URL}assets/units/kaykit/${f}.glb`;

/** The joint a rigid prop hangs from: its nearest ancestor that is a bone of the skeleton. */
function jointOf(o: THREE.Object3D, bones: THREE.Bone[]) {
  for (let p: THREE.Object3D | null = o.parent; p; p = p.parent) {
    const i = bones.indexOf(p as THREE.Bone);
    if (i >= 0) return i;
  }
  return 0;
}

function buildModel(scene: THREE.Object3D, anims: THREE.AnimationClip[], gear: string[]): Omit<KitModel, "texture" | "file"> & { map: THREE.Texture } {
  scene.updateMatrixWorld(true);
  let skeleton: THREE.Skeleton | null = null;
  let map: THREE.Texture | null = null;
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && !skeleton) skeleton = m.skeleton;
    if ((o as THREE.Mesh).isMesh && !map) map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).map;
  });
  if (!skeleton || !map) throw new Error("kit model without skeleton");
  const sk = skeleton as THREE.Skeleton;
  const parts: THREE.BufferGeometry[] = [];
  const keep = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (gear.includes(p.name)) return true;
    return false;
  };
  const tmp = new THREE.Matrix4();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const n = g.attributes.position.count;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      g.applyMatrix4((mesh as THREE.SkinnedMesh).bindMatrix);
    } else {
      if (!keep(mesh)) return;
      // Rigid prop: put it in its joint's bind space, fully weighted to that joint.
      const j = jointOf(mesh, sk.bones);
      // v' = bind(j) * boneWorld(j)^-1 * meshWorld * v, so boneWorld(t) * bind(j)^-1 * v' follows the joint.
      tmp.copy(sk.boneInverses[j]).invert()
        .multiply(new THREE.Matrix4().copy(sk.bones[j].matrixWorld).invert())
        .multiply(mesh.matrixWorld);
      g.applyMatrix4(tmp);
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = j; sw[i * 4] = 1; }
      g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    }
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "skinIndex", "skinWeight"].includes(k)) g.deleteAttribute(k);
    // Same attribute types everywhere, so the parts merge.
    const si = g.attributes.skinIndex;
    if (!(si.array instanceof Float32Array)) g.setAttribute("skinIndex", new THREE.BufferAttribute(Float32Array.from(si.array as ArrayLike<number>), 4));
    const sw = g.attributes.skinWeight;
    if (!(sw.array instanceof Float32Array)) g.setAttribute("skinWeight", new THREE.BufferAttribute(Float32Array.from(sw.array as ArrayLike<number>, (v) => v / ((sw as THREE.BufferAttribute).normalized ? 255 : 1)), 4));
    parts.push(g);
  });
  const geometry = mergeGeometries(parts)!;
  geometry.computeBoundingBox();
  const scale = HEIGHT / (geometry.boundingBox!.max.y - geometry.boundingBox!.min.y);

  // Bake every clip at 30 fps: matrix = bone world (animated) x inverse bind.
  const nb = sk.bones.length;
  const clipList = (Object.keys(CLIP_NAME) as Clip[]).map((c) => ({ c, clip: anims.find((a) => a.name === CLIP_NAME[c]) ?? anims.find((a) => a.name === "Idle")! }));
  const total = clipList.reduce((s, { clip }) => s + Math.max(2, Math.round(clip.duration * FPS) + 1), 0);
  const data = new Float32Array(nb * 4 * total * 4);
  const mixer = new THREE.AnimationMixer(scene);
  const clips = {} as KitModel["clips"];
  let row = 0;
  const bm = new THREE.Matrix4();
  for (const { c, clip } of clipList) {
    const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
    clips[c] = { start: row, frames, seconds: clip.duration };
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset().play();
    for (let f = 0; f < frames; f++) {
      action.time = Math.min(clip.duration, f / FPS);
      mixer.update(0);
      scene.updateMatrixWorld(true);
      for (let b = 0; b < nb; b++) {
        bm.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]);
        data.set(bm.elements, (row * nb * 4 + b * 4) * 4);
      }
      row++;
    }
    action.stop();
  }
  const bones = new THREE.DataTexture(data, nb * 4, total, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  return { geometry, bones, scale, clips, map: map as THREE.Texture };
}

/** Hues of each model's own colours (centre, tolerance, least saturation) that become the army colour. */
const TEAM_HUES: Record<string, [number, number, number][]> = {
  knight: [[0.98, 0.06, 0.45]],
  rogue: [[0.42, 0.08, 0.4]],
  rogue_hooded: [[0.42, 0.08, 0.4]],
  mage: [[0.7, 0.06, 0.3], [0.9, 0.05, 0.4]],
  barbarian: [[0.58, 0.05, 0.22]],
};
const hueNear = (h: number, c: number, tol: number) => Math.min(Math.abs(h - c), 1 - Math.abs(h - c)) <= tol;

/** The model's palette texture with its own team colours turned to the army colour. */
export function tinted(base: THREE.Texture, file: string, color: string): THREE.Texture {
  const img = base.image as HTMLImageElement | ImageBitmap;
  const cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext("2d")!;
  ctx.drawImage(img as CanvasImageSource, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height);
  const target = new THREE.Color(color), hsl = { h: 0, s: 0, l: 0 }, px = new THREE.Color();
  target.getHSL(hsl);
  const th = hsl.h, ts = hsl.s;
  const hues = TEAM_HUES[file] ?? [];
  // The bottom quarter of the palette holds spell effects: left as they are.
  const end = Math.floor(cv.height * 0.75) * cv.width * 4;
  for (let i = 0; i < end; i += 4) {
    px.setRGB(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255);
    px.getHSL(hsl);
    if (!hues.some(([c, tol, s]) => hueNear(hsl.h, c, tol) && hsl.s >= s) || hsl.l < 0.06) continue;
    px.setHSL(th, Math.max(0.5, ts), Math.min(0.62, hsl.l * 0.8 + 0.06));
    d.data[i] = px.r * 255; d.data[i + 1] = px.g * 255; d.data[i + 2] = px.b * 255;
  }
  ctx.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = base.flipY;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

let loading: Promise<Kit> | null = null;
/** Loads and bakes the soldier models once per session. */
export function loadKit(): Promise<Kit> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loading = (async () => {
    const files = [...new Set(Object.values(VARIANTS).map((v) => v.file))];
    const gltfs = Object.fromEntries(await Promise.all(files.map(async (f) => [f, await loader.loadAsync(url(f))] as const)));
    const anims = gltfs.knight.animations;
    const models = {} as Kit["models"];
    const base: Kit["base"] = {};
    for (const [name, def] of Object.entries(VARIANTS) as [Variant, VariantDef][]) {
      const { map, ...m } = buildModel(gltfs[def.file].scene, anims, def.gear);
      base[def.file] = map;
      models[name] = { ...m, texture: map, file: def.file };
    }
    return { models, base };
  })();
  return loading;
}

/** Sampling of the baked bones: two frames and the blend between them, per instance. */
const SKIN = /* glsl */ `
uniform sampler2D kitBones;
attribute vec3 kitAnim;
mat4 kitBone(float frame, float b) {
  int x = int(b) * 4, y = int(frame);
  return mat4(texelFetch(kitBones, ivec2(x, y), 0), texelFetch(kitBones, ivec2(x + 1, y), 0),
              texelFetch(kitBones, ivec2(x + 2, y), 0), texelFetch(kitBones, ivec2(x + 3, y), 0));
}
mat4 kitSkinAt(float f) {
  return skinWeight.x * kitBone(f, skinIndex.x) + skinWeight.y * kitBone(f, skinIndex.y)
       + skinWeight.z * kitBone(f, skinIndex.z) + skinWeight.w * kitBone(f, skinIndex.w);
}
mat4 kitSkin() { return kitSkinAt(kitAnim.x) * (1.0 - kitAnim.z) + kitSkinAt(kitAnim.y) * kitAnim.z; }
`;

function inject(shader: THREE.WebGLProgramParametersWithUniforms, bones: THREE.Texture, normals: boolean) {
  shader.uniforms.kitBones = { value: bones };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute vec4 skinIndex;\nattribute vec4 skinWeight;\n${SKIN}`)
    .replace("#include <begin_vertex>", "mat4 kitM = kitSkin();\nvec3 transformed = (kitM * vec4(position, 1.0)).xyz;");
  if (normals) shader.vertexShader = shader.vertexShader
    .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(mat3(kitSkin()) * normal);");
}

/** An InstancedMesh of one model in one army colour, with an animation frame per instance. */
export function kitMesh(model: KitModel, map: THREE.Texture, count: number) {
  const geo = model.geometry.clone();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("kitAnim", anim);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.05 });
  mat.onBeforeCompile = (s) => inject(s, model.bones, true);
  mat.customProgramCacheKey = () => "kit";
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => inject(s, model.bones, false);
  depth.customProgramCacheKey = () => "kit-depth";
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, anim };
}

/** Writes the frame of a clip at a time (seconds) into the instance's animation slot. */
export function setFrame(model: KitModel, anim: THREE.InstancedBufferAttribute, n: number, clip: Clip, t: number, loop = true) {
  const c = model.clips[clip];
  const last = c.frames - 1;
  let f = t * FPS;
  f = loop ? ((f % last) + last) % last : Math.max(0, Math.min(last, f));
  const a = Math.floor(f), b = Math.min(last, a + 1);
  anim.setXYZ(n, c.start + a, c.start + b, f - a);
}
