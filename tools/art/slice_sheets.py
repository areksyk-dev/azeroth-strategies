"""Cuts Arek's icon and portrait sheets (docs/grafiki/arkusze*.json) and the raid panoramas into the
pictures the game loads: python3 tools/art/slice_sheets.py
Writes public/assets/art/** and src/game/art/sheetArt.json (game id -> picture)."""
import json
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "../..")
OUT = os.path.join(ROOT, "public/assets/art")
# Sheets of map symbols: their flat background is keyed out so the game can set them on its own badges.
KEYED = ("mapa-",)


def tile_of(sheet, cols, rows, n):
    w, h = sheet.width / cols, sheet.height / rows
    x, y = n % cols, n // cols
    # A few pixels off each side drop the dividing lines some sheets were painted with.
    inset = round(min(w, h) * 0.012)
    return sheet.crop((round(x * w) + inset, round(y * h) + inset, round((x + 1) * w) - inset, round((y + 1) * h) - inset))


def key_out(tile):
    """Removes the background: everything close to the corner colour that reaches the edge of the tile."""
    import cv2
    rgb = np.array(tile.convert("RGB")).astype(np.float32)
    corners = np.concatenate([rgb[:6, :6], rgb[:6, -6:], rgb[-6:, :6], rgb[-6:, -6:]]).reshape(-1, 3)
    distance = np.linalg.norm(rgb - np.median(corners, axis=0), axis=-1)
    near = (distance < 38).astype(np.uint8)
    _, labels = cv2.connectedComponents(near, connectivity=4)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    outside = np.isin(labels, edge[edge != 0])
    alpha = np.where(outside, 0, 255).astype(np.uint8)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), "RGBA")


def save(image, path, size, quality=84):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    image = image.copy()
    image.thumbnail((size, size), Image.LANCZOS)
    image.save(path, quality=quality, method=6)


def main():
    sheets = {}
    for name in ("arkusze.json", "arkusze-nowe.json"):
        with open(os.path.join(ROOT, "docs/grafiki", name), encoding="utf-8") as handle:
            sheets.update(json.load(handle))
    index = {}
    for name, spec in sorted(sheets.items()):
        source = os.path.join(ROOT, "art-inbox/arkusze", f"{name}.png")
        if not os.path.exists(source):
            continue
        sheet = Image.open(source).convert("RGB")
        cols, rows = spec["grid"] if isinstance(spec["grid"], list) else (spec["grid"], spec["grid"])
        for n, entry in enumerate(spec["ids"]):
            if entry is None:
                continue
            ids = [entry] if isinstance(entry, str) else entry["items"]
            tile = tile_of(sheet, cols, rows, n)
            if name.startswith(KEYED):
                tile = key_out(tile)
            path = f"{name}/{n + 1:02d}.webp"
            save(tile, os.path.join(OUT, path), 320 if name.startswith("boss") else 192)
            group = "map" if name.startswith("mapa-") else "icons"
            for game_id in ids:
                index[f"{group}/{game_id}"] = path
    for file in sorted(os.listdir(os.path.join(ROOT, "art-inbox/12-sceny-rajdow"))):
        raid = os.path.splitext(file)[0]
        path = f"raids/{raid}.webp"
        save(Image.open(os.path.join(ROOT, "art-inbox/12-sceny-rajdow", file)).convert("RGB"), os.path.join(OUT, path), 1280, 82)
        index[f"raids/{raid}"] = path
    with open(os.path.join(ROOT, "src/game/art/sheetArt.json"), "w", newline="\n") as out:
        json.dump(index, out, indent=0, sort_keys=True)
        out.write("\n")
    print(len(index), "ids,", len(set(index.values())), "pictures")


if __name__ == "__main__":
    main()
