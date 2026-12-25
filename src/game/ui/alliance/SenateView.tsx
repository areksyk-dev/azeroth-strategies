import { useState } from "react";
import type { SenateEffect, SenateResolutionDef } from "../../../core/data/alliances";
import type { GameData, Id } from "../../../core/data/types";
import { formatDate, type Engine } from "../../../core/sim/engine";
import type { Federation } from "../../../core/sim/federations";
import type { SenateRecord } from "../../../core/sim/senate";
import { Cost } from "../hud";
import { Icon } from "../Icon";
import { BonusList } from "../RaceSection";
import { colorOf, Hall, Need, signed, Sure, Swatch, VoteBar, Why, type Seat, type ViewProps } from "./parts";

const TIER = ["", "I", "II", "III"];
const RESULTS: Record<SenateRecord["result"], string> = { passed: "przyjęta", rejected: "odrzucona", vetoed: "zawetowana", decreed: "narzucona rozkazem" };
const percent = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;

/** Effects that are not plain percentages, in words; `good` puts them among the gains. */
function effectText(engine: Engine, e: SenateEffect): { text: string; good: boolean } {
  const def = engine.diplomacy.def;
  switch (e.kind) {
    case "opinionTrait": return { text: `opinia ${signed(e.value)} między nami a frakcjami z cechą ${def.traits[e.trait]?.name ?? e.trait}`, good: e.value > 0 };
    case "opinionBloc": return { text: `opinia ${signed(e.value)} między nami a ${e.bloc === "opposed" ? "wrogim blokiem" : `blokiem ${def.blocs[e.bloc]?.name ?? e.bloc}`}`, good: e.value > 0 };
    case "brotherhood": return { text: `opinia ${signed(e.value)} między wszystkimi w senacie`, good: true };
    case "trade": return { text: `+${percent(e.value)} zysku z umów handlowych`, good: true };
    case "commonDefense": return { text: "wolny przemarsz armii po ziemiach wszystkich w senacie", good: true };
    case "noAggression": return { text: "zakaz napaści bez powodu", good: false };
    case "infamy": return { text: `${e.factor < 1 ? "−" : "+"}${percent(1 - e.factor)} postrachu za wojny`, good: e.factor < 1 };
    case "exhaustion": return { text: `${e.factor < 1 ? "−" : "+"}${percent(1 - e.factor)} wyczerpania wojną`, good: e.factor < 1 };
    case "civilians": return { text: "okupacja cudzych miast męczy też nas", good: false };
    case "dues": return { text: `składka do kasy sojuszu wyższa o ${percent(e.value)} dochodu złota`, good: false };
    case "cohesion": return { text: `spójność sojuszu ${signed(e.value)}`, good: e.value > 0 };
    case "sanctions": return { text: `embargo, opinia ${signed(e.value)} i powód do wojny ze wskazaną frakcją`, good: true };
    case "recognize": return { text: `opinia ${signed(e.value)} o wskazanej frakcji, a dla niej +10 reputacji`, good: true };
    case "detente": return { text: `opinia ${signed(e.value)} po obu stronach, koniec „starej krwi” jako powodu do wojny`, good: true };
    case "censure": return { text: `ukarany traci głos i ma opinię ${signed(e.value)}, dopóki łamie uchwały`, good: true };
    case "mobilize": return { text: "wszyscy członkowie wchodzą do trwającej wojny", good: true };
    case "aid": return { text: `${percent(e.share)} wspólnej kasy dla wskazanego członka`, good: true };
  }
}

export function Exchange({ data, engine, def }: { data: GameData; engine: Engine; def: SenateResolutionDef }) {
  const effects = (def.effects ?? []).map((e) => effectText(engine, e));
  const good = effects.filter((e) => e.good), bad = effects.filter((e) => !e.good);
  const monthly = Object.entries(def.monthly ?? {}) as [Id, number][];
  const name = (id: Id) => data.content.resources.find((r) => r.id === id)?.name.toLocaleLowerCase("pl") ?? id;
  const item = (text: string, ok: boolean) => <li key={text} data-good={ok}>{text}</li>;
  const flow = (up: boolean) => monthly.filter(([, v]) => v > 0 === up).map(([id, v]) => item(`${v > 0 ? "+" : "−"}${String(Math.abs(v)).replace(".", ",")} ${name(id)} co miesiąc`, up));
  return <div className="senate-exchange">
    <div><small>Zyskujemy</small><BonusList content={data.content} bonuses={def.gains} /><ul className="bonus-list">{good.map((e) => item(e.text, true))}{flow(true)}</ul></div>
    <div><small>Oddajemy</small><BonusList content={data.content} bonuses={def.costs} /><ul className="bonus-list">{bad.map((e) => item(e.text, false))}{flow(false)}</ul></div>
  </div>;
}

/** The senate of our alliance: the hall, the debate, the laws and what may be proposed. */
export function SenateView({ data, engine, act }: ViewProps) {
  const d = engine.diplomacy;
  const me = engine.state.player;
  const x = d.senate.of(me);
  if (!x) return <Doors data={data} engine={engine} act={act} />;
  const s = x.senate, chamber = d.senate.chamber(x);
  const tally = s.vote && d.senate.tally(x, s.vote);
  const seats: Seat[] = d.senate.sitting(x).map((f) => ({
    faction: f, name: d.name(f), color: colorOf(data, f), weight: d.senate.weight(x, f), leader: f === x.leader, delegate: !x.members.includes(f),
    choice: tally?.ballots.find((b) => b.voter === f)?.choice,
  }));
  const all = seats.reduce((a, b) => a + b.weight, 0) || 1;
  const veto = d.senate.canVeto(me);
  const act2 = (a: Parameters<typeof act>[0]) => () => act(a);
  return <div className={`dip-realm senate senate-${chamber.style}`}>
    <header className="senate-head">
      <div>
        <h3>{chamber.name}</h3>
        <p className="senate-seatline">{chamber.seat} · {x.name}</p>
        <p>{chamber.description}</p>
        <div className="dip-traits">
          <span className="dip-chip">Potrzeba ponad {Math.round(chamber.threshold * 100)}% głosów</span>
          {chamber.veto && <span className="dip-chip" title="Przywódca może odrzucić przyjętą uchwałę, zanim wejdzie w życie.">Weto przywódcy</span>}
          {chamber.decree && <span className="dip-chip" title="Przywódca może narzucić uchwałę bez głosowania, kosztem spójności.">Rozkaz przywódcy</span>}
          {chamber.leaderFactor > 1 && <span className="dip-chip">Głos przywódcy ×{String(chamber.leaderFactor).replace(".", ",")}</span>}
        </div>
      </div>
      <Hall seats={seats} chamber={chamber} />
      <ul className="senate-roll">
        {seats.map((seat) => <li key={seat.faction}>
          <Swatch color={seat.color} name={seat.name}>{seat.leader ? <Icon name="crown" size={12} /> : null}{seat.delegate ? <small> delegat</small> : null}</Swatch>
          <Why evaluation={{ score: seat.weight, accept: true, lines: d.senate.weightLines(x, seat.faction) }}>{seat.weight} ({Math.round((seat.weight / all) * 100)}%)</Why>
        </li>)}
      </ul>
    </header>

    <section className="leadership-section">
      <h3>Obrady</h3>
      {s.vote && tally ? <Debate data={data} engine={engine} act={act} x={x} /> : s.pending ? <article className="dip-action parchment senate-pending">
        <h4><Icon name="scroll" size={15} /> Przyjęta: {d.senate.title(s.pending)}</h4>
        <p>Wejdzie w życie za {s.pending.monthsLeft} mies.{chamber.veto ? ` Do tego czasu ${x.leader === me ? "możemy ją" : `${d.name(x.leader)} może ją`} jeszcze odrzucić.` : ""}</p>
        {chamber.veto && x.leader === me && <div className="dip-row"><Cost bag={d.alliances.rules.vetoCost} data={data} have={engine.state.factions[me].resources} />
          <Sure label="Zawetuj uchwałę" disabled={!veto.ok} title={veto.reason} onConfirm={act2({ kind: "senate", op: "veto" })} warn={<>Spójność −{d.alliances.rules.vetoCohesion}, a każdy, kto był za, zapamięta to nam.</>} /></div>}
      </article> : <p className="muted">{s.recess > 0 ? `Przerwa w obradach: jeszcze ${s.recess} mies.` : "Sala czeka na wniosek."}</p>}
      {s.motions.length > 0 && <><h4 className="senate-sub">W kolejce ({s.motions.length} / {d.alliances.rules.maxMotions})</h4>
        <ul className="senate-queue">{s.motions.map((m) => {
          const t = d.senate.tally(x, m);
          return <li key={`${m.id}${m.target ?? ""}`}><Swatch color={colorOf(data, m.by)} name={d.senate.title(m)} /><small>wnosi {d.name(m.by)} · szacunek {t.yes} : {t.no}</small>
            {m.by === me && <button type="button" className="city-button" onClick={act2({ kind: "senate", op: "withdraw" })}>Wycofaj</button>}</li>;
        })}</ul></>}
      {!x.members.includes(me) && <div className="dip-row"><p className="muted">Jesteśmy delegatem: głosujemy i wiążą nas uchwały, ale wniosków nie składamy.</p>
        <button type="button" className="city-button" onClick={act2({ kind: "senate", op: "stand" })}>Opuść salę</button></div>}
    </section>

    <InForce data={data} engine={engine} act={act} x={x} />
    <Catalogue data={data} engine={engine} act={act} x={x} />

    {s.log.length > 0 && <section className="leadership-section"><h3>Księga obrad</h3>
      <ul className="dip-lines">{s.log.map((l, i) => <li key={i}><span>{formatDate(l.date, engine.content.rules.calendar.monthNames)} · {d.senate.title(l)} · {d.name(l.by)}</span>
        <b className={l.result === "passed" ? "pos" : l.result === "decreed" ? "" : "neg"}>{RESULTS[l.result]}{l.yes + l.no ? ` ${l.yes} : ${l.no}` : ""}</b></li>)}</ul></section>}
  </div>;
}

function Debate({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player, vote = x.senate.vote!;
  const def = d.senate.def(vote.id)!;
  const t = d.senate.tally(x, vote);
  const mine = vote.cast[me];
  const rules = d.alliances.rules;
  const votes = [["yes", "Za"], ["abstain", "Wstrzymaj się"], ["no", "Przeciw"]] as const;
  return <article className="senate-debate parchment">
    <header><h4><Icon name="scroll" size={17} /> {d.senate.title(vote)}</h4><span>Wnosi {d.name(vote.by)} · głosowanie za {vote.monthsLeft} mies.</span></header>
    <p>{vote.repeal ? "Wniosek o cofnięcie uchwały o jeden krok. " : ""}{def.description}</p>
    <Exchange data={data} engine={engine} def={def} />
    <div className="senate-score"><b className="yes">Za {t.yes}</b><VoteBar yes={t.yes} no={t.no} threshold={d.senate.chamber(x).threshold} /><b className="no">{t.no} przeciw</b></div>
    <div className="dip-row senate-cast" role="group" aria-label="Nasz głos">{votes.map(([choice, label]) =>
      <button key={choice} type="button" className={`city-button ${choice}`} aria-pressed={mine === choice} onClick={() => act({ kind: "senate", op: "cast", vote: choice })}>{label}</button>)}
      <span>{mine ? "Głos można zmienić do końca obrad." : "Jeszcze nie głosowaliśmy. Milczenie to wstrzymanie się."}</span></div>
    <ul className="senate-ballots">{t.ballots.filter((b) => b.voter !== me).map((b) => {
      const talk = d.senate.canLobby(me, b.voter), favor = d.senate.canLobby(me, b.voter, true);
      return <li key={b.voter}>
        <Swatch color={colorOf(data, b.voter)} name={d.name(b.voter)} />
        <Why evaluation={b.evaluation} className={b.choice === "yes" ? "pos" : b.choice === "no" ? "neg" : ""}>{b.choice === "yes" ? "za" : b.choice === "no" ? "przeciw" : "waha się"} · {b.weight}</Why>
        {vote.sway[b.voter] !== undefined ? <small>Już z nimi rozmawiano ({signed(vote.sway[b.voter])})</small> : <span className="senate-lobby">
          <button type="button" className="city-button" disabled={!talk.ok} title={talk.reason ?? `Przekonujemy: +${rules.lobbyValue} do ich oceny`} onClick={() => act({ kind: "senate", op: "lobby", voter: b.voter, yes: true })}>Namów ({rules.lobbyCost.influence})</button>
          <button type="button" className="city-button" disabled={!talk.ok} title={talk.reason ?? `Zniechęcamy: −${rules.lobbyValue} do ich oceny`} onClick={() => act({ kind: "senate", op: "lobby", voter: b.voter, yes: false })}>Odradź ({rules.lobbyCost.influence})</button>
          {favor.ok && <button type="button" className="city-button" title="Przysługa zamiast wpływów" onClick={() => act({ kind: "senate", op: "lobby", voter: b.voter, yes: true, favor: true })}>Przysługa</button>}
        </span>}
      </li>;
    })}</ul>
    <small>Liczba przy rozmowie to koszt we wpływach. Z każdym senatorem można porozmawiać raz w czasie obrad.</small>
  </article>;
}

function InForce({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player;
  if (!x.senate.passed.length) return <section className="leadership-section"><h3>Obowiązujące uchwały</h3><p className="muted">Senat niczego jeszcze nie uchwalił.</p></section>;
  return <section className="leadership-section">
    <h3>Obowiązujące uchwały ({x.senate.passed.length})</h3>
    <div className="senate-laws">{x.senate.passed.map((p) => {
      const def = d.senate.def(p.id)!;
      const broken = p.defiers.includes(me);
      const can = d.senate.canPropose(me, p.id, p.target, true);
      return <article key={`${p.id}${p.target ?? ""}`} className="dip-action parchment" data-broken={broken}>
        <h4><Icon name={d.alliances.lines.find((l) => l.id === def.line)?.icon ?? "scroll"} size={15} /> {d.senate.title(p)}</h4>
        <Exchange data={data} engine={engine} def={def} />
        {p.defiers.length > 0 && <p className="neg">Jawnie łamią: {p.defiers.map((f) => d.name(f)).join(", ")}.</p>}
        <div className="dip-row">
          {x.members.includes(me) && <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "senate", op: "propose", resolution: p.id, target: p.target, repeal: true })}>Wniosek o cofnięcie</button>}
          {broken ? <button type="button" className="city-button" onClick={() => act({ kind: "senate", op: "comply", resolution: p.id, target: p.target })}>Wróć do uchwały</button>
            : <Sure label="Złam uchwałę" onConfirm={() => act({ kind: "senate", op: "defy", resolution: p.id, target: p.target })}
              warn={<>Uchwała przestanie na nas działać, zyski też. Opinia w senacie {d.alliances.rules.defianceOpinion}, spójność −{d.alliances.rules.defianceCohesion}, pół głosu i spadek reputacji.</>} />}
        </div>
      </article>;
    })}</div>
  </section>;
}

function Catalogue({ data, engine, act, x }: ViewProps & { x: Federation }) {
  const d = engine.diplomacy, me = engine.state.player;
  const known = d.alliances.resolutions.filter((r) => !r.types || r.types.includes(x.type));
  const lines = d.alliances.lines.map((line) => ({ line, steps: known.filter((r) => r.line === line.id).sort((a, b) => a.tier - b.tier) })).filter((l) => l.steps.length);
  const ladders = lines.filter((l) => !l.steps[0].target), aimed = lines.filter((l) => l.steps[0].target);
  const [open, setOpen] = useState<Id>(ladders[0]?.line.id ?? "");
  const chosen = ladders.find((l) => l.line.id === open) ?? ladders[0];
  const props = { data, engine, act, x };
  return <section className="leadership-section">
    <h3>Co można uchwalić</h3>
    {x.members.includes(me) && <div className="dip-row senate-price"><span>Wniosek kosztuje</span><Cost bag={d.alliances.rules.motionCost} data={data} have={engine.state.factions[me].resources} />
      {d.senate.chamber(x).decree && x.leader === me && <><span>· rozkaz bez głosowania</span><Cost bag={d.alliances.rules.decreeCost} data={data} have={engine.state.factions[me].resources} /></>}</div>}
    <div className="senate-lines" role="tablist" aria-label="Działy uchwał">{ladders.map(({ line, steps }) => {
      const tier = steps.find((r) => x.senate.passed.some((p) => p.id === r.id))?.tier ?? 0;
      return <button key={line.id} type="button" role="tab" aria-selected={line.id === chosen.line.id} onClick={() => setOpen(line.id)}>
        <Icon name={line.icon} size={16} /> {line.name}<span className="senate-pips">{steps.map((r) => <i key={r.id} data-on={r.tier <= tier} />)}</span></button>;
    })}</div>
    {chosen && <div className="senate-steps">{chosen.steps.map((r) => <Step key={r.id} {...props} def={r} />)}</div>}
    <h4 className="senate-sub">Uchwały wymierzone w kogoś</h4>
    <div className="senate-steps">{aimed.map(({ steps }) => <Step key={steps[0].id} {...props} def={steps[0]} />)}</div>
  </section>;
}

function Step({ data, engine, act, x, def }: ViewProps & { x: Federation; def: SenateResolutionDef }) {
  const d = engine.diplomacy, me = engine.state.player;
  const options = def.target ? d.senate.targets(x, def.target, me) : [];
  const [picked, setPicked] = useState<Id>("");
  const target = def.target ? (options.includes(picked) ? picked : options[0]) : undefined;
  const now = d.senate.current(x, def, target);
  const tier = now ? d.senate.def(now.id)!.tier : 0;
  const state = def.target ? (now ? "on" : "next") : def.tier < tier ? "past" : def.tier === tier ? "on" : def.tier === tier + 1 ? "next" : "far";
  const can = d.senate.canPropose(me, def.id, target);
  const decree = d.senate.canDecree(me, def.id, target);
  const t = state === "next" && (!def.target || target) ? d.senate.tally(x, { id: def.id, by: me, ...(target ? { target } : {}) }) : undefined;
  return <article className="dip-action parchment senate-step" data-state={state}>
    <h4>{TIER[def.tier] && !def.target && <span className="senate-tier">{TIER[def.tier]}</span>} {def.name}</h4>
    <p>{def.description}</p>
    {def.target && <select value={target ?? ""} disabled={!options.length} aria-label={`${def.name}: wobec kogo`} onChange={(e) => setPicked(e.currentTarget.value)}>
      {options.length ? options.map((f) => <option key={f} value={f}>{d.name(f)}</option>) : <option value="">Nikt teraz nie pasuje</option>}</select>}
    <Exchange data={data} engine={engine} def={def} />
    {state === "on" && <b className="law-pass">Obowiązuje</b>}
    {state === "past" && <small>Zastąpiona dalszym krokiem</small>}
    {state === "far" && <small>Najpierw poprzedni krok</small>}
    {t && <>
      <div className="senate-score small"><b className="yes">{t.yes}</b><VoteBar yes={t.yes} no={t.no} threshold={d.senate.chamber(x).threshold} /><b className="no">{t.no}</b></div>
      <div className="senate-lean">{t.ballots.filter((b) => b.voter !== me).map((b) => <Why key={b.voter} evaluation={b.evaluation} className={b.choice === "yes" ? "pos" : b.choice === "no" ? "neg" : ""}>{d.name(b.voter)}</Why>)}</div>
      {x.members.includes(me) && <div className="dip-row">
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => act({ kind: "senate", op: "propose", resolution: def.id, target })}>Złóż wniosek</button>
        {d.senate.chamber(x).decree && x.leader === me && <Sure label="Rozkaż" disabled={!decree.ok} title={decree.reason} onConfirm={() => act({ kind: "senate", op: "decree", resolution: def.id, target })}
          warn={<>Uchwała wejdzie w życie od razu. Spójność −{d.alliances.rules.decreeCohesion}, a przeciwni to zapamiętają. Następny rozkaz za {d.alliances.rules.decreeEveryMonths} mies.</>} />}
      </div>}
      {x.members.includes(me) && <Need {...can} />}
    </>}
  </article>;
}

/** We sit in no senate: whose doors are open. */
function Doors({ data, engine, act }: ViewProps) {
  const d = engine.diplomacy, me = engine.state.player;
  const all = d.fed.all();
  return <div className="dip-realm">
    <p className="dip-empty">Każdy sojusz ma własny senat. Zasiadają w nim członkowie, a obok nich delegaci: państwa, które głosują i trzymają się uchwał, ale nie muszą iść na cudze wojny.</p>
    {all.map((x) => {
      const chamber = d.senate.chamber(x), can = d.senate.canSit(me, x);
      return <article key={x.id} className="dip-action parchment"><h4><Icon name="banner" size={15} color={d.fed.type(x).color} /> {chamber.name} · {x.name}</h4>
        <p>{chamber.description}</p><p className="muted">Zasiadają: {d.senate.sitting(x).map((m) => d.name(m)).join(", ")}</p>
        <div className="dip-row"><Why evaluation={d.senate.evaluateSeat(me, x)} className={can.ok ? "pos" : "neg"}>{can.ok ? "Wpuszczą nas" : "Nie teraz"}</Why>
          <button type="button" className="city-button" disabled={!can.ok} onClick={() => act({ kind: "senate", op: "sit", federation: x.id })}>Zasiądź jako delegat</button></div>
        <Need {...can} /></article>;
    })}
    {!all.length && <p className="muted">Na razie nie ma żadnego sojuszu.</p>}
  </div>;
}
