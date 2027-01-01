# Śpiące potęgi i starty w osadach

Dane: `public/data/scenarios/azeroth.json` (`starts`, `powers`). Logika: `raisePower` w `src/core/sim/engine.ts`.

Nowa kampania na wspólnej mapie: państwa ras zaczynają w jednej osadzie, a dawne stolice należą do śpiących potęg. Scenariusze pojedynczych kontynentów zostają bez zmian.

## Starty (`starts`)

Goldshire, Kharanos, Razor Hill, Bloodhoof (z masztem dla sterowca), Brill, Falconwing, Dolanaar, Azure Watch. Wpis nadpisuje nazwę, stolicę, podkrainy i port frakcji.

## Wybór startu (etap 2)

`starts.<frakcja>.startChoices` to lista miejsc (pierwsze jest domyślne): podkraina, nazwa, trudność, opis i ewentualna przystań. Gracz wybiera na ekranie startowym (`?start=<podkraina>`), a komputer losuje ze swojej listy przy nowej kampanii (`rollStarts` w `src/core/data/races.ts`). Wybrane miejsce trzyma `FactionState.capital`, więc zapis go pamięta.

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

## Zaufanie, zadania i żądania (etap 3)

Logika: `src/core/sim/powers.ts` (`engine.powers`), dane: `public/data/content/powers.json`, panel „Potęgi” (`src/game/ui/PowersPanel.tsx`). Dotyczy tylko gracza; komputer nie robi zadań.

- Zaufanie 0–100. Start: 20 u potęgi własnej rasy, 10 w tym samym bloku, 0 poza nim. Rośnie za zadania (5 na potęgę, potem od nowa z większymi wymaganiami).
- 20: układ handlowy. 40: pożyczka i najemna armia. 60: wyjątkowa jednostka (do 3). 80: odsiecz, gdy wróg stoi na naszej ziemi.
- Co 5 lat (pierwszy raz po 3) potęga żąda daniny albo opuszczenia osady przy swoich murach. Odmowa lub 6 miesięcy ciszy: −20 zaufania i wyprawa karna, która bierze 30% złota i żywności, chyba że w celu stoi równie silne wojsko. Wyprawa nie toczy bitwy.
- Osiem wyjątkowych kompanii (`pw_*` w `base.json`, `recruitable: false`) stoi też w armiach potęg.

## Przejęcie potęgi (etap 4)

Liczby w `powers.json` → `rules.succession`.

- **Dziedzictwo** (tylko potęga własnego ludu): zaufanie 80 i trzy wielkie zadania. Stolica z budynkami staje się naszą stolicą, przechodzi trzy czwarte armii (w górę), reszta znika.
- **Przewrót** (tylko własny lud): zaufanie 40, agenci (300 złota, 60 wpływów, 12 miesięcy). Po haśle: wojna, połowa armii przechodzi do nas, umocnienia stolicy nie mają załogi, zajęcie trwa 10 dni. Miasto traci 25% mieszkańców i staje się naszą stolicą. Pokój przed zajęciem kasuje przewrót.
- **Podbój** (dowolna potęga): wojnę można wypowiedzieć przy mocy armii co najmniej 1,5× ich. Zajęcie stolicy daje miasto i łupy. Każda rozbita armia potęgi: +60 badań w każdej dziedzinie i 35% szansy na ich wyjątkowy oddział.
- Komputer nie może wypowiadać wojny potęgom. Wyjątkowych technologii potęg jeszcze nie ma.

## Przebudzenie i wojna tytanów (etap 5)

Logika: `src/core/sim/awakening.ts`, liczby: `powers.json` → `rules.awakening`, powody: `powers.<profil>.wake`.

- Po 60. roku kampanii, gdy potęga trzyma stolicę i w promieniu dwóch dróg: Stormwind (obca osada lub silny sąsiad), Ironforge (obcy przy złożach rudy), Thunder Bluff i Darnassus (obca osada), Undercity i Silvermoon (obca armia), Exodar (demony). Orgrimmar: wrogie mocarstwo z 10 osadami albo słaby lud-dziedzic.
- Przebudzona potęga dostaje skarbiec, buduje i zakłada osady jak inne państwa, werbuje armię co 2 lata (do dwóch ponad stan), jej armie idą na wrogie miasta. Nie płaci żołdu.
- Ultimatum na 6 miesięcy: wasalstwo, neutralność za 15% dochodu przez 10 lat albo wojna. Milczenie to opór.
- Po 100. roku, gdy Stormwind i Orgrimmar nie śpią: wojna tytanów, państwa dołączają według bloków, gracz może wybrać stronę. Neutralni zawierają sojusze zwykłym systemem.
- Przebudzona potęga bez własnej wojny dołącza do wojny przeciw Pladze.
- Stracone armie potęg wracają, jedna na 5 lat.
- Przebudzonej nie da się przejąć dziedzictwem ani przewrotem; żądania ustają.

## Starsze zapisy

Kampania zapisana wcześniej toczy się po staremu: potęgi nie mają w niej miast ani armii, a `FactionState.capital` trzyma dawną stolicę państwa.

## Jeszcze nie ma

Wyjątkowych technologii potęg i dostępu do ich portów.
