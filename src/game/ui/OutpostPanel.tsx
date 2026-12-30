import { useState } from "react";
import { formatPower } from "../../core/battle/profiles";
import { settleable } from "../../core/data/settle";
import { outpostModule } from "../../core/data/starbase";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost, ProjectRow } from "./hud";
import { Recruitment } from "./Recruitment";
import { RailWindow } from "./window/Window";
import "./outpost.css";

export type View = "post" | "recruit" | "town";

/** The window of an outpost, like a Stellaris starbase: its level and power, modules and defences, and recruitment. */
export function OutpostPanel({ data, engine, city, onCommand, initialView = "post", onManage, onClose }: {
  data: GameData;
  engine: Engine;
  city: Id;
  initialView?: View;
  onCommand: (command: Command) => void;
  /** Opens the town's districts and buildings. */
  onManage: () => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>(initialView);
  const me = engine.state.player;
  const faction = engine.state.factions[me];
  const place = engine.cityById.get(city)!;
  const state = engine.state.cities[city];
  const { starbase, races } = engine;
  const slots = starbase.slots(city);
  const next = data.content.rules.outpostLevels.find((level) => level.level === state.level + 1);
  const upgrade = next && engine.canUpgrade(me, city, undefined, true);
  const power = starbase.power(city);
  const works = faction.projects.filter((p) => p.city === city && (p.kind === "module" || p.kind === "upgrade"));
  const name = races.outpostName(me, state.level);
  const parties = (["scout", "builder"] as const).map((kind) => ({
    kind,
    label: kind === "scout" ? "Zwiadowcy" : "Budowniczowie",
    home: engine.trainingCity(me, kind),
    check: engine.canRecruit(me, kind),
    queued: faction.projects.find((p) => p.kind === kind),
  }));
  return (
    <RailWindow className="leadership-panel army-panel outpost-panel" label={`Posterunek ${place.name}`} icon="castle" heading={`${name} · ${place.name}`}
      closeLabel="Zamknij posterunek" onClose={onClose} color="#2f5f8a" chosen={view} onChoose={(id) => setView(id as View)}
      rail={[
        { id: "post", icon: "castle", title: "Posterunek", note: `moduły ${slots.used}/${slots.limit}` },
        { id: "recruit", icon: "people", title: "Werbunek", note: "oddziały i drużyny" },
        { id: "town", icon: "gear", title: "Zabudowa", note: `budynki: ${state.buildings.length}` },
      ]}
      title={view === "post" ? name : view === "recruit" ? "Werbunek" : "Zabudowa"}
      stats={[
        { label: "Poziom", value: `${state.level} / ${data.content.rules.outpostLevels.length}` },
        { label: "Moc obrony", value: power ? formatPower(power) : "brak" },
        { label: "Moduły", value: `${slots.used} / ${slots.limit}`, note: slots.queued ? `+${slots.queued} w budowie` : undefined },
        { label: settleable(place) ? "Ludność" : "Załoga", value: state.pop },
      ]}>
      {view === "post" && <>
        {works.length > 0 && <section className="leadership-section">
          <h3>W budowie</h3>
          {works.map((p) => <ProjectRow key={p.id} data={data} p={p} queued={engine.isProjectQueued(me, p)}
            onCancel={() => onCommand({ type: "cancel", faction: me, project: p.id })} />)}
        </section>}
        {next && <section className="leadership-section outpost-upgrade">
          <h3>Rozbudowa: {races.outpostName(me, next.level)} (poz. {next.level})</h3>
          <p>Sektory dzielnic: +{(next.districtSlots ?? 0) - (data.content.rules.outpostLevels.find((l) => l.level === state.level)?.districtSlots ?? 0)} · jeden moduł więcej · silniejsza załoga umocnień</p>
          <p><Cost bag={next.upgradeCost} data={data} have={faction.resources} /> · {engine.buildDays(city, next.upgradeDays)} dni</p>
          <button type="button" className="city-button" disabled={!upgrade?.ok}
            onClick={() => onCommand({ type: "upgrade", faction: me, city, enqueue: true })}>Rozbuduj posterunek</button>
          {upgrade && !upgrade.ok && <small>{upgrade.reason}</small>}
        </section>}
        <section className="leadership-section">
          <h3>Zajęte miejsca</h3>
          <div className="outpost-slots">
            {Array.from({ length: slots.limit }, (_, index) => {
              const def = outpostModule(state.modules?.[index] ?? "");
              return def ? <div key={index} className={def.garrison ? "outpost-slot defence" : "outpost-slot"}>
                <b>{def.name}</b>
                <button type="button" title="Rozbierz bez zwrotu kosztów" onClick={() => onCommand({ type: "removeModule", faction: me, city, index })}>Rozbierz</button>
              </div> : <div key={index} className="outpost-slot empty">wolne</div>;
            })}
          </div>
        </section>
        <section className="leadership-section">
          <h3>Umocnienia i moduły</h3>
          <div className="leadership-grid">
            {starbase.all.map((def) => {
              const check = starbase.canBuild(me, city, def.id);
              return <article className="leadership-card parchment" key={def.id}>
                <h4>{def.name}{def.garrison && <span className="outpost-tag">obrona</span>}</h4>
                <p>{def.description}</p>
                <p><Cost bag={def.cost} data={data} have={faction.resources} /> · {def.days} dni</p>
                {Object.keys(def.upkeep).length > 0 && <p>Utrzymanie <Cost bag={def.upkeep} data={data} /> / mies.</p>}
                {def.income && <p>Dochód <Cost bag={def.income} data={data} /> / mies.</p>}
                <button type="button" className="city-button" disabled={!check.ok}
                  onClick={() => onCommand({ type: "buildModule", faction: me, city, module: def.id })}>Zbuduj</button>
                {!check.ok && <small>{check.reason}</small>}
              </article>;
            })}
          </div>
        </section>
      </>}
      {view === "recruit" && <>
        <section className="leadership-section">
          <h3>Drużyny</h3>
          <div className="leadership-grid">
            {parties.map((party) => <article className="leadership-card parchment" key={party.kind}>
              <h4>{party.label}</h4>
              <p><Cost bag={data.content.rules[party.kind].cost} data={data} have={faction.resources} />{party.home && ` · ${engine.trainingDays(party.home, party.kind)} dni`}</p>
              {party.queued ? <ProjectRow data={data} p={party.queued} onCancel={() => onCommand({ type: "cancel", faction: me, project: party.queued!.id })} />
                : party.home !== city ? <small>{party.home ? `Szkolą się w: ${engine.cityById.get(party.home)?.name}.` : `Potrzebny budynek: ${engine.trainerBuilding(me, party.kind)?.name}.`}</small>
                : <>
                  <button type="button" className="city-button" disabled={!party.check.ok}
                    onClick={() => onCommand({ type: party.kind, faction: me })}>Werbuj</button>
                  {!party.check.ok && <small>{party.check.reason}</small>}
                  {party.kind === "scout" && engine.canHire(me).ok && <button type="button" className="city-button"
                    onClick={() => onCommand({ type: "hire", faction: me })}>Zatrudnij przywódcę zwiadowców</button>}
                </>}
            </article>)}
          </div>
        </section>
        <Recruitment data={data} engine={engine} city={city} onCommand={onCommand} />
      </>}
      {view === "town" && <section className="leadership-section">
        <p>Dzielnice, budynki i surowce tego miejsca.</p>
        <ul className="outpost-buildings">{state.buildings.map((id) => <li key={id}>{engine.buildingName(id)} · poz. {engine.buildingProfile(city, id).level}</li>)}</ul>
        <button type="button" className="city-button" onClick={onManage}>Zarządzaj zabudową</button>
      </section>}
    </RailWindow>
  );
}
