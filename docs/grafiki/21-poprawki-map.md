# Poprawki elementów map

Część arkuszy z [listy 20](20-elementy-map.md) wyszła źle: budynki widać z boku albo płoty i bramy są za cienkie. Mapa musi być widziana prosto z góry. Poniżej jest 16 arkuszy do poprawienia, po jednym promptcie na arkusz.

## Instrukcja dla ChatGPT

1. Do każdego promptu dołącz dwa obrazy: obecny arkusz z `art-inbox/arkusze/` (ten poprawiany) oraz `art-inbox/arkusze/element-domy-L-i-T.png` jako wzór właściwego widoku z góry.
2. Popraw tylko podane pola. Pozostałe mają zostać takie same, w tym samym miejscu siatki.
3. Przed zapisaniem sprawdź każde poprawione pole: jeśli widać ścianę, drzwi albo okno, wygeneruj jeszcze raz.
4. Zapisz pod tą samą nazwą w `art-inbox/arkusze/` (nadpisz stary plik).
5. Po każdym arkuszu odhacz go w tabeli.
6. Idź w kolejności tabeli, od góry.

## Lista

| Zrobione | Arkusz | Pola do poprawy | Co jest źle |
|---|---|---|---|
| [x] | `element-rzemioslo.png` | wszystkie | widać ściany, drzwi i paleniska od przodu |
| [x] | `element-swiatynie-i-urzedy.png` | wszystkie | fasady kościołów i ratusza od przodu |
| [x] | `element-gospodarcze.png` | wszystkie | wrota stodoły, koło młyńskie i ściany od przodu |
| [x] | `element-wojskowe.png` | wszystkie | ściany wież, brama i koszary od przodu |
| [x] | `element-domy-i-stodoly-farm.png` | wszystkie | wszystkie pokazują przednie ściany, drzwi lub drabiny |
| [x] | `element-cale-gospodarstwa.png` | wszystkie | domy i szopy z drzwiami widocznymi od przodu |
| [x] | `element-domy-z-podworkiem.png` | 1, 3, 4 | ściany i drzwi pod dachami |
| [x] | `element-szopy-i-przybudowki.png` | 2, 3, 4, 6, 10, 11, 15, 16 | widać słupy, wejścia i rzeczy pod dachem od przodu |
| [ ] | `element-stragany.png` | 1, 2, 3, 4, 5, 6, 7, 8 | całe stragany narysowane od przodu |
| [ ] | `element-studnie-i-ozdoby.png` | 2, 4, 5, 6, 7, 8, 9 | pompa, pomnik, obelisk, drogowskaz i kapliczka stoją bokiem |
| [ ] | `element-zagrody.png` | 3, 4, 8, 9 | wiata, kurnik, klatki i ule widać od przodu |
| [ ] | `element-domy-srednie.png` | 8 | suszące się zioła wiszą na stojaku widzianym od przodu |
| [ ] | `element-domy-nietypowe.png` | 8 | szczyt domu ze ścianą, czaszką i skórami od przodu |
| [ ] | `element-mury-obronne.png` | 4, 5 | palisada wygląda jak rząd pniaków |
| [ ] | `element-ploty-drewniane.png` | wszystkie | płoty wyszły jak cienkie, krótkie patyki |
| [ ] | `element-bramy.png` | wszystkie | bramy wyszły jak gołe pręty |

Pola liczymy od lewej do prawej, z góry na dół.

## element-rzemioslo.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Show each craft only by what lies in its yard seen from above (anvil, logs, vats, ovens, looms, stone blocks). No open workshop fronts, no standing shop signs.
Tiles to draw:
1. (row 1, column 1) blacksmith with an open forge, anvil and coal pile
2. (row 1, column 2) carpenter's workshop with sawn planks and a saw bench
3. (row 1, column 3) tannery with hide racks and vats
4. (row 2, column 1) bakery with a domed outdoor oven
5. (row 2, column 2) weaver and dyer with coloured cloth and dye tubs
6. (row 2, column 3) potter with a kiln and rows of pots
7. (row 3, column 1) brewery with copper vats and barrels
8. (row 3, column 2) butcher with a meat smoking rack
9. (row 3, column 3) stonemason yard with cut blocks
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-swiatynie-i-urzedy.png

```
Redraw the attached sprite sheet. It is a grid of 2 x 2 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Towers are seen as their roof caps only. No entrance fronts, no banners hanging on walls, no clock face, no bell.
Tiles to draw:
1. (row 1, column 1) village chapel with a cross-shaped slate roof, round tower and tiny graveyard
2. (row 1, column 2) larger church with a nave, apse and bell tower
3. (row 2, column 1) town hall with a steep blue roof and clock turret
4. (row 2, column 2) library or mage school with a round observatory dome
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-gospodarcze.png

```
Redraw the attached sprite sheet. It is a grid of 2 x 2 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
The windmill sails lie flat over a round roof. The water wheel is seen from above as a narrow wooden drum with paddles beside the building.
Tiles to draw:
1. (row 1, column 1) large thatched barn with an open door yard and hay
2. (row 1, column 2) windmill with four sails seen from above
3. (row 2, column 1) watermill with a wooden water wheel and mill race
4. (row 2, column 2) long stable block with a fenced paddock
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-wojskowe.png

```
Redraw the attached sprite sheet. It is a grid of 2 x 2 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Towers and walls show only their tops and walkways. The gatehouse is a roof between two round tower roofs with the road going under it, no visible arch.
Tiles to draw:
1. (row 1, column 1) barracks with a training yard, dummies and weapon racks
2. (row 1, column 2) square stone guard tower with a wooden hoarding roof
3. (row 2, column 1) gatehouse with two round towers and a passage
4. (row 2, column 2) small fortified manor with a walled courtyard
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-domy-i-stodoly-farm.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Barns are only roofs, with their straw, hay and tools lying on the ground beside them. No open barn doors, no ladders, no shed interiors seen from the front.
Tiles to draw:
1. (row 1, column 1) thatched farmhouse with a porch
2. (row 1, column 2) long farmhouse with an attached cowshed
3. (row 1, column 3) L-shaped farmhouse with a yard
4. (row 2, column 1) large barn with open doors and straw
5. (row 2, column 2) small barn with a patched roof
6. (row 2, column 3) round-ended thatched barn
7. (row 3, column 1) hayloft building with an outside ladder
8. (row 3, column 2) open-sided hay shelter
9. (row 3, column 3) granary with a shingle roof
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-cale-gospodarstwa.png

```
Redraw the attached sprite sheet. It is a grid of 2 x 2 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Fences are seen from above. Trees are round crowns only, with no trunks. Animals are seen from their backs.
Tiles to draw:
1. (row 1, column 1) wheat farm: thatched farmhouse, large barn, threshing floor and hay stacks inside a fence
2. (row 1, column 2) dairy farm: farmhouse, cowshed and a paddock with cows and troughs
3. (row 2, column 1) pig and poultry farm: small house, muddy pens, coop and feed sacks
4. (row 2, column 2) fruit farm: cottage, cider press, crates of apples and a few fruit trees
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-domy-z-podworkiem.png

```
Redraw the attached sprite sheet. It is a grid of 2 x 2 equal tiles. Redraw ONLY these tiles: 1, 3, 4. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Tiles to draw:
1. (row 1, column 1) farmstead: house, shed and woodpile inside a wooden fence with a gate
3. (row 2, column 1) craftsman's house with a cluttered work yard, barrels and timber
4. (row 2, column 2) poor hut with a chicken run, washing line and a tiny vegetable patch
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-szopy-i-przybudowki.png

```
Redraw the attached sprite sheet. It is a grid of 4 x 4 equal tiles. Redraw ONLY these tiles: 2, 3, 4, 6, 10, 11, 15, 16. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Sheds are only roofs. Things that belong to a shed (logs, sacks, cart shafts, well rim) may only stick out from under the roof edge, seen from above.
Tiles to draw:
2. (row 1, column 2) tool shed with an open front
3. (row 1, column 3) woodshed full of logs
4. (row 1, column 4) chicken coop
6. (row 2, column 2) small granary on stilts
10. (row 3, column 2) dog kennel and yard
11. (row 3, column 3) open cart shelter
15. (row 4, column 3) well house with a little roof
16. (row 4, column 4) lean-to with stacked sacks
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-stragany.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 1, 2, 3, 4, 5, 6, 7, 8. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Each stall is its cloth awning seen from above, as a wide rectangle, with four post tops at the corners and a narrow strip of the counter with goods peeking out along the bottom edge.
Tiles to draw:
1. (row 1, column 1) stall with a red striped awning and vegetables
2. (row 1, column 2) stall with a blue awning and fish
3. (row 1, column 3) stall with a cream awning and bread
4. (row 2, column 1) stall with a green awning and fruit
5. (row 2, column 2) pottery stall
6. (row 2, column 3) cloth merchant stall with coloured rolls
7. (row 3, column 1) weapon and tool stall
8. (row 3, column 2) herb and potion stall
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-studnie-i-ozdoby.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 2, 4, 5, 6, 7, 8, 9. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Tall things are seen from above: the statue is a helmet and shoulders on a square plinth, the obelisk a small pyramid tip on square steps, the signpost a post top with two boards pointing sideways, the shrine a small roof with a cross lying on the ridge.
Tiles to draw:
2. (row 1, column 2) well with a wooden roof
4. (row 2, column 1) water pump with a trough
5. (row 2, column 2) statue of a knight on a plinth
6. (row 2, column 3) obelisk monument
7. (row 3, column 1) wooden signpost with blank boards
8. (row 3, column 2) wayside shrine
9. (row 3, column 3) market cross on stone steps
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-zagrody.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 3, 4, 8, 9. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Tiles to draw:
3. (row 1, column 3) pigsty with mud and a shelter
4. (row 2, column 1) chicken run with a coop
8. (row 3, column 2) rabbit hutches in a row
9. (row 3, column 3) bee yard with many hives inside a hedge
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-domy-srednie.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 8. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Herbs lie on a flat drying rack seen from above.
Tiles to draw:
8. (row 3, column 2) house with a half-hip roof and a herb drying rack
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-domy-nietypowe.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 8. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Hides are stretched on frames lying on the ground beside the house.
Tiles to draw:
8. (row 3, column 2) hunter's lodge with hides stretched outside
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-mury-obronne.png

```
Redraw the attached sprite sheet. It is a grid of 3 x 3 equal tiles. Redraw ONLY these tiles: 4, 5. Keep every other tile exactly as it is.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Tiles 4 and 5 must read as a defensive palisade seen from above: two tight rows of thick SHARPENED stake points, with a narrow wooden walkway behind them. Tile 4 is a straight horizontal segment that joins on both sides, tile 5 is an L-shaped corner.
Tiles to draw:
4. (row 2, column 1) wooden palisade segment, horizontal
5. (row 2, column 2) palisade corner
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-ploty-drewniane.png

```
Redraw the attached sprite sheet. It is a grid of 4 x 4 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Redraw the fences much chunkier so they stay readable when small: every segment runs horizontally from the left edge to the right edge of its tile (leave only a tiny margin) and is about one quarter of the tile high. Big square posts, two thick rails or a wide row of boards, slightly uneven handmade wood, a little grass at the base.
Tiles to draw:
1. (row 1, column 1) rail fence
2. (row 1, column 2) picket fence
3. (row 1, column 3) wattle woven fence
4. (row 1, column 4) plank fence
5. (row 2, column 1) broken rail fence
6. (row 2, column 2) broken picket fence
7. (row 2, column 3) mossy old fence
8. (row 2, column 4) fence with a gap
9. (row 3, column 1) painted white fence
10. (row 3, column 2) heavy paddock fence
11. (row 3, column 3) fence with hanging pots
12. (row 3, column 4) fence with climbing flowers
13. (row 4, column 1) sharpened stake fence
14. (row 4, column 2) short fence piece
15. (row 4, column 3) fence end post
16. (row 4, column 4) fence corner
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## element-bramy.png

```
Redraw the attached sprite sheet. It is a grid of 4 x 4 equal tiles. Redraw all tiles.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The second attached image (element-domy-L-i-T.png) shows the correct camera angle.
Redraw the gates so each is instantly recognisable from above: massive posts or stone pillars, thick gate leaves with a visible plank top and iron bands, open gates swung at an angle on the ground plane, roofed gates shown as a real tiled roof over the opening, flower arch as a wide band of blooms. Each gate runs horizontally and fills the width of its tile, about one third of the tile high. Tile 1 to 16 are all gates or barriers, never a lock, a badge or a sign.
Tiles to draw:
1. (row 1, column 1) single wicket gate, closed
2. (row 1, column 2) wicket gate, open
3. (row 1, column 3) wide farm gate, closed
4. (row 1, column 4) wide farm gate, open
5. (row 2, column 1) wooden arch gate with a small roof
6. (row 2, column 2) stone pillar gate
7. (row 2, column 3) iron garden gate
8. (row 2, column 4) flower arch
9. (row 3, column 1) village entrance gate with a timber beam
10. (row 3, column 2) toll barrier pole, closed
11. (row 3, column 3) toll barrier pole, raised
12. (row 3, column 4) stile over a fence
13. (row 4, column 1) paddock sliding rails
14. (row 4, column 2) broken gate
15. (row 4, column 3) gate with two lanterns
16. (row 4, column 4) ruined stone arch
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

## Nowe arkusze

Do nowych arkuszy dołącz `public/maps2d/s_goldshire/map.webp` (styl) i `art-inbox/arkusze/element-domy-L-i-T.png` (widok). Zapisz je pod podaną nazwą w `art-inbox/arkusze/`.

| Zrobione | Arkusz | Elementów | Co to |
|---|---|---|---|
| [ ] | `element-segmenty-lupek.png` | 9 | łączona zabudowa z łupkiem |
| [ ] | `element-segmenty-strzecha.png` | 9 | łączona zabudowa pod strzechą |
| [ ] | `element-skromne-chaty.png` | 16 | skromne domy na obrzeża |

### element-segmenty-lupek.png

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no grid lines. Each object alone and centred in its tile, nothing crossing into a neighbouring tile. Attached: the game map painting (style) and element-domy-L-i-T.png (camera angle).
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The attached image (element-domy-L-i-T.png) shows the correct camera angle.
These are MODULAR pieces of one long blue-grey slate roof that the game joins side by side. In every tile the ridge runs exactly horizontally through the middle, the roof has the same depth (half of the tile height), the same scale, the same colour and the same light. A flat cut end is a straight vertical edge with no overhang and no gable, so two pieces meet without a seam.
Draw 9 objects, reading left to right, top to bottom:
1. (row 1, column 1) roof segment with a closed gable on the LEFT end and a flat cut on the right end
2. (row 1, column 2) middle roof segment, flat cut on both ends, plain
3. (row 1, column 3) middle roof segment, flat cut on both ends, with a chimney
4. (row 2, column 1) middle roof segment, flat cut on both ends, with a small dormer
5. (row 2, column 2) roof segment with a flat cut on the left end and a closed gable on the RIGHT end
6. (row 2, column 3) corner segment: the ridge comes in from the left and turns down, flat cuts on the left and bottom ends
7. (row 3, column 1) T junction: flat cuts on the left, right and bottom ends
8. (row 3, column 2) low lean-to annex, flat cut along the top edge, to be attached below a segment
9. (row 3, column 3) covered passage between two houses, flat cut on both ends
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

### element-segmenty-strzecha.png

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no grid lines. Each object alone and centred in its tile, nothing crossing into a neighbouring tile. Attached: the game map painting (style) and element-domy-L-i-T.png (camera angle).
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The attached image (element-domy-L-i-T.png) shows the correct camera angle.
These are MODULAR pieces of one long straw thatch roof that the game joins side by side. In every tile the ridge runs exactly horizontally through the middle, the roof has the same depth (half of the tile height), the same scale, the same colour and the same light. A flat cut end is a straight vertical edge with no overhang and no gable, so two pieces meet without a seam.
Draw 9 objects, reading left to right, top to bottom:
1. (row 1, column 1) roof segment with a closed gable on the LEFT end and a flat cut on the right end
2. (row 1, column 2) middle roof segment, flat cut on both ends, plain
3. (row 1, column 3) middle roof segment, flat cut on both ends, with a chimney
4. (row 2, column 1) middle roof segment, flat cut on both ends, with a small dormer
5. (row 2, column 2) roof segment with a flat cut on the left end and a closed gable on the RIGHT end
6. (row 2, column 3) corner segment: the ridge comes in from the left and turns down, flat cuts on the left and bottom ends
7. (row 3, column 1) T junction: flat cuts on the left, right and bottom ends
8. (row 3, column 2) low lean-to annex, flat cut along the top edge, to be attached below a segment
9. (row 3, column 3) covered passage between two houses, flat cut on both ends
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```

### element-skromne-chaty.png

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no grid lines. Each object alone and centred in its tile, nothing crossing into a neighbouring tile. Attached: the game map painting (style) and element-domy-L-i-T.png (camera angle).
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT an isometric view, NOT a three-quarter view. No facade, wall, door, window or doorway may be visible anywhere. A building is only its roof: the roof outline is the footprint, and the gable ends are just roof edges with no triangle of wall under them. Nothing stands up towards the viewer: posts, barrels, poles, wells and people-sized things show only their tops. The attached image (element-domy-L-i-T.png) shows the correct camera angle.
Poor, modest buildings for the edges of a village: small, simple, worn materials, no stone ornaments. Vary size and shape strongly.
Draw 16 objects, reading left to right, top to bottom:
1. (row 1, column 1) tiny thatched hut
2. (row 1, column 2) tiny plank shack
3. (row 1, column 3) poor cottage with a patched roof
4. (row 1, column 4) turf-roofed dugout
5. (row 2, column 1) lean-to against a woodpile
6. (row 2, column 2) small round thatched hut
7. (row 2, column 3) fisher shack with a net beside it
8. (row 2, column 4) charcoal burner hut
9. (row 3, column 1) shepherd shelter
10. (row 3, column 2) crooked little house with one chimney
11. (row 3, column 3) tent of stitched hides
12. (row 3, column 4) small canvas tent
13. (row 4, column 1) half-ruined cottage
14. (row 4, column 2) tiny goat shed
15. (row 4, column 3) outhouse
16. (row 4, column 4) small beehive-shaped stone hut
Keep the hand-painted style, colours and level of detail of the attached images. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Largest square PNG you can make, no gaps, no frames, no grid lines, nothing crossing into a neighbouring tile.
```
