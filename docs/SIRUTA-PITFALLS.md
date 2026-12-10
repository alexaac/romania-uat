# SIRUTA pitfalls

SIRUTA (Sistemul Informatic al Registrului Unităților Teritorial-Administrative) is the official register of Romanian
administrative units and localities, published by the National Institute of Statistics (INS). Every table in this
repository is keyed on it. The register is stable and reliable, but the files that circulate (official releases, older
exports, election data, third-party copies) carry a number of traps. This page lists the ones that affect joins,
counts and maps, with what this dataset does about each.

Figures refer to SIRUTA S1 2026 (16,978 rows) and the ANCPI boundaries of 2026-07-09 unless stated otherwise.

## 1. Codes are text, not numbers

- Treat `siruta` as a string everywhere. Spreadsheet tools and some CSV readers convert codes to numbers, drop them into
  scientific notation or strip leading characters on export. Joins then fail silently.
- The legacy `siruta.mdb` (Microsoft Access) distribution exports the SIRUTA, CODP and SIRSUP fields in scientific
  notation; they must be converted back to integers before being written as text (for example `printf "%.0f"`).
- Every file here stores codes as text (`siruta`, `siruta_a`, `siruta_b`, `siruta_uat`, `siruta_seat`, `county_siruta`,
  `siruta_parent`). Parquet copies keep them as strings. Read the CSV files with an explicit string type
  (see [`../examples/join_by_siruta.py`](../examples/join_by_siruta.py)).

## 2. Never join on names

Names change spelling across sources and years, and many are not unique.

- **Homonyms.** 258 UAT names occur more than once. Florești is a commune in Cluj (57706), Mehedinți (111685) and
  Prahova (133330); Fântânele occurs 7 times, Viișoara, Popești and Izvoarele 5 or 6 times each. Village names repeat
  far more often. A name join silently attaches values to the wrong unit, and adding the county name only helps if
  both sources spell the county the same way.
- **Renames keep the code.** Between 2021 and S1 2026 several units were renamed without a new code: commune Abrămuț
  became Petreu (Bihor, 27169, with its seat moved from village Abrămuț to village Petreu), Rășca became Rișca (Cluj,
  59238), Râmetea became Rimetea (Alba, 6592), and village Bălvăneștii de Jos became Băsești (Maramureș, 110704) under
  Law 211/2025. A name join breaks at every rename; a code join does not.
- **Spelling variants.** SIRUTA writes "ROȘIORI DE VEDE" while other lists write "Roșiorii de Vede". Prefixes such as
  "MUNICIPIUL" and "ORAȘ" are part of the SIRUTA name for towns.

Join on the code. Use names only for display.

## 3. Diacritics: cedilla versus comma

- Romanian uses ș and ț with a comma below (U+0219, U+021B). Most official files still use the older cedilla forms
  ş and ţ (U+015F, U+0163). SIRUTA S1 2026 has 6,850 names with cedilla and one with a comma (BĂSEȘTI, added in 2025).
  The ANCPI boundary files use cedilla only.
- SIRUTA S1 2023 used "A with inverted breve" (U+0202) instead of Â in 1,291 names, and U+020A instead of Î. This was
  corrected in 2024.
- Some older sources also use "a with tilde" (U+00E3) in place of ă. None remain in the files used here.
- Normalization applied in this dataset: NFC, cedilla to comma for s and t, U+0202 / U+020A to Â / Î, multiple spaces
  collapsed. The QA step fails if any name contains a character outside the Romanian alphabet.

## 4. Capitalization

- SIRUTA and ANCPI publish names in upper case. Naive Title Case scripts treat letters with diacritics as word
  boundaries and produce forms like "AlbesTi" or "ConstantA". In one widely used derived boundary set, about 54% of the
  3,186 names show this effect.
- This dataset derives display names from SIRUTA with a Unicode-aware rule (`name`), keeps the normalized upper-case form
  (`name_siruta`) and the ANCPI form as published (`name_ancpi`).
- Two more cases need care: initials written without spaces ("C.A.ROSETTI", "I.C.BRĂTIANU", "ALEXANDRU I.CUZA") and
  particles inside a name ("ȘTEFAN CEL MARE", "MIRCEA CEL BĂTRÂN"). The display form keeps the initials upper case,
  adds the space before the surname and keeps particles lower case: "C.A. Rosetti", "I.C. Brătianu",
  "Alexandru I. Cuza", "Ștefan cel Mare". The QA step checks capitalization on every published name.

## 5. Whitespace, hyphens and spreadsheet artifacts

- Double spaces: eight municipalities in SIRUTA S1 2026 have two spaces after "MUNICIPIUL" (Marghita, Codlea, Moreni,
  Gheorgheni, Toplița, Lupeni, Vulcan, Adjud). In 2023 there were also forms such as "LEHLIU- GARA".
- Spreadsheet date conversion: in SIRUTA S1 2023, "23 AUGUST" appears as "45161" (an Excel date serial number) for four
  codes, together with lost hyphens and doubled letters. Corrected in S1 2024. The QA step checks that no locality name is
  numeric.
- File types: several "CSV" resources for 2023 to 2025 on data.gov.ro are XLSX files. The download step checks the real
  file type from its first bytes.

## 6. The LAU column

SIRUTA S1 2026 includes a LAU code column with three malformed values: 16365 as "RO__16365", 93370 as "RO93370" and 104635
as "RO104635" (expected `RO_<code>`). Sectors have no LAU code; Bucharest has its LAU code on locality 179132. This
dataset does not read that column. It builds `gisco_id` as `RO_` plus the SIRUTA code and tests it.

## 7. Bucharest: one unit or six

- 403 is Bucharest as a county-level unit (TIP 40). 179132 is "MUNICIPIUL BUCUREȘTI" as a locality (TIP 9) under 403.
  The six sectors (TIP 6: 179141, 179150, 179169, 179178, 179187, 179196) have SIRSUP 179132, not 403.
- In ANCPI, the sector identifiers start with `1.403.`, so the county of every sector is 403.
- **3,186 versus 3,181.** ANCPI, SIRUTA at UAT level and this dataset count 3,186 units: 3,180 municipalities, towns and
  communes plus 6 sectors. Eurostat LAU, Wikidata and several commercial products count 3,181, with Bucharest as one
  unit. When comparing counts, check which convention a source uses. To get 3,181, dissolve the six sectors into 179132.
- Election data from 2019 assigns code 179132 to all sector-level results; they need a mapping to the six sector codes
  before joining.

## 8. Check digit

- The last digit of a SIRUTA code is a check digit (weights 1, 2, 3, 5, 7 on the preceding digits, digit sums of the
  products, then (11 minus the sum mod 10) mod 10).
- 77 official codes do not pass this algorithm (68 of them are UAT codes, the rest are localities), for example 9026
  Bucerdea Grânoasă and a run of communes in Constanța between 63286 and 63334. The check digit cannot be used as a hard
  filter.
- This dataset keeps the 77 exceptions as a frozen list in `pipeline/reference/siruta_checkdigit_exceptions.csv`. Any
  new code that fails is reported as a warning.

## 9. Băneasa (Constanța): 61069, not 63171

- In the 2019 presidential election files, Băneasa in Constanța County appears with code 63171. That code fails the
  check digit and sits between 63170 (Vulturu) and 63189 (Tortoman). It is a typing error in those files, not an old
  code. The correct code is 61069.
- Băneasa was a town from 2004 to January 2019 and then returned to commune status. SIRUTA and ANCPI both list it as a
  commune, which is correct. Electoral data for 2025 already uses 61069.

## 10. Ghost villages

The locality point set published by geo-spatial.org flags 128 villages as `ghost`: they remain in the register but are
practically uninhabited. They are excluded from any per-UAT dispersion statistic in the pipeline. They are still valid
SIRUTA codes.

## 11. Stability of the register

Seven SIRUTA releases from May 2021 to S1 2026 were compared row by row: all have 16,978 rows, with no codes added or
removed, no locality moved between units (SIRSUP unchanged) and no change of type at UAT level. Changes are limited to
names and spelling. No mergers or new communes were found for 2020 to 2026. Every edition of this dataset still checks
that SIRUTA, ANCPI and the previous edition share the same 3,186 codes and stops otherwise.

## 12. Other useful facts

- The ANCPI field `upperLevel` is 2 for every unit. The county comes from the SIRUTA parent (or from the ANCPI
  `inspireId_localId`), not from that field.
- The ANCPI `name_2` and `name_3` fields (for minority-language names) are empty for all 3,186 units.
- A UAT seat is the locality of TIP 9, 17 or 22 whose SIRSUP is the UAT. Each UAT has exactly one, except the six
  Bucharest sectors (TIP 6), which have no locality under them; in `seats.csv` their `siruta_seat` is empty.
- Municipality UAT and its seat locality have different codes, for example Cluj-Napoca UAT 54975 and the locality
  Cluj-Napoca 54984.
- Type counts at UAT level in S1 2026: TIP 1 (county seat municipality) 40, TIP 4 (other municipality) 62, TIP 2 (town)
  216, TIP 3 (commune) 2,862, TIP 6 (sector) 6. Together with Bucharest, 103 municipalities and 216 towns, matching the
  official list.
