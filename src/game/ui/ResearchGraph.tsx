import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchField, type TechnologyDef } from "../../core/data/research";
import type { Id } from "../../core/data/types";
import { Icon } from "./Icon";
import { racePicture } from "./raceArt";

export const researchTiers = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

const artworkOrder: Record<ResearchField, string[]> = {
  magic: ["arcana", "wards", "runes", "light", "alchemy", "enchanting", "battle", "passages", "anomalies", "cleansing"],
  engineering: ["farming", "forestry", "mining", "metallurgy", "building", "industry", "roads", "forts", "siege", "sailing"],
  society: ["administration", "colonies", "education", "health", "trade", "law", "military", "diplomacy", "culture", "chronicles"],
};

/** Signs of the branches only one race knows, until they have pictures of their own. */
const branchIcons: Record<string, string> = {
  parliament: "crown", town_charters: "scroll", chivalry: "helm", church_militant: "banner", conjuration: "crystal", high_masonry: "castle", royal_arsenal: "sword",
  runecraft: "stone", ancestors: "people", deepdelving: "ore", blackpowder: "flask", brewing: "wheat", clan_moot: "shield", steamworks: "gear", stoneshaping: "stone", vaultkeeping: "coins", silverwork: "ring",
  warpath: "sword", glory: "horns", wolf_kennels: "paw", red_forges: "anvil", palisades: "castle", arena: "shield", spirit_wolves: "flame", war_paint: "glove", wreckers: "gear",
  great_circle: "sun", totemcraft: "layers", wildshape: "paw", herds: "horns", lodge_building: "tent", herbalism: "wheat", wandering: "road", elders: "scroll", hidework: "boot",
};

export function ResearchArtwork({ technology }: { technology: TechnologyDef }) {
  const key = technology.artwork ?? technology.id.split(".")[1];
  const index = artworkOrder[technology.field].indexOf(key);
  const picture = index < 0 && racePicture(technology.race ?? "", "research", key);
  if (picture) return <div className="research-art" aria-hidden="true"><span style={{ backgroundImage: `url(${picture})`, backgroundSize: "cover" }} /></div>;
  if (index < 0) return <div className="research-art research-art-fallback" aria-hidden="true"><Icon name={branchIcons[key] ?? RESEARCH_FIELDS[technology.field].icon} /></div>;
  return <div className="research-art" aria-hidden="true">
    <span style={{
      backgroundImage: `url(${import.meta.env.BASE_URL}art/research-${technology.field}.jpg)`,
      backgroundPosition: `${index % 5 * 25}% ${Math.floor(index / 5) * 100}%`,
    }} />
  </div>;
}

export type NodeStatus = "active" | "ready" | "complete" | "locked";

export const statusNames: Record<NodeStatus, string> = {
  active: "W toku",
  ready: "Dostępna karta",
  complete: "Ukończono",
  locked: "Niedostępna",
};

const tierTop = 67;
const tierHeight = 99;
const tierLabelWidth = 45;
const nodeSize = 39;
const bandGap = 54;
/** Browsers refuse larger canvases. */
const maxCanvas = 16000;
const minZoom = .18, maxZoom = 1.4;

type Technologies = readonly TechnologyDef[];

/** One band per field, a column per branch, a row per tier. Branches only this race knows come first, endless studies last. */
function layoutResearch(technologies: Technologies) {
  const fields = RESEARCH_AREAS.filter((field) => technologies.some((tech) => tech.field === field));
  const nodes: { tech: TechnologyDef; x: number; y: number }[] = [];
  const branches: { name: string; field: ResearchField; race: boolean; x: number; y: number; width: number }[] = [];
  const bands: { field: ResearchField; top: number }[] = [];
  let width = 0, top = 0;
  for (const field of fields) {
    const columns = new Map<string, TechnologyDef[][]>();
    for (const tech of technologies) {
      if (tech.field !== field) continue;
      const column = columns.get(tech.branch) ?? researchTiers.map(() => []);
      columns.set(tech.branch, column);
      column[tech.tier - 1]?.push(tech);
    }
    const isOwn = (column: TechnologyDef[][]) => column.some((tier) => tier.some((tech) => tech.race && tech.kind !== "repeatable"));
    const isEndless = (column: TechnologyDef[][]) => column.every((tier) => tier.every((tech) => tech.kind === "repeatable"));
    const sorted = [...columns].sort((a, b) => Number(isEndless(a[1])) - Number(isEndless(b[1])) || Number(isOwn(b[1])) - Number(isOwn(a[1])));
    bands.push({ field, top });
    let left = tierLabelWidth;
    for (const [name, column] of sorted) {
      const columnWidth = Math.max(100, ...column.map((tier) => tier.length * (nodeSize + 5) + 10));
      branches.push({ name, field, race: isOwn(column), x: left, y: top + 12, width: columnWidth });
      column.forEach((entries, tier) => entries.forEach((tech, index) => nodes.push({
        tech,
        x: left + columnWidth / 2 + (index - (entries.length - 1) / 2) * (nodeSize + 5),
        y: top + tierTop + tierHeight * tier + 30 + (index % 2 ? 17 : 0),
      })));
      left += columnWidth;
    }
    width = Math.max(width, left + 8);
    top += tierTop + tierHeight * researchTiers.length + bandGap;
  }
  return { nodes, branches, bands, width, height: Math.max(0, top - bandGap) };
}

const clampZoom = (zoom: number) => Math.max(minZoom, Math.min(maxZoom, zoom));

/** The whole tree at a glance: every card a dot, the part on screen a frame. */
function Minimap({ layout, status, view, onJump }: {
  layout: ReturnType<typeof layoutResearch>;
  status: ReadonlyMap<Id, NodeStatus>;
  view: { left: number; top: number; width: number; height: number };
  onJump: (x: number, y: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = Math.min(230 / layout.width, 130 / layout.height);
  const width = Math.round(layout.width * scale), height = Math.round(layout.height * scale);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (const { tech, x, y } of layout.nodes) {
      const state = status.get(tech.id);
      ctx.globalAlpha = state === "locked" ? .75 : 1;
      ctx.fillStyle = state === "complete" ? "#ffd777" : state === "ready" || state === "active" ? "#ffffff" : RESEARCH_FIELDS[tech.field].color;
      const size = state === "locked" ? 1.6 : 3;
      ctx.fillRect(x * scale - size / 2, y * scale - size / 2, size, size);
    }
  }, [layout, status, scale, width, height]);
  const jump = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onJump((event.clientX - box.left) / scale, (event.clientY - box.top) / scale);
  };
  return <div className="research-minimap" aria-hidden="true" style={{ width, height }}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); jump(event); }}
    onPointerMove={(event) => { if (event.buttons) jump(event); }}>
    <canvas ref={canvas} width={width * 2} height={height * 2} style={{ width, height }} />
    <i style={{ left: view.left * scale, top: view.top * scale, width: Math.min(width, view.width * scale), height: Math.min(height, view.height * scale) }} />
  </div>;
}

export const ResearchGraph = memo(function ResearchGraph({ technologies, selected, status, matches, onSelect }: {
  technologies: Technologies;
  selected: Id | undefined;
  status: ReadonlyMap<Id, NodeStatus>;
  matches: ReadonlySet<Id> | undefined;
  onSelect: (id: Id) => void;
}) {
  const layout = useMemo(() => layoutResearch(technologies), [technologies]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const selectedNode = useRef<HTMLButtonElement>(null);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState({ left: 0, top: 0, width: 0, height: 0 });
  /** The point of the tree to keep in place, and where on screen, once the new zoom is drawn. */
  const anchor = useRef<{ x: number; y: number; atX: number; atY: number }>(undefined);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean }>(undefined);

  const look = () => {
    const box = viewport.current;
    if (box) setView({ left: box.scrollLeft / zoom, top: box.scrollTop / zoom, width: box.clientWidth / zoom, height: box.clientHeight / zoom });
  };
  const zoomTo = (next: number, atX?: number, atY?: number) => {
    const box = viewport.current;
    if (!box) return;
    const x = atX ?? box.clientWidth / 2, y = atY ?? box.clientHeight / 2;
    anchor.current = { x: (box.scrollLeft + x) / zoom, y: (box.scrollTop + y) / zoom, atX: x, atY: y };
    setZoom(clampZoom(next));
  };
  useLayoutEffect(() => {
    const box = viewport.current, keep = anchor.current;
    if (box && keep) box.scrollTo(keep.x * zoom - keep.atX, keep.y * zoom - keep.atY);
    anchor.current = undefined;
    look();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, layout]);

  // React listens to the wheel passively; zooming has to stop the scroll.
  useEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const frame = box.getBoundingClientRect();
      zoomTo(zoom * Math.exp(-event.deltaY / 400), event.clientX - frame.left, event.clientY - frame.top);
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  });

  useEffect(() => {
    selectedNode.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);

  useEffect(() => {
    const layer = canvas.current;
    const ctx = layer?.getContext("2d");
    if (!layer || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, maxCanvas / Math.max(layout.width, layout.height, 1), Math.sqrt(4e7 / Math.max(1, layout.width * layout.height)));
    layer.width = layout.width * ratio;
    layer.height = layout.height * ratio;
    ctx.scale(ratio, ratio);
    const byId = new Map(layout.nodes.map((node) => [node.tech.id, node]));
    for (const destination of layout.nodes) {
      const { tech, x, y } = destination;
      const links = [...(tech.requires ?? []).map((id) => ({ id, optional: false })),
        ...(tech.requiresAny ?? []).map((id) => ({ id, optional: true }))];
      for (const { id, optional } of links) {
        const origin = byId.get(id);
        if (!origin) continue;
        const focused = selected === id || selected === tech.id;
        const visible = !matches || matches.has(id) || matches.has(tech.id);
        const earned = status.get(id) === "complete";
        // Ties between branches run long: they stay faint until one of their ends is picked.
        const far = origin.tech.branch !== tech.branch;
        const head = y - nodeSize / 2 - 3;
        const tail = origin.y + nodeSize / 2;
        const middle = (head + tail) / 2;
        ctx.strokeStyle = focused ? "#f5d490" : far ? "#9d86c9" : earned ? "#c89d51" : "#726d64";
        ctx.globalAlpha = !visible ? .12 : focused ? .95 : far ? .3 : earned ? .95 : .7;
        ctx.lineWidth = focused ? 2 : 1;
        ctx.setLineDash(optional ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(origin.x, tail);
        ctx.bezierCurveTo(origin.x, middle, x, middle, x, head);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(x, head + 2);
        ctx.lineTo(x - 3, head - 4);
        ctx.lineTo(x + 3, head - 4);
        ctx.fill();
      }
    }
  }, [layout, matches, selected, status]);

  const fit = () => {
    const box = viewport.current;
    if (box) zoomTo(Math.min(box.clientWidth / layout.width, box.clientHeight / layout.height));
  };

  return (
    <div className="research-graph-frame">
      <div className="research-graph-viewport" aria-label="Drzewo technologii" ref={viewport} onScroll={look}
        onPointerDown={(event) => {
          if (event.pointerType === "touch" || event.button !== 0) return;
          const box = event.currentTarget;
          drag.current = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (!from) return;
          if (!event.buttons) { drag.current = undefined; return; }
          const dx = event.clientX - from.x, dy = event.clientY - from.y;
          if (!from.moved && Math.hypot(dx, dy) < 5) return;
          if (!from.moved) event.currentTarget.setPointerCapture(event.pointerId);
          from.moved = true;
          event.currentTarget.scrollTo(from.left - dx, from.top - dy);
        }}
        onPointerUp={() => { drag.current = undefined; }}>
        <div className="research-graph-size" style={{ width: layout.width * zoom, height: layout.height * zoom }}>
          <div className="research-graph" style={{ width: layout.width, height: layout.height, transform: `scale(${zoom})` }}>
            {layout.bands.map(({ field, top }) => <div key={field} className="research-band" style={{ top, height: tierTop + tierHeight * researchTiers.length, color: RESEARCH_FIELDS[field].color }}>
              {layout.bands.length > 1 && <b>{RESEARCH_FIELDS[field].name}</b>}
              {researchTiers.map((tier, index) => <div className="research-tier-line" key={tier} style={{ top: tierTop - 15 + index * tierHeight }}>
                <span aria-label={`Poziom ${tier}`}>{tier}</span>
              </div>)}
            </div>)}
            {layout.branches.map((branch) => <span className="research-branch" key={`${branch.field}.${branch.name}`} data-race={branch.race}
              style={{ left: branch.x, top: branch.y, width: branch.width }}>{branch.name}</span>)}
            <canvas aria-hidden="true" ref={canvas} className="research-links" />
            {layout.nodes.map(({ tech, x, y }) => {
              const state = status.get(tech.id) ?? "locked";
              const chosen = tech.id === selected;
              return <button type="button" className={`research-node research-node-${state}${matches && !matches.has(tech.id) ? " research-node-dim" : ""}`}
                data-kind={tech.kind} data-race={!!tech.race}
                key={tech.id} ref={chosen ? selectedNode : undefined} style={{ left: x, top: y, width: nodeSize, height: nodeSize }}
                title={tech.name} aria-label={`${tech.name} · ${statusNames[state]}`} aria-pressed={chosen} onClick={() => onSelect(tech.id)}>
                <ResearchArtwork technology={tech} />
                {(state === "active" || state === "complete") && <span className="research-node-milestone" aria-hidden="true">{state === "complete" ? "✓" : "•"}</span>}
              </button>;
            })}
          </div>
        </div>
      </div>
      <div className="research-zoom" role="group" aria-label="Powiększenie drzewa">
        <button type="button" aria-label="Pomniejsz" onClick={() => zoomTo(zoom / 1.3)}>−</button>
        <button type="button" onClick={fit}>Całość</button>
        <button type="button" onClick={() => zoomTo(1)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Powiększ" onClick={() => zoomTo(zoom * 1.3)}>+</button>
      </div>
      {(layout.width > view.width * 1.2 || layout.height > view.height * 1.2) && <Minimap layout={layout} status={status} view={view} onJump={(x, y) => {
        const box = viewport.current;
        box?.scrollTo(x * zoom - box.clientWidth / 2, y * zoom - box.clientHeight / 2);
      }} />}
    </div>
  );
});
