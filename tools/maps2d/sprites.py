#!/usr/bin/env python3
"""
Cut sprite sheets (4 x 4 frames on flat #00FF00) into game atlases for the location maps.

    python3 tools/maps2d/sprites.py <out dir> name=sheet.png [name=sheet.webp ...]

For each sheet: keys out the green (soft edge, green spill removed), finds the figure in every
cell, lines all 16 frames up on the feet (bottom centre of the idle frames), scales so a standing
figure is HEIGHT px tall, and writes <out>/<name>.webp (4 x 4 cells of one size) plus an entry in
<out>/folk.json: {name: {cell: [w, h], anchor: [x, y], height: h}} (anchor = the feet, in cell px).

Rows as in the prompts (assets MIESZKANCY.md): 1 idle, 2 walk, 3 work, 4 running away.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

HEIGHT = 96  # a standing figure's height in the atlas


def key(img: np.ndarray) -> np.ndarray:
    """RGBA with the green screen made transparent and green fringes neutralised."""
    rgb = img[..., :3].astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spill = g - np.maximum(r, b)
    # Fully green -> 0, clearly not green -> 1, soft in between.
    alpha = np.clip(1 - (spill - 25) / 70, 0, 1)
    alpha[g < 60] = 1  # very dark pixels are the figure (outlines)
    # Despill: no pixel may be greener than its red/blue allow.
    g2 = np.minimum(g, np.maximum(r, b) + 12)
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out


def cut(path: str):
    img = np.asarray(Image.open(path).convert("RGB"))
    rgba = key(img)
    H, W = rgba.shape[:2]
    ch, cw = H // 4, W // 4
    frames = []
    for row in range(4):
        for col in range(4):
            cell = rgba[row * ch:(row + 1) * ch, col * cw:(col + 1) * cw]
            a = cell[..., 3] > 40
            ys, xs = np.nonzero(a)
            if len(xs) == 0:
                frames.append((cell, (cw / 2, ch * 0.8), (0, 0, 1, 1)))
                continue
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            frames.append((cell, None, (x0, y0, x1, y1)))
    # Feet: bottom centre of the idle row (row 1), shared by every frame of the column.
    idle = [f[2] for f in frames[:4]]
    feet_y = np.median([b[3] for b in idle])
    tall = np.median([b[3] - b[1] for b in idle])
    scale = HEIGHT / max(1, tall)
    anchored = []
    for i, (cell, _, (x0, y0, x1, y1)) in enumerate(frames):
        # Horizontal anchor: the centre of the lower body (the bottom third of the figure).
        a = cell[..., 3] > 40
        lo = a[int(y0 + (y1 - y0) * 0.66):y1]
        cols = np.nonzero(lo.any(axis=0))[0]
        fx = (cols.min() + cols.max() + 1) / 2 if len(cols) else (x0 + x1) / 2
        fy = y1  # the feet
        anchored.append((cell, fx, fy, (x0, y0, x1, y1)))
    left = max(fx - b[0] for _, fx, _, b in anchored)
    right = max(b[2] - fx for _, fx, _, b in anchored)
    up = max(fy - b[1] for _, _, fy, b in anchored)
    down = max(b[3] - fy for _, _, fy, b in anchored)
    cw2 = int(np.ceil((left + right) * scale)) + 4
    ch2 = int(np.ceil((up + down) * scale)) + 4
    ax, ay = int(np.ceil(left * scale)) + 2, int(np.ceil(up * scale)) + 2
    atlas = Image.new("RGBA", (cw2 * 4, ch2 * 4), (0, 0, 0, 0))
    for i, (cell, fx, fy, _) in enumerate(anchored):
        im = Image.fromarray(cell, "RGBA")
        im = im.resize((max(1, round(cell.shape[1] * scale)), max(1, round(cell.shape[0] * scale))), Image.LANCZOS)
        ox = (i % 4) * cw2 + ax - round(fx * scale)
        oy = (i // 4) * ch2 + ay - round(fy * scale)
        tile = Image.new("RGBA", atlas.size, (0, 0, 0, 0))
        tile.paste(im, (ox, oy))
        # Keep each frame inside its own cell.
        box = ((i % 4) * cw2, (i // 4) * ch2, (i % 4 + 1) * cw2, (i // 4 + 1) * ch2)
        atlas.alpha_composite(tile.crop(box), box[:2])
    return atlas, {"cell": [cw2, ch2], "anchor": [ax, ay], "height": HEIGHT}


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    meta_path = os.path.join(out, "folk.json")
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    for arg in sys.argv[2:]:
        name, path = arg.split("=", 1)
        atlas, m = cut(path)
        atlas.save(os.path.join(out, f"{name}.webp"), "WEBP", quality=90, method=6)
        meta[name] = m
        print(name, m)
    json.dump(meta, open(meta_path, "w"), indent=1, sort_keys=True)


if __name__ == "__main__":
    main()
