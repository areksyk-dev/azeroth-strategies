import { useId } from "react";
import { resourceGlyphs } from "./resourceGlyphs";

/** Small original glyph set for resources and UI (simple SVG shapes). */
export const ICON_PATHS: Record<string, string> = {
  coin: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zm0 3.2a5.8 5.8 0 1 1 0 11.6a5.8 5.8 0 1 1 0-11.6z",
  wheat: "M11 21V9h2v12zM12 2c2 2 2 4 0 6c-2-2-2-4 0-6zM8 6c2.5.5 3.5 2 3.5 4.5C9 10 8 8.5 8 6zm8 0c0 2.5-1 4-3.5 4.5C12.5 8 13.5 6.5 16 6zM8 11c2.5.5 3.5 2 3.5 4.5C9 15 8 13.5 8 11zm8 0c0 2.5-1 4-3.5 4.5c0-2.5 1-4 3.5-4.5z",
  log: "M4 8h13a4 4 0 0 1 0 8H4a4 4 0 0 1 0-8zm13 2a2 2 0 1 0 0 4a2 2 0 1 0 0-4z",
  stone: "M5 17l2-8l6-4l6 5l1 7l-6 3z",
  ore: "M4 18l4-9l4 3l3-7l5 13zM9 14l1 2l2-1z",
  anvil: "M3 7h14c0 3-2 4-5 4v3h3v2H6v-2h3v-3H6C4 11 3 9 3 7zm15 0h3v2h-3z",
  crate: "M4 6h16v13H4zm2 2v9h12V8zm1 1l10 7M17 9L7 16",
  crystal: "M12 2l5 7l-5 13l-5-13zm0 3.5L9.3 9.3L12 16.5l2.7-7.2z",
  book: "M4 4h7c1 0 1 1 1 1v15s0-1-1-1H4zm16 0h-7c-1 0-1 1-1 1v15s0-1 1-1h7z",
  banner: "M6 2h2v20H6zM8 3h11l-3 4l3 4H8z",
  skull: "M12 2a9 9 0 0 0-9 9c0 3 1.4 5.5 3.5 7V21a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3c2.1-1.5 3.5-4 3.5-7a9 9 0 0 0-9-9zM8.5 9.5a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 0 1 0-4.4zM15.5 9.5a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 0 1 0-4.4zM12 14l1.5 3h-3z",
  crown: "M3 8l4 4l5-7l5 7l4-4l-2 11H5zm2 12h14v2H5z",
  helm: "M12 3c5 0 8 4 8 9v6h-5v-5h-6v5H4v-6c0-5 3-9 8-9zm-1 3v5h2V6z",
  castle: "M3 21V9h3V6h2v3h2V4h4v5h2V6h2v3h3v12h-7v-5h-4v5z",
  scroll: "M6 3h11a3 3 0 0 1 0 6h-1v10a3 3 0 0 1-3 3H6a3 3 0 0 1 0-6h1V6a3 3 0 0 1-1-3zm3 4v9h5V7z",
  map: "M3 5l6-2l6 2l6-2v16l-6 2l-6-2l-6 2zm6 0v14m6-12v14",
  shield: "M12 2l8 3v6c0 5-3.5 9-8 11c-4.5-2-8-6-8-11V5z",
  flask: "M9 2h6v2h-1v5l5 9a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l5-9V4H9z",
  sword: "M14 3h7v7L10 21l-3-3zM4 17l3 3l-2 2l-3-3z",
  ship: "M3 15h18l-3 5H6zM11 3h2v11h-2zm2 1l6 8h-6z",
  anchor: "M12 2a3 3 0 0 1 1.5 5.6V9H17v2h-3.5v8c2.6-.5 4.4-2.1 5-4.5l-2 1l2.8-5l2.7 5l-1.8-.8C19.3 19 16 22 12 22s-7.3-3-8.2-7.3l-1.8.8l2.7-5l2.8 5l-2-1c.6 2.4 2.4 4 5 4.5v-8H7V9h3.5V7.6A3 3 0 0 1 12 2zm0 1.8a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4z",
  people: "M8 4a3 3 0 1 1 0 6a3 3 0 0 1 0-6zm8 0a3 3 0 1 1 0 6a3 3 0 0 1 0-6zM2 20c0-4 3-7 6-7s6 3 6 7zm10 0c0-2 0-4-1-5c1-1 3-2 5-2c3 0 6 3 6 7z",
  coins: "M8 6a6 3 0 1 0 0 .1zm-6 2v4c0 1.7 2.7 3 6 3s6-1.3 6-3V8c0 1.7-2.7 3-6 3S2 9.7 2 8zm0 6v4c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0 1.7-2.7 3-6 3s-6-1.3-6-3z",
  eye: "M12 5c5 0 9 5 10 7c-1 2-5 7-10 7S3 14 2 12c1-2 5-7 10-7zm0 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
  dove: "M3 14c4 0 6-2 8-6l2-3l3 2l5-1l-3 3c0 6-5 10-11 10H3l3-3z",
  lock: "M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm2.500 0h5V8a2.500 2.500 0 0 0-5 0z",
  gear: "M11 2h2l1 3l3 1l3-2l1 2l-2 3l1 3l3 1v2l-3 1l-1 3l2 3l-2 1l-3-2l-3 1l-1 3h-2l-1-3l-3-1l-3 2l-1-2l2-3l-1-3l-3-1v-2l3-1l1-3l-2-3l2-1l3 2l3-1zm1 6a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
  play: "M7 4l13 8l-13 8z",
  pause: "M6 4h4v16H6zm8 0h4v16h-4z",
  menu: "M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z",
  flag: "M5 2h2v20H5zm2 1h12l-2 4l2 4H7z",
  compass: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zm4 4l-2.5 7.5L6 18l2.5-7.5z",
  close: "M5 5l14 14M19 5L5 19",
  hammer: "M4 4h13l3 3v4H4zM9 11h4v11H9z",
  bow: "M5 2c9 1 15 7 17 17l-2 .5C18 11 13 6 5 4.5zM3 5l14 14l-1.5 1.5L4.5 7.5v4H3zM15 21h6v-6l-2 2z",
  dagger: "M12 1l3 5v8H9V6zM6 14h12v2.5h-4.5V20a1.5 1.5 0 0 1-3 0v-3.5H6z",
  sun: "M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM4.5 3l3 3L6 7.5l-3-3zM19.5 3L21 4.5l-3 3L16.5 6zM6 16.5L7.5 18l-3 3L3 19.5zm12 0l3 3l-1.5 1.5l-3-3z",
  bolt: "M14 1L4 13h6l-2 10L20 10h-7z",
  snow: "M11 1h2v7l5-4l1.5 2l-5 4.5L21 11v2l-6.5.5l5 4.5l-1.5 2l-5-4v7h-2v-7l-5 4l-1.5-2l5-4.5L3 13v-2l6.5-.5l-5-4.5L6 4l5 4z",
  flame: "M13 1c1 5 7 7 7 13a8 8 0 0 1-16 0c0-3 2-5 3-7c1 2 2 3 3 3c1-3 0-6 3-9zm-1 13c-2 1-3 2-3 4a3 3 0 0 0 6 0c0-2-2-2-3-4z",
  paw: "M12 11c4 0 7 4 7 7s-3 4-7 2.5C8 22 5 21 5 18s3-7 7-7zM4 8a2 3 0 1 1 0 6a2 3 0 1 1 0-6zM9 2a2 3.5 0 1 1 0 7a2 3.5 0 1 1 0-7zM15 2a2 3.5 0 1 1 0 7a2 3.5 0 1 1 0-7zM20 8a2 3 0 1 1 0 6a2 3 0 1 1 0-6z",
  gate: "M4 21V11a8 8 0 0 1 16 0v10h-4V11a4 4 0 0 0-8 0v10zM10 21v-9h4v9z",
  heart: "M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2a5 5 0 0 1 10 2c0 4-3 7-10 13z",
  mail: "M7 3l3 2h4l3-2l5 4l-3 5l-1-1v10H6V11l-1 1l-3-5z",
  glove: "M7 21v-6l-3-4l2-2l2 2V4h2v5h1V3h2v6h1V4h2v6h1V6h2v9l-2 6z",
  boot: "M7 2h7v11l6 3v5H6v-7z",
  amulet: "M4 2h2c0 6 3 9 6 9s6-3 6-9h2c0 6-3 10-6.5 11L16 17l-4 5l-4-5l2.5-4C7 12 4 8 4 2z",
  ring: "M9 2h6l2 3l-3 3a7.5 7.5 0 1 1-4 0L7 5zm3 8a5 5 0 1 0 0 10a5 5 0 1 0 0-10z",
  spider: "M12 6a3 3 0 0 1 2.4 4.7l4-2.2V4h2v5.7l-5 2.7l5.6 1.6V20h-2v-4.4l-3-.9A4.5 4.5 0 0 1 12 21a4.5 4.5 0 0 1-4-6.3l-3 .9V20H3v-6l5.6-1.6l-5-2.7V4h2v4.5l4 2.2A3 3 0 0 1 12 6z",
  dragon: "M3 3l6 3l3-2l4 1l5 5l-1 3l-4-.5l-2 2l3 2.5l1 5h-9l-6-4l-1-6l3 3l1-4l-4-2l3-1zM14 7.5a1.2 1.2 0 1 0 .1 2.4a1.2 1.2 0 0 0-.1-2.4z",
  horns: "M2 2c1 5 3 7 6 8l1-2h6l1 2c3-1 5-3 6-8c2 7-1 11-4 13l-2 5l-4 3l-4-3l-2-5C3 13 0 9 2 2zm6.5 12l1 2.5l2-.5zm7 0l-3 2l2 .5z",
  torch: "M12 1c.6 3 4 4.2 4 7.500a4 4 0 0 1-8 0c0-1.800 1-2.500 1.600-3.700C10.300 6 11 6 11.400 6C12 4.500 11.200 3 12 1zM9 13.500h6l-1.500 9h-3z",
  tent: "M12 3l10 18h-7l-3-7l-3 7H2zm0-2l1.500 1L12 4.500L10.500 2z",
  layers: "M12 3l10 5l-10 5L2 8zm-10 9l10 5l10-5m-20 4l10 5l10-5",
  road: "M8 2L4 22m12-20l4 20M12 3v3m0 4v4m0 4v3",
};

export const STROKED = new Set(["close", "crate", "map", "layers", "road"]);
export const LINE_ONLY = new Set(["close", "layers", "road"]);

/**
 * Glyph with an engraved look: dark outline underneath, the colour, then a light-to-shadow sheen on top.
 * `flat` draws the bare shape (for tiny sizes).
 */
export function Icon({ name, size = 16, color = "currentColor", title, flat }: { name: string; size?: number; color?: string; title?: string; flat?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const shapes = resourceGlyphs[name];
  if (shapes) return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden={!title} role={title ? "img" : undefined} style={{ flex: "none", overflow: "visible" }}>
      {title && <title>{title}</title>}
      <path d={shapes[0][1]} fill="none" stroke="#281b14" strokeWidth="2.4" strokeLinejoin="round" />
      {shapes.map(([fill, d], index) => <path key={index} d={d} fill={fill} fillRule="evenodd" />)}
    </svg>
  );
  const d = ICON_PATHS[name] ?? ICON_PATHS.coin;
  const stroke = STROKED.has(name);
  const fill = stroke && LINE_ONLY.has(name) ? "none" : color;
  const fx = !flat && size >= 14;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden={!title} role={title ? "img" : undefined} style={{ flex: "none", overflow: "visible" }}>
      {title && <title>{title}</title>}
      {fx && (
        <defs>
          <linearGradient id={`s${uid}`} x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset=".45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".45" />
          </linearGradient>
        </defs>
      )}
      {fx && <path d={d} fill={fill === "none" ? "none" : "#000"} stroke="#000" strokeOpacity=".85" strokeWidth={stroke ? 3.6 : 2} strokeLinejoin="round" strokeLinecap="round" fillRule="evenodd" />}
      <path d={d} fill={fill} stroke={stroke ? color : "none"} strokeWidth={stroke ? 1.8 : 0} strokeLinecap="round" strokeLinejoin="round" fillRule="evenodd" />
      {fx && <path d={d} fill={fill === "none" ? "none" : `url(#s${uid})`} stroke={stroke ? `url(#s${uid})` : "none"} strokeWidth={stroke ? 1.8 : 0} strokeLinecap="round" fillRule="evenodd" />}
    </svg>
  );
}
