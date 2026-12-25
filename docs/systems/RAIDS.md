# Rajdy armii

Dziesięć rajdów w dziewięciu miejscach Eastern Kingdoms i Kalimdoru. Zdobywają je armie, nie drużyny zwiadowców. Outland nie istnieje w grze, Northrend dojdzie później.

- Dane: `public/data/content/raids.json`, pisane z arkuszy `scripts/raids/*.txt` poleceniem `npx tsx scripts/raids/build.ts` (składnia arkusza jest na początku tego pliku). Nie edytuj JSON-a ręcznie.
- Logika: `src/core/sim/raids.ts` (`engine.raids`), granice i wrogie ziemie: `src/core/sim/borders.ts` (opis w [DIPLOMACY.md](DIPLOMACY.md)).
- Ekran: `src/game/ui/raids/` (zakładka Rajdy, okno w rogu, okna wydarzeń i raportów, skarbiec, galeria).
- Balans: `npx tsx scripts/raids/trials.ts [rajd] [normal|heroic] [gry]` rozgrywa całe rajdy.
- Nazwy rajdów, krain i ludów są kanoniczne. Bossowie, trofea, artefakty, wydarzenia i rysunki są nasze własne, tak jak w dungeonach.

## Lista

| Rajd | Miejsce | Kontynent | Bossowie | Moc 1. bossa (Normal) | Miejsce na kompanie |
|---|---|---|---:|---:|---:|
| Zul'Gurub | Stranglethorn | Eastern Kingdoms | 10 | 2600 | 12 |
| Ruins of Ahn'Qiraj | Ahn'Qiraj, Silithus | Kalimdor | 6 | 2800 | 12 |
| Karazhan | Deadwind Pass | Eastern Kingdoms | 11 | 3400 | 10 |
| Zul'Aman | Ghostlands | Eastern Kingdoms | 6 | 4000 | 10 |
| Molten Core | Blackrock Mountain | Eastern Kingdoms | 10 | 4000 | 20 |
| Blackwing Lair | Blackrock Mountain | Eastern Kingdoms | 8 | 5000 | 20 |
| Onyxia's Lair | Dustwallow Marsh | Kalimdor | 1 | 5400 | 20 |
| Temple of Ahn'Qiraj | Ahn'Qiraj, Silithus | Kalimdor | 9 | 5600 | 20 |
| Hyjal Summit | Caverns of Time, Tanaris | Kalimdor | 5 | 6200 | 20 |
| Sunwell Plateau | Isle of Quel'Danas | Eastern Kingdoms | 6 | 6800 | 20 |

Rajdy zajęły miejsce dziewięciu dawnych dungeonów (`replaces`). Necropolis over Stratholme zostaje dungeonem, bo rajd Naxxramas należy do Northrend.

## Przebieg

1. **Droga.** Armia musi dojść do bramy sama, tak jak drużyna do dungeonu. Panel pokazuje dni marszu, naruszane granice i wrogie ziemie.
2. **Wejście.** Normal albo Heroic (bossowie × 1,6). Naraz mieści się 10, 12 albo 20 kompanii. Gracz widzi tylko sugerowaną moc pierwszego bossa.
3. **Przejście** do bossa trwa 9–18 dni. Między każdymi dwoma bossami wypadają 2–3 wydarzenia z puli 8 napisanych dla tego jednego przejścia (najpierw te, których gracz nie widział). Onyxia's Lair ma jednego bossa i 8 wydarzeń przed nim. Każde ma dwa wybory: pewny albo z szansą, którą poprawia generał.
4. **Boss.** Moc rośnie o losowe 4–14% z każdym następnym, rzut pada przy pierwszym wejściu. Moc kolejnych bossów widać dopiero po pierwszej walce z nimi. Bitwę można obejrzeć i prowadzić albo rozstrzygnąć automatycznie.
5. **Pod drzwiami** można: walczyć, rozbić obóz (6 dni, 6 żywności na kompanię, leczy 35% braków, raz na bossa), wezwać posiłki albo wycofać się.
6. **Posiłki.** Za każdą straconą kompanię można wprowadzić najwyżej dwie nowe. Muszą dojść do bramy. Wyleczeni ranni nie liczą się jako straty.
7. **Odwrót** zachowuje postęp. Powrót zaczyna się od tego samego bossa (5 dni drogi). Pobity boss zachowuje połowę ran.
8. **Odnowienie** po losowych 18–30 miesiącach od pierwszego wejścia. Kto przerwał wcześniej, wybiera wtedy: od nowa albo dalej od miejsca przerwania.

## Nagrody

- **Artefakt** zawsze po ostatnim bossie, 5 na rajd. Samo posiadanie daje mały bonus. Uruchomienie kosztuje surowce i daje bardzo mocny bonus na 6–14 miesięcy, potem artefakt śpi do końca odnowienia. Gdy frakcja ma już wszystkie, na Heroic dostaje heroiczną wersję (× 1,5), a poza tym budzi się któryś śpiący.
- **Trofeum** z pozostałych bossów (35% na Normal, 60% na Heroic): stały modyfikator państwa, gdy stoi w galerii. Galeria ma na początku 4 miejsca, każdy pierwszy raz ukończony rajd dodaje jedno, najwięcej 12. Każda frakcja ma własną: Royal Gallery w Stormwind, Hall of Explorers w Ironforge, Hall of Legends w Orgrimmarze itd.
- **Doświadczenie** kompanii i generałów po każdym bossie i z części wydarzeń.

## Czego jeszcze nie ma

- Frakcje AI nie chodzą na rajdy.
- Armia nie przepłynie morza na tej gałęzi, więc rajdy Kalimdoru są dostępne dla frakcji z Kalimdoru, a Eastern Kingdoms dla frakcji stamtąd. Transport armii statkami jest w PR 108 (`sail`); po połączeniu trzeba dodać go do drogi liczonej w panelu rajdu.
