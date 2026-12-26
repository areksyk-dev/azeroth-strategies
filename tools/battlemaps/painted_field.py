"""
Builds the Goldshire battlefield from the painted map: the ground under the painting as a
character grid, so armies go round the houses and the lake that the player sees.

Zones were traced once (houses by hand, woods from the crown layer, rocks, lake and roads):
tools/battlemaps/s_goldshire-zones.txt, RLE, 768 x 512 cells of the 1536 x 1024
painting. Run from the repository root:  python3 tools/battlemaps/painted_field.py
"""
import json
import re

SRC = "tools/battlemaps/s_goldshire-zones.txt"
OUT = "public/data/battlesites/s_goldshire.json"
W, H, CELL = 360, 240, 1.5  # field metres
ZW, ZH = 768, 512

rle = open(SRC).read().strip()
zones = "".join(ch * int(n or "1", 16) for ch, n in re.findall(r"(.)([0-9a-f]*);", rle))
assert len(zones) == ZW * ZH, len(zones)

# 2 house, 1 lake, k rock, t lone tree (walked under), r road, f woods, . meadow
CODE = {"2": "B", "1": "W", "k": "R", "t": "f", "r": "r", "f": "f", ".": "."}
ORDER = "BWRrf."  # what wins when a cell holds several: obstacles, then roads


def cell(c, r):
    x0, x1 = int(c * ZW / (W / CELL)), max(int((c + 1) * ZW / (W / CELL)), int(c * ZW / (W / CELL)) + 1)
    y0, y1 = int(r * ZH / (H / CELL)), max(int((r + 1) * ZH / (H / CELL)), int(r * ZH / (H / CELL)) + 1)
    found = [CODE[zones[y * ZW + x]] for y in range(y0, y1) for x in range(x0, x1)]
    for code in ORDER:
        share = found.count(code) / len(found)
        if share >= (0.25 if code in "BWRr" else 0.5):
            return code
    return "."


rows = ["".join(cell(c, r) for c in range(int(W / CELL))) for r in range(int(H / CELL))]
site = {
    "id": "s_goldshire",
    "name": "Goldshire",
    "size": [W, H],
    "features": [],
    "painted": {"map": "maps2d/s_goldshire/map.webp", "canopy": "maps2d/s_goldshire/canopy.webp"},
    "raster": {"cell": CELL, "rows": rows},
}
with open(OUT, "w") as f:
    head = json.dumps({k: v for k, v in site.items() if k != "raster"}, ensure_ascii=False)[:-1]
    f.write(head + f', "raster": {{"cell": {CELL}, "rows": [\n' + ",\n".join(json.dumps(r) for r in rows) + "\n]}}\n")
