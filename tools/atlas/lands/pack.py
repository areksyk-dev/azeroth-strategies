"""Pack every engraving the lands map is drawn from into a few sheets.

    NODE_PATH=$(npm root -g) node tools/atlas/lands/draw.mjs <dir>
    python3 tools/atlas/lands/pack.py <dir>

Sources: the Elwynn atlas, tools/atlas/ink-assets and our own drawings in <dir>. Trees are re-toned
per climate. Writes public/art/atlases/lands/sheet-N.webp and sprites.json ([sheet, x, y, w, h, anchorY]).
To replace a drawing with a better one, put a PNG or WebP of the same name (transparent background)
in tools/atlas/lands/overrides/ and run this again.
"""
import base64, colorsys, io, json, re, sys
from pathlib import Path
import numpy as np
from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "public/art/atlases/lands"
OVERRIDES = Path(__file__).with_name("overrides")
SHEET = 2048


def solid(im, tone, line, close=9, body_alpha=1.0, light=True):
    """Opaque interiors for an engraving, so stacked drawings do not show through (as in compose_area.py)."""
    im = im.convert("RGBA")
    big = Image.new("RGBA", (im.width + 24, im.height + 24)); big.paste(im, (12, 12)); im = big
    source = im.getchannel("A")
    alpha = ImageChops.lighter(source, source.filter(ImageFilter.MaxFilter(3)).point(lambda v: round(v * .6)))
    ink = alpha.point(lambda v: 255 if v > 45 else 0)
    border = ink.filter(ImageFilter.MaxFilter(close)).copy()
    ImageDraw.floodfill(border, (0, 0), 128)
    inside = border.point(lambda v: 0 if v == 128 else 255)
    inside = ImageChops.lighter(inside.filter(ImageFilter.MinFilter(close - 2)), ink)
    h, w = im.height, im.width
    k = (1.14 - .28 * np.linspace(0, 1, h))[:, None, None] if light else np.ones((h, 1, 1))
    body = Image.fromarray(np.clip(np.broadcast_to(np.array(tone) * k, (h, w, 3)), 0, 255).astype("uint8")).convert("RGBA")
    body.putalpha(inside.filter(ImageFilter.GaussianBlur(.6)).point(lambda v: round(v * body_alpha)))
    lines = Image.new("RGBA", (w, h), line)
    lines.putalpha(alpha.point(lambda v: min(255, round(v * 1.1))))
    return Image.alpha_composite(body, lines)


def sepia(im, keep):
    """Our own coloured drawings, drawn back towards the brown ink of the other engravings."""
    a = np.asarray(im.convert("RGBA")).astype(float)
    lum = (a[..., :3] @ [.3, .59, .11])[..., None] / 255
    duo = np.array([66, 42, 22]) * (1 - lum) + np.array([240, 222, 176]) * lum
    a[..., :3] = duo * (1 - keep) + a[..., :3] * keep
    return Image.fromarray(a.clip(0, 255).astype("uint8"), "RGBA")


sprites, solids = {}, {}
root = etree.parse(str(ROOT / "public/art/atlases/elwynn-pencil.svg"), etree.XMLParser(huge_tree=True)).getroot()
raw = {}
for node in root.iter("{http://www.w3.org/2000/svg}image"):
    name = node.get("id") or node.getparent().get("aria-label")
    if name and (node.get("href") or "").startswith("data:"):
        raw[name] = Image.open(io.BytesIO(base64.b64decode(node.get("href").split(",", 1)[1]))).convert("RGBA")
for i in 5,:
    for kind in ("solid", "crisp"):  # the crop holds a sliver of the next grove
        im = raw[f"{kind}-grove-{i}"]
        raw[f"{kind}-grove-{i}"] = im.crop((0, 0, round(im.width * .93), im.height))
edge = raw["Forest's Edge"]  # a speck of its neighbour above the tents
edge.paste((0, 0, 0, 0), (0, 0, edge.width, round(edge.height * .15)))
slug = lambda s: re.sub(r"[^a-z0-9]+", "_", s.lower().replace("'", "")).strip("_")


def peak(im, snow=False):
    """Paper behind a massif, so mountains standing in rows hide each other instead of tangling."""
    a = np.asarray(im.convert("RGBA")).astype(float)
    h, w = a.shape[:2]
    ink = a[..., 3] > 60
    top = np.where(ink.any(axis=0), ink.argmax(axis=0), h).astype(float)
    for _ in range(2): top = np.convolve(np.pad(top, 6, mode="edge"), np.ones(13) / 13, "valid")
    y = np.arange(h)[:, None]
    body = np.clip((y - top - 2) / 3, 0, 1) * np.clip((h * .74 - y) / (h * .34), 0, 1)
    body *= np.clip(np.minimum(np.arange(w), w - np.arange(w)) / (w * .06), 0, 1)
    shade = (1.08 - .3 * y / h)[..., None]
    paper = np.broadcast_to(a[..., :3][ink].mean(axis=0) * .5 + np.array([222, 202, 154]) * .5, (h, w, 3)) * shade
    if snow: paper = np.array([238, 240, 236]) * (1.04 - .2 * y / h)[..., None]
    al = a[..., 3:] / 255
    out = al + body[..., None] * (1 - al)
    rgb = (a[..., :3] * .8 * al + paper * body[..., None] * (1 - al)) / np.maximum(out, .001)
    return Image.fromarray(np.dstack([rgb, out * 255]).clip(0, 255).astype("uint8"), "RGBA")


def largest(im):
    """Drop specks of a neighbouring drawing at the edge of an Elwynn crop."""
    a = np.asarray(im).copy()
    cols = a[..., 3].max(axis=0) > 40
    x = len(cols) - 1
    while x > len(cols) * .8 and cols[x]: x -= 1
    gap = x
    while gap > len(cols) * .8 and not cols[gap]: gap -= 1
    if gap > len(cols) * .8 and x - gap > 5: a[:, gap + 2:, 3] = 0
    return Image.fromarray(a)


TREES = {  # tone: (body colours, ink, groves)
    "dark": ([(74, 98, 62), (84, 104, 66), (66, 90, 66)], (34, 42, 26), "1246"),
    "gold": ([(198, 160, 80), (184, 142, 70), (208, 174, 98)], (84, 54, 22), "1345"),
    "red": ([(168, 100, 66), (178, 116, 72), (154, 90, 62)], (74, 38, 24), "1346"),
    "violet": ([(116, 110, 134), (104, 104, 128), (130, 114, 134)], (50, 46, 62), "1345"),
    "teal": ([(82, 112, 104), (72, 102, 104), (92, 116, 100)], (30, 46, 46), "1256"),
    "jungle": ([(78, 118, 58), (68, 106, 52), (92, 126, 62)], (28, 44, 22), "134"),
    "blight": ([(150, 124, 70), (136, 110, 66), (124, 112, 70)], (66, 46, 26), "1346"),
    "steppe": ([(158, 150, 78), (146, 134, 72), (170, 150, 84)], (72, 60, 28), "146"),
}
for i in range(1, 7):
    im = largest(raw[f"solid-grove-{i}"]) if i == 5 else raw[f"solid-grove-{i}"]
    sprites[f"green_{i}"] = (im, 340, .86)
for tone, (colours, ink, which) in TREES.items():
    for n, i in enumerate(which):
        sprites[f"{tone}_{i}"] = (solid(largest(raw[f"crisp-grove-{i}"]), colours[n % len(colours)], ink), 320, .86)
for i in "26":  # snow lies on the upper side of the boughs
    im = solid(raw[f"crisp-grove-{i}"], (118, 138, 134), (46, 62, 66))
    a = np.asarray(im).astype(float).copy()
    lum = a[..., :3].mean(axis=2)
    lit = np.clip((lum - 84) / 30, 0, 1)[..., None] * (1 - .35 * np.linspace(0, 1, a.shape[0]))[:, None, None]
    a[..., :3] = a[..., :3] * (1 - lit) + np.array([240, 243, 240]) * lit
    sprites[f"snow_{i}"] = (Image.fromarray(a.clip(0, 255).astype("uint8"), "RGBA"), 320, .86)
INKS = ROOT / "tools/atlas/ink-assets"
pack = {p.stem: Image.open(p).convert("RGBA") for p in INKS.glob("*/*.webp")}
for name, tone, ink in (("gnarled", (84, 88, 62), (40, 38, 26)), ("gnarled_blight", (134, 112, 76), (62, 44, 28)),
                        ("gnarled_ash", (112, 96, 82), (50, 38, 32)), ("gnarled_violet", (110, 102, 118), (48, 42, 54))):
    sprites[name] = (solid(pack["gnarled-forest"], tone, ink, 11), 320, .86)
sprites["willows"] = (solid(pack["willows-and-reeds"], (104, 112, 76), (40, 44, 28)), 320, .82)
for ident in ("briars-and-deadwood", "coastal-cliffs", "dry-escarpment", "dry-grass-and-pebbles", "eroded-gully",
              "scrub-and-stubble", "wheat-and-hay", "windblown-coastal-scrub"):
    sprites[slug(ident)] = (pack[ident], 320, .75)
sprites["lantern"] = (pack["wayside-lantern"], 160, .95)
for ident in [f"terrain-base-{i}" for i in range(3, 7)] + [f"terrain-woodland-{i}" for i in range(4, 7)] + \
             [f"terrain-ground-{i}" for i in range(1, 6)] + [f"cliff-detail-{i}" for i in range(1, 7)] + \
             [f"woodland-fringe-{i}" for i in range(1, 7)]:
    sprites[slug(ident)] = (raw[ident], 300, .7)
sprites["massif_1"] = (raw["massif-north"], 1100, .62)
sprites["massif_2"] = (raw["massif-east"], 1100, .62)
for name, tint, amount in (("snow", (92, 104, 112), .8), ("red", (138, 66, 34), .6), ("ash", (58, 46, 42), .8)):
    for i in (1, 2):
        im = sprites[f"massif_{i}"][0]
        a = np.asarray(im).astype(float).copy()
        a[..., :3] = a[..., :3] * (1 - amount) + np.array(tint) * amount
        sprites[f"massif_{name}_{i}"] = (Image.fromarray(a.astype("uint8"), "RGBA"), 760, .62)
for name in [n for n in sprites if n.startswith("massif")]:
    im, _, anchor = sprites[name]
    sprites[name] = (peak(im, "snow" in name), 640, anchor)
# Places: thin paper behind the engraving keeps roads and trees from showing through.
places = {**{k: v for k, v in raw.items() if v.size == (512, 512)}, **{k[2:]: v for k, v in pack.items() if k.startswith("s_")}}
for name, im in places.items():
    im = largest(im)
    sprites["at_" + slug(name)] = (solid(im, (226, 208, 158), (70, 45, 24), 9, .8, False), 440, .8)
NATURE = {"palms", "jungle", "acacias", "cacti", "dunes", "bones", "mushrooms", "needles", "mesa", "crystals", "lava", "volcano", "hives", "drifts"}
for p in sorted(Path(sys.argv[1]).glob("*.png")):
    im = Image.open(p).convert("RGBA")
    if p.stem in NATURE:
        sprites[p.stem] = (sepia(im, .92 if p.stem == "lava" else .72), 340, .9)
    else:
        sprites["at_" + p.stem] = (sepia(im, .4), 1100 if p.stem.startswith("cap_") else 480, .88)
        if p.stem.startswith("cap_"): sprites["at_" + p.stem] = (sepia(im, .5), 820, .9)
for p in OVERRIDES.glob("*.*") if OVERRIDES.exists() else []:
    old = sprites[p.stem]
    sprites[p.stem] = (Image.open(p).convert("RGBA"), old[1], old[2])

ready = []
for name, (im, width, anchor) in sprites.items():
    box = im.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
    base = im.height * anchor
    im = im.crop(box)
    anchor = min(1, max(.4, (base - box[1]) / im.height))
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS)
    ready.append((name, im, round(anchor, 3)))
ready.sort(key=lambda s: -s[1].height)
sheets, index, shelf = [], {}, None
for name, im, anchor in ready:
    for k, (sheet, rows) in enumerate(sheets):
        row = next((r for r in rows if r[1] + im.width + 4 <= SHEET and im.height <= r[2]), None)
        if row is None:
            top = sum(r[2] + 4 for r in rows)
            if top + im.height > SHEET: continue
            row = [top, 0, im.height]; rows.append(row)
        break
    else:
        sheets.append((Image.new("RGBA", (SHEET, SHEET)), [[0, 0, im.height]]))
        k, sheet, row = len(sheets) - 1, sheets[-1][0], sheets[-1][1][0]
    sheet.paste(im, (row[1], row[0]))
    index[name] = [k, row[1], row[0], im.width, im.height, anchor]
    row[1] += im.width + 4
OUT.mkdir(parents=True, exist_ok=True)
for old in [*OUT.glob("sheet-*.webp"), *OUT.glob("far-*.webp")]: old.unlink()
for k, (sheet, rows) in enumerate(sheets):
    sheet = sheet.crop((0, 0, SHEET, min(SHEET, sum(r[2] + 4 for r in rows))))
    sheet.save(OUT / f"sheet-{k}.webp", quality=84, alpha_quality=88, method=6)
    # Quarter size: loaded first, drawn from when the map is seen from afar.
    far = Image.new("RGBA", (SHEET // 4, -(-sheet.height // 4)))
    whole = Image.new("RGBA", (SHEET, far.height * 4)); whole.paste(sheet)
    far = whole.resize(far.size, Image.Resampling.BOX)
    far.save(OUT / f"far-{k}.webp", quality=84, alpha_quality=88, method=6)
raw["paper-grain"].convert("RGB").resize((512, 512), Image.Resampling.LANCZOS).save(OUT / "paper.webp", quality=88)
(OUT / "sprites.json").write_text(json.dumps({"sheets": len(sheets), "sprites": dict(sorted(index.items()))}, separators=(",", ":")) + "\n")
print(len(index), "sprites,", len(sheets), "sheets,", round(sum(f.stat().st_size for f in OUT.iterdir()) / 1e6, 1), "MB")
