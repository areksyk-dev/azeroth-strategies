# Plan techniczny i etapy

Plan powstał na podstawie dokumentów projektowych (GDD v0.1, ARCHITECTURE, WORLD_MAP, ROADMAP, DECISIONS). Tutaj jest wersja wykonawcza: co budujemy, w jakiej kolejności i jak sprawdzamy, że działa.

## Założenia

- **Gra 4X / grand strategy w stylu Stellaris**, czas rzeczywisty z pauzą i 5 prędkościami (GDD 1, 2).
- **Interfejs w układzie Stellaris** (górny pasek zasobów, lewy panel, outliner po prawej, tryby mapy). Stylistyka średniowieczna. Cała grafika i UI są oryginalne (GDD 29).
- **Wszystko z danych.** Geometria, regiony, granice, drogi, osady, nazwy, zasoby, tereny, zasady i scenariusze leżą w plikach JSON w `public/data`. Silnik nie zna żadnych nazw własnych (GDD 32).
- **Geografię i nazwy dostarcza Arek.** Repo zawiera tylko region testowy z oryginalnym kształtem i neutralnymi nazwami. Arek wprowadza mapę edytorem: rysuje ją albo importuje z obrazka PNG w formacie opisanym w [MAP_IMAGE_FORMAT.md](MAP_IMAGE_FORMAT.md).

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
  content/base.json        zasoby, tereny, typy osad, rodzaje połączeń, zasady (koszty, czasy, kalendarz)
  worlds/<id>.json         geografia: wierzchołki, regiony, obszary, drogi, osady, połączenia
  scenarios/<id>.json      start: frakcje, kolory, stolice, regiony, zapasy, ziarno losowości
src/core/                  bez DOM – działa w workerze, testach i trybie bez grafiki
  data/types.ts            schematy danych
  data/validate.ts         walidacja z identyfikatorem rekordu i polem
  geo/                     geometria (granice, punkty etykiet) i graf ruchu (BFS, Dijkstra)
  sim/engine.ts            zegar, polecenia, projekty, gospodarka miesięczna, AI
  sim/save.ts              zapis z wersją schematu i migracjami, hash stanu
src/worker/                Web Worker z symulacją i klient po stronie UI
src/game/                  aplikacja gry: mapa (R3F) i interfejs
src/editor/                edytor mapy i importer obrazka
```

Zasady:

- **Geometria współdzielona.** Region to lista identyfikatorów wierzchołków, a wspólna granica dwóch regionów to te same wierzchołki. Przesunięcie wierzchołka zmienia obie granice.
- **Sąsiedztwo i ruch są rozdzielone.** `links` to graf ruchu (odpowiednik hyperlanes). Edytor wylicza go ze wspólnych granic i dróg, ale można dodać połączenia morskie lub portale i usuwać przejścia przez nieprzebyte szczyty.
- **Determinizm.** Stan to czysty JSON z ziarnem PRNG. Te same dane, ziarno i polecenia dają identyczny stan (test porównuje hash).
- **Te same reguły dla gracza i AI.** UI pyta silnik („czy mogę założyć posterunek?”) tym samym kodem, który wykonuje worker.
- **Trwałe identyfikatory.** Zapisy i scenariusze odwołują się do `id`, a nazwy można zmieniać dowolnie.

## Etapy

| Etap | Zakres | Status |
| --- | --- | --- |
| **M1. Fundament** (GDD 33, etap 1) | Czas i pauza, mapa regionów i połączeń, kamera i zaznaczanie, frakcje, własność terytorium, ekspedycje i posterunki (GDD 5), dochód miesięczny, prosta AI, zapis i odczyt, edytor mapy z importem obrazka, region testowy | **ten PR** |
| M2. Gospodarka i osadnictwo | Osady jako odpowiednik planet: poziomy, dzielnice, budynki, populacja (grupy), zawody, produkcja i łańcuchy, zakładanie osad (GDD 6–8) | następny |
| M3. Wojsko | Armie, ruch po grafie, szablony, bitwy automatyczne, zaopatrzenie, oblężenia (GDD 10–12) | |
| M4. Technologie i tradycje | Trzy dziedziny, karty badań, 10 poziomów militarnych (GDD 14–15) | |
| M5. Dyplomacja | Opinie, pakty, wojny, roszczenia, okupacja (GDD 18–19) | |
| M6. AI | Cele i osobowości, kampanie testowe bez grafiki (GDD 28) | |
| M7. Zawartość | Pełna mapa Arka, frakcje, bohaterowie, wydarzenia, kryzysy (GDD 3–4, 16, 21–27) | |
| M8. Oprawa | Rzeźba terenu, woda, modele, LOD, Electron (GDD 33, etap 8) | |

## Miasta główne i podlokacje (decyzja Arka, 2026-12-05)

Podregion działa jak układ gwiezdny w Stellaris, a jego miejsca jak planety i stacje:

- Każdy podregion ma **jedno miasto główne** (`role: "center"`, np. Goldshire w Goldshire). Posterunek założony w mieście głównym daje cały podregion.
- Pozostałe miejsca to **podlokacje** (`role: "site"`: farmy, winnice, obozy, np. Stonefield Farm i Maclure Vineyards w Goldshire). Na nich buduje się **podposterunki** (jak stacje górnicze i badawcze) i, w przyszłości, fortyfikacje. Podlokacja daje dochód dopiero z podposterunkiem.
- Nie każdy podregion ma podlokacje (Westbrook ma tylko Westbrook Garrison).
- Stolica startowa rasy (np. Stormwind) jest rysowana na mapie jako duże miasto.
- Drogi łączą miasta główne. Podlokacja może leżeć po drodze (Stonefield Farm na drodze Goldshire – Westbrook Garrison).

Zasady do etapu M3 (wojsko):

- Aby przejąć podregion, obca armia musi zdobyć (szturmem, jak inwazja na planetę) jego miasto główne.
- Zdobycie podlokacji niszczy tylko jej podposterunek i fortyfikacje; podregion zostaje przy właścicielu.

Już działa (M1+): role w danych i edytorze, walidacja (jedno miasto główne na podregion), podposterunki jako projekt `station` z kosztem i utrzymaniem w `rules.station`.

## M1: kryteria odbioru

- Gra startuje w przeglądarce z danymi z `public/data`. Region testowy ma 16 regionów grywalnych, ziemie graniczne, drogi i osady.
- Czas płynie z pauzą (Spacja) i 5 prędkościami (1–5). Kalendarz: 30 dni × 12 miesięcy, nazwy miesięcy w danych.
- Kliknięcie regionu otwiera panel. Ekspedycja, posterunek i rozbudowa działają według kosztów z `rules`, a powody blokady są widoczne.
- Górny pasek pokazuje zasoby z bilansem i podpowiedzią z rozbiciem dochodu.
- Outliner pokazuje terytorium, projekty z paskiem postępu i inne frakcje.
- Tryby mapy: polityczny, geograficzny, logistyczny (graf połączeń).
- AI rozrasta się tymi samymi poleceniami co gracz.
- Szybki zapis i odczyt oraz zapis do pliku i z pliku. Zapis ma wersję schematu i identyfikator świata.
- Edytor: rysowanie regionów z przyciąganiem i prowadzeniem po granicy, wierzchołki (przesuwanie, scalanie, wstawianie, usuwanie), drogi, osady, połączenia, nazwy i tereny, walidacja z przejściem do błędu, cofnij i ponów, autozapis, eksport i import JSON, podkład z obrazu, import z obrazka PNG i CSV, „Testuj w grze”.
- `npm test` i `npm run build` przechodzą.

## Otwarte decyzje dla Arka

1. Skala pierwszego grywalnego wycinka (WORLD_MAP mówi o 30–40 regionach, GDD o 600 docelowo).
2. Kalendarz i data startu (teraz zastępcze: rok 1, nazwy miesięcy własne).
3. Balans kosztów posterunków i ekspedycji (wartości startowe w `content/base.json`).
4. Kolejność M2/M3: najpierw osady i gospodarka (jak w GDD 33) czy wcześniej armie.
