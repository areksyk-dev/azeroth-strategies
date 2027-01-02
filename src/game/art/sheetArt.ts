import index from "./sheetArt.json";

/**
 * Pictures cut from Arek's sheets by tools/art/slice_sheets.py: portraits and item icons ("icons"),
 * map symbols ("map") and raid panoramas ("raids"), each found by the game's own id.
 */
const pictures: Record<string, string> = index;

const urlOf = (key: string): string | undefined =>
  pictures[key] ? `${import.meta.env.BASE_URL}assets/art/${pictures[key]}` : undefined;

export const iconPicture = (id: string): string | undefined => urlOf(`icons/${id}`);
export const raidPicture = (raid: string): string | undefined => urlOf(`raids/${raid}`);

// The map draws its symbols onto canvases, so they are fetched once, ahead of the first draw.
const symbols = new Map<string, HTMLImageElement>();
if (typeof Image !== "undefined") for (const key of Object.keys(pictures)) {
  if (!key.startsWith("map/")) continue;
  const image = new Image();
  image.src = urlOf(key)!;
  symbols.set(key.slice(4), image);
}

/** The map symbol, once it has arrived. */
export function mapSymbol(id: string): HTMLImageElement | undefined {
  const image = symbols.get(id);
  return image?.complete && image.naturalWidth ? image : undefined;
}
