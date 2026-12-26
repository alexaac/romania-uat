# Methodology

This page describes how each table is derived. The code is in [`../pipeline/`](../pipeline/); the checks run on every
build are listed in [`../data/cc-by-sa-4.0/qa_report.md`](../data/cc-by-sa-4.0/qa_report.md).

## 1. Units and keys

- Units: the 3,186 UAT polygons of the ANCPI administrative-unit service (`AUAdministrativeUnitRomania`), version
  2026-07-09: 102 municipalities, 216 towns, 2,862 communes and the 6 sectors of Bucharest (the 103rd
  municipality).
- Key: `siruta` (text). `natcode` repeats it under the name used by ANCPI and geo-spatial.org. `gisco_id` is `RO_` plus
  the code, the form used by Eurostat GISCO LAU.
- Names, county and type come from SIRUTA S1 2026, never from the name fields of the boundary files. ANCPI names are kept
  in `name_ancpi` for reference, and the QA step confirms they match SIRUTA on every code.
- The set of codes must be identical in SIRUTA, ANCPI and the previous edition; otherwise the build stops.

## 2. Coordinate reference system

- Polygons are requested from the ANCPI service in their native CRS, EPSG:3844 (Stereo 70), with no reprojection.
- All lengths and areas are measured in EPSG:3844. Stereo 70 is a conformal projection; across Romania its scale error
  is small enough for border lengths and areas at the precision published here (meters, square kilometers to 3 decimals).
- Geometries delivered in this repository are in EPSG:4326.

## 3. Adjacency

- **Rook (contact = `line`):** two units share a border segment of positive length.
- **Queen (contact = `point`):** two units touch only at one or more points. Queen adjacency is the union of both.
- Computed with `libpysal` (`Rook.from_dataframe`, `Queen.from_dataframe`) on geometries passed through `make_valid`.
- `adjacency.csv` lists every Queen pair once, with `siruta_a` < `siruta_b` (numeric order).
- `border_km`: length of the intersection of the two polygon boundaries, in EPSG:3844, rounded to meters. 0 for
  `point` contacts.
- `same_county`: 1 if both units belong to the same county (Bucharest sectors all belong to 403).
- Edition 2026-07-09: 9,293 Rook pairs, 69 point-only pairs, 9,362 pairs in total. Every unit has at least one neighbor;
  degree ranges from 1 to 14.

## 4. Exclaves

- 38 units in edition 2026-07-09 consist of more than one part (`n_parts` > 1; 39 in 2025-03-24): mountain pastures
  that belong to a distant commune, Danube islands, and similar cases.
- `via_exclave` = 1 when a pair disappears after each unit is reduced to its largest part. These pairs are genuine
  administrative neighbors but are usually not connected by a direct road. Edition 2026-07-09: 45 pairs.
- Users who model functional proximity (travel, services) often drop these pairs; users who model administrative
  topology keep them.

## 5. Border status

- The ANCPI polygons carry no border status. The status comes from the line version of the UAT boundaries published by
  geo-spatial.org (`ro_admin_lau_line`), where each segment has the codes of the units on both sides and an INSPIRE
  `legalStat` value: `agreed` or `notAgreed`.
- Per pair: `agreed` when all segments are agreed, `notAgreed` when all are not agreed, `mixed` otherwise, empty when the
  pair touches only at a point (69 pairs) or is missing from the line file (14 pairs). `notagreed_km`, `gso_km` and `gso_segments` give the measured lengths and counts.
- The line file was built from the ANCPI topology of 2025-03-24 (file dated 2025-08-18). It has not yet been rebuilt on
  2026-07-09. `geometry_changed_since_status` = 1 marks the 84 pairs whose contact or length changed by more than 50 m
  since then. For those 84 pairs the status is indicative only and may be outdated.
- 14 pairs that share a border in the ANCPI polygons are missing from the line file
  ([`missing_in_gso_line.csv`](../data/cc-by-sa-4.0/missing_in_gso_line.csv)).
- A `notAgreed` border means the boundary is not officially settled in the published data. The dataset says nothing
  about the cause or stage of any dispute.
- Status is kept in a separate CC BY-SA 4.0 file (`border_status.csv`) so that `adjacency.csv` stays CC BY 4.0.

## 6. Seats

Each UAT has one seat locality in SIRUTA (TIP 9, 17 or 22 with SIRSUP equal to the UAT), except the six Bucharest
sectors: SIRUTA lists no locality under a sector, so their `siruta_seat` is empty and the point is the sector town hall
(see `manual` below). The point in [`seats.csv`](../data/odbl-1.0/seats.csv) is taken from OpenStreetMap in this order:

1. `osm_siruta`: OSM `place` node tagged `siruta:code` with the seat code (3,171 units). If several nodes carry the code,
   the one inside the UAT polygon is kept.
2. `osm_name`: OSM `place` node with the same normalized name, unique inside the UAT polygon (7).
3. `osm_uat_code`: OSM `place` node tagged with the UAT code, unique inside the polygon (1).
4. `manual`: centroid of the town hall building in OSM (`amenity=townhall`), listed in
   `pipeline/reference/seats_manual.csv` (the 6 Bucharest sectors and one commune).

All 3,186 points fall inside their own UAT polygon. The point is the center of the seat locality as mapped in OSM, not the
town hall address (except for the manual cases). A second, independent point set (geo-spatial.org localities, 2020) is
used only as a check during the build; its coordinates are not published.

## 7. Travel times (Cluj County sample)

- Engine: OSRM (osrm-backend v6.0.0), original `car.lua` profile, MLD algorithm, on the national Geofabrik OSM extract of
  2026-10-08. Routing runs on the whole country so that targets in neighboring counties are found.
- For each of the 81 seats in Cluj County: the fastest route to the nearest other town or municipality (SIRUTA TIP 1, 2
  or 4, any county, candidates within 90 km straight line) and to the seat of Cluj-Napoca. 161 rows.
- `min_freeflow` is the OSRM duration with default profile speeds: **theoretical times with no traffic**, no signals,
  works, seasonal closures or public transport. `min_calibrated` stays empty until a comparison with observed times.
- Diagnostic columns: `straight_km`, `detour_ratio`, `avg_kmh`, `snap_from_m` / `snap_to_m` (distance from the point to
  the nearest routable road).

## 8. Comparing editions

- Each edition is compared with the previous one by code. Area ratios between 2025-03-24 and 2026-07-09 show a uniform
  scale factor of 0.99999245 (about 7.5 ppm), consistent with a different coordinate transformation. This factor is
  removed first.
- A unit counts as geometrically changed when its relative area change after that correction exceeds 2e-6. Edition
  2026-07-09: 57 units, in pairs that compensate each other (for example Cernica, Ilfov, gains 5.65 km² from Fundeni,
  Călărași, which moves a county border).
- A pair counts as changed when it appears, disappears, changes contact type, changes `border_km` by more than 50 m or
  changes `via_exclave`. Edition 2026-07-09: 88 pairs. The pairs Fundeni / Glina and Fundeni / Pantelimon disappear;
  Buzescu / Plosca and Bosanci / Horodniceni change from point contact to a shared border.
- Of the 84 pairs with a length change above 50 m, 36 touch a unit whose boundary moved. The other 48 all grow and touch
  no changed unit; the difference most likely comes from small gaps between neighboring polygons in the 2025 file, which
  was distributed in EPSG:4326 and reprojected. The cause has not been confirmed with ANCPI.
- Results: [`uat_changes.csv`](../data/cc-by-4.0/uat_changes.csv) and
  [`adjacency_changes.csv`](../data/cc-by-4.0/adjacency_changes.csv). See also [`../CHANGELOG.md`](../CHANGELOG.md).

## 9. Limits

- Adjacency describes administrative boundaries, not connectivity. Units on opposite banks of the Danube are not
  neighbors even when a bridge or ferry links them; a shared border across a mountain ridge does not imply a road.
- Units along the state border have fewer neighbors by construction (edge effect).
- Border status reflects the 2025-03-24 topology until the line file is rebuilt.
- Travel times exist for Cluj County only and are not calibrated. OSM completeness varies locally; a missing or
  misclassified road changes the result.
- Polygons are not redistributed here. They are available from the official ANCPI service (see
  [SOURCES-AND-LICENSES.md](SOURCES-AND-LICENSES.md)); the pipeline downloads them.
- The population of the six Bucharest sectors comes from a separate INS source, the Bucharest Regional Statistics
  Office (section 10).
- The degree of urbanization and the functional urban areas are Eurostat classifications for 2024, copied as
  published (section 11). The six Bucharest sectors have no class of their own, and belonging to a functional urban
  area says nothing about how many people commute.
- The dataset contains no recommendation on administrative reorganization.

## 10. Population of the Bucharest sectors

INS publishes the population by domicile in TEMPO (table POP107D) for Bucharest only as a whole: 2,108,049 on
1 January 2026 for SIRUTA 179132. The figures for the six sectors come from a separate INS table with the same
definition and reference date, "Populația după domiciliu la 1 ianuarie 2026 pe grupe de vârstă și sexe la nivelul
Municipiului București și a sectoarelor administrative - date definitive", of the Bucharest Regional Statistics
Office (Direcția Regională de Statistică a Municipiului București, DRSMB), which publishes these data on
www.bucuresti.insse.ro; the table was provided on request on 2026-12-08.
Source, license and citation: [SOURCES-AND-LICENSES.md](SOURCES-AND-LICENSES.md#note-on-the-population-of-the-bucharest-sectors).
Script: [`pipeline/scripts/08_population.py`](../pipeline/scripts/08_population.py).

- **Input:** `pipeline/reference/ins_bucharest_sectors_2026-01-01.csv`, the totals of all ages (total, male, female)
  for the Municipality and each sector, transcribed from the original Excel file, which is not redistributed. The size
  and SHA-256 of the original are recorded in `pipeline/sources.json`.
- **Checks inside the table:** for the Municipality and each sector, male + female = total. With
  `INS_SECTOR_XLS=<path to the original>`, the script also checks the SHA-256 of the original, that the 18 age groups
  add up to the totals and that the CSV matches the original (needs the `xlrd` package).
- **Checks against POP107D:** the Municipality total of the table and the sum of the six sectors both equal the
  POP107D figure for 179132 (2,108,049); the 3,186 UATs, sectors included, add up to the national total of POP107D
  (21,646,220). The build stops if any of these fails.
- **Mapping:** the rows SECTOR 1 to SECTOR 6 carry the SIRUTA codes 179141, 179150, 179169, 179178, 179187 and
  179196, checked against the sector names in `uat.csv`.
- **Result (1 January 2026, by domicile):** Sector 1 264,185 (12.53%), Sector 2 352,826 (16.74%), Sector 3 475,633
  (22.56%), Sector 4 327,865 (15.55%), Sector 5 295,221 (14.00%), Sector 6 392,319 (18.61%).
- **The 179132 row stays** as the Bucharest total. It equals the sum of the six sectors, so it must never be added to
  them.

### Validation of the earlier estimate

Before the INS table was available, a first build estimated the sectors by splitting the 179132 total with each
sector's share of the INS 2021 census 1 km grid (usually resident population on 1 December 2021, area-weighted over
the ANCPI sector polygons). That estimate is not part of the dataset; the comparison with the official figures shows how
far such a key can go wrong. Estimate minus official figure: Sector 1 +6,635 (+2.5%), Sector 2 +12,369 (+3.5%),
Sector 3 -28,291 (-5.9%), Sector 4 +3,722 (+1.1%), Sector 5 +4,823 (+1.6%), Sector 6 +742 (+0.2%). Sector 3 was
underestimated by almost 6%, and the other sectors were off by 0.2% to 3.5%. The gap combines two effects: the
different definitions and dates (residents in 2021 against domiciles in 2026, whose ratio differs between sectors),
and border cells split by area (on the 2021 census itself, the grid gave sector sums between 3.0% below and 1.8% above
the official figures, with Sector 3 at -3.0%).

## 11. Degree of urbanization and functional urban areas

`urbanisation.csv` adds two official classifications to every UAT, taken from the Eurostat table of local
administrative units (LAU) for 2024:

- the **degree of urbanisation (DEGURBA)**, which sorts every LAU into one of three classes from the population
  grid: 1 cities (densely populated areas), 2 towns and suburbs (intermediate density areas), 3 rural areas (thinly
  populated areas);
- the **functional urban area (FUA)**, the EU-OECD definition of a city plus its commuting zone: the surrounding
  units where at least 15 % of employed residents work in the city. A unit of class 1 also carries the code of its
  city; a "greater city" is a city made of several units (Iași with Valea Lupului; Timișoara with Dumbrăvița,
  Ghiroda and Giroc).

**Join.** Sheet RO of the Eurostat file has 3,181 rows and its `LAU CODE` is the SIRUTA code, read as text. Every
code is a UAT of `uat.csv` or 179132, and the only UATs without a row are the six Bucharest sectors. Nothing is
matched by name; the names are only compared as a control (three are spelled differently from SIRUTA: Sfântu
Gheorghe, Suhurlui, Dobroești).

**Bucharest.** Eurostat lists Bucharest as one unit, 179132: class 1, city `RO001C`, functional urban area `RO001F`.
The table keeps that as an extra row, exactly as `population.csv` keeps the Bucharest total, and leaves the six
sector rows empty with a note. A class given to the whole city is not copied to its parts: the classification was
not computed for each sector.

**What is not taken.** The `POPULATION` and `TOTAL AREA` columns of the same file are supplied by each country and
marked as not validated by Eurostat; the population here comes from INS (`population.csv`) and the area from the
ANCPI polygons (`area_km2`).

**Counts.** 36 rows of class 1 (35 UATs and Bucharest), 437 of class 2, 2,708 of class 3; 32 cities; 32 functional
urban areas with 1,400 Eurostat units (1,399 UATs and Bucharest), from 11 units to 255 (Bucharest).

**Checks.** `pipeline/scripts/10_urbanisation.py` stops unless: the file has the recorded SHA-256; the sheet has
3,181 unique codes; every code is a UAT or 179132 and only the six sectors are missing; every class is 1, 2 or 3 with
the counts above; every FUA and city code has one name; a unit has a city code exactly when its class is 1; every
FUA holds exactly one city, with the same number; the output has one row per UAT plus 179132, with the sector rows
empty.

**Limits.** Membership in a functional urban area is a yes or no per unit. It is not a number of commuters, and it
does not say where the people of a unit work. The reference year of the commuting data behind the Romanian areas is
not stated in the table and is not asserted here. Eurostat revises the classification with each LAU edition, so the
`source_year` column carries the year of the table used.

Source, license and citation: [SOURCES-AND-LICENSES.md](SOURCES-AND-LICENSES.md#note-on-the-eurostat-lau-table).
Script: [`pipeline/scripts/10_urbanisation.py`](../pipeline/scripts/10_urbanisation.py).

## 12. Commune size thresholds, neighbours and village dispersion

Tables: `reform_package` and `reform_dispersion` (script `pipeline/scripts/11_reform_package.py`). They are
measurements, not a proposal: they say how many communes are below a given size under a given definition, which
units touch them and how far their villages are from the seat. The thresholds 1,500, 2,500 and 3,000 are shown side
by side; none is preferred.

**Definitions.**
- Population by domicile (1 January 2026, INS TEMPO POP107D) counts the people registered in the unit. The resident
  population of the 2021 census counts the people who usually live there. The two differ most in units with many
  people registered but living elsewhere, so the same commune can be on different sides of a threshold. The
  resident population is not in this edition: the INS tables of the census state no license (see
  SOURCES-AND-LICENSES.md), so its columns are empty, not estimated.
- A unit is "below N" when its population is strictly less than N. Only communes (2,862) are assessed; towns,
  municipalities and sectors have empty values and a reason.
- Neighbours are units of the same county that share a border line (`adjacency.csv`); 69 pairs that only touch at a
  point are not counted. Neighbours across a county boundary are ignored on purpose, and a unit can have
  neighbours only in another county. Pairs that touch only through an exclave (`via_exclave` = 1, section 4) are
  counted, because the exclave is part of the unit: 38 same-county pairs in edition 2026-07-09. No commune reaches
  2,500 only through such a pair.
- "Reach 2,500 with one neighbour" adds the population of the largest same-county neighbour to the unit's own. It is
  a size check on two units, not a merger scenario: it ignores which pairs are possible, distances, travel times,
  seats and the other units around. The neighbour may be a town or a municipality, so a second column counts
  commune neighbours only.
- Dispersion is the straight-line distance from every inhabited village to the commune seat, from the geo-spatial.org
  locality points (state 2020-12-31). It is not a travel time: roads, relief, closures and the Danube Delta water
  network are not in it. Villages flagged `ghost` (117 in communes) are left out and counted. The seat is the
  locality of type 22 as in SIRUTA; the seat designated by any later rule is not modelled.

**Caveats.** Population of a unit moves every year; the localities are a 2020 state (SIRUTA records no change of units
or codes from 2020 to S1 2026, see SIRUTA-PITFALLS.md); Bucharest as a whole (179132) has no row, its six sectors are
rows with empty thresholds.

