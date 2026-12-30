"""Paints the map of one subregion from Arek's elements and writes the layers the game uses.

    python3 tools/mapgen/kit.py kit.pkl
    npx tsx tools/mapgen/world.ts world.json
    python3 tools/mapgen/generate.py kit.pkl world.json <out dir> <settlement id ...>

The land comes from the world map (roads, lakes, rivers, sea, ridges, mountains), what stands on it
from places.py. Needs numpy, opencv-python-headless, scikit-image.
"""
import json
import os
import pickle
import sys
import zlib

import cv2
import numpy as np
from skimage.graph import route_through_array

import paint as P
from paint import H, K, OH, OW, W, ell, line_mask, noise, road_line
from places import PLACES

SCALE = W / 400.0                       # layout px per world unit
ROAD_HALF = {"highway": 6.8, "road": 5.6, "track": 3.8, "pass": 4.6, "bridge": 5.6}


def tex(name, px, off=(0, 0), turn=0):
    return P.tiled(name, max(8, int(px * K / 3)), off, turn)


def ragged(spr, seed):
    """A square patch cut to an uneven blob."""
    h, w = spr.shape[:2]
    r = np.random.default_rng(seed)
    pts = []
    for a in np.linspace(0, 6.2832, 24, endpoint=False):
        k = r.uniform(.72, .98)
        pts.append((w / 2 + np.cos(a) * w / 2 * k, h / 2 + np.sin(a) * h / 2 * k))
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255, cv2.LINE_AA)
    m = cv2.GaussianBlur(m, (0, 0), max(w, h) / 60)
    out = spr.copy()
    out[..., 3] = (out[..., 3].astype(np.uint16) * m // 255).astype(np.uint8)
    return out


def load_kit(path, zone):
    kit, textures, icons = pickle.load(open(path, "rb"))
    P.STYLE = zone.lower()
    if P.STYLE == "westfall":
        for name, spr in icons.items():
            rgb = spr[..., :3].astype(np.float32)
            lum = (rgb @ np.array([.11, .59, .30], np.float32))[..., None]
            icons[name] = np.dstack([np.clip((lum + (rgb - lum) * .72) * .93, 0, 255).astype(np.uint8), spr[..., 3]])
    for name in ("karczmy", "swiatynie-i-urzedy", "rzemioslo", "gospodarcze", "domy-z-podworkiem",
                 "cale-gospodarstwa", "domy-i-stodoly-farm", "wojskowe", "zagrody"):
        kit[name] = [P.sink(s, i + len(name) * 31) for i, s in enumerate(kit[name])]
    for name in ("ogrodki", "wzgorza", "skarpy", "sady-i-siano", "pola-duze", "pola", "uprawy"):
        kit[name] = [P.sink(s, i + len(name) * 17, .09, .04) for i, s in enumerate(kit[name])]
    kit["ogrodki"] = [ragged(x, i) if i == 6 else x for i, x in enumerate(kit["ogrodki"])]
    kit["westfall-pola"] = [ragged(x, i) if i == 6 else x for i, x in enumerate(kit["westfall-pola"])]
    kit["cienie"] = kit["specjalne"][:4]
    if P.STYLE == "duskwood":
        kit["mury-obronne"] = [np.dstack([(x[..., :3] * .66).astype(np.uint8), x[..., 3]]) for x in kit["mury-obronne"]]
    kit["glazy"] = [x for i, x in enumerate(kit["glazy"]) if i != 5]
    kit["lesne-drobiazgi"] = [x for i, x in enumerate(kit["lesne-drobiazgi"]) if i != 7] + [kit["lesne-drobiazgi"][2]]
    if P.STYLE != "elwynn":
        native = ("westfall-", "duskwood-")
        for name, items in list(kit.items()):
            if name.startswith(native):
                continue
            what = "build" if name in P.BUILD else ("green" if name in P.GREEN or name in ("skarpy", "wzgorza", "glazy", "brzegi") else None)
            if what:
                kit[name] = [np.dstack([P.shade(x[..., :3], what), x[..., 3]]) for x in items]
        for name in list(textures):
            if name.startswith("trawa") or name.startswith("sciolka"):
                textures[name] = P.shade(textures[name], "green")
                if P.STYLE == "westfall":
                    g = cv2.cvtColor(textures[name], cv2.COLOR_BGR2HSV).astype(np.float32)
                    g[..., 1] *= .78
                    g[..., 2] = np.clip(g[..., 2] * 1.04, 0, 255)
                    textures[name] = cv2.cvtColor(g.astype(np.uint8), cv2.COLOR_HSV2BGR)
    P.TEX.clear()
    P.TEX.update(textures)
    return kit, icons


class Scene:
    """One map being built. Coordinates are layout pixels unless a name says otherwise."""

    def __init__(s, kit, icons, info, spec, place):
        s.kit, s.icons, s.info, s.spec, s.place = kit, icons, info, spec, place
        s.zone = info["zone"].lower()
        s.rng = np.random.default_rng(zlib.crc32(place.encode()))
        s.M = P.Map()
        # Everything that grows moves in the wind, and painted water moves (Arek 2026-12-30).
        for name in ("deby", "liscaste", "iglaste", "owocowe-i-kwitnace", "mlode-drzewka", "kepy", "specjalne", "krzewy", "cienie"):
            s.M.sway.update({id(x): x for x in kit[name]})
        s.M.wet.update({id(x): x for x in list(icons.values()) + kit["mosty-i-strumienie"][4:] + kit["brzegi"]})
        s.x0, s.y0 = info["view"][0], info["view"][1]
        s.yy, s.xx = np.mgrid[0:H, 0:W].astype(np.float32)
        s.drawn, s.paths, s.homes, s.lamps, s.chimneys, s.fires, s.fountains, s.work = [], [], [], [], [], [], [], []
        s.yards = np.zeros((H, W), np.uint8)
        s.clearing = np.zeros((H, W), np.uint8)     # ground kept free of forest
        s.fields = []
        s.fenced = np.zeros((H, W), np.uint8)
        s.anchors = {}
        s._bags = {}

    # ---------- helpers ----------
    def px(s, p):
        return np.array([(p[0] - s.x0) * SCALE, (p[1] - s.y0) * SCALE])

    def bag(s, *names):
        """Draws every element of the sheets once before any repeats."""
        pool = s._bags.setdefault(names, [])

        def draw():
            if not pool:
                items = [x for n in names for x in s.kit[n]]
                pool.extend(items[i] for i in s.rng.permutation(len(items)))
            return pool.pop()
        return draw

    def one(s, name, *which):
        items = s.kit[name]
        return items[which[s.rng.integers(len(which))] if which else s.rng.integers(len(items))]

    def inside(s, x, y, margin=0):
        return margin <= x < W - margin and margin <= y < H - margin

    def put(s, spr, x, y, size, angle=0, flip=False, shadow=.4, lift=3, block=False, canopy=False, grow=1, tol=.02,
            tone=1.0, force=False, z=None, take=True):
        fp = s.M.footprint(spr, max(2, int(round(size))), angle, flip, grow)
        if not force and not s.M.free(fp, x, y, tol):
            return False
        if take:
            s.M.take(fp, x, y)
        if block and size >= 17:
            s.M.build[np.clip(fp[0] + int(y), 0, H - 1), np.clip(fp[1] + int(x), 0, W - 1)] = 1
        s.drawn.append((y if z is None else z,
                        lambda: s.M.stamp(spr, x, y, size, angle, flip, tone, shadow, lift, canopy, block)))
        return True

    def near(s, spr, x, y, size, reach=300, step=.5, **kw):
        """Puts a thing at the free spot closest to (x, y); returns where, or None."""
        for t in range(int(reach / step)):
            j = t * step
            a = s.rng.uniform(0, 6.283)
            r = s.rng.uniform(.6, 1.0) * j
            qx, qy = x + np.cos(a) * r, y + np.sin(a) * r * .8
            if s.inside(qx, qy, 14) and s.put(spr, qx, qy, size, **kw):
                return qx, qy
        return None

    def scatter(s, fn, cx, cy, rx, ry, size, count, tries=30, **kw):
        n = 0
        for _ in range(count * tries):
            if n >= count:
                break
            a, r = s.rng.uniform(0, 6.283), np.sqrt(s.rng.random())
            x, y = cx + np.cos(a) * r * rx, cy + np.sin(a) * r * ry
            if s.inside(x, y, 6) and s.put(fn(), x, y, size * s.rng.uniform(.85, 1.15), **kw):
                n += 1
        return n

    def clear(s, x, y, rx, ry):
        cv2.ellipse(s.clearing, (int(x), int(y)), (max(1, int(rx)), max(1, int(ry))), 0, 0, 360, 1, -1)

    def yard(s, x, y, rx, ry):
        cv2.ellipse(s.yards, (int(x), int(y + 3)), (int(rx), int(ry)), 0, 0, 360, 1, -1)

    def road_near(s, x, y):
        """Nearest road point and the road's direction there."""
        if not s.lines:
            return np.array([x, y], float), np.array([1.0, 0.0])
        best = min(s.lines, key=lambda l: ((l - [x, y]) ** 2).sum(1).min())
        i = ((best - [x, y]) ** 2).sum(1).argmin()
        t = best[min(i + 6, len(best) - 1)] - best[max(i - 6, 0)]
        return best[i], t / max(np.linalg.norm(t), 1e-3)

    def lane(s, x, y):
        """A trodden path from a doorstep to the nearest road."""
        q, _ = s.road_near(x, y)
        if 8 < np.linalg.norm(q - [x, y]) < 320:
            line = road_line(s.rng, (x, y), q, 9)
            pts = np.clip(np.round(line).astype(int), 0, [W - 1, H - 1])
            if not s.water[pts[:, 1], pts[:, 0]].any():
                s.paths.append(line)

    # ---------- geography ----------
    def geography(s):
        rng = s.rng
        water = np.zeros((H, W), np.uint8)
        rock = np.zeros((H, W), np.uint8)
        s.rivers = np.zeros((H, W), np.uint8)
        for f in s.info["features"]:
            pts = np.round(np.array([s.px(p) for p in f["points"]])).astype(np.int32)
            if f["kind"] in ("lake", "sea", "lava"):
                cv2.fillPoly(water, [pts], 1)
            elif f["kind"] == "river":
                width = max(34, int((f.get("width") or 4) * SCALE * 1.1))
                cv2.polylines(s.rivers, [pts], False, 1, width, cv2.LINE_8)
            elif f["kind"] == "mountains":
                cv2.fillPoly(rock, [pts], 1)
        water |= s.rivers
        if s.spec.get("sea") == "west":
            # The coast as the lore has it, where the world polygon does not reach the picture.
            edge = [(0, 0)] + [(W * .13 + 70 * np.sin(y / 170) + rng.uniform(-30, 30), y) for y in range(0, H + 1, 80)] + [(0, H)]
            cv2.fillPoly(water, [np.array(edge, np.int32)], 1)
        if s.spec.get("moat"):
            s.moat(water)
        # Ragged shores instead of the polygon's straight edges.
        wx = (s.xx + (noise(rng, 34) - .5) * 44 + (noise(rng, 9) - .5) * 9).astype(np.float32)
        wy = (s.yy + (noise(rng, 34) - .5) * 44 + (noise(rng, 9) - .5) * 9).astype(np.float32)
        s.water = cv2.remap(water, wx, wy, cv2.INTER_NEAREST)
        s.rock = cv2.remap(rock, wx, wy, cv2.INTER_NEAREST)

        s.C = s.px(s.info["pos"])
        s.roads = []
        for r in s.info["roads"]:
            line = np.array([s.px(p) for p in r["points"]])
            seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
            if seg[-1] < 4:
                continue
            at = np.linspace(0, seg[-1], int(seg[-1] / 3) + 2)
            dense = np.stack([np.interp(at, seg, line[:, i]) for i in (0, 1)], 1)
            # A little wander between the ends, so no road runs like a ruled line.
            t = at / seg[-1]
            d = np.gradient(dense, axis=0)
            d /= np.maximum(np.linalg.norm(d, axis=1), 1e-3)[:, None]
            nr = np.stack([-d[:, 1], d[:, 0]], 1)
            seed = np.random.default_rng(zlib.crc32(json.dumps(r["points"]).encode()))
            off = sum(seed.uniform(-1, 1) * np.sin(at / (L / 6.283) + seed.uniform(0, 6.283)) * a for L, a in ((260, 9), (120, 4), (60, 1.6)))
            dense = dense + nr * (off * np.clip(np.minimum(t, 1 - t) * seg[-1] / 90, 0, 1))[:, None]
            s.roads.append((r["kind"], dense))
        s.merge_parallel()
        s.trim_wet_ends()
        s.dry_long_runs()
        s.lines = [l for _, l in s.roads]
        s.wd = cv2.distanceTransform(1 - s.water, cv2.DIST_L2, 3) if s.water.any() else np.full((H, W), 999, np.float32)
        s.road_masks()
        s.C = s.site_centre(s.C)

    def moat(s, water):
        """Water across the approach, edge to edge, at a right angle to the road."""
        C = s.px(s.info["pos"])
        lines = [np.array([s.px(p) for p in r["points"]]) for r in s.info["roads"]]
        best = None
        for l in lines:
            for a, b in zip(l[:-1], l[1:]):
                t = np.clip(np.dot(C - a, b - a) / max(np.dot(b - a, b - a), 1e-6), 0, 1)
                d = np.linalg.norm(a + (b - a) * t - C)
                if best is None or d < best[0]:
                    best = (d, (b - a) / max(np.linalg.norm(b - a), 1e-6))
        t = best[1] if best else np.array([1.0, 0])
        n = np.array([-t[1], t[0]])
        c = np.clip(C, [260, 220], [W - 260, H - 220])
        pts = [c + n * d + t * 26 * np.sin(d / 210) for d in range(-2400, 2401, 60)]
        cv2.polylines(water, [np.round(pts).astype(np.int32)], False, 1, 76)

    def road_masks(s):
        road = np.zeros((H, W), np.uint8)
        s.road_width = np.zeros((H, W), np.float32)
        for kind, l in s.roads:
            m = line_mask([l], ROAD_HALF[kind] * 2) > 100
            road |= m.astype(np.uint8)
        s.road = road
        core = (line_mask(s.lines, 1) > 100).astype(np.uint8) if s.lines else np.zeros((H, W), np.uint8)
        s.rdist = cv2.distanceTransform(1 - core, cv2.DIST_L2, 5) if s.lines else np.full((H, W), 999, np.float32)
    def merge_parallel(s):
        done = np.zeros((0, 2))
        out = []
        for kind, l in sorted(s.roads, key=lambda r: -ROAD_HALF[r[0]]):
            l = l.copy()
            if len(done):
                for i in range(0, len(l), 400):
                    part = l[i:i + 400]
                    d = ((part[:, None, :] - done[None, :, :]) ** 2).sum(2)
                    j = d.argmin(1)
                    close = d[np.arange(len(part)), j] < 34 ** 2
                    part[close] = done[j[close]]
            out.append((kind, l))
            done = np.r_[done, l]
        s.roads = out

    def trim_wet_ends(s):
        """A road ending in water stops on the bank; one that would vanish goes altogether."""
        near = cv2.dilate(s.water, ell(9))
        kept = []
        for kind, l in s.roads:
            pts = np.clip(np.round(l).astype(int), 0, [W - 1, H - 1])
            inside = (l[:, 0] >= 0) & (l[:, 0] < W) & (l[:, 1] >= 0) & (l[:, 1] < H)
            wet = (near[pts[:, 1], pts[:, 0]] > 0) & inside
            a, b = 0, len(l)
            while a < b and wet[a]:
                a += 1
            while b > a and wet[b - 1]:
                b -= 1
            if b - a > 4:
                kept.append((kind, l[a:b]))
        s.roads = kept

    def wet_points(s, l, gap=14):
        """Which points of a road are over water; short dry gaps between wet stretches count as wet."""
        pts = np.clip(np.round(l).astype(int), 0, [W - 1, H - 1])
        wet = s.water[pts[:, 1], pts[:, 0]] > 0
        at = np.nonzero(wet)[0]
        for a, b in zip(at[:-1], at[1:]):
            if 1 < b - a <= gap:
                wet[a:b] = True
        return wet

    def dry_long_runs(s):
        for kind, l in s.roads:
            wet = s.wet_points(l)
            i = 0
            while i < len(l):
                j = i
                while j < len(l) and wet[j]:
                    j += 1
                if (j - i) * 3 > 90:
                    bank = np.zeros((H, W), np.uint8)
                    cv2.polylines(bank, [np.round(l[i + 8:j - 8]).astype(np.int32)], False, 1, int(ROAD_HALF[kind] * 2 + 22))
                    s.water[bank > 0] = 0
                i = j + 1

    def dead_ends(s):
        """Road ends inside the picture that join nothing."""
        ends = []
        for i, l in enumerate(s.lines):
            for e, back in ((l[0], l[min(8, len(l) - 1)]), (l[-1], l[max(len(l) - 9, 0)])):
                if not (20 < e[0] < W - 20 and 20 < e[1] < H - 20) or np.linalg.norm(e - s.C) < 260:
                    continue
                if any(((m - e) ** 2).sum(1).min() < 24 ** 2 for j, m in enumerate(s.lines) if j != i):
                    continue
                t = e - back
                ends.append((i, e.copy(), t / max(np.linalg.norm(t), 1e-3)))
        return ends

    def neighbours(s):
        """A road that stops in the picture stops at something: a glimpse of the neighbouring place,
        or else it runs on to the edge."""
        s.hints = []
        for i, e, t in s.dead_ends():
            close = [n for n in s.info["near"] if np.linalg.norm(s.px(n["pos"]) - e) < 130 and n["id"] in PLACES]
            if close:
                n = min(close, key=lambda n: np.linalg.norm(s.px(n["pos"]) - e))
                s.hints.append((e, t, PLACES[n["id"]]))
                continue
            reach = min([(W + 40 - e[0]) / t[0] if t[0] > .01 else 1e9, (-40 - e[0]) / t[0] if t[0] < -.01 else 1e9,
                         (H + 40 - e[1]) / t[1] if t[1] > .01 else 1e9, (-40 - e[1]) / t[1] if t[1] < -.01 else 1e9])
            d = np.arange(3, reach, 3.0)
            n = np.array([-t[1], t[0]])
            wob = np.sin(d / 47 + s.rng.uniform(0, 6)) * 11 * np.clip(d / 90, 0, 1)
            more = e + t * d[:, None] + n * wob[:, None]
            # Never out over open water or along a river bed: the road stops short of it.
            m = np.clip(np.round(more).astype(int), 0, [W - 1, H - 1])
            wet = s.water[m[:, 1], m[:, 0]] > 0
            run, stop = 0, None
            for k, w_ in enumerate(wet):
                run = run + 1 if w_ else 0
                if run * 3 > 90:
                    stop = max(k - run - 3, 0)
                    break
            if stop is not None:
                continue
            kind, l = s.roads[i]
            l = np.r_[more[::-1], l] if np.linalg.norm(l[0] - e) < 1 else np.r_[l, more]
            s.roads[i] = (kind, l)
            s.lines[i] = l

    def glimpses(s):
        """What the neighbouring place shows of itself where its road ends."""
        rng = s.rng
        for e, t, spec in s.hints:
            kind, folk = spec["kind"], spec.get("folk")
            at = e + t * 55
            if kind in ("farm", "vineyard", "orchard", "pumpkins"):
                s.farmstead(at[0], at[1], spec.get("ruined", False), True)
            elif kind in ("village", "port", "pond", "temple", "garrison"):
                mid, small, _ = s.houses_set(spec.get("ruined", False))
                for k in range(4):
                    spr = (mid + small)[rng.integers(len(mid) + len(small))]
                    q = s.near(spr, at[0] + rng.uniform(-50, 50), at[1] + rng.uniform(-40, 40), 36, reach=90, shadow=.5, lift=4, block=True, grow=2, tol=.01)
                    if q:
                        s.yard(q[0], q[1], 24, 18)
                        s.clear(q[0], q[1], 60, 48)
            elif kind == "mine":
                q = s.near(s.kit["skarpy"][8], at[0], at[1], 76, shadow=.45, lift=5, block=True, grow=1, tol=.03)
                if q:
                    s.rocks(q[0], q[1] - 30, 70, 40, 3, 8)
                    s.clear(q[0], q[1] + 20, 70, 55)
            elif kind in ("camp", "ruins", "quarry", "lumber"):
                s.people_camp(folk or "army", at[0], at[1], 2)
            else:
                s.near(s.kit["drobne-miejskie"][4], e[0] + 14, e[1], 14, shadow=.45, lift=2, tol=.3)

    def site_centre(s, c):
        """The settlement's point, moved just enough to stand on dry ground inside the frame."""
        c = np.clip(c, [260, 220], [W - 260, H - 220])
        best = None
        for r in range(0, 320, 16):
            for a in np.linspace(0, 6.283, 17)[:-1]:
                x, y = c[0] + np.cos(a) * r, c[1] + np.sin(a) * r
                if s.inside(x, y, 200) and s.wd[int(y), int(x)] > 90:
                    best = np.array([x, y])
                    break
            if best is not None:
                break
        return best if best is not None else c

    def clear_of_rock(s):
        """Mountains stop short of the roads and of the settled ground."""
        keep = ((s.xx - s.C[0]) / 300) ** 2 + ((s.yy - s.C[1]) / 230) ** 2
        s.rock = (s.rock & (s.rdist > 46) & (keep > 1) & (s.water == 0)).astype(np.uint8)

    def neighbours_then_ground(s):
        s.neighbours()
        s.road_masks()
        s.clear_of_rock()
        s.ground()

    # ---------- ground ----------
    def ground(s):
        rng, M = s.rng, s.M
        M.img = tex("trawa-soczysta", 760).copy()
        n1, n2, n3 = noise(rng, 130), noise(rng, 90), noise(rng, 23)
        P.paint(M.img, tex("trawa-soczysta", 760, (371, 193), 1), P.up(np.clip((noise(rng, 60) - .42) * 4, 0, 1)))
        P.paint(M.img, tex("trawa-kwietna", 720, (100, 300)), P.up(np.clip((n2 + n3 * .35 - .82) * 4, 0, 1) * (.85 if s.zone == "elwynn" else .35)))
        dry = {"elwynn": .8, "westfall": .62, "duskwood": 1.6}[s.zone]
        P.paint(M.img, tex("trawa-sucha", 800, (500, 40)), P.up(np.clip((n1 + n3 * .35 - dry) * 3, 0, 1) * .8))
        if s.zone == "westfall":
            P.paint(M.img, tex("piasek", 700, (40, 90)), P.up(np.clip((noise(rng, 100) + n3 * .3 - .92) * 3, 0, 1) * .55))
        if s.rock.any():
            soft = cv2.GaussianBlur(s.rock.astype(np.float32), (0, 0), 14)
            m = np.clip((soft + (noise(rng, 19) - .5) * .8 - .35) * 2.5, 0, 1)
            patch = np.clip(.55 + (noise(rng, 55) - .5) * 1.6, .12, .85)
            P.paint(M.img, tex("trawa-sucha", 800, (90, 620)), P.up(m) * .55)
            P.paint(M.img, tex("skala", 620), P.up(m * patch) * .8)
            M.block[m > .5] = 1
            M.occ[m > .5] = 1

    def roads_and_water(s):
        rng, M = s.rng, s.M
        if s.lines:
            rd = cv2.resize(s.rdist, (OW, OH), interpolation=cv2.INTER_LINEAR)
            rd += (P.up(noise(rng, 5)) - .5) * 4 + (P.up(noise(rng, 17)) - .5) * 2.4
            width = np.zeros((H, W), np.float32)
            for kind, l in sorted(s.roads, key=lambda r: ROAD_HALF[r[0]]):
                m = line_mask([l], ROAD_HALF[kind] * 2 + 22) > 0
                width[m] = ROAD_HALF[kind]
            width = cv2.resize(width, (OW, OH), interpolation=cv2.INTER_NEAREST)
            width[width == 0] = 4
            P.paint(M.img, tex("podworko", 520), np.clip((width + 3.6 - rd) / 4, 0, 1) * .55)
            tone = {"elwynn": 1.0, "westfall": .84, "duskwood": .74}[s.zone]
            dark = (tex("droga-ubita", 640) * np.array([.84, .87, .9], np.float32) * tone).astype(np.uint8)
            P.paint(M.img, dark, np.clip((width - rd) / 1.5, 0, 1))
            P.paint(M.img, (tex("droga-ubita", 640, (33, 71)) * tone).astype(np.uint8), np.clip(1 - rd / (width * .55), 0, 1) * .55)
            ruts = np.clip(1 - np.abs(rd - width * .48) / .9, 0, 1) * .28 * (width > 4.5)
            P.paint(M.img, (tex("droga-ubita", 640, (33, 71)) * np.array([.62, .66, .72], np.float32)).astype(np.uint8), ruts.astype(np.float32))
            del rd, width, ruts, dark
        M.occ[s.rdist < 9] = 1
        M.occ[s.road > 0] = 1
        M.occ[s.water > 0] = 1
        if s.water.any():
            wsh = cv2.GaussianBlur(P.up(s.water.astype(np.float32)), (0, 0), 2)
            band = cv2.GaussianBlur(P.up(cv2.dilate(s.water, ell(17)).astype(np.float32)), (0, 0), 6)
            P.paint(M.img, tex("piasek", 520), np.clip(band * 1.1 - .05, 0, 1) * (.9 if s.zone != "duskwood" else .35))
            if s.zone == "duskwood":
                P.paint(M.img, tex("droga-blotnista", 620), np.clip(band * 1.2 - .1, 0, 1) * .7)
            P.paint(M.img, tex("woda-plytka", 900), np.clip((wsh - .5) * 3 + .5, 0, 1))
            depth = P.up(np.clip((cv2.distanceTransform(s.water, cv2.DIST_L2, 5) - 10) / 36, 0, 1))
            P.paint(M.img, tex("woda-gleboka", 900), cv2.GaussianBlur(depth, (0, 0), 9))
            M.block |= s.water
        s.bridges()

    def bridges(s):
        """A bridge wherever a road crosses water."""
        M = s.M
        s.decks = np.zeros((H, W), np.uint8)
        for kind, l in sorted(s.roads, key=lambda r: -ROAD_HALF[r[0]]):
            wet = s.wet_points(l)
            i = 0
            while i < len(l):
                if not wet[i] or not s.inside(*l[i]):
                    i += 1
                    continue
                j = i
                while j + 1 < len(l) and wet[j + 1]:
                    j += 1
                run = l[max(i - 3, 0):min(j + 4, len(l))]
                i = j + 1
                q = np.clip(np.round(run).astype(int), 0, [W - 1, H - 1])
                if s.decks[q[:, 1], q[:, 0]].mean() > .35:
                    continue
                width = ROAD_HALF[kind] * 2 + 6
                cv2.polylines(s.decks, [np.round(run).astype(np.int32)], False, 1, int(width * 2.2))
                s.deck(run, width, stone=kind == "bridge")
        M.block[s.decks > 0] = 0

    def deck(s, run, width, stone):
        """Planks or flagstones laid along the road over the water, with rails on both sides."""
        M = s.M
        pts = np.round(run * K).astype(np.int32)
        shadow = np.zeros((OH, OW), np.uint8)
        cv2.polylines(shadow, [pts + [5 * K, 6 * K]], False, 255, int(width * K), cv2.LINE_AA)
        ys, xs = np.nonzero(shadow)
        if len(ys):
            box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
            M.img[box] = (M.img[box] * (1 - .35 * shadow[box][..., None] / 255.0)).astype(np.uint8)
        side, fill, seam = ((88, 96, 104), (132, 146, 156), (96, 108, 118)) if stone else ((34, 54, 78), (70, 108, 146), (40, 64, 92))
        t = np.gradient(run, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1), 1e-3)[:, None]
        nr = np.stack([-t[:, 1], t[:, 0]], 1)
        band = lambda half: np.round(np.r_[run + nr * half, (run - nr * half)[::-1]] * K).astype(np.int32)
        cv2.fillPoly(M.img, [band(width / 2)], side, cv2.LINE_AA)
        cv2.fillPoly(M.img, [band(width / 2 - 2.4)], fill, cv2.LINE_AA)
        for p, n in ((run[0], nr[0]), (run[-1], nr[-1])):
            for sign in (1, -1):
                c = tuple(np.round((p + n * sign * (width / 2 - .8)) * K).astype(int))
                cv2.circle(M.img, c, int(2.6 * K), (28, 40, 54), -1, cv2.LINE_AA)
                cv2.circle(M.img, c, int(1.5 * K), fill, -1, cv2.LINE_AA)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(run, axis=0), axis=1))]
        for at in np.arange(3, d[-1], 9 if stone else 4.2):
            p = np.array([np.interp(at, d, run[:, i]) for i in (0, 1)])
            q = np.array([np.interp(at + 2, d, run[:, i]) for i in (0, 1)])
            t = (q - p) / max(np.linalg.norm(q - p), 1e-3)
            n = np.array([-t[1], t[0]]) * (width / 2 - 2.4)
            cv2.line(M.img, tuple(np.round((p - n) * K).astype(int)), tuple(np.round((p + n) * K).astype(int)), seam, max(1, int(.7 * K)), cv2.LINE_AA)

    def shore(s):
        if not s.water.any():
            return
        rng, M, kit = s.rng, s.M, s.kit
        cs, _ = cv2.findContours(s.water, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        for c in cs:
            c = c[:, 0].astype(float)
            i = 0
            while i < len(c):
                x, y = c[i]
                i += int(rng.uniform(22, 46))
                if not s.inside(x, y, 4) or s.rdist[int(y), int(x)] < 16:
                    continue
                r = rng.random()
                if r < .5:
                    M.stamp(s.one("brzegi", 0, 1, 3), x + rng.uniform(-3, 3), y + rng.uniform(-3, 3), rng.uniform(13, 24), angle=rng.uniform(0, 360), shadow=.25, lift=1.2)
                elif r < .8:
                    M.stamp(s.one("rosliny-wodne", 0, 1, 2, 8, 9, 10), x, y, rng.uniform(10, 17), flip=rng.random() < .5, shadow=.3, lift=1.5)
        deep = cv2.erode(s.water, ell(21))
        ys, xs = np.nonzero(deep)
        d = cv2.distanceTransform(s.water, cv2.DIST_L2, 3)
        if len(ys) and s.zone != "duskwood":
            for _ in range(min(40, len(ys) // 900)):
                j = rng.integers(len(ys))
                if d[ys[j], xs[j]] < 26 and not s.decks[ys[j], xs[j]]:
                    M.stamp(s.one("rosliny-wodne", 3, 4, 5, 6), xs[j], ys[j], rng.uniform(9, 16), angle=rng.uniform(0, 360), shadow=.2, lift=1)

    def water_spot(s, near, dmin=18, dmax=60):
        """A spot in the water a little way off the shore, closest to `near`."""
        d = cv2.distanceTransform(s.water, cv2.DIST_L2, 3)
        ys, xs = np.nonzero((d > dmin) & (d < dmax) & (s.decks == 0))
        if not len(xs):
            return None
        i = np.argmin((xs - near[0]) ** 2 + (ys - near[1]) ** 2)
        return np.array([xs[i], ys[i]], float)

    def pier(s, near, boats=2):
        """A wooden pier from the shore nearest `near` out into the water, with boats."""
        spot = s.water_spot(near, 34, 70)
        if spot is None:
            return None
        ys, xs = np.nonzero(s.water == 0)
        i = np.argmin((xs - spot[0]) ** 2 + (ys - spot[1]) ** 2)
        land = np.array([xs[i], ys[i]], float)
        d = (spot - land) / max(np.linalg.norm(spot - land), 1)
        run = np.array([land - d * 10, land + d * np.linalg.norm(spot - land)])
        cv2.polylines(s.decks, [np.round(run).astype(np.int32)], False, 1, 14)
        s.deck(np.array([run[0] + (run[1] - run[0]) * t for t in np.linspace(0, 1, 12)]), 13, stone=False)
        nr = np.array([-d[1], d[0]])
        angle = -np.degrees(np.arctan2(d[1], d[0]))
        for k in range(boats):
            p = run[1] - d * (8 + 20 * (k // 2)) + nr * (17 if k % 2 else -17)
            if s.inside(*p, 12) and s.water[int(p[1]), int(p[0])]:
                s.M.stamp(s.one("pomosty-i-lodzie", 3, 4, 5), p[0], p[1], 30, angle=angle + s.rng.uniform(-12, 12), shadow=.35, lift=2)
        return land

    # ---------- buildings ----------
    def houses_set(s, ruined):
        """(middle of the village, its edge, poor huts) for the zone."""
        k = s.kit
        if s.zone == "westfall":
            mid = [k["westfall-domy"][i] for i in (0, 1, 2, 4, 7)]
            small = [k["westfall-domy"][i] for i in (0, 3, 8)]
            poor = [k["westfall-domy"][i] for i in (3, 5, 6)] + [k["skromne-chaty"][i] for i in (0, 1, 8, 12)]
        elif s.zone == "duskwood":
            mid = [k["duskwood-domy"][i] for i in (1, 2, 3, 5, 6)]
            small = [k["duskwood-domy"][i] for i in (0, 3, 5, 8)]
            poor = [k["duskwood-domy"][i] for i in (0, 4)] + [k["skromne-chaty"][i] for i in (2, 9, 12)]
        else:
            mid = [k["domy-srednie"][i] for i in (0, 1, 2, 5, 6, 8)] + [k["domy-L-i-T"][i] for i in (0, 2, 3, 6, 8)]
            small = [k["domy-male"][i] for i in (1, 2, 3, 4, 7)]
            poor = [k["skromne-chaty"][i] for i in (1, 2, 9)] + [k["szopy-i-przybudowki"][i] for i in (5, 8, 13)]
        if ruined:
            broken = {"westfall": [k["westfall-domy"][5], k["westfall-domy"][6], k["skromne-chaty"][12]],
                      "duskwood": [k["duskwood-domy"][4], k["duskwood-domy"][8], k["skromne-chaty"][12]],
                      "elwynn": [k["domy-nietypowe"][5], k["skromne-chaty"][12]]}[s.zone]
            small = small + broken
            poor = poor + broken * 2
        return mid, small, poor

    def village(s, count, ruined=False, fountain=True, radius=None):
        """Houses along the streets that meet at the centre: close together in the middle, huts at the edge."""
        rng, C = s.rng, s.C
        if count <= 0:
            return
        mid, small, poor = s.houses_set(ruined)
        square = 20 + min(count, 30) * 1.1
        if fountain:
            s.yard(C[0], C[1], square, square * .72)
            spr = s.one("westfall-pola", 13) if s.zone == "westfall" else s.one("studnie-i-ozdoby", 0 if ruined or s.zone != "elwynn" or count < 14 else 2)
            off = s.near(spr, C[0] + 18, C[1] - 16, 17, reach=80, shadow=.45, lift=2, block=True, tol=.3)
            if off and count >= 14 and s.zone == "elwynn":
                s.fountains.append((off[0], off[1], 6))
        s.clear(C[0], C[1], radius or (90 + count * 7), (radius or (90 + count * 7)) * .75)
        # Candidate plots: both sides of every road, walking outwards from the centre.
        plots = []
        for li, line in enumerate(s.lines):
            i0 = ((line - C) ** 2).sum(1).argmin()
            if np.linalg.norm(line[i0] - C) > 130:
                continue
            seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
            for direction in (1, -1):
                for side in (1, -1):
                    d = square + rng.uniform(4, 18)
                    while d < 420:
                        at = seg[i0] + direction * d
                        if at < 0 or at > seg[-1]:
                            break
                        p = np.array([np.interp(at, seg, line[:, i]) for i in (0, 1)])
                        q = np.array([np.interp(at + 8, seg, line[:, i]) for i in (0, 1)])
                        t = (q - p) / max(np.linalg.norm(q - p), 1e-3)
                        plots.append((np.linalg.norm(p - C) + rng.uniform(-20, 20), p, t, side))
                        d += rng.uniform(36, 46)
        plots.sort(key=lambda x: x[0])
        built = 0
        for dist, p, t, side in plots:
            if built >= count:
                break
            f = built / count
            spr = (mid if f < .45 else small if f < .8 else poor)
            spr = spr[rng.integers(len(spr))]
            size = (41 if f < .45 else 35 if f < .8 else 27) * rng.uniform(.93, 1.08)
            n = np.array([-t[1], t[0]]) * side
            h, w = spr.shape[:2]
            off = 11 + size * min(h / w, 1) / 2 + rng.uniform(1, 6) + (0 if f < .8 else rng.uniform(4, 22))
            x, y = p + n * off
            if not s.inside(x, y, 20):
                continue
            angle = -np.degrees(np.arctan2(t[1], t[0]))
            angle = float(np.clip(((angle + 45) % 90) - 45, -25, 25)) + rng.uniform(-4, 4)
            if s.put(spr, x, y, size, angle=angle, flip=rng.random() < .4, shadow=.5, lift=min(6, size * .13), block=True, grow=2, tol=.01):
                built += 1
                s.homes.append((x, y, size, t, n))
        # Where the streets are full, more houses stand a step back.
        for _ in range(4000):
            if built >= count:
                break
            a, r = rng.uniform(0, 6.283), np.sqrt(rng.random())
            x, y = C[0] + np.cos(a) * r * (square + count * 8), C[1] + np.sin(a) * r * (square + count * 6)
            if not s.inside(x, y, 20) or not 22 < s.rdist[int(y), int(x)] < 75:
                continue
            spr = (small if rng.random() < .6 else poor)[rng.integers(3)]
            _, t = s.road_near(x, y)
            angle = float(np.clip(((-np.degrees(np.arctan2(t[1], t[0])) + 45) % 90) - 45, -25, 25))
            if s.put(spr, x, y, 33, angle=angle, shadow=.5, lift=3.5, block=True, grow=3, tol=0):
                built += 1
                s.homes.append((x, y, 33, t, np.array([-t[1], t[0]])))
                s.lane(x, y + 8)
        for x, y, size, _, _ in s.homes:
            s.yard(x, y, size * .55, size * .42)
            if s.zone == "elwynn" or rng.random() < (.55 if s.zone == "westfall" else .4):
                if rng.random() < (.5 if ruined else .75):
                    s.chimneys.append((x, y))

    def yards_and_clutter(s, ruined=False):
        """Gardens, sheds, fences and everyday things behind the houses."""
        rng = s.rng
        garden, tools = s.bag("ogrodki"), s.bag("narzedzia-i-prace", "skrzynie-beczki-worki")
        fences = [s.kit["ploty-drewniane"][i] for i in ((4, 5) if ruined else (0, 2, 3, 6, 9))]
        for x, y, size, t, n in s.homes:
            back = np.array([x, y]) + n * (size * .5 + 11)
            r = rng.random()
            if r < (.2 if ruined or s.zone == "duskwood" else .55) and s.inside(*back, 16):
                s.put(garden(), back[0], back[1], 20 * rng.uniform(.9, 1.1), shadow=.15, lift=1, grow=0, tol=.04, z=back[1] - 9)
            elif r < .7:
                s.near(s.one("szopy-i-przybudowki"), back[0], back[1], 15, reach=14, shadow=.45, lift=2.5, block=True, grow=0, tol=.03)
            for _ in range(int(rng.integers(0, 4))):
                a = rng.uniform(0, 6.283)
                s.put(tools(), x + np.cos(a) * (size * .6 + 4), y + np.sin(a) * (size * .5 + 4), rng.uniform(6.5, 9), shadow=.45, lift=1.5, grow=0, tol=.05)
            if rng.random() < .75:
                # A fence across the back of the plot and down one side.
                corner = np.array([x, y]) + n * (size * .5 + 24)
                half = size * .62
                side = rng.choice([-1, 1])
                for a, b in ((corner - t * half, corner + t * half), (corner + t * half * side - n * 3, corner + t * half * side - n * 24)):
                    s.fence(a, b, fences[rng.integers(len(fences))])

    def fence(s, a, b, spr, seg=13):
        taken = s.fenced.copy()
        cv2.line(s.fenced, tuple(np.round(a).astype(int)), tuple(np.round(b).astype(int)), 1, 17)
        d = np.linalg.norm(b - a)
        count = max(1, int(round(d / seg)))
        for i in range(count):
            x, y = a + (b - a) * ((i + .5) / count)
            if not s.inside(x, y, 6) or taken[int(y), int(x)] and seg < 20 or s.rdist[int(y), int(x)] < 9 or s.M.build[int(y), int(x)] or s.water[int(y), int(x)]:
                continue
            angle = -np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0]))
            s.put(spr, x, y, d / count * 1.2, angle=((angle + 90) % 180) - 90, shadow=.3, lift=1.2, grow=0, force=True, take=False, z=y - 1)

    def icon(s, name, width, x=None, y=None, over_road=False, reach=460):
        """One of the unique places, set beside the roads near the centre."""
        spr = s.icons[name]
        h, w = spr.shape[:2]
        size = width * max(1, h / w)
        # Soften the outer rim, so the painted ground of the picture runs into the map's.
        a = spr[..., 3].astype(np.float32) / 255
        d = cv2.distanceTransform(cv2.copyMakeBorder((a > .5).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[1:-1, 1:-1]
        nz = cv2.resize(s.rng.random((h // 24 + 2, w // 24 + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        a *= np.clip(d / (max(h, w) * .055) + (nz - .5) * 1.2, 0, 1)
        spr = np.dstack([spr[..., :3], (a * 255).astype(np.uint8)])
        s.M.wet[id(spr)] = spr
        cx, cy = (s.C[0] if x is None else x), (s.C[1] if y is None else y)
        spot = (cx, cy)
        if not over_road:
            solid = s.M.footprint(spr, int(size), grow=3)
            busy = s.M.occ
            best = None
            for r in range(0, reach, 14):
                for th in s.rng.permutation(20):
                    qx = cx + np.cos(th / 20 * 6.283) * r * 1.2
                    qy = cy + np.sin(th / 20 * 6.283) * r
                    if not s.inside(qx, qy, int(width * .3)):
                        continue
                    ys = np.clip(solid[0] + int(qy), 0, H - 1)
                    xs = np.clip(solid[1] + int(qx), 0, W - 1)
                    bad = busy[ys, xs].mean()
                    if best is None or bad < best[0] - .02:
                        best = (bad, qx, qy)
                    if bad <= .03:
                        break
                if best and best[0] <= .03:
                    break
            spot = (best[1], best[2]) if best else spot
        x, y = spot
        fp = s.M.footprint(spr, int(size), grow=1)
        s.M.take(fp, x, y)
        s.M.build[np.clip(fp[0] + int(y), 0, H - 1), np.clip(fp[1] + int(x), 0, W - 1)] = 1
        s.drawn.append((y - width * .5, lambda: s.M.stamp(spr, x, y, size, shadow=.3, lift=3, block=True)))
        s.clear(x, y, width * .72, width * .72 * h / w)
        if not over_road:
            s.lane(x, y + width * .36 * h / w)
        s.icon_at = (x, y, width, width * h / w)
        return x, y

    # ---------- farming ----------
    def patchwork(s, cx, cy, w, h, angle, crops, edge=None):
        """Fields of an uneven shape, only on free ground: rounded, lopsided outlines, some of one
        crop, some split into strips that lean and bend (Arek 2026-12-30: not everything square)."""
        rng, M = s.rng, s.M
        co, si = np.cos(angle), np.sin(angle)
        T = lambda u, v: (cx + u * co - v * si, cy + u * si + v * co)
        # The outline: somewhere between an oval and a soft-cornered box, with bulges and bites.
        power = rng.uniform(1.8, 4.0)
        phase, amp = rng.uniform(0, 6.28, 3), rng.uniform(.04, .13, 3)
        outline = []
        for a in np.linspace(0, 6.2832, 40, endpoint=False):
            c, d = np.cos(a), np.sin(a)
            r = (abs(c) ** power + abs(d) ** power) ** (-1 / power)
            r *= 1 + sum(amp[k] * np.sin((k + 2) * a + phase[k]) for k in range(3))
            outline.append(T(c * r * w / 2 * 1.08, d * r * h / 2 * 1.08))
        shape = np.zeros((H, W), np.uint8)
        cv2.fillPoly(shape, [np.array(outline, np.int32)], 1)
        one = rng.random() < .35
        cuts = [-w]
        u = -w / 2 + rng.uniform(17, 34)
        while u < w / 2 - 14 and not one:
            cuts.append(u)
            u += rng.uniform(17, 34)
        cuts.append(w)
        lean, bend = rng.uniform(-.28, .28), rng.uniform(1.5, 5)
        vs = np.linspace(-h, h, 24)
        side = lambda u: [(u + lean * v + bend * np.sin(v / 23 + u * .11), v) for v in vs] if abs(u) < w else [(u, v) for v in vs]
        good = []
        for u0, u1 in zip(cuts[:-1], cuts[1:]):
            m = np.zeros((H, W), np.uint8)
            cv2.fillPoly(m, [np.array([T(*p) for p in side(u0) + side(u1)[::-1]], np.int32)], 1)
            m &= shape
            m = cv2.erode(m, ell(3))
            ys, xs = np.nonzero(m)
            if len(ys) < 180 or xs.min() < 8 or ys.min() < 8 or xs.max() > W - 8 or ys.max() > H - 8:
                continue
            if (M.occ[ys, xs] > 0).mean() > .04 or (s.rdist[ys, xs] < 12).any() or s.water[ys, xs].any():
                continue
            good.append((m, ys, xs))
        if len(good) < (1 if one else 2):
            return False
        order = rng.permutation(len(crops))
        for k, (m, ys, xs) in enumerate(good):
            M.occ[ys, xs] = 1
            s.clearing[ys, xs] = 1
            tex_, rep = crops[order[k % len(order)]]
            bx0, by0, bx1, by1 = max(xs.min() - 6, 0), max(ys.min() - 6, 0), min(xs.max() + 7, W), min(ys.max() + 7, H)
            x0, y0, x1, y1 = bx0 * K, by0 * K, bx1 * K, by1 * K
            tpx = max(8, int(rep * K))
            t = cv2.resize(tex_, (tpx, tpx), interpolation=cv2.INTER_AREA)
            D = int(np.hypot(x1 - x0, y1 - y0)) + tpx
            big = np.tile(t, (D // tpx + 2, D // tpx + 2, 1))[:D, :D]
            R = cv2.getRotationMatrix2D((D / 2, D / 2), -np.degrees(angle + lean * .3 + (1.571 if one and rng.random() < .4 else 0)), 1)
            R[0, 2] += (x1 - x0) / 2 - D / 2
            R[1, 2] += (y1 - y0) / 2 - D / 2
            fill = cv2.warpAffine(big, R, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            al = cv2.resize(m[by0:by1, bx0:bx1].astype(np.float32), (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
            al = cv2.GaussianBlur(al, (0, 0), 2.4 * K)
            nz = cv2.resize(rng.random(((y1 - y0) // 16 + 2, (x1 - x0) // 16 + 2)).astype(np.float32), (x1 - x0, y1 - y0), interpolation=cv2.INTER_CUBIC)
            al = np.clip((al - .5 + (nz - .5) * .45) * 3 + .5, 0, 1)[..., None]
            reg = M.img[y0:y1, x0:x1]
            M.img[y0:y1, x0:x1] = (reg * (1 - al) + fill * al * rng.uniform(.9, 1.0)).astype(np.uint8)
            cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            for x, y in cs[0][::9, 0]:
                if rng.random() < .45:
                    s.put(s.one("trawy-i-kwiaty", 0, 1, 14 if s.zone == "elwynn" else 1), x + rng.uniform(-2.5, 2.5), y + rng.uniform(-2.5, 2.5), rng.uniform(5, 9), angle=rng.uniform(0, 360), shadow=.15, lift=.8, force=True, take=False, z=-1)
        s.fields.append((cx, cy))
        return True

    def crops(s, kind):
        def inner(spr, f=.6):
            h, w = spr.shape[:2]
            t = spr[int(h * (1 - f) / 2):int(h * (1 + f) / 2), int(w * (1 - f) / 2):int(w * (1 + f) / 2), :3]
            t = np.concatenate([t, t[:, ::-1]], 1)
            return np.concatenate([t, t[::-1]], 0)
        u = s.kit["uprawy"]
        wheat, ploughed = P.TEX["pole-pszenica"], P.TEX["pole-zaorane"]
        if kind == "vineyard":
            return [(inner(s.kit["sady-i-siano"][1], .72), 40)]
        if kind == "burnt":
            faded = np.clip(ploughed * .5 + P.TEX["trawa-sucha"][:ploughed.shape[0], :ploughed.shape[1]] * .5, 0, 255).astype(np.uint8) if P.TEX["trawa-sucha"].shape[0] >= ploughed.shape[0] else ploughed
            return [(faded, 90), ((faded * .82).astype(np.uint8), 100)]
        if s.zone == "westfall":
            ploughed = (ploughed * .55 + P.TEX["droga-ubita"][:ploughed.shape[0], :ploughed.shape[1]] * .45).astype(np.uint8) if P.TEX["droga-ubita"].shape == ploughed.shape else np.clip(ploughed * 1.35, 0, 255).astype(np.uint8)
            pale = np.clip(wheat.astype(np.float32) * np.array([.66, .98, 1.06], np.float32), 0, 255).astype(np.uint8)
            return [(pale, 80), (wheat, 90), (pale, 60), (ploughed, 90), (wheat, 50)]
        if s.zone == "duskwood":
            return [(ploughed, 90), (inner(u[3]), 38), (inner(u[8]), 38)]
        return [(wheat, 100), (ploughed, 90), (inner(u[1]), 38), (inner(u[3]), 38), (inner(u[4]), 38), (wheat, 74), (inner(u[6]), 38), (inner(u[8]), 38)]

    def fields_round(s, centre, count, kind, rmin=70, rmax=300, size=(120, 90)):
        rng, made = s.rng, 0
        crops = s.crops(kind)
        for _ in range(1500):
            if made >= count:
                break
            a, r = rng.uniform(0, 6.283), rng.uniform(rmin, rmax)
            x, y = centre[0] + np.cos(a) * r, centre[1] + np.sin(a) * r * .8
            if not s.inside(x, y, 50):
                continue
            _, t = s.road_near(x, y)
            angle = np.arctan2(t[1], t[0]) + rng.uniform(-.1, .1)
            if s.patchwork(x, y, size[0] * rng.uniform(.8, 1.2), size[1] * rng.uniform(.8, 1.2), angle, crops):
                made += 1
        return made

    def farmstead(s, x, y, ruined=False, small=False):
        """A farmhouse with its barn, pens and tools; returns where it stands."""
        rng = s.rng
        if s.zone == "westfall":
            house, barn = s.one("westfall-domy", 3, 5) if ruined else s.one("westfall-domy", 0, 2, 4), s.one("westfall-domy", 6 if ruined else 7)
        elif s.zone == "duskwood":
            house, barn = s.one("duskwood-domy", 4, 8) if ruined else s.one("duskwood-domy", 1, 3, 5), s.one("skromne-chaty", 2, 9) if ruined else s.one("duskwood-domy", 5, 0)
        else:
            house, barn = s.one("domy-male", 1, 3, 4, 7), s.one("domy-srednie", 1, 5)
        for _ in range(60):
            if not s.inside(x, y, 0) or s.wd[int(y), int(x)] > 95:
                break
            gy, gx = np.gradient(s.wd[max(int(y) - 2, 0):int(y) + 3, max(int(x) - 2, 0):int(x) + 3])
            step = np.array([gx.mean(), gy.mean()])
            x, y = np.array([x, y]) + (step / max(np.linalg.norm(step), 1e-3)) * 8
        spot = s.near(house, x, y, 41, shadow=.5, lift=4, block=True, grow=2, tol=.01)
        if not spot:
            return None
        x, y = spot
        s.homes.append((x, y, 41, np.array([1.0, 0]), np.array([0, -1.0])))
        s.yard(x + 14, y + 8, 62, 46)
        s.clear(x, y, 130, 105)
        if not ruined:
            s.chimneys.append((x, y))
        s.near(barn, x + 60, y + 6, 44, shadow=.5, lift=4, block=True, grow=2, tol=.02)
        s.lane(x, y + 20)
        if not small and not ruined:
            for k, i in enumerate((0, 1, 3) if s.zone != "duskwood" else (6, 1)):
                s.near(s.kit["zagrody"][i], x + (-70, 20, 80)[k], y + (20, 70, -55)[k], 46, shadow=.3, lift=1.5, block=True, grow=1, tol=.02)
        hay = s.bag("westfall-pola") if s.zone == "westfall" else s.bag("sprzet-rolny")
        if s.zone == "westfall":
            for i in ((7, 8, 14) if ruined else (0, 1, 3, 4, 5, 12, 9)):
                s.near(s.kit["westfall-pola"][i], x + rng.uniform(-80, 80), y + rng.uniform(-60, 60), 15 if i != 7 else 20, shadow=.45, lift=2, block=True, tol=.02)
        else:
            for _ in range(3 if ruined else 8):
                s.near(hay(), x + rng.uniform(-70, 70), y + rng.uniform(-55, 55), rng.uniform(11, 16), shadow=.45, lift=2, tol=.02)
        s.work.append(("farmer", x, y + 30))
        return x, y

    def windmill(s, x, y, ruined=False):
        if s.zone == "westfall":
            s.near(s.kit["westfall-pola"][11 if ruined else 10], x, y, 46, shadow=.45, lift=6, block=True, grow=2, tol=.01)
        else:
            s.near(s.kit["gospodarcze"][1], x, y, 66, shadow=.45, lift=5, block=True, grow=2, tol=.02)

    def orchard(s, centre, count, dead=False):
        rng = s.rng
        fruit = s.bag("cienie") if dead else s.bag("owocowe-i-kwitnace")
        made = 0
        for _ in range(900):
            if made >= count:
                break
            a, r = rng.uniform(0, 6.283), rng.uniform(70, 260)
            cx, cy = centre[0] + np.cos(a) * r, centre[1] + np.sin(a) * r * .8
            if not s.inside(cx, cy, 70) or s.M.occ[int(cy) - 40:int(cy) + 40, int(cx) - 55:int(cx) + 55].mean() > .02:
                continue
            s.clear(cx, cy, 70, 55)
            lean, bend = rng.uniform(-.25, .25), rng.uniform(-9, 9)
            for row in range(4):
                for col in range(5):
                    if abs(col - 2) + abs(row - 1.5) > 3 or rng.random() < .1:
                        continue
                    s.put(fruit(), cx + (col - 2) * 24 + (row - 1.5) * 24 * lean + rng.uniform(-3, 3), cy + (row - 1.5) * 23 + np.sin(col * .8) * bend + rng.uniform(-3, 3), rng.uniform(19, 23), angle=rng.uniform(0, 360), shadow=.45, lift=4, canopy=True, grow=0, tol=.1)
            cv2.rectangle(s.M.occ, (int(cx) - 55, int(cy) - 46), (int(cx) + 55, int(cy) + 46), 1, -1)
            s.fields.append((cx, cy))
            made += 1

    # ---------- wild places ----------
    def rocks(s, x, y, rx, ry, big, small=8):
        rng = s.rng
        cliffs, boulders = s.bag("wzgorza", "skarpy"), s.bag("glazy")
        for _ in range(big):
            s.near(s.one("skarpy", 0, 4, 5) if rng.random() < .6 else s.one("wzgorza", 0, 1, 2), x + rng.uniform(-rx, rx), y + rng.uniform(-ry, ry), rng.uniform(60, 105), reach=90, shadow=.45, lift=5, block=True, grow=1, tol=.06)
        s.scatter(boulders, x, y, rx * 1.3, ry * 1.3, 17, small, shadow=.4, lift=2, block=True)

    def mine(s, folk):
        rng, C = s.rng, s.C
        spot = s.near(s.kit["skarpy"][8], C[0] - 40, C[1] - 70, 104, shadow=.45, lift=5, block=True, grow=2, tol=.02) or (C[0], C[1] - 60)
        x, y = spot
        s.anchors["ore"] = (x, y + 40)
        s.anchors["stone"] = (x + 50, y + 20)
        s.clear(x, y + 40, 130, 100)
        s.yard(x, y + 46, 62, 40)
        s.lane(x, y + 36)
        for dx, dy in ((-70, -6), (68, -10), (-30, -55), (45, -50), (-115, 20), (110, 18)):
            s.near(s.one("skarpy", 0, 4, 5), x + dx, y + dy, rng.uniform(76, 100), reach=30, shadow=.45, lift=5, block=True, grow=0, tol=.1)
        s.rocks(x, y - 30, 170, 90, 4, 22)
        for name, i, size in (("narzedzia-i-prace", 13, 14), ("narzedzia-i-prace", 14, 14), ("wozy", 5, 16), ("wozy", 6, 18), ("skrzynie-beczki-worki", 1, 11), ("narzedzia-i-prace", 0, 12), ("lesne-drobiazgi", 14, 11)):
            s.near(s.kit[name][i], x + rng.uniform(-70, 70), y + rng.uniform(30, 75), size, shadow=.45, lift=2, tol=.02)
        s.people_camp(folk, x, y + 90, 3)

    def people_camp(s, folk, x, y, tents):
        """Tents, fires and belongings of whoever lives here."""
        rng = s.rng
        k = s.kit
        if folk == "gnoll":
            dwell = [k["skromne-chaty"][i] for i in (10, 7, 4, 8)]
            extra = [k["lesne-drobiazgi"][12], k["duskwood-detale"][14], k["lesne-drobiazgi"][4]]
        elif folk == "kobold":
            dwell = [k["skromne-chaty"][i] for i in (15, 3, 4, 11)]
            extra = [k["narzedzia-i-prace"][13], k["narzedzia-i-prace"][12], k["oboz"][12]]
        elif folk == "murloc":
            dwell = [k["skromne-chaty"][i] for i in (5, 7, 10)]
            extra = [k["pomosty-i-lodzie"][6], k["pomosty-i-lodzie"][8]]
        elif folk == "ogre":
            dwell = [k["skromne-chaty"][i] for i in (10, 7)]
            extra = [k["lesne-drobiazgi"][12], k["duskwood-detale"][14]]
        elif folk in ("bandit", "orc"):
            dwell = [k["oboz"][i] for i in (0, 1, 3)]
            extra = [k["oboz"][i] for i in (8, 9, 10, 12, 14)]
        else:
            dwell = [k["oboz"][i] for i in (0, 3)]
            extra = [k["oboz"][i] for i in (12, 14)]
        s.yard(x, y, 30 + tents * 7, 22 + tents * 5)
        s.clear(x, y, 60 + tents * 14, 48 + tents * 11)
        fire = s.near(k["oboz"][4 if folk != "hermit" else 5], x, y, 17, shadow=.35, lift=1.5, grow=0, tol=.05)
        if fire:
            s.fires.append((fire[0], fire[1], .85))
        for i in range(tents):
            a = i / max(tents, 1) * 6.283 + rng.uniform(-.3, .3)
            r = 34 + tents * 4 + rng.uniform(-6, 14)
            s.near(dwell[rng.integers(len(dwell))], x + np.cos(a) * r, y + np.sin(a) * r * .75, rng.uniform(25, 32), reach=220, angle=rng.uniform(-20, 20), shadow=.5, lift=3, block=True, grow=2, tol=.01)
        for _ in range(3 + tents):
            s.near(extra[rng.integers(len(extra))], x + rng.uniform(-60, 60), y + rng.uniform(-45, 45), rng.uniform(9, 15), reach=80, shadow=.4, lift=1.5, tol=.03)
        s.lane(x, y)

    def camp(s, folk, spec):
        rng, C = s.rng, s.C
        spot = np.array([C[0] - 30, C[1] - 40])
        if spec.get("cave"):
            q = s.near(s.kit["skarpy"][7], spot[0] - 60, spot[1] - 60, 70, shadow=.45, lift=5, block=True, grow=1, tol=.03)
            if q:
                s.rocks(q[0], q[1] - 20, 90, 60, 3, 10)
        if spec.get("hill"):
            s.rocks(spot[0] - 120, spot[1] - 40, 90, 70, 4, 14)
        if folk == "shack":
            s.farmstead(spot[0], spot[1], small=True)
            s.put(s.kit["ogrodki"][6], spot[0] - 45, spot[1] + 30, 26, tol=.2)
            return
        tents = {"gnoll": 6, "bandit": 5, "ogre": 3, "hermit": 1, "murloc": 4, "kobold": 4}.get(folk, 4)
        centre = spot
        if folk == "murloc" and s.water.any():
            d = cv2.distanceTransform(1 - s.water, cv2.DIST_L2, 3)
            ys, xs = np.nonzero((d > 45) & (d < 75) & (s.M.occ == 0))
            if len(xs):
                i = np.argmin((xs - C[0]) ** 2 + (ys - C[1]) ** 2)
                centre = np.array([xs[i], ys[i]], float)
            s.pier(centre, boats=1)
        if "icon" in spec:
            return
        s.people_camp(folk, centre[0], centre[1], tents)
        if folk in ("gnoll", "bandit", "ogre"):
            for i in range(2):
                a = rng.uniform(0, 6.283)
                s.people_camp(folk, centre[0] + np.cos(a) * 190, centre[1] + np.sin(a) * 150, 2)
        if folk in ("gnoll", "ogre"):
            # A ring of sharpened stakes, open towards the road.
            for a in np.linspace(0, 6.283, 40)[:-1]:
                p = centre + [np.cos(a) * 118, np.sin(a) * 92]
                if a % 1.9 > .55:
                    s.fence(p, p + [-np.sin(a) * 17, np.cos(a) * 14], s.kit["ploty-drewniane"][12])

    def ruins(s, spec):
        rng, C = s.rng, s.C
        walls = [s.kit["mury-obronne"][i] for i in (1, 0, 8)]
        spot = np.array([C[0], C[1] - 30])
        if "icon" not in spec:
            _, _, poor = s.houses_set(True)
            broken = {"westfall": [s.kit["westfall-domy"][6], s.kit["westfall-domy"][5]],
                      "duskwood": [s.kit["duskwood-domy"][4], s.kit["duskwood-domy"][8]],
                      "elwynn": [s.kit["domy-nietypowe"][5], s.kit["skromne-chaty"][12]]}[s.zone]
            s.clear(spot[0], spot[1], 190, 150)
            for i in range(7):
                s.near(broken[i % len(broken)], spot[0] + rng.uniform(-110, 110), spot[1] + rng.uniform(-80, 80), rng.uniform(28, 38), angle=rng.uniform(-30, 30), shadow=.45, lift=3, block=True, grow=2, tol=.02)
            for _ in range(14):
                s.near(walls[rng.integers(3)], spot[0] + rng.uniform(-150, 150), spot[1] + rng.uniform(-110, 110), rng.uniform(26, 44), reach=60, angle=rng.uniform(-90, 90), shadow=.4, lift=2.5, block=True, grow=1, tol=.03)
        rubble = s.bag("glazy")
        s.scatter(rubble, spot[0], spot[1], 190, 140, 13, 24, shadow=.4, lift=1.5, block=True)
        planks = s.kit["westfall-pola"][14]
        s.scatter(lambda: planks, spot[0], spot[1], 150, 110, 14, 6, shadow=.3, lift=1, tol=.05)
        if spec.get("folk") == "orc":
            s.people_camp("orc", spot[0] + 120, spot[1] + 90, 3)

    def graves(s, x, y, rows=4, cols=6):
        """A small graveyard behind an iron fence."""
        rng = s.rng
        spot = None
        for _ in range(300):
            qx, qy = x + rng.uniform(-220, 220), y + rng.uniform(-170, 170)
            if s.inside(qx, qy, 70) and s.M.occ[int(qy) - 40:int(qy) + 40, int(qx) - 55:int(qx) + 55].mean() < .02:
                spot = (qx, qy)
                break
        if not spot:
            return
        x, y = spot
        s.clear(x, y, 80, 62)
        s.yard(x, y, 46, 34)
        stone = [s.kit["drobne-miejskie"][11], s.kit["drobne-miejskie"][12], s.kit["duskwood-detale"][8], s.kit["duskwood-detale"][10]]
        for r in range(rows):
            for c in range(cols):
                if rng.random() < .85:
                    s.put(stone[rng.integers(4 if rng.random() < .2 else 2)], x + (c - (cols - 1) / 2) * 17, y + (r - (rows - 1) / 2) * 18, rng.uniform(12, 15), angle=rng.uniform(-8, 8), shadow=.45, lift=1.5, grow=0, force=True)
        w, h = cols * 17 / 2 + 8, rows * 18 / 2 + 8
        rail = s.kit["duskwood-detale"][4]
        for a, b in (((-w, -h), (w, -h)), ((w, -h), (w, h)), ((-w, h), (-10, h)), ((10, h), (w, h)), ((-w, -h), (-w, h))):
            s.fence(np.array([x + a[0], y + a[1]]), np.array([x + b[0], y + b[1]]), rail, seg=22)
        cv2.rectangle(s.M.occ, (int(x - w), int(y - h)), (int(x + w), int(y + h)), 1, -1)
        s.lane(x, y + h + 4)

    def garrison(s, spec):
        rng, C = s.rng, s.C
        if "icon" in spec:
            x, y = s.icon(*spec["icon"])
        else:
            x, y = C[0], C[1] - 40
            a = s.near(s.kit["wojskowe"][2], x, y - 40, 92, shadow=.45, lift=5, block=True, grow=2, tol=.02) or (x, y)
            s.near(s.kit["wojskowe"][0], a[0] - 90, a[1] + 30, 78, shadow=.45, lift=4, block=True, grow=2, tol=.02)
            s.near(s.kit["wojskowe"][1], a[0] + 90, a[1] + 30, 62, shadow=.45, lift=4, block=True, grow=2, tol=.02)
            x, y = a
            s.yard(x, y + 40, 120, 70)
            s.clear(x, y + 20, 210, 160)
            s.lane(x, y + 48)
        for _ in range(4):
            s.near(s.one("oboz", 0, 1), x + rng.uniform(-190, 190), y + rng.uniform(60, 170), 22, shadow=.5, lift=3, block=True, grow=2, tol=.01)
        for i in (8, 9, 10, 11, 13, 4):
            s.near(s.kit["oboz"][i], x + rng.uniform(-170, 170), y + rng.uniform(50, 160), 14, shadow=.4, lift=2, tol=.02)
        s.work.append(("townsman", x, y + 90))

    def gate(s):
        """A wall across the road with towers at the opening."""
        C = s.C
        _, t = s.road_near(*C)
        n = np.array([-t[1], t[0]])
        q, _ = s.road_near(*C)
        for side in (1, -1):
            s.put(s.kit["mury-obronne"][2], *(q + n * side * 26), 30, shadow=.45, lift=5, block=True, force=True)
            for k in range(7):
                p = q + n * side * (52 + k * 30)
                if s.inside(*p, 16) and not s.water[int(p[1]), int(p[0])] and s.rdist[int(p[1]), int(p[0])] > 16:
                    angle = -np.degrees(np.arctan2(n[1], n[0]))
                    s.put(s.kit["mury-obronne"][0], p[0], p[1], 33, angle=((angle + 90) % 180) - 90, shadow=.45, lift=4, block=True, force=True)
        s.clear(q[0], q[1], 220, 170)
        s.near(s.kit["wojskowe"][1], q[0] + t[0] * 70 + n[0] * 70, q[1] + t[1] * 70 + n[1] * 70, 62, shadow=.45, lift=4, block=True, grow=2, tol=.02)
        for _ in range(3):
            s.near(s.one("oboz", 0, 1), q[0] - t[0] * 80 + n[0] * 70, q[1] - t[1] * 80 + n[1] * 70, 22, shadow=.5, lift=3, block=True, grow=2, tol=.01)

    def tower(s, spec):
        C = s.C
        if "icon" in spec:
            x, y = s.icon(spec["icon"][0], spec["icon"][1], C[0] - 40, C[1] - 70)
        else:
            x, y = s.near(s.kit["wojskowe"][1], C[0] - 30, C[1] - 60, 92, shadow=.45, lift=7, block=True, grow=2, tol=.02) or C
            s.clear(x, y, 110, 90)
            s.lane(x, y + 24)
        s.rocks(x, y - 20, 110, 70, 2, 8)
        if spec.get("camp"):
            s.people_camp("bandit" if spec.get("folk") == "bandit" else "army", x + 80, y + 60, 3)
        elif spec.get("folk") == "bandit":
            s.people_camp("bandit", x + 90, y + 80, 2)

    def lumber(s, spec):
        rng, C = s.rng, s.C
        if "icon" in spec:
            x, y = s.icon(*spec["icon"])
        elif spec.get("grove"):
            x, y = C[0], C[1] - 30
            s.clear(x, y, 130, 100)
        else:
            lodge = s.one("duskwood-domy", 3, 5) if s.zone == "duskwood" else s.kit["domy-srednie"][7]
            x, y = s.near(lodge, C[0] - 30, C[1] - 50, 38, shadow=.5, lift=4, block=True, grow=2, tol=.02) or C
            s.homes.append((x, y, 38, np.array([1.0, 0]), np.array([0, -1.0])))
            s.chimneys.append((x, y))
            s.yard(x, y + 10, 70, 48)
            s.clear(x, y, 150, 115)
            s.lane(x, y + 22)
            s.near(s.kit["rzemioslo"][1], x + 70, y + 20, 56, shadow=.45, lift=3, block=True, grow=1, tol=.02)
        s.anchors["wood"] = (x + 90, y + 40)
        # Felled ground all round: stumps, logs, stacks and carts.
        for cx, cy in ((x - 130, y + 40), (x + 140, y - 50), (x + 20, y + 130)):
            s.clear(cx, cy, 80, 60)
            s.scatter(s.bag("lesne-drobiazgi"), cx, cy, 75, 55, 13, 16, shadow=.4, lift=1.5, tol=.03)
        logs = [s.kit["lesne-drobiazgi"][5], s.kit["narzedzia-i-prace"][0], s.kit["narzedzia-i-prace"][13], s.kit["wozy"][4]]
        for _ in range(14):
            s.near(logs[rng.integers(4)], x + rng.uniform(-90, 90), y + rng.uniform(20, 90), rng.uniform(14, 20), angle=rng.uniform(-30, 30), shadow=.45, lift=2, block=True, tol=.03)
        for i in (1, 2):
            s.near(s.kit["narzedzia-i-prace"][i], x + rng.uniform(-60, 60), y + rng.uniform(30, 70), 13, shadow=.45, lift=2, tol=.03)
        s.work.append(("farmer", x, y + 60))

    def quarry(s, folk):
        rng, C = s.rng, s.C
        x, y = s.near(s.kit["wzgorza"][3], C[0] - 40, C[1] - 90, 190, shadow=.35, lift=4, block=True, grow=2, tol=.02) or (C[0], C[1] - 80)
        s.anchors["stone"] = (x, y + 40)
        s.clear(x, y + 40, 180, 140)
        s.near(s.kit["wzgorza"][3], x + 190, y + 60, 110, shadow=.35, lift=3, block=True, grow=1, tol=.03)
        s.rocks(x, y - 40, 190, 80, 4, 20)
        s.yard(x + 20, y + 110, 80, 40)
        stone = [s.kit["narzedzia-i-prace"][12], s.kit["narzedzia-i-prace"][11], s.kit["glazy"][3], s.kit["wozy"][0], s.kit["wozy"][5]]
        for _ in range(16):
            s.near(stone[rng.integers(5)], x + rng.uniform(-90, 110), y + rng.uniform(80, 150), rng.uniform(12, 18), angle=rng.uniform(-30, 30), shadow=.45, lift=2, tol=.03)
        s.lane(x + 20, y + 110)
        if folk:
            s.people_camp(folk, x - 150, y + 110, 3)
        else:
            for i in range(3):
                s.near(s.one("oboz", 0, 3), x - 120 + i * 40, y + 120, 22, shadow=.5, lift=3, block=True, grow=2, tol=.01)

    def crossroads(s):
        C = s.C
        q, t = s.road_near(*C)
        n = np.array([-t[1], t[0]])
        s.near(s.kit["drobne-miejskie"][4], q[0] + n[0] * 18, q[1] + n[1] * 18, 14, shadow=.45, lift=2, tol=.2)
        s.near(s.kit["miedze-i-drogi-polne"][15], q[0] - n[0] * 30, q[1] - n[1] * 30, 17, shadow=.45, lift=2, tol=.2)
        s.near(s.kit["wozy"][6], q[0] + t[0] * 40 + n[0] * 22, q[1] + t[1] * 40 + n[1] * 22, 20, shadow=.4, lift=2, tol=.1)
        s.clear(q[0], q[1], 80, 60)
        for side in (1, -1):
            s.lamps.append(q + n * side * 13 + t * side * 11)

    def pond(s, spec):
        C = s.C
        if not (cv2.distanceTransform(1 - s.water, cv2.DIST_L2, 3)[int(C[1]), int(C[0])] < 320 and s.water.sum() > 3000):
            # The lake of the lore, where the world map has none in the picture.
            m = np.zeros((H, W), np.uint8)
            # Goldshire's lake lies east of the village.
            a = -.3 if spec.get("lake") else s.rng.uniform(0, 6.283)
            size = (150, 105) if spec.get("lake") else (105, 70)
            for d in np.linspace(a, a + 6.283, 9)[:-1]:
                at = (int(C[0] + np.cos(d) * 230), int(C[1] + np.sin(d) * 170))
                probe = np.zeros_like(m)
                cv2.ellipse(probe, at, size, np.degrees(a), 0, 360, 1, -1)
                if s.inside(*at, 90) and not (probe & (s.rdist < 30)).any():
                    s.extra_water = probe
                    return
        return

    # ---------- what stands here ----------
    def compose(s):
        spec, C, rng = s.spec, s.C, s.rng
        kind = spec["kind"]
        folk = spec.get("folk")
        if kind == "village":
            if "icon" in spec:
                s.icon(spec["icon"][0], spec["icon"][1], C[0] - 30, C[1] - 90)
            s.village(int(round(spec.get("houses", 10) * 1.3)), ruined=spec.get("ruined", False))
            s.yards_and_clutter(spec.get("ruined", False))
            if s.zone != "duskwood":
                s.fields_round(C, 7 if s.zone == "westfall" else 5, spec.get("crop", "wheat"), 190, 380)
                if s.zone == "westfall":
                    s.windmill(C[0] + 230, C[1] - 120, spec.get("ruined", False))
            if spec.get("crop") == "vineyard":
                s.fields_round(C, 3, "vineyard", 150, 320, (100, 80))
            if s.zone == "duskwood":
                s.graves(*C)
        elif kind == "farm":
            ruined = spec.get("ruined", False)
            at = s.farmstead(C[0] - 30, C[1] - 40, ruined, spec.get("small", False)) or C
            if spec.get("many"):
                for dx, dy in ((-330, 120), (300, 150), (280, -190)):
                    s.farmstead(C[0] + dx, C[1] + dy, ruined, True)
            count = 2 if s.zone == "duskwood" else (4 if spec.get("small") else 11 if spec.get("many") else 8)
            s.fields_round(at, count, "burnt" if spec.get("burnt") else "wheat", 85, 320)
            if s.zone != "duskwood" and not spec.get("small"):
                s.windmill(at[0] - 120, at[1] - 80, ruined)
            if s.zone == "elwynn":
                s.orchard(at, 1)
        elif kind == "vineyard":
            at = s.farmstead(C[0] - 20, C[1] - 40) or C
            s.fields_round(at, 10, "vineyard", 75, 330, (115, 85))
            s.near(s.kit["sprzet-rolny"][9], at[0] + 40, at[1] + 40, 16, tol=.02)
            if folk:
                s.people_camp(folk, C[0] + 260, C[1] + 150, 2)
        elif kind == "orchard":
            ruined = spec.get("ruined", False)
            at = s.farmstead(C[0] - 20, C[1] - 40, ruined) or C
            s.orchard(at, 7, dead=ruined)
        elif kind == "pumpkins":
            ruined = spec.get("ruined", False)
            at = s.farmstead(C[0] - 20, C[1] - 40, ruined) or C
            patch = s.kit["westfall-pola"][6] if s.zone == "westfall" else s.kit["ogrodki"][6]
            made = 0
            for _ in range(900):
                if made >= 6:
                    break
                a, r = rng.uniform(0, 6.283), rng.uniform(80, 260)
                cx, cy = at[0] + np.cos(a) * r, at[1] + np.sin(a) * r * .8
                if s.inside(cx, cy, 70) and s.M.occ[int(cy) - 34:int(cy) + 34, int(cx) - 46:int(cx) + 46].mean() < .02:
                    for row in range(2):
                        for col in range(3):
                            s.put(patch, cx + (col - 1) * 29, cy + (row - .5) * 29, 31, angle=rng.uniform(-6, 6), shadow=.15, lift=1, force=True)
                    s.clear(cx, cy, 70, 52)
                    s.fields.append((cx, cy))
                    made += 1
            s.fields_round(at, 3, "wheat", 130, 320)
            if folk:
                s.people_camp(folk, C[0] + 240, C[1] + 160, 2)
        elif kind == "mine":
            s.mine(folk)
        elif kind == "quarry":
            s.quarry(folk)
        elif kind == "lumber":
            s.lumber(spec)
        elif kind == "camp":
            if "icon" in spec:
                s.icon(spec["icon"][0], spec["icon"][1], C[0] - 30, C[1] - 60)
            s.camp(folk, spec)
            if spec.get("graves"):
                s.graves(*C, rows=3, cols=4)
        elif kind == "ruins":
            if "icon" in spec:
                s.icon(spec["icon"][0], spec["icon"][1], C[0] - 30, C[1] - 60)
            s.ruins(spec)
            if spec.get("graves"):
                s.graves(*C, rows=3, cols=5)
        elif kind == "garrison":
            s.garrison(spec)
        elif kind == "gate":
            s.gate()
        elif kind == "tower":
            s.tower(spec)
        elif kind == "temple":
            x, y = s.icon(spec["icon"][0], spec["icon"][1], C[0] - 30, C[1] - 70)
            s.fields_round((x, y), 5, "vineyard", 130, 320, (100, 80))
            s.scatter(s.bag("ogrodki"), x, y, 190, 140, 22, 4, shadow=.15, lift=1, tol=.02)
            s.work.append(("townsman", x, y + 90))
        elif kind == "crossroads":
            s.crossroads()
        elif kind == "port":
            if "icon" in spec:
                land = s.water_spot(C, 2, 30)
                at = land if land is not None else C
                s.icon(spec["icon"][0], spec["icon"][1], at[0] + 70, at[1])
            else:
                land = s.pier(C, 3)
                near = land if land is not None else C
                s.near(s.kit["pomosty-i-lodzie"][7], near[0] + 30, near[1] - 20, 30, shadow=.45, lift=3, block=True, tol=.05)
                for i in (6, 8):
                    s.near(s.kit["pomosty-i-lodzie"][i], near[0] + rng.uniform(-70, 70), near[1] + rng.uniform(-60, 60), 24, shadow=.4, lift=2, tol=.03)
                s.village(spec.get("houses", 4), fountain=False)
                s.yards_and_clutter()
        elif kind == "pond":
            if folk == "murloc":
                s.camp("murloc", spec)
            s.village(spec.get("houses", 4), fountain=False)
            s.yards_and_clutter()
            s.pier(C, 2)
        elif kind == "site":
            name, width = spec["icon"]
            if spec.get("sea"):
                s.harbour(name, width)
            elif spec.get("moat"):
                # A bridge over its own water, lying along the road it carries.
                _, t = s.road_near(*C)
                s.icon_over_road(name, width, -np.degrees(np.arctan2(t[1], t[0])))
            else:
                x, y = s.icon(name, width)
                if spec.get("huts"):
                    s.village(spec["huts"], fountain=False, radius=150)
                if spec.get("graves"):
                    s.graves(*C, rows=3, cols=5)
                s.work.append(("townsman", x, y + width * .4))
        if spec.get("sea") and kind == "camp":
            s.pier(C, 1)

    def harbour(s, name, width):
        """The docks turned to the sea, their piers standing out into the water."""
        y = int(s.C[1])
        wet = np.nonzero(s.water[y, :W // 2])[0]
        shore = wet.max() if len(wet) else s.C[0] - width
        x = shore + width * .22
        spr = s.icons[name]
        fp = s.M.footprint(spr, int(width), -90)
        s.M.take(fp, x, y)
        s.M.build[np.clip(fp[0] + y, 0, H - 1), np.clip(fp[1] + int(x), 0, W - 1)] = 1
        s.drawn.append((y - width, lambda: s.M.stamp(spr, x, y, width, -90, shadow=.4, lift=4)))
        s.clear(x + width * .2, y, width * .9, width * .9)
        q, _ = s.road_near(x + width * .45, y)
        s.paths.append(road_line(s.rng, (x + width * .42, y), q, 9))
        for _ in range(5):
            p = (shore - s.rng.uniform(30, 110), y + s.rng.uniform(-260, 260))
            if s.inside(*p, 20) and s.water[int(p[1]), int(p[0])] and abs(p[1] - y) > width * .55:
                s.M.stamp(s.one("pomosty-i-lodzie", 3, 4, 5), p[0], p[1], 34, angle=s.rng.uniform(-180, 180), shadow=.35, lift=2)

    def icon_over_road(s, name, width, angle):
        angle = ((angle + 90) % 180) - 90
        spr = s.icons[name]
        x, y = s.road_near(*s.C)[0]
        fp = s.M.footprint(spr, int(width), angle)
        s.M.take(fp, x, y)
        s.M.build[np.clip(fp[0] + int(y), 0, H - 1), np.clip(fp[1] + int(x), 0, W - 1)] = 1
        s.drawn.append((y - width, lambda: s.M.stamp(spr, x, y, width, angle, shadow=.4, lift=4)))
        s.clear(x, y, width * .8, width * .6)

    # ---------- land beyond the settlement ----------
    def countryside(s):
        """A few things far from the centre: outlying crofts, rocks, the odd camp fire."""
        rng = s.rng

        def far(rad, tries=600):
            for _ in range(tries):
                x, y = rng.uniform(40, W - 40), rng.uniform(40, H - 40)
                if np.hypot((x - s.C[0]) / 1.3, y - s.C[1]) > 330 and s.rdist[int(y), int(x)] > rad * .8 and s.wd[int(y), int(x)] > rad \
                        and s.M.occ[max(int(y - rad * .6), 0):int(y + rad * .6), max(int(x - rad * .6), 0):int(x + rad * .6)].mean() < .02:
                    return x, y
        kind = s.spec["kind"]
        crofts = {"village": 3, "farm": 1, "pond": 2}.get(kind, 1 if s.zone != "duskwood" else 0)
        for _ in range(crofts):
            p = far(90)
            if p:
                ruined = s.zone == "duskwood" or (s.zone == "westfall" and rng.random() < .5)
                at = s.farmstead(p[0], p[1], ruined, True)
                if at and s.zone != "duskwood":
                    s.fields_round(at, 2, "wheat", 70, 150, (100, 75))
        if s.zone == "westfall":
            # Abandoned strips of the farmers who fled.
            old = [((tx * .86).astype(np.uint8), r) for tx, r in s.crops("wheat")[:3]]
            for _ in range(4):
                p = far(110)
                if p:
                    s.patchwork(p[0], p[1], rng.uniform(120, 190), rng.uniform(90, 130), rng.uniform(-1.2, 1.2), old)
        if s.zone == "duskwood":
            s.blights(far)
        boulders = s.bag("glazy")
        hills = {"elwynn": 5, "westfall": 3, "duskwood": 3}[s.zone]
        for _ in range(hills):
            p = far(70)
            if p:
                s.put(s.one("wzgorza", 0, 1, 2), p[0], p[1], rng.uniform(95, 130), shadow=.45, lift=6, block=True, grow=2, tol=.05)
                s.scatter(boulders, p[0], p[1], 100, 80, 18, 4, shadow=.4, lift=2, block=True)
        for _ in range(8):
            p = far(40)
            if p:
                s.put(s.one("skarpy", 0, 4, 5), p[0], p[1], rng.uniform(52, 76), shadow=.45, lift=5, block=True, grow=1, tol=.05)
                s.scatter(boulders, p[0], p[1], 60, 45, 15, 3, shadow=.4, lift=2, block=True)
        for _ in range(60):
            p = far(16)
            if p:
                s.scatter(boulders, p[0], p[1], 24, 18, 15, int(rng.integers(1, 4)), shadow=.4, lift=2, block=True)
        # Ridge lines of the world map: broken cliffs, with gaps where roads go through.
        for f in s.info["features"]:
            if f["kind"] != "ridge":
                continue
            line = np.array([s.px(p) for p in f["points"]])
            for a, b in zip(line[:-1], line[1:]):
                for t in np.arange(0, 1, 40 / max(np.linalg.norm(b - a), 40)):
                    x, y = a + (b - a) * t + rng.uniform(-8, 8, 2)
                    if s.inside(x, y, 10) and s.rdist[int(y), int(x)] > 44:
                        s.put(s.one("skarpy", 0, 4, 5) if rng.random() < .75 else s.one("wzgorza", 0, 2), x, y, rng.uniform(64, 98), shadow=.45, lift=5, block=True, grow=0, tol=.5)
        if s.rock.any():
            ys, xs = np.nonzero(cv2.erode(s.rock, ell(31)))
            made = 0
            for i in rng.permutation(len(ys)):
                if made >= len(ys) // 3800:
                    break
                x, y = xs[i], ys[i]
                spr = s.one("wzgorza", 0, 1, 2) if rng.random() < .45 else s.one("skarpy", 0, 4, 5)
                size = rng.uniform(55, 110)
                s.drawn.append((y, lambda spr=spr, x=x, y=y, size=size: s.M.stamp(spr, x, y, size, shadow=.45, lift=6, block=True)))
                made += 1

    def blights(s, far):
        """Dead groves, forgotten graves and fallen walls in the clearings of Duskwood."""
        rng = s.rng
        dead = s.bag("cienie")
        eerie = [s.kit["duskwood-detale"][i] for i in (11, 12, 14)] + [s.kit["lesne-drobiazgi"][i] for i in (0, 1)]
        for k in range(7):
            p = far(80)
            if not p:
                continue
            x, y = p
            s.clear(x, y, rng.uniform(70, 110), rng.uniform(55, 85))
            s.yard(x, y, 48, 36)
            what = k % 3
            if what == 0:
                s.scatter(dead, x, y, 80, 62, 34, 11, shadow=.5, lift=5, canopy=True, tol=.08)
                s.scatter(lambda: eerie[rng.integers(len(eerie))], x, y, 70, 55, 15, 9, shadow=.35, lift=1.5, tol=.05)
            elif what == 1:
                stone = [s.kit["drobne-miejskie"][11], s.kit["drobne-miejskie"][12], s.kit["duskwood-detale"][10]]
                s.scatter(lambda: stone[rng.integers(3)], x, y, 55, 42, 13, 14, shadow=.45, lift=1.5, tol=.03)
                s.scatter(dead, x, y, 85, 66, 30, 4, shadow=.5, lift=5, canopy=True, tol=.05)
            else:
                s.near(s.kit["duskwood-domy"][4 if rng.random() < .5 else 8], x, y, 38, shadow=.45, lift=3, block=True, grow=1, tol=.05)
                for _ in range(4):
                    s.near(s.kit["mury-obronne"][rng.integers(2)], x + rng.uniform(-50, 50), y + rng.uniform(-40, 40), rng.uniform(24, 34), angle=rng.uniform(-90, 90), shadow=.4, lift=2, tol=.04)
                s.scatter(s.bag("glazy"), x, y, 65, 50, 12, 7, shadow=.4, lift=1.5)

    # ---------- forest and undergrowth ----------
    def forest(s):
        rng, M = s.rng, s.M
        dens = noise(rng, 110) * .4 + noise(rng, 48) * .35 + noise(rng, 21) * .25
        edge = np.minimum(np.minimum(s.xx, W - s.xx), np.minimum(s.yy, H - s.yy))
        dens += np.clip(1 - edge / 130, 0, 1) * .12
        open_ = cv2.GaussianBlur(s.clearing.astype(np.float32), (0, 0), 16) + (noise(rng, 30) - .5) * .5
        target = {"elwynn": .62, "westfall": .09, "duskwood": .7}[s.zone]
        if s.spec.get("rocky"):
            target *= 1 - s.spec["rocky"] * .45
        thr = np.quantile(dens, 1 - target)
        forest = (dens > thr) & (open_ < .22) & (s.rdist > 17) & (s.wd > 17) & (s.rock == 0)
        litter_tex = tex("sciolka-lisciasta", 620)
        P.paint(M.img, litter_tex, np.clip(cv2.GaussianBlur(P.up(cv2.erode(forest.astype(np.uint8), ell(9)).astype(np.float32)), (0, 0), 12) * 1.05, 0, .95))
        # Trodden ground goes on top of the grass.
        if s.paths:
            lm = P.up(line_mask(s.paths, 5) / 255.0)
            lm = cv2.GaussianBlur(lm, (0, 0), 2) * (.55 + .7 * P.up(noise(rng, 6)))
            P.paint(M.img, tex("droga-ubita", 520, (9, 9)), np.clip(lm, 0, 1) * .8)
        if s.yards.any():
            ym = cv2.GaussianBlur(s.yards.astype(np.float32), (0, 0), 6) * (noise(rng, 9) * .9 + .45)
            P.paint(M.img, tex("podworko", 520, (77, 13)), P.up(np.clip(ym, 0, 1)) * .85)
        d = P.up(1 - .22 * cv2.GaussianBlur(forest.astype(np.float32), (0, 0), 10))
        for y in range(0, OH, 512):
            M.img[y:y + 512] = (M.img[y:y + 512] * d[y:y + 512][..., None]).astype(np.uint8)
        del d

        broad = s.bag("deby", "liscaste")
        if s.zone == "duskwood":
            living, dead = broad, s.bag("cienie")
            broad = lambda: dead() if rng.random() < .18 else living()
        conifer, odd, young = s.bag("iglaste"), s.bag("specjalne"), s.bag("mlode-drzewka")
        bush = s.bag("krzewy")
        flower = s.bag("trawy-i-kwiaty")
        orch = s.bag("owocowe-i-kwitnace")
        litter = s.bag("lesne-drobiazgi")
        tumble = s.kit["westfall-pola"][15]
        conif, hue = noise(rng, 150), noise(rng, 75)

        def tree(spr, x, y, size, canopy=True):
            h = hue[int(np.clip(y, 0, H - 1)), int(np.clip(x, 0, W - 1))] - .5
            tone = np.array([1 - .16 * h, 1 + .1 * h, 1 + .22 * h], np.float32) * rng.uniform(.82, .98)
            a, f = rng.uniform(-14, 14), rng.random() < .5
            s.drawn.append((y + size * .1, lambda: M.stamp(spr, x, y, size, a, f, tone, .45, min(6, size * .14), canopy, False)))

        def room(x, y, r):
            xi, yi = int(x), int(y)
            if not (0 <= xi < W and 0 <= yi < H):
                return True
            k = int(r * .4)
            return s.rdist[yi, xi] > r * .5 + 7 and s.wd[yi, xi] > r * .45 and M.occ[max(yi - k, 0):yi + k + 1, max(xi - k, 0):xi + k + 1].mean() < .05

        for gy in range(-10, H + 20, 21):
            for gx in range(-10, W + 20, 21):
                x, y = gx + rng.uniform(-9, 9), gy + rng.uniform(-9, 9)
                xi, yi = int(np.clip(x, 0, W - 1)), int(np.clip(y, 0, H - 1))
                if not forest[yi, xi]:
                    continue
                isc = conif[yi, xi] > (.62 if s.zone != "duskwood" else .5)
                r = rng.random()
                if dens[yi, xi] - thr > .06 and r < .14:
                    spr = s.one("kepy", 3, 4) if isc else s.one("kepy", 0, 1, 2, 5, 6, 8)
                    size = rng.uniform(46, 62)
                elif r < .02:
                    spr, size = odd() if s.zone != "westfall" else s.one("specjalne", 4, 5, 6), rng.uniform(26, 36)
                else:
                    spr, size = (conifer(), rng.uniform(23, 34)) if isc else (broad(), rng.uniform(25, 40))
                if not room(x, y, size):
                    size *= .62
                    if not room(x, y, size):
                        continue
                tree(spr, x, y, size)
        if s.rock.any():
            ys, xs = np.nonzero(s.rock)
            for i in rng.permutation(len(ys))[:len(ys) // 1500]:
                x, y = xs[i] + rng.uniform(-6, 6), ys[i] + rng.uniform(-6, 6)
                if s.rdist[ys[i], xs[i]] > 24:
                    tree(conifer() if rng.random() < .75 else bush(), x, y, rng.uniform(16, 28))
        for gy in range(0, H, 13):
            for gx in range(0, W, 13):
                x, y = gx + rng.uniform(-6, 6), gy + rng.uniform(-6, 6)
                xi, yi = int(np.clip(x, 0, W - 1)), int(np.clip(y, 0, H - 1))
                if forest[yi, xi] or s.water[yi, xi] or s.rock[yi, xi] or s.rdist[yi, xi] < 10 or M.occ[yi, xi]:
                    continue
                rim, r, settled = dens[yi, xi] > thr - .07, rng.random(), open_[yi, xi] > .45
                if s.zone == "westfall":
                    if r < .02:
                        s.put(tumble, x, y, rng.uniform(10, 15), angle=rng.uniform(0, 360), shadow=.3, lift=1.2, grow=0, tol=.05)
                    elif r < .025 and not settled and room(x, y, 28):
                        tree(s.one("specjalne", 4, 5, 6) if rng.random() < .5 else broad(), x, y, rng.uniform(22, 32))
                    elif r < .11:
                        s.put(s.one("trawy-i-kwiaty", 1), x, y, rng.uniform(6, 11), angle=rng.uniform(0, 360), shadow=.12, lift=.8, grow=0, tol=.05, z=-2, take=False)
                    elif r < .125:
                        s.put(bush(), x, y, rng.uniform(8, 13), shadow=.35, lift=1.5, grow=0, tol=.05)
                    continue
                if rim and not settled and r < .3:
                    spr, size = (young(), rng.uniform(13, 21)) if rng.random() < .4 else (bush(), rng.uniform(10, 17))
                    if room(x, y, size):
                        tree(spr, x, y, size, canopy=False)
                elif open_[yi, xi] < .3 and r < .018:
                    size = rng.uniform(24, 36)
                    if room(x, y, size):
                        tree(broad() if rng.random() < .8 or s.zone == "duskwood" else orch(), x, y, size)
                elif r < (.05 if settled else .085):
                    s.put(bush(), x, y, rng.uniform(8, 13), shadow=.35, lift=1.5, grow=0, tol=.05)
                elif r < .2:
                    s.put(flower(), x, y, rng.uniform(7, 11), angle=rng.uniform(0, 360), shadow=.12, lift=.8, grow=0, tol=.05, z=-2, take=False)
                elif r < .215:
                    s.put(litter(), x, y, rng.uniform(9, 13), shadow=.35, lift=1.2, grow=0, tol=.05)
        if s.zone == "duskwood":
            # Webs, bones and dead roots in the dark between the trees.
            eerie = [s.kit["duskwood-detale"][i] for i in (11, 12, 14)]
            for _ in range(26):
                x, y = rng.uniform(30, W - 30), rng.uniform(30, H - 30)
                s.put(eerie[rng.integers(3)], x, y, rng.uniform(13, 22), angle=rng.uniform(0, 360), shadow=.3, lift=1, grow=0, tol=.02)

    # ---------- light ----------
    def lanterns(s):
        """Duskwood keeps lanterns along its lanes near people."""
        if s.zone != "duskwood":
            return
        rng = s.rng
        kind = s.spec["kind"]
        reach = 300 if kind == "village" else 150
        if kind in ("village", "crossroads", "site", "farm", "orchard", "temple", "lumber"):
            for line in s.lines:
                side = 1
                for i in range(6, len(line) - 6, 17):
                    t = line[i + 3] - line[i - 3]
                    n = np.array([-t[1], t[0]]) / max(np.linalg.norm(t), 1e-3)
                    p = line[i] + n * side * 9
                    side = -side
                    if s.inside(*p, 8) and np.linalg.norm(p - s.C) < reach and not s.water[int(p[1]), int(p[0])] \
                            and (kind == "village" or rng.random() < .4) and not s.M.build[int(p[1]), int(p[0])]:
                        s.lamps.append(p)
        for x, y, size, _, _ in s.homes:
            if rng.random() < .25:
                s.lamps.append(np.array([x + size * .5, y + size * .45]))

    def light(s):
        M = s.M
        if not s.lamps:
            return
        glow = np.zeros((H, W), np.float32)
        for x, y in s.lamps:
            if s.inside(x, y):
                cv2.circle(glow, (int(x), int(y)), 3, 1.0, -1)
        halo = P.up(np.clip(cv2.GaussianBlur(glow, (0, 0), 10) * 20, 0, 1))
        for y in range(0, OH, 512):
            a = halo[y:y + 512][..., None]
            reg = M.img[y:y + 512].astype(np.float32)
            M.img[y:y + 512] = np.clip(reg * (1 + a * np.array([.22, .66, 1.0], np.float32)) + a * np.array([2, 12, 24], np.float32), 0, 255).astype(np.uint8)
        for x, y in s.lamps:
            if s.inside(x, y, 3):
                p = (int(x * K), int(y * K))
                cv2.circle(M.img, p, int(1.9 * K), (20, 26, 34), -1, cv2.LINE_AA)
                cv2.circle(M.img, p, int(1.3 * K), (70, 170, 250), -1, cv2.LINE_AA)
                cv2.circle(M.img, p, int(.6 * K), (190, 240, 255), -1, cv2.LINE_AA)

    def grade(s):
        """A final common tone. The game adds Westfall's yellow and Duskwood's grey on top (atmosphere.ts)."""
        M = s.M
        hsv = cv2.cvtColor(M.img, cv2.COLOR_BGR2HSV)
        hsv[..., 1] = (hsv[..., 1].astype(np.float32) * .93).astype(np.uint8)
        M.img = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)
        del hsv
        blur = cv2.GaussianBlur(M.img, (0, 0), 1.0)
        M.img = cv2.addWeighted(M.img, 1.22, blur, -.22, 0)
        del blur
        if s.zone == "elwynn":
            ref = s.reference
            small = cv2.cvtColor(cv2.resize(M.img, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
            mm, msd = small.mean(0), small.std(0)
            gain = 1 + (ref[1] / np.maximum(msd, 1) - 1) * .6
            shift = (ref[0] - mm) * .95 + np.array([6, 0, 2], np.float32)
            for y in range(0, OH, 512):
                lab = cv2.cvtColor(M.img[y:y + 512], cv2.COLOR_BGR2LAB).astype(np.float32)
                M.img[y:y + 512] = cv2.cvtColor(np.clip((lab - mm) * gain + mm + shift, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
            return
        s.water_full = cv2.resize(s.water, (OW, OH), interpolation=cv2.INTER_NEAREST)
        for y in range(0, OH, 512):
            im = M.img[y:y + 512].astype(np.float32)
            if s.zone == "westfall":
                hv = cv2.cvtColor(M.img[y:y + 512], cv2.COLOR_BGR2HSV)
                green = (hv[..., 0] >= 24) & (hv[..., 0] <= 90) & (hv[..., 1] > 40) & (s.water_full[y:y + 512] == 0)
                hv[..., 0] = np.where(green, (27 + (np.clip(hv[..., 0], 24, 90) - 24) * .12).astype(np.uint8), hv[..., 0])
                hv[..., 1] = np.where(s.water_full[y:y + 512] == 0, (hv[..., 1] * .78).astype(np.uint8), hv[..., 1])
                im = cv2.cvtColor(hv, cv2.COLOR_HSV2BGR).astype(np.float32) * np.array([.98, .98, .97], np.float32)
            else:
                lum = (im @ np.array([.11, .59, .30], np.float32))[..., None]
                im = (lum + (im - lum) * .9) * np.array([1.12, 1.1, 1.08], np.float32) + 4
            M.img[y:y + 512] = np.clip(im, 0, 255).astype(np.uint8)

    # ---------- build ----------
    def build(s):
        s.geography()
        s.extra_water = None
        if s.spec["kind"] == "pond" or s.spec.get("lake"):
            s.pond(s.spec)
            if s.extra_water is not None:
                wob = (s.xx + (noise(s.rng, 30) - .5) * 50).astype(np.float32), (s.yy + (noise(s.rng, 30) - .5) * 50).astype(np.float32)
                s.water |= cv2.remap(s.extra_water, wob[0], wob[1], cv2.INTER_NEAREST)
                s.wd = cv2.distanceTransform(1 - s.water, cv2.DIST_L2, 3)
        s.neighbours_then_ground()
        s.roads_and_water()
        s.shore()
        s.compose()
        s.glimpses()
        s.countryside()
        s.forest()
        s.lanterns()
        for _, fn in sorted(s.drawn, key=lambda d: d[0]):
            fn()
        s.grade()
        s.light()

    # ---------- the game's layers ----------
    def save(s, out):
        M = s.M
        folder = os.path.join(out, s.place)
        os.makedirs(folder, exist_ok=True)
        px = (1536, 1024)                  # the picture's own coordinates in the game
        # The crowns and the water lie over the map, so they are saved as sharp as the map itself
        # (Arek 2026-12-30: smaller layers made trees and houses look worse).
        size = (OW, OH)                     # the whole painting, nothing thrown away (Arek 2026-12-30)
        base = cv2.resize(M.img, size, interpolation=cv2.INTER_AREA)
        cv2.imwrite(f"{folder}/map.webp", base, [cv2.IMWRITE_WEBP_QUALITY, 86])
        canopy = cv2.resize(M.canopy, px, interpolation=cv2.INTER_AREA)
        canopy[canopy < 40] = 0
        # Crowns and water are masks only: the game cuts their colours out of the map itself
        # ("layers": "mask" in place.json), so they are exactly as sharp as the ground.
        blank = np.zeros((px[1], px[0], 3), np.uint8)
        cv2.imwrite(f"{folder}/canopy.webp", np.dstack([blank, canopy]), [cv2.IMWRITE_WEBP_QUALITY, 80])
        wet = cv2.resize((s.water & (1 - s.decks)).astype(np.float32), px, interpolation=cv2.INTER_LINEAR)
        # Ponds, springs and falls painted into pictures ripple too.
        wet = np.maximum(wet, cv2.resize(M.ripple, px, interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
        wet = cv2.GaussianBlur(wet, (9, 9), 0)
        # Written even when the place is dry: the game loads it for every painted place.
        cv2.imwrite(f"{folder}/water.webp", np.dstack([np.zeros((px[1], px[0], 3), np.uint8), (wet * 255).astype(np.uint8)]), [cv2.IMWRITE_WEBP_QUALITY, 80])

        cano = cv2.resize(M.canopy, (W, H), interpolation=cv2.INTER_AREA)
        walk = np.full((H, W), 170, np.uint8)
        walk[cano > 128] = 255
        walk[M.block > 0] = 0
        walk[(s.road > 0) | (s.decks > 0)] = 85
        cv2.imwrite(f"{folder}/walk.png", cv2.resize(walk, (px[0] // 4, px[1] // 4), interpolation=cv2.INTER_NEAREST))

        to_px = lambda p: [int(round(p[0] * px[0] / W)), int(round(p[1] * px[1] / H))]
        centre, routes = s.routes(walk)
        place = {"place": s.place, "region": s.info["region"], "view": s.info["view"], "px": list(px), "layers": "mask",
                 "centre": to_px(centre), "resourceAnchors": s.resource_anchors(centre, to_px),
                 "routes": [{"to": r["to"], "toId": r["toId"], "kind": r["kind"], "exit": to_px(r["path"][1]),
                             "path": [to_px(p) for p in r["path"]]} for r in routes]}
        with open(f"{folder}/place.json", "w") as f:
            json.dump(place, f, separators=(",", ":"))
        # Every lived-in house may smoke, not only those picked while building.
        smoke = list(s.chimneys)
        if not s.spec.get("ruined"):
            smoke += [(h[0], h[1]) for h in s.homes if all(np.hypot(h[0] - c[0], h[1] - c[1]) > 20 for c in smoke)]
        fx = {"chimneys": [to_px(p) for p in smoke if s.inside(*p)][:24],
              "fires": [to_px(p[:2]) + [p[2]] for p in s.fires],
              "fountains": [to_px(p[:2]) + [p[2]] for p in s.fountains]}
        if s.spec.get("falls"):
            # Given as fractions of the landmark's picture, from its middle.
            x, y, width = s.icon_at[:3]
            dx0, dy0, dx1, dy1, w = s.spec["falls"]
            fx["falls"] = [to_px((x + dx0 * width, y + dy0 * width)) + to_px((x + dx1 * width, y + dy1 * width)) + [round(w * width * .8)]]
        villagers = s.villagers(to_px)
        if villagers:
            fx["people"] = villagers
        with open(f"{folder}/fx.json", "w") as f:
            json.dump(fx, f, separators=(",", ":"))

    def villagers(s, to_px):
        lived = s.spec["kind"] in ("village", "farm", "vineyard", "orchard", "pumpkins", "port", "pond", "temple")
        if not lived or s.spec.get("ruined") or len(s.homes) == 0:
            return None
        work = [{"kind": k if s.spec["kind"] == "village" else "farmer", "at": to_px((x, y)), "r": 14}
                for k, x, y in s.work[:6] if s.inside(x, y, 20)]
        for x, y in s.fields[:4]:
            work.append({"kind": "farmer", "at": to_px((x, y)), "r": 18})
        return {"scale": .5, "walkers": min(12, max(2, len(s.homes) // 2)), "shelters": [to_px((h[0], h[1])) for h in s.homes[:8]], "work": work}

    def routes(s, walk):
        """For every way out of the picture, the path a column walks from just outside it to the centre."""
        half = cv2.resize(walk, (W // 4, H // 4), interpolation=cv2.INTER_NEAREST)
        cost = np.full(half.shape, 8.0)
        cost[half == 255] = 14.0
        cost[half == 85] = 1.0
        cost[half == 0] = 400.0
        road = cv2.resize(s.road | s.decks, (W // 4, H // 4), interpolation=cv2.INTER_AREA) > 0
        cost[road] = 1.0
        ys, xs = np.nonzero(road)
        if not len(xs):
            return s.C, []
        i = np.argmin((xs - s.C[0] / 4) ** 2 + (ys - s.C[1] / 4) ** 2)
        goal = (ys[i], xs[i])
        centre = np.array([xs[i] * 4, ys[i] * 4], float)
        routes = []
        for e in s.info["exits"]:
            p = s.px(e["at"])
            p = np.clip(p, [2, 2], [W - 3, H - 3])
            j = np.argmin((xs - p[0] / 4) ** 2 + (ys - p[1] / 4) ** 2)
            path, _ = route_through_array(cost, (ys[j], xs[j]), goal, fully_connected=True, geometric=True)
            pts = np.array([[c * 4, r * 4] for r, c in path], np.float32)
            simple = cv2.approxPolyDP(pts.reshape(-1, 1, 2), 3.5, False).reshape(-1, 2).tolist()
            x, y = simple[0]
            edge = min((x, "l"), (W - x, "r"), (y, "t"), (H - y, "b"))[1]
            outside = {"l": [-38, y], "r": [W + 38, y], "t": [x, -38], "b": [x, H + 38]}[edge]
            routes.append({"to": e["to"], "toId": e["toId"], "kind": e["kind"], "path": [outside] + simple})
        return centre, routes

    def resource_anchors(s, centre, to_px):
        """Where the game's markers for surveying and resources sit on the picture."""
        rng = np.random.default_rng(1)
        spots = {"survey": (centre[0], centre[1] + 42)}
        if s.fields:
            spots["food"] = s.fields[0]
        spots.update(s.anchors)
        return {k: to_px((np.clip(v[0], 30, W - 30), np.clip(v[1], 30, H - 30))) for k, v in spots.items()}


def reference_tone():
    here = os.path.dirname(os.path.abspath(__file__))
    img = cv2.imread(os.path.join(here, "../../art-inbox/goldshire-painting.webp"))
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    return lab.mean(0), lab.std(0)


def main(kit_path, world_path, out, ids):
    world = json.load(open(world_path))
    ref = reference_tone()
    loaded = {}
    for place in sorted(ids, key=lambda i: world[i]["zone"]):
        info = world[place]
        zone = info["zone"]
        if zone not in loaded:
            loaded = {zone: load_kit(kit_path, zone)}
        kit, icons = loaded[zone]
        scene = Scene(kit, icons, info, PLACES[place], place)
        scene.reference = ref
        scene.build()
        scene.save(out)
        print(place, "ok", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:] or list(PLACES))
