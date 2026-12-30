"""Cuts the buildings the subregion view puts on the map (outposts, resource buildings, defence works)
out of Arek's element sheets: python3 tools/maps2d/buildings.py

Writes public/maps2d/buildings/<name>.webp and, where it has roofs or cloth, <name>-tint.webp: those parts
in grey, which the game multiplies with the owner's colour."""
import os
import re
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../mapgen"))
from kit import ART, DOC, LATER, cut  # noqa: E402

OUT = os.path.join(HERE, "../../public/maps2d/buildings/")
GRIDS = {m[1]: int(m[2]) for m in re.finditer(r"### element-(.+?)\.png\n\nSiatka (\d) x", open(DOC).read())}
GRIDS.update(LATER)
SHEETS = {}


def el(name, i):
    if name not in SHEETS:
        SHEETS[name] = cut(f"{ART}arkusze/element-{name}.png", GRIDS[name])
    spr = SHEETS[name][i]
    ys, xs = np.nonzero(spr[..., 3] > 40)
    return spr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()


def size(spr, width):
    h, w = spr.shape[:2]
    return cv2.resize(spr, (width, max(1, round(h * width / w))), interpolation=cv2.INTER_AREA)


def compose(side, parts):
    """parts: (sprite, centre x, centre y, width[, degrees]) on a square canvas, drawn in order."""
    canvas = np.zeros((side, side, 4), np.float32)
    for part in parts:
        spr, x, y, w = part[:4]
        angle = part[4] if len(part) > 4 else 0
        s = size(spr, w)
        if angle:
            s = np.rot90(s, angle // 90)
        h, w = s.shape[:2]
        x0, y0 = int(x - w / 2), int(y - h / 2)
        a0, b0 = max(0, -x0), max(0, -y0)
        a1, b1 = min(w, side - x0), min(h, side - y0)
        src = s[b0:b1, a0:a1].astype(np.float32)
        dst = canvas[y0 + b0:y0 + b1, x0 + a0:x0 + a1]
        alpha = src[..., 3:] / 255
        under = dst[..., 3:] / 255
        out = alpha + under * (1 - alpha)
        dst[..., :3] = (src[..., :3] * alpha + dst[..., :3] * under * (1 - alpha)) / np.maximum(out, 1e-6)
        dst[..., 3:] = out * 255
    return canvas.clip(0, 255).astype(np.uint8)


def recolour(spr, hue, sat, val):
    """Shifts the cream canvas and pale wood of a sprite to another people's cloth."""
    hsv = cv2.cvtColor(spr[..., :3], cv2.COLOR_BGR2HSV).astype(np.float32)
    cloth = (hsv[..., 1] < 100) & (hsv[..., 2] > 140)
    hsv[..., 0][cloth] = hue
    hsv[..., 1][cloth] = sat
    hsv[..., 2][cloth] *= val
    out = spr.copy()
    out[..., :3] = cv2.cvtColor(hsv.clip(0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
    return out, cloth & (spr[..., 3] > 0)


def roofs(spr):
    """Blue-grey slate: the roofs that wear the owner's colour."""
    hsv = cv2.cvtColor(spr[..., :3], cv2.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    mask = ((h >= 100) & (h <= 140) & (s >= 28) & (s <= 170) & (v >= 55) & (v <= 215) & (spr[..., 3] > 128)).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)).astype(bool)


def save(name, spr, mask=None, side=256):
    h, w = spr.shape[:2]
    if max(h, w) > side:
        k = side / max(h, w)
        dim = (round(w * k), round(h * k))
        spr = cv2.resize(spr, dim, interpolation=cv2.INTER_AREA)
        if mask is not None:
            mask = cv2.resize(mask.astype(np.uint8) * 255, dim, interpolation=cv2.INTER_AREA) > 127
    cv2.imwrite(f"{OUT}{name}.webp", spr, [cv2.IMWRITE_WEBP_QUALITY, 88])
    if mask is None or mask.sum() < 40:
        return
    grey = cv2.cvtColor(spr[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32)
    grey = (grey * (215 / max(1, np.percentile(grey[mask], 70)))).clip(0, 255).astype(np.uint8)
    tint = np.dstack([grey, grey, grey, np.where(mask, spr[..., 3], 0).astype(np.uint8)])
    cv2.imwrite(f"{OUT}{name}-tint.webp", tint, [cv2.IMWRITE_WEBP_QUALITY, 88])


def slate(name, spr, side=256):
    save(name, spr, roofs(spr), side)


def stone_outposts():
    tower, ring, wall = el("mury-obronne", 5), el("mury-obronne", 2), el("mury-obronne", 0)
    fort = el("wojskowe", 3)
    slate("outpost-human-1", compose(256, [(el("oboz", 0), 70, 170, 90), (el("oboz", 4), 170, 190, 80), (el("domy-male", 0), 140, 96, 150)]))
    slate("outpost-human-2", el("wojskowe", 1))
    slate("outpost-human-3", el("wojskowe", 2))
    slate("outpost-human-4", fort)
    corners = [(tower, x, y, 74) for x in (44, 212) for y in (44, 212)]
    slate("outpost-human-5", compose(256, [(fort, 128, 128, 206), *corners]))
    walls = [(wall, 128, 22, 150), (wall, 22, 128, 150, 90), (wall, 234, 128, 150, 90), (wall, 92, 236, 66), (wall, 164, 236, 66)]
    slate("outpost-human-6", compose(256, [*walls, (fort, 128, 128, 190), *[(ring, x, y, 62) for x in (34, 222) for y in (34, 222)],
                                           *[(tower, x, y, 40) for x in (34, 222) for y in (34, 222)]]))


def dwarf_outposts():
    tower, ring, wall = el("mury-obronne", 5), el("mury-obronne", 2), el("mury-obronne", 0)

    def keep(cx, cy, w):
        return [(ring, cx, cy, w), (tower, cx, cy, int(w * .62))]

    def square(r):
        return [(wall, 128, 128 - r, 2 * r), (wall, 128 - r, 128, 2 * r, 90), (wall, 128 + r, 128, 2 * r, 90), (wall, 128, 128 + r, 2 * r)]

    def towers(r, w):
        return [p for x in (128 - r, 128 + r) for y in (128 - r, 128 + r) for p in keep(x, y, w)]

    levels = [
        [*keep(128, 128, 170)],
        [*keep(128, 112, 160), (el("domy-male", 2), 190, 196, 90)],
        [*square(84), *keep(128, 128, 120), *keep(44, 212, 66), *keep(212, 212, 66)],
        [*square(88), *keep(128, 128, 126), *towers(88, 66)],
        [*square(96), *keep(128, 128, 150), *towers(96, 62)],
        [*square(100), *keep(128, 116, 168), *towers(100, 62), *keep(128, 228, 56), *keep(28, 128, 56), *keep(228, 128, 56)],
    ]
    for i, parts in enumerate(levels):
        roof = [(tower, tower[..., 3] > 128)]
        save(f"outpost-dwarf-{i + 1}", compose(256, parts), marked(256, parts, roof))


def orc_outposts():
    pal = el("mury-obronne", 3)
    tents = [recolour(el("oboz", i), 3, 190, .55) for i in (0, 1, 2)]
    hall = tents[1][0]
    fire, rack, drying, shields = el("oboz", 4), el("oboz", 8), el("oboz", 3), el("oboz", 9)

    def square(r):
        # An open side to the south is the way in.
        return [(pal, 128, 128 - r, 2 * r), (pal, 128 - r, 128, 2 * r, 90), (pal, 128 + r, 128, 2 * r, 90),
                (pal, 128 - r * .62, 128 + r, int(r * .8)), (pal, 128 + r * .62, 128 + r, int(r * .8))]

    small, big = tents[0][0], tents[2][0]
    levels = [
        [(hall, 110, 110, 140), (fire, 190, 186, 92)],
        [(hall, 100, 96, 130), (small, 186, 110, 90), (fire, 140, 190, 90), (rack, 58, 186, 62)],
        [*square(100), (hall, 128, 96, 120), (small, 74, 158, 70), (small, 182, 158, 70), (fire, 128, 172, 58)],
        [*square(106), (big, 128, 90, 118), (small, 66, 130, 66), (small, 190, 130, 66), (fire, 128, 162, 60), (drying, 70, 192, 56), (rack, 186, 192, 48)],
        [*square(112), (big, 128, 86, 132), (hall, 62, 106, 74), (hall, 194, 106, 74), (small, 68, 180, 66), (small, 188, 180, 66), (fire, 128, 172, 66)],
        [*square(116), (pal, 128, 140, 130), (big, 128, 78, 142), (hall, 56, 90, 80), (hall, 200, 90, 80), (small, 56, 190, 66), (small, 200, 190, 66),
         (fire, 128, 188, 60), (shields, 98, 140, 38), (shields, 158, 140, 38)],
    ]
    for i, parts in enumerate(levels):
        save(f"outpost-orc-{i + 1}", compose(256, parts), marked(256, parts, tents))


def tauren_outposts():
    """Hide tents in a circle round the great fire and totems; only the chieftain's tent wears the colour."""
    hide = [recolour(el("oboz", i), 17, 110, .82) for i in (0, 1)]
    chief = recolour(el("oboz", 2), 17, 90, .9)
    small, round_, big = hide[0][0], hide[1][0], chief[0]
    fire, great, totem, drying, rack = el("oboz", 4), el("oboz", 6), el("oboz", 11), el("oboz", 3), el("oboz", 8)
    pal = el("mury-obronne", 3)

    def ring(n, r, w, spr):
        return [(spr, 128 + r * np.cos(a), 128 + r * np.sin(a), w) for a in (np.arange(n) / n * 6.2832 - 1.5708)]

    levels = [
        [(big, 100, 100, 120), (fire, 184, 178, 92)],
        [(big, 90, 86, 110), (round_, 190, 98, 96), (great, 134, 184, 104)],
        [(great, 128, 134, 92), (big, 128, 52, 100), *ring(4, 88, 74, round_)[1:], (totem, 62, 66, 40), (totem, 194, 66, 40)],
        [(great, 128, 134, 90), (big, 128, 52, 104), *ring(6, 90, 68, round_)[1:], (totem, 74, 56, 38), (totem, 182, 56, 38), (drying, 128, 190, 52)],
        [(great, 128, 134, 90), (big, 128, 50, 104), *ring(8, 96, 60, round_)[1:], *ring(4, 50, 34, totem)[1:], (rack, 128, 190, 46)],
        [(pal, 128, 6, 180), (pal, 6, 128, 180, 90), (pal, 250, 128, 180, 90), (great, 128, 136, 96), (big, 128, 56, 108),
         *ring(8, 92, 60, round_)[1:], *ring(6, 50, 34, totem)[1:], (small, 34, 34, 50), (small, 222, 34, 50)],
    ]
    for i, parts in enumerate(levels):
        save(f"outpost-tauren-{i + 1}", compose(256, parts), marked(256, parts, [chief]))


def marked(side, parts, keyed):
    """Where on the composed picture the marked parts of the keyed sprites show."""
    def white(spr):
        key = np.zeros_like(spr)
        key[..., 3] = spr[..., 3]
        for part, mask in keyed:
            if part is spr:
                key[..., 1][mask] = 255
        return key

    drawn = compose(side, [(white(p[0]), *p[1:]) for p in parts])
    return (drawn[..., 1] > 200) & (drawn[..., 2] < 60) & (drawn[..., 3] > 128)


def buildings():
    slate("food", el("cale-gospodarstwa", 0))
    slate("wood", el("rzemioslo", 1))
    slate("stone", el("rzemioslo", 8))
    slate("ore", compose(256, [(el("glazy", 0), 66, 74, 116), (el("domy-male", 6), 168, 96, 130), (el("narzedzia-i-prace", 12), 92, 188, 92), (el("skrzynie-beczki-worki", 0), 186, 200, 50)]))
    slate("alloys", el("rzemioslo", 0))
    slate("goods", el("rzemioslo", 4))
    save("gold", compose(256, [(el("stragany", 0), 78, 76, 112), (el("stragany", 1), 188, 90, 108), (el("stragany", 3), 126, 184, 116), (el("studnie-i-ozdoby", 2), 130, 118, 52)]))
    slate("research", el("swiatynie-i-urzedy", 3))
    slate("unity", el("swiatynie-i-urzedy", 0))
    slate("influence", el("swiatynie-i-urzedy", 2))
    slate("manpower", el("wojskowe", 0))
    save("mana", compose(256, [(el("mury-obronne", 2), 128, 128, 230), (el("studnie-i-ozdoby", 2), 128, 128, 130)]))


def works():
    tower, ring = el("mury-obronne", 5), el("mury-obronne", 2)
    slate("archer_tower", compose(200, [(el("mury-obronne", 3), 100, 172, 170), (tower, 100, 92, 134)]))
    save("ballista_bastion", compose(200, [(ring, 100, 100, 196), (el("narzedzia-i-prace", 2), 100, 100, 104)]))
    slate("arcane_spire", compose(200, [(ring, 100, 100, 190), (el("studnie-i-ozdoby", 8), 100, 100, 104)]))
    slate("muster_ground", compose(200, [(el("oboz", 8), 52, 70, 86), (el("oboz", 10), 148, 76, 86), (el("oboz", 11), 70, 152, 68), (el("oboz", 9), 142, 154, 84)]))
    save("toll_house", compose(200, [(el("domy-male", 1), 74, 76, 116), (el("bramy", 9), 100, 162, 190), (el("skrzynie-beczki-worki", 13), 166, 90, 44)]))
    slate("quartermaster", compose(200, [(el("domy-male", 4), 92, 76, 140), (el("oboz", 12), 60, 156, 90), (el("skrzynie-beczki-worki", 9), 150, 150, 68), (el("skrzynie-beczki-worki", 5), 168, 80, 50)]))
    save("wall", el("mury-obronne", 0))
    save("palisade", el("mury-obronne", 3))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    stone_outposts()
    dwarf_outposts()
    orc_outposts()
    tauren_outposts()
    buildings()
    works()
    print(len(os.listdir(OUT)), "files")
