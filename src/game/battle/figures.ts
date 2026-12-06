import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../../core/data/types";
import { profileOf } from "../../core/battle/profiles";

/**
 * Low-poly soldiers built from separate limbs, so they can walk, strike, shoot, cast and fall.
 * Units are metres; a soldier is about 1.8 m tall and faces +z. All shapes are original.
 *
 * Every part hangs from a joint. Each frame the view poses the joints of every soldier
 * (see `posePose`) and writes one matrix per part into an InstancedMesh per part.
 */
export type Look = "foot" | "bow" | "cav" | "priest" | "mage" | "crew";

export function lookOf(c: CompanyDef): Look {
  const p = profileOf(c);
  if (c.role === "cavalry") return "cav";
  if (c.role === "siege") return "crew";
  if (p.magic) return "mage";
  if (c.role === "support") return "priest";
  if (c.role === "ranged") return "bow";
  return "foot";
}

export type Joint = "torso" | "head" | "armL" | "armR" | "handL" | "handR" | "legL" | "legR" | "horse" | "neck" | "hFL" | "hFR" | "hBL" | "hBR";
/** How a part is coloured: the army colour (per instance), fixed colours, or a glowing spell. */
export type Paint = "cloth" | "fixed" | "glow";
export interface PartDef { joint: Joint; geo: THREE.BufferGeometry; paint: Paint }

const C = {
  skin: "#c99a74", steel: "#9fa2a5", darkSteel: "#6f7275", wood: "#6a4a2c", leather: "#4e3522", trousers: "#3b342c", boot: "#2a221b",
  horse: "#5e4532", horseDark: "#3a2b20", mane: "#241a12", gold: "#d3ab4f", white: "#ffffff", orb: "#bfe3ff", hat: "#2d2742", hood: "#4a4a32",
};

function paint(geo: THREE.BufferGeometry, color: string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute("uv");
  return g;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const merge = (...gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!;

// Body sizes (metres).
export const LEG = 0.86, TORSO = 0.6, ARM = 0.62, SHOULDER = 0.24, HIP = 0.11;

function torso(robe = false) {
  const chest = at(paint(new THREE.CylinderGeometry(0.22, 0.17, TORSO, 6), C.white), 0, TORSO / 2, 0, 0, 0, 0, 1, 1, 0.66);
  const belt = at(paint(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 6), C.leather), 0, 0.05, 0, 0, 0, 0, 1, 1, 0.7);
  if (!robe) return { cloth: chest, fixed: belt };
  const skirt = at(paint(new THREE.CylinderGeometry(0.18, 0.34, LEG, 7), C.white), 0, -LEG / 2 + 0.02, 0, 0, 0, 0, 1, 1, 0.8);
  return { cloth: merge(chest, skirt), fixed: belt };
}
function leg() {
  const thigh = at(paint(new THREE.CylinderGeometry(0.075, 0.06, LEG - 0.12, 5), C.trousers), 0, -(LEG - 0.12) / 2, 0);
  const boot = at(paint(new THREE.BoxGeometry(0.12, 0.13, 0.24), C.boot), 0, -LEG + 0.06, 0.04);
  return merge(thigh, boot);
}
function arm() {
  const sleeve = at(paint(new THREE.CylinderGeometry(0.06, 0.05, ARM, 5), C.white), 0, -ARM / 2, 0);
  return sleeve;
}
function hand() { return at(paint(new THREE.SphereGeometry(0.05, 5, 3), C.skin), 0, 0, 0); }
function head() { return at(paint(new THREE.SphereGeometry(0.12, 7, 5), C.skin), 0, 0.12, 0, 0, 0, 0, 1, 1.12, 1); }

/** Parts of one look, each tied to a joint. */
export function rigParts(look: Look): PartDef[] {
  const parts: PartDef[] = [];
  const add = (joint: Joint, geo: THREE.BufferGeometry, p: Paint = "fixed") => parts.push({ joint, geo, paint: p });
  const robe = look === "priest" || look === "mage";
  const t = torso(robe);
  add("torso", t.cloth, "cloth");
  add("torso", t.fixed);
  add("head", head());
  if (!robe) { add("legL", leg()); add("legR", leg()); }
  else { add("legL", at(paint(new THREE.BoxGeometry(0.12, 0.1, 0.22), C.boot), 0, -LEG + 0.05, 0.05)); add("legR", at(paint(new THREE.BoxGeometry(0.12, 0.1, 0.22), C.boot), 0, -LEG + 0.05, 0.05)); }
  add("armL", arm(), "cloth");
  add("armR", arm(), "cloth");
  add("handL", hand());
  add("handR", hand());
  switch (look) {
    case "foot":
      // Kettle helmet, mail shoulders, spear and kite shield.
      add("head", merge(
        at(paint(new THREE.SphereGeometry(0.14, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), C.steel), 0, 0.17, 0),
        at(paint(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 9), C.steel), 0, 0.17, 0)));
      add("torso", at(paint(new THREE.CylinderGeometry(0.25, 0.23, 0.14, 6), C.darkSteel), 0, TORSO - 0.06, 0, 0, 0, 0, 1, 1, 0.7));
      add("handR", merge(
        at(paint(new THREE.CylinderGeometry(0.022, 0.022, 2.3, 4), C.wood), 0, 0.4, 0),
        at(paint(new THREE.ConeGeometry(0.05, 0.25, 4), C.steel), 0, 1.65, 0)));
      add("handL", merge(
        at(paint(new THREE.BoxGeometry(0.05, 0.78, 0.5), C.white), 0.05, -0.05, 0.08),
        at(paint(new THREE.BoxGeometry(0.06, 0.08, 0.52), C.gold), 0.05, 0.3, 0.08)), "cloth");
      break;
    case "bow":
      add("head", at(paint(new THREE.ConeGeometry(0.17, 0.34, 6), C.hood), 0, 0.22, -0.02));
      add("torso", at(paint(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 5), C.leather), 0.08, TORSO * 0.55, -0.16, 0.35, 0, 0.3));
      add("handL", at(paint(new THREE.TorusGeometry(0.62, 0.018, 3, 10, Math.PI * 0.9), C.wood), 0, 0, 0.02, 0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05));
      break;
    case "cav":
      add("head", merge(
        at(paint(new THREE.CylinderGeometry(0.13, 0.14, 0.24, 7), C.steel), 0, 0.18, 0),
        at(paint(new THREE.ConeGeometry(0.03, 0.18, 4), C.gold), 0, 0.38, 0)));
      add("handR", merge(
        at(paint(new THREE.CylinderGeometry(0.025, 0.03, 3.2, 4), C.wood), 0, 0.4, 0),
        at(paint(new THREE.ConeGeometry(0.05, 0.3, 4), C.steel), 0, 2.1, 0)));
      add("horse", merge(
        at(paint(new THREE.CylinderGeometry(0.3, 0.28, 1.55, 7), C.horse), 0, 0, 0, Math.PI / 2),
        at(paint(new THREE.BoxGeometry(0.66, 0.1, 0.9), C.leather), 0, 0.27, -0.05)), "fixed");
      add("horse", at(paint(new THREE.BoxGeometry(0.64, 0.42, 1.0), C.white), 0, 0.1, -0.1), "cloth");
      add("neck", merge(
        at(paint(new THREE.CylinderGeometry(0.13, 0.19, 0.8, 6), C.horse), 0, 0.3, 0),
        at(paint(new THREE.BoxGeometry(0.2, 0.22, 0.55), C.horse), 0, 0.68, 0.2),
        at(paint(new THREE.BoxGeometry(0.05, 0.5, 0.12), C.mane), 0, 0.35, -0.12)));
      for (const j of ["hFL", "hFR", "hBL", "hBR"] as Joint[]) add(j, merge(
        at(paint(new THREE.CylinderGeometry(0.06, 0.045, 0.95, 5), C.horse), 0, -0.47, 0),
        at(paint(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 5), C.horseDark), 0, -0.93, 0)));
      break;
    case "priest":
      add("head", at(paint(new THREE.ConeGeometry(0.12, 0.3, 4), C.gold), 0, 0.3, 0));
      add("handR", merge(
        at(paint(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 4), C.wood), 0, 0.3, 0),
        at(paint(new THREE.OctahedronGeometry(0.09, 0), C.gold), 0, 1.3, 0)));
      break;
    case "mage":
      add("head", merge(
        at(paint(new THREE.ConeGeometry(0.16, 0.5, 7), C.hat), 0, 0.42, -0.03, -0.15),
        at(paint(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 9), C.hat), 0, 0.2, 0)));
      add("handR", at(paint(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 4), C.wood), 0, 0.3, 0));
      add("handR", at(paint(new THREE.IcosahedronGeometry(0.09, 0), C.orb), 0, 1.24, 0), "glow");
      break;
    case "crew":
      add("head", at(paint(new THREE.SphereGeometry(0.135, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), C.leather), 0, 0.16, 0));
      add("handR", merge(
        at(paint(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), C.wood), 0, 0.1, 0),
        at(paint(new THREE.BoxGeometry(0.1, 0.1, 0.2), C.darkSteel), 0, 0.38, 0)));
      break;
  }
  return parts;
}

/** A ballista for an engine crew: one per company. */
export function engineGeometry() {
  return merge(
    at(paint(new THREE.BoxGeometry(0.4, 0.4, 3.0), C.wood), 0, 0.95, 0.2),
    at(paint(new THREE.BoxGeometry(2.8, 0.16, 0.2), C.wood), 0, 1.25, 1.3),
    at(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 10), C.horseDark), -0.9, 0.4, -0.8, 0, 0, Math.PI / 2),
    at(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 10), C.horseDark), 0.9, 0.4, -0.8, 0, 0, Math.PI / 2),
    at(paint(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 4), C.steel), 0, 1.4, 1.0, Math.PI / 2),
  );
}

/** What a soldier is doing this frame. */
export type Action = "idle" | "walk" | "run" | "strike" | "shoot" | "cast" | "bless";

export interface PoseInput {
  look: Look;
  action: Action;
  /** Seconds, with a per-soldier offset so a company never moves in lockstep. */
  time: number;
  /** 0..1 progress of a volley or strike that the replay asked for (shots), or -1. */
  cue: number;
}

const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const jm = (out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  out.multiplyMatrices(parent, new THREE.Matrix4().compose(tmpV.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz, "YXZ")), ONE));

export type Pose = Record<Joint, THREE.Matrix4>;
export const newPose = (): Pose => ({
  torso: new THREE.Matrix4(), head: new THREE.Matrix4(), armL: new THREE.Matrix4(), armR: new THREE.Matrix4(), handL: new THREE.Matrix4(), handR: new THREE.Matrix4(),
  legL: new THREE.Matrix4(), legR: new THREE.Matrix4(), horse: new THREE.Matrix4(), neck: new THREE.Matrix4(), hFL: new THREE.Matrix4(), hFR: new THREE.Matrix4(), hBL: new THREE.Matrix4(), hBR: new THREE.Matrix4(),
});

/** Poses every joint of one soldier relative to `root` (feet on the ground, facing +z). */
export function posePose(pose: Pose, root: THREE.Matrix4, p: PoseInput) {
  const { look, action, time } = p;
  const mounted = look === "cav";
  const walkF = action === "run" ? 9 : 6;
  const moving = action === "walk" || action === "run";
  const s = Math.sin(time * walkF), c = Math.cos(time * walkF);
  let legL = 0, legR = 0, armL = 0.1, armR = 0.1, armLz = 0.08, armRz = -0.08, lean = 0, bob = 0, handR = 0, handL = 0, twist = 0;
  if (moving) {
    const amp = action === "run" ? 0.75 : 0.5;
    legL = s * amp; legR = -s * amp; armL = -s * 0.45; armR = s * 0.45; bob = Math.abs(c) * 0.06; lean = action === "run" ? 0.18 : 0.05;
  } else {
    bob = Math.sin(time * 1.7) * 0.008;
  }
  // Weapons: held, struck, drawn.
  if (look === "foot" || look === "crew" || look === "cav") {
    if (!moving) { armR = -0.55; handR = 0.55; armL = -0.5; armLz = 0.25; }
    else { armR = -0.3 + s * 0.15; handR = 0.4; armL = -0.4; }
  }
  if (look === "bow" && !moving) { armL = -0.25; handL = 0; }
  if (action === "strike") {
    const k = (time * 1.3) % 1;
    const wind = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
    if (look === "foot" || look === "cav") {
      // Spear thrust: draw back, then drive forward.
      armR = -0.6 - wind * 0.9; handR = 1.1 - wind * 0.4; lean = 0.08 + (1 - wind) * 0.14; twist = (1 - wind) * 0.25;
      armL = -0.9; armLz = 0.35;
    } else {
      armR = -2.4 * wind - 0.3; handR = 0.3; lean = 0.15; armL = -0.6;
    }
    legL = 0.35; legR = -0.25;
  }
  if (action === "shoot") {
    // Bow up, string drawn to the cheek, then released.
    const k = p.cue >= 0 ? p.cue : (time * 0.45) % 1;
    const draw = k < 0.75 ? k / 0.75 : 0;
    armL = -1.5; armLz = 0.05; handL = 0;
    armR = -1.45 + draw * 0.1; armRz = -0.2 - draw * 0.35; handR = 0;
    twist = 0.35; legL = 0.25; legR = -0.2;
  }
  if (action === "cast") {
    const k = Math.sin(time * 3) * 0.15;
    armR = -2.3 + k; handR = -0.2; armL = -2.0 - k; armLz = 0.4; lean = -0.05;
  }
  if (action === "bless") {
    armR = -1.9; handR = 0.2; armL = -0.6 + Math.sin(time * 2) * 0.2;
  }
  const hipY = mounted ? 1.45 : LEG;
  const base = new THREE.Matrix4().copy(root);
  if (mounted) {
    // Horse first: gallop when moving, shuffle when fighting.
    const g = moving ? Math.sin(time * 10) : action === "strike" ? Math.sin(time * 4) * 0.3 : 0;
    jm(pose.horse, base, 0, 1.08 + (moving ? Math.abs(Math.cos(time * 10)) * 0.07 : 0), 0, g * 0.05);
    jm(pose.neck, pose.horse, 0, 0.15, 0.7, 0.55 + g * 0.1);
    jm(pose.hFL, pose.horse, -0.18, -0.15, 0.6, g * 0.7);
    jm(pose.hFR, pose.horse, 0.18, -0.15, 0.6, -g * 0.7 * 0.8);
    jm(pose.hBL, pose.horse, -0.18, -0.15, -0.6, -g * 0.6);
    jm(pose.hBR, pose.horse, 0.18, -0.15, -0.6, g * 0.6 * 0.8);
    legL = -1.2; legR = -1.2;
  }
  const hip = jm(new THREE.Matrix4(), base, 0, hipY + bob, mounted ? -0.1 : 0, 0, twist * 0.3, 0);
  jm(pose.legL, hip, -HIP, 0, 0, legL, 0, mounted ? -0.35 : 0);
  jm(pose.legR, hip, HIP, 0, 0, legR, 0, mounted ? 0.35 : 0);
  jm(pose.torso, hip, 0, 0.02, 0, lean, twist, 0);
  jm(pose.head, pose.torso, 0, TORSO + 0.03, 0);
  jm(pose.armL, pose.torso, -SHOULDER, TORSO - 0.07, 0, armL, 0, armLz);
  jm(pose.armR, pose.torso, SHOULDER, TORSO - 0.07, 0, armR, 0, armRz);
  jm(pose.handL, pose.armL, 0, -ARM, 0, handL);
  jm(pose.handR, pose.armR, 0, -ARM, 0, handR);
}

/** Side-by-side spacing of a company's soldiers, metres. */
export const formationSpacing = (look: Look) => (look === "cav" ? 1.5 : look === "priest" || look === "mage" ? 1.3 : 1.05);

/** Formation slots of a company (local x to the right, z backwards), in metres. `maxCols` narrows it (bridges, gaps). */
export function formation(look: Look, n: number, maxCols = Infinity): [number, number][] {
  const cols = Math.max(1, Math.min(maxCols, look === "cav" ? Math.min(8, n) : Math.max(4, Math.ceil(Math.sqrt(n * 1.8)))));
  const sx = formationSpacing(look);
  const sz = look === "cav" ? 2.6 : 1.15;
  const rows = Math.ceil(n / cols);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = r === rows - 1 ? n - r * cols : cols;
    out.push([(c - (inRow - 1) / 2) * sx, (r - (rows - 1) / 2) * sz]);
  }
  return out;
}
