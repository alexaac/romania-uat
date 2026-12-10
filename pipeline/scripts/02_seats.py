"""Step 2: UAT seats as points (whole country).
Sources: SIRUTA S1 2026 (which locality is the seat), OSM place nodes with siruta:code (ODbL),
geo-spatial.org ro_localitati_punct points (2020), manual town hall references (reference/seats_manual.csv).
Order of sources for the point: OSM node with the siruta:code of the seat -> OSM place node with the same name inside
the UAT polygon (unique) -> OSM node with the siruta:code of the UAT inside the polygon -> OSM town hall building
(reference/seats_manual.csv) -> geo-spatial.org point (only if nothing exists in OSM; its coordinates never enter the
ODbL file). Outputs: OUT_DIR/seats.csv (ODbL, OSM coordinates only), OUT_DIR/seats_gso_checks.csv (checks and
dispersion computed with the geo-spatial.org points: CC BY-SA 4.0 + ODbL, not published), WORK_DIR/seats.gpkg,
WORK_DIR/qa_seats.json"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, re, subprocess, unicodedata
import numpy as np, pandas as pd, geopandas as gpd, osmium
from shapely.geometry import shape, Point
import common as C

FLAG_KM = 2.0  # check threshold between OSM and geo-spatial.org

# 1. OSM extracts (idempotent)
pbf = C.RAW / "romania-latest.osm.pbf"
pl, th = C.WORK / "places.osm.pbf", C.WORK / "townhall.osm.pbf"
if not pl.exists():
    subprocess.run(["osmium", "tags-filter", "-O", "-o", pl, pbf, "n/place", "n/siruta:code"], check=True)
if not th.exists():
    subprocess.run(["osmium", "tags-filter", "-O", "-o", th, pbf, "nwr/amenity=townhall"], check=True)
    subprocess.run(["osmium", "export", "-O", "-f", "geojsonseq", "-a", "type,id", "-o", C.WORK / "townhall.geojsonseq", th], check=True)

osm = []
for n in osmium.FileProcessor(str(pl)).with_filter(osmium.filter.KeyFilter("siruta:code")):
    if n.is_node():
        osm.append(dict(code=n.tags["siruta:code"].strip(), osm_id=n.id, osm_place=n.tags.get("place", ""),
                        osm_name=n.tags.get("name", ""), lon=n.location.lon, lat=n.location.lat))
osm = pd.DataFrame(osm)
named = []
for n in osmium.FileProcessor(str(pl)).with_filter(osmium.filter.KeyFilter("place")):
    if n.is_node() and "name" in n.tags:
        named.append(dict(osm_id=n.id, osm_name=n.tags["name"], code=n.tags.get("siruta:code", "").strip(),
                          lon=n.location.lon, lat=n.location.lat))
named = pd.DataFrame(named)
named = gpd.GeoDataFrame(named, geometry=gpd.points_from_xy(named.lon, named.lat), crs=4326).to_crs(C.CRS_WORK)


def key(x):
    x = unicodedata.normalize("NFKD", C.norm_text(x).upper())
    return re.sub(r"[^A-Z]", "", "".join(ch for ch in x if not unicodedata.combining(ch)))


named["k"] = named.osm_name.map(key)
osm = gpd.GeoDataFrame(osm, geometry=gpd.points_from_xy(osm.lon, osm.lat), crs=4326).to_crs(C.CRS_WORK)

# 2. seat locality from SIRUTA
s = C.siruta()
u = gpd.read_file(C.WORK / "uat.gpkg")
seat = s[s.TIP.isin(C.SEAT_TIP)][["SIRUTA", "DENLOC", "SIRSUP", "TIP"]].rename(
    columns={"SIRUTA": "siruta_seat", "SIRSUP": "siruta_uat", "TIP": "tip_seat"})
assert seat.siruta_uat.is_unique
seat["seat_name"] = seat.DENLOC.map(C.nice_name)
df = u[["siruta", "name", "county", "level", "tip_siruta"]].rename(columns={"siruta": "siruta_uat", "name": "uat_name"}).merge(
    seat.drop(columns="DENLOC"), on="siruta_uat", how="left")

# 3. geo-spatial.org
gso = gpd.read_file(C.RAW / "ro_localitati_punct.gpkg").to_crs(C.CRS_WORK)
gso["code"] = gso.natCode.astype(int).astype(str)
gxy = dict(zip(gso.code, zip(gso.geometry.x, gso.geometry.y)))

# 4. OSM: for duplicate codes keep the node inside the polygon of the right UAT
upoly = dict(zip(u.siruta, u.geometry))
def pick_osm(code, uat):
    c = osm[osm.code == code]
    if c.empty:
        return None, 0
    if len(c) > 1:
        inside = c[c.within(upoly[uat])]
        c = inside if len(inside) else c
    return c.iloc[0], len(osm[osm.code == code])


def osm_by_name(name, uat):
    """OSM place node with the same (normalized) name as the seat, inside the UAT polygon; only if unique."""
    c = named[(named.k == key(name))]
    c = c[c.within(upoly[uat])]
    return c.iloc[0] if len(c) == 1 else None


def osm_by_uat_code(uat):
    """OSM place node tagged with the SIRUTA code of the UAT (not of the village), inside the polygon; only if unique."""
    c = osm[osm.code == uat]
    c = c[c.within(upoly[uat])]
    return c.iloc[0] if len(c) == 1 else None

man = pd.read_csv(C.REF / "seats_manual.csv", dtype=str)
th_geo = {}
for line in open(C.WORK / "townhall.geojsonseq"):
    f = json.loads(line.strip("\x1e"))
    if f["geometry"]["type"] in ("Polygon", "MultiPolygon"):
        th_geo[(f["properties"]["@type"], str(f["properties"]["@id"]))] = shape(f["geometry"])

tr = gpd.GeoSeries(crs=4326)
rows = []
for r in df.itertuples():
    rec = dict(siruta_uat=r.siruta_uat, uat_name=r.uat_name, county=r.county, level=r.level, tip_uat=r.tip_siruta,
               siruta_seat=r.siruta_seat if isinstance(r.siruta_seat, str) else "", seat_name=r.seat_name if isinstance(r.seat_name, str) else "")
    o, ndup = (None, 0) if not rec["siruta_seat"] else pick_osm(rec["siruta_seat"], r.siruta_uat)
    gp = gxy.get(rec["siruta_seat"])
    rec.update(osm_node_id=int(o.osm_id) if o is not None else "", osm_dup=ndup,
               x_osm=o.geometry.x if o is not None else np.nan, y_osm=o.geometry.y if o is not None else np.nan,
               x_gso=gp[0] if gp else np.nan, y_gso=gp[1] if gp else np.nan)
    m = man[man.siruta_uat == r.siruta_uat]
    if o is not None:
        rec.update(source="osm_siruta", x=rec["x_osm"], y=rec["y_osm"])
    elif rec["seat_name"] and osm_by_name(rec["seat_name"], r.siruta_uat) is not None:
        o = osm_by_name(rec["seat_name"], r.siruta_uat)
        rec.update(source="osm_name", osm_node_id=int(o.osm_id), x=o.geometry.x, y=o.geometry.y)
    elif osm_by_uat_code(r.siruta_uat) is not None:
        o = osm_by_uat_code(r.siruta_uat)
        rec.update(source="osm_uat_code", osm_node_id=int(o.osm_id), x=o.geometry.x, y=o.geometry.y)
    elif len(m):
        m = m.iloc[0]
        geom = th_geo[(m.osm_type, m.osm_id)]
        pt = gpd.GeoSeries([geom.centroid], crs=4326).to_crs(C.CRS_WORK).iloc[0]
        rec.update(source="manual", x=pt.x, y=pt.y, osm_node_id="", manual_ref=f"{m.osm_type}/{m.osm_id}")
        if not rec["seat_name"]:
            rec["seat_name"] = m.osm_name
    elif gp:
        rec.update(source="gso_2020", x=gp[0], y=gp[1])
    else:
        rec.update(source="", x=np.nan, y=np.nan)
    if rec["source"] in ("osm_name", "osm_uat_code", "manual"):
        rec.update(x_osm=rec["x"], y_osm=rec["y"])
    rows.append(rec)
d = pd.DataFrame(rows)
d["dist_osm_gso_m"] = np.hypot(d.x_osm - d.x_gso, d.y_osm - d.y_gso).round(0)
d["flag_dist"] = (d.dist_osm_gso_m > FLAG_KM * 1000).astype(int)
pts = gpd.GeoDataFrame(d, geometry=gpd.points_from_xy(d.x, d.y), crs=C.CRS_WORK)
pts["in_polygon"] = [int(p.within(upoly[c])) for p, c in zip(pts.geometry, pts.siruta_uat)]
gso_in = []
for xg, yg, c in zip(d.x_gso, d.y_gso, d.siruta_uat):
    gso_in.append("" if np.isnan(xg) else int(Point(xg, yg).within(upoly[c])))
pts["gso_in_polygon"] = gso_in
ll = pts.to_crs(4326)
pts["lon"], pts["lat"] = ll.geometry.x.round(6), ll.geometry.y.round(6)

# 5. internal dispersion (straight-line distance from the seat to the other localities), ghost villages excluded
gso_nog = gso[gso.ghost == 0].copy()
gso_nog["sup"] = gso_nog.supCode.astype(int).astype(str)
sx = dict(zip(pts.siruta_uat, zip(pts.x, pts.y)))
gso_nog["d_km"] = [np.hypot(p.x - sx[c][0], p.y - sx[c][1]) / 1000 if c in sx else np.nan for p, c in zip(gso_nog.geometry, gso_nog.sup)]
comp = gso_nog[gso_nog.code != gso_nog.sup.map(dict(zip(pts.siruta_uat, pts.siruta_seat)))]
disp = comp.groupby("sup").d_km.agg(["count", "mean", "max"]).rename(columns={"count": "n_other_localities", "mean": "mean_km_straight", "max": "max_km_straight"})
nghost = gso[gso.ghost == 1].groupby(gso.supCode.astype(int).astype(str)).size().rename("n_ghost_excluded")
pts = pts.merge(disp, left_on="siruta_uat", right_index=True, how="left").merge(nghost, left_on="siruta_uat", right_index=True, how="left")
pts["n_other_localities"] = pts.n_other_localities.fillna(0).astype(int)
pts["n_ghost_excluded"] = pts.n_ghost_excluded.fillna(0).astype(int)
for c in ("mean_km_straight", "max_km_straight"):
    pts[c] = pts[c].round(2)
pts["licence_coord"] = pts.source.map(lambda x: "ODbL 1.0 (OpenStreetMap)" if x.startswith("osm") or x == "manual"
                                       else "no OSM point")
odbl = pts.source != "gso_2020"
pts["lon_out"] = pts.lon.where(odbl)  # geo-spatial.org coordinates never enter the ODbL file
pts["lat_out"] = pts.lat.where(odbl)
cols = ["siruta_uat", "uat_name", "county", "level", "tip_uat", "siruta_seat", "seat_name", "lon_out", "lat_out", "source",
        "osm_node_id", "manual_ref", "osm_dup", "in_polygon", "licence_coord"]
pts[cols].rename(columns={"lon_out": "lon", "lat_out": "lat"}).to_csv(C.OUT / "seats.csv", index=False)
gcols = ["siruta_uat", "siruta_seat", "dist_osm_gso_m", "flag_dist", "gso_in_polygon", "n_other_localities",
         "mean_km_straight", "max_km_straight", "n_ghost_excluded"]
pts[gcols].to_csv(C.OUT / "seats_gso_checks.csv", index=False)
pts[cols[:7] + ["lon", "lat"] + cols[9:] + gcols[2:] + ["geometry"]].to_file(C.WORK / "seats.gpkg", layer="seats", driver="GPKG")

def lst(x):
    return [" / ".join(map(str, r)) for r in x.itertuples(index=False)]

com = pts[pts.level == "comuna"]
qa = dict(
    n=len(pts), with_point=int(pts.x.notna().sum()), source=pts.source.value_counts().to_dict(),
    osm_found=int((pts.source == "osm_siruta").sum()), gso_fallback=lst(pts[pts.source == "gso_2020"][["seat_name", "county"]]),
    osm_fallback=lst(pts[pts.source.isin(["osm_name", "osm_uat_code", "manual"]) & (pts.level != "sector")][["seat_name", "county", "source"]]),
    with_odbl_point=int(pts.lon_out.notna().sum()),
    osm_duplicate_codes=int((pts.osm_dup > 1).sum()),
    flag_dist_gt_2km=lst(pts[pts.flag_dist == 1][["seat_name", "county", "dist_osm_gso_m"]]),
    median_dist_osm_gso_m=float(pts.dist_osm_gso_m.median()),
    not_in_polygon=lst(pts[pts.in_polygon == 0][["seat_name", "county", "source"]]),
    gso_not_in_polygon=lst(pts[pts.gso_in_polygon == 0][["seat_name", "county"]]),
    ghost_total=int((gso.ghost == 1).sum()),
    communes_mean_gt_5km=int((com.mean_km_straight > 5).sum()), communes_total=len(com),
)
C.write_json(C.WORK / "qa_seats.json", qa)
print(json.dumps(qa, indent=1, ensure_ascii=False))
