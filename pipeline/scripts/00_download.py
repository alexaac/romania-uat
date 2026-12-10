"""Step 0: download the sources into RAW_DIR (default pipeline/raw) and write pipeline/sources.json
(URL, date, version, real file type, SHA-256, licence). Files already present are not downloaded again (their
sources.json entry is kept). OSM extract: read from OSM_PBF (environment variable) if set, otherwise downloaded from
Geofabrik.

UAT boundaries come from the ANCPI service AUAdministrativeUnitRomania (version 2026-07-09), queried in the native
CRS EPSG:3844 (no reprojection). The script stops with an error if the version or the feature count differs from
what is expected (ANCPI_VERSION, ANCPI_COUNT). The previous edition (2025-03-24, ancpi_uat.zip) is only used for
the edition diff and can no longer be downloaded; see docs/SOURCES-AND-LICENSES.md."""
import codecs, datetime, hashlib, json, os, shutil, sys, urllib.parse, urllib.request
from pathlib import Path

PIPE = Path(__file__).resolve().parents[1]
RAW = Path(os.environ.get("RAW_DIR", PIPE / "raw"))
RAW.mkdir(parents=True, exist_ok=True)
SRC_JSON = PIPE / "sources.json"
UA = {"User-Agent": "romania-uat-pipeline/1.0"}

ANCPI_VERSION = os.environ.get("ANCPI_VERSION", "2026-07-09")  # beginLifespanVersion expected on every feature
ANCPI_COUNT = 3186
ANCPI_ITEM = "34caa6c03a5442908871e35a977d643d"
ANCPI_FS = "https://services-eu1.arcgis.com/tt6hwS9xmcvnRjQC/arcgis/rest/services/AUAdministrativeUnitRomania/FeatureServer/1"
ANCPI_PAGE = 2000  # maxRecordCount of the service
ANCPI_PARTS = [f"ancpi_uat_{ANCPI_VERSION}_p{i}.geojson" for i in range((ANCPI_COUNT + ANCPI_PAGE - 1) // ANCPI_PAGE)]
GSO_LICENCE = ("no licence stated on the dataset; geo-spatial.org site footer: CC BY-SA 4.0, "
               "so treated as CC BY-SA 4.0")

SOURCES = [
    dict(id="ancpi_uat", files=ANCPI_PARTS, version=ANCPI_VERSION, filetype="geojson",
         url=ANCPI_FS + "/query",
         query="where=1=1&outFields=*&outSR=3844&orderByFields=OBJECTID&resultOffset=<0|2000>&resultRecordCount=2000&f=geojson",
         page="https://data.gov.ro/dataset/unitati-administrativ-teritoriale-api",
         item=f"https://www.arcgis.com/sharing/rest/content/items/{ANCPI_ITEM}?f=json",
         publisher="ANCPI", licence="CC BY 4.0 (as stated on data.gov.ro and on the ArcGIS item, checked 2026-12-07)",
         crs="native EPSG:3844 (outSR=3844, no reprojection)",
         note="UAT boundaries (INSPIRE AU, AdministrativeUnit at UAT level), service AUAdministrativeUnitRomania, "
              "beginLifespanVersion 2026-07-09, item modified 2026-11-18"),
    dict(id="siruta", file="siruta_s1_2026.csv", filetype="csv",
         url="https://data.gov.ro/dataset/721c9059-5f87-4c79-9854-a1d5c18f58d5/resource/dac903f0-32b5-489a-89e7-2c80d96cf68d/download/siruta_s1_2026.csv",
         page="https://data.gov.ro/dataset/siruta_s1-2026", version="S1 2026",
         publisher="INS", licence="CC BY 4.0", note="SIRUTA classification, first half of 2026"),
    dict(id="gso_lau_line", file="ro_admin_lau_line.gpkg", filetype="sqlite",
         url="https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_line.gpkg",
         page="https://geo-spatial.org/ghiduri/procesari-etl/administrative-boundaries/ro-admin-lau-line",
         publisher="geo-spatial.org (from the ANCPI 2025-03-24 topology)", licence=GSO_LICENCE,
         note="UAT boundary segments with leftId / rightId / legalStat; reflects ANCPI 2025-03-24, not 2026-07-09"),
    dict(id="gso_localitati", file="ro_localitati_punct.gpkg", filetype="sqlite",
         url="https://geo-spatial.org/vechi/file_download/29542",
         page="https://geo-spatial.org/vechi/download/romania-seturi-vectoriale",
         publisher="geo-spatial.org (geometry) + INS SIRUTA (attributes)",
         licence=GSO_LICENCE + " (older site: CC BY-SA 3.0)",
         note="13,750 locality points, state as of 2020-12-31, with a ghost field"),
    dict(id="osm", file="romania-latest.osm.pbf", filetype="osm_pbf",
         url="https://download.geofabrik.de/europe/romania-latest.osm.pbf",
         page="https://download.geofabrik.de/europe/romania.html",
         publisher="OpenStreetMap contributors (Geofabrik extract)", licence="ODbL 1.0",
         note="National extract; used for place nodes with siruta:code, town halls and the road network"),
]
# previous edition, kept locally only for the diff (the source can no longer be downloaded)
PREVIOUS = dict(id="ancpi_uat_2025", file="ancpi_uat.zip", filetype="zip", version="2025-03-24",
                url="https://open-data-ancpi.hub.arcgis.com/api/download/v1/items/466b7199c19f4904831e14bc7f407af9/shapefile?layers=1",
                publisher="ANCPI", licence="CC BY 4.0",
                note="Previous edition (Hub shapefile, EPSG:4326). On 2026-12-07 the download answered 403 and the old "
                     "FeatureServer required a token; a local copy from 2026-10-15 is used only for the 2025 -> 2026 diff.")


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def real_type(p):
    """Real file type from the first bytes (magic bytes), not from the extension."""
    head = Path(p).open("rb").read(64)
    if head.startswith(b"PK\x03\x04"):
        return "zip"  # XLSX too; a "CSV" that is really XLSX comes out as "zip"
    if head.startswith(b"SQLite format 3\x00"):
        return "sqlite"  # GeoPackage
    if b"OSMHeader" in head:
        return "osm_pbf"
    if head.startswith(b"\xd0\xcf\x11\xe0"):
        return "ole2"  # legacy XLS / DOC
    t = head.lstrip(b"\xef\xbb\xbf").lstrip()
    if t.startswith(b"{"):
        return "geojson" if b'"FeatureCollection"' in Path(p).open("rb").read(4096) else "json"
    try:
        codecs.getincrementaldecoder("utf-8")().decode(Path(p).open("rb").read(65536), final=False)
        return "csv"
    except UnicodeDecodeError:
        return "unknown"


def get(url, params=None, timeout=600, method="GET"):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA, method=method), timeout=timeout)


def fail(msg):
    sys.exit(f"ERROR 00_download: {msg}")


def ancpi_download(rec):
    count = json.load(get(rec["url"], dict(where="1=1", returnCountOnly="true", f="json")))["count"]
    if count != ANCPI_COUNT:
        fail(f"the ANCPI service has {count} features, expected {ANCPI_COUNT}")
    for i, name in enumerate(ANCPI_PARTS):
        q = dict(where="1=1", outFields="*", outSR="3844", orderByFields="OBJECTID", resultOffset=i * ANCPI_PAGE,
                 resultRecordCount=ANCPI_PAGE, f="geojson")
        print("downloading ANCPI part", i)
        with get(rec["url"], q) as r, open(RAW / name, "wb") as f:
            shutil.copyfileobj(r, f)
    item = json.load(get(rec["item"].split("?")[0], dict(f="json"), timeout=60))
    rec["item_modified"] = datetime.datetime.fromtimestamp(item["modified"] / 1000, datetime.UTC).isoformat()


def ancpi_check(rec):
    """Single version = ANCPI_VERSION, 3,186 features, unique codes, coordinates in EPSG:3844."""
    feats = []
    for name in ANCPI_PARTS:
        d = json.loads((RAW / name).read_text())
        crs = (d.get("crs") or {}).get("properties", {}).get("name", "")
        if "3844" not in crs:
            fail(f"{name}: CRS {crs!r}, expected EPSG:3844")
        feats += d["features"]
    if len(feats) != ANCPI_COUNT:
        fail(f"the ANCPI files have {len(feats)} features, expected {ANCPI_COUNT}")
    codes = [f["properties"]["nationalCode"] for f in feats]
    if len(set(codes)) != ANCPI_COUNT:
        fail("duplicate nationalCode values in ANCPI")
    ver = {datetime.datetime.fromtimestamp(f["properties"]["beginLifespanVersion"] / 1000, datetime.UTC).date().isoformat()
           for f in feats}
    if ver != {ANCPI_VERSION}:
        fail(f"beginLifespanVersion {sorted(ver)}, expected {ANCPI_VERSION}")
    vid = {str(f["properties"]["inspireId_versionId"])[:8] for f in feats}
    if vid != {ANCPI_VERSION.replace("-", "")}:
        fail(f"inspireId_versionId {sorted(vid)}, expected {ANCPI_VERSION.replace('-', '')}*")
    x = feats[0]["geometry"]["coordinates"][0][0]
    x = x[0] if isinstance(x[0], (int, float)) else x[0][0]
    if not 100_000 < x < 1_000_000:
        fail(f"coordinate x={x} is not in EPSG:3844")
    rec["n_features"] = len(feats)
    rec["begin_lifespan_version"] = ANCPI_VERSION


def main():
    old = json.loads(SRC_JSON.read_text()) if SRC_JSON.exists() else {}
    out = {}
    for s in SOURCES:
        files = s.get("files", [s.get("file")])
        rec = dict(s)
        if all((RAW / f).exists() for f in files) and s["id"] in old and old[s["id"]].get("version", s.get("version")) == s.get("version"):
            rec = dict(old[s["id"]])
            print("ok (present)", ", ".join(files))
        elif s["id"] == "ancpi_uat":
            ancpi_download(rec)
            rec["downloaded"] = datetime.date.today().isoformat()
        elif s["id"] == "osm" and os.environ.get("OSM_PBF") and Path(os.environ["OSM_PBF"]).exists():
            src = Path(os.environ["OSM_PBF"])
            print("copying local OSM extract", src)
            shutil.copyfile(src, RAW / s["file"])
            rec["obtained_from"] = f"local copy of the same Geofabrik extract ({src.name})"
            rec["downloaded"] = datetime.date.today().isoformat()
        else:
            dest = RAW / s["file"]
            if not dest.exists():
                print("downloading", s["url"])
                with get(s["url"]) as r, open(dest, "wb") as f:
                    shutil.copyfileobj(r, f)
                rec["downloaded"] = datetime.date.today().isoformat()
            else:
                rec["downloaded"] = old.get(s["id"], {}).get("downloaded", datetime.date.today().isoformat())
        # descriptive fields always come from SOURCES (licence, notes); measured fields are recomputed
        for k in ("url", "page", "publisher", "licence", "note", "version", "crs", "query", "item", "filetype"):
            if k in s:
                rec[k] = s[k]
        if s["id"] == "ancpi_uat":
            ancpi_check(rec)
        if s["id"] == "gso_lau_line" and "last_modified" not in rec:
            try:
                h = get(s["url"], method="HEAD", timeout=60).headers
                rec["last_modified"] = h.get("Last-Modified", "")
                rec["remote_bytes"] = int(h.get("Content-Length") or 0)
            except Exception as e:  # source not answering: recorded as unknown, never invented
                rec["last_modified"] = ""
                print("warning: cannot read Last-Modified for the geo-spatial.org line:", e)
        for k in ("file", "files", "bytes", "sha256"):
            rec.pop(k, None)
        rec["files"] = {}
        for f in files:
            t = real_type(RAW / f)
            if t != s["filetype"]:
                fail(f"{f}: real type {t}, expected {s['filetype']}")
            rec["files"][f] = dict(bytes=(RAW / f).stat().st_size, sha256=sha256(RAW / f), real_type=t)
        out[s["id"]] = rec
    p = dict(PREVIOUS)
    if (RAW / p["file"]).exists():
        prev = old.get("ancpi_uat_2025") or {}
        p["downloaded"] = prev.get("downloaded", "2026-10-15")
        f = p.pop("file")
        p["files"] = {f: dict(bytes=(RAW / f).stat().st_size, sha256=sha256(RAW / f), real_type=real_type(RAW / f))}
        out["ancpi_uat_2025"] = p
    elif "ancpi_uat_2025" in old:
        out["ancpi_uat_2025"] = old["ancpi_uat_2025"]  # keep the provenance record even without the local copy
    SRC_JSON.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print("written", SRC_JSON)


if __name__ == "__main__":
    sys.exit(main())
