import { useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { Vector3 } from "three";
import type { GameState } from "../../core/sim/state";

export const unitMarkerName = (id: number) => `unit-${id}`;

export function UnitBoxSelection({ state, box, onSelect }: {
  state: GameState;
  box: RefObject<HTMLDivElement | null>;
  onSelect: (ids: number[]) => void;
}) {
  const { gl, camera, scene } = useThree();
  const current = useRef({ state, onSelect });
  useEffect(() => { current.current = { state, onSelect }; }, [state, onSelect]);

  useEffect(() => {
    const canvas = gl.domElement;
    const overlay = box.current;
    if (!overlay) return;
    let drag: { pointer: number; x: number; y: number } | null = null;
    let suppressClick = false;
    const bounds = (event: PointerEvent) => {
      const { x, y } = drag!;
      return {
        left: Math.min(x, event.clientX), top: Math.min(y, event.clientY),
        right: Math.max(x, event.clientX), bottom: Math.max(y, event.clientY),
      };
    };
    const start = (event: PointerEvent) => {
      if (drag) return;
      suppressClick = false;
      if (event.button !== 0 || !event.shiftKey) return;
      event.stopImmediatePropagation();
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      suppressClick = true;
    };
    const move = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return;
      event.stopImmediatePropagation();
      const { left, top, right, bottom } = bounds(event);
      Object.assign(overlay.style, {
        display: "block", left: `${left}px`, top: `${top}px`,
        width: `${right - left}px`, height: `${bottom - top}px`,
      });
    };
    const cancel = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return;
      overlay.style.display = "none";
      drag = null;
    };
    const end = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return;
      event.stopImmediatePropagation();
      const { left, top, right, bottom } = bounds(event);
      cancel(event);
      if (Math.max(right - left, bottom - top) < 4) return;
      const rect = canvas.getBoundingClientRect();
      const point = new Vector3();
      const { state, onSelect } = current.current;
      const selected: number[] = [];
      for (const unit of state.units) {
        if (unit.faction !== state.player) continue;
        const marker = scene.getObjectByName(unitMarkerName(unit.id));
        if (!marker?.visible) continue;
        marker.getWorldPosition(point).project(camera);
        if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) continue;
        const x = rect.left + (point.x + 1) * rect.width / 2;
        const y = rect.top + (1 - point.y) * rect.height / 2;
        if (x >= left && x <= right && y >= top && y <= bottom) selected.push(unit.id);
      }
      onSelect(selected);
    };
    const click = (event: MouseEvent) => {
      if (suppressClick) event.stopImmediatePropagation();
      suppressClick = false;
    };
    canvas.addEventListener("pointerdown", start, true);
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("pointerup", end, true);
    canvas.addEventListener("pointercancel", cancel, true);
    canvas.addEventListener("lostpointercapture", cancel, true);
    canvas.addEventListener("click", click, true);
    return () => {
      overlay.style.display = "none";
      canvas.removeEventListener("pointerdown", start, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", end, true);
      canvas.removeEventListener("pointercancel", cancel, true);
      canvas.removeEventListener("lostpointercapture", cancel, true);
      canvas.removeEventListener("click", click, true);
    };
  }, [box, camera, gl, scene]);
  return null;
}
