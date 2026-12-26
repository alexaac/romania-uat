# Changelog

Editions are named after the version of the ANCPI UAT boundaries they are built on.

## 2026-07-09 (published 2026-12-10)

### Communes below the line (December 2026)

- New tables: [`reform_package`](data/cc-by-4.0/) (every unit's population by registered address on 1 January 2026
  against the 1,500, 2,500 and 3,000 lines, communes only, with its same-county neighbors) and
  [`reform_dispersion`](data/cc-by-sa-4.0/) (how far each commune's villages are from its seat). Measurements only, no
  merger scenario.
- Travel times for all of Romania: [`travel_times_ro`](data/odbl-1.0/) (seat to the nearest town and to the county
  seat), with the routes and a crosscheck report in [docs/crosscheck/](docs/crosscheck/).
- Map stories in the app (Stories tab): **Below the line**, for any commune, and a 30 second version, each with Play
  (the story as a video), the steps as text, in English and Romanian, on the page of the Map Stories examples
  (`@orizont3d/maplibre-story` 0.1.0, vendored unchanged).
- The explorer map has layers for population, travel times and communes below the line; every commune links to its
  story.
- The STAC catalog and DATA-GUIDE.md list the new files.

### App updates since publication (no data file changed)

- 2026-12-12: a static STAC catalog ([`catalog.json`](catalog.json)) and an [`DATA-GUIDE.md`](DATA-GUIDE.md) describe the files, with the
  license, size and SHA-256 of each one.
- 2026-12-12: the JSON API page is in the app menu.
- 2026-12-11: a page to try the JSON API by name or SIRUTA code, with copyable JavaScript and Python lines:
  [app/api.html](https://alexaac.github.io/romania-uat/app/api.html); its search ignores diacritics ("barlad" finds
  Bârlad).
- 2026-12-10: unit names on the home map at every zoom.
- 2026-12-10: Bucharest can be picked as a whole municipality or by sector; a click in Bucharest asks which one.

### Data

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
