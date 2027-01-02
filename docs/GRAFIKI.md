# Lista grafik do wygenerowania

Gra korzysta z zastępników tam, gdzie brakuje grafik. Liczby w tabelach oznaczają rozmiar całego zestawu.

## Instrukcja dla ChatGPT

1. Idź po liście z góry na dół. Otwórz wskazany plik i weź z niego **jeden** prompt (blok kodu albo wiersz tabeli ze stylem) na **jeden** obraz.
2. Nie zmieniaj nazw plików ani kolejności kafelków. Po nich gra i programista rozpoznają obrazek.
3. Zapisz obraz pod podaną nazwą w podanym folderze repozytorium. Jeśli nie możesz zapisać pliku w repozytorium, oddaj go do pobrania pod tą nazwą.
4. Po pierwszym udanym obrazie z danej grupy używaj go jako wzoru stylu dla kolejnych.
5. Bez tekstu, logo i ramek na obrazach. Wszystkie postacie i projekty mają być oryginalne, nie kopie z istniejących gier.
6. Po wygenerowaniu odhacz wiersz w tabeli poniżej albo dopisz, na którym obrazie skończyłeś.

Obrazy ras mają nazwy `.webp` (może być też `.png` lub `.jpg` o tej samej nazwie). Arkusze (siatka wielu kafelków) zapisuj jako `.png`, kwadrat, najlepiej 2048 x 2048, w `art-inbox/arkusze/`. Pozostałe pojedyncze obrazy w `art-inbox/<nazwa listy>/`.

## A. Gra pokaże je sama po wrzuceniu pliku

| Zrobione | Lista | Obrazów | Folder |
|---|---|---|---|
<<<<<<< Updated upstream
| [ ] | [Posterunki i platformy obronne](grafiki/24-posterunki.md) — **zrób teraz** | 13 | `src/game/art/shared/outpost/` |
| [ ] | [Panel osady: dzielnica handlowa](grafiki/25-panel-osady.md) — **zrób teraz** | 7 | `src/game/art/shared/buildings/`, `troll/`, `gnome/` |
| [ ] | [Krasnoludy](grafiki/rasa-krasnoludy.md) | 114 | `src/game/art/dwarf/` |
| [ ] | [Orkowie](grafiki/rasa-orkowie.md) | 113 | `src/game/art/orc/` |
| [ ] | [Taureni](grafiki/rasa-taureni.md) | 112 | `src/game/art/tauren/` |
=======
| [x] | [Posterunki i platformy obronne](grafiki/24-posterunki.md) | 13 | `src/game/art/shared/outpost/` |
| [ ] | [Krasnoludy](grafiki/rasa-krasnoludy.md) | 113 | `src/game/art/dwarf/` |
| [ ] | [Orkowie](grafiki/rasa-orkowie.md) | 112 | `src/game/art/orc/` |
| [ ] | [Taureni](grafiki/rasa-taureni.md) | 111 | `src/game/art/tauren/` |
>>>>>>> Stashed changes
| [x] | [Ludzie (nowe rzeczy)](grafiki/rasa-ludzie.md) | 15 | `src/game/art/human/` |

Krasnoludy (113/114) — brakuje dw_district_trade.webp. Karty blackpowder, hook_bayonet i breech_loader mają symbole gildii.

W każdej liście zacznij od scen, potem kompanie, bohaterowie, dzielnice i reszta.

## B. Arkusze z gotową listą; w grze trzeba jeszcze dodać ich wczytywanie

Kolejność ma znaczenie: od najbardziej widocznych. `arkusze.json` i `arkusze-nowe.json` mówią, który kafelek to który element gry (dla programisty).

| Zrobione | Lista | Obrazów do wygenerowania | Co zawiera |
|---|---|---|---|
| [x] | [Ikony na mapie](grafiki/10-ikony-na-mapie.md) | 4 arkusze | znaczki, surowce, osady, stolice |
| [x] | [Przedmioty podstawowe](grafiki/1-przedmioty-podstawowe.md) | 5 arkuszy | 72 ikony |
| [x] | [Mniejsi przeciwnicy](grafiki/8-mniejsi-przeciwnicy.md) | 3 arkusze | 43 grupy |
| [x] | [Przeciwnicy dodatkowi](grafiki/11-brakujacy-przeciwnicy.md) | 1 arkusz | 12 grup |
| [x] | [Bossowie rajdowi](grafiki/6-bossowie-rajdowi.md) | 8 arkuszy | |
| [x] | [Pradawni i władcy](grafiki/7-pradawni-i-wladcy.md) | 6 arkuszy | |
| [x] | [Relikty](grafiki/3-relikty.md) | 9 arkuszy | |
| [x] | [Artefakty rajdowe](grafiki/4-artefakty-rajdowe.md) | 6 arkuszy | |
| [x] | [Przedmioty unikalne](grafiki/2-przedmioty-unikalne.md) | 21 arkuszy | |
| [x] | [Trofea rajdowe](grafiki/5-trofea-rajdowe.md) | 4 arkusze | |
| [ ] | [Bossowie na mapie](grafiki/9-bossowie-na-mapie.md) | 33 arkusze | 14 z 33 arkuszy gotowych, następny boss-15.png |

## C. Nowe: w grze nie ma na nie jeszcze miejsca

| Zrobione | Lista | Obrazów do wygenerowania | Co zawiera |
|---|---|---|---|
| [ ] | [Sceny rajdów](grafiki/12-sceny-rajdow.md) | 10 obrazów | |
| [ ] | [Lochy](grafiki/13-lochy.md) | 10 arkuszy | 84 lochy |
| [ ] | [Herby i władcy](grafiki/18-frakcje.md) | 2 arkusze | 13 państw |
| [ ] | [Klasy drużyn](grafiki/14-klasy-druzyn.md) | 2 arkusze | 9 klas, 16 specjalizacji |
| [ ] | [Zdarzenia](grafiki/19-zdarzenia.md) | 24 obrazy | sceny tematyczne |
| [ ] | [Okręty](grafiki/15-okrety.md) | 4 arkusze | 28 jednostek; dziś rysowane kodem |
| [ ] | [Surowce](grafiki/16-surowce.md) | 1 arkusz | 22 ikony; dziś proste ikony |
| [ ] | [Karty badań](grafiki/17-pojedyncze-badania.md) | 1 arkusz | 5 kart |
| [x] | [Elementy map 2D](grafiki/20-elementy-map.md) | 69 obrazów | 548 elementów map (domy, drzewa, płoty, stragany, farmy, pola, detale) i 16 tekstur ziemi |
| [ ] | [Poprawki elementów map](grafiki/21-poprawki-map.md) | 16 poprawek i 3 nowe arkusze | **Do zrobienia teraz:** budynki widziane z boku, płoty i bramy, łączona zabudowa i skromne chaty |
| [ ] | [Style krain i ikoniczne miejsca](grafiki/22-krainy-i-ikony.md) | 4 arkusze i 27 budowli | Elwynn, Westfall, Duskwood; po poprawkach z listy 21 |
| [x] | [Żołnierze, przeciwnicy i potwory w bitwie](grafiki/23-zolnierze.md) | 64 arkusze | komplet 64 arkuszy |

## D. Czego nie generować w ChatGPT z tej listy

- **Malowane mapy 2D osad.** (Próbujemy składać je z elementów z [listy 20](grafiki/20-elementy-map.md).) Gotowe jest tylko Goldshire z 1648 osad. Każda mapa wymaga najpierw planu z drogami zgodnymi z grą, inaczej wojska będą chodzić po dachach (`docs/systems/LOCATION_MAPS.md`).
- **Animowane sylwetki wojsk na mapach 2D.** Powstają z modeli w grze (`docs/systems/COMPANY_SPRITES.md`); dziś są tylko dla ludzi.
- **Mapa świata.** Rysuje ją gra (`docs/systems/INK_MAP.md`).
- Budynki, kompanie, portrety i wyposażenie ludzi z podstawowego zestawu mają już obrazy.
