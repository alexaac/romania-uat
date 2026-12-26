# DATA-GUIDE.md: romania-uat

Machine-friendly description of this dataset. Human documentation: [README](README.md). Catalog: [catalog.json](catalog.json)
(STAC 1.1.0, static). Per-file licence, size, rows, columns and SHA-256: [metadata.json](metadata.json).

## What it is

Open tables for the 3,186 Romanian administrative-territorial units (UAT: communes, towns, municipalities and the six
sectors of Bucharest), keyed on the official SIRUTA code. Edition 2026-07-09 (ANCPI boundaries), published 2026-12-10.
No polygons are redistributed. Maintainer: Cristina Alexa / MapTheClouds.

Base URL for every path below: `https://alexaac.github.io/romania-uat/` (the same files are in the repository under
the same relative paths).

## Rules before you query

- SIRUTA codes are text. Never cast them to numbers; join and sort on text.
  Parquet files already store them as text; with CSV read every code column as text.
- Join key: `siruta` (`uat`, `population`, `urbanisation`, `uat_changes`); `siruta_a` and `siruta_b` for pairs
  (`adjacency`, `border_status`, `adjacency_changes`, `missing_in_gso_line`; each pair once, `siruta_a` < `siruta_b`);
  `siruta_uat` for `seats`; `siruta_from` and `siruta_to` for travel times.
- `population` and `urbanisation` have 3,187 rows: the 3,186 UATs plus `179132`, Bucharest as a whole. The six sectors
  add up to that row, so never sum all rows: sum the 3,186 UATs, or the 3,180 units outside Bucharest plus `179132`.
- `border_status` refers to the ANCPI topology of 2025-03-24; for pairs with `geometry_changed_since_status = 1`
  it is indicative.
- Travel times exist only for Cluj County (sample) and are free-flow, without traffic.

## Files

Each table exists as `.csv` and `.parquet` unless noted. Columns are the real column names of the files.

### `data/cc-by-4.0/` (CC BY 4.0)

| Table | Rows | Columns |
|---|---|---|
| `uat` | 3,186 | siruta, natcode, gisco_id, name, name_siruta, name_ancpi, county, county_code, county_siruta, siruta_parent, level, tip_siruta, ancpi_level, area_km2, n_parts, ancpi_version |
| `adjacency` | 9,362 | siruta_a, siruta_b, name_a, name_b, county_a, county_b, same_county, contact, border_km, via_exclave, year, source_version |
| `adjacency_changes` | 88 | siruta_a, siruta_b, name_a, name_b, county_a, county_b, change, uat_geometry_changed, contact_prev, contact_new, border_km_prev, border_km_new, d_km, via_exclave_prev, via_exclave_new, edition_prev, edition_new |
| `uat_changes` | 57 | siruta, change, name, county, name_prev, name_new, area_prev_km2, area_new_km2, d_area_m2, d_area_rel, d_perimeter_m, edition_prev, edition_new |
| `population` | 3,187 | siruta, population, population_year, reference_date, definition, source_url, note |
| `urbanisation` | 3,187 | siruta, degurba, degurba_label_en, city_id, city_name, fua_id, fua_name, source_year, note |
| `shared_borders_cluj` (`.geoparquet` only) | 288 | siruta_a, siruta_b, natcode_a, natcode_b, name_a, name_b, both_in_cluj, contact, border_km, via_exclave, geometry |
| `reform_package` | 3,186 | siruta, name, county, level, threshold_applies, threshold_note, pop_domicile_2026, pop_rpl_2021, below_1500_domicile, below_2500_domicile, below_3000_domicile, below_1500_rpl2021, below_2500_rpl2021, below_3000_rpl2021, n_neighbours_same_county, neighbours_same_county, reach_2500_domicile, reach_2500_rpl2021, reach_2500_commune_only_domicile, reach_2500_commune_only_rpl2021 |

### `data/cc-by-sa-4.0/` (CC BY-SA 4.0)

| Table | Rows | Columns |
|---|---|---|
| `border_status` | 9,362 | siruta_a, siruta_b, contact, border_status, notagreed_km, gso_km, gso_segments, in_gso_line, geometry_changed_since_status, status_version |
| `missing_in_gso_line` | 14 | siruta_a, siruta_b, name_a, name_b, county_a, county_b, border_km, via_exclave |
| `gso_segments_cluj` (`.geoparquet` only) | 288 | siruta_a, siruta_b, name_a, name_b, legal_stat, len_km, geometry |
| `reform_dispersion` | 2,862 | siruta, seat_locality_siruta, n_villages, n_ghost_excluded, mean_km, median_km, max_km, n_villages_over_5km, distance_type, localities_state |
| `qa_report.md` | | quality report (text) |

### `data/odbl-1.0/` (ODbL 1.0)

| Table | Rows | Columns |
|---|---|---|
| `seats` | 3,186 | siruta_uat, uat_name, county, level, tip_uat, siruta_seat, seat_name, lon, lat, source, osm_node_id, manual_ref, osm_dup, in_polygon, licence_coord |
| `travel_times_cluj_sample` | 161 | siruta_from, name_from, seat_from, siruta_to, name_to, county_to, target_type, km, straight_km, detour_ratio, min_freeflow, min_calibrated, avg_kmh, snap_from_m, snap_to_m, profile_version, osm_date |
| `travel_routes_cluj_sample` (`.geojson` and `.geoparquet`) | 161 | travel-time columns without profile_version, plus geometry |
| `travel_times_ro` | 6,325 | siruta_from, name_from, county_from, seat_from, siruta_to, name_to, county_to, target_type, km, straight_km, detour_ratio, min_freeflow, avg_kmh, snap_from_m, snap_to_m, via_ferry, ferry_min, note, profile_version, osm_date |
| `travel_routes_ro_web` (`.geojson` only) | 5,772 | siruta_from, siruta_to, plus geometry |
| `roads_cluj_main` (`.geojson` only) | 10,362 | c (road class 0 to 3), plus geometry |

Meaning of each column: [README, column dictionary](README.md#column-dictionary). GeoParquet files are GeoParquet
1.1.0, WKB geometry, EPSG:4326.

## Licences and what carries over when you combine files

| Folder | Licence (SPDX) | Obligation |
|---|---|---|
| `data/cc-by-4.0/` | `CC-BY-4.0` | attribution (line in the folder README); also commercial use |
| `data/cc-by-sa-4.0/` | `CC-BY-SA-4.0` | attribution and share-alike: a result that adapts these files is shared under CC BY-SA 4.0 or a compatible licence |
| `data/odbl-1.0/` | `ODbL-1.0` | attribution (OpenStreetMap contributors) and share-alike: a database that includes these data stays under ODbL 1.0; maps and charts made from it are produced works and need the attribution |

- CC BY tables alone, or joined with each other: CC BY 4.0 applies, with the attribution of each source used.
- A CC BY table joined with `border_status` (or any CC BY-SA file): the result is CC BY-SA 4.0.
- A table joined with `seats` or the travel times into a new database: ODbL 1.0 applies to that database.
- Do not merge CC BY-SA and ODbL material into one redistributed file without checking that both sets of terms can
  be met.
- The six sector rows of `population` need the DRSMB citation in the folder README, whatever the licence of the file.
- Every asset in the STAC catalog carries its SPDX licence and `romania-uat:attribution`; use that text.
- Code in `pipeline/`, `examples/` and `app/` is Apache-2.0; it is not part of the data.

Full detail: [docs/SOURCES-AND-LICENSES.md](docs/SOURCES-AND-LICENSES.md).

## DuckDB examples

Read Parquet over HTTP (needs the `httpfs` extension, loaded automatically in current DuckDB):

```sql
-- Neighbors of Cluj-Napoca (SIRUTA 54975), with border length
SELECT name_a, name_b, contact, border_km
FROM read_parquet('https://alexaac.github.io/romania-uat/data/cc-by-4.0/adjacency.parquet')
WHERE siruta_a = '54975' OR siruta_b = '54975'
ORDER BY border_km DESC;

-- Population per county (sum the 3,186 UATs, not the 179132 row)
SELECT u.county, SUM(p.population) AS population
FROM read_parquet('https://alexaac.github.io/romania-uat/data/cc-by-4.0/uat.parquet') u
JOIN read_parquet('https://alexaac.github.io/romania-uat/data/cc-by-4.0/population.parquet') p USING (siruta)
GROUP BY u.county ORDER BY population DESC;

-- Share-alike case: borders not officially agreed (result is CC BY-SA 4.0)
SELECT a.name_a, a.name_b, s.border_status, s.notagreed_km
FROM read_parquet('https://alexaac.github.io/romania-uat/data/cc-by-4.0/adjacency.parquet') a
JOIN read_parquet('https://alexaac.github.io/romania-uat/data/cc-by-sa-4.0/border_status.parquet') s
  USING (siruta_a, siruta_b)
WHERE s.border_status = 'notAgreed'
ORDER BY s.notagreed_km DESC LIMIT 10;
```

From a clone, use the relative path instead (`data/cc-by-4.0/adjacency.parquet`). For CSV, force text codes:
`read_csv('data/cc-by-4.0/uat.csv', all_varchar = true)`.

## Integrity

`python3 pipeline/scripts/verify_checksums.py` checks every file against `metadata.json`;
`python3 scripts/check_stac.py` checks the catalog against it. `python3 scripts/build_stac.py` regenerates the catalog
(it only adds `catalog.json` and `stac/`, never changes `data/`).
