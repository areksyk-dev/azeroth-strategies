import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { recolour, sheetOf } from "../src/game/battle/topdown/painted";

describe("painted soldiers", () => {
  it("repaints the blue cloth for the other side and leaves steel and leather", () => {
    const px = new Uint8ClampedArray([47, 111, 208, 255, 150, 155, 170, 255, 120, 80, 50, 255]);
    recolour(px, "#a83a2a");
    expect(px[0]).toBeGreaterThan(px[2]);
    expect([...px.slice(4)]).toEqual([150, 155, 170, 255, 120, 80, 50, 255]);
  });

  it("finds a sheet on disk for companies and for the followers of lairs", () => {
    const foe = (id: string, name = "Zbrojna banda") => sheetOf({ id, name });
    const sheets = [
      sheetOf({ id: "footmen", name: "" }), sheetOf({ id: "trebuchet_company", name: "" }),
      foe("foe:m_fargodeep_kobolds:0:20"), foe("foe:m_hogger:0:20"), foe("foe:m_defias_thugs:0:20"),
      foe("foe:m_leprithus:0:20", "Wstający z grobów"), foe("foe:m_packmother:0:20", "Wataha"),
    ];
    expect(sheets).toEqual(["footmen", "trebuchet", "kobold", "gnoll", "bandit", "skeleton", "wolf"]);
    for (const sheet of sheets) expect(existsSync(`public/assets/units/topdown/${sheet}.webp`)).toBe(true);
    expect(foe("foe:m_hogger:boss:90")).toBeNull();
    expect(sheetOf({ id: "dwarf_something", name: "" })).toBeNull();
  });
});
