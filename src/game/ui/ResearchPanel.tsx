import { useState } from "react";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchEffect, type ResearchField, type TechnologyDef } from "../../core/data/research";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Icon } from "./Icon";

const bonusLabels: Record<string, string> = {
  housing: "pojemność mieszkań",
  growth: "tempo wzrostu ludności",
  construction: "tempo budowy",
  training: "tempo werbunku",
  claim: "wydajność zakładania posterunków",
};

function describeEffect(effect: ResearchEffect, data: GameData): string {
  if (effect.kind === "building") return `Odblokowuje budynek: ${data.content.buildings.find((b) => b.id === effect.id)?.name ?? effect.id}`;
  if (effect.kind === "unit") return `Odblokowanie wojskowe M3: ${effect.name}`;
  const [type, id] = effect.target.split(":");
  const label = bonusLabels[type] ?? (type === "yield"
    ? `produkcja · ${data.content.resources.find((r) => r.id === id)?.name ?? id}`
    : `tempo badań · ${RESEARCH_FIELDS[id as ResearchField]?.name ?? id}`);
  return `+${Math.round(effect.amount * 100)}% · ${label}`;
}

const amount = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 1 });
const tiers = ["I", "II", "III", "IV", "V"];

const artworkOrder: Record<ResearchField, string[]> = {
  magic: ["arcana", "wards", "runes", "light", "alchemy", "enchanting", "battle", "passages", "anomalies", "cleansing"],
  engineering: ["farming", "forestry", "mining", "metallurgy", "building", "industry", "roads", "forts", "siege", "sailing"],
  society: ["administration", "colonies", "education", "health", "trade", "law", "military", "diplomacy", "culture", "chronicles"],
};

function ResearchArtwork({ technology }: { technology: TechnologyDef }) {
  const index = artworkOrder[technology.field].indexOf(technology.id.split(".")[1]);
  if (index < 0) return <div className="research-art research-art-fallback" aria-hidden="true"><Icon name={RESEARCH_FIELDS[technology.field].icon} /></div>;
  return <div className="research-art" aria-hidden="true">
    <span style={{
      backgroundImage: `url(${import.meta.env.BASE_URL}art/research-${technology.field}.jpg)`,
      backgroundPosition: `${index % 5 * 25}% ${Math.floor(index / 5) * 100}%`,
    }} />
  </div>;
}

export function ResearchPanel({ data, engine, onCommand, onClose }: {
  data: GameData;
  engine: Engine;
  onCommand: (command: Command) => void;
  onClose: () => void;
}) {
  const [area, setArea] = useState<ResearchField>("magic");
  const [catalogue, setCatalogue] = useState(false);
  const [tier, setTier] = useState(0);
  const [query, setQuery] = useState("");
  const faction = engine.state.factions[engine.state.player];
  const rules = engine.research.data;
  if (!faction.research || !rules) return null;
  const state = faction.research;
  const field = RESEARCH_FIELDS[area];
  const slot = state.slots[area];
  const project = slot.active && engine.research.byId.get(slot.active);
  const progress = project ? slot.progress[project.id] ?? 0 : 0;
  const choices = engine.research.options(faction, area);
  const eligible = new Set(choices.map((tech) => tech.id));
  const completed = new Set(state.completed);
  const known = state.completed.filter((id) => engine.research.byId.get(id)?.field === area).length;
  const filter = query.trim().toLocaleLowerCase("pl");
  const cards = catalogue
    ? rules.technologies.filter((tech) => tech.field === area && (!tier || tech.tier === tier)
      && `${tech.name} ${tech.branch}`.toLocaleLowerCase("pl").includes(filter))
    : choices;
  const completedByTier = tiers.map((_, index) => state.completed.filter((id) => {
    const technology = engine.research.byId.get(id);
    return technology?.field === area && technology.tier === index + 1;
  }).length);
  const names = (ids: Id[]) => ids.map((id) => engine.research.byId.get(id)?.name ?? id).join(", ");
  const select = (technology: Id | null) => onCommand({ type: "research", faction: faction.id, field: area, technology });

  function card(tech: TechnologyDef) {
    const active = project && project.id === tech.id;
    const done = completed.has(tech.id);
    const partial = slot.progress[tech.id] ?? 0;
    return (
      <article className={`research-card${active ? " research-card-active" : ""}`} key={tech.id}>
        <div className="research-card-title">
          <ResearchArtwork technology={tech} />
          <div>
            <div className="research-card-meta"><span>{tech.branch}</span><b>Poziom {tiers[tech.tier - 1]}</b></div>
            <h4>{tech.name}</h4>
          </div>
        </div>
        <ul>{tech.effects.map((effect, index) => <li key={index}>{describeEffect(effect, data)}</li>)}</ul>
        {catalogue && tech.requires?.length ? <p className="research-requirements">Wymaga {names(tech.requires)}</p> : null}
        {catalogue && tech.requiresAny?.length ? <p className="research-requirements">Wymaga jednej z kart: {names(tech.requiresAny)}</p> : null}
        <div className="research-card-footer">
          <span><Icon name={field.icon} color={field.color} size={15} /> {partial ? `${amount(partial)} / ` : ""}{tech.cost} pkt</span>
          {done ? <b>Ukończono</b> : active ? <b>W toku</b> : eligible.has(tech.id)
            ? <button className="city-button" type="button" onClick={() => select(tech.id)}>{partial ? "Wznów" : "Rozpocznij"}</button>
            : <span>{tech.discoveryOnly ? "Odkrycie terenowe" : "Poza pulą kart"}</span>}
        </div>
      </article>
    );
  }

  return (
    <aside className="research-panel" aria-label="Technologie">
      <header className="research-head">
        <h2>Technologie</h2>
        <button type="button" className="city-icon-button" aria-label="Zamknij technologie" onClick={onClose}><Icon name="close" /></button>
      </header>
      <nav className="research-areas" aria-label="Dziedziny badań">
        {RESEARCH_AREAS.map((id) => {
          const item = RESEARCH_FIELDS[id];
          return (
            <button type="button" aria-pressed={id === area} key={id} onClick={() => setArea(id)}>
              <Icon name={item.icon} size={22} color={item.color} />
              <span><b>{item.name}</b><small>{amount(faction.resources[item.resource] ?? 0)} pkt · +{amount(faction.income[item.resource] ?? 0)}/mies.</small></span>
            </button>
          );
        })}
      </nav>
      <div className="research-body">
        <section className="research-project">
          <div>
            <h3>{project ? project.name : "Brak aktywnego badania"}</h3>
            {project && <><progress aria-label="Postęp badania" value={progress} max={project.cost} /><span>{amount(progress)} / {project.cost} pkt</span></>}
          </div>
          {project && <button className="city-button" type="button" onClick={() => select(null)}>Wstrzymaj</button>}
        </section>
        <section>
          <div className="research-list-head">
            <h3>{catalogue ? "Katalog technologii" : "Dostępne karty"}</h3>
            <button className="city-button" type="button" aria-pressed={catalogue} onClick={() => setCatalogue(!catalogue)}>
              {catalogue ? "Wróć do kart" : `Katalog · ${known} ukończonych`}
            </button>
          </div>
          {catalogue && <div className="research-filters">
            <label>Szukaj <input value={query} onChange={(event) => setQuery(event.currentTarget.value)} /></label>
            <label>Poziom <select value={tier} onChange={(event) => setTier(Number(event.currentTarget.value))}>
              <option value={0}>Wszystkie</option>
              {tiers.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select></label>
          </div>}
          {!cards.length && <p>Brak kart w tym widoku.</p>}
          {!catalogue && cards.length > 0 && <div className="research-cards">{cards.map(card)}</div>}
          {catalogue && tiers.map((label, index) => {
            const entries = cards.filter((tech) => tech.tier === index + 1);
            if (!entries.length) return null;
            return <section className="research-tier" key={label}>
              <h4>Poziom {label}</h4>
              {index > 0 && completedByTier[index - 1] < rules.previousTier && (
                <p>Próg dostępu · {completedByTier[index - 1]} / {rules.previousTier} ukończonych kart poziomu {tiers[index - 1]}</p>
              )}
              <div className="research-cards">{entries.map(card)}</div>
            </section>;
          })}
        </section>
      </div>
    </aside>
  );
}
