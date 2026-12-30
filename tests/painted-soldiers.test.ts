import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { recolour, sheetOf } from "../src/game/battle/topdown/painted";
import { figureOf } from "../src/core/sim/monsterForms";
import forms from "../src/core/data/monster-forms.json";
import type { MonsterDef } from "../src/core/data/wilds";

describe("painted soldiers", () => {
  it("repaints the blue cloth for the other side and leaves steel and leather", () => {
    const px = new Uint8ClampedArray([47, 111, 208, 255, 150, 155, 170, 255, 120, 80, 50, 255]);
    recolour(px, "#a83a2a");
    expect(px[0]).toBeGreaterThan(px[2]);
    expect([...px.slice(4)]).toEqual([150, 155, 170, 255, 120, 80, 50, 255]);
  });

  it("finds a sheet on disk for companies and for the followers of lairs", () => {
    const sheets = [sheetOf({ id: "footmen" }), sheetOf({ id: "trebuchet_company" }), sheetOf({ id: "foe:m_hogger:boss:90", figure: { sheet: "gnoll" } })];
    expect(sheets).toEqual(["footmen", "trebuchet", "gnoll"]);
    for (const sheet of sheets) expect(existsSync(`public/assets/units/topdown/${sheet}.webp`)).toBe(true);
    expect(sheetOf({ id: "foe:m_x:boss:1", figure: { sheet: "not_painted_yet" } })).toBeNull();
    expect(sheetOf({ id: "dwarf_something" })).toBeNull();
  });

  it("draws monsters by their threat: dragons big, murlocs small, every one with a form", () => {
    const monsters = ["wilds", "wilds-places"].flatMap((f) => JSON.parse(readFileSync(`public/data/content/${f}.json`, "utf8")).monsters as MonsterDef[]);
    const known = new Set(forms.map((f) => f.sheet));
    for (const m of monsters) for (const part of [null, 0, 1]) expect(known).toContain(figureOf(m, part).sheet);
    const of = (id: string, part: number | null = null) => figureOf(monsters.find((m) => m.id === id)!, part);
    expect(of("m_crystal_lake_murlocs", 0)).toEqual({ sheet: "murloc", size: 0.7 });
    expect(of("m_fargodeep_kobolds", 0).sheet).toBe("kobold");
    expect(of("m_hogger").sheet).toBe("gnoll");
    expect(of("m_azure_ledgerkeeper")).toEqual({ sheet: "drake", size: 5.5 });
    expect(of("m_old_murk_eye").size).toBeLessThan(of("m_hogger").size);
    expect(of("m_hogger").size).toBeLessThan(of("m_azure_ledgerkeeper").size);
  });
});
