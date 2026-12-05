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
  claim: "wydajność zakładania posterunków",
};

function describeEffect(effect: ResearchEffect, data: GameData): string {
  if (effect.kind === "building") return "Odblokowanie · " + (data.content.buildings.find((b) => b.id === effect.id)?.name ?? effect.id);
  if (effect.kind === "unit") return "Odblokowanie wojskowe M3 · " + effect.name;
  const [type, id] = effect.target.split(":");
  const label = bonusLabels[type] ?? (type === "yield"
    ? "produkcja · " + (data.content.resources.find((r) => r.id === id)?.name ?? id)
    : "tempo badań · " + (RESEARCH_FIELDS[id as ResearchField]?.name ?? id));
  return "+" + Math.round(effect.amount * 100) + "% · " + label;
}

const amount = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

export function ResearchPanel({ data, engine, onCommand, onClose }: {
  data: GameData;
  engine: Engine;
  onCommand: (command: Command) => void;
  onClose: () => void;
}) {
  const [area, setArea] = useState<ResearchField>("magic");
  const [selectedId, setSelectedId] = useState<Id>();
  const [query, setQuery] = useState("");
  const [onlyChoices, setOnlyChoices] = useState(false);
  const faction = engine.state.factions[engine.state.player];
  const rules = engine.research.data;
  const technologies = useMemo(() => rules?.technologies.filter((tech) => tech.field === area) ?? [], [area, rules]);
  if (!faction.research || !rules) return null;
  const state = faction.research;
  const field = RESEARCH_FIELDS[area];
  const slot = state.slots[area];
  const active = slot.active ? engine.research.byId.get(slot.active) : undefined;
  const choices = engine.research.options(faction, area);
  const offered = new Set(choices.map((tech) => tech.id));
  const completed = new Set(state.completed);
  const chosen = selectedId ? engine.research.byId.get(selectedId) : undefined;
  const selected = chosen?.field === area ? chosen : active ?? choices[0] ?? technologies[0];
  const known = technologies.filter((tech) => completed.has(tech.id)).length;
  const term = query.trim().toLocaleLowerCase("en");
  const matches = term || onlyChoices ? new Set(technologies.filter((tech) => (!onlyChoices || offered.has(tech.id))
    && (tech.name + " " + tech.branch).toLocaleLowerCase("en").includes(term)).map((tech) => tech.id)) : undefined;

  function status(id: Id): NodeStatus {
    if (completed.has(id)) return "complete";
    if (id === slot.active) return "active";
    return offered.has(id) ? "ready" : "locked";
  }

  function focus(id: Id) {
    const tech = engine.research.byId.get(id);
    if (!tech) return;
    setArea(tech.field);
    setSelectedId(id);
  }

  const research = (technology: Id | null) => onCommand({ type: "research", faction: faction.id, field: area, technology });

  function prerequisites(ids: Id[]) {
    return <ul className="research-prerequisites">
      {ids.map((id) => <li key={id}>
        <button type="button" onClick={() => focus(id)}>
          <span aria-hidden="true">{completed.has(id) ? "✓" : "◇"}</span>
          {engine.research.byId.get(id)?.name ?? id}
        </button>
      </li>)}
    </ul>;
  }

  function detail(tech: TechnologyDef) {
    const phase = status(tech.id);
    const progress = slot.progress[tech.id] ?? 0;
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
          <ul>{tech.effects.map((effect, index) => <li key={index}>{describeEffect(effect, data)}</li>)}</ul>
        </section>
        {(tech.tier > 1 || !!tech.requires?.length || !!tech.requiresAny?.length || tech.discoveryOnly) && (
          <section>
            <h4>Wymagania</h4>
            {tech.tier > 1 && <p>Poziom {researchTiers[tech.tier - 2]} · {earlier} / {rules!.previousTier} ukończonych badań</p>}
            {tech.requires?.length ? prerequisites(tech.requires) : null}
            {tech.requiresAny?.length ? <><p>Jedno z poniższych badań</p>{prerequisites(tech.requiresAny)}</> : null}
            {tech.discoveryOnly && <p>Karta z odkrycia terenowego.</p>}
          </section>
        )}
        <div className="research-detail-cost">
          <Icon name={field.icon} size={16} color={field.color} />
          <span>{progress > 0 ? amount(progress) + " / " : ""}{tech.cost} pkt</span>
        </div>
        {phase === "ready" && <button className="research-action" type="button" onClick={() => research(tech.id)}>{progress ? "Wznów badanie" : "Rozpocznij badanie"}</button>}
        {phase === "locked" && <p className="research-detail-note">Karta nie jest w bieżącym zestawie propozycji.</p>}
      </>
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
            <button type="button" aria-pressed={id === area} key={id} onClick={() => { setArea(id); setSelectedId(undefined); }}>
              <span className="research-field-emblem"><Icon name={item.icon} size={19} color={item.color} /></span>
              <span><b>{item.name}</b><small>{amount(faction.resources[item.resource] ?? 0)} pkt · +{amount(faction.income[item.resource] ?? 0)}/mies.</small></span>
            </button>
          );
        })}
      </nav>
      <div className="research-tools">
        <div className="research-offers" aria-label="Propozycje">
          <span>Propozycje</span>
          {choices.length ? choices.map((tech) => (
            <button type="button" key={tech.id} aria-pressed={tech.id === selected?.id} onClick={() => focus(tech.id)}>{tech.name}</button>
          )) : <span className="muted">Brak kart</span>}
        </div>
        <div className="research-filters">
          <button type="button" aria-pressed={onlyChoices} onClick={() => setOnlyChoices(!onlyChoices)}>Dostępne</button>
          <input aria-label="Szukaj technologii" placeholder="Szukaj technologii" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        </div>
      </div>
      <div className="research-workspace">
        <div className={"research-board research-board-" + area}>
          {matches && <p className="research-result" role="status">{matches.size ? "Pasujące węzły · " + matches.size : "Brak pasujących technologii"}</p>}
          <ResearchGraph technologies={technologies} selected={selected?.id} matches={matches} status={status} onSelect={focus} />
        </div>
        <section className="research-detail parchment" aria-label="Szczegóły technologii">
          {selected ? detail(selected) : <p>Brak danych technologii.</p>}
          <div className="research-current">
            <h4>Aktywne badanie</h4>
            {active ? <>
              <button type="button" className="research-current-link" onClick={() => focus(active.id)}>{active.name}</button>
              <progress aria-label="Postęp badania" value={slot.progress[active.id] ?? 0} max={active.cost} />
              <span>{amount(slot.progress[active.id] ?? 0)} / {active.cost} pkt</span>
              <button type="button" className="research-action" onClick={() => research(null)}>Wstrzymaj</button>
            </> : <p>Brak aktywnego badania.</p>}
          </div>
        </section>
      </div>
      <footer className="research-foot">
        <span><i className="research-legend-ready" /> Dostępna</span>
        <span><i className="research-legend-active" /> W toku</span>
        <span><i className="research-legend-complete" /> Ukończona</span>
        <span><i className="research-legend-locked" /> Zamknięta</span>
        <span className="research-count">{known} / {technologies.length} ukończonych</span>
      </footer>
    </aside>
  );
}
