import { useEffect, useMemo, useRef } from "react";
import { RESEARCH_FIELDS, type ResearchField, type TechnologyDef } from "../../core/data/research";
import type { Id } from "../../core/data/types";
import { Icon } from "./Icon";
import { racePicture } from "./raceArt";

export const researchTiers = ["I", "II", "III", "IV", "V"];

const artworkOrder: Record<ResearchField, string[]> = {
  magic: ["arcana", "wards", "runes", "light", "alchemy", "enchanting", "battle", "passages", "anomalies", "cleansing"],
  engineering: ["farming", "forestry", "mining", "metallurgy", "building", "industry", "roads", "forts", "siege", "sailing"],
  society: ["administration", "colonies", "education", "health", "trade", "law", "military", "diplomacy", "culture", "chronicles"],
};

export function ResearchArtwork({ technology }: { technology: TechnologyDef }) {
  const key = technology.artwork ?? technology.id.split(".")[1];
  const index = artworkOrder[technology.field].indexOf(key);
  const picture = index < 0 && racePicture("dwarf", "research", key);
  if (picture) return <div className="research-art" aria-hidden="true"><span style={{ backgroundImage: `url(${picture})`, backgroundSize: "cover" }} /></div>;
  if (index < 0) return <div className="research-art research-art-fallback" aria-hidden="true"><Icon name={RESEARCH_FIELDS[technology.field].icon} /></div>;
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

function layoutResearch(technologies: TechnologyDef[]) {
  const columns = new Map<string, TechnologyDef[][]>();
  for (const tech of technologies) {
    const column = columns.get(tech.branch) ?? researchTiers.map(() => []);
    const tier = column[tech.tier - 1];
    if (!tier) continue;
    tier.push(tech);
    columns.set(tech.branch, column);
  }
  const columnWidth = Math.max(100, ...[...columns.values()].flatMap((column) => column.map((tier) => tier.length * (nodeSize + 5) + 10)));
  const nodes = [...columns.values()].flatMap((column, columnIndex) => column.flatMap((entries, tier) =>
    entries.map((tech, index) => ({
      tech,
      x: tierLabelWidth + columnWidth * (columnIndex + .5) + (index - (entries.length - 1) / 2) * (nodeSize + 5),
      y: tierTop + tierHeight * tier + 30 + (index % 2 ? 17 : 0),
    }))));
  return {
    branches: [...columns.keys()],
    columnWidth,
    width: tierLabelWidth + columns.size * columnWidth + 8,
    height: tierTop + tierHeight * researchTiers.length,
    nodes,
  };
}

export function ResearchGraph({ technologies, selected, status, matches, onSelect }: {
  technologies: TechnologyDef[];
  selected: Id | undefined;
  status: (id: Id) => NodeStatus;
  matches: ReadonlySet<Id> | undefined;
  onSelect: (id: Id) => void;
}) {
  const layout = useMemo(() => layoutResearch(technologies), [technologies]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const selectedNode = useRef<HTMLButtonElement>(null);
  const earnedIds = layout.nodes.filter(({ tech }) => status(tech.id) === "complete").map(({ tech }) => tech.id).join("\n");
  const matchedIds = matches && [...matches].join("\n");

  useEffect(() => {
    selectedNode.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);

  useEffect(() => {
    const layer = canvas.current;
    const ctx = layer?.getContext("2d");
    if (!layer || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    layer.width = layout.width * ratio;
    layer.height = layout.height * ratio;
    ctx.scale(ratio, ratio);
    const byId = new Map(layout.nodes.map((node) => [node.tech.id, node]));
    const earnedNodes = new Set(earnedIds.split("\n"));
    const matchedNodes = matchedIds !== undefined ? new Set(matchedIds.split("\n")) : undefined;
    for (const destination of layout.nodes) {
      const { tech, x, y } = destination;
      const links = [...(tech.requires ?? []).map((id) => ({ id, optional: false })),
        ...(tech.requiresAny ?? []).map((id) => ({ id, optional: true }))];
      for (const { id, optional } of links) {
        const origin = byId.get(id);
        if (!origin) continue;
        const focused = selected === id || selected === tech.id;
        const visible = !matchedNodes || matchedNodes.has(id) || matchedNodes.has(tech.id);
        const earned = earnedNodes.has(id);
        const head = y - nodeSize / 2 - 3;
        const tail = origin.y + nodeSize / 2;
        const middle = (head + tail) / 2;
        ctx.strokeStyle = focused ? "#f5d490" : earned ? "#c89d51" : "#726d64";
        ctx.globalAlpha = !visible ? .22 : focused || earned ? .95 : .7;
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
  }, [layout, matchedIds, selected, earnedIds]);

  return (
    <div className="research-graph-viewport" aria-label="Drzewo technologii">
      <div className="research-graph" style={{ width: layout.width, height: layout.height }}>
        {layout.branches.map((name, index) => <span className="research-branch" key={name}
          style={{ left: tierLabelWidth + index * layout.columnWidth, width: layout.columnWidth }}>{name}</span>)}
        {researchTiers.map((tier, index) => <div className="research-tier-line" key={tier} style={{ top: tierTop - 15 + index * tierHeight }}>
          <span aria-label={`Poziom ${tier}`}>{tier}</span>
        </div>)}
        <canvas aria-hidden="true" ref={canvas} className="research-links" />
        {layout.nodes.map(({ tech, x, y }) => {
          const state = status(tech.id);
          const chosen = tech.id === selected;
          return <button type="button" className={`research-node research-node-${state}${matches && !matches.has(tech.id) ? " research-node-dim" : ""}`}
            key={tech.id} ref={chosen ? selectedNode : undefined} style={{ left: x, top: y, width: nodeSize, height: nodeSize }}
            title={tech.name} aria-label={`${tech.name} · ${statusNames[state]}`} aria-pressed={chosen} onClick={() => onSelect(tech.id)}>
            <ResearchArtwork technology={tech} />
            {(state === "active" || state === "complete") && <span className="research-node-milestone" aria-hidden="true">{state === "complete" ? "✓" : "•"}</span>}
          </button>;
        })}
      </div>
    </div>
  );
}
