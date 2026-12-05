# Format obrazka mapy (import w edytorze)

Edytor zamienia obrazek PNG na dane świata: regiony ze wspólnymi granicami, sąsiedztwo, połączenia, drogi i osady. Potem można je dalej poprawiać ręcznie. Przykład: [examples/mapa-przyklad.png](examples/mapa-przyklad.png) i [examples/mapa-przyklad.csv](examples/mapa-przyklad.csv).

## Obrazek (PNG)

| Element | Jak narysować |
| --- | --- |
| Region | Jeden **unikalny, płaski kolor** na region. Bez wygładzania krawędzi (antyaliasingu), bez gradientów. Kilka oddzielnych plam tego samego koloru to jeden region z kilkoma częściami (wyspy). |
| Morze i tereny nieprzebyte | Kolor zarezerwowany **#1E3A5F**. Każda oddzielna plama staje się osobnym regionem typu `sea`. Przezroczyste piksele są traktowane tak samo. |
| Trakt główny | Czarna linia **#000000**, 2–5 px. |
| Droga lokalna | Szara linia **#808080**, 2–5 px. |
| Osada | Biała kropka **#FFFFFF**, średnica około 6–12 px. Duża kropka (ponad 120 px powierzchni) staje się „miejscem dużej osady”. |

Nie używaj na regiony kolorów zarezerwowanych ani bardzo im bliskich: czarnego, białego, szarego (128 ± 12) i #1E3A5F.

Wskazówki:

- GIMP: narzędzie Ołówek (nie Pędzel), wypełnianie z wyłączonym „Antialiasing” i progiem 0. Photoshop: Ołówek oraz Wiadro z wyłączonym „Anti-alias”.
- Skala: 1 piksel to 1 jednostka mapy. Rozsądny rozmiar to od 1200×800 do około 4000×3000.
- Drogi i kropki nakładaj na kolory regionów. Importer sam odtworzy kolor regionu pod nimi.
- Pojedyncze zabłąkane piksele (mniej niż 24 px) są scalane z sąsiadem.
- Region całkowicie otoczony innym regionem (np. jezioro w środku lasu) nie jest jeszcze obsługiwany, bo wymaga „dziury”. Raport importu wskaże taki przypadek. Wystarczy wtedy podzielić otaczający region na dwa.

## CSV nazw (opcjonalny)

Kodowanie UTF-8, kolumny oddzielone przecinkiem (lub średnikiem albo tabulatorem):

```
kolor,nazwa,teren,obszar
#b23434,Grodzisko,plains,Strefa startowa
#37d766,Dąbrowa,forest,Strefa startowa
```

- `kolor` to kolor regionu na obrazku (`#rrggbb`).
- `teren` (opcjonalny) to identyfikator z `public/data/content/base.json`: `plains`, `farmland`, `forest`, `hills`, `marsh`, `mountains`, `peaks`, `lake`, `sea`.
- `obszar` (opcjonalny) to nazwa grupy regionów (strefy lub prowincji). Obszary tworzą się automatycznie.

Regiony bez wpisu w CSV dostaną nazwy „Region N”, a raport importu wypisze ich kolory.

## Po imporcie

1. Obrazek zostaje w edytorze jako podkład, więc od razu widać, czy granice się zgadzają.
2. Suwak „Wygładzanie granic” w oknie importu decyduje, ile wierzchołków powstanie. Większa wartość daje prostsze granice.
3. Sprawdź zakładkę **Walidacja**, popraw nazwy i tereny, połączenia (np. usuń przejście przez góry, dodaj szlak morski), nazwy i typy osad.
4. **Eksportuj JSON** i zapisz plik jako `public/data/worlds/<id>.json`. Scenariusz (`public/data/scenarios/*.json`) wskazuje świat przez `world` i przypisuje frakcjom regiony po `id`.
5. **Testuj w grze** uruchamia grę na mapie z edytora bez eksportu. Gdy scenariusz do niej nie pasuje, gra startuje w trybie piaskownicy.
