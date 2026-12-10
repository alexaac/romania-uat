# Prior art

Several public projects publish Romanian administrative-unit data. This page lists the ones known as of December 2026,
what each provides, and how this dataset relates to them. Counts and licenses were read from each project's own
documentation or files; where that was not possible, the entry says so.

## Adjacency and accessibility

- **CristianNichifor/romania-reforms** (https://github.com/CristianNichifor/romania-reforms; earlier name
  `administrative-reform-simulator`). An interactive simulator for administrative reform on 3,186 units (Bucharest as six
  sectors), EPSG:3844. Geometry from geo-spatial.org, roads from OpenStreetMap. Builds an adjacency graph of 9,281 pairs
  from the geo-spatial.org boundary lines, with shared border length and a flag for borders crossed by a road; seat
  points; and travel times on graph edges. Code under MIT (repository root) and Apache-2.0 (simulator folder). The graph
  is stored as internal binary files indexed by position, for use by the application.
  The difference between 9,281 pairs there and 9,293 Rook pairs here comes from the 14 pairs missing in the line file,
  the point contacts, and the newer ANCPI edition (see [METHODOLOGY.md](METHODOLOGY.md)).
- **Marius Comper, "Trei kilometri peste Dunăre"** (https://mariuscomper.uk/vecini-la-trei-kilometri/, December 2026).
  An article with a national analysis of neighboring units: 3,181 units from the ANCPI 2025 boundaries (Bucharest as
  one unit), 9,251 neighbor pairs with a shared border longer than 100 m (EPSG:3844), 9,209 of them routed on
  OpenStreetMap roads, with the ratio of road to straight-line distance, with and without ferries. The method is
  described on the page; the pair table is not published for download and no license is stated. The pair counts are
  not comparable with the ones here, which have no minimum border length.

## Boundary polygons

- **National-Youth-Foundation/harta-romania-uat** (https://github.com/National-Youth-Foundation/harta-romania-uat).
  geo-spatial.org boundaries in seven formats, from country to UAT level, with and without Bucharest sectors, SHA-256
  manifest, CC BY-SA 4.0.
- **code4romania/rezultatevot** (https://github.com/code4romania/rezultatevot). Election results platform; includes
  simplified UAT polygons per county keyed on `natcode`, and a SIRUTA table. MPL-2.0.
- **Eurostat GISCO LAU** (https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units/local-administrative-units).
  Yearly LAU boundaries for the EU at 1:1M, with `GISCO_ID` = `RO_<SIRUTA>`, population and area. Romania 2024 has 3,181
  units (Bucharest as one). Distributed under Eurostat's own reuse terms.
- **geoBoundaries ROU** (https://www.geoboundaries.org/). ADM2 from ANCPI source data, CC BY 4.0, with name and ID only
  (no SIRUTA code).
- **GADM 4.1** (https://gadm.org/). Level 2 for Romania has 2,939 units, without SIRUTA codes. The license allows
  academic and other non-commercial use and does not allow redistribution.
- **HDX COD-AB ROU** (https://data.humdata.org/dataset/cod-ab-rou). ANCPI-based boundaries for regions and counties
  only, CC BY-IGO.
- **Overture Maps divisions** (https://docs.overturemaps.org/guides/divisions/). Administrative divisions conflated from
  OpenStreetMap and geoBoundaries, ODbL, including a `division_boundary` line type between neighboring divisions.
- **OpenStreetMap.** Many locality nodes carry `siruta:code`; administrative boundaries at UAT level
  (`admin_level=8`) are mapped but, as of late 2026, rarely tagged with SIRUTA codes.
- Smaller or unmaintained GeoJSON and SVG collections exist on GitHub (for example `rpetre/uat-geojson`,
  `akaleeroy/romania-uat`), mostly derived from geo-spatial.org.

## Code lists and crosswalks

- **romania/siruta** (https://github.com/romania/siruta). Normalized SIRUTA from data.gov.ro, split into counties, UAT
  and localities, with a metadata file and SHA-256. Data CC BY 4.0, code WTFPL.
- **mariuscomper/puntea-administrativa** (https://github.com/mariuscomper/puntea-administrativa). A crosswalk of SIRUTA,
  fiscal codes, postal codes, Wikidata identifiers, 2021 census population and coordinates for 3,187 records, with a
  quality report. In December 2026 the project page states that the project has been withdrawn (HTTP 410) and its data
  files and API are no longer online; the repository keeps the README, the citation file and a CC0 1.0 license.
- **Gabrieldevro/romania-geo-data** (https://github.com/Gabrieldevro/romania-geo-data). 42 counties and 13,755
  localities with SIRUTA codes, the code of their UAT, postal codes and disambiguated labels, in JSON, CSV and SQL, with
  npm and Packagist packages for search in code. No geometry and no population. Licensed MIT and OGL-ROU.
- **strainu/SIRUTA** (https://github.com/strainu/SIRUTA). Python library for SIRUTA, including the check-digit
  algorithm and the note on codes that do not follow it.
- **Wikidata.** Property P843 (SIRUTA code) is set on about 3,181 Romanian municipality, town and commune items. Property
  P47 ("shares border with") is set on a small fraction of them.
- **Datawrapper basemaps** (https://api.datawrapper.de/v3/basemaps). The chart tool offers a map of the Romanian
  communes in two variants, with and without the Bucharest sectors, keyed on `natCode` (the SIRUTA code) and on the
  fiscal code. The map is part of the Datawrapper product; the source and edition of its geometry are not stated in the
  public list. Tables keyed on SIRUTA, such as the ones here, can be matched to it directly.
- **code4romania/romanian-elections-data** (https://github.com/code4romania/romanian-elections-data). Backup of the
  official electoral authority's turnout and results files, MPL-2.0.

## Population and statistics

- **dorinspoaller/recensamant-ro-2011-2021** (https://github.com/dorinspoaller/recensamant-ro-2011-2021). The 2011 and
  2021 census results cleaned and linked on SIRUTA (`siruta_uat`, `siruta_sat`): 3,181 units with Bucharest as one unit
  (the sectors appear in the village table), 13,596 villages, with age, ethnicity, religion, economic activity and
  education tables. The cleaning work is under CC BY 4.0. These are resident census figures, while the population here
  is by domicile on 1 January 2026; the two can be joined on the SIRUTA code.
- **CIDS-UBB/pytempo** (https://github.com/CIDS-UBB/pytempo). A Python client for the INS TEMPO-Online API, tested on
  table POP107D and published on PyPI as `pytempo-ins`, MIT. It covers the same source as
  `pipeline/scripts/08_population.py`, as a general library.

## What this dataset adds

1. **Adjacency as a documented table** keyed on SIRUTA (`siruta_a`, `siruta_b`), dated and versioned, in CSV and
   Parquet, with contact type (shared border or point), border length measured in EPSG:3844, and a flag for pairs that
   exist only through exclaves.
2. **Border status** per pair (agreed, not agreed, mixed), with the version of the topology it refers to and a flag where
   the geometry changed since.
3. **Edition tracking.** A table of the units and pairs that changed between the ANCPI editions of 2025-03-24 and
   2026-07-09.
4. **Seat points** from OpenStreetMap with the method used for each one.
5. **Reproducible travel-time sample** (OSRM on a dated OSM extract) for one county, with diagnostic columns.
6. **License separation by file**, so that the CC BY 4.0 core can be used without share-alike obligations.
7. **A QA report on every build**, including the SIRUTA checks described in [SIRUTA-PITFALLS.md](SIRUTA-PITFALLS.md).

This dataset does not republish boundary polygons; the official ANCPI service and the projects above already serve them.
It is meant to be joined with any of them through the SIRUTA code.
