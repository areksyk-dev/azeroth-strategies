# Wyprawy do dungeonów

Drużyna pięciu zwiadowców schodzi do dungeonu, a gracz podejmuje decyzje w kolejnych wydarzeniach. System zastąpił dawne wykopaliska.

- Dane: `public/data/content/delves.json` (zasady, profesje, imiona, sprzęt, wspólne wydarzenia), dungeony i ich własne sceny w `wilds.json`.
- Logika: `src/core/sim/delves.ts` (`engine.delves`), wydarzenia z wyborami: `src/core/sim/stories.ts` (wspólne z wyprawami morskimi i potworami).
- Ekran: `src/game/ui/DelvePanel.tsx`, okno wydarzenia `StoryWindow.tsx`.
- Obrazki są zastępcze (glify ról i miejsc na sprzęt), czekają na grafikę.

## Drużyna
- Skład: 1 obrońca, 1 uzdrowiciel, 3 napastników. Bez kompletu pięciu osób drużyna nie maszeruje, nie rozpoznaje miast i nie wchodzi do dungeonu. Pilnuje tego `DelveSystem.busy`, z którego korzystają wszystkie rozkazy ruchu.
- Każda drużyna na początku gry jest pełna. Zwerbowany przywódca zwiadowców staje się jej kapitanem i jedną z pięciu osób. Nowa drużyna zaczyna od samego kapitana; resztę się zatrudnia (4 oferty na kwartał) albo znajduje.
- Poziomy 1–30. Doświadczenie na poziom: 55 × poziom^1,35. Dungeony o ponad 3 poziomy łatwiejsze od postaci uczą coraz mniej.
- Statystyki: Siła, Pancerz, Wytrzymałość, Leczenie, Spryt, Wiedza. Profesja (11) decyduje o podziale punktów, sprzęt dodaje resztę.
- Skład można zmieniać, gdy drużyna stoi we własnym mieście. Przegrana drużyna nie traci nikogo ani niczego: leczy rany przez 30 dni + 2 na poziom dungeonu.

## Sprzęt
708 przedmiotów, 9 miejsc na postać, 5 jakości. Przedmiot ma rolę i poziom. Epickie i legendarne leżą tylko w konkretnych dungeonach (`dungeon` w danych). Losowanie faworyzuje rzeczy, których królestwo jeszcze nie ma. Niczego nie da się stracić.

## Przebieg wyprawy
1. Rozkaz `delve`: drużyna idzie drogą na miejsce.
2. Co 6–11 dni jedno wydarzenie; ich liczba (3–15) zależy od dungeonu. Łańcuchy mogą dołożyć najwyżej 3 dodatkowe po jednym zaplanowanym.
3. Pula: własne sceny dungeonu (razem 553) i 114 wspólnych wydarzeń dobieranych po motywach (`tags`) i poziomie. Ostatnie wydarzenie to finał.
4. Wybór może sprawdzać walkę, obronę, leczenie, skradanie albo wiedzę. Szansa = 60% + 0,9 × (umiejętność drużyny / oczekiwana − 1), w granicach 5–97%. Oczekiwana wartość jest liczona ze średniego sprzętu z danego poziomu, więc nowe przedmioty nie wymagają nowych progów.
5. Nieudane wybory zabierają kondycję. Przy 0 drużyna przegrywa i traci połowę zapasów z tej wyprawy. Zawrócić można w każdym wydarzeniu, z całym łupem.
6. Dungeon odpoczywa 120 dni + 6 na poziom po ukończeniu, 45 dni po odwrocie lub porażce.

„Kapitan decyduje sam” prowadzi wyprawę bez pytań; tak samo grają królestwa komputera. Wybór czekający na gracza zatrzymuje grę, ale można go odłożyć i grać dalej.

Nagrody: doświadczenie, sprzęt, złoto i surowce, nowi zwiadowcy, generałowie. Złoża, premie i technologie ze scen dungeonu są jednorazowe.

## Czyj jest dungeon
Na ziemi niczyjej wejdzie każdy, w zajętym mieście tylko właściciel. Właściciel może odstąpić innemu królestwu 1 lub więcej wejść (`lend`); dopóki nie zostaną zużyte, sam nie wejdzie. Umowa gaśnie też po 24 miesiącach, po utracie miasta albo w razie wojny między stronami.

Dla innych systemów: `lendable`, `canLend`, `lend`, `accessValue`, `loanAt`, `spareItems`, `itemValue`, `moveItem` (handel) oraz `grantItem`, `grantScout` (nagrody z potworów i mórz).

## Balans
Symulacja jednej drużyny, która zna wszystkie dungeony i idzie do najtrudniejszego z szansą co najmniej 50%: poziom 5 po ok. 0,7 roku, 10 po 2,5, 20 po 8, 30 po 12–14. W kampanii wolniej, bo drużyna też rozpoznaje miasta.

## Dungeony
| Poziom | Dungeon | Miejsce | Trudność | Wydarzeń | Własnych scen |
|---|---|---|---|---|---|
| 1 | Cellars of the Cold Manor | Cold Hearth Manor (Eastern Kingdoms) | Łatwy | 3 | 4 |
| 1 | Cellars of the Cracked Sanctum | East Sanctum (Eastern Kingdoms) | Łatwy | 3 | 4 |
| 1 | Echoing Burrows | Stillpine Hold (Kalimdor) | Łatwy | 3 | 4 |
| 1 | Fargodeep Mine | Fargodeep Mine (Eastern Kingdoms) | Łatwy | 3 | 15 |
| 1 | Hollow beneath the Ice | Helm's Bed Lake (Eastern Kingdoms) | Łatwy | 3 | 4 |
| 1 | Roots under the Village | Starbreeze Village (Kalimdor) | Łatwy | 3 | 4 |
| 1 | Windworn Caves | Palemane Rock (Kalimdor) | Łatwy | 3 | 4 |
| 2 | Chasm of Ragefire | Ragefire Chasm (Kalimdor) | Łatwy | 3 | 15 |
| 2 | Grottoes beneath the Lighthouse | Westfall Lighthouse (Eastern Kingdoms) | Łatwy | 3 | 15 |
| 2 | The Sunken Customs House | Theramore Isle (Kalimdor) | Łatwy | 3 | 4 |
| 3 | Barrow of the Stone Cairn | Stone Cairn Lake (Eastern Kingdoms) | Łatwy | 4 | 15 |
| 4 | The Deadmines | Moonbrook (Eastern Kingdoms) | Łatwy | 4 | 15 |
| 5 | Caverns of Wailing | Wailing Caverns (Kalimdor) | Łatwy | 5 | 15 |
| 5 | Vaults of the Tower of Azora | Tower of Azora (Eastern Kingdoms) | Łatwy | 5 | 15 |
| 7 | Towers of Shadowfang Keep | Shadowfang Keep (Eastern Kingdoms) | Średni | 5 | 15 |
| 8 | Temple of Blackfathom | Blackfathom Depths (Kalimdor) | Średni | 6 | 15 |
| 9 | Cells of Baradin Hold | Baradin Hold (Eastern Kingdoms) | Średni | 6 | 15 |
| 10 | Depths of Gnomeregan | Gnomeregan (Eastern Kingdoms) | Średni | 7 | 15 |
| 10 | Thorns of Razorfen | Razorfen Kraul (Kalimdor) | Średni | 7 | 15 |
| 12 | Barrows of Razorfen | Razorfen Downs (Kalimdor) | Trudny | 8 | 15 |
| 13 | Halls of the Scarlet Monastery | Scarlet Monastery (Eastern Kingdoms) | Trudny | 8 | 15 |
| 14 | Vaults of Uldaman | Uldaman (Eastern Kingdoms) | Trudny | 8 | 15 |
| 15 | City of Zul'Farrak | Zul'Farrak (Kalimdor) | Trudny | 9 | 15 |
| 16 | Caverns of Maraudon | Maraudon (Kalimdor) | Trudny | 9 | 15 |
| 17 | Sunken Temple of Atal'Hakkar | Temple of Atal’Hakkar (Eastern Kingdoms) | Trudny | 10 | 15 |
| 18 | Depths of Blackrock | Blackrock Mountain (Eastern Kingdoms) | Trudny | 10 | 15 |
| 19 | Halls of Dire Maul | Dire Maul (Kalimdor) | Bardzo trudny | 10 | 15 |
| 19 | Spire of Blackrock | Blackrock Stronghold (Eastern Kingdoms) | Bardzo trudny | 10 | 15 |
| 20 | Burning Streets of Stratholme | Stratholme (Eastern Kingdoms) | Bardzo trudny | 11 | 15 |
| 20 | School of Caer Darrow | Caer Darrow (Eastern Kingdoms) | Bardzo trudny | 11 | 15 |
| 22 | Temple City of Zul'Gurub | Zul’Gurub (Eastern Kingdoms) | Bardzo trudny | 12 | 15 |
| 23 | Lair of the Broodmother | Onyxia's Lair (Kalimdor) | Bardzo trudny | 12 | 15 |
| 24 | Depths of the Molten Core | Ashen Shaft (Eastern Kingdoms) | Bardzo trudny | 13 | 15 |
| 24 | Halls of Zul'Aman | Zul'Aman (Eastern Kingdoms) | Bardzo trudny | 13 | 15 |
| 25 | Lair of Blackwing | Terror Wing Path (Eastern Kingdoms) | Bardzo trudny | 13 | 15 |
| 26 | Halls of Karazhan | Karazhan (Eastern Kingdoms) | Legendarny | 13 | 15 |
| 26 | Temple of Ahn'Qiraj | Ahn'Qiraj (Kalimdor) | Legendarny | 13 | 15 |
| 27 | Halls of Grim Batol | Grim Batol (Eastern Kingdoms) | Legendarny | 14 | 15 |
| 28 | Necropolis over Stratholme | Acherus Watch (Eastern Kingdoms) | Legendarny | 14 | 15 |
| 28 | Paths of Time | Caverns of Time (Kalimdor) | Legendarny | 14 | 15 |
| 29 | Terrace of the Magisters | Magisters' Terrace (Eastern Kingdoms) | Legendarny | 15 | 15 |
| 30 | Sunwell Halls | Sunwell Plateau (Eastern Kingdoms) | Legendarny | 15 | 15 |
