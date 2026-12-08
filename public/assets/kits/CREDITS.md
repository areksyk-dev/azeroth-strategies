# Scenery kits

## human/village.glb

Pieces (walls, corner posts, windows, doors, gables, tiled roofs, chimney, props) of the
**Medieval Village MegaKit** (standard free version) by Quaternius, https://quaternius.com,
taken from the CC0 mirror https://github.com/J-Ponzo/gltf-medieval-village-megakit.
License: Creative Commons Zero (CC0 1.0).

Changes: 35 pieces packed into one file by `tools/assets/build-village.mjs`; only the base colour
textures are kept, cut down to 1024 px JPEG. The houses are planned and assembled by our own code
(`src/game/battle/village.ts`): footprint, storeys, stone or plaster, doors, windows, roof colour.

## human/nature.glb

Trees, bushes, mossy rocks, a stump and a log of the **Ultimate Nature Pack** by Quaternius
(CC0 1.0), from the copy in https://github.com/flo-bit/tiny-planets (public/lowpoly_nature).

Changes: 21 models packed into one file and simplified for thousands of instances by
`tools/assets/build-nature.mjs`; leaf colours are freshened in `src/game/battle/nature.ts`.
