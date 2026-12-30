import { useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { Vector3 } from "three";
import type { GameState } from "../../core/sim/state";

export const unitMarkerName = (id: number) => `unit-${id}`;

/** Drag with the left button frames your units, as in Stellaris; Shift adds them to those already picked. */
export function UnitBoxSelection({ state, selected: picked, box, onSelect }: {
  state: GameState;
  selected: number[];
  box: RefObject<HTMLDivElement | null>;
  onSelect: (ids: number[]) => void;
}) {
  const { gl, camera, scene } = useThree();
  const current = useRef({ state, picked, onSelect });
  useEffect(() => { current.current = { state, picked, onSelect }; }, [state, picked, onSelect]);

  useEffect(() => {
    const canvas = gl.domElement;
    const overlay = box.current;
    if (!overlay) return;
    let drag: { pointer: number; x: number; y: number; framing: boolean } | null = null;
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
      // A finger still moves the map.
      if (event.button !== 0 || event.pointerType === "touch") return;
      event.preventDefault(); // no text highlighting while the frame is drawn
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, framing: false };
    };
    const move = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return;
      const { left, top, right, bottom } = bounds(event);
      if (!drag.framing) {
        // Released outside the map before it became a frame.
        if (!(event.buttons & 1)) { drag = null; return; }
        // Below this it is still a click on a town or a unit.
        if (Math.max(right - left, bottom - top) <= 6) return;
        drag.framing = true;
        canvas.setPointerCapture(event.pointerId);
      }
      event.stopImmediatePropagation();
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
      if (drag?.pointer !== event.pointerId || event.button !== 0) return;
      const { left, top, right, bottom } = bounds(event);
      const framing = drag.framing;
      cancel(event);
      if (!framing) return;
      suppressClick = true;
      event.stopImmediatePropagation();
      const rect = canvas.getBoundingClientRect();
      const point = new Vector3();
      const { state, picked, onSelect } = current.current;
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
      onSelect(event.shiftKey ? [...new Set([...picked, ...selected])] : selected);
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
