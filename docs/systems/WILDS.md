# Dzicz: bandyci, rzadkie potwory, wydarzenia i dungeony

Dane: `public/data/content/wilds.json` (ten plik jest z nich wygenerowany, opisy w JSON są źródłem). Logika: `src/core/sim/wilds.ts`. Ikony mapy: `src/game/map/wildIcons.ts`.

Wszystkie progi to **moc armii** (`Engine.armyPower`, ta sama liczba ⚔ co w panelu armii). Dla skali: Footmen ≈ 310, Royal Guard ≈ 750.

## Frakcje koczownicze (bandyci)
- Frakcja z `nomadic: { camp }` w scenariuszu nie posiada ziem i nie zakłada posterunków. Ma jeden obóz (Defias: Jangolode Mine na kontynencie, Westbrook Garrison w scenariuszu Kraina 18).
- Obozu nie da się zająć posterunkiem, dopóki stoi. Armia o mocy ≥ obrońców obozu (garnizon 840 + banda, gdy jest w obozie) niszczy go rozkazem „Zaatakuj obóz”: łupy bandytów przechodzą na zwycięzcę, odpala się wydarzenie „Księga Bractwa”.
- Co 4 mies. obóz wysyła bandę (start: moc 480) na miasto innej frakcji w promieniu 3 dróg (bogatsze miasta częściej). Banda idzie drogami jak każdy oddział.
- Na miejscu: jeśli armie właściciela w mieście mają moc ≥ bandy, napad jest odparty. W przeciwnym razie bandyci zabierają 15% złota i żywności (max 60 każdego), a miasto przez 3 mies. produkuje 50%. Udany napad wzmacnia bandę o 60.

## Rzadkie potwory
Tabela niżej obejmuje pierwsze dziewięć regionów. Reszta Eastern Kingdoms i Kalimdor (razem 276 potworów i 84 dungeony) jest w `wilds.json`; 9 z tych dungeonów zastąpiły [rajdy armii](RAIDS.md), więc w grze jest ich 75; liczby według regionu podaje [CONTINENTS.md](CONTINENTS.md). Każdy region ma potwory, ale tylko w części podregionów.

Każdy podregion Elwynn Forest, Westfall, Duskwood, Redridge, Burning Steppes, Blasted Lands, Deadwind Pass, Swamp of Sorrows i Stranglethorn Vale ma 1–3 rzadkie potwory; im dalej od stolicy startowej, tym silniejsze (siły w tabeli są sprzed strojenia w [BOSSES.md](BOSSES.md), aktualne podaje `wilds.json`). Wrogie (czerwona czaszka) napadają na każdą armię, która wejdzie, i blokują posterunek; neutralne (żółta łapa) tylko tam żyją i trzeba je zaatakować. Każda walka to prawdziwa bitwa, a po zwycięstwie zawsze czeka wydarzenie. Zasady bossów, mniejszych przeciwników i przebudzeń: [BOSSES.md](BOSSES.md).

| Potwór | Miejsce | Wrogi | Moc | Możliwe wydarzenia |
|---|---|---|---|---|
| Grubwick Tunnel-Boss | Northshire | tak | 360 | Skrzynia świec, Mapa tuneli, Zdobyczne kilofy |
| Grey Matron | Northshire Abbey | nie | 300 | Futra i skóry, Cech łowców |
| Canal Lurker | Stormwind | nie | 480 | Oczyszczone kanały, Bajarze śpiewają |
| Gnashfang the Raider | Maclure Vineyards | tak | 540 | Łupy gnolli, Uwolnieni farmerzy, Sztandar watahy |
| Silkweaver Matron | Stonefield Farm | tak | 420 | Jedwab pajęczycy, Gruczoły jadowe |
| Old Murkfin | Goldshire | nie | 240 | Perły z jeziora, Wolne łowiska |
| Brinejaw Tidehunter | Stone Cairn Lake | tak | 360 | Perły z jeziora, Wolne łowiska, Mapa prądów |
| Thornback | Stone Cairn Lake | nie | 300 | Zioła z legowiska, Futra i skóry |
| Candlemaster Fizzik | Eastvale Logging Camp | tak | 420 | Skrzynia świec, Mapa tuneli, Zdobyczne kilofy |
| Brushfang Alpha | Eastvale Garrison | tak | 360 | Futra i skóry, Cech łowców |
| Hollow Harvester | Brackwell Pumpkin Patch | nie | 240 | Pieczęcie krypty, Bajarze śpiewają |
| Gravelmaw | Westbrook Garrison | tak | 480 | Łupy gnolli, Sztandar watahy |
| Rusted Harvester Mk. I | Saldean's Farm | tak | 600 | Części golema, Schematy z warsztatu, Żniwa bez strachu |
| Dustwing | Saldean's Farm | nie | 240 | Zioła z legowiska, Bajarze śpiewają |
| Tidecaller Mrrgul | Westfall Lighthouse | tak | 540 | Perły z jeziora, Mapa prądów |
| The Restless Gale | Gold Coast Quarry | nie | 660 | Skupiona mana, Kryształy pyłowe |
| Moonbrook Revenant | Moonbrook | tak | 720 | Spokój dusz, Relikwia z grobu, Pieczęcie krypty |
| Harrow Reaper | Harrow's Ford | tak | 840 | Części golema, Schematy z warsztatu, Żniwa bez strachu |
| Coyote Packmother | Eastside Farms | nie | 240 | Futra i skóry, Cech łowców |
| Gravewatch Ghoul | Raven Hill Cemetery | tak | 720 | Spokój dusz, Relikwia z grobu, Pieczęcie krypty |
| Mourncrow | Willow Orchard | nie | 480 | Zioła z legowiska, Bajarze śpiewają |
| Greymaw the Moonhowler | Mistwood | tak | 840 | Zdjęta klątwa, Futra i skóry, Cech łowców |
| Fenweb Matriarch | Cinderfen Farm | tak | 660 | Jedwab pajęczycy, Gruczoły jadowe |
| Verdant Dreamwatcher | Twilight Grove | nie | 1080 | Smocze łuski, Gniazdo jaj, Skupiona mana |
| Briarhide Ogre | Greybriar Quarry | tak | 720 | Danina ogrów, Najemni ogrzy |
| The Stitched Brute | Briar Hollow | tak | 960 | Części golema, Spokój dusz, Żniwa bez strachu |
| Ashpelt Alpha | Ironbark Ruins | tak | 600 | Futra i skóry, Cech łowców |
| Hollow Woodcutter | Ashen Ridge Camp | nie | 540 | Relikwia z grobu, Bajarze śpiewają |
| Shadeclaw Gnoll Chief | Lakeshire Crossroads | tak | 600 | Łupy gnolli, Uwolnieni farmerzy, Sztandar watahy |
| Everstill Snapjaw | Everstill Landing | nie | 480 | Perły z jeziora, Wolne łowiska |
| Redrock Ravager | Highland Trailhead | tak | 540 | Futra i skóry, Cech łowców |
| Blackrock Outrider | East Ridge Crossroads | tak | 780 | Skrzynia wojenna, Uwolnieni jeńcy |
| Ilgalar's Bound Shade | Tower of Ilgalar | nie | 720 | Kryształy pyłowe, Skupiona mana, Pieczęcie krypty |
| Render's Valley Warlord | Render’s Valley | tak | 900 | Skrzynia wojenna, Kuźnia w skale, Sztandar watahy |
| Cliffscale Tarantula | Northwatch Camp | tak | 540 | Jedwab pajęczycy, Gruczoły jadowe |
| Brood Matron Cindrex | The Whelping Downs | tak | 1440 | Gniazdo jaj, Smocze łuski, Smoczy skarb |
| Altar Firecaller | Blackrock Altar of Storms | tak | 1200 | Skrzynia wojenna, Kryształy pyłowe |
| Black Tooth Warboss | Black Tooth Hovel | tak | 1560 | Skrzynia wojenna, Uwolnieni jeńcy, Kuźnia w skale |
| Molten Hound | Blackrock Crossroads | nie | 1080 | Skupiona mana, Kryształy pyłowe |
| Ember Revenant of Thaurissan | Ruins of Thaurissan | tak | 1320 | Relikwia z grobu, Kryształy pyłowe, Pieczęcie krypty |
| Scorchscale Basilisk | Slither Rock | nie | 960 | Zioła z legowiska, Futra i skóry |
| Dreadmaul Ogre-Mage | Dreadmaul Rock | tak | 1200 | Danina ogrów, Najemni ogrzy, Kryształy pyłowe |
| Ashwing Drake | Ember Crossroads | tak | 1080 | Smocze łuski, Gniazdo jaj |
| Stormcaller Gorlash | Altar of Storms | tak | 1320 | Danina ogrów, Odłamki skażenia, Najemni ogrzy |
| Venomlash Scorpid | Dreadmaul Crossroads | nie | 960 | Gruczoły jadowe, Zioła z legowiska |
| Ashen Felhound | Nethergarde Crossroads | tak | 1200 | Odłamki skażenia, Zamknięta szczelina |
| Portalwatch Doomguard | Portal Crossroads | tak | 2160 | Zamknięta szczelina, Odłamki skażenia, Kuźnia w skale |
| Redstone Basilisk | Dreadmaul Post | nie | 1080 | Futra i skóry, Zioła z legowiska |
| Bloodrock Boar | Redreach Lookout | tak | 1080 | Futra i skóry, Cech łowców |
| Ashroot Corruptor | Ashroot Grove | tak | 1440 | Odłamki skażenia, Zamknięta szczelina, Zioła z legowiska |
| Tainted Tidecrawler | Surwich | nie | 840 | Perły z jeziora, Mapa prądów |
| Deadwind Carrion Lord | Deadwind Watch | tak | 1440 | Futra i skóry, Cech łowców |
| Vice Ogre Brute | The Vice | tak | 1560 | Danina ogrów, Najemni ogrzy |
| Restless Sentinel | Eastwatch Cairn | nie | 1200 | Spokój dusz, Relikwia z grobu |
| Spectral Stablemaster | Karazhan Gate | tak | 1800 | Echa wieży, Pieczęcie krypty, Relikwia z grobu |
| Arcane Anomaly | Riven Quarry | nie | 1320 | Skupiona mana, Echa wieży |
| Mirefang Crocolisk | Splinterspear Junction | tak | 960 | Futra i skóry, Zioła z legowiska |
| Fen Lurker | Reedflood Crossroads | nie | 900 | Perły z jeziora, Wolne łowiska |
| Sorrowmurk Tidelord | Sorrowmurk | tak | 1200 | Perły z jeziora, Mapa prądów, Kryształy pyłowe |
| Atal'ai Shade-Priest | Temple of Atal’Hakkar | tak | 1440 | Księga wudu, Złote bożki, Pieczęcie krypty |
| Dreamscale Drake | Reedstrand Crossing | nie | 1320 | Smocze łuski, Gniazdo jaj |
| Reedshell Snapper | Misty Reed Post | nie | 900 | Wolne łowiska, Zioła z legowiska |
| Bloodscalp Headhunter | Nazferiti Crossroads | tak | 1080 | Złote bożki, Księga wudu |
| Kurzen Deserter Captain | Kurzen Watch | tak | 1200 | Uwolnieni jeńcy, Bajarze śpiewają |
| Kingly Silverback | Rebel Stockade | nie | 960 | Futra i skóry, Cech łowców |
| Mosh'Ogg Brute-Lord | Mosh’Ogg Ogre Mound | tak | 1440 | Danina ogrów, Najemni ogrzy |
| Shadowmaw Panther | Northern Crossroads | nie | 900 | Futra i skóry, Skóry raptorów |
| Gurubashi Bloodseer | Zul’Gurub Gate | tak | 1680 | Księga wudu, Złote bożki, Pieczęcie krypty |
| Arena Champion Gor'zuk | Arena Crossroads | tak | 1320 | Sakiewka z areny, Najemni ogrzy |
| Old Ironjaw | Gurubashi Arena | nie | 1080 | Futra i skóry, Skóry raptorów |
| Bloodsail Corsair | Tidewatch Bluff | tak | 1200 | Skrytka korsarzy, Mapa prądów |
| Razorclaw Raptor Alpha | Verdant Ford | tak | 1080 | Skóry raptorów, Cech łowców |
| Reefscale Siren | The Vile Reef | tak | 1320 | Perły z jeziora, Skrytka korsarzy, Kryształy pyłowe |
| Southwatch Shore Crawler | Southwatch Landing | nie | 900 | Wolne łowiska, Perły z jeziora |

## Królestwa komputera
Co miesiąc, obok budowania i zajmowania miast, królestwo komputera wydaje jeden rozkaz w dziczy:
- wysyła wolną, pełną drużynę zwiadowców do najtrudniejszego dungeonu, z którym sobie poradzi,
- atakuje potwora, przy którym stoją jego dość silne armie (1,25 mocy potwora),
- wysyła najbliższą wolną armię (do 240 dni drogi) na potwora w swoim mieście albo w wolnym mieście obok swoich ziem, najpierw na wrogie, od najsłabszego.

## Wydarzenia
Okno wydarzenia (jak w Stellaris) pauzuje grę. Rozpoznanie miejsca przez zwiadowców ma 25% szans na wydarzenie z puli zwiadu (obok dotychczasowych anomalii).

| Wydarzenie | Skutki |
|---|---|
| Skrzynia świec | +45 Złoto |
| Mapa tuneli | złoże +2 Ruda |
| Zdobyczne kilofy | +20 Ruda, +20 Kamień; technologia Hand Boring |
| Jedwab pajęczycy | Pajęczy jedwab: +2 Dobra konsumpcyjne/mies. × 18 |
| Gruczoły jadowe | +35 Magic Research; technologia Herbal Extracts |
| Łupy gnolli | +60 Złoto, +20 Żywność |
| Uwolnieni farmerzy | Wdzięczne zagrody: +3 Żywność/mies. × 24; +10 Jedność |
| Sztandar watahy | Sława pogromców gnolli: +2 Rezerwy wojskowe/mies. × 12; +10 Wpływy |
| Perły z jeziora | +50 Złoto |
| Wolne łowiska | złoże +2 Żywność |
| Mapa prądów | +30 Engineering Research; technologia Shoal Charts |
| Futra i skóry | +30 Złoto, +10 Dobra konsumpcyjne; +10 dośw. |
| Zioła z legowiska | +30 Magic Research, +10 Żywność |
| Cech łowców | Ochotnicy łowcy: +2 Rezerwy wojskowe/mies. × 12 |
| Części golema | +15 Materiały wojskowe, +10 Ruda |
| Schematy z warsztatu | +40 Engineering Research; technologia Template Benches |
| Żniwa bez strachu | Bezpieczne żniwa: +3 Żywność/mies. × 24 |
| Spokój dusz | Ukojone duchy: +1 Jedność/mies. × 36 |
| Relikwia z grobu | +30 Jedność, +10 Wpływy |
| Pieczęcie krypty | +30 Magic Research; technologia Crypt Seals |
| Skupiona mana | złoże +1 Mana |
| Kryształy pyłowe | +25 Mana, +20 Magic Research |
| Oczyszczone kanały | Spławne kanały: +2 Złoto/mies. × 24 |
| Bajarze śpiewają | +15 Wpływy, +10 Jedność |
| Zdjęta klątwa | +20 Jedność, +25 Magic Research |
| Skrzynia wojenna | +70 Złoto, +15 Materiały wojskowe |
| Uwolnieni jeńcy | +20 Rezerwy wojskowe, +10 Jedność |
| Kuźnia w skale | złoże +2 Ruda |
| Smocze łuski | +20 Materiały wojskowe, +20 Magic Research |
| Gniazdo jaj | +45 Magic Research |
| Smoczy skarb | +120 Złoto |
| Danina ogrów | +60 Złoto, +20 Żywność |
| Najemni ogrzy | Ogrzy najemnicy: +3 Rezerwy wojskowe/mies. × 12 |
| Złote bożki | +70 Złoto, +10 Wpływy |
| Księga wudu | +40 Magic Research, +15 Mana |
| Skóry raptorów | +20 Dobra konsumpcyjne, +20 Złoto; +10 dośw. |
| Odłamki skażenia | +30 Mana, +25 Magic Research |
| Zamknięta szczelina | Czuwanie magów: +2 Jedność/mies. × 24 |
| Echa wieży | +50 Magic Research, +20 Social Research |
| Sakiewka z areny | +90 Złoto, +15 Wpływy |
| Skrytka korsarzy | +100 Złoto, +10 Dobra konsumpcyjne |
| Księga Bractwa | +80 Złoto, +25 Wpływy; Ład na drogach: +1 Złoto, +1 Jedność/mies. × 24 |
| Porzucony wóz (zwiad) | +25 Złoto, +10 Żywność |
| Zbłąkany uczony (zwiad) | +20 Social Research; +5 dośw. |
| Stary kurhan (zwiad) | +15 Magic Research, +15 Social Research |
| Uciekinierzy (zwiad) | +15 Rezerwy wojskowe, -10 Żywność |
| Dziki sad (zwiad) | złoże +1 Żywność |
| Źródło w skale (zwiad) | Dobre źródło: +1 Żywność, +1 Jedność/mies. × 24 |
| Zasadzka (zwiad) | -15 Złoto; +15 dośw. |
| Zapomniana kapliczka (zwiad) | +20 Jedność |

## Dungeony
Dungeon odkrywa się, rozpoznając jego miejsce. Dawne wykopaliska zastąpiły wyprawy drużyn zwiadowców: [DELVES.md](DELVES.md). Sceny każdego dungeonu są nadal w `wilds.json` (`stages`), armie nie są w nich już potrzebne.
