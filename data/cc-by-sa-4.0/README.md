# Data under CC BY-SA 4.0

These files use the geo-spatial.org UAT boundary line (`ro_admin_lau_line`), which carries the legal status of each
boundary segment. The dataset page states no license of its own; the geo-spatial.org site footer states CC BY-SA 4.0,
so the files are distributed under CC BY-SA 4.0. A catalog record for the line on the geo-spatial.org
GeoNetwork states CC BY 4.0; until the publisher clarifies this, the stricter license is applied. Anything you build by combining them with other data must be shared
under the same license.

| File | Rows | Content |
|---|---|---|
| `border_status.csv` / `.parquet` | 9,362 | border status (`agreed`, `notAgreed`, `mixed`) for the same pairs as `adjacency.csv`; empty for 83 pairs (69 point contacts, 14 missing from the line) |
| `missing_in_gso_line.csv` / `.parquet` | 14 | pairs that are neighbors in the ANCPI polygons but missing from the line |
| `gso_segments_cluj.geoparquet` | 288 | boundary segments with `legal_stat` that touch Cluj County (EPSG:4326) |
| `reform_dispersion.csv` / `.parquet` | 2,862 | per commune: distances in a straight line from its inhabited villages to its seat (geo-spatial.org locality points, state 2020-12-31; the locality set carries no license of its own and is treated as CC BY-SA 4.0 like the line) |
| `qa_report.md` | | the quality report of this edition (quotes figures from the line) |

**The border status reflects the ANCPI 2025-03-24 topology**, not the 2026-07-09 polygons. For the 84 pairs with
`geometry_changed_since_status = 1` the status is indicative only.

## Attribution

> Border status: geo-spatial.org, ro_admin_lau_line (ANCPI topology 2025-03-24), CC BY-SA 4.0. UAT boundaries: ANCPI
> (2026-07-09), CC BY 4.0.
> Locality points (for `reform_dispersion`): geo-spatial.org, ro_localitati_punct (state 2020-12-31), CC BY-SA 4.0.
> SIRUTA: INS, CC BY 4.0. Processing: Cristina Alexa / MapTheClouds, romania-uat, CC BY-SA 4.0.

The full license text is in [LICENSE](LICENSE) (https://creativecommons.org/licenses/by-sa/4.0/).
