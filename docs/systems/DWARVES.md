# Rasy: ludzie i krasnoludy

Gracz wybiera rasę na początku kampanii: ludzi (Stormwind), krasnoludy (Ironforge), orków (Orgrimmar) albo taurenów (Thunder Bluff). Dwie ostatnie opisuje [ORCS_AND_TAURENS.md](ORCS_AND_TAURENS.md). Każda rasa ma własne budynki, kompanie, bohaterów i część drzewa badań. Pozostałymi królestwami kieruje wtedy AI. Rasy nie zmienia się w trakcie kampanii.

## Czym różnią się rasy

| Obszar | Ludzie | Krasnoludy |
|---|---|---|
| Rozwój | wszerz, na każdym terenie | w głąb: „Głębie” pod górską osadą |
| Teren | wszędzie tak samo | góry, wzgórza, śniegi, pustkowia i wulkany +10%, równiny, lasy i mokradła −12% |
| Ludność | przyrost +20% | więcej miejsca (+10%), wolniejszy przyrost (−25%) |
| Armia | jazda, łuki, magowie, kapłani | proch, runy, szamani, ciężka piechota; marsz −10%, limit wojskowy +3 |
| Własny system królestwa | Parlament pięciu stanów | Rada klanów |
| Własny system osady | przywileje miejskie | Głębie |
| Gospodarka | żywność +10%, badania społeczne +10% i magii +5%, nowe osady tańsze; ruda −12%, kamień −8%, armia droższa o 15% | ruda, kamień i materiały wojskowe +15%, nowe osady droższe |

Całość danych jest w `public/data/content/races.json`: cechy, 42 budynki, 15 kompanii, 12 kandydatów i 7 bohaterów epickich, własne karty badań obu ras oraz Parlament i przywileje ludzi. Podział drzewa opisują [technologie](TECHNOLOGY.md). Wyposażenie krasnoludów jest w `src/core/data/armory.ts` (`dwarfGear`).

## Ludzie: stany i Parlament

Królestwo ma pięć stanów: możnych, duchowieństwo, gildie, gmin i Kolegium magów. Każdy ma przychylność (0–100) i udział w głosach. Głosy zależą od budynków i przywilejów miejskich.

- Od 65 stan daje premię, do 30 karę. Przychylność co miesiąc zbliża się do poziomu wynikającego z praw, przywilejów i badań.
- Parlament można zwołać raz na 12 miesięcy. Pierwsze posiedzenie jest darmowe, następne kosztują wpływy. Izba dostaje trzy z 16 ustaw, a gracz poddaje pod głosowanie jedną.
- Stan głosuje według stosunku do ustawy, przychylności i obietnicy. Obietnica kosztuje zasoby i działa do końca posiedzenia. Panel pokazuje wynik przed głosowaniem i nic w nim nie jest losowe.
- Obowiązywać mogą dwa prawa, z badaniami do pięciu. Prawo można uchylić, co zraża jego zwolenników.
- Stany przychodzą z petycjami (17 zdarzeń, każde z dwiema decyzjami). Część pojawia się tylko u wzburzonych.

## Ludzie: przywileje miejskie

Osada od poziomu 2 może dostać jeden z pięciu przywilejów: targ, gród rycerski, katedrę, wolną gromadę albo akademię. Plony rosną z poziomem osady, a wdzięczny stan zyskuje przychylność i głosy. Zmiana kosztuje więcej i obraża poprzedni stan. Podbite miasto traci przywilej.

## Krasnoludy: Głębie

Osada na skale (góry, wzgórza, śniegi, pustkowia, wulkany) może mieć do pięciu poziomów Głębi. Budowniczowie drążą je jako osobny projekt, a kolejny poziom wymaga wyższego poziomu osady. Stolica zaczyna z pierwszym.

- Poziom daje wydobycie, miejsca mieszkalne, sektor lub dwa dzielnic i po jednej parceli w centrum. Wydobycie najniższego poziomu zastępuje poprzednie i zależy od obsady.
- Każdy poziom podnosi miesięczny **niepokój** (0–100). Zmniejszają go: spokojniejsze tempo pracy, budynek Straż głębin, armia w osadzie, badania i gubernator. Panel osady rozpisuje te źródła.
- Tempo pracy: ostrożnie, równym tempem albo pełną parą.
- Powyżej progu (30) co miesiąc może wydarzyć się coś z 14 zdarzeń. Każde ma dwie lub trzy decyzje, a przy ryzykownych gracz widzi szansę powodzenia. Zdarzenia nie da się zamknąć bez decyzji. Najgorsze skutki to utrata mieszkańców i zawalenie najniższego poziomu.
- AI decyduje samo i trzyma niepokój w ryzach.

## Krasnoludy: Rada klanów

Radzie przewodzi jeden z pięciu klanów i narzuca premię oraz wadę. Pierwszy wybór jest darmowy. Zmiana kosztuje wpływy i jedność i jest możliwa raz na 12 miesięcy.

## Surowce tylko dla krasnoludów

Kamień runiczny (`runestone`) i ognista sól (`firesalt`) leżą też na ziemiach ludzi, którzy sami ich nie używają (`usedBy` w definicji surowca). Złoże może zagospodarować każda rasa, a górny pasek pokazuje te surowce ludziom dopiero wtedy, gdy je mają. Zakład wydobywczy nie zajmuje parceli.

## Zdobywanie miast

Budynek krasnoludzki wskazuje ludzki odpowiednik (`counterpart`). Po podboju, traktacie albo sprzedaży miasta budynki zamieniają się na odpowiedniki nowego właściciela, z zachowaniem poziomów i dzielnic. Budynki bez odpowiednika zostają i działają. Tak samo wczytywany jest starszy zapis, w którym Ironforge miało ludzkie budynki.

## Królestwa komputera

AI dostaje co miesiąc `rules.aiIncome` i buduje najpierw żywność, potem złoto. To ta sama reguła co w PR 109, rozszerzona o budynki rasy: krasnoludy stawiają własne groty uprawne, a nie ludzkie farmy.

## Kod

- `src/core/data/races.ts`: typy, łączenie danych ras z treścią wspólną, `playAs`.
- `src/core/sim/races.ts`: `RaceSystem` (`engine.races`), Głębie, Rada klanów, przejmowanie miast.
- `src/core/sim/estates.ts`: `EstateSystem` (`engine.races.estates`), stany, Parlament, przywileje, petycje.
- `src/game/ui/StartScreen.tsx`, `EstatesPanel.tsx`, `DeepsPanel.tsx`, `RaceSection.tsx`, `raceArt.tsx`.
- `?realm=f_ironforge` albo `?realm=f_crown` w adresie pomija wybór rasy.

Nowa rasa to wpis w `races.json` albo osobny plik w `races/` (`RACE_FILES`) i `race` przy frakcji w scenariuszu. Frakcja bez `race` używa ludzkich budynków, wojsk i kart, ale nie ma ludzkich cech ani Parlamentu.

## Grafiki

Plik w `src/game/art/<rasa>/<grupa>/` (`dwarf`, `human`, `orc` albo `tauren`) pokazuje się sam po nazwie. Dopóki go nie ma, gra rysuje zastępnik. Grupy: `scenes`, `companies`, `leaders`, `buildings`, `research`, `gear`. Przyrostek `-1` do `-5` oznacza poziom budynku lub rangę kompanii.
