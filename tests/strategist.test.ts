import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { loadGameData } from "../src/shared/loadData";
import { character } from "../src/core/sim/strategist";

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, json: async () => JSON.parse(text), text: async () => text };
  });
  vi.stubGlobal("location", { search: "" });
});

/** Two computer neighbours: a warlike one with a big army and a claim, and a weak one it dislikes. */
async function feud() {
  const e = Engine.newGame(await loadGameData(new URLSearchParams({ realm: "f_crown" }))) as Engine;
  const f = "f_orgrimmar", t = "f_darnassus";
  e.diplomacy.meet(f, t);
  e.diplomacy.state.pacts = [];
  e.state.factions[f].realm = { government: "dictatorship", name: "Dyktatura Durotar", land: "Durotar" };
  e.state.factions[f].resources.influence = 500;
  const home = e.capitalCity(f)!, theirs = e.capitalCity(t)!;
  for (let i = 0; i < 4; i++) e.state.units.push({ id: e.state.nextId++, faction: f, kind: "army", name: "Horda", at: home, route: [], companies: Array(6).fill("footmen") });
  e.diplomacy.state.claims[f] = [{ city: theirs }];
  e.diplomacy.addMod(f, t, "rival", -200);
  e.state.date.year += 5;
  return { e, f, t };
}

describe("computer rivals", () => {
  it("have characters that their government bends", async () => {
    const { e, f } = await feud();
    const warlike = character(e, f).aggression;
    e.state.factions[f].realm!.government = "council";
    expect(character(e, f).aggression).toBeLessThan(warlike);
  });

  it("go to war with a weaker neighbour they claim land from, and not before the grace ends", async () => {
    const { e, f, t } = await feud();
    e.state.date.year -= 5;
    e.strategist.monthly();
    expect(e.diplomacy.atWar(f, t)).toBe(false);
    e.state.date.year += 5;
    for (let i = 0; i < 3; i++) { e.state.date.month = i + 1; e.strategist.monthly(); }
    expect(e.diplomacy.atWar(f, t)).toBe(true);
  });

  it("leave a player with a single town in peace", async () => {
    const { e, f } = await feud();
    const me = "f_crown";
    e.diplomacy.meet(f, me);
    e.diplomacy.state.claims[f] = [{ city: e.capitalCity(me)! }];
    e.diplomacy.addMod(f, me, "rival", -200);
    e.state.date.year += 10;
    for (let i = 0; i < 6; i++) { e.state.date.month = i + 1; e.strategist.monthly(); }
    expect(e.diplomacy.atWar(f, me)).toBe(false);
  });

  it("sign a peace of exhaustion when a war drags on", async () => {
    const { e, f, t } = await feud();
    const w = e.diplomacy.startWar(f, t);
    w.start = { ...w.start, year: w.start.year - 7 };
    e.strategist.monthly();
    expect(e.diplomacy.atWar(f, t)).toBe(false);
  });
});
