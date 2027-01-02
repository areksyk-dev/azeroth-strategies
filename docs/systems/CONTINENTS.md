# Kontynenty: Eastern Kingdoms i Kalimdor

Gra toczy się na jednej mapie: scenariusz domyślny `azeroth` łączy oba kontynenty, z The Great Sea pośrodku. Państwo gracza wybiera się w menu gry (`?realm=f_orgrimmar`); pozostałe prowadzi komputer.

## Jak powstaje wspólna mapa
- `public/data/worlds/azeroth.json` nie zawiera geografii, tylko położenie kontynentów na wspólnej mapie (`parts`), nazwy mórz i zatoki przy portach (`inlets`). Każdy kontynent ma nadal własny plik: `continent-1.json` i `kalimdor.json`. Składa je `src/core/data/compose.ts` przy wczytaniu, tak samo scenariusze.
- Identyfikatory się nie zmieniają. Eastern Kingdoms zachowuje współrzędne, bo malowane mapy i atlasy są w nich narysowane. Kalimdor leży na ujemnych x (`WorldDef.origin`).
- Zapis z jednego kontynentu wczytuje się na wspólną mapę: drugi kontynent zaczyna od stanu początkowego.
- Edytor mapy pracuje na jednym pliku kontynentu (`editor.html?map=kalimdor`).

Wygląd mapy opisuje [INK_MAP.md](INK_MAP.md).

## Porty
Porty morskie i ich wielkość są w `public/data/content/naval.json` (`harbors`). Port daje właścicielowi stały dochód (`portIncome`: mały 6 złota, wielki 12 złota i 1 dobro miesięcznie) bez budynków i załogi. Splądrowany port daje tylko część. Stocznie, statki, przeprawy i wyprawy opisuje [NAVAL.md](NAVAL.md). Miejsca cumowania i zatoki wylicza `scripts/naval/harbors.py`; tam też jest lista portów.

## Zasady podziału
- Region (kraina) dzieli się na podregiony tak jak Elwynn i Westfall: jedno miejsce z lore = jeden podregion (komórka Woronoja), z rodzajem miejsca, terenem i jednym zdaniem opisu (`RegionDef.note`). Region ma opis klimatu (`AreaDef.climate`).
- Trakty (`highway`) łączą te same miejsca co w lore; ich przebieg, drogi boczne i ścieżki są nasze. Drogi boczne nie przechodzą przez granicę krainy, krainy łączą tylko przejścia z `links-*.txt`. Z każdego miejsca da się dojechać do każdego na tym samym kontynencie (pilnuje tego test).
- Zarys Kalimdoru jest naszym rysunkiem (`scripts/lib/kalimdorOutline.ts`): kierunki i sąsiedztwo z lore, linia brzegu własna.
- Stolice mają stałe id (rasy i budynki miast mogą się na nich opierać): `s_stormwind`, `s_ironforge`, `s_undercity`, `s_silvermoon_city`, `s_orgrimmar`, `s_thunder_bluff`, `s_darnassus`, `s_the_exodar`.
- Nowe tereny: śnieg, pustynia, sawanna, ziemie skażone zarazą, zaczarowany las.

## Granice i drogi
- Dwa miejsca są sąsiadami tylko wtedy, gdy droga między nimi biegnie po ich własnej ziemi. Jeśli wchodzi na cudzy podregion (rozwidlenie albo przejazd obok), trasa prowadzi przez tamto miejsce (`CityGraph`). Szlaki morskie zostają tak, jak są narysowane.
- Granice układa `npx tsx scripts/reshape-borders.ts`: przy drogach i miejscach ziemia idzie do najbliższego odcinka drogi, dalej od nich zostaje po staremu, wybrzeże się nie zmienia. **Po dodaniu dróg albo miejsc uruchom skrypt ponownie.**

## Gęstość
Każda kraina jest tak gęsta jak Elwynn (40) i Duskwood (30): zwykle 24–65 podregionów, mniej tylko na małych wyspach, w Gilneas City i na przełęczy Deadwind. Drugi podział zrobił `scripts/densify.ts` z arkuszy `scripts/zones/dense/*.txt` (nazwa, rodzaj, położenie, teren, opis). Stare miejsca zachowały id, położenie, id podregionu i potwory, więc scenariusze, porty i zapisy działają dalej; nowe miejsca w starym zapisie są niczyje.

Potwory nowych miejsc są osobno: `scripts/zones/dense/monsters.txt` → `npx tsx scripts/places-wilds.ts` → `wilds-places.json` (gra dołącza je do `wilds.json`). Ten skrypt można uruchamiać wielokrotnie.

## Skąd się biorą dane
Arkusze `scripts/zones/*.txt` (miejsca, drogi, góry, rzeki, jeziora, potwory, lochy) i `dungeon-themes.json` (wydarzenia i etapy lochów) → `scripts/split-continents.ts` → światy i `wilds.json`. Skrypt jest jednorazowy: na podzielonym świecie odmawia. Od teraz źródłem są pliki JSON; nazwę potwora albo opis zmienia się wprost w nich.

## Eastern Kingdoms
| Region | Podregiony | Główne tereny | Rzadkie potwory | Lochy i rajdy |
|---|---|---|---|---|
| Isle of Quel'Danas | 18 | Jesienne pogórze, Skażona ziemia, Pola uprawne | 7 | Sunwell Halls, Terrace of the Magisters |
| Eversong Woods | 41 | Jesienne pogórze, Pola uprawne, Las | 10 | – |
| Ghostlands | 37 | Skażony las, Las, Wzgórza | 11 | Halls of Zul'Aman |
| Eastern Plaguelands | 50 | Skażona ziemia, Wzgórza, Las | 15 | Burning Streets of Stratholme, Necropolis over Stratholme |
| Western Plaguelands | 29 | Skażona ziemia, Wzgórza, Las | 11 | School of Caer Darrow |
| Tirisfal Glades | 39 | Skażony las, Pola uprawne, Mokradła | 12 | Halls of the Scarlet Monastery |
| The Hinterlands | 35 | Las, Wzgórza, Zaczarowany las | 11 | – |
| Silverpine Forest | 31 | Skażony las, Pola uprawne, Las | 9 | Towers of Shadowfang Keep |
| Hillsbrad Foothills | 24 | Wzgórza, Równiny, Pola uprawne | 6 | – |
| Arathi Highlands | 34 | Wzgórza, Sawanna, Pola uprawne | 9 | – |
| Gilneas | 28 | Wzgórza, Las, Pola uprawne | 7 | – |
| Gilneas City | 10 | Wzgórza, Las | 3 | – |
| Twilight Highlands | 43 | Wzgórza, Wulkaniczne pustkowie, Pola uprawne | 11 | Halls of Grim Batol |
| Wetlands | 37 | Mokradła, Wzgórza, Góry | 10 | – |
| Tol Barad | 19 | Skażony las, Wzgórza, Martwy teren skalny | 5 | Cells of Baradin Hold |
| Dun Morogh | 53 | Śnieżna kraina, Góry, Wzgórza | 14 | Depths of Gnomeregan |
| Tol Barad Peninsula | 8 | Wzgórza, Skażony las | 2 | – |
| Loch Modan | 27 | Wzgórza, Góry, Las | 7 | – |
| Badlands | 29 | Martwy teren skalny, Sawanna, Wzgórza | 9 | Vaults of Uldaman |
| Searing Gorge | 26 | Wulkaniczne pustkowie, Martwy teren skalny, Góry | 9 | – |
| Burning Steppes | 34 | Wulkaniczne pustkowie | 14 | Depths of Blackrock, Spire of Blackrock, Depths of the Molten Core, Lair of Blackwing |
| Elwynn Forest | 40 | Las, Równiny, Pola uprawne | 28 | Fargodeep Mine, Vaults of the Tower of Azora, Barrow of the Stone Cairn |
| Redridge Mountains | 27 | Jesienne pogórze, Pola uprawne | 12 | – |
| Westfall | 20 | Pola uprawne, Wzgórza, Równiny | 14 | The Deadmines, Grottoes beneath the Lighthouse |
| Swamp of Sorrows | 23 | Mokradła | 11 | Sunken Temple of Atal'Hakkar |
| Duskwood | 30 | Las, Wzgórza | 13 | – |
| Deadwind Pass | 14 | Martwy teren skalny | 9 | Halls of Karazhan |
| Blasted Lands | 28 | Spękana czerwona ziemia, Skażony las | 14 | – |
| Stranglethorn Vale | 59 | Dżungla | 25 | Temple City of Zul'Gurub |
| Alterac Mountains | 24 | Śnieżna kraina, Wzgórza | 8 | – |

## Kalimdor
| Region | Podregiony | Główne tereny | Rzadkie potwory | Lochy i rajdy |
|---|---|---|---|---|
| Teldrassil | 27 | Zaczarowany las | 9 | – |
| Bloodmyst Isle | 24 | Skażony las | 6 | – |
| Azuremyst Isle | 25 | Zaczarowany las | 7 | – |
| Darkshore | 31 | Skażony las, Wzgórza, Zaczarowany las | 11 | – |
| Moonglade | 14 | Zaczarowany las, Góry | 3 | – |
| Felwood | 33 | Skażony las, Las, Góry | 11 | – |
| Winterspring | 36 | Śnieżna kraina, Góry | 11 | – |
| Azshara | 42 | Jesienne pogórze, Las | 11 | – |
| Ashenvale | 51 | Zaczarowany las, Las, Skażony las | 12 | Temple of Blackfathom |
| Stonetalon Mountains | 36 | Wzgórza, Sawanna, Spękana czerwona ziemia | 10 | – |
| Durotar | 38 | Pustynia, Sawanna, Dżungla | 11 | Chasm of Ragefire |
| The Barrens | 65 | Sawanna, Wzgórza, Skażony las | 19 | Caverns of Wailing, Thorns of Razorfen, Barrows of Razorfen |
| Mulgore | 36 | Równiny, Wzgórza | 9 | – |
| Desolace | 37 | Martwy teren skalny, Spękana czerwona ziemia, Zaczarowany las | 11 | Caverns of Maraudon |
| Dustwallow Marsh | 40 | Mokradła, Wulkaniczne pustkowie, Wzgórza | 12 | Lair of the Broodmother |
| Feralas | 45 | Dżungla, Zaczarowany las, Las | 11 | Halls of Dire Maul |
| Thousand Needles | 35 | Martwy teren skalny, Pustynia | 9 | – |
| Tanaris | 45 | Pustynia, Sawanna | 12 | City of Zul'Farrak, Paths of Time |
| Un'Goro Crater | 32 | Dżungla, Mokradła, Wzgórza | 12 | – |
| Silithus | 39 | Pustynia | 13 | Temple of Ahn'Qiraj |
