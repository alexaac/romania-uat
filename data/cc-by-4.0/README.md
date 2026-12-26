# Data under CC BY 4.0

Derived only from ANCPI UAT boundaries (2026-07-09 and 2025-03-24), the INS SIRUTA classification (S1 2026) and the
INS TEMPO-Online table POP107D (population by domicile), all published under CC BY 4.0, and, for the six Bucharest
sector rows of `population`, the INS Bucharest Regional Statistics Office (DRSMB), whose data may be reused with a
clear and precise indication of the source (see the note below). The table `urbanisation` comes from the Eurostat
table of local administrative units (LAU) for 2024, reused under the Eurostat copyright notice (CC BY 4.0). These
files can be used for any purpose, including commercially, with attribution.

| File | Rows | Content |
|---|---|---|
| `uat.csv` / `.parquet` | 3,186 | one row per UAT: codes, names, county, level, area |
| `adjacency.csv` / `.parquet` | 9,362 | one row per pair of neighboring UATs (`siruta_a` < `siruta_b`) |
| `adjacency_changes.csv` / `.parquet` | 88 | pairs that changed between the 2025-03-24 and 2026-07-09 boundaries |
| `uat_changes.csv` / `.parquet` | 57 | UATs whose geometry changed between the two editions |
| `population.csv` / `.parquet` | 3,187 | population by domicile on 1 January 2026 for each UAT, the six sectors included, plus one row for the Bucharest total (179132), which equals the sum of the six sectors |
| `urbanisation.csv` / `.parquet` | 3,187 | Eurostat degree of urbanisation (1 cities, 2 towns and suburbs, 3 rural areas), city and functional urban area of each UAT, 2024, plus one row for Bucharest as a whole (179132); the six sector rows are empty, because Eurostat classifies Bucharest only as a whole |
| `reform_package.csv` / `.parquet` | 3,186 | one row per UAT: population below 1,500 / 2,500 / 3,000 (communes), same-county neighbours, reach of 2,500 with one neighbour; derived from the files above, the 2021 census columns are empty |
| `shared_borders_cluj.geoparquet` | 288 | shared border lines for the pairs that touch Cluj County (EPSG:4326) |

Column dictionary: see the main [README](../../README.md#column-dictionary).

## Attribution

> UAT boundaries: ANCPI (2026-07-09), CC BY 4.0. SIRUTA: INS, CC BY 4.0. Population: INS, TEMPO-Online, table
> POP107D, 1 January 2026, CC BY 4.0; population of the Bucharest sectors: INS, Direcția Regională de Statistică a
> Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data,
> www.bucuresti.insse.ro; table provided on request on 2026-12-08. Degree of urbanisation and functional urban
> areas: Source: Eurostat, Local Administrative Units (LAU) 2024,
> https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09; joined on SIRUTA, names
> respelled with comma below; Eurostat is not responsible for this processing. Processing: Cristina Alexa /
> MapTheClouds, romania-uat, CC BY 4.0.

### Note on the population of the six Bucharest sectors

The six sector rows of `population.csv` (179141, 179150, 179169, 179178, 179187, 179196) come from the INS table
"Populația după domiciliu la 1 ianuarie 2026 pe grupe de vârstă și sexe la nivelul Municipiului București și a
sectoarelor administrative - date definitive" of the Bucharest Regional Statistics Office (Direcția Regională de
Statistică a Municipiului București, DRSMB). DRSMB publishes these data on its site, https://www.bucuresti.insse.ro/,
and updates them periodically; the table used here was provided on request on 2026-12-08. Its totals are versioned in
[`pipeline/reference/ins_bucharest_sectors_2026-01-01.csv`](../../pipeline/reference/), with the size and SHA-256 of
the original file in `pipeline/sources.json`.

Reuse condition: DRSMB authorizes the use of its statistical data only with a clear and precise indication of the
source (DRSMB email of 2026-12-08: "utilizarea datelor statistice este autorizata numai cu indicarea clara si precisa
a sursei"). The six figures are reused here on that basis, always with the citation below. The CC BY 4.0 license of
this folder covers the compilation and processing; it does not replace that condition, so anyone who reuses the sector
figures must keep the citation: "INS, Direcția Regională de Statistică a Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, www.bucuresti.insse.ro; table provided on request on 2026-12-08."

### Note on the degree of urbanization and the functional urban areas

`urbanisation.csv` keeps five columns of the Eurostat table "Local Administrative Units (LAU)" for 2024 (file
`EU-27-LAU-2024-NUTS-2024.xlsx`, sheet RO, 3,181 rows, downloaded on 2026-12-09 from
https://ec.europa.eu/eurostat/web/nuts/local-administrative-units; SHA-256 in `pipeline/sources.json`): `DEGURBA`,
`CITY ID`, `CITY NAME`, `FUA ID` and `FUA_NAME`. The `LAU CODE` of that sheet is the SIRUTA code, so the join is exact.
Changes made here: the columns were renamed, an English label was added for the three classes, and the names were
respelled with comma below (ș, ț). The population and area columns of the Eurostat file are not reused: the file
marks them as supplied by the country and not validated by Eurostat.

Eurostat lists Bucharest only as a whole. Its class is on the row 179132, and the six sector rows are left empty
with a note, because a class given to the whole city is not a class measured for each sector.

A functional urban area is a city plus its commuting zone, defined by Eurostat and the OECD: the surrounding units
where at least 15 % of employed residents work in the city. The table says whether a UAT belongs to one; it does
not say how many people commute.

Reuse: Eurostat copyright notice, https://ec.europa.eu/eurostat/help/copyright-notice (CC BY 4.0; the source must be
acknowledged and changes stated). Citation: "Source: Eurostat, Local Administrative Units (LAU) 2024,
https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09." Eurostat is not responsible
for the processing done here.

The full license text is in [LICENSE](LICENSE) (https://creativecommons.org/licenses/by/4.0/).
