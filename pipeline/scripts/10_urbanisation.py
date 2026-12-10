"""Step 10: the official degree of urbanisation (DEGURBA) and the functional urban area (FUA) of every UAT, from the
Eurostat table of local administrative units (LAU) for 2024, keyed on SIRUTA.

  python 10_urbanisation.py     download (if not in RAW_DIR), build OUT_DIR/urbanisation.csv, run the checks

Source: Eurostat, "Local Administrative Units (LAU)", file EU-27-LAU-2024-NUTS-2024.xlsx, sheet RO
(https://ec.europa.eu/eurostat/web/nuts/local-administrative-units). The sheet has one row per Romanian LAU and its
"LAU CODE" is the SIRUTA code, so the join with uat.csv is exact. Reuse: Eurostat copyright notice
(https://ec.europa.eu/eurostat/help/copyright-notice), CC BY 4.0, source to be acknowledged as
"Source: Eurostat, [title of the product], [link], [access date]" and changes to be stated.

Columns kept: DEGURBA (1 cities, 2 towns and suburbs, 3 rural areas), CITY ID / CITY NAME and FUA ID / FUA_NAME, which
are Eurostat classifications. Columns NOT kept: POPULATION and TOTAL AREA, which the file marks as supplied by the
country and not validated by Eurostat (this repository has population.csv and area_km2 for those).

Bucharest: the table lists it only as a whole (SIRUTA 179132), never by sector. The figure is stored on the extra row
179132, as in population.csv, and the six sector rows are left empty with a note: a class of the whole city is not
copied onto its parts.

A functional urban area is a city plus its commuting zone: the units where at least 15 % of employed residents work
in the city (EU-OECD definition). Membership is a yes or no per unit, not a count of commuters.

Standard library only (the .xlsx is read as the zip of XML files it is). The SHA-256 of the file is fixed below; the
script stops if Eurostat has replaced the file, so that a rebuild cannot silently change the table. It exits with
code 1 if a check fails."""
import csv, datetime, hashlib, json, os, re, sys, unicodedata, urllib.request, zipfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

PIPE = Path(__file__).resolve().parents[1]
ROOT = PIPE.parent
RAW = Path(os.environ.get("RAW_DIR", PIPE / "raw"))
OUT = Path(os.environ.get("OUT_DIR", PIPE / "build"))
SOURCES_JSON = PIPE / "sources.json"
for d in (RAW, OUT):
    d.mkdir(parents=True, exist_ok=True)

YEAR = "2024"
FILE = "EU-27-LAU-2024-NUTS-2024.xlsx"
URL = f"https://ec.europa.eu/eurostat/documents/345175/501971/{FILE}"
PAGE = "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units"
NOTICE = "https://ec.europa.eu/eurostat/help/copyright-notice"
SHA256 = "893ba7c907c2dc493bb083ab5c8ec92fa0cf4925886564d716bdb5a5b90869d0"
SHEET = "RO"
BUCHAREST = "179132"
LABELS = {"1": "cities", "2": "towns and suburbs", "3": "rural areas"}
EXPECTED = {"rows": 3181, "degurba": {"1": 36, "2": 437, "3": 2708}, "fuas": 32, "fua_units": 1400, "cities": 32}
# LAU names that are spelled differently from SIRUTA (same unit, same code); anything else stops the build
NAME_VARIANTS = {"63394": "Municipiul Sfântul Gheorghe", "77601": "Suhurului", "179310": "Dobroiești"}
COLUMNS = ["siruta", "degurba", "degurba_label_en", "city_id", "city_name", "fua_id", "fua_name", "source_year", "note"]
SECTOR_NOTE = (f"not classified by sector: the Eurostat LAU {YEAR} table lists Bucharest only as a whole "
               f"(row {BUCHAREST} of this file)")
CITY_NOTE = ("Bucharest as a whole (all six sectors), as listed by Eurostat; not a UAT row in uat.csv. Its class is "
             "not copied to the sector rows")
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "p": "http://schemas.openxmlformats.org/package/2006/relationships"}


def fail(msg):
    sys.exit(f"ERROR 10_urbanisation: {msg}")


def sha256(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def fix(s):
    """Romanian spelling as in the rest of the tables: NFC, S and T with comma below."""
    s = unicodedata.normalize("NFC", s.strip())
    return s.replace("Ş", "Ș").replace("ş", "ș").replace("Ţ", "Ț").replace("ţ", "ț")


def plain(s):
    """Upper case without diacritics, punctuation or the type prefix, for comparing LAU names with SIRUTA names."""
    s = unicodedata.normalize("NFKD", s.upper())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"^(MUNICIPIUL|ORAS)\s+", "", s)
    return re.sub(r"[^A-Z0-9]+", "", s)


def same_name(a, b):
    """Equal without diacritics, allowing the a / i spelling variants of the same vowel (Râmetea / Rimetea)."""
    a, b = plain(a), plain(b)
    return a == b or (len(a) == len(b) and all(x == y or {x, y} == {"A", "I"} for x, y in zip(a, b)))


def read_sheet(path, sheet):
    """Rows of one sheet of an .xlsx as lists of strings (cells by column letter, empty cells as '')."""
    with zipfile.ZipFile(path) as z:
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rid = {s.get("name"): s.get(f"{{{NS['r']}}}id") for s in wb.find("m:sheets", NS)}
        if sheet not in rid:
            fail(f"sheet {sheet} not found in {path.name}")
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        target = {r.get("Id"): r.get("Target") for r in rels.findall("p:Relationship", NS)}[rid[sheet]]
        shared = ["".join(t.text or "" for t in si.iter(f"{{{NS['m']}}}t"))
                  for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS)]
        rows = []
        for row in ET.fromstring(z.read("xl/" + target.lstrip("/").removeprefix("xl/"))).iter(f"{{{NS['m']}}}row"):
            cells = {}
            for c in row.findall("m:c", NS):
                col = re.match(r"[A-Z]+", c.get("r")).group(0)
                idx = 0
                for ch in col:
                    idx = idx * 26 + ord(ch) - 64
                v = c.find("m:v", NS)
                if c.get("t") == "s":
                    val = shared[int(v.text)] if v is not None else ""
                elif c.get("t") == "inlineStr":
                    val = "".join(t.text or "" for t in c.iter(f"{{{NS['m']}}}t"))
                else:
                    val = v.text if v is not None and v.text is not None else ""
                cells[idx - 1] = val.strip()
            rows.append([cells.get(i, "") for i in range(max(cells) + 1)] if cells else [])
    return rows


def code(v):
    """A code cell as a digit string: Excel stores 54975 as the number 54975 (or 54975.0)."""
    return re.sub(r"\.0+$", "", v)


# 1. download ---------------------------------------------------------------------------------------------------
src_file = RAW / FILE
if not src_file.exists():
    req = urllib.request.Request(URL, headers={"User-Agent": "romania-uat-pipeline/1.0"})
    with urllib.request.urlopen(req, timeout=600) as r:
        src_file.write_bytes(r.read())
digest = sha256(src_file)
if digest != SHA256:
    fail(f"{FILE} has SHA-256 {digest}, expected {SHA256}. Eurostat has replaced the file: review the differences, "
         "then update SHA256 and EXPECTED in this script")

sources = json.loads(SOURCES_JSON.read_text())
prev = sources.get("eurostat_lau_2024", {})
sources["eurostat_lau_2024"] = dict(
    id="eurostat_lau_2024", version=f"LAU {YEAR} (NUTS 2024), sheet {SHEET}", filetype="zip", url=URL, page=PAGE,
    publisher="Eurostat (European Commission)",
    licence=f"CC BY 4.0 (Eurostat copyright notice, {NOTICE}, checked 2026-12-09): reuse authorized provided the "
            "source is acknowledged and changes are stated",
    attribution=f"Source: Eurostat, Local Administrative Units (LAU) {YEAR}, {PAGE}, accessed 2026-12-09",
    note="columns used: LAU CODE, LAU NAME NATIONAL (check only), DEGURBA, CITY ID, CITY NAME, FUA ID, FUA_NAME; "
         "POPULATION and TOTAL AREA are not used (supplied by the country, not validated by Eurostat)",
    downloaded=prev.get("downloaded") if prev.get("files", {}).get(FILE, {}).get("sha256") == digest
    else datetime.date.today().isoformat(),
    files={FILE: dict(bytes=src_file.stat().st_size, sha256=digest, real_type="zip")},
)
SOURCES_JSON.write_text(json.dumps(sources, indent=2, ensure_ascii=False))

# 2. parse ------------------------------------------------------------------------------------------------------
rows = read_sheet(src_file, SHEET)
head = [h.strip() for h in rows[0]]
need = ["LAU CODE", "EU LAU CODE", "LAU NAME NATIONAL", "DEGURBA", "CITY ID", "CITY NAME", "FUA ID", "FUA_NAME"]
if any(h not in head for h in need):
    fail(f"sheet {SHEET}: expected the columns {need}, found {head}")
col = {h: head.index(h) for h in need}
lau = []
for r in rows[1:]:
    r = r + [""] * (len(head) - len(r))
    if not any(r):
        continue
    lau.append({h: r[i] for h, i in col.items()})
for x in lau:
    x["LAU CODE"] = code(x["LAU CODE"])
    x["DEGURBA"] = code(x["DEGURBA"])
    for h in ("CITY NAME", "FUA_NAME"):
        x[h] = fix(x[h])
by_code = {x["LAU CODE"]: x for x in lau}

# 3. join on the UAT list -----------------------------------------------------------------------------------------
hits = sorted((ROOT / "data").glob("*/uat.csv"))
uat_path = OUT / "uat.csv" if (OUT / "uat.csv").exists() else (hits[0] if hits else None)
if uat_path is None:
    fail("uat.csv not found in OUT_DIR or under data/")
uat = list(csv.DictReader(open(uat_path, encoding="utf-8")))
sector_codes = {u["siruta"] for u in uat if u["level"] == "sector"}


def record(siruta, x, note=""):
    if x is None:
        return dict(siruta=siruta, degurba="", degurba_label_en="", city_id="", city_name="", fua_id="", fua_name="",
                    source_year=YEAR, note=note)
    return dict(siruta=siruta, degurba=x["DEGURBA"], degurba_label_en=LABELS.get(x["DEGURBA"], ""),
                city_id=x["CITY ID"], city_name=x["CITY NAME"], fua_id=x["FUA ID"], fua_name=x["FUA_NAME"],
                source_year=YEAR, note=note)


out = [record(u["siruta"], None, SECTOR_NOTE) if u["siruta"] in sector_codes
       else record(u["siruta"], by_code.get(u["siruta"]), "" if u["siruta"] in by_code else f"not listed in the Eurostat LAU {YEAR} table")
       for u in uat]
out.append(record(BUCHAREST, by_code.get(BUCHAREST), CITY_NOTE))
with open(OUT / "urbanisation.csv", "w", encoding="utf-8", newline="") as f:
    w = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader()
    w.writerows(out)

# 4. checks -----------------------------------------------------------------------------------------------------
codes = {u["siruta"] for u in uat}
lau_codes = [x["LAU CODE"] for x in lau]
degurba = Counter(x["DEGURBA"] for x in lau)
fua_names, city_names, fua_cities = {}, {}, {}
for x in lau:
    if x["FUA ID"]:
        fua_names.setdefault(x["FUA ID"], set()).add(x["FUA_NAME"])
    if x["CITY ID"]:
        city_names.setdefault(x["CITY ID"], set()).add(x["CITY NAME"])
        fua_cities.setdefault(x["FUA ID"], set()).add(x["CITY ID"])
names = {u["siruta"]: u["name_siruta"] for u in uat}
name_diff = [(c, fix(x["LAU NAME NATIONAL"]), names[c]) for c, x in by_code.items()
             if c in names and not same_name(x["LAU NAME NATIONAL"], names[c])]
units = [r for r in out if r["siruta"] != BUCHAREST]
checks = [
    (f"sheet {SHEET} has {EXPECTED['rows']:,} rows with unique codes written as digits",
     len(lau) == EXPECTED["rows"] and len(set(lau_codes)) == len(lau) and all(c.isdigit() and not c.startswith("0") for c in lau_codes)),
    ("EU LAU CODE is RO_<SIRUTA> on every row", all(x["EU LAU CODE"] == f"RO_{x['LAU CODE']}" for x in lau)),
    ("every LAU code is a UAT of uat.csv or 179132", set(lau_codes) <= codes | {BUCHAREST}),
    ("the only UATs missing from the table are the six Bucharest sectors", codes - set(lau_codes) == sector_codes and len(sector_codes) == 6),
    (f"LAU names agree with SIRUTA without diacritics, except the {len(NAME_VARIANTS)} known spelling variants",
     {c: n for c, n, _ in name_diff} == NAME_VARIANTS),
    ("DEGURBA is 1, 2 or 3 on every row", set(degurba) <= set(LABELS)),
    ("DEGURBA counts: 36 cities, 437 towns and suburbs, 2,708 rural areas", dict(degurba) == EXPECTED["degurba"]),
    ("FUA: an id of the form RO###F with exactly one name, name and id filled together",
     all(re.fullmatch(r"RO\d{3}F", k) and len(v) == 1 and "" not in v for k, v in fua_names.items())
     and all(bool(x["FUA ID"]) == bool(x["FUA_NAME"]) for x in lau)),
    (f"FUA: {EXPECTED['fuas']} areas with {EXPECTED['fua_units']:,} units in all",
     len(fua_names) == EXPECTED["fuas"] and sum(1 for x in lau if x["FUA ID"]) == EXPECTED["fua_units"]),
    ("city: an id of the form RO###C with exactly one name, name and id filled together",
     all(re.fullmatch(r"RO\d{3}C", k) and len(v) == 1 and "" not in v for k, v in city_names.items())
     and all(bool(x["CITY ID"]) == bool(x["CITY NAME"]) for x in lau)),
    (f"city: {EXPECTED['cities']} cities; a unit has a city id exactly when its DEGURBA is 1",
     len(city_names) == EXPECTED["cities"] and all((x["DEGURBA"] == "1") == bool(x["CITY ID"]) for x in lau)),
    ("every FUA is built around exactly one city, with the same number (RO002C in RO002F)",
     set(fua_cities) == set(fua_names) and all(v == {k[:-1] + "C"} for k, v in fua_cities.items())),
    ("output: one row per UAT plus 179132, codes unique", len(out) == len(uat) + 1 and len({r["siruta"] for r in out}) == len(out)),
    ("output: the six sector rows are empty and carry the note; every other UAT has a class",
     all((r["degurba"] == "" and r["fua_id"] == "" and r["note"] == SECTOR_NOTE) if r["siruta"] in sector_codes else r["degurba"] in LABELS for r in units)),
    ("output: 179132 carries the class Eurostat gives to Bucharest as a whole",
     by_code.get(BUCHAREST, {}).get("DEGURBA") == out[-1]["degurba"] != ""),
    ("output: no cedilla in names", not any(ch in r["city_name"] + r["fua_name"] for r in out for ch in "ŞşŢţ")),
]
print(f"Eurostat LAU {YEAR}, sheet {SHEET}: {len(lau):,} rows; DEGURBA " + ", ".join(f"{k}: {degurba[k]:,}" for k in sorted(degurba))
      + f"; {len(fua_names)} FUAs with {sum(1 for x in lau if x['FUA ID']):,} units; {len(city_names)} cities on "
      + f"{sum(1 for x in lau if x['CITY ID'])} units")
for d in name_diff[:20]:
    print("name spelled differently (LAU, SIRUTA):", d)
bad = [n for n, ok in checks if not ok]
for n, ok in checks:
    print("OK  " if ok else "FAIL", n)
sys.exit(1 if bad else 0)
