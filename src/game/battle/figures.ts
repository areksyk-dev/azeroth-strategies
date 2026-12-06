import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../../core/data/types";
import { profileOf } from "../../core/battle/profiles";

/**
 * Low-poly miniatures for the battle view. Every figure has two parts: cloth (tinted with the
 * army colour per instance) and gear (skin, steel, wood, horse: fixed vertex colours).
 * Figures face +z.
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

const SKIN = new THREE.Color("#c99a74"), STEEL = new THREE.Color("#a7a9ab"), WOOD = new THREE.Color("#5b3e24"), HORSE = new THREE.Color("#5a4330"), DARK = new THREE.Color("#2b2520"), GOLD = new THREE.Color("#c9a24a");

function part(geo: THREE.BufferGeometry, color: THREE.Color, m: THREE.Matrix4) {
  // Polyhedra come without an index: drop it everywhere so all parts merge.
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(m);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

export interface FigureGeometry { cloth: THREE.BufferGeometry; gear: THREE.BufferGeometry }

const WHITE = new THREE.Color("#ffffff");

export function figureGeometry(look: Look): FigureGeometry {
  const cloth: THREE.BufferGeometry[] = [];
  const gear: THREE.BufferGeometry[] = [];
  const riderY = look === "cav" ? 0.95 : 0;
  if (look === "priest" || look === "mage") {
    cloth.push(part(new THREE.ConeGeometry(0.5, 1.6, 7), WHITE, T(0, 0.8, 0)));
  } else {
    cloth.push(part(new THREE.CylinderGeometry(0.3, 0.4, 1.25, 6), WHITE, T(0, 0.72 + riderY, 0)));
  }
  gear.push(part(new THREE.SphereGeometry(0.24, 6, 4), SKIN, T(0, 1.58 + riderY, 0)));
  switch (look) {
    case "foot":
      gear.push(part(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 6), STEEL, T(0, 1.75, 0)));
      gear.push(part(new THREE.BoxGeometry(0.1, 0.85, 0.65), WOOD, T(-0.38, 0.95, 0.1)));
      gear.push(part(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 4), STEEL, T(0.36, 1.4, 0.25, 0.25)));
      break;
    case "bow":
      gear.push(part(new THREE.TorusGeometry(0.55, 0.04, 3, 8, Math.PI), WOOD, T(0.32, 1.15, 0.3, 0, Math.PI / 2, Math.PI / 2)));
      gear.push(part(new THREE.BoxGeometry(0.3, 0.5, 0.18), WOOD, T(0, 1.1, -0.32)));
      break;
    case "cav":
      gear.push(part(new THREE.BoxGeometry(0.6, 0.7, 1.8), HORSE, T(0, 0.95, 0)));
      gear.push(part(new THREE.BoxGeometry(0.35, 0.65, 0.5), HORSE, T(0, 1.5, 0.95, -0.5)));
      for (const [x, z] of [[-0.22, 0.65], [0.22, 0.65], [-0.22, -0.65], [0.22, -0.65]]) gear.push(part(new THREE.BoxGeometry(0.14, 0.7, 0.14), DARK, T(x, 0.35, z)));
      gear.push(part(new THREE.CylinderGeometry(0.03, 0.03, 3, 4), STEEL, T(0.35, 2.3, 0.7, 0.9)));
      break;
    case "priest":
      gear.push(part(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 4), WOOD, T(0.42, 1.05, 0.1)));
      gear.push(part(new THREE.OctahedronGeometry(0.15, 0), GOLD, T(0.42, 2.15, 0.1)));
      break;
    case "mage":
      gear.push(part(new THREE.ConeGeometry(0.3, 0.75, 6), DARK, T(0, 2.0, 0)));
      gear.push(part(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 4), WOOD, T(0.42, 1.0, 0.1)));
      break;
    case "crew":
      gear.push(part(new THREE.BoxGeometry(0.12, 0.7, 0.7), WOOD, T(-0.36, 0.8, 0.2)));
      break;
  }
  return { cloth: mergeGeometries(cloth)!, gear: mergeGeometries(gear)! };
}

/** A ballista for an engine crew: one per regiment. */
export function engineGeometry() {
  const parts = [
    part(new THREE.BoxGeometry(0.5, 0.5, 3.2), WOOD, T(0, 0.9, 0.2)),
    part(new THREE.BoxGeometry(3.0, 0.2, 0.25), WOOD, T(0, 1.2, 1.4)),
    part(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 8), DARK, T(-0.9, 0.35, -0.8, 0, 0, Math.PI / 2)),
    part(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 8), DARK, T(0.9, 0.35, -0.8, 0, 0, Math.PI / 2)),
    part(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 4), STEEL, T(0, 1.35, 1.0, Math.PI / 2)),
  ];
  return mergeGeometries(parts)!;
}

/** Formation slots of a company (local x to the right, z backwards), in field units. */
export function formation(look: Look, n: number): [number, number][] {
  const cols = look === "cav" ? Math.min(8, n) : Math.max(4, Math.ceil(Math.sqrt(n * 1.6)));
  const sx = look === "cav" ? 1.25 : look === "priest" || look === "mage" ? 1.15 : 0.95;
  const sz = look === "cav" ? 2.3 : 1.0;
  const rows = Math.ceil(n / cols);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = r === rows - 1 ? n - r * cols : cols;
    out.push([(c - (inRow - 1) / 2) * sx, (r - (rows - 1) / 2) * sz]);
  }
  return out;
}
