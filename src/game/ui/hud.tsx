import { useState, type ReactNode } from "react";
import type { GameData, Id, ResourceBag } from "../../core/data/types";
import { formatDate, type Engine } from "../../core/sim/engine";
import { regionCenter } from "../../core/geo/geometry";
import type { GameState, Project } from "../../core/sim/state";
import type { MapMode } from "../map/MapView";
import { Icon } from "./Icon";

const fmt = (n: number) => (Math.abs(n) >= 10000 ? `${(n / 1000).toFixed(0)}k` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.floor(n)}`);
const sign = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "±0");

export function Cost({ bag, data, have }: { bag: ResourceBag; data: GameData; have?: Record<Id, number> }) {
  const items = Object.entries(bag).filter(([, v]) => v);
  if (!items.length) return <span className="muted">bez kosztu</span>;
  return (
    <span className="cost">
      {items.map(([k, v]) => {
        const r = data.content.resources.find((x) => x.id === k);
        const short = have && (have[k] ?? 0) < (v ?? 0);
        return (
          <span key={k} className={short ? "short" : ""} title={r?.name}>
            <Icon name={r?.icon ?? "coin"} color={r?.color} size={13} /> {v}
          </span>
        );
      })}
    </span>
  );
}

export function TopBar({ data, state, engine, speed, onSpeed, onMenu }: { data: GameData; state: GameState; engine: Engine; speed: number; onSpeed: (s: number) => void; onMenu: () => void }) {
  const f = state.factions[state.player];
  const fdef = data.scenario.factions.find((x) => x.id === state.player);
  const [tip, setTip] = useState<Id | null>(null);
  const breakdown = tip ? engine.monthlyBalance(state.player) : null;
  return (
    <header className="topbar">
      <button className="emblem" onClick={onMenu} title="Menu gry (Esc)">
        <span className="emblem-medal">
          <span className="emblem-flag" style={{ background: fdef?.color }} />
        </span>
        <span className="emblem-name">{fdef?.name}</span>
      </button>
      <div className="resources">
        {data.content.resources
          .filter((r) => r.topBar)
          .map((r) => {
            const inc = f.income[r.id] ?? 0;
            return (
              <div key={r.id} className="res" onMouseEnter={() => setTip(r.id)} onMouseLeave={() => setTip(null)}>
                <span className="slot res-ico">
                  <Icon name={r.icon} color={r.color} size={15} />
                </span>
                <span className="res-amount">{fmt(f.resources[r.id] ?? 0)}</span>
                <span className={`res-inc ${inc > 0 ? "pos" : inc < 0 ? "neg" : ""}`}>{sign(inc)}</span>
                {tip === r.id && breakdown && (
                  <div className="tooltip">
                    <div className="tooltip-title">{r.name}</div>
                    <div className="tooltip-row">
                      <span>Zapas</span>
                      <b>{Math.floor(f.resources[r.id] ?? 0)}</b>
                    </div>
                    {breakdown.lines
                      .filter((l) => l.bag[r.id])
                      .map((l) => (
                        <div className="tooltip-row" key={l.label}>
                          <span>{l.label}</span>
                          <b className={(l.bag[r.id] ?? 0) > 0 ? "pos" : "neg"}>{sign(l.bag[r.id] ?? 0)}</b>
                        </div>
                      ))}
                    <div className="tooltip-row total">
                      <span>Bilans miesięczny</span>
                      <b>{sign(inc)}</b>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
      </div>
      <div className="clock">
        <div className="date">{formatDate(state.date, data.content.rules.calendar.monthNames)}</div>
        <div className="speeds">
          <button className={`slot speed-btn pause ${speed === 0 ? "on" : ""}`} onClick={() => onSpeed(0)} title="Pauza (Spacja)">
            <Icon name={speed === 0 ? "play" : "pause"} size={14} />
          </button>
          {[1, 2, 3, 4, 5].map((s) => (
            <button key={s} className={`speed-pip ${speed >= s ? "on" : ""}`} onClick={() => onSpeed(s)} title={`Prędkość ${s} (klawisz ${s})`} />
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
  { id: "tech", name: "Technologie", icon: "book", ready: false },
  { id: "traditions", name: "Tradycje", icon: "banner", ready: false },
  { id: "armies", name: "Armie", icon: "sword", ready: false },
  { id: "fleets", name: "Floty", icon: "ship", ready: false },
  { id: "heroes", name: "Bohaterowie", icon: "helm", ready: false },
  { id: "diplomacy", name: "Dyplomacja", icon: "dove", ready: false },
  { id: "politics", name: "Polityka", icon: "people", ready: false },
  { id: "trade", name: "Handel", icon: "crate", ready: false },
  { id: "espionage", name: "Szpiegostwo", icon: "eye", ready: false },
  { id: "chronicle", name: "Kronika", icon: "scroll", ready: true },
];

export function LeftNav({ tab, onTab }: { tab: string | null; onTab: (t: string | null) => void }) {
  return (
    <nav className="leftnav wframe">
      {LEFT_TABS.map((t) => (
        <button
          key={t.id}
          className={`slot square nav-btn ${tab === t.id ? "on" : ""} ${t.ready ? "" : "locked"}`}
          title={t.ready ? t.name : `${t.name} – w kolejnych etapach`}
          onClick={() => t.ready && onTab(tab === t.id ? null : t.id)}
        >
          <Icon name={t.icon} size={21} />
        </button>
      ))}
    </nav>
  );
}

export function Panel({ title, onClose, children, sub, kind, crumbs, parchment }: { title: ReactNode; sub?: ReactNode; kind?: string; crumbs?: string[]; parchment?: boolean; onClose?: () => void; children: ReactNode }) {
  return (
    <section className="panel wframe">
      <header className="panel-head">
        <div className="titlebar">{kind ?? title}</div>
        {onClose && (
          <button className="x" onClick={onClose} title="Zamknij">
            <Icon name="close" size={12} flat />
          </button>
        )}
        {kind && <h2>{title}</h2>}
        {crumbs && crumbs.length > 0 && (
          <div className="crumbs">
            {crumbs.map((c, i) => (
              <span key={i} className="crumb">
                {c}
              </span>
            ))}
          </div>
        )}
        {sub && <div className="panel-sub">{sub}</div>}
      </header>
      <div className={`panel-body ${parchment ? "parchment" : ""}`}>{children}</div>
    </section>
  );
}

export function RegionPanel({ data, state, engine, id, onClose, onCommand, selectedUnit }: { data: GameData; state: GameState; engine: Engine; id: Id; onClose: () => void; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; selectedUnit?: number | null }) {
  const region = data.world.regions.find((r) => r.id === id);
  if (!region) return null;
  const rs = state.regions[id];
  const terrain = data.content.terrains.find((t) => t.id === region.terrain);
  const area = data.world.areas.find((a) => a.id === region.area);
  const continent = data.world.continents.find((c) => c.id === area?.continent);
  const owner = rs.owner ? data.scenario.factions.find((f) => f.id === rs.owner) : null;
  const me = state.player;
  const known = state.factions[me].surveyed.includes(id) || rs.owner === me;
  const center = regionCenter(data.world, id);
  const settlements = data.world.settlements.filter((s) => s.region === id).sort((a, b) => (a.id === center?.id ? -1 : b.id === center?.id ? 1 : 0));
  const level = data.content.rules.outpostLevels.find((l) => l.level === rs.outpost);
  const nextLevel = data.content.rules.outpostLevels.find((l) => l.level === rs.outpost + 1);
  const links = engine.graph.neighbours(id);
  const survey = engine.canSurvey(me, id);
  const claim = engine.canClaim(me, id);
  const upgrade = engine.canUpgrade(me, id);
  const have = state.factions[me].resources;
  const project = state.factions[me].projects.find((p) => p.region === id && p.kind !== "station");
  const stationProjects = state.factions[me].projects.filter((p) => p.region === id && p.kind === "station");

  return (
    <Panel title={region.name} kind="Podregion" crumbs={[continent?.name, area?.name, terrain?.name ?? region.terrain].filter((x): x is string => !!x)} onClose={onClose}>
      <div className="kv">
        <span>Właściciel</span>
        <b>{owner ? <><span className="chip" style={{ background: owner.color }} /> {owner.name}</> : terrain?.impassable ? "—" : "Ziemia niczyja"}</b>
        <span>Umocnienie</span>
        <b>{level ? `${level.name} (poz. ${level.level})` : "brak"}</b>
        <span>Rozpoznanie</span>
        <b>{known ? "zbadany" : "nieznany"}</b>
        {rs.owner && (
          <>
            <span>Ludność</span>
            <b>{engine.popOf(id)} / {engine.housing(id)}</b>
            <span>Obsada miejsc pracy</span>
            <b title="Produkcja miasta i podposterunków jest proporcjonalna do obsady.">{Math.round(engine.staffing(id) * 100)}% ({Math.floor(engine.popOf(id) * data.content.rules.pop.workerShare)} / {engine.jobs(id)})</b>
          </>
        )}
      </div>

      <h3>Zasoby podregionu</h3>
      {known ? <Cost bag={terrain?.yields ?? {}} data={data} /> : <p className="muted">Wyślij ekspedycję, aby poznać zasoby.</p>}

      <h3>Lokalizacje</h3>
      {settlements.length && known ? (
        <ul className="list">
          {settlements.map((s) => {
            const k = data.content.settlementKinds.find((x) => x.id === s.kind);
            const main = s.id === center?.id;
            const st = state.stations[s.id];
            const stOwner = st ? data.scenario.factions.find((f) => f.id === st) : null;
            const building = stationProjects.find((p) => p.site === s.id);
            const can = engine.canStation(me, s.id);
            return (
              <li key={s.id} className="settlement-row">
                <span>
                  <b>{s.name}</b> <span className="muted">{main ? `miasto główne · ${k?.name ?? ""}` : `${k?.name ?? ""} · podlokacja`}</span>
                </span>
                <Cost bag={k?.yields ?? {}} data={data} />
                {!main && stOwner && <span className="muted tiny">Podposterunek: {stOwner.name}</span>}
                {!main && building && <ProjectRow p={building} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: building.id })} />}
                {!main && !st && !building && rs.owner === me && (
                  <ActionButton label="Zbuduj podposterunek" result={can} onClick={() => onCommand({ type: "station", faction: me, site: s.id })}>
                    <Cost bag={data.content.rules.station.cost} data={data} have={have} /> · {data.content.rules.station.days} dni
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">{known ? "Brak znanych lokalizacji." : "Nieznane."}</p>
      )}

      <h3>Drogi</h3>
      <ul className="list compact">
        {links.map((e) => (
          <li key={e.to}>
            <span>{data.world.regions.find((r) => r.id === e.to)?.name}</span>
            <span className="muted">
              {data.content.roadKinds.find((k) => k.id === e.kind)?.name ?? e.kind} · {e.cost} {e.cost === 1 ? "dzień" : "dni"}
            </span>
          </li>
        ))}
        {!links.length && <li className="muted">Żadna droga tu nie prowadzi.</li>}
      </ul>

      <div className="actions">
        {selectedUnit != null && (
          <ActionButton label="Wyślij tu zaznaczony oddział" result={engine.canMove(me, selectedUnit, id)} onClick={() => onCommand({ type: "move", faction: me, unit: selectedUnit, region: id })}>
            zwiadowcy
          </ActionButton>
        )}
        {project && <ProjectRow p={project} data={data} onCancel={() => onCommand({ type: "cancel", faction: me, project: project.id })} />}
        {!terrain?.impassable && !known && (
          <ActionButton label="Wyślij zwiadowców" result={survey} onClick={() => onCommand({ type: "survey", faction: me, region: id })}>
            <Cost bag={data.content.rules.survey.cost} data={data} have={have} /> · po drodze
          </ActionButton>
        )}
        {!terrain?.impassable && !rs.owner && known && (
          <ActionButton label={center ? `Załóż posterunek: ${center.name}` : "Załóż posterunek"} result={claim} onClick={() => onCommand({ type: "claim", faction: me, region: id })}>
            <Cost bag={engine.outpostCost(me, id)} data={data} have={have} /> · {data.content.rules.outpost.days} dni
          </ActionButton>
        )}
        {rs.owner === me && nextLevel && (
          <ActionButton label={`Rozbuduj: ${nextLevel.name}`} result={upgrade} onClick={() => onCommand({ type: "upgrade", faction: me, region: id })}>
            <Cost bag={nextLevel.upgradeCost} data={data} have={have} /> · {nextLevel.upgradeDays} dni
          </ActionButton>
        )}
      </div>
    </Panel>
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

const PROJECT_NAMES: Record<Project["kind"], string> = { builder: "Werbunek budowniczych", scout: "Werbunek zwiadowców", survey: "Ekspedycja", outpost: "Budowa posterunku", upgrade: "Rozbudowa", station: "Podposterunek" };

export function ProjectRow({ p, data, onCancel, onFocus, queued }: { p: Project; data: GameData; onCancel?: () => void; onFocus?: () => void; queued?: boolean }) {
  const name = (p.site && data.world.settlements.find((s) => s.id === p.site)?.name) || (data.world.regions.find((r) => r.id === p.region)?.name ?? p.region);
  const pct = 100 * (1 - p.daysLeft / p.daysTotal);
  return (
    <div className="project">
      <div className="project-top">
        <button className="link" onClick={onFocus}>
          {PROJECT_NAMES[p.kind]}: {name}
        </button>
        {onCancel && (
          <button className="x small" onClick={onCancel} title="Anuluj (bez zwrotu kosztów)">
            <Icon name="close" size={10} flat />
          </button>
        )}
      </div>
      <div className="bar">
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="muted tiny">{queued ? "w kolejce" : `${p.daysLeft} dni`}</div>
    </div>
  );
}

export function Outliner({ data, state, onFocus, onCommand, selectedUnit, onSelectUnit }: { data: GameData; state: GameState; onFocus: (id: Id) => void; onCommand: (c: Parameters<Engine["apply"]>[0]) => void; selectedUnit: number | null; onSelectUnit: (id: number | null) => void }) {
  const me = state.factions[state.player];
  const owned = Object.keys(state.regions).filter((r) => state.regions[r].owner === state.player);
  const slots = data.content.rules.maxParallelProjects;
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
      <div className="titlebar">Przegląd</div>
      <div className="ol-scroll">
      <Section id="units" title="Oddziały" count={myUnits.length}>
        {myUnits.map((u) => {
          const where = data.world.regions.find((r) => r.id === (u.leg ? u.leg.to : u.at))?.name ?? "";
          return (
            <button key={u.id} className={"ol-row" + (u.id === selectedUnit ? " sel" : "")} onClick={() => onSelectUnit(u.id === selectedUnit ? null : u.id)}>
              <span>{u.name}</span>
              <span className="muted tiny">{u.leg ? `w drodze: ${where} (${u.leg.daysLeft} dn.)` : u.route.length ? "w drodze" : `postój: ${where}`}</span>
            </button>
          );
        })}
        {selectedUnit != null && <p className="muted tiny">Prawy przycisk myszy na regionie wyśle oddział w drogę. Esc odznacza.</p>}
        <button className="ol-row" onClick={() => onCommand({ type: "builder", faction: state.player })}>
          <span>+ Zwerbuj budowniczych</span>
          <span className="muted tiny">{Object.entries(data.content.rules.builder.cost).map(([k, v]) => `${v} ${k}`).join(", ")}</span>
        </button>
        <button className="ol-row" onClick={() => onCommand({ type: "scout", faction: state.player })}>
          <span>+ Zwerbuj zwiadowców</span>
          <span className="muted tiny">{Object.entries(data.content.rules.scout.cost).map(([k, v]) => `${v} ${k}`).join(", ")}</span>
        </button>
      </Section>
      <Section id="territory" title="Terytorium" count={owned.length}>
        {owned.map((r) => {
          const reg = data.world.regions.find((x) => x.id === r)!;
          const lvl = data.content.rules.outpostLevels.find((l) => l.level === state.regions[r].outpost);
          return (
            <button key={r} className="ol-row" onClick={() => onFocus(r)}>
              <span>{reg.name}</span>
              <span className="muted tiny">{lvl?.name}</span>
            </button>
          );
        })}
      </Section>
      <Section id="projects" title="Projekty i ekspedycje" count={me.projects.length}>
        {me.projects.length === 0 && <div className="muted tiny pad">Brak aktywnych projektów. Wybierz podregion na mapie.</div>}
        {me.projects.map((p, i) => (
          <ProjectRow key={p.id} p={p} data={data} queued={i >= slots} onFocus={() => onFocus(p.region)} onCancel={() => onCommand({ type: "cancel", faction: state.player, project: p.id })} />
        ))}
      </Section>
      <Section id="rivals" title="Inne frakcje" count={state.factionOrder.length - 1}>
        {state.factionOrder
          .filter((f) => f !== state.player)
          .map((fid) => {
            const f = data.scenario.factions.find((x) => x.id === fid)!;
            const n = Object.values(state.regions).filter((r) => r.owner === fid).length;
            return (
              <button key={fid} className="ol-row" onClick={() => onFocus(f.capital)}>
                <span>
                  <span className="chip" style={{ background: f.color }} /> {f.name}
                </span>
                <span className="muted tiny">{n} reg.</span>
              </button>
            );
          })}
      </Section>
      </div>
    </aside>
  );
}

export function MapModes({ mode, onMode }: { mode: MapMode; onMode: (m: MapMode) => void }) {
  const modes: { id: MapMode; name: string; icon: string }[] = [
    { id: "political", name: "Polityczny", icon: "flag" },
    { id: "terrain", name: "Geograficzny", icon: "compass" },
    { id: "regions", name: "Regiony i kontynenty", icon: "layers" },
    { id: "logistics", name: "Drogi (typy i prędkość)", icon: "road" },
  ];
  return (
    <div className="mapmodes wframe">
      {modes.map((m) => (
        <button key={m.id} className={`slot ${mode === m.id ? "on" : ""}`} onClick={() => onMode(m.id)} title={`Tryb mapy: ${m.name}`}>
          <Icon name={m.icon} size={20} />
        </button>
      ))}
    </div>
  );
}

export function RealmPanel({ data, state, engine, onClose }: { data: GameData; state: GameState; engine: Engine; onClose: () => void }) {
  const fdef = data.scenario.factions.find((f) => f.id === state.player)!;
  const owned = engine.owned(state.player);
  const bal = engine.monthlyBalance(state.player);
  return (
    <Panel title={fdef.name} kind="Państwo" onClose={onClose}>
      <div className="kv">
        <span>Stolica</span>
        <b>{data.world.regions.find((r) => r.id === fdef.capital)?.name}</b>
        <span>Podregiony</span>
        <b>{owned.length}</b>
        <span>Zbadane podregiony</span>
        <b>{state.factions[state.player].surveyed.length}</b>
      </div>
      <h3>Bilans miesięczny</h3>
      {bal.lines.map((l) => (
        <div key={l.label} className="bal-line">
          <span className="muted">{l.label}</span>
          <Cost bag={l.bag} data={data} />
        </div>
      ))}
      <p className="muted tiny">Populacja, osady, wojsko, technologie i dyplomacja dojdą w kolejnych etapach zgodnie z GDD.</p>
    </Panel>
  );
}

export function ChroniclePanel({ data, state, onClose, onFocus }: { data: GameData; state: GameState; onClose: () => void; onFocus: (id: Id) => void }) {
  return (
    <Panel title="Wydarzenia w świecie" kind="Kronika" parchment onClose={onClose}>
      <ul className="list chronicle">
        {[...state.log].reverse().map((l, i) => {
          const f = data.scenario.factions.find((x) => x.id === l.faction);
          return (
            <li key={i}>
              <span className="muted tiny">{formatDate(l.date, data.content.rules.calendar.monthNames)}</span>
              <button className="link" onClick={() => l.region && onFocus(l.region)}>
                {f && <span className="chip" style={{ background: f.color }} />} {l.text}
              </button>
            </li>
          );
        })}
        {!state.log.length && <li className="muted">Nic się jeszcze nie wydarzyło.</li>}
      </ul>
    </Panel>
  );
}

/** Right-click menu (as in Stellaris): the orders available for a region or a unit, with the reason when one is blocked. */
export function ContextMenu({ data, state, engine, menu, selectedUnit, onCommand, onOpenRegion, onSelectUnit, onClose }: {
  data: GameData;
  state: GameState;
  engine: Engine;
  menu: { x: number; y: number; region?: Id; unit?: number };
  selectedUnit: number | null;
  onCommand: (c: Parameters<Engine["apply"]>[0]) => void;
  onOpenRegion: (id: Id) => void;
  onSelectUnit: (id: number | null) => void;
  onClose: () => void;
}) {
  const me = state.player;
  type Item = { label: string; sub?: string; result: { ok: boolean; reason?: string }; run: () => void };
  const items: Item[] = [];
  let title = "";
  if (menu.unit != null) {
    const u = state.units.find((x) => x.id === menu.unit);
    if (!u) return null;
    title = u.name;
    const mine = u.faction === me;
    items.push({ label: selectedUnit === u.id ? "Odznacz" : "Zaznacz", result: { ok: true }, run: () => onSelectUnit(selectedUnit === u.id ? null : u.id) });
    if (mine) {
      items.push({ label: "Zatrzymaj", sub: "po dojściu do końca drogi", result: { ok: !!(u.route.length || u.leg), reason: "Oddział stoi." }, run: () => onCommand({ type: "stop", faction: me, unit: u.id }) });
      const cap = engine.capital(me);
      if (cap) items.push({ label: "Wróć do stolicy", result: engine.canMove(me, u.id, cap), run: () => onCommand({ type: "move", faction: me, unit: u.id, region: cap }) });
    }
  } else if (menu.region) {
    const id = menu.region;
    const region = data.world.regions.find((r) => r.id === id);
    if (!region) return null;
    title = region.name;
    const known = state.factions[me].surveyed.includes(id) || state.regions[id]?.owner === me;
    if (selectedUnit != null) items.push({ label: "Wyślij tu zaznaczony oddział", result: engine.canMove(me, selectedUnit, id), run: () => onCommand({ type: "move", faction: me, unit: selectedUnit, region: id }) });
    if (!known) items.push({ label: "Wyślij zwiadowców", sub: "budowa ruchu po drogach", result: engine.canSurvey(me, id), run: () => onCommand({ type: "survey", faction: me, region: id }) });
    if (known && !state.regions[id]?.owner) items.push({ label: "Załóż posterunek", sub: "budowniczowie ruszą na miejsce", result: engine.canClaim(me, id), run: () => onCommand({ type: "claim", faction: me, region: id }) });
    if (state.regions[id]?.owner === me) {
      items.push({ label: "Rozbuduj posterunek", result: engine.canUpgrade(me, id), run: () => onCommand({ type: "upgrade", faction: me, region: id }) });
      for (const s of data.world.settlements) {
        if (s.region !== id || !isSiteOf(data, s.id) || state.stations[s.id]) continue;
        items.push({ label: `Podposterunek: ${s.name}`, result: engine.canStation(me, s.id), run: () => onCommand({ type: "station", faction: me, site: s.id }) });
      }
    }
    items.push({ label: "Otwórz panel regionu", result: { ok: true }, run: () => onOpenRegion(id) });
  }
  const left = Math.min(menu.x, window.innerWidth - 270), top = Math.min(menu.y, window.innerHeight - 40 - items.length * 44);
  return (
    <>
      <div className="ctx-backdrop" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())} />
      <div className="ctx wframe" style={{ left, top }}>
        <div className="titlebar">{title}</div>
        {items.map((it, i) => (
          <button key={i} className="ctx-item" disabled={!it.result.ok} title={it.result.reason} onClick={() => (it.run(), onClose())}>
            <span>{it.label}</span>
            {(it.sub || (!it.result.ok && it.result.reason)) && <span className="tiny muted">{!it.result.ok ? it.result.reason : it.sub}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function isSiteOf(data: GameData, id: Id): boolean {
  const s = data.world.settlements.find((x) => x.id === id);
  return !!s && s.role === "site";
}
