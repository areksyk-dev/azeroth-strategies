# Animowane sylwetki kompanii

Atlas obejmuje wszystkie kompanie z katalogu, także dwa typy zachowane w rezerwie.
Wiersze odpowiadają poziomom I–V. Każdy poziom ma osobny wygląd wyposażenia
i dziesięć klatek pozowanych na istniejących szkieletach żołnierzy oraz koni.
Załogi korzystają z modeli machin używanych podczas bitwy.

## Format

Dane znajdują się w `public/maps2d/companies/index.json`. Każda kompania
wskazuje atlas dla dostępnego kierunku. Wspólny format opisuje rozmiar klatki,
punkt osadzenia stóp, kolejność i czas odtwarzania póz. Pole `worldUnitsPerFrame`
podaje skalę, także dla kompanii z długą lancą lub dużą machiną. Klatki spoczynku i chodu
się zapętlają. Akcja jest jednorazowa i zależy od roli kompanii, na przykład
atak, strzał, zaklęcie, leczenie lub obsługa machiny. Animacja przełącza między
klatkami bez interpolacji.

## Dodatkowe kierunki

Eksporter potrafi wypalić te same pozy z czterech lub ośmiu stron. Kamera
pozostaje nad postacią pod tym samym kątem. Obrót przestrzennego modelu pozwala
pokazać rzeczywiste plecy i boki ze zgodnym wyposażeniem. Wszystkie kierunki
mają ten sam punkt osadzenia, rozmiar klatki i kolejność animacji.

Odtwarzacz może przeliczyć kierunek ruchu na najbliższy kąt z listy
`directions` w manifeście.
Przy ośmiu ujęciach podstawowy próg między kierunkami wynosi 22,5°. Strefa
tolerancji 3–5° pozwala utrzymać bieżące ujęcie przy małych wahaniach kąta.
Przełączenie zmienia atlas, zachowując pozycję i bieżącą klatkę animacji.

## Odtworzenie eksportu

Uruchom `npm run dev` i otwórz `/tools/maps2d/company-sprites.html` w Chromium
lub Chrome. Wybierz liczbę kierunków, a potem folder docelowy. Eksporter
odczytuje aktualny katalog jednostek i zapisuje manifest oraz przejrzyste
atlasy WebP w folderach kierunków. Git zawiera pełny zestaw z widokiem na
południe. Spakowane zasoby służą do późniejszego podłączenia w rendererze mapy.
