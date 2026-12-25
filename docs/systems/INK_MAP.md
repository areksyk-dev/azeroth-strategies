# Rysunkowa mapa obu kontynentów

Styl z map Elwynn, Westfall i Duskwood obowiązuje na całej mapie (styl domyślny `pencil`). Trzy starsze atlasy (`PencilAtlases.tsx`) zostają bez zmian; resztę gra rysuje sama z danych świata. To jedyny wygląd mapy geograficznej kontynentów: dawne style (widok z lotu ptaka, teren w skali, klasyczny atlas) zostały usunięte.

Gra nie czyta atlasów SVG na mapie świata (trwało to wiele sekund), tylko gotowe kwadraty WebP z `public/art/atlases/tiles/`: najpierw mały podgląd, potem ostre kwadraty. Po każdej zmianie pliku SVG albo `src/game/map/pencilAtlases.json` trzeba je narysować od nowa (test `atlas-tiles` o tym przypomina):

```
NODE_PATH=$(npm root -g) node tools/atlas/raster.mjs
```

## Jak to działa
- `src/game/map/ink/scene.ts` czyta świat i ustala, co gdzie stoi: drogi, rzeki, mosty, pola, miejsca, nazwy, a w wolnych miejscach drzewa, skały i góry. Rośliny nie wchodzą na drogi, wodę ani w miasta. Wynik zależy tylko od położenia, więc sąsiednie kwadraty mapy zawsze do siebie pasują.
- `paint.ts` maluje jeden kwadrat, `ink.worker.ts` robi to poza głównym wątkiem gry, `InkAtlas.tsx` wybiera kwadraty według kamery: z daleka kilka na cały świat, z bliska małe i ostre. W pamięci zostaje ich ograniczona liczba (mniej na telefonie).
- Zmiana drogi, miejsca lub terenu w danych świata zmienia mapę bez generowania czegokolwiek.
- Przeglądarka bez `OffscreenCanvas` pokazuje poza trzema atlasami prostą mapę z kolorami terenu i drogami.

## Gdzie zmienić wygląd (`ink/styles.ts`)
- `CLIMATES`: kolor ziemi, drzewa, gęstość lasu, rośliny i skały dla każdego terenu.
- `LANDS`: odstępstwa krainy, np. złote lasy Eversong albo iglice Thousand Needles.
- `CULTURE_OF` i `CULTURES`: kto buduje w danej krainie i jak wyglądają jego osady.
- `BY_NAME`: miejsca, które zawsze mają swój własny rysunek. Stolice mają `at_cap_*`; test pilnuje, żeby żadna go nie straciła.

## Rysunki
Leżą w arkuszach `public/art/atlases/lands/` (`sheet-N.webp`, małe `far-N.webp` na start, spis w `sprites.json`). Tworzy je `tools/atlas/lands/pack.py` z atlasu Elwynn, paczki `tools/atlas/ink-assets` i własnych rysunków z `draw.mjs`:

```
NODE_PATH=$(npm root -g) node tools/atlas/lands/draw.mjs /tmp/ink
python3 tools/atlas/lands/pack.py /tmp/ink
```

Lepszy rysunek, np. nowe Orgrimmar: plik PNG lub WebP z przezroczystym tłem i nazwą z `sprites.json` (`at_cap_orgrimmar.png`) do `tools/atlas/lands/overrides/`, potem to samo polecenie.
