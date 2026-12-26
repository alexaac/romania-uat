"""Checks of reform_package.csv and reform_dispersion.csv (run from the repository root):
python3 app/tests/check_reform.py   Standard library only. Recomputes the counts independently from uat, population and
adjacency. Exits 1 on failure."""
import csv, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
fails = []


def check(name, ok, detail=""):
    print(("OK  " if ok else "FAIL"), name, detail)
    if not ok:
        fails.append(name)


def rd(p):
    return list(csv.DictReader(open(ROOT / p, encoding="utf-8")))


uat, pop, adj = rd("data/cc-by-4.0/uat.csv"), rd("data/cc-by-4.0/population.csv"), rd("data/cc-by-4.0/adjacency.csv")
rp, dp = rd("data/cc-by-4.0/reform_package.csv"), rd("data/cc-by-sa-4.0/reform_dispersion.csv")
P = {r["siruta"]: int(r["population"]) for r in pop if r["population"]}
lvl = {r["siruta"]: r["level"] for r in uat}
R = {r["siruta"]: r for r in rp}
check("reform_package: every UAT once, nothing else", len(rp) == 3186 and set(R) == set(lvl))
check("reform_package: codes are digit strings", all(c.isdigit() and not c.startswith("0") for c in R))
comm = {s for s, l in lvl.items() if l == "comuna"}
check("threshold_applies is 1 exactly for the 2,862 communes", {s for s, r in R.items() if r["threshold_applies"] == "1"} == comm and len(comm) == 2862)
check("non-communes: every threshold and reach value empty, reason given",
      all(not R[s][c] and R[s]["threshold_note"] for s in R if s not in comm for c in R[s] if c.startswith(("below_", "reach_"))))
for t in (1500, 2500, 3000):
    n = sum(1 for s in comm if P[s] < t)
    got = sum(1 for s in comm if R[s][f"below_{t}_domicile"] == "1")
    check(f"below {t} (domicile 2026): {n} communes", n == got and all(R[s][f"below_{t}_domicile"] in "01" for s in comm), str(n))
    check(f"below {t} (RPL 2021) empty while the source has no clear licence",
          all(R[s][f"below_{t}_rpl2021"] == "" for s in R) and all(r["pop_rpl_2021"] == "" for r in rp))
check("437 communes below 1,500 (domicile 2026)", sum(1 for s in comm if P[s] < 1500) == 437)
check("population matches population.csv", all(R[s]["pop_domicile_2026"] == str(P[s]) for s in R))
# neighbours: symmetric, same county, shared line
cty = {r["siruta"]: r["county"] for r in uat}
nb = {s: set(R[s]["neighbours_same_county"].split(";")) - {""} for s in R}
exp = {s: set() for s in R}
for r in adj:
    if r["same_county"] == "1" and r["contact"] == "line":
        exp[r["siruta_a"]].add(r["siruta_b"]); exp[r["siruta_b"]].add(r["siruta_a"])
check("neighbours equal the same-county line pairs of adjacency.csv", nb == exp)
check("neighbours symmetric", all(a in nb[b] for a in nb for b in nb[a]))
check("neighbours in the same county, count matches the list",
      all(cty[a] == cty[b] for a in nb for b in nb[a]) and all(int(R[s]["n_neighbours_same_county"]) == len(nb[s]) for s in R))
# reach
def reach(s, only):
    ns = [n for n in nb[s] if not only or lvl[n] == "comuna"]
    return int(P[s] + max((P[n] for n in ns), default=-10**9) >= 2500)
check("reach_2500 (domicile) recomputed, any neighbour", all(R[s]["reach_2500_domicile"] == str(reach(s, False)) for s in comm))
check("reach_2500 (domicile) recomputed, commune neighbours only", all(R[s]["reach_2500_commune_only_domicile"] == str(reach(s, True)) for s in comm))
check("reach_2500 commune-only implies reach_2500", all(R[s]["reach_2500_commune_only_domicile"] <= R[s]["reach_2500_domicile"] for s in comm))
check("booleans empty when the population is empty (RPL 2021: all)", all(R[s]["reach_2500_rpl2021"] == "" == R[s]["reach_2500_commune_only_rpl2021"] for s in R))
# dispersion
D = {r["siruta"]: r for r in dp}
check("dispersion: one row per commune", len(dp) == 2862 and set(D) == comm)
check("dispersion: values sane (mean <= max, counts consistent)",
      all((not r["max_km"]) or float(r["mean_km"]) <= float(r["max_km"]) for r in dp)
      and all(int(r["n_villages_over_5km"]) <= int(r["n_villages"]) for r in dp)
      and sum(int(r["n_ghost_excluded"]) for r in dp) == 117)
check("dispersion: empty statistics exactly where a commune has no inhabited village",
      all((int(r["n_villages"]) == 0) == (r["max_km"] == "") for r in dp))
meta = {f["file"]: f for f in json.loads((ROOT / "metadata.json").read_text())["files"]}
check("metadata.json lists the four new files with matching rows",
      all(f"data/{d}/{s}.{e}" in meta for d, s in (("cc-by-4.0", "reform_package"), ("cc-by-sa-4.0", "reform_dispersion")) for e in ("csv", "parquet"))
      and meta["data/cc-by-4.0/reform_package.csv"]["rows"] == 3186)
sys.exit(1 if fails else 0)
