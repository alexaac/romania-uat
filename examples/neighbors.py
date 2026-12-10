"""List the neighbors of a UAT from data/cc-by-4.0/adjacency.csv. Standard library only.

  python3 examples/neighbors.py 54975            # by SIRUTA code (Cluj-Napoca)
  python3 examples/neighbors.py "Florești"       # by name (lists every UAT with that name if it is ambiguous)
  python3 examples/neighbors.py 54975 --status   # also show the border status (CC BY-SA 4.0 file)
"""
import csv, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))  # every value stays text, so codes keep their exact form


def fold(s):
    s = unicodedata.normalize("NFKD", s.casefold())
    return "".join(ch for ch in s if not unicodedata.combining(ch))


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    query = args[0].strip()
    uat = {r["siruta"]: r for r in read(ROOT / "data/cc-by-4.0/uat.csv")}
    if query.isdigit():
        code = query.lstrip("0")
        if code not in uat:
            sys.exit(f"{query} is not a UAT code in SIRUTA S1 2026 (localities and counties have codes too, "
                     "but only the 3,186 UATs have neighbors here)")
    else:
        hits = [r for r in uat.values() if fold(r["name"]) == fold(query)]
        if not hits:
            sys.exit(f"no UAT named {query!r}")
        if len(hits) > 1:
            print(f"{len(hits)} UATs are named {query!r}; use the SIRUTA code:")
            for r in hits:
                print(f"  {r['siruta']:>7}  {r['name']} ({r['county']}, {r['level']})")
            return
        code = hits[0]["siruta"]
    status = {}
    if "--status" in argv:
        for r in read(ROOT / "data/cc-by-sa-4.0/border_status.csv"):
            status[(r["siruta_a"], r["siruta_b"])] = r
    rows = []
    for r in read(ROOT / "data/cc-by-4.0/adjacency.csv"):
        if code in (r["siruta_a"], r["siruta_b"]):
            other = r["siruta_b"] if r["siruta_a"] == code else r["siruta_a"]
            rows.append((other, r, status.get((r["siruta_a"], r["siruta_b"]))))
    rows.sort(key=lambda x: -float(x[1]["border_km"]))
    u = uat[code]
    print(f"{u['name']} ({u['county']}, SIRUTA {code}): {len(rows)} neighbors")
    for other, r, st in rows:
        o = uat[other]
        flags = []
        if r["contact"] == "point":
            flags.append("touches at a point only")
        if r["via_exclave"] == "1":
            flags.append("only through an exclave")
        if st:
            flags.append(f"status {st['border_status'] or 'unknown'}"
                         + (" (indicative, geometry changed since 2025-03-24)" if st["geometry_changed_since_status"] == "1" else ""))
        print(f"  {other:>7}  {o['name']:<28} {o['county']:<18} {float(r['border_km']):8.3f} km  {'; '.join(flags)}")
    if status:
        print("Border status: geo-spatial.org, CC BY-SA 4.0 (ANCPI 2025-03-24 topology).")


if __name__ == "__main__":
    main(sys.argv[1:])
