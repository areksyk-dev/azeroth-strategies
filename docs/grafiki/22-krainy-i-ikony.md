# Elwynn, Westfall, Duskwood: style krain i ikoniczne miejsca

Przed masowym generowaniem map każda kraina dostaje własny styl, a miejsca z listy „ikoniczne” własną, unikalną budowlę. Zwykłe miejsca generator składa z elementów w stylu krainy.

## Style krain

| Kraina | Dachy | Otoczenie |
|---|---|---|
| Elwynn | łupek niebieskoszary, strzecha | zielone lasy, płotki drewniane, kamienne murki |
| Westfall | strzecha i wyblakłe drewno, lepsze budynki tylko w miasteczkach | wszystko żółte, nie zielone: sucha trawa, pszenica, bele i snopki, mało drzew |
| Duskwood | ciemne, strome dachy | szary, mroczny las, martwe drzewa, latarnie, cmentarze, prawie bez pól |

Część budynków program przebarwia sam z obrazów Elwynn. Poniższe arkusze i budowle trzeba wygenerować.

## Instrukcja dla ChatGPT

1. Do każdego promptu dołącz `public/maps2d/s_goldshire/map.webp` (styl) i `art-inbox/arkusze/element-domy-L-i-T.png` (widok z góry).
2. Arkusze zapisz jako `art-inbox/arkusze/element-<nazwa>.png`, ikoniczne budowle jako `art-inbox/22-ikony/<id>.png`.
3. Jeśli widać ściany, drzwi albo okna, wygeneruj jeszcze raz.
4. Po każdym obrazie odhacz go w tabeli.
5. Najpierw [poprawki z listy 21](21-poprawki-map.md), potem arkusze krain, na końcu ikoniczne budowle.

## Arkusze krain

| Zrobione | Arkusz | Co to |
|---|---|---|
| [x] | `element-westfall-domy.png` | Westfall: wiejskie chaty pod strzechą |
| [x] | `element-westfall-pola.png` | Westfall: snopki, bele i gospodarstwo |
| [x] | `element-duskwood-domy.png` | Duskwood: domy o ciemnych, stromych dachach |
| [x] | `element-duskwood-detale.png` | Duskwood: latarnie, groby i mroczne detale |

## Ikoniczne miejsca (muszą mieć unikalną formę)

Stolica Stormwind nie jest generowana: dostanie osobną, w całości malowaną mapę. Kopalnie i kamieniołomy korzystają ze wspólnych elementów.

| Zrobione | Kraina | Miejsce | Plik |
|---|---|---|---|
| [x] | Elwynn | Stormwind Harbor | `s_stormwind_harbor.png` |
| [x] | Elwynn | Valley of Heroes | `s_valley_of_heroes.png` |
| [x] | Elwynn | Northshire Abbey | `s_abbey.png` |
| [x] | Elwynn | Goldshire: gospoda | `s_goldshire.png` |
| [x] | Elwynn | Tower of Azora | `s_tower_of_azora.png` |
| [x] | Elwynn | Darkmoon Faire | `s_darkmoon_faire.png` |
| [x] | Elwynn | Eastvale Logging Camp | `s_eastvale_logging_camp.png` |
| [x] | Elwynn | Thunder Falls | `s_thunder_falls.png` |
| [x] | Elwynn | Stone Cairn Lake | `s_stone_cairn_lake.png` |
| [x] | Elwynn | Heroes' Vigil | `s_heroes_vigil.png` |
| [ ] | Elwynn | Ridgepoint Tower | `s_ridgepoint_tower.png` |
| [ ] | Elwynn | Westbrook Garrison | `s_westbrook_garrison.png` |
| [ ] | Westfall | Sentinel Hill | `s_sentinel_hill.png` |
| [ ] | Westfall | Westfall Lighthouse | `s_westfall_lighthouse.png` |
| [ ] | Westfall | Moonbrook | `s_moonbrook.png` |
| [ ] | Westfall | The Raging Chasm | `s_raging_chasm.png` |
| [ ] | Westfall | The Dagger Hills | `s_dagger_hills.png` |
| [ ] | Westfall | Mortwake's Tower | `s_mortwakes_tower.png` |
| [ ] | Westfall | Demont's Place | `s_demonts_place.png` |
| [ ] | Duskwood | Darkshire: ratusz | `s_darkshire.png` |
| [ ] | Duskwood | Raven Hill | `s_raven_hill.png` |
| [ ] | Duskwood | Raven Hill Cemetery | `s_raven_cemetery.png` |
| [ ] | Duskwood | Tranquil Gardens | `s_tranquil_gardens.png` |
| [ ] | Duskwood | Manor Mistmantle | `s_manor_mistmantle.png` |
| [ ] | Duskwood | Twilight Grove | `s_twilight_grove.png` |
| [ ] | Duskwood | Vul'Gol Ogre Mound | `s_vulgol_ogre_mound.png` |
| [ ] | Duskwood | Forlorn Rowe | `s_forlorn_rowe.png` |

## element-westfall-domy.png

```
One square image with a grid of 3 x 3 equal tiles, no gaps, no frames, no grid lines, each object alone and centred in its tile.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Style: a dry, yellow farming land. Colours are yellow, ochre and straw, never green; any grass or plants are dried yellow. Faded straw thatch, sun-bleached timber, patched and worn.
Draw 9 objects, reading left to right, top to bottom:
1. (row 1, column 1) small thatched cottage
2. (row 1, column 2) long thatched farmhouse
3. (row 1, column 3) L-shaped thatched farmhouse
4. (row 2, column 1) thatched cottage with a sagging patched roof
5. (row 2, column 2) thatched barn with two gables
6. (row 2, column 3) abandoned house with a half-collapsed thatched roof
7. (row 3, column 1) burnt-out house, only charred roof beams
8. (row 3, column 2) plank farmhouse with a straw-patched roof
9. (row 3, column 3) round thatched granary
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## element-westfall-pola.png

```
One square image with a grid of 4 x 4 equal tiles, no gaps, no frames, no grid lines, each object alone and centred in its tile.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Objects of a dry, yellow farming land. Colours are yellow, ochre and straw, never green; any grass or plants are dried yellow.
Draw 16 objects, reading left to right, top to bottom:
1. (row 1, column 1) rectangular straw bale
2. (row 1, column 2) stack of rectangular straw bales
3. (row 1, column 3) round straw bale lying flat
4. (row 1, column 4) row of three round bales
5. (row 2, column 1) large haystack
6. (row 2, column 2) wheat sheaves standing together
7. (row 2, column 3) pumpkin patch
8. (row 2, column 4) broken wagon
9. (row 3, column 1) abandoned plough
10. (row 3, column 2) water pump with a trough
11. (row 3, column 3) windmill seen from above, sails lying flat over a round roof
12. (row 3, column 4) broken windmill with two sails
13. (row 4, column 1) scarecrow with arms spread, seen from above
14. (row 4, column 2) dried-out well
15. (row 4, column 3) pile of old timber
16. (row 4, column 4) tumbleweed and dry bushes
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## element-duskwood-domy.png

```
One square image with a grid of 3 x 3 equal tiles, no gaps, no frames, no grid lines, each object alone and centred in its tile.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Style: a gloomy haunted forest village at dusk. Muted grey palette, hardly any colour, no fresh green. Very dark slate and black wooden shingles, steep sharp ridges, moss, iron details.
Draw 9 objects, reading left to right, top to bottom:
1. (row 1, column 1) narrow house with a steep dark roof
2. (row 1, column 2) L-shaped dark house
3. (row 1, column 3) large dark townhouse with several gables
4. (row 2, column 1) house with boarded-up roof windows
5. (row 2, column 2) house with a half-collapsed roof
6. (row 2, column 3) small black-shingled cottage
7. (row 3, column 1) dark inn with a paved yard
8. (row 3, column 2) dark chapel
9. (row 3, column 3) house overgrown with dead ivy
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## element-duskwood-detale.png

```
One square image with a grid of 4 x 4 equal tiles, no gaps, no frames, no grid lines, each object alone and centred in its tile.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Objects of a gloomy haunted forest at dusk, muted grey palette, hardly any colour. Lanterns glow warm orange.
Draw 16 objects, reading left to right, top to bottom:
1. (row 1, column 1) street lantern on a post, its glowing glass seen from above
2. (row 1, column 2) double-armed street lantern
3. (row 1, column 3) lantern hanging on a short chain between two posts
4. (row 1, column 4) iron brazier with embers
5. (row 2, column 1) straight segment of spiked iron cemetery fence
6. (row 2, column 2) corner of the iron fence
7. (row 2, column 3) closed iron cemetery gate
8. (row 2, column 4) row of old leaning gravestones
9. (row 3, column 1) stone sarcophagus lid
10. (row 3, column 2) small mausoleum roof
11. (row 3, column 3) open grave with a heap of earth
12. (row 3, column 4) gnarled black dead tree crown
13. (row 4, column 1) thick patch of cobwebs
14. (row 4, column 2) wooden gallows platform
15. (row 4, column 3) pile of bones
16. (row 4, column 4) ring of pale mushrooms
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_stormwind_harbor.png (Stormwind Harbor)

```
One single landmark for a game map, centred, filling about 90% of the image: a great stone harbour quay with two long piers, cranes seen from above, warehouses with blue roofs.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_valley_of_heroes.png (Valley of Heroes)

```
One single landmark for a game map, centred, filling about 90% of the image: a wide white stone bridge over water with five large hero statues on square plinths along its sides.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_abbey.png (Northshire Abbey)

```
One single landmark for a game map, centred, filling about 90% of the image: a large white stone abbey with blue-grey roofs, a cloister garden and a round bell tower.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_goldshire.png (Goldshire: gospoda)

```
One single landmark for a game map, centred, filling about 90% of the image: a large welcoming village inn with a golden lion weathervane, a paved yard with tables and a stable wing.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_tower_of_azora.png (Tower of Azora)

```
One single landmark for a game map, centred, filling about 90% of the image: a lone wizard tower seen from above: a round roof with a glowing arcane orb, stone terrace with rune circle.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_darkmoon_faire.png (Darkmoon Faire)

```
One single landmark for a game map, centred, filling about 90% of the image: a travelling night fair: a big striped round tent in purple-blue and red, smaller tents, wagons and stalls around it.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_eastvale_logging_camp.png (Eastvale Logging Camp)

```
One single landmark for a game map, centred, filling about 90% of the image: a logging camp with a long sawmill roof, huge stacks of logs, stumps and a timber crane.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_thunder_falls.png (Thunder Falls)

```
One single landmark for a game map, centred, filling about 90% of the image: a waterfall pouring over rocks into a round pool, with a small wooden bridge.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_stone_cairn_lake.png (Stone Cairn Lake)

```
One single landmark for a game map, centred, filling about 90% of the image: an ancient ring of stacked stone cairns on a small rocky island.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_heroes_vigil.png (Heroes' Vigil)

```
One single landmark for a game map, centred, filling about 90% of the image: a memorial shrine: a circular stone terrace with a central eternal flame and banners lying along its rim.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_ridgepoint_tower.png (Ridgepoint Tower)

```
One single landmark for a game map, centred, filling about 90% of the image: a square stone watchtower top with a timber hoarding and a signal brazier on a rocky ridge.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_westbrook_garrison.png (Westbrook Garrison)

```
One single landmark for a game map, centred, filling about 90% of the image: a small fortified garrison: a palisade around a keep roof and a drill yard.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_sentinel_hill.png (Sentinel Hill)

```
One single landmark for a game map, centred, filling about 90% of the image: a hill fort: a stone keep on a hill ringed by a wall and palisade, militia tents.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_westfall_lighthouse.png (Westfall Lighthouse)

```
One single landmark for a game map, centred, filling about 90% of the image: a lighthouse seen from above: round lantern room with a bright lamp, keeper cottage, rocks and surf.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_moonbrook.png (Moonbrook)

```
One single landmark for a game map, centred, filling about 90% of the image: an abandoned town hall with a damaged roof above the hidden timber entrance of a deep mine, barricades around.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_raging_chasm.png (The Raging Chasm)

```
One single landmark for a game map, centred, filling about 90% of the image: a huge dark crack in dry earth with broken cliffs and swirling dust.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_dagger_hills.png (The Dagger Hills)

```
One single landmark for a game map, centred, filling about 90% of the image: an outlaw camp among sharp rocks: patched tents, red cloth, crates of loot, a campfire.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_mortwakes_tower.png (Mortwake's Tower)

```
One single landmark for a game map, centred, filling about 90% of the image: a ruined round tower, open top with broken floor visible, fallen stones around.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_demonts_place.png (Demont's Place)

```
One single landmark for a game map, centred, filling about 90% of the image: the burnt ruin of a large farmhouse: charred beams, broken chimney top, overgrown yard.
Colours of the land are yellow, ochre and straw, never green.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_darkshire.png (Darkshire: ratusz)

```
One single landmark for a game map, centred, filling about 90% of the image: a dark stone town hall with a steep black roof, a clock tower roof and glowing lanterns around its square.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_raven_hill.png (Raven Hill)

```
One single landmark for a game map, centred, filling about 90% of the image: a half-abandoned dark chapel and ruined houses around a dry fountain, ravens on the roofs.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_raven_cemetery.png (Raven Hill Cemetery)

```
One single landmark for a game map, centred, filling about 90% of the image: a large old cemetery with rows of graves, a great crypt roof and an iron fence.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_tranquil_gardens.png (Tranquil Gardens)

```
One single landmark for a game map, centred, filling about 90% of the image: a walled garden cemetery with a small chapel roof, overgrown paths and mist.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_manor_mistmantle.png (Manor Mistmantle)

```
One single landmark for a game map, centred, filling about 90% of the image: a ruined noble manor with collapsed wings, black roofs and a wild overgrown garden.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_twilight_grove.png (Twilight Grove)

```
One single landmark for a game map, centred, filling about 90% of the image: a sacred clearing with a colossal ancient tree crown and a glowing green pool ringed by standing stones.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_vulgol_ogre_mound.png (Vul'Gol Ogre Mound)

```
One single landmark for a game map, centred, filling about 90% of the image: an ogre lair: a huge earthen mound with a cave mouth seen from above, bone piles, crude hide tents and a bonfire.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```

## s_forlorn_rowe.png (Forlorn Rowe)

```
One single landmark for a game map, centred, filling about 90% of the image: a row of ruined roofless houses with cobwebs and a sunken crypt.
Muted grey, gloomy palette, hardly any colour, no fresh green; warm lantern light only.
CAMERA (the most important rule): orthographic view from directly above, 90 degrees, like a drone photo used as a game map. NOT isometric, NOT three-quarter. No facade, wall, door or window visible; a building is only its roof, a tower is only its roof cap or top platform. Nothing stands up towards the viewer. The attached element-domy-L-i-T.png shows the correct camera angle.
Highly detailed hand-painted fantasy strategy game map art, matching the attached map painting. Perfectly flat pure magenta background (#FF00FF), no magenta or pink on the objects, no cast shadows on the background, no people, no text, no numbers, no logos. Your own original design; do not imitate any existing game, film or franchise. Largest square PNG you can make.
```
