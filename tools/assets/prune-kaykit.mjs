// Strips a KayKit character .glb to the clips the battle view uses (NOANIM=1: no clips at all).
// Usage: npx -p @gltf-transform/core@4 -p @gltf-transform/functions@4 node tools/assets/prune-kaykit.mjs in.glb out.glb
import { NodeIO } from "@gltf-transform/core";
import { prune, dedup, resample, quantize } from "@gltf-transform/functions";
const KEEP = new Set(["Idle","Walking_A","Walking_B","Running_A","1H_Melee_Attack_Chop","1H_Melee_Attack_Slice_Diagonal","1H_Melee_Attack_Stab","2H_Melee_Attack_Chop","2H_Ranged_Shoot","2H_Ranged_Aiming","Spellcast_Shoot","Spellcast_Raise","Death_A","Death_A_Pose","Death_B","Death_B_Pose","Hit_A","Block","Cheer","2H_Melee_Idle"]);
const [src, out] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) if (process.env.NOANIM || !KEEP.has(a.getName())) { a.listSamplers().forEach(s=>s.dispose()); a.listChannels().forEach(c=>c.dispose()); a.dispose(); }
for (const acc of doc.getRoot().listAccessors()) { if (acc.listParents().filter(x=>x.propertyType!=="Root").length===0) acc.dispose(); }
await doc.transform(resample(), prune({ keepLeaves: true }), dedup());
await io.write(out, doc);
