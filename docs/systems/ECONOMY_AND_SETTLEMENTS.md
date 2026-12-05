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

## Punkty zainteresowania w Regionach 18 i 27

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

## Proponowane kryteria odbioru M2

- Można założyć osadę, podnieść jej poziom i rozbudować ją w granicach limitów wynikających z danych.
- Po przypisaniu grupy ludności do zawodu i dostarczeniu surowców wejściowych cykl gospodarczy wykazuje oczekiwane zużycie i produkcję. Brak wejścia skutkuje przewidzianym stanem niedoboru i informacją w panelu.
- Zapis i odczyt zachowują rozwój osad, grupy ludności i stan gospodarki.

Specjalizacje rasowe, alternatywna demografia, lokalne zapasy, rynek, karawany i regionalne dostawy pozostają w wizji GDD. Handel między frakcjami należy do M5. Przypisanie pełnej sieci handlowej i logistyki gospodarczej do etapów pozostaje otwarte.
