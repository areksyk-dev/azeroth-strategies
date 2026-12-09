# Continent terrain at real scale (aerial map)

Arek, 2026-12-09: the continent map shows the land at its real size. One world unit is about **55 m**
(Gate to Goldshire about 10 km). A village is a speck among forests and fields; big castles stay exaggerated.
Entering a village opens its location map (own scale, about 2 km per painting), which is not a crop of this map:
only road directions and terrain type must agree.

Map style "Teren w skali (test: Elwynn)" in the game menu (`mapStyle = "aerial"`). Areas with a bake are listed in
`AERIAL_AREAS` (`src/game/map/AerialTerrain.tsx`); the rest of the continent keeps the painted scenic map.

## Layers (all from `public/data/worlds/continent-1.json`)

1. **Bake** (`python3 tools/terrain/bake.py [area] [out]`, numpy + Pillow, ~25 s): height from mountains, ridges,
   hills, river valleys and lakes, droplet erosion, hill shading; masks for forest, fields, rock, shore, water, area
   fade, dryness. Output `public/art/terrain/<area>/` at 2 px per unit. Update `BAKES` bbox from `meta.json`.
2. **Detail textures** (`public/art/terrain/textures/*.jpg`): tiled in the shader with two rotated samples, so they
   stay sharp at any zoom and do not repeat visibly. Placeholders from `tools/terrain/textures.py` (forest cut from
   Arek's Goldshire painting). Arek's own generations replace them:
   `python3 tools/terrain/textures.py --fix <his image> <name>`. Prompts: project files `maps2d/tekstury/PROMPTY.md`.
3. **Fields** are procedural in the shader: field systems ~1.5 km, parcels of different crops, rows, hedges.
4. **Vector water and roads**: rivers (narrowed to the real scale, `riverWidth`), lakes and roads are meshes from
   the game's own lines, so armies march exactly on what is drawn.
5. **Towns**: tiny roofs along the roads (placeholder for stage 2: building sprites, villages from rules and
   `placePlan`).

## Next (stage 2)
Building sprites from Arek, village and Stormwind layouts, single trees at the forest edge, more details
(farms, mills, ruins, standing stones), bakes for the other areas, march times tuned to the new distances.
