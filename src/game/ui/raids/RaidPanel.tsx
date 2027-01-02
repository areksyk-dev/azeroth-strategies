import { useState, type ReactNode } from "react";
import { RAID_DIFFICULTIES, type ArtifactDef, type RaidDef, type RaidDifficulty } from "../../../core/data/raids";
import type { GameData, Id } from "../../../core/data/types";
import type { Command, Engine } from "../../../core/sim/engine";
import type { RaidRun } from "../../../core/sim/raids";
import type { Unit } from "../../../core/sim/state";
import { formatPower } from "../../../core/battle/profiles";
import { Cost } from "../hud";
import { Icon } from "../Icon";
import { oddsWord } from "../WildsPanel";
import { companies, days, daysLeft, giftLines, KIND_ICONS, knownPower, manpower, runStatus } from "./raidText";
import { LOOKS, RaidScene } from "./RaidScene";
import "./raids.css";
import { Picture } from "../Picture";
import { iconPicture } from "../../art/sheetArt";

type Send = (c: Command) => void;

/** Where the player stands with a raid, in two words. */
export function raidState(engine: Engine, raid: RaidDef): { word: string; tone: "live" | "open" | "wait" } {
  const me = engine.state.player, run = engine.raids.run(me, raid.id), done = engine.raids.of(me)?.places[raid.id];
  if (run && run.phase !== "out") return { word: "armia w środku", tone: "live" };
  if (run) return { word: `przerwany: ${run.boss} z ${raid.bosses.length}`, tone: "open" };
  if (!engine.raids.renewed(me, raid.id)) return { word: "zdobyty, odnawia się", tone: "wait" };
  return { word: done ? "odnowiony" : "niezdobyty", tone: "open" };
}

/** The raid screen: one stage per raid, the way down to its last boss, the orders and the spoils. */
export function RaidPanel({ data, engine, initial, onCommand, onClose, onFocusCity, onFocusUnit }: {
  data: GameData; engine: Engine; initial?: Id; onCommand: Send; onClose: () => void; onFocusCity: (city: Id) => void; onFocusUnit: (unit: number) => void;
}) {
  const me = engine.state.player, { raids } = engine;
  const [id, setId] = useState<Id | undefined>(initial ?? raids.of(me)?.runs.find((r) => r.phase !== "out")?.raid ?? raids.raids[0]?.id);
  const [vault, setVault] = useState(false);
  const own = raids.of(me), raid = raids.byId.get(id ?? "");
  const gifts = (own?.artifacts.length ?? 0) + (own?.trophies.length ?? 0);
  return (
    <aside className="raid-panel wframe" aria-label="Rajdy">
      <header className="titlebar leadership-head">
        <Icon name="torch" size={18} /><h2>Rajdy</h2>
        <button type="button" className="x" aria-label="Zamknij panel rajdów" onClick={onClose}><Icon name="close" size={14} /></button>
      </header>
      {!raid ? <p className="muted raid-none">W tym świecie nie ma rajdów.</p> : <div className="raid-cols">
        <nav className="raid-list" aria-label="Lista rajdów">
          <button type="button" className="raid-tab raid-vault-tab" aria-pressed={vault} onClick={() => setVault(true)}>
            <Icon name="crown" size={20} color="#f1d290" /><span><b>Artefakty i trofea</b><small>{gifts ? `zebrane: ${gifts}` : "jeszcze puste"}</small></span>
          </button>
          {raids.raids.map((r) => {
            const st = raidState(engine, r);
            return (
              <button key={r.id} type="button" className={`raid-tab ${st.tone}`} aria-pressed={!vault && r.id === raid.id} onClick={() => { setId(r.id); setVault(false); }} style={{ "--raid-glow": LOOKS[r.theme].glow } as React.CSSProperties}>
                <RaidScene theme={r.theme} raid={r.id} still /><span><b>{r.name}</b><small>{engine.cityById.get(r.city)?.name} · ⚔ {formatPower(r.power)}</small><small className="raid-state">{st.word}</small></span>
              </button>
            );
          })}
        </nav>
        {vault ? <Vault data={data} engine={engine} onCommand={onCommand} />
          : <RaidView key={raid.id} data={data} engine={engine} raid={raid} onCommand={onCommand} onFocusCity={onFocusCity} onFocusUnit={onFocusUnit} />}
      </div>}
    </aside>
  );
}

function RaidView({ data, engine, raid, onCommand, onFocusCity, onFocusUnit }: { data: GameData; engine: Engine; raid: RaidDef; onCommand: Send; onFocusCity: (city: Id) => void; onFocusUnit: (unit: number) => void }) {
  const me = engine.state.player, run = engine.raids.run(me, raid.id), inside = run && run.phase !== "out";
  const done = engine.raids.of(me)?.places[raid.id];
  return (
    <div className="raid-view" style={{ "--raid-glow": LOOKS[raid.theme].glow } as React.CSSProperties}>
      <Descent engine={engine} raid={raid} run={run} />
      <div className="raid-under">
        <section className="raid-orders">
          {inside ? <Inside engine={engine} raid={raid} run={run} data={data} onCommand={onCommand} onFocusUnit={onFocusUnit} />
            : <Gate engine={engine} raid={raid} run={run} onCommand={onCommand} onFocusUnit={onFocusUnit} />}
        </section>
        <section className="raid-lore">
          <p>{raid.description}</p>
          <p className="tiny">Wejście: <button type="button" className="hunt-link" onClick={() => onFocusCity(raid.city)}>{engine.cityById.get(raid.city)?.name}</button>. Miejsca w środku: {companies(raid.room)}.{done ? ` Zdobyty: Normal ${done.normal}, Heroic ${done.heroic}.` : ""}</p>
          <h3>Skarb ostatniego bossa</h3>
          <p className="tiny">{raid.bosses.at(-1)!.name} zawsze zostawia jeden z tych artefaktów. Najpierw te, których nie masz.</p>
          <div className="raid-loot">{raid.artifacts.map((a) => <ArtifactChip key={a.id} data={data} engine={engine} artifact={a} />)}</div>
        </section>
      </div>
    </div>
  );
}

function ArtifactChip({ data, engine, artifact: a }: { data: GameData; engine: Engine; artifact: ArtifactDef }) {
  const had = engine.raids.of(engine.state.player)?.artifacts.find((x) => x.id === a.id);
  return (
    <details className={`raid-chip${had ? " had" : ""}`}>
      <summary><Relic id={a.id} /><b>{a.name}</b>{had && <small>{had.heroic ? "masz, Heroic" : "masz"}</small>}</summary>
      <p>{a.text}</p>
      <p className="tiny"><b>Zawsze:</b> {giftLines(data.content, a.passive).join(", ")}</p>
      <p className="tiny"><b>{a.active.name}</b> (na {a.active.months} mies.): {giftLines(data.content, a.active).join(", ")}</p>
    </details>
  );
}

/** A small cut gem or seal, drawn from the artifact's id, so that each has a shape and a colour of its own. */
export function Relic({ id, size = 34 }: { id: Id; size?: number }) {
  const painted = iconPicture(id);
  if (painted) return <img className="raid-relic" src={painted} width={size} height={size} alt="" loading="lazy" />;
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = 5 + (h % 5), hue = (h >> 4) % 360, r2 = 7 + ((h >> 9) % 7);
  const pts = Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : 17;
    return `${(20 + Math.cos(a) * r).toFixed(1)},${(20 + Math.sin(a) * r).toFixed(1)}`;
  });
  return (
    <svg className="raid-relic" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#120d0a" stroke="#c99b45" strokeWidth="1.5" />
      <polygon points={pts.join(" ")} fill={`hsl(${hue} 62% 46%)`} stroke={`hsl(${hue} 80% 78%)`} strokeLinejoin="round" />
      {pts.filter((_, i) => i % 2 === 0).map((p) => <line key={p} x1="20" y1="20" x2={p.split(",")[0]} y2={p.split(",")[1]} stroke={`hsl(${hue} 80% 82%)`} strokeOpacity=".5" strokeWidth=".8" />)}
      <circle cx="20" cy="20" r="4" fill={`hsl(${(hue + 40) % 360} 90% 82%)`} />
    </svg>
  );
}

// ------------------------------------------------------------- the way down

/** Halls of the bosses on a winding way down: percent of the stage. */
export function spots(n: number): [number, number][] {
  if (n === 1) return [[66, 56]];
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [9 + t * 82, 43 + t * 19 + (i % 2 ? 13 : -9)];
  });
}

function Descent({ engine, raid, run }: { engine: Engine; raid: RaidDef; run?: RaidRun }) {
  const [open, setOpen] = useState<number>();
  const at = spots(raid.bosses.length), boss = run?.boss ?? 0, inside = !!run && run.phase !== "out";
  const all: [number, number][] = [[2, 30], ...at];
  const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("");
  // Where the torch is: on the way it moves on day by day.
  const from = all[Math.min(boss, all.length - 1)], to = all[Math.min(boss + 1, all.length - 1)];
  const way = run?.phase === "way" ? Math.max(0.12, Math.min(0.8, 1 - daysLeft(run) / 20)) : 0.7;
  const here = [from[0] + (to[0] - from[0]) * way, from[1] + (to[1] - from[1]) * way];
  const shown = open === undefined ? undefined : raid.bosses[open];
  return (
    <div className="raid-stage">
      <RaidScene theme={raid.theme} raid={raid.id} depth={boss / raid.bosses.length} />
      <header className="raid-title"><h3>{raid.name}</h3><p>{raid.tagline}</p>{run && <span>{RAID_DIFFICULTIES[run.difficulty]} · {runStatus(engine, run)}</span>}</header>
      <svg className="raid-trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={line(all)} className="ahead" /><path d={line(all.slice(0, boss + 1))} className="walked" />
      </svg>
      <ol className="raid-halls">
        {raid.bosses.map((b, i) => {
          const state = i < boss ? "dead" : i === boss ? "next" : "deep", last = i === raid.bosses.length - 1;
          const power = i === 0 && !run ? engine.raids.suggested(raid, "normal") : i === boss && run ? knownPower(engine, run) : undefined;
          return (
            <li key={b.id} className={`${state}${last ? " last" : ""}${at[i][1] > 52 ? " low" : ""}`} style={{ left: `${at[i][0]}%`, top: `${at[i][1]}%` }}>
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? undefined : i)} title={b.name}>
                <span className="raid-medal"><Picture id={b.id} size={last ? 64 : 48}><Icon name={KIND_ICONS[b.kind]} size={last ? 30 : 23} /></Picture></span>
                <b>{b.name}</b>
                <small>{state === "dead" ? "pokonany" : power !== undefined ? `⚔ ${formatPower(power)}` : "moc nieznana"}</small>
              </button>
            </li>
          );
        })}
      </ol>
      {inside && <span className="raid-torch" style={{ left: `${here[0]}%`, top: `${here[1]}%` }}><Icon name="torch" size={26} color="#ffd77a" title="Nasza armia" /></span>}
      {shown && <div className="raid-boss-note" role="note">
        <button type="button" className="x" aria-label="Zamknij opis bossa" onClick={() => setOpen(undefined)}><Icon name="close" size={12} /></button>
        <b>{shown.name}</b><p>{open! < boss ? shown.fall : shown.text}</p>
        <p className="tiny">{shown.trophy ? `Może zostawić trofeum do galerii (Normal ${Math.round(engine.raids.def!.rules.trophyChance.normal * 100)}%, Heroic ${Math.round(engine.raids.def!.rules.trophyChance.heroic * 100)}%).` : "Ostatni boss: zawsze zostawia artefakt."}</p>
      </div>}
    </div>
  );
}

// ------------------------------------------------------------- at the gate

function Gate({ engine, raid, run, onCommand, onFocusUnit }: { engine: Engine; raid: RaidDef; run?: RaidRun; onCommand: Send; onFocusUnit: (unit: number) => void }) {
  const me = engine.state.player, { raids } = engine;
  const fresh = raids.renewed(me, raid.id);
  const [difficulty, setDifficulty] = useState<RaidDifficulty>("normal");
  const [left, setLeft] = useState<number[]>([]);
  const gate = raids.atGate(me, raid), picked = gate.filter((u) => !left.includes(u.id));
  const power = picked.reduce((a, u) => a + engine.armyPower(u), 0), need = raids.suggested(raid, difficulty);
  const enter = (resume: boolean) => onCommand({ type: "raidEnter", faction: me, raid: raid.id, armies: picked.map((u) => u.id), difficulty: resume && run ? run.difficulty : difficulty, resume });
  const start = raids.canEnter(me, raid.id, picked.map((u) => u.id)), back = raids.canEnter(me, raid.id, picked.map((u) => u.id), true);
  return <>
    {run && <p className="raid-saved">Doszliśmy do bossa <b>{raid.bosses[run.boss]?.name}</b> ({RAID_DIFFICULTIES[run.difficulty]}). {fresh ? "Rajd już się odnowił: możemy zacząć od nowa albo wrócić tam, gdzie skończyliśmy." : "Dopóki rajd się nie odnowi, wracamy dokładnie w to miejsce. Kiedy to nastąpi, nikt nie wie."}</p>}
    {!run && !fresh && <p className="raid-saved">Sale są puste. Odnowią się w czasie, którego nikt nie zna: od {raids.def!.rules.renewal[0]} do {raids.def!.rules.renewal[1]} miesięcy od wejścia.</p>}
    {fresh && <div className="raid-levels" role="radiogroup" aria-label="Poziom trudności">
      {(["normal", "heroic"] as const).map((d) => (
        <button key={d} type="button" role="radio" aria-checked={difficulty === d} className={d} onClick={() => setDifficulty(d)}>
          <b>{RAID_DIFFICULTIES[d]}</b><span>⚔ {formatPower(raids.suggested(raid, d))}</span>
          <small>{d === "normal" ? "sugerowana moc na pierwszego bossa" : "mocniejsi bossowie, dary silniejsze o połowę"}</small>
        </button>
      ))}
    </div>}
    <h3>Armie u wejścia</h3>
    {gate.length ? <ul className="raid-armies">{gate.map((u) => (
      <li key={u.id}><label><input type="checkbox" checked={!left.includes(u.id)} onChange={() => setLeft((l) => (l.includes(u.id) ? l.filter((x) => x !== u.id) : [...l, u.id]))} />
        <span><b>{u.name}</b><small>{companies(u.companies?.length ?? 0)} · ⚔ {formatPower(engine.armyPower(u))}</small></span></label></li>
    ))}</ul> : <p className="muted small">Żadna armia nie stoi u wejścia. Do rajdu trzeba dojść drogą.</p>}
    {picked.length > 0 && <p className="raid-odds">Razem ⚔ {formatPower(power)}, {companies(picked.reduce((a, u) => a + u.companies!.length, 0))} z {raid.room}.{(fresh || run?.boss === 0) && ` Na pierwszego bossa: ${oddsWord(power / need)}.`}</p>}
    <div className="raid-buttons">
      {run && <button type="button" className="btn" disabled={!back.ok} title={back.reason} onClick={() => enter(true)}>Wróć do bossa: {raid.bosses[run.boss]?.name}</button>}
      {fresh && <button type="button" className={run ? "btn wild-ghost" : "btn"} disabled={!start.ok} title={start.reason} onClick={() => enter(false)}>{run ? "Zacznij od nowa" : "Wejdź do rajdu"}</button>}
    </div>
    {picked.length > 0 && !(fresh ? start : back).ok && <p className="neg tiny">{(fresh ? start : back).reason}</p>}
    <March engine={engine} raid={raid} onCommand={onCommand} onFocusUnit={onFocusUnit} />
  </>;
}

/** Armies elsewhere: how far they are and what the road will cost in goodwill. */
function March({ engine, raid, onCommand, onFocusUnit }: { engine: Engine; raid: RaidDef; onCommand: Send; onFocusUnit: (unit: number) => void }) {
  const me = engine.state.player;
  const away = engine.unitsOf(me).filter((u) => u.kind === "army" && u.companies?.length && !u.inRaid && (u.leg || u.at !== raid.city));
  if (!away.length) return null;
  const target = (u: Unit) => u.route.at(-1) ?? u.leg?.to;
  return <>
    <h3>Pozostałe armie</h3>
    <ul className="raid-armies">{away.map((u) => {
      const coming = target(u) === raid.city, r = engine.canMove(me, u.id, raid.city), far = engine.marchDays(u, raid.city);
      return (
        <li key={u.id}>
          <span><button type="button" className="hunt-link" onClick={() => onFocusUnit(u.id)}>{u.name}</button><small>{companies(u.companies!.length)} · ⚔ {formatPower(engine.armyPower(u))}{far !== undefined ? ` · ${days(coming ? engine.travelDaysRemaining(u) : far)} drogi` : ""}</small>
            {!coming && r.warning && <small className="neg">{r.warning}</small>}{!coming && !r.ok && <small className="neg">{r.reason}</small>}</span>
          {coming ? <em>już idzie</em> : <button type="button" className="delve-small" disabled={!r.ok} onClick={() => onCommand({ type: "move", faction: me, unit: u.id, city: raid.city })}>Wyślij</button>}
        </li>
      );
    })}</ul>
  </>;
}

// ------------------------------------------------------------- inside

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  return <span className="raid-bar" role="img" aria-label={label}><i style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }} /></span>;
}

/** A button that asks once more before it acts. */
export function Twice({ label, ask, disabled, title, onConfirm, className = "btn wild-ghost" }: { label: ReactNode; ask: string; disabled?: boolean; title?: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  return <button type="button" className={className} disabled={disabled} title={title} onBlur={() => setArmed(false)} onClick={() => { if (armed) onConfirm(); setArmed(!armed); }}>{armed ? ask : label}</button>;
}

function Inside({ data, engine, raid, run, onCommand, onFocusUnit }: { data: GameData; engine: Engine; raid: RaidDef; run: RaidRun; onCommand: Send; onFocusUnit: (unit: number) => void }) {
  const me = engine.state.player, { raids } = engine;
  const units = raids.armies(run), men = manpower(engine, units), boss = raid.bosses[run.boss];
  const fight = raids.canFight(me, raid.id), camp = raids.canCamp(me, raid.id), retreat = raids.canRetreat(me, raid.id);
  const power = raids.power(run), foe = knownPower(engine, run), extra = raids.reinforcements(run), cmd = { faction: me, raid: raid.id };
  return <>
    <h3>{runStatus(engine, run)}</h3>
    {boss && run.phase === "door" && <p className="raid-saved">{boss.text}</p>}
    <div className="raid-force">
      <span><b>⚔ {formatPower(power)}</b><small>nasza moc</small></span>
      <span><b>{foe === undefined ? "?" : `⚔ ${formatPower(foe)}`}</b><small>{boss ? boss.name : "wyjście"}</small></span>
      <span><b>{men.now} / {men.full}</b><small>żołnierzy</small><Bar value={men.now} max={men.full} label={`Żołnierze: ${men.now} z ${men.full}`} /></span>
    </div>
    {(run.might || run.weaken) ? <p className="tiny raid-omens">{run.might ? `Bijemy mocniej o ${Math.round(run.might * 100)}%. ` : ""}{run.weaken ? `Boss ${run.weaken > 0 ? "słabszy" : "silniejszy"} o ${Math.round(Math.abs(run.weaken) * 100)}%.` : ""}</p> : null}
    <div className="raid-buttons">
      <button type="button" className="btn" disabled={!fight.ok} title={fight.reason} onClick={() => onCommand({ type: "raidFight", ...cmd })}>Do walki!</button>
      <button type="button" className="btn wild-ghost" disabled={!camp.ok} title={camp.reason} onClick={() => onCommand({ type: "raidCamp", ...cmd })}>Obóz: {days(raids.def!.rules.camp.days)} <Cost bag={raids.campCost(run)} data={data} have={engine.state.factions[me].resources} /></button>
      <Twice label="Odwrót" ask="Na pewno? Wychodzimy." disabled={!retreat.ok} title={retreat.reason} onConfirm={() => onCommand({ type: "raidRetreat", ...cmd })} />
    </div>
    <h3>Posiłki</h3>
    <p className="small">Straciliśmy {companies(Math.floor(run.lost + 1e-6))}{run.sent ? `, weszło już ${companies(run.sent)}` : ""}. Możemy wprowadzić jeszcze <b>{companies(extra)}</b> (najwyżej dwa razy tyle, ile padło).</p>
    {raids.atGate(me, raid).map((u) => <Reinforce key={`${u.id}:${u.companies!.length}`} engine={engine} raid={raid} army={u} room={extra} onCommand={onCommand} />)}
    <details className="raid-more"><summary>Wyślij następne armie</summary><March engine={engine} raid={raid} onCommand={onCommand} onFocusUnit={onFocusUnit} /></details>
    {run.log.length > 0 && <><h3>Dziennik wyprawy</h3><ol className="raid-log">{run.log.map((l, i) => <li key={i} className={l.success ? "good" : "bad"}>{l.title}</li>).reverse()}</ol></>}
  </>;
}

function Reinforce({ engine, raid, army, room, onCommand }: { engine: Engine; raid: RaidDef; army: Unit; room: number; onCommand: Send }) {
  const me = engine.state.player;
  const [slots, setSlots] = useState<number[]>(() => army.companies!.map((_, i) => i).slice(0, room));
  const r = engine.raids.canReinforce(me, raid.id, army.id, slots);
  return (
    <fieldset className="raid-reinforce">
      <legend>{army.name} czeka u wejścia</legend>
      {engine.armyCompanies(army).map((c, i) => (
        <label key={i}><input type="checkbox" checked={slots.includes(i)} disabled={!slots.includes(i) && slots.length >= room} onChange={() => setSlots((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))} /> {c ? `${c.name}, poz. ${c.level}` : army.companies![i]}</label>
      ))}
      <button type="button" className="delve-small" disabled={!r.ok} title={r.reason} onClick={() => onCommand({ type: "raidReinforce", faction: me, raid: raid.id, army: army.id, slots })}>Wprowadź: {companies(slots.length)}</button>
      {!r.ok && <small className="neg">{r.reason}</small>}
    </fieldset>
  );
}

// ------------------------------------------------------------- spoils

function Vault({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: Send }) {
  const me = engine.state.player, { raids } = engine, own = raids.of(me), gallery = raids.gallery(me);
  const shown = own?.trophies.filter((t) => t.shown).length ?? 0, room = raids.galleryRoom(me), HEROIC = 1.5;
  return (
    <div className="raid-view raid-vault">
      <h3>Skarbiec artefaktów</h3>
      <p className="small">Artefakt daje coś zawsze, gdy go masz. Przebudzony daje znacznie więcej, ale tylko na jakiś czas, a potem długo śpi.</p>
      {!own?.artifacts.length && <p className="muted">Ostatni boss każdego rajdu zostawia artefakt. Pierwszy cokół czeka.</p>}
      <div className="raid-relics">{own?.artifacts.map((x) => {
        const a = raids.artifactById.get(x.id);
        if (!a) return null;
        const mul = x.heroic ? HEROIC : 1, r = raids.canInvoke(me, x.id);
        return (
          <article key={x.id} className={`raid-pedestal${x.active ? " awake" : ""}`}>
            <Relic id={a.id} size={72} />
            <h4>{a.name}{x.heroic && <em>Heroic</em>}</h4>
            <small>{raids.byId.get(a.raid)?.name}</small>
            <p>{a.text}</p>
            <ul>{giftLines(data.content, a.passive, mul).map((l) => <li key={l}>{l}</li>)}</ul>
            <div className="raid-power"><b>{a.active.name}</b><span>{x.active ? `działa jeszcze ${x.active} mies.` : `na ${a.active.months} mies., potem śpi do ${a.cooldown} mies.`}</span>
              <ul>{giftLines(data.content, a.active, mul).map((l) => <li key={l}>{l}</li>)}</ul></div>
            <button type="button" className="btn" disabled={!r.ok} title={r.reason} onClick={() => onCommand({ type: "invokeArtifact", faction: me, artifact: x.id })}>{x.active ? "Przebudzony" : <>Przebudź <Cost bag={a.cost} data={data} have={engine.state.factions[me].resources} /></>}</button>
            {!r.ok && !x.active && <small>{r.reason}</small>}
          </article>
        );
      })}</div>
      <h3>{gallery?.name} <small>{gallery?.place} · wystawione {shown} z {room}</small></h3>
      <p className="small">{gallery?.text} Działają tylko trofea na wystawie. Każdy pierwszy raz zdobyty rajd dodaje jedno miejsce.</p>
      <div className="raid-wall">
        {own?.trophies.map((t) => {
          const def = raids.trophyById.get(t.id);
          if (!def) return null;
          const boss = raids.byId.get(def.raid)?.bosses.find((b) => b.id === def.boss);
          return (
            <article key={t.id} className={`raid-trophy${t.shown ? " shown" : ""}`}>
              <span className="raid-medal"><Picture id={t.id} size={48}><Icon name={KIND_ICONS[boss?.kind ?? "beast"]} size={26} /></Picture></span>
              <h4>{def.name}{t.heroic && <em>Heroic</em>}</h4><small>{boss?.name}</small><p>{def.text}</p>
              <ul>{giftLines(data.content, def, t.heroic ? HEROIC : 1).map((l) => <li key={l}>{l}</li>)}</ul>
              <button type="button" className="delve-small" disabled={!t.shown && shown >= room} onClick={() => onCommand({ type: "showTrophy", faction: me, trophy: t.id, shown: !t.shown })}>{t.shown ? "Zdejmij z wystawy" : "Wystaw"}</button>
            </article>
          );
        })}
        {Array.from({ length: Math.max(0, room - shown) }, (_, i) => <div key={i} className="raid-empty">wolne miejsce</div>)}
      </div>
    </div>
  );
}
