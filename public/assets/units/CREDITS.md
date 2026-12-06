# Soldier models

`ual/mannequin.glb` is the mannequin and part of the animations of **Universal Animation Library**
(standard free version) by Quaternius, https://quaternius.com/packs/universalanimationlibrary.html,
taken from the CC0 mirror https://github.com/J-Ponzo/gltf-universal-animation-library.

License: Creative Commons Zero (CC0 1.0). Credit is not required, given here anyway.

Changes: only the 14 clips the battle view uses are kept, packed into one .glb with
`tools/assets/prune-clips.mjs` (KEEP=clip,clip,... env). Clothes, armour, weapons and colours
are drawn by our own code in `src/game/battle/kit.ts`; none of them come from a pack.
