import { formatPower } from "../../core/battle/profiles";
import { useMemo, useState, type ReactNode } from "react";
import { WildsSection } from "./WildsPanel";
import type { GameData, Id, ResourceBag } from "../../core/data/types";
import { outpostModule } from "../../core/data/starbase";
import { researchBag } from "../../core/data/research";
import { formatDate, type Engine, type RecipeStatus } from "../../core/sim/engine";
import { companyName } from "../../core/sim/companies";
import type { Workplace } from "../../core/sim/pop";
import { regionCenter } from "../../core/geo/geometry";
import { addBag, canAfford, type GameState, type Project, type Unit } from "../../core/sim/state";
import type { MapMenu, MapMode } from "../map/MapView";
import { resourceSites, resourceStatus } from "../location/resourceSites";
import { partyStatus } from "./DelvePanel";
import { Icon } from "./Icon";
import { GameWindow, Module, type RailEntry } from "./window/Window";
import { EnclaveSection } from "./EnclaveSection";
import { ResourceLedger } from "./ResourceLedger";
import { unitIconTexture } from "../map/meshes";
import { ArmyPortrait, HeroPortrait } from "./Portraits";


export function Cost({ bag, data, have, precision }: { bag: ResourceBag; data: GameData; have?: Record<Id, number>; precision?: number }) {
  const items = Object.entries(bag).filter(([, v]) => v);
  if (!items.length) return <span className="muted">bez kosztu</span>;
  return (
    <span className="cost">
      {items.map(([k, v]) => {
        const r = data.content.resources.find((x) => x.id === k);
        const short = have && (have[k] ?? 0) < (v ?? 0);
        return (
          <span key={k} className={short ? "short" : ""} title={r?.name}>
            <Icon name={r?.icon ?? "coin"} color={r?.color} size={13} /> {v?.toLocaleString("pl-PL", { maximumFractionDigits: precision ?? 2 })}
          </span>
        );
      })}
    </span>
  );
}

export function TopBar({ data, state, engine, speed, onSpeed, onMenu, onOpenDiplomacy }: { data: GameData; state: GameState; engine: Engine; speed: number; onSpeed: (s: number) => void; onMenu: () => void; onOpenDiplomacy: () => void }) {
  const fdef = data.scenario.factions.find((x) => x.id === state.player);
  return (
    <header className="topbar">
      <button className="emblem" onClick={onMenu} title="Menu gry (Esc)">
        <span className="emblem-medal">
          <span className="emblem-flag" style={{ background: fdef?.color }} />
        </span>
        <span className="emblem-name">{fdef?.name}</span>
      </button>
      <ResourceLedger engine={engine} onOpenDiplomacy={onOpenDiplomacy} />
      <div className="clock">
        <div className="date">{formatDate(state.date, data.content.rules.calendar.monthNames)}</div>
        <div className="speeds">
          <button className={`slot speed-btn pause ${speed === 0 ? "on" : ""}`} onClick={() => onSpeed(0)} title="Pauza (Spacja)">
            <Icon name={speed === 0 ? "play" : "pause"} size={14} />
          </button>
          {[1, 2, 3, 4, 5].map((s) => (
            <button key={s} className={`speed-pip ${speed >= s ? "on" : ""}`} onClick={() => onSpeed(s)} title={`Prędkość ${s} (klawisz ${s}): 1 dzień = ${(data.content.rules.speedsMs[s - 1] ?? 0) / 1000} s`} />
          ))}
        </div>
      </div>
    </header>
  );
}

export const LEFT_TABS: { id: string; name: string; icon: string; ready: boolean }[] = [
  { id: "realm", name: "Państwo", icon: "crown", ready: true },
  { id: "region", name: "Podregion", icon: "map", ready: true },
  { id: "settlements", name: "Osady", icon: "castle", ready: false },
  { id: "economy", name: "Gospodarka", icon: "coins", ready: false },
  { id: "tech", name: "Technologie", icon: "book", ready: true },
  { id: "traditions", name: "Tradycje", icon: "banner", ready: false },
  { id: "armies", name: "Armie", icon: "sword", ready: true },
  { id: "fleets", name: "Floty", icon: "ship", ready: true },
  { id: "heroes", name: "Bohaterowie", icon: "helm", ready: true },
  { id: "delves", name: "Dungeony", icon: "gate", ready: true },
  { id: "raids", name: "Rajdy", icon: "torch", ready: true },
  { id: "hunt", name: "Łowy", icon: "skull", ready: true },
  { id: "diplomacy", name: "Dyplomacja", icon: "dove", ready: true },
  { id: "powers", name: "Potęgi", icon: "castle", ready: true },
  { id: "politics", name: "Polityka", icon: "people", ready: true },
  { id: "trade", name: "Handel", icon: "crate", ready: true },
  { id: "espionage", name: "Szpiegostwo", icon: "eye", ready: false },
  { id: "chronicle", name: "Kronika", icon: "scroll", ready: true },
];

export function LeftNav({ tab, onTab }: { tab: string | null; onTab: (t: string | null) => void }) {
  return (
    <nav className="leftnav wframe" aria-label="Panele gry">
      {LEFT_TABS.map((t) => (
        <button
          key={t.id}
          className="nav-btn"
          aria-pressed={tab === t.id}
          disabled={!t.ready}
          title={t.ready ? t.name : `${t.name} – w kolejnych etapach`}
          onClick={() => onTab(tab === t.id ? null : t.id)}
        >
          <span className="nav-icon"><Icon name={t.icon} size={18} /></span>
          <span className="nav-label">{t.name}</span>
        </button>
      ))}
    </nav>
  );
}

export function Occupations({ data, workforce, onPriority }: { data: GameData; workforce: ReturnType<Engine["workforce"]>; onPriority: (id: Id | null) => void }) {
  const occupations = new Map<Id | undefined, { filled: number; capacity: number }>();
  for (const place of workforce.places) {
    const group = occupations.get(place.occupation) ?? { filled: 0, capacity: 0 };
    group.filled += place.filled;
    group.capacity += place.capacity;
    occupations.set(place.occupation, group);
  }
  const options = (data.content.occupations ?? []).filter((occupation) => occupations.has(occupation.id));
  return (
    <section className="workforce">
      <h3>Zawody w podregionie</h3>
      <dl className="workforce-table">
        <div><dt>Obsadzone stanowiska</dt><dd>{workforce.employed} / {workforce.capacity}</dd></div>
        <div><dt>Pracownicy bez przydziału</dt><dd>{workforce.workers - workforce.employed}</dd></div>
        <div><dt>Poza pulą pracowników</dt><dd>{workforce.pop - workforce.workers}</dd></div>
        {[...occupations].map(([id, group]) => (
          <div key={id ?? "general"}>
            <dt>{options.find((occupation) => occupation.id === id)?.name ?? "Praca ogólna"}</dt>
            <dd>{group.filled} / {group.capacity}</dd>
          </div>
        ))}
      </dl>
      {(options.length > 1 || workforce.priority) && (
        <label className="work-priority">
          Pierwszeństwo zatrudnienia
          <select value={options.some((option) => option.id === workforce.priority) ? workforce.priority : ""}
            onChange={(event) => onPriority(event.currentTarget.value || null)}>
            <option value="">Równomierny przydział</option>
            {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}

export function RegionPanel({ data, state, engine, id, selectedCity, onClose, onCommand, selectedUnit, onOpenRaid, onEnter }: { data: GameData; state: GameState; engine: Engine; id: Id; selectedCity?: Id | null; onClose: () => void; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; selectedUnit?: number | null; onOpenRaid?: (raid: Id) => void; onEnter?: () => void }) {
  const region = data.world.regions.find((r) => r.id === id);
  const main = region ? regionCenter(data.world, id)?.id : undefined;
  const [chosen, setChosen] = useState<Id>(selectedCity ?? "");
  if (!region) return null;
  const terrain = data.content.terrains.find((t) => t.id === region.terrain);
  const area = data.world.areas.find((a) => a.id === region.area);
  const continent = data.world.continents.find((c) => c.id === area?.continent);
  const me = state.player;
  const cities = terrain?.impassable ? [] : data.world.settlements.filter((s) => s.region === id).sort((a, b) => (a.id === main ? -1 : b.id === main ? 1 : 0));
  const seen = engine.seen(me);
  const workforce = engine.workforce(id, me);
  const faction = (fid?: Id | null) => fid ? data.scenario.factions.find((f) => f.id === fid) : undefined;
  const factionName = (fid?: Id | null) => fid ? engine.diplomacy.knownName(me, fid) : undefined;
  const held = new Map<Id, number>();
  for (const c of cities) {
    const o = engine.ownerOf(c.id);
    if (o) held.set(o, (held.get(o) ?? 0) + 1);
  }
  const rail: RailEntry[] = [
    { id: "", title: "Cały podregion", note: `miejsc: ${cities.length}` },
    ...cities.map((c) => ({
      id: c.id,
      title: seen.has(c.id) ? c.name : "Nieznane miejsce",
      note: !seen.has(c.id) ? "poza zasięgiem" : factionName(engine.ownerOf(c.id)) ?? (engine.isSurveyed(me, c.id) ? "niczyje · rozpoznane" : "niczyje"),
      color: faction(engine.ownerOf(c.id))?.color,
    })),
  ];
  const where = [continent?.name, area?.name, terrain?.name ?? region.terrain].filter(Boolean).join(" · ");
  const enter = onEnter && <button type="button" className="btn" onClick={onEnter}>Wejdź do podregionu</button>;
  const frame = { kind: "Podregion", icon: "map", label: "Podregion", rail, onChoose: setChosen, onClose };
  const def = cities.find((c) => c.id === chosen);
  if (def) {
    return <CityBlock key={def.id} frame={{ ...frame, chosen: def.id }} enter={enter} region={region.name} data={data} state={state} engine={engine} city={def.id} main={def.id === main} known={seen.has(def.id)} selectedUnit={selectedUnit} onCommand={onCommand} onOpenRaid={onOpenRaid} recipes={engine.monthlyBalance(me).recipes} workplaces={workforce.places.filter((place) => place.city === def.id)} />;
  }
  const top = [...held].sort((a, b) => b[1] - a[1])[0]?.[0];
  return (
    <GameWindow {...frame} chosen="" title={region.name} sub={where} color={faction(top)?.color} actions={enter || undefined}
      stats={[
        { label: "Miejsca", value: cities.length },
        { label: "Twoje", value: held.get(me) ?? 0 },
        { label: "Zajęte", value: [...held.values()].reduce((a, b) => a + b, 0) },
      ]}>
      <Module title="Kto trzyma ziemię">
        {held.size === 0 && <p className="muted">Ziemia niczyja.</p>}
        {[...held].map(([fid, n]) => <p key={fid}><span className="chip" style={{ background: faction(fid)?.color }} /> {factionName(fid)} · miejsc: {n}</p>)}
        <p className="muted tiny">Każde zajęte miasto przejmuje własny kawałek podregionu.</p>
      </Module>
      <Module title="Kraina">
        {region.note && <p>{region.note}</p>}
        {area?.climate && <p className="muted tiny">{area.name}: {area.climate}</p>}
        {terrain?.impassable && <p className="muted">Teren nie do przebycia.</p>}
      </Module>
      {workforce.pop + workforce.capacity > 0 && <div className="gwin-module wide"><Occupations data={data} workforce={workforce} onPriority={(occupation) => onCommand({ type: "workPriority", faction: me, region: id, occupation })} /></div>}
    </GameWindow>
  );
}

function CityBlock({ frame, enter, region, data, state, engine, city, main, known, selectedUnit, onCommand, onOpenRaid, recipes, workplaces }: { frame: Pick<Parameters<typeof GameWindow>[0], "kind" | "icon" | "label" | "rail" | "chosen" | "onChoose" | "onClose">; enter?: ReactNode; region: string; data: GameData; state: GameState; engine: Engine; city: Id; main: boolean; known: boolean; selectedUnit?: number | null; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; onOpenRaid?: (raid: Id) => void; recipes: RecipeStatus[]; workplaces: Workplace[] }) {
  const me = state.player;
  const def = data.world.settlements.find((s) => s.id === city)!;
  const cs = state.cities[city];
  const kind = data.content.settlementKinds.find((k) => k.id === def.kind);
  const have = state.factions[me].resources;
  const found = cs.owner ? data.scenario.factions.find((f) => f.id === cs.owner) : null;
  const owner = found ? { ...found, name: engine.diplomacy.knownName(me, found.id) } : null;
  const surveyed = engine.isSurveyed(me, city);
  const mine = cs.owner === me;
  const crossroads = engine.isCrossroads(city);
  const level = data.content.rules.outpostLevels.find((l) => l.level === cs.level);
  const nextLevel = data.content.rules.outpostLevels.find((l) => l.level === cs.level + 1);
  const anomaly = surveyed ? engine.anomaly(city) : undefined;
  const points = engine.pointsOfInterest(me, city);
  const researchSites = surveyed ? data.content.research?.sites.filter((site) => site.city === city && site.income) ?? [] : [];
  const projects = state.factions[me].projects.filter((p) => p.city === city && p.kind !== "scout" && p.kind !== "builder");
  return (
    <GameWindow {...frame} title={known ? def.name : "Nieznane miejsce"} color={owner?.color}
      sub={[region, known ? (crossroads ? kind?.name : `${main ? "miasto główne" : "miejsce"} · ${kind?.name ?? ""}`) : "poza zasięgiem"].filter(Boolean).join(" · ")}
      stats={known ? [
        { label: "Właściciel", value: owner?.name ?? "nikt" },
        ...(owner && !crossroads ? [{ label: "Posterunek", value: level ? engine.races.outpostName(cs.owner ?? me, level.level) : "brak", note: level ? `poziom ${level.level}` : undefined }] : []),
        ...(mine && !crossroads ? [{ label: "Ludność", value: `${engine.popOf(city)} / ${engine.housing(city)}` }] : []),
        { label: "Rozpoznanie", value: surveyed ? "pełne" : "z daleka" },
        ...(anomaly ? [{ label: "Anomalia", value: anomaly.name }] : []),
      ] : undefined}
      actions={<>
        {enter}
        {selectedUnit != null && known && (
          <ActionButton label="Wyślij tu zaznaczony oddział" result={engine.canMove(me, selectedUnit, city)} onClick={() => onCommand({ type: "move", faction: me, unit: selectedUnit, city })}>
            oddział
          </ActionButton>
        )}
        {known && !surveyed && (
          <ActionButton label="Wyślij zwiadowców" result={engine.canSurvey(me, city)} onClick={() => onCommand({ type: "survey", faction: me, city })}>
            <Cost bag={data.content.rules.survey.cost} data={data} have={have} /> · po drodze
          </ActionButton>
        )}
        {known && surveyed && !cs.owner && (
          <ActionButton label={crossroads ? "Zajmij skrzyżowanie" : `Załóż posterunek: ${def.name}`} result={engine.canClaim(me, city, undefined, true)} onClick={() => onCommand({ type: "claim", faction: me, city, enqueue: true })}>
            <Cost bag={engine.outpostCost(me, city)} data={data} have={have} /> · {data.content.rules.outpost.days} dni
          </ActionButton>
        )}
        {mine && nextLevel && !crossroads && (
          <ActionButton label={`Rozbuduj: ${engine.races.outpostName(me, nextLevel.level)}`} result={engine.canUpgrade(me, city)} onClick={() => onCommand({ type: "upgrade", faction: me, city })}>
            <Cost bag={nextLevel.upgradeCost} data={data} have={have} /> · {nextLevel.upgradeDays} dni
          </ActionButton>
        )}
      </>}>
      {!known && <p className="muted wide">Brak drogi z poznanych ziem.</p>}
      {projects.some((p) => p.kind !== "building") && <Module title="W toku" wide>
        {projects.filter((p) => p.kind !== "building").map((p) => <ProjectRow key={p.id} p={p} data={data} queued={engine.isProjectQueued(me, p)} paused={p.kind === "company" && state.cities[p.city]?.suspendedBuildings?.includes(engine.races.building(state.player, "barracks"))} onCancel={() => onCommand({ type: "cancel", faction: me, project: p.id })} />)}
      </Module>}
      {known && crossroads && <p className="muted tiny">Punkt strategiczny bez ludności. Po zajęciu można zbudować i rozbudować palisadę.</p>}
      {known && surveyed && !crossroads && (
        <>
          {researchSites.length > 0 && (
            <Module title="Źródła badań">
              <ul className="list compact">
                {researchSites.map((site, index) => <li key={index}>
                  <span>{site.building ? data.content.buildings.find((building) => building.id === engine.races.building(me, site.building!))?.name : "Badania lokalne"}</span>
                  <span><Cost bag={researchBag(site.income!)} data={data} /> / mies.</span>
                </li>)}
              </ul>
            </Module>
          )}
          {engine.enclaves.at(city) && <div className="gwin-module wide"><EnclaveSection data={data} engine={engine} enclave={engine.enclaves.at(city)!} onCommand={onCommand} compact /></div>}
          {engine.portIncome(city) && (
            <Module title={engine.harbor(city)!.size === 2 ? "Wielki port handlowy" : "Port morski"}><p><Icon name="anchor" size={14} /> Stały dochód właściciela, bez budynków i załogi: <Cost bag={engine.portIncome(city)!} data={data} /> / mies.</p></Module>
          )}
          <Module title="Złoża">
          <p className="muted tiny">Każde złoże wymaga budynku, który zbudują budowniczowie.</p>
          <ul className="list compact">
            {engine.deposits(city).map((d) => {
              const b = engine.buildingFor(d.resource);
              const r = data.content.resources.find((x) => x.id === d.resource);
              const built = !!b && cs.buildings.includes(b.id);
              const workplace = workplaces.find((place) => place.building === b?.id);
              const inProgress = projects.find((p) => p.kind === "building" && p.building === b?.id);
              const can = b ? engine.canBuild(me, city, b.id) : { ok: false, reason: "Brak budynku dla tego złoża." };
              return (
                <li key={d.resource} className="settlement-row">
                  <span>
                    <Icon name={r?.icon ?? "coin"} color={r?.color} size={14} /> <b>{r?.name ?? d.resource}</b> +{d.amount}{" "}
                    <span className="muted tiny">{b && `· ${b.name}`}{workplace && ` · obsada ${workplace.filled}/${workplace.capacity}`}</span>
                  </span>
                  {inProgress && <ProjectRow p={inProgress} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: inProgress.id })} />}
                  {mine && b && !built && !inProgress && (
                    <ActionButton label={`Zbuduj: ${b.name}`} result={can} onClick={() => onCommand({ type: "build", faction: me, city, building: b.id })}>
                      <Cost bag={b.cost} data={data} have={have} /> · {b.days} dni
                    </ActionButton>
                  )}
                </li>
              );
            })}
            {!engine.deposits(city).length && <li className="muted">Brak złóż.</li>}
          </ul>
          </Module>
        </>
      )}
      {known && points.length > 0 && (
        <Module title="Punkty zainteresowania">
          <ul className="list compact">
            {points.map((point) => {
              const b = point.building && data.content.buildings.find((x) => x.id === engine.races.building(me, point.building!)) || undefined;
              const recipe = b?.recipe;
              const built = !!b && cs.buildings.includes(b.id);
              const active = recipes.find((r) => r.city === city && r.building === b?.id);
              const workplace = workplaces.find((place) => place.building === b?.id);
              const project = projects.find((p) => p.kind === "building" && p.building === b?.id);
              const status = active?.blocked === "inputs" ? "Przestój: brakuje surowców." : active?.blocked === "workers" ? "Przestój: brak obsady." : active ? "Gotowa do produkcji w następnym rozliczeniu." : null;
              return (
                <li key={point.id} className="settlement-row">
                  <div>
                    <b><Icon name={point.reward ? "scroll" : b?.housing ? "people" : "gear"} size={14} /> {point.name}</b>
                    <div className="muted tiny">{point.description}</div>
                    {point.reward && <div className="tiny">Znalezisko · <Cost bag={point.reward} data={data} /></div>}
                    {b?.portal && <PortalStatus engine={engine} city={city} />}
                    {b?.housing != null && <div className="tiny">{built ? "Mieszkania" : "Po ukończeniu"} · +{b.housing} miejsc{!cs.owner && " · wymaga własnego posterunku"}</div>}
                    {recipe && (
                      <div className="tiny">
                        <div>Miesięcznie {active && !active.blocked ? "przy bieżącej obsadzie" : "przy pełnej obsadzie"}: <Cost bag={active && !active.blocked ? active.inputs : recipe.inputs} data={data} precision={2} /> → <Cost bag={active && !active.blocked ? active.outputs : recipe.outputs} data={data} precision={2} /></div>
                        {workplace && <div>Obsada {workplace.filled} / {workplace.capacity}</div>}
                        {status && <div>{status}</div>}
                        {!cs.owner && <div>Budowa wymaga własnego posterunku.</div>}
                      </div>
                    )}
                  </div>
                  {project && <ProjectRow p={project} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: project.id })} />}
                  {mine && b && !built && !project && (
                    <ActionButton label={`Zbuduj: ${b.name}`} result={engine.canBuild(me, city, b.id)} onClick={() => onCommand({ type: "build", faction: me, city, building: b.id })}>
                      <Cost bag={b.cost} data={data} have={have} /> · {b.days} dni
                    </ActionButton>
                  )}
                  {!mine && built && !b?.housing && <span className="tiny muted">Placówka istnieje.</span>}
                </li>
              );
            })}
          </ul>
        </Module>
      )}
      {mine && crossroads && engine.availableBuildings(me, city).map((b) => {
        const project = projects.find((p) => p.building === b.id);
        const built = cs.buildings.includes(b.id);
        const next = engine.buildingUpgrade(city, b);
        return (
          <Module key={b.id} title="Fortyfikacje">
            {built && <p>{b.name} · poz. {engine.buildingProfile(city, b.id).level}</p>}
            {project ? <ProjectRow p={project} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: project.id })} />
              : !built ? <ActionButton label={`Zbuduj: ${b.name}`} result={engine.canBuild(me, city, b.id)} onClick={() => onCommand({ type: "build", faction: me, city, building: b.id })}>
                <Cost bag={b.cost} data={data} have={have} /> · {engine.buildDays(city, b.days)} dni
              </ActionButton> : next && <ActionButton label={`Rozbuduj: ${b.name}`} result={engine.canUpgradeBuilding(me, city, b.id)} onClick={() => onCommand({ type: "upgradeBuilding", faction: me, city, building: b.id })}>
                <Cost bag={next.cost} data={data} have={have} /> · {next.days} dni
              </ActionButton>}
          </Module>
        );
      })}
      {mine && !crossroads && (
        <Module title="Budynki miejskie">
          <ul className="list compact">
            {engine.races.buildings(me).filter((b) => b.trains).map((b) => {
              const built = cs.buildings.includes(b.id);
              const inProgress = projects.find((p) => p.kind === "building" && p.building === b.id);
              return (
                <li key={b.id} className="settlement-row">
                  <span><b>{b.name}</b> <span className="muted tiny">· {b.trains === "scout" ? "werbuje zwiadowców" : "werbuje budowniczych"}{built ? " · stoi" : ""}</span></span>
                  {inProgress && <ProjectRow p={inProgress} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: inProgress.id })} />}
                  {!built && !inProgress && (
                    <ActionButton label={`Zbuduj: ${b.name}`} result={engine.canBuild(me, city, b.id)} onClick={() => onCommand({ type: "build", faction: me, city, building: b.id })}>
                      <Cost bag={b.cost} data={data} have={have} /> · {b.days} dni
                    </ActionButton>
                  )}
                </li>
              );
            })}
          </ul>
        </Module>
      )}
      {known && !surveyed && <p className="muted tiny">Wyślij zwiadowców, aby odkryć złoża, anomalie, lochy i punkty zainteresowania.</p>}
      {known && <div className="wide"><WildsSection data={data} engine={engine} city={city} onCommand={onCommand} onOpenRaid={onOpenRaid} /></div>}
    </GameWindow>
  );
}

function ActionButton({ label, result, onClick, children }: { label: string; result: { ok: boolean; reason?: string }; onClick: () => void; children: ReactNode }) {
  return (
    <button className="action" disabled={!result.ok} onClick={onClick} title={result.reason}>
      <span className="action-label">{label}</span>
      <span className="action-cost">{children}</span>
      {!result.ok && result.reason && <span className="action-why">{result.reason}</span>}
    </button>
  );
}

const PROJECT_NAMES: Record<Project["kind"], string> = { builder: "Werbunek budowniczych", scout: "Werbunek zwiadowców", company: "Werbunek oddziału", outpost: "Budowa posterunku", upgrade: "Rozbudowa posterunku", building: "Budynek", clearLand: "Przygotowanie terenu", delve: "Drążenie Głębi", module: "Moduł posterunku", settlers: "Karawana osadników", specialize: "Specjalizacja" };

/** What a working builder party is on, and how many orders wait behind it. */
function builderStatus(data: GameData, state: GameState, u: Unit): string | undefined {
  if (u.kind !== "builder") return undefined;
  const projects = state.factions[u.faction].projects;
  const work = projects.find((p) => p.builder === u.id);
  if (!work) return undefined;
  const waiting = projects.filter((p) => p.queuedFor === u.id).length + (u.after?.length ?? 0);
  const where = data.world.settlements.find((s) => s.id === work.city)?.name ?? work.city;
  const doing = !u.leg && u.at === work.city ? `buduje, jeszcze ${work.daysLeft} dn.` : u.leg || u.route.length ? "idzie na budowę" : "przerwane";
  return `${doing}: ${workName(data, work)}, ${where}${waiting ? ` (+${waiting} w kolejce)` : ""}`;
}

/** What a project is, without where. */
function workName(data: GameData, p: Project) {
  const company = data.content.companies?.find((item) => item.id === p.company);
  const companyLevel = p.level ?? 1;
  const kind = p.districtExpansion ? "Dobudowa sektora" : p.kind === "building" && p.level ? "Rozbudowa" : p.kind === "company" && p.companySlot !== undefined ? "Szkolenie oddziału" : PROJECT_NAMES[p.kind];
  const what = p.kind === "building" ? ` (${data.content.buildings.find((b) => b.id === p.building)?.name ?? ""}${p.level ? ` · poz. ${p.level}` : ""})` : p.specialization ? ` (${data.content.districtSpecializations?.find((item) => item.id === p.specialization)?.name ?? ""})` : p.module ? ` (${outpostModule(p.module)?.name ?? ""})` : company ? ` (${companyName(company, companyLevel)} · poz. ${companyLevel}${p.kit ? ` · ${p.kit.name}` : ""})` : "";
  return kind + what;
}

export function ProjectRow({ p, data, onCancel, onFocus, queued, paused }: { p: Project; data: GameData; onCancel?: () => void; onFocus?: () => void; queued?: boolean; paused?: boolean }) {
  const name = data.world.settlements.find((s) => s.id === p.city)?.name ?? p.city;
  const pct = 100 * (1 - p.daysLeft / p.daysTotal);
  return (
    <div className="project">
      <div className="project-top">
        <button className="link" onClick={onFocus}>
          {workName(data, p)}: {name}
        </button>
        {onCancel && (
          <button className="x small" onClick={onCancel} title="Anuluj (surowce wracają)">
            <Icon name="close" size={10} flat />
          </button>
        )}
      </div>
      <div className="bar">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="muted tiny">{p.queuedFor !== undefined ? "w kolejce budowniczych" : p.waitingForBuilder ? "czeka na budowniczych" : queued ? "w kolejce" : paused ? "wstrzymano · koszary zawieszone" : `${p.daysLeft} dni`}</div>
    </div>
  );
}

export function Outliner({ data, state, engine, onFocus, onCommand, onOpenHeroes, selectedUnits, onSelectUnit }: { data: GameData; state: GameState; engine: Engine; onFocus: (id: Id) => void; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; onOpenHeroes: () => void; selectedUnits: number[]; onSelectUnit: (id: number | null, add?: boolean) => void }) {
  const me = state.factions[state.player];
  const owned = Object.keys(state.cities).filter((c) => state.cities[c].owner === state.player);
  const myUnits = state.units.filter((u) => u.faction === state.player);
  const [open, setOpen] = useState<Record<string, boolean>>({ units: true, territory: true, projects: true, rivals: true });
  const Section = ({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) => (
    <div className="ol-section">
      <button className="ol-head" onClick={() => setOpen({ ...open, [id]: !open[id] })}>
        <span className="ol-toggle">{open[id] ? "−" : "+"}</span>
        <span>{title}</span>
        <span className="ol-count">{count}</span>
      </button>
      {open[id] && <div className="ol-body">{children}</div>}
    </div>
  );
  return (
    <aside className="outliner wframe">
      <div className="titlebar"><Icon name="flag" size={16} /> Przegląd kampanii</div>
      <div className="ol-scroll">
      <Section id="units" title="Oddziały" count={myUnits.length}>
        {myUnits.map((u) => {
          const destination = u.route.at(-1) ?? u.leg?.to;
          const where = data.world.settlements.find((c) => c.id === (destination ?? u.at))?.name ?? "";
          const scouts = u.kind === "scout" && engine.delves.of(u.faction) ? partyStatus(engine, u) : undefined;
          return (
            <button key={u.id} className={"ol-row" + (selectedUnits.includes(u.id) ? " sel" : "")} onClick={(e) => e.shiftKey ? onSelectUnit(u.id, true) : onSelectUnit(selectedUnits.length === 1 && selectedUnits[0] === u.id ? null : u.id)}>
              <span>{u.name}</span>
              <span className="muted tiny">{u.survey ? `rozpoznaje: ${where}, jeszcze ${u.survey.daysLeft} dn.` : builderStatus(data, state, u) ?? scouts ?? engine.raids.busy(u) ?? (destination ? `w drodze: ${where} (${engine.travelDaysRemaining(u)} dn.)` : `postój: ${where}`)}</span>
              <SurveyBar unit={u} />
            </button>
          );
        })}
        <p className="muted tiny">Werbunek i umocnienia: kliknij ikonę posterunku na mapie.</p>
        <p className="muted tiny">Przeciągnij lewym przyciskiem po mapie, aby zaznaczyć kilka oddziałów (Shift dokłada, Shift + klik dodaje lub odejmuje). Mapę przesuwasz prawym przyciskiem, kółkiem lub klawiszami WASD. Prawy klik na celu: armie ruszają od razu, zwiadowcy i budowniczowie pokazują listę rozkazów (Alt: lista także dla armii).</p>
      </Section>
      <button type="button" className="ol-row" onClick={onOpenHeroes}>Zatrudnij bohaterów <Icon name="helm" size={15} /></button>
      <Section id="territory" title="Terytorium" count={owned.length}>
        {owned.map((c) => {
          const def = data.world.settlements.find((x) => x.id === c)!;
          return (
            <button key={c} className="ol-row" onClick={() => onFocus(c)}>
              <span>{def.name}</span>
              <span className="muted tiny">{engine.races.outpostName(state.player, state.cities[c].level)}</span>
            </button>
          );
        })}
      </Section>
      <Section id="projects" title="Projekty" count={me.projects.length}>
        {me.projects.length === 0 && <div className="muted tiny pad">Brak aktywnych projektów. Wybierz miasto na mapie.</div>}
        {me.projects.map((p) => (
          <ProjectRow key={p.id} p={p} data={data}
            queued={engine.isProjectQueued(me.id, p)}
            paused={p.kind === "company" && state.cities[p.city]?.suspendedBuildings?.includes(engine.races.building(state.player, "barracks"))}
            onFocus={() => onFocus(p.city)} onCancel={() => onCommand({ type: "cancel", faction: state.player, project: p.id })} />
        ))}
      </Section>
      <Section id="rivals" title="Inne frakcje" count={engine.diplomacy.contacts(state.player).length}>
        {state.factionOrder
          .filter((f) => f !== state.player && engine.diplomacy.contact(state.player, f))
          .map((fid) => {
            const f = data.scenario.factions.find((x) => x.id === fid)!;
            const n = Object.values(state.cities).filter((c) => c.owner === fid).length;
            return (
              <button key={fid} className="ol-row" onClick={() => onFocus(engine.capitalCity(f.id)!)}>
                <span>
                  <span className="chip" style={{ background: f.color }} /> {f.name}
                </span>
                <span className="muted tiny">{f.enclave ? "neutralna enklawa" : `${n} miast`}</span>
              </button>
            );
          })}
      </Section>
      </div>
    </aside>
  );
}

/** The main town of a subregion (where a faction's capital is). */

export function MapModes({ mode, onMode, fog, onFog }: { mode: MapMode; onMode: (m: MapMode) => void; fog: boolean; onFog: (on: boolean) => void }) {
  const modes: { id: MapMode; name: string; icon: string }[] = [
    { id: "political", name: "Polityczny", icon: "flag" },
    { id: "terrain", name: "Geograficzny", icon: "compass" },
    { id: "regions", name: "Regiony i kontynenty", icon: "layers" },
    { id: "logistics", name: "Drogi (typy i prędkość)", icon: "road" },
  ];
  return (
    <nav className="mapmodes wframe" aria-label="Tryby mapy">
      <div className="titlebar">{modes.find((item) => item.id === mode)?.name}</div>
      <div className="mapmode-tools">
        {modes.map((m) => (
          <button key={m.id} className={`slot square ${mode === m.id ? "on" : ""}`} aria-pressed={mode === m.id} onClick={() => onMode(m.id)} title={`Tryb mapy: ${m.name}`}>
            <Icon name={m.icon} size={20} />
          </button>
        ))}
      </div>
      <label className="mapmode-fog" title="Filtr testowy: odsłania całą mapę, z oddziałami i potworami">
        <input type="checkbox" checked={fog} onChange={(event) => onFog(event.currentTarget.checked)} /> Mgła wojny (test)
      </label>
    </nav>
  );
}

export function RealmPanel({ data, state, engine, onClose }: { data: GameData; state: GameState; engine: Engine; onClose: () => void }) {
  const fdef = data.scenario.factions.find((f) => f.id === state.player)!;
  const owned = engine.owned(state.player);
  const bal = engine.monthlyBalance(state.player);
  const stock = state.factions[state.player].resources;
  const amount = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 1 });
  const goods = data.content.resources.filter((r) => stock[r.id] || bal.total[r.id]);
  const people = fdef.race ? [engine.races.of(state.player)?.name, engine.races.clan(state.player) && `klan ${engine.races.clan(state.player)!.name}`].filter(Boolean).join(" · ") : undefined;
  return (
    <GameWindow kind="Państwo" icon="crown" title={fdef.name} sub={people} color={fdef.color} onClose={onClose}
      stats={[
        { label: "Stolica", value: data.world.settlements.find((c) => c.id === engine.capitalCity(state.player))?.name ?? "brak" },
        { label: "Miasta", value: owned.length },
        { label: "Rozpoznane", value: state.factions[state.player].surveyed.length },
        { label: "Ludność", value: owned.reduce((a, c) => a + engine.popOf(c), 0) },
      ]}>
      <Module title="Skarbiec">
        <table className="realm-stock">
          <thead><tr><th>Dobro</th><th>Zapas</th><th>Miesięcznie</th></tr></thead>
          <tbody>{goods.map((r) => {
            const flow = bal.total[r.id] ?? 0;
            return <tr key={r.id}>
              <td><Icon name={r.icon ?? "coin"} color={r.color} size={13} /> {r.name}</td>
              <td>{amount(Math.floor(stock[r.id] ?? 0))}</td>
              <td className={flow < 0 ? "neg" : flow > 0 ? "pos" : "muted"}>{flow > 0 ? "+" : ""}{amount(flow)}</td>
            </tr>;
          })}</tbody>
        </table>
      </Module>
      <Module title="Skąd się bierze">
        {bal.lines.map((l) => (
          <div key={l.label} className="realm-line">
            <span className="muted">{l.label}</span>
            <Cost bag={l.bag} data={data} />
          </div>
        ))}
      </Module>
    </GameWindow>
  );
}

export function ChroniclePanel({ data, state, onClose, onFocus }: { data: GameData; state: GameState; onClose: () => void; onFocus: (id: Id) => void }) {
  const [filter, setFilter] = useState("all");
  const mine = state.log.filter((l) => l.faction === state.player);
  const shown = [...(filter === "mine" ? mine : filter === "others" ? state.log.filter((l) => l.faction !== state.player) : state.log)].reverse();
  return (
    <GameWindow kind="Kronika" icon="scroll" title="Wydarzenia w świecie" sub="Kliknij wpis, aby zobaczyć miejsce na mapie." onClose={onClose}
      chosen={filter} onChoose={setFilter} rail={[
        { id: "all", title: "Wszystko", note: `wpisów: ${state.log.length}` },
        { id: "mine", title: "Nasze państwo", note: `wpisów: ${mine.length}` },
        { id: "others", title: "Inni", note: `wpisów: ${state.log.length - mine.length}` },
      ]}>
      <Module title="Od najnowszych" wide>
        {shown.map((l, i) => {
          const f = data.scenario.factions.find((x) => x.id === l.faction);
          return (
            <div key={i} className="chronicle-entry">
              <span className="muted tiny">{formatDate(l.date, data.content.rules.calendar.monthNames)}</span>
              <button className="link" onClick={() => l.region && onFocus(l.region)}>
                {f && <span className="chip" style={{ background: f.color }} />} {l.text}
              </button>
            </div>
          );
        })}
        {!shown.length && <p className="muted">Nic się jeszcze nie wydarzyło.</p>}
      </Module>
    </GameWindow>
  );
}

/** What calling the orders off does right now. */
function stopNote(engine: Engine, u: Unit) {
  if (u.survey) return "postęp rozpoznania przepada";
  if (engine.state.factions[u.faction].projects.some((p) => p.builder === u.id)) return "budowa zostaje anulowana, surowce wracają";
  if (u.leg && !u.leg.sea && u.leg.daysLeft === u.leg.daysTotal) return "oddział jeszcze nie ruszył i zostaje";
  return u.leg ? `dojdzie do: ${engine.cityById.get(u.leg.to)?.name ?? "końca drogi"} i stanie` : "oddział zostanie na miejscu";
}

/** How far a survey has come. */
export function SurveyBar({ unit }: { unit: Unit }) {
  if (!unit.survey) return null;
  const { daysLeft, daysTotal } = unit.survey;
  return <span className="survey-bar" role="progressbar" aria-label="Postęp rozpoznania" aria-valuemin={0} aria-valuemax={daysTotal} aria-valuenow={daysTotal - daysLeft}>
    <span style={{ width: `${(100 * (daysTotal - daysLeft)) / daysTotal}%` }} />
  </span>;
}

/** Right-click menu (as in Stellaris): the orders available for a region or a unit, with the reason when one is blocked. */
type CtxGroup = "orders" | "post" | "resources" | "districts" | "buildings";
const CTX_GROUPS: { id: CtxGroup; name: string; folded?: boolean }[] = [
  { id: "orders", name: "Rozkazy" },
  { id: "post", name: "Posterunek" },
  { id: "resources", name: "Budynki na złożach" },
  { id: "districts", name: "Dzielnice", folded: true },
  { id: "buildings", name: "Pozostałe budynki", folded: true },
];

export function ContextMenu({ data, state, engine, menu, selectedUnit, selectedUnits, onCommand, onOpenCity, onOpenOutpost, onSelectUnit, onClose }: {
  data: GameData;
  state: GameState;
  engine: Engine;
  menu: MapMenu;
  selectedUnit: number | null;
  selectedUnits: number[];
  onCommand: (c: Parameters<Engine["apply"]>[0]) => void;
  onOpenCity: (id: Id) => void;
  onOpenOutpost: (id: Id) => void;
  onSelectUnit: (id: number | null) => void;
  onClose: () => void;
}) {
  const me = state.player;
  const [toggled, setToggled] = useState<Partial<Record<CtxGroup, boolean>>>({});
  type Item = { group: CtxGroup; label: string; sub?: string; cost?: ResourceBag; days?: number; result: { ok: boolean; reason?: string; warning?: string }; run: () => void };
  const items: Item[] = [];
  let title = "";
  if (menu.unit != null) {
    const u = state.units.find((x) => x.id === menu.unit);
    if (!u) return null;
    title = u.name;
    items.push({ group: "orders", label: selectedUnit === u.id ? "Odznacz" : "Zaznacz", result: { ok: true }, run: () => onSelectUnit(selectedUnit === u.id ? null : u.id) });
    if (u.faction === me) {
      items.push({ group: "orders", label: u.survey ? "Przerwij rozpoznanie" : "Odwołaj rozkaz", sub: stopNote(engine, u), result: { ok: !!(u.route.length || u.leg || u.survey), reason: "Oddział nie ma rozkazów." }, run: () => onCommand({ type: "stop", faction: me, unit: u.id }) });
      const home = engine.homeCity(me);
      if (home) items.push({ group: "orders", label: "Wróć do stolicy", result: engine.canMove(me, u.id, home), run: () => onCommand({ type: "move", faction: me, unit: u.id, city: home }) });
    }
  } else if (menu.city) {
    const id = menu.city;
    const def = data.world.settlements.find((c) => c.id === id);
    if (!def) return null;
    const known = engine.seen(me).has(id);
    title = known ? def.name : "Nieznane miejsce";
    const cs = state.cities[id];
    const mine = cs.owner === me;
    const crossroads = engine.isCrossroads(id);
    const sel = state.units.find((x) => x.id === selectedUnit && x.faction === me);
    const builder = sel?.kind === "builder" ? sel.id : undefined;
    const scout = sel?.kind === "scout" ? sel.id : undefined;
    const caravan = sel?.kind === "settlers" ? sel.id : undefined;

    // A click on one resource site offers only what that site needs.
    const site = menu.site ? resourceSites(engine, me, id).find((entry) => entry.resource === menu.site?.resource) : undefined;
    if (menu.site) {
      if (!site) return null;
      title = [site.name, site.amount === undefined ? "" : `+${site.amount}`, site.building?.name].filter(Boolean).join(" · ");
      const building = site.building;
      if (site.status === "unexplored") {
        items.push({ group: "orders", label: "Wyślij zwiadowców", sub: "rozpoznanie złóż i anomalii w osadzie", cost: data.content.rules.survey.cost, days: data.content.rules.survey.days,
          result: engine.canSurvey(me, id, scout), run: () => onCommand({ type: "survey", faction: me, city: id, unit: scout }) });
      } else {
        if (!cs.owner) items.push({ group: "post", label: crossroads ? "Zajmij skrzyżowanie" : "Zbuduj posterunek", sub: "budowniczowie podejdą do osady", cost: engine.outpostCost(me, id), days: data.content.rules.outpost.days,
          result: engine.canClaim(me, id, builder, true), run: () => onCommand({ type: "claim", faction: me, city: id, unit: builder, enqueue: true }) });
        if (building && (!cs.owner || mine)) {
          const built = cs.buildings.includes(building.id);
          const next = built ? engine.buildingUpgrade(id, building) : null;
          items.push({ group: "resources", label: `${built ? "Ulepsz" : "Zbuduj"}: ${building.name}`,
            sub: site.status === "working" || site.status === "underway" ? resourceStatus[site.status] : "budowniczowie podejdą do miejsca pracy",
            cost: next?.cost ?? (built ? undefined : building.cost), days: next?.days ?? (built ? undefined : engine.buildDays(id, building.days)),
            result: built ? engine.canUpgradeBuilding(me, id, building.id, builder, true) : engine.canBuild(me, id, building.id, builder, undefined, true),
            run: () => onCommand({ type: built ? "upgradeBuilding" : "build", faction: me, city: id, building: building.id, unit: builder, enqueue: true }) });
        }
      }
    }

    // Orders for the chosen parties.
    if (menu.here) items.push({ group: "orders", label: "Idź w to miejsce", sub: "ustaw oddział tam, gdzie klikasz", result: { ok: true }, run: menu.here });
    if (menu.site) {
      // nothing more for a site
    } else if (selectedUnits.length > 1) {
      // Units standing here have nowhere to be sent.
      if (!menu.here || selectedUnits.some((unit) => state.units.find((x) => x.id === unit)?.at !== id))
      {
        // Scouts, builders and caravans add the march to their orders; armies drop what they had and go.
        const civil = selectedUnits.every((unit) => state.units.find((x) => x.id === unit)?.kind !== "army");
        items.push({ group: "orders", label: `Wyślij tutaj zaznaczone oddziały (${selectedUnits.length})`, result: engine.canMoveGroup(me, selectedUnits, id),
          run: () => civil ? selectedUnits.forEach((unit) => onCommand({ type: "move", faction: me, unit, city: id, queue: true })) : onCommand({ type: "moveGroup", faction: me, units: selectedUnits, city: id }) });
      }
    } else if (sel) {
      const flies = engine.naval.flies(me);
      if ((flies || (engine.harbor(id) && engine.harbor(sel.at))) && sel.at !== id && !sel.leg) {
        const way = engine.naval.crossing(me, sel.id, id);
        items.push({ group: "orders", label: flies ? "Przeleć sterowcem" : "Przepraw się morzem", sub: way.ok ? `${way.days} dni, ${flies ? "sterowce" : "statki"} transportowe: ${way.need}` : undefined, result: way, run: () => onCommand({ type: "sail", faction: me, unit: sel.id, city: id }) });
      }
      const queue = sel.kind !== "army";
      if (!menu.here || sel.at !== id || sel.leg) items.push({ group: "orders", label: "Idź tutaj", sub: engine.portals.describe(sel, id), result: engine.canMove(me, sel.id, id, queue), run: () => onCommand({ type: "move", faction: me, unit: sel.id, city: id, queue }) });
    }
    if (!menu.site && (scout != null || !sel) && !engine.isSurveyed(me, id))
      // A picked scout party offers its own work first.
      items[scout != null ? "unshift" : "push"]({ group: "orders", label: scout != null ? "Zbadaj" : "Wyślij zwiadowców", sub: "rozpoznanie złóż i anomalii", cost: data.content.rules.survey.cost, days: data.content.rules.survey.days,
        result: known ? engine.canSurvey(me, id, scout) : { ok: false, reason: "Miejsce poza zasięgiem." }, run: () => onCommand({ type: "survey", faction: me, city: id, unit: scout }) });
    if (!menu.site && sel && (sel.route.length || sel.leg || sel.survey || sel.after))
      items.push({ group: "orders", label: sel.survey ? "Przerwij rozpoznanie" : "Odwołaj rozkaz", sub: `${sel.name}: ${stopNote(engine, sel)}`, result: { ok: true }, run: () => onCommand({ type: "stop", faction: me, unit: sel.id }) });

    // Settling: the caravan goes there and founds the town or village.
    if (!menu.site && mine && !scout && engine.unsettled(id) && (!sel || caravan != null))
      items[caravan != null ? "unshift" : "push"]({ group: caravan != null ? "orders" : "post", label: "Zasiedl teren", sub: "karawana osadników założy tu osadę",
        result: engine.canSettle(me, id, caravan), run: () => onCommand({ type: "settle", faction: me, city: id, unit: caravan }) });
    // The outpost.
    if (menu.site) {
      // offered above
    } else if (mine) {
      if (!sel && state.cities[id].buildings.includes(engine.races.building(me, "barracks")))
        items.push({ group: "post", label: "Zbierz karawanę osadników", sub: "wyruszy stąd, by zasiedlić posterunek", cost: data.content.rules.settlers.cost, days: engine.settlersDays(id),
          result: engine.canRecruitSettlers(me, id), run: () => onCommand({ type: "settlers", faction: me, city: id }) });
      items.push({ group: "post", label: "Otwórz posterunek", sub: "umocnienia, moduły i werbunek", result: { ok: true }, run: () => onOpenOutpost(id) });
      const next = data.content.rules.outpostLevels.find((level) => level.level === cs.level + 1);
      if (next && !crossroads) items.push({ group: "post", label: `Rozbuduj: ${engine.races.outpostName(me, next.level)}`, cost: next.upgradeCost, days: engine.buildDays(id, next.upgradeDays),
        result: engine.canUpgrade(me, id, builder, true), run: () => onCommand({ type: "upgrade", faction: me, city: id, unit: builder, enqueue: true }) });
    } else if (!cs.owner && !scout && caravan == null) {
      items.push({ group: "post", label: crossroads ? "Zajmij skrzyżowanie" : "Zbuduj posterunek", sub: "budowniczowie ruszą na miejsce", cost: engine.outpostCost(me, id), days: data.content.rules.outpost.days,
        result: engine.canClaim(me, id, builder, true), run: () => onCommand({ type: "claim", faction: me, city: id, unit: builder, enqueue: true }) });
    }

    // Construction: what a builder can raise here, the deposits first.
    if (!menu.site && !scout && caravan == null && (mine || (!cs.owner && engine.isSurveyed(me, id)))) {
      for (const b of engine.availableBuildings(me, id)) {
        const built = cs.buildings.includes(b.id);
        const next = built ? engine.buildingUpgrade(id, b) : null;
        if (built && !next) continue;
        items.push({
          group: b.resource ? "resources" : b.district ? "districts" : "buildings",
          label: `${built ? "Ulepsz" : "Zbuduj"}: ${b.name}`,
          sub: b.resource ? `złoże +${engine.deposits(id).find((d) => d.resource === b.resource)?.amount ?? 0}` : b.description,
          cost: next?.cost ?? b.cost, days: next?.days ?? engine.buildDays(id, b.days),
          result: built ? engine.canUpgradeBuilding(me, id, b.id, builder, true) : engine.canBuild(me, id, b.id, builder, undefined, true),
          run: () => onCommand(built ? { type: "upgradeBuilding", faction: me, city: id, building: b.id, unit: builder, enqueue: true }
            : { type: "build", faction: me, city: id, building: b.id, unit: builder, enqueue: true }),
        });
      }
      // As with Stellaris mining stations: every free deposit of the subregion in one order.
      const all = data.world.settlements.filter((s) => s.region === def.region && state.cities[s.id]?.owner === me).flatMap((s) =>
        engine.availableBuildings(me, s.id).filter((b) => {
          if (!b.resource || state.cities[s.id].buildings.includes(b.id)) return false;
          // Money is checked last, so a lack of it alone still counts the deposit into the total.
          const check = engine.canBuild(me, s.id, b.id, builder, undefined, true);
          return check.ok || check.reason === "Brak zasobów.";
        })
          .map((b) => ({ city: s.id, building: b })));
      if (all.length > 1) {
        const cost: Record<Id, number> = {};
        for (const { building } of all) addBag(cost, building.cost);
        items.unshift({ group: "resources", label: `Zbuduj wszystkie (${all.length})`, sub: "cały podregion, po kolei", cost,
          result: canAfford(state.factions[me].resources, cost) ? { ok: true } : { ok: false, reason: "Brak zasobów na wszystkie naraz." },
          run: () => all.forEach(({ city, building }) => onCommand({ type: "build", faction: me, city, building: building.id, unit: builder, enqueue: true })) });
      }
    }
    items.push({ group: "post", label: "Panel miejsca", result: { ok: true }, run: () => onOpenCity(id) });
  }
  const left = Math.max(4, Math.min(menu.x, window.innerWidth - 310));
  return (
    <>
      <div className="ctx-backdrop" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())} />
      <div className="ctx wframe" style={{ left }} ref={(el) => {
        // Opens at the pointer, moved up as far as the whole list needs.
        if (el) el.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - el.offsetHeight - 8))}px`;
      }}>
        <div className="titlebar">{title}</div>
        <div className="ctx-scroll">
          {CTX_GROUPS.map((group) => {
            const list = items.filter((it) => it.group === group.id);
            if (!list.length) return null;
            const open = toggled[group.id] ?? !group.folded;
            return (
              <section key={group.id}>
                <button type="button" className="ctx-group" aria-expanded={open} onClick={() => setToggled({ ...toggled, [group.id]: !open })}>
                  <span>{open ? "▾" : "▸"} {group.name}</span><span>{list.length}</span>
                </button>
                {open && list.map((it) => (
                  <button key={it.label} className="ctx-item" disabled={!it.result.ok} title={it.result.reason} onClick={() => (it.run(), onClose())}>
                    <span>{it.label}</span>
                    {(it.cost || it.days != null) && <span className="ctx-price">
                      {it.cost && <Cost bag={it.cost} data={data} have={state.factions[me].resources} />}
                      {it.days != null && <span className="muted">{it.days} dni</span>}
                    </span>}
                    {(it.sub || (!it.result.ok && it.result.reason)) && <span className="tiny muted">{!it.result.ok ? it.result.reason : it.sub}</span>}
                    {it.result.ok && it.result.warning && <span className="tiny ctx-warning">{it.result.warning}</span>}
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** What an old portal is waiting for, or where it leads. */
export function PortalStatus({ engine, city }: { engine: Engine; city: Id }) {
  const me = engine.state.player, { portals } = engine;
  const obstacle = portals.obstacle(me, city);
  if (obstacle) return <div className="tiny">Portal · {obstacle}</div>;
  const name = (id: Id) => engine.cityById.get(id)?.name ?? id;
  const links = portals.links(me, city);
  return <div className="tiny">Portal działa · {links.length ? `prowadzi do: ${links.map((to) => `${name(to)} (${portals.days(city, to)} dn.)`).join(", ")}` : "czeka na drugi działający portal, Twój albo sojusznika."}</div>;
}

/** The selected party's panel in the corner, like a ship's in Stellaris: who leads it, where it is, what it can do. */
export function UnitPanel({ data, state, engine, unit, onCommand, onClose, local }: { data: GameData; state: GameState; engine: Engine; unit: number; /** A location map is open. */ local?: boolean; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; onClose: () => void }) {
  const u = state.units.find((x) => x.id === unit);
  if (!u) return null;
  const me = state.player;
  const mine = u.faction === me;
  const color = data.scenario.factions.find((f) => f.id === u.faction)?.color ?? "#888";
  const here = data.world.settlements.find((c) => c.id === u.at);
  const dest = data.world.settlements.find((c) => c.id === (u.route.at(-1) ?? u.leg?.to));
  const leader = state.factions[u.faction].leaders.find((l) => l.id === u.leader);
  const occ = engine.war.occupation(u.id);
  const status = u.survey ? `rozpoznaje: ${here?.name}, ${u.survey.daysTotal - u.survey.daysLeft}/${u.survey.daysTotal} dni` : u.kind === "scout" && mine && engine.delves.of(me) ? partyStatus(engine, u) : (mine ? builderStatus(data, state, u) : undefined) ?? engine.raids.busy(u) ?? (dest ? `w drodze do: ${dest.name} (${engine.travelDaysRemaining(u)} dn.)` : occ ? `zajmuje ${here?.name}: ${occ.daysTotal - occ.daysLeft}/${occ.daysTotal} dni` : `postój: ${here?.name}`);
  const cs = state.cities[u.at];
  const standing = !u.leg && !u.route.length;
  type Act = { label: string; sub?: string; res: { ok: boolean; reason?: string }; run: () => void };
  const acts: Act[] = [];
  if (mine) {
    if (u.kind === "settlers" && standing && here)
      acts.push({ label: `Zasiedl teren: ${here.name}`, sub: "karawana zostaje i zakłada osadę", res: engine.canSettle(me, u.at, u.id), run: () => onCommand({ type: "settle", faction: me, city: u.at, unit: u.id }) });
    if (u.kind === "builder" && standing && cs && here) {
      const crossroads = engine.isCrossroads(u.at);
      if (!cs.owner) acts.push({ label: crossroads ? "Zajmij skrzyżowanie" : `Załóż posterunek: ${here.name}`, sub: "wymaga rozpoznania i drogi", res: engine.canClaim(me, u.at, u.id, true), run: () => onCommand({ type: "claim", faction: me, city: u.at, unit: u.id, enqueue: true }) });
      if (cs.owner === me) {
        if (!crossroads) acts.push({ label: "Rozbuduj posterunek", res: engine.canUpgrade(me, u.at, u.id, true), run: () => onCommand({ type: "upgrade", faction: me, city: u.at, unit: u.id, enqueue: true }) });
        for (const b of engine.availableBuildings(me, u.at)) {
          if (cs.buildings.includes(b.id)) continue;
          const res = engine.canBuild(me, u.at, b.id, u.id, undefined, true);
          if (!b.trains && res.reason === "Tu nie ma takiego złoża.") continue;
          acts.push({ label: `Zbuduj: ${b.name}`, sub: crossroads ? "fortyfikacje" : b.trains ? (b.trains === "scout" ? "werbunek zwiadowców" : "werbunek budowniczych") : b.portal ? "budzi stary portal" : "na złożu", res, run: () => onCommand({ type: "build", faction: me, city: u.at, building: b.id, unit: u.id, enqueue: true }) });
        }
      }
    }
    if (u.kind === "army" && standing && cs?.owner && cs.owner !== me && !engine.war.occupation(u.id)) {
      acts.push({ label: `Zajmij miasto: ${here?.name ?? ""}`, sub: `${engine.war.occupyDays(u.at, u)} dni postoju, bez wrogich oddziałów w mieście`, res: engine.war.canOccupy(me, u.id), run: () => onCommand({ type: "occupy", faction: me, unit: u.id }) });
    }
    if (u.kind === "scout" && standing && !u.survey && here && !engine.isSurveyed(me, u.at))
      acts.push({ label: `Rozpoznaj: ${here.name}`, res: engine.canSurvey(me, u.at, u.id), run: () => onCommand({ type: "survey", faction: me, city: u.at, unit: u.id }) });
    if (!u.leg?.sea && (u.route.length || u.leg || u.survey || u.after)) acts.push({ label: u.survey ? "Przerwij rozpoznanie" : "Odwołaj rozkaz", sub: stopNote(engine, u), res: { ok: true }, run: () => onCommand({ type: "stop", faction: me, unit: u.id }) });
    if (u.leg && !u.leg.sea && u.leg.daysLeft < u.leg.daysTotal) {
      const back = u.leg.from;
      acts.push({ label: `Zawróć: ${engine.cityById.get(back)?.name ?? ""}`, res: engine.canMove(me, u.id, back), run: () => onCommand({ type: "move", faction: me, unit: u.id, city: back }) });
    }
    const work = u.kind === "builder" ? state.factions[me].projects.find((p) => p.builder === u.id) : undefined;
    if (work) acts.push({ label: "Odwołaj budowę", sub: "surowce wracają", res: { ok: true }, run: () => onCommand({ type: "cancel", faction: me, project: work.id }) });
    const queued = u.kind === "builder" ? state.factions[me].projects.filter((p) => p.queuedFor === u.id) : [];
    queued.forEach((p, i) => acts.push({ label: `Usuń z kolejki ${i + 1}: ${workName(data, p)}`, sub: "surowce wracają", res: { ok: true }, run: () => onCommand({ type: "cancel", faction: me, project: p.id }) }));
    const home = engine.homeCity(me);
    const queue = u.kind !== "army";
    if (home) acts.push({ label: "Wróć do stolicy", res: engine.canMove(me, u.id, home, queue), run: () => onCommand({ type: "move", faction: me, unit: u.id, city: home, queue }) });
  }
  return (
    <div className="unitpanel wframe">
      <div className="titlebar">{u.kind === "army" || u.kind === "raiders" ? u.name : u.kind === "scout" ? "Zwiadowcy" : u.kind === "settlers" ? "Osadnicy" : "Budowniczowie"}</div>
      <div className="up-head">
        {u.kind === "army" ? <ArmyPortrait className="up-portrait" companies={engine.armyCompanies(u)} /> :
          leader ? <HeroPortrait className="up-portrait" leader={leader} year={state.date.year} /> :
            <img className="up-portrait" src={(unitIconTexture(u.kind, color).image as HTMLCanvasElement).toDataURL()} alt="" />}
        <div>
          <b>{leader ? leader.name : u.kind === "builder" ? "Brygada budowlana" : u.name}</b>
          <div className="muted tiny">{u.kind === "raiders" ? `banda bandytów · moc ${formatPower(u.raid?.strength ?? 0)}${u.raid?.back ? " · wraca z łupem" : ""}` : u.kind === "army" ? `${engine.armyStrength(u)} żołnierzy · moc ${formatPower(engine.armyPower(u))}` : u.kind === "scout" ? (leader ? "przywódca zwiadowców" : "bez przywódcy") : u.kind === "settlers" ? "wyślij ją do posterunku na niezasiedlonym terenie" : "nie potrzebują przywódcy"}</div>
          <div className="tiny">{status}</div>
          <SurveyBar unit={u} />
        </div>
      </div>
      <p className="muted tiny up-hint">{local && standing && u.kind !== "settlers" ? (u.kind === "army" ? "Prawy klik na mapie: idź w to miejsce. Alt pokazuje rozkazy kampanii." : "Prawy klik na mapie: lista tego, co mogą zrobić.") : u.kind === "scout" ? "Prawy klik: lista rozkazów. Shift dodaje marsz do kolejki." : u.kind === "settlers" ? "Prawy klik na posterunku: lista rozkazów." : u.kind === "army" ? "Prawy klik: marsz. Shift dodaje do kolejki, Alt pokazuje listę." : "Prawy klik: lista rozkazów. Budowy tu, gdzie stoją:"}</p>
      <div className="up-acts">
        {acts.map((a) => (
          <button key={a.label} className="ctx-item" disabled={!a.res.ok} title={a.res.reason} onClick={a.run}>
            <span>{a.label}</span>
            {(a.sub || (!a.res.ok && a.res.reason)) && <span className="tiny muted">{!a.res.ok ? a.res.reason : a.sub}</span>}
          </button>
        ))}
        {mine && standing && (engine.harbor(u.at) || engine.naval.flies(me)) && u.kind !== "raiders" && <SeaCrossing key={`${u.id}:${u.at}`} engine={engine} unit={u.id} at={u.at} onCommand={onCommand} />}
        <button className="ctx-item" onClick={onClose}><span>Odznacz (Esc)</span></button>
      </div>
    </div>
  );
}

/** Crossing from where a party stands: pick the other end, see the days, set off. Airships leave from anywhere. */
function SeaCrossing({ engine, unit, at, onCommand }: { engine: Engine; unit: number; at: Id; onCommand: (c: Parameters<Engine["apply"]>[0]) => void }) {
  const me = engine.state.player;
  const [to, setTo] = useState("");
  const from = engine.cityById.get(at)!.pos;
  const flies = engine.naval.flies(me);
  // Airships also land in any town; the list keeps to ports and own towns, the rest is a right click away.
  const ends = new Set([...Object.keys(engine.content.naval?.harbors ?? {}), ...(flies ? engine.owned(me) : [])]);
  const ports = [...ends].filter((id) => id !== at && engine.cityById.has(id))
    .map((id) => { const c = engine.cityById.get(id)!; return { id, name: c.name, own: engine.ownerOf(id) === me, d: Math.hypot(c.pos[0] - from[0], c.pos[1] - from[1]) }; })
    .sort((a, b) => Number(b.own) - Number(a.own) || a.d - b.d);
  // The course is looked up on the sea chart, so only for the chosen port and only when something about it changes.
  const lent = engine.naval.portsOf(me).map((c) => JSON.stringify(engine.naval.port(c).ships)).join();
  const way = useMemo(() => (to ? engine.naval.crossing(me, unit, to) : undefined), [to, unit, me, lent]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="up-sea">
      <label>{flies ? "Przeleć sterowcem do" : "Przepraw morzem do"}<select value={to} onChange={(e) => setTo(e.currentTarget.value)}>
        <option value="">{flies ? "wybierz cel" : "wybierz port"}</option>
        {ports.map((p) => <option key={p.id} value={p.id}>{p.name}{p.own ? " (Twój)" : ""}</option>)}
      </select></label>
      {way && <button className="ctx-item" disabled={!way.ok} title={way.reason} onClick={() => onCommand({ type: "sail", faction: me, unit, city: to })}>
        <span>Wejść na pokład</span><span className="tiny muted">{way.ok ? `${way.days} dni, ${flies ? "sterowce" : "statki"} transportowe: ${way.need}` : way.reason}</span>
        {way.warning && <span className="tiny neg">{way.warning}</span>}
      </button>}
    </div>
  );
}
