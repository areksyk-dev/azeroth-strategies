import * as THREE from "three";
import type { Vec2 } from "../../core/data/types";

export const CITADEL_ASPECT = 1.25;
let texture: THREE.CanvasTexture | undefined;

export function citadelTexture() {
  if (texture) return texture;
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 640;
  const ctx = canvas.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  let seed = 59;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const ink = "#453119", highlight = "#d4b578", sandstone = "#a58149", shade = "#75542d", slate = "#625b42";
  const shape = (points: Vec2[], fill: string, width = 2.8) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const stroke = (points: Vec2[], color: string, width: number) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const wall = (a: Vec2, b: Vec2, height: number) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const at = (t: number, y: number): Vec2 => [a[0] + dx * t, a[1] + dy * t - y];
    shape([a, b, at(1, height), at(0, height)], dx >= 0 ? sandstone : shade);
    for (let row = 10; row < height; row += 11) {
      stroke([at(0.01, row), at(0.52, row + rand() * 2), at(0.99, row)], "rgba(70,49,26,0.65)", 1.4);
      const step = 18 / Math.hypot(dx, dy);
      for (let t = step * (row % 2 ? 0.6 : 1); t < 0.96; t += step) {
        stroke([at(t, row), at(t + 0.003, Math.min(height - 2, row + 9))], "rgba(70,49,26,0.65)", 1.1);
      }
    }
    const steps = Math.max(2, Math.round(Math.hypot(dx, dy) / 24));
    for (let i = 0; i < steps; i++) {
      const p = i / steps, q = (i + 0.58) / steps;
      shape([at(p, height - 2), at(q, height - 2), at(q, height + 8), at(p, height + 8)], highlight, 1.8);
    }
    stroke([at(0, height - 2), at(0.53, height - 1), at(1, height - 2)], "#debd80", 2);
  };
  const tower = ([x, y]: Vec2, r: number, h: number, spire = false) => {
    const top = y - h;
    const face = ctx.createLinearGradient(x - r, 0, x + r, 0);
    face.addColorStop(0, "#92703e");
    face.addColorStop(0.33, "#d2ae6c");
    face.addColorStop(1, "#75542d");
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x - r, top);
    ctx.ellipse(x, top, r, r * 0.30, 0, Math.PI, 0);
    ctx.lineTo(x + r, y);
    ctx.ellipse(x, y, r, r * 0.30, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = face;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.9;
    ctx.stroke();
    for (let row = 10; row < h - 4; row += 10) {
      ctx.beginPath();
      ctx.ellipse(x, y - row, r - 1, r * 0.28, 0, 0, Math.PI);
      ctx.strokeStyle = "rgba(69,49,25,0.62)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      for (const dx of [-0.62, 0.04, 0.62]) {
        const px = x + (dx + (row % 20 ? 0.1 : -0.1)) * r;
        const py = y - row + Math.sqrt(1 - ((px - x) / r) ** 2) * r * 0.28;
        stroke([[px, py], [px - 0.7, py + 8]], "rgba(69,49,25,0.58)", 1.2);
      }
    }
    shape([[x - 3, top + h * 0.26], [x, top + h * 0.20], [x + 3, top + h * 0.26], [x + 3, top + h * 0.38], [x - 3, top + h * 0.38]], ink, 0.8);
    if (spire) {
      shape([[x - r - 3, top], [x - 5, top - r * 2.9], [x + 5, top - r * 2.2], [x + r + 4, top]], slate);
      stroke([[x - 5, top - r * 2.9], [x + r * 0.23, top - r * 1.2], [x + r * 0.36, top]], highlight, 1.6);
      return;
    }
    ctx.beginPath();
    ctx.ellipse(x, top - 1, r + 4, r * 0.37, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (const dx of [-0.84, -0.38, 0.12, 0.63]) {
      const px = x + dx * r, py = top + Math.sqrt(1 - dx ** 2) * r * 0.32;
      shape([[px - 3, py], [px - 3, py - 9], [px + 5, py - 10], [px + 5, py - 1]], highlight, 1.5);
    }
  };
  const house = (x: number, y: number, size: number, roof: string) => {
    const w = size * 0.62, h = size * 0.5;
    shape([[x - w, y], [x - w, y - h], [x + w, y - h + 4], [x + w, y + 3]], highlight, 1.7);
    shape([[x + w, y + 3], [x + w, y - h + 4], [x + w + h, y - h - 5], [x + w + h, y - 6]], shade, 1.5);
    shape([[x - w - 3, y - h], [x - w + h * 0.8, y - h * 2], [x + w + h, y - h * 2 + 4], [x + w + 3, y - h + 5]], roof, 2);
    stroke([[x - w + h * 0.9, y - h * 1.7], [x + w + h * 0.37, y - h * 1.54]], "rgba(229,200,140,0.6)", 1.4);
    stroke([[x - 2, y - h * 0.48], [x - 2, y - 1]], ink, 3.2);
  };

  const outline: Vec2[] = [[56, 384], [81, 270], [132, 212], [215, 187], [246, 139], [409, 126], [467, 97], [610, 115], [702, 164],
    [747, 258], [717, 337], [655, 369], [663, 433], [730, 480], [706, 526], [631, 534], [599, 488], [539, 462], [448, 502], [321, 488], [233, 511], [133, 466]];
  shape(outline.map(([x, y]): Vec2 => [x + 7, y + 14]), "rgba(78,57,29,0.25)", 0.8);
  shape(outline, "#ac8e55");
  const back = outline.slice(0, 11);
  for (let i = 1; i < back.length; i++) wall(back[i - 1], back[i], 32);
  for (const i of [1, 3, 5, 7, 9]) tower(outline[i], 17 + rand() * 7, 55 + rand() * 14);
  // The keep and chapel occupy separate courtyards, joined by a street down to the gate.
  shape([[310, 306], [426, 225], [514, 249], [646, 386], [671, 514], [649, 526], [617, 401], [495, 277], [446, 270], [335, 330]], "#c7a670", 1.6);
  shape([[499, 361], [540, 323], [607, 332], [633, 365], [614, 403], [585, 422], [525, 411]], "#779693", 2.5);
  const keeps: Vec2[] = [[362, 260], [355, 168], [529, 140], [592, 195], [560, 273], [461, 295]];
  shape(keeps, "#c2a16b", 2.5);
  for (let i = 1; i < keeps.length; i++) wall(keeps[i - 1], keeps[i], 45);
  tower(keeps[2], 22, 68);
  tower(keeps[3], 24, 57);
  for (const [x, y, r, h] of [[420, 239, 29, 96], [481, 222, 31, 119], [510, 248, 22, 83], [457, 274, 24, 58]]) tower([x, y], r, h);
  tower([153, 324], 25, 115, true);
  tower([196, 343], 22, 139, true);
  tower([241, 349], 20, 91, true);
  const cloister: Vec2[] = [[124, 362], [180, 388], [250, 379], [293, 338]];
  for (let i = 1; i < cloister.length; i++) wall(cloister[i - 1], cloister[i], 20);
  tower(cloister[1], 13, 37);
  tower(cloister[3], 12, 42, true);
  const homes: [number, number, number, string][] = [];
  const quarters = [[266, 228, 4, 4], [574, 178, 5, 5], [114, 391, 5, 3], [305, 356, 6, 5]];
  for (const [left, top, cols, rows] of quarters) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = left + col * 27 + row * 9 + rand() * 8;
        const y = top + row * 21 - col * 3 + rand() * 7;
        if (rand() > 0.87 || x > 708) continue;
        homes.push([x, y, 10 + rand() * 13, [slate, "#907042", "#785637"][(row + col) % 3]]);
      }
    }
  }
  homes.sort((a, b) => a[1] - b[1]).forEach((home) => house(...home));
  const front = [...outline.slice(10), outline[0]];
  for (let i = 1; i < front.length; i++) wall(front[i - 1], front[i], 35 + (i % 3) * 4);
  for (const i of [0, 10, 12, 14, 15, 17, 18, 19, 20]) tower(outline[i], 20 + rand() * 10, 53 + rand() * 20);
  shape([[648, 528], [647, 508], [654, 495], [665, 491], [676, 501], [679, 526]], "#382918", 2.5);
  stroke([[643, 529], [641, 509], [648, 494], [664, 487], [677, 498], [684, 524]], highlight, 3.5);
  stroke([[657, 529], [669, 548], [697, 561], [716, 582]], shade, 8);

  const paint = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < paint.data.length; i += 4) {
    if (paint.data[i + 3] < 16) continue;
    const grain = (rand() - 0.5) * 25;
    for (let channel = 0; channel < 3; channel++) paint.data[i + channel] += grain;
  }
  ctx.putImageData(paint, 0, 0);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
