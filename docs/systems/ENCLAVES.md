# Neutralne enklawy

Zasady: `src/core/sim/enclaves.ts` (`engine.enclaves`). Dane: `public/data/content/enclaves.json`. Frakcja jest enklawą, gdy ma w scenariuszu `enclave: { city }`.

Enklawa mieszka w jednym mieście, ale go nie posiada. Kto zdobędzie, zajmie albo kupi miasto, przejmuje samo miasto. Enklawa zostaje i nadal jest neutralna. Pierwszą jest Steamwheedle Cartel w Booty Bay.

## Neutralność

- Nikt nie wypowie jej wojny, nie zgłosi roszczeń, nie zażąda hołdu ani nie wyśle szpiegów. Enklawa nie wchodzi do sojuszy, federacji i Rady Azeroth.
- Dozwolone układy i działania są w `treaties` i `actions` (ambasada, umowa handlowa, dar, przeprosiny, obraza, embargo).
- Zna ją każdy, kto widział jej miasto albo ma port morski.
- Handluje z każdym, także z wrogami siebie nawzajem ([TRADE.md](TRADE.md)). Jej magazyny co miesiąc wracają do poziomu `stock`.

## Usługi dla gospodarza miasta

Działają, dopóki gospodarz ma miasto, opinia enklawy o nim nie spadnie poniżej `minOpinion` i nie ma embarga.

- Statki transportowe wszystkich typów (rola `transport`), we wszystkich jego portach: 40% taniej i o 25% krótsza budowa. Okręty wojenne kosztują tyle co zwykle.
- Prowizja na rynku mniejsza o 5 punktów procentowych (nadal obowiązuje dolna granica `feeMin`).
- Kompanie najemne.

## Najemnicy

| Kompania | Skład | Zaciąg | Żołd / mies. | Opinia |
| --- | --- | --- | --- | --- |
| Tidecoin Company | 2 × Tidecoin Blades, Harbor Arbalests (poz. 2) | 90 złota | 8 | −50 |
| Powderkeg Guild | Powderkeg Crew, Tidecoin Blades, Harbor Arbalests (poz. 2) | 150 złota | 12 | 20 |
| Gilded Anchor Veterans | 2 × Blades, 2 × Arbalests (poz. 4), Powderkeg Crew (poz. 3) | 320 złota | 22 | 60 |

- Armia staje w mieście enklawy od razu, bez koszar i rezerw. Nie liczy się do limitu wojskowego, a zamiast utrzymania bierze żołd.
- Każda kompania istnieje raz na świecie. Służy 24 miesiące. W ostatnim roku można przedłużyć kontrakt za połowę ceny zaciągu.
- Nie da się jej dzielić, łączyć, szkolić ani przezbrajać. Może dostać generała.
- Odchodzi po końcu kontraktu albo gdy skarbiec pracodawcy jest na minusie. W marszu i na morzu czeka do końca drogi. Potem przez 6 miesięcy zbiera ludzi.
- Po utracie miasta służy do końca kontraktu, ale nie można go przedłużyć.

## Nowa enklawa

1. Dopisz frakcję do scenariusza: `regions: []`, `ai: "none"`, `enclave: { "city": "..." }` i `profile`.
2. Pod tym samym profilem dodaj wpis w `enclaves.json`. Każde pole usług można pominąć albo zostawić puste.

Zapisy sprzed enklaw wczytują się: enklawa dołącza ze stanem początkowym.
