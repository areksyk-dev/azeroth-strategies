# Format obrazka mapy (import w edytorze)

Zasady mapy, grafu ruchu i zajmowania terytorium opisuje [specyfikacja mapy i ekspansji](systems/WORLD_AND_EXPANSION.md).

## Podział mapy

Mapa ma trzy poziomy: **kontynent → region → podregion**. Podregion to najmniejszy kawałek mapy: to on ma właściciela, teren, osady i drogi. Region (np. „Kraina 18”) grupuje podregiony, a kontynent grupuje regiony.

**Jeden obrazek = jeden region.** Kolorowe pola na obrazku to jego podregiony. W oknie importu podajesz nazwę regionu i wybierasz kontynent. Pierwszy obrazek tworzy nową mapę, każdy kolejny można dodać do obecnej mapy jako nowy region (opcja „Dodaj jako nowy region do obecnej mapy”, z położeniem x, y).

Edytor zamienia obrazek na dane świata: podregiony ze wspólnymi granicami, drogi między nimi i osady. Potem można je dalej poprawiać ręcznie.

## Drogi to połączenia

W planowanym systemie ruchu armia przechodzi między podregionami po połączeniach zapisanych jako drogi. Dwa końce drogi określają połączone podregiony, a jej rodzaj wyznacza prędkość. Czas przejścia wynika z długości i prędkości, z dodatkowym modyfikatorem terenu dla ścieżek i bezdroży. Rodzaje i prędkości znajdują się w `public/data/content/base.json` (`roadKinds`).

| Rodzaj | id | Prędkość (jedn./dzień) | Kolor na obrazku (płaskie kolory) |
| --- | --- | --- | --- |
| Trakt królewski | `highway` | 14 | **#000000** |
| Droga | `road` | 9 | **#808080** |
| Ścieżka | `track` | 6 × teren | **#FF00FF** |
| Przełęcz górska | `pass` | 3 | **#FF0000** |
| Bród | `ford` | 5 | **#FF8000** |
| Most | `bridge` | 9 | **#FFFF00** |
| Szlak morski | `sea` | 12 | **#00FFFF** |
| Tunel | `tunnel` | 6 | **#00FF00** |
| Bezdroża | `wild` | 3,5 × teren | (przycisk „Bezdroża dla sąsiadów” w edytorze) |
| Portal | `portal` | natychmiast | (rysowany w edytorze) |

Narysowana linia, która przechodzi przez kilka podregionów, jest cięta na granicach: powstaje osobna droga dla każdej pary sąsiadów. Odcinek, który zaczyna się i kończy w tym samym podregionie, zostaje jako **droga lokalna**: jest rysowany na mapie, ale nie jest połączeniem w grafie ruchu.

W pliku świata `kind: "road"` ma w `base.json` pole `dash`, więc w grze rysuje się linią przerywaną, tak jak na obrazku.

## Dwa rodzaje obrazków

### 1. Malowana mapa + legenda (JPG lub PNG z teksturą)

Tak wygląda mapa Krainy 18. Kolory z legendy wyznaczają podregiony. Drogi, osady, woda i góry mają osobne reguły wykrywania.

- Każdy podregion pokryty jednym wyraźnym kolorem; tekstura i cieniowanie mogą być.
- **Ciągła czarna linia = trakt królewski, przerywana czarna linia = droga.**
- Osada = biała kropka (najlepiej z ciemną obwódką), ok. 10–20 px. Pozycja osady to dokładnie środek kropki.
- Drogi są szukane **od kropki do kropki** po czarnych pikselach (najkrótsza ścieżka po linii). Droga, która nie kończy się przy żadnej kropce (np. wyjście za krawędź mapy), jest pomijana: dorysuj ją w edytorze albo postaw na jej końcu kropkę.
- **Rzeki, jeziora i góry** są czytane z obszarów bez koloru z legendy:
  - jezioro = zamknięta dziura w podregionie (np. w Goldshire),
  - rzeka = wąski pas między podregionami; podregion jest pod nią wypełniany do końca, a rzeka rysowana na wierzchu,
  - góry = teksturowane tło przy krawędzi podregionów.
  Jezioro namalowane w kolorze podregionu (jak w Stone Cairn Lake) dodaje skrypt danej krainy (patrz niżej).
- Napisy mogą być, ale jeśli zasłaniają drogę, importer próbuje połączyć przerwę; warto to sprawdzić po imporcie.
- Wymagany CSV legendy:

```
kolor,nazwa,teren
#8844AD,Stormwind,plains
#E74C3C,Northshire,forest
```

### 2. Płaskie kolory (PNG bez wygładzania)

| Element | Jak narysować |
| --- | --- |
| Podregion | Jeden **unikalny, płaski kolor**. Bez wygładzania krawędzi i bez gradientów. Kilka plam tego samego koloru to jeden podregion z kilkoma częściami (wyspy). |
| Morze i tereny nieprzebyte | **#1E3A5F**. Każda plama staje się osobnym obszarem typu `sea`. Przezroczyste piksele tak samo. |
| Drogi | Linie 2–5 px w kolorach z tabeli wyżej. |
| Osada | Biała kropka **#FFFFFF**, 6–12 px. |

Nie używaj na podregiony kolorów zarezerwowanych ani bardzo im bliskich. W GIMP-ie: Ołówek (nie Pędzel) i wypełnianie bez antyaliasingu.

## CSV

Kodowanie UTF-8, kolumny oddzielone przecinkiem (lub średnikiem albo tabulatorem): `kolor,nazwa,teren`.

- `teren` (opcjonalny): `plains`, `farmland`, `forest`, `hills`, `marsh`, `mountains`, `peaks`, `lake`, `sea`.

Kolory bez wpisu dostaną nazwy „Podregion N”, a raport importu wypisze ich kolory. Osady dostają nazwy „Osada N”: zmienisz je w panelu po kliknięciu kropki.

## Miasta główne i podlokacje

Każdy podregion ma jedno miasto główne (`role: "center"`). Pozostałe kropki to podlokacje (`role: "site"`), np. farmy. Rolę ustawisz w panelu osady w edytorze. Kropka na granicy należy do podregionu wskazanego na ilustracji. Skrypt krainy może przesunąć granicę narzędziem `pushBorder`, zachowując położenie kropki. W grze posterunek przejmuje część podregionu przypisaną do swojego miejsca, a drogi łączą miejsca leżące na ich trasie.

## Szkice i skarpy (delikatne rysunki)

Na malowanej mapie są też bladziutkie rysunki: pola, winnice, wieże, obóz drwali, kapliczka, zagajniki i skarpy. Nie wpływają na grę, tylko wypełniają mapę, więc w grze są rysowane bardzo lekko, cienką kreską jak ołówkiem.

- **Szkice** (`world.sketches`): `kind` (`field`, `vineyard`, `tower`, `fort`, `camp`, `temple`, `hut`, `grove`), `pos`, `size` (szerokość na mapie) i `angle` (obrót w stopniach, dla pól i winnic). Importer ich nie widzi: wpisuje się je w skrypcie krainy po współrzędnych z obrazka (sekcja 7 w `scripts/build-kraina-18.ts`).
- **Skarpy**: obiekt `ridge` w `world.features`, cienka linia z krótkimi kreseczkami po stronie w dół strony. W edytorze: narzędzie Woda / góry (T), rodzaj „Skarpa”.
- Góry są rysowane jaśniej i rzadziej niż wcześniej, żeby nie przytłaczały mapy.

## Woda i góry (obiekty)

Obiekty (`world.features`) to `lake`, `river` albo `mountains`. Są tylko wyglądem: nie zmieniają ruchu ani własności.

- Jezioro i góry to zamknięty kontur (`points`). Jezioro może mieć wyspy (`holes`), np. jezioro-pierścień w Stone Cairn Lake z miasteczkiem na wyspie.
- Rzeka to linia jej biegu (`points`) z szerokością (`width`).
- Góry są rysowane w grze jak na malowanej mapie: płaskie, ręcznie rysowane szczyty.

W edytorze rysujesz je narzędziem **Woda / góry (T)**: rodzaj wybierasz pod narzędziami, klikasz kolejne punkty (dla rzeki punkty biegu), Enter kończy. Kliknięty obiekt można zmienić lub usunąć w panelu, a rzece zmienić szerokość.

Droga lokalna (oba końce w tym samym podregionie) może wychodzić poza mapę, w stronę krainy, której jeszcze nie ma, np. most z Westbrook na zachód. Wystarczy, że jeden jej koniec leży w podregionie.

## Przepis na krainę (Kraina 18)

`scripts/build-kraina-18.ts` to cały proces dla jednej krainy:

1. import obrazka z legendą;
2. nazwy i typy osad (po pozycji kropki);
3. jezioro namalowane kolorem podregionu (Stone Cairn);
4. poprawki autora mapy: które góry zostają, rzeki poprowadzone wzdłuż granic podregionów (`outlineRun` + `offsetLine` z `src/core/geo/shapes.ts`) albo po punktach, wyspa z miasteczkiem, mosty i drogi do sąsiednich krain;
5. walidacja i zapis `worlds/kraina-18.json` oraz `scenarios/kraina-18.json`.

```
npx tsx scripts/build-kraina-18.ts mapa.jpg legenda.csv
```

Kolejną krainę robi się kopiując ten skrypt i zmieniając nazwę, tabelę osad i frakcje.

## Po imporcie

1. Obrazek zostaje w edytorze jako podkład, więc od razu widać, czy granice się zgadzają.
2. Sprawdź zakładkę **Walidacja**: popraw nazwy, tereny, typy osad; brakujące drogi dorysuj narzędziem Droga (D), wybierając rodzaj pod narzędziami.
3. **Eksportuj JSON** i zapisz jako `public/data/worlds/<id>.json`. Scenariusz (`public/data/scenarios/*.json`) wskazuje świat przez `world` i przypisuje frakcjom podregiony po `id`.
4. **Testuj w grze** uruchamia grę na mapie z edytora bez eksportu.

Import z wiersza poleceń (ten sam kod): `npx tsx scripts/import-map-image.ts mapa.jpg legenda.csv wynik.json "Kraina 18" "Kontynent 1"`.
