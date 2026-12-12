<p>
  <a href="https://maptheclouds.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/maptheclouds-logo-dark.svg">
      <img src="docs/assets/maptheclouds-logo-light.svg" alt="MapTheClouds" width="220">
    </picture>
  </a>
</p>

# romania-uat

Open tables for the 3,186 Romanian administrative-territorial units (UAT: communes, towns, municipalities and the six
sectors of Bucharest), keyed on the official SIRUTA code:

- **Units**: codes, names, county, level, area and number of parts for every UAT.
- **Adjacency**: which units share a border, how long it is, whether they only touch at a point and whether the pair
  exists only through an exclave.
- **Border status**: whether each border is officially agreed, as published in the ANCPI data.
- **Population**: the official population by domicile on 1 January 2026 for every UAT, from INS TEMPO-Online (table
  POP107D), with the Bucharest total as one extra row. POP107D publishes Bucharest only as a whole; the six sectors
  come from the INS Bucharest Regional Statistics Office (DRSMB, www.bucuresti.insse.ro), with the same definition and
  date.
- **Degree of urbanization and functional urban area**: the class Eurostat gives every unit (cities, towns and
  suburbs, rural areas) and the functional urban area it belongs to, if any, from the Eurostat table of local
  administrative units for 2024. Eurostat lists Bucharest only as a whole, so the six sectors are left empty.
- **Seats**: the seat locality of every unit as an OpenStreetMap point.
- **Sample travel times**: free-flow road times from the 81 seats of Cluj County to the nearest town and to
  Cluj-Napoca.
- **Changes between editions** of the ANCPI boundaries (2025-03-24 and 2026-07-09).

Everything is reproducible from the original sources with the [pipeline](pipeline/), checked by
[43 automated tests](data/cc-by-sa-4.0/qa_report.md) and split into folders by license, so the CC BY 4.0 core can be
used without share-alike obligations.

## Contents

- [Edition and counts](#edition-and-counts)
- [Editions and releases](#editions-and-releases)
- [Download](#download)
- [Quick start](#quick-start)
- [Files and licenses](#files-and-licenses)
- [Column dictionary](#column-dictionary)
- [Catalog (STAC)](#catalog-stac)
- [App](#app)
- [API](#api)
- [How to cite](#how-to-cite)
- [Limits](#limits)
- [Documentation](#documentation)
- [Found a mistake?](#found-a-mistake)
- [License](#license)

## Edition and counts

Current edition: **2026-07-09** (ANCPI UAT boundaries 2026-07-09, INS SIRUTA S1 2026, INS TEMPO POP107D population on
1 January 2026, INS population of the Bucharest sectors on 1 January 2026, Eurostat LAU 2024, OpenStreetMap
2026-10-08), published
2026-12-10. See the [CHANGELOG](CHANGELOG.md) for the previous edition (2025-03-24).

| | 2026-07-09 |
|---|---|
| UATs | 3,186 (2,862 communes, 216 towns, 102 municipalities, 6 sectors of Bucharest) |
| Pairs sharing a border (Rook) | 9,293 |
| Pairs touching only at a point | 69 |
| All pairs (Queen) | 9,362 |
| Pairs that exist only through an exclave | 45 |
| Units with more than one part | 38 |
| Borders not officially agreed (2025-03-24 status) | 492 pairs, plus 7 mixed |
| Seats with an OpenStreetMap point inside their own unit | 3,186 |
| Population by domicile, 1 January 2026 (INS) | 21,646,220 for the 3,186 units; the Bucharest total row (179132) is 2,108,049 |
| Population of the six sectors (INS DRSMB) | 2,108,049 in total, equal to the POP107D figure for Bucharest |
| Degree of urbanization (Eurostat DEGURBA, 2024) | 35 cities, 437 towns and suburbs, 2,708 rural areas; the 6 sectors not classified (Bucharest as a whole, 179132, is a city) |
| Functional urban areas (Eurostat, 2024) | 32 areas with 1,399 UATs, plus Bucharest as a whole |

**3,186 or 3,181?** SIRUTA and ANCPI list Bucharest as six sectors, which gives 3,186 units. Eurostat GISCO LAU,
Wikidata and some election files treat Bucharest as one unit (SIRUTA 179132), which gives 3,181. Details in
[SIRUTA pitfalls](docs/SIRUTA-PITFALLS.md).

## Editions and releases

Each edition is named after the ANCPI boundary version it is built on and is tagged and released on GitHub with that
name, for example [`2026-07-09`](https://github.com/alexaac/romania-uat/releases/tag/2026-07-09). A correction within
an edition gets a suffix (`2026-07-09.1`). The [changelog](CHANGELOG.md) says what changed and why; the `v1` API keeps
its fields across editions.

## Download

You don't need to clone the repository: every file is also served directly from the site, so you can download it or
read it from a script by its address. The main tables:

- https://alexaac.github.io/romania-uat/data/cc-by-4.0/uat.csv
- https://alexaac.github.io/romania-uat/data/cc-by-4.0/adjacency.csv
- https://alexaac.github.io/romania-uat/data/cc-by-4.0/population.csv
- https://alexaac.github.io/romania-uat/data/cc-by-sa-4.0/border_status.csv
- https://alexaac.github.io/romania-uat/data/odbl-1.0/seats.csv
- https://alexaac.github.io/romania-uat/metadata.json (license, rows, columns and SHA-256 of every file)

Replace `.csv` with `.parquet` for the Parquet copy. The [Downloads page](https://alexaac.github.io/romania-uat/app/#/downloads)
of the app lists every file of the three folders with its size.

## Quick start

Read the tables with codes as text (never as numbers, see [SIRUTA pitfalls](docs/SIRUTA-PITFALLS.md)):

```python
import pandas as pd

uat = pd.read_csv("data/cc-by-4.0/uat.csv", dtype={"siruta": str, "county_siruta": str, "siruta_parent": str})
adj = pd.read_csv("data/cc-by-4.0/adjacency.csv", dtype={"siruta_a": str, "siruta_b": str})

# neighbors of Cluj-Napoca (SIRUTA 54975)
n = adj[(adj.siruta_a == "54975") | (adj.siruta_b == "54975")]
print(n[["name_a", "name_b", "contact", "border_km"]])
```

To add the population to the units, read `population.csv` the same way and join on `siruta`:

```python
pop = pd.read_csv("data/cc-by-4.0/population.csv", dtype={"siruta": str})
uat_pop = uat.merge(pop[["siruta", "population"]], on="siruta", how="left")
print(uat_pop.population.sum())  # 21,646,220; the Bucharest total row (179132) has no match, so nothing is counted twice
```

The Parquet copies keep the codes as text without any option. In R: `readr::read_csv(file, col_types = readr::cols(.default = "c"))` reads every column as text; convert `border_km` or `population` with `as.numeric()` when you need them.

**Use with Datawrapper.** Datawrapper has a ready map of the Romanian communes, "Romania > Communes (with Bucharest
Sectors)", whose key `natCode` is the SIRUTA code. Upload `uat.csv` or `population.csv`, pick that map and match the
`siruta` column (or `natcode`, the same code) to `natCode`: all 3,186 units find their area, the six sectors included.
The map itself belongs to Datawrapper and is not part of this repository.

Examples with no dependencies beyond Python 3:

```bash
python3 examples/neighbors.py 54975                          # neighbors of a unit, by code or name
python3 examples/neighbors.py 54975 --status                 # with border status (CC BY-SA 4.0)
python3 examples/join_by_siruta.py examples/sample_codes.csv code   # join any CSV by SIRUTA, report unmatched rows
python3 pipeline/scripts/verify_checksums.py                 # check every file against metadata.json
```

Polygons are not redistributed here. Get them from the official ANCPI service
(`AUAdministrativeUnitRomania`, CC BY 4.0, see [sources](docs/SOURCES-AND-LICENSES.md)) and join on `nationalCode` =
`siruta`. The pipeline downloads them in their native EPSG:3844 coordinates.

## Files and licenses

| Folder | License | Files | Sources |
|---|---|---|---|
| [`data/cc-by-4.0/`](data/cc-by-4.0/) | CC BY 4.0 | `uat`, `adjacency`, `adjacency_changes`, `uat_changes`, `shared_borders_cluj`, `population`, `urbanisation` | ANCPI, INS SIRUTA, INS TEMPO (POP107D), INS Bucharest Regional Statistics Office (sector population), Eurostat (LAU 2024) |
| [`data/cc-by-sa-4.0/`](data/cc-by-sa-4.0/) | CC BY-SA 4.0 | `border_status`, `missing_in_gso_line`, `gso_segments_cluj`, `qa_report.md` | geo-spatial.org boundary line, ANCPI, INS SIRUTA |
| [`data/odbl-1.0/`](data/odbl-1.0/) | ODbL 1.0 | `seats`, `travel_times_cluj_sample`, `travel_routes_cluj_sample` | OpenStreetMap, INS SIRUTA |
| `pipeline/`, `examples/`, `app/` | Apache-2.0 | code | |

Every table comes as CSV (UTF-8) and Parquet; geometries as GeoParquet (and GeoJSON for the small route file), in
EPSG:4326. [`metadata.json`](metadata.json) lists license, provenance, rows, columns and SHA-256 for every file.
Each data folder has its license text and the attribution to use. If you join files from different folders, the
result carries the obligations of all of them: see [combining files](docs/SOURCES-AND-LICENSES.md#combining-files).

## Column dictionary

Codes are text. Values of `level`, `change` and `target_type` are kept in Romanian, as in the official classification.

### `uat.csv`

| Column | Meaning |
|---|---|
| `siruta` | SIRUTA code of the unit (key) |
| `natcode` | same code, under the name used by ANCPI (`nationalCode`) and geo-spatial.org |
| `gisco_id` | `RO_<siruta>`, the identifier form of Eurostat GISCO LAU (Bucharest stays as six sectors) |
| `name` | display name from SIRUTA (comma diacritics, Unicode-aware capitalization) |
| `name_siruta` | SIRUTA name normalized (upper case, comma diacritics, single spaces) |
| `name_ancpi` | name as published by ANCPI |
| `county`, `county_code`, `county_siruta` | county name, SIRUTA county number (`JUD`), SIRUTA code of the county (403 for Bucharest) |
| `siruta_parent` | SIRUTA parent (`SIRSUP`): the county, or 179132 for the sectors |
| `level`, `tip_siruta` | SIRUTA type: 1 `municipiu resedinta de judet` (county seat municipality), 2 `oras` (town), 3 `comuna` (commune), 4 `municipiu` (municipality), 6 `sector` |
| `ancpi_level` | level as published by ANCPI (`nationalLevelName`) |
| `area_km2` | area in EPSG:3844 |
| `n_parts` | number of polygon parts (more than 1 means exclaves) |
| `ancpi_version` | ANCPI `inspireId_versionId` |

### `population.csv`

| Column | Meaning |
|---|---|
| `siruta` | SIRUTA code of the unit (key, text); 3,186 UAT rows plus one row `179132` for the Bucharest total |
| `population` | number of persons with their domicile in the unit (all ages, both sexes); official INS figure for every row, never 0 |
| `population_year`, `reference_date` | 2026 and 2026-01-01 (the figure is the stock on 1 January) |
| `definition` | `domicile`: Romanian citizens with their domicile (the address in the identity card) in the unit, wherever they usually live; this includes people living abroad, so it is not the resident population |
| `source_url` | INS TEMPO-Online table POP107D; for the six sectors, the DRSMB site https://www.bucuresti.insse.ro/ |
| `note` | the full source of the six sector rows (INS DRSMB, table provided on request on 2026-12-08) and the meaning of the `179132` row |

The 3,186 UATs add up to 21,646,220, the national total of POP107D for 1 January 2026. The six sectors add up
exactly to the `179132` row (2,108,049), so never add that row to them: sum either the 3,186 UATs, or the 3,180 units
outside Bucharest plus `179132`. Join on `siruta` with `uat.csv`; the `179132` row has no match there, which is
expected.

| Sector | SIRUTA | `population` (1 January 2026) |
|---|---|---|
| Sector 1 | 179141 | 264,185 |
| Sector 2 | 179150 | 352,826 |
| Sector 3 | 179169 | 475,633 |
| Sector 4 | 179178 | 327,865 |
| Sector 5 | 179187 | 295,221 |
| Sector 6 | 179196 | 392,319 |
| Bucharest | 179132 | 2,108,049 |

### `urbanisation.csv`

| Column | Meaning |
|---|---|
| `siruta` | SIRUTA code of the unit (key, text); 3,186 UAT rows plus one row `179132` for Bucharest as a whole |
| `degurba` | Eurostat degree of urbanisation (DEGURBA): `1` cities, `2` towns and suburbs, `3` rural areas; empty for the six sectors |
| `degurba_label_en` | the English name of the class |
| `city_id`, `city_name` | Eurostat code and name of the city, for the units of class 1 (for example `RO002C`, Cluj-Napoca); "(greater city)" marks a city made of several units |
| `fua_id`, `fua_name` | Eurostat code and name of the functional urban area the unit belongs to (for example `RO002F`, Cluj-Napoca); empty when it belongs to none |
| `source_year` | 2024, the year of the Eurostat LAU table |
| `note` | why the six sector rows are empty, and the meaning of the `179132` row |

Source: Eurostat, Local Administrative Units (LAU) 2024, sheet RO, whose `LAU CODE` is the SIRUTA code. Counts: 35
cities, 437 towns and suburbs and 2,708 rural areas among the 3,186 UATs; 32 functional urban areas with 1,399 UATs
(1,400 Eurostat units with Bucharest). Eurostat lists Bucharest only as a whole: class 1, city `RO001C`, functional
urban area `RO001F`. That class stays on the `179132` row and the six sector rows are empty, because a class given
to the whole city is not a class measured for each sector. If you need one for the sectors, take the `179132` row
and say that it is the class of the whole city.

A functional urban area is a city plus its commuting zone, as defined by Eurostat and the OECD: the surrounding
units where at least 15 % of employed residents work in the city. The table tells which units belong to an area. It
is not a count of commuters and it does not rank the units inside an area. The population and area columns of the
Eurostat file are not copied: the file marks them as not validated by Eurostat, and this repository has
`population.csv` and `area_km2`.

### `adjacency.csv`

| Column | Meaning |
|---|---|
| `siruta_a`, `siruta_b` | the two units, `siruta_a` < `siruta_b` in numeric order; each pair appears once |
| `name_a`, `name_b`, `county_a`, `county_b` | names from SIRUTA |
| `same_county` | 1 if both units are in the same county |
| `contact` | `line` (shared border, Rook) or `point` (touch at a point only, Queen) |
| `border_km` | shared border length in km, measured in EPSG:3844; 0 for `point` |
| `via_exclave` | 1 if the pair disappears when each unit is reduced to its largest part |
| `year`, `source_version` | edition of the boundaries and source versions |

### `border_status.csv` (CC BY-SA 4.0)

| Column | Meaning |
|---|---|
| `siruta_a`, `siruta_b`, `contact` | same pairs as `adjacency.csv` |
| `border_status` | `agreed` (all segments agreed), `notAgreed` (none), `mixed`; empty for the 69 pairs that touch only at a point and the 14 line pairs missing from the line (83 pairs) |
| `notagreed_km`, `gso_km`, `gso_segments`, `in_gso_line` | km not agreed, km and number of segments in the line, presence in the line |
| `geometry_changed_since_status` | 1 if the pair changed contact or length by more than 50 m since 2025-03-24 (84 pairs); their status is indicative |
| `status_version` | ANCPI topology the status refers to (2025-03-24) |

### `seats.csv` (ODbL 1.0)

| Column | Meaning |
|---|---|
| `siruta_uat`, `uat_name`, `county`, `level`, `tip_uat` | the unit |
| `siruta_seat`, `seat_name` | the seat locality (SIRUTA type 9, 17 or 22 under the unit); for the six Bucharest sectors `siruta_seat` is empty, because SIRUTA lists no seat locality for a sector, and `seat_name` is the sector town hall |
| `lon`, `lat` | OpenStreetMap point, EPSG:4326 |
| `source` | `osm_siruta` (place node with the seat code, 3,171), `osm_name` (place node with the same name inside the unit, 7), `osm_uat_code` (node with the unit code, 1), `manual` (town hall building, the 6 sectors and Ungheni) |
| `osm_node_id`, `manual_ref` | OSM reference |
| `osm_dup`, `in_polygon`, `licence_coord` | number of OSM nodes with the same code, point inside the unit (1), license of the coordinates |

### `travel_times_cluj_sample.csv` (ODbL 1.0)

| Column | Meaning |
|---|---|
| `siruta_from`, `name_from`, `seat_from` | origin unit and seat |
| `siruta_to`, `name_to`, `county_to` | destination unit |
| `target_type` | `oras_sau_municipiu_cel_mai_apropiat` (nearest town or municipality, for communes), `alt_oras_sau_municipiu_cel_mai_apropiat` (nearest other town, for towns), `resedinta_cluj_napoca` (Cluj-Napoca) |
| `km`, `min_freeflow`, `avg_kmh` | road distance, free-flow minutes (OSRM, no traffic), average speed |
| `straight_km`, `detour_ratio` | straight-line distance and road / straight ratio |
| `min_calibrated` | empty until a validation with observed times |
| `snap_from_m`, `snap_to_m` | distance from the point to the nearest road |
| `profile_version`, `osm_date` | OSRM profile and OSM extract date |

### `adjacency_changes.csv` and `uat_changes.csv`

- `adjacency_changes.csv`: `change` (`pereche noua` new pair, `pereche disparuta` removed pair, `contact point -> line`,
  `border_km schimbat > 50 m` border length changed by more than 50 m, `via_exclave 1 -> 0`), values of both editions,
  `uat_geometry_changed` (1 if one of the units is in `uat_changes.csv`).
- `uat_changes.csv`: `change` (`geometrie` geometry, `nume` name, `tip` type), areas of both editions, `d_area_m2` and
  `d_area_rel` after removing the uniform scale factor between editions (0.99999245), `d_perimeter_m`.

`missing_in_gso_line.csv` uses the `adjacency.csv` columns. The GeoParquet samples carry the pair columns plus geometry.

## Catalog (STAC)

The files are described by a static [STAC](https://stacspec.org/) 1.1.0 catalog, in the layout of
[Portolan](https://portolan-sdi.org/) catalogs: [`catalog.json`](catalog.json) at the root, one collection per
license (`stac/cc-by-4.0/`, `stac/cc-by-sa-4.0/`, `stac/odbl-1.0/`), and one item per table with its CSV, Parquet
and GeoParquet files as assets. Each collection and each asset carries its SPDX license (`CC-BY-4.0`,
`CC-BY-SA-4.0`, `ODbL-1.0`), the attribution text, the providers, the file size and the SHA-256 (as a `file:checksum`
multihash, equal to `metadata.json`), the rows and columns, and the extent (all of Romania, or the Cluj bounding box for
the samples). No data file is changed: the catalog only points to them.

- Open it: https://alexaac.github.io/romania-uat/catalog.json (for example in a STAC browser).
- [`DATA-GUIDE.md`](DATA-GUIDE.md) describes the files, join keys, licenses and what carries over when you combine them, with
  DuckDB examples that read the Parquet files over HTTP.
- Rebuild and check: `python3 -I scripts/build_stac.py`, then `python3 -I scripts/check_stac.py` (standard library only;
  it also runs `pystac` and `stac-validator` when they are installed).

## App

The [`app/`](app/) folder is a static site that shows the data in use. Its home page is a map, "What's around a
city?": pick any of the 3,186 units by a click, by name or by SIRUTA code, and the map tells where it ends in nine
steps, from its longest shared border to its county. The other pages are the county view, the Bucharest crosswalk,
the edition changes, seats and travel times, a SIRUTA lookup, matching your own CSV in the browser, the SIRUTA charts,
downloads and credits. English and Romanian.

- **The map (home page):** the selected unit, the neighbor it shares its longest border with, the direct neighbors
  lighting up from their own stretch of border in 500 m bands (one hue, strong near the border and fading with
  distance), the shared border as ordered bars, the neighbors side by side with population, density and their class in the
  Eurostat degree of urbanisation (2024), the functional urban area the unit belongs to as a quiet hatch (or a plain
  sentence when it belongs to none), a summary, the county as the union of its units, and three other places to try. Play, Pause, Previous and Next work with the mouse
  and the keyboard; with reduced motion the same steps are shown as still states. The story as text and a table of the
  neighbors (shared border, share, population, density, degree of urbanization, functional urban area, exclave,
  border status) are always below the map. Bucharest
  as a whole (179132; "Bucharest (whole municipality, 6 sectors)" in the search, or `#/?siruta=179132`) is one unit
  made of its six sectors: the lines between them are not drawn, its 14 neighbors in Ilfov are each listed once with
  their borders along all the sectors added up, and its figures are those of the whole municipality. Each sector can
  still be picked on its own.
  The map names the units at every zoom, as many as fit under a cap per zoom band, by rank and then by population:
  Bucharest and the county seat municipalities first, the other municipalities from zoom 7.5, the towns from 8.5,
  the communes from 10, each rank a little later on a phone; once a unit is picked its name and its neighbors' come
  first and the other names turn muted. These are names of administrative units: a commune
  appears once, its villages are not on the map. A click on a name picks that unit. Each step has a legend of what it
  draws. Methods, checks and design rules are in [docs/HOME-MAP-STUDY.md](docs/HOME-MAP-STUDY.md).
- **Deep links:** `app/#/?siruta=54975&step=3` opens Cluj-Napoca at the end of step 3. `siruta` is any of the 3,186
  codes or 179132; `step` goes from 0 (the city) to 8 (any city), and without it the story plays from the start. The
  old address `#/neighbors?siruta=54975` still works and opens the same unit at step 3. An unknown code or step shows a
  message instead of a silent default.
- **No new data for the map:** the shared borders are the edges that the simplified polygons of two neighbors have in
  common, and the 500 m bands are computed in the browser (in a Web Worker) from the distance to that border. The
  kilometers shown are always the official `border_km` of `adjacency.csv`, never the length of the simplified line.
  For a unit on the edge of the country the map says that the rest of its boundary is the national border. The roads
  that cross a border, the buildings on both sides of it and the growth since 2011 are planned for the next edition.

Each page starts with a short "What can you do on this page?" text and has a table or list alternative for every chart
and for the map; the app follows WCAG 2.2 AA (keyboard, screen readers, contrast, reduced motion) and works from 360 px.

- **Geometry:** the ANCPI 2026-07-09 polygons (CC BY 4.0) simplified with `shapely.coverage_simplify` at 150 m, so
  neighbors keep exactly shared borders, then written as one GeoJSON in EPSG:4326 with 4 decimals
  (`app/data/uat_geo.json`, 4.9 MB, about 1.2 MB compressed). No basemap and no API key. For full-resolution polygons
  use the official ANCPI service.
- **Charts:** SIRUTA sunburst, radial tree, beeswarm and radial bars, sized by population by domicile on 1 January
  2026 (INS), number of localities (SIRUTA) or area (ANCPI). Bucharest appears as its six sectors in the national
  population views, with the official INS sector figures, and in its own tree. The SIRUTA lookup, the county view and the
  Bucharest page show the population with its year, definition and source; for the six sectors they name INS DRSMB
  as the source.
- **Data:** the app reads the tables from `data/` and its own files from `app/data/`, built by
  `app/scripts/build_app_data.py --raw-dir <pipeline raw folder> --data-dir data`.
- **Libraries:** MapLibre GL JS 5.24.1 (BSD-3-Clause) and D3 7.9.0 (ISC), vendored in `app/vendor/` with their licenses.

Run locally from the repository root:

```bash
python3 -m http.server 8000
# open http://localhost:8000/app/
```

Publish on GitHub Pages: in the repository settings, Pages, set the source to "GitHub Actions". The workflow
[`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs on every push to `main` that touches `app/`, `data/`
or `metadata.json` (or by hand): it checks every data file against `metadata.json` and the app data, builds the API,
assembles `app/`, `data/` and `metadata.json` into one site and deploys it. The site opens at
https://alexaac.github.io/romania-uat/.

Tests: `python3 app/tests/check_data.py` (data counts and names), `python3 app/tests/check_ring.py` (every shared
border of `adjacency.csv` can be derived from the app polygons, and nothing else), `node app/tests/normalize.mjs` (the
SIRUTA code repair used by the CSV match page) and `node app/tests/ring.test.mjs` (the timing of the map steps and the
500 m bands; with `--all` it builds the ring of all 3,186 units and checks every sentence in both languages, about two
minutes). Three more need a browser (Playwright; usage in each file header): `app/tests/a11y.mjs` (axe-core on every
page, English and Romanian, desktop and 360 px, light and dark), `app/tests/map.mjs` (the map: deep links, keyboard,
reduced motion, history, 360 px, chart labels, city names, legend, layout) and `app/tests/perf.mjs` (ring build time and frame times with the CPU
slowed 4 times).

## API

The site also serves the CC BY 4.0 tables as a static JSON API: plain files on GitHub Pages, no server and no key,
readable from any website or script (GitHub Pages allows cross-origin requests).

Try it in the browser: [alexaac.github.io/romania-uat/app/api.html](https://alexaac.github.io/romania-uat/app/api.html) picks any unit, shows its
record (population, urbanization, neighbors with border lengths) and the JavaScript and Python lines that read it.

| Endpoint | Content |
|---|---|
| https://alexaac.github.io/romania-uat/api/v1/index.json | every UAT: `siruta`, `name`, `county`, `level` |
| `https://alexaac.github.io/romania-uat/api/v1/uat/{siruta}.json` | one UAT: codes, name, county, level, area, population on 1 January 2026 with its source, `urbanisation` (Eurostat degree of urbanisation and functional urban area, 2024; `null` for the six sectors) and its neighbors (`contact`, `border_km`, `via_exclave`) |
| https://alexaac.github.io/romania-uat/api/v1/meta.json | edition, license, attribution, counts (units, pairs, units per degree of urbanization, functional urban areas), the Bucharest total and the SHA-256 of the input tables |

The population of Bucharest as a whole (179132, 2,108,049) is only in `meta.json` (`bucharest_total`): 179132 is not
a UAT here, so there is no `uat/179132.json`; each of the six sectors has its own file. The same holds for the
Eurostat class of Bucharest as a whole, which is in `meta.json` (`urbanisation.bucharest_whole`).

```js
const r = await fetch("https://alexaac.github.io/romania-uat/api/v1/uat/54975.json");  // Cluj-Napoca
const uat = await r.json();
console.log(uat.population.value, uat.neighbors.map((n) => n.name));
```

The API is built from `data/cc-by-4.0/` at every deploy by [`pipeline/scripts/09_api.py`](pipeline/scripts/09_api.py)
(Python standard library only; it stops if a code, a pair or the Bucharest total does not match). The border status
(CC BY-SA 4.0) and the seats (ODbL 1.0) are not in it: read them from their own folders. `v1` stays stable; a change
of fields gets a new version, a new edition updates the values.

To query the tables with SQL without downloading them, DuckDB reads the published Parquet files over HTTP:

```sql
-- duckdb
SELECT a.name_a, a.name_b, a.border_km
FROM 'https://alexaac.github.io/romania-uat/data/cc-by-4.0/adjacency.parquet' a
WHERE a.siruta_a = '54975' OR a.siruta_b = '54975';
```

## How to cite

> Alexa, C. (2026). romania-uat: Romanian administrative units (UAT) keyed on SIRUTA, edition 2026-07-09.
> MapTheClouds. https://github.com/alexaac/romania-uat

Keep the attribution of the folders you use (see each folder's README). Machine-readable citation: [CITATION.cff](CITATION.cff).

## Limits

- **Border status is from the 2025-03-24 topology.** The geo-spatial.org line has not been rebuilt on the 2026-07-09
  boundaries; for the 84 pairs with `geometry_changed_since_status = 1` the status is indicative. A few pairs where the line
  assigns segments of neighboring borders to the pair (for example Bragadiru / Pietroșani in Teleorman, with
  `gso_km` far above `border_km`) are best read as indicative too.
- A `notAgreed` border means the boundary is not officially settled in the published data; the dataset says nothing
  about the reason or the stage of any dispute.
- **Travel times are theoretical**: fastest path on the OpenStreetMap road network with the default OSRM car profile,
  no traffic, signals, works or seasonal closures. They exist only for Cluj County, as a sample.
- Seat points are the OpenStreetMap node of the seat locality (village or town center), not the town hall, except for
  the six sectors and Ungheni (Argeș).
- OpenStreetMap quality varies locally.
- **Population is by domicile, not by usual residence**, on 1 January 2026; it includes Romanian citizens living abroad
  who keep a domicile in Romania. TEMPO figures can be revised.
- **The sector figures come from a separate INS source.** DRSMB publishes them on www.bucuresti.insse.ro and updates
  them periodically; the exact table used here was provided on request on 2026-12-08. Only its totals are versioned,
  as `pipeline/reference/ins_bucharest_sectors_2026-01-01.csv`, with the size and SHA-256 of the original file in
  `pipeline/sources.json`. DRSMB authorizes reuse only with a clear and precise indication of the source (see
  [Sources and licenses](docs/SOURCES-AND-LICENSES.md)).
- The geo-spatial.org license is not stated on the datasets; the CC BY-SA 4.0 of the site footer is applied until the
  publisher clarifies it.
- The dataset makes no recommendation about administrative reorganization.

## Documentation

- [SIRUTA pitfalls](docs/SIRUTA-PITFALLS.md): codes as text, Bucharest, diacritics, check digits, known errors.
- [Methodology](docs/METHODOLOGY.md): adjacency, border length, exclaves, border status, seats, travel times, edition diff.
- [Study of the home map](docs/HOME-MAP-STUDY.md): what the map shows, its methods and checks, the design rules it keeps.
- [Sources and licenses](docs/SOURCES-AND-LICENSES.md): every source with its download URL and license.
- [Prior art](docs/PRIOR-ART.md): other public datasets on Romanian administrative units.
- [Earlier work](docs/EARLIER-WORK.md): earlier articles and code on SIRUTA and Romanian elections.
- [Pipeline](pipeline/README.md): how to rebuild every file.
- [Changelog](CHANGELOG.md).

## Found a mistake?

If a code, a name, a neighbor pair or a figure looks wrong, or something you need is missing, tell me and I'll fix it
in the next edition: open an [issue](https://github.com/alexaac/romania-uat/issues) with the SIRUTA code and what you
expected, or write to alexa@maptheclouds.com. Corrections are listed in the [changelog](CHANGELOG.md). What to
include in a report, and how to propose a change to the code or the docs: [CONTRIBUTING](CONTRIBUTING.md).

## License

Code (`pipeline/`, `examples/`, `app/`): [Apache-2.0](LICENSE). Data: the license of its folder
(CC BY 4.0, CC BY-SA 4.0 or ODbL 1.0). Copyright 2026 Cristina Alexa / MapTheClouds.
