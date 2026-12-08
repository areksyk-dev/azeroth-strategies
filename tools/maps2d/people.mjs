// Villager sprite sheets for the 2D location maps: green screen → transparent, cut, centred, shrunk.
//
//   node tools/maps2d/people.mjs <sheet.png|webp> <out.webp> [cell=128]
//
// Input: Arek's 4×4 sheet on a green background (rows: stand, walk towards the camera, work, run
// away with arms up). Output: the same 4×4 grid, every row centred on its figure, cells `cell` px,
// transparent WebP. Uses the installed Chrome (headless, over the DevTools protocol) for decoding,
// keying and encoding, so it needs no image libraries. CHROME=<path> to point at another browser.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const [, , input, output, cellArg] = process.argv;
if (!input || !output) { console.error("usage: node tools/maps2d/people.mjs <sheet> <out.webp> [cell]"); process.exit(1); }
const cell = Number(cellArg ?? 128);
const chrome = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(chrome, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "people-"))}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list;
for (let i = 0; i < 50 && !list; i++) { await sleep(200); list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => null); }
const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const waiting = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

const mime = extname(input).toLowerCase() === ".png" ? "image/png" : extname(input).toLowerCase() === ".jpg" ? "image/jpeg" : "image/webp";
const dataUrl = `data:${mime};base64,${readFileSync(input).toString("base64")}`;
const expr = `(async () => {
  const img = new Image(); img.src = ${JSON.stringify(dataUrl)}; await img.decode();
  const W = img.width, H = img.height, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, W, H), d = im.data;
  // Green screen: how much greener than the other channels. Clothes in muted green stay (< 45),
  // the backdrop and its green shadows go (> 75); the edge in between fades and loses its green tint.
  for (let i = 0; i < W * H; i++) {
    const r = d[i*4], gg = d[i*4+1], b = d[i*4+2], ex = gg - Math.max(r, b);
    if (ex > 75) { d[i*4+3] = 0; continue; }
    if (ex > 45) { d[i*4+3] = Math.round(255 * (75 - ex) / 30); d[i*4+1] = Math.max(r, b); }
    else if (ex > 20) d[i*4+1] = Math.max(r, b) + 20;
  }
  g.putImageData(im, 0, 0);
  const cw = W / 4, ch = H / 4, cell = ${cell};
  const out = document.createElement("canvas"); out.width = out.height = cell * 4;
  const o = out.getContext("2d"); o.imageSmoothingQuality = "high";
  // The same scale for every sheet (the painter keeps one scale: a child is smaller than a grown-up);
  // every row centred on its figure.
  const rows = [];
  let tallest = 1;
  for (let row = 0; row < 4; row++) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let col = 0; col < 4; col++) {
      const ox = Math.round(col * cw), oy = Math.round(row * ch);
      for (let y = 0; y < Math.round(ch); y++) for (let x = 0; x < Math.round(cw); x++) {
        if (d[((oy + y) * W + ox + x) * 4 + 3] < 40) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    rows.push({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    tallest = Math.max(tallest, x1 - x0, y1 - y0);
  }
  const k = cell / (Math.min(cw, ch) * 0.85);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const sx = col * cw + rows[row].cx - cell / 2 / k, sy = row * ch + rows[row].cy - cell / 2 / k;
    // Only this cell of the sheet: a neighbour's cart or raised hand must not leak in.
    const win = cell / k;
    const ax = Math.max(sx, col * cw), ay = Math.max(sy, row * ch);
    const bx = Math.min(sx + win, (col + 1) * cw), by = Math.min(sy + win, (row + 1) * ch);
    if (bx > ax && by > ay) o.drawImage(c, ax, ay, bx - ax, by - ay, col * cell + (ax - sx) * k, row * cell + (ay - sy) * k, (bx - ax) * k, (by - ay) * k);
  }
  return out.toDataURL("image/webp", 0.9);
})()`;
const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
const url = r.result?.result?.value;
if (!url) { console.error(JSON.stringify(r.result).slice(0, 800)); proc.kill(); process.exit(1); }
writeFileSync(output, Buffer.from(url.split(",")[1], "base64"));
console.log(`${output}: ${cell * 4}×${cell * 4}`);
ws.close();
proc.kill();
process.exit(0);
