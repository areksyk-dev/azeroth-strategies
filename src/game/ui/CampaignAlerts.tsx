import { useId, useRef } from "react";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchField } from "../../core/data/research";
import type { Id } from "../../core/data/types";
import type { Engine } from "../../core/sim/engine";
import { Icon } from "./Icon";

export type CampaignAlertTarget = { type: "research"; field: ResearchField; technology?: Id } | { type: "food" } | { type: "army" };

export function CampaignAlerts({ engine, onOpen }: { engine: Engine; onOpen: (target: CampaignAlertTarget) => void }) {
  const researchId = useId();
  const researchList = useRef<HTMLDivElement>(null);
  const faction = engine.state.factions[engine.state.player];
  const slots = faction.research?.slots;
  const idleResearch = slots ? RESEARCH_AREAS.filter((field) => !slots[field].active && engine.research.options(faction, field).length > 0) : [];
  const foodBalance = faction.income.food ?? 0;
  const foodShortage = foodBalance < 0 && (faction.resources.food ?? 0) + foodBalance < 0;
  const unledArmies = engine.unitsOf(faction.id).filter((unit) => unit.kind === "army" && unit.leader == null).length;
  if (!idleResearch.length && !foodShortage && !unledArmies) return null;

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
    {unledArmies > 0 && <button type="button" className="campaign-alert campaign-alert-army"
      aria-label={`${armyLabel} (${unledArmies})`} title={armyLabel} onClick={() => onOpen({ type: "army" })}>
      <Icon name="shield" size={21} />
      <span aria-hidden="true">{unledArmies}</span>
    </button>}
  </aside>;
}
