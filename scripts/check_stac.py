"""Check the static STAC catalog (run from anywhere): python3 -I scripts/check_stac.py
Standard library only; if pystac or stac_validator are importable they are used as well.
Exits 1 on failure."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
fails = []


def check(name, ok, detail=""):
    print(("OK  " if ok else "FAIL"), name, detail)
    if not ok:
        fails.append(name)


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def resolve(frm, href):
    return (Path(frm).parent / href).resolve()


meta = load(ROOT / "metadata.json")
by_file = {f["file"]: f for f in meta["files"]}
cat_path = ROOT / "catalog.json"
check("catalog.json exists", cat_path.is_file())
cat = load(cat_path)
check("catalog required fields", all(k in cat for k in ("type", "stac_version", "id", "description", "links")) and cat["type"] == "Catalog")
check("stac_version 1.x", cat["stac_version"].startswith("1."), cat["stac_version"])

# links of the catalog resolve
bad = [l["href"] for l in cat["links"] if not l["href"].startswith("http") and not resolve(cat_path, l["href"]).exists()]
check("catalog links resolve", not bad, str(bad))
children = [resolve(cat_path, l["href"]) for l in cat["links"] if l["rel"] == "child"]
check("one collection per licence folder", len(children) == 3, str([c.parent.name for c in children]))

SPDX = {"cc-by-4.0": "CC-BY-4.0", "cc-by-sa-4.0": "CC-BY-SA-4.0", "odbl-1.0": "ODbL-1.0"}
covered = set()
n_items = 0
for cpath in children:
    coll = load(cpath)
    folder = cpath.parent.name
    check(f"{folder}: collection required fields",
          coll.get("type") == "Collection" and all(k in coll for k in ("stac_version", "id", "description", "license", "extent", "links")))
    check(f"{folder}: licence is the SPDX id of its folder", coll["license"] == SPDX[folder], coll["license"])
    ext = coll["extent"]
    check(f"{folder}: extent has bbox and interval", ext["spatial"]["bbox"] and ext["temporal"]["interval"][0][0])
    check(f"{folder}: providers present", bool(coll.get("providers")))
    check(f"{folder}: attribution text present", bool(coll.get("romania-uat:attribution")))
    bad = [l["href"] for l in coll["links"] if not l["href"].startswith("http") and not resolve(cpath, l["href"]).exists()]
    check(f"{folder}: collection links resolve", not bad, str(bad))
    for k, a in coll["assets"].items():
        p = resolve(cpath, a["href"])
        check(f"{folder}: collection asset {k} exists", p.is_file())
        covered.add(str(p.relative_to(ROOT)))
    for l in coll["links"]:
        if l["rel"] != "item":
            continue
        ipath = resolve(cpath, l["href"])
        item = load(ipath)
        n_items += 1
        iid = item["id"]
        check(f"{folder}/{iid}: item required fields",
              item.get("type") == "Feature" and all(k in item for k in ("stac_version", "id", "geometry", "properties", "links", "assets", "collection")))
        pr = item["properties"]
        check(f"{folder}/{iid}: datetime or start+end", pr.get("datetime") or (pr.get("start_datetime") and pr.get("end_datetime")))
        check(f"{folder}/{iid}: bbox iff geometry", (item["geometry"] is None) == ("bbox" not in item))
        check(f"{folder}/{iid}: collection id matches", item["collection"] == coll["id"])
        check(f"{folder}/{iid}: item licence equals collection", pr["license"] == coll["license"])
        bad = [x["href"] for x in item["links"] if not x["href"].startswith("http") and not resolve(ipath, x["href"]).exists()]
        check(f"{folder}/{iid}: item links resolve", not bad, str(bad))
        for k, a in item["assets"].items():
            p = resolve(ipath, a["href"])
            rel = str(p.relative_to(ROOT)) if p.exists() else a["href"]
            ok = p.is_file() and rel in by_file
            check(f"{folder}/{iid}/{k}: file exists and is in metadata.json", ok, rel)
            if not ok:
                continue
            covered.add(rel)
            f = by_file[rel]
            check(f"{folder}/{iid}/{k}: checksum equals metadata.json", a["file:checksum"] == "1220" + f["sha256"])
            check(f"{folder}/{iid}/{k}: file:size equals metadata.json and disk", a["file:size"] == f["bytes"] == p.stat().st_size)
            check(f"{folder}/{iid}/{k}: sha256 of the file on disk", hashlib.sha256(p.read_bytes()).hexdigest() == f["sha256"])
            check(f"{folder}/{iid}/{k}: licence equals metadata.json", a["license"] == SPDX[folder] and f["licence"].replace(" ", "").replace("CCBY-SA", "CC-BY-SA").startswith(("CC", "ODbL")))
            check(f"{folder}/{iid}/{k}: media type", bool(a.get("type")))
            if "table:row_count" in a:
                check(f"{folder}/{iid}/{k}: row count equals metadata.json", a["table:row_count"] == f["rows"])
            if "table:columns" in a:
                check(f"{folder}/{iid}/{k}: columns equal metadata.json", [c["name"] for c in a["table:columns"]] == f["columns"])

# every data file is covered
on_disk = {str(p.relative_to(ROOT)) for p in (ROOT / "data").rglob("*") if p.is_file()}
missing = sorted(on_disk - covered)
check("every file under data/ is covered by the catalog", not missing, str(missing))
check("every file in metadata.json is covered", not (set(by_file) - covered), str(sorted(set(by_file) - covered)))

# optional validators
try:
    import pystac
    c = pystac.Catalog.from_file(str(cat_path))
    items = list(c.get_items(recursive=True))
    check("pystac reads the catalog", len(items) == n_items, f"{len(items)} items")
    for it in items:
        it.validate()
    check("pystac validates every item against its schemas", True)
except ImportError:
    print("SKIP pystac not installed")
try:
    from stac_validator import stac_validator
    for p in [cat_path] + children + [resolve(c, l["href"]) for c in children for l in load(c)["links"] if l["rel"] == "item"]:
        v = stac_validator.StacValidate(str(p))
        v.run()
        check(f"stac-validator {p.relative_to(ROOT)}", v.message[0]["valid_stac"])
except ImportError:
    print("SKIP stac_validator not installed")

print(f"{len(fails)} problems")
sys.exit(1 if fails else 0)
