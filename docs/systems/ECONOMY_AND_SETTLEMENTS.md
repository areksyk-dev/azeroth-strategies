# Osady, populacja i gospodarka

Zakres M2 według [planu](../PLAN.md). [GDD §6–9](../GDD.md#6-osady--odpowiednik-planet) zawiera pełny katalog propozycji, w tym przykładowe poziomy osad, dzielnice, budynki, zawody, zasoby i łańcuchy produkcji.

## Podstawowy przepływ

1. Gracz zakłada osadę w miejscu spełniającym wymagania lub rozwija istniejącą osadę. Poziom osady wyznacza jej możliwości rozbudowy. Rola miasta głównego i własność podregionu podlegają zasadom [mapy i ekspansji](WORLD_AND_EXPANSION.md).
2. Dzielnice i budynki dają mieszkania, miejsca pracy lub wyspecjalizowane usługi. Grupy ludności wykonują zawody. Przydatność środowiska, cechy grupy i dostępne miejsca pracy wpływają na rozwój i produktywność.
3. Zawody i budynki pobierają surowce wejściowe i dostarczają produkty lub usługi. Przykładowy łańcuch z GDD to ruda i paliwo przetwarzane na materiały wojskowe. Bilans pokazuje osobno produkcję, zużycie i utrzymanie. Niedobory mają odzwierciedlenie w stanie gospodarki.

## Dane i stan kampanii

- Definicje z danych obejmują poziomy osad, dzielnice, budynki, zawody, cechy populacji, zasoby i receptury. Konkretne koszty, limity i progi wzrostu pozostają do ustalenia.
- Stan kampanii obejmuje rozwój danej osady, obsadę zawodów, grupy ludności, zapasy, budowę i wynik rozliczenia. Interfejs osady pokazuje poziom, limity, zatrudnienie, produkcję, potrzeby i przyczyny blokad.
- Obecna symulacja rozlicza dochód, utrzymanie posterunków i budynków oraz wyżywienie ludności. Receptury placówek rozwijają ten cykl.

## Punkty zainteresowania w Elwynn Forest i Westfall

Punkty są przypisane po identyfikatorze istniejącej osady w `public/data/content/base.json`. To samo przypisanie działa na mapie kontynentu i w osobnych scenariuszach. Zwiadowcy odkrywają punkt po dotarciu do osady. Miejsce rozpoznane na starcie pokazuje punkt od razu.

| Region | Osada | Efekt |
| --- | --- | --- |
| 18 | Stormwind | Odlewnia zużywa rudę i drewno, produkuje materiały wojskowe. |
| 18 | Eastvale Logging Camp | Stolarnia przerabia drewno na dobra konsumpcyjne. |
| 18 | Eastvale Logging Camp | Parcele pozwalają dobudować domy dla 24 pracowników i ich rodzin. |
| 18 | Tower of Azora | Archiwum daje zwiadowcom jednorazowe badania. |
| 27 | Jangolode Mine | Zakład przeróbki rudy zamienia rudę na złoto. |
| 27 | Saldean's Farm | Wytwórnia przerabia żywność i drewno na dobra konsumpcyjne. |
| 27 | Saldean's Farm | Parcele pozwalają dobudować domy dla 24 mieszkańców. |
| 27 | Westfall Lighthouse | Dziennik daje zwiadowcom jednorazowe badania i wpływy. |

Budowniczowie stawiają placówkę w posiadanym miejscu. Gdy kopalnia lub obóz drwali pełni funkcję miasta głównego, ma bazowe mieszkania dla ludności. Przy rozliczeniu miesiąca zwykły dochód, utrzymanie i wyżywienie są rozliczane przed recepturami. Obsada skaluje zużycie i produkcję. Placówka z niedoborem surowców wstrzymuje cykl i podejmuje go przy kolejnym rozliczeniu z dostępnymi surowcami. Kilka placówek rezerwuje wejścia w kolejności miast i budynków. Ich produkty trafiają do zapasów po rozliczeniu wszystkich receptur.

Panel miasta pokazuje odkryte punkty, postęp budowy, recepturę oraz powód przestoju. Zapis korzysta z istniejącej informacji o rozpoznaniu miejsca i zbudowanych placówkach.

Domy zwiększają pojemność dopiero po ukończeniu budowy. Gdy frakcja ma dość żywności, przy miesięcznym rozliczeniu liczba mieszkańców rośnie w granicach pojemności. Dotyczy to także pustej placówki, która zyskała pierwsze mieszkania. Własne osady i podlokacje z tego samego podregionu korzystają ze wspólnej puli pracowników frakcji.

## Zarządzanie miastem

Panel osady jest ułożony jak ekran planety w Stellarisie: obraz z gubernatorem i strzałkami do innych osad, pasek liczb, karta dzielnicy mieszkalnej z parcelami centrum i specjalizacjami (administracyjna, militarna, magiczna, rasowe), obok miesięczna produkcja i zużycie, pod spodem dzielnice handlowa, surowcowa i rolnicza, a budowanie budynków w osobnym oknie po prawej.

### Specjalizacje dzielnicy miejskiej

Centrum osady ma budynki bazowe. Do tego są dwa miejsca na specjalizację (druga od poziomu 2 posterunku): w wolnym miejscu gracz wybiera dzielnicę administracyjną, militarną, magiczną albo rasową, a każda przynosi własne budynki. Zmiana wymaga rozebrania dzielnicy. Osady ze starszych zapisów zachowują wszystko, co mają, także ponad dwie.

### Specjalizacje dzielnic surowcowych

Dzielnicę handlową, surowcową i rolniczą można przebudować na jedną specjalizację, gdy frakcja zna jej technologię (`districtSpecializations` w `base.json`). Przebudowa to zlecenie budowniczych z kosztem i czasem. Można ją później zmienić na drugą; rozbiórka dzielnicy ją usuwa.

### Miejsce na dzielnice

Każda osada ma własny limit sektorów dzielnic handlowej, surowcowej i rolniczej (pasek `n/max`), jak planeta w Stellarisie (`src/core/sim/districtCaps.ts`). Teren daje podstawę, znane złoża ją podnoszą, a każda osada różni się o jeden w górę lub w dół. Żaden teren nie zamyka całkiem tych dzielnic; uboga ziemia surowcowa daje połowę drewna i kamienia. Łączną liczbę sektorów w osadzie nadal ogranicza poziom posterunku. Dzielnica handlowa daje złoto.

Kliknięcie posiadanego miejsca na mapie lub w przeglądzie terytorium otwiera panel miasta. Zakładki **Zabudowa**, **Ludność** i **Miejsca** pokazują dostępne działania. W kolejce można śledzić i anulować projekty miasta. Ilustracje przedstawiają ludzką architekturę w stylu Stormwind.

Dzielnica mieszkalna zwiększa pojemność miasta. Dzielnica rolnicza zapewnia żywność. Dzielnica surowcowa pozyskuje drewno w lasach i dżungli, rudę i kamień w górach, a wszystkie trzy surowce na wzgórzach. Poziom posterunku wyznacza wspólny limit sektorów. Budowa otwiera pierwszy sektor dzielnicy, a każde zlecenie dobudowy zajmuje kolejne miejsce z limitu. Sektor dodaje parcele i powiela bazowy efekt dzielnicy, m.in. mieszkania lub stanowiska pracy. Kolejka rezerwuje sektor lub parcelę, a anulowanie zwalnia rezerwację.

Centrum osady i dzielnica mieszkalna mają parcele uniwersalne. Dzielnica surowcowa przyjmuje budynki leśne i wydobywcze na wspólnych parcelach. Kliknięcie wolnej parceli otwiera katalog danej dzielnicy. Obowiązują w nim także zwykłe wymagania terenu, technologii i kosztów.

Dzielnica administracyjna zapewnia wpływy i jedność. Odblokowuje ją technologia **Household Registers**. Ratusz wzmacnia dochód wpływów, a Archiwum miejskie daje jedność i punkty badań społeczeństwa po opracowaniu **Parish Schools**. Dzielnica mieści także ambasadę, bibliotekę i kaplicę. Specjalizacja administracyjna wzmacnia wpływy, jedność i badania społeczeństwa w tej osadzie.

Podczas wczytywania starszych zapisów sektory dzielnic leśnej i wydobywczej sumują się, a dzielnica surowcowa zachowuje wyższy z dotychczasowych poziomów. Jej parcele przejmują istniejące budynki oraz zlecenia z obu dzielnic.

Podział na zabudowę ogólną i wyspecjalizowaną oraz rozwój pojemności dzielnic opiera się na systemie wprowadzonym w Stellaris 4.0. W grze ludzkie dzielnice gospodarcze mają stały profil wynikający z terenu i własny limit sektorów. [Stellaris Update 4.0](https://www.paradoxinteractive.com/games/stellaris/news/stellaris-update-4-0)

Każda dzielnica, budynek i placówka ma pięć poziomów z osobnymi ilustracjami. Budowniczowie podnoszą poziom istniejącego obiektu po opłaceniu kosztu, jeśli pozwala na to poziom posterunku. Ulepszenie poziomu odbywa się w obrębie zajętej parceli lub istniejących sektorów. Efekt poziomu zależy od funkcji obiektu. Może zwiększyć produkcję, liczbę stanowisk, mieszkania lub skrócić werbunek. Starsze budynki bez zapisanego poziomu zaczynają na pierwszym.

Księga budowy pokazuje ilustrację wybranego obiektu. Przycisk **Zobacz ilustracje poziomów** pozwala porównać wszystkie pięć poziomów, także te, których osada jeszcze nie odblokowała.

Zawody wynikają z katalogu budynków i dzielnic. Pracownicy tej samej frakcji w podregionie są przydzielani proporcjonalnie do liczby stanowisk z zaokrągleniem do całych osób. Wybrany zawód może otrzymać pierwszeństwo. Produkcja budynku zależy od jego faktycznej obsady. Zapis przechowuje wybór priorytetu, a przydział można odtworzyć z bieżącej ludności i zabudowy.

## Proponowane kryteria odbioru M2

- Można założyć osadę, podnieść jej poziom i rozbudować ją w granicach limitów wynikających z danych.
- Po przypisaniu grupy ludności do zawodu i dostarczeniu surowców wejściowych cykl gospodarczy wykazuje oczekiwane zużycie i produkcję. Brak wejścia skutkuje przewidzianym stanem niedoboru i informacją w panelu.
- Zapis i odczyt zachowują rozwój osad, grupy ludności i stan gospodarki.

Specjalizacje rasowe, alternatywna demografia, lokalne zapasy, rynek, karawany i regionalne dostawy pozostają w wizji GDD. Handel między frakcjami należy do M5. Przypisanie pełnej sieci handlowej i logistyki gospodarczej do etapów pozostaje otwarte.
