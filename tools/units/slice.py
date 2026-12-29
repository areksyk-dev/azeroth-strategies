"""Cuts the painted soldier sheets (magenta background, docs/grafiki/23-zolnierze.md) into
transparent atlases for the battle view: python3 tools/units/slice.py"""
import glob
import os
import numpy as np
from PIL import Image

# A man fills about 160 px; the margin round him holds pikes, bows and capes.
MAN, CELL = 160, 224
MOUNTED = {"mounted_patrol", "iron_lancers", "heath_bowriders"}
MACHINES = {"bolt_thrower", "trebuchet", "fieldgun", "mortar"}


def cells_of(name):
    sheet = np.array(Image.open(f"art-inbox/23-wojsko/{name}.png").convert("RGB")).astype(np.float32)
    r, g, b = sheet[..., 0], sheet[..., 1], sheet[..., 2]
    magenta = np.minimum(r, b) - g
    alpha = np.clip((190 - magenta) / 140, 0, 1)
    spill = np.where(alpha < 1, np.maximum(magenta, 0), 0)
    rgb = np.stack([r - spill, g, b - spill], -1).clip(0, 255)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    h, w = alpha.shape
    # Machines are one row in the middle of the sheet, men are three rows.
    bands = [(0, h)] if name in MACHINES else [(row * h // 3, (row + 1) * h // 3) for row in range(3)]
    cells = []
    for top, bottom in bands:
        for col in range(5):
            cell = rgba[top:bottom, col * w // 5:(col + 1) * w // 5]
            ys, xs = np.nonzero(cell[..., 3] > 128)
            # The weight of the picture is the man's body; a sword or pike barely moves it.
            cells.append((cell, xs.mean(), ys.mean(), np.ptp(xs), len(xs)))
    return cells


def standing(cells, i):
    return np.median([c[i] for n, c in enumerate(cells) if n % 5 == 1])


reference = cells_of("footmen")
base = MAN * 0.92 / standing(reference, 3)
area = standing(reference, 4)

for path in sorted(glob.glob("art-inbox/23-wojsko/*.png")):
    name = os.path.splitext(os.path.basename(path))[0]
    cells = cells_of(name)
    if name in MOUNTED or name in MACHINES or name == "wolf":
        scale = MAN * 0.95 / standing(cells, 3)
    else:
        # Same bulk as a footman, whatever he carries.
        scale = base * float(np.clip((area / standing(cells, 4)) ** 0.5, 0.85, 1.15))
    atlas = Image.new("RGBA", (5 * CELL, len(cells) // 5 * CELL))
    for i, (cell, cx, cy, _, _) in enumerate(cells):
        im = Image.fromarray(cell).convert("RGBa")
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS).convert("RGBA")
        tile = Image.new("RGBA", (CELL, CELL))
        tile.paste(im, (round(CELL / 2 - cx * scale), round(CELL / 2 - cy * scale)))
        atlas.paste(tile, (i % 5 * CELL, i // 5 * CELL))
    atlas.save(f"public/assets/units/topdown/{name}.webp", quality=90, method=6)
    print(name, round(scale, 2))
