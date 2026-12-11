# Changelog

Editions are named after the version of the ANCPI UAT boundaries they are built on.

## Planned for the next edition

- A `datapackage.json` (Frictionless Data Package v2) next to `metadata.json`, written by
  `pipeline/scripts/07_publish.py` from the same checksums, so that data tools can read the schema of every table.
- American spelling in the metadata keys: `licence` becomes `license` in `metadata.json` and `pipeline/sources.json`,
  and the `licence_coord` column of `seats` becomes `license_coord`. This changes the checksums, so it waits for a new
  edition.
- A DOI for each release (Zenodo), added to `CITATION.cff` and to "How to cite".

## Unreleased

- App: `app/api.html`, a page to try the JSON API: pick a unit by name or SIRUTA code and see its record from
  `api/v1/uat/{siruta}.json` (population, urbanization, neighbors with border lengths, the raw JSON), with copyable
  JavaScript and Python lines; English and Romanian. Linked from the README.
- App, home map: Bucharest as a whole can be picked, as "Bucharest (whole municipality, 6 sectors)" in the search
  (found by București, Bucuresti, Bucharest or 179132) or with `#/?siruta=179132`. It is one unit made of the six
  sectors: the lines between the sectors are not drawn, its 14 neighbors (all in Ilfov) are each listed once with
  their borders along all the sectors added up (103.535 km in all; Pantelimon 3.796 km along sectors 2 and 3), and
  no border between two sectors is counted. The figures are those of the whole municipality, and the text says so:
  population 2,108,049 (row 179132, equal to the sum of the sectors), area the sum of the sectors, Eurostat class of
  179132 (city). The county step says that Bucharest is the municipality at county level, not part of Ilfov.
- Tests: `ring.test.mjs` checks Bucharest as a whole (no sector pair, each neighbor once, the sums, the outline, the
  population, the nine steps in both languages) and runs in the Pages workflow; `map.mjs` and `a11y.mjs` open
  179132 on every step. No data file changed.
- App, home map: the selected unit is filled without antialiasing, so the edges between the six sectors no longer
  show as darker lines inside Bucharest as a whole; `map.mjs` checks that nothing is rendered along a border between
  two sectors.
- App, home map: a click in Bucharest asks which unit is meant, in a small dialog next to the pointer: "Bucharest
  (whole municipality)" or the sector under the pointer (the unit already selected is marked and does nothing). Focus
  goes to its first button, Tab stays in it, Escape closes it and returns to the map; it is not modal and never closes
  on its own. Nothing is selected, and no history entry is added, until a button is pressed. Clicks outside Bucharest
  work as before. Without a mouse, the table of a sector links to all of Bucharest, and the table of Bucharest lists
  the six sectors as links. `map.mjs` and `a11y.mjs` (axe with the dialog open) check it.
- App, home map: the names of all 3,186 units are a MapLibre symbol layer with its own collision detection, shown as
  many as fit under a cap per zoom band, at every zoom and after every pan, also once a unit is picked (the DOM names
  of the country view are gone). One point per unit, inside it, from the polygons the map draws
  (`app/scripts/build_label_points.mjs`, new file `app/data/uat_labels.json`). Rank sets the zoom, size and weight;
  population decides within a rank; the picked unit and its neighbors come first, and the neighbors' names stay the
  step labels. No glyph server: the glyphs are drawn in the page from the same serif.

## 2026-07-09 (published 2026-12-10)

Sources: ANCPI UAT boundaries 2026-07-09 (service `AUAdministrativeUnitRomania`, online since 2026-11-18), INS SIRUTA
S1 2026, INS TEMPO-Online POP107D (1 January 2026), INS DRSMB population of the Bucharest sectors (1 January 2026,
www.bucuresti.insse.ro, table provided on request on 2026-12-08), Eurostat Local Administrative Units (LAU) 2024
(downloaded 2026-12-09), geo-spatial.org boundary line (ANCPI 2025-03-24 topology), OpenStreetMap extract of
2026-10-08.

- Same 3,186 codes, names and types as the previous edition. 57 units have a changed boundary, in pairs that
  compensate each other (largest: Cernica / Fundeni, which moves the Ilfov / Călărași county border; Jiana / Vânjuleț;
  Greaca / Prundu).
- Rook pairs 9,293 -> 9,293; Queen pairs 9,364 -> 9,362; point-only pairs 71 -> 69; pairs only through exclaves
  48 -> 45.
- Removed pairs: Fundeni (Călărași) with Glina and with Pantelimon (Ilfov). Buzescu / Plosca (Teleorman) and
  Bosanci / Horodniceni (Suceava) change from a point contact to a shared border (3.187 km and 0.052 km). No new pair.
- 84 borders change length by more than 50 m: 36 touch a unit whose boundary moved; the other 48 all grow and touch no
  changed unit, which points to small gaps between neighboring polygons in the previous file.
- Boundaries are now read in the native EPSG:3844 coordinates (the previous file was an EPSG:4326 shapefile).
- Every seat point now comes from OpenStreetMap; border status and anything else derived from geo-spatial.org moved to
  separate CC BY-SA 4.0 files.
- Names: capitalization corrected, compared with the 2025-03-24 build, for 11 units and their seat localities with initials or inner particles, for example
  "C.A. Rosetti", "I.C. Brătianu", "Alexandru I. Cuza", "Ștefan cel Mare", "Alexandru cel Bun". A QA check now covers
  capitalization.
- New table `population.csv` (CC BY 4.0): official population by domicile on 1 January 2026 for all 3,186 UATs plus
  the Bucharest total (179132). INS TEMPO-Online, table POP107D, for the 3,180 units outside Bucharest and for 179132;
  the six sectors from the INS Bucharest Regional Statistics Office (DRSMB, www.bucuresti.insse.ro), same definition
  and date, table provided on request on 2026-12-08 (totals versioned in `pipeline/reference/`). The six sectors
  add up exactly to 2,108,049, the POP107D figure for 179132, and the 3,186 UATs to 21,646,220, the national total of
  POP107D. Built by `pipeline/scripts/08_population.py`, which stops if either sum fails. The app charts, the SIRUTA
  lookup, the county view and the Bucharest page use it. Source and license of the sector table in
  [SOURCES-AND-LICENSES](docs/SOURCES-AND-LICENSES.md#note-on-the-population-of-the-bucharest-sectors); comparison with
  an earlier grid-based estimate in [METHODOLOGY](docs/METHODOLOGY.md#10-population-of-the-bucharest-sectors).
- New table `urbanisation.csv` (CC BY 4.0): the Eurostat degree of urbanisation (DEGURBA: 35 cities, 437 towns and
  suburbs, 2,708 rural areas) and the functional urban area of each UAT (32 areas, 1,399 UATs), from the Eurostat
  LAU table for 2024, joined exactly on SIRUTA. Eurostat lists Bucharest only as a whole, so the class is on the
  extra row 179132 and the six sector rows are empty, with a note. The population and area columns of the Eurostat
  file are not copied (not validated by Eurostat). Built by `pipeline/scripts/10_urbanisation.py`, which stops if the
  file or a count changes. See [SOURCES-AND-LICENSES](docs/SOURCES-AND-LICENSES.md#note-on-the-eurostat-lau-table)
  and [METHODOLOGY](docs/METHODOLOGY.md#11-degree-of-urbanization-and-functional-urban-areas).
- Keys: `siruta` as text, `natcode` alias, `gisco_id` = `RO_<siruta>`; Parquet copies; `metadata.json` with SHA-256.
- Static JSON API on GitHub Pages (`api/v1/`): one file per UAT with population, degree of urbanization, functional urban area and neighbors, an index and a
  meta file, built from the CC BY 4.0 tables by `pipeline/scripts/09_api.py`. See [API](README.md#api).
- App: the home page is now a map, "What's around a city?". Pick any of the 3,186 units (click, name or SIRUTA code,
  or a link such as `app/#/?siruta=54975&step=3`) and it shows, in nine steps, the longest shared border, the direct
  neighbors in 500 m bands from that border, the shared border as ordered bars, the neighbors side by side with their
  degree of urbanization, the functional urban area of the unit, the county and other places to try, with the same story as text and as a table below. Before a unit is picked, the map names
  the units by rank and population: Bucharest and the county seats, then the other municipalities and towns, then the
  communes as it is zoomed in; each step has a legend of what it draws
  and the map has a scale bar. Methods, checks and design rules: [HOME-MAP-STUDY](docs/HOME-MAP-STUDY.md). The former Neighbors page is part of it
  (`#/neighbors?siruta=` still opens the unit) and the overview sits under the map. Everything is derived in the
  browser from `app/data/uat_geo.json` and the published tables.
- Full lists: [`adjacency_changes.csv`](data/cc-by-4.0/adjacency_changes.csv) and
  [`uat_changes.csv`](data/cc-by-4.0/uat_changes.csv).

## 2025-03-24 (built 2026-10-15, not republished in full)

Sources: ANCPI UAT boundaries 2025-03-24 (Hub shapefile, EPSG:4326, no longer downloadable), INS SIRUTA S1 2026,
geo-spatial.org boundary line and locality points, OpenStreetMap extract of 2026-10-08.

- 3,186 units, 9,293 Rook pairs, 9,364 Queen pairs, 71 point-only pairs, 48 pairs only through exclaves, 39 units with
  more than one part.
- 14 neighboring pairs in the ANCPI polygons are missing from the geo-spatial.org line.
- This edition is kept only as the reference for the changes listed above; its full tables are not part of the
  repository.
