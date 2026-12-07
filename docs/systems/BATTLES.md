# Bitwy polowe

Zasady uzgodnione z Arkiem 6.12.2026. Kod: `src/core/battle/` (pole bitwy, profile oddziałów, symulacja). Testy: `tests/battle.test.ts`.

## Idea

- Gdy dwie wrogie armie spotkają się w mieście (odpowiedniku systemu gwiezdnego), dochodzi do bitwy na polu bitwy tego miasta.
- Wynik liczy symulacja: deterministycznie, w Web Workerze, bez udziału grafiki. Widok 3D tylko odtwarza zapisany przebieg (`frames`, `shots`, `log`).
- Gracz nie steruje oddziałami w trakcie bitwy. Decyduje wcześniej: skład armii, generał, miejsce i rozstawienie.

## Pole bitwy

- Każde miasto ma własne pole bitwy: prostokąt 160 × 110 jednostek z terenem (las, wzgórza, rzeka, bród, most, droga, zabudowa).
- Kluczowe miasta mają pole przygotowane ręcznie w `public/data/battlesites/<id osady>.json` (pierwsze: Goldshire). Pozostałe dostają pole wygenerowane z terenu podregionu, inne dla każdego miasta (`generateSite`).
- Siatka ruchu ma komórki 2 × 2. Rzeka i budynki są nieprzechodnie, bród jest bardzo wolny, las wolny, droga szybsza.
- Góry i wyżyny (`peaks`, `mountains`, `volcanic`, `hills`, `redridge`...) dostają grzbiety: skalista grań jest nieprzechodnia, zbocza liczą się jako wzgórze.
- Miasta-twierdze (`src/core/battle/towns.ts`: Stormwind, Stonewatch Keep, Nethergarde Keep, Blackrock Stronghold; Stonard z drewnianą palisadą) mają mury z wieżami. Mury są nieprzechodnie, przejść można tylko bramami. Za murami rozstawia się tylko obrońca miasta, a jego oddziały za murami tracą 40% mniej od strzał oddanych spoza murów (magia ignoruje tę osłonę).
- Każde miejsce na mapie dostaje pole pasujące do siebie (`src/core/battle/places.ts`): plan według rodzaju osady (farma, tartak, kamieniołom, kopalnia, świątynia, strażnica, rozdroże, ruiny, port z pomostami) oraz ręczne plany miejsc kluczowych (Dark Portal, Karazhan, Blackrock Mountain, Gurubashi Arena, Zul'Gurub, Atal'Hakkar, Booty Bay, Westfall Lighthouse, Lakeshire i inne). Kultura osady (ludzie, orkowie, trolle, gobliny, krasnoludy) wybiera chaty, mury i barwy.
- Lawa (Burning Steppes, tereny wulkaniczne) działa jak rzeka bez brodu: przejście tylko mostem.
- Wygląd pola (trawa, drzewa, światło, niebo, woda lub lawa) zależy od strefy, w której leży miasto (`src/game/battle/looks.ts`). Wygląd nie zmienia wyniku.

## Rozstawienie (opcjonalne)

- Każda strona rozstawia się tylko w połowie, z której przyszła (armia z północy: od środka na północ). Pas przy linii środka (12% każdej połowy) zostaje pusty.
- Gdy obie armie przyszły z tej samej strony, obrońca dostaje przeciwną połowę.
- Rozstawienie jest opcjonalne: oddziały bez pozycji ustawia formacja domyślna (piechota z przodu, strzelcy za nią na najwyższym miejscu, jazda na skrzydłach, kapłani i magowie w drugiej linii, machiny z tyłu).
- Podczas przeciągania oddziału podpowiedź (`deploymentInfo`) pokazuje premie i błędy według tych samych reguł, których używa bitwa, a dla strzelców zasięg i liczbę wrogów w zasięgu.

## Reguły walki

| Sytuacja | Skutek |
| --- | --- |
| Strzelcy: wróg poza zasięgiem | Nie strzelają. Obrońcy czekają w miejscu, atakujący podchodzą na odległość strzału. |
| Strzelcy na wzgórzu | +20% zasięgu i +15% skuteczności |
| Strzelcy przed własną piechotą | −15 morale na starcie, +25% strat w walce wręcz |
| Piechota wroga bliżej niż 14 | Strzały tracą 50% skuteczności |
| Cel w lesie | −40% strat od strzał (magia ignoruje las) |
| Strzał z dalszych 30% zasięgu | −20% skuteczności |
| Szarża (min. 5 taktów marszu) | Jazda +100%, piechota +30% przy pierwszym starciu. W lesie szarża słabnie o 70%. |
| Jazda walcząca w lesie | −30% |
| Atak pod górę / z góry | −20% / +15% |
| Walka z brodu | −30%, a wróg zadaje stojącym w brodzie +20% |
| Uderzenie w bok / tył | +30% / +70% i większy spadek morale |
| Kapłani | Leczą walczących sąsiadów i podnoszą ich morale (zasięg 18) |
| Generał | +3% obrażeń i +2 morale za każdy poziom |

- Straty obniżają morale. Oddział z morale 20 lub niższym ucieka do własnej krawędzi pola i opuszcza bitwę; sąsiedzi tracą morale.
- Bitwa kończy się, gdy jednej stronie nie zostanie żaden walczący oddział (sami kapłani nie utrzymają pola). Gdy atakujący nie przełamią obrony w 900 taktach (6 dni), wycofują się.
- 150 taktów to jeden dzień gry.

## Bitwy w kampanii

`src/core/sim/war.ts`:

- Gdy armia albo banda dociera do miasta, w którym stoją wrogie siły, dochodzi do bitwy. Dyplomacji jeszcze nie ma, więc siły zbrojne różnych frakcji są zawsze wrogie. Bitwą jest też szturm na obóz bandytów (załoga obozu i banda, gdy jest w domu).
- Atakujący wchodzi na pole od strony drogi, którą przyszedł; obrońca staje naprzeciw. Pole to `siteFor()`: ręczne z `battlesites/`, inaczej plan miejsca.
- Bitwa z udziałem gracza czeka na niego i zatrzymuje czas: „Rozstaw wojska” (rozstawienie w widoku bitwy) albo „Rozstrzygnij od razu”. Bitwy bez gracza liczą się od razu.
- Straty zostają w kompaniach (`Unit.companyMen`); kompania bez ludzi znika z armii, armia bez kompanii przestaje istnieć. Przegrany cofa się drogą, którą przyszedł, albo do sąsiedniego miasta; rozbita banda się rozpada. Generał zwycięzcy zyskuje doświadczenie.
- W swoich ziemiach kompanie odzyskują co miesiąc 25% pełnego stanu.
- Raport po bitwie ma przycisk „Zobacz bitwę”: ostatnie 8 bitew da się odtworzyć dokładnie, bo ta sama konfiguracja zawsze daje tę samą bitwę.
- Na mapie świata armie i bandy maszerują jako kolumna figurek za sztandarem.

## Kolejne kroki

1. Scena 3D Goldshire: rozstawianie przeciąganiem z podpowiedziami i zasięgiem, odtwarzanie bitwy (salwy, szarże, padające figurki).
2. Nowy widok bitew 2D z lotu ptaka i symulacja na poziomie figurek z rozkazami w trakcie bitwy (projekt: https://claude.ai/artifact/D9RNxaHMWg3xxe3pTLekyP).
