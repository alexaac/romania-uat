"""Step 1: adjacency graph of all UATs, derived from the ANCPI 2026-07-09 polygons + SIRUTA.
CC BY 4.0 outputs (ANCPI + SIRUTA only): uat.csv, adjacency.csv, shared_borders_cluj.geojson.
CC BY-SA 4.0 outputs (use the geo-spatial.org boundary line): border_status.csv, missing_in_gso_line.csv,
gso_segments_cluj.geojson. All written to OUT_DIR. Intermediate files: WORK_DIR/uat.gpkg, WORK_DIR/qa_adjacency.json"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import collections, json
import numpy as np, pandas as pd, geopandas as gpd, shapely
from libpysal.weights import Rook, Queen
import common as C

src = C.sources()
g = C.uats()
assert len(g) == 3186 and g.siruta.is_unique
g["geometry"] = g.geometry.make_valid()
g["area_km2"] = (g.area / 1e6).round(3)
g["n_parts"] = g.geometry.apply(lambda x: len(x.geoms) if x.geom_type == "MultiPolygon" else 1)
g.to_file(C.WORK / "uat.gpkg", layer="uat", driver="GPKG")
ucols = ["siruta", "natcode", "gisco_id", "name", "name_siruta", "name_1", "county", "county_code", "county_siruta",
         "siruta_parent", "level", "tip_siruta", "ancpi_level", "area_km2", "n_parts", "ancpi_version"]
g[ucols].rename(columns={"name_1": "name_ancpi"}).sort_values("siruta", key=lambda x: x.astype(int)).to_csv(
    C.OUT / "uat.csv", index=False)

wr = Rook.from_dataframe(g, use_index=False)
wq = Queen.from_dataframe(g, use_index=False)
# reduce every UAT to its largest part: pairs that disappear exist only through exclaves
m = g.copy()
m["geometry"] = g.geometry.apply(lambda x: max(x.geoms, key=lambda p: p.area) if x.geom_type == "MultiPolygon" else x)
wm = Queen.from_dataframe(m, use_index=False)

def edges(w):
    return {(min(i, j), max(i, j)) for i, nb in w.neighbors.items() for j in nb}

E_r, E_q, E_m = edges(wr), edges(wq), edges(wm)
bnd = g.geometry.boundary
rows = []
for i, j in sorted(E_q):
    a, b = g.siruta[i], g.siruta[j]
    if int(a) > int(b):
        a, b, i, j = b, a, j, i
    L = shapely.intersection(bnd[i], bnd[j]).length if (min(i, j), max(i, j)) in E_r else 0.0
    rows.append(dict(siruta_a=a, siruta_b=b, name_a=g.name[i], name_b=g.name[j],
                     county_a=g.county[i], county_b=g.county[j],
                     same_county=int(g.county_code[i] == g.county_code[j]),
                     contact="line" if (min(i, j), max(i, j)) in E_r else "point",
                     border_km=round(L / 1000, 3),
                     via_exclave=int((min(i, j), max(i, j)) not in E_m)))
adj = pd.DataFrame(rows)
adj["year"] = int(C.ANCPI_VERSION[:4])
adj["source_version"] = f"ANCPI AU {C.ANCPI_VERSION}; SIRUTA S1 2026"
core_cols = ["siruta_a", "siruta_b", "name_a", "name_b", "county_a", "county_b", "same_county", "contact", "border_km",
             "via_exclave", "year", "source_version"]
adj = adj.sort_values(["siruta_a", "siruta_b"], key=lambda s: s.astype(int)).reset_index(drop=True)
adj[core_cols].to_csv(C.OUT / "adjacency.csv", index=False)

# border status from the geo-spatial.org boundary line (ANCPI topology)
ln = gpd.read_file(C.RAW / "ro_admin_lau_line.gpkg").to_crs(C.CRS_WORK)
ln["l"] = pd.to_numeric(ln.leftId, errors="coerce").fillna(0).astype(int)
ln["r"] = pd.to_numeric(ln.rightId, errors="coerce").fillna(0).astype(int)
ln["len_km"] = ln.length / 1000
inner = ln[(ln.l > 0) & (ln.r > 0)].copy()
inner["a"] = inner[["l", "r"]].min(axis=1).astype(str)
inner["b"] = inner[["l", "r"]].max(axis=1).astype(str)
agg = inner.groupby(["a", "b"]).apply(lambda d: pd.Series(dict(
    gso_segments=len(d), gso_km=d.len_km.sum(),
    notagreed_km=d.loc[d.legalStat == "notAgreed", "len_km"].sum(),
    n_agreed=(d.legalStat == "agreed").sum(), n_not=(d.legalStat == "notAgreed").sum())), include_groups=False).reset_index()
agg["border_status"] = np.where(agg.n_not == 0, "agreed", np.where(agg.n_agreed == 0, "notAgreed", "mixed"))
adj = adj.merge(agg[["a", "b", "gso_segments", "gso_km", "notagreed_km", "border_status"]],
                left_on=["siruta_a", "siruta_b"], right_on=["a", "b"], how="left").drop(columns=["a", "b"])
adj["in_gso_line"] = adj.border_status.notna().astype(int)
adj["border_status"] = adj.border_status.fillna("")
for c in ("gso_km", "notagreed_km"):
    adj[c] = adj[c].round(3)
adj["gso_segments"] = adj.gso_segments.fillna(0).astype(int)
# border changed between the status topology (2025-03-24) and the current polygons: the status may be outdated.
# A pair is flagged if it is new, changed contact type or changed border_km by more than 50 m.
if C.has_prev_edition():
    prev = pd.read_csv(C.PREV_OUT / "adjacency.csv", dtype={"siruta_a": str, "siruta_b": str})
    pk = dict(zip(zip(prev.siruta_a, prev.siruta_b), zip(prev.contact, prev.border_km)))
    adj["geometry_changed_since_status"] = [
        int((a, b) not in pk or pk[(a, b)][0] != c or abs(pk[(a, b)][1] - k) > 0.05)
        for a, b, c, k in zip(adj.siruta_a, adj.siruta_b, adj.contact, adj.border_km)]
else:  # same rule, read from the published edition diff (change labels are the Romanian values used in the data)
    ch = pd.read_csv(C.published("adjacency_changes.csv"), dtype={"siruta_a": str, "siruta_b": str})
    flagged = set(zip(*[ch[ch.change.str.contains("pereche noua|contact |border_km", regex=True)][k]
                        for k in ("siruta_a", "siruta_b")]))
    adj["geometry_changed_since_status"] = [int((a, b) in flagged) for a, b in zip(adj.siruta_a, adj.siruta_b)]
# the value below is kept as published in the 2026-07-09 edition ("prin" = "through")
adj["status_version"] = (f"ANCPI {C.GSO_LINE_VERSION} prin geo-spatial.org ro_admin_lau_line "
                         f"(Last-Modified {src['gso_lau_line'].get('last_modified', '')})")
bs_cols = ["siruta_a", "siruta_b", "contact", "border_status", "notagreed_km", "gso_km", "gso_segments", "in_gso_line",
           "geometry_changed_since_status", "status_version"]
adj[bs_cols].to_csv(C.OUT / "border_status.csv", index=False)

# pairs in the line that are not neighbors in the current polygons (expected: only the pairs removed in ANCPI 2026)
pairs_adj = set(zip(adj.siruta_a, adj.siruta_b))
gso_not_in_rook = [p for p in zip(agg.a, agg.b) if p not in pairs_adj]
missing = adj[(adj.contact == "line") & (adj.in_gso_line == 0)][
    ["siruta_a", "siruta_b", "name_a", "name_b", "county_a", "county_b", "border_km", "via_exclave"]].sort_values("border_km", ascending=False)
missing.to_csv(C.OUT / "missing_in_gso_line.csv", index=False)

# Cluj: shared borders (ANCPI geometry) + geo-spatial.org segments with legalStat
cj = set(g.siruta[g.county_code == C.CLUJ_JUD])
idx = dict(zip(g.siruta, g.index))
geo = []
for r in adj[(adj.siruta_a.isin(cj)) | (adj.siruta_b.isin(cj))].itertuples():
    i, j = idx[r.siruta_a], idx[r.siruta_b]
    geo.append(dict(siruta_a=r.siruta_a, siruta_b=r.siruta_b, natcode_a=r.siruta_a, natcode_b=r.siruta_b,
                    name_a=r.name_a, name_b=r.name_b,
                    both_in_cluj=int(r.siruta_a in cj and r.siruta_b in cj), contact=r.contact,
                    border_km=r.border_km, via_exclave=r.via_exclave, geometry=shapely.intersection(bnd[i], bnd[j])))
gb = gpd.GeoDataFrame(geo, crs=C.CRS_WORK).to_crs(4326)
gb.to_file(C.OUT / "shared_borders_cluj.geojson", driver="GeoJSON")
segc = inner[inner.a.isin(cj) | inner.b.isin(cj)].copy()
nm = dict(zip(g.siruta, g.name))
segc["name_a"], segc["name_b"] = segc.a.map(nm), segc.b.map(nm)
segc = segc.rename(columns={"a": "siruta_a", "b": "siruta_b", "legalStat": "legal_stat"})
segc["len_km"] = segc.len_km.round(3)
segc[["siruta_a", "siruta_b", "name_a", "name_b", "legal_stat", "len_km", "geometry"]].to_crs(4326).to_file(
    C.OUT / "gso_segments_cluj.geojson", driver="GeoJSON")

# QA
deg = collections.Counter()
for r in adj.itertuples():
    deg[r.siruta_a] += 1; deg[r.siruta_b] += 1
cjadj = adj[adj.siruta_a.isin(cj) & adj.siruta_b.isin(cj)]
s = C.siruta()
qa = dict(
    n_uat=len(g), siruta_set_equal=set(g.siruta) == set(s[s.TIP.isin(C.UAT_TIP)].SIRUTA),
    invalid_geom=int((~g.is_valid).sum()), area_total_km2=round(g.area_km2.sum(), 1),
    rook_pairs=len(E_r), queen_pairs=len(E_q), point_only=len(E_q) - len(E_r),
    islands_rook=len(wr.islands), islands_queen=len(wq.islands),
    rook_symmetric=all(i in wr.neighbors[j] for i, nb in wr.neighbors.items() for j in nb),
    via_exclave=int(adj.via_exclave.sum()),
    degree_min=min(deg.values()), degree_max=max(deg.values()),
    zero_length_line_pairs=int(((adj.contact == "line") & (adj.border_km <= 0)).sum()),
    border_km_min=float(adj[adj.contact == "line"].border_km.min()),
    border_km_median=float(adj[adj.contact == "line"].border_km.median()),
    lines_segments=len(ln), lines_inner_pairs=len(agg), lines_frontier_segments=int(((ln.l == 0) | (ln.r == 0)).sum()),
    lines_notagreed_segments=int((ln.legalStat == "notAgreed").sum()),
    lines_notagreed_km=round(float(ln.loc[ln.legalStat == "notAgreed", "len_km"].sum()), 1),
    gso_pairs_not_in_polygons=len(gso_not_in_rook),
    gso_pairs_not_in_polygons_list=[list(p) for p in sorted(gso_not_in_rook)],
    point_but_line_in_gso=[[r.siruta_a, r.siruta_b, r.name_a, r.name_b, r.county_a, float(r.gso_km)]
                           for r in adj[(adj.contact == "point") & (adj.in_gso_line == 1)].itertuples()],
    ancpi_versions=sorted(set(g.ancpi_version.str[:8])), missing_in_gso_line=len(missing),
    status_counts=adj[adj.contact == "line"].border_status.replace("", "(missing)").value_counts().to_dict(),
    cluj_uat=len(cj), cluj_internal_pairs_rook=int((cjadj.contact == "line").sum()),
    cluj_internal_pairs_queen=len(cjadj),
    cluj_pairs_with_outside=int(len(gb) - gb.both_in_cluj.sum()),
    cluj_napoca_neighbours=sorted(set(adj[adj.siruta_a == C.CLUJ_NAPOCA].name_b) | set(adj[adj.siruta_b == C.CLUJ_NAPOCA].name_a)),
    cluj_notagreed_segments=int((segc.legal_stat == "notAgreed").sum()),
    cluj_notagreed_km=round(float(segc.loc[segc.legal_stat == "notAgreed", "len_km"].sum()), 1),
)
C.write_json(C.WORK / "qa_adjacency.json", qa)
print(json.dumps(qa, indent=1, ensure_ascii=False))
