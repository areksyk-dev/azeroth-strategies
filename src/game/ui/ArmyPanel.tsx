import { formatPower } from "../../core/battle/profiles";
import { useState } from "react";
import type { GameData } from "../../core/data/types";
import type { Unit } from "../../core/sim/state";
import type { Command, Engine } from "../../core/sim/engine";
import { leaderAge, leaderCareer, leaderRank } from "../../core/sim/leaders";
import { Cost, ProjectRow } from "./hud";
import { ArmoryPanel, CompanyRefit } from "./ArmoryPanel";
import { ContractRow } from "./EnclaveSection";
import { RailWindow } from "./window/Window";
import { ArmyPortrait, CompanyPortrait, HeroPortrait } from "./Portraits";

export function ArmyPanel({ data, engine, initialView = "field", onCommand, onFocus, onClose, onTestBattle }: {
  data: GameData;
  engine: Engine;
  initialView?: "field" | "armory";
  onCommand: (command: Command) => void;
  onFocus: (unit: number) => void;
  onClose: () => void;
  /** Opens the practice battle at Goldshire. */
  onTestBattle?: () => void;
}) {
  const faction = engine.state.factions[engine.state.player];
  const barracks = engine.races.building(faction.id, "barracks");
  const hall = engine.buildingName(barracks);
  const [view, setView] = useState<"field" | "armory">(initialView);
  const armies = engine.unitsOf(faction.id).filter((unit) => unit.kind === "army");
  const generals = faction.leaders.filter((person) => leaderCareer(person) === "marshal");
  const projects = faction.projects.filter((project) => project.kind === "company");
  const military = engine.militaryCapacity(faction.id);
  return (
    <RailWindow className="leadership-panel army-panel" label="Armie" icon="sword" heading="Armie" closeLabel="Zamknij armie" onClose={onClose} color="#8a3a2a"
      chosen={view} onChoose={(id) => setView(id as typeof view)} rail={[
        { id: "field", icon: "flag", title: "Armie w polu", note: `armie: ${armies.length}` },
        { id: "armory", icon: "mail", title: "Zbrojownia", note: "wyposażenie" },
      ]}
      title={view === "field" ? "Armie w polu" : "Zbrojownia"}
      stats={[
        { label: "Limit wojskowy", value: `${military.used} / ${military.limit} pkt`, note: military.surcharge > 0 ? `+${Math.round(military.surcharge * 100)}% utrzymania` : undefined },
        { label: "Armie", value: armies.length },
        { label: "W szkoleniu", value: faction.projects.filter((project) => project.kind === "company").length },
      ]}>
        {view === "armory" ? <ArmoryPanel data={data} engine={engine} onCommand={onCommand} /> : <>
        <p className="military-capacity">
          Limit wojskowy frakcji <strong>{military.used}/{military.limit} pkt</strong>
          {military.surcharge > 0 && <strong className="military-over-cap">+{Math.round(military.surcharge * 100)}% kosztów utrzymania</strong>}
          <small>Utrzymanie kosztuje 1 złoto miesięcznie za punkt limitu. Limit rośnie dzięki budynkowi: {hall}, technologiom i marszałkowi w radzie.</small>
        </p>
        <section className="leadership-section">
          <h3>Armie w polu</h3>
          {armies.length ? <div className="leadership-grid">
            {armies.map((army) => {
              const destination = army.route.at(-1) ?? army.leg?.to;
              const capacity = engine.armyCapacity(faction.id, engine.unitLeader(army));
              const general = generals.find(({ id }) => id === army.leader);
              const companies = engine.armyCompanies(army);
              return <article className="leadership-card parchment" key={army.id}>
                <h4><ArmyPortrait companies={companies} /> {army.name} · {engine.armyStrength(army)} żołnierzy · <span className="army-power" title="Moc armii: siła oddziałów, morale i dowódca">⚔ {formatPower(engine.armyPower(army))}</span></h4>
                <p>Limit dowodzenia <strong>{engine.armyCommandCost(army)}/{capacity} pkt</strong> · {companies.length} kompanii
                  {general && capacity > engine.armyCapacity(faction.id) && <small> · +{capacity - engine.armyCapacity(faction.id)} od generała</small>}
                </p>
                <p>{engine.raids.busy(army) ?? (destination ? `Cel: ${engine.cityById.get(destination)?.name} · ${engine.travelDaysRemaining(army)} dni` : `Postój: ${engine.cityById.get(army.at)?.name}`)}</p>
                <ul className="army-roster">{companies.map((company, slot) => {
                  if (!company) return <li key={slot}>{army.companies?.[slot]}</li>;
                  const upgrade = engine.companyUpgrade(faction.id, army.id, slot);
                  return <li key={slot}>
                    <div className="army-company-row"><CompanyPortrait company={company} />
                      <span>{company.name} · poz. {company.level} · {engine.armyCommandCost(army, [slot])} pkt</span>
                    </div>
                    {!army.contract && <CompanyRefit data={data} engine={engine} army={army.id} slot={slot} company={company} onCommand={onCommand} />}
                    {upgrade && <div className="army-company-training">
                      <Cost bag={upgrade.cost} data={data} have={faction.resources} /> <small>{upgrade.days} dni</small>
                      <button type="button" className="city-button" disabled={!upgrade.check.ok} title={upgrade.check.reason}
                        onClick={() => onCommand({ type: "trainCompany", faction: faction.id, army: army.id, slot })}>Szkol do poz. {upgrade.company.level} · {upgrade.company.name}</button>
                    </div>}
                  </li>;
                })}</ul>
                <label>Generał<select aria-label={`Generał · ${army.name}`} value={army.leader ?? ""} disabled={!!army.leg || !!army.route.length || engine.ownerOf(army.at) !== faction.id}
                  onChange={(event) => onCommand({ type: "assignGeneral", faction: faction.id, army: army.id, leader: event.currentTarget.value ? Number(event.currentTarget.value) : null })}>
                  <option value="" disabled={!engine.canAssignGeneral(faction.id, army.id, null).ok}>Bez generała</option>
                  {generals.map((person) => <option key={person.id} value={person.id} disabled={!engine.canAssignGeneral(faction.id, army.id, person.id).ok && person.id !== army.leader}>
                    {person.name} · poz. {leaderRank(person).level}
                  </option>)}
                </select></label>
                {general && <p className="army-commander">
                  <HeroPortrait leader={general} year={engine.state.date.year} /> {general.name} · wiek {leaderAge(general, engine.state.date.year)}
                </p>}
                {army.leader != null && <small>+{Math.round(100 * engine.armyMarchBonus(army))}% do tempa marszu</small>}
                {army.contract && <ContractRow data={data} engine={engine} army={army} onCommand={onCommand} />}
                {!destination && !army.contract && <ArmyTransfer key={JSON.stringify([army.companies, army.companyLevels, army.companyKits])}
                  army={army} engine={engine} onCommand={onCommand} />}
                <button type="button" className="city-button" onClick={() => onFocus(army.id)}>Pokaż na mapie</button>
              </article>;
            })}
          </div> : <p>Oddziały werbuje się w posterunku: kliknij jego ikonę na mapie.</p>}
          {onTestBattle && <button type="button" className="city-button" onClick={onTestBattle}>Bitwa próbna pod Goldshire</button>}
        </section>
        {projects.length > 0 && <section className="leadership-section">
          <h3>Werbunek i szkolenie</h3>
          {projects.map((project) => <ProjectRow key={project.id} data={data} p={project}
            queued={engine.isProjectQueued(faction.id, project)}
            paused={engine.state.cities[project.city]?.suspendedBuildings?.includes(barracks)}
            onCancel={() => onCommand({ type: "cancel", faction: faction.id, project: project.id })} />)}
        </section>}
        </>}
      </RailWindow>
  );
}


function ArmyTransfer({ army, engine, onCommand }: { army: Unit; engine: Engine; onCommand: (command: Command) => void }) {
  const [selected, setSelected] = useState<number[]>([]);
  const [destination, setDestination] = useState<number | null>(null);
  const armies = engine.armiesAt(army.faction, army.at).filter((other) => other.id !== army.id);
  const target = armies.find((other) => other.id === destination)?.id ?? null;
  const roster = army.companies ?? [];
  const allSlots = roster.map((_, slot) => slot);
  const check = engine.canTransferCompanies(army.faction, army.id, target, selected);
  const canMerge = target !== null && engine.canTransferCompanies(army.faction, army.id, target, allSlots);
  const transfer = (slots: number[]) => {
    onCommand({ type: "transferCompanies", faction: army.faction, source: army.id, target, slots });
    setSelected([]);
  };
  return <details className="army-transfer">
    <summary>Przenieś kompanie lub połącz armie</summary>
    <label>Armia docelowa<select value={target ?? ""} onChange={(event) => {
      setDestination(event.currentTarget.value ? Number(event.currentTarget.value) : null);
    }}>
      <option value="">Nowa armia (podział)</option>
      {armies.map((other) => <option key={other.id} value={other.id}>
        {other.name} · {engine.armyCommandCost(other)}/{engine.armyCapacity(army.faction, engine.unitLeader(other))}
      </option>)}
    </select></label>
    <div className="army-transfer-roster">
      {engine.armyCompanies(army).map((company, slot) => <label key={slot}>
        <input type="checkbox" checked={selected.includes(slot)} onChange={(event) => {
          const checked = event.currentTarget.checked;
          setSelected((previous) => checked ? [...previous, slot] : previous.filter((entry) => entry !== slot));
        }} />
        {slot + 1}. {company ? `${company.name} · poz. ${company.level} · ${engine.armyCommandCost(army, [slot])} pkt` : roster[slot]}
      </label>)}
    </div>
    <div className="army-transfer-actions">
      <button type="button" className="city-button" disabled={!check.ok} title={check.reason} onClick={() => transfer(selected)}>
        {target === null ? "Wydziel zaznaczone" : "Przenieś zaznaczone"}
      </button>
      {canMerge && <button type="button" className="city-button" disabled={!canMerge.ok} title={canMerge.reason}
        onClick={() => transfer(allSlots)}>Połącz całe armie</button>}
    </div>
    {selected.length > 0 && !check.ok && <small>{check.reason}</small>}
  </details>;
}
