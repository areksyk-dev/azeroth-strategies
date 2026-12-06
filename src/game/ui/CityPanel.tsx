import { useRef, useState } from "react";
import { WildsSection } from "./WildsPanel";
import type { BuildingDef, GameData, Id } from "../../core/data/types";
import { researchBag } from "../../core/data/research";
import type { BuildingZone, Command, Engine } from "../../core/sim/engine";
import { Cost, Occupations, ProjectRow } from "./hud";
import { Icon } from "./Icon";
import { BuildingArtwork } from "./BuildingArtwork";

const tabs = [
  { id: "construction", name: "Zabudowa", icon: "castle" },
  { id: "population", name: "Ludność", icon: "people" },
  { id: "places", name: "Miejsca", icon: "compass" },
] as const;

function buildingArt(building: BuildingDef) {
  if (building.housing) return "houses";
  const resource = building.resource ?? Object.keys(building.district?.output ?? {})[0];
  if (resource === "food") return "fields";
  if (resource === "wood") return "timber";
  if (resource === "ore" || resource === "stone") return "quarry";
  if (building.trains || resource === "mana" || resource === "research" || resource === "unity") return "houses";
  return "workshop";
}

function CityArt({ scene }: { scene: string }) {
  return <div className={`city-art city-art-${scene}`} aria-hidden="true"><div /></div>;
}

export function CityPanel({ data, engine, city, onCommand, onClose, onRegion, onOpenArmies }: {
  data: GameData;
  engine: Engine;
  city: Id;
  onCommand: (command: Command) => void;
  onClose: () => void;
  onRegion: () => void;
  onOpenArmies: () => void;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("construction");
  const [selection, setSelection] = useState<{ district: Id | null; building?: Id }>({ district: null });
  const artworkDialog = useRef<HTMLDialogElement>(null);
  const place = engine.cityById.get(city)!;
  const { player, factions, cities } = engine.state;
  const state = cities[city];
  const faction = factions[player];
  const region = data.world.regions.find((region) => region.id === place.region);
  const kind = data.content.settlementKinds.find((kind) => kind.id === place.kind);
  const level = data.content.rules.outpostLevels.find((level) => level.level === state.level);
  const nextLevel = data.content.rules.outpostLevels.find((level) => level.level === state.level + 1);
  const slots = engine.districtSlots(city);
  const projects = faction.projects.filter((project) => project.city === city && project.kind !== "scout" && project.kind !== "builder");
  const points = engine.pointsOfInterest(player, city);
  const researchSites = data.content.research?.sites.filter((site) => site.city === city) ?? [];
  const buildings = engine.availableBuildings(player, city).filter((building) => !building.district);
  const zones = engine.buildingZones(city);
  const zone = zones.find((item) => item.id === selection.district);
  const catalogue = zone ? buildings.filter((building) => !state.buildings.includes(building.id)
    && !projects.some((project) => project.building === building.id)
    && (!zone.accepts || zone.accepts.includes(building.id))) : [];
  const inspected = data.content.buildings.find((building) => building.id === selection.building);
  const workforce = engine.workforce(place.region, player);
  const workplaces = workforce.places.filter((job) => job.city === city);
  const recipes = engine.monthlyBalance(player).recipes.filter((recipe) => recipe.city === city);
  const upgrade = nextLevel && engine.canUpgrade(player, city);
  const banner = place.kind === "capital" ? "capital" : place.kind === "farm" ? "fields" :
    place.kind === "lumber" ? "timber" : place.kind === "mine" || place.kind === "quarry" ? "quarry" : "houses";

  function renderBuilding(building: BuildingDef) {
    const built = state.buildings.includes(building.id);
    const project = projects.find((project) => project.building === building.id);
    const role = workplaces.find((job) => job.building === building.id);
    const recipe = recipes.find((job) => job.building === building.id);
    const profile = engine.buildingProfile(city, building.id);
    const next = engine.buildingUpgrade(city, building);
    const check = project ? null : next ? engine.canUpgradeBuilding(player, city, building.id)
      : !built ? engine.canBuild(player, city, building.id, undefined, selection.district) : null;
    const expand = building.district && built && !project ? engine.canExpandDistrict(player, city, building.id) : null;
    const sectors = building.district ? Math.max(1, engine.districtSectors(city, building.id)) : 1;
    const deposit = building.resource && engine.deposits(city).find((item) => item.resource === building.resource);
    const output = building.district?.output ?? (deposit ? { [deposit.resource]: deposit.amount } : null);
    const staffing = role ? role.filled / role.capacity : 1;
    const produced = output && Object.fromEntries(Object.entries(output).map(([id, amount]) => [id, (amount ?? 0) * staffing * profile.output * sectors]));
    const studies = researchBag(data.content.research?.buildings[building.id] ?? {});
    for (const site of researchSites) {
      if (site.building !== building.id || !site.income) continue;
      for (const [id, value] of Object.entries(researchBag(site.income))) studies[id] = (studies[id] ?? 0) + (value ?? 0);
    }
    return (
      <article className="city-card" key={building.id}>
        <div className="city-card-art">
          <BuildingArtwork id={building.id} level={profile.level} fallback={buildingArt(building)} />
          <span className="city-card-status">{project?.districtExpansion ? "Trwa dobudowa sektora" : project ? `W budowie · poz. ${project.level ?? 1}` : `Poziom ${profile.level}`}</span>
        </div>
        <div className="city-card-body">
          <h4>{building.name}</h4>
          {building.description && <span>{building.description}</span>}
          {building.id === "barracks" && built && <button type="button" className="city-button" onClick={onOpenArmies}>Werbunek oddziałów</button>}
          <button type="button" className="city-artwork-link" onClick={() => artworkDialog.current?.showModal()}>Zobacz ilustracje poziomów</button>
          {building.district && <span>Sektory {built ? sectors : 0} / {building.district.maxSectors ?? 1}</span>}
          {building.housing != null && <span>+{Math.round(building.housing * profile.housing * sectors)} miejsc dla mieszkańców</span>}
          {produced && <span>{role ? "Produkcja / mies." : "Przy pełnej obsadzie"} {role?.filled === 0 ? "—" : <Cost bag={produced} data={data} precision={2} />}</span>}
          {building.recipe && <span><Cost bag={recipe && !recipe.blocked ? recipe.inputs : building.recipe.inputs} data={data} precision={2} /> → <Cost bag={recipe && !recipe.blocked ? recipe.outputs : building.recipe.outputs} data={data} precision={2} /></span>}
          {building.trains && <span>{building.trains === "scout" ? "Werbunek zwiadowców" : "Werbunek budowniczych"} · {engine.trainingDays(city, building.trains)} dni</span>}
          {Object.keys(studies).length > 0 && <span>Bazowe badania / mies. <Cost bag={studies} data={data} /></span>}
          {building.jobs > 0 && <span>{role ? `Obsada ${role.filled} / ${role.capacity}` : `Miejsca pracy: ${building.jobs}`}</span>}
          {recipe?.blocked && <span className="city-blocker">{recipe.blocked === "inputs" ? "Przestój: brakuje surowców." : "Przestój: brak obsady."}</span>}
          {check && (
            <div className="city-card-action">
              <span><Cost bag={next?.cost ?? building.cost} data={data} have={faction.resources} /> · {next?.days ?? engine.buildDays(city, building.days)} dni</span>
              <button type="button" className="city-button" disabled={!check.ok}
                aria-label={next ? `Rozbuduj: ${building.name} do poziomu ${next.level}` : `Zbuduj: ${building.name}`}
                onClick={() => next
                  ? onCommand({ type: "upgradeBuilding", faction: player, city, building: building.id })
                  : onCommand({ type: "build", faction: player, city, building: building.id, district: selection.district })}>
                {next ? `Rozbuduj do poz. ${next.level}` : "Zbuduj"}
              </button>
              {!check.ok && <span className="city-blocker">{check.reason}</span>}
            </div>
          )}
          {expand && (
            <div className="city-card-action">
              <span><Cost bag={building.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, building.days)} dni</span>
              <button type="button" className="city-button" disabled={!expand.ok}
                onClick={() => onCommand({ type: "expandDistrict", faction: player, city, building: building.id })}>Dobuduj sektor</button>
              {!expand.ok && <span className="city-blocker">{expand.reason}</span>}
            </div>
          )}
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
        return <button type="button" className="city-parcel city-parcel-built" key={id}
          aria-label={building.name + (pending ? " · w budowie" : "")} title={building.name}
          aria-pressed={selection.building === id} onClick={() => setSelection({ district: quarter.id, building: id })}>
          <BuildingArtwork id={id} level={profile.level} fallback={buildingArt(building)} />
          <span>{pending ? "…" : profile.level}</span>
        </button>;
      })}
      {Array.from({ length: Math.max(0, quarter.capacity - occupied.length) }, (_, index) =>
        <button type="button" className="city-parcel city-parcel-empty" key={index}
          aria-label={`Wybierz budynek · ${quarter.name}, parcela ${occupied.length + index + 1}`}
          onClick={() => setSelection({ district: quarter.id })}>+</button>)}
    </div>;
  }

  return (
    <aside className="city-panel wframe" aria-label={`Zarządzanie osadą ${place.name}`}>
      <header className="city-banner">
        <CityArt scene={banner} />
        <div className="city-banner-shade" />
        <button type="button" className="city-icon-button city-close" onClick={onClose} aria-label="Zamknij zarządzanie miastem"><Icon name="close" /></button>
        <div className="city-banner-content">
          <button type="button" className="city-back" onClick={onRegion}>← {region?.name ?? "Podregion"}</button>
          <h2>{place.name}</h2>
          <p>{kind?.name} · {level?.name} {state.level}</p>
        </div>
      </header>
      <div className="city-summary">
        <span><Icon name="people" /> <b>{state.pop} / {engine.housing(city)}</b> ludność</span>
        <span><Icon name="castle" /> <b>{slots.built + slots.queued} / {slots.limit}</b> sektorów dzielnic</span>
        <span><Icon name="gear" /> <b>{workplaces.reduce((sum, role) => sum + role.filled, 0)}</b> obsadzone stanowiska</span>
      </div>
      <nav className="city-tabs" aria-label="Zarządzanie miastem">
        {tabs.map((item) => (
          <button type="button" key={item.id} aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>
            <Icon name={item.icon} size={16} /> {item.name}
          </button>
        ))}
      </nav>
      <div className={`city-content${tab === "construction" ? " city-construction" : ""}`}>
        <div className="city-main">
          {tab === "construction" && (
            <section>
              <h3>Dzielnice i parcele</h3>
              {zones[0] && <article className="city-quarter city-quarter-center">
                <header><span><Icon name="castle" /> Centrum osady</span><small>Uniwersalne · {zones[0].buildings.length + zones[0].pending.length}/{zones[0].capacity} parcel</small></header>
                {parcels(zones[0])}
              </article>}
              <div className="city-quarter-grid">
                {data.content.buildings.filter((building) => building.district).map((building) => {
                  const district = zones.find((item) => item.id === building.id);
                  const sectors = engine.districtSectors(city, building.id);
                  const level = engine.buildingProfile(city, building.id).level;
                  return <article className="city-quarter" key={building.id}>
                    <button type="button" className="city-quarter-title" aria-pressed={selection.building === building.id}
                      onClick={() => setSelection({ district: building.id, building: building.id })}>
                      <div className="city-quarter-art"><BuildingArtwork id={building.id} level={level} fallback={buildingArt(building)} /></div>
                      <span>
                        <b>{building.name}</b>
                        <small>{building.district?.accepts ? "Specjalistyczna" : "Uniwersalna"} · {sectors}/{building.district?.maxSectors ?? 1} sektorów</small>
                      </span>
                    </button>
                    {district ? parcels(district) : <button type="button" className="city-quarter-open" onClick={() => setSelection({ district: building.id, building: building.id })}>Zaplanuj dzielnicę</button>}
                  </article>;
                })}
              </div>
            </section>
          )}
          {tab === "population" && <Occupations data={data} workforce={workforce} onPriority={(occupation) => onCommand({ type: "workPriority", faction: player, region: place.region, occupation })} />}
          {tab === "places" && (
            <section>
              <h3>Punkty zainteresowania</h3>
              {points.length ? (
                <ul className="city-places">
                  {points.map((point) => (
                    <li key={point.id}><b>{point.name}</b><p>{point.description}</p>
                      {point.reward && <Cost bag={point.reward} data={data} />}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">Brak odkrytych punktów w tym miejscu.</p>}
              {researchSites.length > 0 && <ul className="city-places">
                {researchSites.map((site, index) => <li key={index}>
                  {site.income && <p>Źródło badań{site.building ? ` · ${data.content.buildings.find((b) => b.id === site.building)?.name ?? site.building}` : ""} · <Cost bag={researchBag(site.income)} data={data} /> / mies.</p>}
                  {site.unlock && <p>Badanie terenowe · {engine.research.byId.get(site.unlock)?.name}</p>}
                </li>)}
              </ul>}
              <WildsSection data={data} engine={engine} city={city} onCommand={onCommand} />
            </section>
          )}
        </div>
        <div className="city-sidebar parchment">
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
                    <span>{b.name}</span><span aria-hidden="true">›</span>
                  </button></li>
                ))}
              </ul>
            ) : <p>Brak pasujących budynków do postawienia w tej dzielnicy.</p>}
          </>}
          {!inspected && !zone && <p>Wybierz budynek, dzielnicę lub wolną parcelę.</p>}
        </section>}
        <section className="city-queue">
          <h3>Kolejka budowy</h3>
          {projects.length ? projects.map((project) => (
            <ProjectRow key={project.id} p={project} data={data} onCancel={() => onCommand({ type: "cancel", faction: player, project: project.id })} />
          )) : <p className="muted">Brak zleceń.</p>}
          {nextLevel && upgrade && !projects.some((project) => project.kind === "upgrade") && (
            <div className="city-upgrade">
              <h4>Rozbudowa posterunku</h4>
              <p>{nextLevel.name} · poz. {nextLevel.level}</p>
              <Cost bag={nextLevel.upgradeCost} data={data} have={faction.resources} />
              <button type="button" className="city-button" disabled={!upgrade.ok}
                onClick={() => onCommand({ type: "upgrade", faction: player, city })}>Rozbuduj</button>
              {!upgrade.ok && <span className="city-blocker">{upgrade.reason}</span>}
            </div>
          )}
        </section>
        </div>
      </div>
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
