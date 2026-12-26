"""Step 11: neutral derived columns per UAT for the discussion on commune size: population below 1,500 / 2,500 /
3,000, same-county neighbours, "can reach 2,500 with one neighbour", and the distance of the villages to the commune
seat. Only measurements; no recommendation.

  python 11_reform_package.py             build OUT_DIR/reform_package.csv and OUT_DIR/reform_dispersion.csv, run checks
  python 11_reform_package.py --publish   also copy them into data/ and add them to metadata.json (for a local
                                          edition; a full rebuild publishes them through 07_publish.py)

Inputs: uat, population, adjacency (OUT_DIR if built there, else the published data/cc-by-4.0), and
RAW_DIR/ro_localitati_punct.gpkg (geo-spatial.org, state 2020-12-31, treated as CC BY-SA 4.0, see
docs/SOURCES-AND-LICENSES.md) for the dispersion table.

Definitions
- Thresholds apply to communes only (SIRUTA TIP 3). Towns, municipalities and the six Bucharest sectors get empty
  values and a reason in `threshold_note`. Bucharest as a whole (179132) is not a UAT row of uat.csv and has no row.
- "below N" is strict: population < N. Empty (not 0) when the population is empty.
- Two definitions: domicile on 1 January 2026 (population.csv) and resident population of the 2021 census (RPL 2021).
  RPL 2021 is left empty: the INS tables on recensamantromania.ro state no licence. If
  pipeline/reference/rpl2021_resident_population.csv (siruta,population) is added after the licence is confirmed,
  it is used as it is.
- Neighbours: pairs of adjacency.csv with contact = line (a shared border line) and same_county = 1. The 69 pairs
  that only touch at a point are not counted. Pairs through an exclave are counted (they share a line).
- reach_2500_<def>: own population + the population of the largest same-county neighbour >= 2,500, any neighbour
  type. reach_2500_commune_only_<def>: the same with neighbours that are communes. 1 / 0 / empty; empty if the own
  population is empty, or if a neighbour population is empty and the answer could depend on it. A commune with no
  same-county neighbour gets 0.
- Dispersion: straight-line distance in EPSG:3844 from every inhabited village (SIRUTA locality type 23) of a commune
  to the seat locality (type 22). The 117 villages flagged ghost are excluded and counted. Not a travel time."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, hashlib, shutil
import numpy as np, pandas as pd, geopandas as gpd
import common as C

THR = (1500, 2500, 3000)
DEFS = ("domicile", "rpl2021")


def read(stem):
    p = C.OUT / f"{stem}.csv"
    p = p if p.exists() else C.DATA / "cc-by-4.0" / f"{stem}.csv"
    return pd.read_csv(p, dtype={c: "string" for c in ("siruta", "siruta_a", "siruta_b", "tip_siruta")})


uat = read("uat")
pop = read("population")
adj = read("adjacency")
u = uat[["siruta", "name", "county", "level"]].copy()
u["threshold_applies"] = (uat.tip_siruta == "3").astype(int)
note = {"municipiu resedinta de judet": "not a commune (county seat municipality)", "municipiu": "not a commune (municipality)",
        "oras": "not a commune (town)", "sector": "not a commune (Bucharest sector)"}
u["threshold_note"] = u.level.map(note).fillna("")

p26 = pop[pop.siruta.isin(set(u.siruta))].set_index("siruta").population
u["pop_domicile_2026"] = u.siruta.map(p26).astype("Int64")
rpl_file = C.REF / "rpl2021_resident_population.csv"
if rpl_file.exists():
    r = pd.read_csv(rpl_file, dtype={"siruta": "string"}).set_index("siruta").population
    u["pop_rpl_2021"] = u.siruta.map(r).astype("Int64")
else:
    u["pop_rpl_2021"] = pd.array([pd.NA] * len(u), dtype="Int64")
popcol = {"domicile": "pop_domicile_2026", "rpl2021": "pop_rpl_2021"}

# neighbours: same county, shared line
a = adj[(adj.same_county.astype(int) == 1) & (adj.contact == "line")]
nb = {s: [] for s in u.siruta}
for x, y in zip(a.siruta_a, a.siruta_b):
    nb[x].append(y)
    nb[y].append(x)
u["n_neighbours_same_county"] = u.siruta.map(lambda s: len(nb[s])).astype(int)
u["neighbours_same_county"] = u.siruta.map(lambda s: ";".join(sorted(nb[s], key=int)))

lvl = dict(zip(u.siruta, u.level))
for d in DEFS:
    pc = popcol[d]
    P = dict(zip(u.siruta, u[pc]))
    ap = dict(zip(u.siruta, u.threshold_applies))
    for t in THR:
        u[f"below_{t}_{d}"] = [pd.NA if not ap[s] or pd.isna(P[s]) else int(P[s] < t) for s in u.siruta]
    for only, col in ((False, f"reach_2500_{d}"), (True, f"reach_2500_commune_only_{d}")):
        out = []
        for s in u.siruta:
            if not ap[s] or pd.isna(P[s]):
                out.append(pd.NA); continue
            ns = [n for n in nb[s] if not only or lvl[n] == "comuna"]
            known = [P[n] for n in ns if not pd.isna(P[n])]
            unknown = len(ns) - len(known)
            best = max(known) if known else None
            if best is not None and P[s] + best >= 2500:
                out.append(1)
            elif unknown:
                out.append(pd.NA)
            else:
                out.append(0)
        u[col] = out
cols = ["siruta", "name", "county", "level", "threshold_applies", "threshold_note", "pop_domicile_2026", "pop_rpl_2021"]
cols += [f"below_{t}_{d}" for d in DEFS for t in THR] + ["n_neighbours_same_county", "neighbours_same_county"]
cols += [f"reach_2500_{d}" for d in DEFS] + [f"reach_2500_commune_only_{d}" for d in DEFS]
u = u[cols]
for c in cols:
    if c.startswith(("below_", "reach_")) or c.startswith("pop_"):
        u[c] = u[c].astype("Int64")
u.to_csv(C.OUT / "reform_package.csv", index=False)

# dispersion: villages -> commune seat (straight line)
g = gpd.read_file(C.RAW / "ro_localitati_punct.gpkg")
g["sup"] = g.supCode.astype(int).astype(str)
g["t"] = g["type"].astype(int)
g["x"], g["y"] = g.geometry.x, g.geometry.y
communes = set(u[u.threshold_applies == 1].siruta)
g = g[g.sup.isin(communes)]
rows = []
seat = g[g.t == 22].set_index("sup")
assert seat.index.is_unique and set(seat.index) == communes, "every commune needs exactly one seat locality"
for s in sorted(communes, key=int):
    v = g[(g.sup == s) & (g.t == 23)]
    ghost = int((v.ghost == 1).sum())
    v = v[v.ghost != 1]
    d = np.hypot(v.x - seat.loc[s, "x"], v.y - seat.loc[s, "y"]) / 1000
    rows.append(dict(siruta=s, seat_locality_siruta=str(int(seat.loc[s, "natCode"])), n_villages=len(v), n_ghost_excluded=ghost,
                     mean_km=round(d.mean(), 2) if len(d) else None, median_km=round(d.median(), 2) if len(d) else None,
                     max_km=round(d.max(), 2) if len(d) else None, n_villages_over_5km=int((d > 5).sum()),
                     distance_type="straight_line", localities_state="2020-12-31"))
disp = pd.DataFrame(rows)
disp.to_csv(C.OUT / "reform_dispersion.csv", index=False)
print("reform_package.csv", len(u), "rows; reform_dispersion.csv", len(disp), "rows")
for d in DEFS:
    c = u[u.threshold_applies == 1]
    print(d, {t: int(c[f"below_{t}_{d}"].sum()) if c[f"below_{t}_{d}"].notna().any() else None for t in THR})

if "--publish" in sys.argv:
    meta = json.loads((C.ROOT / "metadata.json").read_text())
    spec = {"reform_package": ("cc-by-4.0", "CC BY 4.0", "derived from uat, population (INS TEMPO POP107D) and adjacency (ANCPI + INS SIRUTA); RPL 2021 columns empty, no clear licence"),
            "reform_dispersion": ("cc-by-sa-4.0", "CC BY-SA 4.0", "geo-spatial.org ro_localitati_punct (state 2020-12-31) + INS SIRUTA, straight-line distances")}
    meta["files"] = [f for f in meta["files"] if not f["file"].rsplit("/", 1)[-1].startswith(tuple(spec))]
    for stem, (folder, lic, prov) in spec.items():
        df = pd.read_csv(C.OUT / f"{stem}.csv", dtype={c: "string" for c in ("siruta", "seat_locality_siruta")} | {c: "Int64" for c in u.columns if c.startswith(("below_", "reach_", "pop_", "n_"))}
                         | ({"n_villages": "Int64", "n_ghost_excluded": "Int64", "n_villages_over_5km": "Int64"} if stem == "reform_dispersion" else {}))
        for suf in (".csv", ".parquet"):
            dest = C.DATA / folder / (stem + suf)
            if suf == ".csv":
                shutil.copyfile(C.OUT / f"{stem}.csv", dest)
            else:
                df.to_parquet(dest, index=False)
            sha = hashlib.sha256(dest.read_bytes()).hexdigest()
            meta["files"].append(dict(file=f"data/{folder}/{dest.name}", licence=lic, provenance=prov, bytes=dest.stat().st_size,
                                      sha256=sha, rows=len(df), columns=list(df.columns)))
    C.write_json(C.ROOT / "metadata.json", meta)
    print("published into data/ and metadata.json")
