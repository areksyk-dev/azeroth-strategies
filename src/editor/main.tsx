import { createRoot } from "react-dom/client";
import type { ContentDef, WorldDef } from "../core/data/types";
import { Editor } from "./Editor";
import { migrateWorld } from "../core/data/migrate";
import "@fontsource/marcellus";
import "./editor.css";
import "./editor-skin.css";

const base = import.meta.env.BASE_URL;
const get = <T,>(p: string): Promise<T> => fetch(`${base}data/${p}`).then((r) => r.json());

const root = createRoot(document.getElementById("root")!);
// The editor works on one continent's file at a time (?map=kalimdor); the game joins them.
const map = new URLSearchParams(location.search).get("map") ?? "continent-1";
Promise.all([get<ContentDef>("content/base.json"), get<unknown>(`worlds/${map}.json`)])
  .then(([content, raw]) => {
    const shipped: WorldDef = migrateWorld(raw);
    root.render(<Editor content={content} shipped={shipped} />);
  })
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić edytora: {String(e)}</div>));
