import { unitPos } from "../core/geo/unitPos";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameData, Id } from "../core/data/types";
import { validateAll, validateScenario } from "../core/data/validate";
import type { Command } from "../core/sim/engine";
import type { SaveFile } from "../core/sim/save";
import { pointInRegion, regionCenter, regionLabelPoint } from "../core/geo/geometry";
import { GameClient } from "../worker/client";
import { MapView, type MapMenu, type MapMode, type OrderPoint } from "./map/MapView";
import { ELWYNN_AREA, ElwynnPencilMap } from "./map/ElwynnPencilMap";
import type { CameraFocus } from "./map/CameraRig";
import { ChroniclePanel, ContextMenu, LeftNav, MapModes, Outliner, RealmPanel, RegionPanel, TopBar, UnitPanel } from "./ui/hud";
import { GameMenu } from "./ui/GameMenu";
import { CityPanel } from "./ui/CityPanel";
import { ResearchPanel } from "./ui/ResearchPanel";
import { LeadershipPanel } from "./ui/LeadershipPanel";
import { DiplomacyPanel } from "./ui/DiplomacyPanel";
import { TradePanel } from "./ui/TradePanel";
import { ArmyPanel } from "./ui/ArmyPanel";
import { OutpostPanel, type View as OutpostView } from "./ui/OutpostPanel";
import { CampaignAlerts, type CampaignAlertTarget } from "./ui/CampaignAlerts";
import { HuntPanel, TaleWindow } from "./ui/HuntPanel";
import { DelvePanel, DelveStoryWindow, pendingDelve } from "./ui/DelvePanel";
import { RaidPanel } from "./ui/raids/RaidPanel";
import { PowersPanel } from "./ui/PowersPanel";
import { raidCall, RaidCallWindow, RaidWatch } from "./ui/raids/RaidWatch";
import { EventPopup } from "./ui/WildsPanel";
import { FleetPanel } from "./ui/FleetPanel";
import { SeaStory } from "./ui/SeaStory";
import { SeaBattleView } from "./battle/SeaBattleView";
import { sandboxScenario } from "../shared/sandbox";
import { TestBattle } from "./battle/TestBattle";
import { TownView } from "./battle/TownView";
import { BattlePrompt, CampaignBattle } from "./battle/CampaignBattle";

/** One quick save per world, so a game in Kalimdor does not replace the one in the Eastern Kingdoms. */
export const saveKey = (world: string) => (world === "kalimdor" ? "azs.save.quick.kalimdor" : "azs.save.quick");
export function App({ data: rawData, save: initialSave }: { data: GameData; save?: SaveFile }) {
  // A world drawn in the editor may not match the shipped scenario: fall back to a sandbox start.
  const { data, notice } = useMemo(() => {
    const errs = validateScenario(rawData.scenario, rawData.world, rawData.content).filter((i) => i.severity === "error");
    if (!errs.length) return { data: rawData, notice: null as string | null };
    return { data: { ...rawData, scenario: sandboxScenario(rawData.world, rawData.content) }, notice: "Mapa z edytora nie pasuje do scenariusza – uruchomiono tryb piaskownicy." };
  }, [rawData]);

  const client = useMemo(() => new GameClient(data, initialSave), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => client.dispose(), [client]);
  // Dev hook for automated checks (screenshots of campaign battles).
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __game?: GameClient }).__game = client; }, [client]);
  useSyncExternalStore(client.subscribe, client.getVersion);
  const state = client.state;
  const canOpenElwynn = data.world.areas.some((area) => area.id === ELWYNN_AREA);
  const [elwynnOpen, setElwynnOpen] = useState(() => canOpenElwynn && location.hash === "#elwynn");

  /** Subregion opened as its 2D location map (#podregion=<id> opens one straight away). */
  const [regional, setRegional] = useState<Id | null>(() => (location.hash.startsWith("#podregion=") ? location.hash.slice(11) : null));
  const [selected, setSelected] = useState<Id | null>(regional);
  const [selectedCity, setSelectedCity] = useState<Id | null>(null);
  const [unitSelection, setUnitSelection] = useState<number[]>([]);
  const selectedUnits = unitSelection.filter((id) => state.units.some((unit) => unit.id === id));
  const selectedUnit = selectedUnits.length === 1 ? selectedUnits[0] : null;
  /** `add` (Shift + click) puts the unit into the picked group or takes it out. */
  const setSelectedUnit = (id: number | null, add?: boolean) => setUnitSelection((picked) => id === null ? []
    : !add ? [id] : picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id]);
  const [ctx, setCtx] = useState<MapMenu | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [alertPanel, setAlertPanel] = useState<{ target: CampaignAlertTarget; sequence: number }>();
  const [tradePartner, setTradePartner] = useState<Id>();
  const [mode, setMode] = useState<MapMode>("terrain");
  /** Fog of war, with a switch among the map filters while the game is being tested. */
  const [fog, setFog] = useState(() => { try { return localStorage.getItem("azeroth.fog") !== "off"; } catch { return true; } });
  const changeFog = (on: boolean) => { setFog(on); try { localStorage.setItem("azeroth.fog", on ? "on" : "off"); } catch { /* private window */ } };
  const [focus, setFocus] = useState<CameraFocus | undefined>(() => {
    // The map opens over the realm its scenario was written for; anyone else is taken home.
    if (client.state.player === (data.scenario.originalPlayer ?? data.scenario.playerFaction)) return undefined;
    const home = client.view.cityById.get(client.view.capitalCity(client.state.player) ?? "");
    return home && { x: home.pos[0], y: home.pos[1], n: 1 };
  });
  const [menu, setMenu] = useState(false);
  const [battle, setBattle] = useState<Id | null>(() => (/^#bitwa(=|$)/.test(location.hash) ? location.hash.slice(7) || "s_goldshire" : null));
  /** Town opened in 3D (double click on the map, or the button under a selected town). */
  const [town, setTown] = useState<Id | null>(() => (location.hash.startsWith("#osada=") ? location.hash.slice(7) : null));
  const [toast, setToast] = useState<string | null>(notice);
  /** A campaign battle open in the battle view: the waiting one (deploying) or one fought earlier (replay). */
  const [fight, setFight] = useState<{ record: number; deploying: boolean } | null>(null);
  /** A sea battle being watched, by its record. */
  const [seaBattle, setSeaBattle] = useState<number | null>(null);
  const lastSpeed = useRef(1);
  const changeRegionView = useCallback((region: Id | null) => {
    setRegional(region);
    setCtx(null);
    if (region) {
      setSelected(region);
      setSelectedCity(null);
      setTab(null);
    }
  }, []);
  const closeElwynn = () => {
    setElwynnOpen(false);
    if (location.hash === "#elwynn") history.replaceState(null, "", location.pathname + location.search);
  };
  const issues = useMemo(() => validateAll(data.world, data.content, data.scenario).filter((i) => i.severity === "error"), [data]);

  const say = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast((x) => (x === t ? null : x)), 4000);
  };
  /** Select a city: its subregion's panel opens and the camera goes there. */
  const focusCity = (id: Id) => {
    const c = data.world.settlements.find((x) => x.id === id);
    if (!c) return;
    if (regional !== c.region) setRegional(null);
    setSelected(c.region);
    setSelectedCity(id);
    setTab("region");
    setFocus((f) => ({ x: c.pos[0], y: c.pos[1], n: (f?.n ?? 0) + 1 }));
  };
  const focusRegion = (id: Id) => {
    const r = data.world.regions.find((x) => x.id === id);
    if (!r) return;
    if (regional !== id) setRegional(null);
    const p = regionLabelPoint(data.world, r);
    setSelected(id);
    setSelectedCity(null);
    setTab("region");
    setFocus((f) => ({ x: p[0], y: p[1], n: (f?.n ?? 0) + 1 }));
  };
  const onCommand = async (c: Command) => {
    const r = await client.command(c);
    if (!r.ok) say(r.reason ?? "Nie można wykonać polecenia.");
    else if ((c.type === "diplomacy" || c.type === "trade") && r.reason) say(r.reason);
  };
  /**
   * A right click with armies picked is an order at once, as in Stellaris. Scouts and builders get the list of
   * orders instead, so the player chooses what they do there. The list also opens when there is a price to see
   * or a reason to read, and with Alt. Shift still queues a march.
   */
  const orderTo = async (city: Id, at: OrderPoint) => {
    const engine = client.view, me = state.player;
    const openMenu = () => setCtx({ x: at.x, y: at.y, city });
    const units = selectedUnits.map((id) => state.units.find((u) => u.id === id)!).filter((u) => u.faction === me);
    if (!units.length || at.menu) return openMenu();
    const place = engine.seen(me).has(city) ? engine.cityById.get(city)!.name : "nieznane miejsce";
    if (!at.queue && units.some((u) => u.kind === "scout" || u.kind === "builder" || u.kind === "settlers")) return openMenu();
    const send = async (commands: Command[], text: () => string) => {
      setCtx(null);
      for (const command of commands) {
        const result = await client.command(command);
        if (!result.ok) return say(result.reason ?? "Nie można wykonać polecenia.");
      }
      say(text());
    };
    if (at.queue) {
      if (units.some((u) => !engine.canMove(me, u.id, city, true).ok)) return openMenu();
      return send(units.map((u) => ({ type: "move", faction: me, unit: u.id, city, queue: true })), () => `Dodano do kolejki: ${place}.`);
    }
    if (units.length > 1) {
      const check = engine.canMoveGroup(me, selectedUnits, city);
      if (!check.ok || check.warning) return openMenu();
      return send([{ type: "moveGroup", faction: me, units: selectedUnits, city }], () => `Oddziały (${units.length}) ruszają: ${place}.`);
    }
    const [unit] = units;
    const check = engine.canMove(me, unit.id, city);
    if (!check.ok || check.warning) return openMenu();
    return send([{ type: "move", faction: me, unit: unit.id, city }], () => `${unit.name}: marsz, ${place}.`);
  };
  const setSpeed = (s: number) => {
    if (s > 0) lastSpeed.current = s;
    client.setSpeed(s);
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (elwynnOpen) return;
      if (e.target instanceof HTMLElement && e.target.matches("input, select, textarea")) return;
      if (e.code === "Space") {
        if (e.target instanceof HTMLElement && e.target.closest("button, a[href]")) return;
        e.preventDefault();
        setSpeed(client.speed === 0 ? lastSpeed.current : 0);
      } else if (/^[1-5]$/.test(e.key)) setSpeed(Number(e.key));
      else if (e.key === "Escape") {
        if (document.querySelector("[popover]:popover-open")) return;
        if (town) return; // the town view closes itself
        if (ctx) setCtx(null);
        else if (regional && !menu && !battle) changeRegionView(null);
        else if (selectedUnits.length) setUnitSelection([]);
        else if (tab) setTab(null);
        else setMenu((m) => !m);
      }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [client, tab, selectedUnits.length, ctx, regional, menu, battle, town, changeRegionView, elwynnOpen]);

  // A new event pop-up pauses the game, as in Stellaris; the player resumes after reading it.
  const lastNotice = useRef(0);
  const newestNotice = state.factions[state.player]?.notices?.at(-1)?.id ?? 0;
  useEffect(() => {
    if (newestNotice > lastNotice.current && client.speed > 0) setSpeed(0);
    lastNotice.current = Math.max(lastNotice.current, newestNotice);
  }, [newestNotice]);

  // A battle waiting for the player pauses the game too.
  const pendingBattle = state.war?.pending?.id;
  useEffect(() => {
    if (pendingBattle != null && client.speed > 0) setSpeed(0);
  }, [pendingBattle]); // eslint-disable-line react-hooks/exhaustive-deps

  // So does an expedition that waits for an answer.
  const seaQuestion = state.naval?.voyages.find((v) => v.faction === state.player && v.phase === "decision")?.id;
  useEffect(() => {
    if (seaQuestion != null && client.speed > 0) setSpeed(0);
  }, [seaQuestion]); // eslint-disable-line react-hooks/exhaustive-deps
  // So does a decision in a dungeon, once per story; the player may put it off.
  const delve = pendingDelve(client.view);
  const delveKey = delve?.story ? `${delve.unit}:${delve.dungeon}:${delve.told.length}` : undefined;
  const [putOff, setPutOff] = useState<string>();
  useEffect(() => {
    if (delveKey && client.speed > 0) setSpeed(0);
  }, [delveKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // And the event after a slain boss, on the same terms.
  const tale = state.factions[state.player]?.tales?.[0];
  const [taleLater, setTaleLater] = useState<number>();
  useEffect(() => {
    if (tale && !tale.result && client.speed > 0) setSpeed(0);
  }, [tale?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A raid stops the clock whenever the army waits for a word: an event, the end of a battle, a boss's door.
  const raidNow = raidCall(client.view);
  const [raidLater, setRaidLater] = useState<string>();
  const [raidId, setRaidId] = useState<Id>();
  useEffect(() => {
    if (raidNow && client.speed > 0) setSpeed(0);
  }, [raidNow?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (toFile: boolean) => {
    const s = await client.save();
    if (toFile) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: "application/json" }));
      a.download = `zapis-${s.state.date.year}-${s.state.date.month}-${s.state.date.day}.json`;
      a.click();
    } else {
      localStorage.setItem(saveKey(s.worldId), JSON.stringify(s));
      say("Gra zapisana.");
    }
  };
  const load = async (s: SaveFile | null) => {
    if (!s) return say("Brak zapisu.");
    const r = await client.load(s);
    say(r.error ?? (r.warnings.length ? r.warnings.join(" ") : "Gra wczytana."));
  };

  const engine = client.view;
  /** A window of the raid to read, unlike an army that only stands at a door. */
  const raidTalk = !!raidNow && !!(raidNow.run.story || raidNow.run.report || raidNow.run.answer), raidOpen = raidTalk && raidLater !== raidNow!.key;
  const openAlert = (target: CampaignAlertTarget) => {
    setAlertPanel((previous) => ({ target, sequence: (previous?.sequence ?? 0) + 1 }));
    if (target.type === "deeps") focusCity(target.city);
    else setTab(target.type === "research" ? "tech" : target.type === "army" ? "armies" : target.type === "clans" ? "politics" : target.type === "senate" || target.type === "contact" ? "diplomacy" : "realm");
  };
  const focusPoint = (x: number, y: number) => {
    setRegional(null);
    setTab(null);
    setFocus((last) => ({ x, y, n: (last?.n ?? 0) + 1 }));
  };
  const focusUnit = (id: number | null, add?: boolean) => {
    setSelectedUnit(id, add);
    if (add) return;
    const unit = state.units.find((item) => item.id === id);
    if (!unit) return;
    const point = unitPos(engine.graph, data.world, unit, client.dayFraction());
    const [x, y] = point;
    const viewed = data.world.regions.find((region) => region.id === regional);
    if (viewed && !pointInRegion(data.world, viewed, point)) setRegional(null);
    setFocus((last) => ({ x, y, n: (last?.n ?? 0) + 1 }));
  };
  const openRaid = (id: Id) => {
    setRaidId(id);
    setTab("raids");
  };
  const managedCity = tab === "region" && selectedCity && !engine.isCrossroads(selectedCity) && state.cities[selectedCity]?.owner === state.player ? selectedCity : null;
  const deepAlert = alertPanel?.target.type === "deeps" && alertPanel.target.city === managedCity ? alertPanel.sequence : 0;
  const outpost = tab === "outpost" && selectedCity && state.cities[selectedCity]?.owner === state.player ? selectedCity : null;
  const [outpostView, setOutpostView] = useState<OutpostView>("post");
  const openOutpost = (id: Id, view: OutpostView = "post") => {
    const place = data.world.settlements.find((s) => s.id === id);
    if (!place) return;
    setSelected(place.region);
    setSelectedCity(id);
    setUnitSelection([]);
    setOutpostView(view);
    setTab("outpost");
  };
  const panel =
    tab === "region" && selected && !managedCity ? (
      <RegionPanel key={`${selected}.${selectedCity}`} data={data} state={state} engine={engine} id={selected} selectedCity={selectedCity}
        onEnter={!regional && regionCenter(data.world, selected) ? () => changeRegionView(selected) : undefined} onClose={() => setTab(null)} onCommand={onCommand} selectedUnit={selectedUnit} onOpenRaid={openRaid} />
    ) : tab === "realm" ? (
      <RealmPanel data={data} state={state} engine={engine} onClose={() => setTab(null)} />
    ) : tab === "chronicle" ? (
      <ChroniclePanel data={data} state={state} onClose={() => setTab(null)} onFocus={focusRegion} />
    ) : tab === "hunt" ? (
      <HuntPanel data={data} engine={engine} onClose={() => setTab(null)} onFocusCity={focusCity} />
    ) : null;

  return (
    <div className="game">
      <MapView
        data={data}
        state={state}
        engine={engine}
        mode={mode}
        fog={fog}
        selected={selected}
        focus={focus}
        regional={regional}
        onRegionView={changeRegionView}
        atlasOpen={elwynnOpen || seaBattle !== null}
        onElwynnMap={canOpenElwynn ? () => setElwynnOpen(true) : undefined}
        dayFraction={client.dayFraction}
        selectedUnits={selectedUnits}
        onBoxSelectUnits={setUnitSelection}
        onSelectUnit={setSelectedUnit}
        selectedCity={selectedCity}
        onSelectCity={(id) => {
          setSelectedCity(id);
          if (regional && id) setTab("region");
        }}
        onOrder={orderTo}
        onContext={setCtx}
        onOutpost={openOutpost}
        onFleets={() => { setAlertPanel(undefined); setTab("fleets"); }}
        onSelect={(id) => {
          setSelected(id);
          setUnitSelection([]); // a plain click on the map lets the parties go, as in Stellaris
          if (id) setTab("region");
          else if (tab === "region") setTab(null);
        }}
      />
      <div className="vignette" />
      <TopBar data={data} state={state} engine={engine} speed={client.speed} onSpeed={setSpeed} onMenu={() => setMenu(true)}
        onOpenDiplomacy={() => { setAlertPanel(undefined); setTab("diplomacy"); }} />
      <CampaignAlerts engine={engine} onOpen={openAlert} />
      <LeftNav tab={tab} onTab={(t) => {
        setAlertPanel(undefined);
        setTradePartner(undefined);
        setTab(t === "region" && !selected ? "realm" : t);
      }} />
      {panel && <div className="leftpanel">{panel}</div>}
      {managedCity && <CityPanel key={`${managedCity}.${deepAlert}`} initialTab={deepAlert ? "deeps" : undefined} data={data} engine={engine} city={managedCity} onCommand={onCommand}
        onOpenRaid={openRaid} onClose={() => setTab(null)} onRegion={() => setSelectedCity(null)} onSelectCity={focusCity} onOpenArmies={() => openOutpost(managedCity, "recruit")}
        onOpenTechnology={(tech) => openAlert({ type: "research", field: tech.field, technology: tech.id })} />}
      {outpost && <OutpostPanel key={outpost} initialView={outpostView} data={data} engine={engine} city={outpost} onCommand={onCommand}
        onManage={() => setTab("region")} onClose={() => setTab(null)} />}
      {tab === "tech" && <ResearchPanel key={alertPanel?.sequence} data={data} engine={engine}
        initialArea={alertPanel?.target.type === "research" ? alertPanel.target.field : undefined}
        initialTechnology={alertPanel?.target.type === "research" ? alertPanel.target.technology : undefined}
        onCommand={onCommand} onClose={() => setTab(alertPanel?.target.type === "research" && alertPanel.target.technology ? "region" : null)} />}
      {(tab === "heroes" || tab === "politics") && <LeadershipPanel data={data} engine={engine} politics={tab === "politics"}
        onOpen={(politics) => setTab(politics ? "politics" : "heroes")} onCommand={onCommand} onClose={() => setTab(null)} />}
      {tab === "fleets" && <FleetPanel data={data} engine={engine} onCommand={onCommand} onClose={() => setTab(null)}
        onFocusCity={focusCity} onFocusPoint={focusPoint} onBattle={setSeaBattle} />}
      {tab === "diplomacy" && <DiplomacyPanel key={alertPanel?.sequence} initialTab={alertPanel?.target.type === "senate" ? "senate" : alertPanel?.target.type === "contact" ? "strangers" : undefined} data={data} engine={engine} onCommand={onCommand} onClose={() => setTab(null)}
        onTrade={(partner) => { setTradePartner(partner); setTab("trade"); }} />}
      {tab === "powers" && <PowersPanel data={data} engine={engine} onCommand={onCommand} onClose={() => setTab(null)} />}
      {tab === "trade" && <TradePanel engine={engine} onCommand={onCommand} onClose={() => setTab(null)} initialPartner={tradePartner} />}
      {tab === "delves" && <DelvePanel data={data} engine={engine} onCommand={onCommand} onClose={() => setTab(null)}
        onFocusUnit={(id) => { focusUnit(id); setTab(null); }} onFocusCity={focusCity} onOpenHeroes={() => setTab("heroes")} />}
      {tab === "raids" && <RaidPanel key={raidId} data={data} engine={engine} initial={raidId} onCommand={onCommand} onClose={() => setTab(null)}
        onFocusCity={focusCity} onFocusUnit={(id) => { focusUnit(id); setTab(null); }} />}
      <RaidWatch engine={engine} onCommand={onCommand} onOpen={openRaid} />
      {tab === "armies" && <ArmyPanel key={alertPanel?.sequence} data={data} engine={engine}
        initialView={alertPanel?.target.type === "army" ? "field" : undefined}
        onCommand={onCommand} onClose={() => setTab(null)} onFocus={(id) => { focusUnit(id); setTab(null); }}
        onTestBattle={() => { setSpeed(0); setBattle("s_goldshire"); }} />}
      {selectedUnit != null && <UnitPanel data={data} state={state} engine={engine} unit={selectedUnit} onCommand={onCommand} onClose={() => setSelectedUnit(null)} local={!!regional} />}
      {selectedUnits.length > 1 && <div className="unit-selection-status" role="status">
        Zaznaczone oddziały: {selectedUnits.length}
        <button type="button" className="btn" onClick={() => setUnitSelection([])}>Odznacz</button>
      </div>}
      <Outliner data={data} state={state} engine={engine} onFocus={focusCity} onCommand={onCommand} onOpenHeroes={() => setTab("heroes")} selectedUnits={selectedUnits} onSelectUnit={focusUnit} />
      {!regional && <MapModes mode={mode} onMode={setMode} fog={fog} onFog={changeFog} />}
      {ctx && (
        <ContextMenu data={data} state={state} engine={engine} menu={ctx} selectedUnit={selectedUnit} selectedUnits={selectedUnits} onCommand={onCommand} onOpenCity={focusCity} onOpenOutpost={openOutpost} onSelectUnit={setSelectedUnit} onClose={() => setCtx(null)} />
      )}
      {state.log.length > 0 && (
        <button type="button" className="lastevent" onClick={() => setTab("chronicle")}>
          <span className="chip" style={{ background: data.scenario.factions.find((f) => f.id === state.log[state.log.length - 1].faction)?.color }} />{" "}
          {state.log[state.log.length - 1].text}
        </button>
      )}
      {!fight && !newestNotice && !state.war?.pending && <SeaStory data={data} engine={engine} onCommand={onCommand} />}
      {!fight && <EventPopup data={data} engine={engine} onCommand={onCommand} onFocus={focusCity} onSeaBattle={setSeaBattle} onBattle={(record) => setFight({ record, deploying: false })} />}
      {(() => {
        const record = seaBattle == null ? undefined : state.naval?.battles.find((b) => b.id === seaBattle);
        return record && <SeaBattleView data={data} record={record} onClose={() => setSeaBattle(null)} />;
      })()}
      {raidTalk && !fight && !state.war?.pending && !state.factions[state.player]?.notices?.length && raidLater !== raidNow!.key &&
        <RaidCallWindow data={data} engine={engine} run={raidNow!.run} onCommand={onCommand} onLater={() => setRaidLater(raidNow!.key)} onBattle={(record) => setFight({ record, deploying: false })} />}
      {raidTalk && raidLater === raidNow!.key &&
        <button type="button" className="btn delve-waiting raid-waiting" onClick={() => setRaidLater(undefined)}>Rajd czeka na decyzję</button>}
      {tale && !raidOpen && !fight && !state.war?.pending && !state.factions[state.player]?.notices?.length && taleLater !== tale.id &&
        <TaleWindow data={data} engine={engine} tale={tale} onCommand={onCommand} onLater={() => setTaleLater(tale.id)} />}
      {delve && !raidOpen && !fight && (!tale || taleLater === tale.id) && !state.war?.pending && !state.factions[state.player]?.notices?.length && (!delveKey || putOff !== delveKey) &&
        <DelveStoryWindow engine={engine} run={delve} onCommand={onCommand} onLater={() => setPutOff(delveKey)} />}
      {delve && delveKey && putOff === delveKey &&
        <button type="button" className="btn delve-waiting" onClick={() => setPutOff(undefined)}>Drużyna czeka na decyzję</button>}
      {tale && taleLater === tale.id &&
        <button type="button" className="btn delve-waiting tale-waiting" onClick={() => setTaleLater(undefined)}>Wydarzenie czeka na decyzję</button>}
      {client.speed === 0 && <div className="paused">PAUZA</div>}
      {toast && <div className="toast">{toast}</div>}
      {issues.length > 0 && <div className="dataerr">Dane mapy mają {issues.length} błędów walidacji – sprawdź w edytorze.</div>}
      {town && !battle && <TownView data={data} engine={engine} city={town} onBattle={(id) => setBattle(id)}
        onClose={() => { setTown(null); if (location.hash.startsWith("#osada=")) history.replaceState(null, "", location.pathname + location.search); }} />}
      {state.war?.pending && !fight && (
        <BattlePrompt data={data} engine={engine} record={state.war.pending}
          onDeploy={() => setFight({ record: state.war!.pending!.id, deploying: true })}
          onAuto={() => onCommand({ type: "fightBattle", faction: state.player })} />
      )}
      {fight && (() => {
        const record = fight.deploying ? state.war?.pending : state.war?.history.find((b) => b.id === fight.record);
        const shown = record ?? (fight.deploying ? state.war?.history.find((b) => b.id === fight.record) : undefined);
        if (!shown) return null;
        return <CampaignBattle key={fight.record} data={data} engine={engine} record={shown}
          onFight={fight.deploying && record ? (deploy) => onCommand({ type: "fightBattle", faction: state.player, deploy }) : undefined}
          onClose={() => setFight(null)} />;
      })()}
      {battle && <TestBattle data={data} engine={engine} city={battle} onClose={() => { setBattle(null); if (location.hash.startsWith("#bitwa")) history.replaceState(null, "", location.pathname + location.search); }} />}
      {menu && (
        <GameMenu
          data={data}
          realm={state.player}
          onElwynnMap={canOpenElwynn ? () => setElwynnOpen(true) : undefined}
          onClose={() => setMenu(false)}
          onQuickSave={() => save(false)}
          onQuickLoad={() => load(JSON.parse(localStorage.getItem(saveKey(data.world.id)) ?? localStorage.getItem(saveKey("kalimdor")) ?? "null"))}
          onExport={() => save(true)}
          onImport={(s) => load(s)}
        />
      )}
      {elwynnOpen && <ElwynnPencilMap world={data.world} onClose={closeElwynn} onEnter={(region) => {
        closeElwynn();
        changeRegionView(region);
      }} />}
    </div>
  );
}
