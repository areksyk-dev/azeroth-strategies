import type { GameData } from "../core/data/types";
import type { Command, CommandResult } from "../core/sim/engine";
import type { SaveFile } from "../core/sim/save";
import type { GameState } from "../core/sim/state";

export type ToWorker =
  | { t: "init"; data: GameData; save?: SaveFile }
  | { t: "cmd"; id: number; cmd: Command }
  | { t: "speed"; speed: number } // 0 = paused, 1..5
  | { t: "step"; days: number }
  | { t: "save"; id: number }
  | { t: "load"; id: number; save: SaveFile };

export type FromWorker =
  | { t: "snapshot"; state: GameState; speed: number }
  | { t: "result"; id: number; result: CommandResult }
  | { t: "saved"; id: number; save: SaveFile }
  | { t: "loaded"; id: number; error?: string; warnings: string[] }
  | { t: "error"; message: string };
