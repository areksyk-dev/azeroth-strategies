import { useState } from "react";
import { formatPower } from "../../core/battle/profiles";
import { settleable } from "../../core/data/settle";
import { moduleKind, moduleSlots, outpostModule, type ModuleKind, type OutpostModuleDef } from "../../core/data/starbase";
import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost, ProjectRow } from "./hud";
import { Icon } from "./Icon";
import { OutpostArt } from "./OutpostArt";
import { Recruitment } from "./Recruitment";
import { RailWindow } from "./window/Window";
import "./outpost.css";

export type View = "post" | "defence" | "service" | "recruit" | "town";

const TITLES: Record<View, string> = { post: "Posterunek", defence: "Platformy obronne", service: "Moduły", recruit: "Werbunek", town: "Zabudowa" };
const COLORS: Record<View, string> = { post: "#2f5f8a", defence: "#8a4a1f", service: "#3f6b45", recruit: "#6b2f3a", town: "#5a4a2f" };

/**
 * The window of an outpost, like a Stellaris starbase: an overview with the upgrade, then defence platforms,
 * service modules, recruitment and the town's buildings, each on a page of its own.
 */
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
  const levels = data.content.rules.outpostLevels;
  const level = levels.find((l) => l.level === state.level);
  const next = levels.find((l) => l.level === state.level + 1);
  const upgrade = next && engine.canUpgrade(me, city, undefined, true);
  const power = starbase.power(city);
  const projects = faction.projects.filter((p) => p.city === city && (p.kind === "module" || p.kind === "upgrade"));
  const projectKind = (module?: Id) => { const def = outpostModule(module ?? ""); return def && moduleKind(def); };
  const slots = { defence: starbase.slots(city, "defence"), service: starbase.slots(city, "service") };
  const name = races.outpostName(me, state.level);
  const parties = (["scout", "builder"] as const).map((kind) => ({
    kind,
    label: kind === "scout" ? "Zwiadowcy" : "Budowniczowie",
    home: engine.trainingCity(me, kind),
    check: engine.canRecruit(me, kind),
    queued: faction.projects.find((p) => p.kind === kind),
  }));
  const caravan = faction.projects.find((p) => p.kind === "settlers" && p.city === city);
  const works = (kind: ModuleKind) => (state.modules ?? []).flatMap((id, index) => {
    const def = outpostModule(id);
    return def && moduleKind(def) === kind ? [{ def, index }] : [];
  });

  const queue = (kind?: ModuleKind) => {
    const list = projects.filter((p) => !kind || projectKind(p.module) === kind);
    return list.length > 0 && <section className="outpost-block">
      <h3>W budowie</h3>
      {list.map((p) => <ProjectRow key={p.id} data={data} p={p} queued={engine.isProjectQueued(me, p)}
        onCancel={() => onCommand({ type: "cancel", faction: me, project: p.id })} />)}
    </section>;
  };

  /** The places of one kind as a row of tiles: what stands, what is being raised, what is free. */
  const places = (kind: ModuleKind) => {
    const built = works(kind);
    const raising = projects.filter((p) => projectKind(p.module) === kind);
    return <div className={`outpost-slots ${kind}`}>
      {built.map(({ def, index }) => <figure key={index} className="outpost-slot">
        <OutpostArt id={def.id} />
        <figcaption>{def.name}</figcaption>
        <button type="button" title="Rozbierz bez zwrotu kosztów" onClick={() => onCommand({ type: "removeModule", faction: me, city, index })}>Rozbierz</button>
      </figure>)}
      {raising.map((p) => <figure key={p.id} className="outpost-slot raising">
        <OutpostArt id={p.module!} />
        <figcaption>{outpostModule(p.module!)?.name}</figcaption>
        <small>za {p.daysLeft} dni</small>
      </figure>)}
      {Array.from({ length: Math.max(0, slots[kind].limit - built.length - raising.length) }, (_, i) =>
        <button key={`free-${i}`} type="button" className="outpost-slot free" onClick={() => setView(kind)}><b>+</b><span>wolne</span></button>)}
      {/* The places higher levels will open, each with the level that opens it. */}
      {Array.from({ length: moduleSlots(levels.length, kind) - slots[kind].limit }, (_, i) => {
        const opens = levels.find((l) => moduleSlots(l.level, kind) > slots[kind].limit + i)!.level;
        return <div key={`locked-${i}`} className="outpost-slot locked"><Icon name="lock" size={22} flat /><span>od poziomu {opens}</span></div>;
      })}
    </div>;
  };

  const card = (def: OutpostModuleDef) => {
    const check = starbase.canBuild(me, city, def.id);
    const strength = def.garrison ? starbase.modulePower(city, def.id) : 0;
    return <article className="outpost-card" key={def.id}>
      <OutpostArt id={def.id} wide />
      <div className="outpost-card-text">
        <h4>{def.name}</h4>
        <p>{def.description}</p>
        <ul className="outpost-chips">
          {strength > 0 && <li className="strong">moc +{formatPower(strength)}</li>}
          {def.siege && <li className="strong">zajmowanie +{Math.round(def.siege * 100)}%</li>}
          {def.training && <li>szkolenie o {Math.round((1 - 1 / (1 + def.training)) * 100)}% krócej</li>}
          {def.income && <li>dochód <Cost bag={def.income} data={data} /></li>}
          {Object.keys(def.upkeep).length > 0 && <li>utrzymanie <Cost bag={def.upkeep} data={data} /></li>}
          {def.unique && <li>jeden na posterunek</li>}
        </ul>
      </div>
      <footer>
        <span><Cost bag={def.cost} data={data} have={faction.resources} /> · {def.days} dni</span>
        <button type="button" className="city-button" disabled={!check.ok}
          onClick={() => onCommand({ type: "buildModule", faction: me, city, module: def.id })}>Zbuduj</button>
        {!check.ok && <small>{check.reason}</small>}
      </footer>
    </article>;
  };

  const page = (kind: ModuleKind) => <>
    <section className="outpost-block">
      <h3>{kind === "defence" ? "Stanowiska" : "Zajęte miejsca"} <em>{slots[kind].used} / {slots[kind].limit}</em></h3>
      {places(kind)}
    </section>
    {queue(kind)}
    <section className="outpost-block">
      <h3>{kind === "defence" ? "Do wzniesienia" : "Do zbudowania"}</h3>
      <div className="outpost-cards">{starbase.all.filter((def) => moduleKind(def) === kind).map(card)}</div>
    </section>
  </>;

  return (
    <RailWindow className="leadership-panel army-panel outpost-panel" label={`Posterunek ${place.name}`} icon="castle" heading={`${name} · ${place.name}`}
      closeLabel="Zamknij posterunek" onClose={onClose} color={COLORS[view]} chosen={view} onChoose={(id) => setView(id as View)}
      rail={[
        { id: "post", icon: "castle", title: "Posterunek", note: `poziom ${state.level} z ${levels.length}` },
        { id: "defence", icon: "shield", title: "Obrona", note: `platformy ${slots.defence.used}/${slots.defence.limit}` },
        { id: "service", icon: "gear", title: "Moduły", note: `${slots.service.used}/${slots.service.limit}` },
        { id: "recruit", icon: "people", title: "Werbunek", note: "oddziały i drużyny" },
        { id: "town", icon: "book", title: "Zabudowa", note: `budynki: ${state.buildings.length}` },
      ]}
      title={view === "post" ? name : TITLES[view]}
      stats={view === "defence" ? [
        { label: "Moc obrony", value: power ? formatPower(power) : "brak" },
        { label: "Platformy", value: `${slots.defence.used} / ${slots.defence.limit}`, note: slots.defence.queued ? `+${slots.defence.queued} w budowie` : undefined },
        { label: "Zajmowanie przez wroga", value: `×${starbase.siegeFactor(city).toFixed(1)}` },
      ] : view === "post" ? [
        { label: "Poziom", value: `${state.level} / ${levels.length}` },
        { label: "Moc obrony", value: power ? formatPower(power) : "brak" },
        { label: settleable(place) ? "Ludność" : "Załoga", value: state.pop },
      ] : undefined}>
      {view === "post" && <>
        <section className="outpost-block outpost-levelcard">
          <OutpostArt id="level" level={state.level} wide />
          {next ? <div>
            <h4>Następny poziom: {races.outpostName(me, next.level)}</h4>
            <ul className="outpost-chips">
              <li>dzielnice +{(next.districtSlots ?? 0) - (level?.districtSlots ?? 0)}</li>
              <li>platforma +1</li>
              <li>silniejsze załogi</li>
            </ul>
            <p><Cost bag={next.upgradeCost} data={data} have={faction.resources} /> · {engine.buildDays(city, next.upgradeDays)} dni</p>
            <button type="button" className="city-button" disabled={!upgrade?.ok}
              onClick={() => onCommand({ type: "upgrade", faction: me, city, enqueue: true })}>Rozbuduj posterunek</button>
            {upgrade && !upgrade.ok && <small> {upgrade.reason}</small>}
          </div> : <p>Najwyższy poziom posterunku.</p>}
        </section>
        {engine.unsettled(city) && <section className="outpost-block">
          <h3>Teren niezasiedlony</h3>
          <p>To sam posterunek. Ludność pojawi się, gdy dotrze tu karawana osadników (zbieraną w posterunku z koszarami).</p>
          <button type="button" className="city-button" disabled={!engine.canSettle(me, city).ok}
            onClick={() => onCommand({ type: "settle", faction: me, city })}>Wyślij karawanę osadników</button>
          {!engine.canSettle(me, city).ok && <small> {engine.canSettle(me, city).reason}</small>}
        </section>}
        {queue()}
        <section className="outpost-block defence">
          <h3>Platformy obronne <em>{slots.defence.used} / {slots.defence.limit}</em></h3>
          {places("defence")}
        </section>
        <section className="outpost-block service">
          <h3>Moduły <em>{slots.service.used} / {slots.service.limit}</em></h3>
          {places("service")}
        </section>
      </>}
      {view === "defence" && page("defence")}
      {view === "service" && page("service")}
      {view === "recruit" && <>
        <section className="outpost-block">
          <h3>Drużyny</h3>
          <div className="outpost-cards">
            {parties.map((party) => <article className="outpost-card party" key={party.kind}>
              <div className="outpost-card-text">
                <h4>{party.label}</h4>
                <p><Cost bag={data.content.rules[party.kind].cost} data={data} have={faction.resources} />{party.home && ` · ${engine.trainingDays(party.home, party.kind)} dni`}</p>
              </div>
              <footer>
                {party.queued ? <ProjectRow data={data} p={party.queued} onCancel={() => onCommand({ type: "cancel", faction: me, project: party.queued!.id })} />
                  : party.home !== city ? <small>{party.home ? `Szkolą się w: ${engine.cityById.get(party.home)?.name}.` : `Potrzebny budynek: ${engine.trainerBuilding(me, party.kind)?.name}.`}</small>
                  : <>
                    <button type="button" className="city-button" disabled={!party.check.ok}
                      onClick={() => onCommand({ type: party.kind, faction: me })}>Werbuj</button>
                    {!party.check.ok && <small>{party.check.reason}</small>}
                    {party.kind === "scout" && engine.canHire(me).ok && <button type="button" className="city-button"
                      onClick={() => onCommand({ type: "hire", faction: me })}>Zatrudnij przywódcę zwiadowców</button>}
                  </>}
              </footer>
            </article>)}
          </div>
        </section>
        <section className="outpost-block">
          <h3>Osadnicy</h3>
          <div className="outpost-cards">
            <article className="outpost-card party">
              <div className="outpost-card-text">
                <h4>Karawana osadników</h4>
                <p><Cost bag={data.content.rules.settlers.cost} data={data} have={faction.resources} /> · {engine.settlersDays(city)} dni</p>
              </div>
              <footer>
                {caravan ? <ProjectRow data={data} p={caravan} onCancel={() => onCommand({ type: "cancel", faction: me, project: caravan.id })} />
                  : <>
                    <button type="button" className="city-button" disabled={!engine.canRecruitSettlers(me, city).ok}
                      onClick={() => onCommand({ type: "settlers", faction: me, city })}>Zbierz karawanę</button>
                    {!engine.canRecruitSettlers(me, city).ok && <small>{engine.canRecruitSettlers(me, city).reason}</small>}
                  </>}
              </footer>
            </article>
          </div>
        </section>
        <Recruitment data={data} engine={engine} city={city} onCommand={onCommand} />
      </>}
      {view === "town" && <section className="outpost-block">
        <h3>Dzielnice i budynki</h3>
        <ul className="outpost-buildings">{state.buildings.map((id) => <li key={id}>{engine.buildingName(id)} <em>poz. {engine.buildingProfile(city, id).level}</em></li>)}</ul>
        <button type="button" className="city-button" onClick={onManage}>Zarządzaj zabudową</button>
      </section>}
    </RailWindow>
  );
}
