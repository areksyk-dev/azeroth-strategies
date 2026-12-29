# Elementy do składania map 2D

Gra ma składać mapy okolic z gotowych, malowanych elementów: domów, drzew, skał, płotów, drobiazgów i tekstur ziemi. Drogi i układ bierze z danych gry. Mapa ma być bardzo szczegółowa, a domy, drzewa i podwórka nie mogą się powtarzać.

Razem 69 obrazów: 53 arkusze (548 elementów) i 16 tekstur ziemi. Jeden blok to jeden obraz.

**Część arkuszy trzeba poprawić: [21-poprawki-map.md](21-poprawki-map.md).**

## Instrukcja dla ChatGPT

1. Do każdego promptu dołącz wzór stylu i szczegółowości: `docs/grafiki/wzory/goldshire-szczegoly.jpg`. Kolory dopasuj też do `public/maps2d/s_goldshire/map.webp`.
2. Widok ma być prosto z góry. Jeśli widać ściany budynków od przodu, popraw obraz.
3. Tło arkuszy to gładka magenta (#FF00FF), bez cieni. Po tym kolorze program wytnie elementy.
4. Kwadrat w największym rozmiarze, jaki możesz (najlepiej 2048 x 2048), format PNG.
5. Elementy w jednym arkuszu muszą się wyraźnie różnić kształtem, rozmiarem i detalami.
6. Arkusze zapisz jako `art-inbox/arkusze/element-<nazwa>.png`, tekstury jako `art-inbox/20-elementy-map/tekstura-<nazwa>.png`.
7. Po każdym obrazie odhacz go w tabeli niżej.
8. Zacznij od `element-domy-male`, `element-deby` i `element-ploty-drewniane`, potem idź w kolejności tabeli.

## Lista

| Zrobione | Obraz | Dział | Elementów |
|---|---|---|---|
| [x] | `element-domy-male.png` | Domy | 9 |
| [x] | `element-domy-srednie.png` | Domy | 9 |
| [x] | `element-domy-L-i-T.png` | Domy | 9 |
| [x] | `element-domy-nietypowe.png` | Domy | 9 |
| [x] | `element-domy-z-podworkiem.png` | Domy | 4 |
| [x] | `element-szopy-i-przybudowki.png` | Domy | 16 |
| [x] | `element-karczmy.png` | Duże budynki | 4 |
| [x] | `element-rzemioslo.png` | Duże budynki | 9 |
| [x] | `element-swiatynie-i-urzedy.png` | Duże budynki | 4 |
| [x] | `element-gospodarcze.png` | Duże budynki | 4 |
| [x] | `element-wojskowe.png` | Duże budynki | 4 |
| [x] | `element-mury-obronne.png` | Duże budynki | 9 |
| [x] | `element-deby.png` | Drzewa | 9 |
| [x] | `element-liscaste.png` | Drzewa | 9 |
| [x] | `element-iglaste.png` | Drzewa | 9 |
| [x] | `element-owocowe-i-kwitnace.png` | Drzewa | 9 |
| [x] | `element-specjalne.png` | Drzewa | 9 |
| [x] | `element-mlode-drzewka.png` | Drzewa | 16 |
| [x] | `element-kepy.png` | Drzewa | 9 |
| [x] | `element-laski.png` | Drzewa | 4 |
| [x] | `element-skraj-lasu.png` | Drzewa | 4 |
| [x] | `element-krzewy.png` | Krzewy i runo | 16 |
| [x] | `element-trawy-i-kwiaty.png` | Krzewy i runo | 16 |
| [x] | `element-lesne-drobiazgi.png` | Krzewy i runo | 16 |
| [x] | `element-glazy.png` | Skały i wzgórza | 9 |
| [x] | `element-skarpy.png` | Skały i wzgórza | 9 |
| [x] | `element-wzgorza.png` | Skały i wzgórza | 4 |
| [x] | `element-brzegi.png` | Woda | 16 |
| [x] | `element-rosliny-wodne.png` | Woda | 16 |
| [x] | `element-pomosty-i-lodzie.png` | Woda | 9 |
| [x] | `element-mosty-i-strumienie.png` | Woda | 9 |
| [x] | `element-ploty-drewniane.png` | Płoty, bramy, mury ogrodowe | 16 |
| [x] | `element-murki-i-zywoploty.png` | Płoty, bramy, mury ogrodowe | 16 |
| [x] | `element-bramy.png` | Płoty, bramy, mury ogrodowe | 16 |
| [x] | `element-stragany.png` | Targ, towary, podwórka | 9 |
| [x] | `element-skrzynie-beczki-worki.png` | Targ, towary, podwórka | 16 |
| [x] | `element-wozy.png` | Targ, towary, podwórka | 9 |
| [x] | `element-narzedzia-i-prace.png` | Targ, towary, podwórka | 16 |
| [x] | `element-studnie-i-ozdoby.png` | Targ, towary, podwórka | 9 |
| [x] | `element-drobne-miejskie.png` | Targ, towary, podwórka | 16 |
| [x] | `element-oboz.png` | Targ, towary, podwórka | 16 |
| [x] | `element-zwierzeta.png` | Targ, towary, podwórka | 16 |
| [x] | `element-cale-gospodarstwa.png` | Farmy | 4 |
| [x] | `element-domy-i-stodoly-farm.png` | Farmy | 9 |
| [x] | `element-zagrody.png` | Farmy | 9 |
| [x] | `element-sprzet-rolny.png` | Farmy | 16 |
| [x] | `element-ogrodki.png` | Pola i ogrody | 9 |
| [x] | `element-pola.png` | Pola i ogrody | 9 |
| [x] | `element-sady-i-siano.png` | Pola i ogrody | 4 |
| [x] | `element-siano-i-strachy.png` | Pola i ogrody | 16 |
| [x] | `element-pola-duze.png` | Pola i ogrody | 4 |
| [x] | `element-uprawy.png` | Pola i ogrody | 9 |
| [x] | `element-miedze-i-drogi-polne.png` | Pola i ogrody | 16 |
| [x] | `tekstura-trawa-soczysta.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-trawa-sucha.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-trawa-kwietna.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-sciolka-lisciasta.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-sciolka-iglasta.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-droga-ubita.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-droga-blotnista.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-podworko.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-bruk-okragly.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-bruk-plyty.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-woda-plytka.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-woda-gleboka.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-piasek.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-skala.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-pole-zaorane.png` | Tekstury ziemi | 1 |
| [x] | `tekstura-pole-pszenica.png` | Tekstury ziemi | 1 |

## Domy

### element-domy-male.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses. Every one must differ clearly in outline, size, roof material, roof colour and details (chimneys, dormers, porches, moss, patches, woodwork). No two may be a plain rectangle with the same roof.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) tiny one-room hut with a thatched hip roof
2. (row 1, column 2) narrow cottage with a steep brown shingle roof and a stone chimney
3. (row 1, column 3) square cottage with a pyramid slate roof
4. (row 2, column 1) small cottage with a porch roof over the door
5. (row 2, column 2) cottage with a lean-to woodshed on one side
6. (row 2, column 3) crooked old cottage with a sagging mossy roof
7. (row 3, column 1) cottage with a rounded thatched roof
8. (row 3, column 2) small house with two offset roof sections
9. (row 3, column 3) fisherman's hut with a patched roof and nets hung to dry
```

### element-domy-srednie.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses. Every one must differ clearly in outline, size, roof material, roof colour and details (chimneys, dormers, porches, moss, patches, woodwork). No two may be a plain rectangle with the same roof.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) long house with a blue slate roof and two chimneys
2. (row 1, column 2) half-timbered house with a jettied gable wing
3. (row 1, column 3) house with a cross gable and two dormers
4. (row 2, column 1) house with a red clay tile roof and a small annex
5. (row 2, column 2) thatched longhouse with rounded ends
6. (row 2, column 3) house with an outside staircase and balcony roof
7. (row 3, column 1) house with three roofs of different heights
8. (row 3, column 2) house with a half-hip roof and a herb drying rack
9. (row 3, column 3) merchant house with a green-grey slate roof and ornate ridge
```

### element-domy-L-i-T.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses. Every one must differ clearly in outline, size, roof material, roof colour and details (chimneys, dormers, porches, moss, patches, woodwork). No two may be a plain rectangle with the same roof.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) L-shaped house with a blue slate roof
2. (row 1, column 2) L-shaped thatched farmhouse
3. (row 1, column 3) T-shaped house with a brown shingle roof
4. (row 2, column 1) T-shaped house with a round corner turret
5. (row 2, column 2) U-shaped house around a tiny herb garden
6. (row 2, column 3) stepped zigzag house with three wings
7. (row 3, column 1) L-shaped house with a covered wooden gallery
8. (row 3, column 2) cross-shaped house with a central chimney
9. (row 3, column 3) L-shaped house joined to a small barn
```

### element-domy-nietypowe.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses. Every one must differ clearly in outline, size, roof material, roof colour and details (chimneys, dormers, porches, moss, patches, woodwork). No two may be a plain rectangle with the same roof.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) round stone tower house with a conical roof
2. (row 1, column 2) octagonal house with a shingle roof
3. (row 1, column 3) narrow tall townhouse with a very steep roof
4. (row 2, column 1) twin houses joined by a covered passage
5. (row 2, column 2) house built against a large boulder
6. (row 2, column 3) old stone house with a partly collapsed roof
7. (row 3, column 1) cottage with a turf grass roof
8. (row 3, column 2) hunter's lodge with hides stretched outside
9. (row 3, column 3) wizard's crooked cottage with a small round tower
```

### element-domy-z-podworkiem.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses. Every one must differ clearly in outline, size, roof material, roof colour and details (chimneys, dormers, porches, moss, patches, woodwork). No two may be a plain rectangle with the same roof. Each tile is one complete homestead with many small details.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) farmstead: house, shed and woodpile inside a wooden fence with a gate
2. (row 1, column 2) rich house with a walled flower garden and a stone path
3. (row 2, column 1) craftsman's house with a cluttered work yard, barrels and timber
4. (row 2, column 2) poor hut with a chicken run, washing line and a tiny vegetable patch
```

### element-szopy-i-przybudowki.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) plank shed
2. (row 1, column 2) tool shed with an open front
3. (row 1, column 3) woodshed full of logs
4. (row 1, column 4) chicken coop
5. (row 2, column 1) pigsty with a muddy pen
6. (row 2, column 2) small granary on stilts
7. (row 2, column 3) storehouse with a double door roof hatch
8. (row 2, column 4) root cellar with a grass mound
9. (row 3, column 1) outhouse
10. (row 3, column 2) dog kennel and yard
11. (row 3, column 3) open cart shelter
12. (row 3, column 4) smokehouse
13. (row 4, column 1) small stable for one horse
14. (row 4, column 2) dovecote
15. (row 4, column 3) well house with a little roof
16. (row 4, column 4) lean-to with stacked sacks
```


## Duże budynki

### element-karczmy.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings, rich in small details: chimneys, dormers, sheds, barrels, signs, stone paving close to the walls.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large village inn with several roof wings, chimneys and a beer yard with tables
2. (row 1, column 2) tavern with a red tile roof and barrels by the door
3. (row 2, column 1) roadside coaching inn around a courtyard with a stable
4. (row 2, column 2) small alehouse with an outdoor bench area
```

### element-rzemioslo.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings, rich in small details: chimneys, dormers, sheds, barrels, signs, stone paving close to the walls.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) blacksmith with an open forge, anvil and coal pile
2. (row 1, column 2) carpenter's workshop with sawn planks and a saw bench
3. (row 1, column 3) tannery with hide racks and vats
4. (row 2, column 1) bakery with a domed outdoor oven
5. (row 2, column 2) weaver and dyer with coloured cloth and dye tubs
6. (row 2, column 3) potter with a kiln and rows of pots
7. (row 3, column 1) brewery with copper vats and barrels
8. (row 3, column 2) butcher with a meat smoking rack
9. (row 3, column 3) stonemason yard with cut blocks
```

### element-swiatynie-i-urzedy.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings, rich in small details: chimneys, dormers, sheds, barrels, signs, stone paving close to the walls.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) village chapel with a cross-shaped slate roof, round tower and tiny graveyard
2. (row 1, column 2) larger church with a nave, apse and bell tower
3. (row 2, column 1) town hall with a steep blue roof and clock turret
4. (row 2, column 2) library or mage school with a round observatory dome
```

### element-gospodarcze.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings, rich in small details: chimneys, dormers, sheds, barrels, signs, stone paving close to the walls.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large thatched barn with an open door yard and hay
2. (row 1, column 2) windmill with four sails seen from above
3. (row 2, column 1) watermill with a wooden water wheel and mill race
4. (row 2, column 2) long stable block with a fenced paddock
```

### element-wojskowe.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings, rich in small details: chimneys, dormers, sheds, barrels, signs, stone paving close to the walls. Banners are plain blue with no emblems.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) barracks with a training yard, dummies and weapon racks
2. (row 1, column 2) square stone guard tower with a wooden hoarding roof
3. (row 2, column 1) gatehouse with two round towers and a passage
4. (row 2, column 2) small fortified manor with a walled courtyard
```

### element-mury-obronne.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) straight stone wall segment, horizontal
2. (row 1, column 2) wall corner
3. (row 1, column 3) round wall tower
4. (row 2, column 1) wooden palisade segment, horizontal
5. (row 2, column 2) palisade corner
6. (row 2, column 3) wooden watchtower with a roof
7. (row 3, column 1) wooden palisade gate, closed
8. (row 3, column 2) stone arch gate
9. (row 3, column 3) ruined wall segment
```


## Drzewa

### element-deby.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) huge ancient oak
2. (row 1, column 2) round dense oak
3. (row 1, column 3) oak with an irregular lobed crown
4. (row 2, column 1) oak with a dead branch sticking out
5. (row 2, column 2) twin-trunk oak
6. (row 2, column 3) young oak
7. (row 3, column 1) dark summer oak
8. (row 3, column 2) light yellow-green oak
9. (row 3, column 3) wind-swept oak leaning to one side
```

### element-liscaste.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) beech with a light crown
2. (row 1, column 2) ash with an airy crown
3. (row 1, column 3) linden with a dense round crown
4. (row 2, column 1) birch with small yellow-green leaves
5. (row 2, column 2) group of 3 slim birches
6. (row 2, column 3) aspen
7. (row 3, column 1) willow with long drooping branches
8. (row 3, column 2) maple with broad leaves
9. (row 3, column 3) poplar, small narrow crown
```

### element-iglaste.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) tall pine
2. (row 1, column 2) spruce with star-shaped layers
3. (row 1, column 3) young spruce
4. (row 2, column 1) old fir
5. (row 2, column 2) crooked mountain pine
6. (row 2, column 3) cedar with flat layers
7. (row 3, column 1) juniper
8. (row 3, column 2) larch with pale soft needles
9. (row 3, column 3) cluster of 3 young conifers
```

### element-owocowe-i-kwitnace.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) apple tree with red fruit
2. (row 1, column 2) pear tree with yellow fruit
3. (row 1, column 3) plum tree
4. (row 2, column 1) cherry tree with red fruit
5. (row 2, column 2) white blossoming tree
6. (row 2, column 3) pink blossoming tree
7. (row 3, column 1) walnut tree
8. (row 3, column 2) pruned orchard tree
9. (row 3, column 3) rowan with orange berries
```

### element-specjalne.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) bare dead tree
2. (row 1, column 2) half-dead tree with sparse leaves
3. (row 1, column 3) hollow old trunk with a few branches
4. (row 2, column 1) moss-draped old tree
5. (row 2, column 2) tree with autumn yellow leaves
6. (row 2, column 3) tree with autumn rusty leaves
7. (row 3, column 1) ivy-covered tree
8. (row 3, column 2) fallen uprooted tree with roots showing
9. (row 3, column 3) giant lone landmark tree with a wide crown
```

### element-mlode-drzewka.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown seen from above with a crisp leafy edge, small gaps and visible clusters of leaves. No ground under it.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) sapling oak
2. (row 1, column 2) sapling birch
3. (row 1, column 3) sapling spruce
4. (row 1, column 4) sapling pine
5. (row 2, column 1) thin young beech
6. (row 2, column 2) small wild apple
7. (row 2, column 3) bent young willow
8. (row 2, column 4) two tiny firs
9. (row 3, column 1) dry sapling
10. (row 3, column 2) small round tree
11. (row 3, column 3) small dark tree
12. (row 3, column 4) small yellow tree
13. (row 4, column 1) coppiced stump with shoots
14. (row 4, column 2) small tree with a support stake
15. (row 4, column 3) tiny hawthorn
16. (row 4, column 4) young cypress
```

### element-kepy.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Groups of merged tree crowns with a very uneven leafy outline, several species and sizes mixed, small dark gaps between crowns. No ground under them.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) 3 oaks
2. (row 1, column 2) 5 mixed broadleaf trees
3. (row 1, column 3) grove of birches
4. (row 2, column 1) clump of pines
5. (row 2, column 2) clump of spruces and firs
6. (row 2, column 3) broadleaf and conifer mix
7. (row 3, column 1) grove with one dead tree
8. (row 3, column 2) loose scattered grove with gaps
9. (row 3, column 3) dense round grove
```

### element-laski.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Groups of merged tree crowns with a very uneven leafy outline, several species and sizes mixed, small dark gaps between crowns. No ground under them.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large irregular broadleaf forest patch
2. (row 1, column 2) large conifer forest patch
3. (row 2, column 1) large mixed forest patch with a small clearing inside
4. (row 2, column 2) large old forest patch with huge crowns
```

### element-skraj-lasu.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Groups of merged tree crowns with a very uneven leafy outline, several species and sizes mixed, small dark gaps between crowns. No ground under them.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) long wavy strip of forest edge, horizontal
2. (row 1, column 2) long thin windbreak row of trees, horizontal
3. (row 2, column 1) crescent-shaped forest edge
4. (row 2, column 2) forest corner, L-shaped
```


## Krzewy i runo

### element-krzewy.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) round bush
2. (row 1, column 2) wide low bush
3. (row 1, column 3) hazel thicket
4. (row 1, column 4) bramble with blackberries
5. (row 2, column 1) raspberry bush
6. (row 2, column 2) blueberry patch
7. (row 2, column 3) bush with white flowers
8. (row 2, column 4) bush with yellow flowers
9. (row 3, column 1) lilac bush
10. (row 3, column 2) wild rose bush
11. (row 3, column 3) elder with white clusters
12. (row 3, column 4) holly
13. (row 4, column 1) dry brown bush
14. (row 4, column 2) dark yew
15. (row 4, column 3) trimmed garden bush
16. (row 4, column 4) thorny scrub
```

### element-trawy-i-kwiaty.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) tall grass tuft
2. (row 1, column 2) dry grass tuft
3. (row 1, column 3) fern patch
4. (row 1, column 4) large fern clump
5. (row 2, column 1) white daisies patch
6. (row 2, column 2) yellow flowers patch
7. (row 2, column 3) red poppies patch
8. (row 2, column 4) blue cornflowers patch
9. (row 3, column 1) purple lavender patch
10. (row 3, column 2) mixed meadow flowers
11. (row 3, column 3) clover patch
12. (row 3, column 4) nettles
13. (row 4, column 1) thistles
14. (row 4, column 2) burdock with big leaves
15. (row 4, column 3) herb patch
16. (row 4, column 4) ivy ground cover
```

### element-lesne-drobiazgi.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) tree stump
2. (row 1, column 2) mossy old stump
3. (row 1, column 3) fallen log
4. (row 1, column 4) hollow log with moss
5. (row 2, column 1) pile of branches
6. (row 2, column 2) cut logs stack in the forest
7. (row 2, column 3) red mushrooms cluster
8. (row 2, column 4) brown mushrooms ring
9. (row 3, column 1) exposed roots
10. (row 3, column 2) leaf litter pile
11. (row 3, column 3) anthill
12. (row 3, column 4) small mossy stones
13. (row 4, column 1) animal bones
14. (row 4, column 2) broken wagon wheel in grass
15. (row 4, column 3) old stump with an axe
16. (row 4, column 4) molehills
```


## Skały i wzgórza

### element-glazy.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large mossy boulder
2. (row 1, column 2) group of 3 boulders
3. (row 1, column 3) flat rock slab with grass in cracks
4. (row 2, column 1) pile of broken stones
5. (row 2, column 2) tall standing rock
6. (row 2, column 3) ring of small stones
7. (row 3, column 1) rock with a small bush on top
8. (row 3, column 2) scattered pebbles patch
9. (row 3, column 3) split boulder
```

### element-skarpy.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) straight low rocky cliff, the drop facing down the image
2. (row 1, column 2) curved cliff, outer bend
3. (row 1, column 3) curved cliff, inner bend
4. (row 2, column 1) end of a cliff fading into the ground
5. (row 2, column 2) high layered cliff
6. (row 2, column 3) cliff with vines and bushes
7. (row 3, column 1) narrow path cut through rock
8. (row 3, column 2) cave entrance in a cliff
9. (row 3, column 3) mine entrance with wooden supports and a cart track
```

### element-wzgorza.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large rocky outcrop with grass ledges
2. (row 1, column 2) steep rocky hill top with a few pines
3. (row 2, column 1) long rocky ridge, horizontal
4. (row 2, column 2) small quarry with cut stone steps
```


## Woda

### element-brzegi.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) row of wet shore stones
2. (row 1, column 2) curved row of shore stones
3. (row 1, column 3) large boulder half in water
4. (row 1, column 4) pebble beach patch
5. (row 2, column 1) sandy spit
6. (row 2, column 2) muddy bank with roots
7. (row 2, column 3) grassy overhanging bank, horizontal
8. (row 2, column 4) curved grassy bank
9. (row 3, column 1) rocky shore segment
10. (row 3, column 2) shore corner
11. (row 3, column 3) stones in shallow water
12. (row 3, column 4) small rocky islet
13. (row 4, column 1) islet with a bush
14. (row 4, column 2) submerged log
15. (row 4, column 3) driftwood
16. (row 4, column 4) stepping stones
```

### element-rosliny-wodne.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) clump of reeds
2. (row 1, column 2) long strip of reeds
3. (row 1, column 3) cattails
4. (row 1, column 4) water lilies
5. (row 2, column 1) water lilies with white flowers
6. (row 2, column 2) water lilies with yellow flowers
7. (row 2, column 3) duckweed patch
8. (row 2, column 4) underwater weeds
9. (row 3, column 1) rushes
10. (row 3, column 2) marsh grass tussock
11. (row 3, column 3) flowering iris
12. (row 3, column 4) reeds with a duck nest
13. (row 4, column 1) three ducks on water
14. (row 4, column 2) two swans
15. (row 4, column 3) leaping fish ripple
16. (row 4, column 4) water ripple rings
```

### element-pomosty-i-lodzie.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) straight wooden pier
2. (row 1, column 2) L-shaped pier
3. (row 1, column 3) short jetty with posts and rope
4. (row 2, column 1) rowing boat
5. (row 2, column 2) fishing boat with nets
6. (row 2, column 3) flat cargo barge
7. (row 3, column 1) fish drying racks
8. (row 3, column 2) boathouse roof with a slipway
9. (row 3, column 3) fish traps and baskets on planks
```

### element-mosty-i-strumienie.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) wooden footbridge, horizontal
2. (row 1, column 2) stone arch bridge, horizontal
3. (row 1, column 3) wide wooden cart bridge, horizontal
4. (row 2, column 1) broken old bridge
5. (row 2, column 2) ford with flat stones
6. (row 2, column 3) small waterfall
7. (row 3, column 1) straight narrow stream segment
8. (row 3, column 2) bending stream segment
9. (row 3, column 3) spring pool among rocks
```


## Płoty, bramy, mury ogrodowe

### element-ploty-drewniane.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Every segment runs exactly horizontally across the tile and ends cleanly on both sides so segments can be joined.
Draw 16 map objects, reading left to right, top to bottom:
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
```

### element-murki-i-zywoploty.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Every segment runs exactly horizontally across the tile and ends cleanly on both sides so segments can be joined.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) low dry stone wall
2. (row 1, column 2) mossy stone wall
3. (row 1, column 3) crumbling stone wall
4. (row 1, column 4) mortared wall with cap stones
5. (row 2, column 1) brick-topped garden wall
6. (row 2, column 2) trimmed hedge
7. (row 2, column 3) wild hedgerow
8. (row 2, column 4) flowering hedge
9. (row 3, column 1) vine trellis
10. (row 3, column 2) log barrier
11. (row 3, column 3) rope and post fence
12. (row 3, column 4) wall corner
13. (row 4, column 1) hedge corner
14. (row 4, column 2) short wall piece
15. (row 4, column 3) stone pillar
16. (row 4, column 4) iron railing
```

### element-bramy.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Every segment runs exactly horizontally across the tile and ends cleanly on both sides so segments can be joined.
Draw 16 map objects, reading left to right, top to bottom:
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
```


## Targ, towary, podwórka

### element-stragany.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) stall with a red striped awning and vegetables
2. (row 1, column 2) stall with a blue awning and fish
3. (row 1, column 3) stall with a cream awning and bread
4. (row 2, column 1) stall with a green awning and fruit
5. (row 2, column 2) pottery stall
6. (row 2, column 3) cloth merchant stall with coloured rolls
7. (row 3, column 1) weapon and tool stall
8. (row 3, column 2) herb and potion stall
9. (row 3, column 3) large market tent with several tables
```

### element-skrzynie-beczki-worki.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) single crate
2. (row 1, column 2) stack of crates
3. (row 1, column 3) open crate with apples
4. (row 1, column 4) open crate with fish
5. (row 2, column 1) single barrel
6. (row 2, column 2) stack of barrels
7. (row 2, column 3) barrel rack with casks
8. (row 2, column 4) open water barrel
9. (row 3, column 1) single sack
10. (row 3, column 2) pile of grain sacks
11. (row 3, column 3) baskets of vegetables
12. (row 3, column 4) amphorae and jars
13. (row 4, column 1) bundles of cloth
14. (row 4, column 2) chest with iron bands
15. (row 4, column 3) hay bales
16. (row 4, column 4) pile of goods under a tarp
```

### element-wozy.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) empty hand cart
2. (row 1, column 2) hay cart
3. (row 1, column 3) covered wagon
4. (row 2, column 1) merchant wagon full of goods
5. (row 2, column 2) log wagon
6. (row 2, column 3) wheelbarrow
7. (row 3, column 1) broken cart with a lost wheel
8. (row 3, column 2) cart with barrels
9. (row 3, column 3) noble carriage
```

### element-narzedzia-i-prace.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) woodpile
2. (row 1, column 2) chopping block with axe
3. (row 1, column 3) saw horse with a log
4. (row 1, column 4) anvil and tools
5. (row 2, column 1) grindstone
6. (row 2, column 2) loom frame
7. (row 2, column 3) dye tubs
8. (row 2, column 4) washing line with clothes
9. (row 3, column 1) wash tub and bucket
10. (row 3, column 2) butter churn and milk cans
11. (row 3, column 3) ladder lying on the ground
12. (row 3, column 4) pile of roof shingles
13. (row 4, column 1) pile of cut stone
14. (row 4, column 2) timber planks stack
15. (row 4, column 3) pitchforks and rakes
16. (row 4, column 4) beehives
```

### element-studnie-i-ozdoby.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) round stone well with a winch
2. (row 1, column 2) well with a wooden roof
3. (row 1, column 3) round fountain with water
4. (row 2, column 1) water pump with a trough
5. (row 2, column 2) statue of a knight on a plinth
6. (row 2, column 3) obelisk monument
7. (row 3, column 1) wooden signpost with blank boards
8. (row 3, column 2) wayside shrine
9. (row 3, column 3) market cross on stone steps
```

### element-drobne-miejskie.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) wooden bench
2. (row 1, column 2) table with benches and mugs
3. (row 1, column 3) lantern post
4. (row 1, column 4) brazier
5. (row 2, column 1) notice board with blank papers
6. (row 2, column 2) hitching post
7. (row 2, column 3) water trough
8. (row 2, column 4) flower box
9. (row 3, column 1) flower pots
10. (row 3, column 2) plain blue banner on a pole
11. (row 3, column 3) stocks
12. (row 3, column 4) milestone
13. (row 4, column 1) small gravestones group
14. (row 4, column 2) rain barrel
15. (row 4, column 3) dog house
16. (row 4, column 4) pile of rubbish and broken pots
```

### element-oboz.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) small canvas tent
2. (row 1, column 2) large canvas tent
3. (row 1, column 3) striped command tent
4. (row 1, column 4) lean-to shelter
5. (row 2, column 1) campfire with logs
6. (row 2, column 2) cooking pot on a tripod
7. (row 2, column 3) ring of benches round a fire
8. (row 2, column 4) bedrolls
9. (row 3, column 1) weapon rack
10. (row 3, column 2) shield rack
11. (row 3, column 3) archery target
12. (row 3, column 4) training dummy
13. (row 4, column 1) supply pile
14. (row 4, column 2) tied horse post
15. (row 4, column 3) rolled tent and poles
16. (row 4, column 4) burnt-out campfire
```

### element-zwierzeta.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Animals seen from straight above, calm poses.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) brown cow
2. (row 1, column 2) black and white cow
3. (row 1, column 3) brown horse
4. (row 1, column 4) white horse
5. (row 2, column 1) two sheep
6. (row 2, column 2) small flock of sheep
7. (row 2, column 3) two pigs
8. (row 2, column 4) goat
9. (row 3, column 1) chickens
10. (row 3, column 2) geese
11. (row 3, column 3) sleeping dog
12. (row 3, column 4) cat
13. (row 4, column 1) donkey with packs
14. (row 4, column 2) ox
15. (row 4, column 3) deer
16. (row 4, column 4) rabbits
```


## Farmy

### element-cale-gospodarstwa.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval farm buildings and yards, rich in small details: straw, mud tracks, tools, troughs, sacks, woodwork. Each tile is one complete farmstead with many small details.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) wheat farm: thatched farmhouse, large barn, threshing floor and hay stacks inside a fence
2. (row 1, column 2) dairy farm: farmhouse, cowshed and a paddock with cows and troughs
3. (row 2, column 1) pig and poultry farm: small house, muddy pens, coop and feed sacks
4. (row 2, column 2) fruit farm: cottage, cider press, crates of apples and a few fruit trees
```

### element-domy-i-stodoly-farm.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval farm buildings and yards, rich in small details: straw, mud tracks, tools, troughs, sacks, woodwork.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) thatched farmhouse with a porch
2. (row 1, column 2) long farmhouse with an attached cowshed
3. (row 1, column 3) L-shaped farmhouse with a yard
4. (row 2, column 1) large barn with open doors and straw
5. (row 2, column 2) small barn with a patched roof
6. (row 2, column 3) round-ended thatched barn
7. (row 3, column 1) hayloft building with an outside ladder
8. (row 3, column 2) open-sided hay shelter
9. (row 3, column 3) granary with a shingle roof
```

### element-zagrody.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval farm buildings and yards, rich in small details: straw, mud tracks, tools, troughs, sacks, woodwork.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) cow paddock with a trough
2. (row 1, column 2) sheep fold with a low stone wall
3. (row 1, column 3) pigsty with mud and a shelter
4. (row 2, column 1) chicken run with a coop
5. (row 2, column 2) goose pen with a small pond
6. (row 2, column 3) horse paddock with jumps of hay
7. (row 3, column 1) empty cattle pen with trampled earth
8. (row 3, column 2) rabbit hutches in a row
9. (row 3, column 3) bee yard with many hives inside a hedge
```

### element-sprzet-rolny.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval farm buildings and yards, rich in small details: straw, mud tracks, tools, troughs, sacks, woodwork.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) wooden plough
2. (row 1, column 2) harrow
3. (row 1, column 3) seed drill
4. (row 1, column 4) farm cart full of turnips
5. (row 2, column 1) cart with milk churns
6. (row 2, column 2) manure cart
7. (row 2, column 3) sheaf wagon
8. (row 2, column 4) feeding trough with hay
9. (row 3, column 1) water pump and stone trough
10. (row 3, column 2) cider press
11. (row 3, column 3) hand mill stones
12. (row 3, column 4) winnowing baskets
13. (row 4, column 1) sacks of flour
14. (row 4, column 2) egg baskets
15. (row 4, column 3) scythes and sickles on a bench
16. (row 4, column 4) stacked empty crates
```


## Pola i ogrody

### element-ogrodki.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) cabbage rows
2. (row 1, column 2) carrot and onion beds
3. (row 1, column 3) mixed vegetable beds with paths
4. (row 2, column 1) herb garden in geometric beds
5. (row 2, column 2) flower garden
6. (row 2, column 3) bean poles
7. (row 3, column 1) pumpkin patch
8. (row 3, column 2) raised beds with a watering can
9. (row 3, column 3) neglected overgrown garden
```

### element-pola.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Each field is an irregular four-sided plot with a soft ragged edge.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) ripe wheat field
2. (row 1, column 2) half-harvested wheat field
3. (row 1, column 3) green young crop rows
4. (row 2, column 1) freshly ploughed field
5. (row 2, column 2) potato rows
6. (row 2, column 3) corn field
7. (row 3, column 1) flax field with blue flowers
8. (row 3, column 2) stubble field with sheaves
9. (row 3, column 3) fallow field with weeds
```

### element-sady-i-siano.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) orchard of 9 fruit trees in rows
2. (row 1, column 2) vineyard rows on stakes
3. (row 2, column 1) hay meadow with several round haystacks
4. (row 2, column 2) fenced hop garden
```

### element-siano-i-strachy.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large round haystack
2. (row 1, column 2) small haystack
3. (row 1, column 3) conical hay rick on a pole
4. (row 1, column 4) wheat sheaves group
5. (row 2, column 1) rolled straw pile
6. (row 2, column 2) scarecrow
7. (row 2, column 3) bird net frame
8. (row 2, column 4) manure heap
9. (row 3, column 1) compost pile
10. (row 3, column 2) plough
11. (row 3, column 3) harrow
12. (row 3, column 4) seed drill cart
13. (row 4, column 1) irrigation ditch segment
14. (row 4, column 2) water barrel cart
15. (row 4, column 3) threshing floor
16. (row 4, column 4) drying rack with hay
```

### element-pola-duze.png

Siatka 2 x 2.

```
One square image at the largest size you can make, a grid of 2 x 2 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Each tile is one big irregular field with a soft ragged edge and small details along its borders.
Draw 4 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large ripe wheat field with a narrow track through it
2. (row 1, column 2) large ploughed field with a plough left at the end
3. (row 2, column 1) large patchwork of small vegetable strips
4. (row 2, column 2) large harvested field with many sheaves and a cart
```

### element-uprawy.png

Siatka 3 x 3.

```
One square image at the largest size you can make, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Each field is an irregular four-sided plot with a soft ragged edge.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) barley field
2. (row 1, column 2) oat field
3. (row 1, column 3) rye field
4. (row 2, column 1) turnip rows
5. (row 2, column 2) onion rows
6. (row 2, column 3) sunflower patch
7. (row 3, column 1) hemp field
8. (row 3, column 2) strawberry rows
9. (row 3, column 3) beet rows
```

### element-miedze-i-drogi-polne.png

Siatka 4 x 4.

```
One square image at the largest size you can make, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 85% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Strips run exactly horizontally across the tile so they can be joined.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) grassy field boundary strip, horizontal
2. (row 1, column 2) boundary strip with wild flowers, horizontal
3. (row 1, column 3) boundary with a row of stones, horizontal
4. (row 1, column 4) ditch with water, horizontal
5. (row 2, column 1) dirt cart track with two ruts, horizontal
6. (row 2, column 2) narrow footpath, horizontal
7. (row 2, column 3) small plank over a ditch
8. (row 2, column 4) boundary post
9. (row 3, column 1) low hurdle fence, horizontal
10. (row 3, column 2) hedge gap with a path
11. (row 3, column 3) pile of field stones
12. (row 3, column 4) lone resting bench under a small bush
13. (row 4, column 1) water barrel by a field
14. (row 4, column 2) tool stash on the grass
15. (row 4, column 3) basket and jug on a cloth
16. (row 4, column 4) small field shrine
```

## Tekstury ziemi

Każda to jeden obraz bez siatki i bez magenty.

### tekstura-trawa-soczysta.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: lush green meadow grass with tiny flowers and small stones
```

### tekstura-trawa-sucha.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: drier yellow-green grass with bare spots
```

### tekstura-trawa-kwietna.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: meadow dense with small white and yellow flowers
```

### tekstura-sciolka-lisciasta.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: broadleaf forest floor: moss, fallen leaves, roots, small plants
```

### tekstura-sciolka-iglasta.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: conifer forest floor: needles, cones, moss
```

### tekstura-droga-ubita.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: light brown packed dirt road surface with small pebbles
```

### tekstura-droga-blotnista.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: darker rutted mud with small puddles
```

### tekstura-podworko.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: trampled farmyard earth with straw and pebbles
```

### tekstura-bruk-okragly.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: irregular round cobblestones with grass between them
```

### tekstura-bruk-plyty.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: large worn stone slabs of a village square
```

### tekstura-woda-plytka.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: clear shallow lake water, teal, stones visible on the bottom, light ripples
```

### tekstura-woda-gleboka.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: deep dark blue lake water with gentle ripples
```

### tekstura-piasek.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: wet sand and gravel of a lake shore
```

### tekstura-skala.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: rough grey rock surface with cracks and moss
```

### tekstura-pole-zaorane.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: freshly ploughed field, straight horizontal furrows
```

### tekstura-pole-pszenica.png

```
One square image at the largest size you can make: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Small-scale detail, even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Highly detailed hand-painted fantasy strategy game map art, matching the palette, brushwork and richness of detail of the attached reference image. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): only roofs, crowns and tops are visible, no front walls, no perspective, no horizon (this overrides the slight angle of the reference). Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: ripe golden wheat seen from straight above
```
