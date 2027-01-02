# Bossowie, mniejsi przeciwnicy i wydarzenia

Uzupełnia `WILDS.md`. Kod: `src/core/sim/spoils.ts` (kto żyje, co zostawia, kogo budzi), `src/core/sim/foes.ts` (potwór jako kompanie na polu bitwy), `src/core/sim/war.ts` (sama bitwa), `src/core/data/spoils.ts` (typy). Interfejs: `HuntPanel.tsx` („Łowy”, okno wydarzenia), `WildsPanel.tsx`.

## Kto mieszka na mapie

| | Ile | Jak dochodzi do walki | Po porażce |
|---|---|---|---|
| Boss | 524 | czerwony napada na armię, która wejdzie; żółtego trzeba zaatakować | znika na zawsze, zawsze zostawia wydarzenie |
| Mniejszy przeciwnik | ok. 500 miejsc | napada od razu na każdą armię, która wejdzie | drobny łup; wraca po 18 miesiącach, jeśli ziemia nadal jest niczyja |
| Władca krainy | 50 (1 na krainę) | śpi, potem jak boss | znika na zawsze, legendarny relikt i wydarzenie |
| Pradawny | 4 | budzi się po śmierci 4, 8, 12 i 16 władców | jak wyżej |

Zwiadowcy i budowniczowie przechodzą bez walki. Czerwoni (wrogi boss, mniejszy przeciwnik, władca) napadają na każdą armię i blokują założenie posterunku oraz osadników. Obóz bandytów też przyjmuje bitwę od razu po wejściu armii.

## Nowa kampania losuje mapę

`rules.spawn` w `spoils.json`, losowanie w `SpoilsSystem.scatter` (ziarno z `Engine.newGame`, w przeglądarce losowe):

- potwory do 3 dróg od osady startowej żywego państwa zachowują siłę z listy i jej nie ukrywają (`soft`), żeby młode państwo mogło je pokonać,
- stoi 45% bossów i 30% miejsc z mniejszymi przeciwnikami (razem ok. co czwarte miejsce), nigdy tam, gdzie ktoś już jest; każda kraina zachowuje co najmniej jednego bossa,
- siła każdego (poza śpiącymi) jest mnożona przez 1,25–1,75,
- 35% bossów i wszyscy władcy mają **ukrytą moc** (☠), dopóki gracz z nimi nie walczy.

Stare zapisy nie mają losowania i zostają jak były.

## Czerwoni i żółci

Humanoidy, nieumarli i demony mają usposobienie z własnych arkuszy. Wśród zwierząt, istot wodnych, pająków, żywiołaków, konstruktów i smoków czerwone są tylko te, które według opisu polują na ludzi; reszta jest żółta. Lista: `scripts/spoils/temper.txt`. Żółte z `turns` czerwienieją, gdy ktoś osiądzie w ich miejscu lub obok (8% na miesiąc) albo gdy ich zaatakuje i przegra.



## Trudność

- Siła rośnie z odległością (liczbą dróg) od najbliższej stolicy startowej, od ok. 320 do ok. 8000. Dawna siła z lore (`scripts/spoils/lore-strength.json`) przesuwa wynik w górę lub w dół.
- Boss walczy naprawdę: jedna bardzo twarda „kompania” (55% siły) i świta zależna od gatunku. Pola `fearless` (nie łamie się od otoczenia) i `ferocity` (bije mocniej, niż mówi jego siła) wyrównują to, że jest sam przeciw szeregom.
- Cel strojenia: równa siła to rzut monetą, 1,25 siły zwykle wygrywa i traci ok. 40–50% ludzi, 1,6 siły wygrywa prawie zawsze i traci ok. 30%. Sprawdzenie: `npx tsx scripts/spoils/trials.ts beast,undead boss foot`.
- Boss, który wygrał, zostaje ranny i odzyskuje 10% siły na miesiąc. Można go więc zmęczyć kilkoma armiami.

## Wydarzenia

Po każdym bossie losuje się jedno wydarzenie z wyborami (`StoryBook`, ten sam silnik co w dungeonach). Pula każdego bossa ma ok. 37 pozycji: 6 własnych (tylko dla tego bossa, waga 80 każda), 10 dla gatunku, 5 dla krajobrazu, 16 wspólnych. Własne wypadają w ok. 9 na 10 losowań. W 5% przypadków pada stare krótkie wydarzenie z `wilds.json`. Walidator pilnuje minimum 20 w puli i minimum 6 własnych.

Pierwsze własne wydarzenie bossa jest w `scripts/spoils/bosses-*.txt` (władcy: `elders.txt`, `ancients.txt`), dalsze w `scripts/spoils/own-*.txt`. Żeby dopisać następne, wystarczy dodać pod `= id bossa` kolejny wpis `# Tytuł | tekst` z wyborami i uruchomić `npx tsx scripts/spoils/build.ts`.

Skutki: surowce (rosną z siłą bossa), zwiadowca, przedmiot dla zwiadowców, relikt, premia czasowa, złoże, straty w armii, nic albo przebudzenie. Zwiadowcy i przedmioty trafiają do systemu z `DELVES.md` (`grantScout`, `grantItem`), relikty do `FactionState.items`.

Razem jest ich 3468: po 6 dla 524 bossów i 54 śpiących. Bossowie z gęstych krain mają wszystkie swoje wydarzenia w `own-11.txt` do `own-22.txt`. Nowy boss bez 6 własnych wydarzeń to błąd walidatora, więc trzeba je dopisać razem z nim.

## Budzenie

- Skutek „przebudzenie”: jeśli nie żyje co najmniej 34% bossów krainy, wstaje jej władca. W innym razie jeden z żywych bossów robi się wrogi i silniejszy o 35%.
- Po śmierci 67% bossów krainy władca wstaje na pewno.
- Obudzony władca co 6 miesięcy pustoszy zajętą osadę w zasięgu 2 dróg (pradawny 4), chyba że stoi tam armia warta co najmniej 60% jego siły.

## Państwa komputera

`WildsSystem.aiHunt`/`aiMuster`: stawiają koszary i trzymają stałe wojsko (400 mocy na osadę, najwyżej 8000, albo tyle, ile potrzeba na najsłabszą przeszkodę), werbują oddziały własnego ludu, a przy pełnym limicie dobudowują koszary. Atakują to, co im zagradza drogę, gdy mają 1,25 siły przeciwnika. Po przegranej z potworem wracają dopiero z 1,4 mocy, z którą przegrali (`GameState.ai`, pamięć na 5 lat).

`runAi` buduje i rozrasta się w tym samym miesiącu, każdy wolny oddział zwiadowców szuka dalej (do trzech). Nowe osady państwo bierze przy dodatnim przychodzie złota albo gdy skarbiec pokrywa niedobór przez 60 miesięcy. `rules.aiIncome` w `base.json` to stały dodatek dla państw komputera („Zaplecze stolicy”).

## Dane

Treść pisze się w arkuszach `scripts/spoils/*.txt`, a `npx tsx scripts/spoils/build.ts` składa z nich `spoils.json` i `relics.json` oraz ustawia siły w `wilds.json` i `wilds-places.json` (potwory gęstych krain; po zmianie ich arkusza `scripts/zones/dense/monsters.txt` uruchom najpierw `npx tsx scripts/places-wilds.ts`). Siły potworów zmieniaj więc przez arkusze, nie wprost w JSON-ie.

## Looks in battle

Every monster has a figure sheet and a drawn size by its threat (`src/core/data/monster-forms.json`, `src/core/sim/monsterForms.ts`): a footman is 1, a murloc 0.7, a dragon boss up to 5.5. Sheets still to paint are in `docs/grafiki/23-zolnierze.md`; after `python3 tools/units/slice.py <name>` the game shows them by itself. Looks only.
