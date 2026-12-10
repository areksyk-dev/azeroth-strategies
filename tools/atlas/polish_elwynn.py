"""Visual polish pass for the pencil Elwynn atlas.

    python3 tools/atlas/polish_elwynn.py [public/art/atlases/elwynn-pencil.svg]

The atlas SVG is the source of truth (its generator is not in the repo), so this
script edits it in place. It is safe to re-run: everything it adds carries
`data-polish` and is removed first, and the forest seeds it needs are kept in
tools/atlas/elwynn-forest-seeds.json.

What it does:
  * forests: replaces the faded `continuous-forest` scatter with dense, fully
    inked "bouquets" of engraved groves, kept off roads, water, places, labels
  * understory: engraved shrubs and grasses between woods and open ground
  * arable land: small inked furrows and crop details on the existing plots
  * small details: wayside shrines at junctions, plank bridges where roads cross
    rivers, hay stacks and stones on open ground or beside woodland
  * water labels for Crystal Lake and Mirror Lake, short creeks linking the
    hamlets of the same name to their lake
  * escarpments: drops the blurry raster cliff overlays and redraws the
    hachures as short tapered strokes
  * Stonemasons' Quarry and Stormwind Mountains: feathered vignette edges and
    rocks and firs around them, so they no longer float as round blobs
  * mountain tracks are drawn dashed, as footpaths
  * mountains above Stormwind from the atlas's own engraved massifs, and
    woodland over all open land except clearings round places and farmland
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
UNDERSTORY = Path(__file__).with_name("elwynn-understory.webp")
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
    radius = min(int(units * RES), 30)
    if radius == 0:
        return img
    # The placement masks are binary, so a summed-area table can grow them in linear time.
    size = 2 * radius + 1
    padded = np.pad(np.asarray(img) > 127, ((radius + 1, radius), (radius + 1, radius)))
    total = padded.cumsum(axis=0, dtype=np.uint32).cumsum(axis=1, dtype=np.uint32)
    count = total[size:, size:] + total[:-size, :-size] - total[:-size, size:] - total[size:, :-size]
    return Image.fromarray((count > 0).astype("uint8") * 255)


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


# Mountains above Stormwind, drawn with the atlas's own engraved massifs.
STORM_RANGE = [(1795, 6700), (1840, 6640), (1930, 6620), (2040, 6628), (2150, 6650), (2260, 6680), (2290, 6740),
               (2250, 6790), (2180, 6800), (2110, 6790), (2040, 6765), (1985, 6770), (1920, 6745), (1850, 6760),
               (1800, 6750)]
storm_peaks = canvas()
ImageDraw.Draw(storm_peaks).polygon([px(p) for p in STORM_RANGE], fill=255)
MOUNT = MOUNT | A(storm_peaks)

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
# Broaden selected woods and link their smaller peripheral groves. Keep the cultivated clearings.
extensions = [
    (1905, 7055, 26), (1931, 7088, 29), (1972, 7095, 25), (2014, 7076, 25),
    (2125, 7111, 24), (2160, 7135, 27), (2208, 7092, 23), (2250, 7030, 23),
    (2325, 7012, 26), (2401, 7026, 25), (2425, 7067, 27), (2480, 7090, 24),
    (2528, 7125, 27), (2570, 7136, 31), (2622, 7071, 25), (2675, 7027, 24),
    (2710, 7112, 30), (2777, 7058, 24), (2887, 7093, 25), (2940, 7140, 25),
    (2458, 7267, 28), (2520, 7299, 29), (2559, 7314, 32), (2618, 7335, 23),
    (2779, 7342, 24), (2848, 7241, 27), (2892, 7273, 24), (3026, 7311, 22),
]
for x, y, radius in extensions:
    d.ellipse((*px((x - radius, y - radius * .72)), *px((x + radius, y + radius * .72))), fill=255)
zone_img = zone_img.filter(ImageFilter.GaussianBlur(6 * RES)).point(lambda v: 255 if v > 104 else 0)

# Elwynn is a forest: grow woodland over all open land except clearings round the
# places, the farmland, the city, lakes and the mountains.
clear = canvas()
d = ImageDraw.Draw(clear)
for pid, x, y, w, h in places:
    if pid == "s_stormwind":  # the walled city: only a narrow green belt round the walls
        d.rectangle((*px((x - 6, y - 4)), *px((x + w + 6, y + h + 8))), fill=255)
        continue
    big = pid in ("s_goldshire", "s_eastvale_logging_camp", "s_westbrook_garrison", "s_abbey", "s_northshire")
    r = max(w, h) * (.62 if big else .55) + (16 if big else 9)
    cx, cy = x + w / 2, y + h * .58
    d.ellipse((*px((cx - r * 1.15, cy - r * .85)), *px((cx + r * 1.15, cy + r * .85))), fill=255)
clear = ImageChops.lighter(clear, grow(field_m, 7))
clear = ImageChops.lighter(clear, grow(mount, 4))
clear = ImageChops.lighter(clear, grow(storm_peaks, 2))
for f in lakes:
    ImageDraw.Draw(clear).polygon([px(p) for p in f["points"]], fill=255)
clear = clear.filter(ImageFilter.GaussianBlur(5 * RES)).point(lambda v: 255 if v > 90 else 0)
ZONE = A(zone_img) | (INLAND & ~A(clear))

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


def embedded_image(identifier: str, image: Image.Image) -> etree._Element:
    packed = io.BytesIO()
    image.save(packed, "WEBP", lossless=True, method=5)
    node = el("image", id=identifier, width="1", height=f"{image.height / image.width:.5f}")
    node.set("href", "data:image/webp;base64," + base64.b64encode(packed.getvalue()).decode())
    defs.append(node)
    return node


def solid_grove(im: Image.Image, tone: tuple[int, int, int]) -> Image.Image:
    """Give the engraved foliage opaque interiors and a little more weight to the lines."""
    source_alpha = im.getchannel("A")
    alpha = ImageChops.lighter(source_alpha, source_alpha.filter(ImageFilter.MaxFilter(3)).point(lambda v: round(v * .61)))
    ink = alpha.point(lambda v: 255 if v > 49 else 0)
    closed = ink.filter(ImageFilter.MaxFilter(9))
    width, height = closed.size
    border = Image.new("L", (width + 2, height + 2))
    border.paste(closed, (1, 1))
    ImageDraw.floodfill(border, (0, 0), 128)
    interior = border.crop((1, 1, width + 1, height + 1)).point(lambda v: 0 if v == 128 else 255)
    interior = ImageChops.lighter(interior.filter(ImageFilter.MinFilter(7)), ink)
    light = (1.12 - 0.21 * np.linspace(0, 1, height))[:, None, None]
    color = np.broadcast_to(np.array(tone) * light, (height, width, 3))
    foliage = Image.fromarray(np.clip(color, 0, 255).astype("uint8")).convert("RGBA")
    foliage.putalpha(interior.filter(ImageFilter.GaussianBlur(.60)))
    lines = Image.new("RGBA", (width, height), (50, 59, 29))
    lines.putalpha(alpha.point(lambda v: min(255, round(v * 1.13))))
    return Image.alpha_composite(foliage, lines)


GROVES = {}
tones = [(143, 154, 87), (125, 146, 83), (149, 160, 92), (143, 159, 93),
         (165, 169, 101), (135, 150, 88)]
for i, tone in enumerate(tones, 1):
    original = defs.find(f"s:image[@id='crisp-grove-{i}']", N)
    raw = base64.b64decode(original.get("href").split(",", 1)[1])
    grove = solid_grove(Image.open(io.BytesIO(raw)).convert("RGBA"), tone)
    identifier = f"solid-grove-{i}"
    embedded_image(identifier, grove)
    GROVES[f"#{identifier}"] = grove.getchannel("A")

FIR, BIRCH = "#solid-grove-2", "#solid-grove-5"
BROAD = ["#solid-grove-1", "#solid-grove-3", "#solid-grove-4", "#solid-grove-6"]
water_wide = A(grow(water, 14))


def pick(x, y):
    roll = rng.random()
    if roll < (.43 if y < 7080 and x > 2550 else .13):
        return FIR
    if at(water_wide, x, y) and roll < .49:
        return BIRCH
    return rng.choice(BROAD)


def stamp(href, x, y, width, angle, aspect, flip=1, opacity=1.0, baseline=.83):
    return el("use", href=href, opacity=f"{opacity:.2f}", transform=(
        f"translate({x:.2f} {y:.2f}) rotate({angle:.2f}) scale({width * flip:.2f} {width:.2f}) "
        f"translate(-.5 -{aspect * baseline:.4f})"))


def pixel_box(alpha, x, y, width, flip):
    """Estimate the opaque tree silhouette at twice the map scale."""
    height = width * alpha.height / alpha.width
    thumb = alpha.resize((round(width * RES), round(height * RES)), Image.Resampling.BILINEAR)
    if flip == -1:
        thumb = thumb.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    px_x, px_y = px((x - width / 2, y - height * .83))
    u, v = round(px_x), round(px_y)
    return u, v, A(thumb)


# Larger interlocking groves make Claude's woodland masses readable at whole-map scale.
# Opaque silhouette tests prevent the little tree drawings from swallowing one another.
occupied = np.zeros_like(ROAD)
obstacles = ROAD | WATER | PLACE | LABEL | FIELD | ~INLAND
trees = []
for cx, cy, radius in centres:
    coordinates = [(cx, cy, rng.uniform(27, 35))]
    for _ in range(18):
        angle = rng.uniform(0, math.tau)
        reach = .26 + .78 * math.sqrt(rng.random())
        coordinates.append((cx + math.cos(angle) * radius * reach, cy + math.sin(angle) * radius * reach * .79,
                            rng.uniform(20, 33) * (1 - .16 * reach)))
    count = 0
    for x, y, width in coordinates:
        if blocked_tree(x, y) or count >= 10:
            continue
        href = pick(x, y)
        canopy = GROVES[href]
        flip = rng.choice((-1, 1))
        u, v, mask = pixel_box(canopy, x, y, width, flip)
        rows, cols = mask.shape
        if u < 0 or v < 0 or u + cols > occupied.shape[1] or v + rows > occupied.shape[0]:
            continue
        space = occupied[v:v + rows, u:u + cols]
        blocked = obstacles[v:v + rows, u:u + cols]
        pixels = np.count_nonzero(mask)
        if pixels == 0 or np.count_nonzero(space & mask) / pixels > .46 or np.count_nonzero(blocked & mask) / pixels > .025:
            continue
        space |= mask
        trees.append((x, y, width, href, flip))
        count += 1

floor_mask = grow(Image.fromarray(occupied.astype("uint8") * 255), 4.5).point(lambda v: 134 if v else 0)
floor_mask = ImageChops.multiply(floor_mask.filter(ImageFilter.GaussianBlur(7.5)), land)
ground = Image.new("RGBA", floor_mask.size, (85, 111, 58))
ground.putalpha(floor_mask)
underlay = embedded_image("grove-soil-ink", ground)
underlay.set("height", f"{H / W:.12f}")
wash_g = el("g", id="forest-floor", aria_hidden="true")
wash_g.append(el("use", href="#grove-soil-ink", transform=f"translate({X0} {Y0}) scale({W})"))

bouquets = el("g", id="forest-bouquets", aria_hidden="true")
for x, y, width, href, flip in sorted(trees, key=lambda t: t[1]):
    canopy = GROVES[href]
    bouquets.append(stamp(href, x, y, width, rng.uniform(-1.6, 1.6), canopy.height / canopy.width, flip))

# Read the reusable engraved understory sheet into six transparent motifs.
portraits = Image.open(UNDERSTORY).convert("L")
fringe_sizes = []
for i in range(6):
    column, row = i % 3, i // 3
    cell = portraits.crop((round(column * portraits.width / 3), round(row * portraits.height / 2),
                           round((column + 1) * portraits.width / 3), round((row + 1) * portraits.height / 2)))
    ink = Image.fromarray(np.clip((242 - np.asarray(cell, dtype=np.float32)) * 1.12, 0, 238).astype("uint8"))
    bounds = ink.point(lambda v: 255 if v > 24 else 0).getbbox()
    ink = ink.crop(bounds)
    sprig = Image.new("RGBA", ink.size, (94, 103, 50) if i < 3 else (124, 112, 62))
    sprig.putalpha(ink)
    sprig.thumbnail((260, 200), Image.Resampling.LANCZOS)
    embedded_image(f"woodland-fringe-{i + 1}", sprig)
    fringe_sizes.append(sprig.height / sprig.width)

# Sample near the actual canopy boundary. Shorter and lighter plants sit farther from the trunks.
outer = A(grow(Image.fromarray(occupied.astype("uint8") * 255), 11))
middle = A(grow(Image.fromarray(occupied.astype("uint8") * 255), 6))
fringe = el("g", id="forest-fringe", aria_hidden="true")
decorated = []
for y in range(Y0 + 100, Y0 + H - 25, 6):
    for x in range(X0 + 112, X0 + W - 20, 6):
        x1, y1 = x + rng.uniform(-2.2, 2.2), y + rng.uniform(-2.2, 2.2)
        if not at(outer, x1, y1) or at(occupied, x1, y1) or blocked_tree(x1, y1):
            continue
        shrub = at(middle, x1, y1)
        if rng.random() > (.45 if shrub else .29) or any(math.dist((x1, y1), old) < 7 for old in decorated):
            continue
        index = rng.randrange(3) + (0 if shrub else 3)
        width = rng.uniform(5.2, 10.1) if shrub else rng.uniform(3.9, 7.3)
        samples = ((x1 - width * .45, y1), (x1 + width * .45, y1), (x1, y1 - width * .42))
        if any(at(obstacles, a, b) for a, b in samples):
            continue
        fringe.append(stamp(f"#woodland-fringe-{index + 1}", x1, y1, width, rng.uniform(-15, 15),
                            fringe_sizes[index], rng.choice((-1, 1)), rng.uniform(.40, .71) if shrub else rng.uniform(.27, .52)))
        decorated.append((x1, y1))

# Place the fringe under the trees and leave roads and landmarks in their existing layers.
terrain = svg.find("s:g[@id='terrain-background']", N)
index = list(svg).index(terrain) + 1
for offset, layer in enumerate((wash_g, fringe, bouquets)):
    svg.insert(index + offset, layer)
print(f"forest: {len(centres)} bouquet sites, {len(trees)} engraved groves, {len(fringe)} fringe motifs")

# --------------------------------------------------------------------------- symbols
INK = "#4a3522"
SYMBOLS = f"""
<g id="p-shrine" stroke-linecap="round" stroke-linejoin="round">
<path d="M-3.1 1.4l2-.8h4.2l-.2.9-3.9.4Z" fill="#806542" opacity=".21"/>
<path d="M-2.55.35h4.9l.48.86h-5.8Z" fill="#b39a69" stroke="{INK}" stroke-width=".34"/>
<path d="M-1.9.25v-4.45l.65-.82h2.5l.65.82V.25Z" fill="#d4bd87" stroke="{INK}" stroke-width=".38"/>
<path d="M-.88.23v-2.88Q0-3.83.88-2.65V.23Z" fill="#815b3a" stroke="{INK}" stroke-width=".26"/>
<path d="M-.49-.52h1.04M0-2.6v1.62M-.38-1.9h.76M-1.74-1.9h.46m2.67-.78h.46m-3.51-1.06h.46" fill="none" stroke="#f0d496" stroke-width=".26"/>
<path d="M-2.65-4.18 0-7.15 2.45-4.3 1.43-3.81 0-6.12-1.48-3.85Z" fill="#956445" stroke="{INK}" stroke-width=".40"/>
<path d="M0-7.13v-1.51m-.52.54h1.07m-2.68 3.33.91-1.16m2.02.29.79.86" fill="none" stroke="{INK}" stroke-width=".31"/>
</g>
<g id="p-bridge" stroke-linecap="round" stroke-linejoin="round">
<path d="M-6.55-2.66l2.27.49h8.72l2.14-.52v5.5l-2.14-.44h-8.72l-2.27.42Z" fill="#987246" stroke="{INK}" stroke-width=".37"/>
<path d="M-5.43-1.88h10.86v3.77H-5.43Z" fill="#cfad70" stroke="{INK}" stroke-width=".27"/>
<path d="M-4.68-1.8v3.47m1.54-3.47v3.58m1.65-3.58v3.4m1.57-3.4v3.68m1.68-3.68v3.61m1.56-3.61v3.47m1.48-3.47v3.58" fill="none" stroke="#8f683f" stroke-width=".24"/>
<path d="M-6-2.35h12m-12 4.7H6" fill="none" stroke="{INK}" stroke-width=".49"/>
<path d="M-5.48-2.92v1.01m10.96-1.01v1.01m-10.96 4v.86m10.96-.86v.86" fill="none" stroke="#725031" stroke-width=".50"/>
</g>
<g id="p-hay" stroke-linecap="round">
<path d="M-2.67.56q.14-1.95 2.6-3.42Q1.8-2.7 2.79.93q-2.89 1.16-5.45-.37Z" fill="#d1ac58" stroke="{INK}" stroke-width=".35"/>
<path d="M-1.8.65q.06-1.65 1.4-2.72m-.66 3.03q.19-2.14 1.02-3.3m.24 3.2q.08-1.43.36-2.62m.54 2.41Q1.46-.61.94-1.6m.84 1.93Q1.9-.76 1.2-1.66m-2.63 1.11q1.25.56 2.94.38" fill="none" stroke="#896b35" stroke-width=".24"/>
</g>
<g id="p-stones" stroke-linejoin="round">
<path d="M-4 1.1q1.9.74 6.45.04l1.9.45q-4.75 1.73-8.35-.49Z" fill="#786347" opacity=".20"/>
<path d="M-3.57.67l.46-1.31 1.22-.33.92 1.1-.72.76ZM-1.15.47l.63-2.33 1.19-.53 1.24 1.5-.59 1.66ZM1.71.98l.51-1.27 1-.34 1.01.81-.64 1.02Z" fill="#c6b995" stroke="{INK}" stroke-width=".31"/>
<path d="M-.52-1.85.19-.92-.22.53m2.44-.8.52.46-.3.72m-5.54-1.52.77.52-.16.66" fill="none" stroke="#927b59" stroke-width=".24"/>
</g>
<g id="p-scree" stroke-linejoin="round">
<path d="M-3.68.25l1.07-1.42 1.77-.49 1.85 1.03.73 1.07-2.37.58ZM.6.96l1.02-1.35 1.06-.18 1.37.8-.75.87Z" fill="#b9a784" stroke="{INK}" stroke-width=".27"/>
<path d="M-2.63-.93l1.54.76.07.81m2.87-.78.57.45-.16.49m-5.73.48h.36m6.49-.07h.38" fill="none" stroke="#8f7752" stroke-width=".27"/>
</g>
<g id="p-pebbles" stroke-linejoin="round">
<path d="M-2.45.12l.56-.7.92-.07.61.8-.98.43ZM-.30.30l.53-1.29 1.19-.24.99.76-.35.92-1.37.32ZM2.72.56l.35-.53.65.14.16.55Z" fill="#c7bb93" stroke="{INK}" stroke-width=".26"/>
<path d="M.23-.84l.84.63-.34.63" fill="none" stroke="#9b8256" stroke-width=".22"/>
</g>
<g id="p-sign" stroke-linejoin="round" stroke-linecap="round">
<path d="M-.28.92-1-.05-.05-5.64l.71-.21.05 6.69Z" fill="#aa8252" stroke="{INK}" stroke-width=".31"/>
<path d="M-.48-4.91h3.31l.96.6-.99.74H-.52Zm.85 2.46h-2.7l-.95.69.89.59H.37Z" fill="#ccac74" stroke="{INK}" stroke-width=".31"/>
<path d="M.56-4.35h1.86m-4.68 2.59H-.6" stroke="#82603a" stroke-width=".24"/>
<circle cx=".43" cy="-4.25" r=".16" fill="{INK}"/><circle cx="-.43" cy="-1.7" r=".16" fill="{INK}"/>
</g>
"""
for node in etree.fromstring(f'<g xmlns="{NS}">{SYMBOLS}</g>'):
    node.set("data-polish", "1")
    defs.append(node)


def use(href, x, y, s=1.0, rot=0.0):
    t = f"translate({x:.1f} {y:.1f})" + (f" rotate({rot:.1f})" if rot else "") + (f" scale({s:.2f})" if s != 1 else "")
    return el("use", href=href, transform=t)


# Stone clusters sit near selected forest margins, particularly near the foothills and scarps.
stones_margin = el("g", id="forest-edge-stones", aria_hidden="true")
stoned = []
stone_rng = random.Random(9711)
foothills = A(grow(mount, 14))
for x, y in decorated:
    if stone_rng.random() > (.24 if at(foothills, x, y) else .125):
        continue
    for _ in range(7):
        a, b = x + stone_rng.uniform(-7, 7), y + stone_rng.uniform(-6, 6)
        if (blocked_tree(a, b) or at(occupied, a, b) or not at(outer, a, b)
                or any(math.dist((a, b), item) < 14 for item in stoned)):
            continue
        variant = "#p-scree" if at(foothills, a, b) else stone_rng.choice(("#p-stones", "#p-pebbles"))
        stones_margin.append(use(variant, a, b, stone_rng.uniform(.65, 1.05), stone_rng.uniform(-13, 13)))
        stoned.append((a, b))
        break
svg.insert(list(svg).index(bouquets), stones_margin)

# --------------------------------------------------------------------------- arable land
# Keep the hand-positioned parcels and add inked furrows and crop-specific vegetation.
crop_styles = {
    "grain": ("#c8af68", "#785a33", "#e0bf79"),
    "vine": ("#b1aa69", "#675736", "#d0b779"),
    "pumpkin": ("#c4a26a", "#8b623b", "#d5b078"),
    "orchard": ("#aea66a", "#667444", "#c5ba7b"),
}
for plot in svg.xpath("s:g[@id='crop-fields']/s:g[@data-parcel]", namespaces=N):
    parcel = plot.get("data-parcel")
    crop = ("vine" if parcel.startswith(("maclure", "northshire")) else
            "pumpkin" if parcel.startswith("brackwell") else "orchard" if "orchard" in parcel else "grain")
    soil, field_ink, ridge_light = crop_styles[crop]
    rim = plot.find("s:path", N)
    rows = plot.find("s:g", N)
    rim.set("fill", soil)
    rim.set("fill-opacity", ".83")
    rim.set("stroke", field_ink)
    rim.set("stroke-width", ".93")
    rim.set("stroke-opacity", ".75")
    finish = el("g")
    plot_rng = random.Random(parcel)
    for i, row in enumerate(rows.findall("s:path", N)):
        row.set("stroke", ridge_light if i % 2 == 0 else field_ink)
        row.set("opacity", ".65" if i % 2 == 0 else ".80")
        row.set("stroke-width", "1.07" if i % 2 == 0 else ".54")
        if i % 2 == 0:
            continue
        coords = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", row.get("d"))]
        if len(coords) != 6:
            continue
        x, y, u, v, w, h = coords
        marks = []
        for j in range(10):
            t = (j + plot_rng.uniform(.15, .81)) / 10
            a = x + 2 * t * (1 - t) * u + t * t * w
            b = y + 2 * t * (1 - t) * v + t * t * h
            marks.append(f"M{a:.2f} {b - .24:.2f}l{plot_rng.uniform(.30,.64):.2f} {plot_rng.uniform(-.93,-.33):.2f}")
        finish.append(el("path", d="".join(marks), fill="none", stroke=field_ink, stroke_width=".36",
                         opacity=".64", stroke_linecap="round"))
    for fruit in rows.findall("s:circle", N):
        x, y, r = (float(fruit.get(k)) for k in ("cx", "cy", "r"))
        fruit.set("fill", "#ad7945" if crop == "pumpkin" else "#7b8751" if crop == "orchard" else "#746845")
        fruit.set("opacity", ".83")
        if crop in ("orchard", "pumpkin"):
            finish.append(el("path", d=(f"M{x-r*.68:.2f} {y:.2f}q{r*.51:.2f} {-r*.95:.2f} "
                                        f"{r*1.25:.2f} {-r*.42:.2f}m{-r*.63:.2f} {r*.84:.2f}v{r*.52:.2f}"),
                             fill="none", stroke=field_ink, stroke_width=".32", opacity=".75"))
    rows.append(finish)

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
    t.set("style", "font-family:Georgia,serif;font-style:italic;text-anchor:middle;fill:#2e535b;stroke:#dfdcb5;stroke-width:.78px;paint-order:stroke;letter-spacing:.6px")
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
                details.append(use("#p-scree", px_, py_, 1.3))

# --------------------------------------------------------------------------- mountains above Stormwind
outer = svg.find("s:g[@id='outer-massifs']", N)
storm_range = el("g", id="stormwind-massifs", aria_hidden="true")
for href, x, y, w, flip, op in (("#massif-east", 1792, 6612, 330, -1, .95), ("#massif-north", 1925, 6628, 360, 1, .97),
                                ("#massif-north", 1830, 6672, 240, -1, .9), ("#massif-east", 2080, 6690, 200, 1, .85)):
    src = svg.find(f".//s:image[@id='{href[1:]}']", N)
    sw, sh = float(src.get("width")), float(src.get("height"))
    k = w / sw
    tx = x + (w if flip < 0 else 0) - flip * float(src.get("x")) * k
    ty = y - float(src.get("y")) * k
    storm_range.append(el("use", href=href, opacity=op, transform=f"translate({tx:.1f} {ty:.1f}) scale({flip * k:.4f} {k:.4f})"))
svg.insert(list(svg).index(outer) + 1, storm_range)

# --------------------------------------------------------------------------- write
tree.write(str(SVG), xml_declaration=False, encoding="utf-8")
print("wrote", SVG)
