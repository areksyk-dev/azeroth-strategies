import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readCampaign } from "../src/core/data/compose";
import { validateContent } from "../src/core/data/validate";
import type { ContentDef, GameData, Id } from "../src/core/data/types";
import { ensureCities } from "../src/core/geo/cities";
import { remainingRoute, unitPos } from "../src/core/geo/unitPos";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import type { Unit } from "../src/core/sim/state";
import { capitalStarts } from "./capitalStarts";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const TECH = "magic.portal_attunement", HOME = "s_stormwind", FAR = "s_theramore_isle", KEEP = "portal_keep";
let data: GameData;
beforeAll(async () => {
  const campaign = await readCampaign("azeroth", (async (p: string) => p === "scenarios/azeroth.json" ? capitalStarts(load(p)) : load(p)) as never);
  const content = load<ContentDef>("content/base.json");
  Object.assign(content, {
    wilds: load("content/wilds.json"), delves: load("content/delves.json"), spoils: load("content/spoils.json"), diplomacy: load("content/diplomacy.json"), raids: load("content/raids.json"),
    research: load("content/technologies.json"), naval: load("content/naval.json"), items: [...load<[]>("content/items.json"), ...load<[]>("content/relics.json")],
  });
  data = { world: ensureCities(campaign.world), content, scenario: campaign.scenario };
});

function game() {
  const e = Engine.newGame({ ...data, scenario: { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) } });
  e.state.wilds!.camps = {};
  return { e, me: e.state.player };
}
const learn = (e: Engine, f: Id) => void e.state.factions[f].research!.completed.push(TECH);
const wake = (e: Engine, city: Id, owner: Id) => { e.state.cities[city].owner = owner; e.state.cities[city].buildings.push(KEEP); };
function party(e: Engine, kind: Unit["kind"], at: Id): Unit {
  const u: Unit = { id: e.state.nextId++, faction: e.state.player, kind, name: "Próba", at, route: [], ...(kind === "army" ? { companies: ["militia"] } : {}) };
  e.state.units.push(u);
  return u;
}

describe("portals", () => {
  it("stand in real places on both continents, one in every capital", () => {
    expect(validateContent(data.content).filter((i) => i.severity === "error")).toEqual([]);
    const { e } = game();
    expect(e.portals.sites).toHaveLength(data.content.pointsOfInterest!.filter((p) => p.building === KEEP).length);
    expect(e.portals.sites.length).toBe(21);
    for (const s of data.world.settlements) if (s.kind === "capital") expect(e.portals.isSite(s.id), s.id).toBe(true);
    for (const id of e.portals.sites) expect(e.graph.neighbours(id).length, id).toBeGreaterThan(0);
  });

  it("need the technology, the building at both ends and a host who lets us in", () => {
    const { e, me } = game();
    const u = party(e, "army", HOME);
    expect(e.canBuild(me, HOME, KEEP).reason).toMatch(/Wymaga technologii/);
    wake(e, HOME, me);
    wake(e, FAR, me);
    expect(e.canMove(me, u.id, FAR).ok).toBe(false); // no road over the sea
    learn(e, me);
    expect(e.canMove(me, u.id, FAR).ok).toBe(true);
    e.state.cities[FAR].buildings = [];
    expect(e.canMove(me, u.id, FAR).ok).toBe(false);
    wake(e, FAR, "f_orgrimmar"); // awake, but held by the other side
    expect(e.portals.obstacle(me, FAR)).toMatch(/sojusz/);
    expect(e.canMove(me, u.id, FAR).ok).toBe(false);
  });

  it("build only where an old portal stands", () => {
    const { e, me } = game();
    learn(e, me);
    Object.assign(e.state.factions[me].resources, { gold: 999, stone: 999, mana: 999 });
    expect(e.canBuild(me, HOME, KEEP).ok).toBe(true);
    e.state.cities.s_goldshire.owner = me;
    expect(e.canBuild(me, "s_goldshire", KEEP).ok).toBe(false);
  });

  it("carry armies, scouts and builders in a few days, and the save keeps the passage", () => {
    const { e, me } = game();
    learn(e, me);
    wake(e, HOME, me);
    wake(e, FAR, me);
    for (const u of [party(e, "army", HOME), party(e, "builder", HOME), e.unitsOf(me).find((x) => x.kind === "scout" && x.at === HOME && !e.delves.busy(x))!]) {
      expect(e.marchDays(u, FAR)).toBe(5);
      expect(e.apply({ type: "move", faction: me, unit: u.id, city: FAR })).toEqual({ ok: true });
      expect(u.leg).toMatchObject({ from: HOME, to: FAR, daysTotal: 5, portal: true });
    }
    const u = e.unitsOf(me).find((x) => x.kind === "army")!;
    const at = (id: Id) => e.cityById.get(id)!.pos;
    expect(unitPos(e.graph, e.world, u)).toEqual(at(HOME));
    expect(remainingRoute(e.graph, e.world, u, 0, (a, b) => !!e.portals.step(u, a, b)?.portal)).toEqual([]);
    e.step();
    const copy = new Engine(data, fromSave(JSON.parse(JSON.stringify(toSave(e.state))), data).state!);
    for (let i = 0; i < 4; i++) { e.step(); copy.step(); }
    expect(u.at).toBe(FAR);
    expect(stateHash(copy.state)).toBe(stateHash(e.state));
  });

  it("shorten a long march over land, and better buildings a passage", () => {
    const { e, me } = game();
    const u = party(e, "army", HOME), goal = "s_karazhan_gate";
    const onFoot = e.marchDays(u, goal)!;
    learn(e, me);
    wake(e, HOME, me);
    wake(e, goal, me);
    expect(e.marchDays(u, goal)).toBe(5);
    expect(onFoot).toBeGreaterThan(200);
    expect(e.portals.describe(u, goal)).toContain("Karazhan Gate");
    e.state.cities[HOME].buildingLevels = { [KEEP]: 5 };
    expect(e.marchDays(u, goal)).toBe(5); // the weaker end decides
    e.state.cities[goal].buildingLevels = { [KEEP]: 4 };
    expect(e.marchDays(u, goal)).toBe(2);
  });

  it("a portal gone dark sends the party by road, or leaves it standing", () => {
    const { e, me } = game();
    learn(e, me);
    for (const c of [HOME, FAR, "s_karazhan_gate"]) wake(e, c, me);
    const a = party(e, "army", "s_goldshire"), b = party(e, "army", "s_goldshire");
    e.apply({ type: "move", faction: me, unit: a.id, city: "s_karazhan_gate" });
    e.apply({ type: "move", faction: me, unit: b.id, city: FAR });
    e.state.cities[HOME].buildings = [];
    e.state.cities[FAR].buildings = [];
    for (let i = 0; i < 400 && (a.at !== HOME || b.at !== HOME); i++) e.step();
    expect(a.route.at(-1) ?? a.leg?.to).toBe("s_karazhan_gate");
    expect(a.leg?.portal).toBeUndefined();
    expect(b).toMatchObject({ at: HOME, route: [] });
  });

  it("scouts who find an old portal, or enough magic, bring the technology", () => {
    const { e, me } = game();
    const offered = () => e.state.factions[me].research!.slots.magic.discoveries.includes(TECH);
    e.portals.monthly();
    expect(offered()).toBe(false);
    e.state.factions[me].research!.completed = data.content.research!.technologies.filter((t) => t.field === "magic" && t.id !== TECH).slice(0, 18).map((t) => t.id);
    e.portals.monthly();
    expect(offered()).toBe(true);
    const other = game();
    const scout = other.e.unitsOf(other.me).find((u) => u.kind === "scout")!;
    other.e.apply({ type: "survey", faction: other.me, city: "s_twilight_grove", unit: scout.id });
    other.e.apply({ type: "move", faction: other.me, unit: scout.id, city: "s_twilight_grove" });
    for (let i = 0; i < 2000 && !other.e.isSurveyed(other.me, "s_twilight_grove"); i++) other.e.step();
    expect(other.e.state.factions[other.me].research!.slots.magic.discoveries).toContain(TECH);
  });

  it("computer realms wake the portals on their land", () => {
    const { e } = game();
    learn(e, "f_ironforge");
    Object.assign(e.state.factions.f_ironforge.resources, { gold: 999, stone: 999, mana: 999 });
    expect(e.canBuild("f_ironforge", "s_ironforge", KEEP)).toEqual({ ok: true });
    expect(e.portals.aiTurn("f_ironforge")).toBe(true);
    expect(e.state.factions.f_ironforge.projects.some((p) => p.building === KEEP)).toBe(true);
  });
});
