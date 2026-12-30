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
   `{ "chimneys": [[x, y], ...], "fires": [[x, y, size], ...], "fountains": [[x, y, basin radius], ...],
   "falls": [[lip x, lip y, foot x, foot y, width], ...] }`.
   A fire of size ≥ 0.8 is a camp fire (glow, embers, smoke); smaller is a glow only (a forge).
   About a third of the chimneys stay cold, chosen at random each time.
   `"people": { "walkers": 12, "work": [{ "kind": "farmer", "at": [x, y], "r": 14 }, ...] }` adds
   villagers (`people.ts`): walkers stroll the ways in near the centre, workers stay at their spot
   (radius `r`). Kinds: farmer, peasant_woman, townsman, baker, merchant, boy.

## Generated places (Elwynn, Westfall, Duskwood)

`tools/mapgen` composes a map from Arek's painted elements (`art-inbox/`) for every subregion of the
three zones, Goldshire included (Arek 2026-12-30; his old painting stays as the colour reference,
`art-inbox/goldshire-painting.webp`). Stormwind City has its own layout in `tools/mapgen/stormwind.py`
(`python3 tools/mapgen/stormwind.py kit.pkl world.json public/maps2d`):

```
python3 tools/mapgen/kit.py kit.pkl                      # cuts the element sheets
npx -y tsx tools/mapgen/world.ts world.json              # roads, water, ridges from the world map
python3 tools/mapgen/generate.py kit.pkl world.json public/maps2d [settlement ids]
```

- The scale is Goldshire's: a picture covers 400 x 266 world units.
- Maps are saved at the full painted size (3840 x 2560; Arek 2026-12-30). `canopy.webp` and
  `water.webp` there are masks only (`"layers": "mask"` in place.json): the game cuts their colours out
  of `map.webp`, so trees and water are as sharp as the ground. Textures are mipmapped.
- Trees and bushes are all in `canopy.webp` so they move in the wind; ponds and springs painted into
  pictures are added to `water.webp` by their colour.
- Geography comes from the world data, so a change of roads or rivers there needs the maps regenerated.
- What stands at a place (farm, mine, camp, village, ruin, landmark) is set per place in `places.py`.
- The same place always comes out the same (the random seed is its id).
- The game still adds Westfall's and Duskwood's colour (`atmosphere.ts`), so the maps are painted gently.
- A place Arek paints himself replaces its folder; remove it from `places.py` then.

## Villagers (Arek 2026-12-08)

The shared atlas `public/maps2d/people/villagers.webp` has 96 px cells. Its three columns
and two groups of four rows hold farmer, peasant woman, townsman, baker, merchant and boy
in reading order. Each figure has four distance-driven stepping frames. The original overhead
art uses subdued earth tones to match the map paintings. Any painted place can opt in via
`people` in `fx.json`, with optional `walkerKinds`, `scale` and `shelters` (doorways,
in picture pixels). Goldshire uses scale 0.5 for figures, their walking speed and their
alert radius because its new image covers twice the width and height in world units.
When hostile columns approach, villagers flee to a shelter and wait for their own area to
clear before returning. Workers pick new nearby destinations on walkable ground.

Places without a painting can be opened through the same view and show their drawn plan (`src/core/geo/placePlan.ts`) with the world map's roads.

## Punkty surowców

Każda osada pokazuje rozpoznane złoża ze stanu kampanii, także te odkryte
przez wydarzenia. Przed rozpoznaniem widać punkt do wysłania zwiadowców.
Podregion może zawierać wiele osad. Wybiera się je z listy u dołu mapy
albo przechodzi drogowskazem. Widok bez obrazu wykorzystuje rysowany plan.

W malowanej mapie można przypisać miejsca do obrazu w opcjonalnym polu
`resourceAnchors` w `place.json`. Kluczem jest identyfikator surowca,
a wartością `[x, y]` w pikselach obrazu. Klucz `survey` oznacza punkt
rozpoznania. Brak ręcznego punktu uruchamia rozmieszczenie wokół osady.
Przykład w Goldshire to farma na polu pod `food`.

Kliknięcie prawym przyciskiem otwiera kontekstowy rozkaz rozpoznania,
budowy lub ulepszenia. Gra stosuje te same koszty, technologię i warunki
własności co panel osady. Przydzielona drużyna najpierw maszeruje drogami
kampanii do osady, potem przechodzi od osady do znacznika po masce terenu
i przełącza animację na pracę.

## Oddziały w miejscu (Arek 2026-12-30)

Każdy żołnierz, zwiadowca i budowniczy chodzi osobno po masce `walk.png`
(`walkGrid.ts`): omija domy, skały i wodę, przechodzi mostami i może stać
między drzewami. Rysowany plan ma taką samą maskę (`walkSvg` z `placePlan`).

- `troops.ts`: stanie w obozie, rozkaz gracza, obchód punktów przy zwiadzie,
  praca budowniczych. To tylko obraz: symulacja wie, że oddział jest w osadzie,
  a nie gdzie w niej stoi. Pozycje są pamiętane do odświeżenia gry i nie
  wpływają jeszcze na bitwy.
- Sterowanie: klik wybiera, Shift + przeciągnięcie zaznacza kilka. Prawy klik
  zwiadowcami i budowniczymi otwiera listę opcji (w tym „Idź w to miejsce”),
  armia idzie od razu w punkt, Alt + prawy klik to rozkazy kampanii.
- Własne oddziały są rysowane nad koronami i lekko znikają pod drzewami,
  obce kryją się pod nimi.
- `unitFx.ts`: pierścienie i latarki zwiadu, rusztowanie, młoty i kurz
  budowy, znaczniki punktów do zbadania.

## Zwiadowcy i budowniczowie

Mapa używa atlasów WebP z `public/maps2d/parties` dla pięciu zwiadowców
oraz czterech budowniczych. Każda ma osiem rzędów, po jednym na kąt
wymieniony w manifeście. Zmiana kierunku wybiera inny rząd i zachowuje
fazę kroku. Próg przełączenia ma małą strefę tolerancji, więc na granicy
dwóch ujęć postać nie przeskakuje między nimi od drobnej zmiany kierunku.

Marsz jest związany z drogą i pokonanym dystansem. Na postoju zwiadowcy
obserwują otoczenie, a budowniczowie przeglądają plany lub pracują, kiedy
wykonują przydzielony projekt w danej osadzie. Klatki bojowe zwiadowców
są w atlasie do wykorzystania przez przyszły widok ich starć.

Eksport można powtórzyć w Chromium narzędziem
`/tools/maps2d/company-sprites.html` po wybraniu zestawu zwiadowców i budowniczych.

## View (`src/game/location/`)

PixiJS 8 (WebGL). Layers: painting, water, fire glow and fountains, soldier columns (walking the
traced ways in; units standing in the place are described above; a leg's share of the stretch between the place and the frame; armies are the painted
battlefield soldiers, `armySprites.ts`), canopy, outlines of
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
with the same wind. Waterfalls (`falls`) get falling streaks, foam and rings; small flocks of birds
with their shadows cross the map now and then (`birds.ts`).
On entry the full painting fits between the interface panels. The wheel zooms in for detail; zooming out past the full picture returns to the world map. `#podregion=<region id>`
opens a subregion straight away.

## Zone atmosphere (Arek 2026-12-29)

`src/game/atmosphere.ts` gives a zone its own air on the location map and on battlefields: Westfall
is yellow with cloud shadows and blowing dust, Duskwood grey with drifting mist. The colour grade is
a CSS filter on the drawing canvas, so it covers soldiers as well as the land. Zones without an entry
look as painted. Raid halls have none.
