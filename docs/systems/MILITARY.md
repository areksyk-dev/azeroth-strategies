# Armie, zaopatrzenie i oblężenia

Zakres M3 według [planu](../PLAN.md), rozwijany na podstawie [GDD §10–13](../GDD.md#10-system-wojskowy). Punktem wyjścia jest obecna własność poszczególnych miejsc.

## Grywalny zakres dla ludzi

- Panel **Armie** pozwala werbować oddziały z koszar we własnej osadzie. Footmen są dostępni od razu. Osiem pozostałych oddziałów wiąże się z istniejącymi badaniami, a część wymaga wyższego poziomu koszar. Koszary można zbudować od drugiego poziomu osady, także w osadach bez złoża rezerw.
- Ukończony werbunek tworzy armię albo uzupełnia wskazaną armię stacjonującą w osadzie. Armia mieści do sześciu oddziałów. Jeśli armia odejdzie przed ukończeniem projektu, nowy oddział zostaje w osadzie jako osobna armia.
- Każdy typ oddziału ma pięć poziomów z osobnymi ilustracjami. W werbunku wybiera się poziom nowego oddziału. Koszary muszą mieć co najmniej ten poziom oraz spełniać bazowy wymóg danego typu. Wyższe poziomy zwiększają liczebność, koszt i bazowy czas werbunku. Armia we własnej osadzie może szkolić posiadany oddział o jeden poziom za różnicę w kosztach. Na czas szkolenia armia pozostaje w osadzie. Starsze zapisy traktują zapisane oddziały jako oddziały poziomu pierwszego.
- We własnej osadzie można przydzielić generała. Jeden generał dowodzi jedną armią i może równocześnie pełnić urząd w radzie. Każdy jego poziom daje 4% bazowej premii do tempa marszu. Panel oddziału podaje cel i pozostały czas całej trasy. Werbunek, skład, dowódca i marsz są częścią zapisu kampanii.
- Szablony, zaopatrzenie polowe, rozstrzyganie bitew i oblężenia należą do kolejnych prac M3.

[Animowane sylwetki kompanii](COMPANY_SPRITES.md) opisują klatki poziomów I–V oraz eksport dodatkowych ujęć.

## Do zrobienia — awans kompanii za doświadczenie

- [ ] Przyznawać XP poszczególnym kompaniom za udział w bitwach. Zapisywać XP przy pozycji kompanii w armii, aby przenoszenie między armiami, uzupełnianie strat i przezbrojenie zachowywały jej doświadczenie.
- [ ] Ustalić progi XP dla poziomów II–V. Awans zachowuje typ kompanii i zmienia jej poziom oraz nazwę stopnia. Raport bitwy i panel armii pokazują zdobyte XP, kolejny próg i awans.
- [ ] Werbunek od razu na wyższym poziomie odblokowywać osobno przez technologie i rozwój koszar. Zapisy sprzed wprowadzenia XP mają zachować poziomy posiadanych kompanii.

## Przepływ rozgrywki

1. Gracz rekrutuje i szkoli oddziały z dostępnych definicji. Dane określają klasy oddziałów, parametry, koszty, wymagania i limity. Zapisywanie składu jako szablonu należy do kolejnych prac M3.
2. Armia otrzymuje cel i przemieszcza się po [grafie dróg](WORLD_AND_EXPANSION.md). Trasa ma obliczony czas. Zaopatrzenie wpływa na sprawność armii. Pełne zasady przepustowości, linii dostaw i skutków odcięcia wymagają doprecyzowania.
3. Bitwy rozstrzyga symulacja. Skład, teren i morale wpływają na wynik. Raport pokazuje przebieg i straty. GDD opisuje fazy walki, formację i doświadczenie jako elementy docelowego modelu.
4. Ufortyfikowane miasto może wymagać oblężenia. M3 określi skutki zdobycia miasta głównego i podlokacji, w tym los działających placówek. Rozliczenie roszczeń, warunków pokoju i aneksji należy do M5.

## Dane, stan i interfejs

Definicje oddziałów zawierają parametry bojowe, ruch, koszty, wymagania oraz zdolności oblężnicze. Stan kampanii przechowuje skład armii, liczebność, postęp ruchu, stan zaopatrzenia i postęp starć. Panel armii ma pokazywać przyjęte rozkazy, trasę, czas dotarcia, straty i stan zaopatrzenia. Raport i panel podregionu pokazują skutek zdobycia miasta głównego lub podlokacji.

## Proponowane kryteria odbioru M3

- Zrekrutowana armia przyjmuje szablon i dociera do celu w czasie wynikającym z grafu. Brak połączenia daje informację o niedostępnej trasie.
- Starcie odtwarza ten sam wynik dla identycznych danych, stanu i ziarna. Raport odzwierciedla straty, wynik i stan oddziałów.
- Test zdobycia miejsca sprawdza zmianę kontroli oraz stan placówek i fortyfikacji według reguł ustalonych dla M3.

Dostęp do połączenia morskiego wynika z danych mapy. Niezależne floty, transport, blokady oraz pełny system jednostek i formacji powietrznych mają osobny zakres w GDD §13, a jego etap pozostaje do ustalenia.
