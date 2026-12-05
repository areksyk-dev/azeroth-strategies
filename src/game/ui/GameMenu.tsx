import { useRef } from "react";
import type { SaveFile } from "../../core/sim/save";

export function GameMenu(p: { onClose: () => void; onQuickSave: () => void; onQuickLoad: () => void; onExport: () => void; onImport: (s: SaveFile) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const run = (f: () => void) => () => {
    f();
    p.onClose();
  };
  return (
    <div className="modal-bg" onClick={p.onClose}>
      <div className="modal wframe" onClick={(e) => e.stopPropagation()}>
        <div className="titlebar">Menu gry</div>
        <div className="modal-body">
        <button onClick={run(p.onQuickSave)}>Szybki zapis</button>
        <button onClick={run(p.onQuickLoad)}>Szybki odczyt</button>
        <button onClick={run(p.onExport)}>Zapisz do pliku…</button>
        <button onClick={() => file.current?.click()}>Wczytaj z pliku…</button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            p.onImport(JSON.parse(await f.text()));
            p.onClose();
          }}
        />
        <a className="btn" href={`${import.meta.env.BASE_URL}editor.html`}>Edytor mapy</a>
        <button onClick={() => location.reload()}>Nowa gra</button>
        <button className="ghost" onClick={p.onClose}>Wróć do gry</button>
        <p className="muted tiny">Skróty: Spacja – pauza, 1–5 – prędkość, WASD/strzałki – kamera, kółko – zoom, Home – wycentruj.</p>
        </div>
      </div>
    </div>
  );
}
