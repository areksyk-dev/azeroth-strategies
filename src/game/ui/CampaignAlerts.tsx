import { useId, useRef } from "react";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchField } from "../../core/data/research";
import type { Id } from "../../core/data/types";
import type { Engine } from "../../core/sim/engine";
import { Icon } from "./Icon";

export type CampaignAlertTarget = { type: "research"; field: ResearchField; technology?: Id } | { type: "food" } | { type: "army" } | { type: "contact" } | { type: "clans" } | { type: "senate" } | { type: "deeps"; city: Id };

export function CampaignAlerts({ engine, onOpen }: { engine: Engine; onOpen: (target: CampaignAlertTarget) => void }) {
  const researchId = useId();
  const researchList = useRef<HTMLDivElement>(null);
  const faction = engine.state.factions[engine.state.player];
  const slots = faction.research?.slots;
  const idleResearch = slots ? RESEARCH_AREAS.filter((field) => !slots[field].active && engine.research.options(faction, field).length > 0) : [];
  const foodBalance = faction.income.food ?? 0;
  const foodShortage = foodBalance < 0 && (faction.resources.food ?? 0) + foodBalance < 0;
  const unledArmies = engine.unitsOf(faction.id).filter((unit) => unit.kind === "army" && unit.leader == null).length;
  const race = engine.races.of(faction.id);
  const openMoot = !!race?.clans && !faction.clan;
  const court = engine.races.estates.court(faction.id);
  const parliament = court?.session ? "Parlament obraduje i czeka na głosowanie"
    : court && court.laws.length < engine.races.estates.lawSlots(faction.id) && engine.races.estates.canSummon(faction.id).ok ? "Można zwołać Parlament" : "";
  const senate = engine.diplomacy.senate.of(faction.id);
  const motion = senate?.senate.vote && senate.senate.vote.cast[faction.id] === undefined
    ? `${engine.diplomacy.senate.chamber(senate).name} głosuje: ${engine.diplomacy.senate.title(senate.senate.vote)}` : "";
  const { warpath, earth } = engine.races;
  const path = warpath.state(faction.id), bond = earth.state(faction.id);
  const custom = path ? (warpath.def(faction.id)!.cries.list.some((cry) => warpath.canCry(faction.id, cry.id).ok) ? "Starczy chwały na okrzyk wojenny"
      : path.store.some((id) => engine.owned(faction.id).some((city) => warpath.canHang(faction.id, city, id).ok)) ? "Trofeum czeka na słup w osadzie" : "")
    : bond && earth.def(faction.id)!.rites.list.some((rite) => earth.canHold(faction.id, rite.id).ok) ? "Ta pora roku czeka na rytuał" : "";
  const threshold = race?.deeps?.threshold ?? Infinity;
  const restless = engine.owned(faction.id).map((city) => ({ city, unrest: engine.races.deep(city)?.unrest ?? 0 }))
    .filter((deep) => deep.unrest >= threshold).sort((a, b) => b.unrest - a.unrest);
  const unmet = engine.diplomacy.strangers(faction.id).filter((x) => !x.encounter?.envoys.includes(faction.id)).length;
  if (!unmet && !idleResearch.length && !foodShortage && !unledArmies && !openMoot && !parliament && !motion && !custom && !restless.length) return null;

  const researchLabel = idleResearch.length === RESEARCH_AREAS.length ? "Brak aktywnych badań"
    : idleResearch.length === 1 ? "Bezczynna dziedzina badań" : "Bezczynne dziedziny badań";
  const armyLabel = unledArmies === 1 ? "Armia bez generała" : "Armie bez generałów";

  return <aside className="campaign-alerts" aria-label="Alerty kampanii">
    {idleResearch.length > 0 && <>
      <button type="button" className="campaign-alert campaign-alert-research" popoverTarget={researchId}
        aria-label={`${researchLabel} (${idleResearch.length})`} title={researchLabel}>
        <Icon name="flask" size={21} />
        <span aria-hidden="true">{idleResearch.length}</span>
      </button>
      <div id={researchId} className="campaign-alert-list wframe" popover="auto" ref={researchList} role="group" aria-label="Wybierz dziedzinę">
        <p>{researchLabel}</p>
        {idleResearch.map((field) => <button key={field} type="button" onClick={() => {
          researchList.current?.hidePopover();
          onOpen({ type: "research", field });
        }}>
          <Icon name={RESEARCH_FIELDS[field].icon} color={RESEARCH_FIELDS[field].color} size={19} />
          {RESEARCH_FIELDS[field].name}
          <span aria-hidden="true">›</span>
        </button>)}
      </div>
    </>}
    {foodShortage && <button type="button" className="campaign-alert campaign-alert-food"
      aria-label="Żywność nie wystarczy na kolejny miesiąc" title="Brakuje żywności według ostatniego bilansu"
      onClick={() => onOpen({ type: "food" })}>
      <Icon name="wheat" size={21} />
      <span aria-hidden="true">!</span>
    </button>}
    {unmet > 0 && <button type="button" className="campaign-alert" aria-label={`Pierwszy kontakt bez dyplomaty (${unmet})`}
      title="Nieznajomi czekają na naszego dyplomatę" onClick={() => onOpen({ type: "contact" })}>
      <Icon name="eye" size={21} />
      <span aria-hidden="true">{unmet}</span>
    </button>}
    {unledArmies > 0 && <button type="button" className="campaign-alert campaign-alert-army"
      aria-label={`${armyLabel} (${unledArmies})`} title={armyLabel} onClick={() => onOpen({ type: "army" })}>
      <Icon name="shield" size={21} />
      <span aria-hidden="true">{unledArmies}</span>
    </button>}
    {openMoot && <button type="button" className="campaign-alert" aria-label="Rada klanów czeka na wybór przewodniego klanu"
      title="Wybierz klan, który poprowadzi radę" onClick={() => onOpen({ type: "clans" })}>
      <Icon name="crown" size={21} />
      <span aria-hidden="true">!</span>
    </button>}
    {custom && <button type="button" className="campaign-alert" aria-label={custom} title={custom} onClick={() => onOpen({ type: "clans" })}>
      <Icon name={path ? "horns" : "sun"} size={21} />
      <span aria-hidden="true">!</span>
    </button>}
    {parliament && <button type="button" className="campaign-alert" aria-label={parliament} title={parliament} onClick={() => onOpen({ type: "clans" })}>
      <Icon name="crown" size={21} />
      <span aria-hidden="true">!</span>
    </button>}
    {motion && <button type="button" className="campaign-alert" aria-label={motion} title={motion} onClick={() => onOpen({ type: "senate" })}>
      <Icon name="castle" size={21} />
      <span aria-hidden="true">{senate!.senate.vote!.monthsLeft}</span>
    </button>}
    {restless.length > 0 && <button type="button" className="campaign-alert campaign-alert-food" aria-label={`Niespokojne głębie (${restless.length})`}
      title={`Niespokojne głębie: ${restless.map(({ city }) => engine.cityById.get(city)?.name).join(", ")}`}
      onClick={() => onOpen({ type: "deeps", city: restless[0].city })}>
      <Icon name="ore" size={21} />
      <span aria-hidden="true">{restless.length}</span>
    </button>}
  </aside>;
}
