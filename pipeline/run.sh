#!/usr/bin/env bash
# Rebuild the dataset: ./pipeline/run.sh          (all steps, then publish into data/ and write metadata.json)
#                      ./pipeline/run.sh check    (all steps, then only compare the build with data/)
# Requirements: python3 (venv), osmium-tool, docker (for OSRM). See pipeline/README.md.
set -euo pipefail
cd "$(dirname "$0")"
OSRM_IMAGE=ghcr.io/project-osrm/osrm-backend:v6.0.0
OSRM_PORT=${OSRM_PORT:-5050}
export RAW_DIR=${RAW_DIR:-$PWD/raw} WORK_DIR=${WORK_DIR:-$PWD/work} OUT_DIR=${OUT_DIR:-$PWD/build}
PY=".venv/bin/python -I"

# docker directly, or through the docker group if the current session does not have it yet
dock() { if docker ps >/dev/null 2>&1; then docker "$@"; else sg docker -c "docker $(printf '%q ' "$@")"; fi; }
port_free() { ! ss -ltn | grep -q ":$1 "; }

[[ -d .venv ]] || { python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt; }

# 0. sources (OSM_PBF=<path> uses a local copy of the Geofabrik extract instead of downloading it)
$PY scripts/00_download.py
OSM_DATE=$(osmium fileinfo -g header.option.osmosis_replication_timestamp "$RAW_DIR/romania-latest.osm.pbf")

# 1. adjacency (ANCPI + SIRUTA: CC BY 4.0; geo-spatial.org border status: CC BY-SA 4.0, separate file)
$PY scripts/01_adjacency.py
# 2. seats
$PY scripts/02_seats.py

# 3. OSRM on the national extract, original car.lua profile
mkdir -p "$WORK_DIR/osrm"
ln -f "$RAW_DIR/romania-latest.osm.pbf" "$WORK_DIR/osrm/romania.osm.pbf" 2>/dev/null || cp "$RAW_DIR/romania-latest.osm.pbf" "$WORK_DIR/osrm/romania.osm.pbf"
U="$(id -u):$(id -g)"
if [[ ! -f "$WORK_DIR/osrm/romania.osrm.mldgr" ]]; then
  dock run --rm -u "$U" -v "$WORK_DIR/osrm:/data" $OSRM_IMAGE osrm-extract -p /opt/car.lua /data/romania.osm.pbf
  dock run --rm -u "$U" -v "$WORK_DIR/osrm:/data" $OSRM_IMAGE osrm-partition /data/romania.osrm
  dock run --rm -u "$U" -v "$WORK_DIR/osrm:/data" $OSRM_IMAGE osrm-customize /data/romania.osrm
fi
CAR_MD5=$(dock run --rm $OSRM_IMAGE md5sum /opt/car.lua | cut -c1-8)
dock rm -f romania-uat-osrm >/dev/null 2>&1 || true
port_free "$OSRM_PORT" || { echo "port $OSRM_PORT is in use"; exit 1; }
dock run -d --name romania-uat-osrm -u "$U" -p 127.0.0.1:$OSRM_PORT:5000 -v "$WORK_DIR/osrm:/data" \
  $OSRM_IMAGE osrm-routed --algorithm mld --max-table-size 10000 /data/romania.osrm >/dev/null
for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$OSRM_PORT/nearest/v1/driving/23.59,46.77" >/dev/null && break; sleep 1; done
OSRM_URL="http://127.0.0.1:$OSRM_PORT" OSM_DATE="$OSM_DATE" \
  PROFILE_VERSION="osrm-backend v6.0.0, car.lua original (md5 $CAR_MD5), MLD" \
  $PY scripts/03_travel_times_cluj.py
dock rm -f romania-uat-osrm >/dev/null

# 8. population by domicile on 1 January (INS TEMPO POP107D, CC BY 4.0) + the six Bucharest sectors (INS DRSMB, CSV in
#    reference/; INS_SECTOR_XLS=<original .xls> also checks the original, needs xlrd); stops unless the sectors add up
#    to 179132 and the UATs to the national total
$PY scripts/08_population.py

# 10. degree of urbanisation and functional urban area (Eurostat LAU 2024, CC BY 4.0); standard library only; stops if
#     Eurostat has replaced the file (fixed SHA-256) or a count differs. Runs before step 6, which checks every source
$PY scripts/10_urbanisation.py

# 11. neutral derived columns on commune size (thresholds, same-county neighbours, village dispersion); reads the
#     tables built above and ro_localitati_punct
$PY scripts/11_reform_package.py

# 6. QA report + diff against the previous edition, 7. Parquet, publication and metadata.json (SHA-256)
$PY scripts/06_qa_report.py
if [[ "${1:-}" == "check" ]]; then $PY scripts/07_publish.py --check; else $PY scripts/07_publish.py; fi
python3 -I scripts/verify_checksums.py
