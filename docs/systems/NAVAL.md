# Morze: stocznie, statki, przeprawy i wyprawy

Zasady: `src/core/sim/naval.ts` (`engine.naval`). Dane: `public/data/content/naval.json`, `sea-stories.json`, `items.json`. Porty i ich dochód opisuje [CONTINENTS.md](CONTINENTS.md).

## Porty i stocznie

- Stocznia stoi tylko w porcie morskim. To nie jest budynek osady: nie zajmuje miejsca w dzielnicach i przechodzi razem z miastem.
- Trzy poziomy (`naval.yards`) dają 1, 2 i 3 pochylnie oraz szybszą budowę.
- Dwa typy statków (`naval.ships`): transportowy (ładownia, przewóz wojsk) i okręt wojenny (walka). Każdy statek kosztuje co miesiąc złoto.
- Kto ma port, może założyć posterunek w dowolnym wolnym porcie, także na drugim kontynencie.

## Przeprawy

Oddział w porcie płynie do innego portu (`sail`). Potrzebne statki użycza najbliższy własny port: jeden na trzy kompanie. Po wyładunku wracają same. Armia potrzebuje prawa wejścia na ziemie cudzego portu, tak jak na lądzie. Pobita po wylądowaniu wraca morzem.

Drogi morskie liczy `src/core/geo/seaGrid.ts`: siatka wody co 40 jednostek, bez przechodzenia przez ląd.

## Wyprawy

1. Porty co kilka miesięcy dostają propozycję (`naval.expeditions`). Część rodzajów jest tylko w wybranych portach, a najdalszy tylko w wielkich. Propozycja wygasa.
2. Gracz wybiera liczbę statków i płaci za wyposażenie. Cel to losowy punkt na morzu, a czas zależy od drogi.
3. Statki czekają na miejscu. Potem może się coś wydarzyć (`luck`), a po każdym wydarzeniu maleje szansa na następne (`MORE`, najwyżej `MAX_STORIES` = 5).
4. Każde wydarzenie ma 2 albo 3 wybory i zawsze możliwość powrotu. Wybór może prowadzić do dalszego ciągu (`next`) albo zostawić znacznik (`mark`), który otwiera inne wydarzenia w późniejszych wyprawach.
5. Łup liczy się dopiero w porcie i mieści się w nim tyle, ile uniosą statki. W drodze powrotnej mogą czekać piraci.

Państwa komputera też budują statki i wysyłają wyprawy. Dwie wyprawy w pobliżu mogą się spotkać: wrogie walczą, inne mogą trafić na wydarzenie ze znacznikiem `rival`.

## Wydarzenia

Źródłem są arkusze `scripts/naval/stories/*.txt`. Po zmianie uruchom:

```
python3 scripts/naval/stories.py
```

Skrypt zapisuje `public/data/content/sea-stories.json`. `validateNaval` sprawdza relikty, surowce, przeciwników, łańcuchy i znaczniki. Silnik wydarzeń (`src/core/sim/stories.ts`) i okno `StoryWindow` są wspólne z wyprawami do lochów.

## Bitwy morskie

`src/core/battle/seaSim.ts` rozgrywa bitwę do końca w jednej chwili. Zapis bitwy to ziarno i skład flot, więc podgląd (`SeaBattleView`) odtwarza dokładnie to samo. Rysunek (`seaArt.ts`) niczego nie zmienia w wyniku. Mapa ze skałami jest jedna dla wszystkich bitew. Zapis gry trzyma osiem ostatnich.

## Zapis gry

Cały stan leży w `GameState.naval` i w `leg.sea` oddziału. Oba pola są opcjonalne, więc starsze zapisy się wczytują.
