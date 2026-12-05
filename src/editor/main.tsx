import { createRoot } from "react-dom/client";
import type { ContentDef, ScenarioDef, WorldDef } from "../core/data/types";
import { Editor } from "./Editor";
import { migrateWorld } from "../core/data/migrate";
import { DEFAULT_SCENARIO } from "../shared/loadData";
import "@fontsource/marcellus";
import "./editor.css";
import "./editor-skin.css";

const base = import.meta.env.BASE_URL;
const get = <T,>(p: string): Promise<T> => fetch(`${base}data/${p}`).then((r) => r.json());

const root = createRoot(document.getElementById("root")!);
Promise.all([get<ContentDef>("content/base.json"), get<ScenarioDef>(`scenarios/${DEFAULT_SCENARIO}.json`)])
  .then(async ([content, scenario]) => {
    const shipped: WorldDef = migrateWorld(await get<unknown>(`worlds/${scenario.world}.json`));
    root.render(<Editor content={content} shipped={shipped} />);
  })
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić edytora: {String(e)}</div>));
