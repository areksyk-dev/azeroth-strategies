import type { Id, WorldDef } from "../../../core/data/types";
import { InkPainter, SOFT, spriteSizes, type SpriteSheets } from "./paint";
import { buildScene } from "./scene";

/** Draws squares of the engraved map away from the game's own thread. */
export interface InkStart { type: "start"; world: WorldDef; base: string; lettered: Id[]; lite: boolean }
export interface InkAsk { type: "paint"; key: string; x: number; y: number; units: number; px: number }
export interface InkDrop { type: "drop"; keys: string[] }
export type InkAnswer = { type: "ready" } | { type: "failed"; reason: string } | { type: "tile"; key: string; bitmap: ImageBitmap | null };

const scope = self as unknown as { onmessage: (e: MessageEvent<InkStart | InkAsk | InkDrop>) => void; postMessage(m: InkAnswer, transfer?: Transferable[]): void };
let painter: InkPainter | null = null;
let queue: InkAsk[] = [];
let busy = false;
/** Squares at least this wide need only the small sheets. */
const FAR = 1024;
let sharp = false;

async function loadSheets(base: string, lite: boolean): Promise<{ sheets: SpriteSheets; finish: () => Promise<void> }> {
  const get = async (file: string) => {
    const response = await fetch(`${base}${file}`);
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response;
  };
  const image = async (file: string) => createImageBitmap(await (await get(file)).blob());
  const pack = await (await get("sprites.json")).json() as { sheets: number; sprites: SpriteSheets["index"] };
  const halve = (source: ImageBitmap | OffscreenCanvas) => {
    const out = new OffscreenCanvas(Math.ceil(source.width / 2), Math.ceil(source.height / 2)), g = out.getContext("2d", SOFT)!;
    // Exactly half: plain smoothing already averages every four pixels.
    g.drawImage(source, 0, 0, source.width / 2, source.height / 2);
    return out;
  };
  // Quarter-size sheets first: they weigh a tenth and are enough for everything seen from afar.
  const mips: SpriteSheets["mips"] = await Promise.all(Array.from({ length: pack.sheets }, async (_, i) => {
    const far = await image(`far-${i}.webp`), h1 = halve(far), h2 = halve(h1);
    return [null, null, far, h1, h2, halve(h2)];
  }));
  const paper = await image("paper.webp");
  return { sheets: { index: pack.sprites, mips, paper }, finish: async () => {
    for (let i = 0; i < pack.sheets; i++) {
      const full = await image(`sheet-${i}.webp`);
      mips[i][1] = halve(full);
      if (lite) full.close();
      else mips[i][0] = full;
    }
  } };
}

function next() {
  const at = queue.findIndex((q) => sharp || q.units >= FAR);
  if (at < 0 || !painter) { busy = false; return; }
  const [ask] = queue.splice(at, 1);
  busy = true;
  const tile = painter.paint(ask.x, ask.y, ask.units, ask.px);
  const bitmap = tile?.transferToImageBitmap() ?? null;
  scope.postMessage({ type: "tile", key: ask.key, bitmap }, bitmap ? [bitmap] : []);
  // A pause between squares lets newer wishes and cancellations in.
  setTimeout(next, 0);
}

scope.onmessage = ({ data }) => {
  if (data.type === "start") {
    loadSheets(data.base, data.lite).then(async ({ sheets, finish }) => {
      const scene = buildScene(data.world, spriteSizes(sheets.index), new Set(data.lettered));
      // Names of places and lands are drawn over the map by the markers, in white.
      scene.letters = scene.letters.filter((l) => l.style === "water");
      painter = new InkPainter(scene, sheets);
      scope.postMessage({ type: "ready" });
      if (!busy) next();
      await finish();
      sharp = true;
      if (!busy) next();
    }).catch((error) => scope.postMessage({ type: "failed", reason: String(error) }));
  } else if (data.type === "drop") {
    const drop = new Set(data.keys);
    queue = queue.filter((q) => !drop.has(q.key));
  } else {
    queue.push(data);
    if (!busy && painter) next();
  }
};
