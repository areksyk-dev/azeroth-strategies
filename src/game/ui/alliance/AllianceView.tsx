import { useState, type CSSProperties } from "react";
import type { AllianceTypeDef } from "../../../core/data/alliances";
import type { Succession, WarVote } from "../../../core/data/diplomacy";
import type { GameData, Id } from "../../../core/data/types";
import type { Federation, FedVoteKind } from "../../../core/sim/federations";
import { Cost } from "../hud";
import { Icon } from "../Icon";
import { BonusList } from "../RaceSection";
import { colorOf, Lines, Need, signed, Sure, Swatch, Why, type ViewProps } from "./parts";

const VOTES: Record<FedVoteKind, string> = { invite: "zaproszenie", expel: "wykluczenie", centralize: "większa centralizacja", succession: "zmiana sukcesji", warVote: "zmiana zasad wojny", reform: "nowy typ sojuszu", law: "zmiana prawa" };

/** Our alliance: what kind it is, how far it has grown, who leads it and by what laws. */
export function AllianceView({ data, engine, act }: ViewProps) {
  const d = engine.diplomacy, me = engine.state.player;
  const x = d.fed.of(me);
  if (!x) return <NoAlliance data={data} engine={engine} act={act} />;
  const type = d.fed.type(x), rules = d.alliances.rules;
  const from = rules.levels[x.level - 1], to = rules.levels[x.level];
  const target = d.fed.cohesionTarget(x);
  const goal = Math.max(0, Math.min(100, target.reduce((s, l) => s + l.value, 0)));
  const growth = Math.round((x.cohesion - rules.experienceAt) * rules.experiencePer * 10) / 10;
  return <div className="dip-realm" style={{ "--ally": type.color } as CSSProperties}>
    <header className="ally-head">
      <span className="ally-crest"><Icon name={type.icon} size={38} color="#f3e2bd" /></span>
      <div>
        <h3>{x.name}</h3>
        <p className="senate-seatline">{type.name} · „{type.tagline}”</p>
        <p>{type.description}</p>
      </div>
      <div className="ally-level">
        <b>Poziom {x.level}</b>
        <progress max={to ? to - from : 1} value={to ? Math.max(0, x.experience - from) : 1} aria-label="Doświadczenie sojuszu" />
        <small>{to ? `${Math.round(x.experience)} / ${to} doświadczenia, ${growth >= 0 ? "+" : ""}${String(growth).replace(".", ",")} na miesiąc` : "Najwyższy poziom"}</small>
      </div>
    </header>

    <section className="leadership-section">
      <h3>Co daje ten sojusz</h3>
      <Perks data={data} type={type} level={x.level} leader={x.leader === me} />
    </section>

    <section className="leadership-section ally-two">
      <div>
        <h3>Członkowie</h3>
        <ul className="senate-roll">{x.members.map((m) => <li key={m}><Swatch color={colorOf(data, m)} name={d.name(m)}>{m === x.leader && <Icon name="crown" size={12} />}{x.leaving?.[m] ? <small> odchodzi za {x.leaving[m]} mies.</small> : null}</Swatch>
          <b>{d.senate.weight(x, m)} głosów</b></li>)}</ul>
        <p className="dip-their">Wspólna kasa: <b>{Math.round(x.budget)}</b> złota. Składka: {Math.round(d.fed.budgetShare(x) * 100)}% dochodu złota. Kasa wypłaca pieniądze członkom, którzy walczą.</p>
      </div>
      <div>
        <h3>Spójność: {Math.round(x.cohesion)}</h3>
        <progress className="ally-cohesion" max={100} value={x.cohesion} aria-label="Spójność" />
        <p className="dip-their">{goal > x.cohesion ? "Rośnie do" : goal < x.cohesion ? "Spada do" : "Stoi na"} {goal}. Powyżej {rules.experienceAt} sojusz zdobywa doświadczenie.</p>
        <Lines lines={target} total={goal} />
      </div>
    </section>

    <Leadership data={data} engine={engine} act={act} x={x} />
    <Statutes data={data} engine={engine} act={act} x={x} />

    <section className="leadership-section">
      <h3>Wyjście</h3>
      <div className="dip-row">
        {!x.leaving?.[me] && <button type="button" className="city-button" onClick={() => act({ kind: "federation", op: "leave", mode: "notice" })}>Wypowiedz członkostwo (12 mies.)</button>}
        <Sure label="Opuść natychmiast" onConfirm={() => act({ kind: "federation", op: "leave", mode: "now" })} warn={<>Reputacja −10, a dawni sojusznicy stracą do nas zaufanie.</>} />
      </div>
    </section>
    <Others data={data} engine={engine} act={act} />
  </div>;
}

function Perks({ data, type, level, leader }: { data: GameData; type: AllianceTypeDef; level: number; leader?: boolean }) {
  return <ol className="ally-perks">{type.perks.map((p, i) => <li key={p.name} data-on={i < level}>
    <small>Poziom {i + 1}</small><b>{p.name}</b>
    <BonusList content={data.content} bonuses={p.bonuses} />
    {p.leader && <div className={leader ? "ally-lead mine" : "ally-lead"}><small>Przywódca dodatkowo</small><BonusList content={data.content} bonuses={p.leader} /></div>}
  </li>)}</ol>;
}

function Leadership({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player;
  const chamber = d.fed.type(x).chamber;
  const can = d.fed.canChallenge(me);
  const odds = x.leader !== me ? d.fed.challengeOdds(x, me) : undefined;
  return <section className="leadership-section">
    <h3>Przywództwo: {d.name(x.leader)}</h3>
    <p className="dip-their">Sukcesja: {d.def.federationLaws.succession[x.succession]}.{x.mandate ? ` Przywódca ma mandat jeszcze na ${x.mandate} mies.; wcześniej odbierze mu miejsce tylko wyzwanie.` : ""}</p>
    {odds && <article className="dip-action parchment ally-challenge">
      <h4><Icon name={odds.mode === "duel" ? "sword" : "scroll"} size={15} /> {chamber.challengeName}</h4>
      <p>{odds.mode === "duel" ? "Wyzywamy przywódcę do walki przy świadkach, do pierwszej krwi. Zwycięzca prowadzi sojusz przez dziesięć lat." : "Prosimy członków, by wybrali między nami a przywódcą. Zwycięzca prowadzi sojusz przez dziesięć lat."}</p>
      <div className="dip-row"><Cost bag={d.alliances.rules.challengeCost} data={data} have={engine.state.factions[me].resources} />
        <Why evaluation={{ score: odds.mode === "duel" ? odds.chance : odds.yes - odds.no, lines: odds.lines, accept: odds.chance > 50 }} className={odds.chance > 50 ? "pos" : "neg"}>
          {odds.mode === "duel" ? `Szansa ${odds.chance}%` : `Głosy ${odds.yes} : ${odds.no}`}</Why>
        <Sure label="Rzuć wyzwanie" disabled={!can.ok} title={can.reason} onConfirm={() => act({ kind: "federation", op: "challenge" })} warn={<>Porażka kosztuje 5 reputacji i 10 spójności, a przywódca zapamięta to w obu przypadkach.</>} /></div>
      <Need {...can} />
    </article>}
  </section>;
}

function Statutes({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player;
  const [expel, setExpel] = useState<Id>("");
  const others = d.alliances.types.filter((t) => t.id !== x.type && d.fed.canBe(t.id, x.members, x.leader).ok);
  const [reform, setReform] = useState<Id>("");
  const next = others.find((t) => t.id === reform);
  const centralize = d.fed.canVote(me, "centralize");
  const change = next && d.fed.canVote(me, "reform", undefined, next.id);
  const vote = (kind: FedVoteKind, more: { target?: Id; type?: Id; succession?: Succession; warVote?: WarVote; law?: Id; option?: Id } = {}) => act({ kind: "federation", op: "vote", vote: kind, ...more });
  return <section className="leadership-section">
    <h3>Statut</h3>
    <ul className="dip-lines">{d.def.federationLevels.map((l) => <li key={l.level} className={l.level <= x.centralization ? "" : "muted"}><span>Centralizacja {l.level}. {l.name}: {l.desc}</span><b>{l.level <= x.centralization ? "✓" : ""}</b></li>)}</ul>
    {x.vote ? <div className="dip-row"><span className="dip-their">Trwa głosowanie: {VOTES[x.vote.kind]}{x.vote.law ? ` (${d.alliances.laws.find((l) => l.id === x.vote!.law)?.options.find((o) => o.id === x.vote!.option)?.name})` : ""}{x.vote.target ? ` (${d.name(x.vote.target)})` : ""} · {x.vote.monthsLeft} mies. · {Object.entries(x.vote.votes).map(([m, v]) => `${d.name(m)} ${v ? "za" : "przeciw"}`).join(", ")}</span>
      {x.vote.votes[me] === undefined && <><button type="button" className="city-button" onClick={() => act({ kind: "federation", op: "cast", yes: true })}>Za</button><button type="button" className="city-button dip-danger" onClick={() => act({ kind: "federation", op: "cast", yes: false })}>Przeciw</button></>}</div>
      : <div className="ally-statutes">
        <div><button type="button" className="city-button" disabled={!centralize.ok} title={centralize.reason} onClick={() => vote("centralize")}>Większa centralizacja</button> <Cost bag={d.def.rules.federationCentralizeCost} data={data} have={engine.state.factions[me].resources} /><Need {...centralize} /></div>
        <label>Sukcesja <select value={x.succession} onChange={(e) => vote("succession", { succession: e.currentTarget.value as Succession })}>{Object.entries(d.def.federationLaws.succession).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Wojny zaczepne <select value={x.warVote} onChange={(e) => vote("warVote", { warVote: e.currentTarget.value as WarVote })}>{Object.entries(d.def.federationLaws.warVote).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Wykluczenie <select value={expel} onChange={(e) => setExpel(e.currentTarget.value)}><option value="">Nikt</option>{x.members.filter((m) => m !== me).map((m) => <option key={m} value={m}>{d.name(m)}</option>)}</select></label>
        {expel && <Sure label="Złóż wniosek o wykluczenie" onConfirm={() => { vote("expel", { target: expel }); setExpel(""); }} warn={<>Wykluczeni nie zapomną.</>} />}
        <label>Nowy typ sojuszu <select value={next ? reform : ""} disabled={!others.length} onChange={(e) => setReform(e.currentTarget.value)}><option value="">{others.length ? "Bez zmian" : "Żaden inny do nas nie pasuje"}</option>{others.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        {next && change && <div className="ally-reform"><p className="dip-their">{next.description}</p>
          <div className="dip-row"><Cost bag={d.alliances.rules.reformCost} data={data} have={engine.state.factions[me].resources} />
            <Sure label="Złóż wniosek o przemianę" disabled={!change.ok} title={change.reason} onConfirm={() => { vote("reform", { type: next.id }); setReform(""); }} warn={<>Po zgodzie sojusz straci poziom i 15 spójności, a uchwały właściwe staremu typowi przepadną. Senat zmieni się w: {next.chamber.name}.</>} /></div><Need {...change} /></div>}
      </div>}
    <Laws data={data} engine={engine} act={act} x={x} />
  </section>;
}

function Others({ data, engine }: ViewProps) {
  const d = engine.diplomacy, me = engine.state.player;
  const list = d.fed.all().filter((x) => !x.members.includes(me));
  if (!list.length) return null;
  return <section className="leadership-section"><h3>Inne sojusze</h3>
    <div className="dip-actions">{list.map((x) => <article key={x.id} className="dip-action parchment"><h4><Icon name={d.fed.type(x).icon} size={15} color={d.fed.type(x).color} /> {x.name}</h4>
      <p>{d.fed.type(x).name}, poziom {x.level}. {d.fed.type(x).chamber.name}.</p>
      {x.members.map((m) => <Swatch key={m} color={colorOf(data, m)} name={d.name(m)}>{m === x.leader && <Icon name="crown" size={12} />}</Swatch>)}</article>)}</div></section>;
}

/** The kinds of alliances there are, and how to found one. */
function NoAlliance({ data, engine, act }: ViewProps) {
  const d = engine.diplomacy, me = engine.state.player;
  const partners = d.allies(me).filter((f) => !d.fed.of(f));
  const [picked, setPicked] = useState<Id>("");
  const partner = partners.includes(picked) ? picked : partners[0];
  return <div className="dip-realm">
    <p className="dip-empty">Nie należymy do żadnego sojuszu. Zakłada się go z kimś, z kim łączy nas układ „Sojusz” (karta frakcji). Typ sojuszu decyduje o premiach, o senacie i o tym, kto może do niego pasować.</p>
    {partners.length > 0 && <div className="dip-row"><label>Zakładamy z <select value={partner} onChange={(e) => setPicked(e.currentTarget.value)}>{partners.map((f) => <option key={f} value={f}>{d.name(f)}</option>)}</select></label>
      <Cost bag={d.alliances.rules.foundCost} data={data} have={engine.state.factions[me].resources} />
      <Why evaluation={d.fed.evaluateJoin(partner, undefined, me)} className={d.fed.evaluateJoin(partner, undefined, me).accept ? "pos" : "neg"}>{d.fed.evaluateJoin(partner, undefined, me).accept ? "Zgodzą się" : "Odmówią"}</Why></div>}
    <div className="ally-types">{d.alliances.types.map((t) => {
      const can = partner ? d.fed.canFound(me, partner, t.id) : { ok: false, reason: "Najpierw potrzebny jest sojusznik." };
      return <article key={t.id} className="dip-action parchment" style={{ "--ally": t.color } as CSSProperties}>
        <h4><span className="ally-crest small"><Icon name={t.icon} size={18} color="#f3e2bd" /></span> {t.name}</h4>
        <p><i>„{t.tagline}”</i></p><p>{t.description}</p>
        <p className="muted">Senat: {t.chamber.name}</p>
        <details><summary>Pięć poziomów</summary><Perks data={data} type={t} level={5} /></details>
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "federation", op: "found", partner: partner!, type: t.id })}>Załóż</button>
        <Need {...can} />
      </article>;
    })}</div>
    <Others data={data} engine={engine} act={act} />
  </div>;
}

/** The laws of the alliance: what stands, what else it could be and how the members lean. */
function Laws({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player;
  return <div className="ally-laws">
    <h4 className="senate-sub">Prawa sojuszu</h4>
    <p className="dip-their">Zmianę prawa przyjmuje większość głosów członków. Kosztuje <Cost bag={d.alliances.rules.lawCost} data={data} have={engine.state.factions[me].resources} />, a zmienione prawo można ruszyć ponownie po {d.alliances.rules.lawWaitMonths} mies.</p>
    {d.fed.laws(x).map(({ def, option }) => <div key={def.id} className="ally-law">
      <h5>{def.name}{x.lawWait?.[def.id] ? <small> · można zmienić za {x.lawWait[def.id]} mies.</small> : null}</h5>
      <div className="ally-options">{def.options.map((o) => {
        const on = o.id === option.id;
        const can = d.fed.canVote(me, "law", undefined, undefined, def.id, o.id);
        return <article key={o.id} className="dip-action parchment" data-on={on}>
          <b>{o.name}</b>
          <p>{o.desc}</p>
          {o.bonuses && <BonusList content={data.content} bonuses={o.bonuses} />}
          {o.cohesion ? <small className={o.cohesion > 0 ? "pos" : "neg"}>Spójność {signed(o.cohesion)}</small> : null}
          {on ? <b className="law-pass">Obowiązuje</b> : <>
            <div className="senate-lean">{x.members.filter((m) => m !== me).map((m) => {
              const ev = d.fed.evaluateVote(m, x, { kind: "law", by: me, law: def.id, option: o.id });
              return <Why key={m} evaluation={ev} className={ev.accept ? "pos" : "neg"}>{d.name(m)}</Why>;
            })}</div>
            <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "federation", op: "vote", vote: "law", law: def.id, option: o.id })}>Złóż wniosek</button>
          </>}
        </article>;
      })}</div>
    </div>)}
  </div>;
}
