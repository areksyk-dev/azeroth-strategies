"""Visual polish pass for the pencil Elwynn atlas.

    python3 tools/atlas/polish_elwynn.py [public/art/atlases/elwynn-pencil.svg]

The atlas SVG is the source of truth (its generator is not in the repo), so this
script edits it in place. It is safe to re-run: everything it adds carries
`data-polish` and is removed first, and the forest seeds it needs are kept in
tools/atlas/elwynn-forest-seeds.json.

What it does:
  * forests: replaces the faded `continuous-forest` scatter with dense, fully
    inked "bouquets" of engraved groves, kept off roads, water, places, labels
  * small details: wayside shrines at junctions, plank bridges where roads cross
    rivers, hay stacks and stones on open ground
  * water labels for Crystal Lake and Mirror Lake, short creeks linking the
    hamlets of the same name to their lake
  * escarpments: drops the blurry raster cliff overlays and redraws the
    hachures as short tapered strokes
  * Stonemasons' Quarry and Stormwind Mountains: feathered vignette edges and
    rocks and firs around them, so they no longer float as round blobs
  * mountain tracks are drawn dashed, as footpaths
"""
from __future__ import annotations

import base64
import io
import json
import math
import random
import re
import sys
from pathlib import Path

import numpy as np
from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SVG = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/art/atlases/elwynn-pencil.svg"
WORLD = ROOT / "public/data/worlds/continent-1.json"
SEEDS = Path(__file__).with_name("elwynn-forest-seeds.json")
NS = "http://www.w3.org/2000/svg"
N = {"s": NS}
X0, Y0, W, H = 1696, 6550, 1506, 981
RES = 2  # mask pixels per world unit


def q(tag: str) -> str:
    return f"{{{NS}}}{tag}"


def el(tag: str, **attrs) -> etree._Element:
    node = etree.Element(q(tag))
    for key, value in attrs.items():
        node.set(key.replace("_", "-"), str(value))
    node.set("data-polish", "1")
    return node


def f1(v: float) -> str:
    return f"{v:.1f}"


# --------------------------------------------------------------------------- load
parser = etree.XMLParser(huge_tree=True, remove_blank_text=False)
tree = etree.parse(str(SVG), parser)
svg = tree.getroot()
defs = svg.find("s:defs", N)
for node in svg.xpath("//*[@data-polish]"):
    node.getparent().remove(node)

world = json.loads(WORLD.read_text())
ELWYNN = {r["id"] for r in world["regions"] if r["area"] == "a_region_18"}
features = {f["id"]: f for f in world["features"]}
roads = [r for r in world["roads"] if (r["a"] in ELWYNN or r["b"] in ELWYNN)]
rivers = [f for f in world["features"] if f["kind"] == "river" and f["id"].startswith("k18_")]
lakes = [f for f in world["features"] if f["kind"] == "lake" and f["id"].startswith("k18_")]
mountains = [f for f in world["features"] if f["kind"] == "mountains" and f["id"].startswith("k18_")]
ridges = [f for f in world["features"] if f["kind"] == "ridge" and f["id"].startswith("k18_")]
rng = random.Random(1806)

# --------------------------------------------------------------------------- masks
def canvas(fill=0):
    return Image.new("L", (W * RES, H * RES), fill)


def px(p):
    return ((p[0] - X0) * RES, (p[1] - Y0) * RES)


def line(draw, pts, width, fill=255):
    pts = [px(p) for p in pts]
    draw.line(pts, fill=fill, width=max(1, int(width * RES)), joint="curve")
    r = width * RES / 2
    for x, y in (pts[0], pts[-1]):
        draw.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def grow(img, units):
    size = int(units * RES) * 2 + 1
    return img.filter(ImageFilter.MaxFilter(min(size, 61))) if size > 1 else img


# Land of Elwynn: the clip path the atlas already uses for its pigment.
land_d = svg.find(".//s:clipPath[@id='elwynn-pigment-land']/s:path", N).get("d")


def parse_poly(d):
    rings, cur = [], []
    for cmd, xs, ys in re.findall(r"([MLZ]?)\s*(-?[\d.]+)[ ,](-?[\d.]+)", d.replace("Z", "Z ")):
        if cmd == "M" and cur:
            rings.append(cur)
            cur = []
        cur.append((float(xs), float(ys)))
    if cur:
        rings.append(cur)
    return rings


land = canvas()
ImageDraw.Draw(land).polygon([px(p) for p in parse_poly(land_d)[0]], fill=255)
for ring in parse_poly(land_d)[1:]:
    ImageDraw.Draw(land).polygon([px(p) for p in ring], fill=255)

road_m = canvas()
d = ImageDraw.Draw(road_m)
for r in roads:
    line(d, r["points"], 6 if r["kind"] == "highway" else 5)
water = canvas()
d = ImageDraw.Draw(water)
for f in rivers:
    line(d, f["points"], 5)
for f in lakes:
    d.polygon([px(p) for p in f["points"]], fill=255)
mount = canvas()
d = ImageDraw.Draw(mount)
for f in mountains:
    d.polygon([px(p) for p in f["points"]], fill=255)

places = []  # (id, x, y, w, h) footprints of the place drawings
for g in svg.xpath("s:g[@data-place]", namespaces=N):
    img = g.find("s:image", N)
    if img is None:
        continue
    x, y, w, h = (float(img.get(k)) for k in ("x", "y", "width", "height"))
    places.append((g.get("data-place"), x, y, w, h))
place_m = canvas()
d = ImageDraw.Draw(place_m)
for _, x, y, w, h in places:
    d.rectangle((*px((x - 3, y - 3)), *px((x + w + 3, y + h + 3))), fill=255)

labels = []
for t in svg.xpath("s:g[@class='names']/s:text", namespaces=N):
    fs = float(t.get("font-size"))
    cx, cy = float(t.get("x")), float(t.get("y"))
    half = 0.27 * fs * len(t.text or "")
    labels.append((cx - half, cy - fs * 0.85, cx + half, cy + fs * 0.25))
label_m = canvas()
d = ImageDraw.Draw(label_m)
for x0, y0, x1, y1 in labels:
    d.rectangle((*px((x0 - 2, y0 - 2)), *px((x1 + 2, y1 + 2))), fill=255)

field_m = canvas()
d = ImageDraw.Draw(field_m)
for g in svg.xpath("s:g[@id='crop-fields']/s:g", namespaces=N):
    m = re.search(r"translate\(([-\d.]+) ([-\d.]+)\)", g.get("transform", ""))
    if m:
        cx, cy = float(m.group(1)), float(m.group(2))
        d.ellipse((*px((cx - 26, cy - 18)), *px((cx + 26, cy + 18))), fill=255)


def A(img):
    return np.asarray(img) > 127


LAND, ROAD, WATER, MOUNT, PLACE, LABEL, FIELD = map(A, (land, road_m, water, mount, place_m, label_m, field_m))
ROAD_NEAR = A(grow(road_m, 4))
WATER_NEAR = A(grow(water, 3))
# Interior of Elwynn: keep forests off the painted paper edge.
INLAND = A(land.filter(ImageFilter.MinFilter(9)))


def at(mask, x, y):
    i, j = int((y - Y0) * RES), int((x - X0) * RES)
    return 0 <= i < mask.shape[0] and 0 <= j < mask.shape[1] and bool(mask[i, j])


def blocked_tree(x, y):
    return (not at(INLAND, x, y) or at(ROAD_NEAR, x, y) or at(WATER_NEAR, x, y) or at(MOUNT, x, y)
            or at(PLACE, x, y) or at(LABEL, x, y) or at(FIELD, x, y))


# --------------------------------------------------------------------------- forests
cf = svg.find("s:g[@id='continuous-forest']", N)
if SEEDS.exists():
    seeds = json.loads(SEEDS.read_text())
else:
    seeds = []
    for u in cf:
        m = re.search(r"translate\(([-\d.]+) ([-\d.]+)\).*scale\((-?[\d.]+)", u.get("transform"))
        seeds.append([float(m.group(1)), float(m.group(2)), abs(float(m.group(3))), u.get("href")])
    SEEDS.write_text(json.dumps(seeds))
if cf is not None:
    svg.remove(cf)

# Forest zone: union of discs around the old groves, smoothed into blobs.
zone_img = canvas()
d = ImageDraw.Draw(zone_img)
for x, y, s, _ in seeds:
    r = s * 0.62
    d.ellipse((*px((x - r, y - r * 0.8)), *px((x + r, y + r * 0.8))), fill=255)
zone_img = zone_img.filter(ImageFilter.GaussianBlur(6 * RES)).point(lambda v: 255 if v > 110 else 0)
ZONE = A(zone_img)

# Bouquets: pick centres inside the zone, each a rounded, tight cluster.
ys, xs = np.nonzero(ZONE)
cand = list(zip(xs[::7] / RES + X0, ys[::7] / RES + Y0))
rng.shuffle(cand)
centres = []
for x, y in cand:
    if blocked_tree(x, y):
        continue
    if all((x - cx) ** 2 + ((y - cy) * 1.3) ** 2 > (0.78 * (cr + 14)) ** 2 for cx, cy, cr in centres):
        centres.append((x, y, rng.uniform(13, 24)))

# Kind of grove by place in the forest: firs in the hilly north-east, birches by water.


def solid_grove(im: Image.Image, close: int = 9) -> Image.Image:
    """Fill the inside of the engraved trees so crowns, branches and trunks hide what is behind."""
    a = im.getchannel("A")
    ink = a.point(lambda v: 255 if v > 40 else 0)
    m = ink.filter(ImageFilter.MaxFilter(close))  # close gaps in the line art
    w, h = m.size
    pad = Image.new("L", (w + 2, h + 2), 0)
    pad.paste(m, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)  # everything reachable from outside
    inside = pad.crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v == 128 else 255)
    inside = ImageChops.lighter(inside.filter(ImageFilter.MinFilter(close - 2)), ink)
    shade = (1.03 - 0.10 * np.linspace(0, 1, h))[:, None, None]  # a touch lighter at the top
    fill = Image.fromarray(np.clip(np.array([146, 162, 102]) * shade * np.ones((h, w, 1)), 0, 255).astype("uint8"), "RGB").convert("RGBA")
    fill.putalpha(inside.filter(ImageFilter.GaussianBlur(0.6)))
    return Image.alpha_composite(fill, im)


HEIGHT = {}
for i in range(1, 7):
    src = defs.find(f"s:image[@id='crisp-grove-{i}']", N)
    raw = base64.b64decode(src.get("href").split(",", 1)[1])
    out = io.BytesIO()
    solid_grove(Image.open(io.BytesIO(raw)).convert("RGBA")).save(out, "WEBP", quality=88, method=6)
    node = el("image", id=f"solid-grove-{i}", width="1", height=src.get("height"))
    node.set("href", "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode())
    defs.append(node)
    HEIGHT[f"#solid-grove-{i}"] = float(src.get("height"))
FIR, BIRCH = "#solid-grove-2", "#solid-grove-5"
BROAD = ["#solid-grove-1", "#solid-grove-3", "#solid-grove-4", "#solid-grove-6"]


def pick(x, y):
    near_water = at(water_wide, x, y)
    roll = rng.random()
    if y < 7080 and x > 2550 and roll < 0.55:
        return FIR
    if near_water and roll < 0.4:
        return BIRCH
    if roll < 0.12:
        return FIR
    return rng.choice(BROAD)


water_wide = A(grow(water, 14))
trees = []  # (x, y, scale, href)
washes = []
for cx, cy, cr in centres:
    washes.append((cx, cy, cr))
    # Rings of groves: big in the middle, smaller at the rim -> rounded silhouette.
    n = int(4 + cr * cr / 24)
    for k in range(n):
        a = rng.uniform(0, math.tau)
        t = math.sqrt(rng.random())
        x = cx + math.cos(a) * cr * t
        y = cy + math.sin(a) * cr * t * 0.72
        if blocked_tree(x, y):
            continue
        s = (17 - 7 * t) * rng.uniform(0.85, 1.15)
        trees.append((x, y, s, pick(cx, cy)))
    trees.append((cx, cy - 1, 18 * rng.uniform(0.9, 1.1), pick(cx, cy)))

# Ground wash under each bouquet: darker green, tight edge (little fade).
wash_g = el("g", id="forest-floor")
wash_g.set("filter", "url(#bouquet-soft)")
filt = el("filter", id="bouquet-soft", x="-.2", y="-.2", width="1.4", height="1.4")
filt.append(el("feGaussianBlur", stdDeviation="1.2"))
defs.append(filt)
for cx, cy, cr in washes:
    wash_g.append(el("ellipse", cx=f1(cx), cy=f1(cy + 2), rx=f1(cr * 0.92), ry=f1(cr * 0.64),
                     fill="#566d3e", opacity=".36"))

bouquets = el("g", id="forest-bouquets")
bouquets.set("aria-hidden", "true")
for x, y, s, href in sorted(trees, key=lambda t: t[1]):
    flip = -1 if rng.random() < 0.5 else 1
    hb = HEIGHT[href]
    bouquets.append(el("use", href=href, transform=(
        f"translate({x:.1f} {y:.1f}) rotate({rng.uniform(-3, 3):.1f}) scale({flip * s:.2f} {s:.2f}) "
        f"translate(-.5 -{hb * 0.86:.3f})")))

# Insert under the escarpments/roads but above the ground textures.
tb = svg.find("s:g[@id='terrain-background']", N)
idx = list(svg).index(tb) + 1
svg.insert(idx, wash_g)
svg.insert(idx + 1, bouquets)

print(f"forest: {len(centres)} bouquets, {len(trees)} groves (was {len(seeds)})")

# --------------------------------------------------------------------------- symbols
INK = "#4a3522"
SYMBOLS = f"""
<g id="p-shrine"><ellipse cx=".6" cy="1.3" rx="3.4" ry="1" fill="#5b4a2c" opacity=".22"/>
<path d="M-2.3 1.3h4.6v-1.4h-4.6Z" fill="#cbb68b" stroke="{INK}" stroke-width=".32"/>
<path d="M-1.2-.1v-4.9h2.4v4.9Z" fill="#e2d3ad" stroke="{INK}" stroke-width=".32"/>
<path d="M.4-4.8v4.6M.8-4.8v4.6" stroke="{INK}" stroke-width=".18" opacity=".7"/>
<path d="M-2.1-4.8 0-7.3 2.1-4.8Z" fill="#8c5d3d" stroke="{INK}" stroke-width=".32"/>
<path d="M0-7.3v-1.2M-.5-8h1" stroke="{INK}" stroke-width=".26"/>
<circle cx="0" cy="-3.3" r=".6" fill="#d8b14d" stroke="{INK}" stroke-width=".18"/></g>
<g id="p-bridge"><path d="M-5.5-2.3h11v4.6h-11Z" fill="#c9ab78" stroke="{INK}" stroke-width=".4"/>
<path d="M-4-2.3v4.6M-2.5-2.3v4.6M-1-2.3v4.6M.5-2.3v4.6M2-2.3v4.6M3.5-2.3v4.6" stroke="#7d5a35" stroke-width=".22"/>
<path d="M-6-2.6h12M-6 2.6h12" stroke="{INK}" stroke-width=".55"/>
<path d="M-5.6-3.3v1.4M5.6-3.3v1.4M-5.6 1.9v1.4M5.6 1.9v1.4" stroke="{INK}" stroke-width=".5"/></g>
<g id="p-hay"><ellipse cx=".5" cy="1" rx="2.6" ry=".8" fill="#5b4a2c" opacity=".2"/>
<path d="M-2.2 1Q-2.4-2.4 0-2.8Q2.4-2.4 2.2 1Z" fill="#d9bf6e" stroke="{INK}" stroke-width=".3"/>
<path d="M-1.2.8Q-1.3-1.4-.3-2.2M.3.9Q.5-1.2 1.1-2" fill="none" stroke="#8d7334" stroke-width=".2"/></g>
<g id="p-stones"><path d="M-3 1l.4-2.6 1-.4.5 3Z M.2 1.2l.2-3.4 1.2-.3.5 3.7Z M2.6 1l.3-2 .9-.2.4 2.2Z" fill="#c8c0a4" stroke="{INK}" stroke-width=".28"/>
<ellipse cx=".5" cy="1.4" rx="4.2" ry=".8" fill="#5b4a2c" opacity=".18"/></g>
<g id="p-sign"><path d="M0 1V-5" stroke="{INK}" stroke-width=".5"/><path d="M-.2-4.6h3.4l.8.6-.8.6H-.2ZM.2-2.9h-3.2l-.8.6.8.6h3.2Z" fill="#c9a874" stroke="{INK}" stroke-width=".26"/></g>
"""
for node in etree.fromstring(f'<g xmlns="{NS}">{SYMBOLS}</g>'):
    node.set("data-polish", "1")
    defs.append(node)


def use(href, x, y, s=1.0, rot=0.0):
    t = f"translate({x:.1f} {y:.1f})" + (f" rotate({rot:.1f})" if rot else "") + (f" scale({s:.2f})" if s != 1 else "")
    return el("use", href=href, transform=t)


# --------------------------------------------------------------------------- bridges
def seg_hit(p1, p2, p3, p4):
    d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0])
    if abs(d) < 1e-9:
        return None
    t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d
    u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d
    if 0 <= t <= 1 and 0 <= u <= 1:
        return (p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1]),
                math.degrees(math.atan2(p2[1] - p1[1], p2[0] - p1[0])))
    return None


all_rivers = rivers + [f for f in world["features"] if f["id"] == "k27_river_east"]
crossings = []
for r in roads:
    for a, b in zip(r["points"], r["points"][1:]):
        for f in all_rivers:
            for c, dd in zip(f["points"], f["points"][1:]):
                hit = seg_hit(a, b, c, dd)
                if hit and X0 < hit[0] < X0 + W and Y0 < hit[1] < Y0 + H:
                    if all(math.dist(hit[:2], h[:2]) > 8 for h in crossings):
                        crossings.append(hit)
bridges = el("g", id="road-bridges")
for x, y, ang in crossings:
    bridges.append(use("#p-bridge", x, y, 1.0, ang))
road_group = svg.xpath("//s:g[@mask='url(#street-cover)']", namespaces=N)[0]
road_group.getparent().insert(list(road_group.getparent()).index(road_group) + 1, bridges)

# Tracks: lighter, dashed centre so mountain paths read as footpaths.
track_ids = {r["id"] for r in roads if r["kind"] == "track"}
kids = list(road_group)
casings = [k for k in kids if k.get("data-road")]
fills = [k for k in kids if not k.get("data-road") and k.get("stroke") in ("#caab6d", "#c99f61")]
for c, fpath in zip(casings, fills):
    if c.get("data-road") in track_ids and c.get("d") == fpath.get("d"):
        fpath.set("stroke-dasharray", "2.4 1.6")
        c.set("opacity", ".6")

# --------------------------------------------------------------------------- wayside details
place_pts = [(x + w / 2, y + h / 2, max(w, h) / 2) for _, x, y, w, h in places]
ends = {}
for r in roads:
    for p in (r["points"][0], r["points"][-1]):
        k = (round(p[0]), round(p[1]))
        ends[k] = ends.get(k, 0) + 1
details = el("g", id="wayside-details")


def free_spot(x, y, radius=4):
    for dx, dy in ((0, 0), (radius, 0), (-radius, 0), (0, radius)):
        if not any(at(m, x + dx, y + dy) for m in (ROAD, WATER, PLACE, LABEL, MOUNT)) and at(INLAND, x + dx, y + dy):
            continue
        return False
    return True


def try_place(href, x, y, ring=(8, 10, 12), s=1.0):
    for rad in ring:
        for k in range(12):
            a = k * math.tau / 12 + 0.4
            px_, py_ = x + math.cos(a) * rad, y + math.sin(a) * rad
            if free_spot(px_, py_):
                details.append(use(href, px_, py_, s))
                return (px_, py_)
    return None


shrines = []
# Junctions in the open (three or more road ends), away from towns.
for (jx, jy), n in ends.items():
    if n >= 3 and all(math.dist((jx, jy), (cx, cy)) > cr + 10 for cx, cy, cr in place_pts):
        if X0 < jx < X0 + W and Y0 < jy < Y0 + H:
            spot = try_place("#p-shrine", jx, jy)
            if spot:
                shrines.append(spot)
                try_place("#p-sign", jx, jy, (5, 6))
# Along long open stretches of road, one shrine every ~110 units.
for r in roads:
    if r["kind"] not in ("highway", "road"):
        continue
    acc = 0.0
    for a, b in zip(r["points"], r["points"][1:]):
        L = math.dist(a, b)
        acc += L
        if acc > 110:
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            if (all(math.dist((mx, my), (cx, cy)) > cr + 14 for cx, cy, cr in place_pts)
                    and all(math.dist((mx, my), s_) > 45 for s_ in shrines)):
                spot = try_place("#p-shrine", mx, my, (6, 8))
                if spot:
                    shrines.append(spot)
                    acc = 0.0
# Hay stacks round the farms, standing stones on a few open hills.
for pid in ("s_stonefield_farm", "s_tyler_farm", "s_brackwell_pumpkin_patch", "s_haggard_homestead",
            "s_mirror_lake_orchard", "s_maclure_vineyards", "s_northshire_vineyards"):
    hit = [p for p in places if p[0] == pid]
    if not hit:
        continue
    _, x, y, w, h = hit[0]
    for k in range(3):
        try_place("#p-hay", x + w / 2 + rng.uniform(-6, 6), y + h / 2 + rng.uniform(-4, 4), (w / 2 + 4, w / 2 + 7, w / 2 + 10), 1.1)
for sx, sy in ((2600, 7135), (2185, 7105), (2905, 7240), (2470, 7275), (2010, 7105)):
    try_place("#p-stones", sx, sy, (0.1, 5, 9), 1.2)
svg.insert(list(svg).index(road_group.getparent()) + 1, details)
print(f"bridges {len(crossings)}, shrines {len(shrines)}, details {len(details)}")

# --------------------------------------------------------------------------- water names and creeks
water_g = el("g", id="water-names")
creek_paths = [
    # Crystal Lake hamlet down to the lake, Mirror Lake hamlet across to its pond.
    "M2458 7120Q2452 7131 2459 7140Q2466 7149 2461 7160",
    "M2050 7124Q2060 7119 2068 7125Q2075 7130 2082 7125",
]
for d_ in creek_paths:
    water_g.append(el("path", d=d_, fill="none", stroke="#6f9a98", stroke_width="2.2", stroke_linecap="round", opacity=".8"))
    water_g.append(el("path", d=d_, fill="none", stroke="#a9c6bd", stroke_width=".8", stroke_linecap="round", opacity=".9"))
for name, x, y, fs in (("Crystal Lake", 2432, 7182, 7.5), ("Mirror Lake", 2096, 7144, 5.2)):
    t = el("text", x=x, y=y, font_size=fs)
    t.set("style", "font-family:Georgia,serif;font-style:italic;text-anchor:middle;fill:#2f5763;stroke:#d8d6b0;stroke-width:1.1px;paint-order:stroke;letter-spacing:.6px")
    t.text = name
    water_g.append(t)
names = svg.find("s:g[@class='names']", N)
svg.insert(list(svg).index(names), water_g)

# --------------------------------------------------------------------------- escarpments
esc = svg.find("s:g[@id='escarpments']", N)
for u in list(esc):
    if u.tag == q("use") and (u.get("href") or "").startswith("#cliff-detail"):
        u.set("opacity", "0")  # raster cliff texture blurred on zoom
for g in esc.xpath("s:g[@data-scarp]", namespaces=N):
    paths = g.findall("s:path", N)
    if len(paths) == 3:
        paths[0].set("fill-opacity", ".38")
        paths[1].set("stroke-width", "1.1")
        paths[2].set("stroke-width", ".5")
        paths[2].set("opacity", ".55")
        paths[2].set("stroke", "#8a6740")

# --------------------------------------------------------------------------- vignettes
feather = el("radialGradient", id="vignette-feather-g", cx=".5", cy=".52", r=".5")
for off, op in (("0", "1"), (".62", "1"), (".86", ".55"), ("1", "0")):
    st = el("stop", offset=off)
    st.set("stop-color", "white")
    st.set("stop-opacity", op)
    feather.append(st)
defs.append(feather)
mask = el("mask", id="vignette-feather", maskContentUnits="objectBoundingBox")
mask.append(el("rect", width="1", height="1", fill="url(#vignette-feather-g)"))
defs.append(mask)
for pid in ("s_stonemasons_quarry", "s_stormwind_mountains"):
    img = svg.find(f"s:g[@data-place='{pid}']/s:image", N)
    if img is not None:
        img.set("mask", "url(#vignette-feather)")

# --------------------------------------------------------------------------- vignette context
# Context round the two mountain-side vignettes: rocks and firs.
for pid in ("s_stonemasons_quarry", "s_stormwind_mountains"):
    hit = [p for p in places if p[0] == pid][0]
    _, x, y, w, h = hit
    cx, cy = x + w / 2, y + h / 2
    for k in range(9):
        a = k * math.tau / 9 + rng.uniform(-.2, .2)
        rad = w * rng.uniform(.62, .8)
        px_, py_ = cx + math.cos(a) * rad, cy + math.sin(a) * rad * .8
        if not at(ROAD_NEAR, px_, py_) and not at(LABEL, px_, py_):
            if k % 3 == 0:
                details.append(use("#p-stones", px_, py_, 1.3))
            else:
                details.append(el("use", href=FIR, transform=f"translate({px_:.1f} {py_:.1f}) scale({rng.choice((-1, 1)) * 11:.1f} 11) translate(-.5 -.76)"))

# --------------------------------------------------------------------------- write
tree.write(str(SVG), xml_declaration=False, encoding="utf-8")
print("wrote", SVG)
