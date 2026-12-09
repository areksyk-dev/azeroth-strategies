import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CompanyDef } from "../src/core/data/types";
import { companyLevels, companyName } from "../src/core/sim/companies";
import { cavModel, loadCav } from "../src/game/battle/cavalry";
import { engineKind, engineModel, engineMotion } from "../src/game/battle/engines";
import { lookOf } from "../src/game/battle/figures";
import { gear, kitMesh, kitModel, loadKit, OUTFIT, paintBody, prep, setFrame, variantOf, type Kit } from "../src/game/battle/kit";

export const spriteAngles = {
  south: 0, southeast: 45, east: 90, northeast: 135,
  north: 180, northwest: 225, west: 270, southwest: 315,
} as const;
export type SpriteDirection = keyof typeof spriteAngles;

const cell = 192;
const worldUnitsPerFrame = 5.3;
const pitch = 57;
const clips = {
  idle: { firstColumn: 0, frames: 2, frameMs: 480, loop: true },
  walk: { firstColumn: 2, frames: 4, frameMs: 170, loop: true },
  action: { firstColumn: 6, frames: 4, frameMs: 170, loop: false },
};
type Action = keyof typeof clips;
const columns = 10;
const elevation = THREE.MathUtils.degToRad(pitch);
const palette: Record<string, string> = {
  footmen: "#355887", militia: "#8e7950", royal_guard: "#273f77",
  ash_pikemen: "#678258", velvet_duelists: "#953e32", sunward_oathkeepers: "#c5a557",
  longbow_company: "#777747", oak_crossbowmen: "#4c6779", field_mages: "#506caa", cinder_hexers: "#663d6d",
  mounted_patrol: "#527690", iron_lancers: "#294d7f", heath_bowriders: "#86694c",
  grove_wardens: "#52754c", amber_physicians: "#ac8154", field_priests: "#d0b680",
  bolt_thrower_crew: "#617075", trebuchet_company: "#784d41",
  bronze_fieldguns: "#596174", ember_mortars: "#8a4734",
};
const propsByCompany = {
  ash_pikemen: "pike", longbow_company: "longbow", cinder_hexers: "warlock",
  grove_wardens: "druid", amber_physicians: "medic",
} as const;

function rankGear(kit: Kit, level: number, colour: THREE.Color, light: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  if (level === 1) return parts;
  const trim = new THREE.Color(level === 5 ? "#aa884c" : level === 4 ? "#819099" : "#776b58");
  function piece(geometry: THREE.BufferGeometry, bone: string, tint: THREE.Color, offset: [number, number, number]) {
    const pos = kit.at(bone).add(new THREE.Vector3(...offset));
    geometry.translate(pos.x, pos.y, pos.z);
    parts.push(prep(geometry, tint, () => [[kit.joint(bone), 1]]));
  }
  for (const side of level >= 3 ? (["L", "R"] as const) : (["L"] as const)) {
    const sign = side === "L" ? 1 : -1;
    const size = light ? 0.102 : 0.129;
    const shoulder = new THREE.SphereGeometry(size, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
    shoulder.scale(level >= 4 ? 1.28 : 1, 0.76, 1);
    piece(shoulder, `upper_arm.${side}`, trim, [sign * 0.045, 0.034, 0]);
  }
  if (level >= 3) {
    piece(new THREE.BoxGeometry(0.13, 0.27, 0.025), "spine.003", colour, [0, -0.07, -0.205]);
  }
  if (level >= 4) {
    piece(new THREE.BoxGeometry(0.32, 0.29, 0.04, 1, 3, 1).rotateX(-0.15), "spine.002", colour, [0, -0.11, -0.202]);
    piece(new THREE.BoxGeometry(0.327, 0.035, 0.05), "spine.002", trim, [0, -0.245, -0.18]);
  }
  if (level === 5) {
    piece(new THREE.SphereGeometry(0.1, 9, 6).scale(0.55, 1.15, 1.64), "head", colour, [0, 0.25, -0.028]);
    piece(new THREE.OctahedronGeometry(0.048), "spine.003", trim, [0, 0.005, -0.238]);
  }
  return parts;
}

function activity(company: CompanyDef) {
  if (company.role === "siege") return { id: "fire", clip: "work" };
  if (company.id === "amber_physicians") return { id: "treat", clip: "fix" };
  if (company.role === "support") return { id: "heal", clip: "cast" };
  if (company.combat?.magic) return { id: "cast", clip: "cast" };
  if (company.combat?.ranged) return { id: "shoot", clip: "shoot" };
  return { id: "strike", clip: "strike" };
}

function artillery(company: CompanyDef) {
  const kind = engineKind(company);
  const design = engineModel(kind);
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  group.add(new THREE.Mesh(design.base, material));
  const arm = design.arm && new THREE.Mesh(design.arm.geo, material);
  if (arm && design.arm) {
    arm.position.set(...design.arm.pivot);
    group.add(arm);
  }
  group.scale.setScalar(kind === "trebuchet" ? 0.52 : 0.7);
  group.position.set(-0.64, 0, 0.18);
  return {
    group,
    pose(progress: number) {
      const pose = engineMotion(kind, progress, design);
      if (arm) arm.rotation.x = pose.arm;
      group.position.z = 0.18 - pose.recoil;
    },
    dispose() {
      design.base.dispose(); design.arm?.geo.dispose(); material.dispose();
    },
  };
}

function lighting(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight("#e3e5e9", "#695345", 1.45));
  const sun = new THREE.DirectionalLight("#ffe1b3", 2.2);
  sun.position.set(-3.3, 6, 2.5);
  scene.add(sun);
  const fill = new THREE.DirectionalLight("#d0ddee", 0.7);
  fill.position.set(1, 3, -4);
  scene.add(fill);
}

const encode = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => {
  canvas.toBlob((blob) => blob?.type === "image/webp" ? resolve(blob) : reject(new Error("Cannot encode a transparent WebP atlas")), "image/webp", 0.93);
});

/** Export one sheet per company and direction. Rows I–V and time samples are identical at every angle. */
export async function exportCompanySprites(
  directions: readonly SpriteDirection[],
  write: (path: string, content: Blob) => Promise<void>,
  selected?: readonly string[],
) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/content/base.json`);
  if (!response.ok) throw new Error(`Cannot read companies (${response.status})`);
  const data = await response.json() as { companies: CompanyDef[] };
  const companies = data.companies.filter((company) => !selected || selected.includes(company.id));
  const kit = await loadKit();
  const cav = companies.some((company) => company.role === "cavalry") ? await loadCav(kit) : undefined;

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell, cell);
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene();
  lighting(scene);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  function frameCamera(frameWidth: number) {
    const edge = frameWidth / 2;
    camera.left = camera.bottom = -edge;
    camera.right = camera.top = edge;
    // Keep the pivot identical in larger frames reserved for long weapons and machines.
    const targetY = 0.85 * frameWidth / worldUnitsPerFrame;
    camera.position.set(0, 8 * Math.sin(elevation) + targetY, 8 * Math.cos(elevation));
    camera.lookAt(0, targetY, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  frameCamera(worldUnitsPerFrame);
  const origin = new THREE.Vector3().project(camera);
  const pivot = [(origin.x + 1) / 2, (1 - origin.y) / 2];
  const manifest = {
    version: 1, frameSize: [cell, cell], columns, rows: companyLevels.length, pitch, pivot,
    worldUnitsPerFrame, directions: directions.map((name) => ({ name, angle: spriteAngles[name] })),
    clips, companies: [] as { id: string; names: string[]; recruitable: boolean; action: string; worldUnitsPerFrame: number; atlases: Partial<Record<SpriteDirection, string>> }[],
  };

  try {
    for (const company of companies) {
      const look = lookOf(company);
      const variant = company.id === "sunward_oathkeepers" ? "guard"
        : company.id === "amber_physicians" ? "crew" : variantOf(company, look, false);
      if (!variant) throw new Error(`No sprite model for ${company.id}`);
      const props = propsByCompany[company.id as keyof typeof propsByCompany];
      const colour = palette[company.id] ?? "#607891";
      const highlights = new THREE.Color(colour);
      const mounted = look === "cav" && cav;
      const body = mounted ? cavModel(kit, mounted, variant, colour)
        : props ? { geometry: mergeGeometries([paintBody(kit, OUTFIT[variant]), ...gear(kit, variant, highlights, props)])!, bones: kit.bones, clips: kit.clips }
        : kitModel(kit, variant, colour);
      const activityForCompany = activity(company);
      const frameWidth = variant === "lancer" ? 8 : company.id === "trebuchet_company" ? 7.2 : worldUnitsPerFrame;
      frameCamera(frameWidth);
      const artilleryProp = look === "crew" ? artillery(company) : undefined;
      const group = new THREE.Group();
      scene.add(group);
      if (artilleryProp) group.add(artilleryProp.group);
      const atlases: Partial<Record<SpriteDirection, string>> = {};
      const canvases = directions.map((direction) => {
        const canvas = document.createElement("canvas");
        canvas.width = cell * columns; canvas.height = cell * companyLevels.length;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Cannot initialize sprite atlas");
        return { direction, canvas, ctx };
      });
      const actionClips = { idle: "idle", walk: "walk", action: activityForCompany.clip };
      for (const level of companyLevels) {
        const light = variant !== "guard" && variant !== "footman" && variant !== "lancer";
        const badges = rankGear(kit, level, highlights, light);
        const geometry = badges.length ? mergeGeometries([body.geometry, ...badges])! : body.geometry;
        const model = { ...body, geometry };
        for (const badge of badges) badge.dispose();
        const { mesh, anim } = kitMesh(model, 1);
        mesh.material.flatShading = false;
        group.add(mesh);
        mesh.position.set(artilleryProp ? 0.64 : 0, 0, artilleryProp ? -0.16 : 0);
        const frames = Object.entries(clips) as [Action, typeof clips[Action]][];
        for (const [action, info] of frames) {
          const input = actionClips[action];
          const clip = model.clips[input];
          if (!clip) throw new Error(`Missing ${input} clip for ${company.id}`);
          for (let frame = 0; frame < info.frames; frame++) {
            const progress = info.loop ? frame / info.frames : frame / (info.frames - 1);
            // The final sample stays inside the clip's last pose in assets with a loop cursor.
            setFrame(model, anim, 0, input, Math.min(clip.seconds - 0.02, progress * clip.seconds), info.loop);
            anim.needsUpdate = true;
            artilleryProp?.pose(action === "action" ? progress * 0.72 : -1);
            for (const { direction, ctx } of canvases) {
              group.rotation.y = THREE.MathUtils.degToRad(spriteAngles[direction]);
              renderer.render(scene, camera);
              ctx.drawImage(renderer.domElement, (info.firstColumn + frame) * cell, (level - 1) * cell);
            }
          }
        }
        group.remove(mesh);
        mesh.geometry.dispose(); mesh.material.dispose(); mesh.customDepthMaterial?.dispose();
        if (geometry !== body.geometry) geometry.dispose();
      }
      group.removeFromParent();
      artilleryProp?.dispose();
      if (props && !mounted) body.geometry.dispose();
      for (const { direction, canvas } of canvases) {
        const path = `${direction}/${company.id}.webp`;
        await write(path, await encode(canvas));
        atlases[direction] = path;
      }
      manifest.companies.push({
        id: company.id, names: companyLevels.map((level) => companyName(company, level)),
        recruitable: company.recruitable !== false, action: activityForCompany.id, worldUnitsPerFrame: frameWidth, atlases,
      });
    }
    await write("index.json", new Blob([JSON.stringify(manifest, null, 2) + "\n"], { type: "application/json" }));
    return manifest;
  } finally {
    renderer.dispose();
  }
}
