import type { Team } from "./sprites";

/**
 * Painted soldiers, for the companies that have a sheet (tools/units/slice.py). Everyone else is
 * still drawn by code (sprites.ts). An atlas holds 3 men (1 machine) in rows and the 5 frames of
 * sprites.ts in columns. Their blue cloth is painted over in the other side's colour.
 */
const COMPANIES: Record<string, string> = {
  footmen: "footmen", militia: "militia", ash_pikemen: "ash_pikemen", royal_guard: "royal_guard",
  sunward_oathkeepers: "sunward_oathkeepers", velvet_duelists: "velvet_duelists",
  longbow_company: "longbow_company", oak_crossbowmen: "oak_crossbowmen",
  field_mages: "field_mages", cinder_hexers: "cinder_hexers",
  field_priests: "field_priests", amber_physicians: "field_priests", grove_wardens: "grove_wardens",
  mounted_patrol: "mounted_patrol", iron_lancers: "iron_lancers", heath_bowriders: "heath_bowriders",
  bolt_thrower_crew: "bolt_thrower", trebuchet_company: "trebuchet",
  bronze_fieldguns: "fieldgun", ember_mortars: "mortar",
};
const WOLVES = /packmother|fenros|greymaw|moor_hound|worg|howler|whitefang|prairie_alpha/;
const GNOLLS = /gnoll|riverpaw|hogger/;
const BANDITS = /defias|cutpurse|smuggler|morgaine|redkerchief|deserter|mortwake|turncoat|mutineer/;

/** The sheet of a company, or of the followers of a lair ("foe:<monster>:<part>:<power>"). */
export function sheetOf(company: { id: string; name: string }): string | null {
  const [prefix, monster, part] = company.id.split(":");
  if (prefix !== "foe") return COMPANIES[company.id] ?? null;
  if (part === "boss") return null;
  if (/kobold/.test(monster)) return "kobold";
  if (GNOLLS.test(monster)) return "gnoll";
  if (BANDITS.test(monster)) return "bandit";
  if (company.name === "Wstający z grobów") return "skeleton";
  return WOLVES.test(monster) ? "wolf" : null;
}

const CELL = 224, FRAMES = 5;
/** A painted picture is drawn this much wider than the coded one, for the margin round the man. */
export const PAINTED_SCALE = CELL / 160;

const images = new Map<string, HTMLImageElement>();
const cache = new Map<string, HTMLCanvasElement[][][]>();

/** [man][frame][small, large], or null while the sheet loads or when there is none. */
export function painted(sheet: string | null, team: Team): HTMLCanvasElement[][][] | null {
  if (!sheet) return null;
  const key = sheet + team.main;
  const ready = cache.get(key);
  if (ready) return ready;
  let img = images.get(sheet);
  if (!img) {
    img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/units/topdown/${sheet}.webp`;
    images.set(sheet, img);
  }
  if (!img.complete || !img.naturalWidth) return null;
  const whole = canvas(img.naturalWidth, img.naturalHeight), w = whole.getContext("2d")!;
  w.drawImage(img, 0, 0);
  if (team.rgb[2] < team.rgb[0]) {
    const data = w.getImageData(0, 0, whole.width, whole.height);
    recolour(data.data, team.main);
    w.putImageData(data, 0, 0);
  }
  const pics = Array.from({ length: img.naturalHeight / CELL }, (_, man) => Array.from({ length: FRAMES }, (_, frame) =>
    [64, CELL].map((px) => {
      const c = canvas(px, px), k = c.getContext("2d")!;
      k.imageSmoothingQuality = "high";
      if (frame < FRAMES - 1) {
        k.fillStyle = "#0005"; k.beginPath(); k.ellipse(px * 0.515, px * 0.535, px * 0.19, px * 0.18, 0, 0, Math.PI * 2); k.fill();
      }
      k.drawImage(whole, frame * CELL, man * CELL, CELL, CELL, 0, 0, px, px);
      return c;
    })));
  cache.set(key, pics);
  return pics;
}

const canvas = (width: number, height: number) => Object.assign(document.createElement("canvas"), { width, height });

/** Turns the painted blue into `to`, keeping each pixel's light and shade. */
export function recolour(px: Uint8ClampedArray, to: string) {
  const [tr, tg, tb] = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
  const light = Math.max(tr, tg, tb);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    // Cloth is strongly blue; steel is only faintly so and stays steel.
    if (b < r * 1.35 || b - r < 24 || b < g * 1.08) continue;
    const v = Math.min(1.25, b / 200);
    px[i] = tr * v * (255 / light) * 0.72; px[i + 1] = tg * v * (255 / light) * 0.72; px[i + 2] = tb * v * (255 / light) * 0.72;
  }
}
