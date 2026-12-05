import { createRoot } from "react-dom/client";
import type { ContentDef, ScenarioDef, WorldDef } from "../core/data/types";
import { Editor } from "./Editor";
import "./editor.css";

const base = import.meta.env.BASE_URL;
const get = <T,>(p: string): Promise<T> => fetch(`${base}data/${p}`).then((r) => r.json());

const root = createRoot(document.getElementById("root")!);
Promise.all([get<ContentDef>("content/base.json"), get<ScenarioDef>("scenarios/test-start.json")])
  .then(async ([content, scenario]) => {
    const shipped = await get<WorldDef>(`worlds/${scenario.world}.json`);
    root.render(<Editor content={content} shipped={shipped} />);
  })
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić edytora: {String(e)}</div>));
