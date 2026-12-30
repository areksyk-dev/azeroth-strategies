import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Vec2 } from "../../core/data/types";

export interface CameraFocus {
  x: number;
  y: number;
  /** Changes whenever a new focus request is made. */
  n: number;
}

/**
 * Strategy-map camera: tilted top-down view, drag to pan, wheel zooms toward the
 * cursor, WASD/arrows pan, Home recentres. Distance is clamped; the look-at
 * point stays inside the map.
 */
export function CameraRig({ size, origin = [0, 0], focus, active = true, regional = false, onZoomIn, onZoomOut, aerial = false, initialView, minDistance }: {
  size: Vec2;
  /** North-west corner of the map. */
  origin?: Vec2;
  focus?: CameraFocus;
  active?: boolean;
  regional?: boolean;
  onZoomIn?: (point: Vec2) => boolean;
  onZoomOut?: () => void;
  aerial?: boolean;
  initialView?: { x: number; z: number; distance: number };
  /** Closest zoom (world units); the aerial terrain lets the camera come much closer. */
  minDistance?: number;
}) {
  const { camera, gl } = useThree();
  const target = useRef(new THREE.Vector3(initialView?.x ?? origin[0] + size[0] / 2, 0, initialView?.z ?? origin[1] + size[1] / 2));
  const initialDistance = Math.max(...size) * (regional ? 1.65 : 0.75);
  const dist = useRef(initialView?.distance ?? initialDistance);
  const goal = useRef({ x: target.current.x, z: target.current.z, d: dist.current });
  const keys = useRef(new Set<string>());
  const minD = minDistance ?? (regional ? 24 : 120);
  // Far enough to see the whole map: a wide one fits a wide screen, so its width counts for less.
  const maxD = Math.max(minD, regional ? Math.max(...size) * 2 : Math.max(size[0] * (size[0] > size[1] ? 1 : 1.4), size[1] * 1.4));

  useEffect(() => {
    if (!focus) return;
    goal.current.x = focus.x;
    goal.current.z = focus.y;
    goal.current.d = Math.min(goal.current.d, regional ? 170 : 520);
  }, [focus?.n, regional]);

  useEffect(() => {
    if (!active) return;
    const el = gl.domElement;
    let dragging = false, lastX = 0, lastY = 0;
    const ray = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const groundAt = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      const p = new THREE.Vector3();
      return ray.ray.intersectPlane(ground, p) ? p : null;
    };
    // Some systems ask for the menu (which gives orders) as the right button goes down. It is held back
    // until the button is released, and dropped when the map was dragged instead.
    let held: { x: number; y: number; event: MouseEventInit } | null = null;
    const hold = (e: MouseEvent) => {
      if (!(e.buttons & 2)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const { clientX, clientY, shiftKey, altKey, ctrlKey, metaKey } = e;
      held = { x: clientX, y: clientY, event: { bubbles: true, cancelable: true, button: 2, clientX, clientY, shiftKey, altKey, ctrlKey, metaKey } };
    };
    const release = (e: PointerEvent) => {
      if (e.button !== 2 || !held) return;
      const { x, y, event } = held;
      held = null;
      if (Math.hypot(e.clientX - x, e.clientY - y) <= 6) el.dispatchEvent(new MouseEvent("contextmenu", event));
    };
    const down = (e: PointerEvent) => {
      // The right or middle button (or a finger) moves the map; the left button frames units.
      if (e.button !== 1 && e.button !== 2 && !(e.button === 0 && e.pointerType === "touch")) return;
      if (e.button === 1) e.preventDefault(); // no autoscroll cursor
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const a = groundAt(lastX, lastY), b = groundAt(e.clientX, e.clientY);
      lastX = e.clientX;
      lastY = e.clientY;
      if (a && b) {
        goal.current.x += a.x - b.x;
        goal.current.z += a.z - b.z;
        target.current.x = goal.current.x;
        target.current.z = goal.current.z;
      }
    };
    const up = () => (dragging = false);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const before = groundAt(e.clientX, e.clientY);
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      const next = goal.current.d * Math.exp(delta * 0.0012);
      if (before && delta < 0 && next < minD && onZoomIn?.([before.x, before.z])) return;
      if (delta > 0 && next > maxD && goal.current.d >= maxD && onZoomOut) {
        onZoomOut();
        return;
      }
      const nd = THREE.MathUtils.clamp(next, minD, maxD);
      if (before) {
        // Zoom toward the cursor: move the target a share of the way to the point under it.
        const k = 1 - nd / goal.current.d;
        goal.current.x += (before.x - goal.current.x) * k;
        goal.current.z += (before.z - goal.current.z) * k;
      }
      goal.current.d = nd;
    };
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      keys.current.add(e.key.toLowerCase());
      if (e.key === "Home") {
        goal.current = { x: origin[0] + size[0] / 2, z: origin[1] + size[1] / 2, d: initialDistance };
      }
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const ctx = (e: Event) => e.preventDefault();
    el.addEventListener("contextmenu", hold, true);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", ctx);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      el.removeEventListener("contextmenu", hold, true);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", ctx);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      keys.current.clear();
    };
  }, [camera, gl, size[0], size[1], origin[0], origin[1], active, initialDistance, minD, maxD, onZoomIn, onZoomOut]);

  useFrame((_, dt) => {
    if (!active) return;
    const k = keys.current;
    const speed = goal.current.d * 1.2 * dt;
    if (k.has("w") || k.has("arrowup")) goal.current.z -= speed;
    if (k.has("s") || k.has("arrowdown")) goal.current.z += speed;
    if (k.has("a") || k.has("arrowleft")) goal.current.x -= speed;
    if (k.has("d") || k.has("arrowright")) goal.current.x += speed;
    goal.current.x = THREE.MathUtils.clamp(goal.current.x, origin[0], origin[0] + size[0]);
    goal.current.z = THREE.MathUtils.clamp(goal.current.z, origin[1], origin[1] + size[1]);
    const s = 1 - Math.pow(0.0005, dt);
    target.current.x += (goal.current.x - target.current.x) * s;
    target.current.z += (goal.current.z - target.current.z) * s;
    dist.current += (goal.current.d - dist.current) * s;
    // Tilt grows slightly when zoomed in, CK3-like.
    const t = (dist.current - minD) / Math.max(1, maxD - minD);
    const tilt = aerial ? THREE.MathUtils.lerp(0.15, 0.045, t)
      : regional ? THREE.MathUtils.lerp(0.98, 0.63, t) : THREE.MathUtils.lerp(0.62, 0.22, t);
    camera.position.set(target.current.x, dist.current * Math.cos(tilt * 0.9), target.current.z + dist.current * Math.sin(tilt));
    camera.lookAt(target.current);
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.near = regional ? 1 : Math.min(20, dist.current * 0.25);
    perspective.far = Math.max(dist.current * 6, regional ? Math.max(...size) * 2 : 0);
    perspective.updateProjectionMatrix();
    camera.updateMatrixWorld();
  });
  return null;
}

/** Current camera distance, to fade labels by zoom. */
export function useZoom() {
  const { camera } = useThree();
  return camera.position.y;
}
