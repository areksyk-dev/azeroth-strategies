import { allGear, gearById } from "../../core/data/armory";
import { useMemo, useState, type CSSProperties } from "react";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchEffect, type ResearchField, type TechnologyDef } from "../../core/data/research";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Icon } from "./Icon";
import { ResearchArtwork, ResearchGraph, researchTiers, statusNames, type NodeStatus } from "./ResearchGraph";

const bonusLabels: Record<string, string> = {
  housing: "pojemność mieszkań",
  growth: "tempo wzrostu ludności",
  construction: "tempo budowy",
  training: "tempo werbunku",
  armyCapacity: "limit dowodzenia armii",
  militaryCapacity: "limit wojskowy frakcji",
  claim: "wydajność zakładania posterunków",
  march: "tempo marszu armii",
  occupy: "tempo zajmowania osad",
  deepYield: "wydobycie z Głębi",
  deepUnrest: "niepokój Głębi",
};

function describeEffect(effect: ResearchEffect, data: GameData): string {
  if (effect.kind === "building") return "Odblokowanie · " + (data.content.buildings.find((b) => b.id === effect.id)?.name ?? effect.id);
  if (effect.kind === "unit") return "Odblokowanie werbunku · " + effect.name;
  if (effect.kind === "gear") return `Zbrojownia · ${gearById.get(effect.id)?.name ?? effect.id} ${["", "I", "II", "III"][effect.level]}`;
  const [type, id] = effect.target.split(":");
  const label = bonusLabels[type] ?? (type === "output"
    ? "wydajność · " + (data.content.buildings.find((building) => building.id === id)?.name ?? id)
    : type === "yield"
    ? "produkcja · " + (data.content.resources.find((r) => r.id === id)?.name ?? id)
    : "tempo badań · " + (RESEARCH_FIELDS[id as ResearchField]?.name ?? id));
  if (type === "armyCapacity" || type === "militaryCapacity") return `+${effect.amount} pkt · ${label}`;
  return (effect.amount < 0 ? "−" : "+") + Math.abs(Math.round(effect.amount * 100)) + "% · " + label;
}

function technologyEffects(tech: TechnologyDef, data: GameData, race: Id) {
  const labels = tech.effects.map((effect) => describeEffect(effect, data));
  for (const gear of allGear) {
    if (gear.race && gear.race !== race) continue;
    if (gear.unlock === tech.id) labels.push(`Zbrojownia · ${gear.name} I`);
    for (const [index, id] of gear.upgrades.entries()) if (id === tech.id) labels.push(`Zbrojownia · ${gear.name} ${index ? "III" : "II"}`);
  }
  return [...new Set(labels)];
}

const amount = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

export function ResearchPanel({ data, engine, initialArea = "magic", initialTechnology, onCommand, onClose }: {
  data: GameData;
  engine: Engine;
  initialArea?: ResearchField;
  initialTechnology?: Id;
  onCommand: (command: Command) => void;
  onClose: () => void;
}) {
  const [area, setArea] = useState<ResearchField>(initialArea);
  const [view, setView] = useState<"choices" | "tree">(initialTechnology ? "tree" : "choices");
  const [selectedId, setSelectedId] = useState(initialTechnology);
  const [query, setQuery] = useState("");
  const [onlyChoices, setOnlyChoices] = useState(false);
  const faction = engine.state.factions[engine.state.player];
  const technology = (id: Id) => engine.research.technology(faction.id, id);
  const own = engine.research.technologies(faction.id);
  const race = engine.races.id(faction.id);
  const [branch, setBranch] = useState(initialTechnology ? technology(initialTechnology)?.branch ?? "" : "");
  const rules = engine.research.data;
  const technologies = useMemo(() => own.filter((tech) => tech.field === area), [area, own]);
  const branches = useMemo(() => [...new Set(technologies.map((tech) => tech.branch))].sort(), [technologies]);
  const visibleTechnologies = useMemo(() => branch ? technologies.filter((tech) => tech.branch === branch) : technologies, [branch, technologies]);
  if (!faction.research || !rules) return null;
  const state = faction.research;
  const field = RESEARCH_FIELDS[area];
  const slot = state.slots[area];
  const active = slot.active ? technology(slot.active) : undefined;
  const choices = engine.research.options(faction, area);
  const drawn = new Set(slot.cards);
  const drawnChoices = choices.filter((tech) => drawn.has(tech.id));
  const extraChoices = choices.filter((tech) => !drawn.has(tech.id));
  const offered = new Set(choices.map((tech) => tech.id));
  const completed = new Set(state.completed);
  const previousTier = rules.previousTier;
  const chosen = selectedId ? technology(selectedId) : undefined;
  const selected = chosen?.field === area && (!branch || chosen.branch === branch) ? chosen
    : branch ? visibleTechnologies[0] : active ?? choices[0] ?? technologies[0];
  const known = technologies.filter((tech) => completed.has(tech.id)).length;
  const term = query.trim().toLocaleLowerCase("en");
  const matches = term || onlyChoices ? new Set(visibleTechnologies.filter((tech) => (!onlyChoices || offered.has(tech.id))
    && [tech.name, tech.branch, ...technologyEffects(tech, data, race)]
      .some((label) => label.toLocaleLowerCase("en").includes(term))).map((tech) => tech.id)) : undefined;

  function status(id: Id): NodeStatus {
    if (completed.has(id)) return "complete";
    if (id === slot.active) return "active";
    return offered.has(id) ? "ready" : "locked";
  }

  function focus(id: Id) {
    const tech = technology(id);
    if (!tech) return;
    setArea(tech.field);
    if (branch && branch !== tech.branch) {
      setBranch(tech.branch);
      setQuery("");
    }
    setSelectedId(id);
  }

  const research = (technology: Id | null) => onCommand({ type: "research", faction: faction.id, field: area, technology });

  function prerequisites(ids: Id[]) {
    return <ul className="research-prerequisites">
      {ids.map((id) => <li key={id}>
        <button type="button" onClick={() => focus(id)}>
          <span aria-hidden="true">{completed.has(id) ? "✓" : "◇"}</span>
          {technology(id)?.name ?? id}
        </button>
      </li>)}
    </ul>;
  }

  function detail(tech: TechnologyDef) {
    const phase = status(tech.id);
    const earlier = technologies.filter((candidate) => candidate.tier === tech.tier - 1 && completed.has(candidate.id)).length;
    return (
      <>
        <div className="research-detail-heading">
          <ResearchArtwork technology={tech} />
          <div>
            <p>{tech.branch} · Poziom {researchTiers[tech.tier - 1]}</p>
            <h3>{tech.name}</h3>
            <span className={"research-detail-status research-detail-" + phase}>{statusNames[phase]}</span>
          </div>
        </div>
        <section>
          <h4>Efekty</h4>
          <ul>{technologyEffects(tech, data, race).map((label, index) => <li key={index}>{label}</li>)}</ul>
        </section>
        {(tech.tier > 1 || !!tech.requires?.length || !!tech.requiresAny?.length || tech.discoveryOnly) && (
          <section>
            <h4>Wymagania</h4>
            {tech.tier > 1 && <p>Poziom {researchTiers[tech.tier - 2]} · {earlier} / {previousTier} ukończonych badań</p>}
            {tech.requires?.length ? prerequisites(tech.requires) : null}
            {tech.requiresAny?.length ? <><p>Jedno z poniższych badań</p>{prerequisites(tech.requiresAny)}</> : null}
            {tech.discoveryOnly && <p>Karta z odkrycia terenowego.</p>}
          </section>
        )}
        <div className="research-detail-cost">
          <Icon name={field.icon} size={16} color={field.color} />
          <span>{tech.cost} pkt</span>
        </div>
      </>
    );
  }

  function choiceCard(tech: TechnologyDef) {
    const progress = slot.progress[tech.id] ?? 0;
    const researching = active?.id === tech.id;
    return (
      <article className="research-choice" key={tech.id}>
        <ResearchArtwork technology={tech} />
        <div className="research-choice-body parchment">
          <p>{tech.branch} · Poziom {researchTiers[tech.tier - 1]}</p>
          <h4>{tech.name}</h4>
          <ul>{technologyEffects(tech, data, race).map((label, index) => <li key={index}>{label}</li>)}</ul>
          <div className="research-detail-cost">
            <Icon name={field.icon} size={17} color={field.color} />
            <span>{researching || progress > 0 ? amount(progress) + " / " : ""}{tech.cost} pkt</span>
          </div>
          {researching && <progress aria-label="Postęp badania" value={progress} max={tech.cost} />}
          <button type="button" className="research-action" aria-label={(researching ? "Wstrzymaj" : "Badaj") + " · " + tech.name}
            onClick={() => research(researching ? null : tech.id)}>
            {researching ? "Wstrzymaj" : progress > 0 ? "Wznów badanie" : "Rozpocznij badanie"}
          </button>
        </div>
      </article>
    );
  }

  return (
    <aside className="research-panel wframe" aria-label="Technologie" style={{ "--field-color": field.color } as CSSProperties}>
      <header className="research-head titlebar">
        <Icon name="book" color="#e2bb70" size={18} />
        <h2>Technologie</h2>
        <button type="button" className="city-icon-button" aria-label="Zamknij technologie" onClick={onClose}><Icon name="close" size={15} /></button>
      </header>
      <nav className="research-areas" aria-label="Dziedziny badań">
        {RESEARCH_AREAS.map((id) => {
          const item = RESEARCH_FIELDS[id];
          return (
            <button type="button" aria-pressed={id === area} key={id} onClick={() => { setArea(id); setBranch(""); setSelectedId(undefined); }}>
              <span className="research-field-emblem"><Icon name={item.icon} size={19} color={item.color} /></span>
              <span><b>{item.name}</b><small>{amount(faction.resources[item.resource] ?? 0)} pkt · +{amount(faction.income[item.resource] ?? 0)}/mies.</small></span>
            </button>
          );
        })}
      </nav>
      <div className="research-tools">
        <nav className="research-view" aria-label="Widok badań">
          <button type="button" aria-pressed={view === "choices"} onClick={() => setView("choices")}>Wybór badań</button>
          <button type="button" aria-pressed={view === "tree"} onClick={() => setView("tree")}>Drzewo technologii</button>
        </nav>
        {view === "tree" && <div className="research-filters">
          <select aria-label="Ścieżka badawcza" value={branch} onChange={(event) => {
            setBranch(event.currentTarget.value);
            setSelectedId(undefined);
          }}>
            <option value="">Wszystkie ścieżki</option>
            {branches.map((name) => <option value={name} key={name}>{name}</option>)}
          </select>
          <button type="button" aria-pressed={onlyChoices} onClick={() => setOnlyChoices(!onlyChoices)}>Dostępne</button>
          <input aria-label="Szukaj technologii" placeholder="Szukaj technologii" value={query} onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              const first = matches?.values().next().value;
              if (event.key === "Enter" && first) focus(first);
            }} />
        </div>}
      </div>
      {view === "choices" ? <div className={`research-board research-board-${area} research-selection`}>
        {active ? <section className="research-selection-section" aria-label="Aktywne badanie">
          <h3>Aktywne badanie</h3>
          <div className="research-choice-grid">{choiceCard(active)}</div>
        </section> : <>
          <section className="research-selection-section" aria-label="Wylosowane propozycje">
            <h3>Wybierz technologię</h3>
            {drawnChoices.length ? <div className="research-choice-grid">{drawnChoices.map(choiceCard)}</div>
              : <p>Brak nowych propozycji w tej dziedzinie.</p>}
          </section>
          {extraChoices.length > 0 && <section className="research-selection-section" aria-label="Badania dodatkowe">
            <h3>Badania dodatkowe</h3>
            <div className="research-choice-grid">{extraChoices.map(choiceCard)}</div>
          </section>}
        </>}
      </div> : <div className="research-workspace">
        <div className={"research-board research-board-" + area}>
          {matches && <p className="research-result" role="status">{matches.size ? "Pasujące węzły · " + matches.size : "Brak pasujących technologii"}</p>}
          <ResearchGraph technologies={visibleTechnologies} selected={selected?.id} matches={matches} status={status} onSelect={focus} />
        </div>
        <section className="research-detail parchment" aria-label="Szczegóły technologii">
          {selected ? detail(selected) : <p>Brak danych technologii.</p>}
        </section>
      </div>}
      <footer className="research-foot">
        {view === "tree" && <>
          <span><i className="research-legend-ready" /> Dostępna</span>
          <span><i className="research-legend-active" /> W toku</span>
          <span><i className="research-legend-complete" /> Ukończona</span>
          <span><i className="research-legend-locked" /> Zamknięta</span>
        </>}
        <span className="research-count">{known} / {technologies.length} ukończonych</span>
      </footer>
    </aside>
  );
}
