# Study of the home map, "What's around a city?"

This note records what the home map of the app shows, which methods it uses and how each of them is checked. It
follows the structure of a short study: subject, question, choices made at the start, data, methods, results,
validation, limits, then the design rules the map is held to.

## 1. Subject

Pick any of the 3,186 administrative units (UAT) and the map tells, in nine steps, where it ends: the unit, its
longest shared border, its direct neighbors lighting up from their own stretch of border in 500 m bands, the shared
border as ordered bars, the neighbors side by side (border, population, density, degree of urbanization), the
functional urban area the unit belongs to, a summary, the county, and "any city".

A city has three edges that do not coincide: its administrative boundary, the ring of units that touch it, and the
functional city, the area whose residents work in it. The map shows the first two from the ANCPI boundaries and the
third from the Eurostat classification, and keeps them apart.

What the map does not say: that the neighbors are a "metropolitan area" (a legal association with its own
membership), that being a neighbor or a member of a functional urban area is a number of commuters, or that a long
shared border means a strong link.

## 2. Question

"Where does a city end: at its administrative boundary, at the ring of its neighbors, or at its commuting zone, and
do the three coincide?" The answer can be no, and usually is: Cluj-Napoca has 7 neighbors along a line and 50 units
in its functional urban area, while most communes belong to no functional urban area and the ring is the whole
answer.

What would break the answer, and the test that looks for it:

- a unit whose ring cannot be derived from the simplified polygons (none in 3,187 builds);
- a functional urban area without its city, or with two (each of the 32 has exactly one);
- Eurostat codes that do not match SIRUTA (all 3,181 match).

## 3. Choices made at the start

- **Kind of visualization:** explanatory. One thesis, nine steps, and one choice left to the reader: the unit. The
  exploratory tools (tables, county view, lookup, CSV match) are the other pages of the app.
- **Each variable, its model and its nature:**

| Variable | Model | Nature | Shown as |
|---|---|---|---|
| neighbor or not, line or point | discrete objects (pairs of polygons) | nominal | the neighbor lights up; point contacts are listed, not lit |
| km of shared border | discrete objects (lines) | extensive (it adds up to the whole shared border) | bar length and line width, never a choropleth |
| distance to the shared border | continuous field, sampled on a grid and cut into 500 m classes | intensive | bands in one hue, strong near the border |
| population by domicile | objects aggregated per UAT | extensive | a written number only |
| density | objects aggregated per UAT | intensive (a ratio) | a written number; not colored, so it does not compete with the bands |
| degree of urbanisation (DEGURBA) | a class per UAT, derived by Eurostat from the population grid | ordinal | a text label per neighbor |
| functional urban area | a set of UATs | nominal, yes or no | an ink hatch and an outline |

- **Aggregation and the modifiable areal unit problem:** the unit is the UAT, and UATs differ a lot in size. Density
  per UAT hides where people live inside it. The length of a border depends on the scale it is measured at, so the
  kilometers are the official ones, measured on the full ANCPI polygons in EPSG:3844, not on the simplified polygons
  of the map. The 500 m bands are geometry (distance to the border), not a statistic of the neighbor.
- **What the map must not suggest:** that the residents of a unit in a functional urban area commute (the 15 %
  threshold is a property of the unit), or that an "urban" neighbor is urban everywhere.
- **Missing data:** the six Bucharest sectors have no Eurostat class and say "not classified"; the class of the whole
  city is never copied onto them. A unit outside every functional urban area gets a plain sentence and no hatch. A
  missing population would be an empty cell, never a zero.

## 4. Data

| Source | Used for | License |
|---|---|---|
| ANCPI, UAT boundaries, edition 2026-07-09 | polygons (simplified in `app/data/uat_geo.json`), neighbors, border lengths | CC BY 4.0 |
| INS, SIRUTA S1 2026 | codes and names with diacritics | CC BY 4.0 |
| INS, TEMPO-Online POP107D, and INS DRSMB for the six sectors | population by domicile on 1 January 2026 | CC BY 4.0; the sector figures with a clear indication of the source |
| Eurostat, Local Administrative Units (LAU) 2024 | degree of urbanisation, functional urban area | CC BY 4.0 (Eurostat copyright notice) |
| geo-spatial.org boundary line | border status, in the table only | treated as CC BY-SA 4.0 |

All of them are official open data. The map has no external basemap, no tile server and no glyph server. No field
data is used: the subject is an administrative relation, and the control is a second, independent derivation
(section 7). Details and citations: [SOURCES-AND-LICENSES.md](SOURCES-AND-LICENSES.md).

## 5. Methods

How this is usually done: contiguity (Rook for a shared line, Queen for a shared point) and border length from the
intersection of polygon boundaries in a local metric CRS; distance zones from multiple ring buffers or from a
distance raster cut into classes; isolines from a grid by marching squares; web simplification as a coverage, so
that neighbors keep identical borders; a second, nominal variable over a colored map as a hatch or an outline.

What is done here, and whether each step is a standard method or a design choice:

| Step | Method | Standard or choice | Test |
|---|---|---|---|
| Who the neighbors are, and the km | `adjacency.csv`, built by the pipeline from boundary intersections in EPSG:3844 | standard | `06_qa_report.py`, `check_data.py` |
| A set of units taken as one (Bucharest as a whole, 179132 = its six sectors) | the geometry is the union of the members: the fill covers all of them, the outline is the set's edges with no pair inside it (`ring.js outline`), and the lines between members are not drawn. The neighbors are the units outside the set that touch a member (`ring.js setNeighbors`), each listed once, with its `border_km` along every member added up; pairs inside the set are never counted. The bands, the functional urban area and the county step run on the set as on one unit. Figures come from the row of the whole where one exists (population 179132, Eurostat class of 179132), else they are the sum of the members (area); a figure that exists neither way stays empty | standard (a dissolve on topology and an aggregation of the pairs) | `ring.test.mjs`: 14 neighbors, none of them a sector, each once; the six that touch two sectors (Pantelimon 0.395 + 3.401 = 3.796 km) get the sum; 103.535 km in all, equal to the official borders between the sectors and the units outside; the drawn borders of the neighbors add up to the outline (98.6 km after simplification, no edge on the national border); population 2,108,049 = the six sectors; `map.mjs`: the nine steps of 179132, no line between sectors, the search |
| The shared border drawn on the map | the identical edges of the coverage-simplified polygons (150 m tolerance): an edge used by two units is their shared border | standard principle, own implementation | `check_ring.py`: 9,293 of 9,293 line pairs have shared edges, no pair outside the table, no edge with more than two owners, point contacts share no edge |
| The length shown | the official figure of the table, never the length of the simplified line | standard | simplified / official length for borders over 1 km: median 0.964, minimum 0.522, maximum 1.007 |
| The 500 m bands | distance to the shared border on a local grid (cell = the larger of 90 m and the extent / 380) in a local metric plane; band k = the cells of the neighbor between k x 500 m and (k + 1) x 500 m, contoured with `d3.contours` | standard method (distance raster cut into classes, marching squares); the cell size and the 500 m width are display choices | `ring.test.mjs`: a synthetic 4 km x 3 km neighbor gives 6 bands of about 4 km x 0.5 km; every neighbor of every unit has at least one band, no NaN |
| The point of a name | the middle of the widest stretch of the unit along a horizontal line through its largest ring | simple heuristic (the pole of inaccessibility would be the standard) | inside the unit for all 3,186 units |
| Outlines of the county, of Bucharest and of the functional urban area | the edges with no pair inside the set (a dissolve on topology) | standard | `ring.test.mjs`, `check_ring.py` (the unpaired edges of the whole set are the outline of the country) |
| The functional urban area | the units with the same `fua_id` as the picked unit (the row of Bucharest as a whole for the capital and its sectors), as an ink hatch and an outline | standard representation; membership is taken from Eurostat, not computed | `map.mjs`, `ring.test.mjs --all`: 32 centers, 1,368 other members, 6 sectors, 1,781 units in none |
| Names of the units | a MapLibre symbol layer with its own collision detection, on one point per unit inside it (pole of inaccessibility, grid search with a priority queue, 20 m; `app/scripts/build_label_points.mjs` writes `app/data/uat_labels.json` from the polygons the map draws). Rank (Bucharest, county seat municipalities, other municipalities, towns and sectors, communes) sets the zoom a class appears from (0, 0, 7.5, 8.5, 10; 0.7 later on a phone), the size (17, 15, 13.5, 12.5, 11.5 px, about 1.1 between classes) and the weight (bold, semibold, regular, regular, italic); within a class the larger population keeps the place. The picked unit and its neighbors come first; the neighbors' visible names stay the DOM labels of the steps, and the layer only keeps their place. No glyph server: MapLibre draws the glyphs in the page from the same serif. These are names of units; villages are not shown | the place-label logic of OpenMapTiles / OpenFreeMap (class and rank decide the zoom and the size, a sort key decides the collision); own label points | `ring.test.mjs`: every point inside its unit; `map.mjs`: caps per zoom band, communes on Cluj, a new set after a pan, no name twice, contrast |
| Timing | every step is a pure function of the step and the time in it | design choice, with one tested rule: the end of Play equals a direct entry | `ring.test.mjs` |

Two departures from the usual way: the bands are computed in the browser on the simplified polygons, because they
are needed for any unit on a click (the edge of a band can be off by one grid cell, which does not show at map
scale); and the local metric plane is equirectangular, not Stereo 70 (the distance error over 30 to 40 km is under
0.1 %, far below the cell).

## 6. Results

| Figure | Value |
|---|---|
| Units | 3,186, plus Bucharest as a whole |
| Pairs along a line, at a point | 9,293 and 69 |
| Units on the national border | 247 |
| Degree of urbanisation | 35 cities, 437 towns and suburbs, 2,708 rural areas, 6 sectors not classified |
| Functional urban areas | 32, with 1,399 UATs, from 11 to 255 units |
| Building one ring | median 35 ms, 95th percentile 69 ms, maximum 144 ms in Node |

## 7. Validation

The neighbors lit on the map (shared edges of the simplified polygons, computed in the browser) are compared with
`adjacency.csv` (boundary intersections in EPSG:3844, computed in the pipeline): the same 9,293 pairs, both ways. The
A click in Bucharest is ambiguous (the whole municipality or the sector under the pointer), so it opens a small
non-modal dialog with both choices instead of guessing; the table below the map offers the same choice as links.
Bucharest as a whole is checked the same way: its neighbors, summed over the six
sectors, give the 103.535 km of official border between the sectors and the units outside them, and the borders
drawn for them cover the whole outline of the six sectors. The
Eurostat codes are matched to SIRUTA by code, and names are only compared as a control (three are spelled
differently). Not validated here: the reference year of the commuting data behind the Romanian functional urban
areas, which the Eurostat table does not state.

## 8. Limits

Adjacency is administrative, not connectivity. Density per UAT is subject to the modifiable areal unit problem. The
bands are geometry, not data. Membership in a functional urban area is a yes or no. The sectors have no class of
their own. Units on the national border have no neighbors across it in the data.

## 9. The story

- **Thesis:** the title of the first step, "Where does {city} end?".
- **Arc:** the city and the question; the evidence (longest border, neighbors, bars); the complication (neighbors
  differ: side by side, with their classes); the climax (the functional urban area: the functional city is not the
  ring); the resolution (summary, county, any city).
- **Climax:** step 6 of 9, starting at 60 % of the running time; the steps after it are shorter than those before.
- **Ending:** "The same rule works for every unit in Romania", three places to try, and one line on the next edition.
- **Coherence:** the text, the large figure, the chart and the table read the same numbers from the same object, and
  the story as text below the map uses the same sentences as the steps.

## 10. Design rules the map is held to

Rules consulted for the names of the units (the campaign cartographic guide, sections 1 to 3, and its note on
generalization by scale), adapted to an explorer of 3,186 units:

| Rule | How it is applied here | Test or measure |
|---|---|---|
| P1, data colors are exclusive | names in ink or muted ink only, never the color of the city, of the bands or of the hatch | `map.mjs`: text colors of the six name layers are ink or muted, none is a data color |
| P2, the base stays quiet | once a unit is picked the other names turn muted; the picked unit and its neighbors stay ink and take the place first | `map.mjs`: base names muted after a pick, the picked unit in its own layer |
| P5 / P7, generalization by scale, few names | a class appears only from its zoom; caps on the names in view per zoom band: under 7.5 at most 30 (12 on a phone), 7.5 to 9.5 at most 45 (20), from 9.5 at most 45 (25); the caps win over density | `map.mjs`: names counted on eight views at 1280 px and five at 360 px, each under its cap |
| Label hierarchy (section 3) | size about 1.1 between classes (17, 15, 13.5, 12.5, 11.5 px) and weight from bold to italic; nothing under 11 px | the layer definitions in `views/map.js` |
| Halo in the map paper | 1.6 px halo in the paper color, light and dark | `map.mjs`: halo color = paper |
| Contrast (WCAG 1.4.3) | ink and muted on the paper halo | `map.mjs`: 4.5:1 or more in both themes |
| Diacritics | names from SIRUTA with ș and ț (comma below), drawn by the browser | `map.mjs`: București, Iași, Timișoara in the start view |
| Collision with the step labels | the neighbors' names are reserved in the layer, so no map name lands on a step label and no unit is named twice | `map.mjs` |

| Rule | Status | How |
|---|---|---|
| At most three text zones on the map | pass | step text, figure, and one zone for the chart or the legend (`map.mjs`) |
| Data colors are exclusive; the base is neutral | pass | one hue for the bands, ochre for the picked unit, ink for everything else |
| Direct labels | pass | bars and small multiples carry name and value; names sit on the neighbors |
| Charts have a headline and a dek, with the numbers and colors of the map | fixed | the bar chart now has a dek with unit, source and order; bars are ink like the borders |
| The legend lists what is on screen | fixed | a legend built from the final state of each step, nothing else |
| Place names are discreet | fixed | neighbor names lost their box: ink serif on a paper halo, at most 15 (5 on a phone) |
| Generalization by zoom | fixed | names by rank and zoom on the country view, from 13 county seats to the communes; boundary lines thinner when zoomed out |
| Scale and north | fixed | a metric scale bar; north is up and the map cannot be rotated |
| Only state changes between steps | pass | no source or layer is created after the map is mounted (`map.mjs`) |
| A step depends only on the step | pass | entering a step directly gives the frame Play ends on (`ring.test.mjs`) |
| The text version equals the animated one | pass | same sentences and numbers, plus a table |
| No flicker | pass | opacities are quantized and set only on change; MapLibre fades are off |
| Reduced motion | pass | the same steps as still states; a "No animations" switch |
| Missing over wrong | pass | sectors "not classified", no hatch without a functional urban area, lengths from the official table |
| Correlation is never stated as cause | pass | no causal wording in the step texts |
| Text contrast 4.5:1, lines 3:1, color is not the only cue | pass | axe-core on every page, both themes; names and patterns beside color |
| Credit only for code actually used | pass | the provenance note in `ring.js`, the libraries on the Credits page |
| Text does not stop short of a full-width block | fixed | intro and search share a row; notes and the story as text run in two columns; keyboard help is a short list |

References: Anselin, L. (1988), Spatial Econometrics: Methods and Models; Dijkstra, L., Poelman, H., Veneri, P.
(2019), The EU-OECD definition of a functional urban area, OECD Regional Development Working Papers 2019/11; Eurostat
(2021), Applying the Degree of Urbanisation; Openshaw, S. (1984), The Modifiable Areal Unit Problem; the documentation
of libpysal, shapely (`coverage_simplify`), d3-contour and MapLibre GL JS.
