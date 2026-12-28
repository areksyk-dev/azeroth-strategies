# Grafiki nowych badań ludzi

Siedem obrazów, po jednym na nową gałąź badań. Gra działa bez nich i pokazuje w ich miejscu ikonę. Plik o podanej nazwie trafia do `src/game/art/human/research/` w repozytorium. Może być `.webp`, `.png` lub `.jpg`. Format: kwadrat, 768 px.

**Styl, doklejany do każdego promptu:**

> Painted fantasy strategy game art, bright daylight, white stone, blue and gold banners, oak and polished steel, rich but muted colours, clear silhouette, no text, no logos, no borders. Original design, not based on any existing game.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `parliament.webp` | nobles, priests, guild masters, farmers and mages debating in a round hall with tall windows |
| `town_charters.webp` | a mayor holding a sealed parchment charter above a crowded market square |
| `chivalry.webp` | a knight on an armoured horse lowering a lance at a tournament |
| `church_militant.webp` | an armoured priest raising a banner of light among soldiers |
| `conjuration.webp` | a mage summoning a water elemental inside a glowing circle |
| `high_masonry.webp` | masons and wooden cranes building a white cathedral with flying buttresses |
| `royal_arsenal.webp` | rows of polished armour and swords in a vaulted armoury, clerks counting |


# Jasne srebro (ludzie)

Razem 7 obrazów. Gra działa bez nich: w ich miejscu są rysowane zastępniki. Wystarczy wrzucić plik o podanej nazwie do folderu `src/game/art/human/…` w repozytorium, a gra sama go pokaże. Może być `.webp`, `.png` lub `.jpg`, i można dodawać po jednym.

**Styl, doklejany do każdego promptu:**

> Painted fantasy strategy game art, clear daylight, pale glowing silver, white stone, blue and gold cloth, rich but muted colours, clear silhouette, no text, no logos, no borders. Original human kingdom design, not based on any existing game.

## Kompanie

Folder `companies/`, kwadrat, 768 px. Jeden obraz na kompanię wystarczy. Dla osobnych rang dodaj numer od 1 do 5, np. `nazwa-3.webp`.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `hu_dawnguard.webp` · Brightsilver Templars | human knights in shining pale silver armour with glowing longswords |

## Budynki i dzielnice

Folder `buildings/`, kwadrat, 768 px. Jeden obraz na budynek wystarczy. Dla poziomów dodaj numer od 1 do 5, brakujący poziom pokaże najbliższy niższy.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `hu_silversmiths.webp` · Srebrnia | a human silversmith workshop with glowing pale silver, candlesticks and coins |
| `hu_reliquary.webp` · Relikwiarz | a small human shrine full of radiant silver reliquaries and stained glass |

## Karty badań

Folder `research/`, kwadrat, 768 px. Jeden obraz na gałąź.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `silverwork.webp` | a silversmith hammering glowing pale silver |

## Wyposażenie

Folder `gear/`, kwadrat, 256 px, przedmiot na ciemnym tle.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `silver_edge.webp` · Brightsilver Edge | longsword with a glowing pale silver edge |
| `silver_mail.webp` · Brightsilver Mail | coat of shining pale silver mail |
| `silver_censer.webp` · Brightsilver Censer | silver censer with bright smoke |

## Ekran wyboru rasy

Folder `src/game/art/human/scenes/`, format 16:9.

| Plik | Prompt (doklej na końcu styl) |
|---|---|
| `start.webp` | a white walled human capital with blue roofs above golden fields, morning light (race choice screen) |

> Styl do tego obrazu: painted fantasy strategy game art, bright daylight, white stone, blue and gold banners, rich but muted colours, no text, no logos, no borders. Original design, not based on any existing game.
