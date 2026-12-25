import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readCampaign } from "../src/core/data/compose";
import { ARTIFACTS_PER_RAID, EVENTS_PER_PASSAGE, validateContent } from "../src/core/data/validate";
import { scoutDungeons } from "../src/core/data/raids";
import type { ContentDef, GameData } from "../src/core/data/types";
import { ensureCities } from "../src/core/geo/cities";
import { Engine } from "../src/core/sim/engine";
import type { RaidRun } from "../src/core/sim/raids";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import type { Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
let data: GameData;
beforeAll(async () => {
  const campaign = await readCampaign("azeroth", (async (p: string) => load(p)) as never);
  const content = load<ContentDef>("content/base.json");
  Object.assign(content, {
    wilds: load("content/wilds.json"), delves: load("content/delves.json"), spoils: load("content/spoils.json"), diplomacy: load("content/diplomacy.json"), raids: load("content/raids.json"),
    research: load("content/technologies.json"), items: [...load<[]>("content/items.json"), ...load<[]>("content/relics.json")],
  });
  data = { world: ensureCities(campaign.world), content, scenario: campaign.scenario };
});

function game() {
  const e = Engine.newGame({ ...data, scenario: { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) } });
  e.state.wilds!.camps = {};
  return { e, me: e.state.player };
}
function army(e: Engine, city: string, n: number, level = 5): Unit {
  const u: Unit = { id: e.state.nextId++, faction: e.state.player, kind: "army", name: "Testowa armia", companies: Array(n).fill("royal_guard"), companyLevels: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, level])), at: city, route: [] };
  e.state.units.push(u);
  return u;
}
/** Answers everything until the army stands at a door or is out. */
function toDoor(e: Engine, raid: string): RaidRun {
  const faction = e.state.player;
  for (let d = 0; d < 300; d++) {
    const run = e.raids.run(faction, raid)!;
    if (run.report || run.answer) e.apply({ type: "raidSeen", faction, raid });
    const w = e.raids.waiting(faction, raid);
    if (w) { e.apply({ type: "raidChoose", faction, raid, choice: w.choices[0].index }); continue; }
    if (run.phase === "door" || run.phase === "out") return run;
    e.step();
  }
  throw new Error("Armia nie doszła do drzwi.");
}
const enter = (e: Engine, raid: string, u: Unit, difficulty: "normal" | "heroic" = "normal", resume = false) => e.apply({ type: "raidEnter", faction: e.state.player, raid, armies: [u.id], difficulty, resume });
const fight = (e: Engine, raid: string) => {
  expect(e.apply({ type: "raidFight", faction: e.state.player, raid }).ok).toBe(true);
  expect(e.apply({ type: "fightBattle", faction: e.state.player }).ok).toBe(true);
};

describe("raid content", () => {
  it("validates; the ten raids stand in the Eastern Kingdoms and Kalimdor only", () => {
    expect(validateContent(data.content).filter((i) => i.severity === "error")).toEqual([]);
    const { raids } = data.content.raids!, cities = new Map(data.world.settlements.map((s) => [s.id, s]));
    expect(raids).toHaveLength(10);
    for (const r of raids) expect(cities.has(r.city), r.id).toBe(true);
    expect(data.world.continents.map((c) => c.name).join(" ")).not.toMatch(/Outland|Northrend/);
  });

  it("eight events of its own before every next boss, five artifacts at the last, a trophy from all others", () => {
    const { raids, stories } = data.content.raids!;
    expect(new Set(stories.map((s) => s.title)).size).toBe(stories.length);
    for (const r of raids) {
      expect(r.artifacts.length).toBeGreaterThanOrEqual(ARTIFACTS_PER_RAID);
      r.bosses.forEach((b, i) => {
        if (i) expect(stories.filter((s) => s.scope === `${r.id}:${i}`).length, `${r.id}:${i}`).toBeGreaterThanOrEqual(EVENTS_PER_PASSAGE);
        expect(!!b.trophy).toBe(i < r.bosses.length - 1);
      });
    }
  });

  it("scout parties no longer find the dungeons that became raids", () => {
    const left = new Set(scoutDungeons(data.content).map((d) => d.id));
    for (const id of data.content.raids!.replaces) expect(left.has(id)).toBe(false);
    expect(left.size).toBe(data.content.wilds!.dungeons.length - data.content.raids!.replaces.length);
    const { e } = game();
    for (const id of data.content.raids!.replaces) expect(e.delves.dungeon(id), id).toBeUndefined();
  });
});

describe("raids", () => {
  it("an army must stand at the gate, and fit inside", () => {
    const { e, me } = game(), raid = e.raids.byId.get("karazhan")!;
    const far = army(e, e.homeCity(me)!, 4);
    expect(enter(e, raid.id, far)).toMatchObject({ ok: false, reason: expect.stringMatching(/wejścia/) });
    expect(enter(e, raid.id, army(e, raid.city, raid.room + 1)).reason).toMatch(/najwyżej/);
    const u = army(e, raid.city, raid.room);
    expect(enter(e, raid.id, u).ok).toBe(true);
    expect(e.canMove(me, u.id, e.homeCity(me)!).ok).toBe(false);
    expect(e.armiesAt(me, raid.city)).not.toContain(u);
  });

  it("every boss is stronger than the last, by uneven steps; Heroic is harder", () => {
    const { e, me } = game(), raid = e.raids.byId.get("molten_core")!;
    enter(e, raid.id, army(e, raid.city, 5));
    const p = e.raids.run(me, raid.id)!.powers, steps = p.slice(1).map((x, i) => x / p[i]);
    expect(p[0]).toBe(e.raids.suggested(raid, "normal"));
    expect(Math.min(...steps)).toBeGreaterThan(1);
    expect(Math.max(...steps)).toBeLessThan(1.16);
    expect(new Set(steps.map((x) => x.toFixed(3))).size).toBeGreaterThan(4);
    expect(e.raids.suggested(raid, "heroic")).toBeGreaterThan(p[0]);
  });

  it("takes time, tells events of the very passage, and teaches the army", () => {
    const { e, me } = game(), raid = "zul_gurub";
    const u = army(e, e.raids.byId.get(raid)!.city, 12, 2), start = e.state.tick;
    enter(e, raid, u);
    toDoor(e, raid);
    expect(e.state.tick - start).toBeGreaterThanOrEqual(5);
    fight(e, raid);
    const run = e.raids.run(me, raid)!;
    expect(run.report).toMatchObject({ won: true, boss: 0 });
    expect(run.boss).toBe(1);
    expect(Object.values(u.companyXp ?? {}).some((x) => x > 0) || Object.values(u.companyLevels!).some((l) => l > 2)).toBe(true);
    toDoor(e, raid);
    const told = Object.keys(e.raids.of(me)!.told), scopes = new Map(e.raids.book.stories.map((s) => [s.id, s.scope]));
    expect(run.log.length).toBeGreaterThanOrEqual(3);
    for (const id of told) expect(scopes.get(id)).toBe(`${raid}:1`);
  });

  it("reinforcements: at most twice the companies lost", () => {
    const { e, me } = game(), raid = e.raids.byId.get("molten_core")!;
    const u = army(e, raid.city, 10);
    enter(e, raid.id, u);
    const run = toDoor(e, raid.id), fresh = army(e, raid.city, 8, 1);
    fresh.companies = Array(8).fill("footmen");
    const send = (slots: number[]) => e.apply({ type: "raidReinforce", faction: me, raid: raid.id, army: fresh.id, slots });
    expect(send([0]).ok).toBe(false);
    run.lost = 2;
    expect(send([0, 1, 2, 3, 4]).ok).toBe(false);
    expect(send([0, 1, 2, 3]).ok).toBe(true);
    expect(e.raids.armies(run).reduce((a, x) => a + x.companies!.length, 0)).toBe(14);
    expect(fresh.companies).toHaveLength(4);
    expect(send([0]).ok).toBe(false);
  });

  it("a retreat keeps the way won; once the raid fills again one may start anew or go on", () => {
    const { e, me } = game(), raid = "onyxias_lair", mc = "molten_core";
    const u = army(e, e.raids.byId.get(mc)!.city, 20);
    enter(e, mc, u);
    toDoor(e, mc);
    fight(e, mc);
    expect(e.apply({ type: "raidRetreat", faction: me, raid: mc }).ok).toBe(true);
    expect(toDoor(e, mc).phase).toBe("out");
    expect(u.inRaid).toBeUndefined();
    const run = e.raids.run(me, mc)!, powers = [...run.powers];
    expect(run.boss).toBe(1);
    expect(enter(e, mc, u).ok).toBe(false);
    expect(enter(e, mc, u, "heroic", true).ok).toBe(true);
    expect(e.raids.run(me, mc)).toMatchObject({ boss: 1, difficulty: "normal", powers });
    e.apply({ type: "raidRetreat", faction: me, raid: mc });
    toDoor(e, mc);
    e.raids.run(me, mc)!.renew = e.state.tick;
    expect(e.raids.canEnter(me, mc, [u.id], true).ok).toBe(true);
    expect(enter(e, mc, u, "heroic").ok).toBe(true);
    expect(e.raids.run(me, mc)).toMatchObject({ boss: 0, difficulty: "heroic" });
    expect(e.raids.run(me, raid)).toBeUndefined();
  });

  it("the last boss always leaves an artifact: a strong power for some months, then a long sleep", () => {
    const { e, me } = game(), raid = "onyxias_lair", f = e.state.factions[me];
    enter(e, raid, army(e, e.raids.byId.get(raid)!.city, 20));
    toDoor(e, raid);
    fight(e, raid);
    const run = e.raids.run(me, raid)!;
    expect(run.report).toMatchObject({ cleared: true });
    const id = run.report!.artifact!, def = e.raids.artifactById.get(id)!;
    toDoorOut(e, raid);
    expect(e.raids.run(me, raid)).toBeUndefined();
    expect(e.raids.renewed(me, raid)).toBe(false);
    for (const r of Object.keys(f.resources)) f.resources[r] = 5000;
    const before = e.raids.gifts(f).length;
    expect(e.apply({ type: "invokeArtifact", faction: me, artifact: id }).ok).toBe(true);
    expect(e.raids.gifts(f).length).toBe(before + 1);
    expect(e.raids.canInvoke(me, id).ok).toBe(false);
    for (let m = 0; m < def.active.months; m++) e.raids.monthly();
    expect(e.raids.gifts(f).length).toBe(before);
    expect(e.raids.canInvoke(me, id).reason).toMatch(/śpi/);
  });

  it("only trophies on display work, and the gallery has room for a few", () => {
    const { e, me } = game(), f = e.state.factions[me];
    const all = [...e.raids.trophyById.keys()].slice(0, 6);
    f.raids = { runs: [], places: {}, artifacts: [], told: {}, trophies: all.map((id) => ({ id, date: { ...e.state.date } })) };
    const show = (trophy: string, shown = true) => e.apply({ type: "showTrophy", faction: me, trophy, shown }).ok;
    expect(e.raids.gifts(f)).toHaveLength(0);
    for (const id of all.slice(0, 4)) expect(show(id)).toBe(true);
    expect(show(all[4])).toBe(false);
    expect(e.raids.gifts(f)).toHaveLength(4);
    show(all[0], false);
    expect(show(all[4])).toBe(true);
  });

  it("a saved raid goes on exactly as an unsaved one", () => {
    const { e, me } = game(), raid = "zul_aman";
    enter(e, raid, army(e, e.raids.byId.get(raid)!.city, 10));
    toDoor(e, raid);
    fight(e, raid);
    e.apply({ type: "raidSeen", faction: me, raid });
    const copy = new Engine(e.data, fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e.data).state!);
    for (const x of [e, copy]) toDoor(x, raid);
    expect(stateHash(copy.state)).toBe(stateHash(e.state));
  });
});

/** Walks out of a cleared raid. */
function toDoorOut(e: Engine, raid: string) {
  for (let d = 0; d < 60 && e.raids.run(e.state.player, raid); d++) {
    e.apply({ type: "raidSeen", faction: e.state.player, raid });
    e.step();
  }
}
