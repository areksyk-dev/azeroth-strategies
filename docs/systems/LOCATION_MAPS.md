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
4. Optional, by hand: `fx.json` in the same folder, picture pixels:
   `{ "chimneys": [[x, y], ...], "fires": [[x, y, size], ...], "fountains": [[x, y, basin radius], ...] }`.
   A fire of size ≥ 0.8 is a camp fire (glow, embers, smoke); smaller is a glow only (a forge).
   About a third of the chimneys stay cold, chosen at random each time.
   `"people": { "walkers": 12, "work": [{ "kind": "farmer", "at": [x, y], "r": 14 }, ...] }` adds
   villagers (`people.ts`): walkers stroll the ways in near the centre, workers stay at their spot
   (radius `r`). Kinds: farmer, peasant_woman, townsman, baker, merchant, boy.

## Villagers (Arek 2026-12-08)

Sprites: `public/maps2d/people/<kind>.webp`, made from Arek's sheets with
`node tools/maps2d/people.mjs <sheet> public/maps2d/people/<kind>.webp 96` (headless Chrome removes
the green screen, cuts the 4×4 grid, centres every row, one scale for all sheets so a child stays
smaller). Sheet rows: standing, walking towards the camera, working, running away with arms up.
Figures stay upright (turning them to their heading made them look lying down) and are mirrored to
the side they go. When a hostile column (army or raiders not of the place's owner; in a place nobody
holds, anyone's but the player's) comes within 280 px, everyone runs to the nearest house away from
it and hides; they come out a few seconds after it is gone. New kind: add the sheet, the name to
`PEOPLE_KINDS`, and use it in fx.json.

Places without a painting show their drawn plan (`src/core/geo/placePlan.ts`) with the world map's roads.

## View (`src/game/location/`)

PixiJS 8 (WebGL). Layers: painting, water, fire glow and fountains, soldier columns (walking the
traced ways in; a leg's share of the stretch between the place and the frame), canopy, outlines of
the player's own soldiers under trees, chimney and camp smoke, fireflies (Duskwood), fog, rain or
snow (buttons; Duskwood starts in fog).

Effects (`effects.ts`, Arek 2026-12-08: the first wind, random displacement noise, "looked like on
LSD"; then "every tree should have its branches animated separately"): `treeMap.ts` finds single
crowns in the canopy layer when the map opens (distance to the canopy edge, its peaks are trunks,
every pixel joins the nearest trunk; about 0.25 s for 1536 x 1024). Each tree leans a little with the
gusts, its crown is split into 5 to 7 boughs round the trunk swinging at their own pace (tips most,
trunk not at all), gusts roll across the map in one wind direction, and the leaves flutter a little. Water: wavelets moving
with the wind, two crossing swells, lighter crests and small twinkling glints. Both are GLSL filters
working in picture pixels (they get the camera), so zooming does not change the motion. Smoke drifts
with the same wind.
Wheel zooms; zooming out past the full picture returns to the world map. `#podregion=<region id>`
opens a subregion straight away.
