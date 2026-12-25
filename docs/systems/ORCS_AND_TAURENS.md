# Orkowie i taureni

Gracz może poprowadzić Orgrimmar (orkowie) albo Thunder Bluff (taureni). Każda rasa ma własne budynki, kompanie, bohaterów, badania, wyposażenie, flotę i złoża oraz własny system królestwa i osady. Ogólne zasady ras opisuje [DWARVES.md](DWARVES.md).

| Obszar | Orkowie | Taureni |
|---|---|---|
| Styl | wojna napędza państwo | cierpliwość i harmonia z ziemią |
| System królestwa | Wojenna Ścieżka: żar krwi, chwała, okrzyki | Harmonia, sposób życia, koło roku |
| System osady | słupy trofeów | totemy żywiołów |
| Teren | pustynie, sawanny, czerwona ziemia, wzgórza, wulkany +10%; śniegi, mokradła, pola, zaraza −10% | równiny, sawanny, lasy, wzgórza, góry +10%; wulkany, zaraza, pustynie −12% |
| Armia | liczna, szybko szkolona, mocna w zwarciu, limit +4 | mało żołnierzy, każdy za dwóch; szkolenie −10% |
| Zawartość | 44 budynki i dwa zakłady, 16 kompanii, 19 bohaterów, 251 kart, 21 sztuk wyposażenia, 7 okrętów | 43 budynki i dwa zakłady, 16 kompanii, 19 bohaterów, 251 kart, 21 sztuk wyposażenia, 7 okrętów |

## Orkowie: Wojenna Ścieżka

- **Żar krwi (0–100)** ma cztery progi: Zimna krew, Równe bicie serca, Zew bębnów i Szał. Każdy daje inne premie. Zimna krew osłabia wojsko, Szał wzmacnia je kosztem złota, żywności i budowy. W pokoju żar wraca co miesiąc w stronę 20, wojna i areny go podnoszą.
- **Obyczaj** (Rada przy ogniu, Zwykły rytm, Igrzyska co miesiąc) pozwala sterować żarem za jedność albo żywność.
- **Chwałę** dają czyny: bitwy na lądzie i morzu, zdobyte osady, bestie, bossowie, dungeony i rajdy. Porażka i utrata osady ją odbierają. Niewydana maleje o 2% miesięcznie.
- **Okrzyki wojenne** (7) kosztują chwałę i ochrę, działają od 6 do 12 miesięcy i zwykle podnoszą żar. Naraz brzmi jeden, z badaniami więcej.
- **Trofea** (7 rodzajów) spadają za czyny do składu i wiszą na słupach w osadach (od 1 do 4 zależnie od poziomu, z badaniami więcej). Każde daje surowce co miesiąc, a trzy różne w jednej osadzie dodatkową premię. Zbędne można oddać przodkom za 5 chwały. Kto odbierze osadę, niszczy jej trofea.
- 16 wydarzeń klanów, część tylko przy niskim albo wysokim żarze.

## Taureni: więź z ziemią

- **Harmonia (0–100)** dąży do poziomu, na który pozwalają budynki (gaje i ołtarze plus, kopalnie i piece minus), sposób życia, liczba różnych totemów i wojna. Próg harmonii decyduje o sile rytuałów (od 50% do 150%) i totemów (od 60% do 130%).
- **Sposób życia** (Wędrówka, Równowaga, Osiadłość) można zmieniać raz na jakiś czas.
- **Koło roku:** w każdej porze roku można odprawić jeden z dwóch rytuałów. Działa 12 miesięcy z siłą z dnia rytuału, więc naraz mogą działać cztery. Rytuały z zeszłego roku mogą powtarzać się same.
- **Totemy żywiołów:** osada ma miejsce na jeden (ziemia, ogień, woda, wiatr). Sąsiednie osady czują go z połową siły. Komplet czterech daje krąg: 10% więcej wszystkiego.
- 16 wydarzeń starszyzny, część tylko przy niskiej albo wysokiej harmonii.

## Mocne i słabe strony ras

| Dziedzina | Ludzie | Krasnoludy | Orkowie | Taureni |
|---|---|---|---|---|
| Miasta | szybki przyrost, tanie osady / ciasnota | szybka budowa, miejsce w skale / mało dzieci, drogie osady | szybka budowa, szybkie zajmowanie / ciasne obozy | tanie osady / wolna budowa, potrzebują miejsca |
| Gospodarka | żywność / ruda i kamień | ruda, kamień, stopy / żywność | ruda i stopy / żywność i złoto | żywność / ruda |
| Wojsko | szybki marsz / drogi żołd, ciasne kwatery | duży limit / wolny marsz i pobór | szybki pobór, duży limit / drogi żołd | leczenie, doświadczenie / mały limit, wolny pobór |
| Flota | dużo dział / łatwo płonie | pancerz / wolna i droga | tania, dużo załogi / słabe kadłuby i działa | lata poza drogami / kruche, mało wojska |
| Nauka i kultura | społeczeństwo, magia, wpływy / inżynieria | inżynieria, jedność / magia | inżynieria, jedność / społeczeństwo, wpływy | magia, wpływy, jedność / inżynieria |

## Złoża

| Złoże | Używają | Do czego |
|---|---|---|
| Krwawa ruda | orkowie | najlepsze kompanie, budynki i wyposażenie |
| Bojowa ochra | orkowie | okrzyki wojenne, bębny, farby |
| Kamień wiatru | taureni | totemy, elita, amunicja |
| Ziele przodków | taureni | rytuały, uzdrowiciele, druidzi |
| Jasne srebro | ludzie | Brightsilver Templars, Srebrnia, Relikwiarz, posrebrzane wyposażenie |

Część złóż leży na cudzych ziemiach. Wydobywać może każdy, a kto surowca nie używa, może nim handlować.

## Relacje

`start` w `diplomacy.json` ustala relacje pierwszego dnia: Orgrimmar i Thunder Bluff są rywalami Stormwind i Ironforge (nie w stanie wojny), a między sobą mają pełny sojusz. Te królestwa znają się od początku. Zasada działa w każdej kampanii, w której oba królestwa istnieją.

## Dane i kod

- Źródłem treści są arkusze w `scripts/races/` (`orc.ts`, `tauren.ts`, `silver.ts`, `ground.ts`). `npx tsx scripts/races/build.ts` buduje z nich `public/data/content/races/*.json`, `check.ts` wypisuje błędy, a `art.ts <folder>` listy grafik z promptami. Plików JSON nie poprawia się ręcznie.
- `joinRaces` w `src/core/data/races.ts` łączy je z `races.json`.
- `src/core/sim/warpath.ts` (`engine.races.warpath`) i `src/core/sim/earth.ts` (`engine.races.earth`).
- `WarpathPanel.tsx`, `EarthPanel.tsx`, `hordeArt.tsx` (rysowane zastępniki), `src/game/battle/hordeShips.ts` (okręty).
- `?realm=f_orgrimmar` albo `?realm=f_thunder_bluff` w adresie pomija wybór rasy.
