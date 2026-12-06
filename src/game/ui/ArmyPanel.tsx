import { formatPower } from "../../core/battle/profiles";
import { useState } from "react";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { leaderAge, leaderCareer, leaderRank } from "../../core/sim/leaders";
import { Cost, ProjectRow } from "./hud";
import { Icon } from "./Icon";
import { ArmyPortrait, HeroPortrait } from "./Portraits";

const roles: Record<CompanyDef["role"], { name: string; icon: string }> = {
  infantry: { name: "Piechota", icon: "sword" },
  ranged: { name: "Strzelcy", icon: "compass" },
  cavalry: { name: "Kawaleria", icon: "flag" },
  support: { name: "Wsparcie", icon: "crystal" },
  siege: { name: "Oblężnicze", icon: "gear" },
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
  const [view, setView] = useState(initialView);
  const [cityId, setCityId] = useState(preferredCity);
  const [target, setTarget] = useState<number>();
  const city = cityId && cities.includes(cityId) ? cityId : cities.find((id) => engine.state.cities[id].buildings.includes("barracks")) ?? cities[0];
  const armies = engine.unitsOf(faction.id).filter((unit) => unit.kind === "army");
  const stationed = city ? engine.armiesAt(faction.id, city) : [];
  const canTarget = stationed.some((army) => army.id === target);
  const generals = faction.leaders.filter((person) => leaderCareer(person) === "marshal");
  const projects = faction.projects.filter((project) => project.kind === "company");
  return (
    <aside className="leadership-panel army-panel wframe" aria-label="Armie">
      <header className="titlebar leadership-head">
        <Icon name="sword" size={18} />
        <h2>Armie</h2>
        <button type="button" className="x" aria-label="Zamknij armie" onClick={onClose}><Icon name="close" size={14} /></button>
      </header>
      <nav className="city-tabs" aria-label="Widok armii">
        <button type="button" aria-pressed={view === "recruit"} onClick={() => setView("recruit")}>Werbunek</button>
        <button type="button" aria-pressed={view === "field"} onClick={() => setView("field")}>Armie w polu</button>
      </nav>
      <div className="leadership-body">
        {view === "recruit" ? <>
          {city ? <section className="leadership-section">
            <div className="army-filters">
              <label>Miasto<select value={city} onChange={(event) => { setCityId(event.currentTarget.value); setTarget(undefined); }}>
                {cities.map((id) => <option key={id} value={id}>{engine.cityById.get(id)?.name ?? id}</option>)}
              </select></label>
              <label>Przydział<select value={canTarget ? target : ""} onChange={(event) => setTarget(event.currentTarget.value ? Number(event.currentTarget.value) : undefined)}>
                <option value="">Nowa armia</option>
                {stationed.map((army) => <option key={army.id} value={army.id}>{army.name} · {(army.companies ?? []).length}/6</option>)}
              </select></label>
            </div>
            {!engine.state.cities[city].buildings.includes("barracks") && <p>Koszary można zbudować w osadzie od poziomu 2.</p>}
            <div className="leadership-grid">
              {[...engine.companyById.values()].map((company) => {
                const check = engine.canRecruitCompany(faction.id, city, company.id, canTarget ? target : undefined);
                return <article className="leadership-card parchment" key={company.id}>
                  <h4><Icon name={roles[company.role].icon} size={19} /> {company.name}</h4>
                  <p>{roles[company.role].name} · {company.soldiers} żołnierzy</p>
                  <p>Koszary poz. {company.barracksLevel} · {engine.companyDays(faction.id, city, company)} dni</p>
                  <Cost bag={company.cost} data={data} have={faction.resources} />
                  <button type="button" className="city-button" disabled={!check.ok} aria-label={`Werbuj ${company.name}`}
                    onClick={() => onCommand({ type: "recruitCompany", faction: faction.id, city, company: company.id, army: canTarget ? target : undefined })}>Werbuj</button>
                  {!check.ok && <small>{check.reason}</small>}
                </article>;
              })}
            </div>
          </section> : <p>Werbunek wymaga własnej osady.</p>}
          {projects.length > 0 && <section className="leadership-section">
            <h3>Kolejka werbunku</h3>
            {projects.map((project) => <ProjectRow key={project.id} data={data} p={project}
              queued={faction.projects.filter((item) => item.builder === undefined).indexOf(project) >= data.content.rules.maxParallelProjects}
              onCancel={() => onCommand({ type: "cancel", faction: faction.id, project: project.id })} />)}
          </section>}
        </> : <section className="leadership-section">
          <h3>Armie w polu</h3>
          {armies.length ? <div className="leadership-grid">
            {armies.map((army) => {
              const destination = army.route.at(-1) ?? army.leg?.to;
              const canAssign = engine.canAssignGeneral(faction.id, army.id, null);
              const general = generals.find(({ id }) => id === army.leader);
              const companies = (army.companies ?? []).map((company) => engine.companyById.get(company));
              return <article className="leadership-card parchment" key={army.id}>
                <h4><ArmyPortrait companies={companies} /> {army.name} · {engine.armyStrength(army)} żołnierzy · <span className="army-power" title="Moc armii: siła oddziałów, morale i dowódca">⚔ {formatPower(engine.armyPower(army))}</span></h4>
                <p>{destination ? `Cel: ${engine.cityById.get(destination)?.name} · ${engine.travelDaysRemaining(army)} dni` : `Postój: ${engine.cityById.get(army.at)?.name}`}</p>
                <ul className="army-roster">{army.companies?.map((company, index) => <li key={index}>{engine.companyById.get(company)?.name ?? company}</li>)}</ul>
                <label>Generał<select aria-label={`Generał · ${army.name}`} value={army.leader ?? ""} disabled={!canAssign.ok}
                  onChange={(event) => onCommand({ type: "assignGeneral", faction: faction.id, army: army.id, leader: event.currentTarget.value ? Number(event.currentTarget.value) : null })}>
                  <option value="">Bez generała</option>
                  {generals.map((person) => <option key={person.id} value={person.id} disabled={!engine.canAssignGeneral(faction.id, army.id, person.id).ok && person.id !== army.leader}>
                    {person.name} · poz. {leaderRank(person).level}
                  </option>)}
                </select></label>
                {general && <p className="army-commander">
                  <HeroPortrait leader={general} year={engine.state.date.year} /> {general.name} · wiek {leaderAge(general, engine.state.date.year)}
                </p>}
                {army.leader != null && <small>+{Math.round(100 * engine.armyMarchBonus(army))}% do tempa marszu</small>}
                <button type="button" className="city-button" onClick={() => onFocus(army.id)}>Pokaż na mapie</button>
              </article>;
            })}
          </div> : <p>Zwerbuj pierwszy oddział w koszarach.</p>}
          {view === "field" && onTestBattle && <button type="button" className="city-button" onClick={onTestBattle}>Bitwa próbna pod Goldshire</button>}
        </section>}
      </div>
    </aside>
  );
}
