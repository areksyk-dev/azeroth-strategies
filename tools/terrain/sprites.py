"""
Sprites for the aerial map's close zoom (Arek 2026-12-10: "like Goldshire from far away: single trees whose
branches sway, small rocks here and there").

Painted straight from above, lit from the north-west like every texture and bake of the map:
  public/art/terrain/sprites/trees.png  8 x 4 crowns of 128 px: 0-7 oak, 8-11 beech, 12-15 dark, 16-19 birch,
                                        20-21 autumn, 22-23 autumn red, 24-31 conifer
  public/art/terrain/sprites/rocks.png  4 x 4 rocks of 128 px

A crown is a heap of leaf clumps: each clump is a small dome, the highest one at a pixel wins, and the
dome's normal gives its light. That reads as the "trees with visible branches" of the location paintings.

  python3 tools/terrain/sprites.py
  python3 tools/terrain/sprites.py --rocks a.png b.png   # Arek's rock sheets (4 x 4 each, transparent PNG) -> rocks.png
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/art/terrain/sprites"
S = 128
rng = np.random.default_rng(23)
LIGHT = np.array([-0.55, -0.6, 0.85])
LIGHT /= np.linalg.norm(LIGHT)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) + 0.5


def value_noise(n, cells):
    g = rng.random((cells + 1, cells + 1)).astype(np.float32)
    t = np.linspace(0, cells, n, endpoint=False)
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
    b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]


def ramp(t, cols):
    cols = np.array(cols, np.float32) / 255
    x = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(x.astype(int), len(cols) - 2)
    f = (x - i)[..., None]
    return cols[i] * (1 - f) + cols[i + 1] * f


SPECIES = {
    # name: palette dark -> light, clump radius (fraction of crown), clump count, crown radius px
    "oak": ([(14, 26, 10), (40, 66, 20), (80, 110, 36), (146, 166, 74)], (0.12, 0.22), 120, 54),
    "beech": ([(20, 32, 10), (58, 84, 24), (108, 134, 44), (180, 190, 96)], (0.11, 0.2), 130, 50),
    "dark": ([(8, 20, 10), (24, 46, 22), (50, 80, 38), (98, 124, 68)], (0.12, 0.22), 120, 52),
    "birch": ([(30, 44, 16), (76, 106, 36), (128, 156, 66), (200, 210, 124)], (0.09, 0.16), 140, 40),
    "autumn": ([(42, 22, 8), (120, 64, 16), (190, 120, 34), (238, 196, 92)], (0.11, 0.2), 120, 50),
    "autumn_red": ([(40, 14, 8), (114, 38, 16), (174, 80, 30), (228, 154, 74)], (0.11, 0.2), 120, 48),
    "conifer": ([(6, 18, 14), (18, 42, 30), (38, 72, 50), (90, 120, 90)], (0.07, 0.12), 220, 36),
}


def crown(kind):
    pal, (r0, r1), count, R = SPECIES[kind]
    R = R * (0.85 + 0.25 * rng.random())
    cx = cy = S / 2
    z = np.full((S, S), -1e9, np.float32)
    nx = np.zeros((S, S), np.float32)
    ny = np.zeros((S, S), np.float32)
    nz = np.ones((S, S), np.float32)
    clumps = []
    for _ in range(count):
        if kind == "conifer":
            # Whorls of branches around a spire: clumps along rays from the top, denser near the middle.
            ang = rng.integers(0, 9) / 9 * 2 * np.pi + rng.normal(0, 0.09)
            d = rng.random() ** 1.3 * R * 0.95
        else:
            ang = rng.random() * 2 * np.pi
            d = np.sqrt(rng.random()) * R * 0.78
        r = (r0 + (r1 - r0) * rng.random()) * R * (1.25 - 0.5 * d / R if kind == "conifer" else 1)
        h = np.sqrt(max(0.0, 1 - (d / R) ** 2)) * R * (0.9 if kind == "conifer" else 0.6) + rng.random() * R * 0.15
        clumps.append((cx + np.cos(ang) * d, cy + np.sin(ang) * d, r, h))
    # Leafy outlines: every clump's edge is broken by fine noise (twigs and gaps between leaves).
    frill = 0.55 + 0.7 * (value_noise(S, 48) * 0.6 + value_noise(S, 24) * 0.4)
    for px, py, r, h in sorted(clumps, key=lambda c: c[3]):
        dx, dy = xx - px, yy - py
        q = r * r * frill - dx * dx - dy * dy
        inside = q > 0
        s = np.sqrt(np.maximum(q, 0))
        zz = h + s * 0.8
        win = inside & (zz > z)
        z[win] = zz[win]
        nx[win], ny[win], nz[win] = dx[win] / r, dy[win] / r, s[win] / r
    cover = z > -1e8
    # Antialiased edge from a slightly blurred cover.
    cov = cover.astype(np.float32)
    k = np.ones(3) / 3
    cov = np.apply_along_axis(lambda m: np.convolve(m, k, "same"), 0, cov)
    cov = np.apply_along_axis(lambda m: np.convolve(m, k, "same"), 1, cov)
    lam = np.clip(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0, 1)
    zn = np.where(cover, (z - z[cover].min()) / max(1e-3, z[cover].max() - z[cover].min()), 0)
    leaves = value_noise(S, 40) * 0.5 + value_noise(S, 18) * 0.3 + value_noise(S, 9) * 0.2
    t = 0.05 + 0.7 * lam * (0.5 + 0.5 * zn) + 0.3 * (leaves - 0.5) + 0.12 * zn
    rgb = ramp(t, pal)
    specks = rng.random((S, S))
    rgb[specks > 0.985] *= 1.25
    rgb[specks < 0.02] *= 0.6
    a = np.clip(cov * 1.4 - 0.2, 0, 1)
    return np.dstack([np.clip(rgb, 0, 1), a])


def rock():
    R = 16 + 18 * rng.random()
    cx = cy = S / 2
    ang = np.arctan2(yy - cy, xx - cx)
    d = np.hypot(xx - cx, yy - cy)
    # Outline: a lumpy polygon (low harmonics), elongated a little.
    rad = R * np.clip(1 + sum(rng.normal(0, 0.12 / k) * np.cos(k * ang + rng.random() * 6.28) for k in range(2, 7)), 0.6, 1.3)
    stretch = 1 + 0.4 * rng.random()
    turn = rng.random() * np.pi
    ca, sa = np.cos(turn), np.sin(turn)
    u, v = ((xx - cx) * ca + (yy - cy) * sa) / stretch, -(xx - cx) * sa + (yy - cy) * ca
    d2 = np.hypot(u, v)
    inside = np.clip((rad - d2) / 1.5, 0, 1)
    # Faceted top: height = dome + a few planar cuts; normal from finite differences.
    hgt = np.sqrt(np.clip(1 - (d2 / np.maximum(rad, 1)) ** 2, 0, 1)) * R * 0.7
    for _ in range(5):
        a = rng.random() * 6.28
        off = (rng.random() - 0.3) * R
        hgt = np.minimum(hgt, (np.cos(a) * (xx - cx) + np.sin(a) * (yy - cy) - off) * -0.45 + R * 0.6)
    hgt += value_noise(S, 22) * 3 + value_noise(S, 50) * 1.2
    gy, gx = np.gradient(hgt)
    n = np.dstack([-gx, -gy, np.ones_like(gx) * 1.2])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    lam = np.clip(n @ LIGHT, 0, 1)
    tone = rng.random()
    pal = [(46, 44, 42), (96, 92, 86), (150, 144, 134), (206, 200, 188)] if tone < 0.7 else [(52, 44, 36), (108, 94, 78), (160, 144, 120), (214, 200, 172)]
    rgb = ramp(0.1 + 0.8 * lam + 0.1 * (value_noise(S, 30) - 0.5), pal)
    lichen = (value_noise(S, 16) > 0.68) & (lam > 0.4)
    rgb[lichen] = rgb[lichen] * 0.6 + np.array([0.5, 0.55, 0.3]) * 0.4
    return np.dstack([rgb, inside])


def atlas(tiles, cols, rows):
    img = np.zeros((rows * S, cols * S, 4), np.float32)
    for i, t in enumerate(tiles):
        r, c = divmod(i, cols)
        img[r * S:(r + 1) * S, c * S:(c + 1) * S] = t
    return Image.fromarray((img * 255).astype(np.uint8), "RGBA")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    kinds = ["oak"] * 8 + ["beech"] * 4 + ["dark"] * 4 + ["birch"] * 4 + ["autumn"] * 2 + ["autumn_red"] * 2 + ["conifer"] * 8
    atlas([crown(k) for k in kinds], 8, 4).save(OUT / "trees.png", optimize=True)
    atlas([rock() for _ in range(16)], 4, 4).save(OUT / "rocks.png", optimize=True)
    print("wrote", OUT)


def rock_sheets(paths):
    """Cut 4 x 4 sheets into 128 px cells: soft halo of the generator removed, each rock centred and fitted."""
    tiles = []
    for p in paths:
        a = np.asarray(Image.open(p).convert("RGBA"), np.float32) / 255
        H, W = a.shape[:2]
        for r in range(4):
            for c in range(4):
                cell = a[r * H // 4:(r + 1) * H // 4, c * W // 4:(c + 1) * W // 4].copy()
                al = np.clip((cell[..., 3] - 0.5) / 0.35, 0, 1)
                # Halo pixels are grey or saturated red/yellow; the rock keeps its body.
                sat = cell[..., :3].max(2) - cell[..., :3].min(2)
                al *= np.clip(1 - (sat - 0.45) * 4, 0, 1)
                ys, xs = np.nonzero(al > 0.5)
                if len(ys) < 50:
                    continue
                y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                cell[..., 3] = al
                crop = Image.fromarray((cell[y0:y1, x0:x1] * 255).astype(np.uint8), "RGBA")
                k = 118 / max(crop.size)
                crop = crop.resize((max(1, round(crop.width * k)), max(1, round(crop.height * k))), Image.LANCZOS)
                tile = Image.new("RGBA", (S, S))
                tile.paste(crop, ((S - crop.width) // 2, (S - crop.height) // 2))
                tiles.append(np.asarray(tile, np.float32) / 255)
    tiles = tiles[:32]
    while len(tiles) < 32:
        tiles.append(tiles[len(tiles) % 16])
    atlas(tiles, 8, 4).save(OUT / "rocks.png", optimize=True)
    print("wrote rocks.png from", len(paths), "sheets")


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 2 and sys.argv[1] == "--rocks":
        rock_sheets(sys.argv[2:])
    else:
        main()
