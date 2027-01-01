import { HABITABILITY, habitabilityOf, settleable } from "../../core/data/settle";
import { useRef, useState } from "react";
import { WildsSection } from "./WildsPanel";
import type { BuildingDef, GameData, Id } from "../../core/data/types";
import { researchBag, type TechnologyDef } from "../../core/data/research";
import type { BuildingZone, Command, Engine } from "../../core/sim/engine";
import { citySpecializations } from "../../core/sim/cityPolicy";
import { Cost, Occupations, PortalStatus } from "./hud";
import { Icon } from "./Icon";
import { EnclaveSection } from "./EnclaveSection";
import { BuildingArtwork, hasLevelArtwork } from "./BuildingArtwork";
import { CityGovernment, GovernorPerk } from "./CityGovernment";
import { RaceTownScene } from "./raceArt";
import { DeepsPanel } from "./DeepsPanel";
import { DEEP_WORKPLACE } from "../../core/sim/races";
import { HeroPortrait } from "./Portraits";

const tabs = [
  { id: "construction", name: "Zabudowa", icon: "castle" },
  { id: "deeps", name: "Głębie", icon: "ore" },
  { id: "population", name: "Ludność", icon: "people" },
  { id: "government", name: "Zarządzanie", icon: "crown" },
  { id: "places", name: "Miejsca i teren", icon: "compass" },
] as const;
export type CityTab = (typeof tabs)[number]["id"];

const districtIcons: Record<Id, string> = {
  district_housing: "people", district_farm: "wheat", district_mining: "ore",
  district_administration: "crown", district_military: "shield", district_magic: "crystal",
  dw_district_great_forge: "anvil", or_district_arena: "sword", ta_district_grove: "wheat",
};

const signed = (amount: number) => (amount > 0 ? "+" : "") + amount.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

function CityMeter({ label, icon, value, max, queued = 0 }: {
  label: string; icon: string; value: number; max: number; queued?: number;
}) {
  return <div className="city-meter">
    <span><Icon name={icon} /> {label}<b>{value}{queued > 0 && <em> +{queued}</em>} / {max}</b></span>
    <progress aria-label={label} max={Math.max(1, max)} value={value + queued} />
  </div>;
}

function buildingArt(building: BuildingDef) {
  if (building.housing) return "houses";
  const resource = building.resource ?? Object.keys(building.district?.output ?? {})[0];
  if (resource === "food") return "fields";
  if (resource === "wood") return "timber";
  if (resource === "ore" || resource === "stone" || resource === "runestone" || resource === "firesalt") return "quarry";
  if (building.trains || resource === "mana" || resource === "research" || resource === "unity") return "houses";
  return "workshop";
}

function CityArt({ scene }: { scene: string }) {
  return <div className={`city-art city-art-${scene}`} aria-hidden="true"><div /></div>;
}

export function CityPanel({ data, engine, city, onCommand, onClose, onRegion, onOpenArmies, onOpenTechnology, onOpenRaid, onView3D, initialTab = "construction" }: {
  data: GameData;
  engine: Engine;
  city: Id;
  onCommand: (command: Command) => void;
  onClose: () => void;
  onRegion: () => void;
  onOpenArmies: () => void;
  onOpenTechnology: (technology: TechnologyDef) => void;
  onOpenRaid?: (raid: Id) => void;
  /** Opens the town in 3D (its battlefield, with the armies standing there). */
  onView3D?: () => void;
  initialTab?: CityTab;
}) {
  const [tab, setTab] = useState<CityTab>(initialTab);
  const [selection, setSelection] = useState<{ district: Id | null; building?: Id }>({ district: null });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const inspect = (next: typeof selection) => {
    setSelection(next);
    setSidebarOpen(true);
    if (content.current) content.current.scrollTop = 0;
    if (sidebar.current) sidebar.current.scrollTop = 0;
  };
  const openTab = (next: typeof tab, showSidebar = false) => {
    setTab(next);
    setSidebarOpen(showSidebar);
    if (content.current) content.current.scrollTop = 0;
  };
  const artworkDialog = useRef<HTMLDialogElement>(null);
  const demolitionDialog = useRef<HTMLDialogElement>(null);
  const place = engine.cityById.get(city)!;
  const { player, factions, cities } = engine.state;
  const state = cities[city];
  const faction = factions[player];
  const region = data.world.regions.find((region) => region.id === place.region);
  const kind = data.content.settlementKinds.find((kind) => kind.id === place.kind);
  const nextLevel = data.content.rules.outpostLevels.find((level) => level.level === state.level + 1);
  const slots = engine.districtSlots(city);
  const projects = faction.projects.filter((project) => project.city === city && project.kind !== "scout" && project.kind !== "builder");
  const points = engine.pointsOfInterest(player, city);
  const researchSites = data.content.research?.sites.filter((site) => site.city === city) ?? [];
  const available = engine.availableBuildings(player, city);
  const buildings = available.filter((building) => !building.district);
  const zones = engine.buildingZones(city);
  const zone = zones.find((item) => item.id === selection.district);
  const catalogue = zone ? buildings.filter((building) => !state.buildings.includes(building.id)
    && !projects.some((project) => project.building === building.id)
    && (!building.requiresDistrict || building.requiresDistrict === zone.id)
    && (!zone.accepts || zone.accepts.includes(building.id))) : [];
  const inspected = data.content.buildings.find((building) => building.id === selection.building);
  const workforce = engine.workforce(place.region, player);
  const workplaces = workforce.places.filter((job) => job.city === city);
  const balance = engine.monthlyBalance(player);
  const recipes = balance.recipes.filter((recipe) => recipe.city === city);
  const starving = (faction.resources.food ?? 0) + (balance.total.food ?? 0) < 0;
  const growth = engine.nextPopulation(city, starving) - state.pop;
  const housing = engine.housing(city);
  const employed = workplaces.reduce((sum, role) => sum + role.filled, 0);
  const jobs = workplaces.reduce((sum, role) => sum + role.capacity, 0);
  const governor = engine.governor(city);
  const specialization = citySpecializations[state.specialization ?? "balanced"];
  const obstacle = engine.landObstacle(city);
  const races = engine.races;
  const barracks = races.building(player, "barracks");
  const isOpen = (id: CityTab) => id === "government" ? !engine.isCrossroads(city) : id === "deeps" ? races.diggable(player, city) : true;
  const clearing = projects.find((project) => project.kind === "clearLand");
  const clearCheck = obstacle && engine.canClearLand(player, city);
  const upgrade = nextLevel && engine.canUpgrade(player, city, undefined, true);
  const banner = place.kind === "capital" ? "capital" : place.kind === "farm" ? "fields" :
    place.kind === "lumber" ? "timber" : place.kind === "mine" || place.kind === "quarry" ? "quarry" : "houses";

  function renderBuilding(building: BuildingDef) {
    const built = state.buildings.includes(building.id);
    const project = projects.find((project) => project.building === building.id);
    const role = workplaces.find((job) => job.building === building.id);
    const recipe = recipes.find((job) => job.building === building.id);
    const profile = engine.buildingProfile(city, building.id);
    const next = engine.buildingUpgrade(city, building);
    const check = project ? null : next ? engine.canUpgradeBuilding(player, city, building.id, undefined, true)
      : !built ? engine.canBuild(player, city, building.id, undefined, selection.district, true) : null;
    const expand = building.district && built && !project ? engine.canExpandDistrict(player, city, building.id, undefined, true) : null;
    const demolition = built && engine.canDemolish(player, city, building.id);
    const suspended = state.suspendedBuildings?.includes(building.id) ?? false;
    const technologies = engine.research.buildingTechnologies(building.id, player);
    const target = `output:${building.id}` as const;
    const outputFactor = 1 + engine.bonus(player, target);
    const sectors = building.district ? Math.max(1, engine.districtSectors(city, building.id)) : 1;
    const deposit = building.resource && engine.deposits(city).find((item) => item.resource === building.resource);
    const output = engine.districtOutput(city, building) ?? (deposit ? { [deposit.resource]: deposit.amount } : null);
    const staffing = role ? role.filled / role.capacity : 1;
    const produced = output && Object.fromEntries(Object.entries(output).map(([id, amount]) =>
      [id, (amount ?? 0) * staffing * profile.output * sectors * outputFactor]));
    const recipePreview = building.recipe && Object.fromEntries(Object.entries(building.recipe.outputs).map(([id, amount]) =>
      [id, (amount ?? 0) * outputFactor]));
    const studies = researchBag(data.content.research?.buildings[building.id] ?? {});
    for (const site of researchSites) {
      if (!site.building || races.building(player, site.building) !== building.id || !site.income) continue;
      for (const [id, value] of Object.entries(researchBag(site.income))) studies[id] = (studies[id] ?? 0) + (value ?? 0);
    }
    return (
      <article className="city-card" key={building.id}>
        <div className="city-card-art">
          <BuildingArtwork id={building.id} level={profile.level} fallback={buildingArt(building)} />
          <span className="city-card-status">{project?.waitingForBuilder ? "W kolejce" : project?.districtExpansion ? "Dobudowa sektora"
            : project ? `W budowie · poz. ${project.level ?? 1}` : suspended ? "Produkcja wstrzymana" : `Poziom ${profile.level}`}</span>
        </div>
        <div className="city-card-body">
          <h4>{building.name}</h4>
          {building.description && <span>{building.description}</span>}
          {building.id === barracks && built && <button type="button" className="city-button" onClick={onOpenArmies}>Werbunek oddziałów</button>}
          {hasLevelArtwork(building.id) && <button type="button" className="city-artwork-link" onClick={() => artworkDialog.current?.showModal()}>Ilustracje poziomów</button>}
          {project && <progress aria-label="Postęp budowy" max={project.daysTotal} value={project.daysTotal - project.daysLeft} />}
          {building.district && <span>Sektory {built ? sectors : 0} / {building.district.maxSectors ?? 1}</span>}
          {building.housing != null && <span>+{Math.round(building.housing * profile.housing * sectors)} miejsc dla mieszkańców</span>}
          {produced && Object.keys(produced).length > 0 && !suspended && <span>{role ? "Bazowa produkcja / mies." : "Przy pełnej obsadzie"} {role?.filled === 0 ? "—" : <Cost bag={produced} data={data} precision={2} />}</span>}
          {building.recipe && !suspended && <span>{Object.keys(building.recipe.inputs).length > 0 && <>
            <Cost bag={recipe && !recipe.blocked ? recipe.inputs : building.recipe.inputs} data={data} precision={2} /> → </>
          }<Cost bag={recipe && !recipe.blocked ? recipe.outputs : recipePreview ?? {}} data={data} precision={2} /> / mies.</span>}
          {building.trains && <span>{building.trains === "scout" ? "Werbunek zwiadowców" : "Werbunek budowniczych"} · {engine.trainingDays(city, building.trains)} dni</span>}
          {Object.keys(studies).length > 0 && <span>Bazowe badania / mies. <Cost bag={studies} data={data} /></span>}
          {building.jobs > 0 && !suspended && <span>{role ? `Obsada ${role.filled} / ${role.capacity}` : `Miejsca pracy: ${building.jobs}`}</span>}
          {!suspended && Object.keys(building.upkeep).length > 0 && <span>Utrzymanie <Cost bag={Object.fromEntries(
            Object.entries(building.upkeep).map(([id, value]) => [id, (value ?? 0) * profile.upkeep * sectors]),
          )} data={data} precision={2} /> / mies.</span>}
          {recipe?.blocked && <span className="city-blocker">{recipe.blocked === "inputs" ? "Przestój: brakuje surowców." : "Przestój: brak obsady."}</span>}
          {check && (
            <div className="city-card-action">
              <span><Cost bag={next?.cost ?? building.cost} data={data} have={faction.resources} /> · {next?.days ?? engine.buildDays(city, building.days)} dni</span>
              <button type="button" className="city-button" disabled={!check.ok}
                aria-label={next ? `Rozbuduj: ${building.name} do poziomu ${next.level}` : `Zbuduj: ${building.name}`}
                onClick={() => next
                  ? onCommand({ type: "upgradeBuilding", faction: player, city, building: building.id, enqueue: true })
                  : onCommand({ type: "build", faction: player, city, building: building.id, district: selection.district, enqueue: true })}>
                {next ? `Rozbuduj do poz. ${next.level}` : "Zbuduj"}
              </button>
              {!check.ok && <span className="city-blocker">{check.reason}</span>}
            </div>
          )}
          {engine.canSuspendBuilding(player, city, building.id) && <button className="city-artwork-link" type="button"
            onClick={() => onCommand({ type: "suspendBuilding", faction: player, city, building: building.id, suspended: !suspended })}>
            {suspended ? "Wznów produkcję" : "Wstrzymaj produkcję i utrzymanie"}
          </button>}
          {expand && (
            <div className="city-card-action">
              <span><Cost bag={building.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, building.days)} dni</span>
              <button type="button" className="city-button" disabled={!expand.ok}
                onClick={() => onCommand({ type: "expandDistrict", faction: player, city, building: building.id, enqueue: true })}>Dobuduj sektor</button>
              {!expand.ok && <span className="city-blocker">{expand.reason}</span>}
            </div>
          )}
          {demolition && <button type="button" className="city-artwork-link city-danger" disabled={!demolition.ok} title={demolition.reason}
            onClick={() => demolitionDialog.current?.showModal()}>Rozbierz {building.district ? "dzielnicę" : "budynek"}</button>}
          {technologies.length > 0 && <div className="city-building-research">
            <h4>Powiązane technologie</h4>
            {technologies.map((tech) => {
              const known = faction.research?.completed.includes(tech.id);
              const unlocks = tech.effects.some((effect) => effect.kind === "building" && effect.id === building.id);
              const bonus = tech.effects.reduce((sum, effect) => sum + (effect.kind === "bonus" && effect.target === target ? effect.amount : 0), 0);
              const detail = [unlocks && "Odblokowanie budowy", bonus > 0 && `+${Math.round(bonus * 100)}% wydajności`].filter(Boolean).join(" · ");
              return <button className="city-building-tech" type="button" key={tech.id} onClick={() => onOpenTechnology(tech)}>
                <Icon name={known ? "flag" : "book"} />
                <span>{tech.name}<small>{detail}{known ? " · Odkryta" : ""}</small></span>
                <span aria-hidden="true">›</span>
              </button>;
            })}
          </div>}
        </div>
      </article>
    );
  }

  function parcels(quarter: BuildingZone) {
    const occupied = [
      ...quarter.buildings.map((id) => ({ id, pending: false })),
      ...quarter.pending.flatMap((p) => p.building ? [{ id: p.building, pending: true }] : []),
    ];
    return <div className="city-parcels">
      {occupied.map(({ id, pending }) => {
        const building = data.content.buildings.find((item) => item.id === id);
        if (!building) return null;
        const profile = engine.buildingProfile(city, id);
        const suspended = state.suspendedBuildings?.includes(id) ?? false;
        return <button type="button" className={`city-parcel city-parcel-built${pending || suspended ? " is-pending" : ""}`} key={id}
          aria-label={building.name + (pending ? " · w budowie" : suspended ? " · produkcja wstrzymana" : "")} title={building.name}
          aria-pressed={selection.building === id} onClick={() => inspect({ district: quarter.id, building: id })}>
          <BuildingArtwork id={id} level={profile.level} fallback={buildingArt(building)} />
          <span>{pending ? "…" : suspended ? "Ⅱ" : profile.level}</span>
        </button>;
      })}
      {Array.from({ length: Math.max(0, quarter.capacity - occupied.length) }, (_, index) =>
        <button type="button" className="city-parcel city-parcel-empty" key={index}
          aria-label={`Wybierz budynek · ${quarter.name}, parcela ${occupied.length + index + 1}`}
          aria-pressed={!selection.building && selection.district === quarter.id}
          onClick={() => inspect({ district: quarter.id })}>+</button>)}
    </div>;
  }

  return (
    <aside className="city-panel" aria-label={`Zarządzanie osadą ${place.name}`}>
      <header className="city-banner">
        {["dwarf", "orc", "tauren", "troll", "gnome"].includes(races.id(player)) ? <RaceTownScene race={races.id(player)} capital={place.kind === "capital"} /> : <CityArt scene={banner} />}
        <div className="city-banner-shade" />
        <button type="button" className="city-icon-button city-close" onClick={onClose} aria-label="Zamknij zarządzanie miastem"><Icon name="close" /></button>
        <div className="city-banner-content">
          <button type="button" className="city-back" onClick={onRegion}>← {region?.name ?? "Podregion"}</button>
          {onView3D && <button type="button" className="city-back city-view3d" onClick={onView3D}>Widok 3D osady ›</button>}
          <h2>{place.name}</h2>
          <p>{engine.harbor(city) ? `Port morski (+${engine.portIncome(city)?.gold ?? 0} złota / mies.) · ` : ""}{kind?.name} · {settleable(place) ? `do zasiedlenia, warunki ${HABITABILITY[habitabilityOf(races.terrainFactor(player, city))].percent}%` : "tylko załoga"} · {races.outpostName(player, state.level)} {state.level}{!engine.isCrossroads(city) && ` · ${specialization.name}`}</p>
        </div>
        {!engine.isCrossroads(city) && <button className="city-governor-banner" type="button" onClick={() => openTab("government")}
          aria-label="Wybierz gubernatora">
          {governor ? <HeroPortrait leader={governor} year={engine.state.date.year} />
            : <span className="city-governor-empty"><Icon name="crown" size={27} /></span>}
          <span><small>Gubernator</small><b>{governor?.name ?? "Mianuj gubernatora"}</b>
            {governor && <GovernorPerk leader={governor} />}
          </span>
        </button>}
      </header>
      <div className="city-summary">
        <CityMeter icon="people" label={settleable(place) ? "Ludność i mieszkania" : "Załoga"} value={state.pop} max={housing} />
        <CityMeter icon="castle" label="Sektory dzielnic" value={slots.built} max={slots.limit} queued={slots.queued} />
        <CityMeter icon="gear" label="Obsada stanowisk" value={employed} max={jobs} />
      </div>
      <nav className="city-tabs" aria-label="Zarządzanie miastem">
        {tabs.filter((item) => isOpen(item.id)).map((item) => (
          <button type="button" key={item.id} aria-pressed={tab === item.id} onClick={() => openTab(item.id)}>
            <Icon name={item.icon} size={16} /> {item.name}
          </button>
        ))}
        <button className="city-mobile-sidebar" type="button" aria-pressed={tab === "construction" && sidebarOpen}
          onClick={() => openTab("construction", true)}><Icon name="scroll" /> Księga</button>
      </nav>
      <div className={`city-content${tab === "construction" ? " city-construction" : ""}`} data-sidebar={sidebarOpen} ref={content}>
        <div className="city-main">
          {tab === "construction" && (
            <section>
              <div className="city-section-heading"><h3>Dzielnice i parcele</h3>
                {slots.limit > 0 && slots.built + slots.queued >= slots.limit && obstacle && !state.clearedLand
                  ? <button className="city-artwork-link" type="button" onClick={() => openTab("places")}>Pozyskaj teren</button>
                  : state.automated && <span><Icon name="gear" /> Automatyzacja włączona</span>}
              </div>
              {zones[0] && <article className="city-quarter city-quarter-center">
                <header><span><Icon name="castle" /> Centrum osady</span><small>Uniwersalne · {zones[0].buildings.length + zones[0].pending.length}/{zones[0].capacity} parcel</small></header>
                {parcels(zones[0])}
              </article>}
              {!engine.isCrossroads(city) && <div className="city-quarter-grid">
                {races.buildings(player).filter((building) => building.district).map((building) => {
                  const district = zones.find((item) => item.id === building.id);
                  const sectors = engine.districtSectors(city, building.id);
                  const level = engine.buildingProfile(city, building.id).level;
                  const max = building.district?.maxSectors ?? 1;
                  const project = projects.find((item) => item.building === building.id);
                  const terrainAllows = available.includes(building);
                  const researchLocked = engine.research.buildingGate(faction, building.id).length > 0;
                  const districtStatus = !terrainAllows ? "Wymaga innego terenu" : researchLocked ? "Wymaga badań" : "Do zabudowy";
                  return <article className="city-quarter" key={building.id} data-district={building.id}
                    data-selected={selection.district === building.id} data-unavailable={(!terrainAllows || researchLocked) && !district}>
                    <button type="button" className="city-quarter-title" aria-pressed={selection.building === building.id}
                      onClick={() => inspect({ district: building.id, building: building.id })}>
                      <div className="city-quarter-art"><BuildingArtwork id={building.id} level={level} fallback={buildingArt(building)} /></div>
                      <span className="city-quarter-caption">
                        <Icon name={districtIcons[races.role(building.id)] ?? "castle"} size={21} />
                        <span>
                        <b>{building.name}</b>
                        <small>{sectors ? `${sectors} / ${max} sektorów · poz. ${level}`
                          : project ? "W trakcie budowy" : districtStatus}</small>
                        </span>
                      </span>
                    </button>
                    <div className="city-sector-track" aria-hidden="true">
                      {Array.from({ length: max }, (_, index) => <span key={index} data-built={index < sectors}
                        data-planned={index === sectors && !!project && (!sectors || !!project.districtExpansion)} />)}
                    </div>
                    <div className="city-quarter-footer">
                      {district ? parcels(district) : <button type="button" className="city-quarter-open"
                        onClick={() => inspect({ district: building.id, building: building.id })}>{project ? "Szczegóły budowy" : "Otwórz plan dzielnicy"}</button>}
                    </div>
                  </article>;
                })}
              </div>}
            </section>
          )}
          {tab === "population" && <section>
            <h3>Ludność osady</h3>
            <p className={growth < 0 ? "city-blocker" : "city-perk"}>{signed(growth)} mieszkańców w następnym miesiącu{starving ? " · Brakuje żywności we frakcji" : ""}</p>
            <dl className="workforce-table">{workplaces.map((job) => <div key={job.building}>
              <dt>{job.building === DEEP_WORKPLACE ? "Głębie" : data.content.buildings.find((item) => item.id === job.building)?.name}</dt><dd>{job.filled} / {job.capacity}</dd>
            </div>)}</dl>
            <Occupations data={data} workforce={workforce} onPriority={(occupation) => onCommand({ type: "workPriority", faction: player, region: place.region, occupation })} />
          </section>}
          {tab === "deeps" && <DeepsPanel data={data} city={city} engine={engine} onCommand={onCommand} />}
          {tab === "government" && <CityGovernment data={data} city={city} engine={engine} onCommand={onCommand} />}
          {tab === "places" && (
            <section>
              {engine.enclaves.at(city) && <EnclaveSection data={data} engine={engine} enclave={engine.enclaves.at(city)!} onCommand={onCommand} />}
              {obstacle && <div className="city-obstacle">
                <h3>Teren pod zabudowę</h3>
                <h4>{state.clearedLand ? "Teren przygotowany" : obstacle.name}</h4>
                <p>{state.clearedLand ? "Osada zyskała dodatkowy sektor dzielnicy." : "Przygotowanie terenu zwiększy limit sektorów o 1."}</p>
                {clearing ? <progress aria-label="Przygotowanie terenu" max={clearing.daysTotal} value={clearing.daysTotal - clearing.daysLeft} />
                  : !state.clearedLand && clearCheck && <>
                    <p><Cost bag={obstacle.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, obstacle.days)} dni</p>
                    <button className="city-button" type="button" disabled={!clearCheck.ok}
                      onClick={() => onCommand({ type: "clearLand", faction: player, city })}>Przygotuj teren</button>
                    {!clearCheck.ok && <p className="city-blocker">{clearCheck.reason}</p>}
                  </>}
              </div>}
              <h3>Punkty zainteresowania</h3>
              {points.length ? (
                <ul className="city-places">
                  {points.map((point) => (
                    <li key={point.id}><b>{point.name}</b><p>{point.description}</p>
                      {point.building && point.building === engine.portals.building?.id && <><PortalStatus engine={engine} city={city} />{state.owner === player && <div className="city-portal">{renderBuilding(engine.portals.building)}</div>}</>}
                      {point.reward && <Cost bag={point.reward} data={data} />}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">Brak odkrytych punktów w tym miejscu.</p>}
              {researchSites.length > 0 && <ul className="city-places">
                {researchSites.map((site, index) => <li key={index}>
                  {site.income && <p>Źródło badań{site.building ? ` · ${data.content.buildings.find((b) => b.id === races.building(player, site.building!))?.name ?? site.building}` : ""} · <Cost bag={researchBag(site.income)} data={data} /> / mies.</p>}
                  {site.unlock && <p>Badanie terenowe · {engine.research.technology(player, site.unlock)?.name}</p>}
                </li>)}
              </ul>}
              <WildsSection data={data} engine={engine} city={city} onCommand={onCommand} onOpenRaid={onOpenRaid} />
            </section>
          )}
        </div>
        <div className="city-sidebar" ref={sidebar}>
        {tab === "construction" && <section className="city-inspector" aria-label="Księga budowy">
          <h3>Księga budowy</h3>
          {inspected ? <>
            {!inspected.district && <button className="city-inspector-back" type="button" onClick={() => setSelection({ district: selection.district })}>← {zone?.name ?? "Parcele"}</button>}
            {renderBuilding(inspected)}
          </> : zone && <>
            <h4>{zone.name}</h4>
            <p>{zone.buildings.length + zone.pending.length} / {zone.capacity} zajętych parcel</p>
            {zone.buildings.length + zone.pending.length >= zone.capacity ? <p>Brak wolnych parcel.</p> : catalogue.length ? (
              <ul className="city-building-catalogue">
                {catalogue.map((b) => (
                  <li key={b.id}><button type="button" onClick={() => setSelection({ district: zone.id, building: b.id })}>
                    <span className="city-catalogue-art"><BuildingArtwork id={b.id} level={1} fallback={buildingArt(b)} /></span>
                    <span><b>{b.name}</b><small>{engine.research.buildingGate(faction, b.id).length > 0
                      ? <span className="city-blocker"><Icon name="book" size={12} /> Wymaga badań</span>
                      : <Cost bag={b.cost} data={data} have={faction.resources} />}</small></span><span aria-hidden="true">›</span>
                  </button></li>
                ))}
              </ul>
            ) : <p>Brak pasujących budynków do postawienia w tej dzielnicy.</p>}
          </>}
          {!inspected && !zone && <p>Wybierz budynek, dzielnicę lub wolną parcelę.</p>}
        </section>}
        <section className="city-economy">
          <h3>Bilans miesięczny</h3>
          <div className="city-balance">
            {data.content.resources.filter(({ id }) => Math.abs(balance.cities[city]?.[id] ?? 0) >= .05).map((resource) => {
              const amount = balance.cities[city][resource.id];
              return <span key={resource.id} className={amount < 0 ? "city-blocker" : ""} title={resource.name}>
                <Icon name={resource.icon} color={resource.color} /> {signed(amount)}
              </span>;
            })}
          </div>
        </section>
        <section className="city-queue">
          <div className="city-section-heading"><h3>Zlecenia</h3><span>{projects.length}</span></div>
          {projects.length ? projects.map((project) => {
            const building = data.content.buildings.find((item) => item.id === project.building);
            const builder = engine.state.units.find((unit) => unit.id === project.builder);
            const name = building?.name ?? (project.kind === "clearLand" ? "Przygotowanie terenu" : project.kind === "delve"
              ? races.of(player)?.deeps?.tiers.find((tier) => tier.level === project.level)?.name : project.kind === "company"
              ? data.content.companies?.find((item) => item.id === project.company)?.name : nextLevel && races.outpostName(player, nextLevel.level)) ?? "Rozbudowa osady";
            return <div className="city-project" key={project.id}>
              <div className="city-project-title"><b>{name}</b>
                {project.waitingForBuilder && project !== projects.find((item) => item.waitingForBuilder) && <button type="button"
                  aria-label={`Przenieś zlecenie na początek kolejki: ${name}`}
                  onClick={() => onCommand({ type: "prioritizeConstruction", faction: player, city, project: project.id })}>↑</button>}
                <button type="button" aria-label={`Anuluj zlecenie: ${name}`} title="Anuluj bez zwrotu kosztów"
                  onClick={() => onCommand({ type: "cancel", faction: player, project: project.id })}><Icon name="close" size={12} /></button>
              </div>
              <progress aria-label={`Postęp: ${name}`} max={project.daysTotal} value={project.daysTotal - project.daysLeft} />
              <small>{project.waitingForBuilder ? "Czeka na budowniczych" : builder && (builder.leg || builder.at !== city)
                ? "Budowniczowie w drodze" : engine.isProjectQueued(player, project) ? "W kolejce"
                : project.kind === "company" && engine.state.cities[city].suspendedBuildings?.includes(barracks) ? "Wstrzymano · budynek szkolenia zawieszony"
                : `Pozostało ${project.daysLeft} dni`}</small>
            </div>;
          }) : <p className="muted">Brak zleceń.</p>}
          {nextLevel && upgrade && !projects.some((project) => project.kind === "upgrade") && (
            <div className="city-upgrade">
              <h4>Rozbudowa posterunku</h4>
              <p>{races.outpostName(player, nextLevel.level)} · poz. {nextLevel.level}</p>
              <Cost bag={nextLevel.upgradeCost} data={data} have={faction.resources} />
              <button type="button" className="city-button" disabled={!upgrade.ok}
                onClick={() => onCommand({ type: "upgrade", faction: player, city, enqueue: true })}>Rozbuduj</button>
              {!upgrade.ok && <span className="city-blocker">{upgrade.reason}</span>}
            </div>
          )}
        </section>
        </div>
      </div>
      {tab === "construction" && inspected && <dialog className="city-confirm-dialog" ref={demolitionDialog}
        onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
        <h3>Rozbiórka</h3>
        <p>{inspected.name} zostanie usunięty z osady. Rozbiórka nie zwraca kosztów budowy.</p>
        <form method="dialog">
          <button type="submit" className="city-button">Anuluj</button>
          <button type="submit" className="city-button city-danger" onClick={() => {
            onCommand({ type: "demolish", faction: player, city, building: inspected.id });
            setSelection({ district: inspected.district ? null : selection.district });
          }}>Rozbierz</button>
        </form>
      </dialog>}
      {tab === "construction" && inspected && <dialog className="city-artwork-dialog wframe" ref={artworkDialog} aria-labelledby="city-artwork-title"
        onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
        <header className="titlebar">
          <h3 id="city-artwork-title">{inspected.name}</h3>
          <button type="button" className="x" aria-label="Zamknij galerię" onClick={() => artworkDialog.current?.close()}><Icon name="close" size={14} /></button>
        </header>
        <div className="city-artwork-grid">
          {(data.content.rules.buildingLevels ?? []).map(({ level: rank }) => (
            <figure key={rank}>
              <div><BuildingArtwork id={inspected.id} level={rank} fallback={buildingArt(inspected)} /></div>
              <figcaption>Poziom {rank}{state.buildings.includes(inspected.id) && rank === engine.buildingProfile(city, inspected.id).level ? " · obecny" : ""}</figcaption>
            </figure>
          ))}
        </div>
      </dialog>}
    </aside>
  );
}
