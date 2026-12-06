import { createRoot } from "react-dom/client";
import { loadGameData } from "../shared/loadData";
import { App } from "./App";
import "@fontsource/marcellus";
import "./theme.css";
import "./ui/city-panel.css";
import "./ui/research-panel.css";
import "./game.css";
import "./wood-and-copper.css";

const root = createRoot(document.getElementById("root")!);
loadGameData()
  .then((data) => root.render(<App data={data} />))
  .catch((e) => root.render(<div className="fatal">Nie udało się uruchomić gry: {String(e)}</div>));
