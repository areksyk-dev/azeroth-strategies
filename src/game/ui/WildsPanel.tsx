import { useMemo, type ReactNode } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import { Cost } from "./hud";
import { wildBadgeTexture, type WildBadge } from "../map/wildIcons";
import "./wilds.css";

/** The map badge as a small picture, so the panel speaks the same visual language as the map. */
function Badge({ kind, power }: { kind: WildBadge; power?: number }) {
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

/**
 * What lives at a place besides its people: rare monsters, a bandit camp, a dig site,
 * and whether bandits plundered it. Shown in the subregion panel and in a held town's panel.
 */
export function WildsSection({ data, engine, city, onCommand }: { data: GameData; engine: Engine; city: Id; onCommand: (c: Command) => void }) {
  const me = engine.state.player;
  const wilds = engine.wilds;
  const monsters = wilds.monstersAt(city);
  const camp = wilds.campAt(city);
  const plundered = engine.state.wilds?.plundered[city];
  const dungeon = wilds.dungeonAt(city);
  const dig = dungeon ? engine.state.factions[me].digs?.[dungeon.id] : undefined;
  const armies = engine.armiesAt(me, city);
  const best = armies.reduce((a, u) => Math.max(a, engine.armyPower(u)), 0);
  if (!monsters.length && !camp && !plundered && !dig) return null;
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
      {monsters.map((m) => (
        <article key={m.id} className={`wild-card ${m.hostile ? "wild-hostile" : "wild-neutral"}`}>
          <header><Badge kind={m.hostile ? "hostile" : "neutral"} power={m.strength} /><div><b>{m.name}</b><small>rzadki potwór · {m.hostile ? "wrogi: blokuje założenie posterunku" : "neutralny"}</small></div></header>
          <p>{m.description}</p>
          <Act label="Zabij potwora" result={wilds.canSlay(me, m.id)} onClick={() => onCommand({ type: "slay", faction: me, monster: m.id })}>
            moc ⚔ {m.strength} · {armyNote} · {Math.round((data.content.wilds?.slayEventChance ?? 0.5) * 100)}% szans na wydarzenie
          </Act>
        </article>
      ))}
      {dungeon && dig && <DigCard engine={engine} dungeonId={dungeon.id} onCommand={onCommand} />}
    </div>
  );
}

function DigCard({ engine, dungeonId, onCommand }: { engine: Engine; dungeonId: Id; onCommand: (c: Command) => void }) {
  const me = engine.state.player;
  const wilds = engine.wilds;
  const d = wilds.dungeons.find((x) => x.id === dungeonId)!;
  const dig = engine.state.factions[me].digs![d.id];
  const current = wilds.currentStage(me, d);
  const done = !current;
  const days = wilds.stageDays(me, d);
  const working = current ? wilds.working(me, d, dig, current) : false;
  const scout = engine.state.units.find((u) => u.id === dig.unit);
  return (
    <article className="wild-card wild-dig">
      <header><Badge kind={done ? "digDone" : "dig"} /><div><b>{d.name}</b><small>wykopaliska · etap {Math.min(dig.stage + 1, dig.plan.length)} z {dig.plan.length}{done ? " · zbadane" : ""}</small></div></header>
      <p>{d.description}</p>
      <ol className="dig-stages">
        {dig.plan.map((id, i) => {
          const s = wilds.stage(d, id)!;
          if (i < dig.stage) return <li key={id} className="dig-done">✓ {s.title}</li>;
          if (i > dig.stage) return <li key={id} className="dig-next">Etap {i + 1}: ???</li>;
          return (
            <li key={id} className="dig-now">
              <b>{s.title}</b>{s.raid ? <span className="dig-raid"> · rajd: armia o mocy ⚔ {s.raid}</span> : null}
              <p>{s.text}</p>
              <div className="dig-bar"><div style={{ width: `${Math.round((dig.progress / Math.max(1, days)) * 100)}%` }} /></div>
              <small>{dig.progress} / {days} dni · {working ? (s.raid ? "armia szturmuje" : "zwiadowcy kopią") : s.raid ? `czeka na armię o mocy ${s.raid}` : scout ? (scout.leg || scout.route.length ? `${scout.name} w drodze` : `${scout.name} poza wykopaliskiem`) : "nikt nie pracuje"}</small>
            </li>
          );
        })}
      </ol>
      {current && !current.raid && (
        <Act label={scout ? "Wróć do wykopalisk / zmień zwiadowców" : "Wyślij zwiadowców na wykopaliska"} result={wilds.canExcavate(me, d.id)} onClick={() => onCommand({ type: "excavate", faction: me, dungeon: d.id })}>
          etap trwa ok. {days} dni na miejscu · doświadczony przywódca kopie szybciej
        </Act>
      )}
    </article>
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
