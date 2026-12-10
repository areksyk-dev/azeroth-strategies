"""Compose an engraved parchment atlas for one area of the campaign map.

    python3 tools/atlas/compose_area.py westfall|duskwood

Writes public/art/atlases/<key>-pencil.svg in world coordinates, in the style of
the Elwynn atlas. Everything comes from the world data (regions, roads, rivers,
lakes, mountains, settlements, sketches) and from the engravings in
tools/atlas/ink-assets (see its manifest). Shared textures, groves, massifs and
small symbols are copied out of the Elwynn atlas so the areas match.

The output is deterministic: run it again after the world data changes.
"""
from __future__ import annotations

import base64
import io
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
WORLD = ROOT / "public/data/worlds/continent-1.json"
ELWYNN = ROOT / "public/art/atlases/elwynn-pencil.svg"
INK_DIR = Path(__file__).with_name("ink-assets")
NS = "http://www.w3.org/2000/svg"
N = {"s": NS}
RES = 2  # mask pixels per world unit
INK = "#4a3522"

AREAS = {
    "westfall": dict(
        area="a_region_27", title="WESTFALL", seed=2707,
        land=("#cdbb7f", "#dccd98"),
        pigments=[(200, 178, 106), (170, 160, 98), (152, 156, 98), (214, 196, 132), (188, 164, 100)],
        textures=["#terrain-ground-1", "#terrain-ground-3", "#terrain-ground-2", "#terrain-base-4"],
        texture_opacity=(.22, .36),
        grove_tones=[(178, 150, 78), (166, 128, 64), (152, 146, 78), (188, 160, 86)],
    ),
    "duskwood": dict(
        area="a_region_22", title="DUSKWOOD", seed=2222,
        land=("#7c7f5d", "#949373"),
        pigments=[(92, 98, 72), (110, 108, 82), (84, 92, 78), (120, 112, 86), (98, 90, 74)],
        textures=["#terrain-woodland-5", "#terrain-ground-5", "#terrain-ground-2", "#terrain-woodland-6"],
        texture_opacity=(.2, .32),
        grove_tones=[(84, 92, 62), (74, 84, 60), (96, 98, 68), (70, 78, 58)],
        # Places without an engraving of their own borrow the closest one from the pack.
        borrow={
            "s_addles_stead": "s_briar_farm", "s_svens_camp": "s_dust_plains", "s_hushed_bank": "s_fen_farm",
            "s_beggars_haunt": "s_demonts_place", "s_forlorn_rowe": "s_dead_acre",
            "s_abercrombies_shack": "s_jansen_stead", "s_darkened_bank": "s_longshore",
            "s_brightwood_grove": "s_ashen_ridge", "s_vulgol_ogre_mound": "s_dagger_hills",
            "s_tranquil_gardens": "s_raven_cemetery", "s_yorgen_farmstead": "s_molsen_farm",
            "s_rotting_orchard": "s_willow_orchard", "s_rolands_doom": "s_jangolode_mine",
            "s_manor_mistmantle": "s_ironbark_ruins", "s_night_watch_camp": "s_mortwakes_tower",
        },
    ),
}


# --------------------------------------------------------------------------- helpers
def q(tag):
    return f"{{{NS}}}{tag}"


def el(tag, parent=None, **attrs):
    node = etree.SubElement(parent, q(tag)) if parent is not None else etree.Element(q(tag))
    for key, value in attrs.items():
        if value is None:
            continue
        node.set(key.rstrip("_").replace("_", "-"), str(value))
    return node


def f2(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def path_d(points, close=False):
    d = "M" + "L".join(f"{f2(x)} {f2(y)}" for x, y in points)
    return d + ("Z" if close else "")


def smooth_d(points):
    """A Catmull-Rom curve through the points, written as cubic Beziers."""
    if len(points) < 3:
        return path_d(points)
    out = [f"M{f2(points[0][0])} {f2(points[0][1])}"]
    pts = [points[0], *points, points[-1]]
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append(f"C{f2(c1[0])} {f2(c1[1])} {f2(c2[0])} {f2(c2[1])} {f2(p2[0])} {f2(p2[1])}")
    return "".join(out)


def webp_uri(image, lossless=False, quality=86):
    packed = io.BytesIO()
    if lossless:
        image.save(packed, "WEBP", lossless=True, method=5)
    else:
        image.save(packed, "WEBP", quality=quality, alpha_quality=90, method=5)
    return "data:image/webp;base64," + base64.b64encode(packed.getvalue()).decode()


def solid(im, tone, line=(50, 52, 30), close=9, keep_lines=1.1):
    """Opaque interiors for an engraved drawing, so stacked drawings do not show through."""
    source = im.getchannel("A")
    alpha = ImageChops.lighter(source, source.filter(ImageFilter.MaxFilter(3)).point(lambda v: round(v * .6)))
    ink = alpha.point(lambda v: 255 if v > 45 else 0)
    closed = ink.filter(ImageFilter.MaxFilter(close))
    w, h = closed.size
    border = Image.new("L", (w + 2, h + 2))
    border.paste(closed, (1, 1))
    ImageDraw.floodfill(border, (0, 0), 128)
    interior = border.crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v == 128 else 255)
    interior = ImageChops.lighter(interior.filter(ImageFilter.MinFilter(close - 2)), ink)
    light = (1.12 - 0.24 * np.linspace(0, 1, h))[:, None, None]
    color = np.broadcast_to(np.array(tone) * light, (h, w, 3))
    body = Image.fromarray(np.clip(color, 0, 255).astype("uint8")).convert("RGBA")
    body.putalpha(interior.filter(ImageFilter.GaussianBlur(.6)))
    lines = Image.new("RGBA", (w, h), line)
    lines.putalpha(alpha.point(lambda v: min(255, round(v * keep_lines))))
    return Image.alpha_composite(body, lines)


def seg_cross(p1, p2, p3, p4):
    d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0])
    if abs(d) < 1e-9:
        return None
    t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d
    u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d
    if 0 <= t <= 1 and 0 <= u <= 1:
        return (p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])), t
    return None


def resample(points, step):
    """Points every `step` units along a polyline, with the heading there."""
    out, carry = [], 0.0
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        seg = math.dist((x1, y1), (x2, y2))
        if seg == 0:
            continue
        ang = math.atan2(y2 - y1, x2 - x1)
        t = carry
        while t < seg:
            out.append((x1 + (x2 - x1) * t / seg, y1 + (y2 - y1) * t / seg, ang))
            t += step
        carry = t - seg
    return out


# --------------------------------------------------------------------------- setup
key = sys.argv[1] if len(sys.argv) > 1 else "westfall"
cfg = AREAS[key]
OUT = ROOT / f"public/art/atlases/{key}-pencil.svg"
rng = random.Random(cfg["seed"])
world = json.loads(WORLD.read_text())
V = world["vertices"]
manifest = json.loads((INK_DIR / "manifest.json").read_text())
assets = manifest["areas"][key]["assets"]
all_assets = {a["id"]: a for area in manifest["areas"].values() for a in area["assets"]}
borrow = cfg.get("borrow", {})
own_ids = {a["id"] for a in assets}
assets = assets + [all_assets[b] for b in sorted(set(borrow.values())) if b not in own_ids]

AREA = cfg["area"]
regions = [r for r in world["regions"] if r["area"] == AREA]
region_ids = {r["id"] for r in regions}
rings = {r["id"]: [[tuple(V[v]) for v in part] for part in r["parts"]] for r in regions}
all_pts = [p for rs in rings.values() for ring in rs for p in ring]
PAD = 26
X0 = math.floor(min(p[0] for p in all_pts) - PAD)
Y0 = math.floor(min(p[1] for p in all_pts) - PAD)
W = math.ceil(max(p[0] for p in all_pts) + PAD) - X0
H = math.ceil(max(p[1] for p in all_pts) + PAD) - Y0
VIEW = (X0, Y0, W, H)


def inside_view(points, margin=40):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return max(xs) > X0 - margin and min(xs) < X0 + W + margin and max(ys) > Y0 - margin and min(ys) < Y0 + H + margin


# Every land region near the view: used for the sea and for the coast.
near_regions = []
for r in world["regions"]:
    rr = [[tuple(V[v]) for v in part] for part in r["parts"]]
    if any(inside_view(ring) for ring in rr):
        near_regions.append((r, rr))
edge_use = {}
for r in world["regions"]:
    for part in r["parts"]:
        for a, b in zip(part, part[1:] + part[:1]):
            k = (a, b) if a < b else (b, a)
            edge_use[k] = edge_use.get(k, 0) + 1
coast_runs = []
for r in regions:
    for part in r["parts"]:
        run = []
        for a, b in zip(part, part[1:] + part[:1]):
            k = (a, b) if a < b else (b, a)
            if edge_use[k] == 1:
                if not run:
                    run = [tuple(V[a])]
                run.append(tuple(V[b]))
            elif run:
                coast_runs.append(run)
                run = []
        if run:
            coast_runs.append(run)

features = [f for f in world["features"] if inside_view(f["points"])]
rivers = [f for f in features if f["kind"] == "river"]
lakes = [f for f in features if f["kind"] == "lake"]
mountains = [f for f in features if f["kind"] == "mountains"]
ridges = [f for f in features if f["kind"] == "ridge"]
seas = [f for f in features if f["kind"] == "sea"]
roads = [r for r in world["roads"] if inside_view(r["points"], 0)
         and (r["a"] in region_ids or r["b"] in region_ids or inside_view(r["points"], -30))]
settlements = [s for s in world["settlements"] if s["region"] in region_ids]
sketches = [s for s in world["sketches"] if X0 < s["pos"][0] < X0 + W and Y0 < s["pos"][1] < Y0 + H]
terrain_of = {r["id"]: r["terrain"] for r in regions}
region_name = {r["id"]: r["name"] for r in world["regions"]}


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
    radius = int(units * RES)
    if radius <= 0:
        return img
    size = 2 * radius + 1
    padded = np.pad(np.asarray(img) > 127, ((radius + 1, radius), (radius + 1, radius)))
    total = padded.cumsum(axis=0, dtype=np.uint32).cumsum(axis=1, dtype=np.uint32)
    count = total[size:, size:] + total[:-size, :-size] - total[:-size, size:] - total[size:, :-size]
    return Image.fromarray((count > 0).astype("uint8") * 255)


def A(img):
    return np.asarray(img) > 127


def at(mask, x, y):
    i, j = int((y - Y0) * RES), int((x - X0) * RES)
    return 0 <= i < mask.shape[0] and 0 <= j < mask.shape[1] and bool(mask[i, j])


land_img = canvas()
d = ImageDraw.Draw(land_img)
region_at = np.full((H * RES, W * RES), -1, dtype=np.int16)
for i, r in enumerate(regions):
    one = canvas()
    for ring in rings[r["id"]]:
        d.polygon([px(p) for p in ring], fill=255)
        ImageDraw.Draw(one).polygon([px(p) for p in ring], fill=255)
    region_at[A(one)] = i
LAND = A(land_img)
INLAND = A(land_img.filter(ImageFilter.MinFilter(7)))

coast_img = canvas()
d = ImageDraw.Draw(coast_img)
for run in coast_runs:
    line(d, run, 2)
COAST_NEAR = A(grow(coast_img, 22)) & LAND

road_img = canvas()
d = ImageDraw.Draw(road_img)
for r in roads:
    line(d, r["points"], 6 if r["kind"] == "highway" else 4.5)
ROAD = A(road_img)
ROAD_NEAR = A(grow(road_img, 5))

water_img = canvas()
d = ImageDraw.Draw(water_img)
for f in rivers:
    line(d, f["points"], (f.get("width") or 8) * .62)
for f in lakes:
    d.polygon([px(p) for p in f["points"]], fill=255)
WATER = A(water_img)
WATER_NEAR = A(grow(water_img, 4))
WATER_WIDE = A(grow(water_img, 26))

mount_img = canvas()
d = ImageDraw.Draw(mount_img)
for f in mountains:
    d.polygon([px(p) for p in f["points"]], fill=255)
MOUNT = A(mount_img)
MOUNT_NEAR = A(grow(mount_img, 6))

ridge_img = canvas()
d = ImageDraw.Draw(ridge_img)
for f in ridges:
    line(d, f["points"], 10)
RIDGE = A(ridge_img)

occupied = np.zeros_like(LAND)  # engravings, labels and fields already placed


def block_box(x0, y0, x1, y1, pad=0.0):
    i0, j0 = max(0, int((y0 - pad - Y0) * RES)), max(0, int((x0 - pad - X0) * RES))
    i1, j1 = int((y1 + pad - Y0) * RES), int((x1 + pad - X0) * RES)
    occupied[i0:i1, j0:j1] = True


def box_free(x0, y0, x1, y1, extra=None, tolerance=0.0):
    i0, j0 = max(0, int((y0 - Y0) * RES)), max(0, int((x0 - X0) * RES))
    i1, j1 = max(i0 + 1, int((y1 - Y0) * RES)), max(j0 + 1, int((x1 - X0) * RES))
    window = occupied[i0:i1, j0:j1]
    if extra is not None:
        window = window | extra[i0:i1, j0:j1]
    if window.size == 0:
        return False
    return window.mean() <= tolerance


# --------------------------------------------------------------------------- document
elwynn = etree.parse(str(ELWYNN), etree.XMLParser(huge_tree=True)).getroot()
edefs = elwynn.find("s:defs", N)
svg = etree.Element(q("svg"), nsmap={None: NS})
for k_, v_ in (("width", W), ("height", H), ("viewBox", f"{X0} {Y0} {W} {H}"), ("role", "img"),
               ("aria-label", f"{cfg['title'].title()} atlas")):
    svg.set(k_, str(v_))
defs = el("defs", svg)
COPY = ["paper", "rag-paper", "paper-grain", "terrain-stipple", "water-etch", "waves", "wash", "road-fade",
        "terrain-base-3", "terrain-base-4", "terrain-base-5", "terrain-base-6", "terrain-woodland-4",
        "terrain-woodland-5", "terrain-woodland-6", "terrain-ground-1", "terrain-ground-2", "terrain-ground-3",
        "terrain-ground-4", "terrain-ground-5", "cliff-detail-1", "cliff-detail-2", "cliff-detail-3",
        "cliff-detail-4", "cliff-detail-5", "cliff-detail-6", "p-shrine", "p-bridge", "p-hay", "p-stones",
        "p-scree", "p-pebbles", "p-sign", "v-lantern"]
for ident in COPY:
    node = edefs.find(f".//*[@id='{ident}']")
    node = etree.fromstring(etree.tostring(node))
    for n in node.iter():
        n.attrib.pop("data-polish", None)
    defs.append(node)


def elwynn_image(ident=None, element=None):
    element = element if element is not None else elwynn.find(f".//s:image[@id='{ident}']", N)
    raw = base64.b64decode(element.get("href").split(",", 1)[1])
    return Image.open(io.BytesIO(raw)).convert("RGBA")


SIZES = {}  # href -> (aspect, anchor_y) for unit-wide defs


def add_def(ident, image, anchor_y=.8, lossless=False, max_px=None, quality=86):
    if max_px and image.width > max_px:
        image = image.resize((max_px, round(image.height * max_px / image.width)), Image.Resampling.LANCZOS)
    aspect = image.height / image.width
    el("image", defs, id=ident, width=1, height=f"{aspect:.5f}", preserveAspectRatio="none",
       href=webp_uri(image, lossless, quality))
    SIZES["#" + ident] = (aspect, anchor_y)
    return image


for ident in ("terrain-base-3", "terrain-base-4", "terrain-base-5", "terrain-base-6", "terrain-woodland-4",
              "terrain-woodland-5", "terrain-woodland-6", "terrain-ground-1", "terrain-ground-2",
              "terrain-ground-3", "terrain-ground-4", "terrain-ground-5", "cliff-detail-1", "cliff-detail-2",
              "cliff-detail-3", "cliff-detail-4", "cliff-detail-5", "cliff-detail-6"):
    node = defs.find(f".//*[@id='{ident}']")
    SIZES["#" + ident] = (float(node.get("height")), .6)

# Massifs live in a layer of the Elwynn atlas, not in its defs.
for ident in ("massif-north", "massif-east"):
    add_def(ident, elwynn_image(ident), anchor_y=.62, max_px=1400, quality=84)

# Groves, re-toned for this area.
grove_alpha = {}
for i in range(1, 7):
    src = elwynn_image(f"crisp-grove-{i}")
    tone = cfg["grove_tones"][(i - 1) % len(cfg["grove_tones"])]
    image = add_def(f"grove-{i}", solid(src, tone, line=(48, 46, 28)), anchor_y=.83, max_px=360)
    grove_alpha[f"#grove-{i}"] = image.getchannel("A")

# Ink-asset engravings: motifs repeated, landmarks once.
motif_alpha = {}
landmark = {}
for a in assets:
    image = Image.open(INK_DIR / a["file"]).convert("RGBA")
    if a["kind"] == "terrain":
        if a["id"] == "gnarled-forest":
            tones = [(88, 92, 64), (78, 86, 60), (98, 96, 70)]
            for j, tone in enumerate(tones, 1):
                im = add_def(f"gnarled-{j}", solid(image, tone, line=(40, 38, 26), close=11), anchor_y=.86, max_px=300)
                motif_alpha[f"#gnarled-{j}"] = im.getchannel("A")
        elif a["id"] == "willows-and-reeds":
            im = add_def("willows", solid(image, (104, 112, 76), line=(40, 44, 28), close=9), anchor_y=.8, max_px=320)
            motif_alpha["#willows"] = im.getchannel("A")
        else:
            im = add_def(a["id"], image, anchor_y=.75, max_px=320)
            motif_alpha["#" + a["id"]] = im.getchannel("A")
    else:
        width = a["suggested_map_width"]
        im = add_def(f"place-{a['id']}", image, anchor_y=a["anchor"][1], max_px=max(260, round(width * 9)), quality=88)
        landmark[a["id"]] = (a, im)


def use(href, x, y, width, angle=0.0, flip=1, opacity=None, parent=None, anchor_y=None):
    aspect, ay = SIZES[href]
    ay = ay if anchor_y is None else anchor_y
    node = el("use", parent, href=href, opacity=None if opacity is None else f"{opacity:.2f}")
    node.set("transform", f"translate({x:.2f} {y:.2f})" + (f" rotate({angle:.2f})" if angle else "")
             + f" scale({width * flip:.3f} {width:.3f}) translate(-.5 -{aspect * ay:.4f})")
    return node


def footprint(href, x, y, width, flip=1, alpha=None):
    """Opaque silhouette of a stamp, at mask resolution."""
    aspect, ay = SIZES[href]
    height = width * aspect
    thumb = alpha.resize((max(1, round(width * RES)), max(1, round(height * RES))), Image.Resampling.BILINEAR)
    if flip == -1:
        thumb = thumb.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    u, v = px((x - width / 2, y - height * ay))
    return round(u), round(v), np.asarray(thumb) > 60


# --------------------------------------------------------------------------- styles and gradients
el("style", svg).text = (
    ".names{font-family:Georgia,serif;text-anchor:middle;fill:#3e2e1a;stroke:#dbc588;stroke-width:1.5px;"
    "paint-order:stroke;stroke-linejoin:round}.primary{font-weight:bold;stroke-width:2px}"
    ".water{font-style:italic;fill:#2f5961;stroke:#cfd8be}")
grad = el("radialGradient", defs, id="land")
el("stop", grad, stop_color=cfg["land"][0])
el("stop", grad, offset="1", stop_color=cfg["land"][1])
land_d = "".join(path_d(ring, True) for rs in rings.values() for ring in rs)
clip = el("clipPath", defs, id="area-land")
el("path", clip, d=land_d)

el("rect", svg, x=X0, y=Y0, width=W, height=H, fill="url(#paper)")

# Neighbouring land, sea, then this area's land.
sea_d = f"M{X0 - 50} {Y0 - 50}H{X0 + W + 50}V{Y0 + H + 50}H{X0 - 50}Z" + "".join(
    path_d(ring, True) for r, rr in near_regions for ring in rr)
el("path", svg, d=sea_d, fill="#9ea69a", fill_rule="evenodd", opacity=".8")
el("path", svg, d=sea_d, fill="url(#water-etch)", fill_rule="evenodd", opacity=".7")
for run in coast_runs:
    for width, colour, op in ((9, "#b5b49a", .55), (3.4, "#c9bd8e", .8), (.9, "#5e6b5e", .7)):
        el("path", svg, d=smooth_d(run), fill="none", stroke=colour, stroke_width=width, opacity=op,
           stroke_linejoin="round", stroke_linecap="round")
el("path", svg, d=land_d, fill="url(#land)", filter="url(#wash)")

# Ground pigment: soft patches of colour, so the land is not one flat tint.
pig = el("g", svg, id="ground-pigment", clip_path="url(#area-land)")
for i, colour in enumerate(cfg["pigments"]):
    g = el("radialGradient", defs, id=f"pig-{i}")
    el("stop", g, stop_color="rgb%s" % (colour,), stop_opacity=".72")
    el("stop", g, offset=".6", stop_color="rgb%s" % (colour,), stop_opacity=".34")
    el("stop", g, offset="1", stop_color="rgb%s" % (colour,), stop_opacity="0")
for _ in range(int(W * H / 5200)):
    x, y = X0 + rng.uniform(0, W), Y0 + rng.uniform(0, H)
    if not at(LAND, x, y):
        continue
    r = rng.uniform(30, 90)
    el("ellipse", pig, cx=f2(x), cy=f2(y), rx=f2(r), ry=f2(r * rng.uniform(.55, .8)),
       fill=f"url(#pig-{rng.randrange(len(cfg['pigments']))})")

el("rect", svg, x=X0, y=Y0, width=W, height=H, fill="url(#rag-paper)", opacity=".38", style="mix-blend-mode:multiply")
el("path", svg, d=land_d, fill="url(#terrain-stipple)")

# Light texture stamps across the land.
tex = el("g", svg, id="terrain-background", aria_hidden="true", clip_path="url(#area-land)")
step = 26
for gy in np.arange(Y0 + 10, Y0 + H, step):
    for gx in np.arange(X0 + 10, X0 + W, step * 1.25):
        x, y = gx + rng.uniform(-9, 9), gy + rng.uniform(-7, 7)
        if not at(LAND, x, y) or at(WATER_NEAR, x, y) or rng.random() < .35:
            continue
        href = rng.choice(cfg["textures"])
        if at(WATER_WIDE, x, y) and rng.random() < .5:
            href = rng.choice(["#terrain-ground-4", "#terrain-base-5"])
        use(href, x, y, rng.uniform(13, 21), rng.uniform(-12, 12), rng.choice((-1, 1)),
            rng.uniform(*cfg["texture_opacity"]), tex)

# --------------------------------------------------------------------------- water
water = el("g", svg, id="water", aria_hidden="true")
for f in seas:
    el("path", water, d=path_d(f["points"], True), fill="#9ea69a", opacity=".85")
    el("path", water, d=path_d(f["points"], True), fill="url(#water-etch)", opacity=".7")
for f in rivers:
    width = (f.get("width") or 8) * .58
    d_ = smooth_d(f["points"])
    el("path", water, d=d_, fill="none", stroke="#7f9f8f", stroke_width=f2(width + 5), opacity=".22",
       stroke_linecap="round", stroke_linejoin="round", filter="url(#road-fade)")
    el("path", water, d=d_, fill="none", stroke="#6f9a98", stroke_width=f2(width + .8),
       stroke_linecap="round", stroke_linejoin="round", opacity=".55")
    el("path", water, d=d_, fill="none", stroke="#8fb4ad", stroke_width=f2(width),
       stroke_linecap="round", stroke_linejoin="round")
    el("path", water, d=d_, fill="none", stroke="#c3d6c4", stroke_width=".5", stroke_dasharray="3 5 1 6",
       opacity=".8", stroke_linecap="round")
for f in lakes:
    d_ = path_d(f["points"], True)
    el("path", water, d=d_, fill="#7f9f8f", stroke="#7f9f8f", stroke_width="6", opacity=".25", filter="url(#road-fade)")
    el("path", water, d=d_, fill="#8fb4ad", stroke="#6f9a98", stroke_width=".9", stroke_linejoin="round", stroke_opacity=".7")
    el("path", water, d=d_, fill="url(#water-etch)", opacity=".8")

# --------------------------------------------------------------------------- mountains and ridges
relief = el("g", svg, id="relief", aria_hidden="true")
massif_list = []
for f in mountains:
    pts = np.array(f["points"], dtype=float)
    centre = pts.mean(axis=0)
    cov = np.cov((pts - centre).T)
    vals, vecs = np.linalg.eigh(cov)
    axis = vecs[:, 1]
    along = (pts - centre) @ axis
    across = (pts - centre) @ vecs[:, 0]
    length = along.max() - along.min()
    thick = max(18.0, across.max() - across.min())
    el("path", relief, d=path_d(f["points"], True), fill="#a68e5f", opacity=".42", filter="url(#wash)")
    el("path", relief, d=path_d(f["points"], True), fill="url(#terrain-stipple)")
    count = max(1, round(length / max(thick * 1.15, 34)))
    stamp_w = min(260, max(48, length / count * 1.6, thick * 1.7))
    for k in range(count):
        t = along.min() + (k + .5) * length / count
        cx, cy = centre + axis * t + vecs[:, 0] * rng.uniform(-.12, .12) * thick
        massif_list.append((cx, cy + stamp_w * .12, stamp_w * rng.uniform(.9, 1.08)))
for cx, cy, w in sorted(massif_list, key=lambda m: m[1]):
    use(rng.choice(["#massif-north", "#massif-east"]), cx, cy, w, 0, rng.choice((-1, 1)), .97, relief)
for f in ridges:
    pts = f["points"]
    length = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    for x, y, ang in resample(pts, 24) or [(pts[0][0], pts[0][1], 0)]:
        deg = math.degrees(ang)
        if deg > 90:
            deg -= 180
        elif deg < -90:
            deg += 180
        use(f"#cliff-detail-{rng.randint(1, 6)}", x, y, rng.uniform(26, 34), deg * .8, rng.choice((-1, 1)), .9, relief)
MOUNT_BLOCK = A(grow(mount_img, 3))

# --------------------------------------------------------------------------- fields
fields = el("g", svg, id="crop-fields", aria_hidden="true")
FIELD_FILLS = (["#cdb36c", "#d6bf7c", "#c4aa62", "#d1b46e", "#bfae6a"] if key == "westfall" else
               ["#a79b68", "#b0a370", "#9c9262", "#a8a074"])


def rounded(poly, r=.1):
    """A closed path with the corners of the polygon softened."""
    out = []
    n = len(poly)
    for i in range(n):
        p0, p1, p2 = poly[i - 1], poly[i], poly[(i + 1) % n]
        a = (p1[0] + (p0[0] - p1[0]) * r, p1[1] + (p0[1] - p1[1]) * r)
        b = (p1[0] + (p2[0] - p1[0]) * r, p1[1] + (p2[1] - p1[1]) * r)
        out.append((a, p1, b))
    d = f"M{f2(out[0][0][0])} {f2(out[0][0][1])}"
    for i, (a, c, b) in enumerate(out):
        if i:
            d += f"L{f2(a[0])} {f2(a[1])}"
        d += f"Q{f2(c[0])} {f2(c[1])} {f2(b[0])} {f2(b[1])}"
    return d + "Z"


parcel_id = 0


def parcel(cx, cy, size, angle, parent):
    global parcel_id
    w, h = size, size * rng.uniform(.52, .7)
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    corners = [(x + rng.uniform(-2.2, 2.2), y + rng.uniform(-1.6, 1.6)) for x, y in corners]
    g = el("g", parent, transform=f"translate({f2(cx)} {f2(cy)}) rotate({f2(angle)})")
    outline = rounded(corners)
    parcel_id += 1
    cid = f"parcel-{parcel_id}"
    el("path", el("clipPath", defs, id=cid), d=outline)
    el("path", g, d=outline, fill=rng.choice(FIELD_FILLS), fill_opacity=".8")
    inner = el("g", g, clip_path=f"url(#{cid})")
    strips = rng.choice((1, 2, 2, 3))
    for k in range(strips):
        x0 = -w / 2 + k * w / strips
        if k:
            el("path", inner, d=f"M{f2(x0)} {f2(-h)}V{f2(h)}", stroke="#785a33", stroke_width=".55", opacity=".7")
        if k % 2 == 1:
            el("rect", inner, x=f2(x0), y=f2(-h), width=f2(w / strips), height=f2(2 * h), fill="#b59c58", opacity=".28")
        lines = []
        vertical = (k + strips) % 2 == 0
        if vertical:
            for xx in np.arange(x0 + 1.3, x0 + w / strips - .4, 1.9):
                lines.append(f"M{f2(xx)} {f2(-h)}V{f2(h)}")
        else:
            for yy in np.arange(-h / 2 + 1.0, h / 2, 1.9):
                lines.append(f"M{f2(x0)} {f2(yy)}h{f2(w / strips)}")
        el("path", inner, d="".join(lines), fill="none", stroke="#e0bf79", stroke_width=".8", opacity=".55")
        el("path", inner, d="".join(lines), fill="none", stroke="#785a33", stroke_width=".34", opacity=".6")
    el("path", g, d=outline, fill="none", stroke="#785a33", stroke_width=".75", stroke_opacity=".75")
    return w, h


def field_ok(cx, cy, size):
    r = size * .5
    return (all(at(INLAND, cx + dx, cy + dy) for dx, dy in ((-r, 0), (r, 0), (0, -r * .6), (0, r * .6)))
            and box_free(cx - r, cy - r * .6, cx + r, cy + r * .6, ROAD_NEAR | WATER_NEAR | MOUNT_BLOCK | RIDGE, .04))


field_sites = []
for s in sketches:
    if s["kind"] in ("field", "vineyard") and at(LAND, *s["pos"]):
        field_sites.append((s["pos"][0], s["pos"][1], s["size"] * .9, s.get("angle", 0)))
FARMLAND = {"farmland"} if key == "westfall" else set()
for s in settlements:
    if s["kind"] != "farm" and terrain_of.get(s["region"]) not in FARMLAND:
        continue
    for _ in range(14 if s["kind"] == "farm" else 7):
        ang = rng.uniform(0, math.tau)
        dist = rng.uniform(26, 62)
        field_sites.append((s["pos"][0] + math.cos(ang) * dist, s["pos"][1] + math.sin(ang) * dist * .75,
                            rng.uniform(24, 40), rng.uniform(-32, 10)))

# Farm engravings and their labels are placed later, so keep the farmstead itself clear.
farm_core = np.zeros_like(LAND)
for s in settlements:
    x, y = s["pos"]
    i0, j0 = max(0, int((y - 30 - Y0) * RES)), max(0, int((x - 28 - X0) * RES))
    farm_core[i0:int((y + 18 - Y0) * RES), j0:int((x + 28 - X0) * RES)] = True
field_count = 0
for cx, cy, size, angle in field_sites:
    if at(farm_core, cx, cy) or not field_ok(cx, cy, size):
        continue
    w, h = parcel(cx, cy, size, angle, fields)
    block_box(cx - w * .48, cy - h * .5, cx + w * .48, cy + h * .5)
    if key == "westfall" and rng.random() < .55:
        for _ in range(rng.randint(1, 3)):
            el("use", fields, href="#p-hay", transform=f"translate({f2(cx + rng.uniform(-w / 3, w / 3))} "
               f"{f2(cy + rng.uniform(-h / 4, h / 4))}) scale({f2(rng.uniform(.9, 1.3))})")
    field_count += 1
FIELD = occupied.copy()

# --------------------------------------------------------------------------- places (reserve space first)
PRIMARY_KINDS = {"village", "major_site", "capital", "city", "town"}
place_plan = []
by_kind = {}
for a, im in landmark.values():
    by_kind.setdefault(a["kind"], []).append(a)
for s in settlements:
    a = landmark.get(s["id"], (None,))[0]
    if a is None and s["id"] in borrow:
        a = dict(landmark[borrow[s["id"]]][0])
        a["suggested_map_width"] = a["suggested_map_width"] * .82
        a["mirror"] = True
    elif a is None and s["kind"] != "crossroads":
        # A place without its own engraving borrows one of the same kind, mirrored and smaller.
        pool = by_kind.get(s["kind"]) or by_kind.get("farm") or [next(iter(landmark.values()))[0]]
        a = dict(pool[hash(s["id"]) % len(pool)])
        a["suggested_map_width"] = a["suggested_map_width"] * .72
        a["mirror"] = True
    if a is None:
        place_plan.append((s, None, 0, 0))
        continue
    width = a["suggested_map_width"]
    im = landmark[a["id"]][1]
    height = width * im.height / im.width
    place_plan.append((s, a, width, height))
    x, y = s["pos"]
    ax, ay = a["anchor"]
    block_box(x - width * ax, y - height * ay, x + width * (1 - ax), y + height * (1 - ay), 2)
PLACE = occupied & ~FIELD

# Lighter ground round each place, so the engravings stand out of the woods.
if key == "duskwood":
    glow = el("radialGradient", defs, id="clearing")
    el("stop", glow, stop_color="#c2bb8f", stop_opacity=".85")
    el("stop", glow, offset=".65", stop_color="#b4ad84", stop_opacity=".5")
    el("stop", glow, offset="1", stop_color="#a9a37c", stop_opacity="0")
    clearings = el("g", svg, id="clearings", aria_hidden="true")
    for s, a, width, height in place_plan:
        if a:
            x, y = s["pos"]
            el("ellipse", clearings, cx=f2(x), cy=f2(y - height * .2), rx=f2(width * .78), ry=f2(height * .66), fill="url(#clearing)")

# --------------------------------------------------------------------------- vegetation and terrain motifs
veg_occ = np.zeros_like(LAND)
obstacles = ROAD_NEAR | WATER_NEAR | MOUNT_BLOCK | occupied | ~INLAND
stamps = []  # (y, href, x, width, angle, flip, opacity)


def try_stamp(href, x, y, width, alpha, overlap=.3, block=.02, flip=None, angle=0.0, opacity=1.0, extra=None):
    flip = flip or rng.choice((-1, 1))
    u, v, m = footprint(href, x, y, width, flip, alpha)
    rows, cols = m.shape
    if u < 0 or v < 0 or u + cols > LAND.shape[1] or v + rows > LAND.shape[0]:
        return False
    n = np.count_nonzero(m)
    if n == 0:
        return False
    obs = obstacles[v:v + rows, u:u + cols]
    if extra is not None:
        obs = obs | extra[v:v + rows, u:u + cols]
    if np.count_nonzero(obs & m) / n > block:
        return False
    if np.count_nonzero(veg_occ[v:v + rows, u:u + cols] & m) / n > overlap:
        return False
    veg_occ[v:v + rows, u:u + cols] |= m
    stamps.append((y, href, x, width, angle, flip, opacity))
    return True


if key == "duskwood":
    # Dense gnarled woodland over everything but clearings round places, fields, roads and water.
    clear_img = canvas()
    d = ImageDraw.Draw(clear_img)
    for s, a, width, height in place_plan:
        x, y = s["pos"]
        r = max(width * .52, 14) if a else 8
        d.ellipse((*px((x - r * 1.15, y - r * .95)), *px((x + r * 1.15, y + r * .55))), fill=255)
    CLEAR = A(clear_img.filter(ImageFilter.GaussianBlur(6)).point(lambda v: 255 if v > 70 else 0))
    obstacles = obstacles | CLEAR | FIELD
    gnarled = ["#gnarled-1", "#gnarled-2", "#gnarled-3"]
    for gy in np.arange(Y0 + 8, Y0 + H + 10, 7.5):
        for gx in np.arange(X0 + 6, X0 + W, 9):
            x, y = gx + rng.uniform(-4, 4), gy + rng.uniform(-3, 3)
            if not at(LAND, x, y) or at(obstacles, x, y):
                continue
            if at(WATER_WIDE, x, y) and rng.random() < .45:
                try_stamp("#willows", x, y, rng.uniform(26, 34), motif_alpha["#willows"], overlap=.42)
                continue
            if rng.random() < .16:
                href = rng.choice(["#grove-2", "#grove-6"])
                try_stamp(href, x, y, rng.uniform(22, 30), grove_alpha[href], overlap=.44)
            else:
                href = rng.choice(gnarled)
                try_stamp(href, x, y, rng.uniform(30, 42), motif_alpha[href], overlap=.44)
    # A second, finer pass of smaller trees closes the gaps between the big crowns.
    for gy in np.arange(Y0 + 5, Y0 + H + 8, 5):
        for gx in np.arange(X0 + 4, X0 + W, 6):
            x, y = gx + rng.uniform(-2.5, 2.5), gy + rng.uniform(-2, 2)
            if not at(LAND, x, y) or at(obstacles | veg_occ, x, y):
                continue
            if rng.random() < .2:
                href = rng.choice(["#grove-2", "#grove-6"])
                try_stamp(href, x, y, rng.uniform(14, 20), grove_alpha[href], overlap=.5, block=.04)
            else:
                href = rng.choice(gnarled)
                try_stamp(href, x, y, rng.uniform(16, 24), motif_alpha[href], overlap=.5, block=.04)
    # Briars and deadwood along the edges of the clearings and roads.
    edge = A(grow(Image.fromarray(veg_occ.astype("uint8") * 255), 7)) & ~veg_occ
    for gy in np.arange(Y0 + 8, Y0 + H, 9):
        for gx in np.arange(X0 + 6, X0 + W, 11):
            x, y = gx + rng.uniform(-4, 4), gy + rng.uniform(-3, 3)
            if at(edge, x, y) and at(LAND, x, y) and rng.random() < .5:
                try_stamp("#briars-and-deadwood", x, y, rng.uniform(13, 19), motif_alpha["#briars-and-deadwood"],
                          overlap=.2, block=.05, opacity=.95)
else:
    # Westfall: open dry country, wheat by the farms, scrub on the hills, wind-bent shrubs on the coast.
    for gy in np.arange(Y0 + 8, Y0 + H + 10, 11):
        for gx in np.arange(X0 + 6, X0 + W, 13):
            x, y = gx + rng.uniform(-6, 6), gy + rng.uniform(-5, 5)
            if not at(LAND, x, y) or at(obstacles, x, y):
                continue
            idx = region_at[int((y - Y0) * RES), int((x - X0) * RES)]
            terrain = regions[idx]["terrain"] if idx >= 0 else "plains"
            roll = rng.random()
            if at(COAST_NEAR, x, y):
                href, width = "#windblown-coastal-scrub", rng.uniform(20, 28)
            elif at(A(grow(ridge_img, 10)) if False else RIDGE, x, y):
                continue
            elif terrain == "farmland":
                href, width = (("#wheat-and-hay", rng.uniform(26, 34)) if roll < .45 else
                               ("#scrub-and-stubble", rng.uniform(16, 22)) if roll < .75 else
                               ("#dry-grass-and-pebbles", rng.uniform(16, 22)))
            elif terrain == "hills":
                href, width = (("#dry-grass-and-pebbles", rng.uniform(17, 24)) if roll < .45 else
                               ("#scrub-and-stubble", rng.uniform(17, 23)) if roll < .8 else
                               ("#wheat-and-hay", rng.uniform(24, 30)))
            else:
                href, width = (("#scrub-and-stubble", rng.uniform(17, 23)) if roll < .5 else
                               ("#dry-grass-and-pebbles", rng.uniform(17, 23)))
            if rng.random() < .1:
                continue
            try_stamp(href, x, y, width, motif_alpha[href], overlap=.2, block=.03, opacity=rng.uniform(.8, .97))
    # Autumn copses where the world data marks groves, and a few along the river.
    for s in sketches:
        if s["kind"] != "grove" or not at(LAND, *s["pos"]):
            continue
        for _ in range(9):
            x = s["pos"][0] + rng.uniform(-.6, .6) * s["size"]
            y = s["pos"][1] + rng.uniform(-.4, .4) * s["size"]
            href = rng.choice(["#grove-1", "#grove-3", "#grove-4", "#grove-6"])
            try_stamp(href, x, y, rng.uniform(17, 24), grove_alpha[href], overlap=.4)
    river_banks = A(grow(water_img, 9)) & ~WATER_NEAR
    for gy in np.arange(Y0 + 8, Y0 + H, 11):
        for gx in np.arange(X0 + 6, X0 + W, 11):
            x, y = gx + rng.uniform(-4, 4), gy + rng.uniform(-3, 3)
            if at(river_banks, x, y) and at(LAND, x, y) and rng.random() < .33:
                href = rng.choice(["#grove-3", "#grove-5", "#grove-1"])
                try_stamp(href, x, y, rng.uniform(15, 21), grove_alpha[href], overlap=.35, block=.04)
    # Gullies and dry scarps beside the ridges.
    for f in ridges:
        for x, y, ang in resample(f["points"], 30):
            href = rng.choice(["#eroded-gully", "#dry-escarpment"])
            try_stamp(href, x + rng.uniform(-5, 5), y + 12, rng.uniform(26, 34), motif_alpha[href],
                      overlap=.3, block=.2, opacity=.92, extra=None)
    # Sea cliffs on the outer coast.
    for run in coast_runs:
        for x, y, ang in resample(run, 30):
            nx, ny = x + math.sin(ang) * 10, y - math.cos(ang) * 10
            if not at(LAND, nx, ny):
                nx, ny = x - math.sin(ang) * 10, y + math.cos(ang) * 10
            if rng.random() < .55:
                try_stamp("#coastal-cliffs", nx, ny, rng.uniform(30, 40), motif_alpha["#coastal-cliffs"],
                          overlap=.25, block=.35, opacity=.95)

veg = el("g", svg, id="vegetation", aria_hidden="true")
for y, href, x, width, angle, flip, opacity in sorted(stamps, key=lambda s: s[0]):
    use(href, x, y, width, angle, flip, None if opacity >= .99 else opacity, veg)

# Small stones and hay on open ground.
details = el("g", svg, id="open-ground-details", aria_hidden="true")
for _ in range(int(W * H / 2600)):
    x, y = X0 + rng.uniform(0, W), Y0 + rng.uniform(0, H)
    if at(INLAND, x, y) and not at(obstacles | veg_occ, x, y):
        href = rng.choice(["#p-stones", "#p-pebbles", "#p-scree"] + (["#p-hay"] if key == "westfall" else []))
        el("use", details, href=href, transform=f"translate({f2(x)} {f2(y)}) scale({f2(rng.uniform(.7, 1.1))})")

# --------------------------------------------------------------------------- roads
# Roads fade out under the larger engravings, so a street does not run across the rooftops.
cover = el("mask", defs, id="street-cover", maskUnits="userSpaceOnUse", x=X0, y=Y0, width=W, height=H)
el("rect", cover, x=X0, y=Y0, width=W, height=H, fill="white")
cover_g = el("g", cover, filter="url(#road-fade)")
for s, a, width, height in place_plan:
    if a and width > 30:
        x, y = s["pos"]
        el("ellipse", cover_g, cx=f2(x), cy=f2(y - height * .3), rx=f2(width * .3), ry=f2(height * .28), fill="#1a1a1a")
road_g = el("g", svg, id="roads", fill="none", stroke_linejoin="round", stroke_linecap="round", mask="url(#street-cover)")
STYLE = {"highway": (6.7, 5.2, None, .83), "road": (4.8, 3.4, None, .83), "track": (3.3, 1.9, "2.4 1.6", .6),
         "pass": (3.6, 2.1, "2.6 1.6", .7), "bridge": (4.8, 3.4, None, .83)}
for r in sorted(roads, key=lambda r: list(STYLE).index(r["kind"]) if r["kind"] in STYLE else 1, reverse=True):
    case, fill, dash, op = STYLE.get(r["kind"], STYLE["road"])
    d_ = smooth_d(r["points"])
    el("path", road_g, d=d_, stroke="#74502b", stroke_width=case, opacity=op, data_road=r["id"])
    el("path", road_g, d=d_, stroke="#caab6d", stroke_width=fill, stroke_dasharray=dash)
    if r["kind"] in ("highway", "road"):
        el("path", road_g, d=d_, stroke="#9a683e", stroke_width=".35", opacity=".29", stroke_dasharray="1.5 3")

bridges = el("g", svg, id="road-bridges")
done = []
for r in roads:
    for p1, p2 in zip(r["points"], r["points"][1:]):
        for f in rivers:
            for p3, p4 in zip(f["points"], f["points"][1:]):
                hit = seg_cross(p1, p2, p3, p4)
                if not hit:
                    continue
                (x, y), _ = hit
                if any(math.dist((x, y), b) < 14 for b in done):
                    continue
                done.append((x, y))
                ang = math.degrees(math.atan2(p2[1] - p1[1], p2[0] - p1[0]))
                el("use", bridges, href="#p-bridge", transform=f"translate({f2(x)} {f2(y)}) rotate({f2(ang)})")

# Lanterns along Duskwood's roads; signposts at crossroads.
wayside = el("g", svg, id="wayside-details")
if key == "duskwood":
    lamp_alpha = motif_alpha["#wayside-lantern"]
    lamps = []
    for r in roads:
        if r["kind"] not in ("highway", "road"):
            continue
        for x, y, ang in resample(r["points"], 46)[1:]:
            side = rng.choice((-1, 1))
            lx, ly = x + math.sin(ang) * 6 * side, y - math.cos(ang) * 6 * side
            if at(LAND, lx, ly) and not at(WATER_NEAR | PLACE, lx, ly) and all(math.dist((lx, ly), p) > 30 for p in lamps):
                lamps.append((lx, ly))
    for lx, ly in sorted(lamps, key=lambda p: p[1]):
        use("#wayside-lantern", lx, ly, 6.5, 0, rng.choice((-1, 1)), None, wayside, anchor_y=.95)
for s, a, _, _ in place_plan:
    if a is None:
        x, y = s["pos"]
        el("use", wayside, href="#p-sign", transform=f"translate({f2(x + 4)} {f2(y - 2)}) scale(1.5)")

# --------------------------------------------------------------------------- places
for s, a, width, height in sorted(place_plan, key=lambda p: p[0]["pos"][1]):
    x, y = s["pos"]
    g = el("g", svg, data_place=s["id"], data_x=f2(x), data_y=f2(y), aria_label=s["name"])
    el("title", g).text = s["name"]
    if a is None:
        continue
    ax, ay = a["anchor"]
    flip = -1 if a.get("mirror") else 1
    node = el("use", g, href=f"#place-{a['id']}")
    node.set("transform", f"translate({f2(x)} {f2(y)}) scale({width * flip:.3f} {width:.3f}) "
             f"translate(-{ax} -{height / width * ay:.4f})")

# --------------------------------------------------------------------------- labels
names = el("g", svg)
names.set("class", "names")
label_boxes = []
place_boxes = []
for s, a, width, height in place_plan:
    if a:
        x, y = s["pos"]
        place_boxes.append((x - width * .45, y - height * .75, x + width * .45, y + height * .15))


def overlaps(b, boxes):
    return any(b[0] < o[2] and b[2] > o[0] and b[1] < o[3] and b[3] > o[1] for o in boxes)


for s, a, width, height in sorted(place_plan, key=lambda p: -(p[2] or 0)):
    x, y = s["pos"]
    major = a is not None and a["suggested_map_width"] >= 80 or s["kind"] in ("major_site", "capital", "city")
    primary = major or s["kind"] in PRIMARY_KINDS
    fs = 13 if major else 10.2 if primary else (7.4 if a is None else 8.8)
    half = .28 * fs * len(s["name"]) + 2
    below = y + (height * (1 - a["anchor"][1]) if a else 3) + fs * .95
    above = y - (height * a["anchor"][1] if a else 6) - 2
    candidates = [(x, below), (x, above), (x + width * .5 + half, y + fs * .3), (x - width * .5 - half, y + fs * .3),
                  (x, below + fs), (x, above - fs)]
    chosen = candidates[0]
    for cx, cy in candidates:
        box = (cx - half, cy - fs * .85, cx + half, cy + fs * .2)
        own = [b for b in place_boxes if not (b[0] < x < b[2] and b[1] < y < b[3])]
        if not overlaps(box, label_boxes) and not overlaps(box, own):
            chosen = (cx, cy)
            break
    cx, cy = chosen
    label_boxes.append((cx - half, cy - fs * .85, cx + half, cy + fs * .2))
    t = el("text", names, x=f2(cx), y=f2(cy), font_size=fs)
    t.set("class", "primary" if primary else "secondary")
    t.text = s["name"]
for f in lakes + rivers:
    if not f.get("name"):
        continue
    pts = f["points"]
    if f["kind"] == "lake":
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts) + 2
    else:
        inner = [p for p in pts if at(LAND, *p)]
        if len(inner) < 8:
            continue
        cx, cy = inner[len(inner) // 2]
        cx += 9
    t = el("text", names, x=f2(cx), y=f2(cy), font_size="7.4")
    t.set("class", "water")
    t.text = f["name"]

etree.ElementTree(svg).write(str(OUT), xml_declaration=False, encoding="utf-8")
size = OUT.stat().st_size / 1e6
print(f"{key}: view {VIEW}, {len(place_plan)} places, {field_count} fields, {len(stamps)} stamps, "
      f"{len(done)} bridges -> {OUT.relative_to(ROOT)} ({size:.1f} MB)")
