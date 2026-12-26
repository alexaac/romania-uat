"""Build the static STAC catalog (catalog.json and stac/) from metadata.json and the data files.

Run from anywhere:  python3 -I scripts/build_stac.py
Standard library only. Nothing under data/ is changed: the catalog only points to the files.

Every value comes from existing files: size, SHA-256, rows, columns and licence from metadata.json; the CRS and
bbox of GeoParquet files from their own `geo` metadata (read from the Parquet footer, no pyarrow needed); the
bbox of Romania from app/data/uat_geo.json (the simplified ANCPI polygons of the app); texts from the folder READMEs
and docs/SOURCES-AND-LICENSES.md.
"""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://alexaac.github.io/romania-uat/"
STAC_VERSION = "1.1.0"
EXT_FILE = "https://stac-extensions.github.io/file/v2.1.0/schema.json"
EXT_TABLE = "https://stac-extensions.github.io/table/v1.2.0/schema.json"
EXT_PROJ = "https://stac-extensions.github.io/projection/v2.0.0/schema.json"
EDITION = "2026-07-09"

MEDIA = {
    ".csv": "text/csv",
    ".parquet": "application/vnd.apache.parquet",
    ".geoparquet": "application/vnd.apache.parquet",
    ".geojson": "application/geo+json",
    ".md": "text/markdown",
}
KEY = {".csv": "csv", ".parquet": "parquet", ".geoparquet": "geoparquet", ".geojson": "geojson", ".md": "report"}

# folder -> (collection id, SPDX id, title, description, providers)
COLLECTIONS = {
    "cc-by-4.0": dict(
        id="romania-uat-cc-by-4.0", spdx="CC-BY-4.0", licence_url="https://creativecommons.org/licenses/by/4.0/",
        title="romania-uat, CC BY 4.0 core",
        description=(
            "Tables for the 3,186 Romanian administrative-territorial units (UAT) keyed on the SIRUTA code: units, "
            "adjacency, changes between the ANCPI editions of 2025-03-24 and 2026-07-09, population by domicile on "
            "1 January 2026, Eurostat degree of urbanisation (LAU 2024) and a Cluj sample of shared borders. "
            "Derived from ANCPI, INS SIRUTA, INS TEMPO POP107D and Eurostat LAU, all CC BY 4.0. Use with attribution, "
            "also commercially. The six Bucharest sector rows of population come from INS DRSMB, reusable with a "
            "clear and precise indication of the source; keep that citation (see the folder README)."),
        attribution=(
            "UAT boundaries: ANCPI (2026-07-09), CC BY 4.0. SIRUTA: INS, CC BY 4.0. Population: INS, TEMPO-Online, "
            "table POP107D, 1 January 2026, CC BY 4.0; population of the Bucharest sectors: INS, Direcția Regională "
            "de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, "
            "final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08. Degree of urbanisation: "
            "Source: Eurostat, Local Administrative Units (LAU) 2024, "
            "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09; joined on "
            "SIRUTA, names respelled with comma below; Eurostat is not responsible for this processing. "
            "Processing: Cristina Alexa / MapTheClouds, romania-uat, CC BY 4.0."),
        providers=[
            ("ANCPI", ["licensor"], "https://data.gov.ro/dataset/unitati-administrativ-teritoriale-api"),
            ("INS (National Institute of Statistics)", ["licensor"], "https://data.gov.ro/dataset/baza-de-date-statistice-tempo"),
            ("INS, Direcția Regională de Statistică a Municipiului București (DRSMB)", ["licensor"], "https://www.bucuresti.insse.ro/"),
            ("Eurostat", ["licensor"], "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units"),
        ]),
    "cc-by-sa-4.0": dict(
        id="romania-uat-cc-by-sa-4.0", spdx="CC-BY-SA-4.0", licence_url="https://creativecommons.org/licenses/by-sa/4.0/",
        title="romania-uat, CC BY-SA 4.0 (border status)",
        description=(
            "Border status of the UAT neighbor pairs, from the geo-spatial.org UAT boundary line "
            "(ro_admin_lau_line, ANCPI topology of 2025-03-24), with the pairs missing from that line, a Cluj sample "
            "of segments and the quality report. The dataset page states no licence; the geo-spatial.org site footer "
            "states CC BY-SA 4.0, which is applied until the publisher clarifies it. Anything built by combining "
            "these files with other data must be shared under the same licence. The status refers to the 2025-03-24 "
            "topology, not to the 2026-07-09 polygons."),
        attribution=(
            "Border status: geo-spatial.org, ro_admin_lau_line (ANCPI topology 2025-03-24), CC BY-SA 4.0. UAT "
            "boundaries: ANCPI (2026-07-09), CC BY 4.0. SIRUTA: INS, CC BY 4.0. Processing: Cristina Alexa / "
            "MapTheClouds, romania-uat, CC BY-SA 4.0."),
        providers=[
            ("geo-spatial.org", ["licensor"], "https://geo-spatial.org/"),
            ("ANCPI", ["licensor"], "https://data.gov.ro/dataset/unitati-administrativ-teritoriale-api"),
            ("INS (National Institute of Statistics)", ["licensor"], "https://data.gov.ro/dataset/siruta_s1-2026"),
        ]),
    "odbl-1.0": dict(
        id="romania-uat-odbl-1.0", spdx="ODbL-1.0", licence_url="https://opendatacommons.org/licenses/odbl/1-0/",
        title="romania-uat, ODbL 1.0 (seats and sample travel times)",
        description=(
            "Seat locality of every UAT as an OpenStreetMap point, and free-flow road times and routes from the 81 "
            "seats of Cluj County (OSRM, default car profile, no traffic). Derived from OpenStreetMap, so a database "
            "that includes these data must stay under ODbL 1.0; maps and other produced works need the "
            "OpenStreetMap attribution."),
        attribution=(
            "© OpenStreetMap contributors, ODbL 1.0. Seat localities: INS SIRUTA, CC BY 4.0. Processing: Cristina "
            "Alexa / MapTheClouds, romania-uat, ODbL 1.0."),
        providers=[
            ("OpenStreetMap contributors", ["licensor"], "https://www.openstreetmap.org/copyright"),
            ("INS (National Institute of Statistics)", ["licensor"], "https://data.gov.ro/dataset/siruta_s1-2026"),
        ]),
}
MTC = ("Cristina Alexa / MapTheClouds", ["processor", "producer"], "https://maptheclouds.com")
HOST = ("GitHub Pages (alexaac/romania-uat)", ["host"], SITE)

# table stem -> title, description, time, extent
#   time: None = edition date; ("ref", date) = reference date of the data; ("range", start, end)
#   extent: "ro" = all of Romania, "sample" = bbox of the GeoParquet / GeoJSON of the same folder, None = no footprint
TABLES = {
    "uat": ("UAT units", "One row per UAT: codes, names, county, level, area and number of parts.", None, "ro"),
    "adjacency": ("UAT adjacency", "One row per pair of neighboring UATs (siruta_a < siruta_b), with contact type and shared border length.", None, "ro"),
    "adjacency_changes": ("Adjacency changes between editions", "Pairs that changed between the ANCPI boundaries of 2025-03-24 and 2026-07-09.", ("range", "2025-03-24", EDITION), "ro"),
    "uat_changes": ("UAT geometry changes between editions", "UATs whose geometry changed between the ANCPI boundaries of 2025-03-24 and 2026-07-09.", ("range", "2025-03-24", EDITION), "ro"),
    "shared_borders_cluj": ("Shared borders, Cluj sample", "Shared border lines for the pairs that touch Cluj County (GeoParquet, EPSG:4326).", None, "sample"),
    "population": ("Population by domicile", "Population by domicile on 1 January 2026 for each UAT, the six sectors included, plus one row for the Bucharest total (179132). Keep the DRSMB citation when you use the six sector rows.", ("ref", "2026-01-01"), "ro"),
    "urbanisation": ("Degree of urbanisation and functional urban area", "Eurostat degree of urbanisation, city and functional urban area of each UAT (LAU 2024); the six sector rows are empty.", None, "ro"),
    "border_status": ("Border status", "Border status (agreed, notAgreed, mixed) for the same pairs as adjacency; refers to the ANCPI topology of 2025-03-24.", ("ref", "2025-03-24"), "ro"),
    "missing_in_gso_line": ("Pairs missing from the geo-spatial.org line", "Pairs that are neighbors in the ANCPI polygons but missing from the geo-spatial.org boundary line.", None, None),
    "gso_segments_cluj": ("Boundary segments, Cluj sample", "Boundary segments with legal_stat that touch Cluj County (GeoParquet, EPSG:4326); ANCPI topology of 2025-03-24.", ("ref", "2025-03-24"), "sample"),
    "qa_report": ("Quality report", "The quality report of this edition; it quotes figures from the geo-spatial.org line, so it sits in the CC BY-SA folder.", None, None),
    "seats": ("UAT seats", "The seat locality of every UAT as an OpenStreetMap point (EPSG:4326 lon, lat).", ("ref", "2026-10-08"), "ro"),
    "travel_times_cluj_sample": ("Travel times, Cluj sample", "Free-flow road times from the 81 seats of Cluj County to the nearest town and to Cluj-Napoca (OSRM).", ("ref", "2026-10-08"), "sample"),
    "travel_routes_cluj_sample": ("Travel routes, Cluj sample", "The routes behind the Cluj travel times (GeoJSON and GeoParquet, EPSG:4326).", ("ref", "2026-10-08"), "sample"),
    "travel_times_ro": ("Travel times, all of Romania", "Free-flow road times from the seats of all 3,186 units to the nearest town and to the county seat (OSRM, local), with ferry flags; the four Delta units without a road have empty times.", ("ref", "2026-10-08"), "ro"),
    "travel_routes_ro_web": ("Travel routes, all of Romania", "The routes behind the national travel times, one per pair, simplified for the web (GeoJSON, EPSG:4326).", ("ref", "2026-10-08"), "ro"),
    "roads_cluj_main": ("Main roads, Cluj County", "Main roads of Cluj County for the travel time map backdrop (motorway to tertiary), simplified (GeoJSON, EPSG:4326).", ("ref", "2026-10-08"), "sample"),
    "reform_package": ("Communes and population thresholds", "One row per UAT: population by registered address on 1 January 2026, below 1,500, 2,500 and 3,000 (communes only), same-county neighbors and what one neighbor would reach. Measurements only, no merger scenario.", ("ref", "2026-01-01"), "ro"),
    "reform_dispersion": ("Village dispersion of communes", "Per commune: straight-line distances from its inhabited villages to its seat (geo-spatial.org locality points, state 2020-12-31).", None, "ro"),
}


# ---- Parquet footer (Thrift compact protocol), only to read key_value_metadata ----
def _varint(b, i):
    n = s = 0
    while True:
        c = b[i]; i += 1
        n |= (c & 0x7F) << s
        if not c & 0x80:
            return n, i
        s += 7


def _read(b, i, t):
    if t in (1, 2):
        return t == 1, i
    if t == 3:
        return b[i], i + 1
    if t in (4, 5, 6):
        n, i = _varint(b, i)
        return (n >> 1) ^ -(n & 1), i
    if t == 7:
        return struct.unpack("<d", b[i:i + 8])[0], i + 8
    if t == 8:
        n, i = _varint(b, i)
        return b[i:i + n], i + n
    if t in (9, 10):
        h = b[i]; i += 1
        n, et = h >> 4, h & 15
        if n == 15:
            n, i = _varint(b, i)
        out = []
        for _ in range(n):
            if et in (1, 2):
                out.append(b[i] == 1); i += 1
            else:
                v, i = _read(b, i, et); out.append(v)
        return out, i
    if t == 12:
        return _struct(b, i)
    raise ValueError(f"thrift type {t}")


def _struct(b, i):
    out, last = {}, 0
    while True:
        h = b[i]; i += 1
        if h == 0:
            return out, i
        t, d = h & 15, h >> 4
        if d == 0:
            z, i = _varint(b, i)
            last = (z >> 1) ^ -(z & 1)
        else:
            last += d
        out[last], i = _read(b, i, t)


def parquet_info(path):
    b = path.read_bytes()
    if b[:4] != b"PAR1" or b[-4:] != b"PAR1":
        raise ValueError(f"{path}: not a Parquet file")
    n = struct.unpack("<I", b[-8:-4])[0]
    meta, _ = _struct(b[-8 - n:-8], 0)
    kv = {}
    for item in meta.get(5, []):
        kv[item[1].decode()] = item[2].decode()
    return {"rows": meta[3], "row_groups": len(meta[4]), "geo": json.loads(kv["geo"]) if "geo" in kv else None}


# ---- helpers ----
def romania_bbox():
    geo = json.loads((ROOT / "app/data/uat_geo.json").read_text(encoding="utf-8"))
    xs, ys = [], []

    def walk(c):
        if isinstance(c[0], (int, float)):
            xs.append(c[0]); ys.append(c[1])
        else:
            for x in c:
                walk(x)
    for f in geo["features"]:
        walk(f["geometry"]["coordinates"])
    return [min(xs), min(ys), max(xs), max(ys)]


def polygon(b):
    w, s, e, n = b
    return {"type": "Polygon", "coordinates": [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def rel(frm, to):
    import os
    return os.path.relpath(to, frm.parent).replace(os.sep, "/")


def main():
    meta = json.loads((ROOT / "metadata.json").read_text(encoding="utf-8"))
    created = meta["generated"] + "T00:00:00Z"
    ro = romania_bbox()
    by_folder = {}
    for f in meta["files"]:
        folder = f["file"].split("/")[1]
        by_folder.setdefault(folder, {}).setdefault(Path(f["file"]).stem, []).append(f)

    root_links = [
        {"rel": "root", "href": "./catalog.json", "type": "application/json", "title": "romania-uat"},
        {"rel": "describedby", "href": "./metadata.json", "type": "application/json", "title": "metadata.json: licence, rows, columns and SHA-256 of every file"},
        {"rel": "describedby", "href": "./README.md", "type": "text/markdown", "title": "README"},
        {"rel": "describedby", "href": "./DATA-GUIDE.md", "type": "text/markdown", "title": "DATA-GUIDE.md: machine-friendly description"},
        {"rel": "via", "href": "https://github.com/alexaac/romania-uat", "title": "Source repository"},
        {"rel": "alternate", "href": SITE + "catalog.json", "type": "application/json", "title": "Published copy of this catalog"},
    ]
    all_times = []
    for folder, c in COLLECTIONS.items():
        cdir = ROOT / "stac" / folder
        coll_path = cdir / "collection.json"
        groups = by_folder[folder]
        # sample bbox from the GeoParquet / GeoJSON files of the folder
        sample = None
        for stem, files in groups.items():
            for f in files:
                if f["file"].endswith(".geoparquet"):
                    g = parquet_info(ROOT / f["file"])["geo"]
                    sample = g["columns"][g["primary_column"]]["bbox"]
        item_links, times = [], []
        for stem, files in groups.items():
            title, desc, tm, ext = TABLES[stem]
            ipath = cdir / stem / f"{stem}.json"
            if tm is None:
                dt, extra = f"{EDITION}T00:00:00Z", {}
            elif tm[0] == "ref":
                dt, extra = f"{tm[1]}T00:00:00Z", {"romania-uat:reference_date": tm[1]}
            else:
                dt, extra = None, {"start_datetime": f"{tm[1]}T00:00:00Z", "end_datetime": f"{tm[2]}T00:00:00Z"}
            times += [dt] if dt else [extra["start_datetime"], extra["end_datetime"]]
            bbox = ro if ext == "ro" else sample if ext == "sample" else None
            props = {"title": title, "description": desc, "datetime": dt, **extra, "created": created,
                     "license": c["spdx"], "romania-uat:edition": EDITION,
                     "romania-uat:attribution": c["attribution"]}
            exts = [EXT_FILE]
            assets = {}
            for f in sorted(files, key=lambda x: x["file"]):
                p = ROOT / f["file"]
                sfx = p.suffix
                a = {"href": rel(ipath, p), "type": MEDIA[sfx], "title": f"{title} ({sfx[1:].upper()})",
                     "roles": ["data"] if sfx != ".md" else ["metadata"],
                     "license": c["spdx"],
                     "file:checksum": "1220" + f["sha256"], "file:size": f["bytes"]}
                if f.get("columns"):
                    a["table:columns"] = [{"name": n} for n in f["columns"]]
                    exts.append(EXT_TABLE)
                if f.get("rows") is not None:
                    a["table:row_count"] = f["rows"]
                if sfx == ".geoparquet":
                    info = parquet_info(p)
                    g = info["geo"]
                    col = g["columns"][g["primary_column"]]
                    a["romania-uat:geoparquet_version"] = g["version"]
                    if col["crs"].get("id"):
                        props.setdefault("proj:code", f"{col['crs']['id']['authority']}:{col['crs']['id']['code']}")
                        exts.append(EXT_PROJ)
                    bbox = col["bbox"]
                if sfx == ".geojson":
                    props.setdefault("proj:code", f["crs"])
                    exts.append(EXT_PROJ)
                assets[KEY[sfx]] = a
            item = {"type": "Feature", "stac_version": STAC_VERSION, "stac_extensions": sorted(set(exts)),
                    "id": stem, "geometry": polygon(bbox) if bbox else None,
                    **({"bbox": bbox} if bbox else {}),
                    "properties": props,
                    "links": [
                        {"rel": "root", "href": rel(ipath, ROOT / "catalog.json"), "type": "application/json"},
                        {"rel": "parent", "href": "../collection.json", "type": "application/json"},
                        {"rel": "collection", "href": "../collection.json", "type": "application/json"}],
                    "assets": assets, "collection": c["id"]}
            dump(ipath, item)
            item_links.append({"rel": "item", "href": f"./{stem}/{stem}.json", "type": "application/geo+json", "title": title})
        times = sorted(t for t in times if t)
        all_times += times
        base = ROOT / "data" / folder
        coll = {"type": "Collection", "stac_version": STAC_VERSION, "stac_extensions": [],
                "id": c["id"], "title": c["title"], "description": c["description"], "license": c["spdx"],
                "keywords": ["Romania", "SIRUTA", "administrative units", "UAT"],
                "providers": [{"name": n, "roles": r, "url": u} for n, r, u in c["providers"] + [MTC, HOST]],
                "extent": {"spatial": {"bbox": [ro]},
                           "temporal": {"interval": [[times[0], times[-1]]]}},
                "romania-uat:edition": EDITION, "romania-uat:attribution": c["attribution"],
                "links": [{"rel": "root", "href": "../../catalog.json", "type": "application/json"},
                          {"rel": "parent", "href": "../../catalog.json", "type": "application/json"},
                          {"rel": "license", "href": rel(coll_path, base / "LICENSE"), "type": "text/plain", "title": c["spdx"] + " licence text"},
                          {"rel": "describedby", "href": rel(coll_path, base / "README.md"), "type": "text/markdown", "title": "Folder README with attribution"},
                          ] + item_links,
                "assets": {"license": {"href": rel(coll_path, base / "LICENSE"), "type": "text/plain", "title": "Licence text", "roles": ["metadata"]},
                           "readme": {"href": rel(coll_path, base / "README.md"), "type": "text/markdown", "title": "Folder README", "roles": ["metadata"]}}}
        dump(coll_path, coll)
        root_links.append({"rel": "child", "href": f"./stac/{folder}/collection.json", "type": "application/json", "title": c["title"]})
    cat = {"type": "Catalog", "stac_version": STAC_VERSION, "id": "romania-uat",
           "title": "romania-uat: Romanian administrative units (UAT) keyed on SIRUTA",
           "description": ("Static catalog of the open tables for the 3,186 Romanian administrative-territorial units, "
                           "edition " + EDITION + ". One collection per licence: CC BY 4.0, CC BY-SA 4.0 and ODbL 1.0. "
                           "Every file keeps the licence of its folder; see DATA-GUIDE.md for what carries over when "
                           "files are combined."),
           "links": root_links}
    dump(ROOT / "catalog.json", cat)
    print("catalog.json, 3 collections,", sum(len(v) for v in by_folder.values()), "items")


if __name__ == "__main__":
    main()
