import { useState } from "react";
import type { Id, ResourceDef } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { ATTITUDE_NAMES } from "../../core/sim/diplomacy";
import type { StandingOrder, TradeAct, TradeItem, TradeOffer } from "../../core/sim/trade";
import { itemDef } from "../../core/sim/items";
import { Icon } from "./Icon";
import { RailWindow } from "./window/Window";
import "./diplomacy.css";
import "./trade.css";
import { Picture } from "./Picture";

type Tab = "market" | "deals" | "contracts";

const AMOUNTS = [10, 50, 100, 250];
const LIMITS = [0.5, 0.75, 1, 1.25];
const fmt = (v: number, digits = 1) => v.toLocaleString("pl-PL", { maximumFractionDigits: digits });
const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v));
const tone = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
const change = (level: number) => Math.round((level - 1) * 100);

/** Price over the past months; the dashed line is the usual price. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="trade-spark-empty">od następnego miesiąca</span>;
  const top = Math.max(1.2, ...values), low = Math.min(0.8, ...values);
  const y = (v: number) => 23 - ((v - low) / (top - low)) * 22;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 90},${y(v).toFixed(1)}`).join(" ");
  return <svg className="trade-spark" width="90" height="24" viewBox="0 0 90 24" role="img" aria-label={`Kurs z ${values.length} mies.: ostatnio ${change(values.at(-1)!)}% względem zwykłej ceny`}>
    <line x1="0" x2="90" y1={y(1)} y2={y(1)} />
    <polyline points={points} />
  </svg>;
}

export function TradePanel({ engine, onCommand, onClose, initialPartner }: {
  engine: Engine;
  onCommand: (command: Command) => void;
  onClose: () => void;
  initialPartner?: Id;
}) {
  const me = engine.state.player;
  const [tab, setTab] = useState<Tab>(initialPartner ? "deals" : "market");
  const act = (a: TradeAct) => onCommand({ type: "trade", faction: me, act: a });
  const contracts = engine.trade.contracts(me);
  const tabs: [Tab, string, string][] = [["market", "coins", "Rynek"], ["deals", "scroll", "Wymiana z frakcjami"], ["contracts", "crate", `Kontrakty (${contracts.length})`]];
  return <RailWindow className="leadership-panel diplomacy-panel" bodyClass="dip-body" label="Handel" icon="crate" heading="Handel" closeLabel="Zamknij panel handlu" onClose={onClose} color="#8a6a2a"
    chosen={tab} onChoose={(id) => setTab(id as Tab)} rail={tabs.map(([id, icon, title]) => ({ id, icon, title }))}
    title={{ market: "Rynek", deals: "Wymiana z frakcjami", contracts: "Kontrakty" }[tab]}
    stats={[
      { label: "Złoto", value: Math.floor(engine.state.factions[me].resources.gold ?? 0) },
      { label: "Prowizja", value: `${Math.round(engine.trade.fee(me) * 100)}%` },
      { label: "Kontrakty", value: contracts.length },
    ]}>
      {tab === "market" && <MarketView engine={engine} act={act} />}
      {tab === "deals" && <DealsView engine={engine} act={act} initial={initialPartner} />}
      {tab === "contracts" && <ContractsView engine={engine} act={act} />}
    </RailWindow>;
}

function MarketView({ engine, act }: { engine: Engine; act: (a: TradeAct) => void }) {
  const t = engine.trade;
  const me = engine.state.player;
  const [amount, setAmount] = useState(50);
  const fee = Math.round(t.fee(me) * 100);
  return <>
    <p className="trade-intro">{t.def.desc}</p>
    <div className="trade-tools">
      <span>Złoto: <b>{fmt(engine.state.factions[me].resources.gold ?? 0, 0)}</b></span>
      <span className="trade-amounts" role="group" aria-label="Ilość towaru">Ilość:
        {AMOUNTS.map((n) => <button key={n} type="button" className="city-button" aria-pressed={amount === n} onClick={() => setAmount(n)}>{n}</button>)}
      </span>
      <details className="trade-fee">
        <summary>Prowizja {fee}%</summary>
        <ul className="dip-lines">{t.feeLines(me).map((l) => <li key={l.label}><span>{l.label}</span><b className={tone(-l.value)}>{signed(Math.round(l.value))}%</b></li>)}</ul>
      </details>
    </div>
    <div className="trade-scroll"><table className="trade-table">
      <thead><tr><th>Towar</th><th>Zapas</th><th>Cena</th><th>Kurs</th><th>Sprzedaż</th><th>Kupno</th><th>Zlecenie stałe</th></tr></thead>
      <tbody>{t.tradable().map((r) => <GoodRow key={r.id} engine={engine} good={r} amount={amount} act={act} />)}</tbody>
    </table></div>
    <p className="muted trade-note">Cena jest wspólna dla wszystkich i co miesiąc powoli wraca do zwykłej. Zlecenie stałe wykonuje się raz w miesiącu, dopóki kurs mieści się w limicie.</p>
  </>;
}

function GoodRow({ engine, good, amount, act }: { engine: Engine; good: ResourceDef; amount: number; act: (a: TradeAct) => void }) {
  const t = engine.trade, d = engine.diplomacy;
  const me = engine.state.player;
  const f = engine.state.factions[me];
  const diff = change(t.level(good.id));
  const order = t.orders(me).find((o) => o.resource === good.id);
  const flow = Object.entries(engine.state.trade?.lastFlow[good.id] ?? {}).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const who = (id: Id) => (id === me ? "my" : d.contact(me, id) ? d.name(id) : "nieznana frakcja");
  const deal = (side: "buy" | "sell") => {
    const can = t.canMarket(me, side, good.id, amount);
    return <button type="button" className="city-button" disabled={!can.ok} title={can.reason} aria-label={`${side === "sell" ? "Sprzedaj" : "Kup"} ${amount}: ${good.name}`}
      onClick={() => act({ kind: "market", side, resource: good.id, amount })}>
      {side === "sell" ? "+" : "−"}{fmt(t.quote(me, side, good.id, amount).gold)} <Icon name="res-gold" size={13} />
    </button>;
  };
  const setOrder = (patch: Partial<StandingOrder>) => act({ kind: "order", order: { resource: good.id, side: "sell", amount: 10, ...order, ...patch } });
  return <tr>
    <th scope="row"><span className="trade-good"><Icon name={good.icon} color={good.color} size={20} /><span>{good.name}
      {!t.uses(me, good.id) && <small className="trade-ware">Nam zbędne, dobre na sprzedaż</small>}
      {flow.length > 0 && <small>Zeszły miesiąc: {flow.slice(0, 2).map(([id, v]) => `${who(id)} ${v > 0 ? "sprzedaje" : "kupuje"} ${fmt(Math.abs(v), 0)}`).join(", ")}</small>}
    </span></span></th>
    <td>{fmt(f.resources[good.id] ?? 0, 0)}<small className={tone(f.income[good.id] ?? 0)}>{signed(f.income[good.id] ?? 0)}/mies.</small></td>
    <td>{fmt(t.price(good.id), 2)}<small className={tone(diff)}>{diff ? `${signed(diff)}%` : "zwykła"}</small></td>
    <td><Spark values={[...t.history(good.id), t.level(good.id)]} /></td>
    <td>{deal("sell")}</td>
    <td>{deal("buy")}</td>
    <td><span className="trade-order">
      <select aria-label={`Zlecenie stałe: ${good.name}`} value={order?.side ?? ""} onChange={(e) => setOrder(e.currentTarget.value ? { side: e.currentTarget.value as "buy" | "sell", limit: undefined } : { amount: 0 })}>
        <option value="">Brak</option><option value="sell">Sprzedawaj</option><option value="buy">Kupuj</option>
      </select>
      {order && <>
        <select aria-label="Ilość co miesiąc" value={order.amount} onChange={(e) => setOrder({ amount: Number(e.currentTarget.value) })}>
          {[5, 10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}/mies.</option>)}
        </select>
        <select aria-label="Limit kursu" value={order.limit ?? ""} onChange={(e) => setOrder({ limit: e.currentTarget.value ? Number(e.currentTarget.value) : undefined })}>
          <option value="">zawsze</option>
          {LIMITS.map((l) => <option key={l} value={l}>{order.side === "sell" ? "od" : "do"} {l * 100}% ceny</option>)}
        </select>
      </>}
    </span></td>
  </tr>;
}

function DealsView({ engine, act, initial }: { engine: Engine; act: (a: TradeAct) => void; initial?: Id }) {
  const d = engine.diplomacy, t = engine.trade;
  const me = engine.state.player;
  const contacts = d.contacts(me);
  const [picked, setPicked] = useState<Id | undefined>(initial);
  const target = picked && contacts.includes(picked) ? picked : contacts[0];
  if (!target) return <p className="dip-empty">Nie znamy jeszcze żadnej frakcji. Wyślij zwiadowców: handlować można z każdym, czyje miasta, obóz lub oddziały zobaczymy. Rynek działa i bez tego.</p>;
  return <div className="dip-split">
    <ul className="dip-list">{contacts.map((f) => <li key={f}>
      <button type="button" aria-pressed={f === target} onClick={() => setPicked(f)}>
        <span className="dip-swatch" style={{ background: d.factionDef(f)?.color }} />
        <span className="dip-name">{d.name(f)}<small>{ATTITUDE_NAMES[d.attitude(f, me)]}{t.ties(me, f) >= 1 ? ` · więzi ${Math.round(t.ties(me, f))}` : ""}</small></span>
        <b title="Zysk, którego żądają ponad wartość swoich towarów">{t.canTrade(me, f).ok ? `+${Math.round(t.margin(f, me) * 100)}%` : "–"}</b>
      </button>
    </li>)}</ul>
    <OfferBuilder key={target} engine={engine} target={target} act={act} />
  </div>;
}

function OfferBuilder({ engine, target, act }: { engine: Engine; target: Id; act: (a: TradeAct) => void }) {
  const d = engine.diplomacy, t = engine.trade;
  const me = engine.state.player;
  const [offer, setOffer] = useState<TradeOffer>({ give: [], take: [], months: 12 });
  const [note, setNote] = useState("");
  const talk = t.canTrade(me, target);
  const change = (o: TradeOffer) => { setOffer(o); setNote(""); };
  if (!talk.ok) return <div className="dip-detail"><p className="dip-empty">{d.name(target)}: {talk.reason}</p></div>;
  const check = t.canOffer(me, target, offer);
  const filled = offer.give.length > 0 || offer.take.length > 0;
  const ev = filled ? t.evaluate(me, target, offer) : undefined;
  const refused = ev?.lines.some((l) => l.value <= -1e6);
  const monthly = [...offer.give, ...offer.take].some((i) => i.kind === "monthly");
  const even = () => {
    const next = t.balance(me, target, offer);
    change(next ?? offer);
    if (!next) setNote("Tu złoto nie pomoże: nie chcą o tym rozmawiać.");
  };
  return <div className="dip-detail">
    <div className="trade-sides">
      <Side title="My dajemy" engine={engine} giver={me} taker={target} items={offer.give} months={offer.months} onChange={(give) => change({ ...offer, give })} />
      <Side title={`${d.name(target)} daje`} engine={engine} giver={target} taker={me} items={offer.take} months={offer.months} onChange={(take) => change({ ...offer, take })} />
    </div>
    {monthly && <label className="trade-months">Dostawy przez
      <select value={offer.months} onChange={(e) => change({ ...offer, months: Number(e.currentTarget.value) })}>
        {t.def.rules.contractMonths.map((m) => <option key={m} value={m}>{m} mies.</option>)}
      </select>
    </label>}
    <section className="trade-verdict parchment" aria-live="polite">
      <h3>Co o tym myślą</h3>
      {ev ? <>
        <ul className="dip-lines">
          {ev.lines.map((l, i) => <li key={i}><span>{l.label}</span><b className={tone(l.value)}>{l.value <= -1e6 ? "nie ma mowy" : `${signed(l.value)} złota`}</b></li>)}
          {!refused && <li className="dip-total"><span>{ev.accept ? "Zadowoleni" : "Brakuje im"}</span><b className={tone(ev.score)}>{signed(ev.score)} złota</b></li>}
        </ul>
        {!check.ok && <p className="neg">{check.reason}</p>}
        {note && <p className="neg">{note}</p>}
        <div className="dip-row">
          <button type="button" className="city-button" disabled={refused} onClick={even}>Wyrównaj złotem</button>
          <button type="button" className="city-button" disabled={!check.ok || !ev.accept} onClick={() => { act({ kind: "offer", target, offer }); change({ give: [], take: [], months: offer.months }); }}>Dobij targu</button>
          <button type="button" className="city-button" onClick={() => change({ give: [], take: [], months: offer.months })}>Wyczyść</button>
        </div>
      </> : <p>Wybierz, co dajemy i czego chcemy. „Wyrównaj złotem” policzy, ile trzeba dopłacić albo ile zapłacą nam.</p>}
    </section>
    <section className="leadership-section">
      <h3>Ich warunki: {Math.round(t.margin(target, me) * 100)}% ponad wartość</h3>
      <ul className="dip-lines trade-terms">{t.marginLines(target, me).map((l) => <li key={l.label}><span>{l.label}</span><b className={tone(-l.value)}>{signed(l.value)}%</b></li>)}</ul>
      <p className="muted trade-note">Każda uczciwa wymiana umacnia więzi handlowe: podnosi ich opinię o nas i łagodzi następne warunki. Bez nowych interesów więzi słabną.</p>
    </section>
  </div>;
}

function Side({ title, engine, giver, taker, items, months = 0, onChange }: {
  title: string; engine: Engine; giver: Id; taker: Id; items: TradeItem[]; months?: number; onChange: (items: TradeItem[]) => void;
}) {
  const t = engine.trade;
  // At the table both sides show what they have to offer.
  const stock = engine.state.factions[giver].resources;
  const goods = [...engine.content.resources.filter((r) => r.id === "gold"), ...t.tradable()];
  const cities = engine.owned(giver).filter((c) => t.canSellCity(giver, taker, c).ok && !items.some((i) => i.kind === "city" && i.city === c));
  const name = (c: Id) => engine.cityById.get(c)?.name ?? c;
  const delves = t.delves;
  const relics = t.relics(giver).filter((x) => !items.some((i) => i.kind === "relic" && i.relic === x));
  const relicIncome = (x: Id) => Object.entries(itemDef(engine.content, x)?.income ?? {}).map(([id, n]) => `${engine.content.resources.find((r) => r.id === id)?.name ?? id} ${signed(n ?? 0)}/mies.`).join(", ");
  const gear = Object.entries(delves?.spareItems(giver) ?? {}).filter(([id, n]) => n > 0 && !items.some((i) => i.kind === "gear" && i.item === id));
  const dungeons = (delves?.lendable(giver) ?? []).filter((x) => t.canSellEntries(giver, taker, x).ok && !items.some((i) => i.kind === "dungeon" && i.dungeon === x));
  const set = (index: number, item: TradeItem | null) => onChange(item ? items.map((x, i) => (i === index ? item : x)) : items.filter((_, i) => i !== index));
  const free = (kind: "resource" | "monthly") => goods.filter((g) => !items.some((i) => i.kind === kind && i.id === g.id));
  return <section className="trade-side">
    <h3>{title}</h3>
    {items.map((item, index) => {
      if (item.kind === "gear" || item.kind === "dungeon") {
        const label = item.kind === "gear" ? t.gearName(item.item) : t.dungeonName(item.dungeon);
        const most = item.kind === "gear" ? delves?.spareItems(giver)[item.item] ?? 0 : t.def.rules.entriesMax;
        return <div className="trade-item" key={`${item.kind}:${label}`}>
          <Icon name={item.kind === "gear" ? "shield" : "compass"} size={17} />
          <span>{label}<small>{item.kind === "gear" ? `wolnych sztuk ${most}` : "wejścia; właściciel czeka, aż się skończą"}</small></span>
          <input type="number" min={1} max={most} value={item.kind === "gear" ? item.count : item.entries} aria-label={`Ilość: ${label}`} onChange={(e) => {
            const n = Math.max(0, Math.floor(Number(e.currentTarget.value) || 0));
            set(index, item.kind === "gear" ? { ...item, count: n } : { ...item, entries: n });
          }} />
          <button type="button" className="x" aria-label="Usuń z oferty" onClick={() => set(index, null)}><Icon name="close" size={11} /></button>
        </div>;
      }
      if (item.kind === "relic") return <div className="trade-item" key={`relic:${item.relic}`} title={itemDef(engine.content, item.relic)?.text}>
        <Picture id={item.relic} size={28}><Icon name="crown" size={17} /></Picture>
        <span>{t.relicName(item.relic)}<small>relikt · {relicIncome(item.relic) || "bez dochodu"}</small></span>
        <button type="button" className="x" aria-label="Usuń z oferty" onClick={() => set(index, null)}><Icon name="close" size={11} /></button>
      </div>;
      const good = item.kind === "city" ? undefined : goods.find((g) => g.id === item.id);
      return <div className="trade-item" key={item.kind === "city" ? item.city : `${item.kind}:${item.id}`}>
        <Icon name={good?.icon ?? "castle"} color={good?.color} size={17} />
        <span>{item.kind === "city" ? name(item.city) : good?.name}{item.kind === "monthly" && <small>co miesiąc, {months} mies.</small>}
          {good && <small>zapas {fmt(stock[good.id] ?? 0, 0)}</small>}</span>
        {item.kind !== "city" && <input type="number" min={1} step={1} value={item.amount} aria-label={`Ilość: ${good?.name}`}
          onChange={(e) => set(index, { ...item, amount: Math.max(0, Math.floor(Number(e.currentTarget.value) || 0)) })} />}
        <button type="button" className="x" aria-label="Usuń z oferty" onClick={() => set(index, null)}><Icon name="close" size={11} /></button>
      </div>;
    })}
    <div className="trade-add">
      {([["resource", "+ Towar od ręki", 50], ["monthly", "+ Co miesiąc", 5]] as const).map(([kind, label, amount]) =>
        <select key={kind} value="" aria-label={label} onChange={(e) => onChange([...items, { kind, id: e.currentTarget.value, amount }])}>
          <option value="" disabled>{label}</option>
          {free(kind).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>)}
      <select value="" aria-label="+ Miasto" disabled={!cities.length} title={cities.length ? undefined : "Brak miast na sprzedaż. Stolicy sprzedać nie można."} onChange={(e) => onChange([...items, { kind: "city", city: e.currentTarget.value }])}>
        <option value="" disabled>+ Miasto</option>
        {cities.map((c) => <option key={c} value={c}>{name(c)} (warte {t.cityWorth(c)} złota)</option>)}
      </select>
      {relics.length > 0 && <select value="" aria-label="+ Relikt" onChange={(e) => onChange([...items, { kind: "relic", relic: e.currentTarget.value }])}>
        <option value="" disabled>+ Relikt</option>
        {relics.map((x) => <option key={x} value={x}>{t.relicName(x)} (wart {Math.round(t.relicWorth(x))} złota)</option>)}
      </select>}
      {gear.length > 0 && <select value="" aria-label="+ Ekwipunek" onChange={(e) => onChange([...items, { kind: "gear", item: e.currentTarget.value, count: 1 }])}>
        <option value="" disabled>+ Ekwipunek</option>
        {gear.map(([id, n]) => <option key={id} value={id}>{t.gearName(id)} ({n})</option>)}
      </select>}
      {dungeons.length > 0 && <select value="" aria-label="+ Wejścia do lochu" onChange={(e) => onChange([...items, { kind: "dungeon", dungeon: e.currentTarget.value, entries: 1 }])}>
        <option value="" disabled>+ Wejścia do lochu</option>
        {dungeons.map((x) => <option key={x} value={x}>{t.dungeonName(x)}</option>)}
      </select>}
    </div>
  </section>;
}

function ContractsView({ engine, act }: { engine: Engine; act: (a: TradeAct) => void }) {
  const me = engine.state.player;
  const list = engine.trade.contracts(me);
  const [asked, setAsked] = useState<number | null>(null);
  if (!list.length) return <p className="dip-empty">Nie mamy kontraktów. W zakładce „Wymiana z frakcjami” dodaj do oferty dostawy co miesiąc.</p>;
  const delivered = engine.trade.deliverable();
  const names = (bag: Record<Id, number | undefined>) => Object.entries(bag).map(([id, v]) => `${engine.content.resources.find((r) => r.id === id)?.name} ${v}`).join(", ") || "nic";
  return <div className="dip-pacts">{list.map((c) => <article key={c.id} className="dip-pact parchment">
    <h4><Icon name="crate" size={15} /> {engine.diplomacy.name(c.a === me ? c.b : c.a)}</h4>
    <p>Co miesiąc dajemy: {names(c.a === me ? c.give : c.take)}</p>
    <p>Co miesiąc dostajemy: {names(c.a === me ? c.take : c.give)}</p>
    <p className="muted">Zostało {c.monthsLeft} mies.</p>
    {!delivered.has(c.id) && <p className="neg">Brakuje towaru na najbliższą dostawę. Trzy opuszczone z rzędu zrywają kontrakt.</p>}
    <div className="dip-row">{asked === c.id ? <>
      <span>Stracimy połowę więzi i 20 punktów ich opinii.</span>
      <button type="button" className="city-button dip-danger" onClick={() => act({ kind: "cancel", contract: c.id })}>Tak, zerwij</button>
      <button type="button" className="city-button" onClick={() => setAsked(null)}>Anuluj</button>
    </> : <button type="button" className="city-button" onClick={() => setAsked(c.id)}>Zerwij kontrakt</button>}</div>
  </article>)}</div>;
}
