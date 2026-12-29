"""Cuts a painted soldier sheet (5 frames x 3 men on magenta, docs/grafiki/23-zolnierze.md)
into a transparent atlas for the battle view: python3 tools/units/slice.py footmen"""
import sys
import numpy as np
from PIL import Image

COLS, ROWS, CELL = 5, 3, 160

name = sys.argv[1]
sheet = np.array(Image.open(f"art-inbox/23-wojsko/{name}.png").convert("RGB")).astype(np.float32)
r, g, b = sheet[..., 0], sheet[..., 1], sheet[..., 2]
magenta = np.minimum(r, b) - g
alpha = np.clip((190 - magenta) / 140, 0, 1)
spill = np.where(alpha < 1, np.maximum(magenta, 0), 0)
rgb = np.stack([r - spill, g, b - spill], -1).clip(0, 255)
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)

h, w = alpha.shape
cells = []
for row in range(ROWS):
    for col in range(COLS):
        cell = rgba[row * h // ROWS:(row + 1) * h // ROWS, col * w // COLS:(col + 1) * w // COLS]
        ys, xs = np.nonzero(cell[..., 3] > 128)
        # The weight of the picture is the man's body; a sword or pike barely moves it.
        cells.append((cell, xs.mean(), ys.mean(), np.ptp(xs)))

# One scale for the whole sheet, taken from the men standing ready.
scale = CELL * 0.92 / np.median([c[3] for i, c in enumerate(cells) if i % COLS == 1])
atlas = Image.new("RGBA", (COLS * CELL, ROWS * CELL))
for i, (cell, cx, cy, _) in enumerate(cells):
    im = Image.fromarray(cell).convert("RGBa")
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS).convert("RGBA")
    tile = Image.new("RGBA", (CELL, CELL))
    tile.paste(im, (round(CELL / 2 - cx * scale), round(CELL / 2 - cy * scale)))
    atlas.paste(tile, (i % COLS * CELL, i // COLS * CELL))
atlas.save(f"public/assets/units/topdown/{name}.webp", quality=92, method=6)
