#!/usr/bin/env python3
"""Works out where ships moor at each sea port and which bays have to be cut for towns lying off the coast.

Writes public/data/content/naval.json (harbors only; the rest of the file is kept) and the "inlets" of
public/data/worlds/azeroth.json. Run again after moving a port: python3 scripts/naval/harbors.py
"""
import json, math, random
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "public/data"
PORTS = {
    "continent-1": {
        "s_stormwind": 2, "s_westfall_lighthouse": 1, "s_suns_reach_harbor": 1, "s_sunsail_anchorage": 2,
        "s_north_coast": 1, "s_southshore": 1, "s_revantusk_village": 1, "s_faldirs_cove": 1, "s_keel_harbor": 1,
        "s_merchant_quays": 1, "s_highbank": 1, "s_dragonmaw_port": 1, "s_menethil_harbor": 2, "s_rustberg_village": 1,
        "s_wellson_shipyard": 1, "s_bogpaddle": 1, "s_shattershore": 1, "s_surwich": 1, "s_gromgol": 1,
        "s_booty_bay": 2, "s_southwatch": 1,
    },
    "kalimdor": {
        "s_ruttheran_village": 1, "s_valaars_berth": 1, "s_auberdine": 2, "s_zoram_strand": 1, "s_bay_of_storms": 1,
        "s_echo_isles": 1, "s_ratchet": 2, "s_theramore_isle": 2, "s_tidefury_cove": 1, "s_feathermoon_stronghold": 1,
        "s_shadowprey_village": 1, "s_steamwheedle_port": 2, "s_lost_rigger_cove": 1,
        "s_dranoshar_yards": 2,
    },
}
# The strait between Durotar and the southern Barrens: Ratchet and the Merchant Coast lie on it.
STRAIT = {"id": "bay_ratchet", "kind": "sea", "name": "Ratchet Bay", "points": [
    [3850, 4330], [3700, 4262], [3610, 4228], [3535, 4172], [3440, 4066], [3330, 4010], [3240, 3966], [3168, 3920],
    [3110, 3850], [3060, 3770], [2990, 3716], [2948, 3690], [2946, 3664], [2985, 3640], [3040, 3622], [3105, 3600],
    [3160, 3622], [3196, 3690], [3216, 3770], [3262, 3848], [3330, 3908], [3420, 3962], [3500, 4030], [3580, 4120],
    [3660, 4176], [3760, 4212], [3870, 4215]]}
# Docks set by hand, from the town: Stormwind moors at its harbour district, well west of the keep.
DOCKS = {"s_stormwind": [-218.1, -28.5]}
FAR = 100  # a town farther than this from the open sea gets a bay

def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    q = (a[0] + dx * t, a[1] + dy * t)
    return math.dist(p, q), q

def on_land(p, rings):
    def inside(ring):
        hit = False
        for i, a in enumerate(ring):
            b = ring[i - 1]
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: hit = not hit
        return hit
    return any(inside(r) for r in rings)

def mooring(town, d, q, rings):
    """Water just off the nearest shore, or the nearest water around a town that stands on the shore line."""
    k = (d + 12) / d if d > 5 else 0
    first = (town[0] + (q[0] - town[0]) * k, town[1] + (q[1] - town[1]) * k)
    tries = [first] if k else []
    for reach in range(int(d) + 14, int(d) + 80, 6):
        tries += [(town[0] + math.cos(a * math.pi / 12) * reach, town[1] + math.sin(a * math.pi / 12) * reach) for a in range(24)]
    p = next(p for p in tries if not on_land(p, rings))
    return [round(p[0] - town[0], 1), round(p[1] - town[1], 1)]

def crosses(a, b, c, d):
    o = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0

def bay(town, shore, rnd):
    """A bay narrowing from the open sea to just before the town."""
    L = math.dist(town, shore)
    ux, uy = (shore[0] - town[0]) / L, (shore[1] - town[1]) / L
    left, right, steps = [], [], 7
    for i in range(steps + 1):
        t = i / steps
        along = 26 + (L + 45 - 26) * t
        for side, out in ((1, left), (-1, right)):
            half = (15 + (26 + L * .16) * t ** 1.3) * (0.82 + rnd.random() * .36)
            out.append([round(town[0] + ux * along - uy * half * side, 1), round(town[1] + uy * along + ux * half * side, 1)])
    tip = [round(town[0] + ux * 17, 1), round(town[1] + uy * 17, 1)]
    return [tip] + left + right[::-1], [ux * 34, uy * 34]

naval = json.loads((ROOT / "content/naval.json").read_text())
world = json.loads((ROOT / "worlds/azeroth.json").read_text())
harbors, inlets = {}, {}
for wid, ports in PORTS.items():
    w = json.loads((ROOT / f"worlds/{wid}.json").read_text())
    V, places = w["vertices"], {s["id"]: s for s in w["settlements"]}
    use = Counter()
    for r in w["regions"]:
        for ring in r["parts"]:
            for i, v in enumerate(ring):
                use[tuple(sorted((v, ring[(i + 1) % len(ring)])))] += 1
    coast = [(V[a], V[b]) for (a, b), n in use.items() if n == 1]
    rings = [[V[v] for v in ring] for r in w["regions"] for ring in r["parts"]]
    roads = [(a, b) for r in w["roads"] if r["kind"] != "sea" for a, b in zip(r["points"], r["points"][1:])]
    inlets[wid] = []
    for sid, size in ports.items():
        town = places[sid]["pos"]
        if sid == "s_ratchet":
            inlets[wid].append(STRAIT)
            harbors[sid] = {"size": size, "dock": [62, 6]}
            continue
        if sid in DOCKS:
            harbors[sid] = {"size": size, "dock": DOCKS[sid]}
            continue
        near = sorted((*seg_dist(town, a, b),) for a, b in coast)
        d, q = near[0]
        if d <= FAR:
            harbors[sid] = {"size": size, "dock": mooring(town, d, q, rings)}
            continue
        # The nearest shore a bay can reach without cutting a road or drowning a neighbour.
        for d, q in near:
            if any(crosses(town, q, a, b) for a, b in roads if math.dist(town, a) > 3 and math.dist(town, b) > 3): continue
            if any(o != sid and seg_dist(s["pos"], town, q)[0] < 60 for o, s in places.items()): continue
            break
        else:
            raise SystemExit(f"no shore for {sid}")
        points, dock = bay(town, q, random.Random(sid))
        inlets[wid].append({"id": f"bay_{sid[2:]}", "kind": "sea", "points": points})
        harbors[sid] = {"size": size, "dock": [round(v, 1) for v in dock]}
        print(f"{sid}: bay {d:.0f} long")
naval["harbors"] = harbors
world["inlets"] = inlets
def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
dump(ROOT / "content/naval.json", naval)
dump(ROOT / "worlds/azeroth.json", world)
