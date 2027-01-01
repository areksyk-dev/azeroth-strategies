# Trolle i gnomy

## Trolle z Sen'jin

Grywalne państwo `f_senjin` (blok Hordy). Start: Sen'jin Village (średni) albo Revantusk Village (trudny, port).
Treść rasy: `scripts/races/troll.ts` → `npx tsx scripts/races/build.ts` → `public/data/content/races/troll.json` (JSON-a nie edytować ręcznie).

- **Loa** (`src/core/sim/loa.ts`, panel Polityka): łaska 0–100 opada o 2 na miesiąc. Jeden patron naraz (Pantera, Żółw, Pajęczyca, Raptor), jego dar rośnie z łaską. Ofiara: żywność i mojo. Voodoo: za 35 łaski klątwa zabiera 18% żołnierzy armii wroga, z którym toczymy wojnę.
- **Mocne strony:** regeneracja, szybki marsz, doświadczenie, mana, szybka jazda na raptorach. **Słabe:** lekki pancerz, mało wpływów, mniejsze domy, słabe kopalnie i inżynieria.
- Surowce: korzeń mojo, kość duchów.
- Okręty: pożyczone od orków (własnych jeszcze nie ma).
- Brakuje własnych obrazków i ekwipunku; do czasu dostarczenia stoją rysowane zamienniki.

## Gnomy (wygnańcy Gnomeregan)

Grywalne państwo `f_gnomeregan` (blok Przymierza). Start: Gnomeregan Reclamation Camp (obóz, w którym wyjątkowo można mieć osadę).
Treść rasy: `scripts/races/gnome.ts`.

- **Warsztat** (`src/core/sim/workshop.ts`, panel Polityka): 6 wynalazków, jeden naraz, mogą wybuchnąć; każda porażka daje +15% szansy. Działające dają stałą premię.
- **Powrót do Gnomeregan:** potwory w ruinach pokonane, w mieście armia o mocy 1500, 500 złota, 300 kamienia, 20 części. Miasto zostaje stolicą.
- **Mocne strony:** badania, dobra, budowa, strzelcy, moździerze, czołgi parowe. **Słabe:** walka wręcz, mały limit wojska, wolny marsz, słaby przyrost i rolnictwo.
- Surowce: części zębate, kryształ iskrowy.
- Brakuje własnych obrazków, ekwipunku i okrętów; stoją rysowane zamienniki.
