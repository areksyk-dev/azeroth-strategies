import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FPS, OUTFIT, gear, paintBody, prep, type Kit, type KitModel, type Variant } from "./kit";

/**
 * Riders: the mannequin sitting on a horse, both in ONE skeleton (the rider's bones first, then
 * the horse's), so a whole cavalryman is one instance with one animation frame and the rider
 * moves with the horse's back exactly.
 *
 * The horse and its walk, idle and death clips are Quaternius' CC0 "Lowpoly Animated Farm Animal
 * Pack" (public/assets/units/CREDITS.md). The riding pose is built here: the legs come from the
 * mannequin's sitting clip, spread over the horse, the arms and body from its fighting clips.
 */

export type CavClip = "idle" | "walk" | "strike" | "shoot" | "aim" | "die";

export interface Cav {
  /** Horse body: position, normal, color, skinIndex (already offset past the rider's bones), skinWeight. */
  horse: THREE.BufferGeometry;
  bones: THREE.DataTexture;
  clips: KitModel["clips"];
  /** A horse bone's index in the combined skeleton, and the size of the horse's back. */
  hJoint: (name: string) => number;
  back: { y: number; z: number; halfWidth: number; length: number };
  /** From metres (the horse standing at the origin) back to the pack's own units, where its bones bind. */
  toRaw: THREE.Matrix4;
  cache: Map<string, KitModel>;
}

const url = (f: string) => `${import.meta.env.BASE_URL}assets/units/${f}`;
/** Tracks of these mannequin bones come from the sitting clip; the rest from the action. */
const LOWER = /^(root|DEF-?hips|DEF-?thigh|DEF-?shin|DEF-?foot|DEF-?toe)/i;

let loading: Promise<Cav> | null = null;
export function loadCav(kit: Kit): Promise<Cav> {
  if (loading) return loading;
  loading = new GLTFLoader().loadAsync(url("animals/horse.glb")).then((gltf) => {
    const horse = gltf.scene;
    const meshes: THREE.SkinnedMesh[] = [];
    horse.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const hsk = meshes[0].skeleton;
    const nr = kit.src.skeleton.bones.length, nh = hsk.bones.length;
    const hIndex = (name: string) => {
      const i = hsk.bones.findIndex((b) => b.name === name);
      if (i < 0) throw new Error(`no horse bone ${name}`);
      return i;
    };

    // Size and heading: the model is about 7 units tall; a riding horse is ~2.1 m to the ears.
    horse.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const raw = meshes.map((m) => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.bindMatrix));
    raw.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox!); });
    const scale = 2.1 / (box.max.y - box.min.y);
    // Which way does the head point? The highest vertices are the head.
    let headZ = 0, cnt = 0;
    raw.forEach((g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > box.max.y - (box.max.y - box.min.y) * 0.08) { headZ += p.getZ(i); cnt++; } });
    const flip = headZ / Math.max(1, cnt) < (box.min.z + box.max.z) / 2;
    const fix = new THREE.Group();
    fix.add(horse);
    horse.scale.setScalar(scale);
    horse.rotation.y = flip ? Math.PI : 0;
    horse.position.y = -box.min.y * scale;
    fix.updateMatrixWorld(true);

    // The horse geometry in world (metres), its bones offset past the rider's.
    const remap = (m: THREE.SkinnedMesh) => m.skeleton.bones.map((b) => hsk.bones.indexOf(b) >= 0 ? hsk.bones.indexOf(b) : hIndex(b.name));
    // Skinned like the mannequin: vertex = bone world x bone inverse x (bind matrix x vertex). The bones'
    // world matrices now carry the scale and heading, so the stored geometry stays as loaded.
    const geos = meshes.map((m, mi) => {
      const g = raw[mi];
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "skinIndex", "skinWeight", "color"].includes(k)) g.deleteAttribute(k);
      const map = remap(m);
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight as THREE.BufferAttribute;
      const norm = sw.normalized ? (sw.array instanceof Uint8Array ? 255 : 65535) : 1;
      g.setAttribute("skinIndex", new THREE.BufferAttribute(Float32Array.from(si.array as ArrayLike<number>, (j) => nr + map[j]), 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(Float32Array.from(sw.array as ArrayLike<number>, (v) => v / norm), 4));
      // The pack colours a horse by material: the lighter one is the coat, the darker mane and hooves.
      // Keep only which is which (1 = coat); each outfit paints its own coat.
      const lum = (mm: THREE.SkinnedMesh) => (mm.material as THREE.MeshStandardMaterial).color.getHSL({ h: 0, s: 0, l: 0 }).l;
      const coat = lum(m) >= Math.max(...meshes.map(lum)) ? 1 : 0;
      g.deleteAttribute("color");
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(coat), 3));
      return g;
    });
    const horseGeo = mergeGeometries(geos)!;
    // The horse at rest in metres, for measuring.
    const placed = horseGeo.clone().applyMatrix4(horse.matrixWorld);
    placed.computeBoundingBox();
    const hb = placed.boundingBox!;

    // The saddle: the top of the back at the middle of the body.
    const midZ = (hb.min.z + hb.max.z) / 2 - (flip ? -1 : 1) * 0.08;
    let topY = 0, halfW = 0;
    const pos = placed.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - midZ) < 0.15) { if (Math.abs(pos.getX(i)) < 0.08) topY = Math.max(topY, pos.getY(i)); halfW = Math.max(halfW, Math.abs(pos.getX(i))); }
    }
    const seatBone = ["Back", "Torso", "Body"].map((n) => hsk.bones.find((b) => b.name === n)).find(Boolean)!;
    const seatRestInv = seatBone.matrixWorld.clone().invert();

    // The rider: a sitting clip for the legs, spread astride; an action clip for the rest.
    const rider = kit.src.scene, rsk = kit.src.skeleton;
    const anim = (n: string) => kit.src.animations.find((a) => a.name === n)!;
    const pinned = (c: THREE.AnimationClip) => c.tracks.filter((t) => !/^root\.position/.test(t.name));
    const combo = (upper: string) => {
      const lower = pinned(anim("Sitting_Idle_Loop")).filter((t) => LOWER.test(t.name.split(".")[0]));
      const top = pinned(anim(upper)).filter((t) => !LOWER.test(t.name.split(".")[0]));
      return new THREE.AnimationClip(upper, anim(upper).duration, [...lower, ...top]);
    };
    const bone = (n: string) => rsk.bones[rsk.bones.findIndex((b) => b.name.replace(/[^a-z0-9]/gi, "").toLowerCase() === `def${n}`.replace(/[^a-z0-9]/gi, "").toLowerCase())];
    const thighL = bone("thigh.L"), thighR = bone("thigh.R"), hips = bone("hips"), spine = bone("spine.001");
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion();
    /** Turns a bone in world space (pitch about x, then yaw about y). */
    const astride = (b: THREE.Bone, yaw: number, pitch: number) => {
      b.parent!.updateWorldMatrix(true, false);
      b.updateWorldMatrix(false, false);
      b.getWorldQuaternion(qb);
      qa.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch));
      b.parent!.getWorldQuaternion(qp);
      b.quaternion.copy(qp.invert().multiply(qa).multiply(qb));
    };
    const rMixer = new THREE.AnimationMixer(rider), hMixer = new THREE.AnimationMixer(horse);
    // Bones a clip leaves alone would keep the turn of the frame before: start each frame from the bind pose.
    rsk.pose();
    const bind = rsk.bones.map((b) => b.quaternion.clone());
    const reset = () => rsk.bones.forEach((b, i) => b.quaternion.copy(bind[i]));
    const rest = new THREE.Vector3();
    // Where the sitting hips sit (first frame), to put them on the saddle.
    {
      const a = rMixer.clipAction(combo("Sword_Idle"));
      a.play(); a.time = 0; reset(); rMixer.update(0);
      astride(thighL, 0.5, 0.55); astride(thighR, -0.5, 0.55); astride(spine, 0, -0.3);
      rider.updateMatrixWorld(true);
      rest.setFromMatrixPosition(hips.matrixWorld);
      a.stop();
    }
    const place = new THREE.Matrix4().makeTranslation(-rest.x, topY + 0.1 - rest.y, midZ - rest.z);

    const list: { c: CavClip; horse: string; rider: string; seconds?: number }[] = [
      { c: "idle", horse: "Idle", rider: "Sword_Idle" },
      { c: "walk", horse: "Walk", rider: "Sword_Idle" },
      { c: "strike", horse: "Idle", rider: "Sword_Attack", seconds: anim("Sword_Attack").duration },
      { c: "shoot", horse: "Idle", rider: "Pistol_Shoot", seconds: anim("Pistol_Shoot").duration },
      { c: "aim", horse: "Idle", rider: "Pistol_Aim_Neutral", seconds: 2 },
      { c: "die", horse: "Death", rider: "Hit_Chest" },
    ];
    const hClip = (n: string) => gltf.animations.find((a) => a.name === n) ?? gltf.animations[0];
    const nb = nr + nh;
    const frames = list.map((l) => Math.max(2, Math.round((l.seconds ?? hClip(l.horse).duration) * FPS) + 1));
    const total = frames.reduce((a, b) => a + b, 0);
    const data = new Float32Array(nb * 4 * total * 4);
    const clips: KitModel["clips"] = {};
    const bm = new THREE.Matrix4(), seat = new THREE.Matrix4();
    let row = 0;
    list.forEach((l, li) => {
      const hc = hClip(l.horse), rc = combo(l.rider);
      const ha = hMixer.clipAction(hc), ra = rMixer.clipAction(rc);
      ha.reset().play(); ra.reset().play();
      clips[l.c] = { start: row, frames: frames[li], seconds: (frames[li] - 1) / FPS };
      for (let f = 0; f < frames[li]; f++) {
        const t = f / FPS;
        ha.time = l.c === "die" ? Math.min(hc.duration, t) : t % hc.duration;
        ra.time = l.c === "die" ? Math.min(rc.duration, t) : t % rc.duration;
        hMixer.update(0); reset(); rMixer.update(0);
        astride(thighL, 0.5, 0.55); astride(thighR, -0.5, 0.55); astride(spine, 0, -0.3);
        fix.updateMatrixWorld(true); rider.updateMatrixWorld(true);
        // The rider rides on the horse's back bone.
        seat.multiplyMatrices(seatBone.matrixWorld, seatRestInv).multiply(place);
        for (let b = 0; b < nr; b++) {
          bm.multiplyMatrices(seat, rsk.bones[b].matrixWorld).multiply(rsk.boneInverses[b]);
          data.set(bm.elements, (row * nb * 4 + b * 4) * 4);
        }
        for (let b = 0; b < nh; b++) {
          bm.multiplyMatrices(hsk.bones[b].matrixWorld, hsk.boneInverses[b]);
          data.set(bm.elements, (row * nb * 4 + (nr + b) * 4) * 4);
        }
        row++;
      }
      ha.stop(); ra.stop();
    });
    // Leave the mannequin standing as it was.
    rMixer.stopAllAction();
    rsk.pose();
    const bones = new THREE.DataTexture(data, nb * 4, total, THREE.RGBAFormat, THREE.FloatType);
    bones.needsUpdate = true;
    console.info("[cavalry] horse scale", scale.toFixed(3), "flip", flip, "back", topY.toFixed(2), midZ.toFixed(2), halfW.toFixed(2), "seat bone", seatBone.name, "bones", hsk.bones.map((b) => b.name).join(","));
    return { horse: horseGeo, bones, clips, hJoint: (n: string) => nr + hIndex(n), back: { y: topY, z: midZ, halfWidth: halfW, length: hb.max.z - hb.min.z }, toRaw: horse.matrixWorld.clone().invert(), cache: new Map() };
  });
  return loading;
}

const LEATHER = "#4a3423", GOLD = "#c8a24a", IRON = "#6c7177";
const COAT: Partial<Record<Variant, string>> = { lancer: "#8d867e", rider: "#7d5236", bowrider: "#a06a3c", outlawRider: "#4a382c" };

/** One mounted outfit in one army colour: rider, horse and its tack (cached). */
export function cavModel(kit: Kit, cav: Cav, v: Variant, color: string): KitModel {
  const key = `${v}:${color}`;
  const hit = cav.cache.get(key);
  if (hit) return hit;
  const team = new THREE.Color(color);
  const horse = cav.horse.clone();
  const coat = new THREE.Color(COAT[v]), mane = new THREE.Color(COAT[v]).multiplyScalar(0.35);
  const col = horse.attributes.color;
  for (let i = 0; i < col.count; i++) { const c = col.getX(i) > 0.5 ? coat : mane; col.setXYZ(i, c.r, c.g, c.b); }
  const parts = [paintBody(kit, OUTFIT[v]), ...gear(kit, v, team), horse];
  const { y, z, halfWidth: w } = cav.back;
  const body = cav.hJoint(["Back", "Torso", "Body"].find((n) => { try { cav.hJoint(n); return true; } catch { return false; } })!);
  const on = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, x: number, gy: number, gz: number, rz = 0) => {
    g.rotateZ(rz); g.translate(x, gy, gz); g.applyMatrix4(cav.toRaw);
    parts.push(prep(g, c, () => [[body, 1]]));
  };
  // Saddle and saddle cloth.
  on(new THREE.BoxGeometry(w * 1.3, 0.08, 0.55), LEATHER, 0, y + 0.02, z);
  on(new THREE.BoxGeometry(0.2, 0.12, 0.08), LEATHER, 0, y + 0.08, z + 0.27);
  const heavy = v === "lancer";
  const drop = heavy ? 0.55 : 0.32, len = heavy ? 1.5 : 0.75;
  for (const s of [-1, 1]) {
    on(new THREE.BoxGeometry(0.03, drop, len, 1, 2, 3), team, s * (w + 0.02), y - drop / 2 + 0.02, z - (heavy ? 0.1 : 0), s * 0.06);
    on(new THREE.BoxGeometry(0.035, 0.04, len), heavy ? GOLD : IRON, s * (w + 0.035), y - drop + 0.03, z - (heavy ? 0.1 : 0), s * 0.06);
  }
  if (heavy) on(new THREE.BoxGeometry(w * 2 + 0.06, 0.03, len), team, 0, y + 0.005, z - 0.1);
  const geometry = mergeGeometries(parts)!;
  const m = { geometry, bones: cav.bones, clips: cav.clips };
  cav.cache.set(key, m);
  return m;
}
