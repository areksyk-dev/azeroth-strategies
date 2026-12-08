import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../../core/data/types";

/**
 * Siege engines, built from simple shapes of our own (metres, facing +z, standing on y = 0).
 * A company of crew serves one or two engines; moving parts (a trebuchet's arm) are separate
 * pieces so the view can swing them when the replay fires a shot.
 */
export type EngineKind = "ballista" | "trebuchet" | "cannon" | "mortar";

export function engineKind(c: CompanyDef): EngineKind {
  if (/trebuchet|catapult/.test(c.id)) return "trebuchet";
  if (/mortar/.test(c.id)) return "mortar";
  if (/gun|cannon|bombard/.test(c.id)) return "cannon";
  return "ballista";
}
/** How many engines a company serves. */
export const enginesPerCompany = (k: EngineKind) => (k === "trebuchet" ? 1 : 2);
/** Engine spacing side by side, and how far in front of the crew's centre they stand. */
export const engineGap = (k: EngineKind) => (k === "trebuchet" ? 0 : k === "mortar" ? 2.6 : 3.4);
export const engineAhead = (k: EngineKind) => (k === "trebuchet" ? 4.5 : 3);

const WOOD = "#6d4a2c", DARK = "#3e2c1c", IRON = "#55595e", BRONZE = "#a8783a", ROPE = "#b8a27a";

function paint(geo: THREE.BufferGeometry, color: string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute("uv");
  return g;
}
const at = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  paint(g, color).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
/** A beam from a to b. */
function beam(a: [number, number, number], b: [number, number, number], w: number, color: string) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = paint(new THREE.BoxGeometry(w, len, w), color);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
function wheel(x: number, y: number, z: number, r: number) {
  const parts = [at(new THREE.CylinderGeometry(r, r, 0.12, 14), DARK, x, y, z, 0, 0, Math.PI / 2),
    at(new THREE.CylinderGeometry(r * 0.25, r * 0.25, 0.2, 8), IRON, x, y, z, 0, 0, Math.PI / 2)];
  for (let i = 0; i < 4; i++) parts.push(at(new THREE.BoxGeometry(0.05, r * 1.9, 0.06), WOOD, x + Math.sign(x) * 0.03, y, z, (i * Math.PI) / 4, 0, 0));
  parts.push(at(new THREE.TorusGeometry(r, 0.035, 4, 16), IRON, x, y, z, 0, Math.PI / 2, 0));
  return parts;
}
const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!;

export interface EngineModel {
  base: THREE.BufferGeometry;
  /** A part that swings about a pivot (local x axis), and its angle at rest and when loosed. */
  arm?: { geo: THREE.BufferGeometry; pivot: [number, number, number]; rest: number; fired: number };
}

export function engineModel(kind: EngineKind): EngineModel {
  switch (kind) {
    case "ballista": {
      const tilt = -0.08;
      const parts = [
        // Trestle and stock.
        beam([-0.7, 0, -0.6], [0, 1.0, -0.2], 0.12, WOOD), beam([0.7, 0, -0.6], [0, 1.0, -0.2], 0.12, WOOD),
        beam([-0.6, 0, 0.7], [0, 1.0, 0.2], 0.12, WOOD), beam([0.6, 0, 0.7], [0, 1.0, 0.2], 0.12, WOOD),
        at(new THREE.BoxGeometry(0.32, 0.22, 2.8), WOOD, 0, 1.15, 0.1, tilt),
        at(new THREE.BoxGeometry(0.1, 0.06, 2.6), DARK, 0, 1.28, 0.1, tilt),
        // Bow arms and torsion bundles.
        at(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), ROPE, -0.3, 1.2, 1.25), at(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), ROPE, 0.3, 1.2, 1.25),
        at(new THREE.BoxGeometry(0.9, 0.08, 0.5), DARK, 0, 1.47, 1.25), at(new THREE.BoxGeometry(0.9, 0.08, 0.5), DARK, 0, 0.93, 1.25),
        beam([-0.35, 1.22, 1.25], [-1.35, 1.24, 0.75], 0.08, WOOD), beam([0.35, 1.22, 1.25], [1.35, 1.24, 0.75], 0.08, WOOD),
        beam([-1.35, 1.24, 0.75], [0, 1.27, -0.5], 0.015, ROPE), beam([1.35, 1.24, 0.75], [0, 1.27, -0.5], 0.015, ROPE),
        // Bolt and winch.
        at(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 5), WOOD, 0, 1.33, 0.4, Math.PI / 2 + tilt),
        at(new THREE.ConeGeometry(0.06, 0.25, 4), IRON, 0, 1.38, 1.4, Math.PI / 2 + tilt),
        at(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 8), DARK, 0, 1.05, -1.2, 0, 0, Math.PI / 2),
      ];
      return { base: merge(parts) };
    }
    case "trebuchet": {
      const H = 4.2;
      const parts = [
        at(new THREE.BoxGeometry(0.3, 0.3, 5.2), WOOD, -1.0, 0.15, 0), at(new THREE.BoxGeometry(0.3, 0.3, 5.2), WOOD, 1.0, 0.15, 0),
        at(new THREE.BoxGeometry(2.3, 0.25, 0.3), WOOD, 0, 0.15, 2.4), at(new THREE.BoxGeometry(2.3, 0.25, 0.3), WOOD, 0, 0.15, -2.4),
        at(new THREE.BoxGeometry(2.3, 0.25, 0.3), WOOD, 0, 0.15, 0),
      ];
      for (const x of [-1.0, 1.0]) {
        parts.push(beam([x, 0.2, -2.0], [x, H, 0], 0.26, WOOD), beam([x, 0.2, 2.0], [x, H, 0], 0.26, WOOD), beam([x, 0.2, 0], [x, H, 0], 0.22, DARK));
        parts.push(beam([x, 1.6, -1.25], [x, 1.6, 1.25], 0.18, WOOD));
      }
      parts.push(at(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), IRON, 0, H, 0, 0, 0, Math.PI / 2));
      // The trough the sling lies in, and a pile of stones.
      parts.push(at(new THREE.BoxGeometry(0.7, 0.12, 2.6), DARK, 0, 0.35, -1.2));
      for (let i = 0; i < 5; i++) parts.push(at(new THREE.DodecahedronGeometry(0.22, 0), "#8d8a82", -1.6 + (i % 2) * 0.35, 0.2 + Math.floor(i / 3) * 0.25, -2.2 + i * 0.22));
      // The arm: long end with the sling to the rear, the counterweight forward; pivot at the axle.
      const arm = merge([
        at(new THREE.BoxGeometry(0.24, 0.26, 6.2), WOOD, 0, 0, -1.6),
        at(new THREE.BoxGeometry(1.1, 1.0, 1.0), DARK, 0, -0.9, 1.25),
        at(new THREE.BoxGeometry(1.15, 0.12, 1.05), IRON, 0, -0.45, 1.25),
        beam([0, 0, 1.3], [0, -0.45, 1.25], 0.06, IRON),
        beam([0, 0, -4.6], [0, -1.2, -4.4], 0.03, ROPE),
        at(new THREE.SphereGeometry(0.22, 6, 4), "#8d8a82", 0, -1.3, -4.4),
      ]);
      return { base: merge(parts), arm: { geo: arm, pivot: [0, H, 0], rest: -0.62, fired: 2.2 } };
    }
    case "cannon": {
      const parts = [
        // Carriage cheeks, trail and axle.
        at(new THREE.BoxGeometry(0.12, 0.35, 1.4), WOOD, -0.28, 0.72, 0.1, 0.12), at(new THREE.BoxGeometry(0.12, 0.35, 1.4), WOOD, 0.28, 0.72, 0.1, 0.12),
        beam([0, 0.7, -0.4], [0, 0.08, -2.0], 0.24, WOOD),
        at(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), IRON, 0, 0.55, 0.2, 0, 0, Math.PI / 2),
        ...wheel(-0.6, 0.55, 0.2, 0.55), ...wheel(0.6, 0.55, 0.2, 0.55),
        // Bronze barrel with rings and a cascabel.
        at(new THREE.CylinderGeometry(0.15, 0.21, 2.1, 12), BRONZE, 0, 1.0, 0.55, Math.PI / 2 - 0.08),
        at(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 12), BRONZE, 0, 1.08, 1.55, Math.PI / 2 - 0.08),
        at(new THREE.CylinderGeometry(0.23, 0.23, 0.1, 12), BRONZE, 0, 0.94, -0.2, Math.PI / 2 - 0.08),
        at(new THREE.SphereGeometry(0.1, 8, 6), BRONZE, 0, 0.9, -0.55),
        at(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 8), DARK, 0, 1.09, 1.62, Math.PI / 2 - 0.08),
        // Powder keg and shot.
        at(new THREE.CylinderGeometry(0.22, 0.25, 0.55, 10), DARK, 0.9, 0.28, -1.3),
        at(new THREE.SphereGeometry(0.11, 6, 4), "#2c2c2c", -0.8, 0.11, -1.2), at(new THREE.SphereGeometry(0.11, 6, 4), "#2c2c2c", -0.6, 0.11, -1.25),
      ];
      return { base: merge(parts) };
    }
    case "mortar": {
      const parts = [
        at(new THREE.BoxGeometry(1.3, 0.35, 1.4), WOOD, 0, 0.18, 0),
        at(new THREE.BoxGeometry(1.36, 0.06, 0.1), IRON, 0, 0.3, 0.5), at(new THREE.BoxGeometry(1.36, 0.06, 0.1), IRON, 0, 0.3, -0.5),
        at(new THREE.BoxGeometry(0.2, 0.5, 0.6), DARK, -0.5, 0.55, 0), at(new THREE.BoxGeometry(0.2, 0.5, 0.6), DARK, 0.5, 0.55, 0),
        at(new THREE.CylinderGeometry(0.34, 0.4, 1.0, 12), BRONZE, 0, 0.8, 0.15, 0.75),
        at(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 12), BRONZE, 0, 1.12, 0.45, 0.75),
        at(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10), "#1e1a16", 0, 1.17, 0.5, 0.75),
        at(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), IRON, 0, 0.62, 0, 0, 0, Math.PI / 2),
        at(new THREE.CylinderGeometry(0.2, 0.22, 0.45, 10), DARK, -0.9, 0.22, -0.7),
        at(new THREE.SphereGeometry(0.16, 6, 4), "#2c2c2c", 0.85, 0.16, -0.6),
      ];
      return { base: merge(parts) };
    }
  }
}

/** Arm angle and recoil for a shot at progress k (0 = just loosed, 1 = reloaded). */
export function engineMotion(kind: EngineKind, k: number, model: EngineModel) {
  if (k < 0) return { arm: model.arm?.rest ?? 0, recoil: 0 };
  if (kind === "trebuchet" && model.arm) {
    const { rest, fired } = model.arm;
    const swing = k < 0.08 ? (k / 0.08) ** 2 : k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.5);
    return { arm: rest + (fired - rest) * swing, recoil: 0 };
  }
  const kick = k < 0.04 ? k / 0.04 : Math.max(0, 1 - (k - 0.04) / 0.25);
  return { arm: 0, recoil: kind === "ballista" ? kick * 0.08 : kick * 0.45 };
}
