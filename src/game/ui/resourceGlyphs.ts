type Shape = readonly [colour: string, path: string];

/** Layered silhouettes shared by the HUD and the maps. Colours do not carry the meaning alone. */
export const resourceGlyphs: Readonly<Record<string, readonly Shape[]>> = {
  "res-gold": [
    ["#a46521", "M3 12c0-2 4-4 9-4s9 2 9 4v6c0 2-4 4-9 4s-9-2-9-4Z"],
    ["#e6ad3b", "M3 11c0-2 4-4 9-4s9 2 9 4v5c0 2-4 4-9 4s-9-2-9-4Z"],
    ["#ffda70", "M3 9c0-3 4-5 9-5s9 2 9 5-4 5-9 5-9-2-9-5Z"],
    ["#c88829", "M7 9c0-1.6 2.2-2.7 5-2.7s5 1.1 5 2.7-2.2 2.7-5 2.7S7 10.6 7 9Z"],
    ["#fff1a1", "m11.9 6.8 1.3 1.5 2.1.7-2.1.6-1.3 1.5-1.3-1.5-2-.6 2-.7Z"],
  ],
  "res-food": [
    ["#749054", "M11 22 10 5h2l1 17Zm4-1-2-6 7-5c0 5-2 9-5 11Z"],
    ["#d9aa50", "M11 9C8 6 9 3 12 1c3 3 2 6-1 8ZM10 13C5 12 3 9 3 5c4 0 7 3 7 8ZM13 13c0-4 3-7 7-8 0 4-2 7-7 8ZM10 18c-5 0-7-3-7-7 4 0 7 2 7 7Z"],
    ["#ffe195", "M10 10 5 7l4 4Zm4 1 4-4-4 2Zm-3-5 1-3v4Z"],
  ],
  "res-wood": [
    ["#65402b", "M3 14 14 5c3-2 8 1 8 5L11 21Z"],
    ["#a97143", "M4 13 14 5c2-1 5 0 6 2L8 16Zm4 5 13-9 1 2-12 9Z"],
    ["#d6a467", "M3 14c2-2 6-1 8 2s2 5 0 6-6 0-8-3-2-4 0-5Z"],
    ["#956139", "M5 15c2-1 4 0 5 2s1 3-1 3-3-1-4-2-1-3 0-3Zm1 1 1 2 2 1-1-2Z"],
  ],
  "res-stone": [
    ["#656b66", "m2 17 4-9 8-4 7 5 1 8-7 4H6Z"],
    ["#a3aaa1", "m2 17 4-9 8-4 3 7-6 7Z"],
    ["#d0d5c3", "m6 8 8-4 7 5-4 2Z"],
    ["#848e82", "m11 18 6-7 4-2 1 8-7 4Z"],
  ],
  "res-runestone": [
    ["#2f4650", "M5 21 4 9l5-7h7l4 7-1 12Z"],
    ["#6d8a94", "m6 20-1-11 5-6h5l4 6-1 11Z"],
    ["#a9c4cc", "m5 9 5-6h5l-3 6Z"],
    ["#8ff0ff", "M11 8h2v3l3-2v2l-3 2v5h-2v-4l-3 2v-2l3-2Z"],
  ],
  "res-firesalt": [
    ["#5b2a1e", "m2 20 4-8 3 2 3-11 4 9 3-3 3 11Z"],
    ["#d9632c", "m7 19-1-5 3 2 3-10 2 13Z"],
    ["#ffb45c", "m14 19-1-12 3 7 3-2 1 7Z"],
    ["#fff0c0", "m11 17 1-8 1 8Zm5-1 1-3 1 3Z"],
  ],
  "res-ore": [
    ["#5d4945", "m2 18 3-9 8-5 8 5 1 9-8 4-9-1Z"],
    ["#8b6560", "m2 18 3-9 8-5 3 7-5 10Z"],
    ["#db9664", "m6 10 3-2 3 3-3 3-4-1Zm10 2 3-2 2 3-2 3h-4Zm-5 4 2 1-1 3-3-1Z"],
    ["#ffd097", "m6 10 3-2 1 2-3 1Zm10 2 3-2 1 2-3 1Z"],
  ],
  "res-alloys": [
    ["#526377", "m1 18 4-8h12l5 8-3 4H4Z"],
    ["#9daebd", "m1 18 4-8h12l5 8H5Z"],
    ["#b8cdda", "m5 10 3-7h10l4 7-3 4H7Z"],
    ["#e2edf0", "m5 10 3-7h10l4 7Z"],
    ["#768796", "M7 14h12l3-4H5Z"],
  ],
  "res-goods": [
    ["#8b4e30", "M3 6h18v15H3Z"],
    ["#d29156", "m3 6 3-4h14l1 4Zm2 2h14v11H5Z"],
    ["#f1bc72", "M4 6h16v3H4Zm0 11h16v3H4Z"],
    ["#ac6842", "m5 9 2-1 12 9-2 2Z"],
    ["#fff0b0", "M5 7h1v1H5Zm13 0h1v1h-1ZM5 18h1v1H5Zm13 0h1v1h-1Z"],
  ],
  "res-mana": [
    ["#245997", "m12 1 6 7-2 10-4 5-4-5L6 8Z"],
    ["#69afe9", "m12 1 1 8-7-1Zm-6 7 7 1-1 14-4-5Z"],
    ["#99e3fe", "m12 1 6 7-5 1-1 14 4-5 2-10Z"],
    ["#e3f7ff", "m12 3 1 5-4 1 3-2ZM3 12l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z"],
  ],
  "res-research": [
    ["#387d87", "M2 5q5-2 10 2 5-4 10-2v14q-5-2-10 2-5-4-10-2Z"],
    ["#bce3d6", "M4 6q4 0 7 2v10q-4-3-7-1Zm16 0q-4 0-7 2v10q4-3 7-1Z"],
    ["#559da2", "m5 9 5 1v1l-5-1Zm0 3 5 1v1l-5-1Zm9-2 5-1v1l-5 1Zm0 3 5-1v1l-5 1Z"],
  ],
  "res-magic": [
    ["#63348c", "m5 3 13-1 4 8-3 10-14 3-3-8Z"],
    ["#ac75d9", "m5 3 13-1 4 8-7 3-10 10-3-8Z"],
    ["#edcbff", "m12 4 1.7 5.2 5.3 1.9-5.3 1.7L12 19l-1.7-6.2L5 11.1l5.3-1.9Z"],
  ],
  "res-engineering": [
    ["#9a552d", "m9 2 6 0 1 3 3 1 3 4-2 3 1 3-5 4-3-1-4 2-4-3 1-3-3-2 1-5 3-1Z"],
    ["#e9ad63", "m10 3 4 0 1 3 3 1 2 3-2 2 1 3-4 3-2-1-4 2-3-3 2-2-3-3 1-2 3-1Zm2 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"],
    ["#ffe3a2", "m10 3 4 0 1 3-2 0Zm-5 7 1-2 3-1-1 2Z"],
  ],
  "res-society": [
    ["#356f65", "M2 8 12 2l10 6v3H2Zm2 11h16v3H4Z"],
    ["#8bc2a5", "M5 10h3v9H5Zm5 0h4v9h-4Zm6 0h3v9h-3Z"],
    ["#d1eac5", "M3 8 12 3l9 5H3Zm0 11h18v2H3Z"],
  ],
  "res-unity": [
    ["#82518b", "M6 3h13v13l-6-3-7 4Z"],
    ["#d488bc", "M8 3h11v13l-6-3-5 3Z"],
    ["#f5cb91", "M5 2h2v20H5Zm5 5 2-2 2 2-2 4Z"],
  ],
  "res-influence": [
    ["#af702c", "m2 6 5 4 5-6 5 6 5-4-2 12H4Z"],
    ["#f5b954", "m2 6 5 4 5-6 5 6 5-4-3 8H5Z"],
    ["#ffe3a0", "M4 17h16v3H4Zm7-5 1-2 1 2-1 2Z"],
  ],
  "res-manpower": [
    ["#7a433b", "M3 17c0-9 4-13 9-13s9 4 9 13l-4 4h-3v-6h-4v6H6Z"],
    ["#d48365", "M3 16c0-8 4-12 9-12s9 4 9 12l-4-2H7Z"],
    ["#f4b184", "M11 5h2v9h-2Zm-5 3 4-2-2 6-3 1Z"],
  ],
};

export function paintResourceGlyph(ctx: CanvasRenderingContext2D, icon: string) {
  const shapes = resourceGlyphs[icon];
  if (!shapes) return false;
  const outline = new Path2D(shapes[0][1]);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#281b14";
  ctx.stroke(outline);
  for (const [colour, d] of shapes) {
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(d), "evenodd");
  }
  return true;
}
