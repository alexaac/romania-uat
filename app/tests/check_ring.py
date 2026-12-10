"""Checks that the home map can derive every shared border from the app polygons (run from the repository root):
python3 app/tests/check_ring.py
The map has no border file of its own: it finds the shared border of two units as the edges their simplified polygons
have in common. That only works while the polygons stay coverage-simplified, so this check compares the pairs found
that way with the published adjacency table. Standard library only. Exits 1 on failure."""
import collections, csv, json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
fails = []


def check(name, ok, detail=""):
    print(("OK  " if ok else "FAIL"), name, detail)
    if not ok:
        fails.append(name)


def rings(geom):
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    for p in polys:
        yield from p


def km(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111.32


geo = json.loads((ROOT / "app/data/uat_geo.json").read_text())
uat = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/uat.csv", encoding="utf-8")))
adj = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/adjacency.csv", encoding="utf-8")))
codes = {r["siruta"] for r in uat}
owners = collections.defaultdict(set)
finite = True
for f in geo["features"]:
    s = f["properties"]["s"]
    for r in rings(f["geometry"]):
        for a, b in zip(r, r[1:]):
            if a == b:
                continue
            finite = finite and all(isinstance(v, (int, float)) and math.isfinite(v) for v in (*a, *b))
            owners[(tuple(a), tuple(b)) if tuple(a) < tuple(b) else (tuple(b), tuple(a))].add(s)
pair = collections.defaultdict(float)
edge_km = collections.defaultdict(float)
for key, ss in owners.items():
    if len(ss) == 2:
        a, b = sorted(ss, key=int)
        pair[(a, b)] += km(*key)
    elif len(ss) == 1:
        edge_km[next(iter(ss))] += km(*key)
lines = {(r["siruta_a"], r["siruta_b"]): float(r["border_km"]) for r in adj if r["contact"] == "line"}
points = {(r["siruta_a"], r["siruta_b"]) for r in adj if r["contact"] == "point"}
missing = [k for k in lines if k not in pair]
extra = [k for k in pair if k not in lines]
ratios = sorted(pair[k] / v for k, v in lines.items() if k in pair and v > 1)
bad_ratio = [(k, round(pair[k] / v, 2)) for k, v in lines.items() if k in pair and v > 1 and not 0.5 <= pair[k] / v <= 1.1]
with_line = {c for k in lines for c in k}
outer = sum(edge_km.values())

check("3,186 polygons, one per code of uat.csv", len(geo["features"]) == 3186 and {f["properties"]["s"] for f in geo["features"]} == codes)
check("every coordinate is a finite number", finite)
check("no edge has more than two owners", all(len(s) <= 2 for s in owners.values()))
check("every line pair of adjacency.csv has shared edges in the polygons", not missing, f"{len(lines) - len(missing):,} of {len(lines):,}; missing {missing[:5]}")
check("no pair of units shares an edge outside adjacency.csv", not extra, str(extra[:5]))
check("9,293 line pairs and 69 point pairs", len(lines) == 9293 and len(points) == 69, f"{len(lines)} / {len(points)}")
check("point-only pairs share no edge", not [k for k in points if k in pair])
# The simplified line is shorter than the official border (winding borders lose the most), so the map always shows
# the official border_km, never the length of the drawn line.
check("derived length / official border_km between 0.5 and 1.1 for borders over 1 km", not bad_ratio,
      f"median {ratios[len(ratios) // 2]:.3f}, min {ratios[0]:.3f}, max {ratios[-1]:.3f}, under 0.6: {sum(1 for x in ratios if x < 0.6)} {bad_ratio[:5]}")
check("every unit has at least one neighbor along a line", with_line == codes, str(sorted(codes - with_line)[:5]))
check("edges without a pair add up to the outline of the country (2,500 to 3,400 km after simplification)",
      2500 < outer < 3400, f"{outer:,.0f} km on {len(edge_km)} units")
sys.exit(1 if fails else 0)
