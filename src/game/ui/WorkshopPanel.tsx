import type { GameData } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost } from "./hud";
import { BonusList } from "./RaceSection";

/** The gnomes' workshop: inventions, and the way back to Gnomeregan. */
export function WorkshopSection({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (command: Command) => void }) {
  const me = engine.state.player, shop = engine.races.workshop;
  const def = shop.def(me), state = shop.state(me);
  if (!def || !state) return null;
  const have = engine.state.factions[me].resources;
  const back = def.reclaim, check = shop.canReclaim(me);
  return <>
    <section className="leadership-section">
      <h3>Warsztat wynalazców · działa {state.done.length} z {def.inventions.length}</h3>
      <p>Jeden wynalazek naraz. Może wybuchnąć, ale każda porażka zwiększa szansę następnej próby.</p>
      <div className="leadership-grid">{def.inventions.map((item) => {
        const can = shop.canInvent(me, item.id), done = state.done.includes(item.id), working = state.active?.id === item.id;
        return <article className="leadership-card parchment clan-card" key={item.id} data-leads={done || working}>
          <h4>{item.name}</h4><p>{item.description}</p>
          <BonusList content={data.content} bonuses={item.bonuses} />
          {done ? <b className="clan-leads">Działa</b> : working ? <b className="clan-leads">W budowie: {state.active!.left} mies.</b> : <>
            <small>{item.months} mies., szansa {Math.round(shop.chance(me, item.id) * 100)}%</small>
            <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => onCommand({ type: "invent", faction: me, invention: item.id })}>
              Buduj <Cost bag={item.cost} data={data} have={have} /></button></>}
        </article>;
      })}</div>
    </section>
    {back && engine.ownerOf(back.city) !== me && <section className="leadership-section">
      <h3>Powrót do {engine.cityById.get(back.city)?.name}</h3>
      <p>Pokonajcie potwory w ruinach, wprowadźcie armię o mocy {back.power} i odbudujcie miasto. Zostanie naszą stolicą.</p>
      {check.reason && <p className="muted">{check.reason}</p>}
      <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={() => onCommand({ type: "reclaim", faction: me })}>
        Odzyskaj miasto <Cost bag={back.cost} data={data} have={have} /></button>
    </section>}
  </>;
}
