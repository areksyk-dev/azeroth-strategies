// Strips a glTF/.glb character to the clips named in KEEP (comma list; empty = no clips).
// Usage: KEEP=Idle_Loop,Walk_Loop npx -p @gltf-transform/core@4 -p @gltf-transform/functions@4 node tools/assets/prune-clips.mjs in.gltf out.glb
import { NodeIO } from "@gltf-transform/core";
import { prune, dedup, resample, quantize } from "@gltf-transform/functions";
const KEEP = new Set((process.env.KEEP || "").split(","));
const [src, out] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) if (process.env.NOANIM || !KEEP.has(a.getName())) { a.listSamplers().forEach(s=>s.dispose()); a.listChannels().forEach(c=>c.dispose()); a.dispose(); }
for (const acc of doc.getRoot().listAccessors()) { if (acc.listParents().filter(x=>x.propertyType!=="Root").length===0) acc.dispose(); }
await doc.transform(resample(), prune({ keepLeaves: true }), dedup());
await io.write(out, doc);
