import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CompanyDef, ContentDef } from "../src/core/data/types";
import { equippedCompany } from "../src/core/sim/armory";
import { buildField, generateSite, groundAt, type BattleSiteDef } from "../src/core/battle/field";
import { placeSite, townSite } from "../src/core/battle/places";
import { autoDeploy, deploymentInfo, inZone, runBattle, sideEdges, type BattleSetup, type Edge, type Placement } from "../src/core/battle/sim";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const content = load<ContentDef>("content/base.json");
const company = (id: string) => content.companies!.find((c) => c.id === id)!;
const goldshire = buildField(load<BattleSiteDef>("battlesites/s_goldshire.json"));
const plain = buildField({ id: "plain", name: "Plain", size: [160, 110], features: [] });

const army = (ids: string[]) => ids.map((id) => ({ company: company(id) }));
function setup(field = plain, a: string[], b: string[], opts: Partial<BattleSetup> = {}, edges: [Edge, Edge] = ["W", "E"]): BattleSetup {
  return {
    field,
    seed: 7,
    sides: [
      { faction: "a", name: "A", edge: edges[0], attacker: true, companies: army(a) },
      { faction: "b", name: "B", edge: edges[1], attacker: false, companies: army(b) },
    ],
    ...opts,
  };
}
const HUMANS = ["footmen", "footmen", "longbow_company", "mounted_patrol", "field_priests"];

describe("battlefield", () => {
  it("rasterises the Goldshire site: river, bridge, ford, village", () => {
    expect(groundAt(goldshire, 203, 60)).toBe("water");
    expect(groundAt(goldshire, 212.6, 114.8)).toBe("bridge");
    expect(groundAt(goldshire, 209.2, 180)).toBe("ford");
    expect(groundAt(goldshire, 112.5, 103.5)).toBe("building");
    expect(groundAt(goldshire, 290, 35)).toBe("forest");
  });

  it("generates a different field for every town", () => {
    const a = JSON.stringify(generateSite("s_a", "A", "forest"));
    const b = JSON.stringify(generateSite("s_b", "B", "forest"));
    expect(a).not.toBe(b);
    expect(JSON.stringify(generateSite("s_a", "A", "forest"))).toBe(a);
  });

  it("Stormwind is walled: the defender holds the streets, the attacker must come through the gates", () => {
    const site = townSite("s_stormwind", "Stormwind", "plains", true, "elwynn forest");
    const field = buildField(site);
    expect(site.features.some((f) => f.kind === "walls")).toBe(true);
    expect(site.features.filter((f) => f.kind === "building").length).toBeGreaterThan(60);
    expect(groundAt(field, 128, 60)).toBe("wall");
    expect(groundAt(field, 128, 124)).toBe("road"); // the west gate
    const attackers = autoDeploy(field, "W", HUMANS.map(company), false);
    for (const p of attackers) expect(field.walled[Math.floor(p.y / 4) * field.cols + Math.floor(p.x / 4)]).toBe(0);
    const defenders = autoDeploy(field, "E", HUMANS.map(company), true);
    for (const p of defenders) expect(inZone(field, "E", p.x, p.y, true)).toBe(true);
    expect(defenders.some((p) => field.walled[Math.floor(p.y / 4) * field.cols + Math.floor(p.x / 4)])).toBe(true);
    expect(inZone(field, "W", 200, 124, false)).toBe(false);
    const info = deploymentInfo(field, "W", company("footmen"), { x: 200, y: 124 }, [], [], false);
    expect(info.ok).toBe(false);
    const result = runBattle(setup(field, ["footmen", "footmen", "longbow_company", "mounted_patrol"], ["militia", "militia", "longbow_company"]));
    expect(result.frames.length).toBeGreaterThan(5);
  }, 30_000);

  it("every place on the map gets a field that fits it, and each one can be fought on", () => {
    const world = load<{ settlements: { id: string; name: string; kind?: string; region: string }[]; regions: { id: string; terrain: string; area?: string }[]; areas: { id: string; name: string }[] }>("worlds/continent-1.json");
    for (const s of world.settlements) {
      const region = world.regions.find((r) => r.id === s.region)!;
      const look = world.areas.find((a) => a.id === region.area)?.name.toLowerCase();
      const site = placeSite(s.id, s.name, region.terrain, s.kind, look);
      const field = buildField(site);
      for (const [edge, defends] of [["W", false], ["E", true]] as const) {
        const ps = autoDeploy(field, edge, HUMANS.map(company), defends);
        for (const p of ps) expect(inZone(field, edge, p.x, p.y, defends), `${s.id} ${edge}`).toBe(true);
      }
    }
    const portal = placeSite("s_dark_portal", "The Dark Portal", "blasted", "major_site", "blasted lands");
    expect(portal.features.some((f) => f.kind === "building" && f.style === "portal")).toBe(true);
    expect(portal.features.some((f) => f.kind === "building" && !f.style)).toBe(false);
    expect(placeSite("s_stonard", "Stonard", "marsh", "major_site").culture).toBe("orc");
    const bay = buildField(placeSite("s_booty_bay", "Booty Bay", "jungle", "port", "stranglethorn vale"));
    expect(groundAt(bay, 350, 124)).toBe("water");
  }, 60_000);

  it("zones shape the land: lava without fords in the Burning Steppes, many fields in Westfall", () => {
    const steppes = generateSite("s_x", "X", "volcanic", true, 9, "burning steppes");
    expect(steppes.features.some((f) => f.kind === "river" && f.lava)).toBe(true);
    expect(steppes.features.some((f) => f.kind === "ford" || f.kind === "forest" || f.kind === "farm")).toBe(false);
    const farms = (look?: string) => [..."abcdefgh"].reduce((n, k) => n + generateSite(`s_${k}`, k, "plains", true, 9, look).features.filter((f) => f.kind === "farm").length, 0);
    expect(farms("westfall")).toBeGreaterThan(farms());
  });

  it("mountain lands get rocky ridges that nobody deploys on", () => {
    for (const terrain of ["peaks", "volcanic", "redridge"]) {
      const site = generateSite(`s_${terrain}`, terrain, terrain);
      expect(site.features.some((f) => f.kind === "ridge")).toBe(true);
      const field = buildField(site);
      if (terrain !== "redridge") expect(field.ground.includes("rock")).toBe(true);
      for (const edge of ["W", "E"] as const) for (const p of autoDeploy(field, edge, HUMANS.map(company))) expect(groundAt(field, p.x, p.y)).not.toBe("rock");
      if (terrain === "peaks") expect(runBattle(setup(field, HUMANS, HUMANS)).frames.length).toBeGreaterThan(5);
    }
    expect(generateSite("s_plain", "P", "plains").features.some((f) => f.kind === "ridge")).toBe(false);
  }, 30_000);
});

describe("deployment", () => {
  it("keeps each army in the half it came from", () => {
    for (const edge of ["N", "S", "E", "W"] as Edge[]) {
      const ps = autoDeploy(goldshire, edge, HUMANS.map(company));
      for (const p of ps) expect(inZone(goldshire, edge, p.x, p.y)).toBe(true);
    }
    expect(sideEdges("N", "N", 1)).toEqual(["N", "S"]);
  });

  it("ignores placements outside the zone", () => {
    const s = setup(plain, ["footmen"], ["footmen"], { deploy: [[{ x: 150, y: 50 }]] });
    const r = runBattle(s);
    expect(r.start.u[0][0]).toBeLessThan(80);
  });

  it("explains bonuses and mistakes while dragging", () => {
    const bow = company("longbow_company"), foot = company("footmen");
    const friends = [{ p: { x: 60, y: 55 }, c: foot }];
    const enemies = [{ p: { x: 110, y: 55 }, c: foot }];
    const behind = deploymentInfo(plain, "W", bow, { x: 45, y: 55 }, friends, enemies);
    expect(behind.range).toBe(46);
    expect(behind.notes.some((n) => n.text.startsWith("Przed piechotą"))).toBe(false);
    const ahead = deploymentInfo(plain, "W", bow, { x: 68, y: 55 }, friends, enemies);
    expect(ahead.notes.some((n) => n.text.startsWith("Przed piechotą"))).toBe(true);
    expect(ahead.inRange).toBe(1);
    expect(behind.inRange).toBe(0);
    const outside = deploymentInfo(plain, "W", bow, { x: 100, y: 55 }, friends, enemies);
    expect(outside.ok).toBe(false);
  });
});

describe("battle", () => {
  it("is deterministic for the same setup and seed", () => {
    const a = runBattle(setup(goldshire, HUMANS, HUMANS, {}, ["N", "S"]));
    const b = runBattle(setup(goldshire, HUMANS, HUMANS, {}, ["N", "S"]));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.frames.length).toBeGreaterThan(10);
    expect(a.losses[0] + a.losses[1]).toBeGreaterThan(0);
  }, 30_000); // two whole battles: slow when the suite runs in parallel

  it("the bigger army wins on open ground", () => {
    const r = runBattle(setup(plain, ["footmen", "footmen", "footmen", "longbow_company"], ["militia", "militia"]));
    expect(r.winner).toBe(0);
    expect(r.losses[1]).toBeGreaterThan(r.losses[0]);
  });

  it("high ground helps the defender", () => {
    const hill = buildField({ id: "h", name: "H", size: [160, 110], features: [{ kind: "hill", at: [118, 55], r: 40, h: 9 }] });
    const flat = runBattle(setup(plain, ["footmen", "footmen"], ["footmen", "footmen"]));
    const up = runBattle(setup(hill, ["footmen", "footmen"], ["footmen", "footmen"]));
    expect(up.losses[0] - up.losses[1]).toBeGreaterThan(flat.losses[0] - flat.losses[1]);
  });

  it("archers out of range do nothing until the enemy comes", () => {
    // Defenders' archers far back: the attackers' archers on the other side cannot reach them.
    const deploy: [Placement[], Placement[]] = [[{ x: 20, y: 55 }], [{ x: 150, y: 55 }]];
    const r = runBattle(setup(plain, ["longbow_company"], ["longbow_company"], { deploy }));
    const early = r.shots.filter((s) => s.t < 40);
    expect(early.length).toBe(0);
  });

  it("archers placed in front of their infantry start shaken and can lose the battle", () => {
    const foe = ["footmen", "footmen", "mounted_patrol"];
    const behind = runBattle(setup(plain, foe, ["footmen", "longbow_company"], { deploy: [undefined, [{ x: 125, y: 55 }, { x: 140, y: 55 }]] }));
    const ahead = runBattle(setup(plain, foe, ["footmen", "longbow_company"], { deploy: [undefined, [{ x: 140, y: 55 }, { x: 100, y: 55 }]] }));
    const morale = (r: typeof behind) => r.start.u[r.regiments.find((x) => x.side === 1 && x.company === "longbow_company")!.id][3];
    expect(morale(ahead)).toBe(morale(behind) - 15);
    expect(behind.winner).toBe(1);
    expect(ahead.winner).toBe(0);
  });

  it("lets a braced pike company counter cavalry of the same command cost", () => {
    const fight = setup(plain, ["mounted_patrol"], ["ash_pikemen"]);
    const baseline = company("ash_pikemen");
    const withoutCounter = structuredClone(fight);
    withoutCounter.sides[1].companies = [{
      company: { ...baseline, combat: { ...baseline.combat, brace: 0, meleeVs: {} } },
    }];
    const pikes = runBattle(fight);
    const generic = runBattle(withoutCounter);
    // Compare the same moment of the clash, before either cavalry regiment routs.
    const firstClash = (result: typeof pikes) => result.frames.find((frame) => frame.t === 38)!.u;
    expect(firstClash(pikes)[0][2]).toBeLessThan(firstClash(generic)[0][2]);
    expect(firstClash(pikes)[1][2]).toBeGreaterThan(firstClash(generic)[1][2]);
  });

  it("makes ranged armor piercing effective against a protected regiment", () => {
    const fight = setup(plain, ["oak_crossbowmen"], ["royal_guard"], {
      deploy: [[{ x: 65, y: 55 }], [{ x: 95, y: 55 }]],
    });
    const copy = structuredClone(fight);
    copy.sides[0].companies[0].company.combat!.armorPierce = 0;
    expect(runBattle(fight).shots[0].hit).toBeGreaterThan(runBattle(copy).shots[0].hit);
  });

  it("uses the assigned potion once when the company drops below the battle threshold", () => {
    const fight = setup(plain, ["footmen"], ["footmen"]);
    fight.sides[0].companies[0].company = equippedCompany(company("footmen"), {
      potion: { id: "red_draught", level: 2 },
    });
    const result = runBattle(fight);
    const uses = result.log.filter((event) => event.text.includes("używają mikstur"));
    expect(uses.map((event) => event.side)).toEqual([0]);
  });

  it("resurrects one soldier at most even when several priests have the talent", () => {
    const priest = equippedCompany(company("field_priests"), { talent: { id: "resurrection", level: 1 } });
    const fight = setup(plain, ["footmen", "field_priests", "field_priests"], ["footmen", "footmen"], { seed: 28 });
    fight.sides[0].companies[1].company = priest;
    fight.sides[0].companies[2].company = priest;
    const raised = (seed: number) => runBattle({ ...fight, seed }).log.filter((row) => row.text.includes("Resurrection przywraca jednego żołnierza"));
    const success = raised(28);
    expect(success).toHaveLength(1);
    expect(success[0].text).toContain("(Footmen)");
    expect(raised(7)).toHaveLength(0);
  });

  it("slows a cavalry charge after a Frostbolt hit", () => {
    const fight = setup(plain, ["field_mages"], ["mounted_patrol"], {
      deploy: [[{ x: 65, y: 55 }], [{ x: 95, y: 55 }]],
    });
    const frost = equippedCompany(company("field_mages"), { weapon: { id: "duel_wand", level: 3 } });
    fight.sides[0].companies[0].company = frost;
    const comparison = structuredClone(fight);
    comparison.sides[0].companies[0].company.combat!.chill = 0;
    const cavalryX = (result: ReturnType<typeof runBattle>) => result.frames.find((frame) => frame.t === 10)!.u[1][0];
    expect(cavalryX(runBattle(fight))).toBeGreaterThan(cavalryX(runBattle(comparison)));
  });

  it("applies a priest ward to a nearby ally in a battle", () => {
    const fight = setup(plain, ["field_mages"], ["footmen", "field_priests"], {
      deploy: [[{ x: 65, y: 55 }], [{ x: 94, y: 55 }, { x: 105, y: 55 }]],
    });
    const warded = structuredClone(fight);
    warded.sides[1].companies[1].company = equippedCompany(company("field_priests"), {
      offhand: { id: "power_word_shield", level: 3 },
    });
    const openingDamage = (battle: BattleSetup) => runBattle(battle).shots
      .filter((shot) => shot.t <= 18 && shot.from === 0 && shot.to === 1).reduce((sum, shot) => sum + shot.hit, 0);
    expect(openingDamage(warded)).toBeLessThan(openingDamage(fight));
  });

  it("uses real company data for every company", () => {
    for (const c of content.companies as CompanyDef[]) {
      const r = runBattle(setup(plain, [c.id, c.id], ["footmen"]));
      expect([0, 1]).toContain(r.winner);
    }
  });
});

describe("army power", () => {
  it("grows with soldiers, quality and the general, and formats like Stellaris", async () => {
    const { armyPower, formatPower } = await import("../src/core/battle/profiles");
    const militia = { id: "m", role: "infantry", soldiers: 20, combat: { melee: 0.7, morale: 50 } } as never;
    const foot = { id: "f", role: "infantry", soldiers: 20 } as never;
    expect(armyPower([{ company: foot }])).toBeGreaterThan(armyPower([{ company: militia }]));
    expect(armyPower([{ company: foot }, { company: foot }])).toBe(2 * armyPower([{ company: foot }]));
    expect(armyPower([{ company: foot }], 3)).toBeGreaterThan(armyPower([{ company: foot }]));
    expect(armyPower([{ company: foot, men: 10 }])).toBeLessThan(armyPower([{ company: foot }]));
    expect(formatPower(840)).toBe("840");
    expect(formatPower(1200)).toBe("1.2k");
    expect(formatPower(15400)).toBe("15k");
  });
});
