// Packs the trees, bushes and rocks the battle view scatters, from Quaternius' CC0 Ultimate Nature
// Pack, into one .glb (one root node per model, named after its file), simplified for thousands
// of instances. Usage (needs meshoptimizer):
// npx -p @gltf-transform/core@4 -p @gltf-transform/functions@4 -p meshoptimizer node tools/assets/build-nature.mjs <pack folder> <out.glb>
import { NodeIO } from "@gltf-transform/core";
import { mergeDocuments, prune, dedup, weld, simplify, unpartition } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import { join } from "node:path";

export const MODELS = [
  "CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_4", "CommonTree_5",
  "PineTree_1", "PineTree_2", "PineTree_3", "PineTree_4", "PineTree_5",
  "BirchTree_1", "BirchTree_2", "BirchTree_3",
  "CommonTree_Dead_1", "CommonTree_Dead_2", "CommonTree_Dead_3", "Willow_Dead_1",
  "Bush_1", "Bush_2", "BushBerries_1", "Rock_Moss_1", "Rock_Moss_2", "Rock_Moss_3", "TreeStump_Moss", "WoodLog_Moss",
];
const [src, out] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(join(src, `${MODELS[0]}.gltf`));
doc.getRoot().listScenes()[0].listChildren().forEach((n) => n.setName(MODELS[0]));
for (const name of MODELS.slice(1)) {
  const other = await io.read(join(src, `${name}.gltf`));
  for (const n of other.getRoot().listScenes()[0].listChildren()) n.setName(name);
  const map = mergeDocuments(doc, other);
  const scene = doc.getRoot().listScenes()[0];
  for (const s of other.getRoot().listScenes()) { const copy = map.get(s); for (const n of copy.listChildren()) scene.addChild(n); copy.dispose(); }
}
// Normals off, so flat-shaded faces weld into one surface the simplifier can thin out;
// the view shades them flat again.
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute("NORMAL", null); p.setAttribute("TEXCOORD_0", null); }
await MeshoptSimplifier.ready;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.03 }), prune(), dedup(), unpartition());
await io.write(out, doc);
let tris = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
console.log("models", MODELS.length, "triangles", tris);
