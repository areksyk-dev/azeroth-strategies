import { FLAT_BONUSES } from "../../core/data/research";
import type { RaceBonus, RaceDef } from "../../core/data/races";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { EarthSection } from "./EarthPanel";
import { EstatesSection } from "./EstatesPanel";
import { LoaSection } from "./LoaPanel";
import { WorkshopSection } from "./WorkshopPanel";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { WarpathSection } from "./WarpathPanel";

const TARGETS: Record<string, string> = {
  housing: "miejsca mieszkalne", growth: "przyrost ludności", construction: "tempo budowy", training: "tempo szkolenia",
  claim: "tańsze nowe osady", armyCapacity: "limit armii", militaryCapacity: "limit wojskowy", march: "tempo marszu armii",
  occupy: "tempo zajmowania osad", deepYield: "wydobycie z Głębi", deepUnrest: "niepokój Głębi",
  upkeep: "mniejsze utrzymanie armii", recovery: "uzupełnianie strat na własnej ziemi", experience: "doświadczenie bohaterów",
  districtSlots: "sektor w każdej osadzie", favour: "przychylność stanów", lawSlots: "miejsce na prawo", charter: "plony z przywilejów miejskich",
  gloryGain: "chwała z czynów", warCries: "okrzyk wojenny naraz", trophySlots: "słup trofeów w osadzie",
  harmony: "harmonia", riteStrength: "siła rytuałów", totemPower: "siła totemów", totemReach: "zasięg totemów",
  "research:magic": "badania magii", "research:engineering": "badania inżynierii", "research:society": "badania społeczne",
};
const LOWER_IS_BETTER = new Set(["deepUnrest"]);

export function bonusText(content: GameData["content"], { target, amount }: RaceBonus) {
  const flat = FLAT_BONUSES.has(target);
  const sign = amount > 0 ? "+" : "−";
  const size = Math.abs(amount);
  const value = `${sign}${flat ? size : `${Math.round(size * 100)}%`}`;
  if (target === "claim" && amount < 0) return { text: `+${Math.round((1 / (1 + amount) - 1) * 100)}% kosztu nowych osad`, good: false };
  if (target === "upkeep" && amount < 0) return { text: `+${Math.round(size * 100)}% kosztu utrzymania armii`, good: false };
  const name = TARGETS[target] ?? (target.startsWith("yield:")
    ? content.resources.find((r) => r.id === target.slice(6))?.name.toLocaleLowerCase("pl") ?? target : target);
  return { text: `${value} ${name}`, good: LOWER_IS_BETTER.has(target) ? amount < 0 : amount > 0 };
}

export function BonusList({ content, bonuses }: { content: GameData["content"]; bonuses: RaceBonus[] }) {
  return <ul className="bonus-list">{bonuses.map((b) => {
    const { text, good } = bonusText(content, b);
    return <li key={b.target} data-good={good}>{text}</li>;
  })}</ul>;
}

export function TerrainAffinity({ content, race }: { content: GameData["content"]; race: RaceDef }) {
  if (!race.terrain) return null;
  const names = (ids: Id[]) => ids.map((id) => content.terrains.find((t) => t.id === id)?.name.toLocaleLowerCase("pl") ?? id).join(", ");
  const { favoured, bonus, poor, penalty } = race.terrain;
  return <ul className="bonus-list">
    <li data-good="true">+{Math.round(bonus * 100)}% produkcji: {names(favoured)}</li>
    <li data-good="false">−{Math.round(penalty * 100)}% produkcji: {names(poor)}</li>
  </ul>;
}

/** What the player's people are like, and which clan speaks for them. */
export function RaceSection({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (command: Command) => void }) {
  const me = engine.state.player;
  const race = engine.races.of(me);
  const clans = race?.clans;
  const lead = engine.races.clan(me);
  const wait = engine.races.mootIn(me);
  if (!race || !race.traits.length) return null;
  return <>
    {clans && <section className="leadership-section">
      <h3>Rada klanów</h3>
      <p>{lead ? <>Radzie przewodzi klan <b>{lead.name}</b>. {wait > 0 ? `Następna rada może się zebrać za ${wait} mies.` : <>Zmiana klanu kosztuje <Cost bag={clans.cost} data={data} have={engine.state.factions[me].resources} />.</>}</>
        : "Klany zebrały się i czekają. Pierwszy wybór jest darmowy, a kolejny możliwy dopiero po roku."}</p>
      <div className="leadership-grid">
        {clans.list.map((clan) => {
          const check = engine.races.canLeadClan(me, clan.id);
          const leads = lead?.id === clan.id;
          return <article className="leadership-card parchment clan-card" key={clan.id} data-leads={leads} style={{ borderTopColor: clan.color }}>
            <h4><span className="clan-shield" style={{ background: clan.color }}><Icon name="shield" size={18} color="#f3e2bd" /></span> {clan.name}</h4>
            <p><i>{clan.motto}</i></p>
            <p>{clan.description}</p>
            <BonusList content={data.content} bonuses={clan.bonuses} />
            {leads ? <b className="clan-leads">Przewodzi radzie</b>
              : <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
                onClick={() => onCommand({ type: "leadClan", faction: me, clan: clan.id })}>Oddaj głos</button>}
          </article>;
        })}
      </div>
    </section>}
    <WarpathSection data={data} engine={engine} onCommand={onCommand} />
    <EarthSection data={data} engine={engine} onCommand={onCommand} />
    <LoaSection data={data} engine={engine} onCommand={onCommand} />
    <WorkshopSection data={data} engine={engine} onCommand={onCommand} />
    <EstatesSection data={data} engine={engine} onCommand={onCommand} />
    <section className="leadership-section">
      <h3>Cechy ludu: {race.name}</h3>
      <div className="leadership-grid">
        {race.traits.map((trait) => <article className="leadership-card parchment" key={trait.id}>
          <h4>{trait.name}</h4><p>{trait.description}</p><BonusList content={data.content} bonuses={trait.bonuses} />
        </article>)}
        {race.terrain && <article className="leadership-card parchment"><h4>Ziemia rodzinna</h4><p>Na swoim gruncie robota idzie lepiej, na obcym gorzej.</p><TerrainAffinity content={data.content} race={race} /></article>}
      </div>
    </section>
  </>;
}
