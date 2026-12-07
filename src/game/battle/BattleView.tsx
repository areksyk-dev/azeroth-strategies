import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CompanyDef, Id } from "../../core/data/types";
import type { Field } from "../../core/battle/field";
import { armyPower, formatPower, profileOf, isRanged } from "../../core/battle/profiles";
import {
  STATE_CODE, TICKS_PER_DAY, autoDeploy, deploymentInfo, effectiveRange, runBattle,
  type BattleResult, type DeployInfo, type Edge, type Placement,
} from "../../core/battle/sim";
import {
  BattleCamera, Decor, Missiles, RangeRing, Regiments, SceneSetting, Terrain, Trees, Zones, TICKS_PER_SECOND,
  type Playback, type ViewRegiment,
} from "./BattleScene";
import "./battle.css";
import { HDToggle } from "./hd";

export interface BattleArmy {
  faction: Id;
  name: string;
  color: string;
  general?: { name: string; level: number };
  companies: CompanyDef[];
  /** Soldiers in each company now, when some took losses earlier. */
  men?: number[];
}

const ROLE_NAME: Record<CompanyDef["role"], string> = { infantry: "piechota", ranged: "strzelcy", cavalry: "jazda", support: "wsparcie", siege: "machiny" };

/**
 * A battle in a town, in 3D: deployment by drag and drop, then the replay of the simulated battle.
 * The player's army (side 0) comes in from `edges[0]`, the enemy from `edges[1]`.
 */
/** Factions whose troops are drawn as hooded outlaws. */
export const OUTLAW = /bandit|defias|outlaw/i;

export function BattleView({ field, title, player, enemy, edges, playerAttacks, seed, onClose, onFight, replay }: {
  field: Field;
  title: string;
  player: BattleArmy;
  enemy: BattleArmy;
  edges: [Edge, Edge];
  playerAttacks: boolean;
  seed: number;
  onClose: () => void;
  /** A campaign battle: the deployment is sent to the campaign when the battle starts, and it cannot be fought again. */
  onFight?: (deploy: Placement[]) => void;
  /** Watching a battle already fought: these were the player's placements. */
  replay?: (Placement | undefined)[];
}) {
  const own = 0 as const;
  const regs: ViewRegiment[] = useMemo(() => [
    ...player.companies.map((company, i) => ({ side: 0 as const, company, men: player.men?.[i] ?? company.soldiers, outlaw: OUTLAW.test(player.faction) })),
    ...enemy.companies.map((company, i) => ({ side: 1 as const, company, men: enemy.men?.[i] ?? company.soldiers, outlaw: OUTLAW.test(enemy.faction) })),
  ], [player, enemy]);
  const enemyPlaces = useMemo(() => autoDeploy(field, edges[1], enemy.companies, playerAttacks), [field, edges, enemy]);
  const [places, setPlaces] = useState<Placement[]>(() => {
    const auto = autoDeploy(field, edges[0], player.companies, !playerAttacks);
    return replay ? auto.map((a, i) => replay[i] ?? a) : auto;
  });
  const [result, setResult] = useState<BattleResult | null>(null);
  const fought = !!onFight || !!replay;
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ p: Placement; info: DeployInfo } | null>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [hud, setHud] = useState({ t: 0, playing: false, speed: 1 });
  const play = useRef<Playback>({ t: 0, playing: false, speed: 1 });
  const busy = useRef(false);
  const all = useMemo(() => [...places, ...enemyPlaces], [places, enemyPlaces]);

  const info = (i: number, at: Placement): DeployInfo => {
    const friends = player.companies.map((c, k) => ({ p: places[k], c })).filter((_, k) => k !== i);
    const enemies = enemy.companies.map((c, k) => ({ p: enemyPlaces[k], c }));
    return deploymentInfo(field, edges[0], player.companies[i], at, friends, enemies, !playerAttacks);
  };

  // Advance the replay.
  useEffect(() => {
    let raf = 0, last = performance.now(), lastHud = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const p = play.current;
      if (result && p.playing) {
        p.t = Math.min(result.ticks, p.t + dt * TICKS_PER_SECOND * p.speed);
        if (p.t >= result.ticks) p.playing = false;
      }
      if (now - lastHud > 120) { lastHud = now; setHud({ t: p.t, playing: p.playing, speed: p.speed }); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [result]);

  useEffect(() => {
    const up = () => {
      if (busy.current && drag != null && preview?.info.ok) setPlaces((ps) => ps.map((p, k) => (k === drag ? preview.p : p)));
      busy.current = false;
      setDrag(null);
      setPreview(null);
    };
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, [drag, preview]);

  const onPoint = (p: Placement | null, e: ThreeEvent<PointerEvent>) => {
    setCursor({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
    if (drag == null || !p) return;
    setPreview({ p, info: info(drag, p) });
  };

  const start = () => {
    onFight?.(places);
    const r = runBattle({
      field,
      seed,
      sides: [
        { faction: player.faction, name: player.name, edge: edges[0], attacker: playerAttacks, general: player.general, companies: player.companies.map((company, i) => ({ company, men: player.men?.[i] })) },
        { faction: enemy.faction, name: enemy.name, edge: edges[1], attacker: !playerAttacks, general: enemy.general, companies: enemy.companies.map((company, i) => ({ company, men: enemy.men?.[i] })) },
      ],
      deploy: [places, enemyPlaces],
    });
    play.current = { t: 0, playing: true, speed: play.current.speed };
    setResult(r);
  };
  // A replay starts at once.
  useEffect(() => { if (replay) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const restart = () => { play.current = { t: 0, playing: false, speed: play.current.speed }; setResult(null); };
  const setSpeed = (s: number) => { play.current.speed = s; };
  const toggle = () => {
    if (!result) return;
    if (play.current.t >= result.ticks) play.current.t = 0;
    play.current.playing = !play.current.playing;
  };

  // Strength now, per side.
  const t = hud.t;
  const frame = useMemo(() => {
    if (!result) return null;
    const fs = [result.start, ...result.frames];
    let f = fs[0];
    for (const x of fs) { if (x.t <= t) f = x; else break; }
    return f;
  }, [result, t]);
  const side = (s: 0 | 1) => {
    const idx = regs.map((r, i) => (r.side === s ? i : -1)).filter((i) => i >= 0);
    const start = idx.reduce((a, i) => a + regs[i].men, 0);
    const men = frame ? idx.reduce((a, i) => a + (frame.u[i][4] === STATE_CODE.gone ? 0 : frame.u[i][2]), 0) : start;
    const fighting = frame ? idx.filter((i) => frame.u[i][4] < STATE_CODE.routing) : idx;
    const morale = fighting.length ? Math.round(fighting.reduce((a, i) => a + (frame ? frame.u[i][3] : profileOf(regs[i].company).morale), 0) / fighting.length) : 0;
    const gen = (s === 0 ? player : enemy).general?.level ?? 0;
    const power = armyPower(idx.map((i) => ({ company: regs[i].company, men: frame ? (frame.u[i][4] === STATE_CODE.gone ? 0 : frame.u[i][2]) : regs[i].men })), gen);
    return { start, men: Math.round(men), morale, power };
  };
  const s0 = side(0), s1 = side(1);
  const done = result && t >= result.ticks;
  const day = Math.floor(t / TICKS_PER_DAY) + 1;
  const phase = !result ? "Rozstawienie" : done ? (result.winner === own ? "Zwycięstwo" : "Porażka") : `Dzień ${day} z ${result.days}`;
  const log = result ? result.log.filter((l) => l.t <= t).slice(-6) : [];
  const frontShare = s0.men + s1.men > 0 ? s0.men / (s0.men + s1.men) : 0.5;

  const shown = drag ?? hover;
  const tip = !result && shown != null && regs[shown].side === own
    ? { name: regs[shown].company.name, role: ROLE_NAME[regs[shown].company.role], info: drag != null && preview ? preview.info : info(shown, places[shown]) }
    : null;
  const rings = regs.map((r, i) => {
    if (!isRanged(profileOf(r.company))) return null;
    const at = i === drag && preview ? preview.p : result && frame ? { x: frame.u[i][0], y: frame.u[i][1] } : all[i];
    if (result && frame && frame.u[i][4] >= STATE_CODE.routing) return null;
    const focus = i === shown;
    return { at, range: effectiveRange(field, profileOf(r.company), at.x, at.y), color: r.side === own ? (i === drag && preview && !preview.info.ok ? "#ff5a3c" : "#9cc4ff") : "#ff9a7a", opacity: focus ? 0.85 : result ? 0.18 : 0.3 };
  });
  const dragged = drag != null && preview ? preview.p : null;

  return (
    <div className="battle-view">
      <Canvas shadows camera={{ fov: 34, near: 0.5, far: 2000, position: [0, 150, 120] }} gl={{ antialias: true }}
        onPointerMissed={() => setHover(null)} style={{ position: "absolute", inset: 0 }}>
        <SceneSetting site={field.site} />
        <BattleCamera size={field.site.size} busy={busy} />
        <Terrain field={field} onPoint={onPoint} />
        <Trees field={field} />
        <Decor field={field} />
        {!result && <Zones field={field} edges={edges} side={own} />}
        <Regiments field={field} regs={regs} placements={dragged ? all.map((p, i) => (i === drag ? dragged : p)) : all} result={result} play={play} own={own}
          onGrab={(i) => { busy.current = true; setDrag(i); setPreview({ p: places[i], info: info(i, places[i]) }); }}
          onHover={setHover} />
        <Missiles site={field.site} result={result} play={play} />
        {rings.map((r, i) => r && <RangeRing key={i} site={field.site} at={r.at} range={r.range} color={r.color} opacity={r.opacity} />)}
      </Canvas>
      <div className="bv-vignette" />

      <header className="bv-bar wframe">
        <div className="bv-title">{title.toUpperCase()}</div>
        <div className="bv-side">
          <div className="bv-name"><span className="chip" style={{ background: player.color }} /> {player.name}</div>
          <div className="bv-sub">{player.general ? `gen. ${player.general.name}` : "bez generała"} · {playerAttacks ? "atak" : "obrona"}</div>
          <div className="bv-hp"><i style={{ width: `${(s0.men / Math.max(1, s0.start)) * 100}%`, background: player.color }} /></div>
          <div className="bv-sub">Moc ⚔ {formatPower(s0.power)} · Żołnierze {s0.men}/{s0.start} · Morale {s0.morale}</div>
        </div>
        <div className="bv-mid">
          <div className="bv-phase">{phase}</div>
          {result && <div className="bv-sub">straty {s0.start - s0.men} : {s1.start - s1.men}</div>}
        </div>
        <div className="bv-side right">
          <div className="bv-name">{enemy.name} <span className="chip" style={{ background: enemy.color }} /></div>
          <div className="bv-sub">{enemy.general ? `gen. ${enemy.general.name}` : "bez generała"} · {playerAttacks ? "obrona" : "atak"}</div>
          <div className="bv-hp"><i style={{ width: `${(s1.men / Math.max(1, s1.start)) * 100}%`, background: enemy.color, marginLeft: "auto" }} /></div>
          <div className="bv-sub">Moc ⚔ {formatPower(s1.power)} · Żołnierze {s1.men}/{s1.start} · Morale {s1.morale}</div>
        </div>
        <div className="bv-front"><i style={{ width: `${frontShare * 100}%`, background: player.color }} /><b style={{ left: `${frontShare * 100}%` }} /></div>
      </header>

      {!result ? (
        <aside className="bv-panel wframe right">
          <h4>ROZSTAWIENIE</h4>
          <p className="muted tiny">Przeciągnij oddziały w niebieskiej strefie: to połowa pola, z której przyszła Twoja armia. Wróg stoi w czerwonej. Pierścienie pokazują zasięg strzelców.</p>
          <ul className="bv-list">
            {player.companies.map((c, i) => {
              const notes = info(i, places[i]).notes.filter((x) => x.tone !== "info");
              return (
                <li key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <span>{c.name}</span> <span className="muted tiny">{ROLE_NAME[c.role]} · {player.men?.[i] ?? c.soldiers}</span>
                  {notes.length > 0 && <span className={notes.some((x) => x.tone === "bad") ? "neg tiny" : "pos tiny"}> {notes.some((x) => x.tone === "bad") ? "▲" : "●"}</span>}
                </li>
              );
            })}
          </ul>
          <div className="bv-buttons">
            <button type="button" className="btn" onClick={() => setPlaces(autoDeploy(field, edges[0], player.companies, !playerAttacks))}>Formacja domyślna</button>
            <button type="button" className="rbtn" onClick={start}>Rozpocznij bitwę</button>
          </div>
          {!onFight && <button type="button" className="btn bv-close" onClick={onClose}>Wycofaj się</button>}
        </aside>
      ) : (
        <aside className="bv-panel wframe right">
          <h4>{done ? "RAPORT" : "PRZEBIEG"}</h4>
          <div className="bv-buttons">
            <button type="button" className="btn" onClick={toggle}>{hud.playing ? "Pauza" : done ? "Odtwórz ponownie" : "Wznów"}</button>
            {[1, 2, 4].map((s) => (
              <button key={s} type="button" className="btn" aria-pressed={hud.speed === s} onClick={() => setSpeed(s)}>×{s}</button>
            ))}
          </div>
          {done && (
            <p>
              {result.winner === own ? "Wróg opuszcza pole bitwy." : playerAttacks ? "Twoja armia nie przełamała obrony." : "Twoja armia ustępuje z pola."}<br />
              <span className="muted tiny">Straty: Ty {result.losses[0]}, wróg {result.losses[1]} · {result.days} {result.days === 1 ? "dzień" : "dni"}</span>
            </p>
          )}
          <div className="bv-buttons">
            {!fought && <button type="button" className="btn" onClick={restart}>Rozstaw od nowa</button>}
            <HDToggle />
            <button type="button" className="rbtn" onClick={onClose}>Zamknij</button>
          </div>
        </aside>
      )}

      {log.length > 0 && (
        <aside className="bv-log wframe">
          <h4>DZIENNIK</h4>
          {log.map((l, i) => (
            <div key={i}><span className={l.side === own ? "bv-own" : "bv-foe"}>Dzień {Math.floor(l.t / TICKS_PER_DAY) + 1}</span> · {l.text}</div>
          ))}
        </aside>
      )}

      {tip && (
        <div className="bv-tip" style={{ left: cursor.x + 18, top: cursor.y + 12 }}>
          <div className="bv-tip-h">{tip.name} <span className="muted tiny">{tip.role}</span></div>
          {tip.info.notes.map((n, i) => <div key={i} className={n.tone === "good" ? "pos" : n.tone === "bad" ? "neg" : "muted"}>{n.text}</div>)}
          {!tip.info.notes.length && <div className="muted">Teren bez premii</div>}
        </div>
      )}
    </div>
  );
}
