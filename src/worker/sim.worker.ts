/// <reference lib="webworker" />
import { Engine } from "../core/sim/engine";
import { fromSave, toSave } from "../core/sim/save";
import type { GameData } from "../core/data/types";
import type { FromWorker, ToWorker } from "./protocol";

let engine: Engine | null = null;
let data: GameData | null = null;
let speed = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
const snapshot = () => engine && post({ t: "snapshot", state: engine.state, speed });

function schedule() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!engine || speed <= 0) return;
  const ms = engine.content.rules.speedsMs[speed - 1] ?? 200;
  timer = setTimeout(() => {
    const tick = engine!.state.tick;
    engine!.step();
    // A battle waiting for the player holds the clock: nothing changed, nothing to send.
    if (engine!.state.tick !== tick) snapshot();
    schedule();
  }, ms);
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    switch (m.t) {
      case "init": {
        data = m.data;
        engine = Engine.newGame(data, Math.floor(Math.random() * 2 ** 31));
        if (m.save) {
          const r = fromSave(m.save, data);
          if (r.state) engine = new Engine(data, r.state);
        }
        speed = 0;
        schedule();
        snapshot();
        break;
      }
      case "cmd": {
        if (!engine) return;
        post({ t: "result", id: m.id, result: engine.apply(m.cmd) });
        snapshot();
        break;
      }
      case "speed":
        speed = Math.max(0, Math.min(5, m.speed));
        schedule();
        snapshot();
        break;
      case "step":
        if (!engine) return;
        engine.run(m.days);
        snapshot();
        break;
      case "save":
        if (engine) post({ t: "saved", id: m.id, save: toSave(engine.state) });
        break;
      case "load": {
        if (!data) return;
        const r = fromSave(m.save, data);
        if (r.state) {
          engine = new Engine(data, r.state);
          speed = 0;
          schedule();
          snapshot();
        }
        post({ t: "loaded", id: m.id, error: r.error, warnings: r.warnings });
        break;
      }
    }
  } catch (e) {
    post({ t: "error", message: String((e as Error)?.stack ?? e) });
  }
};
