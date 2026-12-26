# Pipeline

Rebuilds every file under `data/` from the original sources and writes `metadata.json`. The published files of the
2026-07-09 edition are byte-identical to what this pipeline produces from the same source files as listed in
`sources.json`. The OpenStreetMap extract changes daily, so the seats and travel times match only when `OSM_PBF` points
to the extract of 2026-10-08; the travel times also depend on the OSRM build.

## Requirements

- Python 3.12 (a virtual environment is created from `requirements.txt` on the first run)
- `osmium-tool` (OSM filtering)
- Docker (OSRM `ghcr.io/project-osrm/osrm-backend:v6.0.0`); if the session does not have the `docker` group yet, the
  script uses `sg docker`
- About 2 GB of disk space for the sources and the OSRM graph, a few minutes of processing plus the downloads

## Run

```
./pipeline/run.sh           # all steps, then publish into data/ and write metadata.json
./pipeline/run.sh check     # all steps, then only compare the build with data/ (nothing is overwritten)
```

- `OSM_PBF=/path/romania-latest.osm.pbf ./pipeline/run.sh` uses a local copy of the Geofabrik extract.
- `RAW_DIR`, `WORK_DIR`, `OUT_DIR` move the source, intermediate and build folders (defaults `pipeline/raw`,
  `pipeline/work`, `pipeline/build`, none of them versioned).
- `PREV_DIR=/path/to/2025-03-24/outputs` recomputes the diff against the previous edition. That needs the full
  `adjacency.csv` and `uat.csv` of the 2025-03-24 edition and `RAW_DIR/ancpi_uat.zip`, which can no longer be
  downloaded from ANCPI. Without it, the published `adjacency_changes.csv` and `uat_changes.csv` are reused and checked.

To check the published files only (no sources needed, standard library only):

```
python3 pipeline/scripts/verify_checksums.py
```

## Steps

| Script | Does | Writes |
|---|---|---|
| `00_download.py` | downloads the sources, checks the ANCPI version (2026-07-09), feature count (3,186), CRS (EPSG:3844), real file types; records SHA-256 | `raw/`, `sources.json` |
| `01_adjacency.py` | Rook and Queen adjacency, border length in EPSG:3844, exclave pairs, border status from the geo-spatial.org line, Cluj samples | `uat.csv`, `adjacency.csv`, `border_status.csv`, `missing_in_gso_line.csv`, `shared_borders_cluj`, `gso_segments_cluj` |
| `02_seats.py` | seat locality from SIRUTA, point from OSM (cascade described in `docs/METHODOLOGY.md`) | `seats.csv`, `seats_gso_checks.csv` (control file, not published) |
| `03_travel_times_cluj.py` | OSRM free-flow times from the 81 seats of Cluj County | `travel_times_cluj_sample.csv`, `travel_routes_cluj_sample.geojson` |
| `08_population.py` | population by domicile on 1 January from INS TEMPO `POP107D` (year fixed by `POP_YEAR`, default 2026), one request per county, plus the six Bucharest sectors from `reference/ins_bucharest_sectors_2026-01-01.csv` (INS DRSMB; the table exists only for 2026). With `INS_SECTOR_XLS=<original .xls>` it also checks the original file (size and SHA-256 recorded in `sources.json`, age groups, CSV equal to it); that optional check needs `pip install xlrd==2.0.2`. Checks codes as text, one row per UAT plus the Bucharest total, every TEMPO code matched, every UAT with a figure, the sector table internally (male + female = total), the six sectors against the POP107D figure for 179132, the 3,186 UATs and the 3,180 others + 179132 against the national total, no zero or negative figure, names against SIRUTA; exits with code 1 if a check fails. Runs before step 6 | `population.csv`, `sources.json` entries `tempo_pop107d` and `ins_bucharest_sectors_2026` |
| `10_urbanisation.py` | degree of urbanisation (DEGURBA), city and functional urban area of every UAT from sheet RO of the Eurostat LAU table for 2024 (`EU-27-LAU-2024-NUTS-2024.xlsx`, downloaded if missing; standard library only). Stops if the file does not have the recorded SHA-256, or unless: 3,181 unique codes, every code a UAT or 179132, only the six sectors missing, classes 1, 2, 3 with 36 / 437 / 2,708 rows, 32 functional urban areas with 1,400 units, one name per code, one city per area. The six sector rows stay empty with a note; the class of Bucharest as a whole is on the row 179132. Runs before step 6 | `urbanisation.csv`, `sources.json` entry `eurostat_lau_2024` |
| `06_qa_report.py` | 43 checks, edition diff, QA report; exits with code 1 if a check fails | `qa_report.md`, `uat_changes.csv`, `adjacency_changes.csv` |
| `07_publish.py` | Parquet copies (`population` and `degurba` as nullable integers), split by licence into `data/<licence>/`, `metadata.json` | `data/`, `metadata.json` |
| `09_api.py` | static JSON API from the CC BY 4.0 tables: `index.json`, one `uat/<siruta>.json` per unit (population, degree of urbanization, functional urban area and neighbors), `meta.json`; standard library only, deterministic, run by the Pages workflow at every deploy (`--data-dir data --out _site/api/v1`); exits with code 1 if a code, a pair, the population, the Bucharest total or the urbanisation table does not match | `api/v1/` in the site, not versioned |
| `11_reform_package.py` | neutral derived columns per UAT: population below 1,500 / 2,500 / 3,000 for communes (domicile 2026; RPL 2021 empty unless `reference/rpl2021_resident_population.csv` exists), same-county neighbours (line contact), reach of 2,500 with one neighbour, and straight-line village to seat distances from `ro_localitati_punct`. `--publish` writes into `data/` and `metadata.json`. Runs before step 6 | `reform_package.csv`, `reform_dispersion.csv` |
| `verify_checksums.py` | checks `data/` against `metadata.json` | |

The checks in `06_qa_report.py` cover: the ANCPI version (file and live service), graph counts and symmetry, the
edition diff, point versus line contacts, SIRUTA types against ANCPI levels, the 319 towns and municipalities against
a frozen list, SIRUTA codes and parents against a frozen snapshot, the 77 check digit exceptions, name spelling and
capitalization, real type and SHA-256 of every source file, the date of the border status source, Bucharest codes,
licence separation of columns, key formats and plausibility of the travel times.

## Reference files (`reference/`)

| File | Content | Source and licence |
|---|---|---|
| `towns_reference.csv` | 319 towns and municipalities with rank | English Wikipedia, "List of cities and towns in Romania", revision 1388707512 (2026-11-29), CC BY-SA 4.0 |
| `siruta_checkdigit_exceptions.csv` | 77 official SIRUTA codes that do not pass the check digit algorithm | INS SIRUTA S1 2026, CC BY 4.0 |
| `siruta_parents_s1_2026.csv` | SIRUTA, SIRSUP, TIP, JUD for all 16,978 rows (frozen snapshot) | INS SIRUTA S1 2026, CC BY 4.0 |
| `seats_manual.csv` | town hall buildings used as seat points for the 6 Bucharest sectors and Ungheni (Argeș) | OpenStreetMap, ODbL 1.0 |
| `previous_edition_summary.json` | counts of the 2025-03-24 edition | derived from ANCPI 2025-03-24, CC BY 4.0 |
| `ins_bucharest_sectors_2026-01-01.csv` | population by domicile on 1 January 2026, all ages (total, male, female), for the Municipality of Bucharest (179132) and its six sectors, final data; transcribed from the original Excel file, whose size and SHA-256 are in `sources.json` (the original is not redistributed) | INS, Direcția Regională de Statistică a Municipiului București (DRSMB), www.bucuresti.insse.ro, table provided on request on 2026-12-08; reuse with a clear and precise indication of the source (see `docs/SOURCES-AND-LICENSES.md`) |

## New edition

Set `ANCPI_VERSION=YYYY-MM-DD` and update `ANCPI_VERSION`, `PREV_ANCPI_VERSION` in `scripts/common.py`, keep the
previous build as `PREV_DIR`, then update the expected counts in `06_qa_report.py` only after a run confirms them.
