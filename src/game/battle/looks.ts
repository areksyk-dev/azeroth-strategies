import * as THREE from "three";
import type { BattleSiteDef } from "../../core/battle/field";

/**
 * How each zone's land looks in 3D: ground and grass, which trees grow and in what colour,
 * light, sky and fog, water or lava. Painted from the zones' descriptions (golden fallow fields
 * of Westfall, autumn woods of Redridge, the endless night of Duskwood, the ash and lava of the
 * Burning Steppes...), in our own palette. Keyed by the zone's lower-case name.
 */
export interface ZoneLook {
  grass: string; grassDry: string; grassDeep: string; forest: string;
  /** Grass tufts: hue, saturation, lightness, and how many (1 = full meadow). */
  tuft: [number, number, number]; tufts: number;
  /** Tree mix (weights), how many lone trees, bushes (1 = normal). */
  trees: { broadleaf: number; pine: number; birch: number; dead: number };
  lone: number; bushes: number;
  /** Leaves repainted to these hues (one per model, cycling); null keeps the kit's green. */
  leaves: { h: number[]; s: number; l: number } | null;
  /** Rocks and boulders tint. */
  stone: string;
  sky: string; fog: [number, number]; hemi: [string, string, number]; sun: [string, number];
  water: { color: string; lava?: boolean };
  /** Glowing ground near lava. */
  embers?: string;
}

const ELWYNN: ZoneLook = {
  grass: "#6f8a3e", grassDry: "#a29a55", grassDeep: "#4f6a2e", forest: "#3f4f26",
  tuft: [0.2, 0.42, 0.34], tufts: 1,
  trees: { broadleaf: 0.55, pine: 0.45, birch: 0.15, dead: 0 }, lone: 70, bushes: 1,
  leaves: null, stone: "#8a8578",
  sky: "#b4b3a6", fog: [260, 720], hemi: ["#dfe4ef", "#4a3a26", 1.0], sun: ["#ffd9a0", 2.4],
  water: { color: "#1f3c44" },
};

export const ZONE_LOOKS: Record<string, ZoneLook> = {
  "elwynn forest": ELWYNN,
  // Yellowed grass and fallow fields under a wide warm sky; few trees, mostly lone ones.
  westfall: {
    ...ELWYNN,
    grass: "#b39d4a", grassDry: "#d3b865", grassDeep: "#998640", forest: "#6c6a30",
    tuft: [0.13, 0.5, 0.5], tufts: 1,
    trees: { broadleaf: 0.6, pine: 0.1, birch: 0.3, dead: 0.15 }, lone: 26, bushes: 0.7,
    leaves: { h: [0.2, 0.17, 0.23], s: 0.45, l: 0.42 },
    sky: "#d2c7a2", fog: [280, 760], hemi: ["#f1e6c8", "#5a4a2a", 1.05], sun: ["#ffd88a", 2.6],
  },
  // Red rock ridges and woods in autumn colours around the lakes.
  "redridge mountains": {
    ...ELWYNN,
    grass: "#7f8a3c", grassDry: "#b59a52", grassDeep: "#5f6a2e", forest: "#5a4426",
    tuft: [0.15, 0.45, 0.4], tufts: 0.9,
    trees: { broadleaf: 0.55, pine: 0.45, birch: 0.2, dead: 0 }, lone: 60, bushes: 1,
    leaves: { h: [0.06, 0.03, 0.1, 0.13], s: 0.72, l: 0.46 }, stone: "#a0705a",
    sky: "#c9bca0", hemi: ["#f0e0c8", "#4a3020", 1.0], sun: ["#ffc890", 2.4],
  },
  // Eternal night: dark gnarled woods, cold blue light, black fog.
  duskwood: {
    ...ELWYNN,
    grass: "#3d4a36", grassDry: "#4a4a3c", grassDeep: "#2a3628", forest: "#222a22",
    tuft: [0.3, 0.2, 0.22], tufts: 0.8,
    trees: { broadleaf: 0.5, pine: 0.3, birch: 0, dead: 0.35 }, lone: 90, bushes: 1.1,
    leaves: { h: [0.36, 0.42, 0.33], s: 0.25, l: 0.24 }, stone: "#6a6a70",
    sky: "#2a3248", fog: [150, 520], hemi: ["#8a9ac4", "#1c1c28", 1.15], sun: ["#a8bce8", 2.0],
    water: { color: "#141c24" },
  },
  // A grey, rainy bog: stagnant pools, drooping trees, mist.
  "swamp of sorrows": {
    ...ELWYNN,
    grass: "#55603c", grassDry: "#6a6a44", grassDeep: "#3c4a30", forest: "#2f3a26",
    tuft: [0.22, 0.3, 0.3], tufts: 1,
    trees: { broadleaf: 0.7, pine: 0.1, birch: 0, dead: 0.3 }, lone: 80, bushes: 1.3,
    leaves: { h: [0.27, 0.32], s: 0.3, l: 0.3 }, stone: "#7a7a6e",
    sky: "#8a948a", fog: [130, 500], hemi: ["#b8c4bc", "#2a2a20", 0.85], sun: ["#d8dcc8", 1.4],
    water: { color: "#24332a" },
  },
  // A grey-brown, dead pass: no green, bare trees, pale light.
  "deadwind pass": {
    ...ELWYNN,
    grass: "#6e6656", grassDry: "#857a64", grassDeep: "#554e42", forest: "#4a4238",
    tuft: [0.1, 0.12, 0.38], tufts: 0.35,
    trees: { broadleaf: 0, pine: 0, birch: 0, dead: 1 }, lone: 40, bushes: 0.2,
    leaves: null, stone: "#7c7670",
    sky: "#8e8c88", fog: [180, 560], hemi: ["#c4c2c0", "#2a2622", 0.85], sun: ["#e0dcd0", 1.7],
  },
  // Crimson scorched wasteland, almost nothing grows, a dead red sky.
  "blasted lands": {
    ...ELWYNN,
    grass: "#8a5a46", grassDry: "#9c6a4c", grassDeep: "#6a4436", forest: "#523428",
    tuft: [0.06, 0.3, 0.32], tufts: 0.15,
    trees: { broadleaf: 0, pine: 0, birch: 0, dead: 1 }, lone: 14, bushes: 0.1,
    leaves: null, stone: "#8a5040",
    sky: "#b9846a", fog: [220, 640], hemi: ["#f0c0a0", "#3a1a10", 0.9], sun: ["#ffb07a", 2.2],
  },
  // Black, charred ground and rock, rivers of lava, ash and a sky red with smoke. No life.
  "burning steppes": {
    ...ELWYNN,
    grass: "#262322", grassDry: "#33302e", grassDeep: "#181615", forest: "#141211",
    tuft: [0.05, 0.05, 0.2], tufts: 0,
    trees: { broadleaf: 0, pine: 0, birch: 0, dead: 1 }, lone: 8, bushes: 0,
    leaves: null, stone: "#3a3634",
    sky: "#4a3630", fog: [190, 620], hemi: ["#b89a8a", "#140a06", 0.8], sun: ["#ffb088", 1.9],
    water: { color: "#ff4a0c", lava: true }, embers: "#7a2a10",
  },
  // Steamy jungle: deep vivid greens, dense trees and undergrowth.
  "stranglethorn vale": {
    ...ELWYNN,
    grass: "#4a7a32", grassDry: "#62843c", grassDeep: "#2f5a26", forest: "#24401c",
    tuft: [0.27, 0.45, 0.3], tufts: 1,
    trees: { broadleaf: 0.85, pine: 0.05, birch: 0, dead: 0 }, lone: 120, bushes: 2,
    leaves: { h: [0.3, 0.33, 0.27], s: 0.6, l: 0.32 },
    sky: "#b8c8a8", fog: [200, 620], hemi: ["#e0f0d0", "#2a3a1a", 1.05], sun: ["#fff0b0", 2.5],
    water: { color: "#1f4a40" },
  },
};

/** The land's look: its zone's, else from the terrain (scorched lands look like the Steppes or Blasted Lands). */
export function zoneLook(site: BattleSiteDef): ZoneLook {
  const z = site.look && ZONE_LOOKS[site.look];
  if (z) return z;
  switch (site.terrain) {
    case "volcanic": return ZONE_LOOKS["burning steppes"];
    case "blasted": case "tainted": return ZONE_LOOKS["blasted lands"];
    case "barren": return ZONE_LOOKS["deadwind pass"];
    case "marsh": return ZONE_LOOKS["swamp of sorrows"];
    case "jungle": return ZONE_LOOKS["stranglethorn vale"];
    default: return ELWYNN;
  }
}

const colorCache = new Map<string, THREE.Color>();
export const col = (hex: string) => colorCache.get(hex) ?? colorCache.set(hex, new THREE.Color(hex)).get(hex)!;

const leafCache = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
/** A copy of a nature model with its green leaves repainted to a hue (shade kept). */
export function repaintLeaves(geo: THREE.BufferGeometry, h: number, s: number, l: number): THREE.BufferGeometry {
  const key = `${h}/${s}/${l}`;
  const per = leafCache.get(geo) ?? leafCache.set(geo, new Map()).get(geo)!;
  const hit = per.get(key);
  if (hit) return hit;
  const out = geo.clone();
  const c = out.attributes.color as THREE.BufferAttribute;
  const arr = new Float32Array(c.array as ArrayLike<number>);
  const tmp = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < c.count; i++) {
    tmp.setRGB(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
    if (!(tmp.g > tmp.r && tmp.g > tmp.b)) continue;
    tmp.getHSL(hsl);
    tmp.setHSL(h, s, l * (0.7 + hsl.l * 0.8));
    arr[i * 3] = tmp.r; arr[i * 3 + 1] = tmp.g; arr[i * 3 + 2] = tmp.b;
  }
  out.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  per.set(key, out);
  return out;
}
