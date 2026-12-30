import { useState } from "react";
import { armyPower, formatPower, isRanged, profileOf } from "../../core/battle/profiles";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { kitSummary } from "../../core/sim/armory";
import { companyCommandCost, companyLevels, companyName } from "../../core/sim/companies";
import { Cost, ProjectRow } from "./hud";
import { Icon } from "./Icon";
import { CompanyPortrait } from "./Portraits";

const roles: Record<CompanyDef["role"], { name: string; icon: string }> = {
  infantry: { name: "Piechota", icon: "sword" },
  ranged: { name: "Dystansowi", icon: "compass" },
  cavalry: { name: "Kawaleria", icon: "flag" },
  support: { name: "Wsparcie", icon: "crystal" },
  siege: { name: "Maszyny wojenne", icon: "gear" },
};

/** Raising companies in one town: its training queue and everything that can be trained there. */
export function Recruitment({ data, engine, city, onCommand }: { data: GameData; engine: Engine; city: Id; onCommand: (command: Command) => void }) {
  const faction = engine.state.factions[engine.state.player];
  const barracks = engine.races.building(faction.id, "barracks");
  const hall = engine.buildingName(barracks);
  const [recruitTemplates, setRecruitTemplates] = useState<Record<Id, number | undefined>>({});
  const [target, setTarget] = useState<number>();
  const [role, setRole] = useState<CompanyDef["role"] | "all">("all");
  const [selectedLevels, setSelectedLevels] = useState<Record<Id, number>>({});
  const roleOptions = Object.keys(roles) as CompanyDef["role"][];
  const catalogue = engine.recruitableCompanies();
  const stationed = engine.armiesAt(faction.id, city);
  const canTarget = stationed.some((army) => army.id === target);
  const projects = engine.trainingQueue(faction.id, city);
  const military = engine.militaryCapacity(faction.id);
  return (
    <section className="leadership-section">
      <p className="military-capacity">
        Limit wojskowy frakcji <strong>{military.used}/{military.limit} pkt</strong>
        {military.surcharge > 0 && <strong className="military-over-cap">+{Math.round(military.surcharge * 100)}% kosztów utrzymania</strong>}
      </p>
      <div className="army-filters">
        <label>Przydział<select value={canTarget ? target : ""} onChange={(event) => setTarget(event.currentTarget.value ? Number(event.currentTarget.value) : undefined)}>
          <option value="">Automatycznie · uzupełnij miejscowe armie</option>
          {stationed.map((army) => <option key={army.id} value={army.id}>{army.name} · {engine.armyCommandCost(army)}/{engine.armyCapacity(faction.id, engine.unitLeader(army))}</option>)}
        </select></label>
      </div>
      {!engine.state.cities[city].buildings.includes(barracks) && <p>Potrzebny budynek: {hall}. Można go postawić w osadzie od poziomu 2.</p>}
      {projects.length > 0 && <>
        <h3>Kolejka szkolenia</h3>
        {projects.map((project) => (
          <ProjectRow key={project.id} data={data} p={project}
            queued={engine.isProjectQueued(faction.id, project)}
            paused={engine.state.cities[city].suspendedBuildings?.includes(barracks)}
            onCancel={() => onCommand({ type: "cancel", faction: faction.id, project: project.id })} />
        ))}
      </>}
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
    </section>
  );
}
