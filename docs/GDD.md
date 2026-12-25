# AZEROTH: AGE OF THE LICH KING
## Game Design Document — v0.1 + aneks techniczny

> **Relacja z planem technicznym.** Ten dokument zachowuje pełny tekst GDD v0.1. Bieżące ustalenia wykonawcze są w [PLAN.md](PLAN.md) i mają pierwszeństwo przy rozbieżnościach. Zobacz [decyzje i rozbieżności](DECISIONS.md) oraz [mapę pokrycia GDD](GDD_COVERAGE.md). Liczby i przykłady z GDD mają status propozycji, zgodnie ze statusem dokumentu.

Status: zaakceptowana wizja projektu. Liczby, przykładowe nazwy jednostek i parametry balansowania są propozycjami projektowymi. Dokument stanowi rekonstrukcję wszystkich 34 rozdziałów GDD z rozmowy oraz późniejszych ustaleń technicznych; nie jest dosłownym eksportem historii czatu.

# 1. Główna koncepcja gry

Azeroth: Age of the Lich King to rozbudowana gra strategiczna typu Grand Strategy, 4X oraz symulator zarządzania państwem, inspirowana mechanikami Stellaris i osadzona w uniwersum Warcrafta w czasach Wrath of the Lich King.

Gracz obejmuje kontrolę nad jedną z frakcji zamieszkujących Azeroth. Każda frakcja posiada własną kulturę, gospodarkę, jednostki wojskowe, bohaterów, technologie, mechanizmy rozwoju, cele polityczne oraz sposób zarządzania populacją.

Gra ma zapewniać dużą swobodę rozgrywki, wysoką regrywalność i możliwość tworzenia alternatywnych historii Azeroth. Lore wyznacza stan początkowy, ale dalsza historia nie jest z góry przesądzona. Można pokonać Arthasa albo grać jako Plaga, doprowadzić do rozpadu Hordy lub odbudować Lordaeron.

### Najważniejsze filary rozgrywki

- Eksploracja świata.
- Ekspansja terytorialna.
- Zakładanie i rozbudowa osad.
- Zarządzanie populacją.
- Rozwój gospodarczy.
- Badania technologiczne i magiczne.
- Budowanie potęgi militarnej.
- Dyplomacja i polityka wewnętrzna.
- Zarządzanie bohaterami.
- Rywalizacja o artefakty i strategiczne lokalizacje.
- Walka z zagrożeniami obejmującymi cały świat.

Rozgrywka odbywa się w czasie rzeczywistym z możliwością zatrzymania czasu, wydawania rozkazów podczas pauzy oraz regulacji prędkości symulacji.

# 2. Przełożenie mechanik Stellaris na Azeroth

| Stellaris | Azeroth |
|---|---|
| Galaktyka | Świat Azeroth |
| Ramiona galaktyki | Kontynenty |
| Układy gwiezdne | Regiony strategiczne |
| Planety | Duże osady i miejsca kolonizacji |
| Kolonie | Nowo założone osady |
| Hyperlanes | Drogi, przełęcze i szlaki morskie |
| Starbase | Forteca regionalna |
| Mining Station | Kopalnia, tartak, kamieniołom |
| Research Station | Placówka badawcza, magiczna wieża |
| Science Ship | Ekspedycja odkrywców |
| Construction Ship | Ekspedycja budowniczych |
| Colony Ship | Karawana osadników |
| Floty | Armie polowe |
| Fleet Designer | Projektant armii |
| Ship Designer | Projektant wyposażenia oddziałów |
| Transport Fleet | Armia transportowana drogą morską |
| Army Invasion | Szturm na osadę |
| Shipyard | Centrum rekrutacji wojskowej |
| Titan | Legendarna jednostka wojskowa |
| Colossus | Wielka broń magiczna lub oblężnicza |
| Pops | Grupy ludności |
| Species | Rasy Azeroth |
| Species Traits | Cechy biologiczne i kulturowe ras |
| Jobs | Zawody mieszkańców |
| Districts | Dzielnice i obszary gospodarcze |
| Buildings | Budynki specjalistyczne |
| Planetary Features | Naturalne właściwości osady |
| Habitability | Przydatność środowiska do zamieszkania |
| Terraforming | Oczyszczanie i przekształcanie terenu |
| Energy Credits | Złoto |
| Minerals | Ruda, kamień i drewno |
| Alloys | Przetworzone metale wojskowe |
| Consumer Goods | Dobra konsumpcyjne |
| Food | Żywność |
| Influence | Wpływy polityczne |
| Unity | Jedność społeczna |
| Physics Research | Badania magiczne |
| Engineering Research | Badania inżynieryjne |
| Society Research | Badania społeczne |
| Traditions | Tradycje kulturowe |
| Ascension Perks | Dziedzictwa cywilizacyjne |
| Ethics | Ideologie i wartości |
| Civics | Cechy ustrojowe |
| Origins | Pochodzenie frakcji |
| Leaders | Bohaterowie i przywódcy |
| Federations | Sojusze i konfederacje |
| Galactic Community | Senaty sojuszy |
| Galactic Market | Światowy rynek handlowy |
| Fallen Empires | Starożytne potęgi |
| Marauders | Piraci, agresywne klany i bandy |
| Enclaves | Niezależne organizacje |
| Espionage | Szpiegostwo i infiltracja |
| Archaeology Sites | Starożytne ruiny i wykopaliska |
| Relics | Legendarne artefakty |
| Leviathans | Smoki i legendarne stworzenia |
| Megastructures | Monumentalne budowle |
| L-Gates | Starożytne portale |
| Midgame Crisis | Regionalne i kontynentalne katastrofy |
| Endgame Crisis | Zagrożenia dla całego Azeroth |

Mechaniki należy adaptować do świata fantasy, a nie kopiować bez uwzględnienia różnic pomiędzy przestrzenią kosmiczną a geografią Azeroth.

# 3. Mapa świata

Mapa przedstawia Azeroth sprzed Cataclysm. Główny widok gry to interaktywna mapa strategiczna umożliwiająca płynne przybliżanie, oddalanie, zaznaczanie armii, wybieranie regionów i zarządzanie osadami. Docelowo mapa 3D w stylu Crusader Kings III, zgodnie z aneksem technicznym.

## 3.1. Kontynenty

**Eastern Kingdoms:** Elwynn Forest, Westfall, Redridge Mountains, Duskwood, Stranglethorn Vale, Swamp of Sorrows, Blasted Lands, Burning Steppes, Searing Gorge, Badlands, Loch Modan, Dun Morogh, Wetlands, Arathi Highlands, Hillsbrad Foothills, Alterac Mountains, Silverpine Forest, Tirisfal Glades, Western Plaguelands, Eastern Plaguelands, The Hinterlands, Ghostlands, Eversong Woods, Isle of Quel'Danas, Deadwind Pass.

**Kalimdor:** Durotar, The Barrens, Mulgore, Stonetalon Mountains, Ashenvale, Darkshore, Teldrassil, Moonglade, Felwood, Winterspring, Azshara, Desolace, Feralas, Thousand Needles, Dustwallow Marsh, Tanaris, Un'Goro Crater, Silithus, Azuremyst Isle, Bloodmyst Isle.

**Northrend:** Borean Tundra, Howling Fjord, Dragonblight, Grizzly Hills, Zul'Drak, Sholazar Basin, The Storm Peaks, Icecrown, Crystalsong Forest, Wintergrasp, Hrothgar's Landing, Coldarra, Azjol-Nerub jako dodatkowa warstwa podziemna.

Outland, Pandaria i inne krainy mogą zostać dodane później.

## 3.2. Podział administracyjny mapy

Świat → kontynent → prowincja geograficzna → region strategiczny → lokalizacja → osada → dzielnica i budynek.

Jedna strefa WoW składa się z wielu mniejszych regionów strategicznych. Przykład Elwynn Forest: Stormwind, Goldshire, Northshire, Eastvale, Fargodeep, Stone Cairn Lake, Tower of Azora oraz dodatkowe regiony leśne i rolnicze.

Region odpowiada układowi gwiezdnemu. Zawiera drogi, zasoby naturalne, lokalizacje strategiczne, małe wioski oraz miejsca pozwalające na założenie dużej osady.

## 3.3. Docelowa wielkość świata

| Kontynent | Regiony | Miejsca dużych osad |
|---|---:|---:|
| Eastern Kingdoms | 230 | 120 |
| Kalimdor | 210 | 100 |
| Northrend | 140 | 75 |
| Wyspy | 20 | 15 |
| Razem | 600 | 310 |

Dodatkowo około 600–1000 mniejszych lokalizacji. Wartości są celami projektowymi do balansowania.

## 3.4. Rodzaje lokalizacji

Wioska, obóz wojskowy, kopalnia, tartak, kamieniołom, farma, forteca, port, wieża magiczna, ruiny, świątynia, cmentarz, legowisko potworów, przełęcz, węzeł magiczny, duża lokalizacja osadnicza. Mniejsze lokalizacje dostarczają zasoby, premie oraz wydarzenia. Duże lokalizacje mają pełny system populacji, budynków i dzielnic.

## 3.5. Szlaki komunikacyjne

Główne drogi, drogi lokalne, górskie przełęcze, leśne ścieżki, mosty, szlaki morskie, tunele podziemne, magiczne portale. Armie poruszają się pomiędzy połączonymi regionami. Połączenie wpływa na szybkość marszu, przepustowość, zaopatrzenie i ryzyko zasadzki. Przejęcie mostu lub przełęczy może odciąć całe królestwo od dostaw.

# 4. Frakcje świata

Horda i Przymierze stanowią sojusze autonomicznych frakcji, a nie dwa jednolite państwa. Każda większa frakcja posiada terytorium, stolicę, przywódcę, populację, jednostki, technologie, budynki, tradycje, cele polityczne, mechaniki specjalne, architekturę i styl graficzny.

## 4.1. Przymierze i związane królestwa

| Frakcja | Główna siedziba | Specjalizacja |
|---|---|---|
| Stormwind | Stormwind | Zrównoważona gospodarka i wojsko |
| Ironforge | Ironforge | Metalurgia, piechota i artyleria |
| Gnomeregan | Siedziba uchodźców w Ironforge | Inżynieria i maszyny |
| Darnassus | Darnassus | Natura, łucznicy i druidyzm |
| Draenei | Exodar | Kryształy, Światłość i magia |
| Theramore | Theramore | Flota, magia i dyplomacja |
| Wildhammer | Aerie Peak | Gryfy i wojska górskie |
| Gilneas | Gilneas | Izolacjonizm i obrona granic |
| Stromgarde Remnants | Arathi Highlands | Odbudowa dawnego królestwa |

Gilneas zaczyna jako państwo izolacjonistyczne, poza aktywnym Przymierzem. Gnomeregan wymaga odzyskania utraconego miasta.

## 4.2. Horda

| Frakcja | Siedziba | Specjalizacja |
|---|---|---|
| Orcs of Durotar | Orgrimmar | Piechota, szamanizm i ofensywa |
| Darkspear Trolls | Sen'jin Village | Zasadzki, voodoo i łowcy |
| Tauren | Thunder Bluff | Ciężkie wojska i natura |
| Forsaken | Undercity | Alchemia i nieumarli |
| Blood Elves | Silvermoon | Zaawansowana magia |
| Taunka | Taunka'le Village | Przetrwanie w mrozie |

## 4.3. Niezależne i neutralne frakcje

| Frakcja | Specjalizacja |
|---|---|
| Kirin Tor | Badania i magia |
| Argent Crusade | Walka z nieumarłymi |
| Knights of the Ebon Blade | Rycerze śmierci |
| Cenarion Circle | Natura i oczyszczanie świata |
| Earthen Ring | Szamanizm i żywioły |
| Steamwheedle Cartel | Handel i najemnicy |
| Kalu'ak | Rybołówstwo i handel morski |
| Wyrmrest Accord | Smoki i równowaga magiczna |
| Sons of Hodir | Lodowi giganci |
| Thorium Brotherhood | Metalurgia i kowalstwo |
| Timbermaw Hold | Izolacja i magia natury |
| Frostborn | Przetrwanie i walka w górach |
| The Oracles | Magia natury |
| Frenzyheart Tribe | Agresywne wojska plemienne |
| Consortium | Handel egzotyczny |

## 4.4. Frakcje antagonistyczne

Scourge, Cult of the Damned, Scarlet Crusade, Scarlet Onslaught, Dark Iron Dwarves, Defias Brotherhood, Blackrock Orcs, Black Dragonflight, Blue Dragonflight w stanie konfliktu magicznego, Amani Trolls, Gurubashi Trolls, Drakkari Trolls, Sandfury Trolls, Bloodsail Buccaneers, Venture Company, Naga, Qiraji i Silithid, Vrykul, Koboldy, Murloki, Gnolle, Centaury, Quilboar, Ogry, Satyrowie, Furbolgi, Worgen z Silverpine, pozostałości demonów Burning Legion, siły Starych Bogów.

Poszczególne plemiona i klany mogą występować jako odrębne podfrakcje.

## 4.5. Klasyfikacja frakcji

Pełnoprawne państwa grywalne; grywalne organizacje wojskowe i magiczne; niezależne plemiona i małe państwa; organizacje handlowe i najemnicze; podfrakcje większych organizacji; frakcje potencjalnych kryzysów; lokalne społeczności i potwory.

Każda pełnoprawna grywalna frakcja docelowo posiada własny system dziesięciu poziomów militarnych. Mniejsze frakcje początkowo mogą działać w uproszczonej formie, a później otrzymywać pełną grywalność. Lista nie jest jeszcze ostatecznym katalogiem wszystkich frakcji lore.

# 5. Zajmowanie regionów i ekspansja

Aby przejąć niezamieszkany region: wysłać ekspedycję odkrywców, zbadać zagrożenia i zasoby, usunąć wrogie obozy lub porozumieć się z mieszkańcami, wysłać budowniczych, założyć posterunek i ponosić koszty utrzymania i administracji. Posterunek odpowiada Starbase. Po zajęciu regionu można budować mniejsze placówki gospodarcze oraz zakładać duże osady w odpowiednich miejscach.

| Poziom | Nazwa | Funkcja |
|---|---|---|
| 1 | Posterunek | Kontrola terytorium |
| 2 | Garnizon | Podstawowa obrona |
| 3 | Fort | Obrona i zaopatrzenie |
| 4 | Twierdza | Rekrutacja i kontrola szlaków |
| 5 | Cytadela | Silne umocnienia regionalne |
| 6 | Wielka cytadela | Strategiczna baza kontynentalna |

Posterunki mogą być specjalizowane jako centra handlowe, wojskowe, logistyczne, magiczne lub administracyjne.

# 6. Osady — odpowiednik planet

Osady są najważniejszym elementem gospodarki. Każda duża osada ma populację, limit dzielnic, miejsca na budynki, lokalną produkcję, miejsca pracy, zasoby naturalne, stabilność, porządek publiczny, atrakcyjność migracyjną, poziom obrony, zapasy żywności, infrastrukturę, przydatność środowiska dla poszczególnych ras i gubernatora.

## 6.1. Poziomy rozwoju osady

| Poziom | Nazwa | Przykładowy limit dzielnic |
|---|---|---:|
| 1 | Obóz osadników | 2 |
| 2 | Wioska | 4 |
| 3 | Duża wioska | 6 |
| 4 | Miasteczko | 8 |
| 5 | Miasto | 12 |
| 6 | Duże miasto | 16 |
| 7 | Metropolia | 20 |
| 8 | Stolica | 24 |
| 9 | Wielka stolica | 30 |
| 10 | Legendarna metropolia | 36 |

Rozwój zależy od populacji, infrastruktury, dostępności zasobów, ukształtowania terenu i technologii. Limity są wstępne.

## 6.2. Rodzaje dzielnic

- Mieszkalna — miejsca do zamieszkania.
- Rolnicza — żywność.
- Leśna — drewno i zioła.
- Górnicza — rudy i kamień.
- Przemysłowa — przetwarzanie surowców.
- Handlowa — złoto.
- Rzemieślnicza — dobra konsumpcyjne.
- Wojskowa — rekrutacja i rezerwy wojskowe.
- Magiczna — mana i badania.
- Naukowa — punkty badań.
- Administracyjna — zarządzanie państwem.
- Religijna — jedność i stabilność.
- Portowa — handel i transport morski.
- Nekromantyczna — dostępna dla wybranych frakcji.
- Technologiczna — specjalizacja w maszynach.
- Druidyczna — naturalna magia.

Każda dzielnica zapewnia odpowiednie miejsca pracy.

## 6.3. Budynki specjalistyczne

Ścieżki rozbudowy:

- Kuźnia → Wielka kuźnia → Królewska odlewnia.
- Koszary → Akademia wojskowa → Centrum szkolenia elit.
- Wieża maga → Akademia magiczna → Wielkie sanktuarium.
- Kaplica → Świątynia → Katedra.
- Warsztat → Fabryka → Kompleks inżynieryjny.
- Cmentarz → Krypta → Nekropolia.
- Tartak → Zakład obróbki drewna.
- Targowisko → Dom handlowy → Giełda kupiecka.
- Lazaret → Szpital → Centrum medycyny magicznej.
- Wieża strażnicza → Bastion → System fortyfikacji.

Wygląd i właściwości budynków różnią się zależnie od frakcji: np. kuźnia krasnoludów jest wydajniejsza od kuźni ludzi, a akademia krwawych elfów oferuje inne możliwości niż Kirin Tor.

## 6.4. Specjalizacja osad

Światowe centrum handlu, miasto przemysłowe, twierdza wojskowa, centrum magii, centrum naukowe, region rolniczy, miasto górnicze, port morski, centrum religijne, nekropolia, leśne sanktuarium, stolica administracyjna. Specjalizacja zapewnia premie, lecz nie uniemożliwia budowania innych obiektów.

## 6.5. Unikalne typy osad

Ludzkie miasta warowne; krasnoludzkie miasta podziemne; orkowe twierdze; wioski trolli; osady Taurenów na płaskowyżach; leśne miasta nocnych elfów; magiczne metropolie krwawych elfów; nekropolie Plagi; podziemne miasta Nerubian; latające miasta magiczne; goblińskie kompleksy przemysłowe; smocze sanktuaria. Każdy typ posiada własne właściwości, ograniczenia i premie.

# 7. Populacja

Populacja jest odpowiednikiem Pops ze Stellaris. Nie symulujemy pojedynczych mieszkańców; grupy reprezentują określoną liczbę osób. Każda grupa posiada rasę, kulturę, wyznanie, ideologię, przynależność polityczną, zawód, poziom wykształcenia, zadowolenie, produktywność, status społeczny, obywatelstwo oraz zdolność do służby wojskowej.

## 7.1. Zawody

- Pracownicy podstawowi: rolnicy, górnicy, drwale, rybacy, myśliwi, robotnicy i kamieniarze.
- Specjaliści: kowale, inżynierowie, alchemicy, magowie, medycy, handlarze, rzemieślnicy, kapłani, uczeni i zaklinacze.
- Klasa zarządzająca: gubernatorzy, arystokraci, administratorzy, arcymagowie, dostojnicy religijni i dowódcy.
- Wojskowi: rekruci, zawodowi żołnierze, oficerowie, gwardziści i specjaliści wojskowi.

## 7.2. Przyrost populacji

Naturalny przyrost, migracja, uchodźcy, przesiedlenia, integracja podbitych społeczności, konwersja kulturowa, pozyskiwanie i ożywianie zwłok przez nieumarłych, produkcja konstruktów mechanicznych lub magicznych. Frakcje mają różne mechanizmy demografii.

## 7.3. Cechy rasowe

| Rasa | Przykładowe właściwości |
|---|---|
| Ludzie | Adaptacyjność i administracja |
| Orkowie | Siła fizyczna i kultura wojowników |
| Krasnoludy | Górnictwo i metalurgia |
| Gnomy | Inżynieria i badania |
| Nocne elfy | Długowieczność i magia natury |
| Krwawe elfy | Magia i zapotrzebowanie na energię magiczną |
| Taureni | Wytrzymałość i rolnictwo |
| Trolle | Regeneracja i adaptacja do trudnego terenu |
| Draenei | Magia Światłości i technologia kryształów |
| Forsaken | Brak typowych potrzeb żywieniowych |
| Gobliny | Handel i inżynieria |
| Nerubianie | Budownictwo podziemne |
| Vrykulowie | Potężne jednostki fizyczne |
| Tuskarr | Rybołówstwo i odporność na mróz |
| Naga | Środowisko wodne |
| Smoki | Długowieczność i wyjątkowa siła magiczna |

## 7.4. Przydatność środowiska

Nocne elfy preferują lasy, krasnoludy góry, Tuskarr zimne wybrzeża, a Taureni równiny. Niska przydatność zwiększa koszty utrzymania, ogranicza przyrost i zmniejsza produktywność. Technologie i magia umożliwiają przystosowanie do trudniejszych warunków.

# 8. Gospodarka i zasoby

Surowce dzielą się na podstawowe, przetworzone, strategiczne, magiczne i abstrakcyjne.

## 8.1. Zasoby podstawowe

| Zasób | Zastosowanie |
|---|---|
| Złoto | Handel, rekrutacja, utrzymanie |
| Żywność | Utrzymanie żywej populacji |
| Drewno | Budynki, broń, statki |
| Kamień | Mury, forty i infrastruktura |
| Ruda metali | Produkcja materiałów metalowych |
| Skóry | Pancerze i wyposażenie |
| Zioła | Alchemia i medycyna |
| Tkaniny | Odzież i wyposażenie |
| Paliwo | Maszyny, kuźnie i transport |

## 8.2. Zasoby przetworzone

| Zasób | Zastosowanie |
|---|---|
| Stal i materiały wojskowe | Broń, pancerze i maszyny |
| Dobra konsumpcyjne | Potrzeby ludności |
| Zaopatrzenie wojskowe | Utrzymanie armii |
| Mikstury | Leczenie i zdolności specjalne |
| Komponenty mechaniczne | Artyleria i maszyny |
| Materiały magiczne | Zaklęcia i magiczne jednostki |

Materiały wojskowe są odpowiednikiem stopów ze Stellaris.

## 8.3. Zasoby strategiczne

| Zasób | Zastosowanie |
|---|---|
| Mithril | Zaawansowane uzbrojenie |
| Thorium | Ciężkie pancerze i maszyny |
| Dark Iron | Specjalistyczna metalurgia |
| Truesilver | Magiczne wyposażenie |
| Arcanite | Elitarna broń i konstrukcje |
| Khorium | Rzadkie zaawansowane technologie, dostęp zależny od handlu i ekspansji |
| Cobalt | Uzbrojenie z Northrend |
| Saronite | Potężna broń i fortyfikacje, ryzyko spaczenia |
| Titanium | Zaawansowany sprzęt wojskowy |
| Titansteel | Najwyższy poziom metalurgii |

Podstawowe rudy można agregować, a najrzadsze materiały traktować jako surowce strategiczne.

## 8.4. Zasoby magiczne

Mana, Arcane Crystals, Arcane Dust, runiczne esencje, Eternal Fire, Eternal Water, Eternal Earth, Eternal Air, Eternal Life, Eternal Shadow, Fel Energy, Necrotic Essence, Light Essence, Dragon Essence, relikty Tytanów. Część to kanoniczne materiały, część to projektowe abstrakcje.

## 8.5. Zasoby abstrakcyjne

| Zasób | Zastosowanie |
|---|---|
| Wpływy | Ekspansja, roszczenia i dyplomacja |
| Jedność | Tradycje i rozwój cywilizacyjny |
| Prestiż | Pozycja międzynarodowa |
| Rezerwy ludzkie | Rekrutacja żywych wojsk |
| Punkty badań magicznych | Rozwój magii |
| Punkty badań inżynieryjnych | Rozwój techniczny |
| Punkty badań społecznych | Rozwój cywilizacyjny |

## 8.6. Łańcuchy produkcyjne

- Ruda metali + paliwo → materiały wojskowe.
- Drewno + skóry + stal → zaopatrzenie wojskowe.
- Zioła + mana → mikstury alchemiczne.
- Drewno + tkaniny → dobra konsumpcyjne.
- Saronite + esencja nekromantyczna → wyposażenie Plagi.
- Titanium + komponenty mechaniczne → zaawansowane maszyny.
- Kryształy + mana → magiczne wyposażenie.

Niedobory powodują stopniowo narastające konsekwencje ekonomiczne, społeczne i militarne.

# 9. Handel i logistyka

Osady generują wartość handlową. Zasoby przepływają przez sieć połączeń pomiędzy lokalizacjami. Stolice i duże centra handlowe zbierają wartość z podległych regionów.

System obejmuje karawany kupieckie, szlaki handlowe, porty i statki, magazyny regionalne, umowy handlowe, cła, embarga, przemyt, piractwo, eskortowanie transportów, światowy rynek surowców, wahania cen zależne od podaży i popytu.

Gobliny ze Steamwheedle Cartel mogą czerpać zyski z konfliktów. Region odcięty od sieci logistycznej wykorzystuje lokalne zapasy, a po ich wyczerpaniu jego gospodarka i wojska tracą wydajność.

# 10. System wojskowy

Armie zastępują floty ze Stellaris jako główne narzędzie wojny. Gracz kontroluje całe armie składające się z oddziałów, nie pojedynczych żołnierzy.

## 10.1. Rodzaje oddziałów

Lekka piechota, ciężka piechota, łucznicy, kusznicy, strzelcy, kawaleria, zwiadowcy, magowie ofensywni, magowie wspierający, kapłani i uzdrowiciele, szamani, druidzi, nekromanci, jednostki latające, artyleria, machiny oblężnicze, golemy i konstrukty, potwory wojenne, jednostki elitarne, jednostki legendarne. Nie każda frakcja musi mieć wszystkie typy.

## 10.2. Dziesięć poziomów rozwoju militarnego

Poniższe klasy opisują docelowe odblokowywanie typów wojsk. W bieżącej kampanii każdy dostępny typ oddziału ma pięć własnych poziomów szkolenia, odblokowywanych przez rozbudowę koszar.

| Tier | Klasa | Charakterystyka |
|---|---|---|
| T1 | Milicja | Podstawowe, tanie oddziały |
| T2 | Rekruci | Podstawowe szkolenie |
| T3 | Wojska regularne | Profesjonalna armia |
| T4 | Weterani | Zaawansowane wyposażenie |
| T5 | Specjaliści | Jednostki wyspecjalizowane |
| T6 | Gwardia | Ciężkie oddziały zawodowe |
| T7 | Elita | Zaawansowane jednostki rasowe |
| T8 | Mistrzowie | Potężne oddziały specjalne |
| T9 | Wojska mistrzowskie | Najwyższa klasa regularna |
| T10 | Legendarne formacje | Najpotężniejsze, limitowane jednostki |

Każdy poziom powinien odblokowywać kilka jednostek różnych specjalizacji. Wyższe poziomy wymagają technologii, budynków, zasobów i infrastruktury. T10 nie zawsze wygrywa z liczniejszymi jednostkami niższego poziomu: ważne są ekonomia, przewaga liczebna, logistyka i kontry.

## 10.3. Przykładowe drzewa jednostek

Nazwy są inspirowane Warcraftem; część jest autorskimi propozycjami, nie kanonem. Każda lista zawiera kolejno T1–T10. Są to przykładowe jednostki reprezentatywne, nie kompletne drzewo wszystkich oddziałów.

### Stormwind
1. Militiaman
2. Footman
3. Longbowman
4. Veteran Swordsman
5. Heavy Knight
6. Royal Guard
7. Battle Priest
8. Elite Gryphon Rider
9. Grand Paladin
10. Lionguard Champion

Specjalizacja: zrównoważona armia, kawaleria, paladyni i ciężka piechota.

### Orgrimmar
1. Orc Peon Militia
2. Grunt
3. Veteran Grunt
4. Wolf Rider
5. Berserker
6. Warsong Vanguard
7. Kor'kron Guard
8. Farseer
9. Blademaster
10. Kor'kron Warlord

Specjalizacja: agresywna ofensywa, morale, szamanizm i walka wręcz.

### Ironforge
1. Dwarven Militia
2. Shield Warrior
3. Rifleman
4. Mountain Veteran
5. Mortar Team
6. Heavy Ironforge Guard
7. Siege Engine
8. Mountain King
9. Master Cannoneer
10. Ancestral Runeguard

Specjalizacja: obrona, ciężkie pancerze, broń palna i artyleria.

### Gnomeregan
1. Gnome Defender
2. Mechanic Corps
3. Mechanical Scout
4. Combat Engineer
5. Battle Golem
6. Gyrocopter Squadron
7. Mechanized Vanguard
8. Arcane War Machine
9. Master Tinker Corps
10. Titan-Class Siege Construct

Specjalizacja: maszyny, automatyzacja i inżynieria.

### Darnassus
1. Forest Scout
2. Archer
3. Sentinel
4. Huntress
5. Dryad
6. Druid of the Claw
7. Hippogryph Rider
8. Mountain Giant
9. Ancient Protector
10. Chosen of Elune

Specjalizacja: obrona lasów, mobilność, zasadzki i magia natury.

### Tauren
1. Tribal Defender
2. Plains Warrior
3. Brave
4. Spirit Walker
5. Kodo Beast Rider
6. Totem Warrior
7. Earth Shaman
8. Ancestral Guardian
9. Great Chieftain Guard
10. Avatar of the Earthmother

Specjalizacja: ciężka piechota, odporność i wsparcie duchowe.

### Darkspear Trolls
1. Tribal Hunter
2. Spearman
3. Headhunter
4. Berserker
5. Witch Doctor
6. Raptor Rider
7. Shadow Hunter
8. Master Hexxer
9. Loa Guardian
10. Champion of the Loa

Specjalizacja: szybkość, regeneracja, zasadzki i magia rytualna.

### Forsaken
1. Undead Recruit
2. Deathguard
3. Dark Ranger Scout
4. Veteran Deathguard
5. Apothecary
6. Abomination
7. Dreadguard
8. Dark Ranger
9. Royal Apothecary Corps
10. Banshee Vanguard

Specjalizacja: trucizny, odporność na zmęczenie i niekonwencjonalna walka.

### Blood Elves
1. Silvermoon Recruit
2. Elven Swordsman
3. Farstrider
4. Spellbreaker
5. Battle Magister
6. Blood Knight
7. Arcane Guardian
8. Phoenix Guard
9. High Magister
10. Sunwell Ascendant

Specjalizacja: magia ofensywna, bariery i elitarne jednostki.

### Draenei
1. Exodar Defender
2. Crystal Guard
3. Vindication Warrior
4. Elekk Rider
5. Draenei Shaman
6. Vindicator
7. Crystal Artificer
8. Naaru-Infused Guardian
9. High Vindicator
10. Champion of the Light

Specjalizacja: Światłość, leczenie, kryształy i obrona.

### Scourge
1. Skeleton
2. Ghoul
3. Skeletal Archer
4. Crypt Fiend
5. Necromancer
6. Abomination
7. Gargoyle
8. Death Knight
9. Lich
10. Frost Wyrm

Specjalizacja: masowa rekrutacja, nekromancja i wskrzeszanie poległych.

## 10.4. Drzewa kolejnych frakcji

Każda sekwencja reprezentuje przykładowe jednostki od T1 do T10.

### Theramore
Militia → Marine → Crossbowman → Veteran Marine → Naval Artillery → Battle Mage → Elite Marine → Arcane Commander → Kirin Vanguard → Arcane War Guardian.

### Wildhammer
Hill Scout → Clan Warrior → Axe Thrower → Highland Veteran → Gryphon Rider → Storm Hammer Guard → Skyguard → Stormcaller → Elite Gryphon Lord → Thunderwing Champion.

### Steamwheedle Cartel
Hired Guard → Mercenary → Goblin Sapper → Rifle Mercenary → Rocket Trooper → Shredder → War Zeppelin → Mechanical Destroyer → Mega Shredder → Cartel War Colossus.

### Kirin Tor
Apprentice → Mage → Battle Mage → Enchanter → Elemental Summoner → Spell Guardian → Arcane Construct → Archmage → Grand Conjurer → Arcane Colossus.

### Argent Crusade
Volunteer → Crusader → Defender → Battle Priest → Exorcist → Paladin → Argent Knight → Lightbringer → High Templar → Argent Champion.

### Knights of the Ebon Blade
Undead Initiate → Runic Soldier → Plague Fighter → Acherus Veteran → Rune Knight → Death Knight → Blood Guard → Frost Champion → Dread Commander → Ebon Paragon.

### Scarlet Crusade
Fanatic → Scarlet Soldier → Scarlet Archer → Veteran Crusader → Inquisitor → Scarlet Knight → High Priest → Elite Crusader → Grand Inquisitor → Scarlet High Champion.

### Dark Iron Dwarves
Miner Militia → Dark Iron Warrior → Rifleman → Dark Iron Guard → Fire Adept → Heavy Runeguard → War Golem → Flame Sorcerer → Molten Guardian → Emperor's Elite.

### Nerubianie
Broodling → Worker Guard → Nerubian Warrior → Web Hunter → Crypt Stalker → Brood Guardian → Venomancer → Nerubian Sorcerer → Royal Spider Guard → Crypt Lord.

### Drakkari Trolls
Tribal Defender → Spearman → Frost Hunter → Berserker → Ice Witch Doctor → Temple Guard → Frost Hexxer → Loa Warrior → High Prophet → Avatar of the Frost Loa.

### Vrykul
Clan Levy → Shieldman → Axe Warrior → Harpooner → Raider → Runecaster → Ymirjar Guard → Proto-Drake Rider → Jarl's Champion → Runebound Warlord.

### Naga
Murloc Auxiliary → Naga Scout → Myrmidon → Siren → Tide Hunter → Royal Guard → Sea Witch → Abyssal Guardian → Tidal Commander → Naga High Champion.

### Kalu'ak
Fisher Guard → Spear Hunter → Ice Scout → Veteran Hunter → Harpoon Guard → Sea Shaman → Icebreaker Guard → Tidal Mystic → Ancestral Protector → Champion of the Tuskarr.

### Sons of Hodir
Frost Sentry → Ice Warrior → Frost Spearman → Giant Defender → Rune Giant → Frost Guardian → Siege Giant → Storm Rune Master → Ancient Frost Giant → Champion of Hodir.

Kolejne frakcje otrzymają własne drzewa podczas rozbudowy zawartości.

# 11. Projektowanie armii

Gracz tworzy szablony armii podobnie jak we Fleet Manager w Stellaris.

| Przykładowy oddział Stormwind | Liczba formacji |
|---|---:|
| Ciężka piechota | 8 |
| Łucznicy | 4 |
| Kawaleria | 4 |
| Paladyni | 2 |
| Kapłani | 2 |
| Magowie | 2 |
| Artyleria | 2 |

System oblicza siłę bojową, koszt utworzenia, miesięczny koszt utrzymania, zapotrzebowanie na zaopatrzenie, szybkość marszu, zdolności oblężnicze i przewidywaną skuteczność przeciw różnym przeciwnikom. Armie automatycznie uzupełniają straty w oparciu o zapisany szablon.

## 11.1. Parametry jednostek

Liczebność, punkty życia, atak fizyczny, atak magiczny, pancerz, odporność magiczna, morale, dyscyplina, szybkość, inicjatywa, zasięg, zdolność oblężnicza, koszt zaopatrzenia, doświadczenie, zdolności specjalne, preferowany teren.

## 11.2. Modernizacja jednostek

Nowe uzbrojenie, lepsze pancerze, magiczne zaklęcia, runy, mikstury, wierzchowce, artefakty, specjalistyczne szkolenie. Weterani zachowują doświadczenie podczas modernizacji, o ile nowy typ jest zgodny z ich ścieżką rozwoju.

## 11.3. Limity wojskowe

- Military Capacity — łączna zdolność utrzymania wojsk.
- Army Command Limit — maksymalna efektywna wielkość jednej armii.
- Manpower — dostępne rezerwy rekrutacyjne.
- Supply Capacity — możliwości logistyczne państwa.
- Elite Unit Capacity — limit elitarnych formacji.

Przekroczenie limitów zwiększa koszty i obniża wydajność dowodzenia.

# 12. Walka i oblężenia

Bitwy odbywają się automatycznie w czasie rzeczywistym, podobnie jak bitwy flot w Stellaris. Gracz odpowiada za strategiczne przygotowanie walki, nie sterowanie pojedynczymi jednostkami.

## 12.1. Fazy bitwy

1. Rozpoznanie i wykrycie przeciwnika.
2. Ostrzał dystansowy.
3. Działania magiczne.
4. Starcie głównych linii.
5. Manewry jednostek szybkich i latających.
6. Załamanie morale.
7. Odwrót lub kontynuowanie walki.
8. Raport bitewny.

## 12.2. Formacja armii

Pierwsza linia, lewa i prawa flanka, druga linia, wsparcie magiczne, artyleria, jednostki latające, rezerwy. Ciężka piechota chroni łuczników i magów; kawaleria oskrzydla przeciwnika; jednostki przeciwlotnicze ograniczają przewagę powietrzną.

## 12.3. Teren

Góry ograniczają kawalerię; lasy wzmacniają zasadzki; bagna spowalniają ciężkie oddziały; równiny sprzyjają kawalerii; śnieg zwiększa koszty zaopatrzenia; skażone ziemie osłabiają część żywych ras; tunele ograniczają wielkość armii i wykorzystanie lotnictwa. Armia o niższej nominalnej sile może pokonać silniejszego przeciwnika dzięki terenowi i składowi.

## 12.4. Oblężenia

Zdobycie regionu nie oznacza zdobycia miasta. Ufortyfikowane osady wymagają oblężenia. Mechaniki: wytrzymałość murów, garnizon, zapasy żywności, odporność magiczna, machiny oblężnicze, podkopy, blokada morska, magiczne bariery, szturm, kapitulacja. Zdobyte miasto można okupować, anektować, podporządkować, splądrować lub zniszczyć zgodnie z polityką frakcji.

# 13. Floty morskie i lotnictwo

Armie lądowe pozostają główne, ale Azeroth wymaga flot morskich. Rodzaje okrętów: łodzie patrolowe, statki transportowe, okręty eskortowe, fregaty, niszczyciele, ciężkie okręty wojenne, magiczne okręty, okręty flagowe. Zapewniają transport między kontynentami, ochronę szlaków handlowych, blokady portów i wsparcie oblężnicze.

Lotnictwo obejmuje gryfy, wiwerny, hipogryfy, smoki, żyrokoptery, gargulce i sterowce. Większość jednostek latających stanowi część armii. Duże statki powietrzne mogą być niezależnymi formacjami strategicznymi.

# 14. Badania technologiczne

Trzy główne dziedziny badań ze Stellaris.

## 14.1. Magia

Magia arkana, ognia, lodu, Światłość, nekromancja, druidyzm, szamanizm, zaklinanie, alchemia, teleportacja, magia runiczna, bariery ochronne, magia smoków, technologie magiczne Tytanów.

## 14.2. Inżynieria

Metalurgia, architektura, rolnictwo, górnictwo, broń dystansowa, broń palna, artyleria, fortyfikacje, maszyny mechaniczne, budowa statków, sterowce, automatyzacja, konstrukty wojenne, logistyka.

## 14.3. Rozwój społeczny

Administracja, medycyna, edukacja, handel, dyplomacja, prawo, organizacja armii, religia, zarządzanie populacją, integracja kulturowa, doktryny wojskowe.

## 14.4. Mechanizm badań

W każdej dziedzinie gracz otrzymuje kilka dostępnych propozycji technologii. Dostępność zależy od wcześniejszych odkryć, kultury frakcji, cech przywódcy naukowego, artefaktów, kontrolowanych regionów, zasobów i wydarzeń. Technologie zwykłe, rzadkie, legendarne i niebezpieczne. Niebezpieczne badania, np. energii Starych Bogów, mogą prowadzić do kryzysów.

# 15. Tradycje i rozwój cywilizacyjny

Tradycje odblokowywane są za punkty jedności.

| Tradycja | Efekty |
|---|---|
| Ekspansja | Tańsze zakładanie osad |
| Dobrobyt | Wydajniejsza gospodarka |
| Dominacja | Zarządzanie podbitymi ziemiami |
| Odkrywanie | Lepsze badania i eksploracja |
| Supremacja | Silniejsze wojska |
| Niezłomność | Obrona i fortyfikacje |
| Harmonia | Stabilność i rozwój populacji |
| Dyplomacja | Lepsze sojusze |
| Handel | Większe dochody |
| Przebiegłość | Szpiegostwo |
| Arkana | Rozwój magiczny |
| Inżynieria | Produkcja i maszyny |
| Światłość | Leczenie i walka z nieumarłymi |
| Natura | Rolnictwo i regeneracja |
| Nekromancja | Kontrola i tworzenie nieumarłych |
| Żywioły | Rozwój szamanizmu |

Każde drzewo zawiera kilka poziomów oraz premię za ukończenie.

## 15.1. Dziedzictwa cywilizacyjne

Odpowiednik Ascension Perks: Imperialna potęga, Mistrzowie arkana, Wybrańcy Światłości, Dziedzictwo Tytanów, Wieczny las, Nieśmiertelne królestwo, Smoczy sojusz, Mechaniczna rewolucja, Władcy mórz, Wielka nekropolia, Przemysłowa hegemonia, Mistrzowie żywiołów. Wybory umożliwiają różne style rozgrywki nawet przy wielokrotnym graniu tą samą frakcją.

# 16. Bohaterowie i przywódcy

Bohaterowie pełnią funkcję liderów ze Stellaris.

## 16.1. Kategorie

Władcy, generałowie, admirałowie, gubernatorzy, uczeni, arcymagowie, odkrywcy, dyplomaci, szpiedzy, przywódcy religijni. Każdy posiada poziom, doświadczenie, cechy osobowości, lojalność, specjalizacje, wiek oraz możliwość wyposażenia w artefakty.

## 16.2. Legendarni bohaterowie

Arthas Menethil, Thrall, Varian Wrynn, Jaina Proudmoore, Sylvanas Windrunner, Tirion Fordring, Bolvar Fordragon, Garrosh Hellscream, Cairne Bloodhoof, Vol'jin, Tyrande Whisperwind, Lor'themar Theron, Prophet Velen, Rhonin, Darion Mograine, Kel'Thuzad, Alexstrasza, Muradin Bronzebeard, Magni Bronzebeard, High Tinker Mekkatorque.

Bohaterowie pojawiają się w miejscach i funkcjach odpowiednich dla daty rozpoczęcia gry. Mogą awansować, zmieniać funkcje, ginąć, zostać pojmani, zdradzić swoją frakcję lub przejść przemianę.

# 17. Polityka wewnętrzna i ustroje

Formy władzy: monarchia, rada arystokratyczna, rada magów, konfederacja plemienna, teokracja, dyktatura wojskowa, kartel handlowy, kolektyw nekromantyczny, rada druidów, imperium, republika.

Ideologie oparte są na przeciwstawnych wartościach: militaryzm i pacyfizm; tradycjonalizm i postęp; izolacjonizm i otwartość; autorytaryzm i wolność; duchowość i pragmatyzm; szacunek dla natury i industrializacja. Frakcja może zmieniać ideologię i ustrój wraz z rozwojem kampanii.

## 17.1. Wewnętrzne ugrupowania

Mieszkańcy tworzą grupy interesów. W Hordzie mogą istnieć zwolennicy pokoju Thralla, militaryści, szamani i tradycjonaliści klanowi. Poparcie wpływa na stabilność, jedność, ryzyko rebelii, wybór przywódców, możliwość prowadzenia wojen i zmianę polityki państwa. Gracz zarządza podatkami, prawami obywatelskimi, migracją, służbą wojskową, tolerancją religijną i stosunkiem do magii.

# 18. Dyplomacja

Każda frakcja posiada opinię o innych. Relacje zależą od historii konfliktów, zgodności ideologicznej, kultury, religii, wspólnych przeciwników, potęgi militarnej, handlu, działań gracza, roszczeń terytorialnych i zagrożenia ekspansją.

Działania: pakty o nieagresji, sojusze obronne i ofensywne, umowy handlowe, dostęp wojskowy, wspólne badania, wymiana informacji, gwarancje niepodległości, pakty migracyjne, embarga, ultimata, zawieszenie broni, wasalizacja, protektoraty, integracja państw, wspólne kampanie wojenne.

## 18.1. Horda i Przymierze

Bloki posiadają przywódcę, członków, poziom centralizacji, wspólną politykę, zasady głosowania, wspólny budżet oraz możliwość tworzenia wspólnych armii ekspedycyjnych. Państwa mogą opuścić sojusz, zostać wykluczone lub dążyć do całkowitego zjednoczenia.

## 18.2. Senaty sojuszy

Każdy sojusz ma własny senat w stylu swojej strony; zastąpiły one jedną Radę Azeroth opisaną niżej. Szczegóły: [ALLIANCES.md](systems/ALLIANCES.md).

Pierwotny zamysł: Odpowiednik Galactic Community. Nie istnieje automatycznie na początku; może zostać powołana w toku kampanii. Uchwały: zakaz nekromancji, ochrona środowiska, handel, wspólna obrona przed kryzysami, sankcje, ochrona ludności cywilnej, wykorzystanie niebezpiecznej magii, uznawanie nowych państw. Siła głosu zależy od gospodarki, wojska, populacji i prestiżu.

# 19. Wojny, roszczenia i okupacja

Cele wojen: podbój terytorialny, odzyskanie historycznych ziem, wasalizacja, zmiana rządów, wyzwolenie określonej populacji, obrona sojusznika, przejęcie artefaktu, kontrola surowców, zniszczenie zagrożenia, wojna religijna, niepodległość.

System zawiera roszczenia, wyczerpanie wojną, okupację, negocjacje pokojowe, reparacje i czasowe rozejmy. Region okupowany nie generuje pełnego dochodu; występuje opór, problemy administracyjne i ryzyko buntu. Długotrwałe posiadanie podbitych ziem umożliwia integrację.

# 20. Szpiegostwo

Frakcje tworzą sieci wywiadowcze na terytorium innych państw. Operacje: rozpoznawanie składu armii, kradzież technologii, sabotaż gospodarczy, destabilizacja polityczna, wspieranie rebelii, dezinformacja, infiltracja organizacji, kradzież artefaktów, uwalnianie pojmanych bohaterów, wykrywanie obcych agentów.

Operacje mają koszt, czas wykonania, szansę sukcesu i ryzyko wykrycia. Forsaken, Defias Brotherhood i Cult of the Damned posiadają szczególne zdolności wywiadowcze.

# 21. Eksploracja, anomalie i ekspedycje

Odpowiednikiem statków naukowych są mobilne ekspedycje. Mimo znanej geografii Azeroth nie wszystkie lokalizacje, zasoby i zagrożenia są rozpoznane.

Ekspedycje odkrywają ukryte kopalnie, ruiny, jaskinie, magiczne źródła, nieznane osady, zapomniane artefakty, starożytne świątynie, podziemne przejścia, legowiska potworów i portale. Każda anomalia posiada poziom trudności oraz serię wydarzeń.

Przykład: ekspedycja odkrywa zapieczętowane laboratorium Tytanów. Gracz decyduje, czy je otworzyć, zbadać, zabezpieczyć lub sprzedać dostęp innej frakcji. Każda decyzja może prowadzić do innego wyniku.

# 22. Dungeony i raidy

Dungeony i raidy stają się strategicznymi lokalizacjami specjalnymi: Deadmines, Scarlet Monastery, Blackrock Depths, Blackwing Lair, Scholomance, Stratholme, Karazhan, Ahn'Qiraj, The Nexus, Azjol-Nerub, Naxxramas, Ulduar, Icecrown Citadel.

Gracz organizuje ekspedycje z bohaterów, elitarnych oddziałów i specjalistów. Wymagają czasu i zasobów; wynik zależy od składu, przygotowania i poziomu trudności. Nagrody: artefakty, technologie, rzadkie surowce, nowe jednostki, prestiż, wydarzenia i kontrola strategicznej lokalizacji.

# 23. Artefakty

Odpowiednik Relics: Frostmourne, Ashbringer, Doomhammer, Atiesh, Dragon Soul (dostępność zależna od wydarzeń), starożytne relikty Tytanów, runiczne artefakty Vrykul, relikty Quel'Thalas. Artefakt zapewnia premię całej frakcji, konkretnej armii lub bohaterowi. Legendarne artefakty są unikalne, nie mogą być dowolnie produkowane.

# 24. Monumentalne budowle

Odpowiednik Megastructures: wielkie akademie magiczne, monumentalne cytadele, latające nekropolie, magiczne sieci teleportacyjne, wielkie porty handlowe, kompleksy przemysłowe, wielkie drzewo świata, kuźnie Tytanów, sanktuaria smocze, wielkie mury obronne, monumentalne katedry, sieci podziemnych tuneli.

Budowa etapami wymaga ogromnych nakładów pracy, zasobów i czasu. Budowle mogą stać się strategicznymi celami wojen.

# 25. Przekształcanie świata

Odpowiednik Terraforming: oczyszczanie ziem skażonych Plagą, przywracanie lasów, osuszanie bagien, nawadnianie pustyń, rozbudowa podziemnych osad, usuwanie skażenia fel, tworzenie nekromantycznych ziem, zmiana warunków magicznych regionu, odzyskiwanie zniszczonych miast.

Wymaga odpowiednich technologii i może mieć skutki polityczne. Industrializacja Ashenvale zwiększa produkcję drewna, ale wywołuje konflikt z nocnymi elfami.

# 26. Mechaniki unikalne dla frakcji

Asymetria jest kluczowa.

## Scourge
Alternatywna gospodarka oparta na nekromancji; ożywianie poległych; rozprzestrzenianie skażenia; budowa nekropolii; kontrola umysłowa; brak typowych potrzeb konsumpcyjnych większości jednostek; zależność części armii od węzłów kontroli nekromantycznej; ryzyko rozpadu struktur dowodzenia.

## Forsaken
Brak naturalnego przyrostu nieumarłej populacji; zaawansowana alchemia; własne potrzeby społeczne i polityczne; rozbudowana sieć szpiegowska; niezależność od woli Lich Kinga; alternatywne sposoby pozyskiwania populacji poprzez wydarzenia i badania.

## Blood Elves
Duża zależność od dostępu do magii; wyjątkowo silni magowie; wysokie koszty utrzymania elit; Sunwell jako unikalne źródło potęgi; magiczne bariery chroniące regiony.

## Night Elves
Premie do walki w lasach i nocą; budynki i jednostki związane z naturą; regenerowanie zniszczonych terenów; druidyzm; powolny wzrost populacji, doświadczeni mieszkańcy.

## Gnomy
Konstrukty mechaniczne; automatyzacja zawodów; eksperymentalne technologie; wysoka wydajność badań; ryzyko katastrof inżynieryjnych.

## Gobliny
Handel i bankowość; sprzedaż usług wojskowych; produkcja najemników; swoboda handlu podczas konfliktów; zakładanie placówek handlowych w innych państwach.

## Smoki
Nieliczna populacja; wyjątkowo silne jednostki; długowieczni przywódcy; duża kontrola nad magią; ograniczona zdolność utrzymywania rozległych terytoriów.

# 27. Kryzysy światowe

Kryzysy stanowią jeden z głównych elementów każdej kampanii.

## 27.1. Kryzysy lokalne

Bunty mieszkańców, głód, epidemie, inwazje piratów, przebudzenie potworów, katastrofy magiczne, konflikty religijne, walki o sukcesję, rebelie podległych państw.

## 27.2. Kryzysy środkowej fazy gry

Wojna Hordy z Przymierzem, Wojna Nexusu, powstanie kultów Starych Bogów, wielka rebelia Scarlet Crusade, rozpad sojuszy, przebudzenie potęgi Qiraji, kryzys żywiołów.

## 27.3. Kryzysy końcowej fazy gry

- Wielka inwazja Scourge — Lich King zwiększa produkcję nieumarłych i rozpoczyna ofensywę na wszystkie kontynenty.
- Przebudzenie Yogg-Sarona — destabilizacja populacji, wpływ na przywódców, przejmowanie regionów.
- Powrót Burning Legion — demony przedostają się do świata poprzez portale.
- Smocza hegemonia — jedna ze smoczych potęg dąży do podporządkowania Azeroth.
- Kryzys gracza — gracz staje się zagrożeniem poprzez skrajną ekspansję, nekromancję, zakazaną magię lub aktywację starożytnej technologii.

Kryzys Plagi jest związany z sytuacją początkową WotLK, ale nie musi osiągnąć maksymalnego poziomu w każdej kampanii.

# 28. Sztuczna inteligencja frakcji

Każda frakcja jest zarządzana przez niezależną AI, posiadającą cele krótko-, średnio- i długoterminowe.

Osobowości: agresywny zdobywca, obrońca swojego terytorium, kupiec, izolacjonista, fanatyk religijny, ekspansjonista, badacz, manipulator polityczny, niszczyciel świata, obrońca równowagi.

AI ocenia zagrożenia, zasoby, możliwości gospodarcze, opłacalność wojny, potencjalne sojusze, dostępność zaopatrzenia i wartość regionów. Korzysta z tych samych podstawowych mechanizmów co gracz.

# 29. Interfejs użytkownika

Interfejs inspirowany czytelnością Stellaris, stylizowany na Warcrafta. Główna mapa pozostaje widoczna, panele otwierają się na niej.

## Górny pasek
Złoto, żywność, drewno, kamień, ruda, materiały wojskowe, dobra konsumpcyjne, mana, badania, jedność, wpływy, rezerwy wojskowe, data, prędkość gry, pauza.

## Lewy panel
Państwo, osady, regiony, gospodarka, technologie, tradycje, armie, floty, bohaterowie, dyplomacja, polityka, handel, szpiegostwo, kronika wydarzeń.

## Prawy panel — Outliner
Lista osad, budowane obiekty, armie, floty, ekspedycje, aktywne oblężenia, projekty specjalne, oczekujące decyzje.

## Tryby mapy
Polityczny, geograficzny, wojskowy, dyplomatyczny, gospodarczy, surowcowy, handlowy, logistyczny, religijny, kulturowy, magiczny, skażenia Plagą, poziomu zagrożenia.

# 30. Przebieg kampanii

**Wczesna faza:** rozwój gospodarki, poznawanie regionów, zabezpieczanie granic, zakładanie osad, pierwsze profesjonalne armie.

**Środkowa faza:** większe konflikty, sojusze, rywalizacja o strategiczne surowce, zaawansowane technologie.

**Końcowa faza:** największe państwa rywalizują o dominację; legendarne armie, monumentalne budowle, potężni bohaterowie, światowe kryzysy.

Kampania może trwać kilkadziesiąt lub więcej lat czasu gry.

# 31. Warunki zwycięstwa

- Militarne — dominacja terytorialna.
- Dyplomatyczne — zjednoczenie Azeroth.
- Gospodarcze — hegemonia handlowa.
- Magiczne — najwyższy poziom wiedzy magicznej.
- Kulturowe — dominacja cywilizacyjna.
- Obrońca Azeroth — pokonanie wielkich kryzysów.
- Nekromantyczne — podporządkowanie świata Pladze.
- Frakcyjne — realizacja unikalnych celów organizacji.

Po zwycięstwie można kontynuować kampanię w trybie sandbox.

# 32. Wymagania architektury gry

Projekt modularny, oparty na danych. Nie umieszczać parametrów frakcji, jednostek i technologii na stałe w logice silnika. Oddzielne definicje: frakcje, rasy, regiony, lokalizacje, osady, budynki, dzielnice, zasoby, jednostki, technologie, bohaterowie, artefakty, wydarzenia, tradycje, kryzysy, reguły dyplomatyczne.

Dodawanie frakcji i zawartości nie może wymagać przepisywania istniejących mechanizmów. Logika symulacji oddzielona od interfejsu graficznego. Moduły testowalne niezależnie. Zapis i odczyt stanu gry, powtarzalność symulacji przy określonym seedzie, narzędzia debugowania i automatyczne testy. Szczegóły zaakceptowanego stosu technologicznego w aneksie.

# 33. Plan implementacji

## Etap 1 — Fundament silnika
Upływ czasu; pauza i regulacja prędkości; mapa regionów; połączenia; kamera i zaznaczanie obiektów; frakcje; własność terytorium; zapis i odczyt gry.

## Etap 2 — Gospodarka i osadnictwo
Surowce, dochody i wydatki, osady, dzielnice, budynki, populacja, zawody, produkcja, zakładanie nowych osad.

## Etap 3 — Wojsko
Rekrutacja, armie, przemieszczanie się, szablony, bitwy, zaopatrzenie, garnizony, oblężenia, doświadczenie.

## Etap 4 — Technologie
Trzy dziedziny badań, drzewa technologiczne, dziesięć poziomów militarnych, modernizacja jednostek, unikalne technologie rasowe, tradycje.

## Etap 5 — Dyplomacja
Relacje, sojusze, wojny, roszczenia, okupacja, traktaty pokojowe, handel, wasalizacja.

## Etap 6 — Sztuczna inteligencja
Zarządzanie gospodarką, rozwój osad, ekspansja, rekrutacja, wojny, dyplomacja, osobowości frakcji, automatyczne kampanie testowe.

## Etap 7 — Lore i zawartość
Rozbudowa mapy całego świata, kolejne frakcje, bohaterowie, artefakty, dungeony, wydarzenia, unikalne mechaniki, kryzysy.

## Etap 8 — Oprawa i optymalizacja
Styl graficzny, animacje, dźwięk, muzyka, pogoda, optymalizacja symulacji, balans, edytor zawartości, rozbudowany samouczek.

# 34. Instrukcje dotyczące dalszego rozwijania projektu przez Claude i Codex

Niniejszy dokument stanowi nadrzędną wizję projektu, a nie kompletną specyfikację implementacyjną.

- Zachować wszystkie ustalone fundamenty projektu.
- Analizować nowe mechaniki w kontekście istniejących systemów.
- Nie upraszczać kluczowych elementów bez uzgodnienia.
- Rozwijać projekt modularnie.
- Proponować rozwiązania pasujące do lore Warcrafta.
- Odróżniać fakty kanoniczne od autorskich elementów projektu.
- Zapewniać spójność gospodarki, populacji, wojska i dyplomacji.
- Uwzględniać przyszłą rozbudowę świata.
- Nie implementować jednocześnie wszystkich funkcjonalności.
- Prowadzić dokumentację każdej mechaniki.
- Rejestrować podjęte decyzje projektowe.
- Przed implementacją większego modułu przygotowywać szczegółową specyfikację, model danych, reguły symulacji, interfejs oraz testy.
- Przed każdym kolejnym etapem uzyskać akceptację właściciela projektu.

Docelowo gra oferuje głębię strategiczną porównywalną ze Stellaris, zachowując klimat, geografię, rasy, magię i konflikty charakterystyczne dla Warcrafta.

---

# Aneks A — zaakceptowana architektura i kierunek grafiki 3D

Późniejsze ustalenie zastępuje pierwotną propozycję PixiJS jako głównego renderera. Projekt od początku ma działać w przestrzeni 3D, początkowo z płaskim terenem, a docelowo z mapą podobną do Crusader Kings III.

| Technologia | Rola |
|---|---|
| TypeScript | Język projektu, symulacja |
| React | Interfejs, okna, panele zarządzania |
| Three.js | Renderowanie świata 3D |
| React Three Fiber | Integracja sceny Three.js z Reactem |
| Vite | Środowisko deweloperskie i budowanie |
| Web Workers | Symulacja niezależna od interfejsu |
| Electron | Docelowa aplikacja desktopowa Windows |
| JSON | Definicje zawartości świata |
| Blender, glTF/GLB | Modele i zasoby 3D |
| Vitest | Proponowane testy automatyczne |
| GitHub | Prywatne repozytorium i historia zmian |

## A.1. Niezależność symulacji od renderera

Silnik nie może wiedzieć, czy mapa jest renderowana w 2D, 3D czy w ogóle niewyświetlana. Symulacja działa niezależnie od klatek obrazu. Interfejs wysyła rozkazy, silnik waliduje je i aktualizuje stan. Dane geograficzne, geometria granic, połączenia regionów oraz właściwości lokalizacji zapisane są niezależnie od modeli i tekstur. Możliwa symulacja 100 lat historii bez grafiki w celach testowych. Trwałe identyfikatory wszystkich obiektów; walidacja danych; wersjonowanie zapisów; deterministyczna losowość; testy i narzędzia diagnostyczne.

## A.2. Rozwój mapy 3D

1. Płaska mapa w silniku 3D: regiony, kolory frakcji, połączenia, ikony miast.
2. Ukształtowanie terenu: heightmaps, góry, doliny, wybrzeża, rzeki, jeziora i morza.
3. Obiekty świata: modele drzew, miast, zamków, kopalni, portów, dróg, armii.
4. Zaawansowana oprawa: animacje, oświetlenie, pogoda, cienie, efekty magiczne, cykl dnia i nocy, dynamiczne skażenie Plagi, zmiany wyglądu osad podczas rozbudowy.

Mapa polityczna, geograficzna, militarna, gospodarcza i pozostałe tryby muszą działać niezależnie od stopnia zaawansowania oprawy. Wymagane płynne przybliżanie, dynamiczne granice, LOD, instancing drzew/budynków/jednostek, animowane armie i floty. Nie renderować wszystkich detali świata jednocześnie.

## A.3. Poziomy przybliżenia

- Świat: całe Azeroth, granice państw, nazwy frakcji, stolice, największe armie.
- Kontynent: prowincje, regiony, szlaki handlowe, forty, większe osady.
- Region: wioski, kopalnie, farmy, drogi, armie, szczegółowy teren.
- Osada: szczegółowy model miasta, fortyfikacje, dzielnice i architektura rasy.

## A.4. Proponowana pierwsza grywalna wersja

Fragment Eastern Kingdoms: Elwynn Forest, Westfall, Redridge Mountains, Duskwood. Około 30–40 regionów, 12–15 dużych osad, 5 frakcji i 3 z docelowych 10 poziomów wojsk. Przykładowe frakcje testowe: Stormwind, Defias Brotherhood, Blackrock Orcs, lokalne plemiona Gnolli, społeczności Duskwood. Test podstawowego cyklu eksploracja → zajmowanie regionów → osady → produkcja → rekrutacja → bitwy → dyplomacja. Reszta świata dodawana poprzez dane, nie przepisywanie silnika.

## A.5. Docelowa skala zawartości (cele orientacyjne)

| Element | Cel |
|---|---:|
| Regiony strategiczne | 600 |
| Miejsca dużych osad | 310 |
| Mniejsze lokalizacje | 600–1000 |
| Frakcje i organizacje | 60+ |
| Poziomy militarne na grywalną frakcję | minimum 10 |
| Rodzaje jednostek | 1000+ |
| Technologie | 400+ |
| Budynki | 300+ |
| Wydarzenia fabularne | 500+ |

## A.6. Narzędzia edycyjne

- World Map Editor: granice, regiony, osady, drogi, zasoby i właściciele. Wysoki priorytet już na początku projektu.
- Faction Editor: cechy, stolice, populacje, przywódcy, gospodarka i relacje.
- Unit Editor: oddziały, koszty, statystyki, zdolności i tiery.
- Simulation & Balance Editor: automatyczne symulacje bitew, gospodarki i kampanii.

# Aneks B — organizacja repozytorium i współpraca z agentami

Jedno prywatne repozytorium `azeroth-age-of-the-lich-king`. GitHub stanowi nadrzędne źródło aktualnego kodu i dokumentacji. Proponowana organizacja gałęzi: `main` (stabilna), `develop` (rozwojowa), `feature/...`, `fix/...`. Osobne gałęzie lub worktrees dla równoległej pracy Claude Code i Codexa; nie modyfikować równocześnie tego samego katalogu roboczego.

```text
azeroth-age-of-the-lich-king/
  README.md
  CLAUDE.md
  AGENTS.md
  CHANGELOG.md
  ROADMAP.md
  docs/
    GDD.md
    ARCHITECTURE.md
    DECISIONS.md
    systems/
      01-world-map.md
      02-settlements.md
      03-economy.md
      04-population.md
      05-factions.md
      06-military.md
      07-combat.md
      08-technologies.md
      09-diplomacy.md
      10-heroes.md
      11-crises.md
      12-interface.md
  src/
    engine/ simulation/ world/ economy/ military/ diplomacy/
    ai/ renderer/ ui/ saves/
  data/
    maps/ regions/ factions/ races/ settlements/ resources/
    buildings/ units/ technologies/ heroes/ events/
  assets/
    maps/ textures/ icons/ portraits/ models/ music/ sounds/
  tools/
    map-editor/ faction-editor/ balance-editor/
  tests/
```

Przed implementacją: skonfigurować repozytorium, zapisać GDD, przygotować instrukcje agentów, plan techniczny, szkielet aplikacji, walidację, testy i wersjonowanie zapisów. Zmiany zatwierdzać etapami; nie zmieniać uzgodnionych mechanik ani usuwać działających funkcjonalności bez zgody. Przed zakończeniem zadania uruchamiać testy i sprawdzać build. Nie wykorzystywać zewnętrznych usług chmurowych bez uzasadnienia. Nie kopiować nieautoryzowanych zasobów innych gier.

# Aneks C — dalsze szczegółowe dokumenty projektowe

Kolejność rozwijania: mapa świata; osady i budynki; gospodarka; populacja; frakcje; wojsko (pełne drzewa T1–T10); walka i logistyka; technologie; dyplomacja; bohaterowie; wydarzenia i kryzysy; interfejs i architektura. Szczegółowa specyfikacja mapy pozostaje oddzielnym zadaniem do zatwierdzenia. GDD nie ustala jeszcze dokładnej daty rozpoczęcia kampanii, wszystkich właścicieli regionów ani końcowego balansu. Wszystkie autorskie elementy i odstępstwa od kanonu powinny być jawnie oznaczone. Publiczna lub komercyjna dystrybucja gry wykorzystującej uniwersum Warcrafta wymaga osobnego rozpatrzenia praw autorskich i licencji.
