# Rasy i krasnoludy

Gracz wybiera rasę na początku kampanii: ludzi (Stormwind) albo krasnoludy (Ironforge). Każda rasa ma własne budynki, kompanie, bohaterów i część drzewa badań. Drugim królestwem kieruje wtedy AI. Rasy nie zmienia się w trakcie kampanii.

## Czym różnią się krasnoludy

| Obszar | Ludzie | Krasnoludy |
|---|---|---|
| Rozwój | wszerz, na każdym terenie | w głąb: „Głębie” pod górską osadą |
| Teren | wszędzie tak samo | góry, wzgórza, śniegi, pustkowia i wulkany +10%, równiny, lasy i mokradła −12% |
| Ludność | szybki przyrost | więcej miejsca (+10%), wolniejszy przyrost (−25%) |
| Armia | jazda, łuki, magowie, kapłani | proch, runy, szamani, ciężka piechota; marsz −10%, limit wojskowy +3 |
| Rada | trzy urzędy | trzy urzędy i Rada klanów |
| Gospodarka | uniwersalna | ruda, kamień i materiały wojskowe +15%, nowe osady droższe |

Całość danych jest w `public/data/content/races.json`: cechy, 42 budynki, 15 kompanii, 12 kandydatów i 7 bohaterów epickich, 60 własnych kart badań w sześciu gałęziach, nazwy i efekty kart wspólnych. Wyposażenie krasnoludów jest w `src/core/data/armory.ts` (`dwarfGear`).

## Głębie

Osada na skale (góry, wzgórza, śniegi, pustkowia, wulkany) może mieć do pięciu poziomów Głębi. Budowniczowie drążą je jako osobny projekt, a kolejny poziom wymaga wyższego poziomu osady. Stolica zaczyna z pierwszym.

- Poziom daje wydobycie, miejsca mieszkalne, sektor lub dwa dzielnic i po jednej parceli w centrum. Wydobycie najniższego poziomu zastępuje poprzednie i zależy od obsady.
- Każdy poziom podnosi miesięczny **niepokój** (0–100). Zmniejszają go: spokojniejsze tempo pracy, budynek Straż głębin, armia w osadzie, badania i gubernator. Panel osady rozpisuje te źródła.
- Tempo pracy: ostrożnie, równym tempem albo pełną parą.
- Powyżej progu (30) co miesiąc może wydarzyć się coś z 14 zdarzeń. Każde ma dwie lub trzy decyzje, a przy ryzykownych gracz widzi szansę powodzenia. Zdarzenia nie da się zamknąć bez decyzji. Najgorsze skutki to utrata mieszkańców i zawalenie najniższego poziomu.
- AI decyduje samo i trzyma niepokój w ryzach.

## Rada klanów

Radzie przewodzi jeden z pięciu klanów i narzuca premię oraz wadę. Pierwszy wybór jest darmowy. Zmiana kosztuje wpływy i jedność i jest możliwa raz na 12 miesięcy.

## Surowce tylko dla krasnoludów

Kamień runiczny (`runestone`) i ognista sól (`firesalt`) leżą też na ziemiach ludzi, którzy sami ich nie używają (`usedBy` w definicji surowca). Złoże może zagospodarować każda rasa, a górny pasek pokazuje te surowce ludziom dopiero wtedy, gdy je mają. Zakład wydobywczy nie zajmuje parceli.

## Zdobywanie miast

Budynek krasnoludzki wskazuje ludzki odpowiednik (`counterpart`). Po podboju, traktacie albo sprzedaży miasta budynki zamieniają się na odpowiedniki nowego właściciela, z zachowaniem poziomów i dzielnic. Budynki bez odpowiednika zostają i działają. Tak samo wczytywany jest starszy zapis, w którym Ironforge miało ludzkie budynki.

## Kod

- `src/core/data/races.ts`: typy, łączenie danych ras z treścią wspólną, `playAs`.
- `src/core/sim/races.ts`: `RaceSystem` (`engine.races`), Głębie, Rada klanów, przejmowanie miast.
- `src/game/ui/StartScreen.tsx`, `DeepsPanel.tsx`, `RaceSection.tsx`, `raceArt.tsx`.
- `?realm=f_ironforge` albo `?realm=f_crown` w adresie pomija wybór rasy.

Nowa rasa to wpis w `races.json` i `race` przy frakcji w scenariuszu.

## Grafiki

Plik w `src/game/art/dwarf/<grupa>/` pokazuje się sam po nazwie. Dopóki go nie ma, gra rysuje zastępnik. Grupy: `scenes`, `companies`, `leaders`, `buildings`, `research`, `gear`. Przyrostek `-1` do `-5` oznacza poziom budynku lub rangę kompanii.
