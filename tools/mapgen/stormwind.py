"""Paints Stormwind City as one metropolis: walled districts parted by canals, the Keep and the
mountains behind, the harbour on the western sea and the Valley of Heroes before the main gate.

    python3 tools/mapgen/stormwind.py kit.pkl world.json public/maps2d

The layout follows the city as the game of Warcraft draws it: Trade District inside the gate, Old Town
to its east, the Mage Quarter to the south-west, Cathedral Square north of the middle, the Park in the
west, the Dwarven District in the north, the Keep in the north-east, the Stockade among the canals.
"""
import json
import sys

import cv2
import numpy as np

import generate as G
import paint as P
from paint import H, K, OH, OW, W, ell, line_mask, noise, road_line

WALL = [(430, 160), (720, 92), (1150, 72), (1500, 84), (1730, 120), (1815, 320), (1812, 780), (1760, 950),
        (1640, 1070), (1300, 1128), (900, 1140), (560, 1100), (440, 940), (392, 700), (392, 330)]
DISTRICTS = {
    "keep": [(1442, 130), (1690, 138), (1768, 310), (1760, 472), (1442, 472)],
    "dwarven": [(1032, 118), (1390, 118), (1390, 472), (1032, 472)],
    "cathedral": [(642, 140), (982, 122), (982, 540), (642, 540)],
    "park": [(452, 205), (592, 172), (592, 565), (692, 610), (692, 762), (442, 762), (436, 360)],
    "trade": [(1142, 742), (1520, 742), (1520, 1052), (1290, 1078), (1142, 1080)],
    "oldtown": [(1442, 522), (1762, 522), (1756, 890), (1622, 1012), (1570, 1028), (1570, 692), (1442, 692)],
    "mage": [(498, 812), (962, 812), (962, 1090), (590, 1056), (478, 900)],
    "centre": [(742, 592), (982, 592), (1032, 522), (1390, 522), (1390, 692), (1092, 692), (1092, 1084), (1012, 1090), (1012, 762), (742, 762)],
}
HUBS = {"keep": (1600, 320), "dwarven": (1212, 300), "cathedral": (812, 392), "park": (548, 500), "trade": (1318, 892),
        "oldtown": (1650, 735), "mage": (722, 950), "centre": (1052, 642)}
ANGLES = {"keep": 0, "dwarven": 0, "cathedral": 0, "park": 0, "trade": 0, "oldtown": 6, "mage": -8, "centre": 0}
# Canal bridges: two districts, the middle of the bridge, and the way it runs.
BRIDGES = [("cathedral", "dwarven", (1007, 300), (1, 0)), ("dwarven", "keep", (1416, 300), (1, 0)),
           ("cathedral", "centre", (850, 566), (0, 1)), ("dwarven", "centre", (1200, 497), (0, 1)),
           ("keep", "oldtown", (1600, 497), (0, 1)), ("centre", "oldtown", (1416, 608), (1, 0)),
           ("centre", "trade", (1117, 905), (1, 0)), ("oldtown", "trade", (1545, 862), (1, 0)),
           ("centre", "mage", (880, 787), (0, 1)), ("mage", "centre", (987, 940), (1, 0)),
           ("park", "cathedral", (617, 350), (1, 0)), ("park", "centre", (717, 678), (1, 0)),
           ("park", "mage", (570, 787), (0, 1))]
# Gates in the outer wall, and for every way out of the picture the road from a district to it.
GATES = {"main": (1452, 1100), "west": (600, 1104), "north": (636, 115), "north_east": (1262, 76), "harbour": (392, 440), "south": (900, 1140)}


def poly_mask(pts):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 1)
    return m


class City(G.Scene):

    def lay_out(s):
        s.city = poly_mask(WALL)
        s.district = {n: poly_mask(p) for n, p in DISTRICTS.items()}
        inside = np.zeros((H, W), np.uint8)
        dist = []
        for m in s.district.values():
            inside |= m
            dist.append(cv2.distanceTransform(1 - m, cv2.DIST_L2, 5))
        two = np.partition(np.stack(dist), 1, axis=0)[1]
        s.canal = ((inside == 0) & (two < 54) & (s.city > 0)).astype(np.uint8)
        s.canal = cv2.morphologyEx(s.canal, cv2.MORPH_OPEN, ell(9))
        s.built = inside
        s.C = np.array(HUBS["centre"], float)

        # The sea along the west, with a ragged coast below the harbour quay.
        sea = np.zeros((H, W), np.uint8)
        edge = [(0, 0)] + [(232 + 26 * np.sin(y / 130) + (noise_1d(y) * 22 if y > 720 or y < 140 else -6), y) for y in range(0, H + 1, 40)] + [(0, H)]
        cv2.fillPoly(sea, [np.array(edge, np.int32)], 1)
        # The moat before the main gate, under the Valley of Heroes.
        moat = np.zeros((H, W), np.uint8)
        cv2.polylines(moat, [np.array([(1150, 1330), (1210, 1240), (1330, 1192), (1500, 1178), (1680, 1112), (1830, 990), (1960, 900)], np.int32)], False, 1, 58)
        s.sea, s.moat_water = sea, moat
        s.water = sea | moat | s.canal

        # Mountains behind the city.
        rock = np.zeros((H, W), np.uint8)
        cv2.fillPoly(rock, [np.array([(250, -10), (1950, -10), (1950, 830), (1850, 760), (1858, 300), (1752, 90), (1400, 46), (1100, 36), (760, 52), (430, 118), (290, 130)], np.int32)], 1)
        s.rock = (rock & (s.city == 0) & (sea == 0)).astype(np.uint8)

    # ---------- streets ----------
    def streets(s):
        rng = s.rng
        s.main, s.lanes, decks = [], [], []
        for a, b, at, d in BRIDGES:
            at, d = np.array(at, float), np.array(d, float)
            ends = [at - d * 44, at + d * 44]
            decks.append(np.linspace(ends[0], ends[1], 14))
            for end in ends:
                name = min((a, b), key=lambda n: np.linalg.norm(end - HUBS[n]))
                step = end + (end - at) / np.linalg.norm(end - at) * 30
                s.main.append(np.r_[np.linspace(end, step, 5), road_line(rng, step, HUBS[name], 4)])
        s.decks = np.zeros((H, W), np.uint8)
        s.deck_runs = decks
        for run in decks:
            cv2.polylines(s.decks, [np.round(run).astype(np.int32)], False, 1, 30)
        hubs = HUBS
        # Inside the gates.
        for hub, gate in (("trade", "main"), ("mage", "west"), ("dwarven", "north_east"), ("park", "harbour"), ("centre", "south")):
            g = GATES[gate]
            if gate == "south":
                continue
            s.main.append(road_line(rng, hubs[hub], g, 5))
        # From the north gate the street passes west of the cathedral.
        for a, b in (((636, 115), (668, 170)), ((668, 170), (676, 330)), ((676, 330), (700, 396))):
            s.main.append(road_line(rng, np.array(a, float), np.array(b, float), 2))
        # A ring round each square.
        for name, r in (("trade", 92), ("cathedral", 132), ("mage", 92), ("keep", 0), ("dwarven", 74), ("oldtown", 60)):
            if r:
                t = np.linspace(0, 6.2832, 60)
                ring = np.stack([HUBS[name][0] + np.cos(t) * r, HUBS[name][1] + np.sin(t) * r * .82], 1)
                s.main.append(ring)
        # Roads outside the walls, from the picture's edge to a gate.
        x0, y0 = s.info["view"][:2]
        s.ways = []
        for e in s.info["exits"]:
            p = s.px(e["at"])
            if p[0] < 40:                       # the western road starts at the harbour
                e["at"] = [x0 + 316 / G.SCALE, y0 + H / G.SCALE]
                way = [(316, H + 40), (318, 1150), (296, 960), (330, 760), (340, 440), GATES["harbour"]]
            elif p[1] < 40:
                way = [(p[0], -40), (p[0] + 8, 34), GATES["north"] if p[0] < 900 else GATES["north_east"]]
            elif p[0] > 1500:
                way = [(p[0] + 30, H + 40), (1668, 1232), (1590, 1186), (1500, 1140), GATES["main"]]
            elif p[0] > 500:
                way = [(p[0], H + 40), (612, 1196), GATES["west"]]
            else:
                way = [(p[0], H + 40), (p[0] + 40, 1186), (520, 1170), (612, 1196), GATES["west"]]
            line = np.concatenate([road_line(rng, np.array(a, float), np.array(b, float), 5) for a, b in zip(way[:-1], way[1:])])
            s.ways.append(line)
        s.lines = s.main + s.ways
        road = np.zeros((H, W), np.uint8)
        road |= (line_mask(s.main, 18) > 100).astype(np.uint8)
        road |= (line_mask(s.ways, 12) > 100).astype(np.uint8)
        s.road = road
        s.rdist = cv2.distanceTransform(1 - road, cv2.DIST_L2, 5)
        s.wd = cv2.distanceTransform(1 - s.water, cv2.DIST_L2, 3)

    # ---------- ground ----------
    def paving(s):
        rng, M = s.rng, s.M
        # Passes through the mountains for the roads.
        s.rock[s.rdist < 30] = 0
        M.img = G.tex("trawa-soczysta", 760).copy()
        P.paint(M.img, G.tex("trawa-kwietna", 720, (100, 300)), P.up(np.clip((noise(rng, 80) - .55) * 3, 0, 1)))
        P.paint(M.img, G.tex("skala", 620), P.up(cv2.GaussianBlur(s.rock.astype(np.float32), (0, 0), 16) * np.clip(.5 + (noise(rng, 55) - .5) * 1.5, .15, .85)) * .8)
        grey = lambda t, mix, gain: np.clip((t * (1 - mix) + (t @ np.array([.11, .59, .30], np.float32))[..., None] * mix) * gain, 0, 255).astype(np.uint8)
        s.cobble = grey(G.tex("bruk-okragly", 420).astype(np.float32), .72, 1.0)
        s.slabs = grey(G.tex("bruk-plyty", 420, (60, 20)).astype(np.float32), .7, 1.08)
        paved = np.zeros((H, W), np.uint8)
        for name, m in s.district.items():
            if name not in ("park",):
                paved |= m
        P.paint(M.img, s.cobble, P.up(paved.astype(np.float32)))
        # The strip under the walls is trodden earth.
        strip = ((s.city > 0) & (s.built == 0) & (s.canal == 0) & (cv2.erode(s.city, ell(61)) == 0)).astype(np.float32)
        P.paint(M.img, G.tex("podworko", 520), P.up(cv2.GaussianBlur(strip, (0, 0), 8)) * .7)
        # Dwarven soot.
        P.paint(M.img, G.tex("droga-blotnista", 620), P.up(cv2.GaussianBlur(s.district["dwarven"].astype(np.float32), (0, 0), 20) * np.clip((noise(rng, 40) - .35) * 2, 0, 1)) * .55)
        P.paint(M.img, (s.cobble * .55).astype(np.uint8), P.up((line_mask(s.main, 23) / 255.0).astype(np.float32)) * P.up(s.built.astype(np.float32)))
        light = np.clip(s.slabs.astype(np.float32) * np.array([1.06, 1.14, 1.2], np.float32), 0, 255).astype(np.uint8)
        P.paint(M.img, light, P.up((line_mask(s.main, 17) / 255.0).astype(np.float32)))
        P.paint(M.img, G.tex("droga-ubita", 640), P.up(cv2.GaussianBlur((line_mask(s.ways, 12) / 255.0).astype(np.float32), (0, 0), 1.2) * (1 - s.city.astype(np.float32))))
        P.paint(M.img, s.slabs, P.up((line_mask(s.ways, 16) / 255.0).astype(np.float32) * s.city))
        M.occ[s.rdist < 6] = 1
        M.occ[s.water > 0] = 1
        M.occ[s.rock > 0] = 1
        M.block[s.rock > 0] = 1

    def square(s, x, y, rx, ry, grass=False):
        m = np.zeros((H, W), np.uint8)
        cv2.ellipse(m, (int(x), int(y)), (int(rx), int(ry)), 0, 0, 360, 1, -1)
        m &= (s.water == 0).astype(np.uint8)
        P.paint(s.M.img, G.tex("trawa-soczysta", 760) if grass else s.slabs, P.up(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)))
        rim = cv2.morphologyEx(m, cv2.MORPH_GRADIENT, ell(5))
        P.paint(s.M.img, np.full_like(s.M.img, (112, 124, 134)), P.up(rim.astype(np.float32)) * .75)
        s.M.occ[m > 0] = 1
        return m

    def waters(s):
        rng, M = s.rng, s.M
        wsh = cv2.GaussianBlur(P.up(s.water.astype(np.float32)), (0, 0), 2)
        shore = cv2.GaussianBlur(P.up(cv2.dilate(s.sea | s.moat_water, ell(17)).astype(np.float32)), (0, 0), 6)
        P.paint(M.img, G.tex("piasek", 520), np.clip(shore * 1.1 - .05, 0, 1) * .85 * (1 - P.up(s.city.astype(np.float32))))
        P.paint(M.img, G.tex("woda-plytka", 900), np.clip((wsh - .5) * 3 + .5, 0, 1))
        depth = P.up(np.clip((cv2.distanceTransform(s.water, cv2.DIST_L2, 5) - 6) / 22, 0, 1))
        P.paint(M.img, G.tex("woda-gleboka", 900), cv2.GaussianBlur(depth, (0, 0), 7) * .92)
        M.block |= s.water
        # Canal banks: a shadow below the quay, then dressed stone.
        big = cv2.resize(s.canal, (OW, OH), interpolation=cv2.INTER_NEAREST)
        cs, _ = cv2.findContours(big, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        cs = [cv2.approxPolyDP(c, 3, True) for c in cs]
        shade = np.zeros((OH, OW), np.uint8)
        cv2.drawContours(shade, cs, -1, 255, 15 * K, cv2.LINE_AA)
        a = cv2.GaussianBlur(shade, (0, 0), 3 * K).astype(np.float32) / 255 * (big > 0)
        for y in range(0, OH, 512):
            M.img[y:y + 512] = (M.img[y:y + 512] * (1 - .5 * a[y:y + 512])[..., None]).astype(np.uint8)
        cv2.drawContours(M.img, cs, -1, (70, 78, 88), 9 * K, cv2.LINE_AA)
        cv2.drawContours(M.img, cs, -1, (150, 162, 172), 6 * K, cv2.LINE_AA)
        for c in cs:
            pts = c[:, 0].astype(float)
            for p, q in zip(pts, np.roll(pts, -1, axis=0)):
                d = np.linalg.norm(q - p)
                if d < 2:
                    continue
                t = (q - p) / d
                n = np.array([-t[1], t[0]]) * 3 * K
                for at in np.arange(6 * K, d, 11 * K):
                    c_ = p + t * at
                    cv2.line(M.img, tuple((c_ - n).astype(int)), tuple((c_ + n).astype(int)), (96, 106, 116), K, cv2.LINE_AA)
        for run in s.deck_runs:
            s.deck(run, 26, stone=True)
        M.block[s.decks > 0] = 0
        # The moat is crossed by the Valley of Heroes and by the western road.
        for way in s.ways:
            pts = np.clip(np.round(way).astype(int), 0, [W - 1, H - 1])
            wet = np.nonzero(s.moat_water[pts[:, 1], pts[:, 0]])[0]
            if len(wet):
                run = way[max(wet[0] - 4, 0):wet[-1] + 5]
                cv2.polylines(s.decks, [np.round(run).astype(np.int32)], False, 1, 30)
                s.deck(run, 24, stone=True)
        M.block[s.decks > 0] = 0

    # ---------- walls ----------
    def walls(s):
        rng, M = s.rng, s.M
        openings = [np.array(g, float) for n, g in GATES.items() if n != "south"]
        pts = np.array(WALL + WALL[:1], float)
        mask = np.zeros((H, W), np.uint8)
        runs = []
        for a, b in zip(pts[:-1], pts[1:]):
            L = np.linalg.norm(b - a)
            t = np.linspace(0, 1, int(L / 3) + 2)
            line = a + (b - a) * t[:, None]
            keep = np.all([np.linalg.norm(line - o, axis=1) > 38 for o in openings], axis=0)
            run = []
            for p, k in zip(line, keep):
                if k:
                    run.append(p)
                elif run:
                    runs.append(np.array(run)); run = []
            if run:
                runs.append(np.array(run))
        big = [np.round(r * K).astype(np.int32) for r in runs if len(r) > 1]
        shadow = np.zeros((OH, OW), np.uint8)
        cv2.polylines(shadow, [r + [9 * K, 11 * K] for r in big], False, 255, 22 * K, cv2.LINE_AA)
        a = cv2.GaussianBlur(shadow, (0, 0), 3 * K).astype(np.float32) / 255
        for y in range(0, OH, 512):
            M.img[y:y + 512] = (M.img[y:y + 512] * (1 - .48 * a[y:y + 512])[..., None]).astype(np.uint8)
        cv2.polylines(M.img, big, False, (58, 66, 76), 24 * K, cv2.LINE_AA)
        cv2.polylines(M.img, big, False, (140, 152, 162), 19 * K, cv2.LINE_AA)
        cv2.polylines(M.img, big, False, (112, 124, 136), 9 * K, cv2.LINE_AA)
        for r in runs:
            if len(r) < 2:
                continue
            for i in range(1, len(r), 4):
                t = r[min(i + 1, len(r) - 1)] - r[i - 1]
                t /= max(np.linalg.norm(t), 1e-3)
                n = np.array([-t[1], t[0]])
                for side in (-1, 1):
                    c = r[i] + n * side * 9.5
                    box = np.array([c - t * 3 - n * 2.6, c + t * 3 - n * 2.6, c + t * 3 + n * 2.6, c - t * 3 + n * 2.6])
                    cv2.fillPoly(M.img, [np.round(box * K).astype(np.int32)], (170, 182, 192), cv2.LINE_AA)
                    cv2.polylines(M.img, [np.round(box * K).astype(np.int32)], True, (66, 74, 84), K, cv2.LINE_AA)
            cv2.polylines(mask, [np.round(r).astype(np.int32)], False, 1, 24)
        M.occ[cv2.dilate(mask, ell(5)) > 0] = 1
        M.block[mask > 0] = 1
        tower = s.kit["mury-obronne"][2]
        for x, y in WALL:
            if all(np.hypot(x - o[0], y - o[1]) > 95 for o in openings):
                s.put(tower, x, y, 56, shadow=.5, lift=8, block=True, force=True)
        for name, g in GATES.items():
            if name == "south":
                continue
            g = np.array(g, float)
            a, b = min(zip(pts[:-1], pts[1:]), key=lambda e: seg_dist(g, *e))
            t = (b - a) / np.linalg.norm(b - a)
            for side in (-1, 1):
                p = g + t * side * (58 if name == "main" else 46)
                s.put(tower, p[0], p[1], 70 if name == "main" else 52, shadow=.5, lift=9, block=True, force=True)

    # ---------- landmarks ----------
    def stand(s, spr, x, y, size, angle=0, **kw):
        kw.setdefault("shadow", .5)
        kw.setdefault("lift", 6)
        s.put(spr, x, y, size, angle=angle, block=True, force=True, **kw)

    def landmarks(s):
        rng, kit, M = s.rng, s.kit, s.M
        temple, war, craft = kit["swiatynie-i-urzedy"], kit["wojskowe"], kit["rzemioslo"]
        tower, wall = kit["mury-obronne"][2], kit["mury-obronne"][0]
        # Stormwind Keep: the palace with its wings and towers round a paved court, gardens before it.
        s.square(1600, 318, 118, 104)
        s.stand(temple[2], 1602, 222, 168, lift=10)
        s.stand(war[3], 1602, 356, 122, lift=8)
        for x, y in ((1500, 180), (1704, 184), (1498, 420), (1712, 420)):
            s.stand(tower, x, y, 58, lift=10)
        for x, y in ((1512, 270), (1694, 272)):
            s.stand(war[2], x, y, 74)
        for x, y in ((1560, 428), (1644, 428)):
            s.put(kit["drobne-miejskie"][9], x, y, 24, shadow=.45, lift=3, force=True)
        # Cathedral of Light on its square, the fountain in front and the graves behind.
        s.square(812, 392, 124, 102)
        s.stand(temple[1], 812, 262, 230, angle=90, lift=12)
        s.stand(temple[0], 700, 440, 92)
        s.stand(temple[3], 926, 442, 92)
        s.stand(kit["studnie-i-ozdoby"][2], 812, 420, 54, lift=3)
        s.fountains.append((812, 420, 15))
        for x in (678, 704, 730, 900, 926, 952):
            for y in (178, 204, 230):
                s.put(kit["drobne-miejskie"][11 if rng.random() < .7 else 12], x + rng.uniform(-3, 3), y, 14, shadow=.45, lift=1.5, force=True)
        M.occ[160:250, 660:970] = 1
        # Trade District: the market, the bank and the inns.
        s.square(1318, 892, 80, 66)
        s.stand(kit["studnie-i-ozdoby"][2], 1318, 892, 40, lift=3)
        s.fountains.append((1318, 892, 11))
        stalls = s.bag("stragany")
        for k in range(10):
            a = k / 10 * 6.283 + .3
            s.put(stalls(), 1318 + np.cos(a) * 56, 892 + np.sin(a) * 46, 27, shadow=.5, lift=3, force=True, block=True)
        s.stand(temple[3], 1214, 800, 108)
        s.stand(kit["karczmy"][0], 1432, 804, 96)
        s.stand(kit["karczmy"][2], 1222, 996, 96)
        s.stand(kit["karczmy"][1], 1428, 988, 86)
        # Old Town: barracks and the yard where recruits drill.
        s.square(1650, 735, 46, 40)
        s.stand(war[0], 1690, 598, 112)
        s.stand(kit["karczmy"][1], 1540, 604, 84)
        s.stand(war[1], 1684, 882, 92)
        for dx, dy in ((-22, -8), (12, 6), (26, -14), (-6, 18)):
            s.put(kit["oboz"][8], 1650 + dx, 735 + dy, 17, shadow=.4, lift=2, force=True)
        # Mage Quarter: the tower on its green mound.
        s.square(722, 950, 76, 62, grass=True)
        s.stand(s.icons["s_tower_of_azora"], 722, 938, 132, lift=14)
        s.stand(temple[0], 560, 880, 84)
        # Dwarven District: forges, kilns and foundries.
        s.square(1212, 300, 56, 48)
        spots = [(1088, 176), (1180, 170), (1326, 180), (1086, 270), (1330, 262), (1092, 408), (1180, 420), (1324, 410), (1262, 176), (1270, 424)]
        for i, (x, y) in enumerate(spots):
            s.stand(craft[(0, 5, 6, 3, 8, 0, 7, 1, 5, 0)[i]], x, y, 78)
            if i % 2 == 0:
                s.fires.append((x + 18, y + 16, .5))
            s.chimneys.append((x + 8, y - 14))
        s.stand(craft[0], 1212, 290, 92)
        s.chimneys += [(1200, 262), (1228, 268)]
        hedge = kit["murki-i-zywoploty"][5]
        for x, y in ((726, 362), (898, 362), (726, 470), (898, 470)):
            s.put(hedge, x, y, 46, shadow=.4, lift=2, force=True, block=True)
            s.put(s.one("liscaste"), x, y - 24, 30, shadow=.45, lift=5, canopy=True, force=True)
        for x, y in ((1196, 292), (1232, 316)):
            s.put(kit["drobne-miejskie"][3], x, y, 20, shadow=.4, lift=2, force=True, block=True)
            s.fires.append((x, y, .9))
        # The Stockade, a squat fort among the canals.
        s.stand(war[1], 862, 676, 118, lift=10)
        for x, y in ((798, 626), (928, 626), (798, 728), (928, 728)):
            s.stand(tower, x, y, 34)
        s.square(1052, 642, 34, 30)
        s.put(kit["studnie-i-ozdoby"][4], 1052, 642, 42, shadow=.5, lift=4, force=True, block=True)
        # The Park: a pond, a ring of stones and great trees.
        pond = np.zeros((H, W), np.uint8)
        cv2.ellipse(pond, (512, 250), (44, 50), 20, 0, 360, 1, -1)
        wob = [(g + (noise(rng, 16) - .5) * 26).astype(np.float32) for g in (s.xx, s.yy)]
        pond = cv2.remap(pond, wob[0], wob[1], cv2.INTER_NEAREST)
        wsh = cv2.GaussianBlur(P.up(pond.astype(np.float32)), (0, 0), 3)
        P.paint(M.img, G.tex("piasek", 520), np.clip(cv2.GaussianBlur(P.up(cv2.dilate(pond, ell(13)).astype(np.float32)), (0, 0), 4), 0, 1) * .7)
        P.paint(M.img, G.tex("woda-plytka", 900), np.clip((wsh - .5) * 3 + .5, 0, 1))
        s.water |= pond
        M.occ[pond > 0] = 1
        M.block |= pond
        cs, _ = cv2.findContours(pond, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        for x, y in cs[0][::9, 0]:
            M.stamp(s.one("rosliny-wodne", 0, 1, 2, 8, 9, 10), x, y, rng.uniform(11, 18), angle=rng.uniform(0, 360), shadow=.3, lift=1.5)
        for _ in range(7):
            M.stamp(s.one("rosliny-wodne", 3, 4, 5, 6), 512 + rng.uniform(-24, 24), 250 + rng.uniform(-30, 30), rng.uniform(10, 15), angle=rng.uniform(0, 360), shadow=.2, lift=1)
        s.square(560, 648, 56, 48)
        s.put(kit["studnie-i-ozdoby"][8], 560, 648, 44, shadow=.45, lift=4, force=True, block=True)
        for k in range(8):
            a = k / 8 * 6.283
            s.put(kit["studnie-i-ozdoby"][5], 560 + np.cos(a) * 44, 648 + np.sin(a) * 37, 15, shadow=.5, lift=3, force=True, block=True)
        trees = s.bag("deby", "owocowe-i-kwitnace")
        n = 0
        ys, xs = np.nonzero(s.district["park"])
        for i in rng.permutation(len(ys))[:4000]:
            if n >= 46:
                break
            if s.put(trees(), xs[i], ys[i], rng.uniform(30, 44), angle=rng.uniform(0, 360), shadow=.45, lift=6, canopy=True, tol=.12):
                n += 1
        green = s.bag("krzewy", "trawy-i-kwiaty")
        for i in rng.permutation(len(ys))[:900]:
            s.put(green(), xs[i], ys[i], rng.uniform(8, 13), angle=rng.uniform(0, 360), shadow=.2, lift=1, tol=.02)

    def harbour(s):
        rng, kit, M = s.rng, s.kit, s.M
        quay = poly_mask([(236, 232), (352, 226), (372, 270), (366, 360), (376, 470), (362, 560), (374, 650), (344, 708), (290, 696), (236, 704)]) & (s.sea == 0).astype(np.uint8)
        P.paint(M.img, s.cobble, P.up(quay.astype(np.float32)))
        cv2.line(M.img, (236 * K, 232 * K), (236 * K, 700 * K), (150, 162, 172), 7 * K, cv2.LINE_AA)
        P.paint(M.img, s.slabs, P.up((line_mask([w for w in s.ways if w[:, 0].min() < 100], 15) / 255.0).astype(np.float32)))
        # Three piers into the sea, the ships moored beside them.
        for y, length in ((268, 170), (548, 188), (668, 150)):
            run = np.linspace((244, y), (244 - length, y), 20)
            cv2.polylines(s.decks, [np.round(run).astype(np.int32)], False, 1, 30)
            s.deck(run, 27, stone=False)
            for k, x in enumerate((206, 140, 96)):
                if x > 244 - length + 14:
                    for side in (-1, 1):
                        if rng.random() < .75:
                            M.stamp(s.one("pomosty-i-lodzie", 3, 4, 5), x + rng.uniform(-8, 8), y + side * 26, 40 + 8 * rng.random(), angle=rng.uniform(-8, 8), shadow=.4, lift=3)
        for x, y in ((96, 130), (70, 420), (150, 860), (84, 1010)):
            M.stamp(s.one("pomosty-i-lodzie", 4, 5), x, y, rng.uniform(58, 74), angle=rng.uniform(-60, 60), shadow=.4, lift=4)
        M.block[s.decks > 0] = 0
        # Warehouses and the harbour master along the quay.
        sheds = s.bag("domy-srednie")
        for y in (262, 318, 374, 520, 582, 640):
            s.put(sheds(), 318, y, 52, angle=90, shadow=.5, lift=5, block=True, force=True)
        goods = s.bag("skrzynie-beczki-worki")
        for _ in range(80):
            x, y = rng.uniform(244, 368), rng.uniform(238, 694)
            s.put(goods(), x, y, rng.uniform(9, 14), shadow=.45, lift=2, tol=.02)

    def houses(s):
        """Terraces of houses fill every district, two rows back to back, then an alley."""
        rng, kit = s.rng, s.kit
        mid = [kit["domy-srednie"][i] for i in (0, 1, 2, 5, 6, 8)] + [kit["domy-male"][i] for i in (1, 2, 3, 4, 7)]
        grand = [kit["domy-L-i-T"][i] for i in (0, 2, 3, 6, 8)]
        small = [kit["domy-male"][i] for i in (1, 2, 3, 4, 7)]
        # Roofs: Stormwind's blue slate, warmer in Old Town, sooty among the dwarves.
        tints = {"keep": (1.12, 1.0, .9), "cathedral": (1.14, 1.0, .9), "trade": (1.1, 1.0, .92), "mage": (1.24, .96, .94),
                 "oldtown": (.9, .96, 1.08), "dwarven": (.82, .82, .84), "park": (1.0, 1.02, .98), "centre": (1.12, 1.0, .9)}
        for name, mask in s.district.items():
            if name == "park":
                continue
            tint = np.array(tints[name], np.float32)
            dye = lambda items: [np.dstack([np.clip(x[..., :3] * tint, 0, 255).astype(np.uint8), x[..., 3]]) for x in items]
            sets = (dye(mid), dye(grand), dye(small))
            room = cv2.erode(mask, ell(11))
            ang = np.radians(ANGLES[name])
            co, si = np.cos(ang), np.sin(ang)
            cx, cy = np.array(DISTRICTS[name], float).mean(0)
            v, row = -330.0, 0
            while v < 330:
                u = -330.0 + rng.uniform(0, 20)
                while u < 330:
                    r = rng.random()
                    pick = sets[1] if r < .12 else sets[0] if r < .72 else sets[2]
                    spr = pick[rng.integers(len(pick))]
                    size = rng.uniform(36, 42) if r < .12 else rng.uniform(28, 33) if r < .72 else rng.uniform(22, 26)
                    x, y = cx + u * co - v * si, cy + u * si + v * co
                    if not (10 <= x < W - 10 and 10 <= y < H - 10) or not room[int(y), int(x)]:
                        u += 12
                        continue
                    flip = bool(rng.random() < .5)
                    turn = -ANGLES[name] + (180 if row % 2 else 0)
                    if s.put(spr, x, y, size, angle=turn, flip=flip, shadow=.5, lift=5, block=True, grow=0, tol=.03):
                        s.homes.append((x, y, size, None, None))
                        u += size * .8
                    else:
                        u += 4
                row += 1
                v += 24 if row % 2 else 33
        # Yards and alleys: barrels, crates, little gardens, the odd tree.
        stuff = s.bag("skrzynie-beczki-worki", "narzedzia-i-prace")
        garden = s.bag("ogrodki")
        green = s.bag("krzewy", "mlode-drzewka")
        free = np.nonzero((cv2.erode(s.built, ell(13)) > 0) & (s.M.occ == 0) & (s.rdist > 5))
        order = rng.permutation(len(free[0]))
        for i in order[:500]:
            s.put(garden(), free[1][i], free[0][i], rng.uniform(17, 22), shadow=.15, lift=1, tol=0, grow=0, z=-1)
        for i in order[500:2600]:
            x, y = free[1][i], free[0][i]
            if rng.random() < .3:
                s.put(green(), x, y, rng.uniform(13, 19), angle=rng.uniform(0, 360), shadow=.45, lift=3, canopy=True, tol=0)
            else:
                s.put(stuff(), x, y, rng.uniform(7, 10), shadow=.45, lift=1.5, tol=0, grow=0)
        lamp = kit["drobne-miejskie"][2]
        for line in s.main:
            for i in range(8, len(line) - 4, 17):
                t = line[min(i + 2, len(line) - 1)] - line[i - 2]
                n = np.array([-t[1], t[0]]) / max(np.linalg.norm(t), 1e-3)
                p = line[i] + n * 11 * (1 if i % 2 else -1)
                if 10 < p[0] < W - 10 and 10 < p[1] < H - 10 and s.city[int(p[1]), int(p[0])] and not s.water[int(p[1]), int(p[0])]:
                    s.put(lamp, p[0], p[1], 15, shadow=.45, lift=2.5, force=True)
        for i in rng.permutation(len(s.homes))[:90]:
            h = s.homes[i]
            s.chimneys.insert(int(rng.integers(len(s.chimneys) + 1)), (h[0], h[1]))

    def outskirts(s):
        """Elwynn before the walls: farms, forest and the mountain flank."""
        rng, kit, M = s.rng, s.kit, s.M
        s.clearing = cv2.dilate(s.city, ell(45))
        s.clearing[220:720, 200:400] = 1
        s.fields, s.work = [], []
        for x, y in ((840, 1218), (1020, 1225)):
            at = s.farmstead(x, y, False, True)
            if at:
                s.fields_round(at, 2, "wheat", 60, 140, (90, 66))
        crag = s.bag("wzgorza")
        ys, xs = np.nonzero(cv2.erode(s.rock, ell(21)))
        made = 0
        for i in rng.permutation(len(ys)):
            if made >= len(ys) // 2200:
                break
            x, y = xs[i], ys[i]
            spr = s.one("wzgorza", 0, 1, 2) if rng.random() < .5 else s.one("skarpy", 0, 4, 5)
            size = rng.uniform(62, 120)
            s.drawn.append((y - 400, lambda spr=spr, x=x, y=y, size=size: M.stamp(spr, x, y, size, shadow=.45, lift=7, block=True)))
            made += 1
        s.forest()

    # ---------- finishing ----------
    def grade(s):
        M = s.M
        blur = cv2.GaussianBlur(M.img, (0, 0), 1.0)
        M.img = cv2.addWeighted(M.img, 1.22, blur, -.22, 0)
        del blur
        for y in range(0, OH, 512):
            im = M.img[y:y + 512].astype(np.float32)
            lum = (im @ np.array([.11, .59, .30], np.float32))[..., None]
            M.img[y:y + 512] = np.clip((lum + (im - lum) * .93) * 1.0, 0, 255).astype(np.uint8)

    def build(s):
        s.lay_out()
        s.streets()
        s.paving()
        s.waters()
        s.walls()
        s.landmarks()
        s.harbour()
        s.houses()
        s.outskirts()
        for _, fn in sorted(s.drawn, key=lambda d: d[0]):
            fn()
        # The Valley of Heroes: the great statue bridge before the main gate.
        a, b = np.array((1500, 1140.0)), np.array((1590, 1186.0))
        mid = (a + b) / 2
        s.M.stamp(s.icons["s_valley_of_heroes"], mid[0], mid[1], 250, angle=-np.degrees(np.arctan2(*(b - a)[::-1])), shadow=.4, lift=4)
        s.grade()
        # What stands on a street is not walked through.
        s.road &= (s.M.block == 0).astype(np.uint8)

    def villagers(s, to_px):
        spots = [("merchant", HUBS["trade"]), ("townsman", HUBS["cathedral"]), ("baker", (1250, 950)), ("townsman", HUBS["oldtown"]),
                 ("merchant", (330, 450)), ("townsman", HUBS["mage"]), ("boy", HUBS["park"]), ("peasant_woman", HUBS["dwarven"])]
        return {"scale": .42, "walkers": 40, "shelters": [to_px((h[0], h[1])) for h in s.homes[::40]],
                "work": [{"kind": k, "at": to_px((p[0], p[1] + 26)), "r": 20} for k, p in spots]}

    def resource_anchors(s, centre, to_px):
        spots = {"survey": (1052, 690), "gold": (1318, 940), "research": (722, 1010), "unity": (812, 476), "manpower": (1650, 790),
                 "goods": (1212, 360), "food": (1020, 1225), "truesilver": (1262, 130), "mithril": (1262, 130), "ore": (1262, 130)}
        return {k: to_px(v) for k, v in spots.items()}


def noise_1d(y):
    return float(np.sin(y / 37.0) * .6 + np.sin(y / 13.0 + 2) * .4)


def seg_dist(p, a, b):
    t = np.clip(np.dot(p - a, b - a) / np.dot(b - a, b - a), 0, 1)
    return np.linalg.norm(a + (b - a) * t - p)


def main(kit_path, world_path, out):
    info = json.load(open(world_path))["s_stormwind"]
    kit, icons = G.load_kit(kit_path, "Elwynn")
    city = City(kit, icons, info, {"kind": "village"}, "s_stormwind")
    city.build()
    city.save(out)
    print("s_stormwind ok")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
