import type { CSSProperties } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { SEASONS } from "../../core/sim/earth";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { BonusList } from "./RaceSection";
import { BandMeter, MeterLines } from "./WarpathPanel";

type Props = { data: GameData; engine: Engine; onCommand: (command: Command) => void };
const LAND = ["#7a6a55", "#8f8a4a", "#5f8a45", "#2f7f6d"];
const SEASON_ICONS = ["snow", "wheat", "sun", "flame"];
const SEASON_COLORS = ["#4f7f9c", "#5f8a45", "#c08a2a", "#b4552b"];
export const TOTEM_ICONS: Record<Id, string> = { earth: "stone", fire: "flame", water: "flask", wind: "dove" };
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** The bond with the earth: harmony, the way of life and the wheel of the year. */
export function EarthSection({ data, engine, onCommand }: Props) {
  const me = engine.state.player, earth = engine.races.earth;
  const def = earth.def(me), state = earth.state(me);
  if (!def || !state) return null;
  const have = engine.state.factions[me].resources;
  const band = earth.band(me)!, way = earth.way(me)!, goal = Math.round(earth.settles(me)), wait = earth.wayIn(me), season = earth.season();
  return <>
    <section className="leadership-section">
      <h3>Harmonia z Matką Ziemią · {Math.round(state.harmony)} / 100</h3>
      <p>Harmonia sama dąży do poziomu, na który pozwala życie twojego ludu. Im wyższa, tym mocniejsze rytuały i totemy.</p>
      <BandMeter bands={def.bands} value={state.harmony} label="Harmonia" colors={LAND} />
      <div className="meter-now">
        <div><h4>{band.name}</h4><p>{band.description}</p><BonusList content={data.content} bonuses={band.bonuses} />
          <small>Rytuały działają z siłą {percent(earth.ritePower(me))}, a totemy {percent(earth.totemPower(me))}.</small></div>
        <div><h4>{goal > state.harmony ? "Rośnie do" : goal < Math.round(state.harmony) ? "Spada do" : "Stoi na"} {goal}</h4><MeterLines lines={earth.harmonyLines(me)} /></div>
      </div>
    </section>
    <section className="leadership-section">
      <h3>Sposób życia</h3>
      <p>{wait ? `Lud dopiero się urządził. Zmiana możliwa za ${wait} mies.` : "Zmiana nic nie kosztuje, ale na następną trzeba będzie poczekać."}</p>
      <div className="leadership-grid">{def.ways.map((w) => <article className="leadership-card parchment clan-card" key={w.id} data-leads={way.id === w.id}>
        <h4>{w.name}</h4><p>{w.description}</p>
        <BonusList content={data.content} bonuses={w.bonuses} />
        <small>{w.harmony ? `${w.harmony > 0 ? "+" : ""}${w.harmony} harmonii` : "Bez wpływu na harmonię"}</small>
        {way.id === w.id ? <b className="clan-leads">Tak teraz żyjecie</b>
          : <button type="button" className="city-button" disabled={wait > 0} onClick={() => onCommand({ type: "wayOfLife", faction: me, way: w.id })}>Wybierz</button>}
      </article>)}</div>
    </section>
    <section className="leadership-section">
      <h3>Koło roku · teraz {SEASONS[season].toLocaleLowerCase("pl")}</h3>
      <p>W każdej porze roku wybierz jeden z dwóch rytuałów. Działa {def.rites.months} miesięcy, więc uważny lud ma naraz cztery.</p>
      <label className="rite-repeat"><input type="checkbox" checked={state.repeat ?? false} onChange={(event) => onCommand({ type: "repeatRites", faction: me, on: event.target.checked })} /> Powtarzaj rytuały z zeszłego roku</label>
      <div className="year-wheel">{SEASONS.map((name, s) => <div className="year-season" key={name} data-now={s === season} style={{ "--season": SEASON_COLORS[s] } as CSSProperties}>
        <h4><Icon name={SEASON_ICONS[s]} size={17} color={SEASON_COLORS[s]} /> {name}</h4>
        {def.rites.list.filter((r) => r.season === s).map((rite) => {
          const held = state.rites.find((r) => r.id === rite.id), check = earth.canHold(me, rite.id);
          return <article className="leadership-card parchment clan-card" key={rite.id} data-leads={!!held}>
            <h5>{rite.name}</h5><p>{rite.description}</p>
            <BonusList content={data.content} bonuses={held ? rite.bonuses.map((b) => ({ ...b, amount: b.amount * held.power })) : rite.bonuses} />
            {held && <b className="clan-leads">Działa jeszcze {held.left} mies.</b>}
            {s === season && (check.ok || !held) ? <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={() => onCommand({ type: "holdRite", faction: me, rite: rite.id })}>
              Odprawcie <Cost bag={rite.cost} data={data} have={have} /></button> : !held && <span className="muted">Koszt <Cost bag={rite.cost} data={data} /></span>}
          </article>;
        })}
      </div>)}</div>
    </section>
  </>;
}

/** The totem of one town and the elements it feels from its neighbours. */
export function TotemSection({ data, engine, city, onCommand }: Props & { city: Id }) {
  const me = engine.state.player, earth = engine.races.earth, def = earth.def(me);
  if (!def || engine.state.cities[city].owner !== me || engine.isCrossroads(city)) return null;
  const own = earth.totem(city), felt = earth.felt(city), circle = earth.circle(city), wait = earth.totemIn(city), power = earth.totemPower(me);
  const have = engine.state.factions[me].resources;
  return <section>
    <h3>Totem żywiołu</h3>
    <p className="muted">{own ? `Stoi tu ${own.name.toLocaleLowerCase("pl")}. ${wait ? `Duch prosi o jeszcze ${wait} mies., zanim ustąpi miejsca innemu.` : "Można go zastąpić innym."}` : "Osada ma miejsce na jeden totem."}
      {" "}Sąsiednie osady czują go z siłą {percent(def.totems.neighbour)}. Koszt <Cost bag={def.totems.cost} data={data} have={have} /></p>
    <div className="totem-circle" data-full={circle}>{def.totems.list.map((t) => <span key={t.id} data-felt={felt.has(t.id)} style={{ "--element": t.color } as CSSProperties} title={felt.has(t.id) ? `${t.name}: ${percent(felt.get(t.id)! * power)}` : `${t.name}: nieobecny`}>
      <Icon name={TOTEM_ICONS[t.id] ?? "crystal"} size={20} color="#fff3d6" /></span>)}
      <b>{circle ? `${def.totems.circle.name}: +${percent(def.totems.circle.share * power)} do wszystkiego` : `Żywioły w osadzie: ${felt.size} / ${def.totems.list.length}. Komplet daje krąg.`}</b></div>
    <div className="charter-grid">{def.totems.list.map((t) => {
      const check = earth.canRaise(me, city, t.id);
      return <button type="button" className="charter" key={t.id} aria-pressed={own?.id === t.id} disabled={!check.ok && own?.id !== t.id} title={check.reason}
        onClick={() => check.ok && onCommand({ type: "raiseTotem", faction: me, city, totem: t.id })}>
        <b><Icon name={TOTEM_ICONS[t.id] ?? "crystal"} size={16} color={t.color} /> {t.name}</b><small>{t.description}</small>
        <span><Cost bag={t.output} data={data} /> / mies. · {Object.entries(t.share).map(([id, n]) => `+${percent(n!)} ${data.content.resources.find((r) => r.id === id)?.name.toLocaleLowerCase("pl") ?? id}`).join(", ")}</span>
      </button>;
    })}</div>
  </section>;
}
