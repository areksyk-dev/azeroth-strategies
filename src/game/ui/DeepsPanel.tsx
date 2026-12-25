import type { DeepStance } from "../../core/data/races";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { DEEP_WORKPLACE } from "../../core/sim/races";
import { Cost } from "./hud";
import { Icon } from "./Icon";

const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toLocaleString("pl-PL", { maximumFractionDigits: 1 });

export function mood(unrest: number, threshold: number) {
  if (unrest >= 85) return { name: "Góra się budzi", tone: "danger" };
  if (unrest >= 60) return { name: "Wrze", tone: "danger" };
  if (unrest >= threshold) return { name: "Niespokojnie", tone: "warn" };
  return { name: "Cisza", tone: "calm" };
}

/** The halls under a town: how deep they go, how hard they are worked, and what stirs below. */
export function DeepsPanel({ data, engine, city, onCommand }: { data: GameData; engine: Engine; city: Id; onCommand: (command: Command) => void }) {
  const me = engine.state.player;
  const faction = engine.state.factions[me];
  const races = engine.races;
  const def = races.of(me)?.deeps;
  if (!def) return null;
  const deep = races.deep(city);
  const tier = races.tier(city);
  const next = races.nextTier(me, city);
  const project = faction.projects.find((p) => p.city === city && p.kind === "delve");
  const check = next && races.canDelve(me, city);
  const places = engine.workforce(engine.regionOf(city), me).places;
  const place = places.find((p) => p.city === city && p.building === DEEP_WORKPLACE);
  const change = races.unrestChange(city);
  const state = deep && mood(deep.unrest, def.threshold);
  const pending = faction.notices?.find((n) => n.deep && n.city === city);

  return <section className="deeps">
    <h3>Głębie pod osadą</h3>
    <p className="muted">Im niżej, tym bogaciej i tym więcej tego, co nie chce być budzone. Każdy poziom dodaje też parcelę w centrum osady. Niepokój powyżej {def.threshold} sprowadza kłopoty, na które trzeba będzie odpowiedzieć.</p>
    <div className="deeps-layout">
      <ol className="deeps-shaft" aria-label="Poziomy głębi">
        {def.tiers.map((t) => {
          const status = (deep?.level ?? 0) >= t.level ? "open" : project?.level === t.level ? "digging" : next?.level === t.level ? "next" : "unknown";
          return <li key={t.level} data-status={status} data-current={deep?.level === t.level}>
            <span className="deeps-depth">{t.level}</span>
            <div>
              <b>{t.name}</b>
              <small>{status === "unknown" ? "Tam jeszcze nikt nie zszedł" : t.description}</small>
              {status !== "unknown" && <span className="deeps-yield"><Cost bag={t.output} data={data} /> · +{t.housing} miejsc · +{t.districtSlots} {t.districtSlots === 1 ? "sektor" : "sektory"}</span>}
              {status === "digging" && project && <progress aria-label={`Drążenie: ${t.name}`} max={project.daysTotal} value={project.daysTotal - project.daysLeft} />}
            </div>
          </li>;
        })}
      </ol>
      <div className="deeps-side">
        {deep && tier && state && <>
          <div className="deeps-unrest" data-tone={state.tone}>
            <h4>Niepokój <b>{Math.round(deep.unrest)}</b> / 100 <span>{state.name}</span></h4>
            <progress aria-label="Niepokój głębi" max={100} value={deep.unrest} />
            <ul>{races.unrestLines(city).map((line) => <li key={line.label}><span>{line.label}</span><b data-bad={line.amount > 0}>{signed(line.amount)}</b></li>)}
              <li className="deeps-total"><span>Zmiana w miesiącu</span><b data-bad={change > 0}>{signed(change)}</b></li></ul>
            {pending && <p className="city-blocker">{pending.title}: górnicy czekają na decyzję.</p>}
          </div>
          <h4>Tempo pracy</h4>
          <div className="deeps-stances">
            {(Object.keys(def.stances) as DeepStance[]).map((id) => {
              const s = def.stances[id];
              return <button type="button" key={id} aria-pressed={deep.stance === id} onClick={() => onCommand({ type: "deepStance", faction: me, city, stance: id })}>
                <b>{s.name}</b><small>{s.description}</small>
                <span>wydobycie ×{s.output.toLocaleString("pl-PL")} · niepokój ×{s.unrest.toLocaleString("pl-PL")}</span>
              </button>;
            })}
          </div>
          <p>Wydobycie teraz <Cost bag={races.output(city, places)} data={data} precision={1} /> / mies. · górnicy {place?.filled ?? 0} / {place?.capacity ?? tier.jobs}</p>
        </>}
        {next ? <div className="deeps-next">
          <h4>{deep ? "Zejść niżej" : "Zacząć drążyć"}: {next.name}</h4>
          {project ? <p>Budowniczowie drążą. Pozostało {project.daysLeft} dni.</p> : <>
            <p><Cost bag={next.cost} data={data} have={faction.resources} /> · {engine.buildDays(city, next.days)} dni · niepokój +{next.unrest.toLocaleString("pl-PL")} / mies.</p>
            <button type="button" className="city-button" disabled={!check?.ok} onClick={() => onCommand({ type: "deepen", faction: me, city })}><Icon name="ore" size={15} /> Drąż</button>
            {!check?.ok && <p className="city-blocker">{check?.reason}</p>}
          </>}
        </div> : <p className="city-perk">To już samo dno. Tak przynajmniej mówią mapy.</p>}
      </div>
    </div>
  </section>;
}
