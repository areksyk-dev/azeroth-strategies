import type { CSSProperties, ReactNode } from "react";
import { Icon } from "../Icon";
import "./window.css";

export interface RailEntry { id: string; title: ReactNode; note?: ReactNode; color?: string; progress?: number; icon?: string; attention?: boolean }
type Stat = { label: string; value: ReactNode; note?: ReactNode };

/** The frame of every side window: a title bar, an optional list on the left, a header picture and separate modules. */
export function GameWindow({ kind, icon, label, size = "medium", rail, chosen, onChoose, title, sub, color, stats, actions, onClose, children }: {
  kind: string; icon: string; label?: string; size?: "medium" | "wide";
  rail?: RailEntry[]; chosen?: string; onChoose?: (id: string) => void;
  title: ReactNode; sub?: ReactNode; color?: string;
  stats?: Stat[];
  actions?: ReactNode; onClose: () => void; children: ReactNode;
}) {
  return (
    <section className={`gwin gwin-${size} wframe`} aria-label={label ?? kind}>
      <header className="titlebar gwin-bar">
        <Icon name={icon} color="#e2bb70" size={16} />
        <h2>{kind}</h2>
        <button className="x" onClick={onClose} title="Zamknij"><Icon name="close" size={12} flat /></button>
      </header>
      <div className={rail ? "gwin-cols" : "gwin-cols single"}>
        {rail && <Rail entries={rail} chosen={chosen} onChoose={onChoose} />}
        <div className="gwin-view">
          <Hero title={title} sub={sub} color={color} stats={stats} />
          {actions && <div className="gwin-actions">{actions}</div>}
          <div className="gwin-body">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function Module({ title, wide, children }: { title: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? "gwin-module wide" : "gwin-module"}>
      <h4>{title}</h4>
      {children}
    </section>
  );
}

function Rail({ entries, chosen, onChoose }: { entries: RailEntry[]; chosen?: string; onChoose?: (id: string) => void }) {
  return (
    <nav className="gwin-rail">
      {entries.map((e) => (
        <button type="button" key={e.id} className={e.attention ? "gwin-tab attention" : "gwin-tab"} aria-pressed={chosen === e.id} onClick={() => onChoose?.(e.id)} style={e.color ? { borderLeftColor: e.color } : undefined}>
          <b>{e.icon && <Icon name={e.icon} size={15} />} {e.title}</b>
          {e.note && <small>{e.note}</small>}
          {e.progress != null && <span className="gwin-meter"><span style={{ width: `${Math.min(100, e.progress * 100)}%` }} /></span>}
        </button>
      ))}
    </nav>
  );
}

function Hero({ title, sub, color, stats }: { title: ReactNode; sub?: ReactNode; color?: string; stats?: Stat[] }) {
  return (
    <div className="gwin-hero" style={color ? { "--hero": color } as CSSProperties : undefined}>
      <h3>{title}</h3>
      {sub && <p>{sub}</p>}
      {stats && <dl className="gwin-stats">
        {stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd>{s.note && <small>{s.note}</small>}</div>)}
      </dl>}
    </div>
  );
}

/** A full-width panel in the same shape: its sections on the left, a header picture, then the section itself. */
export function RailWindow({ className, label, icon, heading, closeLabel, bodyClass, rail, chosen, onChoose, title, sub, color, stats, onClose, children }: {
  className: string; label: string; icon: string; heading: string; closeLabel: string; bodyClass?: string;
  rail: RailEntry[]; chosen: string; onChoose: (id: string) => void;
  title: ReactNode; sub?: ReactNode; color: string; stats?: Stat[]; onClose: () => void; children: ReactNode;
}) {
  return (
    <aside className={`${className} raid-look wframe`} aria-label={label}>
      <header className="titlebar leadership-head">
        <Icon name={icon} size={18} />
        <h2>{heading}</h2>
        <button type="button" className="x" aria-label={closeLabel} onClick={onClose}><Icon name="close" size={14} /></button>
      </header>
      <div className="gwin-cols">
        <Rail entries={rail} chosen={chosen} onChoose={onChoose} />
        <div className="gwin-view">
          <Hero title={title} sub={sub} color={color} stats={stats} />
          <div className={bodyClass ? `leadership-body ${bodyClass}` : "leadership-body"}>{children}</div>
        </div>
      </div>
    </aside>
  );
}
