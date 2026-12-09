import { useId, useRef, useState } from "react";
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

export function ResourceLedger({ engine }: { engine: Engine }) {
  const [hovered, setHovered] = useState<Id>();
  const [opened, setOpened] = useState<Id>();
  const panel = useRef<HTMLDivElement>(null);
  const activeTrigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const faction = engine.state.factions[engine.state.player];
  const resources = engine.content.resources.filter((resource) => resource.topBar);
  const selected = resources.find((resource) => resource.id === opened);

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
    setHovered(undefined);
    setOpened(resource);
    panel.current?.showPopover();
  }

  return <section className="resources" aria-label="Zasoby kampanii">
    {resources.map((resource) => {
      const stock = faction.resources[resource.id] ?? 0;
      const change = faction.income[resource.id] ?? 0;
      return <div className="resource-item" key={resource.id} onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(resource.id);
      }} onPointerLeave={() => setHovered(undefined)}>
        <button type="button" className="res" aria-label={`${resource.name}, zapas ${decimal.format(stock)}, bilans ${signed(change, decimal)}`}
          aria-controls={panelId} aria-expanded={opened === resource.id} onClick={(event) => openLedger(resource.id, event.currentTarget)}>
          <span className="slot res-ico"><Icon name={resource.icon} color={resource.color} size={19} /></span>
          <span className="res-amount">{compact.format(Math.floor(stock))}</span>
          <span className={`res-inc ${valueClass(change)}`}>{signed(Math.trunc(change), compact)}</span>
        </button>
        {!opened && hovered === resource.id && <div className="tooltip resource-preview" aria-hidden="true">
          <div className="tooltip-title">{resource.name}</div>
          <Balance resource={resource} engine={engine} detailed={false} />
        </div>}
      </div>;
    })}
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
