import { useEffect, useId, useRef, useState } from "react";
import type { Id, ResourceDef } from "../../core/data/types";
import type { Engine } from "../../core/sim/engine";
import { Icon } from "./Icon";

const compact = new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 1 });
const decimal = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
const signed = (amount: number, format: Intl.NumberFormat) => (amount > 0 ? "+" : amount < 0 ? "−" : "") + format.format(Math.abs(amount));
const valueClass = (amount: number) => amount > 0 ? "pos" : amount < 0 ? "neg" : "";

function Balance({ resource, engine, detailed }: { resource: ResourceDef; engine: Engine; detailed: boolean }) {
  const faction = engine.state.factions[engine.state.player];
  const forecast = engine.monthlyBalance(faction.id);
  const total = forecast.total[resource.id] ?? 0;
  const rows = forecast.lines.filter((line) => line.bag[resource.id]);
  return <>
    {detailed && resource.description && <p className="resource-description">{resource.description}</p>}
    <dl className="resource-balance">
      <div><dt>Zapas</dt><dd>{decimal.format(faction.resources[resource.id] ?? 0)}</dd></div>
      {rows.map((line, index) => {
        const amount = line.bag[resource.id] ?? 0;
        return <div key={index}><dt>{line.label}</dt><dd className={valueClass(amount)}>{signed(amount, decimal)}</dd></div>;
      })}
      <div className="resource-total"><dt>Prognoza miesięczna</dt><dd className={valueClass(total)}>{signed(total, decimal)}</dd></div>
    </dl>
  </>;
}

type Group = "research" | "special";
type Section = { group: Group } | { ids: Id[] };

/* The order of the bar, as in Stellaris: what is built from, what is made of it, what is studied, what power rests on. */
const SECTIONS: Section[] = [
  { ids: ["gold", "food", "wood", "stone", "ore"] },
  { ids: ["alloys", "goods"] },
  { group: "special" },
  { group: "research" },
  { ids: ["unity", "influence", "manpower"] },
];
const GROUP_NAMES: Record<Group, string> = { research: "Badania", special: "Magia i rzadkie surowce" };
const groupOf = (resource: ResourceDef): Group | undefined => resource.barGroup ?? (resource.usedBy ? "special" : undefined);

export function ResourceLedger({ engine, onOpenDiplomacy }: { engine: Engine; onOpenDiplomacy: () => void }) {
  const [hovered, setHovered] = useState<{ id: Id; left: number; top: number }>();
  const [drawer, setDrawer] = useState<{ group: Group; left: number; top: number }>();
  const closing = useRef<number>(undefined);
  const [opened, setOpened] = useState<Id>();
  const panel = useRef<HTMLDivElement>(null);
  const activeTrigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const faction = engine.state.factions[engine.state.player];
  // A raw material this people has no use for shows up once it is in the stores or on its way there.
  const race = engine.races.id(faction.id);
  const resources = engine.content.resources.filter((resource) => resource.topBar
    && (!resource.usedBy || resource.usedBy.includes(race) || faction.resources[resource.id] || faction.income[resource.id]));
  const selected = resources.find((resource) => resource.id === opened);
  const preview = hovered && resources.find((resource) => resource.id === hovered.id);
  const envoyLimit = engine.diplomacy.envoys(faction.id);
  const freeEnvoys = Math.max(0, envoyLimit - engine.diplomacy.envoysUsed(faction.id));

  const keepDrawer = () => window.clearTimeout(closing.current);
  function closeDrawer() {
    keepDrawer();
    setDrawer(undefined);
    setHovered(undefined);
  }
  /* The pointer may cross the gap between a group and its drawer. */
  function leaveDrawer() {
    keepDrawer();
    closing.current = window.setTimeout(closeDrawer, 220);
  }
  function openDrawer(group: Group, trigger: HTMLElement) {
    keepDrawer();
    if (drawer?.group === group) return;
    const rect = trigger.getBoundingClientRect();
    setHovered(undefined);
    setDrawer({ group, left: Math.max(8, Math.min(rect.left, window.innerWidth - 268)), top: rect.bottom + 4 });
  }
  useEffect(() => () => window.clearTimeout(closing.current), []);

  function closeLedger() {
    panel.current?.hidePopover();
    activeTrigger.current?.focus();
    setOpened(undefined);
  }

  function openLedger(resource: Id, trigger: HTMLButtonElement) {
    if (opened === resource && panel.current?.matches(":popover-open")) {
      closeLedger();
      return;
    }
    activeTrigger.current = trigger;
    closeDrawer();
    setOpened(resource);
    panel.current?.showPopover();
  }

  function showPreview(id: Id, element: HTMLElement, beside: boolean) {
    const rect = element.getBoundingClientRect();
    const width = 318;
    const left = !beside ? rect.left : rect.right + 6 + width > window.innerWidth ? rect.left - width + 2 : rect.right + 6;
    setHovered({ id, left: Math.max(8, Math.min(left, window.innerWidth - width)), top: beside ? rect.top : rect.bottom + 5 });
  }

  function tile(resource: ResourceDef, row = false) {
    const stock = faction.resources[resource.id] ?? 0;
    const change = faction.income[resource.id] ?? 0;
    return <button type="button" className={row ? "res res-row" : "res"} key={resource.id} aria-label={`${resource.name}, zapas ${decimal.format(stock)}, bilans ${signed(change, decimal)}`}
      aria-controls={panelId} aria-expanded={opened === resource.id} onClick={(event) => openLedger(resource.id, (row && event.currentTarget.closest(".res-group")?.querySelector<HTMLButtonElement>(".res-fold")) || event.currentTarget)}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") showPreview(resource.id, event.currentTarget, row); }}
      onPointerLeave={() => setHovered(undefined)}>
      <span className="res-ico"><Icon name={resource.icon} color={resource.color} size={20} /></span>
      {row && <span className="res-name">{resource.name}</span>}
      <span className="res-amount">{compact.format(Math.floor(stock))}</span>
      <span className={`res-inc ${valueClass(change)}`}>{signed(change, compact)}</span>
    </button>;
  }

  function groupTile(group: Group) {
    const members = resources.filter((resource) => groupOf(resource) === group);
    if (!members.length) return null;
    const short = members.filter((resource) => (faction.income[resource.id] ?? 0) < 0);
    const total = members.reduce((sum, resource) => sum + (faction.income[resource.id] ?? 0), 0);
    const open = drawer?.group === group;
    const drawerId = `${panelId}-${group}`;
    return <div className="res-group" key={group}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") openDrawer(group, event.currentTarget); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") leaveDrawer(); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeDrawer(); }}
      onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); closeDrawer(); } }}>
      <button type="button" className="res res-fold" aria-expanded={open} aria-controls={drawerId}
        aria-label={`${GROUP_NAMES[group]}${short.length ? `, ubywa: ${short.map((resource) => resource.name).join(", ")}` : ""}`}
        onClick={(event) => {
          // A mouse has opened it by hovering already; keys and fingers open and close it with the button.
          if (open && (event.nativeEvent as PointerEvent).pointerType !== "mouse") closeDrawer();
          else openDrawer(group, event.currentTarget);
        }}>
        {group === "research"
          ? <><span className="res-ico"><Icon name="res-research" color="#8fd0d8" size={20} /></span>
            <span className={`res-amount ${valueClass(total)}`}>{signed(total, compact)}</span></>
          : <span className="res-stack">{members.slice(0, 3).map((resource) => <Icon key={resource.id} name={resource.icon} color={resource.color} size={18} />)}</span>}
        {short.length > 0 && <span className="res-warn" aria-hidden="true">!</span>}
        <span className="res-caret" aria-hidden="true" />
      </button>
      {open && <div id={drawerId} className="res-drawer" role="group" aria-label={GROUP_NAMES[group]} style={{ left: drawer.left, top: drawer.top }}>
        <div className="res-drawer-title">{GROUP_NAMES[group]}<span>zapas · mies.</span></div>
        {members.map((resource) => tile(resource, true))}
      </div>}
    </div>;
  }

  /* A resource that no section names (a new one in the data) joins the last of them. */
  const placed = new Set(SECTIONS.flatMap((section) => "ids" in section ? section.ids : []));
  const strays = resources.filter((resource) => !groupOf(resource) && !placed.has(resource.id)).map((resource) => resource.id);

  return <section className="resources" aria-label="Zasoby kampanii">
    <div className="resource-list" onScroll={closeDrawer}>
      {SECTIONS.map((section, index) => <div className="res-section" key={index}>
        {"group" in section
          ? groupTile(section.group)
          : [...section.ids, ...index === SECTIONS.length - 1 ? strays : []].map((id) => {
            const resource = resources.find((candidate) => candidate.id === id && !groupOf(candidate));
            return resource && tile(resource);
          })}
      </div>)}
      <div className="res-section">
        <button type="button" className="res res-envoys" aria-label={`Wolni dyplomaci: ${freeEnvoys} z ${envoyLimit}. Otwórz dyplomację.`}
          title={`Wolni dyplomaci: ${freeEnvoys} z ${envoyLimit}`} data-exhausted={freeEnvoys === 0} onClick={onOpenDiplomacy}>
          <span className="res-ico"><Icon name="dove" size={20} /></span>
          <span className="res-envoys-count">{freeEnvoys}<span>/{envoyLimit}</span></span>
        </button>
      </div>
    </div>
    {!opened && hovered && preview &&
      <div className="tooltip resource-preview" aria-hidden="true" style={{ left: hovered.left, top: hovered.top }}>
        <div className="tooltip-title">{preview.name}</div>
        <Balance resource={preview} engine={engine} detailed={false} />
      </div>
    }
    <div id={panelId} ref={panel} className="resource-ledger wframe" popover="auto"
      role="region" aria-label={selected ? `Bilans · ${selected.name}` : "Bilans zasobów"}
      onToggle={(event) => { if (event.newState === "closed") setOpened(undefined); }}>
      {selected && <>
        <header className="titlebar">
          <Icon name={selected.icon} color={selected.color} size={18} />
          <h2>{selected.name}</h2>
          <button type="button" className="x" aria-label="Zamknij bilans" onClick={closeLedger}><Icon name="close" size={14} /></button>
        </header>
        <div className="parchment resource-ledger-page"><Balance resource={selected} engine={engine} detailed /></div>
      </>}
    </div>
  </section>;
}
