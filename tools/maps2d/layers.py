"""
2D painted maps, step 3: cut a painted location map into the layers the game uses.

Input: the painting (Arek's image, 1536 x 1024) and the plan's meta.json (where the picture lies on
the world map and where each road leaves it). Output, into public/maps2d/<place>/:
  map.webp     the painting itself
  canopy.webp  only the tree crowns (transparent elsewhere): drawn ABOVE soldiers, so they hide under trees
  crowns.webp  the same crowns one by one in an atlas (place.json crowns: atlas frame + map position), each sways alone
  water.webp   only the water (transparent elsewhere), for ripples
  walk.png     quarter-size ground map: 0 blocked (houses, rock, water), 85 road, 170 open, 255 woods
  place.json   view, centre, and for every road end the path a column walks from the edge to the centre

The paths follow the painted roads (cheapest way over the ground map), so the picture's own roads
are used inside it; only their ends must match the plan (Arek, 2026-12-08).

  python3 tools/maps2d/layers.py <painting.png> <meta.json> <out dir>
Needs: numpy, opencv-python-headless, scikit-image.
"""
import json
import sys

import cv2
import numpy as np
from skimage.feature import peak_local_max
from skimage.graph import route_through_array
from skimage.segmentation import watershed


def classify(img):
    blur = cv2.GaussianBlur(img, (5, 5), 0)
    hsv = cv2.cvtColor(blur, cv2.COLOR_BGR2HSV).astype(np.float32)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))

    def clean(mask, close, open_, min_area):
        m = mask.astype(np.uint8)
        if close:
            m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, ell(close))
        if open_:
            m = cv2.morphologyEx(m, cv2.MORPH_OPEN, ell(open_))
        n, lab, st, _ = cv2.connectedComponentsWithStats(m)
        keep = np.zeros(n, bool)
        keep[1:] = st[1:, 4] > min_area
        return keep[lab]

    road = clean((h >= 10) & (h <= 24) & (s > 50) & (s < 150) & (v > 95), 5, 3, 120)
    water = clean((h >= 85) & (h <= 115) & (s > 80), 7, 5, 400)
    roof = clean((s < 70) & (v > 60) & (v < 170) & ~road, 3, 5, 80)
    # Tree crowns: green and either dark on average (woods) or busy (leaf texture), never smooth meadow.
    mean = cv2.blur(v, (11, 11))
    sd = np.sqrt(np.maximum(cv2.blur(v * v, (11, 11)) - mean * mean, 0))
    green = (h >= 24) & (h <= 55) & (s > 60)
    canopy = clean((green | (v < 60)) & ((cv2.blur(v, (15, 15)) < 92) | (sd > 24)) & ~road & ~water & ~roof, 9, 7, 250)
    return road, water, roof, canopy


def crowns_atlas(img, canopy, out):
    """Split the canopy into single tree crowns, and each crown into branches (wedges round its centre),
    and pack the pieces into one atlas: crowns sway as a whole and every branch bends on its own."""
    dist = cv2.distanceTransform(canopy.astype(np.uint8), cv2.DIST_L2, 5)
    peaks = peak_local_max(dist, min_distance=9, threshold_abs=4, labels=canopy.astype(np.uint8))
    markers = np.zeros(canopy.shape, np.int32)
    for i, (y, x) in enumerate(peaks, 1):
        markers[y, x] = i
    labels = watershed(-dist, markers, mask=canopy)
    alpha = (cv2.GaussianBlur(canopy.astype(np.float32), (3, 3), 0) * 255).astype(np.uint8)
    pieces = []
    rng = np.random.default_rng(3)
    for i in range(1, len(peaks) + 1):
        ys, xs = np.nonzero(labels == i)
        if len(xs) < 60:
            continue
        cy, cx = peaks[i - 1]
        # Branches: cut the crown into wedges round its centre; each wedge bends on its own.
        n = int(np.clip(len(xs) / 900, 2, 7))
        start = rng.uniform(0, 2 * np.pi)
        ang = (np.arctan2(ys - cy, xs - cx) - start) % (2 * np.pi)
        wedge = (ang / (2 * np.pi) * n).astype(int)
        for k in range(n):
            sel = wedge == k
            if sel.sum() < 20:
                continue
            bx, by = xs[sel], ys[sel]
            x0, x1, y0, y1 = max(bx.min() - 2, 0), min(bx.max() + 3, canopy.shape[1]), max(by.min() - 2, 0), min(by.max() + 3, canopy.shape[0])
            m = np.zeros((y1 - y0, x1 - x0), np.uint8)
            m[by - y0, bx - x0] = 1
            m = cv2.dilate(m, np.ones((3, 3), np.uint8)) > 0  # overlap a little: no seams
            rgba = np.dstack([img[y0:y1, x0:x1], np.where(m, alpha[y0:y1, x0:x1], 0)])
            pieces.append((int(x0), int(y0), rgba, float(dist[cy, cx]), i, [int(cx), int(cy)]))
    # Shelf packing, tallest first.
    pieces.sort(key=lambda p: -p[2].shape[0])
    W = 2048
    x = y = shelf = 0
    placed = []
    for px, py, rgba, r, crown, pivot in pieces:
        h, w = rgba.shape[:2]
        if x + w + 2 > W:
            x, y, shelf = 0, y + shelf + 2, 0
        placed.append((x, y, px, py, rgba, r, crown, pivot))
        x += w + 2
        shelf = max(shelf, h)
    H = y + shelf + 2
    atlas = np.zeros((H, W, 4), np.uint8)
    frames = []
    for ax, ay, px, py, rgba, r, crown, pivot in placed:
        h, w = rgba.shape[:2]
        atlas[ay:ay + h, ax:ax + w] = rgba
        frames.append({"a": [ax, ay, w, h], "at": [px, py], "r": round(r, 1), "c": crown, "p": pivot})
    cv2.imwrite(f"{out}/crowns.webp", atlas, [cv2.IMWRITE_WEBP_QUALITY, 86])
    return frames


def chimneys(img, roof, limit=16):
    """White chimney caps on roofs: small pale squares at a roof's edge. One per cluster, a handful in all."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(int)
    white = ((hsv[..., 2] > 160) & (hsv[..., 1] < 60)).astype(np.uint8)
    white = cv2.morphologyEx(white, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    near_roof = cv2.dilate(roof.astype(np.uint8), np.ones((7, 7), np.uint8))
    n, _, st, cen = cv2.connectedComponentsWithStats(white)
    pts = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        c = (int(cen[i][0]), int(cen[i][1]))
        if 8 <= a <= 160 and w <= 16 and h <= 16 and near_roof[c[1], c[0]] and all(np.hypot(c[0] - p[0], c[1] - p[1]) > 30 for p in pts):
            pts.append(c)
    rng = np.random.default_rng(7)
    rng.shuffle(pts)
    return [list(p) for p in pts[:limit]]


def main(src, meta_path, out):
    img = cv2.imread(src)
    H, W = img.shape[:2]
    meta = json.load(open(meta_path))
    x0, y0, vw, vh = meta["view"]
    to_px = lambda p: [(p[0] - x0) / vw * W, (p[1] - y0) / vh * H]
    road, water, roof, canopy = classify(img)

    # Ground map at half size for path finding, quarter size for the game.
    cost = np.full((H, W), 4.0)
    cost[canopy] = 9.0
    cost[road] = 1.0
    blocked = roof | water
    cost[blocked] = 1e6
    small = cv2.resize(cost, (W // 2, H // 2), interpolation=cv2.INTER_NEAREST)

    def nearest_road(p, radius=60):
        x, y = int(round(min(max(p[0], 0), W - 1))), int(round(min(max(p[1], 0), H - 1)))
        ys, xs = np.nonzero(road[max(0, y - radius):y + radius, max(0, x - radius):x + radius])
        if not len(xs):
            return [x, y]
        d = (xs + max(0, x - radius) - x) ** 2 + (ys + max(0, y - radius) - y) ** 2
        i = int(np.argmin(d))
        return [int(xs[i] + max(0, x - radius)), int(ys[i] + max(0, y - radius))]

    centre = nearest_road([W / 2, H / 2], 120)
    routes = []
    for e in meta["exits"]:
        start = nearest_road(to_px(e["at"]), 90)
        path, _ = route_through_array(small, (start[1] // 2, start[0] // 2), (centre[1] // 2, centre[0] // 2), fully_connected=True, geometric=True)
        pts = np.array([[c * 2, r * 2] for r, c in path], np.int32).reshape(-1, 1, 2)
        simple = cv2.approxPolyDP(pts, 2.5, False).reshape(-1, 2).tolist()
        # Let the column walk in from just outside the frame.
        sx, sy = simple[0]
        edge = min((sx, "l"), (W - sx, "r"), (sy, "t"), (H - sy, "b"))[1]
        outside = {"l": [-30, sy], "r": [W + 30, sy], "t": [sx, -30], "b": [sx, H + 30]}[edge]
        routes.append({"to": e["to"], "toId": e["toId"], "kind": e["kind"], "exit": simple[0], "path": [outside] + simple})

    # Layers.
    alpha = cv2.GaussianBlur(canopy.astype(np.float32), (5, 5), 0)
    rgba = np.dstack([img, (alpha * 255).astype(np.uint8)])
    cv2.imwrite(f"{out}/canopy.webp", rgba, [cv2.IMWRITE_WEBP_QUALITY, 86])
    cv2.imwrite(f"{out}/map.webp", img, [cv2.IMWRITE_WEBP_QUALITY, 88])
    wa = cv2.GaussianBlur(water.astype(np.float32), (9, 9), 0)
    cv2.imwrite(f"{out}/water.webp", np.dstack([img, (wa * 255).astype(np.uint8)]), [cv2.IMWRITE_WEBP_QUALITY, 86])
    walk = np.full((H, W), 170, np.uint8)
    walk[canopy] = 255
    walk[road] = 85
    walk[blocked] = 0
    cv2.imwrite(f"{out}/walk.png", cv2.resize(walk, (W // 4, H // 4), interpolation=cv2.INTER_NEAREST))
    crowns = crowns_atlas(img, canopy, out)
    # Effects: chimney smoke found on the roofs, plus hand-placed ones (fx.json next to the painting:
    # {"smoke": [[x, y]], "fire": [[x, y]], "fountain": [[x, y]]}, picture pixels).
    smoke = [p for p in chimneys(img, roof, 40) if np.hypot(p[0] - centre[0], p[1] - centre[1]) < W * 0.28][:16]
    fx = {"smoke": smoke, "fire": [], "fountain": []}
    try:
        extra = json.load(open(src.rsplit("/", 1)[0] + "/fx.json"))
        for k, v in extra.items():
            fx[k] = fx.get(k, []) + v
    except FileNotFoundError:
        pass
    place = {"place": meta["place"], "region": meta["region"], "view": meta["view"], "px": [W, H], "centre": centre, "routes": routes, "crowns": crowns, "fx": fx}
    json.dump(place, open(f"{out}/place.json", "w"), indent=1)
    # The game opens only places listed in maps2d/index.json.
    index_path = f"{out}/../index.json"
    try:
        index = json.load(open(index_path))
    except FileNotFoundError:
        index = []
    if meta["place"] not in index:
        json.dump(sorted(index + [meta["place"]]), open(index_path, "w"))
    print(f"{meta['place']}: {len(routes)} routes, {len(crowns)} crowns, {len(fx['smoke'])} chimneys, road {road.mean():.0%}, canopy {canopy.mean():.0%}, roofs {roof.mean():.0%}, water {water.mean():.0%}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
