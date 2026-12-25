# Sojusze i ich senaty

Odpowiednik federacji i Galactic Community ze Stellaris, połączony w jedno: każdy sojusz ma **typ**, **poziom** i **własny senat**. Zastępuje dawną Radę Azeroth (jedną dla świata) i rozwija federacje z [DIPLOMACY.md](DIPLOMACY.md).

Kod: `src/core/sim/federations.ts` (członkowie, typy, poziomy, przywództwo), `src/core/sim/senate.ts` (uchwały), `src/core/data/alliances.ts` (typy danych i sprawdzanie). Dane: `public/data/content/alliances.json`. Okno: `src/game/ui/alliance/`.

## Typy

| Typ | Senat | Co wyróżnia |
|---|---|---|
| Sojusz koron (tylko Przymierze) | Wysoka Rada Przymierza | prawie równe głosy, liczy się reputacja; wotum zaufania |
| Przysięga krwi (tylko Horda) | Krąg Wodzów | głos według siły i czynów; weto, rozkaz i mak'gora |
| Liga handlowa | Giełda Lig | handel i skarb |
| Pakt wojenny | Rada Wojenna | wojsko; weto |
| Święte przymierze | Synod | wiara, walka z Plagą |
| Konklawe uczonych | Konklawe | badania |
| Hegemonia | Sala Tronowa | przywódca co najmniej 1,5 raza silniejszy od reszty; weto i rozkaz |
| Krąg natury | Wielki Krąg | ziemia i lasy |

Typ ma warunek założenia, wagi głosów, próg, sposób odebrania władzy i pięć poziomów darów. Poziom rośnie z doświadczenia, a to przybywa, gdy spójność przekracza 40. Na wyższych poziomach przywódca dostaje dodatek. Typ można zmienić głosowaniem (strata poziomu i 15 spójności).

Przymierze i Horda stoją od pierwszego dnia na poziomie 2. Przywódca Przymierza ma na start mandat na 120 miesięcy; potem miejsce przejmuje członek silniejszy o ponad 25%. Wcześniej może je odebrać tylko wyzwanie.

## Uchwały

51 uchwał, każda daje coś kosztem czegoś (walidator pilnuje obu stron). Większość tworzy drabiny I–III; obowiązuje najwyższy przyjęty stopień. Są drabiny wspólne, tylko Przymierza (uchodźcy, Najwyższy Król, Liga Odkrywców), tylko Hordy (honor, nowa ojczyzna, aptekarze), po jednej własnej dla pozostałych typów oraz uchwały wymierzone w kogoś (sankcje, uznanie, rozmowy z wrogiem, nagana, wezwanie pod broń, pomoc).

1. Członek składa wniosek (30 wpływów). W kolejce mieści się 5; na salę idzie ten z największym poparciem.
2. Obrady trwają 4 miesiące. Każdy głos i jego powody widać linia po linii. Z każdym senatorem można raz porozmawiać (20 wpływów albo przysługa).
3. Przyjęta uchwała czeka miesiąc. Tam, gdzie izba na to pozwala, przywódca może ją zawetować albo narzucić własną bez głosowania, kosztem spójności.
4. Odrzucony wniosek wraca najwcześniej po 36 miesiącach. Cofnięcie zdejmuje jeden stopień.

Nic nie jest żelazne: uchwałę można jawnie **złamać** (znika jej działanie, spada spójność i opinia, głos liczy się za pół), wrócić do niej, wyjść z sojuszu albo odebrać przywódcy władzę.

**Delegaci**: zaprzyjaźnione państwo spoza sojuszu może zasiąść w senacie. Głosuje i wiążą je uchwały, ale nie idzie na cudze wojny i nie składa wniosków. Koczownicy i neutralne enklawy nie zasiadają, a na enklawy nie można wymierzyć uchwały.

Premie uchwał i poziomów idą przez `Engine.bonus` (`senate.bonus`), jak technologie, rasy i rajdy.

## Prawa sojuszu

Jak prawa federacji w Stellaris: stałe zasady, które członkowie zmieniają głosowaniem (karta „Sojusz”). Starsze trzy to centralizacja, sukcesja i sposób ogłaszania wojen zaczepnych. Sześć kolejnych leży w `alliances.json` (`laws`), pierwsza opcja obowiązuje na start:

| Prawo | Opcje |
|---|---|
| Przyjmowanie nowych | większość, sam przywódca, jednomyślność |
| Siła głosu w senacie | zwyczaj izby, jeden członek jeden głos, według siły |
| Składka | zwykła, lekka, ciężka |
| Osadnictwo | każdy u siebie, wolne (przyrost za jedność) |
| Cła | myta, wspólny rynek (złoto za dobra) |
| Wojska | własne chorągwie, wspólny pobór (limit za utrzymanie) |

Wniosek kosztuje 40 wpływów, zmienione prawo odpoczywa 24 miesiące. Państwa komputera głosują nad prawami według ideologii, cech i tego, czy stracą na sile głosu, ale same ich nie zgłaszają.

## Państwa komputera

To prosta reguła, nie strategia: co miesiąc jeden członek po kolei wnosi to, co najbliższe jego ideologii i cechom, bez kosztu (wpływy zostają mu na ziemie). Głosuje według ideologii, cech, opinii, wojny i braków w spichlerzu oraz skarbcu. Państwa komputera nie zabiegają o głosy, nie wydają rozkazów i nie rzucają wyzwań. To zostaje dla wspólnego systemu AI. Nie ma też jeszcze wspólnej armii sojuszu.
