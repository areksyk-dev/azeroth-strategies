import { useEffect, useRef, useState } from "react";
import type { GameData, Id } from "../../core/data/types";
import type { SaveFile } from "../../core/sim/save";
import type { MapStyle } from "../map/MapView";
import { Icon } from "./Icon";

export function GameMenu(p: {
  onClose: () => void;
  onQuickSave: () => void;
  onQuickLoad: () => void;
  onExport: () => void;
  onImport: (s: SaveFile) => void;
  data: GameData;
  /** The realm the player leads now. */
  realm: Id;
  mapStyle?: MapStyle;
  onMapStyle: (style: MapStyle) => void;
  onElwynnMap?: () => void;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const realms = p.data.scenario.factions.filter((f) => f.playable);
  const [realm, setRealm] = useState(p.realm);
  const startNew = () => {
    const url = new URL(location.href);
    url.searchParams.set("realm", realm);
    url.hash = "";
    location.assign(url);
  };
  const chooseRace = () => {
    const url = new URL(location.href);
    url.searchParams.delete("realm");
    url.hash = "";
    location.assign(url);
  };
  useEffect(() => {
    menu.current?.showModal();
  }, []);
  const run = (f: () => void) => () => {
    f();
    p.onClose();
  };
  return (
      <dialog className="modal wframe" ref={menu} aria-labelledby="game-menu-title"
        onCancel={(event) => { event.preventDefault(); p.onClose(); }}
        onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
        onClick={(event) => { if (event.target === event.currentTarget) p.onClose(); }}>
        <div className="titlebar" id="game-menu-title"><Icon name="book" size={17} /> Menu gry</div>
        <div className="modal-body parchment">
          {p.mapStyle && (
            <section aria-labelledby="map-style-heading">
              <h2 id="map-style-heading">Ustawienia mapy</h2>
              <label>
                Styl widoku terenu{" "}
                <select value={p.mapStyle} onChange={(event) => {
                  const style = event.target.value;
                  p.onMapStyle(style === "atlas" || style === "aerial" || style === "scenic" ? style : "pencil");
                }}>
                  <option value="pencil">Rycina na pergaminie</option>
                  <option value="scenic">Widok z lotu ptaka</option>
                  <option value="aerial">Teren w skali (test: Elwynn)</option>
                  <option value="atlas">Klasyczny atlas</option>
                </select>
              </label>
            </section>
          )}
          <section aria-label="Zapisy kampanii">
            <h2>Zapisy kampanii</h2>
            <div className="modal-actions">
              <button onClick={run(p.onQuickSave)}>Szybki zapis</button>
              <button onClick={run(p.onQuickLoad)}>Szybki odczyt</button>
              <button onClick={run(p.onExport)}>Zapisz do pliku…</button>
              <button onClick={() => file.current?.click()}>Wczytaj z pliku…</button>
            </div>
          </section>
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
          <section aria-label="Kampania">
            <h2>Kampania</h2>
            <div className="modal-actions">
              {p.onElwynnMap && <button type="button" onClick={run(p.onElwynnMap)}>Mapa Elwynn Forest</button>}
              <a className="btn" href={`${import.meta.env.BASE_URL}editor.html`}>Edytor mapy</a>
              <label>
                Państwo{" "}
                <select value={realm} onChange={(event) => setRealm(event.target.value)}>
                  {realms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
              <button onClick={startNew}>Nowa gra</button>
              {p.data.content.races && <button onClick={chooseRace}>Nowa gra: wybór rasy</button>}
            </div>
          </section>
          <p className="muted tiny">Spacja wstrzymuje grę, a klawisze 1–5 ustawiają prędkość. WASD i strzałki przesuwają mapę, kółko ją przybliża, a Home centruje widok.</p>
        </div>
        <footer className="modal-footer"><button className="ghost" onClick={p.onClose}>Wróć do gry</button></footer>
      </dialog>
  );
}
