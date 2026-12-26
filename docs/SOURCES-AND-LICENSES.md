# Sources and licenses

The tables are split into three folders by license, so that each file carries only the obligations of the sources it
actually uses. The code in [`../pipeline/`](../pipeline/), [`../examples/`](../examples/) and [`../app/`](../app/) is
licensed under Apache-2.0 (see [`../LICENSE`](../LICENSE)); the app's own data files in `app/data/` are simplified
ANCPI polygons and SIRUTA rows, under the CC BY 4.0 terms of those sources, and its vendored libraries keep their
licenses (`app/vendor/*/LICENSE.txt`).

Raw source files are not redistributed. The pipeline downloads them from the URLs below and records the SHA-256 of each
file in `sources.json`. The only exception is the population of the Bucharest sectors: its totals are versioned as a
small CSV in `pipeline/reference/` (see the note below).

## Sources

| Source | Publisher | Version used | What is taken | License |
|---|---|---|---|---|
| UAT boundaries, service `AUAdministrativeUnitRomania` | ANCPI | 2026-07-09 (service updated 2026-11-18) | UAT polygons, ANCPI names and levels | CC BY 4.0, as stated on data.gov.ro and on the ArcGIS item |
| UAT boundaries, previous edition | ANCPI | 2025-03-24 | used only to compute the changes between editions | CC BY 4.0 |
| SIRUTA register | INS | S1 2026 | codes, names, types, parent units, seats | CC BY 4.0 (data.gov.ro) |
| TEMPO-Online, table POP107D | INS | 1 January 2026 (table updated 2026-10-02, downloaded 2026-12-07) | population by domicile, all ages, both sexes, per UAT | CC BY 4.0, as stated on data.gov.ro for the TEMPO database |
| Population by domicile on 1 January 2026 for the Municipality of Bucharest and its sectors, final data | INS, Bucharest Regional Statistics Office (Direcția Regională de Statistică a Municipiului București, DRSMB) | published on www.bucuresti.insse.ro; table provided on request on 2026-12-08 | population by domicile, all ages, both sexes, for the six sectors | reuse authorized by DRSMB with a clear and precise indication of the source, see note below |
| Local Administrative Units (LAU), file `EU-27-LAU-2024-NUTS-2024.xlsx`, sheet RO | Eurostat | LAU 2024, NUTS 2024 (downloaded 2026-12-09) | degree of urbanisation (DEGURBA), city and functional urban area (FUA) codes and names per LAU; the population and area columns are not used | CC BY 4.0 under the Eurostat copyright notice (source acknowledged, changes stated) |
| Census 2021 (RPL 2021), resident population by UAT, tables 1.03 / 1.05 / 1.22 | INS, recensamantromania.ro | definitive results, 2023 | NOT used: the pages state no license or reuse condition (checked 2026-12-12); `pop_rpl_2021` stays empty until the INS confirms one | none stated |
| `ro_admin_lau_line` | geo-spatial.org, from the ANCPI topology of 2025-03-24 | file dated 2025-08-18 | border status per segment (`legalStat`) | see note below; treated as CC BY-SA 4.0 |
| `ro_localitati_punct` | geo-spatial.org | state of 2020-12-31 | build-time check of seat points; distances from villages to the commune seat (`reform_dispersion`) | see note below; treated as CC BY-SA 4.0 |
| OpenStreetMap, Geofabrik Romania extract | OpenStreetMap contributors | 2026-10-08 | `place` nodes, town halls, road network | ODbL 1.0 |
| OSRM (osrm-backend v6.0.0, `car.lua`) | Project OSRM | v6.0.0 | routing engine (software) | BSD-2-Clause |
| List of cities and towns in Romania | Wikipedia contributors | revision 1388707512 (2026-11-29) | control list of 319 towns and municipalities for QA | CC BY-SA 4.0 |

### Download URLs

- ANCPI 2026-07-09 (query endpoint, requested with `outSR=3844`, in pages of 2,000 features):
  `https://services-eu1.arcgis.com/tt6hwS9xmcvnRjQC/arcgis/rest/services/AUAdministrativeUnitRomania/FeatureServer/1/query`
  Dataset page: https://data.gov.ro/dataset/unitati-administrativ-teritoriale-api
  Item metadata: https://www.arcgis.com/sharing/rest/content/items/34caa6c03a5442908871e35a977d643d?f=json
- ANCPI 2025-03-24 (shapefile, EPSG:4326):
  `https://open-data-ancpi.hub.arcgis.com/api/download/v1/items/466b7199c19f4904831e14bc7f407af9/shapefile?layers=1`
  This URL no longer serves the file (HTTP 403 as of 2026-12-07) and the older feature service requires a token. The
  previous edition is therefore published here only as change tables, not as polygons.
- SIRUTA S1 2026:
  https://data.gov.ro/dataset/721c9059-5f87-4c79-9854-a1d5c18f58d5/resource/dac903f0-32b5-489a-89e7-2c80d96cf68d/download/siruta_s1_2026.csv
  Dataset page: https://data.gov.ro/dataset/siruta_s1-2026
- INS TEMPO-Online POP107D: the public JSON service of TEMPO, one request per county:
  `http://statistici.insse.ro:8077/tempo-ins/matrix/dataSet/POP107D` (table description and dimensions:
  `http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D`).
  Dataset page with the license: https://data.gov.ro/dataset/baza-de-date-statistice-tempo (publisher Institutul
  National de Statistica, `"license_id": "CC-BY-4.0"`, `"license_title": "Creative Commons Attribution 4.0"` in the
  data.gov.ro API, and `"schema:license": "https://creativecommons.org/licenses/by/4.0/"` in the page metadata,
  checked 2026-12-07).
- INS DRSMB, population of the Bucharest sectors: https://www.bucuresti.insse.ro/ (home page, box "Populatia - ian.
  2026"). The table used was provided on request on 2026-12-08 (Excel 97-2003, 43,008 bytes, not redistributed); its
  totals are in `pipeline/reference/ins_bucharest_sectors_2026-01-01.csv`.
- Eurostat, Local Administrative Units (LAU):
  https://ec.europa.eu/eurostat/web/nuts/local-administrative-units (file
  https://ec.europa.eu/eurostat/documents/345175/501971/EU-27-LAU-2024-NUTS-2024.xlsx, 19,424,906 bytes, downloaded
  2026-12-09; SHA-256 in `pipeline/sources.json`). Copyright notice:
  https://ec.europa.eu/eurostat/help/copyright-notice (checked 2026-12-09).
- geo-spatial.org UAT boundary lines:
  https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_line.gpkg
  Description: https://geo-spatial.org/ghiduri/procesari-etl/administrative-boundaries/ro-admin-lau-line
- geo-spatial.org locality points: https://geo-spatial.org/vechi/file_download/29542
  Page: https://geo-spatial.org/vechi/download/romania-seturi-vectoriale
- OpenStreetMap extract: https://download.geofabrik.de/europe/romania-latest.osm.pbf
  (the extract changes daily; the build records its replication timestamp)
- Wikipedia list: https://en.wikipedia.org/wiki/List_of_cities_and_towns_in_Romania

### Note on the Eurostat LAU table

`urbanisation` keeps five columns of sheet RO of the Eurostat LAU table for 2024: `DEGURBA`, `CITY ID`, `CITY NAME`,
`FUA ID` and `FUA_NAME`. The sheet has 3,181 rows, one per Romanian LAU, and its `LAU CODE` is the SIRUTA code, so
every row joins exactly on `siruta`; the only UATs without a row are the six Bucharest sectors, because Eurostat
lists Bucharest as one unit (179132).

- **License:** the Eurostat copyright notice licenses the content owned by the EU under CC BY 4.0 and authorizes the
  reuse of statistical data and metadata for commercial and non-commercial purposes, provided the source is
  acknowledged and changes are stated. The notice excludes data identified as belonging to sources other than
  Eurostat; DEGURBA, the city codes and the FUA codes are Eurostat classifications. The `POPULATION` and
  `TOTAL AREA` columns of the same file are supplied by the countries and marked as not validated by Eurostat, so
  they are not copied here.
- **Citation, in the form Eurostat asks for:** "Source: Eurostat, Local Administrative Units (LAU) 2024,
  https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09."
- **Changes made:** only the Romanian sheet is used; the columns are renamed; an English label is added for the
  three classes; names are respelled with comma below (ș, ț); one row per UAT is written, with the six sector rows
  empty. Eurostat is not responsible for this processing.
- **Not verified here:** the reference year of the commuting data behind the Romanian functional urban areas. The
  table is the 2024 list of units; it does not state that year, so this repository does not state it either.

### Note on the population figures

POP107D is the population by domicile: Romanian citizens with their domicile, as written in the identity card, in the
unit on 1 January, whatever their usual residence. It is larger than the usually resident population (19,041,322 on
1 January 2026 in TEMPO table POP105A, against 21,646,220 by domicile in POP107D) because it includes people living
abroad. TEMPO publishes the population by domicile per UAT; the usually resident population (POP105A) goes only down
to county level, and the 2021 census site states no license, so neither is used here. POP107D lists Bucharest only as a whole (SIRUTA 179132): the
Bucharest total is a separate row, and the six sectors come from the INS table described below. TEMPO figures can be revised; the pipeline records the SHA-256 of the downloaded
file.

### Note on the population of the Bucharest sectors

- **Source:** INS, Bucharest Regional Statistics Office (Direcția Regională de Statistică a Municipiului București,
  DRSMB), table "Populația după domiciliu la 1 ianuarie 2026 pe grupe de vârstă și sexe la nivelul Municipiului
  București și a sectoarelor administrative - date definitive" (one sheet, 18 age groups by sex, for the Municipality
  and each sector). Only the totals of all ages are used.
- **Where it is published:** DRSMB publishes these data on its site, https://www.bucuresti.insse.ro/ (home page, box
  "Populatia - ian. 2026"), and updates them periodically, as stated in its email of 2026-12-08.
- **How it was obtained:** requested on 2026-12-07; the table was provided on request on 2026-12-08. The original
  Excel file is not redistributed. Its totals (total, male, female for the Municipality and each sector) are versioned
  in [`pipeline/reference/ins_bucharest_sectors_2026-01-01.csv`](../pipeline/reference/), and `pipeline/sources.json`
  records the size (43,008 bytes) and SHA-256
  (`2f34ff890e68e52cbcf6cda261e99f42c3e2514cab96324418281afb9d674758`) of the original. With
  `INS_SECTOR_XLS=<path to the original>`, the pipeline also checks the original and that the CSV matches it.
- **Consistency:** same definition (domicile) and reference date (1 January 2026) as POP107D. The Municipality total of
  the table and the sum of the six sectors are both 2,108,049, the POP107D figure for 179132; the pipeline stops if
  they differ.
- **Reuse condition:** DRSMB authorizes the use of its statistical data only with a clear and precise indication of
  the source (DRSMB email of 2026-12-08: "utilizarea datelor statistice este autorizata numai cu indicarea clara si
  precisa a sursei"). The six figures are reused here on that basis, always with the citation below. The table is not
  part of the TEMPO database, whose CC BY 4.0 license is stated on data.gov.ro. The CC BY 4.0 license of
  `data/cc-by-4.0/` covers this compilation and its processing; it does not replace the DRSMB condition, so anyone who
  reuses the sector figures must keep the citation.
- **How to cite:** "INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08."

### Note on the geo-spatial.org license

The geo-spatial.org data sets used here do not state a license on the data set itself. The site footer states
CC BY-SA 4.0 (CC BY-SA 3.0 on the older site). A catalog record for the line data set
(https://services.geo-spatial.org/geonetwork/srv/api/records/e4d24e1e-f749-4425-806f-1c33dabd20f2/formatters/xml) states
CC BY 4.0. Until the publisher confirms one license for the data set, this repository applies the more restrictive
reading, CC BY-SA 4.0, to every file that uses it. If CC BY 4.0 is confirmed, those files can move to the CC BY folder in
a later edition.

## Folders

| Folder | License | Files | Derived from |
|---|---|---|---|
| [`data/cc-by-4.0/`](../data/cc-by-4.0/) | CC BY 4.0 | `uat`, `adjacency`, `adjacency_changes`, `uat_changes`, `shared_borders_cluj`, `population`, `urbanisation`, `reform_package` | ANCPI + SIRUTA; INS TEMPO POP107D for `population`, and INS DRSMB for the six sector rows; Eurostat LAU 2024 for `urbanisation` |
| [`data/cc-by-sa-4.0/`](../data/cc-by-sa-4.0/) | CC BY-SA 4.0 | `border_status`, `missing_in_gso_line`, `gso_segments_cluj`, `reform_dispersion`, `qa_report.md` | geo-spatial.org line and locality points + ANCPI + SIRUTA |
| [`data/odbl-1.0/`](../data/odbl-1.0/) | ODbL 1.0 | `seats`, `travel_times_cluj_sample`, `travel_routes_cluj_sample` | OpenStreetMap + SIRUTA |
| [`pipeline/reference/`](../pipeline/reference/) | per file, see below | control lists for QA, manual inputs and the INS table of the sectors | |

`pipeline/reference/`: `siruta_parents_s1_2026.csv` and `siruta_checkdigit_exceptions.csv` are derived from SIRUTA
(CC BY 4.0); `towns_reference.csv` is derived from Wikipedia (CC BY-SA 4.0); `seats_manual.csv` lists OpenStreetMap town
hall objects (ODbL 1.0); `ins_bucharest_sectors_2026-01-01.csv` holds the totals of the INS DRSMB table of the
Bucharest sectors (reuse with a clear and precise indication of the source, see the note above).

The QA report is in the CC BY-SA folder because it quotes figures from the geo-spatial.org line file.

### Not published

`seats_gso_checks.csv` is a control file produced during the build, not a deliverable to combine with other data. It
compares the OSM seat points with the geo-spatial.org locality points (distances, dispersion of villages around each
seat), so it mixes a CC BY-SA 4.0 source with an ODbL source. Both licenses carry share-alike terms that cannot be
satisfied at the same time for one file, so it is not published. The QA report states its summary figures.

## Attribution

Use the line for every folder you use.

- CC BY 4.0 folder: "UAT boundaries: ANCPI (edition 2026-07-09), CC BY 4.0. SIRUTA: INS, CC BY 4.0. Derived tables:
  Cristina Alexa / MapTheClouds, romania-uat, CC BY 4.0." If you use `population`, add: "Population by domicile on
  1 January 2026: INS, TEMPO-Online, table POP107D, CC BY 4.0." If you use the six sector rows, add: "INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08." If you use `urbanisation`, add: "Source: Eurostat, Local Administrative Units (LAU) 2024, https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09", and say what you changed.
- CC BY-SA 4.0 folder, in addition: "Border status: geo-spatial.org, ro_admin_lau_line (ANCPI topology 2025-03-24),
  CC BY-SA 4.0. Derived tables: Cristina Alexa / MapTheClouds, romania-uat, CC BY-SA 4.0."
- ODbL folder, in addition: "© OpenStreetMap contributors, ODbL 1.0. Derived database: Cristina Alexa / MapTheClouds,
  romania-uat, ODbL 1.0."

## Combining files

- `adjacency.csv` alone, or joined with any CC BY 4.0 data: CC BY 4.0 applies.
- Joining `adjacency.csv` with `border_status.csv`: the result is an adaptation of CC BY-SA 4.0 material and must be
  shared under CC BY-SA 4.0 (or a compatible license).
- Joining any table with `seats.csv` or the travel times into a new database: ODbL 1.0 applies to that database,
  including its share-alike terms for public use. Maps and charts made from it are Produced Works under ODbL and need
  the OpenStreetMap attribution.
- Do not merge CC BY-SA 4.0 and ODbL material into one redistributed file without checking that both sets of terms can
  be met.

This page is a practical summary, not legal advice. The license texts in each folder are authoritative.

## The geographic frame (`app/data/frame/`)

- Country borders, rivers, coast: Natural Earth 1:10m (public domain), borders kept only within about 130 km of Romania.
- Shaded relief outside the border: Terrain Tiles on AWS Open Data (terrarium, zoom 6), built from public-domain and open
  elevation data; at this zoom and place mainly ETOPO1, GMTED2010, SRTM and EU-DEM. Attribution as asked by the tiles'
  documentation (tilezen/joerd, docs/attribution.md): "ETOPO1, GMTED2010, SRTM; EU-DEM, produced using Copernicus data
  and information funded by the European Union". The full list is in that document; the app shows the line above.
- Built by `app/scripts/build_frame.py` (`FRAME_SOURCES` = the folder with the cached extracts).
