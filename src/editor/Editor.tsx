import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ContentDef, FeatureKind, Id, Vec2, WorldDef } from "../core/data/types";
import { migrateWorld } from "../core/data/migrate";
import { regionLabelPoint, regionRings } from "../core/geo/geometry";
import { validateWorld, type Issue } from "../core/data/validate";
import { LOCAL_WORLD_KEY } from "../shared/loadData";
import { idbGet, idbSet } from "./idb";
import {
  addMissingWildRoads, addRegion, addRoadLine, addVertex, deleteRegion, deleteVertex, emptyWorld, mergeVertices, moveVertex, nearestEdge, nearestVertex,
  reassignSettlements, regionAt, splitEdge, traceAlongBorder, uniqueId,
} from "./model";
import { PropertiesPanel, ValidationPanel, ImportDialog, ReferenceControls } from "./panels";

export type Tool = "select" | "region" | "road" | "settlement" | "feature";
export type Selection = { kind: "region" | "vertex" | "road" | "settlement" | "feature" | "area" | "continent" | "world"; id: Id } | null;

type DraftPoint = { kind: "vertex"; id: Id } | { kind: "edge"; a: Id; b: Id; p: Vec2 } | { kind: "free"; p: Vec2 };

const AUTOSAVE_KEY = "azs.editor.autosave";
const REF_KEY = "reference-image";

const TOOLS: { id: Tool; name: string; key: string; help: string }[] = [
  { id: "select", name: "Zaznacz", key: "V", help: "Klik: zaznacz. Przeciągnij wierzchołek, by go przesunąć (upuść na inny, by scalić). Dwuklik na granicy: nowy wierzchołek. Delete: usuń." },
  { id: "region", name: "Podregion", key: "R", help: "Klikaj punkty obwiedni. Punkty przyciągają się do wierzchołków i granic. Dwa kolejne punkty na granicy sąsiada: obwiednia pójdzie po jego granicy. Enter lub klik w pierwszy punkt: zamknij. Backspace: cofnij punkt. Esc: anuluj." },
  { id: "road", name: "Droga", key: "D", help: "Klikaj punkty drogi, Enter lub dwuklik kończy. Droga jest cięta na granicach: każdy odcinek łączy dwa sąsiednie podregiony. Szlak morski i portal łączą tylko pierwszy i ostatni podregion. Rodzaj drogi wybierz pod narzędziami. Esc: anuluj." },
  { id: "settlement", name: "Osada", key: "S", help: "Klik w podregionie stawia osadę. Nazwę i typ ustawisz w panelu po prawej." },
  { id: "feature", name: "Woda / góry", key: "T", help: "Jezioro i góry: klikaj punkty obrysu. Rzeka: klikaj punkty jej biegu (szerokość zmienisz w panelu). Rodzaj wybierz pod narzędziami. Enter lub dwuklik kończy. To tylko wygląd mapy: ruch wyznaczają drogi." },
];

export function Editor({ content, shipped }: { content: ContentDef; shipped: WorldDef }) {
  const [world, setWorld] = useState<WorldDef>(() => {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    return saved ? migrateWorld(JSON.parse(saved)) : shipped;
  });
  const [past, setPast] = useState<WorldDef[]>([]);
  const [future, setFuture] = useState<WorldDef[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<Selection>(null);
  const [view, setView] = useState({ x: -40, y: -40, k: 0.8 });
  const [draft, setDraft] = useState<DraftPoint[]>([]);
  const [roadDraft, setRoadDraft] = useState<Vec2[]>([]);
  const [roadKind, setRoadKind] = useState<Id>("road");
  const [featureKind, setFeatureKind] = useState<FeatureKind>("lake");
  const [activeArea, setActiveArea] = useState<Id | undefined>(undefined);
  const [cursor, setCursor] = useState<Vec2>([0, 0]);
  const [refImg, setRefImg] = useState<{ url: string; w: number; h: number } | null>(null);
  const [refVisible, setRefVisible] = useState(true);
  const [tab, setTab] = useState<"props" | "issues">("props");
  const [importOpen, setImportOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: "vertex" | "settlement" | "pan"; id?: Id; start: Vec2; base: WorldDef; moved: boolean } | null>(null);
  const spaceDown = useRef(false);

  // ------------------------------------------------------------ history
  const commit = useCallback(
    (next: WorldDef, base: WorldDef = world) => {
      setPast((p) => [...p.slice(-99), base]);
      setFuture([]);
      setWorld(next);
    },
    [world],
  );
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [world, ...f]);
    setWorld(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, world]);
    setWorld(future[0]);
    setFuture((f) => f.slice(1));
  };

  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(world)), 400);
    return () => clearTimeout(t);
  }, [world]);

  useEffect(() => {
    idbGet<Blob>(REF_KEY).then((b) => b && loadRefBlob(b, false));
  }, []);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((x) => (x === m ? null : x)), 3500);
  };

  // ------------------------------------------------------------ coordinates
  const toWorld = (cx: number, cy: number): Vec2 => {
    const r = svgRef.current!.getBoundingClientRect();
    return [(cx - r.left) / view.k + view.x, (cy - r.top) / view.k + view.y];
  };
  const snapPx = 10 / view.k;

  const fitView = useCallback(() => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const k = Math.min(r.width / (world.size[0] + 80), r.height / (world.size[1] + 80));
    setView({ k, x: -40 - (r.width / k - world.size[0] - 80) / 2, y: -40 });
  }, [world.size]);
  useEffect(fitView, []);

  // ------------------------------------------------------------ reference image
  const loadRefBlob = async (blob: Blob, persist = true) => {
    const url = URL.createObjectURL(blob);
    const bmp = await createImageBitmap(blob);
    setRefImg({ url, w: bmp.width, h: bmp.height });
    if (persist) await idbSet(REF_KEY, blob);
    setWorld((w) => (w.reference ? w : { ...w, reference: { x: 0, y: 0, scale: 1, opacity: 0.6 } }));
  };

  // ------------------------------------------------------------ drafting
  const draftPos = (d: DraftPoint): Vec2 => (d.kind === "vertex" ? world.vertices[d.id] : d.p);

  const snapPoint = (p: Vec2): DraftPoint => {
    const v = nearestVertex(world, p, snapPx);
    if (v) return { kind: "vertex", id: v };
    const e = nearestEdge(world, p, snapPx * 0.8);
    if (e) return { kind: "edge", a: e.a, b: e.b, p: e.point };
    return { kind: "free", p };
  };

  const addDraftPoint = (p: Vec2) => {
    const s = snapPoint(p);
    if (draft.length >= 3 && s.kind === "vertex" && draft[0].kind === "vertex" && s.id === draft[0].id) return closeDraft();
    if (draft.length >= 3 && Math.hypot(draftPos(draft[0])[0] - p[0], draftPos(draft[0])[1] - p[1]) < snapPx) return closeDraft();
    const last = draft[draft.length - 1];
    const next = [...draft];
    if (last?.kind === "vertex" && s.kind === "vertex" && last.id !== s.id) {
      const path = traceAlongBorder(world, last.id, s.id);
      if (path) for (const id of path) next.push({ kind: "vertex", id });
    }
    next.push(s);
    setDraft(next);
  };

  const closeDraft = () => {
    if (draft.length < 3) return;
    let w = world;
    const ids: Id[] = [];
    for (const d of draft) {
      if (d.kind === "vertex") ids.push(d.id);
      else if (d.kind === "edge") {
        const r = splitEdge(w, d.a, d.b, d.p);
        w = r.world;
        ids.push(r.id);
      } else {
        const r = addVertex(w, d.p);
        w = r.world;
        ids.push(r.id);
      }
    }
    const area = world.areas.some((a) => a.id === activeArea) ? activeArea : world.areas[0]?.id;
    const r = addRegion(w, ids, { terrain: "plains", area });
    commit(r.world);
    setDraft([]);
    setSel({ kind: "region", id: r.id });
    setTab("props");
  };

  const finishRoad = () => {
    if (roadDraft.length >= 2) {
      const line = roadDraft.map(([x, y]) => [Math.round(x), Math.round(y)] as Vec2);
      const r = addRoadLine(world, line, roadKind);
      if (r.ids.length) {
        commit(r.world);
        setSel({ kind: "road", id: r.ids[r.ids.length - 1] });
        flash(r.ids.length > 1 ? `Dodano ${r.ids.length} odcinki drogi (cięte na granicach podregionów).` : "Dodano drogę.");
      } else flash("Droga musi zaczynać się i kończyć w różnych podregionach (albo taka droga już jest).");
    }
    setRoadDraft([]);
  };

  const finishFeature = () => {
    // A river is drawn along its course (a line with a width), a lake or mountains as an outline.
    const line = featureKind === "river" || featureKind === "ridge";
    if (roadDraft.length >= (line ? 2 : 3)) {
      const w = structuredClone(world);
      w.features ??= [];
      const id = uniqueId(`${featureKind}_`, w.features.map((f) => f.id));
      const points = roadDraft.map(([x, y]) => [Math.round(x), Math.round(y)] as Vec2);
      w.features.push(featureKind === "river" ? { id, kind: featureKind, points, width: 8 } : { id, kind: featureKind, points });
      commit(w);
      setSel({ kind: "feature", id });
    }
    setRoadDraft([]);
  };

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        spaceDown.current = true;
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (t) {
        setTool(t.id);
        setDraft([]);
        setRoadDraft([]);
      }
      if (e.key === "Escape") {
        setDraft([]);
        setRoadDraft([]);
      }
      if (e.key === "Enter") {
        if (tool === "region") closeDraft();
        if (tool === "road") finishRoad();
        if (tool === "feature") finishFeature();
      }
      if (e.key === "Backspace" && tool === "region") setDraft((d) => d.slice(0, -1));
      if (e.key === "Backspace" && (tool === "road" || tool === "feature")) setRoadDraft((d) => d.slice(0, -1));
      if ((e.key === "Delete" || (e.key === "Backspace" && tool === "select")) && sel) deleteSelection();
      if (e.key === "f" || e.key === "F") fitView();
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDown.current = false;
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  });

  const deleteSelection = () => {
    if (!sel) return;
    let w = world;
    if (sel.kind === "region") w = deleteRegion(world, sel.id);
    else if (sel.kind === "vertex") w = deleteVertex(world, sel.id);
    else if (sel.kind === "road") w = { ...world, roads: world.roads.filter((r) => r.id !== sel.id) };
    else if (sel.kind === "settlement") w = { ...world, settlements: world.settlements.filter((r) => r.id !== sel.id) };
    else if (sel.kind === "feature") w = { ...world, features: (world.features ?? []).filter((f) => f.id !== sel.id) };
    else return;
    commit(w);
    setSel(null);
  };

  // ------------------------------------------------------------ pointer
  const onPointerDown = (e: React.PointerEvent) => {
    const p = toWorld(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    if (e.button === 1 || e.button === 2 || spaceDown.current) {
      drag.current = { kind: "pan", start: [e.clientX, e.clientY], base: world, moved: false };
      return;
    }
    if (e.button !== 0) return;
    if (tool === "select") {
      const target = (e.target as Element).closest("[data-kind]") as HTMLElement | null;
      const kind = target?.dataset.kind, id = target?.dataset.id;
      if (kind === "vertex" && id) {
        drag.current = { kind: "vertex", id, start: p, base: world, moved: false };
        setSel({ kind: "vertex", id });
        return;
      }
      if (kind === "settlement" && id) {
        drag.current = { kind: "settlement", id, start: p, base: world, moved: false };
        setSel({ kind: "settlement", id });
        return;
      }
      if ((kind === "road" || kind === "feature") && id) {
        setSel({ kind, id });
        setTab("props");
        return;
      }
      const r = regionAt(world, p);
      setSel(r ? { kind: "region", id: r.id } : { kind: "world", id: world.id });
      setTab("props");
    } else if (tool === "region") addDraftPoint(p);
    else if (tool === "road") {
      const s = world.settlements.find((x) => Math.hypot(x.pos[0] - p[0], x.pos[1] - p[1]) < snapPx);
      setRoadDraft((d) => [...d, s ? s.pos : p]);
    } else if (tool === "feature") {
      setRoadDraft((d) => [...d, p]);
    } else if (tool === "settlement") {
      const r = regionAt(world, p);
      if (!r) return flash("Osadę można postawić tylko wewnątrz podregionu.");
      const w = structuredClone(world);
      const id = uniqueId("s_", w.settlements.map((s) => s.id));
      w.settlements.push({ id, name: `Osada ${w.settlements.length + 1}`, kind: "village", region: r.id, pos: [Math.round(p[0]), Math.round(p[1])] });
      commit(w);
      setSel({ kind: "settlement", id });
      setTab("props");
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toWorld(e.clientX, e.clientY);
    setCursor(p);
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    if (d.kind === "pan") {
      const dx = (e.clientX - d.start[0]) / view.k, dy = (e.clientY - d.start[1]) / view.k;
      d.start = [e.clientX, e.clientY];
      setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
    } else if (d.kind === "vertex" && d.id) {
      setWorld((w) => moveVertex(w, d.id!, p));
    } else if (d.kind === "settlement" && d.id) {
      setWorld((w) => ({ ...w, settlements: w.settlements.map((s) => (s.id === d.id ? { ...s, pos: [Math.round(p[0]), Math.round(p[1])] as Vec2 } : s)) }));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved || d.kind === "pan") return;
    const p = toWorld(e.clientX, e.clientY);
    if (d.kind === "vertex" && d.id) {
      const target = nearestVertex(world, p, snapPx, d.id);
      const next = target ? mergeVertices(world, d.id, target) : world;
      commit(next, d.base);
      if (target) setSel({ kind: "vertex", id: target });
    } else if (d.kind === "settlement") {
      commit(reassignSettlements(world), d.base);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const p = toWorld(e.clientX, e.clientY);
    if (tool === "road") return finishRoad();
    if (tool === "feature") return finishFeature();
    if (tool !== "select") return;
    const edge = nearestEdge(world, p, snapPx);
    if (edge) {
      const r = splitEdge(world, edge.a, edge.b, edge.point);
      commit(r.world);
      setSel({ kind: "vertex", id: r.id });
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const p = toWorld(e.clientX, e.clientY);
    const k = Math.min(40, Math.max(0.05, view.k * Math.exp(-e.deltaY * 0.0015)));
    setView({ k, x: p[0] - (p[0] - view.x) * (view.k / k), y: p[1] - (p[1] - view.y) * (view.k / k) });
  };

  // ------------------------------------------------------------ derived
  const terrainColor = useMemo(() => new Map(content.terrains.map((t) => [t.id, t.color])), [content]);
  const roadStyle = useMemo(
    () =>
      new Map(
        content.roadKinds.map((k) => [k.id, { stroke: k.color, strokeWidth: Math.max(1.5, k.width * 0.6), strokeDasharray: k.dash?.join(" ") } as React.CSSProperties]),
      ),
    [content],
  );
  const deferredWorld = useDeferredValue(world);
  const issues: Issue[] = useMemo(() => validateWorld(deferredWorld, content), [deferredWorld, content]);
  const errorCount = issues.filter((i) => i.severity === "error").length;
  const badRegions = useMemo(() => new Set(issues.filter((i) => i.severity === "error" && i.kind === "region").map((i) => i.record)), [issues]);
  const labels = useMemo(() => new Map(deferredWorld.regions.map((r) => [r.id, regionLabelPoint(deferredWorld, r)])), [deferredWorld]);

  const showAllVertices = Object.keys(world.vertices).length < 6000 && view.k > 0.6 && (tool === "select" || tool === "region");
  const selectedRegion = sel?.kind === "region" ? world.regions.find((r) => r.id === sel.id) : undefined;
  const visibleVertexIds = showAllVertices ? Object.keys(world.vertices) : selectedRegion ? selectedRegion.parts.flat() : [];

  const focusIssue = (i: Issue) => {
    if (!i.record) return;
    let p: Vec2 | undefined;
    if (i.kind === "region") {
      const r = world.regions.find((x) => x.id === i.record);
      if (r) {
        p = labels.get(r.id) ?? regionRings(world, r)[0]?.[0];
        setSel({ kind: "region", id: r.id });
      }
    } else if (i.kind === "settlement") {
      const s = world.settlements.find((x) => x.id === i.record);
      if (s) {
        p = s.pos;
        setSel({ kind: "settlement", id: s.id });
      }
    } else if (i.kind === "vertex") {
      p = world.vertices[i.record];
      setSel({ kind: "vertex", id: i.record });
    } else if (i.kind === "road") {
      const r = world.roads.find((x) => x.id === i.record);
      if (r) {
        p = r.points[0];
        setSel({ kind: "road", id: r.id });
      }
    }
    if (p) {
      const rect = svgRef.current!.getBoundingClientRect();
      const k = Math.max(view.k, 1.5);
      setView({ k, x: p[0] - rect.width / 2 / k, y: p[1] - rect.height / 2 / k });
    }
  };

  // ------------------------------------------------------------ file ops
  const download = (name: string, text: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name;
    a.click();
  };
  const exportWorld = () => {
    const w = { ...world, dataVersion: world.dataVersion + 1 };
    setWorld(w);
    download(`${w.id}.json`, JSON.stringify(w, null, 1));
    if (errorCount) flash(`Wyeksportowano, ale dane mają ${errorCount} błędów walidacji.`);
  };
  const openWorld = async (f: File) => {
    try {
      const w = migrateWorld(JSON.parse(await f.text()));
      if (!w.regions || !w.vertices) throw new Error("brak regionów lub wierzchołków");
      commit(w);
      setSel(null);
      setTimeout(fitView, 0);
    } catch (err) {
      flash(`Nie udało się otworzyć pliku: ${String(err)}`);
    }
  };
  const testInGame = () => {
    localStorage.setItem(LOCAL_WORLD_KEY, JSON.stringify(world));
    window.open(`${import.meta.env.BASE_URL}index.html?world=editor`, "_blank");
  };

  const ref = world.reference;
  const toolHelp = TOOLS.find((t) => t.id === tool)?.help;

  return (
    <div className="editor">
      <header className="ed-top">
        <span className="ed-title">Edytor mapy</span>
        <FileButton label="Otwórz…" accept=".json,application/json" onFile={openWorld} />
        <button onClick={exportWorld} title="Pobierz plik JSON świata (do public/data/worlds/)">Eksportuj JSON</button>
        <button onClick={() => setImportOpen(true)}>Import z obrazka…</button>
        <button
          onClick={() => {
            if (confirm("Zacząć od pustej mapy? (Cofnij przywróci obecną)")) {
              commit(emptyWorld(world.size));
              setSel(null);
            }
          }}
        >
          Nowa
        </button>
        <button onClick={() => commit(structuredClone(shipped))} title="Wczytaj mapę dołączoną do gry">Mapa gry</button>
        <span className="sep" />
        <button onClick={undo} disabled={!past.length} title="Cofnij (Ctrl+Z)">↶</button>
        <button onClick={redo} disabled={!future.length} title="Ponów (Ctrl+Y)">↷</button>
        <span className="sep" />
        <button
          onClick={() => {
            const r = addMissingWildRoads(world, content);
            commit(r.world);
            flash(r.ids.length ? `Dodano ${r.ids.length} przejść „Bezdroża” między sąsiadami bez drogi.` : "Każda para sąsiadów ma już drogę.");
          }}
          title="Między sąsiednimi podregionami, które nie mają żadnej drogi, dodaj przejście „Bezdroża” (wolne)"
        >
          Bezdroża dla sąsiadów
        </button>
        <button onClick={() => commit(reassignSettlements(world))}>Przypisz osady</button>
        <span className="sep" />
        <button className="primary" onClick={testInGame}>Testuj w grze ▶</button>
        <a className="ed-link" href={`${import.meta.env.BASE_URL}index.html`}>← Gra</a>
      </header>

      <aside className="ed-tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={tool === t.id ? "on" : ""}
            onClick={() => {
              setTool(t.id);
              setDraft([]);
              setRoadDraft([]);
                  }}
            title={`${t.name} (${t.key})`}
          >
            <b>{t.key}</b>
            <span>{t.name}</span>
          </button>
        ))}
        {tool === "road" && (
          <select value={roadKind} onChange={(e) => setRoadKind(e.target.value)} title="Rodzaj drogi">
            {content.roadKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.speed}/dzień)
              </option>
            ))}
          </select>
        )}
        {tool === "feature" && (
          <select value={featureKind} onChange={(e) => setFeatureKind(e.target.value as FeatureKind)} title="Rodzaj obiektu">
            <option value="lake">Jezioro</option>
            <option value="sea">Morze</option>
            <option value="river">Rzeka</option>
            <option value="lava">Lawa</option>
            <option value="mountains">Góry</option>
            <option value="ridge">Skarpa (linia)</option>
          </select>
        )}
        {tool === "region" && world.areas.length > 0 && (
          <select value={activeArea ?? world.areas[0].id} onChange={(e) => setActiveArea(e.target.value)} title="Region, do którego trafi nowy podregion">
            {world.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <ReferenceControls
          has={!!refImg}
          visible={refVisible}
          onVisible={setRefVisible}
          reference={ref}
          onChange={(r) => setWorld((w) => ({ ...w, reference: r }))}
          onFile={(f) => loadRefBlob(f)}
          onFit={() => refImg && setWorld((w) => ({ ...w, reference: { x: 0, y: 0, opacity: w.reference?.opacity ?? 0.6, scale: Math.min(w.size[0] / refImg.w, w.size[1] / refImg.h) } }))}
        />
      </aside>

      <main className="ed-canvas">
        <svg
          ref={svgRef}
          className={`tool-${tool}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onDoubleClick={onDoubleClick}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <g transform={`scale(${view.k}) translate(${-view.x} ${-view.y})`}>
            <rect x={0} y={0} width={world.size[0]} height={world.size[1]} className="ed-bounds" />
            {refImg && refVisible && ref && (
              <image href={refImg.url} x={ref.x} y={ref.y} width={refImg.w * ref.scale} height={refImg.h * ref.scale} opacity={ref.opacity} style={{ imageRendering: view.k > 3 ? "pixelated" : "auto" }} />
            )}
            {world.regions.map((r) => (
              <path
                key={r.id}
                d={r.parts.map((ring) => "M" + ring.map((v) => world.vertices[v]?.join(" ")).join("L") + "Z").join("")}
                className={`ed-region ${sel?.kind === "region" && sel.id === r.id ? "sel" : ""} ${badRegions.has(r.id) ? "bad" : ""}`}
                fill={terrainColor.get(r.terrain) ?? "#999"}
                fillOpacity={refImg && refVisible ? 0.35 : 0.8}
              />
            ))}
            {(world.features ?? []).map((f) => {
              const cls = `ed-feature ${f.kind} ${sel?.kind === "feature" && sel.id === f.id ? "sel" : ""}`;
              const pts = (r: Vec2[]) => r.map((p) => p.join(",")).join(" ");
              if (f.width || f.kind === "ridge")
                return <polyline key={f.id} data-kind="feature" data-id={f.id} points={pts(f.points)} className={`${cls} line`} style={f.width ? { strokeWidth: f.width } : undefined} />;
              const d = [f.points, ...(f.holes ?? [])].map((r) => `M${pts(r)}Z`).join(" ");
              return <path key={f.id} data-kind="feature" data-id={f.id} d={d} fillRule="evenodd" className={cls} />;
            })}
            {world.roads.map((r) => (
              <polyline key={r.id} data-kind="road" data-id={r.id} points={r.points.map((p) => p.join(",")).join(" ")} className={`ed-road ${sel?.kind === "road" && sel.id === r.id ? "sel" : ""}`} style={roadStyle.get(r.kind)} />
            ))}
            {world.settlements.map((s) => (
              <circle key={s.id} data-kind="settlement" data-id={s.id} cx={s.pos[0]} cy={s.pos[1]} r={6 / Math.sqrt(view.k)} className={`ed-settlement ${sel?.kind === "settlement" && sel.id === s.id ? "sel" : ""}`} />
            ))}
            {view.k > 0.35 &&
              world.regions.map((r) => {
                const p = labels.get(r.id);
                return p ? (
                  <text key={r.id} x={p[0]} y={p[1]} className="ed-label" fontSize={13 / view.k}>
                    {r.name}
                  </text>
                ) : null;
              })}
            {visibleVertexIds.map((id) => {
              const v = world.vertices[id];
              return v ? <circle key={id} data-kind="vertex" data-id={id} cx={v[0]} cy={v[1]} r={4 / view.k} className={`ed-vertex ${sel?.kind === "vertex" && sel.id === id ? "sel" : ""}`} /> : null;
            })}
            {draft.length > 0 && (
              <>
                <polyline points={[...draft.map(draftPos), cursor].map((p) => p.join(",")).join(" ")} className="ed-draft" />
                {draft.map((d, i) => {
                  const p = draftPos(d);
                  return <circle key={i} cx={p[0]} cy={p[1]} r={5 / view.k} className={`ed-draft-pt ${d.kind}`} />;
                })}
              </>
            )}
            {roadDraft.length > 0 && <polyline points={[...roadDraft, cursor].map((p) => p.join(",")).join(" ")} className={tool === "feature" ? "ed-feature draft" : "ed-road draft"} />}
          </g>
        </svg>
        <div className="ed-status">
          <span>
            x {cursor[0].toFixed(0)} · y {cursor[1].toFixed(0)} · zoom {(view.k * 100).toFixed(0)}%
          </span>
          <span>
            {world.continents.length} kont. · {world.areas.length} regionów · {world.regions.length} podregionów · {Object.keys(world.vertices).length} wierzchołków · {world.roads.length} dróg · {world.settlements.length} osad
          </span>
          <button className={errorCount ? "err" : "ok"} onClick={() => setTab("issues")}>
            {errorCount ? `${errorCount} błędów` : "Brak błędów"}
          </button>
        </div>
        {toolHelp && <div className="ed-help">{toolHelp} Kółko: zoom, prawy przycisk lub spacja: przesuwanie, F: dopasuj widok.</div>}
        {msg && <div className="ed-msg">{msg}</div>}
      </main>

      <aside className="ed-side">
        <div className="ed-tabs">
          <button className={tab === "props" ? "on" : ""} onClick={() => setTab("props")}>
            Właściwości
          </button>
          <button className={tab === "issues" ? "on" : ""} onClick={() => setTab("issues")}>
            Walidacja ({issues.length})
          </button>
        </div>
        {tab === "props" ? (
          <PropertiesPanel world={world} content={content} sel={sel ?? { kind: "world", id: world.id }} onChange={(w) => commit(w)} onSelect={setSel} onDelete={deleteSelection} />
        ) : (
          <ValidationPanel issues={issues} onPick={focusIssue} />
        )}
      </aside>

      {importOpen && (
        <ImportDialog
          world={world}
          onClose={() => setImportOpen(false)}
          onImported={(w, png, replaced) => {
            commit(w);
            setSel(null);
            if (replaced) loadRefBlob(png).then(() => setWorld((x) => ({ ...x, reference: { x: 0, y: 0, scale: 1, opacity: 0.5 } })));
            setTimeout(fitView, 0);
          }}
        />
      )}
    </div>
  );
}

export function FileButton({ label, accept, onFile }: { label: string; accept: string; onFile: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button onClick={() => ref.current?.click()}>{label}</button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}
