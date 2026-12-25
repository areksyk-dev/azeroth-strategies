import type { ReactNode } from "react";
import { Icon } from "../Icon";
import "./window.css";

export interface RailEntry { id: string; title: ReactNode; note?: ReactNode; color?: string; progress?: number }

/** The frame of every side window: a title bar, an optional list on the left, a header picture and separate modules. */
export function GameWindow({ kind, icon, label, size = "medium", rail, chosen, onChoose, title, sub, color, stats, actions, onClose, children }: {
  kind: string; icon: string; label?: string; size?: "medium" | "wide";
  rail?: RailEntry[]; chosen?: string; onChoose?: (id: string) => void;
  title: ReactNode; sub?: ReactNode; color?: string;
  stats?: { label: string; value: ReactNode; note?: ReactNode }[];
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
        {rail && <nav className="gwin-rail">
          {rail.map((e) => (
            <button type="button" key={e.id} className="gwin-tab" aria-pressed={chosen === e.id} onClick={() => onChoose?.(e.id)} style={e.color ? { borderLeftColor: e.color } : undefined}>
              <b>{e.title}</b>
              {e.note && <small>{e.note}</small>}
              {e.progress != null && <span className="gwin-meter"><span style={{ width: `${Math.min(100, e.progress * 100)}%` }} /></span>}
            </button>
          ))}
        </nav>}
        <div className="gwin-view">
          <div className="gwin-hero" style={color ? { "--hero": color } as React.CSSProperties : undefined}>
            <h3>{title}</h3>
            {sub && <p>{sub}</p>}
            {stats && <dl className="gwin-stats">
              {stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd>{s.note && <small>{s.note}</small>}</div>)}
            </dl>}
          </div>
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
