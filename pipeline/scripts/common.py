"""Shared helpers: paths, reading SIRUTA and the ANCPI polygons, clean names.

Paths (all can be overridden with environment variables):
  RAW_DIR   source downloads, not versioned            (default pipeline/raw)
  WORK_DIR  intermediate files, not versioned           (default pipeline/work)
  OUT_DIR   flat build output before publishing          (default pipeline/build)
  PREV_DIR  full outputs of the previous edition, only needed to recompute the edition diff
            (folder with adjacency.csv and uat.csv of the 2025-03-24 edition; optional)
"""
import json, os, re, unicodedata
from pathlib import Path
import pandas as pd
import geopandas as gpd

PIPE = Path(__file__).resolve().parents[1]
ROOT = PIPE.parent
RAW = Path(os.environ.get("RAW_DIR", PIPE / "raw"))
WORK = Path(os.environ.get("WORK_DIR", PIPE / "work"))
OUT = Path(os.environ.get("OUT_DIR", PIPE / "build"))
PREV_OUT = Path(os.environ["PREV_DIR"]) if os.environ.get("PREV_DIR") else None
DATA = ROOT / "data"  # published files, one folder per licence
REF = PIPE / "reference"  # frozen reference lists for QA and manual inputs
SOURCES_JSON = PIPE / "sources.json"  # provenance of every source file (URL, date, version, real type, SHA-256)
for d in (RAW, WORK, OUT):
    d.mkdir(parents=True, exist_ok=True)

ANCPI_VERSION = "2026-07-09"
PREV_ANCPI_VERSION = "2025-03-24"
GSO_LINE_VERSION = "2025-03-24"  # ANCPI topology behind the geo-spatial.org boundary line (file dated 18 Aug 2025)
CRS_WORK = 3844  # Stereo70, working CRS (lengths in meters)
CLUJ_JUD = "12"
CLUJ_NAPOCA = "54975"
# SIRUTA TIP codes for UAT level units; the labels are the official Romanian category names and are kept in the data
UAT_TIP = {"1": "municipiu resedinta de judet", "2": "oras", "3": "comuna", "4": "municipiu", "6": "sector"}
TOWN_TIP = {"1", "2", "4"}  # towns and municipalities (SIRUTA level)
SEAT_TIP = {"9", "17", "22"}  # the locality that is the seat of a municipality / town / commune

SMALL = {"de", "din", "la", "pe", "cu", "lui", "sub", "peste", "si", "și", "in", "în", "a", "cel"}


def fix_cedilla(s):
    return s.replace("Ş", "Ș").replace("ş", "ș").replace("Ţ", "Ț").replace("ţ", "ț")


def norm_text(s):
    """Spelling normalization: NFC, cedilla to comma below (S, T), A / I with inverted breve (SIRUTA 2023) to A / I
    with circumflex, repeated whitespace to one space, no spaces around hyphens."""
    s = unicodedata.normalize("NFC", s)
    s = s.replace("Ȃ", "Â").replace("ȃ", "â").replace("Ȋ", "Î").replace("ȋ", "î")
    s = fix_cedilla(s)
    s = re.sub(r"\s+", " ", s).strip()
    return re.sub(r"\s*-\s*", "-", s)


def nice_name(denloc):
    s = norm_text(denloc)
    s = re.sub(r"^(MUNICIPIUL|ORAȘ|ORAŞ)\s+", "", s)
    # initials as in SIRUTA, with a space before the surname: "C.A.ROSETTI" -> "C.A. Rosetti", "I.CUZA" -> "I. Cuza"
    s = re.sub(r"(?<![^\W\d_])([^\W\d_])\.(?=[^\W\d_]{2,})", r"\1. ", s)
    out = []
    for i, w in enumerate(s.split(" ")):
        lw = w.lower()
        if i > 0 and lw in SMALL:
            out.append(lw)
        else:
            out.append(re.sub(r"(^|[-.])(\w)", lambda m: m.group(1) + m.group(2).upper(), lw))
    return " ".join(out)


def sources():
    return json.loads(SOURCES_JSON.read_text())


def siruta():
    s = pd.read_csv(RAW / "siruta_s1_2026.csv", sep=";", encoding="utf-8-sig", dtype=str)
    s["SIRUTA"] = s.SIRUTA.str.strip()
    s["SIRSUP"] = s.SIRSUP.str.strip()
    return s


def counties(s):
    c = s[s.TIP == "40"].copy()
    c["county"] = c.DENLOC.map(lambda x: nice_name(re.sub(r"^JUDEȚUL\s+", "", norm_text(x))))
    return dict(zip(c.JUD, c.county))


def ancpi_raw():
    """ANCPI 2026-07-09 polygons as served (native EPSG:3844), all fields."""
    src = sources()["ancpi_uat"]
    parts = [gpd.read_file(RAW / f) for f in src["files"]]
    g = pd.concat(parts, ignore_index=True)
    g = gpd.GeoDataFrame(g, geometry="geometry", crs=parts[0].crs)
    assert g.crs.to_epsg() == CRS_WORK, g.crs
    g["siruta"] = g.nationalCode.astype(str).str.strip()
    g["begin_version"] = pd.to_datetime(g.beginLifespanVersion, unit="ms", utc=True).dt.date.astype(str) \
        if g.beginLifespanVersion.dtype.kind in "if" else pd.to_datetime(g.beginLifespanVersion, utc=True).dt.date.astype(str)
    return g


def ancpi_prev():
    """Previous ANCPI edition 2025-03-24 (Hub shapefile in EPSG:4326, reprojected to 3844), used only for the diff."""
    g = gpd.read_file("zip://" + str(RAW / "ancpi_uat.zip"))
    g["siruta"] = g.nationalCo.astype(str).str.strip()
    return g.to_crs(CRS_WORK)


def has_prev_edition():
    """True if the inputs needed to recompute the 2025-03-24 -> 2026-07-09 diff are present."""
    return bool(PREV_OUT) and (PREV_OUT / "adjacency.csv").exists() and (PREV_OUT / "uat.csv").exists() \
        and (RAW / "ancpi_uat.zip").exists()


def published(name):
    """Path of a file already published in data/<licence>/ (used when the previous edition is not available)."""
    hits = sorted(DATA.glob(f"*/{name}"))
    if not hits:
        raise FileNotFoundError(f"{name} not found under {DATA}")
    return hits[0]


def uats():
    """ANCPI polygons with SIRUTA attributes, in EPSG:3844."""
    g = ancpi_raw()
    g["ancpi_version"] = g.inspireId_versionId.astype(str)
    g["ancpi_level"] = g.nationalLevelName_1
    g = g[["siruta", "name_1", "ancpi_version", "ancpi_level", "geometry"]]
    s = siruta()
    u = s[s.TIP.isin(UAT_TIP.keys())][["SIRUTA", "DENLOC", "JUD", "TIP", "SIRSUP"]]
    g = g.merge(u, left_on="siruta", right_on="SIRUTA", how="left", validate="1:1")
    cn = counties(s)
    g["name"] = g.DENLOC.map(lambda x: nice_name(x) if isinstance(x, str) else None)
    g["name_siruta"] = g.DENLOC.map(lambda x: norm_text(x) if isinstance(x, str) else None)
    g["county"] = g.JUD.map(cn)
    g["tip_siruta"] = g.TIP
    g["level"] = g.TIP.map(UAT_TIP)
    g["county_code"] = g.JUD
    jud_siruta = dict(zip(s[s.TIP == "40"].JUD, s[s.TIP == "40"].SIRUTA))
    g["county_siruta"] = g.JUD.map(jud_siruta)
    g["siruta_parent"] = g.SIRSUP
    g["natcode"] = g.siruta
    g["gisco_id"] = "RO_" + g.siruta
    return g.drop(columns=["SIRUTA", "DENLOC", "TIP", "JUD", "SIRSUP"]).reset_index(drop=True)


def write_json(p, obj):
    Path(p).write_text(json.dumps(obj, indent=2, ensure_ascii=False))
