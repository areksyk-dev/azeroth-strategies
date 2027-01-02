# Dyplomacja

Dane: `public/data/content/diplomacy.json` (typy: `src/core/data/diplomacy.ts`). Logika: `src/core/sim/diplomacy.ts` (`Engine.diplomacy`). Panel: `src/game/ui/DiplomacyPanel.tsx` (zakładka „Dyplomacja”). Testy: `tests/diplomacy.test.ts`.

Cel: dyplomacja szersza niż w Stellaris, osadzona w lore czasów Wrath of the Lich King. Zasady:

1. **Wszystko ma powód.** Każdy miernik i każda decyzja drugiej strony rozkłada się na linie z wagami (jak „Will they accept?” w Stellaris, ale wszędzie: opinia, strach, wywiad, zgoda na układ, na pokój, na wezwanie do wojny, na żądanie).
2. **Nic nie jest żelazne.** Każdy układ można zakończyć: z wypowiedzeniem (honorowo) albo natychmiast (zdrada, z ceną). Sojusznik może odmówić wezwania, uczestnik wojny może się wycofać, rozejm można złamać.
3. **Lore w danych.** Bloki, cechy, ideologie i stare urazy są w JSON, nie w kodzie.
4. **AI później.** Silnik nie podejmuje decyzji za frakcje AI. Udostępnia te same sprawdzenia i oceny, które widzi gracz (`evaluate*`, `can*`, `brief()`, `personality` w profilach). Frakcje AI odpowiadają na propozycje gracza regułą akceptacji (wynik ≥ 0).

## Mierniki

Między każdą parą frakcji (kierunkowo: co A myśli o B):

| Miernik | Zakres | Skąd się bierze |
|---|---|---|
| **Opinia** | −300…300 | lore (stare urazy i przyjaźnie), wspólny blok, zgodność ideologii, cechy, układy, wydarzenia (dary, zniewagi, zdrady, wezwania…), roszczenia i okupacja, granica bez paktu, wspólny wróg, zaufanie, reputacja i postrach drugiej strony |
| **Zaufanie** | 0…100 | rośnie co miesiąc pod układami do **pułapu** (20 + pułapy układów); powyżej pułapu powoli spada; wojna i rywalizacja zbijają pułap do 0; zdrada odejmuje od razu |
| **Strach** | 0…100 | stosunek siły (armie + miasta), wspólna granica, postrach, roszczenia, najazdy band |
| **Wywiad** | 0…100 | podstawa, sąsiedztwo, ambasada, wymiana informacji, sojusz, wojna, sieć informatorów; progi odsłaniają w panelu ich opinię (20), układy (30), gospodarkę (40), armie (55) |
| **Przysługi** | liczba | duży dar (≥100 złota) = 1, przybycie na wezwanie = 2; przywołane przysługi dodają +10 każda do zgody |

Każda frakcja wobec świata:

| Miernik | Zakres | Zasady |
|---|---|---|
| **Reputacja** | 0…100 (start 50) | zdrada odejmuje (×2 dla cechy Honor), przybycie na wezwanie +2, przeprosiny +1; poniżej 50 wraca o 0,25/mies. |
| **Postrach** | 0…100 | wojny (wg powodu), roszczenia, żądania, ultimata, zniewagi; maleje 1/mies. w pokoju, 0,5 w wojnie |
| **Wyczerpanie wojną** | 0…100% na wojnę | +1/mies., +0,5/mies. za każde okupowane własne miasto, +2 za każde 100 poległych |

Postawa (etykieta dla UI i przyszłego AI): Przyjazna, Życzliwa, Obojętna, Nieufna, Wroga, Zastraszona, Wojna, Fanatyczna.

## Kontakt

Dyplomacja z frakcją jest możliwa po kontakcie: jej miasto, obóz lub oddział w zasięgu tego, co widzimy (rozpoznane i własne miasta oraz ich sąsiedzi), albo już łączy nas układ lub wojna.

### Pierwszy kontakt (`scenario.firstContact`, kampania `azeroth`)

Na start znamy tylko śpiące imperium swojego ludu (następcę albo tę samą rasę; `sleeping.kinRaces` dołącza trolle do Orgrimmaru i gnomy do Ironforge). Zobaczenie osady, obozu lub oddziału otwiera pierwszy kontakt. Dyplomata po jednej stronie dodaje `rules.firstContact.perEnvoy` punktów miesięcznie, potrzeba `need`; komputer przydziela go sam, śpiące imperia nie wysyłają nikogo. Gracz wybiera powitanie (przyjazne, ostrożne, wrogie). Po poznaniu (`DiplomacySystem.meet`) działają dawne spory i przyjaźnie z `start`, a członkowie jednego bloku zawiązują Przymierze albo Hordę; gracz dostaje zaproszenie. Wojna, układ lub propozycja też oznaczają, że strony się znają. Zapisy bez `diplomacy.met` działają po staremu: kontakt to zobaczenie.

## Ustrój i nazwy państw (`scenario.realmNames`, `content/governments.json`)

Młode państwa (bez śpiących imperiów, enklaw i koczowników) dostają ustrój i nazwę: polska forma z `forms` lub `raceForms` oraz angielska nazwa z lore z `lands`. Gracz wybiera ustrój i nazwę na ekranie startu, komputer losuje (bez powtórzeń ziem). Premie ustroju wchodzą do `Engine.bonus`. Wybór leży w `state.factions[id].realm`; `nameRealms` przepisuje nazwy na frakcje scenariusza, więc zapis je przywraca. Nowe nazwy i formy dopisuje się w pliku JSON; forma musi dać się połączyć z nieodmienną nazwą.

## Komputer: charaktery, wojny i oferty (`scenario.aiWars`, `core/sim/strategist.ts`)

- Charakter wynika z `profiles.ai` i ustroju: Zdobywcy, Chciwi kupcy, Izolacjoniści, Honorowi strażnicy, Pragmatycy. Panel Dyplomacji pokazuje go przy frakcji.
- Co trzy miesiące w pokoju: rywalizacje i roszczenia wobec sąsiadów w zasięgu (`REACH`), wypowiedzenie wojny słabszemu z powodem, albo jeden list w roku (układ lub żądanie daniny).
- Brak wojen przez pierwsze 3 lata, na gracza przez 10 lat i póki ma mniej niż 4 osady; ostatniej osady gracza komputer nie zajmuje. Po wojnie 5 lat odpoczynku, naraz najwyżej 4 wojny.
- W wojnie armie idą na najbliższe wrogie miasto, które mogą pobić. Przywódca co pół roku proponuje pokój; po 6 latach pokój zawiera się sam.

## Układy

Koszt jednorazowy i miesięczny w **Wpływach**. Każdy ma wymagane zaufanie i opinię (poniżej nich zgoda mocno spada), pułap i przyrost zaufania, premię do opinii, okres wypowiedzenia i cenę zdrady.

| Układ | Działanie | Wymaga |
|---|---|---|
| Ambasada | +wywiad, +pułap zaufania | – |
| Pakt o nieagresji | złamanie = zdrada | – |
| Umowa handlowa | złoto i dobra co miesiąc obu stronom (więcej z większym partnerem, ×1,5 dla Kupców); embargo ją wyklucza | – |
| Wspólne badania | 10% badań partnera | – |
| Dostęp wojskowy | armie mogą przechodzić przez ziemie | – |
| Pakt obronny | obrona przed napaścią, automatycznie | Pakt o nieagresji |
| Sojusz | wspólne wojny; sojusznik może odmówić wezwania | Pakt obronny |
| Gwarancja niepodległości | gwarant broni słabszego (kierunkowy) | – |
| Pakt migracyjny | +1 Jedność/mies. | – |
| Wymiana informacji | partnerzy co miesiąc poznają miejsca rozpoznane przez drugą stronę | – |
| Haracz za spokój | płacący daje złoto co miesiąc, bandy omijają jego miasta (kierunkowy) | partner z cechą Haracz |

Zerwanie układu, od którego zależy inny (np. pakt o nieagresji pod sojuszem), zrywa też tamten.

**Kończenie układu:**
- *Wypowiedzenie*: układ działa jeszcze przez okres wypowiedzenia (0–24 mies.), partner traci 5 zaufania i dostaje „Wypowiedzieli umowę” (−5). Wypowiedzenie można cofnąć.
- *Zerwanie natychmiast*: zdrada. Partner traci zaufanie (10–70), dostaje „Zdradzili nas”, nasza reputacja spada (2–25, ×2 przy Honorze), przy poważnych układach partner dostaje powód do wojny „Kara za zdradę”, a inni znający obie strony „Zdradzili innych” (−15).

## Działania jednostronne

Dar (złoto, duży dar = przysługa), Zniewaga (+10 Jedności u nas, powód do wojny dla nich), Potępienie (słyszą to nasi partnerzy), Rywal (+1 Wpływy/mies. za rywala, zaufanie 0, powód do wojny „Rywalizacja”), Embargo, Przeprosiny (zdejmują najcięższy uraz, +5 zaufania), Roszczenie do miasta (do 2 dróg od naszych ziem; koszt rośnie z poziomem miasta), Żądanie daniny (25% ich złota, min. 30) i Ultimatum (oddanie miasta z roszczeniem). Odmowa żądania daje nam powód do wojny „Odrzucone żądanie”. Działania mają czas odnowienia wobec tej samej frakcji.

**Dyplomaci** (2 + do 2 z badań gałęzi Diplomacy od poziomu 3): każdy pracuje nad jedną frakcją: *Poprawa stosunków* (+3 opinii/mies. do 60, +0,5 zaufania), *Oszczerstwa* (−0,25 reputacji celu/mies.; 1 na 20 mies. wpadka: −30 opinii i powód do wojny dla celu), *Sieć informatorów* (+25 wywiadu).

## Wojna

**Powody do wojny** (`casusBelli`): Roszczenia, Odzyskanie ziem (historyczne roszczenie do miasta utraconego w pokoju, 20 lat), Zemsta za zniewagę, Kara za zdradę, Odrzucone żądanie, Obrona sojusznika, Stara krew (Przymierze ↔ Horda), Rywalizacja, Oczyszczenie z Plagi, Ściganie wyjętych spod prawa oraz zawsze dostępna **Napaść bez powodu** (+30 postrachu, −15 reputacji, „Napaść bez powodu” −40 u wszystkich, którzy nas znają). Każdy powód ma koszt we Wpływach, postrach i dozwolone cele.

**Cele**: Podbój (miasta z roszczeniem), Upokorzenie, Reparacje, Ekspedycja karna, Wojna totalna (bez pokoju).

**Wypowiedzenie**: układy pokojowe z celem są zrywane jako zdrada; złamanie rozejmu to ciężka zdrada. Obrońcy z paktem obronnym, sojuszem, gwarancją wchodzą automatycznie (ich układy z napastnikiem wygasają bez winy). Sojusznicy napastnika są wzywani i mogą odmówić (ocena: obowiązek, opinia, zaufanie, opinia o wrogu, strach przed nim, pakt z wrogiem, honor). Odmowa: −40 opinii, −20 zaufania, −3 reputacji. Gracz dostaje wezwanie jako propozycję.

**W trakcie**: armie walczą tylko z frakcjami, z którymi jest wojna (bandy koczowników z każdym, kto im nie płaci). Armie wchodzą na cudze ziemie bez pytania, ale płacą za to (patrz **Granice**). Miasto można zająć tylko w wojnie; zajęte jest **okupowane** do pokoju. Wynik wojny (−100…100): bitwy (5 + 5 × odsetek strat przegranego), okupowane miasta (8 + 3 × poziom, stolica ×2), cele wojny w rękach napastnika, a po roku upór obrońców (−2/rok, max −20).

**Granice** (`src/core/sim/borders.ts`): armia może wejść na obcą ziemię bez zgody, na przykład w drodze do rajdu. Każdy podregion, w który wejdzie bez dostępu wojskowego albo sojuszu, kosztuje opinię, 8 punktów zaufania i daje właścicielowi powód do wojny „Naruszenie granic”. Rozkaz marszu ostrzega o tym wcześniej. **Zamknięcie granic** (decyzja wobec wybranej frakcji) zatrzymuje wszystko oprócz wojska, a wejście armii kosztuje wtedy 30 opinii i 3 reputacji u wszystkich; traktat o przejściu stoi ponad zakazem. **W wojnie** każdy podregion wroga jest dla armii wrogą ziemią: wejście zabija 3% żołnierzy, a stojące tam armie właściciela wychodzą naprzeciw, jeśli mają siłę.

**Pokój** negocjują przywódcy stron (pozostali mogą się wycofać: biały pokój dla nich, porzucony przywódca to pamięta). Warunki kosztują punkty wyniku: oddanie miasta (12 + wartość/2; 8 przy roszczeniu), reparacje (15), danina 15% złota na 5 lat (20), upokorzenie (15), zrzeczenie się roszczeń (5), zerwanie sojuszy (15), przymusowy dostęp (5); można też ustąpić samemu. Druga strona przyjmuje, gdy wynik wojny − żądania + ustępstwa + ½ ich wyczerpania − ¼ naszego ≥ 0; przy 100% wyczerpania przyjmie rozsądne warunki. Okupowane miasta, których pokój nie oddaje, wracają; utracone dają historyczne roszczenie. Potem **rozejm** 5 lat.

## Lore: bloki, cechy, profile

`profiles` opisują 38 frakcji ery WotLK (Stormwind, Ironforge, Gnomeregan, Darnassus, Exodar, Theramore, Wildhammer, Gilneas, Stromgarde, Durotar, Darkspear, Thunder Bluff, Forsaken, Blood Elves, Taunka, Kirin Tor, Argent Crusade, Ebon Blade, Cenarion Circle, Earthen Ring, Steamwheedle, Kalu'ak, Wyrmrest, Sons of Hodir, Scourge, Cult of the Damned, Scarlet Crusade, Dark Iron, Defias, Blackrock, Bloodsail, Venture Co., Amani, Gurubashi, Drakkari, Vrykul oraz robocze Hill Clan i Coastmen). Frakcja scenariusza wskazuje profil polem `profile`.

Profil: blok (Przymierze, Horda, Neutralni, Plaga, Wrogowie ładu), ideologia na 6 osiach z GDD (militaryzm, tradycja, otwartość, władza, duchowość, natura; −2…2), cechy, przywódca, opis i **osobowość dla przyszłego AI** (agresja, honor, chciwość, ostrożność, lojalność; silnik jej nie czyta).

Cechy (`traits`), m.in.: **Honor** (zaufanie +25% szybciej, zdrada ×2 reputacji), **Kupcy** (handel ×1,5, niechęć do sojuszy), **Plaga** (bez dyplomacji, wojna totalna), **Wyklęci** (Forsaken: niższy pułap zaufania), **Izolacja** (Gilneas, Wyrmrest: niechęć do ambasad i dostępu), **Mediator** (Theramore, Kirin Tor: szybsze zaufanie), **Fanatyzm** (Szkarłatni: wrogość do nieumarłych i wszystkich), **Krucjata** (sympatia do walczących z Plagą), **Haracz** (Defias, Bloodsail: żądają opłat), **Wyjęci spod prawa** (każdy może ich ścigać), Wierni Światłości, Strażnicy natury, Upór, Wynalazcy, Wierność, Duma arkanów.

Kampania zaczyna się z gotowymi relacjami (`start` w `diplomacy.json`): Orgrimmar i Thunder Bluff są rywalami Stormwind i Ironforge, a między sobą mają pełny sojusz.

Stare urazy (`lore`), m.in.: Przymierze ↔ Horda −35, wszyscy ↔ Plaga −150, Stormwind ↔ Forsaken −40 (Brama Gniewu), Stormwind ↔ Defias −80 (Gildia Murarzy), Ironforge ↔ Dark Iron −70, Silvermoon ↔ Amani −90, Theramore ↔ Durotar +30 (Jaina i Thrall), Durotar ↔ Darkspear +40, Thunder Bluff ↔ Taunka +45, Gilneas ↔ wszyscy −20/−30 (Mur Greymane'a).

**Defias i haracz**: co 6 miesięcy obóz z cechą Haracz żąda opłaty od frakcji, która ma najwięcej miast w zasięgu jego napadów. Zgoda: układ „Haracz za spokój” (4 złota + 1 za każde 2 miasta miesięcznie), bandy omijają jej miasta, armie przestają walczyć. Atak na obóz płatnika to zerwanie układu (zdrada). Gracz dostaje żądanie jako propozycję (2 mies. na odpowiedź, milczenie to odmowa).

## Etap 2: podległość, federacje, wywiad, senaty

Kod: `src/core/sim/diplomacy.ts` (podległość, najemnicy, mediacja), `federations.ts`, `espionage.ts`, `senate.ts`. Liczby w `diplomacy.json` (`subjects`, `federationLevels`, `operations`, `rules`), uchwały w `alliances.json`.

**Podległość** (układy `vassal`, `protectorate`, `tributary`, senior pierwszy):
- Wasal: 15% złota dla seniora, idzie na jego wojny, nie zawiera własnych układów. Protektorat: dostaje 20% badań seniora, senior go broni. Trybutariusz: 25% złota, ale własna polityka.
- Słabszy może sam poprosić o opiekę („Poproś o protektorat/gwarancję”), silniejszy może zażądać podległości; ocena patrzy na siłę, strach, zaufanie i dumę (cecha Uparci, Duma tajemna).
- **Lojalność** (miernik z rozbiciem): baza rodzaju układu, opinia o seniorze (podżeganie wrogich szpiegów ją psuje), przewaga siły seniora, ciężar daniny, lata pod opieką, senior przegrywający wojnę.
- Zawsze da się wyjść: senior może poddanego **uwolnić** (wypowiedzenie), poddany może ogłosić **wojnę o niepodległość** (zerwanie natychmiast = powód wojny „Niepodległość”).
- **Integracja**: po 10 latach podległości i przy lojalności ≥ 60 senior może wchłonąć wasala (150 wpływów, 2 lata); miasta przechodzą do niego.
- Wojna: cel „Wasalizacja”, warunek pokoju „Wasalizacja” i „Niepodległość”.

**Federacje** (GDD 18.1): Przymierze (Stormwind, mandat na 10 lat, potem najsilniejszy, wojna większością głosów) i Horda (Orgrimmar stały wódz, wojnę ogłasza wódz) powstają od razu, gdy w grze są co najmniej dwie ich frakcje. Inne federacje zakłada się z sojusznikiem (100 wpływów).
- Pięć poziomów centralizacji: Konfederacja → Liga → Przymierze → Unia → Wspólnota. Każdy poziom daje więcej (prawo przejścia armii, wspólna obrona, budżet 2–10% dochodu członków dla przywódcy) i więcej kosztuje.
- Głosowania (3 mies.): przyjęcie członka, wykluczenie, centralizacja, zmiana praw (sukcesja, głosowanie o wojnie). Głos ważony siłą, członkowie głosują wg opinii o wnioskodawcy, ideologii i osobowości.
- **Spójność** federacji (miernik) zależy od centralizacji, wzajemnej opinii członków i wspólnych wojen; spada, gdy członkowie odchodzą. Wyjście: honorowe (wypowiedzenie) albo natychmiastowe (zdrada).

**Szpiegostwo** (GDD 20): dyplomata z zadaniem „Sieć informatorów” buduje sieć u celu (+3/mies., bez niego −1/mies.). Kontrwywiad celu to straż dworu, jego wolni dyplomaci i cecha Sieć cieni (Stormwind/SI:7, Undercity, Defias, Kult). Operacje: Rozpoznanie (pełny wywiad na rok), Kradzież wiedzy, Sabotaż, Destabilizacja, Podżeganie (wasale celu się burzą), Fałszywe dowody (trzecia strona myśli gorzej o celu). Szansa sukcesu i wykrycia jest pokazana linia po linii; wpadka daje ofierze powód do wojny „Odwet za szpiegów”.

**Senaty sojuszy** (GDD 18.2) zastąpiły jedną Radę Azeroth. Typy, poziomy, uchwały i delegaci: [ALLIANCES.md](ALLIANCES.md).

**Mediacja**: każdy, kto ma ambasady u obu przywódców cudzej wojny, może za 30 wpływów zaproponować biały pokój; strony doliczają słowo mediatora (ich opinia o nim, +15 z cechą Mediator: Kirin Tor, Theramore, Cenarion Circle). Udana mediacja daje reputację i dobrą opinię obu stron.

**Najemnicy**: za 120 złota obóz bandytów (Defias, Bloodsail) w kolejnych napadach wybiera wskazanego rywala. Raz na cztery zlecenia schwytany bandyta wydaje zleceniodawcę: ofiara dostaje urazę i powód do wojny.

Dalej (etap 3): tryb mapy „Dyplomatyczny” (kolor wg postawy, linie układów) i decyzje AI na gotowych hakach.

## Haki dla AI (bez decyzji)

`DiplomacySystem`: `brief(f)` (wszyscy znani z postawą, opinią w obie strony, zaufaniem, strachem, siłą, granicą, układami, wojną, rozejmem, powodami do wojny i osobowością), `evaluateTreaty`, `evaluateCallToArms`, `evaluatePeace`, `evaluateDemand`, `canPropose`, `canAct`, `canDeclareWar`, `canPeace`, `casusBelli`, `peaceOptions`, `betrayalPrice`, `startWar` (wojna bez kosztów dla zdarzeń i testów). Wszystkie działania AI idą tą samą komendą co gracza: `{ type: "diplomacy", faction, act }`.

## Integracja z wojskiem

- `WarSystem.hostile` → `diplomacy.hostile` (wojna lub banda bez haraczu).
- `WarSystem.canOccupy` wymaga wojny; okupacja przerywa się po pokoju.
- `WarSystem.resolve` → `diplomacy.onBattle` (wynik i wyczerpanie); `capture` → `diplomacy.onCapture` (okupacja, wyzwolenie).
- `Engine.canMove`: armia może wejść wszędzie; pozostałe oddziały zatrzymuje zamknięta granica (`engine.borders`).
- `WildsSystem.raidTargets` pomija płacących haracz.
- Dochody i koszty układów są osobnymi liniami w bilansie miesięcznym.
