# Handel i rynek

Dane: `public/data/content/market.json` (typy: `src/core/data/market.ts`). Logika: `src/core/sim/trade.ts` (`Engine.trade`). Panel: `src/game/ui/TradePanel.tsx` (zakładka „Handel”, także przycisk „Handluj” w Dyplomacji). Testy: `tests/trade.test.ts`. Komenda: `{ type: "trade", faction, act }`.

## Rynek

Każdy może kupować i sprzedawać w kantorze, także bez kontaktu z innymi.

- **Jeden kurs dla świata.** Cena = zwykła cena × e^indeks. Sprzedaż `q` sztuk obniża indeks o `q / depth`, kupno go podnosi. Granice: 20–500% zwykłej ceny.
- Kwota to całka po zmieniającym się kursie, więc dzielenie zlecenia na małe nic nie daje.
- **Powrót:** co miesiąc indeks zbliża się do zera o 6% (połowa drogi w około 11 miesięcy).
- **Prowizja** 25% przy kupnie i sprzedaży. Obniżają ją place targowe (2 p.p. każdy, do 6), porty (2 p.p. za wielkość, do 6), umowy handlowe (2 p.p. każda, do 6) cecha Kupcy (5 p.p.) i goszczenie Steamwheedle Cartel ([ENCLAVES.md](ENCLAVES.md), 5 p.p.). Minimum 10%.
- **Zlecenia stałe** kupują albo sprzedają co miesiąc, opcjonalnie tylko do podanego kursu.
- Nie handluje się Wpływami, Jednością, rezerwami wojskowymi ani badaniami. Surowiec bez wpisu w `goods` dostaje cenę `defaultGood`.

**Towary zbędne jednej rasie:** `usedBy` wymienia rasy, które mają z towaru pożytek (`FactionDef.race`, brak = `human`). Reszta traktuje go tylko jako towar na sprzedaż. Same złoża i ich zastosowanie definiuje zawartość ras.

**Frakcje bez gracza** (`ai`): co miesiąc sprzedają część nadwyżek i zbędne towary, a kupują to, czego im brakuje. To porządki w magazynie, nie decyzje strategiczne; te przyjdą z całym systemem AI. Frakcje z `ai: "none"` nie handlują same, wyjątkiem są koczownicy.

## Wymiana z frakcjami

Z każdą znaną frakcją, także wrogą. Blokują ją tylko: brak kontaktu, embargo i Plaga.

Na stole może leżeć po obu stronach: towar lub złoto od ręki (`resource`), dostawa co miesiąc przez 12, 24 albo 60 mies. (`monthly`), miasto (`city`), wolny ekwipunek zwiadowców (`gear`), relikt ze skarbca (`relic`) i wejścia do lochu (`dungeon`). Nowy rodzaj `TradeItem` trzeba obsłużyć w `checkItems`, `itemValue`, `itemName` i `hand`.

Druga strona liczy w złocie: wartość tego, co dostaje, minus wartość tego, co oddaje, minus **zysk**, którego żąda. Wynik ≥ 0 oznacza zgodę.

- Towar jest wart tyle, ile na rynku, razy potrzeba: pusty magazyn do 125%, pełny od 75%. Chwilowe wahania kursu ponad około 35% w górę i 26% w dół nie wpływają na wycenę.
- Dostawy na przyszłość są dla biorącego warte mniej, zwłaszcza od kogoś, komu nie ufa.
- **Zysk** (0–200%): 10% podstawy; zła opinia +0,2 p.p. za punkt; wojna +60; bandy bez opłaconego haraczu +25; przeciwne bloki +20; nasza reputacja poniżej 50. Obniżają go dobra opinia, zaufanie, umowa handlowa, cecha Kupcy i więzi handlowe.
- **Odmowa mimo ceny:** opinia ≤ −200 (nie dotyczy Kupców i koczowników), sprzedaż uzbrojenia wrogowi w czasie wojny, sprzedaż własnego miasta przy opinii poniżej −50.

Oferta dla gracza czeka w Dyplomacji → Propozycje.

## Sprzedaż miast

Można sprzedać każde miasto oprócz stolicy i ostatniego. Nie sprzedaje się miast w czasie wojny ze stroną umowy, miast, o które toczy się wojna, ani koczownikom. Podległe państwo sprzedaje tylko seniorowi.

Wartość: koszt założenia, rozbudowy i budynków, ludność, 24 miesiące wydobycia ze złóż, 250 złota za wielkość portu. Sprzedający liczy 160% tej kwoty, kupujący 70%, a bez drogi do swoich ziem 40%. Sprzedaż idzie przez `diplomacy.transferCity` i nie zostawia urazy ani roszczenia.

## Wejścia do lochów i ekwipunek

Ekwipunek, prawo wejścia i blokadę właściciela prowadzi system wypraw do lochów (`Engine.delves`, interfejs `DelvesForTrade`). Handel ustala tylko umowę i cenę. Dopóki tego systemu nie ma w grze, żadnej z tych rzeczy nie da się dodać do oferty.

- Jedna umowa to 1–5 wejść. Sprzedający nie wchodzi do lochu, dopóki kupujący ich nie wykorzysta albo nie minie termin.
- Nie sprzedaje się wejść koczownikom ani w czasie wojny. Miasta z lochem, do którego wejścia są sprzedane, nie można sprzedać.
- Kupujący liczy 80% wartości, sprzedający 110%.

## Relikty

Relikty z wypraw morskich i po bossach (`FactionState.items`, `items.json`) przechodzą razem ze swoim miesięcznym dochodem. Wartość to pole `value`, a bez niego 36 miesięcy dochodu. Kupujący liczy 80%, sprzedający 110%. Trofea i artefakty z rajdów nie są na sprzedaż.

## Więzi handlowe

Każda para frakcji ma więzi 0–100: +1 za około 15 złota wartości wymiany (najwyżej 20 za jedną umowę), też za każdą dostawę kontraktu. Słabną o 1 co miesiąc. Dają do +30 opinii i do −15 p.p. zysku. Jeśli ktoś jest w wojnie z naszym partnerem, ma do nas żal „Handlują z naszym wrogiem”.

## Kontrakty

Dostawa odbywa się na początku miesiąca, jeśli obie strony mają towar w magazynie, i jest widoczna w bilansie. Trzy opuszczone z rzędu zrywają kontrakt z winy tego, komu zabrakło. Zerwanie: −20 opinii i połowa więzi. Wojna i embargo kończą kontrakty.

## Styki z innymi systemami

- Porty: `content.naval.harbors[miasto].size`. Bez tego pola porty nic nie zmieniają.
- Zapis: `GameState.trade` jest opcjonalne, więc starsze zapisy się wczytują.
