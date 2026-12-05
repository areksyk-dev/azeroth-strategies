# Technologie i badania

Zakres M4 dla ludzi według [GDD §14](../GDD.md#14-badania-technologiczne). Docelowy katalog liczy **300 technologii**, po 100 dla Magii, Inżynierii i Rozwoju Społecznego. Każda dziedzina ma pięć poziomów i dziesięć ścieżek z dwiema technologiami na poziom. Osobny [katalog technologii](TECHNOLOGY_CATALOG.md) zawiera propozycje nazw i zakres każdej ścieżki.

## Wnioski z analizy Stellaris

Katalog referencyjny zawiera wszystkie trzy dziedziny oraz technologie związane z dodatkami i szczególnymi warunkami odblokowania. Jeden zestaw danych pokazuje 662 wpisy, 582 relacje i 13 grup, w których wystarcza jedno z kilku wymagań. Rozkład jest nierówny: 162 wpisy Fizyki, 189 Inżynierii i 311 Społeczeństwa. Liczby odnoszą się do tego zestawu i jego zakresu. [Katalog StellarisTechTree](https://github.com/AgentMystia/StellarisTechTree/blob/main/README.en.md)

Każdy z 662 wpisów został uwzględniony w zestawieniu poziomów. Poziom 0 obejmuje m.in. technologie startowe; najwięcej pozycji w każdym poziomie poza zerowym ma Społeczeństwo. [Dane katalogu](https://github.com/AgentMystia/StellarisTechTree/blob/main/public/data/techs.json)

| Dziedzina Stellaris | T0 | T1 | T2 | T3 | T4 | T5 | Razem |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fizyka | 9 | 19 | 45 | 28 | 25 | 36 | 162 |
| Inżynieria | 15 | 24 | 46 | 28 | 32 | 44 | 189 |
| Społeczeństwo | 12 | 39 | 67 | 79 | 47 | 67 | 311 |

W grze widoczny jest zestaw kart, za którym istnieje graf wymagań. Trzy dziedziny pracują równolegle. Na wybór karty wpływają spełnione wymagania, dostępny poziom, waga, stan kampanii i warunki specjalne. Wpisy katalogowe obejmują technologie startowe, zwykłe, rzadkie, ryzykowne, pozyskiwane z wydarzeń i powtarzalne. Część odkryć pozostaje stale dostępna, a przerwanie badań zachowuje zdobyty postęp. [Zasady technologii](https://agentmystia.github.io/StellarisWiki/Technologies.html)

Podział funkcji w katalogu jest równie ważny jak liczba kart. Fizyka rozwija laboratoria, czujniki, energię i osłony. Inżynieria rozwija przemysł, materiały, napęd i infrastrukturę. Społeczeństwo łączy administrację, żywność, osadnictwo, wojsko lądowe i odkrycia specjalne. W naszej wersji dziedziny odpowiadają kompetencjom i warunkom świata z GDD. Na przykład logistyka lądowa trafia do Inżynierii, a magia ochronna do Magii. [Fizyka](https://agentmystia.github.io/StellarisWiki/Nascent_Universes.html) · [Inżynieria](https://agentmystia.github.io/StellarisWiki/Fortified_Core_Layers.html) · [Społeczeństwo](https://agentmystia.github.io/StellarisWiki/Telepathy.html)

## Badania w kampanii

- Każda frakcja ma do jednej aktywnej technologii w każdej dziedzinie. Panel pokazuje trzy propozycje z kwalifikującej się puli, wymagania, koszt, źródła dochodu i efekt. Po zakończeniu projektu losuje następne karty. Niewybrane wcześniej karty mają mniejszą wagę w następnym doborze. Wybór, propozycje i zachowany postęp są częścią zapisu kampanii.
- Dostęp do kolejnego poziomu proponuję otwierać po sześciu ukończonych technologiach z poprzedniego poziomu w tej samej dziedzinie. Poszczególne karty mają też wymagania konkretnych technologii, a część korzysta z odkryć na mapie. Dane rozróżniają wymagania „wszystkie” i „co najmniej jedno”, żeby skrzyżowanie dwóch ścieżek miało znaczenie.
- Zwykłe karty korzystają z ważonego doboru bez duplikatów. Rzadkie karty mają własne wagi, a odkrycia specjalne mogą dodać stałą propozycję. Dobór przechodzi przez deterministyczne losowanie symulacji. Ponowne otwarcie panelu lub wczytanie kampanii pokazuje ten sam zestaw.
- Trzy zasoby badań są rozliczane co miesiąc. Bez aktywnej technologii mogą pozostać w zapasie do przyszłego projektu. Odkrycie może przyznać punkty dziedziny albo częściowo przyspieszyć konkretną kartę. W istniejących zapisach ogólny zasób badań można przeliczyć na punkty trzech dziedzin podczas migracji.

## Źródła i odblokowania

| Dziedzina | Źródła w istniejących Regionach 18 i 27 | Przykładowe odblokowania |
| --- | --- | --- |
| Magia | Wieża Azory, magiczne ruiny i wieże magów z obsadą | Akademie, bariery, polowi magowie, zaklinanie wyposażenia |
| Inżynieria | Kopalnia Jangolode, kuźnie Stormwind, obóz drwali w Eastvale | Zaawansowane warsztaty, ulepszenia dzielnic, machiny oblężnicze, rodzaje uzbrojenia |
| Rozwój społeczny | Biblioteka Stormwind, świątynie, zapisy i punkty orientacyjne jak latarnia Westfall | Urzędy, szkolnictwo, efekty rolnicze, typy rekrutacji oraz rozwój osad |

Odkrycia ujawniają potencjał lokalizacji. Regularną produkcję badań dają obsadzone budynki, a ich poziom i technologie wpływają na wydajność. Efekty kart należy zapisać jako odwołania do budynków, dzielnic, jednostek lub konkretnych modyfikatorów. Pierwsze działające karty powinny wpływać na systemy dostępne w M2. Karty wojskowe wejdą do puli razem z odpowiednimi jednostkami i regułami M3.

## Kolejność wdrożenia i odbioru

1. Dodać trzy zasoby, produkcję z istniejących osad i budynków oraz kompatybilny zapis badań.
2. Wdrożyć dobór kart, panel, progres miesięczny, wymagania i pierwszy zestaw działających odblokowań dla trzech dziedzin.
3. Przenosić zweryfikowane ścieżki z katalogu do danych gry, uzupełniając koszty, wagi i efekty. Walidator sprawdza duplikaty, cykle, nieosiągalne wymagania i każde odwołanie do zasobu, budynku lub jednostki.
4. W teście kampanii gracz równocześnie prowadzi trzy badania, uzyskuje punkty z obsadzonych budynków, odblokowuje budynek oraz bonus gospodarczy i po odczycie kontynuuje dokładnie te same projekty. Po włączeniu M3 sprawdzamy także odblokowanie jednostki.
