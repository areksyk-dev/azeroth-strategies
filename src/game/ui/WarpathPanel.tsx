import type { ReactNode } from "react";
import type { WarpathDef } from "../../core/data/races";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { MELT_GLORY } from "../../core/sim/warpath";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { BonusList } from "./RaceSection";

type Props = { data: GameData; engine: Engine; onCommand: (command: Command) => void };
const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("pl-PL", { maximumFractionDigits: 1 })}`;

/** Reasons a meter moves, signed. */
export function MeterLines({ lines }: { lines: { label: string; amount: number }[] }) {
  return <ul className="meter-lines">{lines.map((line) => <li key={line.label}>{line.label}<b data-bad={line.amount < 0}>{signed(line.amount)}</b></li>)}</ul>;
}

/** A 0..100 meter cut into its bands, with a needle where it stands. */
export function BandMeter({ bands, value, label, colors }: { bands: { from: number; name: string }[]; value: number; label: string; colors: string[] }) {
  return <div className="band-meter" role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
    <div>{bands.map((band, i) => <span key={band.name} data-on={value >= band.from && value < (bands[i + 1]?.from ?? 101)}
      style={{ width: `${(bands[i + 1]?.from ?? 100) - band.from}%`, background: colors[i % colors.length] }}>{band.name}</span>)}</div>
    <i style={{ left: `${value}%` }} />
  </div>;
}

const HEAT = ["#5b7080", "#8c7440", "#b4552b", "#9c1f16"];
const CUSTOM_ICONS: Record<string, string> = { council: "people", balance: "hammer", games: "sword" };

/** The warpath: how hot the blood runs, glory and the cries it buys, trophies waiting for a pole. */
export function WarpathSection({ data, engine, onCommand }: Props) {
  const me = engine.state.player, path = engine.races.warpath;
  const def = path.def(me), state = path.state(me);
  if (!def || !state) return null;
  const have = engine.state.factions[me].resources;
  const band = path.band(me)!, custom = path.custom(me)!;
  const slots = path.crySlots(me);
  return <>
    <section className="leadership-section">
      <h3>Żar krwi · {Math.round(state.blood)} / 100</h3>
      <p>Walka rozgrzewa krew, a pokój ją studzi. Zimna krew osłabia wojsko, a szał gospodarkę, więc trzymaj ją tam, gdzie akurat jej potrzebujesz.</p>
      <BandMeter bands={def.bands} value={state.blood} label="Żar krwi" colors={HEAT} />
      <div className="meter-now">
        <div><h4>{band.name}</h4><p>{band.description}</p><BonusList content={data.content} bonuses={band.bonuses} /></div>
        <div><h4>Co miesiąc</h4><MeterLines lines={path.bloodLines(me)} /></div>
      </div>
      <div className="custom-row" role="group" aria-label="Obyczaj klanów">
        {def.customs.map((c) => <button type="button" className="charter" key={c.id} aria-pressed={custom.id === c.id} onClick={() => custom.id !== c.id && onCommand({ type: "warCustom", faction: me, custom: c.id })}>
          <b><Icon name={CUSTOM_ICONS[c.id] ?? "flame"} size={16} /> {c.name}</b><small>{c.description}</small>
          <span>{c.blood ? `${signed(c.blood)} żaru / mies.` : "Bez zmian w żarze krwi"}{Object.entries(c.upkeep).map(([id, n]) => ` · ${signed(n!)} ${data.content.resources.find((r) => r.id === id)?.name.toLocaleLowerCase("pl") ?? id}`)}</span>
        </button>)}
      </div>
    </section>
    <section className="leadership-section">
      <h3>Chwała · {Math.floor(state.glory)} / {def.max}</h3>
      <p>Chwałę dają czyny: bitwy, zdobyte osady, bestie, bossowie i dungeony. Wydajesz ją na okrzyki wojenne. Niewydana powoli idzie w zapomnienie.</p>
      <div className="meter-now">
        <progress className="glory-bar" aria-label="Chwała" max={def.max} value={state.glory} />
        <MeterLines lines={path.gloryLines(me)} />
      </div>
      <details className="deed-list"><summary>Ile chwały za co</summary><ul>{Object.entries(def.deeds).map(([kind, deed]) =>
        <li key={kind}>{deed.name}: <b data-bad={deed.glory < 0}>{signed(deed.glory)} chwały</b>, {signed(deed.blood)} żaru{deed.trophy ? `, czasem ${path.trophy(me, deed.trophy)?.name.toLocaleLowerCase("pl")}` : ""}</li>)}</ul></details>
    </section>
    <section className="leadership-section">
      <h3>Okrzyki wojenne · {state.cries.length} / {slots}</h3>
      <div className="leadership-grid">
        {def.cries.list.map((cry) => {
          const ringing = state.cries.find((c) => c.id === cry.id), check = path.canCry(me, cry.id);
          const { glory, ...goods } = cry.cost;
          return <article className="leadership-card parchment clan-card cry-card" key={cry.id} data-leads={!!ringing}>
            <h4><span className="clan-shield" style={{ background: "#8d2f22" }}><Icon name="horns" size={18} color="#f3e2bd" /></span> {cry.name}</h4>
            <p><i>{cry.shout}</i></p><p>{cry.description}</p>
            <BonusList content={data.content} bonuses={cry.bonuses} />
            <small>Niesie się {cry.months} mies.{cry.blood ? ` · ${signed(cry.blood)} żaru krwi` : ""}</small>
            {ringing ? <b className="clan-leads">Jeszcze {ringing.left} mies.</b>
              : <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={() => onCommand({ type: "warCry", faction: me, cry: cry.id })}>
                Zakrzyknij · {glory} chwały <Cost bag={goods} data={data} have={have} /></button>}
          </article>;
        })}
      </div>
    </section>
    <section className="leadership-section">
      <h3>Skład trofeów · {state.store.length}</h3>
      <p>Trofea wiesza się w osadach, w zakładce Zarządzanie. Osada z {def.trophies.set.kinds} różnymi trofeami to {def.trophies.set.name}: dodatkowo <Cost bag={def.trophies.set.output} data={data} /> co miesiąc. Kto zdobędzie osadę, zabiera i trofea.</p>
      {state.store.length ? <div className="trophy-row">{[...new Set(state.store)].map((id) => {
        const t = path.trophy(me, id), n = state.store.filter((x) => x === id).length;
        return t && <TrophyTile key={id} trophy={t} data={data} count={n}>
          <button type="button" className="city-button" onClick={() => onCommand({ type: "meltTrophy", faction: me, trophy: id })} title="Trofeum znika na zawsze">Oddaj przodkom (+{MELT_GLORY} chwały)</button>
        </TrophyTile>;
      })}</div> : <p className="muted">Skład jest pusty. Czas ruszyć w drogę.</p>}
    </section>
  </>;
}

function TrophyTile({ trophy, data, count = 1, children }: { trophy: WarpathDef["trophies"]["list"][number]; data: GameData; count?: number; children?: ReactNode }) {
  return <article className="trophy-tile">
    <span className="trophy-pole"><Icon name={trophy.icon} size={30} color="#e9dcb8" /></span>
    <div><b>{trophy.name}{count > 1 ? ` × ${count}` : ""}</b><small>{trophy.description}</small><span><Cost bag={trophy.output} data={data} /> / mies.</span>{children}</div>
  </article>;
}

/** The trophy poles of one town. */
export function TrophySection({ data, engine, city, onCommand }: Props & { city: Id }) {
  const me = engine.state.player, path = engine.races.warpath, def = path.def(me), state = path.state(me);
  if (!def || !state || engine.state.cities[city].owner !== me || engine.isCrossroads(city)) return null;
  const hung = path.trophies(city), slots = path.slots(me, city), store = [...new Set(state.store)].flatMap((id) => path.trophy(me, id) ?? []);
  return <section>
    <h3>Słupy trofeów · {hung.length} / {slots}</h3>
    <p className="muted">{path.full(city) ? <>{def.trophies.set.name}! Trzy różne trofea dają dodatkowo <Cost bag={def.trophies.set.output} data={data} /> co miesiąc.</>
      : `Każde trofeum działa co miesiąc. ${def.trophies.set.kinds} różne razem dają premię. Większa osada ma więcej słupów.`}</p>
    <div className="trophy-row">
      {hung.map((t) => <TrophyTile key={t.id} trophy={t} data={data}><button type="button" className="city-button" onClick={() => onCommand({ type: "takeTrophy", faction: me, city, trophy: t.id })}>Zdejmij</button></TrophyTile>)}
      {Array.from({ length: Math.max(0, slots - hung.length) }, (_, i) => <article className="trophy-tile trophy-empty" key={i}><span className="trophy-pole" /><div><b>Wolny słup</b></div></article>)}
    </div>
    {slots > hung.length && (store.length ? <div className="trophy-pick"><span>Powieś:</span>{store.map((t) => {
      const check = path.canHang(me, city, t.id);
      return <button type="button" className="city-button" key={t.id} disabled={!check.ok} title={check.reason ?? t.description} onClick={() => onCommand({ type: "hangTrophy", faction: me, city, trophy: t.id })}>
        <Icon name={t.icon} size={15} /> {t.name} <Cost bag={t.output} data={data} /></button>;
    })}</div> : <p className="muted">Skład trofeów jest pusty. Trofea przynoszą zwycięstwa, bestie i dungeony.</p>)}
  </section>;
}
