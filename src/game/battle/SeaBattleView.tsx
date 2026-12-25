import { useEffect, useMemo, useRef, useState } from "react";
import type { GameData } from "../../core/data/types";
import type { Ships } from "../../core/data/naval";
import { countShips, type SeaBattleRecord } from "../../core/sim/naval";
import { formatDate } from "../../core/sim/engine";
import { fleetText } from "../ui/shipNames";
import { Icon } from "../ui/Icon";
import { SeaStage } from "./seaStage";
import "./sea-battle.css";

const SPEEDS = [1, 2, 4];

/** Watching a sea battle: nothing to command, the same simulation that decided it plays again. */
export function SeaBattleView({ data, record, onClose }: { data: GameData; record: SeaBattleRecord; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const stage = useMemo(() => new SeaStage(record), [record.id, run]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dev hook for automated checks, like window.__game.
  if (import.meta.env.DEV) (window as unknown as { __stage?: SeaStage }).__stage = stage;
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const live = useRef({ paused, speed });
  live.current = { paused, speed };
  const [, tick] = useState(0);
  const [free, setFree] = useState(false);

  useEffect(() => {
    let id = 0, last = performance.now(), shown = 0;
    const loop = (now: number) => {
      const el = canvas.current, dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (el) {
        const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
        if (!live.current.paused) for (let i = 0; i < live.current.speed; i++) stage.advance(dt);
        stage.frame(dt, w, h);
        stage.draw(el.getContext("2d")!, w, h, dpr);
        if (now - shown > 250) { shown = now; tick((n) => n + 1); }
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [stage]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const pointers = new Map<number, [number, number]>();
    let pinch = 0;
    const zoom = (f: number, cx: number, cy: number) => {
      const box = el.getBoundingClientRect(), fit = stage.fit(box.width, box.height), px = cx - box.left - box.width / 2, py = cy - box.top - box.height / 2;
      const a = fit * stage.cam.z;
      stage.cam.z = Math.max(0.9, Math.min(6, stage.cam.z * f));
      const b = fit * stage.cam.z;
      stage.cam.x += px / a - px / b; stage.cam.y += py / a - py / b;
      stage.free = true; setFree(true);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); };
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
    const move = (e: PointerEvent) => {
      const was = pointers.get(e.pointerId);
      if (!was) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) {
        const s = stage.fit(el.clientWidth, el.clientHeight) * stage.cam.z;
        stage.cam.x -= (e.clientX - was[0]) / s; stage.cam.y -= (e.clientY - was[1]) / s;
        stage.free = true; setFree(true);
      } else {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d;
      }
    };
    const up = (e: PointerEvent) => { pointers.delete(e.pointerId); pinch = 0; };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [stage]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.code === "Space") setPaused((p) => !p);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);

  const [me, foe] = record.setup.sides, over = stage.sim.result, a = stage.strength(0), b = stage.strength(1);
  const { result } = record;
  const fleet = (s: Ships) => fleetText(data.content.naval, s);
  const remains = (s: Ships) => (countShips(s) ? `Zostały: ${fleet(s)}.` : "Nie ocalał żaden.");
  return (
    <div className="sea-battle" role="dialog" aria-label={`Bitwa morska: ${me.name} i ${foe.name}`}>
      <canvas ref={canvas} aria-label="Podgląd bitwy morskiej" />
      <header className="sea-head wframe">
        <div className="sea-side"><b><i style={{ background: me.color }} />{me.name}</b><small>statki w walce: {stage.afloat(0)}</small></div>
        <div className="sea-mid">
          <strong>Bitwa morska</strong>
          <div className="sea-balance" aria-hidden="true"><span style={{ flexGrow: Math.max(0.02, a), background: me.color }} /><span style={{ flexGrow: Math.max(0.02, b), background: foe.color }} /></div>
          <small>{record.place} · {formatDate(record.date, data.content.rules.calendar.monthNames)}</small>
        </div>
        <div className="sea-side sea-right"><b>{foe.name}<i style={{ background: foe.color }} /></b><small>statki w walce: {stage.afloat(1)}</small></div>
      </header>
      {over && (
        <section className="sea-result wframe">
          <div className="titlebar">{result.winner === 0 ? "Zwycięstwo" : "Klęska"}</div>
          <div className="parchment">
            <p>Walczyły: {fleet(me.ships)}. {remains(result.left[0])}</p>
            <p>{foe.name}: {foe.look === "beast" ? (result.winner === 0 ? "bestia pokonana." : "bestia odpływa w głębinę.") : `${fleet(foe.ships)}. ${remains(result.left[1])}`}</p>
            {countShips(result.prizes) > 0 && <p>{result.winner === 0 ? "Zdobyte statki" : "Statki w rękach wroga"}: {fleet(result.prizes)}.</p>}
          </div>
        </section>
      )}
      <footer className="sea-controls wframe">
        {!over && <button type="button" className="slot" onClick={() => setPaused(!paused)} aria-label={paused ? "Graj" : "Pauza"} title="Spacja"><Icon name={paused ? "play" : "pause"} size={15} /></button>}
        {!over && SPEEDS.map((s) => <button type="button" key={s} className="btn" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
        {!over && <button type="button" className="btn" onClick={() => stage.finish()}>Do końca</button>}
        {over && <button type="button" className="btn" onClick={() => { setRun(run + 1); setFree(false); setPaused(false); }}>Obejrzyj jeszcze raz</button>}
        {free && <button type="button" className="btn" onClick={() => { stage.free = false; setFree(false); }}>Śledź bitwę</button>}
        <button type="button" className="btn" onClick={onClose}>Zamknij</button>
      </footer>
    </div>
  );
}
