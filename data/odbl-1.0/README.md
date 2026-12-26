# Data under ODbL 1.0

Point coordinates and travel times derived from OpenStreetMap. Released under the Open Database License (ODbL) 1.0.
A database that includes these data must stay under ODbL; maps and other produced works need the attribution below.

| File | Rows | Content |
|---|---|---|
| `seats.csv` / `.parquet` | 3,186 | the seat locality of every UAT with an OSM point |
| `travel_times_cluj_sample.csv` / `.parquet` | 161 | free-flow road times from the 81 seats of Cluj County (OSRM) |
| `travel_routes_cluj_sample.geojson` / `.geoparquet` | 161 | the computed routes (EPSG:4326) |
| `travel_times_ro.csv` | 6,325 | free-flow road times from the seats of all 3,186 units to the nearest town and to the county seat (OSRM local, OSM extract of 8 October 2026), with `via_ferry`, `ferry_min` and `note`; the four Delta units without a road have empty times |
| `travel_routes_ro_web.geojson` | 5,772 | the routes of `travel_times_ro.csv`, one per (`siruta_from`, `siruta_to`), simplified for the web (Douglas-Peucker 0.0008 degrees, 3 decimals) |
| `roads_cluj_main.geojson` | 10,362 | main roads of Cluj County for the map backdrop (motorway to tertiary, field `c` 0 to 3), from the Geofabrik extract of 8 October 2026, simplified (0.0004 degrees, 4 decimals) |

Travel times are theoretical: fastest path on the OSM road network with the default OSRM car profile, no traffic.

## Attribution

> © OpenStreetMap contributors, ODbL 1.0. Seat localities: INS SIRUTA, CC BY 4.0. Processing: Cristina Alexa /
> MapTheClouds, romania-uat, ODbL 1.0.

The full license text is in [LICENSE](LICENSE) (https://opendatacommons.org/licenses/odbl/1-0/).
