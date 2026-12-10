"""Step 9: a static JSON API built from the CC BY 4.0 tables in data/cc-by-4.0/ (no server, no key).

  python3 09_api.py --data-dir data --out _site/api/v1

Writes, under --out:
  index.json             every UAT: siruta, name, county, level (sorted by siruta)
  uat/<siruta>.json      one UAT: codes, name, county, level, area, population on 1 January, degree of urbanisation
                         and functional urban area (Eurostat, 2024), neighbors
  meta.json              edition, license, attribution, counts, the Bucharest total and the SHA-256 of the inputs

Only the CC BY 4.0 tables are used, so every file of the API is CC BY 4.0: the border status (CC BY-SA 4.0) and the
seats (ODbL 1.0) stay in their own folders. Python 3 standard library only, so the Pages workflow can run it without
installing anything. The output is deterministic (no timestamps) and the script stops on any inconsistency."""
import argparse, csv, hashlib, json, shutil, sys
from pathlib import Path

LICENSE = "CC BY 4.0"
ATTRIBUTION = (
    "UAT boundaries: ANCPI (2026-07-09), CC BY 4.0. SIRUTA: INS, CC BY 4.0. Population: INS, TEMPO-Online, table "
    "POP107D, 1 January 2026, CC BY 4.0; population of the Bucharest sectors: INS, Direcția Regională de Statistică a "
    "Municipiului București (DRSMB), Population by domicile on 1 January 2026 by sector, final data, "
    "www.bucuresti.insse.ro; table provided on request on 2026-12-08. Degree of urbanisation and functional urban "
    "areas: Source: Eurostat, Local Administrative Units (LAU) 2024, "
    "https://ec.europa.eu/eurostat/web/nuts/local-administrative-units, accessed 2026-12-09; joined on SIRUTA, names "
    "respelled with comma below; Eurostat is not responsible for this processing. Processing: Cristina Alexa / "
    "MapTheClouds, romania-uat, CC BY 4.0.")
REPO = "https://github.com/alexaac/romania-uat"


def fail(msg):
    sys.exit(f"09_api: {msg}")


def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))  # every value stays text: SIRUTA codes are never converted


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def num(v, kind):
    return None if v == "" else kind(v)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default="data")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    src = Path(a.data_dir) / "cc-by-4.0"
    meta_path = Path(a.data_dir).parent / "metadata.json"
    files = {k: src / f"{k}.csv" for k in ("uat", "adjacency", "population", "urbanisation")}
    for p in files.values():
        if not p.is_file():
            fail(f"missing input {p}")
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
    edition = meta.get("edition") or fail("metadata.json has no edition")
    readme = " ".join((src / "README.md").read_text(encoding="utf-8").replace(">", " ").split())
    if " ".join(ATTRIBUTION.split()) not in readme:
        fail("ATTRIBUTION differs from the one in data/cc-by-4.0/README.md: update it here")

    uat = read(files["uat"])
    adj = read(files["adjacency"])
    pop = {r["siruta"]: r for r in read(files["population"])}
    by_code = {r["siruta"]: r for r in uat}
    if len(by_code) != len(uat):
        fail("duplicate siruta in uat.csv")
    if len(uat) != 3186:
        fail(f"expected 3186 UATs, found {len(uat)}")

    neighbors = {c: [] for c in by_code}
    for r in adj:
        a_, b_ = r["siruta_a"], r["siruta_b"]
        if a_ not in by_code or b_ not in by_code:
            fail(f"adjacency pair {a_}-{b_} has a code not in uat.csv")
        for me, other in ((a_, b_), (b_, a_)):
            o = by_code[other]
            neighbors[me].append({
                "siruta": other, "name": o["name"], "county": o["county"], "contact": r["contact"],
                "border_km": num(r["border_km"], float), "via_exclave": r["via_exclave"] == "1"})

    extra = [c for c in pop if c not in by_code]
    if extra != ["179132"]:
        fail(f"population rows outside uat.csv: {extra} (expected only the Bucharest total 179132)")
    missing = [c for c in by_code if c not in pop or pop[c]["population"] == ""]
    if missing:
        fail(f"{len(missing)} UATs without population, e.g. {missing[:5]}")
    sectors = [c for c, r in by_code.items() if r["county"] in ("București", "Bucuresti")]
    if len(sectors) != 6 or sum(int(pop[c]["population"]) for c in sectors) != int(pop["179132"]["population"]):
        fail("the six Bucharest sectors do not add up to the Bucharest total")

    urb = {r["siruta"]: r for r in read(files["urbanisation"])}
    if set(urb) != set(by_code) | {"179132"}:
        fail("urbanisation.csv does not have one row per UAT plus 179132")
    if any(r["degurba"] not in ("", "1", "2", "3") for r in urb.values()):
        fail("urbanisation.csv: degurba outside 1, 2, 3")
    unclassified = sorted(c for c in by_code if urb[c]["degurba"] == "")
    if unclassified != sorted(sectors):
        fail(f"UATs without a degree of urbanisation other than the six sectors: {unclassified[:5]}")
    fua_names = {}
    for r in urb.values():
        if bool(r["fua_id"]) != bool(r["fua_name"]) or (r["fua_id"] and fua_names.setdefault(r["fua_id"], r["fua_name"]) != r["fua_name"]):
            fail(f"urbanisation.csv: FUA id and name inconsistent at {r['siruta']}")

    def urbanisation(c):
        r = urb[c]
        return {"degurba": num(r["degurba"], int), "degurba_label": r["degurba_label_en"] or None,
                "city_id": r["city_id"] or None, "city_name": r["city_name"] or None, "fua_id": r["fua_id"] or None,
                "fua_name": r["fua_name"] or None, "source_year": int(r["source_year"]), "note": r["note"] or None}

    out = Path(a.out)
    if out.exists():
        shutil.rmtree(out)
    (out / "uat").mkdir(parents=True)

    def dump(path, obj):
        path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    for c in sorted(by_code, key=int):
        r, p = by_code[c], pop[c]
        dump(out / "uat" / f"{c}.json", {
            "siruta": c, "name": r["name"], "name_siruta": r["name_siruta"], "county": r["county"],
            "county_siruta": r["county_siruta"], "siruta_parent": r["siruta_parent"], "level": r["level"],
            "area_km2": num(r["area_km2"], float), "n_parts": num(r["n_parts"], int),
            "population": {"value": int(p["population"]), "reference_date": p["reference_date"],
                           "definition": p["definition"], "source_url": p["source_url"], "note": p["note"] or None},
            "urbanisation": urbanisation(c),
            "neighbors": sorted(neighbors[c], key=lambda n: int(n["siruta"])),
            "edition": edition, "license": LICENSE, "attribution": ATTRIBUTION, "source": REPO})
    dump(out / "index.json", [{"siruta": c, "name": by_code[c]["name"], "county": by_code[c]["county"],
                               "level": by_code[c]["level"]} for c in sorted(by_code, key=int)])
    b = pop["179132"]
    dump(out / "meta.json", {
        "api": "v1", "edition": edition, "license": LICENSE, "attribution": ATTRIBUTION, "source": REPO,
        "units": len(uat), "neighbor_pairs": len(adj),
        "bucharest_total": {"siruta": "179132", "population": int(b["population"]), "reference_date": b["reference_date"],
                            "note": "Bucharest as a whole is not a UAT row; the six sectors are"},
        "urbanisation": {
            "source_year": 2024,
            "degurba": {k: sum(1 for c in by_code if urb[c]["degurba"] == k) for k in ("1", "2", "3")},
            "degurba_labels": {"1": "cities", "2": "towns and suburbs", "3": "rural areas"},
            "unclassified": len(unclassified), "functional_urban_areas": len(fua_names),
            "units_in_a_functional_urban_area": sum(1 for c in by_code if urb[c]["fua_id"]),
            "bucharest_whole": {"siruta": "179132", **urbanisation("179132")},
            "note": "the Eurostat table lists Bucharest only as a whole, so the six sectors are not classified; "
                    "a functional urban area is a city plus its commuting zone, a yes or no per unit, not a count "
                    "of commuters"},
        "inputs": {f"data/cc-by-4.0/{p.name}": sha256(p) for p in files.values()},
        "endpoints": {"index": "index.json", "unit": "uat/{siruta}.json", "meta": "meta.json"}})

    # read back: one file per UAT and symmetric neighbors
    written = {p.stem for p in (out / "uat").glob("*.json")}
    if written != set(by_code):
        fail("the uat/ folder does not match uat.csv")
    for c in by_code:
        for n in json.loads((out / "uat" / f"{c}.json").read_text(encoding="utf-8"))["neighbors"]:
            if c not in {m["siruta"] for m in neighbors[n["siruta"]]}:
                fail(f"neighbors not symmetric: {c} -> {n['siruta']}")
    size = sum(p.stat().st_size for p in out.rglob("*.json"))
    print(f"OK   api {out}: {len(written)} units, {len(adj)} pairs, {size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
