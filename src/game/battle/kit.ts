import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../../core/data/types";
import type { Look } from "./figures";

/**
 * Animated soldiers of normal human proportions, drawn by the thousand.
 *
 * The body and its animations are the CC0 mannequin of Quaternius' Universal Animation Library
 * (public/assets/units/CREDITS.md). Clothes, armour and weapons are our own: simple shapes
 * hung on the skeleton's bones (or skinned to them, like robes), coloured per company and army.
 * The clips are baked into a texture of bone matrices and an InstancedMesh skins each soldier
 * on the GPU from the frame the view picks for it: one draw call per company type and army.
 */

export const FPS = 30;

export type Clip = "idle" | "guard" | "walk" | "run" | "strike" | "shoot" | "aim" | "cast" | "bless" | "die" | "hit" | "push" | "fix" | "work";
const CLIP_NAME: Record<Clip, string> = {
  idle: "Idle_Loop", guard: "Sword_Idle", walk: "Walk_Loop", run: "Jog_Fwd_Loop", strike: "Sword_Attack",
  shoot: "Pistol_Shoot", aim: "Pistol_Aim_Neutral", cast: "Spell_Simple_Shoot", bless: "Spell_Simple_Idle_Loop",
  die: "Death01", hit: "Hit_Chest", push: "Push_Loop", fix: "Fixing_Kneeling", work: "Interact",
};

export const VARIANTS = ["footman", "guard", "militia", "berserker", "crossbow", "mage", "priest", "cutthroat", "outlawBow", "crew", "lancer", "rider", "bowrider", "outlawRider"] as const;
export type Variant = (typeof VARIANTS)[number];
/** Outfits that sit on a horse: drawn by the cavalry model (rider and horse in one skeleton). */
export const MOUNTED: ReadonlySet<Variant> = new Set(["lancer", "rider", "bowrider", "outlawRider"]);

/** Which outfit a company wears; null = the hand-built limb rig. */
export function variantOf(c: CompanyDef, look: Look, outlaw: boolean): Variant | null {
  switch (look) {
    case "foot":
      if (c.id === "velvet_duelists") return "berserker";
      return outlaw ? "cutthroat" : c.id.includes("guard") ? "guard" : c.id.includes("militia") ? "militia" : "footman";
    case "bow": return outlaw ? "outlawBow" : "crossbow";
    case "mage": return "mage";
    case "priest": return "priest";
    case "crew": return "crew";
    case "cav": return outlaw ? "outlawRider" : c.id.includes("lancer") ? "lancer" : c.id.includes("bow") ? "bowrider" : "rider";
    default: return null;
  }
}

export interface KitModel {
  geometry: THREE.BufferGeometry;
  /** RGBA float texture: row = frame, 4 texels per bone = its matrix by columns. */
  bones: THREE.DataTexture;
  clips: Record<string, { start: number; frames: number; seconds: number }>;
}

/** The loaded mannequin: skeleton at rest, body geometry and baked clips. */
export interface Kit {
  body: THREE.BufferGeometry;
  joint: (name: string) => number;
  /** Rest position of a joint (metres, model space; the figure faces +z, its left is +x). */
  at: (name: string) => THREE.Vector3;
  bones: THREE.DataTexture;
  clips: KitModel["clips"];
  cache: Map<string, KitModel>;
  /** The loaded mannequin itself, for the cavalry bake. */
  src: { scene: THREE.Object3D; skeleton: THREE.Skeleton; animations: THREE.AnimationClip[] };
}

const url = (f: string) => `${import.meta.env.BASE_URL}assets/units/${f}`;

/** A geometry ready to merge: position, normal, color, skinIndex, skinWeight. */
export function prep(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, skin: (p: THREE.Vector3) => [number, number][]) {
  const geo = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(geo.attributes)) if (!["position", "normal"].includes(k)) geo.deleteAttribute(k);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3), si = new Float32Array(n * 4), sw = new Float32Array(n * 4);
  const c = new THREE.Color(color), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    p.fromBufferAttribute(geo.attributes.position, i);
    skin(p).slice(0, 4).forEach(([j, w], k) => { si[i * 4 + k] = j; sw[i * 4 + k] = w; });
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  return geo;
}

let loading: Promise<Kit> | null = null;
/** Loads the mannequin and bakes its clips once per session. */
export function loadKit(): Promise<Kit> {
  if (loading) return loading;
  loading = new GLTFLoader().loadAsync(url("ual/mannequin.glb")).then((gltf) => {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const sk = meshes[0].skeleton;
    const key = (n: string) => n.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const names = sk.bones.map((b) => key(b.name));
    const joint = (name: string) => {
      const i = names.indexOf(key(`DEF-${name}`));
      if (i < 0) throw new Error(`no joint ${name}`);
      return i;
    };
    const rest = sk.bones.map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
    // Body: keep only positions, normals and skinning; colours are painted per outfit.
    const body = mergeGeometries(meshes.map((m) => {
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.bindMatrix);
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "skinIndex", "skinWeight"].includes(k)) g.deleteAttribute(k);
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight as THREE.BufferAttribute;
      const norm = sw.normalized ? (sw.array instanceof Uint8Array ? 255 : 65535) : 1;
      g.setAttribute("skinIndex", new THREE.BufferAttribute(Float32Array.from(si.array as ArrayLike<number>), 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(Float32Array.from(sw.array as ArrayLike<number>, (v) => v / norm), 4));
      return g;
    }))!;

    // Bake every clip at 30 fps: matrix = bone world (animated) x inverse bind.
    const nb = sk.bones.length;
    const list = (Object.keys(CLIP_NAME) as Clip[]).map((c) => ({ c, clip: gltf.animations.find((a) => a.name === CLIP_NAME[c]) ?? gltf.animations[0] }));
    const total = list.reduce((s, { clip }) => s + Math.max(2, Math.round(clip.duration * FPS) + 1), 0);
    const data = new Float32Array(nb * 4 * total * 4);
    const mixer = new THREE.AnimationMixer(scene);
    const clips = {} as KitModel["clips"];
    const bm = new THREE.Matrix4();
    let row = 0;
    for (const { c, clip } of list) {
      // The root bone stays put (no root motion): the view moves the soldiers.
      const pinned = new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((t) => !/^root\.position/.test(t.name)));
      const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
      clips[c] = { start: row, frames, seconds: clip.duration };
      mixer.stopAllAction();
      const action = mixer.clipAction(pinned);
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
    return { body, joint, at: (n: string) => rest[joint(n)].clone(), bones, clips, cache: new Map(), src: { scene, skeleton: sk, animations: gltf.animations } };
  });
  return loading;
}

/* ---------- Outfits: our own shapes, hung on the bones ---------- */

interface Outfit { skin: string; torso: string; sleeves: string; legs: string; boots: string; hands: string }
const SKIN = "#c99a74", LEATHER = "#4a3423", DARK = "#2b2420", STEEL = "#9aa1a8", IRON = "#6c7177", WOOD = "#6d4a2c", GOLD = "#c8a24a";

export const OUTFIT: Record<Variant, Outfit> = {
  footman: { skin: SKIN, torso: STEEL, sleeves: IRON, legs: "#4b4036", boots: LEATHER, hands: LEATHER },
  guard: { skin: SKIN, torso: STEEL, sleeves: STEEL, legs: IRON, boots: DARK, hands: IRON },
  militia: { skin: SKIN, torso: "#7a6040", sleeves: "#8b7350", legs: "#5a4a38", boots: LEATHER, hands: SKIN },
  berserker: { skin: SKIN, torso: "#6d4435", sleeves: SKIN, legs: "#554336", boots: LEATHER, hands: SKIN },
  crossbow: { skin: SKIN, torso: "#a08a64", sleeves: "#8f7a58", legs: "#4b4036", boots: LEATHER, hands: LEATHER },
  mage: { skin: SKIN, torso: "#3b3550", sleeves: "#3b3550", legs: "#2e2a3e", boots: DARK, hands: SKIN },
  priest: { skin: SKIN, torso: "#e6dfcc", sleeves: "#e6dfcc", legs: "#d8d0bb", boots: LEATHER, hands: SKIN },
  cutthroat: { skin: SKIN, torso: "#6e5440", sleeves: "#5c4636", legs: "#4a3c30", boots: LEATHER, hands: LEATHER },
  outlawBow: { skin: SKIN, torso: "#7a6248", sleeves: "#634c3a", legs: "#4a3c30", boots: LEATHER, hands: LEATHER },
  crew: { skin: SKIN, torso: "#8a6e4c", sleeves: "#9a8262", legs: "#4b4036", boots: LEATHER, hands: SKIN },
  lancer: { skin: SKIN, torso: STEEL, sleeves: STEEL, legs: IRON, boots: DARK, hands: IRON },
  rider: { skin: SKIN, torso: "#7a6040", sleeves: IRON, legs: "#4b4036", boots: LEATHER, hands: LEATHER },
  bowrider: { skin: SKIN, torso: "#a08a64", sleeves: "#8f7a58", legs: "#4b4036", boots: LEATHER, hands: LEATHER },
  outlawRider: { skin: SKIN, torso: "#6e5440", sleeves: "#5c4636", legs: "#4a3c30", boots: LEATHER, hands: LEATHER },
};

/** The body painted by the bone that moves each vertex most. */
export function paintBody(kit: Kit, o: Outfit) {
  const g = kit.body.clone();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const part = new Map<number, string>();
  const set = (names: string[], c: string) => names.forEach((nm) => part.set(kit.joint(nm), c));
  set(["head", "neck"], o.skin);
  set(["hips", "spine.001", "spine.002", "spine.003", "shoulder.L", "shoulder.R"], o.torso);
  set(["upper_arm.L", "upper_arm.R", "forearm.L", "forearm.R"], o.sleeves);
  set(["thigh.L", "thigh.R", "shin.L", "shin.R"], o.legs);
  set(["foot.L", "foot.R", "toe.L", "toe.R"], o.boots);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    c.set(part.get(best) ?? o.hands);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

/** Builds the gear of an outfit in model space (T-pose), each piece bound to its bones. */
export function gear(kit: Kit, v: Variant, team: THREE.Color, equipment?: "pike" | "longbow" | "warlock" | "druid" | "medic" | "worker" | "swordsman"): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const J = kit.joint, A = kit.at;
  const put = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation, j: string | ((p: THREE.Vector3) => [number, number][]), m: Place = {}) => {
    g.scale(m.sx ?? 1, m.sy ?? 1, m.sz ?? 1);
    g.rotateX(m.rx ?? 0); g.rotateY(m.ry ?? 0); g.rotateZ(m.rz ?? 0);
    g.translate(m.x ?? 0, m.y ?? 0, m.z ?? 0);
    const i = typeof j === "string" ? J(j) : -1;
    out.push(prep(g, color, typeof j === "string" ? () => [[i, 1]] : j));
  };
  const teamDark = team.clone().multiplyScalar(0.7);
  const hips = A("hips");
  const hand = (s: "L" | "R") => A(`hand.${s}`).add(new THREE.Vector3(s === "L" ? 0.07 : -0.07, -0.01, 0.02));
  // Robes and long skirts bend with the legs: weights shift from the hips to each thigh going down.
  const skirtSkin = (p: THREE.Vector3): [number, number][] => {
    const t = THREE.MathUtils.clamp((hips.y - 0.05 - p.y) / 0.6, 0, 1) * 0.75;
    const mid = Math.abs(p.x) < 0.04 ? 0.5 : 1;
    return [[J("hips"), 1 - t * mid], [J(p.x >= 0 ? "thigh.L" : "thigh.R"), t * mid]];
  };
  // Body (rest pose): chest x ±0.17, z -0.16..0.13, y 1.05-1.52; hips y 0.84-1.08; head y 1.55-1.83.
  const torsoShell = (color: string, w = 1, d = 1) => {
    put(new THREE.CylinderGeometry(0.2, 0.155, 0.27, 9), color, "spine.003", { y: 1.4, z: -0.02, sx: w, sz: 0.82 * d });
    put(new THREE.CylinderGeometry(0.155, 0.16, 0.2, 9), color, "spine.001", { y: 1.17, z: 0, sx: w, sz: 0.8 * d });
  };
  const belt = (color = LEATHER) => put(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 9), color, "hips", { y: 1.06, z: 0, sz: 0.8 });
  const panel = (w: number, h: number, color: THREE.ColorRepresentation, j: string | ((p: THREE.Vector3) => [number, number][]), y: number, z: number, tilt = 0) =>
    put(new THREE.BoxGeometry(w, h, 0.018, 1, 3, 1), color, j, { y, z, rx: tilt });
  const tabard = (len: number) => {
    panel(0.27, 0.42, team, "spine.002", 1.3, 0.14, -0.08);
    panel(0.27, 0.42, team, "spine.002", 1.3, -0.17, 0.06);
    panel(0.24, len, team, skirtSkin, 1.03 - len / 2, 0.135, 0.04);
    panel(0.24, len, team, skirtSkin, 1.03 - len / 2, -0.135, -0.04);
    put(new THREE.BoxGeometry(0.05, 0.2, 0.022), GOLD, "spine.002", { y: 1.32, z: 0.147, rx: -0.08 });
  };
  const robe = (color: THREE.ColorRepresentation, trim: THREE.ColorRepresentation) => {
    put(new THREE.CylinderGeometry(0.17, 0.3, 0.92, 10, 4, true), color, skirtSkin, { y: 0.6, z: 0, sz: 0.85 });
    put(new THREE.CylinderGeometry(0.305, 0.31, 0.05, 10), trim, skirtSkin, { y: 0.15, z: 0, sz: 0.85 });
  };
  const pauldrons = (color: string) => (["L", "R"] as const).forEach((s) => {
    const p = A(`upper_arm.${s}`);
    put(new THREE.SphereGeometry(0.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), color, `upper_arm.${s}`, { x: p.x + (s === "L" ? 0.04 : -0.04), y: p.y + 0.02, z: p.z, sx: 1.1, sy: 0.8 });
  });
  const helmet = (kind: "kettle" | "nasal" | "great" | "cap") => {
    const y = 1.7, z = 0.005;
    if (kind === "great") {
      put(new THREE.CylinderGeometry(0.115, 0.125, 0.3, 10), STEEL, "head", { y: y + 0.0, z, sx: 0.9 });
      put(new THREE.BoxGeometry(0.17, 0.018, 0.02), DARK, "head", { y: y + 0.02, z: z + 0.122 });
      put(new THREE.SphereGeometry(0.06, 6, 4), team, "head", { y: y + 0.17, z, sx: 0.5, sz: 1.8 });
      return;
    }
    put(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), kind === "cap" ? LEATHER : STEEL, "head", { y: y - 0.01, z, sx: 0.85, sy: 1.12 });
    if (kind === "kettle") put(new THREE.CylinderGeometry(0.19, 0.19, 0.014, 12), STEEL, "head", { y: y - 0.01, z, sx: 0.9 });
    if (kind === "nasal") put(new THREE.BoxGeometry(0.018, 0.09, 0.018), STEEL, "head", { y: y - 0.05, z: z + 0.13 });
  };
  const hood = (color: THREE.ColorRepresentation, mask?: THREE.Color) => {
    put(new THREE.SphereGeometry(0.15, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.6), color, "head", { y: 1.68, z: -0.01, sx: 0.85, sy: 1.15 });
    put(new THREE.ConeGeometry(0.05, 0.15, 6), color, "head", { y: 1.72, z: -0.15, rx: -1.9 });
    put(new THREE.CylinderGeometry(0.17, 0.24, 0.1, 10, 1, true), color, "spine.003", { y: 1.5, z: -0.02, sz: 0.85 });
    if (mask) put(new THREE.BoxGeometry(0.16, 0.08, 0.04), mask, "head", { y: 1.63, z: 0.11 });
  };
  const sword = () => {
    const h = hand("R");
    put(new THREE.BoxGeometry(0.028, 0.03, 0.2), LEATHER, "hand.R", { x: h.x, y: h.y, z: h.z });
    put(new THREE.BoxGeometry(0.2, 0.025, 0.03), IRON, "hand.R", { x: h.x, y: h.y, z: h.z + 0.11 });
    put(new THREE.BoxGeometry(0.05, 0.012, 0.78), "#c9ced3", "hand.R", { x: h.x, y: h.y, z: h.z + 0.5 });
  };
  const pike = () => {
    const h = hand("R");
    put(new THREE.CylinderGeometry(0.021, 0.023, 2.45, 7), WOOD, "hand.R", { x: h.x, y: h.y + 0.54, z: h.z + 0.16, rx: 0.23 });
    put(new THREE.ConeGeometry(0.058, 0.25, 4), STEEL, "hand.R", { x: h.x, y: h.y + 1.83, z: h.z + 0.46, rx: 0.23 });
  };
  const longbow = () => {
    const h = hand("R");
    const bow = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.15, 0, -0.55), new THREE.Vector3(-0.34, 0, -0.25),
      new THREE.Vector3(-0.39, 0, 0), new THREE.Vector3(-0.34, 0, 0.25), new THREE.Vector3(-0.15, 0, 0.55),
    ]);
    put(new THREE.TubeGeometry(bow, 16, 0.023, 5), WOOD, "hand.R", { x: h.x + 0.38, y: h.y, z: h.z });
    put(new THREE.BoxGeometry(0.009, 0.009, 1.1), "#d8c8a4", "hand.R", { x: h.x + 0.23, y: h.y, z: h.z });
  };
  const axe = (side: "L" | "R" = "R") => {
    const h = hand(side);
    const bone = `hand.${side}`;
    put(new THREE.CylinderGeometry(0.018, 0.02, 0.75, 6), WOOD, bone, { x: h.x, y: h.y, z: h.z + 0.25, rx: Math.PI / 2 });
    put(new THREE.BoxGeometry(0.02, 0.18, 0.14), IRON, bone, { x: h.x, y: h.y + 0.07, z: h.z + 0.56 });
  };
  const dagger = (s: "L" | "R") => {
    const h = hand(s);
    put(new THREE.BoxGeometry(0.025, 0.025, 0.12), DARK, `hand.${s}`, { x: h.x, y: h.y, z: h.z });
    put(new THREE.BoxGeometry(0.035, 0.01, 0.3), "#c9ced3", `hand.${s}`, { x: h.x, y: h.y, z: h.z + 0.2 });
  };
  const shield = (kind: "heater" | "round") => {
    const f = A("forearm.L");
    if (kind === "round") {
      put(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 14), WOOD, "forearm.L", { x: f.x + 0.12, y: f.y + 0.06, z: f.z });
      put(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 14), team, "forearm.L", { x: f.x + 0.12, y: f.y + 0.065, z: f.z });
      put(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), IRON, "forearm.L", { x: f.x + 0.12, y: f.y + 0.08, z: f.z });
      return;
    }
    // Heater shield: flat on the back of the forearm.
    const s = new THREE.Shape();
    s.moveTo(-0.24, -0.22); s.lineTo(0.24, -0.22); s.lineTo(0.24, 0.08); s.quadraticCurveTo(0.22, 0.32, 0, 0.42); s.quadraticCurveTo(-0.22, 0.32, -0.24, 0.08); s.closePath();
    put(new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.015, bevelSegments: 1 }), team, "forearm.L", { x: f.x + 0.06, y: f.y + 0.06, z: f.z, rx: -Math.PI / 2, ry: -Math.PI / 2 });
    put(new THREE.BoxGeometry(0.5, 0.012, 0.06), GOLD, "forearm.L", { x: f.x + 0.1, y: f.y + 0.115, z: f.z });
  };
  const crossbow = () => {
    const h = hand("R");
    // Held like a pistol: the stock runs along the arm, out past the fist.
    put(new THREE.BoxGeometry(0.62, 0.06, 0.05), WOOD, "hand.R", { x: h.x - 0.18, y: h.y + 0.03, z: h.z });
    put(new THREE.BoxGeometry(0.04, 0.025, 0.62), "#3a2a1a", "hand.R", { x: h.x - 0.46, y: h.y + 0.05, z: h.z });
    put(new THREE.BoxGeometry(0.006, 0.006, 0.6), "#ddd6c4", "hand.R", { x: h.x - 0.4, y: h.y + 0.06, z: h.z });
    put(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 8), LEATHER, "spine.003", { x: 0.09, y: 1.33, z: -0.2, rz: 0.35 });
  };
  const lance = () => {
    // Held couched but raised: the fighting stance points the fist down, so the tip starts tilted up.
    const h = hand("R"), a = 0.45, dy = Math.sin(a), dz = Math.cos(a);
    const along = (d: number, up = 0) => ({ x: h.x, y: h.y + dy * d + up, z: h.z + dz * d });
    put(new THREE.CylinderGeometry(0.03, 0.04, 3.1, 7), WOOD, "hand.R", { ...along(0.75), rx: Math.PI / 2 - a });
    put(new THREE.ConeGeometry(0.075, 0.18, 8), IRON, "hand.R", { ...along(-0.25), rx: -Math.PI / 2 - a });
    put(new THREE.ConeGeometry(0.04, 0.3, 4), "#c9ced3", "hand.R", { ...along(2.45), rx: Math.PI / 2 - a });
    put(new THREE.BoxGeometry(0.008, 0.2, 0.32, 1, 1, 2), team, "hand.R", { ...along(2.12, 0.1), rx: -a });
  };
  const mallet = () => {
    const h = hand("R");
    put(new THREE.CylinderGeometry(0.018, 0.02, 0.6, 6), WOOD, "hand.R", { x: h.x, y: h.y, z: h.z + 0.18, rx: Math.PI / 2 });
    put(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), "#7a5a38", "hand.R", { x: h.x, y: h.y, z: h.z + 0.46 });
  };
  const staff = (orb: string) => {
    const h = hand("R");
    // Along the arm at rest: upright when the arm hangs, foot near the ground.
    put(new THREE.CylinderGeometry(0.02, 0.025, 1.6, 6), WOOD, "hand.R", { x: h.x + 0.05, y: h.y, z: h.z + 0.03, rz: Math.PI / 2 });
    put(new THREE.OctahedronGeometry(0.075), orb, "hand.R", { x: h.x + 0.88, y: h.y, z: h.z + 0.03 });
  };

  switch (v) {
    case "footman": torsoShell(STEEL); tabard(0.36); belt(); pauldrons(STEEL); helmet("nasal"); if (equipment === "pike") pike(); else { sword(); if (equipment !== "swordsman") shield("heater"); } break;
    case "guard": torsoShell(STEEL, 1.06, 1.06); tabard(0.5); belt(GOLD); pauldrons(STEEL); helmet("great"); sword(); shield("heater"); break;
    case "militia":
      torsoShell("#7a6040"); put(new THREE.BoxGeometry(0.07, 0.55, 0.3), team, "spine.002", { y: 1.3, z: -0.01, rz: 0.6 });
      belt(); helmet("cap"); axe(); shield("round"); break;
    case "berserker":
      torsoShell("#6d4435"); belt(); axe(); axe("L");
      panel(0.24, 0.27, team, skirtSkin, 0.88, 0.135, 0.04); break;
    case "crossbow": torsoShell("#a08a64"); tabard(0.3); belt(); helmet("kettle"); if (equipment === "longbow") longbow(); else crossbow(); break;
    case "mage": torsoShell("#3b3550", 0.95, 0.95); robe(team, GOLD); belt(GOLD); hood(team); staff(equipment === "warlock" ? "#a3c474" : "#bfe6ff"); break;
    case "priest":
      torsoShell("#e6dfcc", 0.95, 0.95); robe("#e6dfcc", GOLD); panel(0.09, 0.55, team, "spine.002", 1.27, 0.145, -0.08);
      belt(GOLD); staff(equipment === "druid" ? "#80a656" : "#ffe9a0"); break;
    case "cutthroat":
      torsoShell("#6e5440", 0.95, 0.95); belt(); hood("#5a4a3e", team); dagger("R"); dagger("L");
      panel(0.22, 0.3, teamDark, skirtSkin, 0.88, 0.135, 0.04); break;
    case "outlawBow": torsoShell("#7a6248", 0.95, 0.95); belt(); hood("#5a4a3e", team); crossbow(); break;
    case "crew":
      torsoShell("#8a6e4c", 0.95, 0.95); belt(); helmet("cap");
      if (equipment === "medic") {
        put(new THREE.BoxGeometry(0.23, 0.25, 0.18), LEATHER, "hips", { x: 0.20, y: 1.02, z: 0.04 });
        put(new THREE.BoxGeometry(0.18, 0.12, 0.04), "#c7b88c", "hips", { x: 0.20, y: 1.06, z: 0.15 });
      } else if (equipment !== "worker") mallet();
      panel(0.26, 0.34, "#5b4632", "spine.001", 1.18, 0.135, -0.03); panel(0.24, 0.45, team, skirtSkin, 0.83, 0.135, 0.04); break;
    case "lancer": torsoShell(STEEL, 1.04, 1.04); tabard(0.3); belt(GOLD); pauldrons(STEEL); helmet("great"); lance(); shield("heater"); break;
    case "rider": torsoShell("#7a6040"); tabard(0.28); belt(); pauldrons(IRON); helmet("kettle"); sword(); shield("round"); break;
    case "bowrider": torsoShell("#a08a64"); tabard(0.25); belt(); helmet("cap"); crossbow(); break;
    case "outlawRider": torsoShell("#6e5440", 0.95, 0.95); belt(); hood("#5a4a3e", team); sword(); break;
  }
  return out;
}

/** The merged, coloured geometry of one outfit in one army colour (cached). */
export function kitModel(kit: Kit, v: Variant, color: string): KitModel {
  const key = `${v}:${color}`;
  const hit = kit.cache.get(key);
  if (hit) return hit;
  const geometry = mergeGeometries([paintBody(kit, OUTFIT[v]), ...gear(kit, v, new THREE.Color(color))])!;
  const m = { geometry, bones: kit.bones, clips: kit.clips };
  kit.cache.set(key, m);
  return m;
}

/** Sampling of the baked bones: two frames and the blend between them, per instance. */
const SKIN_GLSL = /* glsl */ `
uniform sampler2D kitBones;
attribute vec3 kitAnim;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
mat4 kitBone(float frame, float b) {
  int x = int(b + 0.5) * 4, y = int(frame + 0.5);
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
    .replace("#include <common>", `#include <common>\n${SKIN_GLSL}`)
    .replace("#include <begin_vertex>", "vec3 transformed = (kitSkin() * vec4(position, 1.0)).xyz;");
  if (normals) shader.vertexShader = shader.vertexShader
    .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(mat3(kitSkin()) * normal);");
}

/** An InstancedMesh of one outfit, with an animation frame per instance. */
export function kitMesh(model: KitModel, count: number) {
  const geo = model.geometry.clone();
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("kitAnim", anim);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12, flatShading: true });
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
export function setFrame(model: KitModel, anim: THREE.InstancedBufferAttribute, n: number, clip: string, t: number, loop = true) {
  const c = model.clips[clip];
  const last = c.frames - 1;
  let f = t * FPS;
  f = loop ? ((f % last) + last) % last : Math.max(0, Math.min(last, f));
  const a = Math.floor(f), b = Math.min(last, a + 1);
  anim.setXYZ(n, c.start + a, c.start + b, f - a);
}
