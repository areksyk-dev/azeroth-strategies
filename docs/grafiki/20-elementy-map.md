# Elementy do składania map 2D

Gra ma składać mapy okolic z gotowych, malowanych elementów: drzew, domów, skał i tekstur ziemi. Drogi i układ bierze z danych gry. Te obrazy zastąpią małe wycinki z obecnej mapy Goldshire, użyte w próbie.

Arkuszy: 9, tekstur: 8, razem 17 obrazów. Jeden blok to jeden obraz.

## Jak generować

- Do każdego promptu dołącz jako wzór stylu `public/maps2d/s_goldshire/map.webp`.
- Widok ma być prosto z góry. Jeśli widać ściany budynków od przodu, poproś o poprawkę.
- Tło arkuszy ma być gładką magentą (#FF00FF), bez cieni. Po tym kolorze program wytnie elementy.
- Rozmiar: kwadrat, najlepiej 2048 x 2048, format PNG.
- Arkusze zapisz w `art-inbox/arkusze/`, a tekstury w `art-inbox/20-elementy-map/`.
- Zacznij od `element-drzewa-01.png` i `element-domy-01.png`. Po nich sprawdzimy styl, zanim powstanie reszta.

## Arkusze

### element-domy-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Medieval human village houses, every one clearly different.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) small log cottage with a brown shingle roof
2. (row 1, column 2) small cottage with a blue slate gable roof
3. (row 1, column 3) cottage with a thatched straw roof
4. (row 1, column 4) half-timbered house with a brown roof
5. (row 2, column 1) long narrow house with a blue slate roof
6. (row 2, column 2) long narrow house with a weathered wooden roof
7. (row 2, column 3) L-shaped house with a blue slate roof
8. (row 2, column 4) L-shaped farmhouse with a thatched roof
9. (row 3, column 1) house with a small side lean-to
10. (row 3, column 2) house with two chimneys
11. (row 3, column 3) house with a dormer window
12. (row 3, column 4) house with a moss-covered old roof
13. (row 4, column 1) tiny wooden shed
14. (row 4, column 2) tool shed with an open front and tools
15. (row 4, column 3) small storehouse with stacked crates beside it
16. (row 4, column 4) half-ruined house with a broken roof
```

### element-budynki-01.png

Siatka 3 x 3.

```
One square image, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Large medieval human buildings.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large village inn with several roof wings and chimneys
2. (row 1, column 2) village chapel with a cross-shaped blue slate roof and a small round tower
3. (row 1, column 3) blacksmith workshop with an open forge, anvil and coal pile
4. (row 2, column 1) stable with a fenced side yard
5. (row 2, column 2) large barn with a thatched roof
6. (row 2, column 3) windmill with four sails seen from above
7. (row 3, column 1) watermill with a wooden water wheel
8. (row 3, column 2) town hall with a steep blue roof and a clock turret
9. (row 3, column 3) barracks with a training yard
```

### element-drzewa-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Single trees: the whole crown, crisp leafy edge with small gaps, no ground under it.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) oak with a round dense crown
2. (row 1, column 2) oak with an irregular crown
3. (row 1, column 3) beech with a light green crown
4. (row 1, column 4) dark green broadleaf tree
5. (row 2, column 1) tall pine seen from above
6. (row 2, column 2) spruce seen from above
7. (row 2, column 3) birch with yellow-green leaves
8. (row 2, column 4) young thin tree
9. (row 3, column 1) wide old oak
10. (row 3, column 2) apple tree with small red fruit
11. (row 3, column 3) tree with white blossom
12. (row 3, column 4) willow with drooping crown
13. (row 4, column 1) olive-green bushy tree
14. (row 4, column 2) tree with a yellowish crown
15. (row 4, column 3) nearly bare dead tree
16. (row 4, column 4) double-trunk tree with two merged crowns
```

### element-kepy-drzew-01.png

Siatka 3 x 3.

```
One square image, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Groups of merged tree crowns, uneven leafy outline, no ground under them.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) clump of 3 oaks
2. (row 1, column 2) clump of 5 mixed broadleaf trees
3. (row 1, column 3) long narrow strip of trees
4. (row 2, column 1) crescent-shaped grove
5. (row 2, column 2) dense round grove of about 10 trees
6. (row 2, column 3) clump of pines and spruces
7. (row 3, column 1) mixed grove with one birch
8. (row 3, column 2) loose scattered grove with gaps
9. (row 3, column 3) large irregular forest patch
```

### element-krzewy-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) round bush
2. (row 1, column 2) wide low bush
3. (row 1, column 3) bush with white flowers
4. (row 1, column 4) bush with yellow flowers
5. (row 2, column 1) fern patch
6. (row 2, column 2) tall grass tuft
7. (row 2, column 3) patch of wild flowers
8. (row 2, column 4) berry bush
9. (row 3, column 1) tree stump
10. (row 3, column 2) fallen log
11. (row 3, column 3) pile of branches
12. (row 3, column 4) mushroom cluster
13. (row 4, column 1) small hedge piece
14. (row 4, column 2) dry brown bush
15. (row 4, column 3) clover patch
16. (row 4, column 4) molehills and pebbles
```

### element-skaly-01.png

Siatka 3 x 3.

```
One square image, a grid of 3 x 3 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 9 map objects, reading left to right, top to bottom:
1. (row 1, column 1) large grey rock outcrop with moss
2. (row 1, column 2) long ridge of rocks
3. (row 1, column 3) small group of boulders
4. (row 2, column 1) straight piece of a low rocky cliff, the drop facing down the image
5. (row 2, column 2) curved piece of a low rocky cliff
6. (row 2, column 3) end of a rocky cliff fading into the ground
7. (row 3, column 1) flat rock slab with grass in cracks
8. (row 3, column 2) steep rocky hill top
9. (row 3, column 3) mine entrance in a rock
```

### element-brzeg-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) row of wet shore stones
2. (row 1, column 2) curved row of shore stones
3. (row 1, column 3) large boulder half in water
4. (row 1, column 4) small pebble patch
5. (row 2, column 1) clump of reeds
6. (row 2, column 2) long strip of reeds
7. (row 2, column 3) water lilies
8. (row 2, column 4) water lilies with white flowers
9. (row 3, column 1) straight wooden pier
10. (row 3, column 2) short wooden jetty with posts
11. (row 3, column 3) rowing boat
12. (row 3, column 4) small fishing boat with nets
13. (row 4, column 1) wooden footbridge
14. (row 4, column 2) stone arch bridge seen from above
15. (row 4, column 3) fish drying racks
16. (row 4, column 4) submerged log
```

### element-podworka-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) stack of barrels
2. (row 1, column 2) stack of crates
3. (row 1, column 3) woodpile
4. (row 1, column 4) chopping block with an axe and split logs
5. (row 2, column 1) hay cart
6. (row 2, column 2) covered wagon
7. (row 2, column 3) market stall with a red striped awning
8. (row 2, column 4) market stall with a cream awning
9. (row 3, column 1) stone well
10. (row 3, column 2) round stone fountain with water
11. (row 3, column 3) two round haystacks
12. (row 3, column 4) sacks of grain
13. (row 4, column 1) campfire ring with benches
14. (row 4, column 2) canvas tent
15. (row 4, column 3) laundry line with cloth
16. (row 4, column 4) water trough and hitching post
```

### element-ploty-pola-01.png

Siatka 4 x 4.

```
One square image, a grid of 4 x 4 equal tiles filling the whole canvas, no gaps, no frames, no borders, no grid lines. Each object alone and centred in its tile, filling about 80% of it, on the same perfectly flat pure magenta background (#FF00FF). No magenta or pink on the objects themselves. Nothing may touch or cross into a neighbouring tile. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise. Fences and walls run exactly horizontally across the tile.
Draw 16 map objects, reading left to right, top to bottom:
1. (row 1, column 1) straight wooden fence segment, horizontal
2. (row 1, column 2) broken wooden fence segment, horizontal
3. (row 1, column 3) low stone wall segment, horizontal
4. (row 1, column 4) trimmed hedge segment, horizontal
5. (row 2, column 1) wooden gate, horizontal
6. (row 2, column 2) fence corner
7. (row 2, column 3) square vegetable garden with cabbage rows
8. (row 2, column 4) square vegetable garden with mixed beds
9. (row 3, column 1) rectangular ploughed field patch
10. (row 3, column 2) rectangular wheat field patch
11. (row 3, column 3) rectangular green crop field with rows
12. (row 3, column 4) pumpkin patch
13. (row 4, column 1) small orchard of 6 fruit trees
14. (row 4, column 2) vineyard rows
15. (row 4, column 3) fenced empty animal pen with trampled earth
16. (row 4, column 4) beehives in a row
```

## Tekstury ziemi

Każda to jeden obraz bez siatki i bez magenty.

### tekstura-trawa.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: lush green meadow grass with tiny flowers and small stones
```

### tekstura-sciolka.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: dark forest floor: moss, fallen leaves, roots, small plants
```

### tekstura-droga.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: light brown packed dirt with small pebbles and faint wear
```

### tekstura-bruk.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: irregular cobblestone village square with grass between stones
```

### tekstura-woda-plytka.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: clear shallow lake water, teal, with stones visible on the bottom and light ripples
```

### tekstura-woda-gleboka.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: deep dark blue lake water with gentle ripples
```

### tekstura-pole-zaorane.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: freshly ploughed field, straight horizontal furrows
```

### tekstura-pole-pszenica.png

```
One square image: a SEAMLESS TILEABLE ground texture that fills the whole canvas. Even density everywhere, no single large feature, no border, no vignette, no lighting gradient: the left edge must continue into the right edge and the top into the bottom. Painted fantasy strategy game map art, the same style, palette and brushwork as the attached reference map. Camera looks STRAIGHT DOWN (true top-down, 90 degrees): you see roofs and crowns from above, no walls facing the viewer, no perspective, no horizon. Soft warm sunlight from the top left. No cast shadows on the background (the game adds them). No people, no animals, no text, no numbers, no logos. Every design is your own original creation; do not imitate any existing game, film or franchise.
Texture: ripe golden wheat field seen from straight above
```
