import type { GameData } from "../core/data/types";
import { Engine, type Command, type CommandResult } from "../core/sim/engine";
import type { SaveFile } from "../core/sim/save";
import type { GameState } from "../core/sim/state";
import type { FromWorker, ToWorker } from "./protocol";

/**
 * UI-side handle on the simulation worker. Keeps the latest snapshot and a
 * read-only Engine over it, so the UI asks the same rule code ("can I claim?")
 * that the worker enforces.
 */
export class GameClient {
  private worker: Worker;
  private listeners = new Set<() => void>();
  private pending = new Map<number, (v: any) => void>();
  private nextId = 1;
  readonly view: Engine;
  state: GameState;
  speed = 0;
  private dayStartedAt = performance.now();
  private dayStartFraction = 0;
  version = 0;
  lastError: string | null = null;

  constructor(readonly data: GameData, save?: SaveFile) {
    this.view = Engine.newGame(data);
    this.state = this.view.state;
    this.worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (ev: MessageEvent<FromWorker>) => this.onMessage(ev.data);
    this.send({ t: "init", data, save });
  }

  private send(m: ToWorker) {
    this.worker.postMessage(m);
  }

  private onMessage(m: FromWorker) {
    switch (m.t) {
      case "snapshot":
        if (m.state.tick !== this.state.tick) {
          this.dayStartedAt = performance.now();
          this.dayStartFraction = 0;
        } else if (m.speed !== this.speed) {
          this.dayStartFraction = this.dayFraction();
          this.dayStartedAt = performance.now();
        }
        this.state = m.state;
        this.view.state = m.state;
        this.speed = m.speed;
        this.version++;
        this.emit();
        break;
      case "result":
      case "saved":
      case "loaded": {
        const r = this.pending.get(m.id);
        this.pending.delete(m.id);
        r?.(m);
        break;
      }
      case "error":
        this.lastError = m.message;
        console.error(m.message);
        this.emit();
        break;
    }
  }

  private request<T>(build: (id: number) => ToWorker): Promise<T> {
    const id = this.nextId++;
    return new Promise((res) => {
      this.pending.set(id, res);
      this.send(build(id));
    });
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  /** Render progress between worker ticks. While paused, hold the last displayed position. */
  dayFraction = () => {
    if (!this.speed) return this.dayStartFraction;
    const duration = this.data.content.rules.speedsMs[this.speed - 1] ?? 200;
    const elapsed = Math.min(1, (performance.now() - this.dayStartedAt) / duration);
    return this.dayStartFraction + elapsed * (1 - this.dayStartFraction);
  };
  private emit() {
    for (const l of this.listeners) l();
  }

  command(cmd: Command): Promise<CommandResult> {
    return this.request<{ result: CommandResult }>((id) => ({ t: "cmd", id, cmd })).then((m) => m.result);
  }
  setSpeed(speed: number) {
    this.send({ t: "speed", speed });
  }
  save(): Promise<SaveFile> {
    return this.request<{ save: SaveFile }>((id) => ({ t: "save", id })).then((m) => m.save);
  }
  load(save: SaveFile): Promise<{ error?: string; warnings: string[] }> {
    return this.request((id) => ({ t: "load", id, save }));
  }
  dispose() {
    this.worker.terminate();
  }
}
