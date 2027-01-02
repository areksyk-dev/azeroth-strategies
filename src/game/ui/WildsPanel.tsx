import { useMemo, type ReactNode } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import type { MonsterDef } from "../../core/data/wilds";
import { isElder, strengthHidden } from "../../core/data/spoils";
import { Cost } from "./hud";
import { wildBadgeTexture, type WildBadge } from "../map/wildIcons";
import { raidState } from "./raids/RaidPanel";
import { RaidScene } from "./raids/RaidScene";
import { DungeonCard } from "./DelvePanel";
import "./wilds.css";
import { Picture } from "./Picture";

/** The map badge as a small picture, so the panel speaks the same visual language as the map. */
export function Badge({ kind, power }: { kind: WildBadge; power?: number | "☠" }) {
  const src = useMemo(() => (wildBadgeTexture(kind, power).tex.image as HTMLCanvasElement).toDataURL(), [kind, power]);
  return <img className="wild-badge" src={src} alt="" />;
}

function Act({ label, result, onClick, children }: { label: string; result: { ok: boolean; reason?: string }; onClick: () => void; children?: ReactNode }) {
  return (
    <button className="action" disabled={!result.ok} onClick={onClick} title={result.reason}>
      <span className="action-label">{label}</span>
      {children && <span className="action-cost">{children}</span>}
      {!result.ok && result.reason && <span className="action-why">{result.reason}</span>}
    </button>
  );
}

/** What an army of this many times the foe's power may expect (scripts/spoils/trials.ts). */
export const oddsWord = (ratio: number) => (ratio < 0.85 ? "raczej porażka" : ratio < 1.15 ? "rzut monetą" : ratio < 1.5 ? "szansa na krwawe zwycięstwo" : "powinno wystarczyć");

function FoeState({ engine, monster }: { engine: Engine; monster: MonsterDef }) {
  const w = engine.state.wilds, wound = w?.wounds?.[monster.id] ?? 0;
  const lines = [w?.angry?.includes(monster.id) && "Rozdrażniony: teraz wrogi.", strengthHidden(w, monster.id) && "Nikt nie wie, jak jest silny. Przekonasz się dopiero w walce.", w?.roused?.includes(monster.id) && "Rozjuszony śmiercią innego bossa: silniejszy i wrogi.", wound > 0.02 && `Ranny: brakuje mu ${Math.round(wound * 100)}% siły.`].filter(Boolean);
  return lines.length ? <p className="wild-foe-state">{lines.join(" ")}</p> : null;
}

/**
 * What lives at a place besides its people: rare monsters, a bandit camp, a dungeon,
 * and whether bandits plundered it. Shown in the subregion panel and in a held town's panel.
 */
export function WildsSection({ data, engine, city, onCommand, onOpenRaid }: { data: GameData; engine: Engine; city: Id; onCommand: (c: Command) => void; onOpenRaid?: (raid: Id) => void }) {
  const me = engine.state.player;
  const wilds = engine.wilds;
  const monsters = wilds.monstersAt(city);
  const camp = wilds.campAt(city);
  const plundered = engine.state.wilds?.plundered[city];
  const dungeon = wilds.dungeonAt(city);
  const found = dungeon ? engine.delves.of(me)?.places[dungeon.id] : undefined;
  const armies = engine.armiesAt(me, city);
  const joined = armies.reduce((a, u) => a + engine.armyPower(u), 0);
  const best = armies.reduce((a, u) => Math.max(a, engine.armyPower(u)), 0);
  const raids = engine.raids.raidsAt(city);
  if (!raids.length && !monsters.length && !camp && !plundered && !found) return null;
  const armyNote = armies.length ? `najsilniejsza armia na miejscu: ⚔ ${best}` : "brak armii na miejscu";

  return (
    <div className="wilds">
      {plundered && (
        <p className="wild-plundered"><Badge kind="plundered" /> Splądrowane przez bandytów: produkcja {Math.round((data.content.wilds?.bandits.plunderOutput ?? 0.5) * 100)}% jeszcze przez {plundered} mies.</p>
      )}
      {camp && (() => {
        const faction = data.scenario.factions.find((f) => f.id === camp.faction);
        const defence = wilds.campDefence(camp.faction);
        return (
          <article className="wild-card wild-camp">
            <header><Badge kind="camp" power={defence} /><div><b>Obóz: {faction?.name}</b><small>koczownicy · nie zajmują ziem, napadają na miasta w promieniu {data.content.wilds?.bandits.raidRange ?? 3} dróg</small></div></header>
            <p>Bandyci mają tu jedno stałe obozowisko. Co kilka miesięcy wysyłają bandę, która plądruje pobliskie miasta i wraca z łupem. Zniszczenie obozu kończy napady.</p>
            <Act label="Zaatakuj obóz" result={wilds.canAssault(me, camp.faction)} onClick={() => onCommand({ type: "assault", faction: me, camp: camp.faction })}>moc obrońców ⚔ {defence} · {armyNote}</Act>
          </article>
        );
      })()}
      {monsters.map((m) => {
        const hidden = strengthHidden(engine.state.wilds, m.id);
        return (
        <article key={m.id} className={`wild-card ${m.hostile ? "wild-hostile" : "wild-neutral"}`}>
          <header><Badge kind={isElder(m) ? "elder" : m.pack ? "pack" : m.hostile ? "hostile" : "neutral"} power={hidden ? "☠" : m.strength} /><div><b>{m.name}</b><small>{
            isElder(m) ? (m.wakesAfter ? "pradawny" : "władca krainy") : m.pack ? "mniejszy przeciwnik · napada na każdą armię, która tu wejdzie" : `boss · ${m.hostile ? "wrogi: napada na armie, blokuje posterunek i osadników" : m.turns ? "neutralny · może poczerwienieć, gdy ktoś osiądzie obok albo zaatakuje go i przegra" : "neutralny: sam nie atakuje"}`
          }</small></div></header>
          <Picture id={m.id} size={128} className="wild-portrait" />
          <p>{m.description}</p>
          <FoeState engine={engine} monster={m} />
          {m.pack
            ? <p>Bitwa zaczyna się od razu po wejściu armii. Rozbity przeciwnik wraca po {engine.spoils.def?.rules.packReturn} miesiącach, jeśli nikt nie zajmie tej ziemi.</p>
            : <>
              <Act label={isElder(m) ? "Rzuć wyzwanie" : "Zaatakuj bossa"} result={wilds.canSlay(me, m.id)} onClick={() => onCommand({ type: "slay", faction: me, monster: m.id })}>
                moc {hidden ? "☠ nieznana" : `⚔ ${m.strength}`} · {armies.length ? `Twoje armie: ⚔ ${joined}${hidden ? "" : `, ${oddsWord(joined / m.strength)}`}` : "brak armii na miejscu"}
              </Act>
              <p className="tiny">Po zwycięstwie zawsze czeka wydarzenie. Pokonany boss znika na zawsze.</p>
            </>}
        </article>
        );
      })}
      {raids.map((r) => (
        <article key={r.id} className="wild-card raid-card"><RaidScene theme={r.theme} raid={r.id} still />
          <header><Badge kind="raid" power={r.power} /><div><b>{r.name}</b><small>rajd dla armii · {raidState(engine, r).word}</small></div></header>
          <p>{r.tagline}</p>
          {onOpenRaid && <button type="button" className="action" onClick={() => onOpenRaid(r.id)}><span className="action-label">Otwórz okno rajdu</span><span className="action-cost">sugerowana moc na pierwszego bossa ⚔ {r.power}</span></button>}
        </article>
      ))}
      {dungeon && found && <DungeonCard engine={engine} dungeon={dungeon} onCommand={onCommand} />}
    </div>
  );
}

/** Event pop-ups (as in Stellaris): one at a time, the oldest first, until the player reads them. */
export function EventPopup({ data, engine, onCommand, onFocus, onBattle, onSeaBattle }: { data: GameData; engine: Engine; onCommand: (c: Command) => void; onFocus: (city: Id) => void; onBattle?: (record: number) => void; onSeaBattle?: (record: number) => void }) {
  const me = engine.state.player;
  const notices = engine.state.factions[me]?.notices ?? [];
  const n = notices[0];
  if (!n) return null;
  const city = n.city ? data.world.settlements.find((s) => s.id === n.city) : undefined;
  const deep = n.deep ? engine.races.event(me, n.deep) : undefined;
  return (
    <div className="wild-event-wrap">
      <div className="wild-event wframe" role="dialog" aria-label={n.title}>
        <div className="titlebar">{n.title}</div>
        <div className="wild-event-body parchment">
          <p className="muted tiny">{formatDate(n.date, data.content.rules.calendar.monthNames)}{city ? ` · ${city.name}` : ""}{notices.length > 1 ? ` · jeszcze ${notices.length - 1}` : ""}</p>
          <p className="wild-event-text">{n.text}</p>
          {n.lines.length > 0 && <ul className="wild-event-lines">{n.lines.map((l, i) => <li key={i} className={l.startsWith("-") ? "neg" : l.startsWith("+") ? "pos" : ""}>{l}</li>)}</ul>}
        </div>
        {deep && city && <div className="deep-options">{deep.options.map((option, index) => {
          const check = engine.races.canChoose(me, deep, index);
          return <button type="button" className="btn" key={option.label} disabled={!check.ok} title={check.reason} autoFocus={index === 0}
            onClick={() => onCommand({ type: "deepChoice", faction: me, notice: n.id, option: index })}>
            <b>{option.label}{option.risk && ` · ${Math.round(engine.races.optionChance(me, city.id, deep, index) * 100)}% szans`}</b>
            <small>{option.hint}{option.cost && <> Koszt: <Cost bag={option.cost} data={data} have={engine.state.factions[me].resources} /></>}</small>
          </button>;
        })}</div>}
        <div className="wild-event-buttons">
          {city && <button type="button" className="btn wild-ghost" onClick={() => onFocus(city.id)}>Pokaż na mapie</button>}
          {n.battle != null && onBattle && engine.war.state.history.some((b) => b.id === n.battle) &&
            <button type="button" className="btn wild-ghost" onClick={() => onBattle(n.battle!)}>Zobacz bitwę</button>}
          {n.seaBattle != null && onSeaBattle && engine.state.naval?.battles.some((b) => b.id === n.seaBattle) &&
            <button type="button" className="btn" onClick={() => onSeaBattle(n.seaBattle!)}>Zobacz bitwę</button>}
          {!deep && <button type="button" className="btn" autoFocus onClick={() => onCommand({ type: "dismiss", faction: me, notice: n.id })}>{n.button ?? "Rozumiem"}</button>}
        </div>
      </div>
    </div>
  );
}
