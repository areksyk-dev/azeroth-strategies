import { useState, type ReactNode } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { OneSidedAction, TreatyKind } from "../../core/data/diplomacy";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import { ATTITUDE_NAMES, type DiplomacyAct, type EnvoyTask, type Evaluation, type Line, type Pact, type PeaceTerm, type Proposal, type WarState } from "../../core/sim/diplomacy";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import "./diplomacy.css";

type Tab = "factions" | "wars" | "inbox" | "realm";

const ENVOY_TASKS: { id: EnvoyTask | ""; name: string; desc: string }[] = [
  { id: "", name: "Brak", desc: "Dyplomata wraca do stolicy." },
  { id: "improve", name: "Poprawa stosunków", desc: "Ich opinia o nas rośnie co miesiąc, zaufanie też szybciej." },
  { id: "smear", name: "Oszczerstwa", desc: "Ich reputacja spada; jeśli nas przyłapią, mają powód do wojny." },
  { id: "spy", name: "Sieć informatorów", desc: "Więcej wywiadu: widzimy ich gospodarkę, układy i armie." },
];

const PROPOSAL_TITLES: Record<Proposal["kind"], string> = {
  treaty: "Propozycja układu",
  peace: "Propozycja pokoju",
  callToArms: "Wezwanie do wojny",
  protection: "Żądanie haraczu",
  tribute: "Żądanie daniny",
  ultimatum: "Ultimatum",
};

const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
const tone = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");

function Lines({ lines, total }: { lines: Line[]; total?: number }) {
  return <ul className="dip-lines">
    {lines.map((l, i) => <li key={i}><span>{l.label}</span><b className={tone(l.value)}>{Math.abs(l.value) >= 1000 ? (l.value > 0 ? "zawsze" : "nigdy") : sign(l.value)}</b></li>)}
    {total !== undefined && <li className="dip-total"><span>Razem</span><b className={tone(total)}>{sign(total)}</b></li>}
  </ul>;
}

/** A meter with its value; click to see why. */
function Meter({ name, value, max = 100, min = 0, lines, hidden, hint, icon }: { name: string; value: number; max?: number; min?: number; lines?: Line[]; hidden?: boolean; hint?: string; icon: string }) {
  const [open, setOpen] = useState(false);
  const pct = hidden ? 0 : Math.round(((value - min) / (max - min)) * 100);
  return <div className={`dip-meter ${open ? "open" : ""}`}>
    <button type="button" className="dip-meter-head" onClick={() => lines && setOpen(!open)} title={hint} aria-expanded={open}>
      <Icon name={icon} size={14} />
      <span>{name}</span>
      <b className={min < 0 ? tone(value) : ""}>{hidden ? "?" : Math.round(value)}</b>
    </button>
    <div className={`dip-bar ${min < 0 ? "signed" : ""}`}><i style={{ width: `${clampPct(pct)}%` }} /></div>
    {open && lines && !hidden && <Lines lines={lines} total={Math.round(value)} />}
    {open && hidden && <p className="muted">Za mało wywiadu, by to wiedzieć.</p>}
  </div>;
}
const clampPct = (v: number) => Math.max(0, Math.min(100, v));

function Score({ ev }: { ev: Evaluation }) {
  const [open, setOpen] = useState(false);
  return <span className="dip-score">
    <button type="button" className={`dip-chip ${ev.accept ? "pos" : "neg"}`} onClick={() => setOpen(!open)} title="Kliknij, aby zobaczyć powody">
      {ev.accept ? "Przyjmą" : "Odmówią"} ({sign(ev.score)})
    </button>
    {open && <Lines lines={ev.lines} total={ev.score} />}
  </span>;
}

/** A button that asks once more before doing something that cannot be taken back. */
function Confirm({ label, warn, onConfirm, disabled, danger }: { label: string; warn: ReactNode; onConfirm: () => void; disabled?: boolean; danger?: boolean }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className={`city-button ${danger ? "dip-danger" : ""}`} disabled={disabled} onClick={() => setAsk(true)}>{label}</button>;
  return <div className="dip-confirm parchment">
    <div>{warn}</div>
    <div className="dip-row">
      <button type="button" className="city-button dip-danger" onClick={() => { setAsk(false); onConfirm(); }}>Tak, {label.toLowerCase()}</button>
      <button type="button" className="city-button" onClick={() => setAsk(false)}>Anuluj</button>
    </div>
  </div>;
}

export function DiplomacyPanel({ data, engine, onCommand, onClose }: {
  data: GameData;
  engine: Engine;
  onCommand: (command: Command) => void;
  onClose: () => void;
}) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const contacts = d.contacts(me);
  const inbox = (engine.state.diplomacy?.proposals ?? []).filter((p) => p.to === me);
  const wars = d.wars().filter((w) => d.sideOf(w, me));
  const [tab, setTab] = useState<Tab>("factions");
  const [picked, setPicked] = useState<Id | null>(null);
  const selected = picked && contacts.includes(picked) ? picked : contacts[0] ?? null;
  const act = (a: DiplomacyAct) => onCommand({ type: "diplomacy", faction: me, act: a });
  const color = (f: Id) => data.scenario.factions.find((x) => x.id === f)?.color ?? "#888";

  return <aside className="leadership-panel diplomacy-panel wframe" aria-label="Dyplomacja">
    <header className="titlebar leadership-head">
      <Icon name="dove" size={18} />
      <h2>Dyplomacja</h2>
      <button type="button" className="x" aria-label="Zamknij panel dyplomacji" onClick={onClose}><Icon name="close" size={14} /></button>
    </header>
    <nav className="city-tabs" aria-label="Dyplomacja">
      <button type="button" aria-pressed={tab === "factions"} onClick={() => setTab("factions")}><Icon name="people" size={16} /> Frakcje ({contacts.length})</button>
      <button type="button" aria-pressed={tab === "wars"} onClick={() => setTab("wars")}><Icon name="sword" size={16} /> Wojny ({wars.length})</button>
      <button type="button" aria-pressed={tab === "inbox"} onClick={() => setTab("inbox")} className={inbox.length ? "dip-attention" : ""}><Icon name="scroll" size={16} /> Propozycje ({inbox.length})</button>
      <button type="button" aria-pressed={tab === "realm"} onClick={() => setTab("realm")}><Icon name="crown" size={16} /> Nasza pozycja</button>
    </nav>
    <div className="leadership-body dip-body">
      {tab === "factions" && (contacts.length ? <div className="dip-split">
        <ul className="dip-list">
          {contacts.map((f) => {
            const op = d.opinion(f, me);
            const att = d.attitude(f, me);
            return <li key={f}>
              <button type="button" aria-pressed={f === selected} onClick={() => setPicked(f)}>
                <span className="dip-swatch" style={{ background: color(f) }} />
                <span className="dip-name">{d.name(f)}<small>{d.def.blocs[d.bloc(f)]?.name ?? ""} · {ATTITUDE_NAMES[att]}</small></span>
                <b className={tone(op)} title="Ich opinia o nas">{d.sees(me, f, "opinion") ? sign(Math.round(op)) : "?"}</b>
                {d.atWar(me, f) && <Icon name="sword" size={13} color="#e0412f" />}
                {d.pactsBetween(me, f).length > 0 && <Icon name="scroll" size={13} color="#d8b36a" />}
              </button>
            </li>;
          })}
        </ul>
        {selected && <FactionView data={data} engine={engine} target={selected} act={act} goWars={() => setTab("wars")} />}
      </div> : <p className="dip-empty">Nie znamy jeszcze żadnej frakcji. Wyślij zwiadowców: kontakt nawiązuje się, gdy zobaczymy ich miasta, obóz lub oddziały.</p>)}
      {tab === "wars" && <WarsView data={data} engine={engine} act={act} />}
      {tab === "inbox" && <InboxView data={data} engine={engine} act={act} />}
      {tab === "realm" && <RealmView data={data} engine={engine} act={act} />}
    </div>
  </aside>;
}

function FactionView({ data, engine, target, act, goWars }: { data: GameData; engine: Engine; target: Id; act: (a: DiplomacyAct) => void; goWars: () => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const prof = d.profile(target);
  const res = engine.state.factions[me].resources;
  const rel = d.peek(me, target);
  const theirRel = d.peek(target, me);
  const [gift, setGift] = useState(50);
  const [useFavors, setUseFavors] = useState(false);
  const owed = d.favors(me, target);
  const war = d.warBetween(me, target);
  const truce = d.truce(me, target);
  const seeOpinion = d.sees(me, target, "opinion");
  const seeEconomy = d.sees(me, target, "economy");
  const seeTreaties = d.sees(me, target, "treaties");
  const seeArmies = d.sees(me, target, "armies");
  const treaties = (Object.keys(d.def.treaties) as TreatyKind[]).filter((k) => !d.def.treaties[k].subject);
  const pacts = d.pactsBetween(me, target);
  const theirCities = engine.owned(target);
  return <div className="dip-detail">
    <header className="dip-head parchment">
      <span className="dip-swatch big" style={{ background: data.scenario.factions.find((x) => x.id === target)?.color }} />
      <div>
        <h3>{d.name(target)}</h3>
        <p className="muted">{d.def.blocs[prof.bloc]?.name ?? prof.bloc}{prof.leader ? ` · przywódca: ${prof.leader}` : ""}{d.nomadic(target) ? " · koczownicy" : ""}</p>
        {prof.desc && <p>{prof.desc}</p>}
        <div className="dip-traits">
          {prof.traits.map((t) => <span key={t} className="dip-chip" title={d.def.traits[t]?.desc}>{d.def.traits[t]?.name ?? t}</span>)}
        </div>
      </div>
      <div className="dip-attitude"><small>Postawa wobec nas</small><b>{ATTITUDE_NAMES[d.attitude(target, me)]}</b>
        {war && <button type="button" className="dip-chip neg" onClick={goWars}>W stanie wojny</button>}
        {truce && <span className="dip-chip">Rozejm: {truce.monthsLeft} mies.</span>}
      </div>
    </header>

    <section className="dip-meters">
      <Meter icon="people" name="Ich opinia o nas" value={d.opinion(target, me)} min={-300} max={300} lines={d.opinionLines(target, me)} hidden={!seeOpinion} hint="Kliknij, aby zobaczyć, z czego wynika." />
      <Meter icon="people" name="Nasza opinia o nich" value={d.opinion(me, target)} min={-300} max={300} lines={d.opinionLines(me, target)} />
      <Meter icon="shield" name={`Ich zaufanie do nas (pułap ${Math.round(d.trustCap(target, me))})`} value={d.trust(target, me)} lines={[{ label: "Pułap z układów", value: Math.round(d.trustCap(target, me)) }]} hidden={!seeOpinion} hint="Rośnie co miesiąc pod układami do pułapu; zdrada je niszczy." />
      <Meter icon="shield" name="Nasze zaufanie do nich" value={d.trust(me, target)} lines={[{ label: "Pułap z układów", value: Math.round(d.trustCap(me, target)) }]} />
      <Meter icon="sword" name="Ich strach przed nami" value={d.fear(target, me)} lines={d.fearLines(target, me)} hint="Wpływa na pakty o nieagresji, żądania i ultimata." />
      <Meter icon="sword" name="Nasz strach przed nimi" value={d.fear(me, target)} lines={d.fearLines(me, target)} hidden={!seeArmies} />
      <Meter icon="eye" name="Wywiad o nich" value={d.intel(me, target)} lines={d.intelLines(me, target)} hint="Im więcej wiemy, tym więcej widzimy." />
      <Meter icon="crown" name="Ich reputacja" value={d.reputation(target)} lines={[{ label: "Słowo frakcji wobec świata", value: Math.round(d.reputation(target)) }]} hint="Spada za łamanie układów, powoli wraca." />
      <Meter icon="flag" name="Ich postrach" value={d.infamy(target)} lines={[{ label: "Wojny, roszczenia, ultimata", value: Math.round(d.infamy(target)) }]} hint="Rośnie z agresją, maleje w pokoju." />
      <div className="dip-meter"><div className="dip-meter-head"><Icon name="coins" size={14} /><span>Przysługi</span><b>{owed} / {d.favors(target, me)}</b></div><small className="muted">Winni nam / my winni im</small></div>
      {seeEconomy && <div className="dip-meter"><div className="dip-meter-head"><Icon name="castle" size={14} /><span>Miasta · siła</span><b>{theirCities.length} · {seeArmies ? d.power(target) : "?"}</b></div></div>}
    </section>

    <section className="leadership-section">
      <h3>Układy między nami</h3>
      {pacts.length ? <div className="dip-pacts">{pacts.map((p) => <PactCard key={p.id} engine={engine} pact={p} act={act} />)}</div> : <p className="muted">Brak układów.</p>}
      {seeTreaties && <p className="muted dip-their">Ich układy z innymi: {d.pactsOf(target).filter((p) => d.partner(p, target) !== me).map((p) => `${d.def.treaties[p.kind].name} (${d.name(d.partner(p, target))})`).join(", ") || "brak"}</p>}
    </section>

    {!war && <section className="leadership-section">
      <h3>Zaproponuj układ</h3>
      {owed > 0 && <label className="dip-favors"><input type="checkbox" checked={useFavors} onChange={(e) => setUseFavors(e.currentTarget.checked)} /> Przywołaj przysługi ({owed}): +{owed * d.def.rules.favorAccept} do zgody</label>}
      <div className="dip-treaties">
        {treaties.map((k) => {
          const t = d.def.treaties[k];
          const check = d.canPropose(me, target, k);
          if (!check.ok && check.reason === "Ten układ już obowiązuje.") return null;
          if (k === "protection" && !d.hasTrait(target, "racketeer")) return null;
          const ev = d.hasTrait(target, "noDiplomacy") ? undefined : d.evaluateTreaty(me, target, k, useFavors ? owed : 0);
          return <article key={k} className="dip-treaty parchment">
            <h4><Icon name={t.icon} size={15} /> {t.name}</h4>
            <p>{t.desc}</p>
            <p className="muted">Zaufanie ≥ {t.minTrust} · opinia ≥ {t.minOpinion} · wypowiedzenie {t.noticeMonths} mies.</p>
            <div className="dip-row"><Cost bag={t.cost} data={data} have={res} />{Object.keys(t.upkeep).length > 0 && <span className="muted">+ <Cost bag={t.upkeep} data={data} precision={2} />/mies.</span>}</div>
            <div className="dip-row">
              {ev && <Score ev={ev} />}
              <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
                onClick={() => act({ kind: "propose", target, treaty: k, favors: useFavors ? owed : 0 })}>Zaproponuj</button>
            </div>
            {!check.ok && <small className="neg">{check.reason}</small>}
          </article>;
        })}
      </div>
    </section>}

    <section className="leadership-section">
      <h3>Działania</h3>
      <div className="dip-actions">
        <ActionCard data={data} engine={engine} target={target} action="gift" act={act} gold={gift}
          extra={<select value={gift} onChange={(e) => setGift(Number(e.currentTarget.value))} aria-label="Wartość daru">{[25, 50, 100, 200].map((g) => <option key={g} value={g}>{g} złota{g >= d.def.rules.giftFavorGold ? " (+przysługa)" : ""}</option>)}</select>} />
        <ActionCard data={data} engine={engine} target={target} action={rel?.rival ? "unrival" : "rival"} act={act} />
        <ActionCard data={data} engine={engine} target={target} action={rel?.embargo ? "unembargo" : "embargo"} act={act} />
        <ActionCard data={data} engine={engine} target={target} action="insult" act={act} danger />
        <ActionCard data={data} engine={engine} target={target} action="denounce" act={act} />
        <ActionCard data={data} engine={engine} target={target} action="apologize" act={act} />
        <ActionCard data={data} engine={engine} target={target} action="demandTribute" act={act} evaluation={d.evaluateDemand(me, target, "tribute")} danger />
        {d.claimsOn(me, target).length > 0 && <UltimatumCard data={data} engine={engine} target={target} act={act} />}
      </div>
      <div className="dip-envoy parchment">
        <h4><Icon name="scroll" size={15} /> Dyplomata ({d.envoysUsed(me)} / {d.envoys(me)} zajętych)</h4>
        <select value={rel?.envoy ?? ""} aria-label="Zadanie dyplomaty" onChange={(e) => act({ kind: "envoy", target, task: (e.currentTarget.value || null) as EnvoyTask | null })}>
          {ENVOY_TASKS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <small>{ENVOY_TASKS.find((t) => t.id === (rel?.envoy ?? ""))?.desc}</small>
        {theirRel?.envoy === "improve" && <small className="pos">Ich dyplomata zabiega o nasze względy.</small>}
      </div>
    </section>

    {!d.nomadic(target) && theirCities.length > 0 && <section className="leadership-section">
      <h3>Roszczenia</h3>
      <div className="dip-claims">
        {theirCities.map((c) => {
          const claimed = d.claimsOf(me).find((x) => x.city === c);
          const can = d.canClaim(me, c);
          const name = engine.cityById.get(c)?.name ?? c;
          return <div key={c} className="dip-claim">
            <span>{name}</span>
            {claimed ? <>
              <span className="dip-chip">{claimed.historicMonths ? `Historyczne (${claimed.historicMonths} mies.)` : "Nasze roszczenie"}</span>
              <button type="button" className="city-button" onClick={() => act({ kind: "action", target, action: "dropClaim", city: c })}>Porzuć</button>
            </> : <>
              <Cost bag={d.claimCost(me, c)} data={data} have={res} />
              <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "action", target, action: "claim", city: c })}>Ogłoś roszczenie</button>
            </>}
          </div>;
        })}
      </div>
      {d.claimsOf(target).some((x) => engine.ownerOf(x.city) === me) && <p className="neg">Roszczą sobie nasze miasta: {d.claimsOn(target, me).map((x) => engine.cityById.get(x.city)?.name).join(", ")}.</p>}
    </section>}

    {!war && <WarDeclaration data={data} engine={engine} target={target} act={act} />}
  </div>;
}

function PactCard({ engine, pact, act }: { engine: Engine; pact: Pact; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const t = d.def.treaties[pact.kind];
  const price = d.betrayalPrice(me, pact);
  const directed = t.shape === "directed" ? (pact.a === me ? " (my dajemy)" : " (oni dają)") : "";
  return <article className="dip-pact parchment">
    <h4><Icon name={t.icon} size={15} /> {t.name}{directed}</h4>
    <p className="muted">Od {formatDate(pact.since, engine.content.rules.calendar.monthNames)}{pact.forced ? " · narzucony pokojem" : ""}</p>
    {pact.endsIn !== undefined ? <p className="neg">Wypowiedziany przez {pact.noticeBy === me ? "nas" : d.name(pact.noticeBy ?? "")}: wygasa za {pact.endsIn} mies.
      {pact.noticeBy === me && <button type="button" className="city-button" onClick={() => act({ kind: "withdrawNotice", pact: pact.id })}>Cofnij</button>}</p>
      : <div className="dip-row">
        <button type="button" className="city-button" title="Honorowe zakończenie: tylko drobna strata zaufania."
          onClick={() => act({ kind: "break", pact: pact.id, mode: "notice" })}>{t.noticeMonths ? `Wypowiedz (${t.noticeMonths} mies.)` : "Zakończ"}</button>
        <Confirm label="Zerwij natychmiast" danger onConfirm={() => act({ kind: "break", pact: pact.id, mode: "now" })}
          warn={<><b>Zdrada.</b> Ich zaufanie −{price.trust}, nasza reputacja −{price.reputation}, opinia {price.opinion}.{price.casusBelli ? " Dostaną powód do wojny." : ""}</>} />
      </div>}
  </article>;
}

function ActionCard({ data, engine, target, action, act, gold, extra, evaluation, danger }: {
  data: GameData; engine: Engine; target: Id; action: OneSidedAction; act: (a: DiplomacyAct) => void; gold?: number; extra?: ReactNode; evaluation?: Evaluation; danger?: boolean;
}) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const a = d.def.actions[action];
  const check = d.canAct(me, target, action, gold);
  const run = () => act({ kind: "action", target, action, gold });
  return <article className="dip-action parchment">
    <h4>{a.name}</h4>
    <p>{a.desc}</p>
    {extra}
    <div className="dip-row">
      {Object.keys(a.cost).length > 0 && <Cost bag={a.cost} data={data} have={engine.state.factions[me].resources} />}
      {evaluation && <Score ev={evaluation} />}
      {danger ? <Confirm label={a.name} disabled={!check.ok} onConfirm={run} warn={<>Tego nie da się cofnąć.{a.infamy ? ` Postrach +${a.infamy}.` : ""}</>} />
        : <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={run}>{a.name}</button>}
    </div>
    {!check.ok && <small className="neg">{check.reason}</small>}
  </article>;
}

function UltimatumCard({ data, engine, target, act }: { data: GameData; engine: Engine; target: Id; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const claims = d.claimsOn(me, target);
  const [city, setCity] = useState(claims[0]?.city);
  const a = d.def.actions.ultimatum;
  const check = d.canAct(me, target, "ultimatum", undefined, city);
  return <article className="dip-action parchment">
    <h4>{a.name}</h4>
    <p>{a.desc}</p>
    <select value={city} onChange={(e) => setCity(e.currentTarget.value)} aria-label="Miasto">{claims.map((c) => <option key={c.city} value={c.city}>{engine.cityById.get(c.city)?.name}</option>)}</select>
    <div className="dip-row">
      <Cost bag={a.cost} data={data} have={engine.state.factions[me].resources} />
      <Score ev={d.evaluateDemand(me, target, "ultimatum")} />
      <Confirm label="Postaw ultimatum" danger disabled={!check.ok} onConfirm={() => act({ kind: "action", target, action: "ultimatum", city })} warn={<>Odmowa da nam powód do wojny. Postrach +{a.infamy}.</>} />
    </div>
    {!check.ok && <small className="neg">{check.reason}</small>}
  </article>;
}

function WarDeclaration({ data, engine, target, act }: { data: GameData; engine: Engine; target: Id; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const cbs = d.casusBelli(me, target);
  const [cb, setCb] = useState(cbs[0]);
  const current = cbs.includes(cb) ? cb : cbs[0];
  const def = d.def.casusBelli[current];
  const [goal, setGoal] = useState(def.goals[0]);
  const g = def.goals.includes(goal) ? goal : def.goals[0];
  const check = d.canDeclareWar(me, target, current, g);
  const joiners = d.defenders(target).filter((x) => x !== me);
  return <section className="leadership-section dip-war">
    <h3>Wojna</h3>
    <div className="dip-row">
      <label>Powód <select value={current} onChange={(e) => setCb(e.currentTarget.value)}>{cbs.map((c) => <option key={c} value={c}>{d.def.casusBelli[c].name}</option>)}</select></label>
      <label>Cel <select value={g} onChange={(e) => setGoal(e.currentTarget.value)}>{def.goals.map((x) => <option key={x} value={x}>{d.def.warGoals[x]?.name ?? x}</option>)}</select></label>
    </div>
    <p>{def.desc} {d.def.warGoals[g]?.desc}</p>
    <div className="dip-row">
      <Cost bag={def.cost} data={data} have={engine.state.factions[me].resources} />
      {def.infamy > 0 && <span className="neg">Postrach +{def.infamy}</span>}
      {def.reputation > 0 && <span className="neg">Reputacja −{def.reputation}</span>}
    </div>
    {joiners.length > 0 && <p className="neg">Do obrony staną: {joiners.map((x) => d.name(x)).join(", ")}.</p>}
    {d.allies(me).length > 0 && <p className="muted">Wezwiemy sojuszników: {d.allies(me).map((x) => d.name(x)).join(", ")} (mogą odmówić).</p>}
    <Confirm label="Wypowiedz wojnę" danger disabled={!check.ok} onConfirm={() => act({ kind: "declareWar", target, cb: current, goal: g })}
      warn={<>{(check.breaks?.length ?? 0) > 0 && <>Zerwiemy układy: {check.breaks!.map((p) => d.def.treaties[p.kind].name).join(", ")}, to zdrada. </>}
        {check.truce && <>Łamiemy rozejm: ciężka zdrada. </>}Wojna z {d.name(target)}.</>} />
    {!check.ok && <small className="neg">{check.reason}</small>}
  </section>;
}

function WarsView({ data, engine, act }: { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const wars = d.wars();
  if (!wars.length) return <p className="dip-empty">Panuje pokój. Wojnę wypowiada się na karcie frakcji: potrzebny jest powód (roszczenie, zniewaga, zdrada, stara krew...) albo gotowość na napaść bez powodu.</p>;
  return <div className="dip-wars">{wars.map((w) => <WarCard key={w.id} data={data} engine={engine} war={w} mine={!!d.sideOf(w, me)} act={act} />)}</div>;
}

function WarCard({ data, engine, war, mine, act }: { data: GameData; engine: Engine; war: WarState; mine: boolean; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const score = d.warScore(war);
  const ours = d.scoreFor(war, me);
  const leader = war.attackers[0] === me || war.defenders[0] === me;
  const [terms, setTerms] = useState<PeaceTerm[]>([]);
  const options = mine ? d.peaceOptions(me, war) : [];
  const has = (t: PeaceTerm) => terms.some((x) => x.kind === t.kind && x.by === t.by && x.city === t.city);
  const toggle = (t: PeaceTerm) => setTerms(has(t) ? terms.filter((x) => !(x.kind === t.kind && x.by === t.by && x.city === t.city)) : [...terms, t]);
  const ev = leader ? d.evaluatePeace(me, war, terms) : undefined;
  const side = (fs: Id[]) => fs.map((f) => <span key={f} className="dip-chip" style={{ borderColor: data.scenario.factions.find((x) => x.id === f)?.color }}>{d.name(f)} · {Math.round(war.exhaustion[f] ?? 0)}%</span>);
  return <article className="dip-warcard parchment">
    <h4><Icon name="sword" size={16} /> {war.name}</h4>
    <p className="muted">Od {formatDate(war.start, engine.content.rules.calendar.monthNames)} · cel: {d.def.warGoals[war.goal]?.name}{war.targets?.length ? ` (${war.targets.map((c) => engine.cityById.get(c)?.name).join(", ")})` : ""} · bitwy: {war.battles}</p>
    <div className="dip-sides"><div><small>Napastnicy (wyczerpanie)</small>{side(war.attackers)}</div><div><small>Obrońcy (wyczerpanie)</small>{side(war.defenders)}</div></div>
    <div className="dip-warscore" title="Wynik wojny: lewo = obrońcy, prawo = napastnicy"><i style={{ left: `${50 + score / 2}%` }} /></div>
    <p>Wynik wojny dla nas: <b className={tone(ours)}>{sign(ours)}</b></p>
    <Lines lines={d.scoreLines(war)} total={score} />
    {Object.keys(war.occupied).length > 0 && <p className="muted">Okupowane: {Object.entries(war.occupied).map(([c, o]) => `${engine.cityById.get(c)?.name} (należy do ${d.name(o)}, trzyma ${d.name(engine.ownerOf(c) ?? "")})`).join("; ")}</p>}
    {mine && leader && <div className="dip-peace">
      <h4>Warunki pokoju</h4>
      <div className="dip-terms">
        {options.map((o, i) => <label key={i} className={o.term.by === "proposer" ? "neg" : ""}>
          <input type="checkbox" checked={has(o.term)} onChange={() => toggle(o.term)} /> {o.label}
          <small> ({d.def.peaceTerms[o.term.kind]?.desc})</small>
        </label>)}
      </div>
      <p className="muted">Bez warunków: biały pokój. Okupowane miasta, których pokój nie oddaje, wracają do właścicieli.</p>
      <div className="dip-row">
        {ev && <Score ev={ev} />}
        <button type="button" className="city-button" disabled={!d.canPeace(me, war.id, terms).ok} onClick={() => { act({ kind: "peace", war: war.id, terms }); setTerms([]); }}>Zaproponuj pokój</button>
      </div>
    </div>}
    {mine && !leader && <Confirm label="Wycofaj się z wojny" onConfirm={() => act({ kind: "leaveWar", war: war.id })} warn={<>Przywódca strony nam tego nie zapomni.</>} />}
  </article>;
}

function InboxView({ data, engine, act }: { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const list = (engine.state.diplomacy?.proposals ?? []).filter((p) => p.to === me);
  if (!list.length) return <p className="dip-empty">Brak propozycji. Gdy ktoś zaproponuje układ, wezwie nas do wojny albo postawi żądanie, pojawi się tutaj.</p>;
  return <div className="dip-inbox">{list.map((p) => {
    const war = p.war ? d.wars().find((w) => w.id === p.war) : undefined;
    let body = "";
    if (p.kind === "treaty" && p.treaty) body = `${d.def.treaties[p.treaty].name}: ${d.def.treaties[p.treaty].desc}`;
    if (p.kind === "peace") body = `Warunki: ${(p.terms ?? []).map((t) => `${d.def.peaceTerms[t.kind]?.name}${t.city ? ` ${engine.cityById.get(t.city)?.name}` : ""} (${t.by === "receiver" ? "dajemy my" : "dają oni"})`).join(", ") || "biały pokój"}.`;
    if (p.kind === "callToArms") body = `Sojusznik wzywa nas do wojny: ${war?.name ?? ""}. Odmowa kosztuje zaufanie i reputację.`;
    if (p.kind === "protection") body = `Płać ${d.protectionGold(me)} złota miesięcznie, a bandy ominą nasze miasta. Odmowa: napady trwają dalej.`;
    if (p.kind === "tribute") body = `Żądają ${p.gold} złota. Odmowa da im powód do wojny.`;
    if (p.kind === "ultimatum") body = `Żądają oddania ${engine.cityById.get(p.city ?? "")?.name}. Odmowa da im powód do wojny.`;
    return <article key={p.id} className="dip-proposal parchment">
      <h4><Icon name="scroll" size={15} /> {PROPOSAL_TITLES[p.kind]} · {d.name(p.from)}</h4>
      <p>{body}</p>
      <p className="muted">Odpowiedź do: {p.monthsLeft} mies. Milczenie to odmowa.</p>
      <div className="dip-row">
        <button type="button" className="city-button" onClick={() => act({ kind: "answer", proposal: p.id, accept: true })}>Przyjmij</button>
        <button type="button" className="city-button dip-danger" onClick={() => act({ kind: "answer", proposal: p.id, accept: false })}>Odrzuć</button>
      </div>
    </article>;
  })}</div>;
}

function RealmView({ data, engine, act }: { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const prof = d.profile(me);
  const pacts = d.pactsOf(me);
  return <div className="dip-realm">
    <section className="dip-meters">
      <Meter icon="crown" name="Nasza reputacja" value={d.reputation(me)} lines={[{ label: "Start", value: d.def.rules.reputationStart }]} hint="Łamanie słowa obniża ją u wszystkich; dotrzymanie wezwań podnosi." />
      <Meter icon="flag" name="Nasz postrach" value={d.infamy(me)} lines={[{ label: "Każdy miesiąc pokoju", value: -d.def.rules.infamyDecayPeace }]} hint="Wysoki postrach budzi strach, ale psuje opinię i sojusze." />
      <div className="dip-meter"><div className="dip-meter-head"><Icon name="scroll" size={14} /><span>Dyplomaci</span><b>{d.envoysUsed(me)} / {d.envoys(me)}</b></div><small className="muted">Więcej dzięki badaniom z gałęzi Diplomacy.</small></div>
      <div className="dip-meter"><div className="dip-meter-head"><Icon name="coins" size={14} /><span>Wpływy</span><b>{Math.floor(engine.state.factions[me].resources.influence ?? 0)}</b></div><small className="muted">Waluta dyplomacji: układy, roszczenia, wojny.</small></div>
    </section>
    <section className="leadership-section">
      <h3>{prof.name || d.name(me)} · {d.def.blocs[prof.bloc]?.name}</h3>
      {prof.desc && <p>{prof.desc}</p>}
      <div className="dip-traits">{prof.traits.map((t) => <span key={t} className="dip-chip" title={d.def.traits[t]?.desc}>{d.def.traits[t]?.name}</span>)}</div>
      <div className="dip-ethos">{d.def.ethos.map((a) => {
        const v = prof.ethos[a.id] ?? 0;
        return <div key={a.id} title={a.name}><small>{a.low}</small><div className="dip-bar signed"><i style={{ width: `${(v + 2) * 25}%` }} /></div><small>{a.high}</small></div>;
      })}</div>
    </section>
    <section className="leadership-section">
      <h3>Wszystkie nasze układy ({pacts.length})</h3>
      {pacts.length ? <div className="dip-pacts">{pacts.map((p) => <div key={p.id}><small>{d.name(d.partner(p, me))}</small><PactCard engine={engine} pact={p} act={act} /></div>)}</div> : <p className="muted">Brak.</p>}
    </section>
    <section className="leadership-section">
      <h3>Nasze roszczenia</h3>
      {d.claimsOf(me).length ? <ul className="dip-lines">{d.claimsOf(me).map((c) => <li key={c.city}><span>{engine.cityById.get(c.city)?.name} ({d.name(engine.ownerOf(c.city) ?? "")})</span><b>{c.historicMonths ? `historyczne · ${c.historicMonths} mies.` : "ogłoszone"}</b></li>)}</ul> : <p className="muted">Brak.</p>}
      <p className="muted">Rozejmy: {(engine.state.diplomacy?.truces ?? []).filter((t) => t.a === me || t.b === me).map((t) => `${d.name(t.a === me ? t.b : t.a)} (${t.monthsLeft} mies.)`).join(", ") || "brak"}.</p>
      <p className="muted">{data.scenario.name}</p>
    </section>
  </div>;
}
