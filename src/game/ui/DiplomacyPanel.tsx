import { useState, type ReactNode } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { OneSidedAction, TreatyKind } from "../../core/data/diplomacy";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import { ATTITUDE_NAMES, type DiplomacyAct, type EnvoyTask, type Evaluation, type Line, type Pact, type PeaceTerm, type Proposal, type WarState } from "../../core/sim/diplomacy";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { EnclaveSection } from "./EnclaveSection";
import "./diplomacy.css";

type Tab = "factions" | "wars" | "inbox" | "federation" | "council" | "realm";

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
  fedFound: "Zaproszenie do federacji",
  fedVote: "Głosowanie w federacji",
  councilJoin: "Zaproszenie do Rady Azeroth",
  councilVote: "Głosowanie w Radzie Azeroth",
  trade: "Propozycja wymiany",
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

export function DiplomacyPanel({ data, engine, onCommand, onClose, onTrade }: {
  data: GameData;
  engine: Engine;
  onCommand: (command: Command) => void;
  onClose: () => void;
  onTrade: (partner: Id) => void;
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
      <button type="button" aria-pressed={tab === "federation"} onClick={() => setTab("federation")}><Icon name="banner" size={16} /> Federacja</button>
      <button type="button" aria-pressed={tab === "council"} onClick={() => setTab("council")}><Icon name="castle" size={16} /> Rada Azeroth</button>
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
        {selected && <FactionView data={data} engine={engine} target={selected} act={act} onCommand={onCommand} goWars={() => setTab("wars")} onTrade={onTrade} />}
      </div> : <p className="dip-empty">Nie znamy jeszcze żadnej frakcji. Wyślij zwiadowców: kontakt nawiązuje się, gdy zobaczymy ich miasta, obóz lub oddziały.</p>)}
      {tab === "wars" && <WarsView data={data} engine={engine} act={act} />}
      {tab === "inbox" && <InboxView data={data} engine={engine} act={act} />}
      {tab === "federation" && <FederationView data={data} engine={engine} act={act} />}
      {tab === "council" && <CouncilView data={data} engine={engine} act={act} />}
      {tab === "realm" && <RealmView data={data} engine={engine} act={act} />}
    </div>
  </aside>;
}

function FactionView({ data, engine, target, act, goWars, onTrade, onCommand }: { onCommand: (command: Command) => void; data: GameData; engine: Engine; target: Id; act: (a: DiplomacyAct) => void; goWars: () => void; onTrade: (partner: Id) => void }) {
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
  const treaties = Object.keys(d.def.treaties) as TreatyKind[];
  const lord = d.overlordOf(target);
  const ourSubject = lord === me;
  const pacts = d.pactsBetween(me, target);
  const theirCities = engine.owned(target);
  const enclave = d.enclave(target);
  return <div className="dip-detail">
    <header className="dip-head parchment">
      <span className="dip-swatch big" style={{ background: data.scenario.factions.find((x) => x.id === target)?.color }} />
      <div>
        <h3>{d.name(target)}</h3>
        <p className="muted">{d.def.blocs[prof.bloc]?.name ?? prof.bloc}{prof.leader ? ` · przywódca: ${prof.leader}` : ""}{d.nomadic(target) ? " · koczownicy" : enclave ? " · neutralna enklawa" : ""}
          {lord ? ` · ${d.def.treaties[d.subjectPact(target)!.kind].name}: ${d.name(lord)}` : ""}{d.fed.of(target) ? ` · ${d.fed.of(target)!.name}` : ""}{d.council.member(target) ? " · Rada Azeroth" : ""}</p>
        {prof.desc && <p>{prof.desc}</p>}
        <div className="dip-traits">
          {prof.traits.map((t) => <span key={t} className="dip-chip" title={d.def.traits[t]?.desc}>{d.def.traits[t]?.name ?? t}</span>)}
        </div>
      </div>
      <div className="dip-attitude"><small>Postawa wobec nas</small><b>{ATTITUDE_NAMES[d.attitude(target, me)]}</b>
        {war && <button type="button" className="dip-chip neg" onClick={goWars}>W stanie wojny</button>}
        <button type="button" className="city-button" onClick={() => onTrade(target)}>Handluj</button>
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

    {enclave && <EnclaveSection data={data} engine={engine} enclave={target} onCommand={onCommand} />}

    {ourSubject && <section className="leadership-section">
      <h3>Nasz podległy</h3>
      <div className="dip-meters">
        <Meter icon="crown" name="Lojalność" value={d.loyalty(target)} lines={d.loyaltyLines(target)} hint="Niska lojalność to ryzyko buntu." />
      </div>
      {d.subjectPact(target)?.kind === "vassal" && (d.subjectPact(target)!.integrating !== undefined
        ? <p>Wcielanie: jeszcze {d.subjectPact(target)!.integrating} mies.</p>
        : (() => { const c = d.canIntegrate(me, target); return <div className="dip-row">
          <Cost bag={d.def.rules.integrateCost} data={data} have={res} />
          <Confirm label="Wcielenie" disabled={!c.ok} onConfirm={() => act({ kind: "integrate", subject: target })} warn={<>Po {d.def.rules.integrateMonths} mies. ich miasta, ludzie i wojska staną się nasze. Lojalność poniżej 40 wstrzyma wcielanie.</>} />
          {!c.ok && <small className="neg">{c.reason}</small>}
        </div>; })())}
    </section>}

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
          if (enclave && !engine.enclaves.def(target)?.treaties.includes(k)) return null;
          const ev = d.hasTrait(target, "noDiplomacy") ? undefined : d.evaluateTreaty(me, target, k, useFavors ? owed : 0);
          return <article key={k} className="dip-treaty parchment">
            <h4><Icon name={t.icon} size={15} /> {t.name}</h4>
            <p>{t.desc}</p>
            <p className="muted">Zaufanie ≥ {t.minTrust} · opinia ≥ {t.minOpinion} · wypowiedzenie {t.noticeMonths} mies.</p>
            <div className="dip-row"><Cost bag={t.cost} data={data} have={res} />{Object.keys(t.upkeep).length > 0 && <span className="muted">+ <Cost bag={t.upkeep} data={data} precision={2} />/mies.</span>}</div>
            <div className="dip-row">
              {ev && <Score ev={ev} />}
              <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
                onClick={() => act({ kind: "propose", target, treaty: k, favors: useFavors ? owed : 0 })}>{t.subject ? "Zażądaj hołdu" : t.shape === "directed" ? "Zaoferuj" : "Zaproponuj"}</button>
            </div>
            {!check.ok && <small className="neg">{check.reason}</small>}
            {(k === "protectorate" || k === "guarantee") && (() => {
              const inv = d.canPropose(me, target, k, true);
              const iev = d.evaluateTreaty(me, target, k, useFavors ? owed : 0, true);
              return <div className="dip-row dip-inverse">
                <Score ev={iev} />
                <button type="button" className="city-button" disabled={!inv.ok} title={inv.reason}
                  onClick={() => act({ kind: "propose", target, treaty: k, favors: useFavors ? owed : 0, inverse: true })}>{k === "protectorate" ? "Poproś o opiekę" : "Poproś o gwarancję"}</button>
                {!inv.ok && <small className="neg">{inv.reason}</small>}
              </div>;
            })()}
          </article>;
        })}
      </div>
    </section>}

    <section className="leadership-section">
      <h3>Działania</h3>
      <div className="dip-actions">
        <ActionCard data={data} engine={engine} target={target} action="gift" act={act} gold={gift}
          extra={<select value={gift} onChange={(e) => setGift(Number(e.currentTarget.value))} aria-label="Wartość daru">{[25, 50, 100, 200].map((g) => <option key={g} value={g}>{g} złota{g >= d.def.rules.giftFavorGold ? " (+przysługa)" : ""}</option>)}</select>} />
        {!enclave && <ActionCard data={data} engine={engine} target={target} action={rel?.rival ? "unrival" : "rival"} act={act} />}
        <ActionCard data={data} engine={engine} target={target} action={rel?.embargo ? "unembargo" : "embargo"} act={act} />
        <ActionCard data={data} engine={engine} target={target} action={rel?.closed ? "openBorders" : "closeBorders"} act={act} />
        <ActionCard data={data} engine={engine} target={target} action="insult" act={act} danger />
        {!enclave && <ActionCard data={data} engine={engine} target={target} action="denounce" act={act} />}
        <ActionCard data={data} engine={engine} target={target} action="apologize" act={act} />
        {!enclave && <ActionCard data={data} engine={engine} target={target} action="demandTribute" act={act} evaluation={d.evaluateDemand(me, target, "tribute")} danger />}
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

    {!enclave && <SpySection data={data} engine={engine} target={target} act={act} />}
    {d.hasTrait(target, "racketeer") && <MercenarySection data={data} engine={engine} band={target} act={act} />}
    {!enclave && <FederationInvite engine={engine} target={target} act={act} />}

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

    {!war && !enclave && <WarDeclaration data={data} engine={engine} target={target} act={act} />}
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
    {!mine && (() => {
      const can = d.canMediate(me, war.id);
      const ev = d.mediationLines(me, war);
      return <div className="dip-row">
        <span className="muted">Mediacja (30 wpływów): napastnik</span><Score ev={ev.a} /><span className="muted">obrońca</span><Score ev={ev.d} />
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "mediate", war: war.id })}>Pośrednicz w pokoju</button>
        {!can.ok && <small className="neg">{can.reason}</small>}
      </div>;
    })()}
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
    if (p.kind === "treaty" && p.inverse && p.treaty) body = `Proszą, byśmy przyjęli ich pod naszą opiekę: ${d.def.treaties[p.treaty].name}.`;
    if (p.kind === "fedFound") body = p.federation ? `Zaproszenie do federacji ${d.fed.all().find((x) => x.id === p.federation)?.name ?? ""}.` : `Propozycja założenia federacji${p.name ? ` „${p.name}”` : ""}.`;
    if (p.kind === "fedVote") { const v = d.fed.of(me)?.vote; body = v ? `Wniosek ${d.name(v.by)}: ${({ invite: "zaproszenie", expel: "wykluczenie", centralize: "centralizacja", succession: "zmiana sukcesji", warVote: "zmiana zasad wojny" } as const)[v.kind]}${v.target ? ` (${d.name(v.target)})` : ""}. Przyjmij = głos za.` : "Głosowanie zakończone."; }
    if (p.kind === "trade" && p.offer) { const list = (items: typeof p.offer.give) => items.map((i) => engine.trade.itemName(i, p.offer!.months)).join(", "); body = `Dają nam: ${list(p.offer.give)}. Chcą: ${list(p.offer.take)}.`; }
    if (p.kind === "councilJoin") body = "Zasiądziemy w Radzie Azeroth: głos w sprawach świata, ale uchwały będą nas wiązać.";
    if (p.kind === "councilVote") { const v = d.council.state?.vote; body = v ? `${v.repeal ? "Uchylenie: " : ""}${d.def.resolutions[v.resolution]?.name}${v.target ? ` (${d.name(v.target)})` : ""}: ${d.def.resolutions[v.resolution]?.desc} Przyjmij = głos za.` : "Głosowanie zakończone."; }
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

function SpySection({ data, engine, target, act }: { data: GameData; engine: Engine; target: Id; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const [third, setThird] = useState<Id>("");
  const others = d.contacts(me).filter((x) => x !== target);
  const running = d.spy.running(me, target)[0];
  return <section className="leadership-section">
    <h3>Wywiad i operacje</h3>
    <div className="dip-meters">
      <Meter icon="eye" name="Nasza sieć u nich" value={d.spy.network(me, target)} lines={[{ label: "Rośnie z dyplomatą w zadaniu „Sieć informatorów”", value: d.def.rules.networkGrowth }, { label: "Bez niego zanika", value: -d.def.rules.networkDecay }]} />
      <Meter icon="shield" name="Ich kontrwywiad" value={d.spy.defense(target)} lines={d.spy.defenseLines(target)} />
    </div>
    {running ? <p>Trwa: {d.def.operations[running.op]?.name} (jeszcze {running.monthsLeft} mies.).</p> : <div className="dip-actions">
      {Object.entries(d.def.operations).map(([id, op]) => {
        const can = d.spy.canStart(me, target, id, third || undefined);
        const odds = d.spy.odds(me, target, id);
        return <article key={id} className="dip-action parchment">
          <h4>{op.name}</h4>
          <p>{op.desc}</p>
          <p className="muted">Sieć ≥ {op.network} · {op.months} mies. · szansa {odds.success}% · wykrycie {odds.detect}%</p>
          {id === "frame" && <select value={third} onChange={(e) => setThird(e.currentTarget.value)} aria-label="Komu podrzucić dowody">
            <option value="">Komu podrzucić dowody?</option>{others.map((o) => <option key={o} value={o}>{d.name(o)}</option>)}</select>}
          <div className="dip-row">
            <Cost bag={op.cost} data={data} have={engine.state.factions[me].resources} />
            <Confirm label="Rozpocznij" disabled={!can.ok} onConfirm={() => act({ kind: "operation", target, op: id, third: third || undefined })} warn={<>Wpadka da im powód do wojny i zniszczy część sieci.</>} />
          </div>
          {!can.ok && <small className="neg">{can.reason}</small>}
        </article>;
      })}
    </div>}
  </section>;
}

function MercenarySection({ data, engine, band, act }: { data: GameData; engine: Engine; band: Id; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const options = d.contacts(me).filter((x) => x !== band);
  const [against, setAgainst] = useState<Id>(options[0] ?? "");
  const can = d.canHireRaiders(me, band, against);
  return <section className="leadership-section">
    <h3>Najemne bandy</h3>
    <p className="dip-their">Za złoto {d.name(band)} skieruje następny napad na wskazaną frakcję. Jeśli wyjdzie na jaw, ofiara dostanie powód do wojny.</p>
    <div className="dip-row">
      <select value={against} onChange={(e) => setAgainst(e.currentTarget.value)} aria-label="Cel napadu">{options.map((o) => <option key={o} value={o}>{d.name(o)}</option>)}</select>
      <Cost bag={{ gold: d.def.rules.mercenaryGold }} data={data} have={engine.state.factions[me].resources} />
      <Confirm label="Wynajmij" disabled={!can.ok} onConfirm={() => act({ kind: "hireRaiders", band, against })} warn={<>Banda uderzy w {d.name(against)}.</>} />
    </div>
    {!can.ok && <small className="neg">{can.reason}</small>}
  </section>;
}

function FederationInvite({ engine, target, act }: { engine: Engine; target: Id; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const ours = d.fed.of(me);
  if (ours?.members.includes(target)) return null;
  if (ours) {
    const can = d.fed.canVote(me, "invite", target);
    return <section className="leadership-section"><h3>Federacja</h3>
      <div className="dip-row"><Score ev={d.fed.evaluateJoin(target, ours, me)} />
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "federation", op: "vote", vote: "invite", target })}>Wnioskuj o zaproszenie do {ours.name}</button>
        {!can.ok && <small className="neg">{can.reason}</small>}</div></section>;
  }
  const can = d.fed.canFound(me, target);
  if (!d.has(me, target, "alliance")) return null;
  return <section className="leadership-section"><h3>Federacja</h3>
    <div className="dip-row"><Score ev={d.fed.evaluateJoin(target, undefined, me)} />
      <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "federation", op: "found", partner: target })}>Załóż federację (100 wpływów)</button>
      {!can.ok && <small className="neg">{can.reason}</small>}</div></section>;
}

function FederationView({ engine, act }: { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const x = d.fed.of(me);
  const [expel, setExpel] = useState<Id>("");
  const others = d.fed.all().filter((y) => y !== x);
  if (!x) return <div className="dip-realm">
    <p className="dip-empty">Nie należymy do żadnej federacji. Federację zakłada się z sojusznikiem (karta frakcji). Przymierze i Horda istnieją od początku, gdy w grze są co najmniej dwie ich frakcje.</p>
    {others.map((y) => <p key={y.id} className="dip-their">{y.name}: {y.members.map((m) => d.name(m)).join(", ")} · przywódca {d.name(y.leader)}</p>)}
  </div>;
  const level = d.def.federationLevels;
  const cohesion = d.fed.cohesionTarget(x);
  return <div className="dip-realm">
    <section className="leadership-section">
      <h3>{x.name} · przywódca: {d.name(x.leader)}</h3>
      <div className="dip-meters">
        <Meter icon="banner" name="Spójność" value={x.cohesion} lines={cohesion} hint="Dąży do celu wyliczonego z poniższych powodów." />
        <div className="dip-meter"><div className="dip-meter-head"><Icon name="coins" size={14} /><span>Fundusz wojenny</span><b>{Math.round(x.budget)}</b></div><small className="muted">Składka {Math.round(d.fed.budgetShare(x) * 100)}% dochodu złota; wypłaty dla członków w wojnie.</small></div>
      </div>
      <ul className="dip-lines">{x.members.map((m) => <li key={m}><span>{d.name(m)}{m === x.leader ? " (przywódca)" : ""}{x.leaving?.[m] ? ` · odchodzi za ${x.leaving[m]} mies.` : ""}</span><b>głos {d.fed.weight(m)}</b></li>)}</ul>
    </section>
    <section className="leadership-section">
      <h3>Centralizacja: {x.centralization} / 5</h3>
      <ul className="dip-lines">{level.map((l) => <li key={l.level} className={l.level <= x.centralization ? "" : "muted"}><span>{l.level}. {l.name}: {l.desc}</span><b>{l.level <= x.centralization ? "✓" : ""}</b></li>)}</ul>
      <p className="dip-their">Sukcesja: {d.def.federationLaws.succession[x.succession]} · Wojny zaczepne: {d.def.federationLaws.warVote[x.warVote]}</p>
    </section>
    <section className="leadership-section">
      <h3>Głosowania</h3>
      {x.vote ? <div className="dip-row"><span className="dip-their">Trwa: {x.vote.kind}{x.vote.target ? ` (${d.name(x.vote.target)})` : ""} · {x.vote.monthsLeft} mies. · głosy: {Object.entries(x.vote.votes).map(([m, v]) => `${d.name(m)} ${v ? "za" : "przeciw"}`).join(", ")}</span>
        {x.vote.votes[me] === undefined && x.members.includes(me) && <><button type="button" className="city-button" onClick={() => act({ kind: "federation", op: "cast", yes: true })}>Za</button><button type="button" className="city-button dip-danger" onClick={() => act({ kind: "federation", op: "cast", yes: false })}>Przeciw</button></>}</div>
        : <div className="dip-row">
          <button type="button" className="city-button" disabled={!d.fed.canVote(me, "centralize").ok} title={d.fed.canVote(me, "centralize").reason} onClick={() => act({ kind: "federation", op: "vote", vote: "centralize" })}>Wniosek: centralizacja (80 wpływów)</button>
          <select value={x.succession} onChange={(e) => act({ kind: "federation", op: "vote", vote: "succession", succession: e.currentTarget.value as never })} aria-label="Sukcesja">{Object.entries(d.def.federationLaws.succession).map(([k, v]) => <option key={k} value={k}>Sukcesja: {v}</option>)}</select>
          <select value={x.warVote} onChange={(e) => act({ kind: "federation", op: "vote", vote: "warVote", warVote: e.currentTarget.value as never })} aria-label="Wojny">{Object.entries(d.def.federationLaws.warVote).map(([k, v]) => <option key={k} value={k}>Wojny: {v}</option>)}</select>
          <select value={expel} onChange={(e) => setExpel(e.currentTarget.value)} aria-label="Wykluczenie"><option value="">Wyklucz członka…</option>{x.members.filter((m) => m !== me).map((m) => <option key={m} value={m}>{d.name(m)}</option>)}</select>
          {expel && <Confirm label="Wniosek o wykluczenie" danger onConfirm={() => act({ kind: "federation", op: "vote", vote: "expel", target: expel })} warn={<>Wykluczeni nie zapomną.</>} />}
        </div>}
    </section>
    <section className="leadership-section">
      <h3>Wyjście</h3>
      <div className="dip-row">
        {!x.leaving?.[me] && <button type="button" className="city-button" onClick={() => act({ kind: "federation", op: "leave", mode: "notice" })}>Wypowiedz członkostwo (12 mies.)</button>}
        <Confirm label="Opuść natychmiast" danger onConfirm={() => act({ kind: "federation", op: "leave", mode: "now" })} warn={<>Reputacja −10, członkowie stracą do nas zaufanie.</>} />
      </div>
    </section>
  </div>;
}

function CouncilView({ engine, act }: { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void }) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const c = d.council.state;
  const [targets, setTargets] = useState<Record<string, Id>>({});
  if (!c) {
    const can = d.council.canFound(me);
    return <div className="dip-realm">
      <p className="dip-empty">Rada Azeroth jeszcze nie istnieje. Może ją zwołać dwór, który ma ambasady na co najmniej {d.def.rules.councilMinMembers - 1} innych dworach. Przystąpią ci, którzy zechcą.</p>
      <div className="dip-row"><button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "council", op: "found" })}>Zwołaj Radę (120 wpływów)</button>{!can.ok && <small className="neg">{can.reason}</small>}</div>
    </div>;
  }
  const member = c.members.includes(me);
  const total = c.members.reduce((s, m) => s + d.council.weight(m), 0);
  return <div className="dip-realm">
    <section className="leadership-section">
      <h3>Rada Azeroth · od {formatDate(c.founded, engine.content.rules.calendar.monthNames)}</h3>
      <ul className="dip-lines">{c.members.map((m) => <li key={m}><span>{d.name(m)}</span><b title={d.council.weightLines(m).map((l) => `${l.label}: ${l.value}`).join("\n")}>{d.council.weight(m)} głosów ({Math.round(d.council.weight(m) / Math.max(1, total) * 100)}%)</b></li>)}</ul>
      <div className="dip-row">{member ? <Confirm label="Opuść Radę" onConfirm={() => act({ kind: "council", op: "leave" })} warn={<>Reputacja −2.</>} /> : <button type="button" className="city-button" onClick={() => act({ kind: "council", op: "join" })}>Zasiądź w Radzie</button>}</div>
    </section>
    <section className="leadership-section">
      <h3>Obowiązujące uchwały</h3>
      {c.passed.length ? <div className="dip-actions">{c.passed.map((p, i) => <article key={i} className="dip-action parchment"><h4>{d.def.resolutions[p.id]?.name}{p.target ? `: ${d.name(p.target)}` : ""}</h4><p>{d.def.resolutions[p.id]?.desc}</p>
        {member && !c.vote && <button type="button" className="city-button" onClick={() => act({ kind: "council", op: "propose", resolution: p.id, target: p.target, repeal: true })}>Wniosek o uchylenie</button>}</article>)}</div> : <p className="muted">Brak.</p>}
    </section>
    <section className="leadership-section">
      <h3>Głosowanie</h3>
      {c.vote ? <div className="dip-row"><span className="dip-their">{c.vote.repeal ? "Uchylenie: " : ""}{d.def.resolutions[c.vote.resolution]?.name}{c.vote.target ? ` (${d.name(c.vote.target)})` : ""} · wnioskuje {d.name(c.vote.by)} · {c.vote.monthsLeft} mies. · {Object.entries(c.vote.votes).map(([m, v]) => `${d.name(m)} ${v ? "za" : "przeciw"}`).join(", ")}</span>
        {member && c.vote.votes[me] === undefined && <><button type="button" className="city-button" onClick={() => act({ kind: "council", op: "cast", yes: true })}>Za</button><button type="button" className="city-button dip-danger" onClick={() => act({ kind: "council", op: "cast", yes: false })}>Przeciw</button></>}</div>
        : member ? <div className="dip-actions">{Object.entries(d.def.resolutions).filter(([id]) => !d.council.inForce(id) || d.def.resolutions[id].needsTarget).map(([id, r]) => {
          const target = targets[id] ?? "";
          const can = d.council.canPropose(me, id, target || undefined);
          const voters = c.members.map((m) => ({ m, ev: d.council.evaluateVote(m, { resolution: id, target: target || undefined, by: me }) }));
          const yes = voters.filter((v) => v.ev.accept).reduce((s, v) => s + d.council.weight(v.m), 0);
          return <article key={id} className="dip-action parchment">
            <h4>{r.name}</h4><p>{r.desc}</p>
            {r.needsTarget && <select value={target} onChange={(e) => setTargets({ ...targets, [id]: e.currentTarget.value })} aria-label="Frakcja"><option value="">Wskaż frakcję…</option>{engine.state.factionOrder.filter((f) => f !== me).map((f) => <option key={f} value={f}>{d.name(f)}</option>)}</select>}
            <p className="muted">Szacunek głosów za: {yes} z {total}</p>
            <div className="dip-row"><button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "council", op: "propose", resolution: id, target: target || undefined })}>Złóż wniosek (30 wpływów)</button></div>
            {!can.ok && <small className="neg">{can.reason}</small>}
          </article>;
        })}</div> : <p className="muted">Tylko członkowie składają wnioski.</p>}
    </section>
  </div>;
}
