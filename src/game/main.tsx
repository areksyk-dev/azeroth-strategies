import { createRoot } from "react-dom/client";
import { loadGameData } from "../shared/loadData";
import { App } from "./App";
import "@fontsource/marcellus";
import "./game.css";

const root = createRoot(document.getElementById("root")!);
loadGameData()
  .then((data) => root.render(<App data={data} />))
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić gry: {String(e)}</div>));
