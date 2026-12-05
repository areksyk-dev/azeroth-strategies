// Usage: node scripts/screenshot.cjs <url> <out.png> [actions-json]
const { chromium } = require("playwright");
(async () => {
  const [url, out, actions] = process.argv.slice(2);
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on("console", (m) => logs.push(`${m.type()}: ${m.text()}`));
  p.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
  await p.goto(url);
  await p.waitForTimeout(2500);
  for (const a of JSON.parse(actions || "[]")) {
    if (a.rclick) await p.mouse.click(a.rclick[0], a.rclick[1], { button: "right" });
    if (a.click) await p.mouse.click(a.click[0], a.click[1]);
    if (a.sel) await p.click(a.sel);
    if (a.key) await p.keyboard.press(a.key);
    if (a.wheel) { await p.mouse.move(a.wheel[0], a.wheel[1]); await p.mouse.wheel(0, a.wheel[2]); }
    if (a.hover) await p.mouse.move(a.hover[0], a.hover[1]);
    await p.waitForTimeout(a.wait ?? 400);
  }
  await p.screenshot({ path: out });
  console.log(logs.filter((l) => !l.includes("Download the React DevTools")).join("\n"));
  await b.close();
})();
