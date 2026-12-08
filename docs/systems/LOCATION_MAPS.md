# 2D location maps (subregion view)

Entering a subregion opens a 2D map of one place up close (the subregion's main town first; road
signs at the edges lead to the neighbouring places). It replaces the old 3D regional scene.
The simulation does not change: the view only shows where units are on their legs.

## Pipeline for a painted place (Arek, 2026-12-08)

1. `NODE_PATH=$(npm root -g) npx -y tsx tools/maps2d/place.ts <out> <settlement id>` writes
   `plan.png`, a short `prompt.txt` and `meta.json`. Only the road ENDS on the plan are binding:
   the painting may route roads freely inside, as long as each end leaves the frame at the plan's
   point and connects to the centre. The place fills at most ~20% of the picture; the rest is
   woods, glades and side spots fitting the zone.
2. Arek paints it in an image model (3:2, 1536 x 1024) and sends it back.
3. `python3 tools/maps2d/layers.py mapa.png meta.json public/maps2d/<place>` cuts it into
   `map.webp`, `canopy.webp` (tree crowns, drawn above soldiers), `water.webp`, `walk.png`
   (0 blocked, 85 road, 170 open, 255 woods) and `place.json` (ways in traced along the painted roads).
   Needs numpy, opencv-python-headless, scikit-image. Keep `plan-meta.json` (the meta the painting used).

Places without a painting show their drawn plan (`src/core/geo/placePlan.ts`) with the world map's roads.

## View (`src/game/location/`)

PixiJS 8. Layers: painting, rippling water, soldier columns (walking the traced ways in; a leg's
share of the stretch between the place and the frame), swaying canopy, outlines of the player's own
soldiers under trees, fireflies (Duskwood), fog, rain or snow (buttons; Duskwood starts in fog).
Wheel zooms; zooming out past the full picture returns to the world map. `#podregion=<region id>`
opens a subregion straight away.
