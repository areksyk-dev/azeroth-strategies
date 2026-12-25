# Azeroth Strategies

Strategia 4X / grand strategy w stylu Stellaris, w świecie fantasy z epoki „Wrath of the Lich King”. Projekt osobisty, niekomercyjny. Silnik jest w całości oparty na danych: mapę, nazwy, frakcje i zasady wczytuje z plików JSON.

- Plan i etapy: [docs/PLAN.md](docs/PLAN.md)
- Pełna wizja gry: [docs/GDD.md](docs/GDD.md), decyzje: [docs/DECISIONS.md](docs/DECISIONS.md)
- Specyfikacje systemów: [docs/systems/](docs/systems/)
- Format obrazka do importu mapy: [docs/MAP_IMAGE_FORMAT.md](docs/MAP_IMAGE_FORMAT.md)

## Uruchomienie

Wymagany Node.js 20 lub nowszy.

```bash
npm install
npm run dev        # gra: http://localhost:5173/   edytor: http://localhost:5173/editor.html
npm test           # testy rdzenia, walidacji, importera i edytora
npm run build      # wersja statyczna w dist/
```

## Sterowanie w grze

| Klawisz | Działanie |
| --- | --- |
| Spacja | pauza / wznów |
| 1–5 | prędkość |
| WASD / strzałki, przeciąganie myszą | przesuwanie mapy |
| kółko myszy | przybliżenie do kursora, wejście do podregionu 3D przy największym zbliżeniu |
| Shift + przeciągnięcie lewym przyciskiem | zaznacz własne oddziały w prostokącie |
| prawy przycisk na celu | otwórz rozkazy dla zaznaczenia |
| Home | wyśrodkuj mapę |
| Esc | powrót z podregionu 3D lub zamknięcie panelu / menu |

Do widoku 3D możesz też wejść przyciskiem po wybraniu podregionu. Wrócisz na mapę świata po oddaleniu kamery, klawiszem Esc lub przyciskiem. Teren podregionu powstaje przy wejściu. Oddziały poruszają się po drogach zgodnie z trasą kampanii.

Zaznaczony oddział z rozkazem marszu pokazuje drogę do celu wraz ze strzałkami. Widok podregionu pokazuje fragment tej samej trasy w swoich granicach.

## Armie

Koszary realizują po jednym zleceniu na miasto. Miasta pracują równolegle. Gotowe kompanie uzupełniają armie stacjonujące w mieście, według dostępnych miejsc. W razie braku miejsca powstaje nowa armia. Bazowy limit dowodzenia to 6 punktów, a limit wojskowy frakcji to 12 przed premiami. Podstawowe kompanie zajmują 1 punkt, a specjalistyczne 2–4 zależnie od typu. Szkolenie na poziomy 1–5 zmienia liczebność oraz koszt werbunku, z zachowaniem kosztu dowodzenia typu. W panelu **Armie w polu** wybierz kompanie i przenieś je do innej armii w tej samej osadzie albo wydziel nową.

Technologie i generał zwiększają limit dowodzenia. Koszary, technologie i marszałek w radzie podnoszą limit frakcji. Utrzymanie kosztuje bazowo 1 złoto miesięcznie za punkt. Przekroczenie limitu frakcji o dany procent podnosi o ten procent koszt utrzymania całego wojska. Karty werbunku pokazują moc, atut, słabość i koszt dowodzenia każdego typu. Poziomy II–V używają oznaczeń Trained, Veteran, Elite i Renowned przed nazwą kompanii. Awans zachowuje nazwę bazową i rolę oddziału.

### Zbrojownia

W panelu **Armie → Zbrojownia** wybierz typ kompanii i zapisz nazwany szablon. Gniazda wokół portretu kompanii obejmują broń główną, wyposażenie dodatkowe, zbroję, osłonę, miksturę, doktrynę, wyposażenie polowe i talent. Oddziały strzelające z broni fizycznej mają też gniazdo amunicji. Kliknięcie gniazda otwiera listę zgodnych przedmiotów. Mag może nosić kostur albo różdżkę oraz sztylet ograniczający karę za ostrzał pod presją. Piechota może założyć ochronę przedramienia, uzdrowiciel kadzielnicę, a załoga maszyny celownik. Każdy przedmiot ma własną ikonę. Technologie odblokowują elementy i ich poziomy I–III. Panel porównuje statystyki z wyposażeniem podstawowym oraz pokazuje udźwig i koszt.

W **Werbunku** wybierz szablon przed dodaniem kompanii do kolejki. Koszt wyposażenia dolicza się do werbunku, a każdy punkt obciążenia wydłuża jego bazowy czas o dzień. Zestaw powyżej 8 punktów obciążenia zajmuje dodatkowy punkt dowodzenia. Zmiany w szablonie dotyczą przyszłych zleceń. Gotową kompanię możesz przezbroić w **Armiach w polu**, gdy stacjonuje we własnej osadzie z czynną zbrojownią. Mikstura działa raz na bitwę po spadku liczebności lub morale. Northshire Field Priests leczą rannych, a talent Resurrection pozwala im wykonać jedną próbę na stronę na bitwę z szansą 1–3% na przywrócenie jednego poległego w pobliskiej, wciąż walczącej kompanii.

**Kontry.** Łucznicy i załogi wybierają broń oraz amunicję osobno. Bodkin Arrows przebijają ciężki pancerz, Shattering Shot osłony przed pociskami, Explosive Shot zwarte szyki, a Barbed Shot sprawdza się przeciw jeździe. W zwarciu pancerz przełamuje Sunder Armor. Dispel Magic i Arcane Focus Staff zmniejszają ochronę osłon magicznych. Łączenie premii z kilku gniazd ma limity, a wyspecjalizowane opcje kosztują obrażenia podstawowe, zasięg lub tempo.

**Szkoły magii.** Stormwind Battle Mages wybierają między obrażeniami obszarowymi Fire, spowolnieniem i kontrą na jazdę Frost oraz przełamywaniem osłon przez Arcane. Grove Druids mają Restoration lub Balance. Northshire Field Priests mogą specjalizować się w Holy, Discipline lub Shadow, a Mage Quarter Warlocks w Affliction, Destruction lub Demonology. Nowe technologie Counter Armaments, Shieldbreaking Magic, Hunter Tactics, Warlock Studies i Druidic Lore odblokowują elementy na poziomach I–III.

## Dane

```
public/data/content/base.json          zasoby, tereny, typy osad, budynki i dzielnice, zawody, punkty zainteresowania, anomalie, zasady
public/data/content/technologies.json  katalog kart badań
public/data/worlds/<id>.json           geografia: regiony, podregiony, drogi, osady
public/data/scenarios/<id>.json        frakcje i stan początkowy
public/art/                            ilustracje budynków, portrety i plansze
```

Scenariusz domyślny to `azeroth`: Eastern Kingdoms i Kalimdor na jednej mapie (opis: [CONTINENTS.md](docs/systems/CONTINENTS.md)). Państwo gracza wybiera menu gry albo parametr `?realm=f_orgrimmar`. Inny scenariusz wybiera parametr adresu, np. `?scenario=kraina-18`, `?scenario=kraina-27` albo `?scenario=test-start`.

Skrypty w `scripts/` budują światy z obrazków Arka (`build-kraina-18.ts`, `build-kraina-27.ts`, `build-continent.ts`) oraz świat testowy (`generate-test-world.ts`).
