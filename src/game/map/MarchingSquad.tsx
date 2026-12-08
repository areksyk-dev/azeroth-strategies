import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * An army on the strategic map drawn as a small column of figures that march along the road
 * behind its banner, Stellaris-style. One figure per company (two for big hosts' lead files),
 * in the faction's colour; they step in place when the army stands, and walk when it moves.
 */

const figures = new Map<string, THREE.BufferGeometry>();
/** A tiny soldier, ~5 map units tall: dark legs, a tabard in the faction's colour, a face, a spear and a shield. */
function figure(color: string) {
  const hit = figures.get(color);
  if (hit) return hit;
  const team = new THREE.Color(color), dark = team.clone().multiplyScalar(0.55);
  const part = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.toNonIndexed();
    const cols = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < cols.length; i += 3) { cols[i] = c.r; cols[i + 1] = c.g; cols[i + 2] = c.b; }
    n.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return n;
  };
  const geo = mergeGeometries([
    part(new THREE.BoxGeometry(1.1, 1.8, 0.6).translate(0, 0.9, 0), new THREE.Color("#3a2a1c")),
    part(new THREE.CylinderGeometry(0.75, 0.95, 2.1, 6).translate(0, 2.85, 0), team),
    part(new THREE.SphereGeometry(0.62, 8, 6).translate(0, 4.35, 0), new THREE.Color("#8d8a86")),
    part(new THREE.CylinderGeometry(0.1, 0.1, 5.2, 4).translate(0.95, 3, 0.2), new THREE.Color("#5b4630")),
    part(new THREE.BoxGeometry(0.3, 1.7, 1.4).translate(-0.85, 2.7, 0), dark),
  ]);
  figures.set(color, geo);
  return geo;
}

export function MarchingSquad({ companies, color, moving, heading }: {
  companies: number;
  color: string;
  /** Walking along a road. */
  moving: () => boolean;
  /** Direction of travel on the map (x, z), read each frame. */
  heading: () => [number, number];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const group = useRef<THREE.Group>(null);
  const count = Math.max(2, Math.min(12, companies * 2));
  const spots = useMemo(() => {
    // Two files, front to back.
    const out: [number, number][] = [];
    for (let i = 0; i < count; i++) out.push([(i % 2 ? 1 : -1) * 1.6, 6 + Math.floor(i / 2) * 3.2]);
    return out;
  }, [count]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const geo = useMemo(() => figure(color), [color]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const angle = useRef(0);
  useFrame(({ clock }, dt) => {
    const mesh = ref.current, g = group.current;
    if (!mesh || !g) return;
    const [hx, hz] = heading();
    if (hx || hz) {
      // Turn smoothly to face the road.
      const want = Math.atan2(hx, hz);
      let d = want - angle.current;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      angle.current += d * (1 - Math.exp(-dt * 6));
    }
    g.rotation.y = angle.current;
    const walk = moving();
    const t = clock.elapsedTime;
    spots.forEach(([x, z], i) => {
      const phase = t * (walk ? 9 : 2) + i * 1.7;
      const bob = walk ? Math.abs(Math.sin(phase)) * 0.7 : 0;
      const sway = walk ? Math.sin(phase) * 0.12 : 0;
      m.makeRotationZ(sway).setPosition(x, bob, -z);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={group} scale={2.4}>
      <instancedMesh ref={ref} args={[geo, mat, count]} renderOrder={19} frustumCulled={false} />
    </group>
  );
}
