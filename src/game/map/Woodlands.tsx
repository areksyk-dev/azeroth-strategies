import { useMemo } from "react";
import * as THREE from "three";
import type { RegionDef, WorldDef } from "../../core/data/types";
import { bbox, distToRingEdge, distToSegment, pointInRing, regionRings } from "../../core/geo/geometry";
import { geometryFrom } from "./meshes";
import type { TerrainBorders } from "./terrainTransitions";

const TREE_GLYPHS = 6;
const JUNGLE_START = 9;
const MARSH_START = 14;
const TAINTED_START = 18;
const AUTUMN_START = 21;
const GLYPHS = 24;

function treeAtlas() {
  const tile = 64;
  const canvas = document.createElement("canvas");
  canvas.width = tile * GLYPHS;
  canvas.height = tile;
  const ink = canvas.getContext("2d")!;
  for (let i = 0; i < TREE_GLYPHS; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.fillStyle = "rgba(36,32,19,0.27)";
    ink.beginPath();
    ink.ellipse(32, 54, 18, 5, -0.15, 0, Math.PI * 2);
    ink.fill();
    ink.fillStyle = "#554732";
    ink.fillRect(30, 34, 4, 20);
    const pine = i >= 3;
    for (let layer = 0; layer < 3; layer++) {
      const y = 44 - layer * 10;
      const radius = 19 - layer * 4 + i % 3;
      const color = (pine ? ["#343f32", "#4c5844", "#67745b"] : ["#4c502d", "#656738", "#838050"])[layer];
      ink.fillStyle = color;
      ink.strokeStyle = "#343423";
      ink.lineWidth = 1.4;
      ink.beginPath();
      if (pine) {
        ink.moveTo(32, y - 22);
        ink.quadraticCurveTo(32 + radius * 0.6, y - 5, 32 + radius, y);
        ink.quadraticCurveTo(32, y + 5, 32 - radius, y);
        ink.quadraticCurveTo(32 - radius * 0.45, y - 6, 32, y - 22);
      } else {
        for (let k = 0; k < 15; k++) {
          const a = k / 15 * Math.PI * 2;
          const irregular = 0.86 + Math.sin(k * 4.1 + i * 7 + layer) * 0.17 + Math.cos(k * 1.7 + layer * 3) * 0.14;
          const x = 32 + Math.cos(a) * radius * irregular + (i - 1) * (layer - 1) * 2;
          const z = y - 5 + Math.sin(a) * (10 + layer) * irregular;
          if (k === 0) ink.moveTo(x, z);
          else ink.lineTo(x, z);
        }
        ink.closePath();
      }
      ink.fill();
      ink.stroke();
    }
    ink.restore();
  }
  for (let i = TREE_GLYPHS; i < JUNGLE_START; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.strokeStyle = i % 2 ? "#7f7845" : "#a48d4c";
    ink.lineWidth = 2.1;
    ink.lineCap = "round";
    for (let j = 0; j < 5; j++) {
      const x = 11 + j * 9 + Math.sin(i + j * 9) * 5;
      const y = 44 + Math.cos(j * 3 + i) * 7;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.quadraticCurveTo(x + 2, y - 9, x + Math.sin(i * 3 + j) * 9, y - 11 - (j % 3) * 4);
      ink.stroke();
    }
    ink.restore();
  }
  for (let i = JUNGLE_START; i < MARSH_START; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.fillStyle = "rgba(25,41,24,0.31)";
    ink.beginPath();
    ink.ellipse(33, 54, 22, 6, -0.22, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = "#676040";
    ink.lineWidth = i < 12 ? 4 : 3;
    ink.lineCap = "round";
    ink.beginPath();
    ink.moveTo(32, 54);
    ink.quadraticCurveTo(36, 36, 30, 22);
    ink.stroke();
    if (i < 12) {
      const crown = i % 2 === 0 ? [[21, 33, 16], [44, 34, 15], [20, 23, 12], [39, 20, 19], [27, 16, 13]]
        : [[16, 31, 12], [33, 34, 20], [48, 25, 12], [30, 21, 18], [24, 14, 11]];
      for (const [j, [x, y, radius]] of crown.entries()) {
        ink.beginPath();
        for (let k = 0; k < 18; k++) {
          const angle = k * Math.PI / 9;
          const rough = 0.86 + 0.12 * Math.cos(k * 3.9 + j) + 0.12 * Math.sin(k * 2.8 + i);
          const px = x + Math.cos(angle) * radius * rough, py = y + Math.sin(angle) * radius * rough * 0.7;
          if (k) ink.lineTo(px, py);
          else ink.moveTo(px, py);
        }
        ink.closePath();
        ink.fillStyle = ["#29492d", "#345633", "#3f6235", "#52723c", "#688345"][j];
        ink.fill();
        ink.strokeStyle = "rgba(29,48,25,0.62)";
        ink.lineWidth = 1.15;
        ink.stroke();
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const side = j < 4 ? -1 : 1;
        const fan = j % 4;
        const endX = 29 + side * (11 + fan * 5), endY = 13 + fan * 7;
        const crestX = 29 + side * (5 + fan * 3), crestY = 6 + fan * 4 + (i % 2) * 2;
        ink.beginPath();
        ink.moveTo(29, 22);
        ink.quadraticCurveTo(crestX, crestY, endX, endY);
        ink.quadraticCurveTo(crestX, crestY + 9, 29, 24);
        ink.fillStyle = ["#446332", "#57743c", "#6a853f", "#3c592d"][fan];
        ink.fill();
        ink.strokeStyle = "#344d2b";
        ink.lineWidth = 1.05;
        ink.stroke();
      }
    }
    ink.restore();
  }
  for (let i = MARSH_START; i < TAINTED_START; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.lineCap = "round";
    if (i < MARSH_START + 2) {
      ink.fillStyle = "rgba(42,56,37,0.27)";
      ink.beginPath();
      ink.ellipse(32, 54, 18, 5, -0.12, 0, Math.PI * 2);
      ink.fill();
      ink.fillStyle = "#615846";
      ink.beginPath();
      ink.moveTo(20, 54);
      ink.quadraticCurveTo(32, 48, 28, 29);
      ink.quadraticCurveTo(31, 31, 34, 20);
      ink.quadraticCurveTo(33, 42, 44, 54);
      ink.lineTo(34, 51);
      ink.lineTo(30, 55);
      ink.fill();
      for (let j = 0; j < 5; j++) {
        const x = 14 + j * 8 + Math.sin(j * 7 + i) * 5;
        const y = 16 + Math.cos(j * 4 + i) * 5 + Math.abs(j - 2) * 4;
        ink.beginPath();
        ink.moveTo(x - 9, y + 6);
        ink.quadraticCurveTo(x - 11, y - 5, x + 1, y - 5);
        ink.quadraticCurveTo(x + 11, y - 4, x + 11, y + 5);
        ink.lineTo(x + 6, y + 9);
        ink.lineTo(x - 4, y + 11);
        ink.closePath();
        ink.fillStyle = j % 2 ? "#52674b" : "#6b7851";
        ink.fill();
        ink.strokeStyle = "#414c39";
        ink.lineWidth = 0.9;
        ink.stroke();
        ink.beginPath();
        ink.moveTo(x + 3, y + 8);
        ink.quadraticCurveTo(x + 4, y + 14, x + 1, y + 21);
        ink.stroke();
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const x = 16 + j * 4 + Math.sin(j * 7 + i) * 4, y = 51 + Math.cos(j * 5) * 4;
        const top = y - 13 - (j * 11 % 19), cap = x + Math.sin(j * 4 + i) * 7;
        ink.beginPath();
        ink.moveTo(x, y);
        ink.quadraticCurveTo(x - 2, top + 8, cap, top);
        ink.strokeStyle = j % 3 ? "#69744a" : "#858458";
        ink.lineWidth = 1.7;
        ink.stroke();
        if (j % 2 === 0) {
          ink.strokeStyle = "#65583e";
          ink.lineWidth = 2.8;
          ink.beginPath();
          ink.moveTo(cap, top + 2);
          ink.lineTo(cap + 0.3, top - 4);
          ink.stroke();
        }
      }
    }
    ink.restore();
  }
  for (let i = TAINTED_START; i < AUTUMN_START; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.lineJoin = "round";
    ink.lineCap = "round";
    const lean = (i - TAINTED_START - 1) * 7;
    ink.fillStyle = "rgba(54,48,42,0.28)";
    ink.beginPath();
    ink.ellipse(32, 54, 18, 5, -0.15, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = "#4a423b";
    ink.lineWidth = 5;
    ink.beginPath();
    ink.moveTo(32, 52);
    ink.lineTo(30 + lean * 0.3, 37);
    ink.lineTo(35 + lean, 23);
    ink.lineTo(31 + lean, 9);
    ink.stroke();
    ink.lineWidth = 2.8;
    for (const [x, y, tip, fork] of [[31, 35, 18, 12], [35, 23, 52, 16], [32, 43, 46, 31], [34, 20, 42, 7]]) {
      ink.beginPath();
      ink.moveTo(x + lean * 0.55, y);
      ink.lineTo(tip + lean * 0.55, (y + fork) / 2);
      ink.lineTo(tip + lean * 0.75 + (tip < x ? -3 : 3), fork);
      ink.stroke();
    }
    ink.strokeStyle = "rgba(161,143,118,0.75)";
    ink.lineWidth = 1.1;
    ink.beginPath();
    ink.moveTo(31, 52);
    ink.lineTo(29 + lean * 0.3, 37);
    ink.lineTo(34 + lean, 23);
    ink.stroke();
    ink.restore();
  }
  for (let i = AUTUMN_START; i < GLYPHS; i++) {
    ink.save();
    ink.translate(i * tile, 0);
    ink.lineJoin = "round";
    ink.fillStyle = "rgba(57,48,31,0.25)";
    ink.beginPath();
    ink.ellipse(31, 55, 17, 4, -0.13, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = "#66503d";
    ink.lineWidth = 3.8;
    ink.beginPath();
    ink.moveTo(31, 55);
    ink.lineTo(32, 24);
    ink.stroke();
    const color = [
      ["#6e5639", "#8d693b", "#aa8044"],
      ["#505537", "#67653c", "#7d7746"],
      ["#74533b", "#90603e", "#ae7847"],
    ][i - AUTUMN_START];
    for (let j = 0; j < 3; j++) {
      const base = 46 - j * 8, tip = 19 - j * 7, radius = 15 - j * 3;
      ink.beginPath();
      ink.moveTo(32 + j, tip);
      ink.quadraticCurveTo(32 + radius * 0.63, base - 11, 33 + radius, base);
      ink.lineTo(32 + radius / 2, base - 1);
      ink.lineTo(33 + radius / 2, base + 3);
      ink.quadraticCurveTo(31, base + 3, 32 - radius, base);
      ink.quadraticCurveTo(32 - radius * 0.63, base - 9, 32 + j, tip);
      ink.closePath();
      ink.fillStyle = color[j];
      ink.fill();
      ink.strokeStyle = "#554a34";
      ink.lineWidth = 1.15;
      ink.stroke();
    }
    ink.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function vegetation(region: RegionDef) {
  if (region.area === "a_region_22") return "dark";
  if (region.area === "a_region_27") return "meadow";
  if ((region.parent ?? region.id) === "r_stone_cairn_lake" || (region.parent ?? region.id) === "r_westbrook") return "forest";
  return region.terrain;
}

function woodlandGeometry(world: WorldDef, height: number, landBorders: TerrainBorders) {
  const places = world.settlements.filter((s) => !s.id.startsWith("s_auto_"));
  const barren = world.regions.filter((r) => r.terrain === "barren" || r.terrain === "volcanic")
    .flatMap((r) => regionRings(world, r).map((ring) => ({ ring, box: bbox(ring) })));
  const obstacles = [
    ...world.roads.filter((r) => r.kind !== "wild").map((r) => ({ points: r.points, margin: 8, closed: false, holes: [], water: false })),
    ...(world.features ?? []).filter((f) => f.kind !== "ridge").map((f) => ({
      points: f.points, margin: (f.width ?? 0) / 2 + 5, closed: !f.width, holes: f.holes ?? [], water: f.kind !== "mountains",
    })),
  ].map((item) => ({ ...item, box: bbox(item.points) }));
  const trees: { x: number; z: number; size: number; glyph: number }[] = [];
  let seed = 391;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const biomes = new Map(world.regions.map((region) => [region.id, vegetation(region)]));
  for (const region of world.regions) {
    const biome = biomes.get(region.id);
    const dark = biome === "dark", forest = biome === "forest", westfall = biome === "meadow";
    const jungle = biome === "jungle", marsh = biome === "marsh", tainted = biome === "tainted", autumn = biome === "redridge";
    if (!forest && !dark && !westfall && !jungle && !marsh && !tainted && !autumn) continue;
    const transition = [...(landBorders.get(region.id) ?? [])].flatMap(([other, edges]) => biomes.get(other) === biome ? [] : edges);
    for (const ring of regionRings(world, region)) {
      const [x0, z0, x1, z1] = bbox(ring);
      const nearby = obstacles.filter(({ box: [a, b, c, d], margin }) => x0 < c + margin && x1 > a - margin && z0 < d + margin && z1 > b - margin);
      const settlements = places.filter(({ region: id }) => id === region.id);
      const sketches = (world.sketches ?? []).filter(({ pos: [x, z] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
      const spacing = jungle ? 10 : dark ? 11 : forest ? 12 : marsh ? 13 : tainted ? 15 : autumn ? 25 : 20;
      for (let row = z0 + spacing / 2; row < z1; row += spacing) {
        for (let col = x0 + spacing / 2; col < x1; col += spacing) {
          const x = col + (rand() - 0.5) * spacing;
          const z = row + (rand() - 0.5) * spacing;
          const p: [number, number] = [x, z];
          const patch = Math.sin(x / 54 + Math.sin(z / 47)) * Math.cos(z / 61) + Math.cos((x + z) / 37) * 0.37;
          const density = autumn ? 0.41 + patch * 0.29 : jungle ? 0.86 + patch * 0.33 : (forest || dark ? 0.77 : 0.58) + patch * 0.52;
          const roll = rand();
          if (roll > density || !pointInRing(p, ring)) continue;
          const distance = transition.reduce((best, [a, b]) => Math.min(best, distToSegment(p, a, b)), 45);
          if (roll > density * (0.50 + 0.50 * distance / 45)) continue;
          if (barren.some(({ ring, box: [a, b, c, d] }) =>
            x >= a - 22 && x <= c + 22 && z >= b - 22 && z <= d + 22 && distToRingEdge(p, ring) < 22)) continue;
          if (settlements.some((s) => Math.hypot(x - s.pos[0], z - s.pos[1]) < 22) ||
              sketches.some((s) => Math.hypot(x - s.pos[0], z - s.pos[1]) < (s.size ?? 24) * 0.53)) continue;
          const blocked = nearby.some(({ points, margin, closed, holes, box: [a, b, c, d] }) => {
            if (x < a - margin || x > c + margin || z < b - margin || z > d + margin) return false;
            if (closed) return pointInRing(p, points) && !holes.some((hole) => pointInRing(p, hole));
            return points.some((b, i) => i > 0 && distToSegment(p, points[i - 1], b) < margin);
          });
          if (blocked) continue;
          if (autumn) {
            const grass = rand() < 0.18;
            trees.push({ x, z, size: grass ? 9 + rand() * 9 : 15 + rand() * 13, glyph: (grass ? 6 : AUTUMN_START) + Math.floor(rand() * 3) });
            continue;
          }
          if (tainted) {
            trees.push({ x, z, size: 15 + rand() * 14, glyph: TAINTED_START + Math.floor(rand() * 3) });
            continue;
          }
          if (marsh) {
            const reeds = nearby.some(({ points, margin, closed, holes, water, box: [a, b, c, d] }) => {
              const radius = margin + 13;
              if (!water || x < a - radius || x > c + radius || z < b - radius || z > d + radius) return false;
              if (closed) return [points, ...holes].some((shore) => distToRingEdge(p, shore) < radius);
              return points.some((b, i) => i > 0 && distToSegment(p, points[i - 1], b) < radius);
            });
            const glyph = MARSH_START + (reeds || rand() < 0.48 ? 2 : 0) + Math.floor(rand() * 2);
            trees.push({ x, z, size: reeds ? 12 + rand() * 11 : 15 + rand() * 13, glyph });
            continue;
          }
          if (jungle) {
            const glyph = rand() < 0.27 ? 12 + Math.floor(rand() * 2) : JUNGLE_START + Math.floor(rand() * 3);
            trees.push({ x, z, size: 12 + rand() * 15, glyph });
            continue;
          }
          const grass = westfall && (patch < 0.87 || rand() < 0.90);
          const type = grass ? 6 : dark || ((region.parent ?? region.id) === "r_stone_cairn_lake" && rand() < 0.55) ? 3 : 0;
          trees.push({ x, z, size: grass ? 9 + rand() * 10 : 10 + rand() * 12, glyph: type + Math.floor(rand() * 3) });
        }
      }
    }
  }
  const vertices: number[] = [], uv: number[] = [];
  for (const { x, z, size, glyph } of trees.sort((a, b) => a.z - b.z)) {
    const tall = glyph >= AUTUMN_START ? size * 1.55 : size;
    const [left, right, bottom, top] = [x - size / 2, x + size / 2, z + tall * 0.15, z - tall * 0.85];
    vertices.push(left, height, bottom, right, height, bottom, right, height, top, left, height, bottom, right, height, top, left, height, top);
    const u0 = (glyph + 0.004) / GLYPHS, u1 = (glyph + 0.996) / GLYPHS;
    uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
  }
  const geometry = geometryFrom(vertices);
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

// Scattering the trees takes seconds on the big map, and the woods are taken down and put back with the map mode.
const scattered = new WeakMap<WorldDef, THREE.BufferGeometry>();

export function Woodlands({ world, height, subdued, landBorders }: { world: WorldDef; height: number; subdued: boolean; landBorders: TerrainBorders }) {
  const geometry = useMemo(() => {
    const known = scattered.get(world) ?? woodlandGeometry(world, height, landBorders);
    scattered.set(world, known);
    return known;
  }, [world, height, landBorders]);
  const map = useMemo(treeAtlas, []);
  return (
    <mesh geometry={geometry} renderOrder={1}>
      <meshBasicMaterial map={map} opacity={subdued ? 0.35 : 0.93} transparent alphaTest={0.05} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
