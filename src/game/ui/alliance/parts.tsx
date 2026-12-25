import { useState, type ReactNode } from "react";
import type { ChamberDef } from "../../../core/data/alliances";
import type { ResourceBag } from "../../../core/data/types";
import type { DiplomacyAct, Evaluation, Line } from "../../../core/sim/diplomacy";
import type { GameData, Id } from "../../../core/data/types";
import type { Engine } from "../../../core/sim/engine";
import { Icon } from "../Icon";

export type ViewProps = { data: GameData; engine: Engine; act: (a: DiplomacyAct) => void };

export const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);
export const tone = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");

export function Lines({ lines, total }: { lines: Line[]; total?: number }) {
  return <ul className="dip-lines">
    {lines.map((l, i) => <li key={i}><span>{l.label}</span><b className={tone(l.value)}>{Math.abs(l.value) >= 1000 ? (l.value > 0 ? "zawsze" : "nigdy") : signed(l.value)}</b></li>)}
    {total !== undefined && Math.abs(total) < 900 && <li className="dip-total"><span>Razem</span><b className={tone(total)}>{signed(total)}</b></li>}
  </ul>;
}

/** Why someone thinks what it thinks: a chip that opens the reasons. */
export function Why({ evaluation, children, className = "" }: { evaluation: Evaluation; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return <span className="dip-score">
    <button type="button" className={`dip-chip ${className}`} aria-expanded={open} title="Kliknij, aby zobaczyć powody" onClick={() => setOpen(!open)}>{children}</button>
    {open && <Lines lines={evaluation.lines} total={evaluation.score} />}
  </span>;
}

/** A button that asks once more before a step with a price. */
export function Sure({ label, warn, onConfirm, disabled, title }: { label: string; warn: ReactNode; onConfirm: () => void; disabled?: boolean; title?: string }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className="city-button dip-danger" disabled={disabled} title={title} onClick={() => setAsk(true)}>{label}</button>;
  return <div className="dip-confirm parchment">
    <div>{warn}</div>
    <div className="dip-row">
      <button type="button" className="city-button dip-danger" onClick={() => { setAsk(false); onConfirm(); }}>Tak, robimy to</button>
      <button type="button" className="city-button" onClick={() => setAsk(false)}>Anuluj</button>
    </div>
  </div>;
}

export const enough = (have: ResourceBag, cost: ResourceBag) => Object.entries(cost).every(([k, v]) => (have[k] ?? 0) >= (v ?? 0));

export interface Seat { faction: Id; name: string; color: string; weight: number; choice?: "yes" | "no" | "abstain"; leader: boolean; delegate: boolean }

const CHOICES = { yes: "za", no: "przeciw", abstain: "wstrzymuje się" } as const;

/** The hall: seats in a half circle (round a fire for the Horde), as many as the votes of each realm. */
export function Hall({ seats, chamber }: { seats: Seat[]; chamber: ChamberDef }) {
  const total = seats.reduce((s, x) => s + x.weight, 0) || 1;
  const count = 66, rows = 4;
  const share = seats.map((s) => ({ s, n: s.weight ? Math.max(1, Math.round((s.weight / total) * count)) : 0 }));
  const all = share.flatMap(({ s, n }) => Array.from({ length: n }, () => s));
  const round = chamber.style === "horde" || chamber.style === "grove";
  const spread = round ? Math.PI * 1.62 : Math.PI;
  const radii = Array.from({ length: rows }, (_, i) => 52 + i * 17);
  const sum = radii.reduce((a, b) => a + b, 0);
  const spots: { x: number; y: number; at: number }[] = [];
  let left = all.length;
  radii.forEach((r, i) => {
    const n = i === rows - 1 ? left : Math.min(left, Math.round((all.length * r) / sum));
    left -= n;
    for (let k = 0; k < n; k++) {
      const at = n === 1 ? 0.5 : k / (n - 1);
      const angle = Math.PI / 2 + spread / 2 - at * spread;
      spots.push({ x: 130 + Math.cos(angle) * r, y: (round ? 108 : 122) - Math.sin(angle) * r, at });
    }
  });
  // Neighbouring seats belong to one realm: fill the hall from one side to the other.
  spots.sort((a, b) => a.at - b.at);
  return <svg className="senate-hall" viewBox={round ? "0 0 260 205" : "0 0 260 142"} role="img" aria-label={`${chamber.name}: ${seats.map((s) => `${s.name} ${s.weight}`).join(", ")}`}>
    {round
      ? <g><circle cx="130" cy="108" r="26" className="senate-hearth" /><path d="M130 88c9 11 12 17 12 24a12 12 0 0 1-24 0c0-5 3-8 5-12c2 4 4 5 5 5c2-6 1-11 2-17z" className="senate-fire" /></g>
      : <g><path d="M96 124h68v9H96z" className="senate-table" /><path d="M126 108h8v16h-8z" className="senate-table" /></g>}
    {spots.map((p, i) => {
      const s = all[i];
      return <circle key={i} cx={p.x} cy={p.y} r="5.4" fill={s.color} className={`senate-seat ${s.choice ?? ""}`} strokeDasharray={s.delegate ? "2 2" : undefined}>
        <title>{`${s.name}: ${s.weight} głosów${s.choice ? `, ${CHOICES[s.choice]}` : ""}${s.leader ? " (przywódca)" : s.delegate ? " (delegat)" : ""}`}</title>
      </circle>;
    })}
  </svg>;
}

export function Swatch({ color, name, children }: { color: string; name: string; children?: ReactNode }) {
  return <span className="senate-name"><i style={{ background: color }} />{name}{children}</span>;
}

/** Yes and no as one bar with the line a motion must cross. */
export function VoteBar({ yes, no, threshold }: { yes: number; no: number; threshold: number }) {
  const all = yes + no;
  return <div className="senate-bar" role="img" aria-label={`Za ${yes}, przeciw ${no}`}>
    <i className="yes" style={{ width: `${all ? (yes / all) * 100 : 0}%` }} /><i className="no" style={{ width: `${all ? (no / all) * 100 : 0}%` }} />
    <b style={{ left: `${threshold * 100}%` }} title={`Potrzeba więcej niż ${Math.round(threshold * 100)}% oddanych głosów`} />
  </div>;
}

export const colorOf = (data: GameData, f: Id) => data.scenario.factions.find((x) => x.id === f)?.color ?? "#888";

export function Need({ ok, reason }: { ok: boolean; reason?: string }) {
  return ok ? null : <small className="neg"><Icon name="close" size={10} /> {reason}</small>;
}
