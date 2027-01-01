import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Id, Vec2 } from "../../core/data/types";

/** How far past the map the fog's picture reaches, and how soft its edge is, in map units. */
const MARGIN = 400;
const FADE = 55;
/** Clear ground around a fleet of one's own, out on the open sea. */
const SHIP_SIGHT = 170;
/** The longer side of the fog's picture; it is all soft edges, so it needs no more. */
const PIXELS = 1536;
const DARK = "#020306";

/**
 * Darkness over everything out of sight, as on a Stellaris galaxy map: black, with a soft edge where
 * sight ends. Sight is the ground of the places in `visible` and a circle around each of `ships`.
 * One picture of the whole map is painted again only when sight changes.
 */
export function FogOfWar({ cells, visible, ships, origin, size, height }: { cells: Map<Id, Vec2[][]>; visible: ReadonlySet<Id>; ships: Vec2[]; origin: Vec2; size: Vec2; height: number }) {
  const [x0, z0] = [origin[0] - MARGIN, origin[1] - MARGIN];
  const [w, h] = [size[0] + 2 * MARGIN, size[1] + 2 * MARGIN];
  const seen = [...cells.keys()].filter((c) => visible.has(c));
  const key = `${seen.join(",")}|${ships.map((p) => p.join(",")).join(";")}`;

  const texture = useMemo(() => {
    const scale = PIXELS / Math.max(w, h);
    const picture = () => {
      const c = document.createElement("canvas");
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      return c;
    };
    // First the sight, white and hard-edged, a little wider than the ground itself.
    const sight = picture(), s = sight.getContext("2d")!;
    s.setTransform(scale, 0, 0, scale, -x0 * scale, -z0 * scale);
    s.fillStyle = s.strokeStyle = "#fff";
    s.lineJoin = "round";
    s.lineWidth = FADE;
    for (const city of seen) for (const ring of cells.get(city) ?? []) {
      s.beginPath();
      ring.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
      s.closePath();
      s.fill();
      s.stroke();
    }
    for (const [x, z] of ships) {
      s.beginPath();
      s.arc(x, z, SHIP_SIGHT, 0, Math.PI * 2);
      s.fill();
    }
    // Then the dark, with the blurred sight cut out of it.
    const fog = picture(), f = fog.getContext("2d")!;
    f.fillStyle = DARK;
    f.fillRect(0, 0, fog.width, fog.height);
    f.globalCompositeOperation = "destination-out";
    f.filter = `blur(${Math.max(2, FADE * scale * 0.6)}px)`;
    f.drawImage(sight, 0, 0);
    const t = new THREE.CanvasTexture(fog);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [cells, key, x0, z0, w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);

  // The sheet goes on far past the picture, whose dark border pixels repeat to the horizon.
  const geo = useMemo(() => {
    const far = 4 * Math.max(w, h);
    const xs = [x0 - far, x0 + w + far], zs = [z0 - far, z0 + h + far];
    const pos: number[] = [], uv: number[] = [];
    for (const [i, j] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      pos.push(xs[i], height, zs[j]);
      uv.push((xs[i] - x0) / w, 1 - (zs[j] - z0) / h);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }, [x0, z0, w, h, height]);
  useEffect(() => () => geo.dispose(), [geo]);

  return (
    // Over everything painted on the map, under the parties and the badges.
    <mesh name="fog-of-war" geometry={geo} renderOrder={15} frustumCulled={false}>
      <meshBasicMaterial map={texture} transparent depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
