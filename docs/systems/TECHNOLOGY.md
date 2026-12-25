# Technologie i badania

Drzewo jest jedno dla wszystkich i ma 1019 wspólnych kart. Do tego każda rasa ma własne karty, których nikt inny nie zbada: ludzie 298, krasnoludy, orkowie i taureni po 251. Gracz widzi więc 1317 kart jako ludzie i 1270 w każdej innej rasie. Dziedziny mają po osiem poziomów. [Katalog technologii](TECHNOLOGY_CATALOG.md) wymienia wszystkie.

## Co wspólne, co rasowe

- **Tylko ludzie:** Parliament, Town Charters, Chivalry, Church Militant, Conjuration, High Masonry, Royal Arsenal, Brightsilver Craft, a z dawnych gałęzi Arcana, The Light, Battle Magic, Dreamlore, Verdant Magic, Agriculture, Orchard Engineering, Siege Engines, Military Organization, Hunter Tactics, Warlock Studies, Druidic Lore i obie gałęzie przełamywania ekwipunku.
- **Tylko krasnoludy:** Blackpowder, Runecraft, Deep Delving, Ancestral Voices, Brewing and Feasts, Clan Moot, Steamworks, Stoneshaping, Vault Keeping oraz Stormcalling, War Shamanism, Hearth Rites, Cavern Farming, Bombards i Clan Musters.
- **Tylko orkowie:** The Warpath, Songs of Glory, Wolf Kennels, Red Forges, Palisades and Spikes, Law of the Arena, Spirit Wolves, War Paint, Wrecking Crews oraz Shamanism, Spirit Mending, War Drums, Boar Herding, Demolition i Warbands.
- **Tylko taureni:** The Great Circle, Totemcraft, Wild Shapes, The Great Herds, Lodge Building, Ancestral Herbs, Paths of the Wanderers, Council of Elders, Hide and Horn oraz Sky Reading, Earthmending, Thunder Calling, Plains Gathering, Falling Stones i Braves of the Plains.
- Reszta jest wspólna i ma te same nazwy u każdej rasy. W danych gałęzie ze wspólnego pliku zastrzeżone dla rasy wymienia `research.exclusive`, a własne odmiany `research.variants`.
- Ludy bez własnego zestawu (np. Undercity, Darnassus) korzystają na razie z kart ludzi.

## Rodzaje kart

- **Zwykłe** tworzą ścieżki. Od poziomu VI każda ścieżka wymaga też wiedzy z innej, więc drzewo jest siecią, a nie zbiorem kolumn.
- **Przełomy** łączą dwie ścieżki, często z różnych dziedzin. Są rzadkie i mają mocniejsze efekty.
- **Badania bez końca** z poziomu VIII można kończyć wielokrotnie. Każde powtórzenie dodaje premię i kosztuje o 20% więcej.
- Karty z niskich poziomów losują się coraz rzadziej, im dalej zaszło królestwo. Nie dotyczy to kart, które odblokowują budynki i oddziały.

Nazwy dziedzin, ścieżek i technologii są po angielsku. Karty specjalistycznych ścieżek korzystają z ilustracji odpowiadających ich tematyce. Wcześniejsze karty zachowują identyfikatory, dzięki czemu rozpoczęte badania i wylosowane zestawy pozostają dostępne przy wczytaniu zapisu.

## Wnioski z analizy Stellaris

Punktem odniesienia dla skali jest katalog Stellaris 4.5.2 z 679 wpisami. Fizyka ma 168 wpisów, Inżynieria 199, a Społeczeństwo 312. To liczby całego katalogu tej wersji, obejmujące też technologie startowe, szczególne i powtarzalne. Nasze drzewo jest prawie dwa razy większe. [StellarisDB 4.5.2](https://stellarisdb.com/technologies)

W grze widoczny jest zestaw kart, za którym istnieje graf wymagań. Trzy dziedziny pracują równolegle. Na wybór karty wpływają spełnione wymagania, dostępny poziom, waga, stan kampanii i warunki specjalne. Wpisy katalogowe obejmują technologie startowe, zwykłe, rzadkie, ryzykowne, pozyskiwane z wydarzeń i powtarzalne. Część odkryć pozostaje stale dostępna, a przerwanie badań zachowuje zdobyty postęp. [Zasady technologii](https://agentmystia.github.io/StellarisWiki/Technologies.html)

Podział funkcji w katalogu jest równie ważny jak liczba kart. Fizyka rozwija laboratoria, czujniki, energię i osłony. Inżynieria rozwija przemysł, materiały, napęd i infrastrukturę. Społeczeństwo łączy administrację, żywność, osadnictwo, wojsko lądowe i odkrycia specjalne. W naszej wersji dziedziny odpowiadają kompetencjom i warunkom świata z GDD. Na przykład logistyka lądowa trafia do Inżynierii, a magia ochronna do Magii. [Fizyka](https://agentmystia.github.io/StellarisWiki/Nascent_Universes.html) · [Inżynieria](https://agentmystia.github.io/StellarisWiki/Fortified_Core_Layers.html) · [Społeczeństwo](https://agentmystia.github.io/StellarisWiki/Telepathy.html)

## Badania w kampanii

Panel badań otwiera się na ilustrowanych propozycjach wybranej dziedziny. Wybór karty uruchamia badanie. Gdy badanie trwa, panel pokazuje jego postęp i pozwala je wstrzymać. Odkrycia terenowe i zapisany postęp spoza losowanego zestawu pojawiają się w osobnej sekcji.

Ikona w prawym górnym rogu liczy dziedziny, które mają dostępne propozycje, ale nie prowadzą aktywnego badania. Wybranie dziedziny z listy otwiera jej karty. Po uruchomieniu projektu dziedzina znika z alertu.

Zakładka drzewa służy do przeglądania technologii na ośmiu poziomach. Można obejrzeć wszystkie dziedziny naraz, przybliżać i przesuwać drzewo, skakać po minimapie, ograniczyć widok do jednej ścieżki, kart dostępnych, rasowych lub przełomów, wyszukać kartę i przejść do jej warunków. Połączenia ciągłe przedstawiają wymagane technologie, a przerywane warianty, z których wystarczy ukończyć jeden.

- Każda frakcja ma do jednej aktywnej technologii w każdej dziedzinie. Panel pokazuje trzy propozycje z kwalifikującej się puli, wymagania, koszt, źródła dochodu i efekt. Po zakończeniu projektu losuje następne karty. Niewybrane wcześniej karty mają mniejszą wagę w następnym doborze. Wybór, propozycje i zachowany postęp są częścią zapisu kampanii.
- Dostęp do kolejnego poziomu otwiera sześć ukończonych technologii z poprzedniego poziomu w tej samej dziedzinie. Poszczególne karty mają też wymagania konkretnych technologii, a część korzysta z odkryć na mapie. Dane rozróżniają wymagania „wszystkie” i „co najmniej jedno”.
- Karty korzystają z ważonego doboru bez duplikatów. Rzadkie karty mają własne wagi, a odkrycia specjalne mogą dodać stałą propozycję. Dobór przechodzi przez deterministyczne losowanie symulacji. Ponowne otwarcie panelu lub wczytanie kampanii pokazuje ten sam zestaw.
- Trzy zasoby badań są rozliczane co miesiąc. Bez aktywnej technologii pozostają w zapasie. Zapas tylko przyspiesza badania: w jednym miesiącu karta przyjmuje najwyżej dwukrotność miesięcznego dochodu tej dziedziny, jak w Stellaris. Koszt karty w grze to koszt z danych razy `rules.pace.research`. Rozpoznanie Wieży Azory i latarni Westfall przyznaje punkty oraz stałą propozycję odpowiedniej karty. Przy wczytywaniu starszego zapisu ogólny zapas badań dzieli się równo między dziedziny. Ogólny miesięczny dochód z bibliotek i administracji zasila Rozwój Społeczny.

## Źródła i odblokowania

| Dziedzina | Źródła w istniejących Regionach 18 i 27 | Przykładowe odblokowania |
| --- | --- | --- |
| Magia | Wieża Azory, magiczne ruiny i wieże magów z obsadą | Akademie, bariery, polowi magowie, zaklinanie wyposażenia |
| Inżynieria | Kopalnia Jangolode, kuźnie Stormwind, obóz drwali w Eastvale | Zaawansowane warsztaty, ulepszenia dzielnic, machiny oblężnicze, rodzaje uzbrojenia |
| Rozwój społeczny | Biblioteka Stormwind, świątynie, zapisy i punkty orientacyjne jak latarnia Westfall | Urzędy, szkolnictwo, efekty rolnicze, typy rekrutacji oraz rozwój osad |

Odkrycia ujawniają potencjał lokalizacji. Regularna produkcja przypisana do budynku zależy od obsady, poziomu i premii badań. Odkrycia mogą także przyznać trwały lokalny przychód po objęciu miejsca. Powiązania zapisano po identyfikatorach budynków, miejsc i oddziałów. Działają m.in. blokady odlewni, stolarni, wieży magów i zakładu Jangolode oraz odblokowania ośmiu oddziałów w [koszarach ludzi](MILITARY.md).

## Weryfikacja i dalszy zakres

1. Walidator sprawdza duplikaty, nieosiągalne wymagania, zasoby oraz odwołania do budynków i źródeł. Testy obejmują równoległe projekty, odtworzenie kart i postępu po wczytaniu, blokadę i odblokowanie odlewni oraz migrację starszego zapisu.
2. Koszty i premie wymagają dalszego balansu podczas kampanii. Test wojskowy sprawdza blokadę Militia przed ukończeniem Militia Rolls oraz możliwość werbunku po odblokowaniu. Tradycje pozostają osobnym zakresem M4.
