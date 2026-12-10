"""Step 3: sample travel times, Cluj County (ODbL, derived from OpenStreetMap).
For each of the 81 seats in Cluj County: time and km to the nearest town or municipality (SIRUTA level 1/2/4, any
county; for towns, the nearest OTHER town) and to the seat of Cluj-Napoca.
Engine: OSRM (server started by run.sh, OSRM_URL), original car.lua profile, national Geofabrik extract.
Theoretical free-flow times, no traffic. Outputs: OUT_DIR/travel_times_cluj_sample.csv,
travel_routes_cluj_sample.geojson, WORK_DIR/qa_travel.json
target_type values are kept in Romanian as published: oras_sau_municipiu_cel_mai_apropiat (nearest town or
municipality), alt_oras_sau_municipiu_cel_mai_apropiat (nearest other town), resedinta_cluj_napoca (Cluj-Napoca seat)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, time
import numpy as np, pandas as pd, geopandas as gpd, requests
from shapely.geometry import shape
import common as C

OSRM = os.environ.get("OSRM_URL", "http://127.0.0.1:5050")
PROFILE = os.environ.get("PROFILE_VERSION", "osrm-backend v6.0.0, car.lua original, MLD")
OSM_DATE = os.environ.get("OSM_DATE", "")
MAX_STRAIGHT_KM = 90  # candidates for the "nearest town" search radius (straight line)

seats = gpd.read_file(C.WORK / "seats.gpkg")
cj = seats[seats.county == "Cluj"].reset_index(drop=True)
assert len(cj) == 81
towns = seats[seats.tip_uat.isin(C.TOWN_TIP)].reset_index(drop=True)
ll = lambda d: list(zip(d.lon, d.lat))

def table(srcs, dsts):
    coords = ";".join(f"{x},{y}" for x, y in srcs + dsts)
    url = (f"{OSRM}/table/v1/driving/{coords}?sources={';'.join(map(str, range(len(srcs))))}"
           f"&destinations={';'.join(map(str, range(len(srcs), len(srcs) + len(dsts))))}&annotations=duration,distance")
    r = requests.get(url, timeout=120).json()
    assert r["code"] == "Ok", r
    return np.array(r["durations"], dtype=float), np.array(r["distances"], dtype=float), r

def route(a, b):
    url = f"{OSRM}/route/v1/driving/{a[0]},{a[1]};{b[0]},{b[1]}?overview=simplified&geometries=geojson"
    r = requests.get(url, timeout=60).json()
    assert r["code"] == "Ok", r
    rt = r["routes"][0]
    return rt["duration"], rt["distance"], rt["geometry"], [w["distance"] for w in r["waypoints"]]

rows, geoms = [], []
cn = seats[seats.siruta_uat == C.CLUJ_NAPOCA].iloc[0]
for s in cj.itertuples():
    d = np.hypot(towns.geometry.x - s.geometry.x, towns.geometry.y - s.geometry.y) / 1000
    cand = towns[(d <= MAX_STRAIGHT_KM) & (towns.siruta_uat != s.siruta_uat)]
    dur, dist, _ = table([(s.lon, s.lat)], ll(cand))
    k = int(np.nanargmin(dur[0]))
    targets = [("oras_sau_municipiu_cel_mai_apropiat" if s.tip_uat not in C.TOWN_TIP else "alt_oras_sau_municipiu_cel_mai_apropiat",
                cand.iloc[k])]
    if s.siruta_uat != C.CLUJ_NAPOCA:
        targets.append(("resedinta_cluj_napoca", cn))
    for ttype, t in targets:
        sec, m, geom, snaps = route((s.lon, s.lat), (t.lon, t.lat))
        straight = float(np.hypot(t.geometry.x - s.geometry.x, t.geometry.y - s.geometry.y) / 1000)
        rec = dict(siruta_from=s.siruta_uat, name_from=s.uat_name, seat_from=s.seat_name,
                   siruta_to=t.siruta_uat, name_to=t.uat_name, county_to=t.county, target_type=ttype,
                   km=round(m / 1000, 2), straight_km=round(straight, 2), detour_ratio=round(m / 1000 / straight, 2),
                   min_freeflow=round(sec / 60, 1), min_calibrated="", avg_kmh=round(m / 1000 / (sec / 3600), 1),
                   snap_from_m=round(snaps[0]), snap_to_m=round(snaps[1]), profile_version=PROFILE, osm_date=OSM_DATE)
        rows.append(rec)
        geoms.append(shape(geom))
    time.sleep(0.01)

tt = pd.DataFrame(rows)
tt.to_csv(C.OUT / "travel_times_cluj_sample.csv", index=False)
gpd.GeoDataFrame(tt.drop(columns=["profile_version"]), geometry=geoms, crs=4326).to_file(
    C.OUT / "travel_routes_cluj_sample.geojson", driver="GeoJSON")

near = tt[tt.target_type != "resedinta_cluj_napoca"]
qa = dict(
    rows=len(tt), seats=tt.siruta_from.nunique(), zero_minutes=int((tt.min_freeflow <= 0).sum()),
    min_kmh=float(tt.avg_kmh.min()), max_kmh=float(tt.avg_kmh.max()), median_kmh=float(tt.avg_kmh.median()),
    detour_min=float(tt.detour_ratio.min()), detour_median=float(tt.detour_ratio.median()), detour_max=float(tt.detour_ratio.max()),
    detour_gt_2=tt[tt.detour_ratio > 2][["name_from", "name_to", "detour_ratio"]].astype(str).values.tolist(),
    snap_gt_500m=tt[(tt.snap_from_m > 500) | (tt.snap_to_m > 500)][["name_from", "snap_from_m"]].astype(str).values.tolist(),
    nearest_town_min_median=float(near.min_freeflow.median()), nearest_town_min_max=float(near.min_freeflow.max()),
    nearest_town_outside_cluj=near[near.county_to != "Cluj"][["name_from", "name_to", "county_to", "min_freeflow"]].astype(str).values.tolist(),
    to_cluj_napoca_min_median=float(tt[tt.target_type == "resedinta_cluj_napoca"].min_freeflow.median()),
    to_cluj_napoca_max=tt[tt.target_type == "resedinta_cluj_napoca"].nlargest(3, "min_freeflow")[["name_from", "min_freeflow", "km"]].astype(str).values.tolist(),
    slowest_to_nearest=near.nlargest(5, "min_freeflow")[["name_from", "name_to", "min_freeflow", "km"]].astype(str).values.tolist(),
)
C.write_json(C.WORK / "qa_travel.json", qa)
print(json.dumps(qa, indent=1, ensure_ascii=False))
