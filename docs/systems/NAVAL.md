# Morze: stocznie, statki, przeprawy i wyprawy

Zasady: `src/core/sim/naval.ts` (`engine.naval`). Dane: `public/data/content/naval.json`, `sea-stories.json`, `items.json`. Porty i ich dochód opisuje [CONTINENTS.md](CONTINENTS.md).

## Porty i stocznie

- Stocznia stoi tylko w porcie morskim. To nie jest budynek osady: nie zajmuje miejsca w dzielnicach i przechodzi razem z miastem.
- Trzy poziomy (`naval.yards`) dają 1, 2 i 3 pochylnie oraz szybszą budowę.
- Większe statki wymagają wyższej stoczni (`yard`). Każdy statek kosztuje co miesiąc złoto.
- Kto ma port, może założyć posterunek w dowolnym wolnym porcie, także na drugim kontynencie.

## Typy statków

Każda z czterech ras ma osobną flotę (`style`). Cena, czas, ładownia i opis są w `naval.json` (`ships`), a cechy bojowe i rozmiar pod tym samym id w `src/core/battle/shipClasses.ts`.

| Rola | Ludzie | Krasnoludy | Orkowie | Taureni |
|---|---|---|---|---|
| transportowe | statek transportowy, karawela (szybka, mała), galeon kupiecki (wielka ładownia, działa) | barka kuźniana, parowiec klanowy (szybki, mały), żelazna arka (największa ładownia) | łajba klanowa, wilcza łódź (szybka, mała), pływający obóz (siedem kompanii) | podniebna barka, mały balon (najszybszy), latająca wioska |
| wojenne | kuter bojowy (szybki, tani), okręt wojenny, okręt ogniowy (miota ogień), okręt liniowy (najwięcej dział) | taran parowy (uderza dziobem), pancernik, okręt moździerzowy (bije daleko), runowa twierdza (runiczne działo) | szkuner łupieżców (haki), okręt kolczasty, pływająca katapulta (bije daleko), Czerwony Postrach (haki, 118 ludzi) | jastrzębi sterowiec (szybki, tani), rogaty sterowiec (zrzuca głazy), sterowiec totemowy (piorun), Latająca Skała (najtwardsza, głazy) |

- Krasnoludzkie statki mają pancerz, trudniej je podpalić i nie zależą od żagli, za to mają mniej dział i są zwykle wolniejsze. Utrata komina szkodzi im mniej niż ludziom utrata masztu.
- Okręty orków są tanie i szybko budowane, ale słabsze od ludzkich: cieńsze kadłuby, mniej dział i łatwiej płoną. Przegrywają pojedynek na kule i muszą dojść do abordażu; haki (`hooks`) pozwalają wejść na pokład z prawie dwa razy większej odległości.
- Taureni nie mają okrętów, tylko sterowce (niżej). Totem burzy (`storm`) razi piorunem, który przeskakuje na sąsiedni statek, podpala i na chwilę zatrzymuje.
- Flotę krasnoludzką budują frakcje z `naval.styles.dwarf.factions` oraz każda z `race: "dwarf"`. Pozostałe budują ludzką. Nowa rasa potrzebuje wpisu w `styles`, statków w `ships`, klas w `shipClasses.ts` i rysunku w `seaArt.ts` (`RIGS`, `hullPicture`; orkowie i taureni w `hordeShips.ts`).
- Flota płynie tak szybko jak jej najwolniejszy statek (`speed`), a wojsko mieści się według `troops`.
- Wydarzenia i wymagania wypraw liczą tylko role: ile statków transportowych i ile okrętów wojennych.

## Porty startowe

Frakcja w scenariuszu może mieć `harbor`: miasto, poziom stoczni i statki na start. Stormwind ma Stormwind Harbor, Ironforge ma Menethil Harbor, Orgrimmar ma wielki port Dranosh'ar Yards ze stocznią drugiego poziomu, a Thunder Bluff maszt w stolicy.

## Sterowce

Styl floty z `flies: true` to statki powietrzne (taureni).

- Przystań stoi w stolicy, choć ta leży w głębi lądu, albo w każdym własnym porcie. Maszt w głębi lądu nie daje dochodu portowego.
- Przeprawa zaczyna się w dowolnym mieście i kończy w dowolnym mieście, lotem po prostej nad lądem i morzem, bez dróg. Obowiązują te same zasady granic co na morzu. Na liście celów w oknie oddziału są porty i własne miasta, pozostałe cele wybiera się prawym przyciskiem na mapie.
- Wyprawy, spotkania i bitwy są takie same jak dla statków.
- W bitwie (`flies` w `shipClasses.ts`) sterowiec przelatuje nad skałami i kadłubami. Z pokładu trudniej w niego trafić, a moździerze, ogień miotany i głazy go nie sięgają. Abordaż między sterowcem a statkiem na wodzie jest możliwy tylko hakami. Kadłub ma kruchy, łatwo płonie i zabiera mało wojska.

## Przeprawy

Oddział w porcie płynie do innego portu (`sail`). Potrzebne statki użycza najbliższy własny port: statek transportowy bierze trzy kompanie, mniejsze jedną, a największe sześć. Po wyładunku wracają same. Granice działają jak na lądzie: armia może wysiąść w każdym porcie, ale lądowanie bez zgody psuje relacje, a zamknięta granica zatrzymuje wszystkich poza wojskiem. Pobita po wylądowaniu wraca morzem.

Drogi morskie liczy `src/core/geo/seaGrid.ts`: siatka wody co 40 jednostek, bez przechodzenia przez ląd.

## Wyprawy

1. Porty co kilka miesięcy dostają propozycję (`naval.expeditions`). Część rodzajów jest tylko w wybranych portach, a najdalszy tylko w wielkich. Propozycja wygasa.
2. Gracz wybiera liczbę statków i płaci za wyposażenie. Cel to losowy punkt na morzu, a czas zależy od drogi.
3. Statki czekają na miejscu. Potem może się coś wydarzyć (`luck`), a po każdym wydarzeniu maleje szansa na następne (`MORE`, najwyżej `MAX_STORIES` = 5).
4. Każde wydarzenie ma 2 albo 3 wybory i zawsze możliwość powrotu. Wybór może prowadzić do dalszego ciągu (`next`) albo zostawić znacznik (`mark`), który otwiera inne wydarzenia w późniejszych wyprawach.
5. Łup liczy się dopiero w porcie i mieści się w nim tyle, ile uniosą statki. W drodze powrotnej mogą czekać piraci.

Państwa komputera też budują statki i wysyłają wyprawy. Dwie wyprawy w pobliżu mogą się spotkać: wrogie walczą, inne mogą trafić na wydarzenie ze znacznikiem `rival`.

## Wydarzenia

Źródłem są arkusze `scripts/naval/stories/*.txt`. Po zmianie uruchom:

```
python3 scripts/naval/stories.py
```

Skrypt zapisuje `public/data/content/sea-stories.json`. `validateNaval` sprawdza relikty, surowce, przeciwników, łańcuchy i znaczniki. Silnik wydarzeń (`src/core/sim/stories.ts`) i okno `StoryWindow` są wspólne z wyprawami do lochów.

## Bitwy morskie

`src/core/battle/seaSim.ts` rozgrywa bitwę do końca w jednej chwili. Zapis bitwy to ziarno i skład flot, więc podgląd (`SeaBattleView`) odtwarza dokładnie to samo. Mapa ze skałami jest jedna dla wszystkich bitew. Zapis gry trzyma osiem ostatnich.

- Trafienie może wzniecić pożar albo zwalić maszt czy komin. Ogień rośnie i się rozprzestrzenia, a załoga go gasi. Przy abordażu gasić nie ma kto, a ogień przeskakuje na sąsiada.
- Statek tonie powoli, łamie się na pół albo wybucha, gdy ogień dojdzie do prochu. Wybuch rani statki obok.
- Po rozstrzygnięciu wraki toną dalej, ale wynik już się nie zmienia.

Rysunek i animacje (`seaStage.ts`, `seaArt.ts`) tylko patrzą na symulację i niczego nie zmieniają w wyniku: pojedynczy marynarze, odrzut dział, haki i kładki, wiadra z wodą, rozbitkowie i szalupy. Kamera wybiera najgorętsze miejsce bitwy, dopóki gracz sam nie przesunie obrazu. Przy ustawieniu systemu „ogranicz ruch” ekran nie drży i nie błyska.

## Zapis gry

Cały stan leży w `GameState.naval` i w `leg.sea` oddziału. Oba pola są opcjonalne, więc starsze zapisy się wczytują.
