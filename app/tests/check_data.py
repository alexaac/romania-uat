"""Numeric checks of the app data (run from the repository root): python app/tests/check_data.py
Standard library only. Exits 1 on failure."""
import csv, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "app" / "data"
fails = []


def check(name, ok, detail=""):
    print(("OK  " if ok else "FAIL"), name, detail)
    if not ok:
        fails.append(name)


geo = json.loads((APP / "uat_geo.json").read_text())
sir = json.loads((APP / "siruta.json").read_text())
uat = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/uat.csv", encoding="utf-8")))
adj = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/adjacency.csv", encoding="utf-8")))
bs = list(csv.DictReader(open(ROOT / "data/cc-by-sa-4.0/border_status.csv", encoding="utf-8")))
codes_geo = [f["properties"]["s"] for f in geo["features"]]
codes_uat = {r["siruta"] for r in uat}
rows = {r[0]: r for r in sir["rows"]}
cols = sir["columns"]
check("3,186 polygons", len(codes_geo) == 3186, str(len(codes_geo)))
check("polygon codes unique and equal to uat.csv", len(set(codes_geo)) == 3186 and set(codes_geo) == codes_uat)
check("9,362 neighbor pairs", len(adj) == 9362, str(len(adj)))
check("border_status has the same pairs", {(r["siruta_a"], r["siruta_b"]) for r in bs} == {(r["siruta_a"], r["siruta_b"]) for r in adj})
check("16,978 SIRUTA rows", len(rows) == 16978, str(len(rows)))
check("SIRUTA codes are digit strings without leading zeros", all(c.isdigit() and not c.startswith("0") for c in rows))
check("every UAT is in the SIRUTA lookup", codes_uat <= set(rows))
check("no cedilla in names", not any(ch in r[1] + r[2] for r in sir["rows"] for ch in "ŞşŢţ"))
check("no double spaces in names", not any("  " in r[1] or "  " in r[2] for r in sir["rows"]))
check("app names equal uat.csv names", all(rows[r["siruta"]][1] == r["name"] for r in uat),
      str([(r["siruta"], rows[r["siruta"]][1], r["name"]) for r in uat if rows[r["siruta"]][1] != r["name"]][:5]))
check("Bucharest: 179132 TIP 9 under 403; 6 sectors under 179132",
      rows["179132"][cols.index("tip")] == "9" and rows["179132"][cols.index("sirsup")] == "403"
      and sum(1 for r in sir["rows"] if r[cols.index("tip")] == "6" and r[cols.index("sirsup")] == "179132") == 6)
# population.csv (INS TEMPO POP107D + the six sectors from INS DRSMB): coverage, totals, no
# negatives or zeros, codes as text, Bucharest handling (179132 = the six sectors, never added to them)
pop = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/population.csv", encoding="utf-8")))
pc = {r["siruta"]: r for r in pop}
sector_codes = {r["siruta"] for r in uat if r["tip_siruta"] == "6"}
vals = {c: int(r["population"]) for c, r in pc.items() if r["population"] != ""}
OFFICIAL_SECTORS = {"179141": 264185, "179150": 352826, "179169": 475633, "179178": 327865, "179187": 295221, "179196": 392319}
check("population: one row per UAT plus 179132", len(pop) == 3187 and len(pc) == 3187 and set(pc) == codes_uat | {"179132"})
check("population: codes are digit strings without leading zeros", all(c.isdigit() and not c.startswith("0") for c in pc))
check("population: every UAT has a figure, the six sectors included", all(c in vals for c in codes_uat))
check("population: no negative or zero figure, integers only",
      all(v > 0 for v in vals.values()) and all(r["population"].isdigit() for r in pop if r["population"] != ""))
check("population: the six sectors equal the INS table received 2026-12-08",
      len(sector_codes) == 6 and {c: vals.get(c) for c in sector_codes} == OFFICIAL_SECTORS)
check("population: the six sectors add up exactly to 179132 (2,108,049)",
      sum(vals[c] for c in sector_codes) == vals["179132"] == 2108049, f"{sum(vals[c] for c in sector_codes):,} vs {vals['179132']:,}")
check("population: 3,186 UATs add up to 21,646,220 (national total of POP107D, 1 January 2026)",
      sum(vals[c] for c in codes_uat) == 21646220, f"{sum(vals[c] for c in codes_uat):,}")
check("population: 3,180 other UATs + 179132 add up to the same national total",
      sum(vals[c] for c in codes_uat - sector_codes) + vals["179132"] == 21646220)
check("population: one year, reference date and definition",
      {(r["population_year"], r["reference_date"], r["definition"]) for r in pop} == {("2026", "2026-01-01", "domicile")})
check("population: sectors cite INS DRSMB (note and www.bucuresti.insse.ro); every other row points to POP107D",
      all(pc[c]["source_url"] == "https://www.bucuresti.insse.ro/" and "DRSMB" in pc[c]["note"] for c in sector_codes)
      and all(pc[c]["source_url"].endswith("/POP107D") for c in set(pc) - sector_codes))
check("population: no estimate columns", list(pop[0]) == ["siruta", "population", "population_year", "reference_date",
                                                          "definition", "source_url", "note"], str(list(pop[0])))
# urbanisation.csv (Eurostat LAU 2024): coverage, classes, sectors left empty, FUA ids consistent
urb = list(csv.DictReader(open(ROOT / "data/cc-by-4.0/urbanisation.csv", encoding="utf-8")))
uc = {r["siruta"]: r for r in urb}
LABELS = {"1": "cities", "2": "towns and suburbs", "3": "rural areas"}
check("urbanisation: one row per UAT plus 179132", len(urb) == 3187 and set(uc) == codes_uat | {"179132"})
check("urbanisation: columns", list(urb[0]) == ["siruta", "degurba", "degurba_label_en", "city_id", "city_name", "fua_id",
                                               "fua_name", "source_year", "note"], str(list(urb[0])))
check("urbanisation: codes are digit strings without leading zeros", all(c.isdigit() and not c.startswith("0") for c in uc))
check("urbanisation: degurba is 1, 2 or 3 with its label, or empty",
      all((r["degurba"] == "" and r["degurba_label_en"] == "") or LABELS.get(r["degurba"]) == r["degurba_label_en"] for r in urb))
count = {k: sum(1 for c in codes_uat if uc[c]["degurba"] == k) for k in ("1", "2", "3", "")}
check("urbanisation: 35 cities, 437 towns and suburbs, 2,708 rural areas among the UATs, 6 not classified",
      count == {"1": 35, "2": 437, "3": 2708, "": 6}, str(count))
check("urbanisation: the six sectors are empty and say why; no other UAT is empty",
      all(uc[c]["degurba"] == "" and uc[c]["fua_id"] == "" and uc[c]["city_id"] == "" and "only as a whole" in uc[c]["note"] for c in sector_codes)
      and {c for c in codes_uat if uc[c]["degurba"] == ""} == sector_codes)
check("urbanisation: 179132 is a city (class 1) in the FUA RO001F, as Eurostat lists it",
      (uc["179132"]["degurba"], uc["179132"]["city_id"], uc["179132"]["fua_id"]) == ("1", "RO001C", "RO001F"))
fuas = {}
for r in urb:
    if r["fua_id"]:
        fuas.setdefault(r["fua_id"], set()).add(r["fua_name"])
check("urbanisation: 32 functional urban areas, one name each, 1,400 units with 179132 (1,399 UATs)",
      len(fuas) == 32 and all(len(v) == 1 and "" not in v for v in fuas.values())
      and sum(1 for r in urb if r["fua_id"]) == 1400 and all(bool(r["fua_id"]) == bool(r["fua_name"]) for r in urb))
check("urbanisation: a city id exactly where the class is 1; every city lies in the FUA with its number",
      all((r["degurba"] == "1") == bool(r["city_id"]) for r in urb)
      and all(r["fua_id"] == r["city_id"][:-1] + "F" for r in urb if r["city_id"]))
check("urbanisation: source year 2024 on every row, no cedilla in names",
      {r["source_year"] for r in urb} == {"2024"} and not any(ch in r["city_name"] + r["fua_name"] for r in urb for ch in "ŞşŢţ"))
size = sum(p.stat().st_size for p in APP.glob("*"))
check("app data under 20 MB", size < 20e6, f"{size / 1e6:.2f} MB")
app_total = sum(p.stat().st_size for p in (ROOT / "app").rglob("*") if p.is_file())
print(f"app folder total: {app_total / 1e6:.2f} MB")
sys.exit(1 if fails else 0)
