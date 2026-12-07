import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import { armyPower, formatPower } from "../../core/battle/profiles";
import { autoDeploy, type Placement } from "../../core/battle/sim";
import type { Engine } from "../../core/sim/engine";
import { leaderRank } from "../../core/sim/leaders";
import { BattleCamera, Decor, Regiments, SceneSetting, Terrain, Trees, type Playback, type ViewRegiment } from "./BattleScene";
import { OUTLAW } from "./BattleView";
import { useBattleField } from "./TestBattle";
import "./battle.css";
import { HDToggle } from "./hd";

/**
 * A town seen up close, like entering a system in Stellaris: its own 3D field (hand-made or
 * generated from the map) with every army standing there. No battle needed; from here the
 * player can start a practice battle in this town.
 */
export function TownView({ data, engine, city, onClose, onBattle }: {
  data: GameData;
  engine: Engine;
  city: Id;
  onClose: () => void;
  onBattle: (city: Id) => void;
}) {
  const field = useBattleField(data, city);
  const state = engine.state;
  const settlement = data.world.settlements.find((s) => s.id === city);
  const owner = data.scenario.factions.find((f) => f.id === state.cities[city]?.owner);
  const companyById = (id: Id) => data.content.companies?.find((c) => c.id === id);

  // Armies in town: the player's come in from the west, everyone else's stand on the east side.
  const armies = useMemo(() => state.units
    .filter((u) => u.kind === "army" && u.at === city && !u.leg && (u.companies?.length ?? 0) > 0)
    .map((u) => {
      const faction = data.scenario.factions.find((f) => f.id === u.faction);
      const leader = u.leader != null ? state.factions[u.faction]?.leaders.find((l) => l.id === u.leader) : undefined;
      const companies = (u.companies ?? []).map(companyById).filter((c): c is CompanyDef => !!c);
      return { unit: u, faction, companies, power: armyPower(companies.map((company) => ({ company })), leader ? leaderRank(leader).level : 0) };
    }), [state.units, city, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const { regs, placements } = useMemo(() => {
    const regs: ViewRegiment[] = [];
    const placements: Placement[] = [];
    if (!field) return { regs, placements };
    for (const side of [0, 1] as const) {
      const mine = armies.filter((a) => (a.unit.faction === state.player) === (side === 0));
      const companies = mine.flatMap((a) => a.companies);
      if (!companies.length) continue;
      // The town's owner holds the streets inside its walls.
      const defends = mine.some((a) => a.unit.faction === state.cities[city]?.owner);
      const places = autoDeploy(field, side === 0 ? "W" : "E", companies, defends);
      mine.forEach((a) => a.companies.forEach((company) => regs.push({ side, company, men: company.soldiers, outlaw: OUTLAW.test(a.unit.faction) })));
      placements.push(...places);
    }
    return { regs, placements };
  }, [field, armies, state.player, state.cities, city]);

  const play = useRef<Playback>({ t: 0, playing: false, speed: 1 });
  const busy = useRef(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  if (!field) return <div className="battle-view"><div className="bv-loading">Wczytywanie osady…</div></div>;
  const hostile = armies.some((a) => a.unit.faction !== state.player);
  return (
    <div className="battle-view">
      <Canvas shadows camera={{ fov: 34, near: 0.5, far: 2000, position: [0, 150, 120] }} gl={{ antialias: true }} style={{ position: "absolute", inset: 0 }}>
        <SceneSetting site={field.site} />
        <BattleCamera size={field.site.size} busy={busy} />
        <Terrain field={field} onPoint={() => {}} />
        <Trees field={field} />
        <Decor field={field} />
        {regs.length > 0 && <Regiments field={field} regs={regs} placements={placements} result={null} play={play} own={0} onGrab={() => {}} onHover={() => {}} />}
      </Canvas>
      <div className="bv-vignette" />
      <header className="bv-bar wframe tv-bar">
        <div className="bv-title">{(settlement?.name ?? field.site.name).toUpperCase()}</div>
        <div className="tv-owner">
          {owner ? <><span className="chip" style={{ background: owner.color }} /> {owner.name}</> : <span className="muted">bez właściciela</span>}
        </div>
      </header>
      <aside className="bv-panel wframe right">
        <h4>ARMIE W OSADZIE</h4>
        {armies.length === 0 && <p className="muted tiny">Nie stacjonuje tu żadna armia.</p>}
        <ul className="bv-list">
          {armies.map((a) => (
            <li key={a.unit.id}>
              <span className="chip" style={{ background: a.faction?.color }} /> <span>{a.unit.name}</span>{" "}
              <span className="muted tiny">{a.companies.reduce((s, c) => s + c.soldiers, 0)} żołn. · ⚔ {formatPower(a.power)}</span>
            </li>
          ))}
        </ul>
        <p className="muted tiny">Kółko myszy: przybliżenie. Prawy przycisk: obrót. Lewy: przesuwanie.</p>
        <div className="bv-buttons">
          <button type="button" className="btn" onClick={() => onBattle(city)}>{hostile ? "Bitwa tutaj" : "Bitwa próbna tutaj"}</button>
          <HDToggle />
          <button type="button" className="rbtn" onClick={onClose}>Wróć do mapy</button>
        </div>
      </aside>
    </div>
  );
}
