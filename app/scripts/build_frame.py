#!/usr/bin/env python3
"""The geographic frame around Romania for the reform story map: what lies OUTSIDE the country.

Inside the border the map stays the communes only. Outside it, a discreet frame: relief shading, the rivers (the border
rivers kept whole along the edge), the Black Sea coast, and the names of the neighbors, the sea and the big rivers.

Sources (all tier A):
- rivers and coast: Natural Earth 1:10m physical vectors (public domain), extracts cached locally;
- relief: a shaded relief built locally (Terrain Tiles on AWS Open Data, from public-domain and open DEMs),
  its edges faded here so the box never shows;
- the border: the union of the ANCPI 2026-07-09 polygons in app/data/uat_geo.json (CC BY 4.0).

Run: `NE_DIR=... FRAME_DIR=... <python with shapely 2> app/scripts/build_frame.py vectors`, then `<python with Pillow> app/scripts/build_frame.py relief`.
Writes app/data/frame/{rivers,coast,labels}.geojson, relief.png, relief.json.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
OUT = os.path.join(APP, "data", "frame")
# the inputs, not in this repository (set them before a run):
#   NE_DIR      the Natural Earth 1:10m zips (ne_10m_rivers_lake_centerlines.zip and the others named below)
#   FRAME_DIR   the earlier frame files (frame-rivers.geojson, frame-labels.geojson)
NE = os.environ.get("NE_DIR", "")
FRAME_IN = os.environ.get("FRAME_DIR", "")
BAND_KM = 130  # how far outside the border the frame reaches
BORDERS = os.path.expanduser("~/.cache/natural-earth/ne_10m_admin_0_boundary_lines_land/ne_10m_admin_0_boundary_lines_land.shp")
INNER_KM = 3  # river pieces more than this far inside the border are left out (the border rivers stay whole)

# Rivers kept outside (NE names); everything else is dropped.
KEEP = {"Danube": "Danube", "Bratul Chillia": "Danube", "Bratul Sulina": "Danube", "Bratul Sfântu Gheorghe": "Danube",
        "Prut": "Prut", "Tisa": "Tisza", "Tisza": "Tisza", "Dniester": "Dniester", "Siret": "Siret", "Timiş": "Timiș",
        "Mureș": "Mureș", "Sebes Koros": "Crișul Repede", "Crisul Alb": "Crișul Alb", "Morava": "Morava",
        "Latorytsya": None, "Yantra": None, "Ogosta": None, "Kamchiya": None, "Levi Iskar": None, "Beli Timok": None,
        "Nišava": None, "Zagyva": None, "Hornád": None, "Slana": None, "Golijska Moravica": None, "Sitnica": None,
        "Lim": None, "Hron": None, "Ipel": None, "Drina": None, "Sava": None, "Southern Bug": None, "Synyukha": None}

# Hand-placed names outside the border; the map shows the Romanian names (the app is for Romania), name_en kept for an EN switch.
EN2RO = {"UKRAINE": "UCRAINA", "MOLDOVA": "REPUBLICA MOLDOVA", "HUNGARY": "UNGARIA", "SERBIA": "SERBIA", "BULGARIA": "BULGARIA", "Black Sea": "Marea Neagră", "Danube": "Dunărea", "Tisza": "Tisa", "Dniester": "Nistru", "Prut": "Prut"}
LABELS = [
    ("UKRAINE", "country", 25.2, 48.55), ("MOLDOVA", "country", 28.75, 47.05), ("HUNGARY", "country", 20.75, 47.55),
    ("SERBIA", "country", 20.95, 44.45), ("BULGARIA", "country", 25.6, 43.3), ("Black Sea", "sea", 30.4, 43.85),
]
RIVER_LABEL = {"Danube", "Tisza", "Dniester", "Prut"}


def slim(fc):
    """Simplify and round every line (about 400 m, 3 decimals): the frame is seen at country and county scale."""
    from shapely.geometry import shape, mapping
    for f in fc:
        g = shape(f["geometry"]).simplify(0.004, preserve_topology=False)
        f["geometry"] = json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), 3))
    return [f for f in fc if f["geometry"]["coordinates"]]


def lines(g):
    return list(g.geoms) if isinstance(g, MultiLineString) else [g] if isinstance(g, LineString) else \
        [x for x in getattr(g, "geoms", []) if isinstance(x, LineString)]


def vectors():
    from shapely.geometry import shape, mapping, LineString, MultiLineString, Point
    from shapely.ops import unary_union
    globals().update(LineString=LineString, MultiLineString=MultiLineString)
    os.makedirs(OUT, exist_ok=True)
    uat = json.load(open(os.path.join(APP, "data", "uat_geo.json")))
    ro = unary_union([shape(f["geometry"]).buffer(0) for f in uat["features"]]).buffer(0.002).buffer(-0.002)
    inner = ro.buffer(-INNER_KM / 111.0)
    from shapely.geometry import box
    band = box(*EXTENT)  # the whole box the page can show: nothing ends in view
    feats, best = [], {}
    import pyogrio

    def ne(name):  # the full Natural Earth layer from its cached zip, clipped to the box
        gdf = pyogrio.read_dataframe(f"/vsizip/{os.path.join(NE, name + '.zip')}/{name}.shp", bbox=EXTENT)
        return [({k: (None if v != v else v) for k, v in r.items() if k != "geometry"}, r["geometry"]) for _, r in gdf.iterrows()]

    for src in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_europe"):
        for props, geom in ne(src):
            n = props.get("name") or props.get("name_en")
            g = geom.difference(inner).intersection(band)
            for ln in lines(g):
                if ln.length < 0.02:
                    continue
                name = KEEP.get(n) if n in KEEP else None
                w = 1.4 if name == "Danube" else 1.0 if name in RIVER_LABEL else 0.7 if name else 0.5
                feats.append({"type": "Feature", "properties": {"name": name, "w": w}, "geometry": mapping(ln)})
                if name in RIVER_LABEL and not ln.intersects(ro.buffer(-0.01)) and ln.intersects(ro.buffer(1.2)):
                    if ln.length > best.get(name, (0, None))[0]:
                        best[name] = (ln.length, ln)
    coast = []
    for _, geom in ne("ne_10m_coastline"):
        for ln in lines(geom.difference(inner).intersection(band)):
            if ln.length > 0.02:
                coast.append({"type": "Feature", "properties": {}, "geometry": mapping(ln)})
    lab = [{"type": "Feature", "properties": {"name_en": n, "name_ro": EN2RO.get(n, n), "kind": k}, "geometry": mapping(Point(x, y))} for n, k, x, y in LABELS]
    lab += [{"type": "Feature", "properties": {"name_en": n, "name_ro": EN2RO.get(n, n), "kind": "river"}, "geometry": mapping(ln)} for n, (_, ln) in best.items()]
    # the Danube runs on the border: its name on a hand-drawn line just south of the water, on the Bulgarian bank
    lab.append({"type": "Feature", "properties": {"name_en": "Danube", "name_ro": "Dunărea", "kind": "river"}, "geometry": {"type": "LineString", "coordinates": [[23.6, 43.68], [24.3, 43.64], [25.0, 43.62]]}})
    meta = {"source": "Natural Earth 1:10m physical vectors (public domain); names placed by hand", "outside_only": True,
            "border": "ANCPI 2026-07-09 (CC BY 4.0), union of the UAT polygons", "inner_km": INNER_KM}
    # country borders (Natural Earth admin 0 boundary lines, land; public domain) in the box, Romania's own border included
    bd = pyogrio.read_dataframe(BORDERS)
    borders = []
    # only the borders near Romania (BAND_KM): the neighbors' own borders, and none of the disputed ones further away
    near = ro.buffer(BAND_KM / 95.0)  # degrees, about BAND_KM at these latitudes
    for g in bd.geometry:
        for ln in lines(g.intersection(near)):
            if ln.length > 0.01:
                borders.append({"type": "Feature", "properties": {}, "geometry": mapping(ln)})
    # inside the country, for the closer zooms: the rivers and physical names (Romanian names), cut to the border
    rin = [f for f in json.load(open(os.path.join(FRAME_IN, "frame-rivers.geojson")))["features"] if f["properties"].get("out") == 0]
    rin_f = []
    for f in rin:
        for ln in lines(shape(f["geometry"]).intersection(ro)):
            if ln.length > 0.01:
                rin_f.append({"type": "Feature", "properties": {"w": f["properties"]["w"]}, "geometry": mapping(ln)})
    lin = [f for f in json.load(open(os.path.join(FRAME_IN, "frame-labels.geojson")))["features"] if f["properties"]["id"] not in ("r-nistru", "s-marea-neagra")]
    lin = [{"type": "Feature", "properties": {"kind": f["properties"]["kind"], "name_ro": f["properties"]["name_ro"], "name_en": f["properties"]["name_en"]}, "geometry": f["geometry"]} for f in lin]
    borders, rin_f = slim(borders), slim(rin_f)
    for n, fs in (("borders", borders), ("rivers_in", rin_f), ("labels_in", lin)):
        json.dump({"type": "FeatureCollection", "name": "frame_" + n, "meta": meta, "features": fs},
                  open(os.path.join(OUT, n + ".geojson"), "w"), ensure_ascii=False, separators=(",", ":"))
    feats, coast = slim(feats), slim(coast)
    for n, fs in (("rivers", feats), ("coast", coast), ("labels", lab)):
        json.dump({"type": "FeatureCollection", "name": "frame_" + n, "meta": meta, "features": fs},
                  open(os.path.join(OUT, n + ".geojson"), "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"rivers {len(feats)} pieces, coast {len(coast)}, labels {len(lab)} ({', '.join(sorted(best))})")


EXTENT = (13.5, 39.5, 36.5, 52.0)  # lon/lat box the frame fills; the map never shows past it (maxBounds in the page)
TILES = os.path.expanduser("~/.cache/terrain-tiles")  # Terrain Tiles (AWS Open Data, terrarium), zoom 6, fetched once


def fetch_tiles(z=6):
    """Download the terrarium tiles of EXTENT once, one at a time, with pauses and backoff (cached)."""
    import math, time, urllib.request
    os.makedirs(TILES, exist_ok=True)
    tx = lambda lon: int((lon + 180) / 360 * 2 ** z)
    ty = lambda lat: int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * 2 ** z)
    X, Y = range(tx(EXTENT[0]), tx(EXTENT[2]) + 1), range(ty(EXTENT[3]), ty(EXTENT[1]) + 1)
    for y in Y:
        for x in X:
            p = os.path.join(TILES, f"{z}-{x}-{y}.png")
            if os.path.exists(p):
                continue
            u = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
            for k in range(4):
                try:
                    open(p, "wb").write(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "map-build/1.0"}), timeout=60).read())
                    break
                except Exception:
                    time.sleep(5 * 2 ** k)
            time.sleep(0.5)
    return z, X, Y


def relief():
    """Shaded relief over the whole EXTENT (shadows only, sepia, shadows only); the page masks the inside."""
    import math
    import numpy as np
    from PIL import Image
    z, X, Y = fetch_tiles()
    W, H = 256 * len(X), 256 * len(Y)
    mosaic = Image.new("RGB", (W, H))
    for j, y in enumerate(Y):
        for i, x in enumerate(X):
            mosaic.paste(Image.open(os.path.join(TILES, f"{z}-{x}-{y}.png")).convert("RGB"), (256 * i, 256 * j))
    a = np.asarray(mosaic).astype("float64")
    elev = np.maximum(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768, 0)
    # pixel size in meters at the mosaic's middle latitude, then the classic hillshade (light from the northwest, 45 degrees)
    lat0 = (EXTENT[1] + EXTENT[3]) / 2
    px = 40075016.7 / (256 * 2 ** z) * math.cos(math.radians(lat0))
    gy, gx = np.gradient(elev, px)
    slope = np.arctan(1.6 * np.hypot(gx, gy))  # a little vertical exaggeration for the small scale
    aspect = np.arctan2(-gx, gy)
    az, alt = math.radians(315), math.radians(45)
    hs = np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect), 0, 1)
    alpha = np.clip((0.78 - hs) / 0.78, 0, 1) ** 0.9 * 150
    rgba = np.zeros((H, W, 4), dtype="uint8")
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = 90, 74, 60
    rgba[..., 3] = alpha.astype("uint8")
    Image.fromarray(rgba, "RGBA").save(os.path.join(OUT, "relief.png"), optimize=True)
    n = 2 ** z
    lon = lambda x: x / n * 360 - 180
    lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    x0, x1, y0, y1 = X[0], X[-1] + 1, Y[0], Y[-1] + 1
    json.dump({"coordinates": [[lon(x0), lat(y0)], [lon(x1), lat(y0)], [lon(x1), lat(y1)], [lon(x0), lat(y1)]],
               "extent": EXTENT, "source": "Terrain Tiles (AWS Open Data), terrarium zoom 6"}, open(os.path.join(OUT, "relief.json"), "w"))
    print("relief", W, H)


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what in ("", "vectors"):
        vectors()
    if what in ("", "relief"):
        relief()
