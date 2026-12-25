import { allGear, gearById } from "../../core/data/armory";
import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { FLAT_BONUSES, RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchEffect, type ResearchField, type TechnologyDef } from "../../core/data/research";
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
  upkeep: "oszczędności na utrzymaniu armii",
  recovery: "uzupełnianie strat na własnej ziemi",
  experience: "doświadczenie bohaterów",
  districtSlots: "sektor dzielnic w każdej osadzie",
  favour: "stała przychylność wszystkich stanów",
  lawSlots: "miejsce na prawo",
  charter: "plony z przywilejów miejskich",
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
  if (FLAT_BONUSES.has(type)) return `+${effect.amount}${type.endsWith("Capacity") ? " pkt" : ""} · ${label}`;
  return (effect.amount < 0 ? "−" : "+") + Math.abs(Math.round(effect.amount * 100)) + "% · " + label;
}

function technologyEffects(tech: TechnologyDef, data: GameData, race: Id) {
  const labels = tech.effects.map((effect) => describeEffect(effect, data));
  for (const gear of allGear) {
    if ((gear.race ?? "human") !== race) continue;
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
  const [filter, setFilter] = useState<"" | "choices" | "race" | "breakthrough">("");
  /** All three fields on one sheet. */
  const [whole, setWhole] = useState(false);
  const faction = engine.state.factions[engine.state.player];
  const technology = (id: Id) => engine.research.technology(faction.id, id);
  const own = engine.research.technologies(faction.id);
  const race = engine.races.id(faction.id);
  const people = engine.races.of(faction.id)?.name.toLocaleLowerCase("pl");
  const [branch, setBranch] = useState(initialTechnology ? technology(initialTechnology)?.branch ?? "" : "");
  const rules = engine.research.data;
  const technologies = useMemo(() => own.filter((tech) => tech.field === area), [area, own]);
  const focusRef = useRef<(id: Id) => void>(() => undefined);
  const onSelect = useCallback((id: Id) => focusRef.current(id), []);
  const branches = useMemo(() => [...new Set(technologies.map((tech) => tech.branch))].sort(), [technologies]);
  const visibleTechnologies = useMemo(() => whole ? own : branch ? technologies.filter((tech) => tech.branch === branch) : technologies, [branch, own, technologies, whole]);
  // The tree is large: it is drawn again only when something in it changed, not on every day that passes.
  const slots = faction.research?.slots;
  const offers = RESEARCH_AREAS.flatMap((id) => engine.research.options(faction, id).map((tech) => tech.id)).join("|");
  const running = RESEARCH_AREAS.map((id) => slots?.[id].active ?? "").join("|");
  const done = faction.research?.completed.length ?? 0;
  const statuses = useMemo(() => {
    const completed = new Set(faction.research?.completed), ready = new Set(offers.split("|")), active = new Set(running.split("|"));
    return new Map(own.map((tech): [Id, NodeStatus] => [tech.id, active.has(tech.id) ? "active"
      : completed.has(tech.id) && !(tech.kind === "repeatable" && ready.has(tech.id)) ? "complete" : ready.has(tech.id) ? "ready" : "locked"]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, offers, running, done]);
  const term = query.trim().toLocaleLowerCase("en");
  const matches = useMemo(() => term || filter ? new Set(visibleTechnologies.filter((tech) =>
    (!filter || (filter === "choices" ? ["ready", "active"].includes(statuses.get(tech.id)!) : filter === "race" ? tech.race : tech.kind))
    && (!term || [tech.name, tech.branch, ...technologyEffects(tech, data, race)]
      .some((label) => label.toLocaleLowerCase("en").includes(term)))).map((tech) => tech.id)) : undefined, [data, filter, race, statuses, term, visibleTechnologies]);
  if (!faction.research || !rules) return null;
  const state = faction.research;
  const field = RESEARCH_FIELDS[area];
  const slot = state.slots[area];
  const active = slot.active ? technology(slot.active) : undefined;
  const choices = engine.research.options(faction, area);
  const drawn = new Set(slot.cards);
  const drawnChoices = choices.filter((tech) => drawn.has(tech.id));
  const extraChoices = choices.filter((tech) => !drawn.has(tech.id));
  const completed = new Set(state.completed);
  const previousTier = rules.previousTier;
  const chosen = selectedId ? technology(selectedId) : undefined;
  const selected = chosen?.field === area && (whole || !branch || chosen.branch === branch) ? chosen
    : branch ? visibleTechnologies[0] : active ?? choices[0] ?? technologies[0];
  const known = technologies.filter((tech) => completed.has(tech.id)).length;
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
  focusRef.current = focus;

  /** Who may study it, and what sets it apart from an ordinary card. */
  function badges(tech: TechnologyDef) {
    const times = state.repeats?.[tech.id] ?? 0;
    if (!tech.race && !tech.kind) return null;
    return <span className="research-badges">
      {tech.race && <span data-kind="race">Tylko {people}</span>}
      {tech.kind === "breakthrough" && <span data-kind="breakthrough">Przełom</span>}
      {tech.kind === "repeatable" && <span data-kind="repeatable">Bez końca{times ? ` · ukończono ${times}×` : ""}</span>}
    </span>;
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
    const phase = statuses.get(tech.id) ?? "locked";
    const earlier = technologies.filter((candidate) => candidate.tier === tech.tier - 1 && completed.has(candidate.id)).length;
    return (
      <>
        <div className="research-detail-heading">
          <ResearchArtwork technology={tech} />
          <div>
            <p>{tech.branch} · Poziom {researchTiers[tech.tier - 1]}</p>
            <h3>{tech.name}</h3>
            {badges(tech)}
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
          <span>{engine.research.cost(faction, tech)} pkt</span>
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
          {badges(tech)}
          <ul>{technologyEffects(tech, data, race).map((label, index) => <li key={index}>{label}</li>)}</ul>
          <div className="research-detail-cost">
            <Icon name={field.icon} size={17} color={field.color} />
            <span>{researching || progress > 0 ? amount(progress) + " / " : ""}{engine.research.cost(faction, tech)} pkt</span>
          </div>
          {researching && <progress aria-label="Postęp badania" value={progress} max={engine.research.cost(faction, tech)} />}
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
            <button type="button" aria-pressed={id === area} key={id} onClick={() => { setArea(id); setWhole(false); setBranch(""); setSelectedId(undefined); }}>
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
          <button type="button" aria-pressed={whole} onClick={() => { setWhole(!whole); setBranch(""); }}>Wszystkie dziedziny</button>
          <select aria-label="Ścieżka badawcza" value={branch} disabled={whole} onChange={(event) => {
            setBranch(event.currentTarget.value);
            setSelectedId(undefined);
          }}>
            <option value="">Wszystkie ścieżki</option>
            {branches.map((name) => <option value={name} key={name}>{name}</option>)}
          </select>
          {([["choices", "Dostępne"], ["race", `Tylko ${people ?? "nasze"}`], ["breakthrough", "Przełomy"]] as const).map(([id, label]) =>
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(filter === id ? "" : id)}>{label}</button>)}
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
          <ResearchGraph technologies={visibleTechnologies} selected={selected?.id} matches={matches} status={statuses} onSelect={onSelect} />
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
          <span><i className="research-legend-race" /> Tylko {people ?? "nasze"}</span>
          <span><i className="research-legend-breakthrough" /> Przełom</span>
        </>}
        <span className="research-count">{view === "tree" && whole ? `Całe drzewo · ${own.filter((tech) => completed.has(tech.id)).length} / ${own.length} ukończonych` : `${known} / ${technologies.length} ukończonych · całe drzewo ${own.length}`}</span>
      </footer>
    </aside>
  );
}
