import type { ReactNode } from "react";
import "./story-window.css";

export interface StoryOption {
  key: string | number;
  label: string;
  /** 0..1; missing = always works. */
  chance?: number;
  /** What is tested, or what it costs. */
  hint?: string;
  onChoose: () => void;
}

/** Word for a chance, so the number is not carried by colour alone. */
export const chanceWord = (chance: number) => (chance >= 0.8 ? "pewne" : chance >= 0.6 ? "dobre" : chance >= 0.4 ? "ryzykowne" : "rozpaczliwe");

/**
 * The window of a choice event, shared by every kind of expedition. It knows nothing about
 * dungeons or ships: the caller passes texts, choices and what happens when they are pressed.
 */
export function StoryWindow({ title, meta, text, picture, result, options, away, children }: {
  title: string;
  /** Small line above the text: where, which step, date. */
  meta?: ReactNode;
  text: string;
  /** An illustration, when there is one. */
  picture?: ReactNode;
  /** What came of the previous choice, shown above the text. */
  result?: { success: boolean; checked: boolean; choice: string; text: string; lines: string[] };
  options: StoryOption[];
  /** The way home (or another quiet button), apart from the choices. */
  away?: { label: string; hint?: string; onChoose: () => void };
  /** Extra content between the text and the choices (party condition, ships…). */
  children?: ReactNode;
}) {
  return (
    <div className="story-wrap">
      <section className="story-window wframe" role="dialog" aria-label={title}>
        <div className="titlebar">{title}</div>
        <div className="story-body parchment">
          {meta && <p className="story-meta">{meta}</p>}
          {picture && <div className="story-picture">{picture}</div>}
          {result && (
            <div className={`story-result ${result.success ? "good" : "bad"}`}>
              <b>{result.checked ? (result.success ? "Udało się" : "Nie udało się") : "Wybór"}: {result.choice}</b>
              <p>{result.text}</p>
              {result.lines.length > 0 && <ul>{result.lines.map((l, i) => <li key={i} className={l.startsWith("-") ? "neg" : ""}>{l}</li>)}</ul>}
            </div>
          )}
          {text && <p className="story-text">{text}</p>}
          {children}
        </div>
        <div className="story-options">
          {options.map((o, i) => (
            <button type="button" key={o.key} className="story-option" autoFocus={i === 0} onClick={o.onChoose}>
              <span className="story-label">{o.label}</span>
              {(o.hint || o.chance !== undefined) && (
                <span className="story-odds">
                  {o.hint}{o.hint && o.chance !== undefined ? " · " : ""}
                  {o.chance !== undefined && <b>{Math.round(o.chance * 100)}% ({chanceWord(o.chance)})</b>}
                </span>
              )}
            </button>
          ))}
          {away && (
            <button type="button" className="story-option story-away" onClick={away.onChoose}>
              <span className="story-label">{away.label}</span>
              {away.hint && <span className="story-odds">{away.hint}</span>}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
