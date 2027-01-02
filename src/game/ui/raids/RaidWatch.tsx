import { useState } from "react";
import { RAID_DIFFICULTIES } from "../../../core/data/raids";
import type { GameData, Id } from "../../../core/data/types";
import type { Command, Engine } from "../../../core/sim/engine";
import type { RaidRun } from "../../../core/sim/raids";
import { formatPower } from "../../../core/battle/profiles";
import { Icon } from "../Icon";
import { StoryWindow } from "../StoryWindow";
import { awaitsPlayer, companies, giftLines, KIND_ICONS, knownPower, manpower, runStatus } from "./raidText";
import { Bar, Relic, Twice } from "./RaidPanel";
import { LOOKS, RaidScene } from "./RaidScene";
import "./raids.css";
import { Picture } from "../Picture";

type Send = (c: Command) => void;

/** Everything the player still has to answer or read, as one key: a new key pauses the game once. */
export function raidCall(engine: Engine): { run: RaidRun; key: string } | undefined {
  const runs = engine.raids.of(engine.state.player)?.runs ?? [];
  // A window to read comes before an army that only waits at a door.
  const run = runs.find((r) => r.report || r.answer) ?? runs.find((r) => r.story) ?? runs.find((r) => awaitsPlayer(r));
  return run && { run, key: [run.raid, run.entered, run.boss, run.phase, run.story ?? "", run.answer?.title ?? "", run.report?.battle ?? "", run.log.length].join("|") };
}

/** The small window in the corner: how the raid goes, with the orders at hand. */
export function RaidWatch({ engine, onCommand, onOpen }: { engine: Engine; onCommand: Send; onOpen: (raid: Id) => void }) {
  const [small, setSmall] = useState(false);
  const me = engine.state.player, runs = engine.raids.of(me)?.runs.filter((r) => r.phase !== "out") ?? [];
  if (!runs.length) return null;
  return (
    <aside className="raid-watch wframe" aria-label="Trwające rajdy">
      <button type="button" className="titlebar" aria-expanded={!small} onClick={() => setSmall(!small)}><Icon name="torch" size={15} /> Rajd w toku{runs.length > 1 ? ` (${runs.length})` : ""}<span aria-hidden="true">{small ? "+" : "−"}</span></button>
      {!small && runs.map((run) => {
        const raid = engine.raids.byId.get(run.raid)!, units = engine.raids.armies(run), men = manpower(engine, units);
        const fight = engine.raids.canFight(me, raid.id), camp = engine.raids.canCamp(me, raid.id), back = engine.raids.canRetreat(me, raid.id), extra = engine.raids.reinforcements(run);
        const foe = knownPower(engine, run), cmd = { faction: me, raid: raid.id };
        return (
          <section key={raid.id} style={{ "--raid-glow": LOOKS[raid.theme].glow } as React.CSSProperties}>
            <button type="button" className="raid-watch-head" onClick={() => onOpen(raid.id)} title="Otwórz okno rajdu"><RaidScene theme={raid.theme} raid={raid.id} still /><b>{raid.name}</b><small>{RAID_DIFFICULTIES[run.difficulty]}</small></button>
            <div className="raid-pips" role="img" aria-label={`Pokonani bossowie: ${run.boss} z ${raid.bosses.length}`}>{raid.bosses.map((b, i) => <i key={b.id} className={i < run.boss ? "dead" : i === run.boss ? "next" : ""} />)}</div>
            <p>{runStatus(engine, run)}</p>
            <div className="raid-watch-row"><span>⚔ {formatPower(engine.raids.power(run))}</span><span>{run.boss < raid.bosses.length ? foe === undefined ? "boss: moc nieznana" : `boss: ⚔ ${formatPower(foe)}` : ""}</span></div>
            <Bar value={men.now} max={men.full} label={`Żołnierze: ${men.now} z ${men.full}`} />
            {run.phase !== "leave" && <div className="raid-watch-orders">
              <button type="button" disabled={!fight.ok} title={fight.reason} onClick={() => onCommand({ type: "raidFight", ...cmd })}>Walcz</button>
              <button type="button" disabled={!camp.ok} title={camp.reason} onClick={() => onCommand({ type: "raidCamp", ...cmd })}>Obóz</button>
              <button type="button" onClick={() => onOpen(raid.id)} title={extra ? `Możemy wprowadzić: ${companies(extra)}` : "Brak strat do uzupełnienia"}>Posiłki{extra ? ` ${extra}` : ""}</button>
              <Twice className="" label="Odwrót" ask="Na pewno?" disabled={!back.ok} title={back.reason} onConfirm={() => onCommand({ type: "raidRetreat", ...cmd })} />
            </div>}
          </section>
        );
      })}
    </aside>
  );
}

/** The window over the map: an event of the raid, what came of it, or the end of a battle. */
export function RaidCallWindow({ data, engine, run, onCommand, onLater, onBattle }: { data: GameData; engine: Engine; run: RaidRun; onCommand: Send; onLater: () => void; onBattle: (record: number) => void }) {
  const me = engine.state.player, raid = engine.raids.byId.get(run.raid)!;
  const seen = () => onCommand({ type: "raidSeen", faction: me, raid: raid.id });
  if (run.report) return <Report data={data} engine={engine} run={run} onSeen={seen} onBattle={onBattle} />;
  const picture = <RaidScene theme={raid.theme} raid={raid.id} depth={run.boss / raid.bosses.length} />;
  const meta = `${raid.name} · ${RAID_DIFFICULTIES[run.difficulty]} · droga do: ${raid.bosses[run.boss]?.name ?? "wyjścia"}`;
  if (run.answer) return <StoryWindow title={run.answer.title} meta={meta} picture={picture} text="" result={run.answer} options={[{ key: "on", label: "Idziemy dalej", onChoose: seen }]} />;
  const w = engine.raids.waiting(me, raid.id);
  if (!w) return null;
  return <StoryWindow title={w.story.title} meta={meta} picture={picture} text={w.story.text}
    options={w.choices.map(({ index, choice, chance }) => ({ key: `${w.story.id}-${index}`, label: choice.label, chance, onChoose: () => onCommand({ type: "raidChoose", faction: me, raid: raid.id, choice: index }) }))}
    away={{ label: "Zdecyduję później", hint: "armia zaczeka", onChoose: onLater }} />;
}

/** After a battle: the fallen boss, the losses, and what lay behind it. */
function Report({ data, engine, run, onSeen, onBattle }: { data: GameData; engine: Engine; run: RaidRun; onSeen: () => void; onBattle: (record: number) => void }) {
  const raid = engine.raids.byId.get(run.raid)!, r = run.report!, boss = raid.bosses[r.boss], next = raid.bosses[run.boss];
  const mul = run.difficulty === "heroic" ? 1.5 : 1;
  const trophy = r.trophy ? engine.raids.trophyById.get(r.trophy) : undefined, artifact = r.artifact ? engine.raids.artifactById.get(r.artifact) : undefined;
  const title = r.cleared ? `${raid.name} zdobyty!` : r.won ? `Pada ${boss.name}` : `${boss.name} odparł atak`;
  return (
    <div className="story-wrap">
      <section className={`raid-report wframe ${r.won ? "won" : "lost"}${r.cleared ? " cleared" : ""}`} role="dialog" aria-label={title} style={{ "--raid-glow": LOOKS[raid.theme].glow } as React.CSSProperties}>
        <div className="raid-report-top"><RaidScene theme={raid.theme} raid={raid.id} depth={run.boss / raid.bosses.length} />
          <span className="raid-medal big"><Picture id={boss.id} size={104}><Icon name={KIND_ICONS[boss.kind]} size={54} /></Picture></span><h2>{title}</h2><p>{r.cleared ? raid.tagline : `boss ${r.boss + 1} z ${raid.bosses.length}`}</p></div>
        <div className="raid-report-body">
          <p className="raid-fall">{r.won ? boss.fall : run.phase === "out" ? "Z tej armii nikt nie wrócił. Droga, którą otworzyła, zostaje otwarta, dopóki rajd się nie odnowi." : "Cofamy się pod drzwi. Możemy odpocząć, wezwać posiłki, spróbować jeszcze raz albo zawrócić."}</p>
          {artifact && <div className="raid-prize"><Relic id={artifact.id} size={92} /><div><small>Artefakt</small><b>{artifact.name}</b><p>{artifact.text}</p><p className="tiny">{artifact.active.name}: {giftLines(data.content, artifact.active, mul).join(", ")}</p></div></div>}
          {trophy && <div className="raid-prize"><span className="raid-medal"><Picture id={trophy.id} size={52}><Icon name={KIND_ICONS[boss.kind]} size={34} /></Picture></span><div><small>Trofeum: {engine.raids.gallery(engine.state.player)?.name}</small><b>{trophy.name}</b><p>{trophy.text}</p><p className="tiny">{giftLines(data.content, trophy, mul).join(", ")}</p></div></div>}
          <ul>{r.lines.map((l, i) => <li key={i} className={l.startsWith("-") ? "neg" : ""}>{l}</li>)}</ul>
          {r.won && !r.cleared && next && <p className="raid-next">Przed nami: <b>{next.name}</b>. Nikt nie wie, jak jest silny.</p>}
        </div>
        <div className="raid-buttons">
          {engine.war.state.history.some((b) => b.id === r.battle) && <button type="button" className="btn wild-ghost" onClick={() => onBattle(r.battle)}>Zobacz bitwę</button>}
          <button type="button" className="btn" autoFocus onClick={onSeen}>{r.cleared ? "Wracamy ze skarbem" : r.won ? "Schodzimy głębiej" : "Rozumiem"}</button>
        </div>
      </section>
    </div>
  );
}
