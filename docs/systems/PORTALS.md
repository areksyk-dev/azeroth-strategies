# Portale

Stare portale stoją w kilkunastu miejscach obu kontynentów, na wzór gateway ze Stellaris. Zasady: `src/core/sim/portals.ts` (`engine.portals`), mapa: `src/game/map/Portals.tsx`. Prędkości marszu się nie zmieniają: portale są odpowiedzią na długie drogi.

## Jak zdobyć portal

1. **Miejsce.** Portal stoi tylko tam, gdzie go postawiono dawno temu: w stolicach, w Theramore i w kilku dzikich miejscach (Twilight Grove, Karazhan Gate, Caverns of Time...). Nowego nie da się zbudować. Miejsce trzeba zająć jak każde inne.
2. **Technologia** Portal Attunement (Magia). Nie wypada z losowania. Podsuwa ją rozpoznanie przez zwiadowców portalu w dziczy albo 18 ukończonych technologii magii, gdy państwo ma portal na swojej ziemi (`RUNES_READ`).
3. **Budynek** Strażnica portalu, w każdym miejscu osobno. Nie zajmuje parceli. Wstrzymanie jej pracy usypia portal.

## Jak działa

- Każdy działający portal prowadzi do każdego innego. Przechodzą armie, zwiadowcy i budowniczowie. Bandy grabieżców nie umieją.
- Oba końce muszą być własne albo należeć do kogoś, kto daje prawo przejścia (sojusz, wojskowe prawo przejścia, wasal, protektorat, federacja). Podczas wojny cudzy portal jest zamknięty.
- Zdobywca miasta przejmuje portal razem ze strażnicą.
- Przejście trwa 5 dni, a z każdym poziomem strażnicy o dzień krócej (`portal.days`). Liczy się wolniejszy z dwóch końców. Premie marszu nie mają znaczenia.
- Szukanie drogi samo wybiera portal, gdy jest szybszy albo jedyny, także w wyprawach do lochów i w rajdach. Gdy portal zgaśnie w trakcie marszu, oddział szuka innej drogi, a bez niej zostaje na miejscu.
- Portal nie jest drogą: nie pozwala zakładać posterunków przy sobie i nie odsłania mapy.
- Państwa komputera same budują strażnice w swoich portalach.

## Dane

- Miejsca to `pointsOfInterest` z `"building": "portal_keep"` w `base.json`. Nowy portal to nowy wpis; jeśli stoi w dziczy, dodaj też `{ "city": ..., "unlock": "magic.portal_attunement" }` w `sites` w `technologies.json`.
- Budynek rozpoznaje pole `portal` w `buildings`. Stan gry nie ma osobnego zapisu portali, tylko znacznik `leg.portal` oddziału w przejściu.

## Na mapie

Krąg kamieni obok miasta: fioletowe światło to portal, przez który możemy przejść, czerwone to działający, ale obcy, a ciemny śpi. Zaznaczenie miasta z portalem albo oddziału, który ma przez niego iść, rysuje linie połączeń. Portale widać po rozpoznaniu, a wszystkie po poznaniu technologii.
