"""Cuts Arek's element sheets (magenta background) and ground textures into one pickle for the map
generator: python3 tools/mapgen/kit.py <out.pkl>"""
import glob
import os
import pickle
import re
import sys

import cv2
import numpy as np

ART = os.path.join(os.path.dirname(__file__), "../../art-inbox/")
DOC = os.path.join(os.path.dirname(__file__), "../../docs/grafiki/20-elementy-map.md")
# Sheets added after the first list; their grids.
LATER = {"segmenty-lupek": 3, "segmenty-strzecha": 3, "skromne-chaty": 4, "westfall-domy": 3,
         "westfall-pola": 4, "duskwood-domy": 3, "duskwood-detale": 4}


def cut(path, n):
    im = cv2.imread(path).astype(np.float32)
    height = im.shape[0]
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    mag = np.minimum(r, b) - g
    alpha = np.clip(1 - (mag - 70) / 110, 0, 1)
    alpha[(r > 200) & (b > 200) & (g < 70)] = 0
    near = cv2.dilate((alpha < .5).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    spill = np.where(near, np.clip(mag - 8, 0, None), 0)
    im[..., 0] -= spill
    im[..., 2] -= spill
    rgba = np.dstack([np.clip(im, 0, 255), alpha * 255]).astype(np.uint8)
    step = height / n
    count, lab, st, cen = cv2.connectedComponentsWithStats((alpha > .35).astype(np.uint8))
    # Each component belongs to the tile holding its centroid, so overhangs are not cut off.
    owner = [(min(int(cen[i][1] / step), n - 1), min(int(cen[i][0] / step), n - 1)) for i in range(count)]
    out = []
    for ty in range(n):
        for tx in range(n):
            ids = [i for i in range(1, count) if owner[i] == (ty, tx) and st[i, 4] > 25]
            x0, y0 = min(st[i, 0] for i in ids), min(st[i, 1] for i in ids)
            x1 = max(st[i, 0] + st[i, 2] for i in ids)
            y1 = max(st[i, 1] + st[i, 3] for i in ids)
            keep = cv2.dilate(np.isin(lab[y0:y1, x0:x1], ids).astype(np.uint8), np.ones((3, 3), np.uint8))
            s = rgba[y0:y1, x0:x1].copy()
            s[..., 3] = s[..., 3] * keep
            out.append(cv2.copyMakeBorder(s, 2, 2, 2, 2, cv2.BORDER_CONSTANT))
    return out


def main(out):
    grids = {m[1]: int(m[2]) for m in re.finditer(r"### element-(.+?)\.png\n\nSiatka (\d) x", open(DOC).read())}
    grids.update(LATER)
    kit = {name: cut(f"{ART}arkusze/element-{name}.png", n) for name, n in grids.items()}
    tex = {os.path.basename(f)[9:-4]: cv2.imread(f) for f in glob.glob(f"{ART}20-elementy-map/*.png")}
    icons = {}
    for f in glob.glob(f"{ART}22-ikony/*.png"):
        a = cv2.imread(f).astype(np.float32)
        m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
        alpha = np.clip((190 - m) / 140, 0, 1)
        spill = np.where(alpha < 1, np.maximum(m, 0), 0)
        a[..., 0] -= spill
        a[..., 2] -= spill
        spr = np.dstack([a.clip(0, 255), alpha * 255]).astype(np.uint8)
        ys, xs = np.nonzero(spr[..., 3] > 60)
        icons[os.path.basename(f)[:-4]] = spr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
    with open(out, "wb") as handle:
        pickle.dump((kit, tex, icons), handle)
    print(len(kit), "sheets,", sum(map(len, kit.values())), "elements,", len(tex), "textures,", len(icons), "icons")


if __name__ == "__main__":
    main(sys.argv[1])
