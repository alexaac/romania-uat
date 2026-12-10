"""Step 8: population by domicile on 1 January per UAT, from INS TEMPO-Online matrix POP107D, keyed on SIRUTA, plus the
official figures of the six Bucharest sectors from the INS Bucharest Regional Statistics Office (DRSMB).

  python 08_population.py          download (if not in RAW_DIR), build OUT_DIR/population.csv, run the checks

Sources:
  - INS, TEMPO-Online, table POP107D "Populatia dupa domiciliu la 1 ianuarie pe grupe de varsta si varste, sexe, judete
    si localitati" (total of all ages, both sexes), read through the public TEMPO JSON service, one request per county.
    TEMPO is published on data.gov.ro as "Baza de date statistice TEMPO" under CC BY 4.0.
  - POP107D lists Bucharest only as a whole (SIRUTA 179132). The six sectors come from the INS table "Populatia dupa
    domiciliu la 1 ianuarie 2026 pe grupe de varsta si sexe la nivelul Municipiului Bucuresti si a sectoarelor
    administrative - date definitive" of the Bucharest Regional Statistics Office (Directia Regionala de Statistica a
    Municipiului Bucuresti, DRSMB), which publishes the figures on https://www.bucuresti.insse.ro/; the table was
    provided on request on 2026-12-08. Same definition (domicile) and reference date as POP107D. Reuse is authorized
    by DRSMB provided the source is clearly and precisely indicated (see docs/SOURCES-AND-LICENSES.md).
    The totals (all ages) are versioned as pipeline/reference/ins_bucharest_sectors_2026-01-01.csv; the original .xls
    is not redistributed. Its size and SHA-256 are fixed below as provenance. With INS_SECTOR_XLS=<path to the
    original .xls> the script also checks the original (SHA-256, and that the CSV matches it, age groups included);
    that optional check needs the xlrd package (pip install xlrd==2.0.2).

The Bucharest total stays as one extra row, 179132, which is not a UAT in uat.csv. The script stops unless the six
sector figures add up exactly to the POP107D figure for 179132.

The year is fixed by POP_YEAR (default below) so that a rebuild gives the same table; the script warns if TEMPO
already has a later year. The sector table exists only for 2026. TEMPO figures can be revised: the SHA-256 of the
downloaded file is recorded in sources.json. The script exits with code 1 if a check fails."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datetime, hashlib, json, re, unicodedata, urllib.request
from pathlib import Path
import pandas as pd
import common as C

POP_YEAR = os.environ.get("POP_YEAR", "2026")
MATRIX = "POP107D"
BASE = "http://statistici.insse.ro:8077/tempo-ins"
META_URL = f"{BASE}/matrix/{MATRIX}"
DATA_URL = f"{BASE}/matrix/dataSet/{MATRIX}"
PAGE = "https://data.gov.ro/dataset/baza-de-date-statistice-tempo"
LICENCE = ("CC BY 4.0 (data.gov.ro dataset 'Baza de date statistice TEMPO', published by INS: "
           "license_id CC-BY-4.0, schema:license https://creativecommons.org/licenses/by/4.0/, checked 2026-12-07)")
BUCHAREST = "179132"
SECTORS = {"1": "179141", "2": "179150", "3": "179169", "4": "179178", "5": "179187", "6": "179196"}  # SECTOR n -> SIRUTA
SECTOR_CSV = C.REF / "ins_bucharest_sectors_2026-01-01.csv"  # totals per unit, transcribed from the original .xls
SECTOR_XLS_NAME = "Populatia-dupa-domiciliu la 1 ianuarie 2026_Mun.-Buc.xls"  # original file name, as received
SECTOR_XLS_BYTES = 43008
SECTOR_XLS_SHA256 = "2f34ff890e68e52cbcf6cda261e99f42c3e2514cab96324418281afb9d674758"
SECTOR_YEAR = "2026"
SECTOR_RECEIVED = "2026-12-08"
SECTOR_URL = "https://www.bucuresti.insse.ro/"
SECTOR_SOURCE = ("INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on "
                 "1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on "
                 f"{SECTOR_RECEIVED}")
SECTOR_LICENCE = ("reuse authorized by DRSMB provided the source is clearly and precisely indicated (DRSMB email of "
                  "2026-12-08: 'utilizarea datelor statistice este autorizata numai cu indicarea clara si precisa a "
                  "sursei'); see docs/SOURCES-AND-LICENSES.md")
DEFINITION = "domicile"
UA = {"User-Agent": "romania-uat-pipeline/1.0", "Content-Type": "application/json"}
META_FILE = C.RAW / f"tempo_{MATRIX.lower()}_meta.json"
DATA_FILE = C.RAW / f"tempo_{MATRIX.lower()}_{POP_YEAR}.json"


def fetch(url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def sha256(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def plain(s):
    """Upper case without diacritics or punctuation, for comparing TEMPO labels with SIRUTA names."""
    s = unicodedata.normalize("NFKD", s.upper())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"^(MUNICIPIUL|ORAS)\s+", "", s)
    return re.sub(r"[^A-Z0-9]+", "", s)


# 1. download ---------------------------------------------------------------------------------------------------
if not META_FILE.exists():
    META_FILE.write_bytes(fetch(META_URL))
meta = json.loads(META_FILE.read_text())
dims = meta["dimensionsMap"]
by_label = lambda i, lab: [o for o in dims[i]["options"] if o["label"].strip() == lab]
years = sorted(o["label"].split()[-1] for o in dims[4]["options"])
if POP_YEAR not in years:
    sys.exit(f"ERROR 08_population: year {POP_YEAR} not in {MATRIX} (available up to {years[-1]})")
if years[-1] != POP_YEAR:
    print(f"note: {MATRIX} already has year {years[-1]}; this build uses POP_YEAR={POP_YEAR}")


def query(counties, localities):
    body = {"language": "ro", "matrixName": meta["matrixName"], "matrixDetails": meta["details"],
            "arr": [by_label(0, "Total"), by_label(1, "Total"), counties, localities,
                    by_label(4, f"Anul {POP_YEAR}"), dims[5]["options"]]}
    return json.loads(fetch(DATA_URL, body))  # header rows (dimension labels), then one row per locality


if not DATA_FILE.exists():
    out = {"matrix": MATRIX, "year": POP_YEAR, "national": query(by_label(2, "TOTAL"), by_label(3, "TOTAL")),
           "counties": {}}
    for c in dims[2]["options"]:
        if c["label"].strip() == "TOTAL":
            continue
        locs = [o for o in dims[3]["options"] if o["parentId"] == c["nomItemId"]]
        out["counties"][c["label"].strip()] = query([c], locs)
    DATA_FILE.write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, separators=(",", ":")))
raw = json.loads(DATA_FILE.read_text())

src = C.sources()
prev = src.get("tempo_pop107d", {})
src["tempo_pop107d"] = dict(
    id="tempo_pop107d", version=f"{MATRIX}, 1 January {POP_YEAR}", filetype="json",
    url=DATA_URL, query="POST, one request per county: age Total, sex Total, all localities of the county, "
                        f"Anul {POP_YEAR}, Numar persoane; plus one request for the national TOTAL",
    metadata_url=META_URL, page=PAGE, publisher="INS (Institutul National de Statistica), TEMPO-Online",
    licence=LICENCE, definition=meta.get("definitie", "").split("\r\n")[0],
    note=f"{meta['matrixName']}; TEMPO last update {meta.get('ultimaActualizare', '')}",
    tempo_last_update=meta.get("ultimaActualizare", ""),
    downloaded=prev.get("downloaded") if prev.get("files", {}).get(DATA_FILE.name, {}).get("sha256") == sha256(DATA_FILE)
    else datetime.date.today().isoformat(),
    files={f.name: dict(bytes=f.stat().st_size, sha256=sha256(f), real_type="json") for f in (META_FILE, DATA_FILE)},
)
C.write_json(C.SOURCES_JSON, src)

# 1b. INS table of the Bucharest sectors (versioned CSV of the totals; the original .xls is checked only on request) ----
if POP_YEAR != SECTOR_YEAR:
    sys.exit(f"ERROR 08_population: the sector table is for {SECTOR_YEAR}, POP_YEAR is {POP_YEAR}; "
             "a new year needs a new INS table in pipeline/reference/")
if not SECTOR_CSV.exists():
    sys.exit(f"ERROR 08_population: {SECTOR_CSV} is missing")
src["ins_bucharest_sectors_2026"] = dict(
    id="ins_bucharest_sectors_2026", version=f"1 January {SECTOR_YEAR}, final data (date definitive)", filetype="csv",
    url=SECTOR_URL, page=f"{SECTOR_URL} (home page, box 'Populatia - ian. 2026')", folder="pipeline/reference",
    title=("Populatia dupa domiciliu la 1 ianuarie 2026 pe grupe de varsta si sexe la nivelul Municipiului Bucuresti "
           "si a sectoarelor administrative - date definitive"),
    publisher="INS (Institutul National de Statistica), Directia Regionala de Statistica a Municipiului Bucuresti "
              "(DRSMB, Bucharest Regional Statistics Office)",
    obtained=f"table provided on request on {SECTOR_RECEIVED} (requested 2026-12-07); DRSMB states that the data are "
             "published on www.bucuresti.insse.ro and updated periodically",
    licence=SECTOR_LICENCE, definition="population by domicile (same definition as POP107D)",
    note="totals of all ages (total, male, female) for the Municipality and each sector, transcribed from the original "
         ".xls into the versioned CSV; the original is not redistributed",
    received=SECTOR_RECEIVED,
    original=dict(file=SECTOR_XLS_NAME, bytes=SECTOR_XLS_BYTES, sha256=SECTOR_XLS_SHA256, real_type="ole2",
                  redistributed=False),
    files={SECTOR_CSV.name: dict(bytes=SECTOR_CSV.stat().st_size, sha256=sha256(SECTOR_CSV), real_type="csv")},
)
src.pop("ins_census_grid_2021", None)  # key of the former sector estimate, no longer used
C.write_json(C.SOURCES_JSON, src)


def read_sector_csv(path):
    """{siruta: (unit, total, male, female)} from the versioned CSV; stops on a malformed file."""
    t = pd.read_csv(path, dtype=str, keep_default_na=False)
    if list(t.columns) != ["siruta", "unit", "total", "male", "female"] or len(t) != 7 or not t.siruta.is_unique \
            or not t[["siruta", "total", "male", "female"]].apply(lambda c: c.str.fullmatch(r"\d+")).all().all():
        sys.exit(f"ERROR 08_population: {path.name} must have the columns siruta, unit, total, male, female, "
                 "7 rows (the Municipality and six sectors) and counts as digits")
    return {r.siruta: (r.unit, int(r.total), int(r.male), int(r.female)) for r in t.itertuples()}


def read_sector_xls(path):
    """Original INS .xls: {label: (total, male, female)} and the units whose age groups do not add up to the total."""
    try:
        import xlrd  # only for this optional check: pip install xlrd==2.0.2
    except ImportError:
        sys.exit("ERROR 08_population: INS_SECTOR_XLS is set but the xlrd package is missing; "
                 "install it with: pip install xlrd==2.0.2")
    sh = xlrd.open_workbook(str(path)).sheet_by_index(0)
    cell = lambda r, c: str(sh.cell_value(r, c)).strip()
    title = " ".join(cell(r, 0) for r in range(3))
    if f"1 ianuarie {SECTOR_YEAR}" not in title or "domiciliu" not in title:
        sys.exit(f"ERROR 08_population: unexpected title in {path.name}: {title[:120]}")
    head = next(r for r in range(sh.nrows) if any(cell(r, c) == "SECTOR 1" for c in range(sh.ncols)))
    units = {cell(head, c): c for c in range(1, sh.ncols) if cell(head, c)}  # label -> first column (TOTAL)

    def num(r, c):
        v = sh.cell_value(r, c)
        if not isinstance(v, float) or not v.is_integer() or v < 0:
            sys.exit(f"ERROR 08_population: {path.name} row {r + 1} column {c + 1}: not a count ({v!r})")
        return int(v)

    ages = [r for r in range(head + 3, sh.nrows) if cell(r, 0)]
    out, bad_ages = {}, []
    for label, c in units.items():
        if [cell(head + 1, c + i).upper() for i in range(3)] != ["TOTAL", "MASCULIN", "FEMININ"]:
            sys.exit(f"ERROR 08_population: {path.name}: columns of {label} are not TOTAL / MASCULIN / FEMININ")
        out[label] = tuple(num(head + 2, c + i) for i in range(3))
        if any(sum(num(r, c + i) for r in ages) != out[label][i] for i in range(3)):
            bad_ages.append(label)
    return out, len(ages), bad_ages


# 2. parse ------------------------------------------------------------------------------------------------------
def value(v):
    v = v.strip()
    return int(v) if re.fullmatch(r"-?\d+", v) else None


tempo = {}
for county, rows in raw["counties"].items():
    for r in rows:
        m = re.match(r"^(\d+)\s+(.*)$", r[3].strip())
        if not m:  # header rows
            continue
        code, name = m.group(1), m.group(2)
        assert code not in tempo, f"duplicate code {code} in TEMPO"
        tempo[code] = dict(name=name, county=county, population=value(r[-1]))
national = [value(r[-1]) for r in raw["national"] if r[3].strip() == "TOTAL" and value(r[-1]) is not None]
assert len(national) == 1, raw["national"]
national = national[0]

sector_table = read_sector_csv(SECTOR_CSV)
sector_pop = {c: v[1] for c, v in sector_table.items() if c != BUCHAREST}
table_city = [v[1] for c, v in sector_table.items() if c == BUCHAREST]
table_problems = [v[0] for v in sector_table.values() if v[2] + v[3] != v[1]]
unit_label_ok = sector_table.get(BUCHAREST, ("",))[0] == "MUNICIPIUL BUCURESTI" and all(
    sector_table.get(c, ("",))[0] == f"SECTOR {n}" for n, c in SECTORS.items())

xls_checks = []  # only with INS_SECTOR_XLS=<path to the original .xls>
if os.environ.get("INS_SECTOR_XLS"):
    xls = Path(os.environ["INS_SECTOR_XLS"])
    if not xls.exists():
        sys.exit(f"ERROR 08_population: INS_SECTOR_XLS={xls} does not exist")
    xls_ok = sha256(xls) == SECTOR_XLS_SHA256 and xls.stat().st_size == SECTOR_XLS_BYTES
    xls_table, n_age_groups, bad_ages = read_sector_xls(xls) if xls_ok else ({}, 0, ["not read"])
    as_csv = {("MUNICIPIUL BUCURESTI" if plain(k) == "BUCURESTI" else k): v for k, v in xls_table.items()}
    xls_checks = [
        ("original .xls: size and SHA-256 equal the file received on 2026-12-08", xls_ok),
        (f"original .xls: the {n_age_groups} age groups add up to total, male and female for every unit", not bad_ages),
        ("original .xls: the versioned CSV matches it (total, male, female for the 7 units)",
         xls_ok and as_csv == {v[0]: v[1:] for v in sector_table.values()}),
    ]

# 3. join on the UAT list -----------------------------------------------------------------------------------------
uat_path = C.OUT / "uat.csv" if (C.OUT / "uat.csv").exists() else C.published("uat.csv")
uat = pd.read_csv(uat_path, dtype=str)
ref = f"{POP_YEAR}-01-01"
SECTOR_NOTE = f"{SECTOR_SOURCE}; included in the Bucharest total {BUCHAREST}"
rows = []
for r in uat.itertuples():
    t = tempo.get(r.siruta)
    if r.level == "sector":
        rows.append(dict(siruta=r.siruta, population=sector_pop.get(r.siruta), population_year=POP_YEAR,
                         reference_date=ref, definition=DEFINITION, source_url=SECTOR_URL, note=SECTOR_NOTE))
        continue
    rows.append(dict(siruta=r.siruta, population=t["population"] if t else None, population_year=POP_YEAR,
                     reference_date=ref, definition=DEFINITION, source_url=META_URL,
                     note="" if t else f"not listed in POP107D for {POP_YEAR}"))
b = tempo.get(BUCHAREST)
rows.append(dict(siruta=BUCHAREST, population=b["population"] if b else None, population_year=POP_YEAR,
                 reference_date=ref, definition=DEFINITION, source_url=META_URL,
                 note="Bucharest total (all six sectors, equal to the sum of their rows); not a UAT row in uat.csv, "
                      "so never add it to the sector rows"))
pop = pd.DataFrame(rows)
pop["population"] = pop.population.astype("Int64")
pop.to_csv(C.OUT / "population.csv", index=False)

# 4. checks -----------------------------------------------------------------------------------------------------
codes = set(uat.siruta)
sector_codes = set(uat.loc[uat.level == "sector", "siruta"])
unmatched = sorted(set(tempo) - codes - {BUCHAREST}, key=int)
units = pop[pop.siruta != BUCHAREST]
sectors = pop[pop.siruta.isin(sector_codes)]
missing = units[units.population.isna()]
def same_name(a, b):
    """Equal without diacritics, allowing the a / i spelling variants of the same vowel (Râmetea / Rimetea)."""
    a, b = plain(a), plain(b)
    return a == b or (len(a) == len(b) and all(x == y or {x, y} == {"A", "I"} for x, y in zip(a, b)))


name_diff = [(c, tempo[c]["name"], n) for c, n in zip(uat.siruta, uat.name_siruta)
             if c in tempo and not same_name(tempo[c]["name"], n)]
sector_names = dict(zip(uat.siruta, uat.name_siruta))
b_pop = b["population"] if b else None
sector_sum = int(sectors.population.sum())
total = int(pop[~pop.siruta.isin(sector_codes)].population.sum())  # the 3,180 UATs outside Bucharest + the 179132 row
total_uat = int(units.population.sum())  # the 3,186 UATs, sectors included, without the 179132 row
checks = [
    ("codes are text of digits", bool(pop.siruta.map(lambda s: isinstance(s, str) and s.isdigit()).all())),
    ("one row per UAT plus the Bucharest total", len(pop) == len(uat) + 1 and pop.siruta.is_unique),
    ("every TEMPO code matches a UAT or 179132", not unmatched),
    ("every UAT has a figure, the six sectors included", len(missing) == 0),
    ("sector table: rows SECTOR 1-6 carry the six sector codes of uat.csv, names agree",
     unit_label_ok and set(sector_pop) == sector_codes == set(SECTORS.values())
     and all(plain(sector_names[c]).endswith(f"SECTORUL{n}") for n, c in SECTORS.items())),
    ("sector table: male + female = total for the Municipality and every sector", not table_problems),
    ("sector table: its Municipality total equals POP107D for 179132", table_city == [b_pop]),
    ("the six sectors add up exactly to the POP107D total for 179132", sector_sum == b_pop),
    ("the six sectors carry the DRSMB source in note and source_url",
     bool((sectors.note == SECTOR_NOTE).all() and (sectors.source_url == SECTOR_URL).all())),
    ("no negative or zero figure", bool((pop.population.dropna() > 0).all())),
    ("sum of the 3,180 other UATs + 179132 equals the national TOTAL of POP107D", total == national),
    ("sum of the 3,186 UATs (sectors included, 179132 row excluded) equals the national TOTAL", total_uat == national),
    ("names agree with SIRUTA (without diacritics, a / i variants allowed)", not name_diff),
] + xls_checks
print(f"POP107D {POP_YEAR}: {len(tempo)} TEMPO units, {int(units.population.notna().sum())} of {len(units)} UATs "
      f"with a figure, Bucharest total {b_pop:,}" if b_pop else "Bucharest total missing")
print(f"sector table ({SECTOR_CSV.name}): "
      + ", ".join(f"{c} {sector_pop.get(c, 0):,}" for c in SECTORS.values()) + f"; sum {sector_sum:,}")
print(f"sum {total:,} vs national TOTAL {national:,}; 3,186 UATs {total_uat:,}")
for c in unmatched:
    print("unmatched TEMPO code:", c, tempo[c])
for d in name_diff[:20]:
    print("name differs:", d)
for u in table_problems:
    print("sector table does not add up for:", u)
if not xls_checks:
    print("note: INS_SECTOR_XLS not set, the original .xls is not checked (CSV only)")
bad = [n for n, ok in checks if not ok]
for n, ok in checks:
    print("OK  " if ok else "FAIL", n)
sys.exit(1 if bad else 0)
