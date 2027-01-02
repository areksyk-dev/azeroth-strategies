import { useState } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { ShipDef, Ships } from "../../core/data/naval";
import { formatDate, type Command, type Engine } from "../../core/sim/engine";
import { itemDef } from "../../core/sim/items";
import { countShips, HULL, type PortOffer, type Voyage } from "../../core/sim/naval";
import { shipClass, type ShipRole } from "../../core/battle/shipClasses";
import { shipPortrait } from "../battle/seaArt";
import { fleetText, orderedKinds, shipName, shipTrait } from "./shipNames";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { RailWindow } from "./window/Window";
import "./fleet.css";
import { Picture } from "./Picture";

const ROLES: [ShipRole, string][] = [["transport", "Statki transportowe"], ["warship", "Okręty wojenne"]];
const AIR: Record<ShipRole, string> = { transport: "Transport powietrzny", warship: "Sterowce bojowe" };
const RARITY: Record<string, string> = { common: "zwykły", uncommon: "niezwykły", rare: "rzadki", epic: "wyjątkowy", legendary: "legendarny" };
type View = "ports" | "voyages" | "relics" | "battles";

interface Props {
  data: GameData;
  engine: Engine;
  onCommand: (c: Command) => void;
  onClose: () => void;
  onFocusCity: (id: Id) => void;
  onFocusPoint: (x: number, y: number) => void;
  onBattle: (record: number) => void;
}

function Stepper({ label, value, max, min = 0, onChange }: { label: string; value: number; max: number; min?: number; onChange: (n: number) => void }) {
  return (
    <span className="fleet-stepper">
      <span>{label}</span>
      <button type="button" aria-label={`Mniej: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button type="button" aria-label={`Więcej: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      <small>z {max}</small>
    </span>
  );
}

/** Ports, shipyards, expeditions at sea and what they brought home. */
export function FleetPanel(props: Props) {
  const { engine, onClose } = props;
  const me = engine.state.player, naval = engine.naval;
  const voyages = naval.voyagesOf(me), battles = engine.state.naval?.battles ?? [];
  const [view, setView] = useState<View>(voyages.length ? "voyages" : "ports");
  return (
    <RailWindow className="leadership-panel fleet-panel" label="Floty" icon="ship" heading="Floty" closeLabel="Zamknij floty" onClose={onClose} color="#2f6a8a"
      chosen={view} onChoose={(id) => setView(id as View)} rail={([["ports", "anchor", "Porty", naval.portsOf(me).length], ["voyages", "ship", "Na morzu", voyages.length], ["relics", "crown", "Relikty", engine.state.factions[me].items?.length ?? 0], ["battles", "sword", "Bitwy morskie", battles.length]] as const)
        .map(([id, icon, title, n]) => ({ id, icon, title, note: n ? String(n) : "brak" }))}
      title={{ ports: "Porty", voyages: "Na morzu", relics: "Relikty", battles: "Bitwy morskie" }[view]}
      stats={[
        { label: "Porty", value: naval.portsOf(me).length },
        { label: "Wyprawy", value: voyages.length },
        { label: "Utrzymanie", value: <Cost bag={{ gold: naval.upkeep(me) }} data={props.data} precision={1} />, note: "miesięcznie" },
      ]}>
        {view === "ports" ? <Ports {...props} /> : view === "voyages" ? <Voyages {...props} /> : view === "relics" ? <Relics {...props} /> : <Battles {...props} />}
      </RailWindow>
  );
}

function Ports(props: Props) {
  const { engine, data } = props;
  const me = engine.state.player, naval = engine.naval;
  const ports = naval.portsOf(me);
  if (!ports.length) return (
    <section className="leadership-section fleet-none">
      <p>Nie masz jeszcze portu. Porty mają na mapie znak kotwicy. Zajmij taki budowniczymi, a zyskasz stały dochód z handlu, stocznię i wyprawy w morze.</p>
      <p className="muted">Najbliższe wolne porty: {nearestPorts(engine).map((c, i) => <span key={c.id}>{i ? ", " : ""}<button type="button" className="fleet-link" onClick={() => props.onFocusCity(c.id)}>{c.name}</button></span>)}</p>
    </section>
  );
  return <>
    <p className="fleet-sum">Utrzymanie wszystkich statków: <Cost bag={{ gold: naval.upkeep(me) }} data={data} precision={1} /> miesięcznie</p>
    {ports.map((id) => <Port key={id} {...props} city={id} />)}
  </>;
}

function nearestPorts(engine: Engine) {
  const home = engine.homeCity(engine.state.player), at = home ? engine.cityById.get(home)?.pos : undefined;
  return Object.keys(engine.content.naval?.harbors ?? {}).flatMap((id) => {
    const c = engine.cityById.get(id);
    return c && !engine.ownerOf(id) ? [{ id, name: c.name, d: at ? Math.hypot(c.pos[0] - at[0], c.pos[1] - at[1]) : 0 }] : [];
  }).sort((a, b) => a.d - b.d).slice(0, 4);
}

function Port({ city, ...props }: Props & { city: Id }) {
  const { engine, data, onCommand } = props;
  const me = engine.state.player, naval = engine.naval, have = engine.state.factions[me].resources;
  const port = naval.port(city), harbor = engine.harbor(city), flies = naval.flies(me), yard = naval.yardDef(port.yard), next = naval.yardDef(port.yard + 1);
  const canYard = naval.canShipyard(me, city);
  const others = naval.portsOf(me).filter((c) => c !== city);
  const unlocked = naval.shipsOf(me).filter((s) => s.yard === port.yard + 1).map((s) => s.name);
  let slips = yard?.slips ?? 0;
  return (
    <section className="leadership-section fleet-port">
      <header>
        <Icon name={flies ? "ship" : "anchor"} size={20} color="#e2c481" />
        <h3>{engine.cityById.get(city)?.name}</h3>
        <span className="muted">{harbor ? <>{harbor.size === 2 ? "wielki port" : "mały port"} · stały dochód <Cost bag={data.content.naval!.portIncome[harbor.size]} data={data} /></> : "przystań powietrzna w głębi lądu"}</span>
        <button type="button" className="city-button" onClick={() => props.onFocusCity(city)}>Pokaż na mapie</button>
      </header>
      <p className="fleet-docked">W porcie: <strong>{fleetText(data.content.naval, port.ships)}</strong></p>
      <div className="leadership-grid">
        <article className="leadership-card parchment">
          <h4>{yard ? naval.yardName(me, port.yard) : "Bez stoczni"}</h4>
          <p>{yard ? `${flies ? "Stanowiska" : "Pochylnie"}: ${yard.slips}. Tyle statków powstaje naraz.` : flies ? "Przystań pozwala budować sterowce transportowe i bojowe." : "Stocznia pozwala budować statki transportowe i okręty wojenne."}</p>
          {next && !port.orders.some((o) => o.what === "yard") && <>
            <p><strong>{naval.yardName(me, port.yard + 1)}</strong> · {next.days} dni{port.yard ? ` · pochylnie: ${next.slips}, szybsza budowa` : ""}{unlocked.length ? ` · nowe statki: ${unlocked.join(", ")}` : ""}</p>
            <Cost bag={next.cost} data={data} have={have} />
            <button type="button" className="city-button" disabled={!canYard.ok} title={canYard.reason} onClick={() => onCommand({ type: "shipyard", faction: me, city })}>{port.yard ? "Rozbuduj stocznię" : "Zbuduj stocznię"}</button>
            {!canYard.ok && <small>{canYard.reason}</small>}
          </>}
        </article>
      </div>
      {ROLES.map(([role, title]) => <section key={role} className="fleet-yard" aria-label={flies ? AIR[role] : title}>
        <h4 className="fleet-sub">{flies ? AIR[role] : title}</h4>
        <div className="leadership-grid">
          {naval.shipsOf(me).filter((s) => shipClass(s.id).role === role).map((s) => <ShipCard key={s.id} {...props} city={city} ship={s} />)}
        </div>
      </section>)}
      {port.orders.length > 0 && <ul className="fleet-orders">
        {port.orders.map((o, i) => {
          const working = o.what === "yard" || slips-- > 0;
          return <li key={i}>
            <span>{o.what === "yard" ? naval.yardName(me, port.yard + 1) : naval.ship(o.what)?.name}</span>
            <progress max={o.daysTotal} value={o.daysTotal - o.daysLeft} />
            <small>{working ? `${o.daysLeft} dni` : "czeka na pochylnię"}</small>
          </li>;
        })}
      </ul>}
      <h4 className="fleet-sub">Wyprawy z tego portu</h4>
      {port.offers.length ? <div className="fleet-offers">{port.offers.map((o) => <Offer key={o.id} {...props} city={city} offer={o} />)}</div>
        : <p className="muted">Na razie nikt nie szuka kapitanów. Nowe wyprawy pojawiają się co kilka miesięcy.</p>}
      {others.length > 0 && countShips(port.ships) > 0 && <Ferry {...props} city={city} others={others} />}
    </section>
  );
}

const PACE = (n: number) => (n >= 1.25 ? "szybki" : n <= 0.86 ? "powolny" : "zwykłe tempo");

function ShipCard({ city, ship: s, engine, data, onCommand }: Props & { city: Id; ship: ShipDef }) {
  const me = engine.state.player, naval = engine.naval, can = naval.canBuildShip(me, city, s.id), cls = shipClass(s.id), terms = engine.enclaves.shipTerms(me, s.id);
  const color = data.scenario.factions.find((f) => f.id === me)?.color ?? "#2f6fb8", trait = shipTrait(s.id);
  return (
    <article className={`leadership-card parchment ship-card${naval.port(city).yard < s.yard ? " ship-locked" : ""}`}>
      <img src={shipPortrait(s.id, color)} alt="" loading="lazy" />
      <h4>{s.name}</h4>
      <p>{s.text}</p>
      <ul className="ship-facts">
        <li>Kadłub <b>{cls.hull}</b>{cls.armor ? " pancerny" : ""}</li><li>Załoga <b>{cls.crew}</b></li><li>Działa <b>{cls.guns * 2}</b></li><li>Ładownia <b>{s.hold}</b></li>
        {s.troops ? <li>Wojsko <b>{s.troops}</b> komp.</li> : null}<li>{PACE(s.speed)}</li>
      </ul>
      {trait && <p className="ship-trait">{trait}.</p>}
      <p>Utrzymanie {s.upkeep.toLocaleString("pl-PL")} złota mies. · budowa {naval.shipDays(city, s.id)} dni</p>
      {terms.cost < 1 && <p className="pos">Zniżka szkutników Kartelu: −{Math.round((1 - terms.cost) * 100)}%</p>}
      <Cost bag={naval.shipCost(me, s.id)} data={data} have={engine.state.factions[me].resources} />
      <button type="button" className="city-button" disabled={!can.ok} title={can.reason} aria-label={`Zbuduj: ${s.name}`} onClick={() => onCommand({ type: "buildShip", faction: me, city, ship: s.id })}>Zbuduj</button>
      {!can.ok && <small>{can.reason}</small>}
    </article>
  );
}

/** How many ships of every type that lies in the port. */
function Pick({ data, have, ships, onChange }: { data: GameData; have: Ships; ships: Ships; onChange: (s: Ships) => void }) {
  return <>{orderedKinds(have).map((k) => <Stepper key={k} label={shipName(data.content.naval, k)} value={ships[k] ?? 0} max={have[k]} onChange={(n) => onChange({ ...ships, [k]: n })} />)}</>;
}
const within = (ships: Ships, have: Ships): Ships => Object.fromEntries(orderedKinds(ships).map((k) => [k, Math.min(ships[k], have[k] ?? 0)]).filter(([, n]) => n));

function Offer({ city, offer, ...props }: Props & { city: Id; offer: PortOffer }) {
  const { engine, data, onCommand } = props;
  const me = engine.state.player, naval = engine.naval, port = naval.port(city), def = naval.expedition(offer.def);
  const [wanted, setWanted] = useState<Ships>();
  if (!def) return null;
  // To begin with: what the expedition asks for, one of each role at least.
  const start: Ships = {};
  for (const [role] of ROLES) {
    let left = Math.max(1, def.min[role]);
    for (const k of orderedKinds(port.ships)) if (shipClass(k).role === role && left > 0) (start[k] = Math.min(port.ships[k], left)), (left -= start[k]);
  }
  const ships = within(wanted ?? start, port.ships);
  const can = naval.canExpedition(me, city, offer.id, ships);
  const far = offer.length < 900 ? "blisko brzegu" : offer.length < 2000 ? "otwarte morze" : offer.length < 3500 ? "daleko w morze" : "kraniec mapy";
  const danger = def.danger < 0.08 ? "rzadko" : def.danger < 0.16 ? "czasem" : "często";
  return (
    <article className="leadership-card parchment fleet-offer">
      <h4>{def.name}</h4>
      <p>{def.text}</p>
      <p className="fleet-facts">
        <span>Droga: <b>{naval.daysOut(offer.length, ships)} dni</b> w jedną stronę ({far})</span>
        <span>Na miejscu: {def.stay[0]}–{def.stay[1]} dni</span>
        <span>Piraci w drodze powrotnej: {danger}</span>
        <span>Aktualna jeszcze {offer.monthsLeft} mies.</span>
      </p>
      <div className="fleet-steppers">
        <Pick data={data} have={port.ships} ships={ships} onChange={setWanted} />
        <small>Ładownie: {naval.capacity(ships)}</small>
      </div>
      <div className="fleet-send">
        <Cost bag={naval.expeditionCost(def, ships)} data={data} have={engine.state.factions[me].resources} />
        <button type="button" className="fleet-link" onClick={() => props.onFocusPoint(offer.target[0], offer.target[1])}>Pokaż cel</button>
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => onCommand({ type: "expedition", faction: me, city, offer: offer.id, ships })}>Wyślij wyprawę</button>
      </div>
      {!can.ok && <small>{can.reason}</small>}
    </article>
  );
}

function Ferry({ city, others, engine, data, onCommand }: Props & { city: Id; others: Id[] }) {
  const me = engine.state.player, have = engine.naval.port(city).ships;
  const [to, setTo] = useState(others[0]);
  const [ships, setShips] = useState<Ships>({});
  const target = others.includes(to) ? to : others[0];
  const send = within(ships, have);
  const can = engine.naval.canFerry(me, city, target, send);
  return (
    <details className="fleet-ferry">
      <summary>Przenieś statki do innego portu</summary>
      <div className="fleet-steppers">
        <Pick data={data} have={have} ships={send} onChange={setShips} />
        <label>Port <select value={target} onChange={(e) => setTo(e.currentTarget.value)}>{others.map((c) => <option key={c} value={c}>{engine.cityById.get(c)?.name}</option>)}</select></label>
        <button type="button" className="city-button" disabled={!can.ok} title={can.reason} onClick={() => { onCommand({ type: "ferryShips", faction: me, from: city, city: target, ships: send }); setShips({}); }}>Wyślij</button>
      </div>
    </details>
  );
}

const phaseText = (v: Voyage) => v.phase === "out" ? `płynie do celu, jeszcze ${v.daysLeft} dni`
  : v.phase === "stay" ? "na miejscu, załoga przeszukuje okolicę" : v.phase === "decision" ? "czeka na decyzję" : `wraca do portu, jeszcze ${v.daysLeft} dni`;

function Voyages(props: Props) {
  const { engine, data, onCommand } = props;
  const me = engine.state.player, naval = engine.naval, voyages = naval.voyagesOf(me);
  const ferries = (engine.state.naval?.ferries ?? []).filter((f) => f.faction === me);
  if (!voyages.length && !ferries.length) return <section className="leadership-section fleet-none"><p>Żaden statek nie jest teraz w drodze. Wyprawy wysyłasz z portów.</p></section>;
  return <>
    {voyages.map((v) => {
      const def = naval.expedition(v.def), recall = naval.canRecall(me, v.id), at = naval.position(v), hold = Object.values(v.hold).some(Boolean);
      return (
        <section key={v.id} className="leadership-section fleet-voyage">
          <header>
            <Icon name="ship" size={20} color="#e2c481" />
            <h3>{def?.name}</h3>
            <span className="muted">z portu {engine.cityById.get(v.port)?.name}</span>
            <button type="button" className="city-button" onClick={() => props.onFocusPoint(at[0], at[1])}>Pokaż na mapie</button>
          </header>
          <p><strong>{phaseText(v)}</strong></p>
          {(v.phase === "out" || v.phase === "back") && <progress max={v.daysTotal} value={v.daysTotal - v.daysLeft} />}
          <p>Statki: {fleetText(data.content.naval, v.ships)}{countShips(v.sent) > countShips(v.ships) ? ` (wypłynęło ${countShips(v.sent)})` : ""} · uszkodzenia {Math.round(v.damage / HULL * 100)}%</p>
          <p>Ładownia {naval.cargo(v)} z {naval.capacity(v.ships)}{hold ? <>: <Cost bag={v.hold} data={data} /></> : ""}{v.items.length ? ` · relikty: ${v.items.map((i) => itemDef(data.content, i)?.name).join(", ")}` : ""}</p>
          {v.diary.length > 0 && <details className="fleet-diary"><summary>Dziennik wyprawy ({v.diary.length})</summary>
            {v.diary.map((p, i) => <div key={i}><b>{p.title}</b> <small className="muted">{formatDate(p.date, data.content.rules.calendar.monthNames)}</small><p>{p.text}</p>{p.lines.length > 0 && <small>{p.lines.join(" · ")}</small>}</div>)}
          </details>}
          {v.phase !== "decision" && <button type="button" className="city-button" disabled={!recall.ok} title={recall.reason} onClick={() => onCommand({ type: "recallShips", faction: me, voyage: v.id })}>Zawróć do portu</button>}
        </section>
      );
    })}
    {ferries.map((f) => <section key={f.id} className="leadership-section"><p>Statki ({fleetText(data.content.naval, f.ships)}) płyną do portu {engine.cityById.get(f.to)?.name}, jeszcze {f.daysLeft} dni.</p></section>)}
  </>;
}

function Relics({ engine, data }: Props) {
  const items = engine.state.factions[engine.state.player].items ?? [];
  if (!items.length) return <section className="leadership-section fleet-none"><p>Skarbiec jest pusty. Relikty przywożą wyprawy morskie i dają stały dochód co miesiąc.</p></section>;
  return <div className="leadership-grid">
    {items.map((own, i) => {
      const item = itemDef(data.content, own.id);
      return item && <article key={i} className={`leadership-card parchment fleet-relic rarity-${item.rarity}`}>
        <Picture id={own.id} size={72} />
        <h4>{item.name}</h4>
        <small>{RARITY[item.rarity] ?? item.rarity} relikt{own.from ? ` · ${own.from}` : ""}</small>
        <p>{item.text}</p>
        {item.income && <p>Co miesiąc: <Cost bag={item.income} data={data} precision={1} /></p>}
      </article>;
    })}
  </div>;
}

function Battles({ engine, data, onBattle }: Props) {
  const list = [...(engine.state.naval?.battles ?? [])].reverse();
  if (!list.length) return <section className="leadership-section fleet-none"><p>Wasze okręty nie stoczyły jeszcze bitwy. Zdarza się to przy spotkaniu z piratami albo z wrogą wyprawą.</p></section>;
  return <>{list.map((b) => <section key={b.id} className="leadership-section fleet-battle">
    <div><b>{b.result.winner === 0 ? "Zwycięstwo" : "Klęska"}: {b.setup.sides[1].name}</b><br /><small className="muted">{b.place} · {formatDate(b.date, data.content.rules.calendar.monthNames)} · zostały: {fleetText(data.content.naval, b.result.left[0])}</small></div>
    <button type="button" className="city-button" onClick={() => onBattle(b.id)}>Obejrzyj</button>
  </section>)}</>;
}
