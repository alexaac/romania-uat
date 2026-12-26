# Crosscheck: communes below the 1,500, 2,500 and 3,000 lines

Checked on 26 December 2026, before the map stories and the tables were published. Two verdicts, one per file.

| File | Verdict |
|---|---|
| `data/cc-by-4.0/reform_package.csv` / `.parquet` | A |
| `data/cc-by-sa-4.0/reform_dispersion.csv` / `.parquet` | B |

## reform_package

Verdict: A

The counts are a direct reading of official figures (INS TEMPO-Online POP107D, population by registered address on
1 January 2026, CC BY 4.0) with one rule written in the methodology: a commune is below a line when its population is
strictly lower than the line; towns, municipalities and Bucharest sectors are not assessed. They are reproducible from
the pipeline (`pipeline/scripts/11_reform_package.py`) and checked by `app/tests/check_reform.py`. They agree with every
published count once the date and the definition are taken into account.

### The figures the stories use, recomputed from the published table

| Figure | Value |
|---|---|
| Communes | 2,862 (of 3,186 units) |
| Below 1,500 | 437 communes, 481,990 people (15.3% of communes, 2.2% of the 21,646,220 people of the 3,186 units) |
| Below 2,500 | 1,257 communes, 2,121,004 people (43.9%) |
| Below 3,000 | 1,558 communes, 2,940,848 people (54.4%, more than half) |
| Smallest commune | Bătrâna, Hunedoara County, 109 people |
| Bătrâna's neighbors in the county (shared border line) | Cerbăl 388, Dobra 3,199, Lăpugiu de Jos 1,403, Vețel 2,898 |
| Communes below 1,500 next to another one in the same county | 282, in 75 groups (largest: 18); 155 have none |
| Communes below 1,500 that reach 2,500 with one same-county neighbor | 424 |

No commune has exactly 1,500, 2,500 or 3,000 people, so "below" and "at most" give the same counts here.

### Numeric comparison with published counts of communes below 1,500

| Source | Communes below 1,500 | Population in them | Definition and date | Level |
|---|---|---|---|---|
| This table | 437 | 481,990 | registered address, 1 January 2026 | A |
| Draft emergency ordinance on voluntary merging, Ministry of Development, text of 17 December 2026 ([PDF](https://www.ces.ro/newlib/PDF/proiecte/2026/OUG-comasare-voluntara-UAT.pdf)) | 429 ("at most 1,500") | 479,290 | registered address, 1 January 2023 | A (official text) |
| Court of Accounts, audit of communes and small towns (2025) | 432 (15%) | not read | 2023; definition not verified | D (cited) |
| Romanian Academy, Institute of Geography, volume on administrative organization ([PDF](https://www.antena3.ro/pictures/documents/2026/12/07/1699-56_OrganizareAdministrativTeritoriala_VolumIGAR.pdf)) | 464 (16.2%) | not read | not verified (probably residents, 2021 census) | D (cited) |

Levels: A, an official text (Romanian law does not protect official legislative and administrative texts by
copyright, Law 8/1996, art. 9); D, cited only.

Reading: the government's own count, with the same definition three years earlier, is 8 communes lower and has
2,700 fewer people in the communes below the line. The gap is small and has the direction a falling rural
population would give (more communes under the line in 2026 than in 2023); the draft publishes no list, so it was not
checked commune by commune. The higher count of the Academy is
consistent with the resident population, which is lower than the registered one in rural Romania (people who moved
abroad keep their registered address). The definition is named on every step of the stories.

### Where the three lines come from (checked against the texts on 26 December 2026)

| Line | Source | What it is | Read |
|---|---|---|---|
| 1,500 | Law 351/2001, annex IV, point 4.0 | the minimum number of inhabitants to CREATE a new commune; existing communes below it are not illegal. The 17 December draft allows a merger to produce a unit below it (art. 5(5)) | consolidated copy of the law (the official legislation portal refused automated reading) |
| 1,500 and 2,500 | draft emergency ordinance on voluntary merging, text of 17 December 2026 | priority for units of at most 1,500 (art. 1(1)); priority for funding under the START program for units of at most 1,500 that merge into a unit of at least 2,500 (art. 17(3)) | the draft text (scan) |
| 3,000 | Romanian Academy volume, December 2026 | the size kept by its scenario (3,181 to 2,027 units) | the volume |

Status on 26 December 2026: the ordinance is a draft. It was not among the acts the government adopted at its meetings
of 14 to 23 December 2026; the 17 December text was sent for the opinions of the Economic and Social Council and the
Legislative Council. Its deadline for voluntary mergers is not in the text: "March 2027" comes from the minister's
statements, and other statements say mid-March. The stories and the article therefore name no deadline and describe
the ordinance as a draft. The thresholds of any later, compulsory stage are not decided (a party leader said on
21 December that 1,500, 2,000, 2,500 and 3,000 are under discussion).

### Prior art

| Who | What | Level |
|---|---|---|
| Ministry of Development, draft ordinance (20 November and 17 December 2026) | 429 communes, no list published | A (official text) |
| Court of Accounts (2025) | 432 communes, indicators of capacity | D (cited) |
| Romanian Academy, Institute of Geography (December 2026) | scenario at 3,000, 464 communes below 1,500 | D (cited) |
| Funky Citizens (December 2026) | three merger scenarios with travel distances, no formal license | D (cited) |
| An interactive map by a former member of parliament (April 2026) | an automatic scenario at 5,000, no license | D (cited) |

What this table adds: every commune listed by its SIRUTA code, the definition and date of every number, three lines
side by side, the same-county neighbors, open data under CC BY 4.0 and no scenario.

### Limits

- Registered address, not residents: the 2021 census columns stay empty until their reuse terms are clear.
- Measurements only: the tables and the stories propose no merger, and a sum with a neighbor is shown only as an order
  of magnitude.
- Neighbors share a border line in the same county; a shared border does not mean a road between the seats.

## reform_dispersion

Verdict: B

Straight-line distances from each commune's inhabited villages to its seat, from the geo-spatial.org locality points
(state 2020-12-31, treated as CC BY-SA 4.0). Internally consistent (`app/tests/check_reform.py`: mean at most max,
counts consistent, empty values exactly where a commune has no inhabited village), but no published table of village
distances was found to compare against, and a straight line is shorter than the road. Publishable with that warning;
the map stories do not use it.
