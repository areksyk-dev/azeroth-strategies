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

export function ResourceLedger({ engine, onOpenDiplomacy }: { engine: Engine; onOpenDiplomacy: () => void }) {
  const [hovered, setHovered] = useState<{ id: Id; left: number; top: number }>();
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
    <div className="resource-list" onScroll={() => setHovered(undefined)}>
      {resources.map((resource) => {
        const stock = faction.resources[resource.id] ?? 0;
        const change = faction.income[resource.id] ?? 0;
        return <button type="button" className="res" key={resource.id} aria-label={`${resource.name}, zapas ${decimal.format(stock)}, bilans ${signed(change, decimal)}`}
          aria-controls={panelId} aria-expanded={opened === resource.id} onClick={(event) => openLedger(resource.id, event.currentTarget)}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return;
            const rect = event.currentTarget.getBoundingClientRect();
            setHovered({ id: resource.id, left: Math.max(8, Math.min(rect.left, window.innerWidth - 318)), top: rect.bottom + 5 });
          }} onPointerLeave={() => setHovered(undefined)}>
          <span className="slot res-ico"><Icon name={resource.icon} color={resource.color} size={20} /></span>
          <span className="res-amount">{compact.format(Math.floor(stock))}</span>
          <span className={`res-inc ${valueClass(change)}`}>{signed(change, compact)}</span>
        </button>;
      })}
    </div>
    <button type="button" className="res res-envoys" aria-label={`Wolni dyplomaci: ${freeEnvoys} z ${envoyLimit}. Otwórz dyplomację.`}
      data-exhausted={freeEnvoys === 0} onClick={onOpenDiplomacy}>
      <span className="slot res-ico"><Icon name="dove" size={20} /></span>
      <span className="res-envoys-count">{freeEnvoys}<span> / {envoyLimit}</span></span>
      <span className="res-envoys-label">Wolni dyplomaci</span>
    </button>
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
