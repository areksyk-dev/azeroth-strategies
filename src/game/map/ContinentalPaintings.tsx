import { useLoader } from "@react-three/fiber";
import { Delaunay } from "d3-delaunay";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Id, Vec2, WorldDef } from "../../core/data/types";
import { regionRings } from "../../core/geo/geometry";
import { geometryFrom, ribbon } from "./meshes";

type Frame = [left: number, north: number, right: number, south: number];
type Anchor = [u: number, v: number, x: number, z: number];
type Highlight = [x: number, z: number, radiusX: number, radiusZ: number];
interface Painting {
  file: string;
  areas: Id[];
  frame: Frame;
  anchors?: Anchor[];
  overlap?: number;
  bank?: "north" | "south";
  edgeFade?: number;
  regions?: Id[];
  excludeRegions?: Id[];
  highlights?: Highlight[];
}

const BORDER_RIVER = "k18_river_south";
const PAINTINGS: Painting[] = [
  {
    file: "duskwood.jpg", areas: ["a_region_22", "a_region_28_ii"], frame: [1740, 7000, 3390, 8100], bank: "south",
    anchors: [
      [.65, .48, 2790, 7535], [.897, .695, 3155, 7816],
      [.248, .345, 2123.7, 7394.9], [.33, .351, 2258.7, 7401.2], [.435, .305, 2408.3, 7355.6],
      [.51, .28, 2516.6, 7325.5], [.62, .302, 2737.1, 7339.3], [.714, .312, 2894.6, 7356.1],
      [.806, .276, 3079.6, 7316.2],
    ],
  },
  {
    file: "redridge.jpg", areas: ["a_region_26", "a_region_17"], frame: [2180, 6260, 3970, 7450],
    anchors: [
      [.229, .391, 2548, 6752],   // Flamestar Post
      [.433, .401, 3020, 6746],   // Blackrock Stronghold
      [.551, .642, 3140, 7095],   // Lakeshire
      [.844, .681, 3590, 7154],   // Stonewatch Keep
    ],
  },
  {
    file: "swamp.jpg", areas: ["a_region_25", "a_region_30_ii"], frame: [3120, 7100, 4100, 8570],
    anchors: [
      [.473, .287, 3548, 7540], [.743, .285, 3810, 7516],
      [.619, .449, 3684, 7740], [.648, .638, 3697, 8030], [.309, .877, 3392, 8368],
    ],
  },
  {
    file: "stranglethorn.jpg", areas: ["a_region_28_iii"], frame: [1550, 7390, 3400, 9240],
    anchors: [
      [.318, .328, 2077, 7985], [.85, .265, 3075, 7929], [.574, .557, 2567, 8355],
      [.345, .85, 2266, 8931], [.521, .853, 2512, 8937],
    ],
  },
  {
    file: "elwynn-terrain.jpg", areas: ["a_region_18"], frame: [1740, 6550, 3180, 7510], overlap: 175, bank: "north",
    // Register the shared terrain with campaign coordinates before placing the higher-detail landmarks.
    anchors: [
      [.212, .426, 2072.5, 6947],    // Stormwind
      [.416, .360, 2369.3, 6910.6],  // Northshire Abbey
      [.357, .638, 2293.8, 7178.3],  // Goldshire
      [.455, .631, 2431, 7161],      // Goldshire Lake
      [.664, .511, 2738.9, 7063],    // Stone Cairn Lake
      [.746, .642, 2840.9, 7196.1],  // Eastvale Logging Camp
      [.187, .731, 2060, 7268.8],    // Westbrook Garrison
      [.337, .783, 2285, 7336.7],    // Maclure Vineyards
      [.628, .743, 2707.4, 7290.8],  // Brackwell Pumpkin Patch
      [.799, .745, 2925.9, 7291],    // Eastvale Garrison
      [.237, .849, 2123.7, 7394.9], [.361, .861, 2258.7, 7401.2], [.435, .81, 2408.3, 7355.6],
      [.542, .78, 2598.1, 7316.9], [.673, .803, 2737.1, 7339.3], [.784, .822, 2894.6, 7356.1],
      [.913, .78, 3079.6, 7316.2],
    ],
  },
  {
    file: "westfall.jpg", areas: ["a_region_27"], frame: [1500, 6880, 2200, 7930],
    anchors: [[.684, .59, 1946.4, 7499.8], [.215, .791, 1686.4, 7703.8]],
    excludeRegions: ["r_westbrook"],
  },
  {
    file: "elwynn-stormwind.jpg", areas: ["a_region_18"], regions: ["r_stormwind"],
    frame: [1740, 6708, 2320, 7091], overlap: 235, edgeFade: 52,
    highlights: [[2015, 6895, 285, 186], [1882, 6917, 137, 108]],
    anchors: [[.491, .54, 2072.5, 6947], [.687, .80, 2128.4, 6992.5], [.766, .929, 2167.7, 7050]],
  },
  {
    file: "elwynn-westbrook.jpg", areas: ["a_region_18"], regions: ["r_westbrook", "r_goldshire"],
    frame: [1873, 7085, 2258, 7350], overlap: 38, edgeFade: 44,
    highlights: [[2057, 7247, 70, 50]],
    anchors: [[.419, .655, 2060, 7268.8], [.299, .688, 2021.4, 7268.8], [.622, .717, 2105.7, 7266.8]],
  },
  {
    file: "elwynn-eastvale.jpg", areas: ["a_region_18"], regions: ["r_eastvale", "r_stone_cairn_lake", "r_goldshire"],
    frame: [2504, 6930, 3151, 7380], overlap: 125, edgeFade: 54, bank: "north",
    highlights: [[2739, 7058, 108, 80], [2841, 7196, 62, 54], [2925, 7281, 58, 52], [2707, 7280, 60, 51]],
    anchors: [[.345, .256, 2738.9, 7063], [.509, .567, 2840.9, 7196.1], [.63, .79, 2925.9, 7291], [.246, .782, 2707.4, 7290.8]],
  },
  {
    file: "elwynn-northshire.jpg", areas: ["a_region_18"], regions: ["r_northshire", "r_goldshire", "r_stone_cairn_lake"],
    frame: [2236, 6760, 2620, 7361], overlap: 120, edgeFade: 44, bank: "north",
    highlights: [
      [2369, 6902, 76, 48], [2369, 7010, 153, 31], [2294, 7178, 44, 44],
      [2431, 7157, 105, 55], [2519, 7206, 59, 59],
    ],
    anchors: [
      [.345, .262, 2369.3, 6910.6], [.289, .411, 2369.1, 7021], [.134, .705, 2293.8, 7178.3],
      [.49, .691, 2431, 7161], [.725, .739, 2519.1, 7219],
    ],
  },
];

export const ILLUSTRATED_AREAS = new Set(PAINTINGS.flatMap(({ areas }) => areas));

function frameMask(world: WorldDef, { areas, frame, overlap = 110, bank, edgeFade = 98, regions, excludeRegions, highlights }: Painting) {
  const [left, north, right, south] = frame;
  const width = right - left, height = south - north;
  const scale = 768 / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const path = new Path2D();
  const excluded = new Path2D();
  const local = ([x, z]: Vec2) => [(x - left) * scale, (z - north) * scale] as const;
  for (const region of world.regions) {
    const group = region.parent ?? region.id;   // Elwynn's 40 subregions paint as their 6 old districts
    const exclude = excludeRegions?.includes(group);
    if (!exclude && (regions ? !regions.includes(group) : !region.area || !areas.includes(region.area))) continue;
    const destination = exclude ? excluded : path;
    for (const ring of regionRings(world, region)) {
      if (!ring.length) continue;
      destination.moveTo(...local(ring[0]));
      for (const point of ring.slice(1)) destination.lineTo(...local(point));
      destination.closePath();
    }
  }
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  // Extend the paint beyond the province line. This gives neighbouring paintings room to overlap.
  ctx.lineWidth = overlap * scale;
  ctx.filter = `blur(${(regions ? 22 : 41) * scale}px)`;
  ctx.fill(path);
  ctx.stroke(path);
  if (excludeRegions?.length) {
    ctx.fillStyle = "#000";
    ctx.filter = `blur(${9 * scale}px)`;
    ctx.fill(excluded);
  }
  ctx.filter = "none";
  const border = bank && world.features?.find(({ id }) => id === BORDER_RIVER)?.points;
  if (border && border.length > 1) {
    const [first, last] = [border[0], border.at(-1)!];
    const outside = bank === "north" ? south + 50 : north - 50;
    const hiddenBank = new Path2D();
    hiddenBank.moveTo(...local([left - 50, first[1]]));
    for (const point of border) hiddenBank.lineTo(...local(point));
    hiddenBank.lineTo(...local([right + 50, last[1]]));
    hiddenBank.lineTo(...local([right + 50, outside]));
    hiddenBank.lineTo(...local([left - 50, outside]));
    hiddenBank.closePath();
    ctx.fillStyle = "#000";
    ctx.filter = `blur(${9 * scale}px)`;
    ctx.fill(hiddenBank);
    // Both paintings contain a river. Keep their painted banks, but reveal only the mapped channel.
    const channel = new Path2D();
    channel.moveTo(...local(first));
    for (const point of border.slice(1)) channel.lineTo(...local(point));
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 34 * scale;
    ctx.lineCap = "round";
    ctx.filter = `blur(${5 * scale}px)`;
    ctx.stroke(channel);
    ctx.filter = "none";
  }
  const depth = edgeFade * scale;
  const w = canvas.width, h = canvas.height;
  for (const [x0, y0, x1, y1] of [[0, 0, depth, 0], [w, 0, w - depth, 0], [0, 0, 0, depth], [0, h, 0, h - depth]]) {
    const fade = ctx.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }
  if (highlights) {
    // Let the continuous terrain show through between landmarks instead of blending entire rectangular crops.
    const coverage = document.createElement("canvas");
    coverage.width = w;
    coverage.height = h;
    const shape = coverage.getContext("2d", { alpha: false })!;
    shape.globalCompositeOperation = "lighten";
    for (const [x, z, radiusX, radiusZ] of highlights) {
      shape.save();
      shape.translate(...local([x, z]));
      shape.scale(radiusX * scale, radiusZ * scale);
      const fade = shape.createRadialGradient(0, 0, .61, 0, 0, 1);
      fade.addColorStop(0, "#fff");
      fade.addColorStop(.55, "#999");
      fade.addColorStop(.84, "#222");
      fade.addColorStop(1, "#000");
      shape.fillStyle = fade;
      shape.fillRect(-1, -1, 2, 2);
      shape.restore();
    }
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(coverage, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.channel = 1;
  return texture;
}

function detailProjection([left, north, right, south]: Frame, anchors: Anchor[]) {
  const width = right - left, height = south - north;
  const geometry = new THREE.PlaneGeometry(width, height, 36, 36);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(left + width / 2, 0, north + height / 2);
  const uv = geometry.getAttribute("uv");
  geometry.setAttribute("uv1", uv.clone());
  const offsets = anchors.map(([u, v, x, z]) => {
    const east = (x - left) / width, down = (z - north) / height;
    return { east, down, du: u - east, dv: v - down };
  });
  // Spread landmark corrections over the tile so a road or building does not kink at a triangle edge.
  for (let i = 0; i < uv.count; i++) {
    const east = uv.getX(i), down = 1 - uv.getY(i);
    let du = 0, dv = 0, total = 0;
    for (const offset of offsets) {
      const distance2 = (east - offset.east) ** 2 + (down - offset.down) ** 2;
      const weight = 1 / (.018 + distance2) ** 2.5;
      du += weight * offset.du;
      dv += weight * offset.dv;
      total += weight;
    }
    const fade = THREE.MathUtils.smoothstep(Math.min(east, down, 1 - east, 1 - down), 0, .20);
    uv.setXY(i, east + fade * du / total, 1 - down - fade * dv / total);
  }
  return geometry;
}

function projection({ frame, anchors, regions }: Painting) {
  if (regions && anchors?.length) return detailProjection(frame, anchors);
  const [left, north, right, south] = frame;
  const points: Anchor[] = [
    [0, 0, left, north], [1, 0, right, north], [0, 1, left, south], [1, 1, right, south], ...(anchors ?? []),
  ];
  const triangles = Delaunay.from(points, (p) => p[2], (p) => p[3]).triangles;
  const position: number[] = [], uv: number[] = [], maskUV: number[] = [];
  for (const index of triangles) {
    const [u, v, x, z] = points[index];
    position.push(x, 0, z);
    uv.push(u, 1 - v);
    maskUV.push((x - left) / (right - left), (south - z) / (south - north));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("uv1", new THREE.Float32BufferAttribute(maskUV, 2));
  return geometry;
}

function RegionalPainting({ world, painting, height, index }: { world: WorldDef; painting: Painting; height: number; index: number }) {
  const source = useLoader(THREE.ImageLoader, `${import.meta.env.BASE_URL}art/continent/regions/${painting.file}`);
  const texture = useMemo(() => {
    const map = new THREE.Texture(source);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
    return map;
  }, [source]);
  const geometry = useMemo(() => projection(painting), [painting]);
  const mask = useMemo(() => frameMask(world, painting), [world, painting]);
  useEffect(() => () => { texture.dispose(); geometry.dispose(); mask.dispose(); }, [texture, geometry, mask]);
  return (
    <mesh geometry={geometry} position-y={height + index * .018} renderOrder={1.2 + index * .022}>
      <meshBasicMaterial map={texture} alphaMap={mask} side={THREE.DoubleSide} transparent alphaTest={.005} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function ContinentalPaintings({ world, height, skipAreas }: { world: WorldDef; height: number; skipAreas?: Set<Id> }) {
  return <>
    {PAINTINGS.filter((p) => !p.areas.some((a) => skipAreas?.has(a))).map((painting, index) => (
      <Suspense key={painting.file} fallback={null}>
        <RegionalPainting world={world} painting={painting} height={height} index={index} />
      </Suspense>
    ))}
    {!skipAreas?.size && <BorderRiver world={world} height={height + .34} />}
  </>;
}

function BorderRiver({ world, height }: { world: WorldDef; height: number }) {
  const river = world.features?.find(({ id }) => id === BORDER_RIVER);
  const banks = useMemo(() => {
    if (!river?.width) return [];
    return [1.22, .91, .53].map((factor) => {
      const positions: number[] = [];
      ribbon(river.points, river.width! * factor, height, positions);
      return geometryFrom(positions);
    });
  }, [river, height]);
  useEffect(() => () => banks.forEach((geometry) => geometry.dispose()), [banks]);
  return banks.map((geometry, index) => (
    <mesh key={index} geometry={geometry} renderOrder={1.43 + index * .015}>
      <meshBasicMaterial
        color={["#587f6d", "#24586a", "#316d80"][index]}
        opacity={[.24, .45, .22][index]} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false}
      />
    </mesh>
  ));
}
