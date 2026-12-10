import { useEffect, useMemo, useRef, useState } from "react";
import type { Id, Vec2, WorldDef } from "../../core/data/types";
import { regionLabelPoint, regionRings } from "../../core/geo/geometry";
import { Icon } from "../ui/Icon";
import "./elwynn-pencil-map.css";

export const ELWYNN_AREA = "a_region_18";

// The illustration uses the continent's original world coordinates.
const VIEW = { x: 1696, y: 6550, width: 1506, height: 981 };
const MAX_ZOOM = 10;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function frame(x: number, y: number, width: number) {
  const height = width * VIEW.height / VIEW.width;
  return {
    x: clamp(x, VIEW.x, VIEW.x + VIEW.width - width),
    y: clamp(y, VIEW.y, VIEW.y + VIEW.height - height),
    width,
    height,
  };
}

export function ElwynnPencilMap({ world, onClose, onEnter }: {
  world: WorldDef;
  onClose: () => void;
  onEnter: (region: Id) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [view, setView] = useState(VIEW);
  const [selected, setSelected] = useState<Id>("");
  const [failed, setFailed] = useState(false);
  const districts = useMemo(() => world.regions.filter((region) => region.area === ELWYNN_AREA)
    .map((region) => ({
      ...region,
      center: regionLabelPoint(world, region),
      outline: regionRings(world, region).map((ring) => `M${ring.map((point) => point.join(" ")).join("L")}Z`).join(" "),
      enterable: world.settlements.some((place) => place.region === region.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "en")), [world]);
  const active = districts.find((region) => region.id === selected);
  const zoom = Math.round(VIEW.width / view.width * 100);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  function location(x: number, y: number): Vec2 | undefined {
    const matrix = surface.current?.getScreenCTM();
    if (!matrix) return undefined;
    const point = new DOMPoint(x, y).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }

  function scale(factor: number, at: Vec2) {
    setView((current) => {
      const width = clamp(current.width / factor, VIEW.width / MAX_ZOOM, VIEW.width);
      const ratio = width / current.width;
      const [x, y] = at;
      return frame(x - (x - current.x) * ratio, y - (y - current.y) * ratio, width);
    });
  }

  useEffect(() => {
    const element = surface.current;
    const wheel = (event: WheelEvent) => {
      const at = location(event.clientX, event.clientY);
      if (!at || event.deltaY === 0) return;
      event.preventDefault();
      scale(event.deltaY < 0 ? 1.2 : 1 / 1.2, at);
    };
    element?.addEventListener("wheel", wheel, { passive: false });
    return () => element?.removeEventListener("wheel", wheel);
  }, []);

  const zoomCenter: Vec2 = [view.x + view.width / 2, view.y + view.height / 2];

  return <dialog ref={dialog} className="elwynn-pencil-map" aria-labelledby="elwynn-pencil-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header>
      <h2 id="elwynn-pencil-title">Mapa Elwynn Forest</h2>
      <button className="slot" type="button" aria-label="Zamknij mapę" onClick={onClose}><Icon name="close" /></button>
    </header>
    <div className="elwynn-pencil-controls">
      <div className="elwynn-pencil-zoom" role="group" aria-label="Powiększenie">
        <button className="btn" type="button" disabled={zoom === 100} onClick={() => scale(1 / 1.5, zoomCenter)} aria-label="Oddal">−</button>
        <output aria-label="Aktualne powiększenie">{zoom}%</output>
        <button className="btn" type="button" disabled={zoom === MAX_ZOOM * 100} onClick={() => scale(1.5, zoomCenter)} aria-label="Przybliż">+</button>
        <button className="btn" type="button" onClick={() => { setView(VIEW); setSelected(""); }}>Cała mapa</button>
      </div>
      <select aria-label="Podregion Elwynn Forest" value={selected} onChange={(event) => {
        const id = event.currentTarget.value;
        setSelected(id);
        const region = districts.find((entry) => entry.id === id);
        if (!region) { setView(VIEW); return; }
        const [x, y] = region.center;
        setView(frame(x - VIEW.width / 8, y - VIEW.height / 8, VIEW.width / 4));
      }}>
        <option value="">Wybierz podregion</option>
        {districts.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
      </select>
      <button type="button" className="btn" disabled={!active?.enterable} onClick={() => {
        if (active) onEnter(active.id);
      }}>Wejdź do podregionu</button>
    </div>
    {failed && <p role="status">Nie udało się wczytać ilustracji Elwynn Forest.</p>}
    <svg ref={surface} className="elwynn-pencil-surface" aria-label="Ołówkowa mapa Elwynn Forest"
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId || view.width === VIEW.width) return;
        const captured = event.currentTarget.hasPointerCapture(event.pointerId);
        if (!captured && Math.hypot(start.x - event.clientX, start.y - event.clientY) < 5) return;
        const from = location(start.x, start.y);
        const to = location(event.clientX, event.clientY);
        if (!from || !to) return;
        if (!captured) event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        setView((current) => frame(current.x + from[0] - to[0], current.y + from[1] - to[1], current.width));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerLeave={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) drag.current = null;
      }}>
      <image x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height}
        href={`${import.meta.env.BASE_URL}art/atlases/elwynn-pencil.svg`} onError={() => setFailed(true)} />
      {districts.map((region) => <path key={region.id} d={region.outline} fill="transparent" fillRule="evenodd"
        className={region.id === selected ? "selected" : undefined} data-region={region.id} onClick={() => setSelected(region.id)}
        onDoubleClick={() => { if (region.enterable) onEnter(region.id); }}>
        <title>{region.name}</title>
      </path>)}
    </svg>
  </dialog>;
}
