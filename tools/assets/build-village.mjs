// Packs the pieces of Quaternius' CC0 Medieval Village MegaKit that the battle view builds houses
// from into one .glb: one root node per piece (named after its file), textures cut down to the
// base colour at 1024 px (JPEG). Needs ImageMagick's `convert`.
// Usage: npx -p @gltf-transform/core@4 -p @gltf-transform/functions@4 node tools/assets/build-village.mjs <kit glTF folder> <out.glb>
import { NodeIO } from "@gltf-transform/core";
import { mergeDocuments, prune, dedup, unpartition } from "@gltf-transform/functions";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

export const PIECES = [
  "Wall_Plaster_Straight", "Wall_Plaster_WoodGrid", "Wall_Plaster_Window_Wide_Round", "Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Door_Round",
  "Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Window_Wide_Round", "Wall_UnevenBrick_Window_Thin_Round", "Wall_UnevenBrick_Door_Round",
  "Corner_Exterior_Wood", "Wall_BottomCover",
  "Window_Wide_Round1", "Window_Thin_Round1", "WindowShutters_Wide_Round_Open", "WindowShutters_Thin_Round_Open", "Door_1_Round",
  "Roof_Front_Brick4", "Roof_Front_Brick6", "Roof_Front_Brick8",
  "Roof_RoundTiles_4x6", "Roof_RoundTiles_4x8",
  "Roof_RoundTiles_6x6", "Roof_RoundTiles_6x8", "Roof_RoundTiles_6x10", "Roof_RoundTiles_6x12", "Roof_RoundTiles_6x14",
  "Roof_RoundTiles_8x8", "Roof_RoundTiles_8x10", "Roof_RoundTiles_8x12", "Roof_RoundTiles_8x14",
  "Prop_Chimney2", "Prop_Crate", "Prop_Wagon", "Prop_WoodenFence_Single", "Prop_WoodenFence_Extension1",
];

const [src, out] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(join(src, `${PIECES[0]}.gltf`));
doc.getRoot().listScenes()[0].listChildren().forEach((n) => n.setName(PIECES[0]));
for (const name of PIECES.slice(1)) {
  const other = await io.read(join(src, `${name}.gltf`));
  for (const n of other.getRoot().listScenes()[0].listChildren()) n.setName(name);
  const map = mergeDocuments(doc, other);
  const scene = doc.getRoot().listScenes()[0];
  for (const s of other.getRoot().listScenes()) {
    const copy = map.get(s);
    for (const n of copy.listChildren()) scene.addChild(n);
    copy.dispose();
  }
}
// Base colour only: smaller, and the painted textures carry the look at battle distance.
for (const m of doc.getRoot().listMaterials()) {
  m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null);
  m.setMetallicFactor(0); m.setRoughnessFactor(0.9);
}
await doc.transform(prune(), dedup(), unpartition());
for (const t of doc.getRoot().listTextures()) {
  const jpg = execFileSync("convert", ["png:-", "-resize", "1024x1024>", "-quality", "86", "jpg:-"], { input: Buffer.from(t.getImage()), maxBuffer: 64 << 20 });
  t.setImage(new Uint8Array(jpg)).setMimeType("image/jpeg").setURI(t.getURI().replace(/\.png$/i, ".jpg"));
}
await io.write(out, doc);
console.log("pieces", PIECES.length, "textures", doc.getRoot().listTextures().map((t) => t.getURI()).join(", "));
