import { HABITABILITY, habitabilityOf, settleable } from "../../core/data/settle";
import { useRef, useState } from "react";
import { WildsSection } from "./WildsPanel";
import type { BuildingDef, GameData, Id } from "../../core/data/types";
import { researchBag, type TechnologyDef } from "../../core/data/research";
import type { BuildingZone, Command, Engine } from "../../core/sim/engine";
import { citySpecializations, type CitySpecialization } from "../../core/sim/cityPolicy";
import { secondSpecializationLevel } from "../../core/sim/districtCaps";
import { Cost, Occupations, PortalStatus } from "./hud";
import "./planet.css";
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
  district_trade: "coins", district_administration: "crown", district_military: "shield", district_magic: "crystal",
  dw_district_great_forge: "anvil", or_district_arena: "sword", ta_district_grove: "wheat",
};

const signed = (amount: number) => (amount > 0 ? "+" : "") + amount.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

/** One figure of the strip under the picture, as on a Stellaris planet. */
function Stat({ icon, label, value, bad }: { icon: string; label: string; value: string | number; bad?: boolean }) {
  return <span className={`planet-stat${bad ? " is-bad" : ""}`} title={label}>
    <Icon name={icon} size={15} /><b>{value}</b><span className="sr-only">{label}</span>
  </span>;
}

/** The segmented bar of a district: one cell for every sector this place has room for. */
function Segments({ label, built, planned, max }: { label: string; built: number; planned: number; max: number }) {
  return <div className="planet-count" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={built}>
    <b>{built}/{max}</b>
    <span className="planet-segments" aria-hidden="true">
      {Array.from({ length: max }, (_, index) => <i key={index} data-built={index < built} data-planned={index >= built && index < built + planned} />)}
    </span>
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

export function CityPanel({ data, engine, city, onCommand, onClose, onRegion, onSelectCity, onOpenArmies, onOpenTechnology, onOpenRaid, onView3D, initialTab = "construction" }: {
  data: GameData;
  engine: Engine;
  city: Id;
  onCommand: (command: Command) => void;
  onClose: () => void;
  onRegion: () => void;
  /** The arrows of the header: on to the next own settlement. */
  onSelectCity: (city: Id) => void;
  onOpenArmies: () => void;
  onOpenTechnology: (technology: TechnologyDef) => void;
  onOpenRaid?: (raid: Id) => void;
  /** Opens the town in 3D (its battlefield, with the armies standing there). */
  onView3D?: () => void;
  initialTab?: CityTab;
}) {
  const [tab, setTab] = useState<CityTab>(initialTab);
  /** What the construction window on the right shows; closed when null. */
  const [selection, setSelection] = useState<{ district: Id | null; building?: Id; choose?: boolean; turn?: Id } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const inspect = (next: { district: Id | null; building?: Id; choose?: boolean; turn?: Id }) => {
    setSelection(next);
    if (sidebar.current) sidebar.current.scrollTop = 0;
  };
  const openTab = (next: typeof tab) => {
    setTab(next);
    setSelection(null);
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
  const zone = selection && !selection.choose && !selection.turn ? zones.find((item) => item.id === selection.district) : undefined;
  const catalogue = zone ? buildings.filter((building) => !state.buildings.includes(building.id)
    && !projects.some((project) => project.building === building.id)
    && (!building.requiresDistrict || building.requiresDistrict === zone.id)
    && (!zone.accepts || zone.accepts.includes(building.id))) : [];
  const inspected = data.content.buildings.find((building) => building.id === selection?.building);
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
      : !built ? engine.canBuild(player, city, building.id, undefined, selection?.district, true) : null;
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
          {building.district && <span>Sektory {built ? sectors : 0} / {engine.districtMax(city, building.id)}</span>}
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
                  : onCommand({ type: "build", faction: player, city, building: building.id, district: selection?.district, enqueue: true })}>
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

  function parcels(quarter: BuildingZone, squares = 0) {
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
          aria-pressed={selection?.building === id} onClick={() => inspect({ district: quarter.id, building: id })}>
          <BuildingArtwork id={id} level={profile.level} fallback={buildingArt(building)} />
          <span>{pending ? "…" : suspended ? "Ⅱ" : profile.level}</span>
        </button>;
      })}
      {Array.from({ length: Math.max(0, quarter.capacity - occupied.length) }, (_, index) =>
        <button type="button" className="city-parcel city-parcel-empty" key={index}
          aria-label={`Wybierz budynek · ${quarter.name}, parcela ${occupied.length + index + 1}`}
          aria-pressed={!!selection && !selection.building && !selection.choose && selection.district === quarter.id}
          onClick={() => inspect({ district: quarter.id })}>+</button>)}
      {Array.from({ length: Math.max(0, squares - Math.max(quarter.capacity, occupied.length)) }, (_, index) =>
        <span className="city-parcel planet-slot-shut" aria-hidden="true" key={`shut-${index}`}><Icon name="lock" size={14} /></span>)}
    </div>;
  }

  const districtBuildings = races.buildings(player).filter((building) => building.district);
  const byRole = (role: Id) => districtBuildings.find((building) => races.role(building.id) === role);
  const housingDistrict = byRole("district_housing");
  const resourceDistricts = ["district_trade", "district_mining", "district_farm"].flatMap((role) => byRole(role) ?? []);
  // The rest are specializations to choose from; those the ground here never allows are not offered.
  const specializations = districtBuildings.filter((building) => building !== housingDistrict && !resourceDistricts.includes(building)
    && engine.districtMax(city, building.id) > 0);
  const chosen = engine.specializations(city);
  const slotCount = Math.max(2, chosen.taken.length);
  const choices = specializations.filter((building) => !chosen.taken.includes(building.id));

  function district(building: BuildingDef) {
    const role = races.role(building.id);
    const sectors = engine.districtSectors(city, building.id);
    const project = projects.find((item) => item.building === building.id && !item.level);
    const planned = project ? 1 : 0;
    const max = engine.districtMax(city, building.id);
    const locked = engine.research.buildingGate(faction, building.id)[0];
    const check = sectors ? engine.canExpandDistrict(player, city, building.id, undefined, true)
      : engine.canBuild(player, city, building.id, undefined, undefined, true);
    const output = engine.districtOutput(city, building);
    return {
      role, sectors, planned, max, project, locked, check,
      zone: zones.find((item) => item.id === building.id),
      level: engine.buildingProfile(city, building.id).level,
      order: () => onCommand(sectors
        ? { type: "expandDistrict", faction: player, city, building: building.id, enqueue: true }
        : { type: "build", faction: player, city, building: building.id, enqueue: true }),
      tip: <span className="planet-tip" role="tooltip">
        <strong>{building.name}</strong>
        {building.description && <span>{building.description}</span>}
        <span>Koszt <Cost bag={building.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, building.days)} dni</span>
        <span>Utrzymanie <Cost bag={building.upkeep} data={data} precision={2} /> / mies.</span>
        {building.housing != null && <span>+{building.housing} miejsc dla mieszkańców</span>}
        {output && Object.keys(output).length > 0 && <span>Produkcja <Cost bag={output} data={data} precision={2} /> / mies.</span>}
        {building.jobs > 0 && <span>Miejsca pracy: +{building.jobs}</span>}
        {!check.ok && <span className="city-blocker">{check.reason}</span>}
      </span>,
    };
  }

  function buildButton(building: BuildingDef, info: ReturnType<typeof district>) {
    return <span className="planet-build">
      <button type="button" disabled={!info.check.ok} onClick={info.order}
        aria-label={`${info.sectors ? "Dobuduj sektor" : "Zbuduj"}: ${building.name}`}>
        <Icon name="hammer" size={13} /> Buduj
      </button>
      {info.tip}
    </span>;
  }

  function districtPicture(building: BuildingDef, info: ReturnType<typeof district>) {
    return <button type="button" className="planet-picture" aria-label={`Szczegóły: ${building.name}`}
      aria-pressed={selection?.building === building.id} onClick={() => inspect({ district: building.id, building: building.id })}>
      <BuildingArtwork id={building.id} level={info.level} fallback={buildingArt(building)} />
      <span className="planet-picture-icon"><Icon name={districtIcons[info.role] ?? "castle"} size={14} /></span>
      {info.project && <progress aria-label="Postęp budowy" max={info.project.daysTotal} value={info.project.daysTotal - info.project.daysLeft} />}
    </button>;
  }

  /** The parcels of a district not yet raised, shut like Stellaris's unbuilt slots. */
  const shutSlots = (count: number) => <div className="city-parcels" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <span className="city-parcel planet-slot-shut" key={index}><Icon name="lock" size={14} /></span>)}
  </div>;

  function cityCard() {
    if (!housingDistrict) return null;
    const info = district(housingDistrict);
    return <article className="planet-district planet-city" data-district="district_housing">
      <header>
        <span><b>{housingDistrict.name}</b><small>{specialization.name}</small></span>
        {buildButton(housingDistrict, info)}
      </header>
      <div className="planet-city-body">
        {districtPicture(housingDistrict, info)}
        {zones[0] ? <div className="planet-center-slots" role="group" aria-label="Centrum osady">{parcels(zones[0])}</div> : <div />}
        <div className="planet-specializations">
          {chosen.taken.map((id) => {
            const building = data.content.buildings.find((item) => item.id === id)!;
            const spec = district(building);
            return <div className="planet-specialization" key={building.id} data-district={spec.role}>
              <button type="button" className="planet-specialization-name" title={`${building.name}: szczegóły i dobudowa sektora`} aria-pressed={selection?.building === building.id}
                onClick={() => inspect({ district: building.id, building: building.id })}>
                <Icon name={districtIcons[spec.role] ?? "castle"} size={17} />
                <span><b>{building.name.replace(/^Dzielnica /, "").replace(/^./, (letter) => letter.toUpperCase())}</b>
                  <small>{spec.sectors ? `${spec.sectors}/${spec.max}` : "w budowie"}</small></span>
              </button>
              {/* Three squares a row, as in Stellaris: those the district has not opened yet stay shut. */}
              {spec.zone ? parcels(spec.zone, 3) : shutSlots(3)}
            </div>;
          })}
          {Array.from({ length: slotCount - chosen.taken.length }, (_, index) => {
            const shut = chosen.taken.length + index >= chosen.open;
            return <div className="planet-specialization" key={index}>
              <button type="button" className="planet-specialization-empty" disabled={shut}
                aria-pressed={!shut && !!selection?.choose} onClick={() => inspect({ district: null, choose: true })}>
                <Icon name={shut ? "lock" : "hammer"} size={17} />
                <span><b>{shut ? "Druga specjalizacja" : "Wybierz specjalizację"}</b>
                  {shut && <small>od poziomu: {races.outpostName(player, secondSpecializationLevel)}</small>}</span>
              </button>
              {shutSlots(3)}
            </div>;
          })}
        </div>
      </div>
      <Segments label={housingDistrict.name} built={info.sectors} planned={info.planned} max={info.max} />
    </article>;
  }

  const specializationsOf = (role: Id) => (data.content.districtSpecializations ?? []).filter((item) => item.district === role);

  /** The strip under a raw district: its specialization, or what still stands before one. */
  function specializationLine(building: BuildingDef, role: Id) {
    const options = specializationsOf(role);
    if (!options.length) return null;
    const chosen = engine.districtSpecialization(city, building.id);
    const project = projects.find((item) => item.kind === "specialize" && item.building === building.id);
    const pending = project && options.find((item) => item.id === project.specialization);
    const known = options.some((item) => !engine.specializationGate(player, item.id));
    const needed = [...new Set(options.flatMap((item) => engine.specializationGate(player, item.id)?.name ?? []))];
    return <button type="button" className="planet-turn" data-locked={!known && !chosen} aria-pressed={selection?.turn === role}
      onClick={() => inspect({ district: null, turn: role })}>
      <Icon name={!known && !chosen ? "lock" : chosen ? "anvil" : "hammer"} size={14} />
      <span>{pending ? <><b>{pending.name}</b><small>w budowie</small></>
        : chosen ? <b>{chosen.name}</b>
        : known ? <><b>Wybierz specjalizację</b><small>{engine.districtSectors(city, building.id) ? "można już przebudować" : "najpierw zbuduj dzielnicę"}</small></>
        : <><b>Specjalizacja wymaga:</b><small>{needed.join(" lub ")}</small></>}</span>
    </button>;
  }

  function resourceCard(building: BuildingDef) {
    const info = district(building);
    const output = engine.districtOutput(city, building);
    return <article className="planet-district" key={building.id} data-district={info.role}>
      <header>
        <span><b>{building.name}</b><small>{info.sectors ? `poziom ${info.level}` : info.project ? "w budowie" : "niezbudowana"}</small></span>
        {buildButton(building, info)}
      </header>
      <div className="planet-resource-body">
        {districtPicture(building, info)}
        <div>
          {output && <span className="planet-yield">Sektor daje <Cost bag={output} data={data} precision={1} /></span>}
          {info.zone ? parcels(info.zone) : shutSlots(building.district?.buildingSlots ?? 2)}
        </div>
      </div>
      {specializationLine(building, info.role)}
      <Segments label={building.name} built={info.sectors} planned={info.planned} max={info.max} />
    </article>;
  }

  const monthly = data.content.resources.flatMap((resource) => {
    const amount = balance.cities[city]?.[resource.id] ?? 0;
    return Math.abs(amount) >= .05 ? [{ resource, amount }] : [];
  });
  const ledger = (items: typeof monthly) => items.length ? <div className="planet-ledger">{items.map(({ resource, amount }) =>
    <span key={resource.id} title={resource.name}><Icon name={resource.icon} color={resource.color} size={13} /> {signed(amount)}</span>)}</div>
    : <p className="muted">Nic.</p>;
  const towns = engine.owned(player).filter((id) => !engine.isCrossroads(id));
  const step = (by: number) => onSelectCity(towns[(towns.indexOf(city) + by + towns.length) % towns.length]);
  const freeParcels = zones.reduce((sum, item) => sum + Math.max(0, item.capacity - item.buildings.length - item.pending.length), 0);
  const rule = HABITABILITY[habitabilityOf(races.terrainFactor(player, city))];
  const terrainName = data.content.terrains.find((terrain) => terrain.id === region?.terrain)?.name;

  return (
    <aside className="city-panel planet" data-window={!!selection} aria-label={`Zarządzanie osadą ${place.name}`}>
      <div className="planet-window">
        <header className="city-banner planet-banner">
          {["dwarf", "orc", "tauren", "troll", "gnome"].includes(races.id(player)) ? <RaceTownScene race={races.id(player)} capital={place.kind === "capital"} /> : <CityArt scene={banner} />}
          <div className="city-banner-shade" />
          <div className="planet-nameplate">
            <h2>{place.name}</h2>
            <p>{engine.isCrossroads(city) ? "Skrzyżowanie" : kind?.name} · {races.outpostName(player, state.level)} {state.level}</p>
          </div>
          <div className="planet-controls">
            <button type="button" className="city-icon-button" aria-label="Poprzednia osada" disabled={towns.length < 2} onClick={() => step(-1)}>‹</button>
            <button type="button" className="city-icon-button" aria-label="Następna osada" disabled={towns.length < 2} onClick={() => step(1)}>›</button>
            {onView3D && <button type="button" className="city-icon-button" title="Widok 3D osady" aria-label="Widok 3D osady" onClick={onView3D}><Icon name="eye" size={15} /></button>}
            <button type="button" className="city-icon-button" title={region?.name} aria-label="Wróć do podregionu" onClick={onRegion}><Icon name="map" size={15} /></button>
            <button type="button" className="city-icon-button" onClick={onClose} aria-label="Zamknij zarządzanie miastem"><Icon name="close" size={15} /></button>
          </div>
          {!engine.isCrossroads(city) && <button className="city-governor-banner planet-governor" type="button" onClick={() => openTab("government")}
            aria-label="Wybierz gubernatora">
            {governor ? <HeroPortrait leader={governor} year={engine.state.date.year} />
              : <span className="city-governor-empty"><Icon name="crown" size={27} /></span>}
            <span><small>Gubernator</small><b>{governor?.name ?? "Mianuj gubernatora"}</b>
              {governor && <GovernorPerk leader={governor} />}
            </span>
          </button>}
          <p className="planet-world">
            <b>{terrainName}</b>
            <span>{settleable(place) ? `Warunki ${rule.percent}%` : "Tylko załoga"}{engine.harbor(city) ? ` · Port (+${engine.portIncome(city)?.gold ?? 0} zł)` : ""}</span>
          </p>
        </header>
        <div className="planet-stats">
          <Stat icon="people" label={settleable(place) ? "Ludność / mieszkania" : "Załoga / miejsca"} value={`${state.pop}/${housing}`} bad={state.pop > housing} />
          <Stat icon="hammer" label="Obsada / miejsca pracy" value={`${employed}/${jobs}`} />
          <Stat icon="boot" label="Bez pracy" value={Math.max(0, workforce.workers - workforce.employed)} />
          <Stat icon="heart" label="Przyrost w następnym miesiącu" value={signed(growth)} bad={growth < 0} />
          <Stat icon="castle" label="Wolne miejsca na sektory dzielnic" value={Math.max(0, slots.limit - slots.built - slots.queued)} />
          <Stat icon="crate" label="Wolne parcele pod budynki" value={freeParcels} />
          <Stat icon="scroll" label="Zlecenia w toku" value={projects.length} />
        </div>
        <div className="planet-body" ref={content}>
          {tab === "construction" && <section>
            <div className="planet-heading">
              <h3>Dzielnice i budynki</h3>
              <span className="planet-free" title="Sektory dzielnic: zajęte / limit posterunku"><Icon name="castle" size={13} /> {slots.built + slots.queued}/{slots.limit}</span>
              {!engine.isCrossroads(city) && <>
                <select aria-label="Przeznaczenie osady" value={state.specialization ?? "balanced"}
                  onChange={(event) => onCommand({ type: "cityPolicy", faction: player, city, specialization: event.target.value as CitySpecialization, automated: state.automated ?? false })}>
                  {Object.entries(citySpecializations).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
                </select>
                <button type="button" className="city-icon-button" aria-label="Ustawienia zarządzania" title={state.automated ? "Automatyzacja włączona" : "Zarządzanie i automatyzacja"}
                  aria-pressed={state.automated ?? false} onClick={() => openTab("government")}><Icon name="gear" size={15} /></button>
              </>}
            </div>
            {engine.isCrossroads(city) ? <div className="planet-district">{zones[0] && parcels(zones[0])}</div> : <>
              <div className="planet-top">
                {cityCard()}
                <div className="planet-economy">
                  <h4 className="is-good">▲ Produkcja osady</h4>
                  {ledger(monthly.filter((item) => item.amount > 0))}
                  <h4 className="is-bad">▼ Zużycie i braki</h4>
                  {ledger(monthly.filter((item) => item.amount < 0))}
                  {recipes.some((recipe) => recipe.blocked) && <p className="city-blocker">Część warsztatów stoi.</p>}
                </div>
              </div>
              <div className="planet-resources">{resourceDistricts.map(resourceCard)}</div>
            </>}
            <div className="planet-queue">
              <section className="city-queue">
                <div className="city-section-heading"><h3>Kolejka budowy</h3><span>{projects.length}</span></div>
                {projects.length ? projects.map((project) => {
                  const building = data.content.buildings.find((item) => item.id === project.building);
                  const builder = engine.state.units.find((unit) => unit.id === project.builder);
                  const turning = data.content.districtSpecializations?.find((item) => item.id === project.specialization);
                  const name = turning?.name ?? building?.name ?? (project.kind === "clearLand" ? "Przygotowanie terenu" : project.kind === "delve"
                    ? races.of(player)?.deeps?.tiers.find((tier) => tier.level === project.level)?.name : project.kind === "company"
                    ? data.content.companies?.find((item) => item.id === project.company)?.name : nextLevel && races.outpostName(player, nextLevel.level)) ?? "Rozbudowa osady";
                  return <div className="city-project" key={project.id}>
                    <div className="city-project-title"><b>{name}</b>
                      {project.waitingForBuilder && project !== projects.find((item) => item.waitingForBuilder) && <button type="button"
                        aria-label={`Przenieś zlecenie na początek kolejki: ${name}`}
                        onClick={() => onCommand({ type: "prioritizeConstruction", faction: player, city, project: project.id })}>↑</button>}
                      <button type="button" aria-label={`Anuluj zlecenie: ${name}`} title="Anuluj (surowce wracają)"
                        onClick={() => onCommand({ type: "cancel", faction: player, project: project.id })}><Icon name="close" size={12} /></button>
                    </div>
                    <progress aria-label={`Postęp: ${name}`} max={project.daysTotal} value={project.daysTotal - project.daysLeft} />
                    <small>{project.waitingForBuilder ? "Czeka na budowniczych" : builder && (builder.leg || builder.at !== city)
                      ? "Budowniczowie w drodze" : engine.isProjectQueued(player, project) ? "W kolejce"
                      : project.kind === "company" && engine.state.cities[city].suspendedBuildings?.includes(barracks) ? "Wstrzymano · budynek szkolenia zawieszony"
                      : `Pozostało ${project.daysLeft} dni`}</small>
                  </div>;
                }) : <p className="muted">Brak zleceń.</p>}
              </section>
              <div className="planet-upgrade">
                {nextLevel && upgrade && !projects.some((project) => project.kind === "upgrade") && <div className="city-upgrade">
                  <h4>Rozbudowa posterunku: {races.outpostName(player, nextLevel.level)}</h4>
                  <p>Większy limit sektorów ({nextLevel.districtSlots}) i parcel w centrum.</p>
                  <Cost bag={nextLevel.upgradeCost} data={data} have={faction.resources} />
                  <button type="button" className="city-button" disabled={!upgrade.ok}
                    onClick={() => onCommand({ type: "upgrade", faction: player, city, enqueue: true })}>Rozbuduj</button>
                  {!upgrade.ok && <span className="city-blocker">{upgrade.reason}</span>}
                </div>}
                {obstacle && !state.clearedLand && <button type="button" className="city-artwork-link" onClick={() => openTab("places")}>Pozyskaj teren (+1 sektor) ›</button>}
              </div>
            </div>
          </section>}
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
        <nav className="city-tabs planet-tabs" aria-label="Zarządzanie miastem">
          {tabs.filter((item) => isOpen(item.id)).map((item) => (
            <button type="button" key={item.id} aria-pressed={tab === item.id} onClick={() => openTab(item.id)}>
              <Icon name={item.icon} size={15} /> {item.name}
            </button>
          ))}
        </nav>
      </div>
      {tab === "construction" && selection && <div className="planet-construct">
        <header>
          <h3>{selection.choose || selection.turn ? "Wybierz specjalizację" : inspected ? "Szczegóły" : "Buduj budynek"}</h3>
          <button type="button" className="city-icon-button" aria-label="Zamknij okno budowy" onClick={() => setSelection(null)}><Icon name="close" size={13} /></button>
        </header>
        <div className="planet-construct-body" ref={sidebar}>
          {selection.turn ? <ul className="planet-catalogue">
            {specializationsOf(selection.turn).map((spec) => {
              const check = engine.canSpecialize(player, city, spec.id, undefined, true);
              const gate = engine.specializationGate(player, spec.id);
              const standing = state.buildings.find((id) => races.role(id) === spec.district) ?? races.building(player, spec.district);
              const current = engine.districtSpecialization(city, standing)?.id === spec.id;
              return <li key={spec.id} data-blocked={!check.ok && !current}>
                <h4>{spec.name}</h4>
                <span className="planet-catalogue-art"><BuildingArtwork id={standing} level={engine.buildingProfile(city, standing).level} fallback="workshop" /></span>
                <div>
                  <small>{spec.description}</small>
                  {spec.output && <span>Sektor daje +<Cost bag={spec.output} data={data} /></span>}
                  {gate && <button type="button" className="city-artwork-link" onClick={() => onOpenTechnology(gate)}><Icon name="book" size={11} /> {gate.name}</button>}
                </div>
                <button type="button" className="planet-catalogue-buy" disabled={!check.ok} aria-label={`Specjalizuj: ${spec.name}`}
                  onClick={() => { onCommand({ type: "specializeDistrict", faction: player, city, specialization: spec.id, enqueue: true }); setSelection(null); }}>
                  {current ? "Wybrana" : <><Cost bag={spec.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, spec.days)} dni</>}
                </button>
                {!check.ok && !current && <small className="city-blocker planet-catalogue-why">{check.reason}</small>}
              </li>;
            })}
          </ul> : selection.choose ? <ul className="planet-catalogue">
            {choices.map((b) => {
              const info = district(b);
              const output = engine.districtOutput(city, b);
              const unique = buildings.concat(races.buildings(player).filter((item) => item.requiresDistrict === b.id))
                .filter((item, index, all) => (item.requiresDistrict === b.id || b.district?.accepts?.includes(item.id)) && all.indexOf(item) === index);
              return <li key={b.id} data-blocked={!info.check.ok}>
                <h4>{b.name}</h4>
                <button type="button" className="planet-catalogue-art" aria-label={`Szczegóły: ${b.name}`} onClick={() => inspect({ district: b.id, building: b.id })}>
                  <BuildingArtwork id={b.id} level={1} fallback={buildingArt(b)} />
                </button>
                <div>
                  {output && <span>Daje <Cost bag={output} data={data} precision={1} /></span>}
                  {unique.length > 0 && <small>Budynki: {unique.map((item) => item.name).join(", ")}</small>}
                </div>
                <button type="button" className="planet-catalogue-buy" disabled={!info.check.ok} aria-label={`Wybierz: ${b.name}`}
                  onClick={() => { info.order(); setSelection(null); }}>
                  <Cost bag={b.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, b.days)} dni
                </button>
                {!info.check.ok && <small className="city-blocker planet-catalogue-why">{info.check.reason}</small>}
              </li>;
            })}
          </ul> : inspected ? <>
            {!inspected.district && <button className="city-inspector-back" type="button" onClick={() => setSelection({ district: selection.district })}>← {zone?.name ?? "Parcele"}</button>}
            {renderBuilding(inspected)}
          </> : zone && <>
            <p>{zone.name} · zajęte parcele {zone.buildings.length + zone.pending.length}/{zone.capacity}</p>
            {zone.buildings.length + zone.pending.length >= zone.capacity ? <p>Brak wolnych parcel.</p> : catalogue.length ? (
              <ul className="planet-catalogue">
                {catalogue.map((b) => {
                  const check = engine.canBuild(player, city, b.id, undefined, zone.id, true);
                  const locked = engine.research.buildingGate(faction, b.id)[0];
                  return <li key={b.id} data-blocked={!check.ok}>
                    <h4>{b.name}</h4>
                    <button type="button" className="planet-catalogue-art" aria-label={`Szczegóły: ${b.name}`} onClick={() => inspect({ district: zone.id, building: b.id })}>
                      <BuildingArtwork id={b.id} level={1} fallback={buildingArt(b)} />
                    </button>
                    <div>
                      {Object.keys(b.upkeep).length > 0 && <span>Utrzymanie <Cost bag={b.upkeep} data={data} precision={2} /></span>}
                      {b.jobs > 0 && <span>Miejsca pracy +{b.jobs}</span>}
                      {b.description && <small>{b.description}</small>}
                      {locked && <small className="city-blocker"><Icon name="book" size={11} /> {locked.name}</small>}
                    </div>
                    <button type="button" className="planet-catalogue-buy" disabled={!check.ok} title={check.reason}
                      aria-label={`Zbuduj: ${b.name}`}
                      onClick={() => onCommand({ type: "build", faction: player, city, building: b.id, district: zone.id, enqueue: true })}>
                      <Cost bag={b.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, b.days)} dni
                    </button>
                  </li>;
                })}
              </ul>
            ) : <p>Wszystko, co można tu teraz postawić, już stoi. Kolejne budynki dają nowe dzielnice i technologie.</p>}
          </>}
        </div>
      </div>}
      {tab === "construction" && inspected && <dialog className="city-confirm-dialog" ref={demolitionDialog}
        onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
        <h3>Rozbiórka</h3>
        <p>{inspected.name} zostanie usunięty z osady. Rozbiórka nie zwraca kosztów budowy.</p>
        <form method="dialog">
          <button type="submit" className="city-button">Anuluj</button>
          <button type="submit" className="city-button city-danger" onClick={() => {
            onCommand({ type: "demolish", faction: player, city, building: inspected.id });
            setSelection(inspected.district ? null : { district: selection?.district ?? null });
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
