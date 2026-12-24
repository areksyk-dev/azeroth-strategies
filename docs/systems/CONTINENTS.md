# Kontynenty: Eastern Kingdoms i Kalimdor

Gra toczy się na jednej mapie: scenariusz domyślny `azeroth` łączy oba kontynenty, z The Great Sea pośrodku. Państwo gracza wybiera się w menu gry (`?realm=f_orgrimmar`); pozostałe prowadzi komputer.

## Jak powstaje wspólna mapa
- `public/data/worlds/azeroth.json` nie zawiera geografii, tylko położenie kontynentów na wspólnej mapie (`parts`), nazwy mórz i zatoki przy portach (`inlets`). Każdy kontynent ma nadal własny plik: `continent-1.json` i `kalimdor.json`. Składa je `src/core/data/compose.ts` przy wczytaniu, tak samo scenariusze.
- Identyfikatory się nie zmieniają. Eastern Kingdoms zachowuje współrzędne, bo malowane mapy i atlasy są w nich narysowane. Kalimdor leży na ujemnych x (`WorldDef.origin`).
- Zapis z jednego kontynentu wczytuje się na wspólną mapę: drugi kontynent zaczyna od stanu początkowego.
- Edytor mapy pracuje na jednym pliku kontynentu (`editor.html?map=kalimdor`).

## Porty
Porty morskie i ich wielkość są w `public/data/content/naval.json` (`harbors`). Port daje właścicielowi stały dochód (`portIncome`: mały 6 złota, wielki 12 złota i 1 dobro miesięcznie) bez budynków i załogi. Splądrowany port daje tylko część. Stocznie, statki, przeprawy i wyprawy opisuje [NAVAL.md](NAVAL.md). Miejsca cumowania i zatoki wylicza `scripts/naval/harbors.py`; tam też jest lista portów.

## Zasady podziału
- Region (kraina) dzieli się na podregiony tak jak Elwynn i Westfall: jedno miejsce z lore = jeden podregion (komórka Woronoja), z rodzajem miejsca, terenem i jednym zdaniem opisu (`RegionDef.note`). Region ma opis klimatu (`AreaDef.climate`).
- Trakty (`highway`) łączą te same miejsca co w lore; ich przebieg, drogi boczne i ścieżki są nasze. Drogi boczne nie przechodzą przez granicę krainy, krainy łączą tylko przejścia z `links-*.txt`. Z każdego miejsca da się dojechać do każdego na tym samym kontynencie (pilnuje tego test).
- Zarys Kalimdoru jest naszym rysunkiem (`scripts/lib/kalimdorOutline.ts`): kierunki i sąsiedztwo z lore, linia brzegu własna.
- Stolice mają stałe id (rasy i budynki miast mogą się na nich opierać): `s_stormwind`, `s_ironforge`, `s_undercity`, `s_silvermoon_city`, `s_orgrimmar`, `s_thunder_bluff`, `s_darnassus`, `s_the_exodar`.
- Nowe tereny: śnieg, pustynia, sawanna, ziemie skażone zarazą, zaczarowany las.

## Skąd się biorą dane
Arkusze `scripts/zones/*.txt` (miejsca, drogi, góry, rzeki, jeziora, potwory, lochy) i `dungeon-themes.json` (wydarzenia i etapy lochów) → `scripts/split-continents.ts` → światy i `wilds.json`. Skrypt jest jednorazowy: na podzielonym świecie odmawia. Od teraz źródłem są pliki JSON; nazwę potwora albo opis zmienia się wprost w nich.

## Eastern Kingdoms
| Region | Podregiony | Główne tereny | Rzadkie potwory | Lochy i rajdy |
|---|---|---|---|---|
| Isle of Quel'Danas | 8 | Jesienne pogórze, Skażona ziemia, Pola uprawne | 3 | Sunwell Halls, Terrace of the Magisters |
| Eversong Woods | 17 | Jesienne pogórze, Pola uprawne, Las | 4 | – |
| Ghostlands | 17 | Skażony las, Las, Skażona ziemia | 4 | Halls of Zul'Aman |
| Eastern Plaguelands | 22 | Skażona ziemia, Wzgórza, Skażony las | 6 | Burning Streets of Stratholme, Necropolis over Stratholme |
| Western Plaguelands | 14 | Skażona ziemia, Wzgórza, Las | 5 | School of Caer Darrow |
| Tirisfal Glades | 17 | Skażony las, Pola uprawne, Mokradła | 5 | Halls of the Scarlet Monastery |
| The Hinterlands | 15 | Las, Wzgórza, Zaczarowany las | 5 | – |
| Silverpine Forest | 14 | Skażony las, Pola uprawne, Wzgórza | 4 | Towers of Shadowfang Keep |
| Hillsbrad Foothills | 11 | Wzgórza, Równiny, Pola uprawne | 2 | – |
| Arathi Highlands | 15 | Sawanna, Wzgórza, Pola uprawne | 4 | – |
| Gilneas | 11 | Wzgórza, Las, Pola uprawne | 3 | – |
| Gilneas City | 5 | Wzgórza, Las | 1 | – |
| Twilight Highlands | 17 | Wzgórza, Wulkaniczne pustkowie, Martwy teren skalny | 4 | Halls of Grim Batol |
| Wetlands | 16 | Mokradła, Wzgórza, Góry | 4 | – |
| Tol Barad | 8 | Skażony las, Wzgórza, Martwy teren skalny | 2 | Cells of Baradin Hold |
| Dun Morogh | 21 | Śnieżna kraina, Góry, Wzgórza | 5 | Depths of Gnomeregan |
| Tol Barad Peninsula | 4 | Wzgórza, Skażony las | 1 | – |
| Loch Modan | 12 | Wzgórza, Góry, Las | 3 | – |
| Badlands | 14 | Martwy teren skalny, Wzgórza, Sawanna | 4 | Vaults of Uldaman |
| Searing Gorge | 12 | Wulkaniczne pustkowie, Martwy teren skalny, Góry | 4 | – |
| Burning Steppes | 24 | Wulkaniczne pustkowie | 10 | Depths of Blackrock, Spire of Blackrock, Depths of the Molten Core, Lair of Blackwing |
| Elwynn Forest | 40 | Las, Równiny, Pola uprawne | 28 | Fargodeep Mine, Vaults of the Tower of Azora, Barrow of the Stone Cairn |
| Redridge Mountains | 20 | Jesienne pogórze, Pola uprawne | 9 | – |
| Westfall | 20 | Pola uprawne, Wzgórza, Równiny | 14 | The Deadmines, Grottoes beneath the Lighthouse |
| Swamp of Sorrows | 18 | Mokradła | 8 | Sunken Temple of Atal'Hakkar |
| Duskwood | 30 | Las, Wzgórza | 13 | – |
| Deadwind Pass | 11 | Martwy teren skalny | 7 | Halls of Karazhan |
| Blasted Lands | 21 | Spękana czerwona ziemia, Skażony las | 10 | – |
| Stranglethorn Vale | 35 | Dżungla | 16 | Temple City of Zul'Gurub |
| Alterac Mountains | 11 | Śnieżna kraina, Wzgórza | 3 | – |

## Kalimdor
| Region | Podregiony | Główne tereny | Rzadkie potwory | Lochy i rajdy |
|---|---|---|---|---|
| Teldrassil | 10 | Zaczarowany las | 4 | – |
| Bloodmyst Isle | 8 | Skażony las | 2 | – |
| Azuremyst Isle | 9 | Zaczarowany las | 3 | – |
| Darkshore | 11 | Skażony las, Zaczarowany las, Wzgórza | 5 | – |
| Moonglade | 5 | Zaczarowany las, Góry | 1 | – |
| Felwood | 11 | Skażony las, Las, Spękana czerwona ziemia | 4 | – |
| Winterspring | 13 | Śnieżna kraina, Góry | 5 | – |
| Azshara | 12 | Jesienne pogórze, Las | 4 | – |
| Ashenvale | 17 | Zaczarowany las, Las, Skażony las | 5 | Temple of Blackfathom |
| Stonetalon Mountains | 11 | Wzgórza, Sawanna, Martwy teren skalny | 4 | – |
| Durotar | 13 | Pustynia, Sawanna, Dżungla | 4 | Chasm of Ragefire |
| The Barrens | 21 | Sawanna, Wzgórza, Dżungla | 8 | Caverns of Wailing, Thorns of Razorfen, Barrows of Razorfen |
| Mulgore | 11 | Równiny, Wzgórza | 4 | – |
| Desolace | 14 | Martwy teren skalny, Spękana czerwona ziemia, Wzgórza | 5 | Caverns of Maraudon |
| Dustwallow Marsh | 14 | Mokradła, Wulkaniczne pustkowie, Wzgórza | 4 | Lair of the Broodmother |
| Feralas | 15 | Dżungla, Las, Zaczarowany las | 5 | Halls of Dire Maul |
| Thousand Needles | 13 | Martwy teren skalny, Pustynia | 4 | – |
| Tanaris | 16 | Pustynia, Sawanna | 4 | City of Zul'Farrak, Paths of Time |
| Un'Goro Crater | 10 | Dżungla, Mokradła, Wulkaniczne pustkowie | 5 | – |
| Silithus | 12 | Pustynia | 5 | Temple of Ahn'Qiraj |
