# Dzicz: bandyci, rzadkie potwory, wydarzenia i lochy

Dane: `public/data/content/wilds.json` (ten plik jest z nich wygenerowany, opisy w JSON są źródłem). Logika: `src/core/sim/wilds.ts`. Ikony mapy: `src/game/map/wildIcons.ts`.

Wszystkie progi to **moc armii** (`Engine.armyPower`, ta sama liczba ⚔ co w panelu armii). Dla skali: Footmen ≈ 310, Royal Guard ≈ 750.

## Frakcje koczownicze (bandyci)
- Frakcja z `nomadic: { camp }` w scenariuszu nie posiada ziem i nie zakłada posterunków. Ma jeden obóz (Defias: Jangolode Mine na kontynencie, Westbrook Garrison w scenariuszu Kraina 18).
- Obozu nie da się zająć posterunkiem, dopóki stoi. Armia o mocy ≥ obrońców obozu (garnizon 840 + banda, gdy jest w obozie) niszczy go rozkazem „Zaatakuj obóz”: łupy bandytów przechodzą na zwycięzcę, odpala się wydarzenie „Księga Bractwa”.
- Co 4 mies. obóz wysyła bandę (start: moc 480) na miasto innej frakcji w promieniu 3 dróg (bogatsze miasta częściej). Banda idzie drogami jak każdy oddział.
- Na miejscu: jeśli armie właściciela w mieście mają moc ≥ bandy, napad jest odparty. W przeciwnym razie bandyci zabierają 15% złota i żywności (max 60 każdego), a miasto przez 3 mies. produkuje 50%. Udany napad wzmacnia bandę o 60.

## Rzadkie potwory
Tabela niżej obejmuje pierwsze dziewięć regionów. Reszta Eastern Kingdoms i Kalimdor (razem 276 potworów i 35 lochów) jest w `wilds.json`; liczby według regionu podaje [CONTINENTS.md](CONTINENTS.md). Każdy region ma potwory, ale tylko w części podregionów.

Każdy podregion Elwynn Forest, Westfall, Duskwood, Redridge, Burning Steppes, Blasted Lands, Deadwind Pass, Swamp of Sorrows i Stranglethorn Vale ma 1–3 rzadkie potwory; im dalej od Elwynn, tym silniejsze (Redridge ok. 500–900, Burning Steppes i Blasted Lands do 2160). Wrogie (czerwona czaszka) blokują założenie posterunku w swoim miejscu; neutralne (żółta łapa) tylko tam żyją. Zabija je armia stojąca w miejscu, o mocy ≥ mocy potwora. Po zabiciu 50% szans na jedno z wydarzeń potwora.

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
- wysyła wolnych zwiadowców na swoje wykopaliska (zwiadowcy pracujący w jednym lochu nie są zabierani do innego ani na rozpoznanie), a na etap rajdowy najbliższą armię o wystarczającej mocy,
- zabija potwora, przy którym stoi jego dość silna armia,
- wysyła najbliższą wolną armię (do 120 dni drogi) na potwora w swoim mieście albo w wolnym mieście obok swoich ziem, najpierw na wrogie, od najsłabszego.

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

## Lochy (wykopaliska)
Loch odkrywa się, rozpoznając jego miejsce. Każdy ma 15 scenariuszy w 4 fazach (wejście, głębiny, serce, finał); wyprawa losuje po jednym etapie z każdej fazy, więc każda rozgrywka wygląda inaczej. Etapy zwiadowcze wymagają oddziału zwiadowców stojącego na miejscu (doświadczony przywódca kopie szybciej). Etapy rajdowe (rzadkie: 1–2 na 15) wymagają armii o podanej mocy.

### The Deadmines (Moonbrook)
Pod ruinami Moonbrook ciągną się stare chodniki kopalni. Mieszkańcy mówią, że nocą słychać z nich stukot młotów i skrzypienie lin, choć kopalnię zamknięto lata temu.

| Faza | Etap | Dni | Rajd (moc) | Skutki |
|---|---|---|---|---|
| 1 | **Zawalony szyb**: Zwiadowcy odkopują wejście w ruinach kuźni. Ktoś niedawno podparł strop nowymi belkami. | 30 |  | +20 Kamień, +10 Drewno |
| 1 | **Rozmowy w ciemności**: Ukryci za wózkiem z rudą zwiadowcy podsłuchują strażników w czerwonych chustach. Mówią o „wielkim dniu” i o statku. | 30 |  | +20 Social Research; +10 dośw. |
| 1 | **Czujki w kapturach**: Przy wejściu stoją wartownicy. Zwiadowcy czekają na zmianę warty i prześlizgują się do środka. | 25 |  | +15 dośw.; +15 Złoto |
| 1 | **Stara kuźnia Moonbrook**: W kuźni wciąż leżą narzędzia górnicze i kosze rudy. Wystarczy oczyścić stare wyrobisko, by znów dawało urobek. | 35 |  | złoże +1 Ruda |
| 2 | **Goblińskie odlewnie**: Głębiej pracowały gobliny. Ich piece wytapiają metal szybciej niż cokolwiek w Stormwind. | 40 |  | +25 Engineering Research; technologia Bloomery Furnaces |
| 2 | **Wózki pełne rudy**: Na bocznym torze stoi rząd wózków załadowanych rudą, czekających na transport, który nigdy nie nadjechał. | 35 |  | +40 Ruda |
| 2 | **Zalane chodniki**: Woda wdarła się do niższych korytarzy. Zwiadowcy przechodzą po pas w lodowatej wodzie i tracą część zapasów. | 40 |  | -15 Żywność; +20 dośw. |
| 2 | **Księga płac**: W kantorku leży księga płac kamieniarzy, którzy odbudowywali Stormwind. Przy wielu nazwiskach widnieje dopisek: „niezapłacone”. | 30 |  | +15 Jedność, +10 Wpływy; Pamięć kamieniarzy: +1 Wpływy/mies. × 12 |
| 3 | **Tartak w grocie**: W ogromnej grocie stoi tartak napędzany podziemnym strumieniem. Leżą tam stosy gotowych desek okrętowych. | 40 |  | +45 Drewno |
| 3 | **Arsenał**: Skrzynie z kulami armatnimi, beczki prochu i kute okucia. Bractwo szykowało się do wojny. | 40 |  | +15 Materiały wojskowe, +20 Złoto |
| 3 | **Pułapki prochowe**: Korytarz jest zaminowany. Najstarszy ze zwiadowców rozbraja zapalniki jeden po drugim, a reszta wstrzymuje oddech. | 45 |  | +25 dośw.; +15 Engineering Research |
| 3 | **Straż doków**: Przejście do zatoki broni oddział najlepszych ludzi Bractwa. Zwiadowcy nie przejdą, potrzebna jest armia. | 20 | ⚔ 960 | +60 Złoto, +10 Rezerwy wojskowe; +10 dośw. |
| 4 | **Ukryta zatoka**: Pod klifami leży podziemna zatoka, a w niej okręt w budowie. Jego kadłub to arcydzieło ciesielstwa. | 50 |  | +35 Engineering Research; technologia Reinforced Ship Frames |
| 4 | **Skarbiec Bractwa**: Za żelaznymi drzwiami leży skarbiec: złoto z napadów, srebrne puchary i weksle kupców ze Stormwind. | 50 |  | +130 Złoto |
| 4 | **Okręt flagowy**: Na pokładzie okrętu czeka kapitan Bractwa ze swoją załogą. Bitwa w ciemnej zatoce rozstrzygnie, kto rządzi Westfall. | 25 | ⚔ 1440 | +150 Złoto, +20 Materiały wojskowe; Rozbite Bractwo: +2 Jedność, +1 Złoto/mies. × 24 |

### Fargodeep Mine (Stonefield Farm)
Pod polami farmy Stonefield leży stara kopalnia złota. Koboldy zajęły ją dawno temu, a farmerzy zamurowali wejście. Teraz mur jest rozbity od środka.

| Faza | Etap | Dni | Rajd (moc) | Skutki |
|---|---|---|---|---|
| 1 | **Rozbity mur**: Zwiadowcy oglądają resztki muru. Cegły wypchnięto od wewnątrz, a na glinie widać ślady małych łap. | 25 |  | +10 dośw.; +15 Kamień |
| 1 | **Ogarki na progu**: Wejście jest usiane ogarkami świec. Koboldy oznaczają tak swoje terytorium. | 25 |  | +15 Złoto |
| 1 | **Opowieść farmera**: Stary farmer opowiada, jak kopalnię zamknięto po zawale. Pamięta, gdzie biegła główna sztolnia. | 30 |  | +15 Social Research; +5 dośw. |
| 1 | **Zapomniana szopa**: W szopie przy wejściu leżą liny, haki i stara lampa górnicza. Przydadzą się w głębszych tunelach. | 25 |  | +15 Drewno, +10 Ruda |
| 2 | **Złota żyła**: W bocznej sztolni połyskuje żyła złota, której koboldy nie zauważyły. Wystarczy ją odsłonić. | 40 |  | złoże +1 Złoto |
| 2 | **Gniazdo pająków**: Korytarz zasnuwają pajęczyny. Zwiadowcy wypalają je pochodniami, krok po kroku. | 40 |  | +10 Dobra konsumpcyjne; +20 dośw. |
| 2 | **Kobold kartograf**: Pojmany kobold w zamian za świecę rysuje mapę tuneli. Jest zaskakująco dokładna. | 30 |  | +20 Engineering Research; +10 dośw. |
| 2 | **Podziemne jeziorko**: Tunel kończy się czystym jeziorkiem. Woda jest zimna i słodka, a w ciemności pływają ślepe ryby. | 35 |  | +20 Żywność |
| 3 | **Skład koboldów**: Komnata pełna kradzionych rzeczy: kilofy, garnki, buty i jeden dzwon kościelny. | 40 |  | +40 Złoto, +20 Ruda |
| 3 | **Podpory sztolni**: Zwiadowcy oglądają podpory zbudowane przez dawnych górników. Ta technika mogłaby uratować niejedną kopalnię. | 40 |  | +20 Engineering Research; technologia Shaft Supports |
| 3 | **Zawał**: Strop zawala się za plecami zwiadowców. Przez dwa dni przekopują się z powrotem. | 45 |  | +25 dośw.; -10 Żywność |
| 3 | **Szept w skale**: W najgłębszej komnacie skała jest ciepła i szepcze. Kapłani z opactwa każą to zapisać i więcej nie dotykać. | 35 |  | +30 Magic Research |
| 4 | **Komnata wodza**: Wódz koboldów siedzi na stosie świec jak na tronie. Ucieka, zostawiając cały swój skarb. | 45 |  | +90 Złoto |
| 4 | **Stary sztygar**: W zawalonej komnacie leżą szczątki sztygara i jego dziennik. Opisuje w nim, gdzie biegną bogate żyły. | 45 |  | złoże +2 Ruda; +15 Engineering Research |
| 4 | **Matka gniazda**: Na dnie kopalni żyje coś wielkiego, co pożera koboldy. Bez wojska nie da się tam zejść. | 20 | ⚔ 840 | +80 Złoto, +20 Dobra konsumpcyjne; Kopalnia oczyszczona: +2 Ruda/mies. × 24 |

### Vaults of the Tower of Azora (Tower of Azora)
Pod wieżą maga, który od lat nie przyjmuje gości, ciągną się piwnice i krypty. Uczniowie z wieży szepczą, że w najniższych komnatach drzwi otwierają się same.

| Faza | Etap | Dni | Rajd (moc) | Skutki |
|---|---|---|---|---|
| 1 | **Zaproszenie**: Zwiadowcy zostają wpuszczeni przez ucznia maga. Ten prosi, by nie dotykać niczego, co świeci. | 25 |  | +15 Magic Research |
| 1 | **Biblioteka na schodach**: Na schodach do piwnic stoją regały pełne ksiąg. Część jest pisana językiem, którego nikt nie zna. | 30 |  | +20 Magic Research, +10 Social Research |
| 1 | **Strażnik z kamienia**: U wejścia stoi kamienny strażnik. Odpowiada na zagadkę tylko temu, kto ukłoni się jak uczony. | 30 |  | +15 dośw. |
| 1 | **Pracownia ucznia**: W pracowni leżą notatki o kalibracji kryształów. Uczeń chętnie je sprzeda, byle mistrz się nie dowiedział. | 30 |  | -20 Złoto; technologia Spell Matrices |
| 2 | **Kryształowa grota**: Ściany groty porastają kryształy many. Magowie z wieży pozwalają wydobywać tylko te, które same odpadły. | 40 |  | +30 Mana |
| 2 | **Krąg przyzwania**: Na podłodze wyryto krąg przyzwania. Ktoś go niedawno używał, a kreda wciąż jest świeża. | 40 |  | +25 Magic Research; technologia Watch Sigils |
| 2 | **Uciekające księgi**: Księgi w tej komnacie fruwają i gryzą. Złapanie kilku zajmuje zwiadowcom cały tydzień. | 35 |  | +30 Magic Research; +15 dośw. |
| 2 | **Lustro**: W lustrze widać tę samą komnatę, tylko pełną ludzi w szatach sprzed wieków. | 35 |  | +25 Social Research |
| 3 | **Laboratorium alchemika**: Retorty i kolby wciąż bulgoczą. Receptury na ścianach mogą zmienić pracę każdego zielarza. | 40 |  | +20 Magic Research; technologia Copper Retorts |
| 3 | **Skarbiec maga**: Złoto, kamienie i nieznane monety. Mag przyjmie zapłatę za milczenie, ale tylko część. | 40 |  | +70 Złoto |
| 3 | **Źródło mocy**: Pod wieżą bije źródło magii. Mag zgadza się podzielić nim z królestwem, w zamian za spokój. | 45 |  | złoże +1 Mana |
| 3 | **Pęknięta pieczęć**: Jedna z pieczęci pękła i coś próbuje się przez nią przecisnąć. Zwiadowcy uciekają, zanim się uda. | 30 |  | +25 dośw.; +15 Magic Research |
| 4 | **Komnata gwiazd**: Sufit komnaty pokazuje niebo innego świata. Astrolodzy z wieży proszą o kopię każdej gwiazdy. | 50 |  | +40 Magic Research; Mapy gwiazd: +2 Magic Research/mies. × 24 |
| 4 | **Rozmowa z mistrzem**: Mag wreszcie przyjmuje zwiadowców. Rozmawia z nimi do świtu i obiecuje pomoc koronie. | 45 |  | +25 Wpływy; Przychylność maga: +1 Mana, +1 Magic Research/mies. × 36 |
| 4 | **Przyzwany strażnik**: Z pękniętej pieczęci wyszedł demon pilnujący najniższej krypty. Trzeba go odesłać mieczem i ogniem. | 20 | ⚔ 1080 | +40 Mana, +40 Magic Research; technologia Artifact Dating |

### Barrow of the Stone Cairn (Stone Cairn Lake)
Nad jeziorem stoi kamienny kopiec, starszy niż Stormwind. Rybacy mówią, że to grób wodza z czasów Arathoru i że w mgliste noce świecą się w nim światła.

| Faza | Etap | Dni | Rajd (moc) | Skutki |
|---|---|---|---|---|
| 1 | **Kamienne kręgi**: Wokół kopca stoją kręgi głazów. Zwiadowcy przerysowują znaki wyryte na każdym z nich. | 25 |  | +15 Social Research |
| 1 | **Ofiary rybaków**: U stóp kopca leżą świeże ofiary: ryby, chleb, rzeźbione amulety. Ktoś wciąż się tu modli. | 25 |  | +10 Jedność; +5 dośw. |
| 1 | **Wejście w zboczu**: Za krzakami jarzębiny kryje się wąskie wejście. Kamień progu jest wytarty przez wieki stóp. | 30 |  | +10 dośw. |
| 1 | **Rozmowa z kapłanką**: Stara kapłanka znad jeziora prosi, by nie zabierać kości. Mówi, że zdradzi, jak przejść przez pierwszą komnatę. | 25 |  | +10 Jedność, +10 Social Research |
| 2 | **Komnata tarcz**: Ściany pokrywają tarcze dawnych wojowników. Herby na nich pasują do starych rodów Stormwind. | 40 |  | +20 Wpływy; +10 dośw. |
| 2 | **Grobowy skarb**: W niszach leżą złote zapinki i bransolety. Zwiadowcy biorą tylko to, co już leży na ziemi. | 35 |  | +50 Złoto |
| 2 | **Mgła w korytarzu**: Mgła gęstnieje, a w niej słychać śpiew. Zwiadowcy idą za liną, żeby nie zabłądzić. | 40 |  | +20 dośw.; +15 Magic Research |
| 2 | **Tablica z prawami**: Kamienna tablica opisuje prawa dawnego plemienia: jak dzielić ziemię i jak sądzić spory. | 35 |  | +25 Social Research; technologia Local Courts |
| 3 | **Kuźnia przodków**: W głębi kopca stała kuźnia. Na kowadle leży nieskończone ostrze ze stali, jakiej już się nie robi. | 40 |  | +10 Materiały wojskowe, +20 Engineering Research |
| 3 | **Strażnicy w zbrojach**: W bocznych niszach stoją szkielety w zbrojach. Jeden z nich odwraca głowę za zwiadowcami. | 35 |  | +25 dośw. |
| 3 | **Źródło pod kopcem**: Pod komnatą płynie podziemne źródło. Woda leczy zmęczenie, a rybacy od wieków przychodzą tu po nią nocą. | 40 |  | Woda z kopca: +1 Żywność, +1 Jedność/mies. × 24 |
| 3 | **Zapieczętowane drzwi**: Kamienne drzwi pokrywają runy ostrzegawcze. Kapłani z opactwa pomagają je odczytać. | 40 |  | +25 Magic Research; technologia Rune Carving |
| 4 | **Grób wodza**: W sercu kopca leży wódz w złotym hełmie. Zwiadowcy zostawiają go w spokoju i wychodzą z pokłonem. | 45 |  | Błogosławieństwo przodków: +2 Jedność/mies. × 36 |
| 4 | **Kronika plemienia**: Na ścianach grobowca wyryto kronikę plemienia, od przybycia nad jezioro po ostatnią bitwę. | 50 |  | +40 Social Research, +15 Wpływy |
| 4 | **Wódz się budzi**: Martwy wódz wstaje ze swoją drużyną. Trzeba stoczyć bitwę w grobowcu, a potem pochować ich na nowo. | 20 | ⚔ 900 | +90 Złoto, +15 Materiały wojskowe; Uspokojony kopiec: +2 Jedność/mies. × 24 |

### Grottoes beneath the Lighthouse (Westfall Lighthouse)
Pod latarnią Westfall morze wydrążyło labirynt grot. Przemytnicy znali je od zawsze, a teraz z głębi dochodzi bulgotanie murloków.

| Faza | Etap | Dni | Rajd (moc) | Skutki |
|---|---|---|---|---|
| 1 | **Ścieżka przemytników**: Zwiadowcy schodzą po wykutych w skale stopniach. Na ścianach widnieją znaki przemytników: strzałki, liczby, czaszki. | 25 |  | +10 dośw. |
| 1 | **Latarnik**: Latarnik pokazuje, gdzie w czasie odpływu otwiera się przejście. Prosi tylko, żeby ktoś w końcu zrobił porządek z murlokami. | 25 |  | +10 Social Research, +5 Jedność |
| 1 | **Beczki na plaży**: Fale wyrzuciły beczki z przemytu. W środku jest wino i solona ryba. | 25 |  | +20 Żywność, +10 Dobra konsumpcyjne |
| 1 | **Przypływ**: Przypływ zamyka zwiadowców w grocie na całą noc. Rano wszyscy są przemoczeni, ale cali. | 30 |  | +15 dośw.; -10 Żywność |
| 2 | **Kryjówka przemytników**: W suchej grocie stoją skrzynie z towarem i księga z nazwiskami kupców ze Stormwind. | 35 |  | +40 Złoto, +15 Wpływy |
| 2 | **Mapy wybrzeża**: W skrzyni leżą mapy z płyciznami i rafami, których nie ma na mapach korony. | 35 |  | +20 Engineering Research; technologia Shoal Charts |
| 2 | **Murlocze malowidła**: Ściany pokrywają malowidła murloków: fale, ryby i coś ogromnego z mackami. | 35 |  | +20 Magic Research, +10 Social Research |
| 2 | **Perłowa ławica**: W płytkiej lagunie żyją małże perłowe. Nikt ich nie ruszał od pokoleń. | 40 |  | złoże +1 Dobra konsumpcyjne |
| 3 | **Wrak w grocie**: Pod sklepieniem stoi wrak statku, który utknął tu przy wysokiej fali sto lat temu. Ładownia jest nienaruszona. | 40 |  | +50 Złoto, +20 Drewno |
| 3 | **Wylęgarnia**: Groty pełne murloczego skrzeku. Zwiadowcy przechodzą po cichu, nie budząc strażników. | 40 |  | +25 dośw. |
| 3 | **Słona studnia**: W grocie bije źródło solanki. Warzelnia soli przy latarni wyżywi pół wybrzeża. | 40 |  | Warzelnia soli: +2 Żywność, +1 Złoto/mies. × 24 |
| 3 | **Ołtarz pływów**: Murloki czczą tu kamień, który świeci w rytm fal. Magowie chcieliby go zbadać. | 40 |  | +20 Mana, +20 Magic Research |
| 4 | **Morska grota**: Ostatnia grota otwiera się na morze. To idealne miejsce na ukrytą przystań dla floty. | 45 |  | +30 Engineering Research; Ukryta przystań: +2 Złoto/mies. × 24 |
| 4 | **Skarb kapitana**: W szczelinie leży skrzynia kapitana piratów z jego dziennikiem pełnym przekleństw. | 45 |  | +110 Złoto |
| 4 | **Plemię przypływu**: Całe plemię murloków broni swojej świętej groty. Zwiadowcy wycofują się, sprawę musi zakończyć wojsko. | 20 | ⚔ 1020 | +70 Złoto, +20 Mana; Spokojne wybrzeże: +2 Żywność, +1 Złoto/mies. × 24 |
