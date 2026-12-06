import * as THREE from "three";
import type { Vec2 } from "../../core/data/types";

// Each silhouette has its own shoulders, summit and scree.
const summits: Vec2[][] = [
  [[5, 107], [21, 86], [36, 76], [48, 47], [55, 39], [66, 12], [74, 30], [86, 47], [101, 80], [121, 105]],
  [[4, 104], [18, 87], [42, 63], [48, 43], [70, 38], [79, 45], [83, 62], [104, 83], [122, 102]],
  [[4, 105], [18, 85], [31, 48], [45, 28], [54, 46], [67, 69], [81, 52], [88, 34], [101, 69], [121, 103]],
  [[5, 105], [22, 94], [35, 71], [44, 60], [50, 26], [57, 14], [67, 47], [92, 72], [99, 86], [122, 102]],
  [[6, 105], [20, 98], [37, 79], [58, 60], [73, 55], [86, 61], [101, 80], [107, 95], [122, 105]],
  [[6, 106], [16, 95], [35, 65], [40, 35], [55, 28], [68, 31], [78, 20], [87, 42], [97, 77], [122, 106]],
  [[6, 107], [24, 93], [36, 72], [49, 80], [62, 57], [69, 33], [82, 47], [94, 70], [102, 94], [122, 105]],
  [[3, 104], [17, 91], [31, 57], [45, 52], [57, 74], [71, 72], [86, 53], [94, 47], [109, 84], [124, 105]],
];
const hills: [number, number, number][] = [[48, 68, 93], [66, 56, 103], [82, 73, 108], [42, 80, 84]];
export const MOUNTAIN_GLYPHS = summits.length;
export const HILL_GLYPHS = hills.length;
export const SCREE_GLYPHS = 3;
export const RELIEF_GLYPHS = MOUNTAIN_GLYPHS + HILL_GLYPHS + SCREE_GLYPHS;

export function reliefTexture() {
  const tile = 128;
  const canvas = document.createElement("canvas");
  canvas.width = tile * RELIEF_GLYPHS;
  canvas.height = tile;
  const ink = canvas.getContext("2d")!;
  ink.lineJoin = "round";
  ink.lineCap = "round";
  let seed = 39;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const path = (points: Vec2[]) => {
    ink.beginPath();
    ink.moveTo(...points[0]);
    for (const point of points.slice(1)) ink.lineTo(...point);
  };
  for (const [i, outline] of summits.entries()) {
    ink.save();
    ink.translate(i * tile, 0);
    const top = outline.reduce((best, point, j) => point[1] < outline[best][1] ? j : best, 0);
    const [x, y] = outline[top];
    const fold: Vec2[] = [[x + 4, y + 23], [x - 3, 61 + y * 0.3], [x + 17, 96], [x + 23, 111]];
    const [left, right] = [outline[0], outline.at(-1)!];
    const face = (points: Vec2[], upper: string, lower: string) => {
      const gradient = ink.createLinearGradient(0, y, 0, 115);
      gradient.addColorStop(0, upper);
      gradient.addColorStop(0.78, lower);
      gradient.addColorStop(1, lower + "00");
      path(points);
      ink.closePath();
      ink.fillStyle = gradient;
      ink.fill();
    };
    face([...outline.slice(0, top + 1), ...fold, [left[0] + 8, 113]], i % 3 === 0 ? "#dddad0" : "#cabc99", "#69644e");
    face([...outline.slice(top), [right[0] - 8, 114], ...[...fold].reverse()], "#8a867c", "#433f35");
    path(outline);
    ink.strokeStyle = "#4b4438";
    ink.lineWidth = 2.2;
    ink.stroke();
    path([outline[top], ...fold.slice(0, -1)]);
    ink.strokeStyle = "#e3d6b7";
    ink.lineWidth = 1.8;
    ink.stroke();
    for (let j = 1; j < outline.length - 1; j++) {
      const [ax, ay] = outline[j];
      if (ay > 88) continue;
      const dx = ax < x ? -1 : 1;
      const reach = 10 + rand() * 18;
      const end: Vec2 = [Math.min(119, Math.max(9, ax + dx * reach)), Math.min(108, ay + 18 + rand() * 15)];
      const start: Vec2 = [ax - dx * (3 + rand() * 7), ay + 8 + rand() * 6];
      path([start, [(start[0] + end[0]) / 2 - dx * 3, (start[1] + end[1]) / 2], end]);
      ink.lineWidth = 1.1 + rand() * 1.2;
      ink.strokeStyle = j % 3 === 0 ? "rgba(241,222,174,0.64)" : "rgba(48,43,35,0.65)";
      ink.stroke();
    }
    ink.restore();
  }
  for (const [i, [crest, top, far]] of hills.entries()) {
    ink.save();
    ink.translate((MOUNTAIN_GLYPHS + i) * tile, 0);
    const silhouette = () => {
      ink.beginPath();
      ink.moveTo(6, 106);
      ink.bezierCurveTo(23, 103, crest - 17, top - 4, crest, top);
      ink.bezierCurveTo(crest + 13, top + 1, far, 105, 121, 109);
    };
    const wash = ink.createLinearGradient(0, top, 0, 119);
    wash.addColorStop(0, "rgba(186,170,125,0.87)");
    wash.addColorStop(0.68, "rgba(103,98,63,0.49)");
    wash.addColorStop(1, "rgba(103,98,63,0)");
    silhouette();
    ink.lineTo(99, 116);
    ink.lineTo(17, 116);
    ink.fillStyle = wash;
    ink.fill();
    silhouette();
    ink.strokeStyle = "rgba(73,67,42,0.64)";
    ink.lineWidth = 2;
    ink.stroke();
    for (let j = 0; j < 5; j++) {
      const start = crest + 5 + j * 4;
      path([[start, top + 8 + j * 4], [start + 8, top + 19 + j * 4], [start + 10, top + 24 + j * 4]]);
      ink.strokeStyle = "rgba(80,73,48,0.4)";
      ink.lineWidth = 1;
      ink.stroke();
    }
    ink.restore();
  }
  for (let i = 0; i < SCREE_GLYPHS; i++) {
    ink.save();
    ink.translate((MOUNTAIN_GLYPHS + HILL_GLYPHS + i) * tile, 0);
    for (let j = 0; j < 5; j++) {
      const x = 14 + j * 20 + rand() * 9, y = 93 + rand() * 16;
      const size = 5 + rand() * (j === i ? 23 : 12);
      const apex: Vec2 = [x + size * (0.32 + rand() * 0.5), y - size * 0.69];
      path([[x, y], apex, [x + size, y - size * 0.17], [x + size * 0.69, y + 3]]);
      ink.closePath();
      ink.fillStyle = j % 2 ? "#69635f" : "#877b71";
      ink.fill();
      ink.strokeStyle = "#554e48";
      ink.lineWidth = 1.5;
      ink.stroke();
      path([[x + 1, y - 1], apex, [x + size * 0.64, y - 1]]);
      ink.strokeStyle = "#b9a99b";
      ink.lineWidth = 1.2;
      ink.stroke();
    }
    ink.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
