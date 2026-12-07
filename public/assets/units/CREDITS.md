# Soldier models

`ual/mannequin.glb` is the mannequin and part of the animations of **Universal Animation Library**
(standard free version) by Quaternius, https://quaternius.com/packs/universalanimationlibrary.html,
taken from the CC0 mirror https://github.com/J-Ponzo/gltf-universal-animation-library.

License: Creative Commons Zero (CC0 1.0). Credit is not required, given here anyway.

Changes: only the 18 clips the battle view uses are kept, packed into one .glb with
`tools/assets/prune-clips.mjs` (KEEP=clip,clip,... env). Clothes, armour, weapons and colours
are drawn by our own code in `src/game/battle/kit.ts`; none of them come from a pack.

`animals/horse.glb` is the horse of **Lowpoly Animated Farm Animal Pack** by Quaternius,
https://opengameart.org/content/lowpoly-animated-farm-animal-pack (CC0 1.0), taken from the copy in
https://github.com/gfxfundamentals/threejsfundamentals (threejs/resources/models/animals).

Changes: only the Idle, Walk and Death clips are kept (`tools/assets/prune-clips.mjs`). Its coat
colours, the saddle, the saddle cloth and the rider's seat are set by our own code in
`src/game/battle/cavalry.ts`. Siege engines (`src/game/battle/engines.ts`) are built entirely in code.
