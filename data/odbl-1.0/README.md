# Data under ODbL 1.0

Point coordinates and travel times derived from OpenStreetMap. Released under the Open Database License (ODbL) 1.0.
A database that includes these data must stay under ODbL; maps and other produced works need the attribution below.

| File | Rows | Content |
|---|---|---|
| `seats.csv` / `.parquet` | 3,186 | the seat locality of every UAT with an OSM point |
| `travel_times_cluj_sample.csv` / `.parquet` | 161 | free-flow road times from the 81 seats of Cluj County (OSRM) |
| `travel_routes_cluj_sample.geojson` / `.geoparquet` | 161 | the computed routes (EPSG:4326) |

Travel times are theoretical: fastest path on the OSM road network with the default OSRM car profile, no traffic.

## Attribution

> © OpenStreetMap contributors, ODbL 1.0. Seat localities: INS SIRUTA, CC BY 4.0. Processing: Cristina Alexa /
> MapTheClouds, romania-uat, ODbL 1.0.

The full license text is in [LICENSE](LICENSE) (https://opendatacommons.org/licenses/odbl/1-0/).
