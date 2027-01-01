import type { GameData } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost } from "./hud";
import { BonusList } from "./RaceSection";
import { BandMeter } from "./WarpathPanel";

const COLORS = ["#6a5a6e", "#4f7a6a", "#3f8f5f", "#8f5fa8"];

/** The trolls' bargain with their loa: the patron, offerings and voodoo. */
export function LoaSection({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (command: Command) => void }) {
  const me = engine.state.player, loa = engine.races.loa;
  const def = loa.def(me), state = loa.state(me);
  if (!def || !state) return null;
  const band = loa.band(me)!, offer = loa.canOffer(me), targets = loa.targets(me);
  const have = engine.state.factions[me].resources;
  return <>
    <section className="leadership-section">
      <h3>Łaska loa · {Math.round(state.favor)} / 100</h3>
      <p>Łaska opada o {def.decay} co miesiąc. Im jej więcej, tym mocniejszy dar patrona.</p>
      <BandMeter bands={def.bands} value={state.favor} label="Łaska" colors={COLORS} />
      <p><b>{band.name}.</b> {band.description}</p>
      <BonusList content={data.content} bonuses={band.bonuses} />
      <button type="button" className="city-button" disabled={!offer.ok} title={offer.reason} onClick={() => onCommand({ type: "offerLoa", faction: me })}>
        Złóż ofiarę (+{def.offering.favor}) <Cost bag={def.offering.cost} data={data} have={have} /></button>
    </section>
    <section className="leadership-section">
      <h3>Patron</h3>
      <p>Jeden naraz. Zmiana kosztuje {def.change} łaski.</p>
      <div className="leadership-grid">{def.loas.map((l) => {
        const check = loa.canChoose(me, l.id);
        return <article className="leadership-card parchment clan-card" key={l.id} data-leads={state.patron === l.id}>
          <h4>{l.name}</h4><p>{l.description}</p>
          <BonusList content={data.content} bonuses={l.bonuses.map((b) => ({ ...b, amount: b.amount * band.power }))} />
          {state.patron === l.id ? <b className="clan-leads">Nasz patron</b>
            : <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={() => onCommand({ type: "chooseLoa", faction: me, loa: l.id })}>Zawrzyj układ</button>}
        </article>;
      })}</div>
    </section>
    <section className="leadership-section">
      <h3>Voodoo</h3>
      <p>Za {def.curse.favor} łaski klątwa zabiera {Math.round(def.curse.share * 100)}% żołnierzy jednej armii wroga.</p>
      {targets.length ? targets.map((u) => {
        const check = loa.canCurse(me, u.id);
        return <button type="button" className="city-button" key={u.id} disabled={!check.ok} title={check.reason} onClick={() => onCommand({ type: "voodoo", faction: me, unit: u.id })}>Przeklnij: {u.name}</button>;
      }) : <p className="muted">Nie toczymy wojny z nikim, kto ma armię.</p>}
    </section>
  </>;
}
