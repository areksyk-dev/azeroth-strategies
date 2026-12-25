import type { GameData, Id } from "../../core/data/types";
import type { ShipRole } from "../../core/battle/shipClasses";
import { SHIP_ROLES } from "../../core/sim/enclaves";
import type { Command, Engine } from "../../core/sim/engine";
import type { Unit } from "../../core/sim/state";
import { companyName } from "../../core/sim/companies";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import "./enclave.css";

const percent = (share: number) => Math.round(share * 100);

/** What a neutral enclave does for the realm holding its town. The compact form fits the region panel. */
export function EnclaveSection({ data, engine, enclave, onCommand, compact }: {
  data: GameData; engine: Engine; enclave: Id; onCommand: (command: Command) => void; compact?: boolean;
}) {
  const e = engine.enclaves, me = engine.state.player, def = e.def(enclave);
  if (!def) return null;
  const host = e.host(enclave), mine = host === me, serves = e.serves(enclave, me);
  const town = engine.cityById.get(e.seat(enclave)!)?.name;
  const opinion = Math.round(engine.diplomacy.opinion(enclave, me));
  const ships = Object.entries(def.ships ?? {}).map(([kind, t]) => `${SHIP_ROLES[kind as ShipRole]}: −${percent(1 - t!.cost)}% ceny, −${percent(1 - t!.days)}% czasu budowy`);
  return <section className={compact ? "enclave enclave-compact" : "leadership-section enclave"} aria-label={`Enklawa: ${engine.diplomacy.name(enclave)}`}>
    <h3><Icon name="coins" size={16} /> {compact ? `Enklawa: ${engine.diplomacy.name(enclave)}` : `Enklawa w ${town}`}</h3>
    <p>Neutralna i nie do podbicia. Zostaje w mieście bez względu na to, kto nim włada, i handluje z każdym.</p>
    <p>Gospodarz miasta: <b>{host ? engine.diplomacy.name(host) : "nikt"}</b> · opinia enklawy o nas: <b className={opinion < 0 ? "neg" : "pos"}>{opinion > 0 ? "+" : ""}{opinion}</b></p>
    <h4>Dla gospodarza {town}</h4>
    <ul className="enclave-perks">
      {ships.map((text) => <li key={text} className={serves.ok ? "on" : ""}><Icon name="ship" size={14} /> {text}</li>)}
      {def.marketFee && <li className={serves.ok ? "on" : ""}><Icon name="coins" size={14} /> Prowizja na rynku: −{percent(def.marketFee)} pkt proc.</li>}
      <li className={serves.ok ? "on" : ""}><Icon name="sword" size={14} /> Najemnicy do wynajęcia: {def.bands.map((b) => b.name).join(", ")}</li>
    </ul>
    {!serves.ok && <p className="muted">{mine ? serves.reason : `Zajmij ${town}, a te usługi będą Twoje.`}</p>}
    {!compact && <>
      <h4>Kompanie najemne</h4>
      <p className="muted">Gotowe od razu, bez rezerw i koszar. Nie zajmują limitu wojskowego, ale biorą żołd. Bez wypłaty odchodzą.</p>
      <div className="enclave-bands">{def.bands.map((band) => {
        const army = e.hired(enclave, band.id), can = e.canHire(me, enclave, band.id);
        const counts = new Map<string, number>();
        for (const c of band.companies) {
          const company = engine.companyById.get(c.company);
          const name = company ? companyName(company, c.level) : c.company;
          counts.set(name, (counts.get(name) ?? 0) + 1);
        }
        return <article key={band.id} className="enclave-band parchment">
          <h4>{band.name}</h4>
          <p>{band.text}</p>
          <ul>{[...counts].map(([name, n]) => <li key={name}>{n} × {name}</li>)}</ul>
          <p>Służba {band.months} mies. · żołd <Cost bag={{ gold: band.wage }} data={data} /> / mies.</p>
          <p>Wymagana opinia: {band.minOpinion}</p>
          {army?.faction === me ? <ContractRow data={data} engine={engine} army={army} onCommand={onCommand} /> : <>
            <Cost bag={band.hire} data={data} have={engine.state.factions[me].resources} />
            <button type="button" className="city-button" disabled={!can.ok} title={can.reason} aria-label={`Wynajmij ${band.name}`}
              onClick={() => onCommand({ type: "enclave", faction: me, act: { kind: "hire", enclave, band: band.id } })}>Wynajmij</button>
            {!can.ok && <small className="neg">{can.reason}</small>}
          </>}
        </article>;
      })}</div>
    </>}
  </section>;
}

/** The contract of a hired army: how long it stays, what it costs, renewing and ending it. */
export function ContractRow({ data, engine, army, onCommand }: { data: GameData; engine: Engine; army: Unit; onCommand: (command: Command) => void }) {
  const c = army.contract;
  if (!c) return null;
  const e = engine.enclaves, me = army.faction, renew = e.canRenew(me, army.id), release = e.canRelease(me, army.id);
  return <div className="enclave-contract">
    <p>Najemnicy: jeszcze <b>{c.monthsLeft} mies.</b> · żołd <Cost bag={{ gold: c.wage }} data={data} /> / mies.</p>
    <button type="button" className="city-button" disabled={!renew.ok} title={renew.reason}
      onClick={() => onCommand({ type: "enclave", faction: me, act: { kind: "renew", unit: army.id } })}>Przedłuż <Cost bag={e.renewCost(c)} data={data} /></button>
    <button type="button" className="city-button" disabled={!release.ok} title={release.reason}
      onClick={() => onCommand({ type: "enclave", faction: me, act: { kind: "release", unit: army.id } })}>Zwolnij ze służby</button>
    {!renew.ok && <small className="muted">{renew.reason}</small>}
  </div>;
}
