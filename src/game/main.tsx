import type { RealmName } from "../core/data/governments";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { playAs, rollStarts } from "../core/data/races";
import type { GameData } from "../core/data/types";
import type { SaveFile } from "../core/sim/save";
import { loadGameData } from "../shared/loadData";
import { App, saveKey } from "./App";
import { playableSeats, StartScreen } from "./ui/StartScreen";
import "@fontsource/marcellus";
import "./theme.css";
import "./ui/city-panel.css";
import "./ui/research-panel.css";
import "./game.css";
import "./wood-and-copper.css";
import "./ui/races.css";

function storedSave(world: string): SaveFile | undefined {
  try { return JSON.parse(localStorage.getItem(saveKey(world)) ?? "null") ?? undefined; } catch { return undefined; }
}

/** Asks for a race first, unless the address already says who plays or opens one view straight away. */
function Game({ data: loaded }: { data: GameData }) {
  const params = new URLSearchParams(location.search);
  const [data, setData] = useState(loaded);
  const [save, setSave] = useState<SaveFile>();
  const [choosing, setChoosing] = useState(!params.has("realm") && params.get("world") !== "editor" && !location.hash && playableSeats(loaded).length > 1);
  const stored = useMemo(() => storedSave(loaded.world.id), [loaded]);
  if (!choosing) return <App data={data} save={save} />;
  const start = (faction: string, place?: string, realm?: RealmName) => {
    params.set("realm", faction);
    if (place) params.set("start", place); else params.delete("start");
    history.replaceState(null, "", `?${params}`);
    setData({ ...loaded, scenario: { ...rollStarts(playAs(loaded.scenario, faction), faction, place, Math.random), playerRealm: realm } });
    setChoosing(false);
  };
  return <StartScreen data={loaded} onStart={start} onContinue={stored && (() => {
    setSave(stored);
    start(stored.state.player);
  })} />;
}

const root = createRoot(document.getElementById("root")!);
loadGameData()
  .then((data) => root.render(<Game data={data} />))
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić gry: {String(e)}</div>));
