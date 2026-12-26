"""Step 7: Parquet copies (GeoParquet for GeoJSON) of the build outputs, then publication into data/<licence>/ and
metadata.json at the repository root (licence, provenance, rows, columns and SHA-256 for every published file).
SIRUTA codes stay text in every format.

  python 07_publish.py           build Parquet, copy the published set into data/, write metadata.json
  python 07_publish.py --check   build Parquet and only compare the build with data/ (nothing is copied)

Not published: seats_gso_checks.csv (control file that mixes CC BY-SA 4.0 and ODbL 1.0 inputs) and the large GeoJSON
copies of the Cluj boundary samples (their GeoParquet copies are published)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datetime, hashlib, json, shutil
import pandas as pd, geopandas as gpd
import common as C

BY, SA, ODBL = "CC BY 4.0", "CC BY-SA 4.0", "ODbL 1.0"
FOLDERS = {BY: "cc-by-4.0", SA: "cc-by-sa-4.0", ODBL: "odbl-1.0"}
PUBLISH = {  # stem: (licence, provenance, published suffixes)
    "uat": (BY, "ANCPI (UAT boundaries) + INS (SIRUTA)", [".csv", ".parquet"]),
    "adjacency": (BY, "ANCPI + INS SIRUTA", [".csv", ".parquet"]),
    "adjacency_changes": (BY, "ANCPI 2025-03-24 and 2026-07-09 + INS SIRUTA", [".csv", ".parquet"]),
    "uat_changes": (BY, "ANCPI 2025-03-24 and 2026-07-09 + INS SIRUTA", [".csv", ".parquet"]),
    "shared_borders_cluj": (BY, "ANCPI + INS SIRUTA", [".geoparquet"]),
    "border_status": (SA, "geo-spatial.org ro_admin_lau_line (ANCPI 2025-03-24 topology) + ANCPI + INS SIRUTA", [".csv", ".parquet"]),
    "missing_in_gso_line": (SA, "comparison of ANCPI with geo-spatial.org ro_admin_lau_line", [".csv", ".parquet"]),
    "gso_segments_cluj": (SA, "geo-spatial.org ro_admin_lau_line", [".geoparquet"]),
    "qa_report": (SA, "the report quotes figures from the geo-spatial.org line", [".md"]),
    "seats": (ODBL, "OpenStreetMap (points) + INS SIRUTA (seat localities)", [".csv", ".parquet"]),
    "travel_times_cluj_sample": (ODBL, "OpenStreetMap through OSRM", [".csv", ".parquet"]),
    "travel_routes_cluj_sample": (ODBL, "OpenStreetMap through OSRM", [".geojson", ".geoparquet"]),
    "population": (BY, "INS TEMPO-Online POP107D (population by domicile on 1 January) + INS SIRUTA; the six Bucharest "
                   "sectors from INS DRSMB (www.bucuresti.insse.ro, table provided on request on 2026-12-08)",
                   [".csv", ".parquet"]),
    "urbanisation": (BY, "Eurostat, Local Administrative Units (LAU) 2024: degree of urbanisation (DEGURBA), city and "
                     "functional urban area (FUA) of each LAU, joined on SIRUTA; names respelled with comma below",
                     [".csv", ".parquet"]),
    "reform_package": (BY, "derived from uat, population (INS TEMPO POP107D) and adjacency (ANCPI + INS SIRUTA); RPL 2021 "
                       "columns empty, no clear licence", [".csv", ".parquet"]),
    "reform_dispersion": (SA, "geo-spatial.org ro_localitati_punct (state 2020-12-31) + INS SIRUTA, straight-line "
                          "distances", [".csv", ".parquet"]),
}
KEYS = {"seat_locality_siruta", "siruta", "siruta_a", "siruta_b", "siruta_uat", "siruta_seat", "siruta_from", "siruta_to", "natcode", "natcode_a",
        "natcode_b", "gisco_id", "county_code", "county_siruta", "siruta_parent", "tip_siruta", "tip_uat", "osm_node_id"}
INTS = {"population", "degurba", "pop_domicile_2026", "pop_rpl_2021", "threshold_applies", "n_neighbours_same_county",
        "n_villages", "n_ghost_excluded", "n_villages_over_5km"}
INTS_PREFIX = ("below_", "reach_")  # integer counts with empty cells: nullable Int64 in Parquet, never a float or a zero


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


check_only = "--check" in sys.argv
for p in sorted(C.OUT.glob("*.parquet")) + sorted(C.OUT.glob("*.geoparquet")):
    p.unlink()
for p in sorted(C.OUT.glob("*.csv")):
    head = pd.read_csv(p, nrows=0).columns
    d = pd.read_csv(p, dtype={**{c: "string" for c in head if c in KEYS}, **{c: "Int64" for c in head if c in INTS or c.startswith(INTS_PREFIX)}},
                    keep_default_na=True)
    d.to_parquet(p.with_suffix(".parquet"), index=False)
for p in sorted(C.OUT.glob("*.geojson")):
    g = gpd.read_file(p)
    for c in g.columns:
        if c in KEYS:
            g[c] = g[c].astype("string")
    g.to_parquet(p.with_name(p.stem + ".geoparquet"), index=False)

files, diffs = [], []
for stem, (lic, prov, suffixes) in PUBLISH.items():
    for suf in suffixes:
        src = C.OUT / (stem + suf)
        if not src.exists():
            sys.exit(f"ERROR 07_publish: {src.name} missing from {C.OUT}")
        dest = C.DATA / FOLDERS[lic] / src.name
        if check_only:
            if not dest.exists() or sha256(dest) != sha256(src):
                diffs.append(src.name)
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
        rec = dict(file=f"data/{FOLDERS[lic]}/{src.name}", licence=lic, provenance=prov, bytes=dest.stat().st_size,
                   sha256=sha256(dest))
        if suf in (".csv", ".parquet"):
            d = pd.read_parquet(dest) if suf == ".parquet" else pd.read_csv(dest, dtype=str)
            rec.update(rows=len(d), columns=list(d.columns))
        elif suf in (".geojson", ".geoparquet"):
            g = gpd.read_parquet(dest) if suf == ".geoparquet" else gpd.read_file(dest)
            rec.update(rows=len(g), columns=[c for c in g.columns if c != "geometry"], crs="EPSG:4326")
        files.append(rec)

if check_only:
    print("build identical to data/" if not diffs else f"differs from data/: {diffs}")
    sys.exit(1 if diffs else 0)

src = C.sources()
meta = dict(
    title="romania-uat: Romanian administrative units (UAT) keyed on SIRUTA",
    edition=C.ANCPI_VERSION,
    generated=datetime.date.today().isoformat(),
    key="siruta (text); natcode = alias; gisco_id = RO_<siruta>",
    crs=dict(measure="EPSG:3844 (Stereo70) for lengths and areas", delivery="EPSG:4326 for geometries"),
    previous_edition=dict(version=C.PREV_ANCPI_VERSION,
                          published_as=["data/cc-by-4.0/adjacency_changes.csv", "data/cc-by-4.0/uat_changes.csv"]),
    border_status_version=f"ANCPI {C.GSO_LINE_VERSION} (geo-spatial.org ro_admin_lau_line, "
                          f"Last-Modified {src['gso_lau_line'].get('last_modified', '')})",
    sources={k: dict(version=v.get("version", ""), url=v.get("url", ""), licence=v.get("licence", ""),
                     downloaded=v.get("downloaded", ""), **({"received": v["received"]} if "received" in v else {}),
                     **({"original": {v["original"]["file"]: v["original"]["sha256"]}} if "original" in v else {}),
                     files={f: m["sha256"] for f, m in v["files"].items()}) for k, v in src.items()},
    files=files,
)
C.write_json(C.ROOT / "metadata.json", meta)
print("metadata.json:", len(files), "files")
