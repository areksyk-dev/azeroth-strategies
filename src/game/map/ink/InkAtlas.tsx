import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Id, WorldDef } from "../../../core/data/types";
import type { InkAnswer, InkAsk, InkDrop, InkStart } from "./ink.worker";

/**
 * The whole map in engraved parchment style. A worker draws it from the world data and the drawings in
 * public/art/atlases/lands, square by square: from far away a few squares cover the world, up close
 * small ones keep the ink sharp. Only squares in sight are drawn and a limited number is kept.
 */
const TILE_PX = 1024;
/** World units per square at each level, coarse to fine. */
const LEVELS = [4096, 2048, 1024, 512, 256, 128];

/** Older browsers without an off-screen canvas keep the painted map outside of the three engraved regions. */
export const canDrawInk = () => typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined";

interface Tile { key: string; level: number; x: number; y: number; mesh: THREE.Mesh | null; empty: boolean; used: number }

export function InkAtlas({ world, height, lettered, onFail }: { world: WorldDef; height: number; lettered: ReadonlySet<Id>; onFail: () => void }) {
  const group = useRef<THREE.Group>(null);
  const { size, camera, gl } = useThree();
  const [worker, setWorker] = useState<Worker | null>(null);
  const tiles = useRef(new Map<string, Tile>());
  const asked = useRef(new Set<string>());
  const clock = useRef(0);

  useEffect(() => {
    const lite = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const painter = new Worker(new URL("./ink.worker.ts", import.meta.url), { type: "module" });
    const own = tiles.current, waiting = asked.current;
    painter.onmessage = ({ data }: MessageEvent<InkAnswer>) => {
      if (data.type === "failed") {
        console.warn("The engraved map could not be drawn", data.reason);
        return onFail();
      }
      if (data.type === "ready") return setWorker(painter);
      waiting.delete(data.key);
      const [level, x, y] = data.key.split(":").map(Number);
      const tile: Tile = { key: data.key, level, x, y, mesh: null, empty: !data.bitmap, used: clock.current };
      if (data.bitmap) {
        const units = LEVELS[level];
        const texture = new THREE.Texture(data.bitmap);
        // Bitmaps come top row first and with alpha already multiplied in.
        texture.flipY = false;
        texture.repeat.y = -1;
        texture.offset.y = 1;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        texture.onUpdate = () => { data.bitmap?.close(); texture.onUpdate = null; };
        const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false });
        // The picture is ready for the screen as it is, alpha included: a second round of either would darken its soft edges.
        material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader
          .replace("#include <colorspace_fragment>", "").replace("#include <premultiplied_alpha_fragment>", ""); };
        tile.mesh = new THREE.Mesh(new THREE.PlaneGeometry(units, units), material);
        tile.mesh.rotation.x = -Math.PI / 2;
        tile.mesh.position.set((x + .5) * units, height, (y + .5) * units);
        tile.mesh.renderOrder = 1.6 + level * .01;
        tile.mesh.visible = false;
        group.current?.add(tile.mesh);
      }
      own.set(data.key, tile);
    };
    painter.postMessage({ type: "start", world, base: new URL(`${import.meta.env.BASE_URL}art/atlases/lands/`, document.baseURI).href, lettered: [...lettered], lite } satisfies InkStart);
    return () => {
      painter.terminate();
      setWorker(null);
      for (const tile of own.values()) release(tile);
      own.clear();
      waiting.clear();
    };
  }, [world, lettered, height, onFail]);

  const looked = useRef(0);
  useFrame(() => {
    if (!worker || performance.now() - looked.current < 120) return;
    looked.current = performance.now();
    clock.current++;
    const seen = groundInSight(camera, height);
    if (!seen) return;
    const [ox, oy] = world.origin ?? [0, 0];
    const view = [Math.max(ox, seen.x0), Math.max(oy, seen.y0), Math.min(ox + world.size[0], seen.x1), Math.min(oy + world.size[1], seen.y1)];
    if (view[0] >= view[2] || view[1] >= view[3]) return;
    const lite = gl.capabilities.maxTextureSize < 8192 || size.width < 900;
    const need = size.height * Math.min(2, gl.getPixelRatio()) / seen.tall;
    let target = LEVELS.findIndex((units) => TILE_PX / units >= need / 1.35);
    if (target < 0) target = LEVELS.length - 1;
    if (lite) target = Math.min(target, 4);

    const wanted: string[] = [];
    const everywhere = [ox, oy, ox + world.size[0], oy + world.size[1]];
    // The far view first: it is quick and gives every closer one something to stand on. The rest of the world comes last.
    const steps: [number, number[]][] = [[0, view], ...(target > 1 ? [[target - 1, view] as [number, number[]]] : []), ...(target ? [[target, view] as [number, number[]]] : []), [0, everywhere]];
    for (const [level, [x0, y0, x1, y1]] of steps) {
      const units = LEVELS[level], squares: [number, string][] = [];
      for (let y = Math.floor(y0 / units); y * units < y1; y++) for (let x = Math.floor(x0 / units); x * units < x1; x++) {
        squares.push([Math.hypot((x + .5) * units - seen.cx, (y + .5) * units - seen.cy), `${level}:${x}:${y}`]);
      }
      for (const [, key] of squares.sort((a, b) => a[0] - b[0])) if (!wanted.includes(key)) wanted.push(key);
    }
    const own = tiles.current, waiting = asked.current;
    const stale = [...waiting].filter((key) => !wanted.includes(key));
    if (stale.length) {
      worker.postMessage({ type: "drop", keys: stale } satisfies InkDrop);
      for (const key of stale) waiting.delete(key);
    }
    let missing = false;
    for (const key of wanted) {
      const tile = own.get(key);
      if (tile) { tile.used = clock.current; continue; }
      missing = true;
      if (waiting.has(key) || waiting.size >= 6) continue;
      waiting.add(key);
      const [level, x, y] = key.split(":").map(Number), units = LEVELS[level];
      worker.postMessage({ type: "paint", key, x: x * units, y: y * units, units, px: TILE_PX } satisfies InkAsk);
    }
    // Finer squares stay up while the right ones are being drawn.
    for (const tile of own.values()) if (tile.mesh) tile.mesh.visible = tile.level <= target || missing;
    const spare = [...own.values()].filter((t) => t.mesh && t.level && t.used < clock.current).sort((a, b) => a.used - b.used);
    let over = [...own.values()].filter((t) => t.mesh).length - (lite ? 30 : 48);
    for (const tile of spare) {
      if (over-- <= 0) break;
      release(tile);
      own.delete(tile.key);
    }
  });
  return <group ref={group} />;
}

function release({ mesh }: Tile) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  const material = mesh.material as THREE.MeshBasicMaterial;
  material.map?.dispose();
  material.dispose();
}

const RAY = new THREE.Raycaster(), HIT = new THREE.Vector3(), AT = new THREE.Vector2();
/** The part of the ground on screen, and how many world units its middle column spans top to bottom. */
function groundInSight(camera: THREE.Camera, height: number) {
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
  const at = (x: number, y: number) => {
    RAY.setFromCamera(AT.set(x, y), camera);
    return RAY.ray.intersectPlane(plane, HIT) ? HIT.clone() : null;
  };
  const corners = [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1), at(0, 0)];
  const middle = corners[4], left = at(-.1, 0), right = at(.1, 0);
  if (!middle || !left || !right || corners.some((c) => !c)) return null;
  const xs = corners.map((c) => c!.x), ys = corners.map((c) => c!.z);
  const aspect = (camera as THREE.PerspectiveCamera).aspect || 1;
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), cx: middle.x, cy: middle.z, tall: Math.abs(right.x - left.x) * 10 / aspect };
}
