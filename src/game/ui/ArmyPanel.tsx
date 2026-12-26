import { armyPower, formatPower, isRanged, profileOf } from "../../core/battle/profiles";
import { useState } from "react";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import type { Unit } from "../../core/sim/state";
import type { Command, Engine } from "../../core/sim/engine";
import { kitSummary } from "../../core/sim/armory";
import { companyCommandCost, companyLevels, companyName } from "../../core/sim/companies";
import { leaderAge, leaderCareer, leaderRank } from "../../core/sim/leaders";
import { Cost, ProjectRow } from "./hud";
import { ArmoryPanel, CompanyRefit } from "./ArmoryPanel";
import { ContractRow } from "./EnclaveSection";
import { Icon } from "./Icon";
import { RailWindow } from "./window/Window";
import { ArmyPortrait, CompanyPortrait, HeroPortrait } from "./Portraits";

const roles: Record<CompanyDef["role"], { name: string; icon: string }> = {
  infantry: { name: "Piechota", icon: "sword" },
  ranged: { name: "Dystansowi", icon: "compass" },
  cavalry: { name: "Kawaleria", icon: "flag" },
  support: { name: "Wsparcie", icon: "crystal" },
  siege: { name: "Maszyny wojenne", icon: "gear" },
};

export function ArmyPanel({ data, engine, preferredCity, initialView = "recruit", onCommand, onFocus, onClose, onTestBattle }: {
  data: GameData;
  engine: Engine;
  preferredCity: Id | null;
  initialView?: "recruit" | "field";
  onCommand: (command: Command) => void;
  onFocus: (unit: number) => void;
  onClose: () => void;
  /** Opens the practice battle at Goldshire. */
  onTestBattle?: () => void;
}) {
  const faction = engine.state.factions[engine.state.player];
  const cities = engine.owned(faction.id);
  const barracks = engine.races.building(faction.id, "barracks");
  const hall = engine.buildingName(barracks);
  const [view, setView] = useState<"recruit" | "field" | "armory">(initialView);
  const [recruitTemplates, setRecruitTemplates] = useState<Record<Id, number | undefined>>({});
  const [cityId, setCityId] = useState(preferredCity);
  const [target, setTarget] = useState<number>();
  const [role, setRole] = useState<CompanyDef["role"] | "all">("all");
  const [selectedLevels, setSelectedLevels] = useState<Record<Id, number>>({});
  const city = cityId && cities.includes(cityId) ? cityId : cities.find((id) => engine.races.standing(id, "barracks")) ?? cities[0];
  const roleOptions = Object.keys(roles) as CompanyDef["role"][];
  const catalogue = engine.recruitableCompanies();
  const armies = engine.unitsOf(faction.id).filter((unit) => unit.kind === "army");
  const stationed = city ? engine.armiesAt(faction.id, city) : [];
  const canTarget = stationed.some((army) => army.id === target);
  const generals = faction.leaders.filter((person) => leaderCareer(person) === "marshal");
  const projects = view === "recruit" && city ? engine.trainingQueue(faction.id, city)
    : faction.projects.filter((project) => project.kind === "company");
  const military = engine.militaryCapacity(faction.id);
  return (
    <RailWindow className="leadership-panel army-panel" label="Armie" icon="sword" heading="Armie" closeLabel="Zamknij armie" onClose={onClose} color="#8a3a2a"
      chosen={view} onChoose={(id) => setView(id as typeof view)} rail={[
        { id: "recruit", icon: "people", title: "Werbunek", note: "nowe oddziały" },
        { id: "field", icon: "flag", title: "Armie w polu", note: `armie: ${armies.length}` },
        { id: "armory", icon: "mail", title: "Zbrojownia", note: "wyposażenie" },
      ]}
      title={view === "recruit" ? "Werbunek" : view === "field" ? "Armie w polu" : "Zbrojownia"}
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
        {view === "recruit" ? <>
          {city ? <section className="leadership-section">
            <div className="army-filters">
              <label>Miasto<select value={city} onChange={(event) => { setCityId(event.currentTarget.value); setTarget(undefined); }}>
                {cities.map((id) => <option key={id} value={id}>{engine.cityById.get(id)?.name ?? id}</option>)}
              </select></label>
              <label>Przydział<select value={canTarget ? target : ""} onChange={(event) => setTarget(event.currentTarget.value ? Number(event.currentTarget.value) : undefined)}>
                <option value="">Automatycznie · uzupełnij miejscowe armie</option>
                {stationed.map((army) => <option key={army.id} value={army.id}>{army.name} · {engine.armyCommandCost(army)}/{engine.armyCapacity(faction.id, engine.unitLeader(army))}</option>)}
              </select></label>
            </div>
            {!engine.state.cities[city].buildings.includes(barracks) && <p>Potrzebny budynek: {hall}. Można go postawić w osadzie od poziomu 2.</p>}
            <h3>Kolejka szkolenia</h3>
            {projects.length ? projects.map((project) => (
              <ProjectRow key={project.id} data={data} p={project}
                queued={engine.isProjectQueued(faction.id, project)}
                paused={engine.state.cities[city].suspendedBuildings?.includes(barracks)}
                onCancel={() => onCommand({ type: "cancel", faction: faction.id, project: project.id })} />
            )) : <p>Kolejka jest pusta.</p>}
            <div className="army-role-filters" role="group" aria-label="Typ jednostki">
              <button type="button" className="city-button" aria-pressed={role === "all"} onClick={() => setRole("all")}>Wszystkie</button>
              {roleOptions.map((option) => <button key={option} type="button" className="city-button"
                aria-pressed={role === option} onClick={() => setRole(option)}>{roles[option].name}</button>)}
            </div>
            <div className="leadership-grid">
              {catalogue.filter((definition) => role === "all" || definition.role === role).map((definition) => {
                const level = selectedLevels[definition.id] ?? 1;
                const templates = faction.templates?.filter((entry) => entry.company === definition.id) ?? [];
                const template = templates.find((entry) => entry.id === recruitTemplates[definition.id]);
                const company = engine.recruitmentProfile(faction.id, definition, level, template?.id);
                const combat = profileOf(company);
                const check = engine.canRecruitCompany(faction.id, city, company.id, canTarget ? target : undefined, level, template?.id);
                return <article className="leadership-card parchment army-recruit-card" key={company.id}>
                  <div className="army-recruit-art"><CompanyPortrait company={company} /></div>
                  <div className="army-recruit-details">
                    <h4><Icon name={roles[company.role].icon} size={19} /> {company.name}</h4>
                    <div className="company-levels" role="group" aria-label={`Poziom oddziału ${definition.name}`}>
                      {companyLevels.map((rank) => {
                        const name = companyName(definition, rank);
                        return <button key={rank} type="button" aria-pressed={rank === level} aria-label={`Poziom ${rank} · ${name}`} title={name}
                          onClick={() => setSelectedLevels((levels) => ({ ...levels, [company.id]: rank }))}>{rank}</button>;
                      })}
                    </div>
                    {templates.length > 0 && <label>Szablon<select aria-label={`Szablon werbunku · ${definition.name}`} value={template?.id ?? ""}
                      onChange={(event) => {
                        const id = event.currentTarget.value ? Number(event.currentTarget.value) : undefined;
                        setRecruitTemplates((previous) => ({ ...previous, [definition.id]: id }));
                      }}>
                      <option value="">Wyposażenie podstawowe</option>
                      {templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select></label>}
                    <p>{roles[company.role].name} · {company.soldiers} żołnierzy</p>
                    <p><strong>{companyCommandCost(company) + (template ? kitSummary(template.gear).extraCommand : 0)} pkt limitu</strong> · ⚔ {formatPower(armyPower([{ company }]))} siły</p>
                    {company.tactics && <dl className="company-tactics">
                      <div><dt>Atut</dt><dd>{company.tactics.strength}</dd></div>
                      <div><dt>Słabość</dt><dd>{company.tactics.weakness}</dd></div>
                    </dl>}
                    <p className="company-stats">Pancerz {combat.defense} · morale {combat.morale}
                      {isRanged(combat) && ` · zasięg ${combat.range}`}</p>
                    <p>{hall} poz. {company.barracksLevel} · {engine.companyDays(faction.id, city, company)} dni</p>
                    <Cost bag={company.cost} data={data} have={faction.resources} />
                    <button type="button" className="city-button" disabled={!check.ok} aria-label={`Werbuj ${company.name}`}
                      onClick={() => onCommand({ type: "recruitCompany", faction: faction.id, city, company: company.id, army: canTarget ? target : undefined, level, template: template?.id })}>Dodaj do kolejki</button>
                    {!check.ok && <small>{check.reason}</small>}
                  </div>
                </article>;
              })}
            </div>
          </section> : <p>Werbunek wymaga własnej osady.</p>}
        </> : <section className="leadership-section">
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
          </div> : <p>Zwerbuj pierwszy oddział.</p>}
          {view === "field" && onTestBattle && <button type="button" className="city-button" onClick={onTestBattle}>Bitwa próbna pod Goldshire</button>}
        </section>}
        {view === "field" && projects.length > 0 && <section className="leadership-section">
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
