# Plan techniczny i etapy

Ten plan określa zakres etapów, ich kolejność i kryteria odbioru. [GDD v0.1](GDD.md) opisuje pełną wizję gry. Przy rozbieżnościach obowiązują nowsze ustalenia z tego planu, zestawione w [rejestrze decyzji](DECISIONS.md). [Mapa pokrycia GDD](GDD_COVERAGE.md) łączy rozdziały i aneksy z etapami, specyfikacjami i otwartymi decyzjami.

## Założenia

- **Gra 4X / grand strategy w stylu Stellaris**, czas rzeczywisty z pauzą i 5 prędkościami (GDD 1, 2).
- **Interfejs w układzie Stellaris** (górny pasek zasobów, lewy panel, outliner po prawej, tryby mapy). Stylistyka średniowieczna. Cała grafika i UI są oryginalne (GDD 29).
- **Wszystko z danych.** Geometria, regiony, granice, drogi, osady, nazwy, zasoby, tereny, zasady i scenariusze leżą w plikach JSON w `public/data`. Silnik nie zna żadnych nazw własnych (GDD 32).
- **Geografię i nazwy dostarcza Arek.** Scenariusz domyślny `continent-1` zawiera szczegółowe mapy Regionu 18 i Regionu 27. Obie krainy mają też osobne scenariusze. M2 rozwija zawartość tych dwóch regionów. Formaty wejściowe opisuje [instrukcja importu mapy](MAP_IMAGE_FORMAT.md).

## Technologia

| Warstwa | Wybór | Dlaczego |
| --- | --- | --- |
| Język | TypeScript (strict) | Jedno źródło typów dla danych, symulacji i UI. |
| UI | React 19 | Złożone panele strategiczne. |
| Mapa | Three.js przez React Three Fiber | Płaska scena 3D teraz, droga do rzeźby terenu w stylu CK3 później (D-03, D-04). |
| Symulacja | Czysty TS w Web Workerze | Logika niezależna od grafiki, uruchamialna w testach i bez UI (D-05). |
| Build | Vite (dwie strony: gra i edytor) | Szybki dev server, statyczny build. |
| Testy | Vitest | Testy rdzenia, walidacji, importera i edytora bez przeglądarki. |
| Desktop | Electron (później) | Ta sama aplikacja w powłoce desktopowej. |

## Architektura kodu

```
public/data/
  content/base.json        zasoby, tereny, typy osad, budynki i dzielnice, zawody, punkty zainteresowania, anomalie, zasady
  content/technologies.json katalog kart badań (dziedziny, poziomy, odblokowania)
  worlds/<id>.json         geografia: kontynenty, regiony, podregiony, wierzchołki, drogi, osady i obiekty mapy
  scenarios/<id>.json      start: frakcje, kolory, stolice, własność miast, zapasy, ziarno losowości
public/art/                ilustracje poziomów budynków, portrety przywódców i armii
src/core/                  bez DOM – działa w workerze, testach i trybie bez grafiki
  data/types.ts            schematy danych
  data/validate.ts         walidacja z identyfikatorem rekordu i polem
  data/migrate.ts          migracje formatu świata
  data/research.ts         wczytanie i indeks katalogu badań
  geo/                     geometria, drogi, graf miast (cityGraph), terytoria miast (Voronoi), pozycje oddziałów
  sim/engine.ts            zegar, polecenia, oddziały, posterunki, budynki, dzielnice, gospodarka miesięczna, armie, AI
  sim/pop.ts               ludność, zawody i obsada stanowisk
  sim/research.ts          punkty i postęp badań
  sim/leaders.ts           bohaterowie, rada, starzenie się
  sim/vision.ts            rozpoznanie i widoczność
  sim/save.ts              zapis z wersją schematu i migracjami, hash stanu
src/worker/                Web Worker z symulacją i klient po stronie UI
src/game/                  aplikacja gry: mapa (R3F) i interfejs (panel miasta, badania, przywódcy, armie, alerty, księga zasobów)
src/editor/                edytor mapy i importer obrazka
scripts/                   budowanie światów z obrazków Arka i świata testowego
```
Zasady:

- **Geometria współdzielona.** Podregion składa się z jednego lub kilku konturów opartych na identyfikatorach wierzchołków. Współdzielone wierzchołki zachowują wspólną granicę przy edycji.
- **Sąsiedztwo i ruch są rozdzielone.** Graf ruchu powstaje z `world.roads`. Połączenia morskie, portale i bezdroża są rodzajami dróg. Wspólna granica pozwala wyznaczyć bezdroże w edytorze. Droga lokalna pozostaje widoczna na mapie i nie tworzy przejścia między podregionami.
- **Determinizm.** Stan to czysty JSON z ziarnem PRNG. Te same dane, ziarno i polecenia dają identyczny stan (test porównuje hash).
- **Te same reguły dla gracza i AI.** UI pyta silnik („czy mogę założyć posterunek?”) tym samym kodem, który wykonuje worker.
- **Trwałe identyfikatory.** Zapisy i scenariusze odwołują się do `id`, a nazwy można zmieniać dowolnie.

## Etapy

| Etap | Zakres | Status |
| --- | --- | --- |
| **M1. Fundament** | Czas i pauza, [mapa i ekspansja](systems/WORLD_AND_EXPANSION.md), kamera, zaznaczanie, frakcje, własność, dochód miesięczny, prosta AI, zapis, edytor z importem i świat testowy | Zakres bazowy |
| M2. Gospodarka i osadnictwo | [Osady, ich poziomy, dzielnice i budynki, grupy ludności, zawody, produkcja i łańcuchy oraz zakładanie osad](systems/ECONOMY_AND_SETTLEMENTS.md) | W toku. Działają dzielnice z sektorami i parcelami, w tym surowcowa i administracyjna, budynki z pięcioma poziomami, bilans surowców, zawody, receptury oraz odkrycia w Regionach 18 i 27 |
| M3. Wojsko | [Armie, ruch po grafie, szablony, bitwy automatyczne, zaopatrzenie i oblężenia](systems/MILITARY.md) | W toku. Działają werbunek ludzi, skład armii, przydział generałów, marsz i automatyczne bitwy z widokiem starcia |
| M4. Technologie i tradycje | [Trzy dziedziny badań, 679 technologii, karty i odblokowania](systems/TECHNOLOGY.md), tradycje i dziedzictwa cywilizacyjne, dziesięć poziomów wojskowych | Działają badania gospodarcze i budowlane. Tradycje i wojskowe zastosowania w dalszym zakresie |
| M5. Dyplomacja | Opinie, pakty, wojny, roszczenia, okupacja, traktaty pokojowe, handel między frakcjami i wasalizacja | Planowany |
| M6. AI | Cele i osobowości, zarządzanie gospodarką i osadami, ekspansja, rekrutacja, wojny, dyplomacja, kampanie testowe bez grafiki | Planowany |
| M7. Zawartość | Pełna mapa Arka, frakcje, bohaterowie, wydarzenia, eksploracja i anomalie, dungeony i raidy, artefakty, monumentalne budowle, przekształcanie świata, mechaniki frakcji i kryzysy | Planowany |
| M8. Oprawa | Rzeźba terenu, woda, modele, LOD, animacje, dźwięk, muzyka, pogoda, optymalizacja, balans, edytory zawartości, samouczek i Electron | Planowany |

Mapa pokrycia wyróżnia mechaniki bez zatwierdzonego etapu, w tym politykę wewnętrzną, szpiegostwo, pełne floty i lotnictwo, Radę Azeroth oraz warunki zwycięstwa. Pozostają częścią wizji gry.

## Przywódcy ludzkiej kampanii

Pierwszy zakres z [GDD §16–17](GDD.md#16-bohaterowie-i-przywódcy) obejmuje ludzkich kandydatów do rekrutacji oraz radę królestwa. W zakładce **Bohaterowie** można porównać koszt, doświadczenie i cechę kandydata. Zwykli kandydaci zaczynają na poziomach 1–3, a służba pozwala osiągnąć poziom 5. Skład ofert zmienia się kwartalnie. W drugim kwartale roku rotacja może udostępnić jednego kandydata epickiego. Taki bohater zaczyna na poziomie 4, ma premię cechy większą o 50% od zwykłego bohatera na tym samym poziomie i może służyć tylko jednej frakcji w kampanii.

Przywódcy zwiadowców prowadzą oddziały rozpoznawcze. Otrzymują doświadczenie za odwiedzenie wcześniej nierozpoznanego miejsca, a ich cecha wpływa na podróż lub nagrody. W **Polityce** można powołać generała na marszałka, zarządcę na kanclerza i uczonego na mistrza badań. Powołanie włącza premię cechy i zapewnia doświadczenie miesięczne. Generałowie dowodzą też ludzkimi oddziałami w zakresie wdrożonym w M3.

Bohaterowie i kandydaci starzeją się z początkiem roku gry. Rok urodzenia pozostaje w zapisie kampanii. Portret przechodzi w starszy wariant po osiągnięciu 50 lat przez zwykłych bohaterów, 60 lat przez większość epickich i 76 lat przez Khadgara. Portret armii wynika z dominującego rodzaju wojsk według liczby żołnierzy.

Punktem odniesienia dla klas, poziomów, cech i stanowisk rady jest oficjalny opis rozszerzenia. [Stellaris Galactic Paragons](https://www.paradoxinteractive.com/games/stellaris/add-ons/stellaris-galactic-paragons)

## Skala mapy i kampanii

Świat `test-start` z 16 grywalnymi podregionami służy kryteriom M1. [Aneks A.4 GDD](GDD.md#a4-proponowana-pierwsza-grywalna-wersja) proponuje osobny wycinek kampanii obejmujący Elwynn Forest, Westfall, Redridge Mountains i Duskwood, około 30–40 podregionów, 12–15 dużych osad, 5 frakcji i 3 poziomy wojskowe. Wycinek ma sprawdzić pełny cykl od eksploracji do dyplomacji. [Aneks A.5 GDD](GDD.md#a5-docelowa-skala-zawartości-cele-orientacyjne) podaje orientacyjne cele całej gry, w tym około 600 podregionów i 310 miejsc na duże osady.

## Miasta główne i podlokacje (decyzja Arka, 2026-12-05)

Każdy podregion ma **miasto główne** (`role: "center"`) i może mieć **podlokacje** (`role: "site"`), np. farmy, winnice lub obozy. Stolica startowa jest rysowana na mapie jako duże miasto. Drogi mogą łączyć także podlokacje leżące na trasie.

Symulacja M2 zapisuje właściciela każdego miejsca i pokazuje jego część podregionu na mapie. Zwiadowcy rozpoznają miejsce, a budowniczowie zakładają posterunek i stawiają budynki. Zajęcie miasta głównego obejmuje jego część podregionu. Zasady wojskowego przejęcia miasta i jego budynków wymagają doprecyzowania w M3. Rozpoznanie trwa `rules.survey.days` dni na miejscu (pasek postępu); odwołanie rozkazu przerywa je bez zachowania postępu. Rozkazy na mapie działają jak w Stellaris: prawy klik wydaje je od razu, Shift dodaje do kolejki, Alt otwiera listę.

## M1: kryteria odbioru

Kryteria opisują odbiór fundamentu z 2026-12-05. Część z nich zastąpiły późniejsze ustalenia: ekspedycję zastąpili zwiadowcy i budowniczowie na mapie, a własność dotyczy miast, a nie całych podregionów (zob. [rejestr decyzji](DECISIONS.md)).

- Gra startuje w przeglądarce z danymi z `public/data`. Świat `test-start` ma 16 grywalnych podregionów, ziemie graniczne, drogi i osady.
- Czas płynie z pauzą (Spacja) i 5 prędkościami (1–5). Kalendarz: 30 dni × 12 miesięcy, nazwy miesięcy w danych.
- Kliknięcie podregionu otwiera panel. Ekspedycja, posterunek i rozbudowa działają według kosztów z `rules`, a powody blokady są widoczne.
- Górny pasek pokazuje zasoby z bilansem i podpowiedzią z rozbiciem dochodu.
- Outliner pokazuje terytorium, projekty z paskiem postępu i inne frakcje.
- Tryby mapy: polityczny, geograficzny, logistyczny (graf połączeń).
- AI rozrasta się tymi samymi poleceniami co gracz.
- Szybki zapis i odczyt oraz zapis do pliku i z pliku. Zapis ma wersję schematu i identyfikator świata.
- Edytor: rysowanie podregionów z przyciąganiem i prowadzeniem po granicy, wierzchołki (przesuwanie, scalanie, wstawianie, usuwanie), drogi, osady, nazwy i tereny, walidacja z przejściem do błędu, cofnij i ponów, autozapis, eksport i import JSON, podkład z obrazu, import obrazu i legendy CSV zgodnie z [formatem mapy](MAP_IMAGE_FORMAT.md), „Testuj w grze”.
- `npm test` i `npm run build` przechodzą.

## Otwarte decyzje dla Arka

1. Zatwierdzenie skali i zawartości pierwszego grywalnego wycinka z aneksu A.4 GDD.
2. Kalendarz i data startu (teraz zastępcze: rok 1, nazwy miesięcy własne).
3. Balans kosztów posterunków, budynków, dzielnic i oddziałów (wartości zastępcze w `content/base.json`).
4. Warunki przejęcia miasta przez armię i los jego placówek w M3.
