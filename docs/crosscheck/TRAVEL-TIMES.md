# Crosscheck: travel times for all of Romania

Verdict: B

Checked on 14 December 2026, before the files were published. Publishable with the warnings below: the times are
reproducible, agree in rank with the one comparable open source and have plausible average speeds (26.5 to 84.3 km/h,
median 49.3 km/h), but they are theoretical and optimistic (no traffic, no waiting at ferries, default speeds through
long villages), and counts above a fixed line (30 or 45 minutes) move a lot with any calibration.

Files covered, in `data/odbl-1.0/`:

- `travel_times_ro.csv` (6,325 rows): from the seat of each of the 3,186 units to the nearest town or city and to the
  county seat.
- `travel_routes_ro_web.geojson` (5,772 routes): the routes of the same table, one per pair, simplified for the web
  (Douglas-Peucker 0.0008 degrees, 3 decimals, position error under about 110 m).
- `roads_cluj_main.geojson` (10,362 lines): the main roads of Cluj County (motorway to tertiary) as a backdrop for the
  Cluj map, from the same OpenStreetMap extract, simplified; no value is computed from them.

## Method of the check

1. Reproduction: all 6,317 routes with a time were computed again with the same local OSRM and the same files. Largest
   difference: 0.0 minutes. The result is deterministic.
2. Open comparison: Nelson et al. 2019, "travel time to cities" (CC BY 4.0), read at the point of every seat.
3. The road composition of 25 routes (national, county and communal roads, ferries) was read from the local OSRM.
4. No public routing service and no public OpenStreetMap service was used.

## Comparison with Nelson et al. 2019

Nelson measures the time to the EDGE of the nearest GHSL urban center of more than 5,000 people (2015), on a 1 km cost
grid; these files measure from the seat point to the seat point of a town or city by law. The targets differ: towns
under 5,000 people are missing in Nelson, and large communes count as towns there (304 communes have the value 0).

| Subset | N | Spearman | Median, these files | Median, Nelson | Median ratio |
|---|---|---|---|---|---|
| All communes with a value | 2,859 | 0.59 | 19.3 min | 15.0 min | 1.27 |
| Communes whose target is a municipality, Nelson above 0 (targets nearly the same) | 1,112 | 0.76 | 21.3 min | 13.0 min | 1.62 |

The ranks agree (0.76 where the targets are nearly the same); the difference in level is expected (edge of the town
against its center, 1 km grid). Above 30 minutes: 564 communes here, 511 in Nelson; above 45 minutes: 85 here, 155 in
Nelson. Nelson cannot be used to calibrate (other target, other year, other network), only as an order of magnitude.

## Sample of routes

The farthest units and the largest detours were read route by route. Examples: Chilia Veche to Tulcea 101.5 min
(dike road and a 5 minute ferry, probably optimistic); Nereju to Panciu 89.3 min; Bătrâna to Deva 85.6 min; Săveni
(Ialomița) to Țăndărei, detour 6.6 times the straight line, real (a river without a direct bridge). All nine routes with
a detour above 3 are real (rivers, parallel valleys, mountains), not misplaced points.

Points: Lunca Cernii de Jos has an approximate seat point (rounded coordinates, nearest connected road at 583 m, effect
about 1 minute), flagged in `note`. Maliuc starts across the Sulina branch, flagged "partial by water". Crișan, Sfântu
Gheorghe, Sulina and C.A. Rosetti have no road: their times are empty, never 0.

Ferries: 14 routes (8 units) cross a ferry, counted with the crossing time from OpenStreetMap and no waiting time
(`via_ferry`, `ferry_min`).

## Prior art

| Source | Year | What | Level |
|---|---|---|---|
| Nelson et al., Scientific Data 6:266, figshare 10.6084/m9.figshare.7638134 | 2019 (data 2015) | travel time to urban centers on a 1 km grid, worldwide | A (CC BY 4.0) |
| Weiss et al., Nature 553 | 2018 | the same family of methods, cities of 50,000 or more | A? |
| Eurostat GISCO, geographic accessibility | 2025 | TomTom network with observed speeds, to hospitals and schools, 1 km grid | A? |
| ESPON TAUD | 2022 | network analysis of access in rural areas | A? |
| World Bank, Competitive Cities (2013), Magnet Cities (2017) | 2013, 2017 | functional areas and commuting | A (CC BY 3.0 IGO) |
| Bulai and Ursu, Geographia Technica 1/2012 | 2012 | a road cost model for Romania | D (cited only) |

What these files add: all 3,186 units point to point, with the route and its length; targets that are towns and
county seats by law; the OSRM version, the profile checksum and the extract date published, so the result can be
reproduced exactly; explicit empty values for the Delta.

## Limits and the warnings shown on the map

1. Theoretical car driving times without traffic (OSRM, OpenStreetMap, October 2026). Real trips are usually longer,
   especially at rush hour and on village roads.
2. Measured from the seat to the town, not from every village.
3. Ferry crossings are counted without waiting time.
4. No road access: Sulina, Sfântu Gheorghe, Crișan, C.A. Rosetti.
5. Nearest town means the nearest town or city by law (SIRUTA), in any county, not the nearest one with a given
   service.
6. Sensitivity: with every time 20% longer, the count of routes to the nearest town above 30 minutes goes from 661 to
   1,043, and above 45 minutes from 103 to 287. No published factor exists for Romania, so no calibrated column is
   given.

Attribution: © OpenStreetMap contributors, ODbL 1.0. Where the comparison is shown: Nelson et al. 2019, CC BY 4.0.
