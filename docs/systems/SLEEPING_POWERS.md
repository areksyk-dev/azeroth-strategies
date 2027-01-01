# Śpiące potęgi i starty w osadach (etap 1)

Dane: `public/data/scenarios/azeroth.json` (`starts`, `powers`). Logika: `raisePower` w `src/core/sim/engine.ts`.

Nowa kampania na wspólnej mapie: państwa ras zaczynają w jednej osadzie, a dawne stolice należą do śpiących potęg. Scenariusze pojedynczych kontynentów zostają bez zmian.

## Starty (`starts`)

Goldshire, Kharanos, Razor Hill, Bloodhoof (z masztem dla sterowca), Brill, Falconwing, Dolanaar, Azure Watch. Wpis nadpisuje nazwę, stolicę, podkrainy i port frakcji.

## Potęga (`powers`, `FactionDef.sleeping`)

- posterunek poziomu 6, budynki poziomu 5, cztery dzieła obronne;
- `armies` armii o składzie `companies` na poziomie `level`, wszystkie w stolicy;
- nie zarabia, nie wydaje, nie rośnie, nie bada, nie zasiedla i sama nic nie zaczyna;
- nie wchodzi do federacji; podpisuje tylko ambasadę, układ handlowy i pakt o nieagresji;
- `heir` (młode państwo tej rasy) dostaje `allowance` co miesiąc, dopóki potęga trzyma stolicę i nie są w wojnie.

| Potęga | Armie | Moc łącznie |
| --- | --- | --- |
| Orgrimmar | 7 | 24 500 |
| Stormwind | 6 | 20 000 |
| Ironforge | 5 | 19 200 |
| Thunder Bluff | 4 | 16 700 |
| Undercity | 5 | 16 700 |
| Silvermoon | 4 | 13 300 |
| Darnassus | 4 | 13 300 |
| Exodar | 3 | 10 000 |

## Starsze zapisy

Kampania zapisana wcześniej toczy się po staremu: potęgi nie mają w niej miast ani armii, a `FactionState.capital` trzyma dawną stolicę państwa.

## Jeszcze nie ma

Wyjątkowych jednostek, wyboru z kilku startów, zaufania, zadań, żądań, dziedzictwa i przebudzeń.
