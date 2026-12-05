# Technologie i badania

Zakres M4 dla ludzi według [GDD §14](../GDD.md#14-badania-technologiczne). Gra wczytuje [300 kart z danych](../../public/data/content/technologies.json), po 100 dla Magii, Inżynierii i Rozwoju Społecznego. Każda dziedzina ma pięć poziomów i dziesięć ścieżek z dwiema technologiami na poziom. Osobny [katalog technologii](TECHNOLOGY_CATALOG.md) opisuje zakres ścieżek.

Nazwy dziedzin, ścieżek i technologii są po angielsku. Każda z 30 ścieżek ma małą ilustrację wykorzystywaną na jej kartach, także w katalogu.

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

Panel badań otwiera się na ilustrowanych propozycjach wybranej dziedziny. Wybór karty uruchamia badanie. Gdy badanie trwa, panel pokazuje jego postęp i pozwala je wstrzymać. Odkrycia terenowe i zapisany postęp spoza losowanego zestawu pojawiają się w osobnej sekcji.

Zakładka drzewa służy do przeglądania technologii na pięciu poziomach. Połączenia ciągłe przedstawiają wymagane technologie, a przerywane warianty, z których wystarczy ukończyć jeden. Szczegóły kosztu, efektu i warunków pojawiają się przy wybranym węźle.

- Każda frakcja ma do jednej aktywnej technologii w każdej dziedzinie. Panel pokazuje trzy propozycje z kwalifikującej się puli, wymagania, koszt, źródła dochodu i efekt. Po zakończeniu projektu losuje następne karty. Niewybrane wcześniej karty mają mniejszą wagę w następnym doborze. Wybór, propozycje i zachowany postęp są częścią zapisu kampanii.
- Dostęp do kolejnego poziomu otwiera sześć ukończonych technologii z poprzedniego poziomu w tej samej dziedzinie. Poszczególne karty mają też wymagania konkretnych technologii, a część korzysta z odkryć na mapie. Dane rozróżniają wymagania „wszystkie” i „co najmniej jedno”.
- Zwykłe karty korzystają z ważonego doboru bez duplikatów. Rzadkie karty mają własne wagi, a odkrycia specjalne mogą dodać stałą propozycję. Dobór przechodzi przez deterministyczne losowanie symulacji. Ponowne otwarcie panelu lub wczytanie kampanii pokazuje ten sam zestaw.
- Trzy zasoby badań są rozliczane co miesiąc. Bez aktywnej technologii pozostają w zapasie. Niezużyte punkty po ukończeniu karty przechodzą na kolejne miesiące. Rozpoznanie Wieży Azory i latarni Westfall przyznaje punkty oraz stałą propozycję odpowiedniej karty. Przy wczytywaniu starszego zapisu ogólny zapas badań dzieli się równo między dziedziny. Ogólny miesięczny dochód z bibliotek i administracji zasila Rozwój Społeczny.

## Źródła i odblokowania

| Dziedzina | Źródła w istniejących Regionach 18 i 27 | Przykładowe odblokowania |
| --- | --- | --- |
| Magia | Wieża Azory, magiczne ruiny i wieże magów z obsadą | Akademie, bariery, polowi magowie, zaklinanie wyposażenia |
| Inżynieria | Kopalnia Jangolode, kuźnie Stormwind, obóz drwali w Eastvale | Zaawansowane warsztaty, ulepszenia dzielnic, machiny oblężnicze, rodzaje uzbrojenia |
| Rozwój społeczny | Biblioteka Stormwind, świątynie, zapisy i punkty orientacyjne jak latarnia Westfall | Urzędy, szkolnictwo, efekty rolnicze, typy rekrutacji oraz rozwój osad |

Odkrycia ujawniają potencjał lokalizacji. Regularna produkcja przypisana do budynku zależy od obsady, poziomu i premii badań. Odkrycia mogą także przyznać trwały lokalny przychód po objęciu miejsca. Powiązania zapisano po identyfikatorach istniejących budynków i miejsc. Działają m.in. blokady odlewni, stolarni, wieży magów i zakładu Jangolode oraz premie do wydajności, wzrostu, kosztu zakładania posterunku i tempa budowy. Karty z planowanymi oddziałami mają dziś aktywną premię gospodarczą lub organizacyjną. Rekrutacja nowych oddziałów pozostaje częścią M3.

## Weryfikacja i dalszy zakres

1. Walidator sprawdza duplikaty, nieosiągalne wymagania, zasoby oraz odwołania do budynków i źródeł. Testy obejmują równoległe projekty, odtworzenie kart i postępu po wczytaniu, blokadę i odblokowanie odlewni oraz migrację starszego zapisu.
2. Koszty i premie wymagają dalszego balansu podczas kampanii. Wraz z M3 jednostki wymagają własnego katalogu i testu rekrutacji zależnej od badań. Tradycje pozostają osobnym zakresem M4.
