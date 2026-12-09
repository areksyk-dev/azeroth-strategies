import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gear, kitMesh, loadKit, OUTFIT, paintBody, prep, setFrame, type Clip, type Kit, type Variant } from "../src/game/battle/kit";
import { partyFrame, partyRoles, type PartyMotion, type PartyRole } from "../src/game/location/partySpriteFormat";
import { spriteAngles } from "../src/game/location/spriteDirections";
import { encode, lighting } from "./company-sprite-export";

const roles: Record<PartyRole, {
  outfit: Variant;
  colour: string;
  body?: Partial<typeof OUTFIT.footman>;
  equipment?: Parameters<typeof gear>[3];
  motions: readonly [Clip, Clip, Clip];
}> = {
  archer: { outfit: "crossbow", colour: "#686d45", equipment: "longbow", motions: ["walk", "aim", "shoot"] },
  tank: { outfit: "guard", colour: "#415872", motions: ["walk", "guard", "strike"] },
  healer: { outfit: "priest", colour: "#718166", motions: ["walk", "bless", "cast"] },
  warrior: { outfit: "footman", colour: "#84453d", equipment: "swordsman", motions: ["walk", "guard", "strike"] },
  mage: { outfit: "mage", colour: "#50678e", motions: ["walk", "bless", "cast"] },
  builder: { outfit: "crew", colour: "#ad7848", motions: ["walk", "idle", "strike"] },
  carpenter: { outfit: "crew", colour: "#577288", equipment: "worker", motions: ["walk", "idle", "fix"] },
  mason: { outfit: "crew", colour: "#6d6a5a", equipment: "worker", motions: ["walk", "idle", "work"] },
  surveyor: { outfit: "crew", colour: "#67794e", equipment: "worker", body: { sleeves: "#536347" }, motions: ["walk", "idle", "fix"] },
};

function tools(kit: Kit, role: PartyRole, motion: PartyMotion) {
  const right = kit.at("hand.R");
  const left = kit.at("hand.L");
  const parts: THREE.BufferGeometry[] = [];
  function held(geometry: THREE.BufferGeometry, hand: "L" | "R", colour: string) {
    const p = hand === "L" ? left : right;
    geometry.translate(p.x, p.y, p.z + 0.05);
    const bone = kit.joint(`hand.${hand}`);
    parts.push(prep(geometry, colour, () => [[bone, 1]]));
  }
  if (motion === "plan") {
    held(new THREE.BoxGeometry(0.35, 0.015, 0.24).translate(0.07, 0, 0.1), "L", "#baaa86");
    held(new THREE.CylinderGeometry(0.025, 0.025, 0.25, 7).rotateX(Math.PI / 2).translate(0.23, 0.01, 0.1), "L", "#e0d1a3");
  } else if (role === "carpenter") {
    held(new THREE.BoxGeometry(0.09, 0.025, 0.47).translate(0, 0, 0.25), "R", "#97978e");
    held(new THREE.BoxGeometry(0.13, 0.065, 0.13).translate(0, 0, 0.065), "R", "#5a4330");
  } else if (role === "mason") {
    held(new THREE.DodecahedronGeometry(0.19).scale(1, 0.75, 0.96).translate(0.02, 0, 0.12), "R", "#9a9381");
  } else if (role === "surveyor") {
    held(new THREE.BoxGeometry(0.055, 0.96, 0.055).rotateX(0.22).translate(0, 0.32, 0.13), "R", "#99784d");
    held(new THREE.CylinderGeometry(0.043, 0.043, 0.22, 7).rotateX(Math.PI / 2), "L", "#d9c9a5");
  }
  return parts;
}

/** One compact, transparent sheet per role. Columns are poses and rows are compass directions. */
export async function exportPartySprites(write: (path: string, blob: Blob) => Promise<void>) {
  const kit = await loadKit();
  const { size, anchor, frames, worldWidth } = partyFrame;
  const directions = Object.entries(spriteAngles);
  const scene = new THREE.Scene();
  lighting(scene);
  const half = worldWidth / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 40);
  const pitch = THREE.MathUtils.degToRad(57);
  const targetY = (anchor[1] - 0.5) * worldWidth / Math.cos(pitch);
  camera.position.set(0, 8 * Math.sin(pitch) + targetY, 8 * Math.cos(pitch));
  camera.lookAt(0, targetY, 0);
  camera.updateMatrixWorld(true);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  try {
    for (const [kind, ids] of Object.entries(partyRoles)) {
      const motions: readonly PartyMotion[] = kind === "scout" ? ["walk", "observe", "combat"] : ["walk", "plan", "build"];
      for (const id of ids) {
        const rig = roles[id];
        const canvas = document.createElement("canvas");
        canvas.width = size * frames * motions.length;
        canvas.height = size * directions.length;
        const ink = canvas.getContext("2d")!;
        for (const [i, motion] of motions.entries()) {
          const colour = new THREE.Color(rig.colour);
          // A builder holds the plans instead of the hammer while planning.
          const equipment = motion === "plan" ? "worker" : rig.equipment;
          const geometries = [
            paintBody(kit, { ...OUTFIT[rig.outfit], ...rig.body }),
            ...gear(kit, rig.outfit, colour, equipment),
            ...tools(kit, id, motion),
          ];
          const geometry = mergeGeometries(geometries)!;
          for (const part of geometries) part.dispose();
          const model = { geometry, bones: kit.bones, clips: kit.clips };
          const { mesh, anim } = kitMesh(model, 1);
          mesh.material.flatShading = false;
          scene.add(mesh);
          const clipName = rig.motions[i];
          const clip = kit.clips[clipName];
          for (let frame = 0; frame < frames; frame++) {
            const looping = motion === "walk" || motion === "observe" || motion === "plan";
            const time = Math.min(clip.seconds - 0.02, frame * clip.seconds / (looping ? frames : frames - 1));
            setFrame(model, anim, 0, clipName, time, looping);
            anim.needsUpdate = true;
            for (const [j, [, angle]] of directions.entries()) {
              mesh.rotation.y = THREE.MathUtils.degToRad(angle);
              renderer.render(scene, camera);
              ink.drawImage(renderer.domElement, (i * frames + frame) * size, j * size);
            }
          }
          scene.remove(mesh);
          mesh.geometry.dispose(); mesh.material.dispose(); mesh.customDepthMaterial?.dispose(); geometry.dispose();
        }
        await write(`${id}.webp`, await encode(canvas));
      }
    }
    const manifest = { ...partyFrame, directions: Object.keys(spriteAngles), roles: partyRoles,
      motions: { scout: ["walk", "observe", "combat"], builder: ["walk", "plan", "build"] } };
    await write("index.json", new Blob([JSON.stringify(manifest, null, 2) + "\n"], { type: "application/json" }));
  } finally {
    renderer.dispose();
  }
}
