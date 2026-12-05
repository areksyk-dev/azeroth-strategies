# Mapa, terytorium i ekspansja

Zakres fundamentu M1. Docelową wizję geografii, ekspansji i odkryć opisuje [GDD §3, §5 i §21](../GDD.md). Kolejność prac ustala [plan techniczny](../PLAN.md).

## Dane i reguły

- Kontynent grupuje regiony, a region grupuje podregiony. Podregion ma trwały identyfikator, teren, jeden lub więcej konturów i powiązane miejsca. Wspólne granice wykorzystują te same wierzchołki. Wyspy podregionu można zapisać osobnymi konturami.
- Świat zawiera geografię, drogi i osady. Scenariusz określa frakcje, stolice, zasoby startowe i początkowe miasta. Własność miejsc, postęp projektów i zbudowane placówki zapisuje stan kampanii.
- Podregion ma jedno miasto główne (`center`) i dowolną liczbę podlokacji (`site`). Stolica startowa ma wygląd dużego miasta. Podlokacja może leżeć na drodze między miastami głównymi.
- Obecny graf łączy miejsca leżące przy drogach. Lokalne odcinki mogą łączyć miejsca wewnątrz podregionu. Portale, tunele, połączenia morskie i bezdroża mają jawne wpisy w danych.
- Czas marszu wynika z długości i prędkości drogi oraz premii przywódcy. Startowi zwiadowcy pokonują odcinek ze Stormwind do Gate w 10 dni. Wczytanie starszego zapisu przelicza rozpoczęty odcinek według nowej skali z zachowaniem postępu w granicach dokładności pełnego dnia.
- Wolne miejsce można rozpoznać zwiadowcami, a po połączeniu z własnym miastem założyć posterunek. Posterunek daje kontrolę nad częścią podregionu przypisaną do miejsca. Budynki mogą uruchamiać wydobycie lub recepturę lokalnej placówki.

[Format obrazu i legendy oraz procedura importu](../MAP_IMAGE_FORMAT.md) opisują przygotowanie danych. Kwestie przejęcia przez wojsko są zapisane w [specyfikacji M3](MILITARY.md).

## Sprawdzenie fundamentu

- Przesunięcie wspólnego wierzchołka zmienia oba kontury, a wynik przechodzi walidację po eksporcie JSON.
- Wspólna granica zachowuje geometrię, a zbudowana droga pozwala wyznaczyć trasę pomiędzy miejscami.
- Po ukończeniu posterunku panel pokazuje nowego właściciela miejsca. Produkcję budynku uwzględnia miesięczny bilans.
- Gracz i AI przechodzą tę samą walidację poleceń, a panel pokazuje powód blokady.

## Dalszy zakres z GDD

Docelowe ekspedycje odkrywają zasoby, zagrożenia i anomalie. GDD przewiduje dodatkowe warunki przed zajęciem części terenów, w tym konfrontację z obozem lub porozumienie z mieszkańcami. Proponuje sześć poziomów posterunku od posterunku do wielkiej cytadeli oraz specjalizacje placówek. Parametry i warunki rozbudowy są do ustalenia. Przepustowość szlaków, regionalna sieć dostaw i skutki odcięcia przejścia rozwijają fundament grafu.
