"""
Aerial terrain bake for the continent map (stage 1 of docs/systems/CONTINENT_TERRAIN.md).

Reads the world (public/data/worlds/continent-1.json) and bakes, for one area, the low-frequency
layers the terrain shader needs. Everything comes from the world data, so the picture always
matches the game: mountains, lakes, rivers, roads and towns are where the game says they are.

  height  -> eroded height field -> light.png (R hill shading, 0.5 = flat ground; G lake mask; B lake depth)
  masks   -> masks_a.png  R forest  G fields  B rock   A shore (sand / wet bank)
             scatter_a.png / scatter_b.png  the same masks in plain RGB for the CPU (tree and rock sprites)
             masks_b.png  R water   G area alpha (fade into the old painted map)  B meadow dryness  A height

Scale (Arek, 2026-12-09): one world unit ~ 55 m (Gate -> Goldshire ~ 10 km).
Only numpy + Pillow.

  python3 tools/terrain/bake.py [area id] [out dir]
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
AREA = sys.argv[1] if len(sys.argv) > 1 else "a_region_18"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "public/art/terrain/elwynn"
PPU = 2            # pixels per world unit in the bake (the shader adds the fine detail)
MARGIN = 90        # world units around the area
SEED = 18

world = json.loads((ROOT / "public/data/worlds/continent-1.json").read_text())
V = world["vertices"]
regions = {r["id"]: r for r in world["regions"]}
area_regions = [r for r in world["regions"] if r.get("area") == AREA]
rings = {r["id"]: [[V[v] for v in part] for part in r["parts"]] for r in world["regions"]}

xs = [p[0] for r in area_regions for ring in rings[r["id"]] for p in ring]
ys = [p[1] for r in area_regions for ring in rings[r["id"]] for p in ring]
X0, Y0 = math.floor(min(xs) - MARGIN), math.floor(min(ys) - MARGIN)
X1, Y1 = math.ceil(max(xs) + MARGIN), math.ceil(max(ys) + MARGIN)
W, H = (X1 - X0) * PPU, (Y1 - Y0) * PPU
print(f"{AREA}: bbox {X0},{Y0} .. {X1},{Y1}  ->  {W} x {H} px")
rng = np.random.default_rng(SEED)


def px(p):
    return ((p[0] - X0) * PPU, (p[1] - Y0) * PPU)


def canvas():
    return Image.new("L", (W, H), 0)


def to_arr(img):
    return np.asarray(img, dtype=np.float32) / 255.0


def poly_mask(polys, holes=()):
    img = canvas()
    d = ImageDraw.Draw(img)
    for ring in polys:
        if len(ring) >= 3:
            d.polygon([px(p) for p in ring], fill=255)
    for ring in holes:
        if len(ring) >= 3:
            d.polygon([px(p) for p in ring], fill=0)
    return to_arr(img)


def line_mask(lines, width_units):
    img = canvas()
    d = ImageDraw.Draw(img)
    for pts, w in lines:
        ww = max(1, round((w if w else width_units) * PPU))
        q = [px(p) for p in pts]
        d.line(q, fill=255, width=ww, joint="curve")
        r = ww / 2
        for x, y in (q[0], q[-1]):
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return to_arr(img)


def box_blur(a, r):
    """Separable box blur, radius r pixels (applied 3x ~ gaussian)."""
    r = int(max(1, r))
    for axis in (0, 1):
        c = np.cumsum(np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(2)], mode="edge"), axis=axis)
        if axis == 0:
            a = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
        else:
            a = (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)
    return a


def blur(a, units):
    r = max(1, int(units * PPU / 1.7))
    for _ in range(3):
        a = box_blur(a, r)
    return a


def fbm(scale_units, octaves=5, gain=0.5):
    """Value-noise fbm in [0,1], features about scale_units wide."""
    out = np.zeros((H, W), np.float32)
    amp, total, s = 1.0, 0.0, scale_units
    for _ in range(octaves):
        gw, gh = max(2, int(W / (s * PPU)) + 2), max(2, int(H / (s * PPU)) + 2)
        g = Image.fromarray(rng.random((gh, gw), dtype=np.float32), mode="F")
        out += amp * np.asarray(g.resize((W, H), Image.BICUBIC), np.float32)
        total += amp
        amp *= gain
        s /= 2
    return np.clip(out / total, 0, 1)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def river_width(w):
    """Rivers at the new scale: data widths (6-11 units = 330-600 m) are far too wide."""
    return max(1.4, w * 0.34)


feats = world.get("features", [])
inside = lambda f: any(X0 <= p[0] <= X1 and Y0 <= p[1] <= Y1 for p in f["points"])
feats = [f for f in feats if inside(f)]
mountains = [f for f in feats if f["kind"] == "mountains" and not f.get("width")]
ridges = [f for f in feats if f["kind"] == "ridge"]
lakes = [f for f in feats if f["kind"] == "lake" and not f.get("width")]
rivers = [f for f in feats if f["kind"] == "river" and f.get("width")]
roads = [r for r in world["roads"] if r.get("points") and r["kind"] in ("highway", "road", "track", "pass", "bridge")
         and any(X0 <= p[0] <= X1 and Y0 <= p[1] <= Y1 for p in r["points"])]
towns = [s for s in world["settlements"] if X0 <= s["pos"][0] <= X1 and Y0 <= s["pos"][1] <= Y1]
sketches = [s for s in world.get("sketches", []) if X0 <= s["pos"][0] <= X1 and Y0 <= s["pos"][1] <= Y1]

# ---- region-wide terrain kind, softly blended across borders -------------------------------------------------
KIND_FOREST = {"forest": 0.58, "jungle": 0.9, "hills": 0.45, "plains": 0.28, "farmland": 0.12, "marsh": 0.3,
               "barren": 0.05, "volcanic": 0.0, "mountains": 0.25, "peaks": 0.05}
KIND_DRY = {"farmland": 0.75, "plains": 0.35, "barren": 0.9, "hills": 0.3}
forest_density = np.zeros((H, W), np.float32)
dryness = np.zeros((H, W), np.float32)
hills = np.zeros((H, W), np.float32)
for r in world["regions"]:
    rr = rings[r["id"]]
    if not any(X0 - 50 <= p[0] <= X1 + 50 and Y0 - 50 <= p[1] <= Y1 + 50 for ring in rr for p in ring):
        continue
    m = poly_mask(rr)
    forest_density += m * KIND_FOREST.get(r["terrain"], 0.4)
    dryness += m * KIND_DRY.get(r["terrain"], 0.15)
    hills += m * (1.0 if r["terrain"] == "hills" else 0.25)
forest_density = blur(forest_density, 45)
dryness = blur(dryness, 60)
hills = blur(hills, 50)
area_mask = poly_mask([ring for r in area_regions for ring in rings[r["id"]]])

# ---- height ---------------------------------------------------------------------------------------------------
print("height...")
h = 0.06 * fbm(320, 4) + 0.07 * fbm(55, 5) + 0.025 * fbm(14, 4) + hills * 0.16 * fbm(110, 5)  # rolling hills everywhere
mnt = poly_mask([f["points"] for f in mountains], [hh for f in mountains for hh in f.get("holes", [])])
# Rivers run in valleys, never along a ridge: mountains fall back from every river by a few km.
mnt *= 1 - smoothstep(0.02, 0.25, blur(line_mask([(f["points"], river_width(f["width"])) for f in rivers], 2), 16))
mnt_soft = blur(mnt, 22)
core = blur(mnt, 40)
ridged = 1 - np.abs(fbm(45, 6, 0.55) * 2 - 1)
h += mnt_soft * (0.12 + 0.5 * core) + mnt_soft * core * 0.5 * ridged ** 2 + blur(mnt, 6) * 0.12 * ridged
rid = line_mask([(f["points"], 0) for f in ridges], 7)
h += blur(rid, 14) * 0.12 * (0.6 + 0.8 * fbm(25, 4))

water_lines = [(f["points"], river_width(f["width"])) for f in rivers]
river = line_mask(water_lines, 2)
lake = poly_mask([f["points"] for f in lakes], [hh for f in lakes for hh in f.get("holes", [])])
# Thin arms of a lake outline along a river (a river drawn as a lake tongue) are left to the river: open the
# mask there. Small ponds away from rivers stay.
opened = lake * (blur((blur(lake, 5) > 0.85).astype(np.float32), 5) > 0.1)
near_river = blur(river, 4) > 0.02
lake = np.where(near_river, opened, lake)
water = np.maximum(river, lake)
valley = blur(water, 28)
h -= 0.07 * valley + 0.03 * blur(water, 8)

# ---- hydraulic erosion (droplets) --------------------------------------------------------------------------------
print("erosion...")
def erode(hm, drops=160_000, steps=48, inertia=0.25, capacity=6.0, erode_k=0.12, deposit_k=0.15, evap=0.02, grav=4.0):
    hh, ww = hm.shape
    for batch in range(4):
        n = drops // 4
        x = rng.random(n) * (ww - 3) + 1
        y = rng.random(n) * (hh - 3) + 1
        dx = np.zeros(n); dy = np.zeros(n)
        vel = np.ones(n); wat = np.ones(n); sed = np.zeros(n)
        alive = np.ones(n, bool)
        for _ in range(steps):
            ix = x.astype(int); iy = y.astype(int)
            fx = x - ix; fy = y - iy
            h00 = hm[iy, ix]; h10 = hm[iy, ix + 1]; h01 = hm[iy + 1, ix]; h11 = hm[iy + 1, ix + 1]
            gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy
            gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
            hcur = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy
            dx = dx * inertia - gx * (1 - inertia)
            dy = dy * inertia - gy * (1 - inertia)
            ln = np.hypot(dx, dy) + 1e-9
            dx /= ln; dy /= ln
            nx = x + dx; ny = y + dy
            alive &= (nx > 1) & (nx < ww - 2) & (ny > 1) & (ny < hh - 2)
            nx = np.clip(nx, 1, ww - 2.01); ny = np.clip(ny, 1, hh - 2.01)
            jx = nx.astype(int); jy = ny.astype(int); gx2 = nx - jx; gy2 = ny - jy
            hnew = (hm[jy, jx] * (1 - gx2) * (1 - gy2) + hm[jy, jx + 1] * gx2 * (1 - gy2)
                    + hm[jy + 1, jx] * (1 - gx2) * gy2 + hm[jy + 1, jx + 1] * gx2 * gy2)
            dh = hnew - hcur
            cap = np.maximum(-dh, 0.0005) * vel * wat * capacity
            dep = np.where((sed > cap) | (dh > 0), np.where(dh > 0, np.minimum(dh, sed), (sed - cap) * deposit_k), 0.0)
            ero = np.where((sed <= cap) & (dh <= 0), np.minimum((cap - sed) * erode_k, -dh), 0.0)
            amount = (dep - ero) * alive
            sed = sed - amount
            for ox, oy, wgt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                np.add.at(hm, (iy + oy, ix + ox), amount * wgt)
            vel = np.sqrt(np.maximum(vel * vel - dh * grav, 0.01))
            wat *= 1 - evap
            x, y = nx, ny
        print(f"  batch {batch + 1}/4")
    return hm

scale = 40.0  # erosion works on a steeper copy of the field
h = erode(blur(h, 0.6).astype(np.float64) * scale) / scale
h = blur(h.astype(np.float32), 0.7)
# Lakes stay flat; rivers sit in their beds.
h = h * (1 - blur(lake, 3)) + blur(lake, 3) * np.minimum(h, np.percentile(h, 8))

# ---- slope of the bare ground (rock mask) ----------------------------------------------------------------------
cell_km = 0.055 / PPU
gx0 = np.gradient(h, axis=1) / cell_km * 4.0
gy0 = np.gradient(h, axis=0) / cell_km * 4.0
slope = 1 - 1 / np.sqrt(gx0 * gx0 + gy0 * gy0 + 1)

# ---- masks --------------------------------------------------------------------------------------------------------
print("masks...")
road = line_mask([(r["points"], 0) for r in roads], 3.2)
road_near = blur(road, 4)
TOWN_R = {"capital": 60, "village": 9, "farm": 7, "temple": 7, "watchtower": 5, "lumber": 8}
clear = np.zeros((H, W), np.float32)
farm = np.zeros((H, W), np.float32)
img_c, img_f = canvas(), canvas()
dc, df = ImageDraw.Draw(img_c), ImageDraw.Draw(img_f)
for s in towns:
    x, y = px(s["pos"])
    rc = TOWN_R.get(s["kind"], 14) * PPU
    dc.ellipse([x - rc, y - rc, x + rc, y + rc], fill=255)
    if s["kind"] in ("village", "farm", "capital", "temple", "watchtower"):
        rf = {"farm": 34, "village": 30}.get(s["kind"], 16) * PPU
        df.ellipse([x - rf, y - rf, x + rf, y + rf], fill=255)
for s in sketches:
    if s["kind"] in ("field", "vineyard"):
        x, y = px(s["pos"]); rf = s.get("size", 24) * PPU * 0.9
        df.ellipse([x - rf, y - rf, x + rf, y + rf], fill=255)
wob = fbm(18, 4)
clear = smoothstep(0.3, 0.6, blur(to_arr(img_c), 10) + 0.5 * (wob - 0.5))
near_towns = blur(to_arr(img_f), 40)
farm = smoothstep(0.46, 0.56, blur(to_arr(img_f), 26) + 0.75 * (fbm(16, 5) - 0.5) + 0.35 * blur(road, 5) * near_towns)

shore = np.clip(blur(water, 2.2) * 2.2 - water * 2.0, 0, 1)
rock = np.clip(mnt_soft * smoothstep(0.08, 0.32, slope + 0.25 * fbm(30, 4)) + smoothstep(0.35, 0.6, slope), 0, 1)
fields = np.clip(farm + dryness * 0.8 * smoothstep(0.55, 0.65, fbm(45, 5)), 0, 1)
fields *= (1 - water) * (1 - rock) * (1 - mnt_soft * 0.8)
# Forest: dense where the region is forest, broken by organic glades; never on water, rock, towns or roads.
n1, n2 = fbm(60, 5), fbm(14, 4)
forest = smoothstep(0.34, 0.66, forest_density + 0.55 * (n1 - 0.5) + 0.2 * (n2 - 0.5))
forest *= (1 - smoothstep(0.15, 0.6, clear * 1.6)) * (1 - smoothstep(0.25, 0.8, fields)) * (1 - blur(water, 3) * 1.4).clip(0, 1)
forest *= (1 - rock) * (1 - road_near * 0.9)
forest = np.clip(forest * (1 - mnt_soft * 0.45), 0, 1)
# Soft margins: the shader turns this ramp into a belt of thinning clumps.
forest = np.maximum(forest * 0.6 + blur(forest, 5) * 0.4, 0) * smoothstep(0.0, 0.2, blur(forest, 2))
# A river on the area's border gets our own land on both banks (a valley), not the painted map's cliff.
border_band = smoothstep(0.004, 0.025, blur(river, 22)) * (blur(area_mask, 30) > 0.08)
alpha = smoothstep(0.25, 0.75, blur(np.maximum(area_mask, border_band), 6))

# ---- light: ground + forest canopy (trees stand ~20 m above the meadow), hill shading and cast shadows ----------
print("light...")
canopy = blur(forest, 0.6) * 0.022 * (0.8 + 0.4 * fbm(6, 3))
hl = h + canopy
zx = np.gradient(hl, axis=1) / cell_km * 5.0   # vertical exaggeration
zy = np.gradient(hl, axis=0) / cell_km * 5.0
nz = 1 / np.sqrt(zx * zx + zy * zy + 1)
L = np.array([-0.55, -0.55, 0.63])            # from the north-west
L /= np.linalg.norm(L)
lam = (-zx * L[0] - zy * L[1] + L[2]) * nz
flat = L[2]
# Cast shadows: march towards the light; a higher point up-sun shades this one.
sun_tan = L[2] / np.hypot(L[0], L[1])
step_h = cell_km / 5.0 * sun_tan * 1.0          # height lost per pixel of distance (exaggerated units)
shadow = np.zeros_like(hl)
for k in range(1, 40):
    up = np.roll(hl, (k, k), (0, 1))            # the point k px to the north-west
    shadow = np.maximum(shadow, np.clip((up - hl - k * 1.4142 * step_h) * 60, 0, 1))
shadow = blur(shadow, 0.8)
cavity = hl - blur(hl, 5)
light = 0.5 + np.tanh((lam - flat) * 1.3) * 0.44 + np.clip(cavity * 22, -0.14, 0.08) - shadow * 0.22

# ---- write ----------------------------------------------------------------------------------------------------
OUT.mkdir(parents=True, exist_ok=True)
u8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
hn = (h - h.min()) / (h.max() - h.min() + 1e-9)
Image.fromarray(np.dstack([u8(forest), u8(fields), u8(rock), u8(shore)]), "RGBA").save(OUT / "masks_a.png", optimize=True)
Image.fromarray(np.dstack([u8(water), u8(alpha), u8(dryness), u8(hn)]), "RGBA").save(OUT / "masks_b.png", optimize=True)
# G: lake mask (rivers excluded, so a river can hand over at its mouth); B: lake depth, deepest far from shore.
depth = np.clip(blur(lake, 14) * lake - 0.5, 0, 0.5) * 2 * lake
depth = np.sqrt(np.clip(depth / max(depth.max(), 1e-6) * 1.6, 0, 1))
Image.fromarray(np.dstack([u8(light), u8(lake), u8(depth)]), "RGB").save(OUT / "light.png", optimize=True)
meta = {"area": AREA, "bbox": [X0, Y0, X1 - X0, Y1 - Y0], "px": [W, H], "ppu": PPU, "metersPerUnit": 55,
        "riverWidth": "max(1.4, width * 0.34)"}
# For the close-zoom sprites (AerialTrees.tsx), read on the CPU: plain RGB, so no browser premultiplies it away.
# scatter_a: R forest, G rock, B height; scatter_b: R area alpha, G water, B fields. Half resolution (1 px per unit).
def half(a):
    return a[: a.shape[0] // 2 * 2 : 2, : a.shape[1] // 2 * 2 : 2]
Image.fromarray(np.dstack([u8(half(forest)), u8(half(rock)), u8(half(hn))]), "RGB").save(OUT / "scatter_a.png", optimize=True)
Image.fromarray(np.dstack([u8(half(alpha)), u8(half(blur(water, 0.8))), u8(half(fields))]), "RGB").save(OUT / "scatter_b.png", optimize=True)
(OUT / "meta.json").write_text(json.dumps(meta, indent=1))
print("done", OUT)
