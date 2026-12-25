import type { CSSProperties } from "react";
import type { EstatesDef, LawDef } from "../../core/data/races";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { BonusList } from "./RaceSection";

const moods = { content: "Zadowoleni", calm: "Spokojni", angry: "Wzburzeni" };
const STANCES: Record<string, string> = { "-2": "stanowczo przeciw", "-1": "niechętnie", 1: "przychylnie", 2: "gorąco za" };

function Stances({ def, law }: { def: EstatesDef; law: LawDef }) {
  return <ul className="law-stances">{def.list.filter((estate) => law.stances[estate.id]).map((estate) => {
    const stance = law.stances[estate.id];
    return <li key={estate.id} data-good={stance > 0} title={`${estate.name}: ${STANCES[stance]}`}>
      <Icon name={estate.icon} size={13} color={estate.color} /> {estate.name} {stance > 0 ? "▲".repeat(stance) : "▼".repeat(-stance)}
    </li>;
  })}</ul>;
}

type Props = { data: GameData; engine: Engine; onCommand: (command: Command) => void };

/** The estates of the realm, the sitting of Parliament and the laws in force. */
export function EstatesSection({ data, engine, onCommand }: Props) {
  const me = engine.state.player;
  const estates = engine.races.estates;
  const def = estates.def(me);
  const court = estates.court(me);
  if (!def || !court) return null;
  const have = engine.state.factions[me].resources;
  const shares = estates.shares(me);
  const laws = estates.laws(me);
  const slots = estates.lawSlots(me);
  const summon = estates.canSummon(me);
  const wait = estates.sittingIn(me);
  const bills = (court.session?.bills ?? []).flatMap((id) => def.laws.find((law) => law.id === id) ?? []);
  return <>
    <section className="leadership-section">
      <h3>Stany królestwa</h3>
      <p>Każdy stan ma swój nastrój i swoją część głosów. Powyżej {def.contentAt} odwdzięcza się premią, poniżej {def.angryAt} zaczyna szkodzić.</p>
      <div className="estate-grid">
        {def.list.map((estate) => {
          const favour = estates.favour(me, estate.id), goal = estates.settles(me, estate.id), mood = estates.mood(me, estate.id);
          const pledge = estates.canPledge(me, estate.id);
          const pledged = court.session?.pledged.includes(estate.id);
          return <article className="leadership-card parchment estate-card" key={estate.id} data-mood={mood} style={{ "--estate": estate.color } as CSSProperties}>
            <h4><span className="clan-shield" style={{ background: estate.color }}><Icon name={estate.icon} size={18} color="#f3e2bd" /></span> {estate.name}</h4>
            <p>{estate.description}</p>
            <div className="estate-favour">
              <span><b>{Math.round(favour)}</b> / 100 · {moods[mood]}</span>
              <span title={estates.leanings(me, estate.id).map((line) => `${line.label}: ${line.amount > 0 ? "+" : ""}${line.amount}`).join("\n")}>
                {goal > favour ? "rośnie do" : goal < favour ? "spada do" : "stoi na"} {Math.round(goal)}</span>
              <progress aria-label={`Przychylność: ${estate.name}`} max={100} value={favour} />
            </div>
            <span className="muted">Głosy w Parlamencie: {Math.round((shares.get(estate.id) ?? 0) * 100)}%</span>
            {mood === "calm" ? <><small>Gdy zadowoleni</small><BonusList content={data.content} bonuses={estate.content} /></>
              : <BonusList content={data.content} bonuses={mood === "content" ? estate.content : estate.angry} />}
            {court.session && (pledged ? <b className="clan-leads">Obietnica złożona</b>
              : <button type="button" className="city-button" disabled={!pledge.ok} title={pledge.reason}
                onClick={() => onCommand({ type: "pledgeEstate", faction: me, estate: estate.id })}>Złóż obietnicę <Cost bag={estate.pledge} data={data} have={have} /></button>)}
          </article>;
        })}
      </div>
    </section>
    <section className="leadership-section">
      <h3>Parlament</h3>
      {court.session ? <>
        <p>Izba obraduje. Pod głosowanie można poddać jedną ustawę, a obietnice złożone stanom obowiązują do końca posiedzenia.</p>
        <div className="leadership-grid">
          {bills.map((law) => {
            const forecast = estates.forecast(me, law);
            const check = estates.canVote(me, law.id);
            return <article className="leadership-card parchment law-card" key={law.id}>
              <h4><Icon name="scroll" size={18} color="#7a4a1f" /> {law.name}</h4>
              <p>{law.description}</p>
              <BonusList content={data.content} bonuses={law.bonuses} />
              <Stances def={def} law={law} />
              <div className="law-votes" role="img" aria-label={`Za: ${Math.round(forecast.yes * 100)}%`}>
                {[...forecast.votes].sort((a, b) => Number(b.yes) - Number(a.yes)).map((vote) => <i key={vote.estate.id} data-yes={vote.yes} title={`${vote.estate.name}: ${vote.yes ? "za" : "przeciw"}`}
                  style={{ flexGrow: vote.share, background: vote.estate.color }} />)}
              </div>
              <b className={forecast.passes ? "law-pass" : "law-fail"}>{Math.round(forecast.yes * 100)}% głosów za · {forecast.passes ? "przejdzie" : "przepadnie"}</b>
              <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
                onClick={() => onCommand({ type: "voteLaw", faction: me, law: law.id })}>Zarządź głosowanie</button>
              {!check.ok && <small className="law-fail">{check.reason}</small>}
            </article>;
          })}
        </div>
      </> : <div className="parliament-call">
        <p>{wait > 0 ? `Izba zbierze się najwcześniej za ${wait} mies.` : court.last == null
          ? "Stany zjechały się na przysięgę i czekają. Pierwsze posiedzenie nic nie kosztuje." : <>Posiedzenie kosztuje <Cost bag={estates.sittingCost(me)} data={data} have={have} />.</>}</p>
        <button type="button" className="city-button" disabled={!summon.ok} title={summon.reason} onClick={() => onCommand({ type: "summonParliament", faction: me })}>
          <Icon name="crown" size={15} /> Zwołaj Parlament</button>
      </div>}
    </section>
    <section className="leadership-section">
      <h3>Obowiązujące prawa · {laws.length} / {slots}</h3>
      {laws.length ? <div className="leadership-grid">{laws.map((law) => <article className="leadership-card parchment law-card" key={law.id}>
        <h4><Icon name="book" size={18} color="#7a4a1f" /> {law.name}</h4>
        <p>{law.description}</p>
        <BonusList content={data.content} bonuses={law.bonuses} />
        <Stances def={def} law={law} />
        <button type="button" className="city-button" onClick={() => onCommand({ type: "repealLaw", faction: me, law: law.id })}>Uchyl</button>
      </article>)}</div> : <p>Królestwo rządzi się na razie zwyczajem.</p>}
    </section>
  </>;
}

/** What a town is known for: one charter each, and an estate grateful for it. */
export function CharterSection({ data, engine, city, onCommand }: Props & { city: Id }) {
  const me = engine.state.player;
  const estates = engine.races.estates;
  const def = estates.def(me);
  if (!def || engine.state.cities[city].owner !== me) return null;
  const current = estates.charter(city);
  const cost = estates.charterCost(city);
  return <section>
    <h3>Przywilej miejski</h3>
    <p className="muted">{current ? `${current.name}. Zmiana przywileju obraża stan, który go wywalczył.` : "Osada może otrzymać jeden przywilej. Plony rosną z jej poziomem, a wdzięczny stan zyskuje głosy w Parlamencie."}
      {" "}Koszt <Cost bag={cost} data={data} have={engine.state.factions[me].resources} /></p>
    <div className="charter-grid">
      {def.charters.list.map((charter) => {
        const estate = def.list.find((x) => x.id === charter.estate)!;
        const check = estates.canGrant(me, city, charter.id);
        return <button type="button" className="charter" key={charter.id} aria-pressed={current?.id === charter.id} disabled={!check.ok && current?.id !== charter.id} title={check.reason}
          onClick={() => check.ok && onCommand({ type: "grantCharter", faction: me, city, charter: charter.id })}>
          <b><Icon name={charter.icon} size={16} color={estate.color} /> {charter.name}</b>
          <small>{charter.description}</small>
          <span><Cost bag={estates.output(city, charter)} data={data} precision={1} /> / mies.{charter.growth ? ` · +${Math.round(charter.growth * 100)}% przyrostu` : ""}{charter.housing ? ` · +${Math.round(charter.housing * 100)}% miejsc` : ""}</span>
          <small>Wdzięczni: {estate.name}</small>
        </button>;
      })}
    </div>
    {engine.state.cities[city].level < def.charters.level && <p className="city-blocker">{estates.canGrant(me, city, def.charters.list[0].id).reason}</p>}
  </section>;
}
