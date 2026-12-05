# Azeroth Strategies

Strategia 4X / grand strategy w stylu Stellaris, w świecie fantasy z epoki „Wrath of the Lich King”. Projekt osobisty, niekomercyjny. Silnik jest w całości oparty na danych: mapę, nazwy, frakcje i zasady wczytuje z plików JSON.

- Plan i etapy: [docs/PLAN.md](docs/PLAN.md)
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
| kółko myszy | zoom do kursora |
| Home | wyśrodkuj mapę |
| Esc | zamknij panel / menu (zapis, odczyt, edytor) |

## Dane

```
public/data/content/base.json      zasoby, tereny, typy osad, połączenia, zasady
public/data/worlds/test-start.json region testowy (zastępczy kształt i nazwy)
public/data/scenarios/test-start.json frakcje i stan początkowy
```

Region testowy generuje `node scripts/generate-test-world.ts`. Właściwą mapę tworzy się w edytorze.
