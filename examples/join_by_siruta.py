"""Join any CSV to the UAT table by SIRUTA code, keeping codes as text. Standard library only.

  python3 examples/join_by_siruta.py your.csv CODE_COLUMN [output.csv]

What it handles and reports:
- codes are compared as text after removing spaces, leading zeros and a trailing ".0" (a code read as a number);
- codes in scientific notation (for example 1.79132E+05, written by spreadsheets) are reported, never guessed;
- 179132 (Bucharest as one unit, as in some election files) is reported: the table has the 6 sectors instead
  (179141, 179150, 179169, 179178, 179187, 179196), which is why there are 3,186 UATs here and 3,181 in GISCO LAU;
- codes of localities (villages) are reported with the UAT they belong to, when SIRUTA parents are available;
- every unmatched row is listed.
"""
import csv, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SECTORS = ["179141", "179150", "179169", "179178", "179187", "179196"]


def clean(code):
    c = re.sub(r"\s+", "", code or "")
    if re.fullmatch(r"\d+\.0+", c):
        c = c.split(".")[0]
    if re.fullmatch(r"\d+(\.\d+)?[eE][+-]?\d+", c):
        return None, "scientific notation: the original digits may be lost, fix the source file"
    if not c.isdigit():
        return None, "not a numeric code"
    return c.lstrip("0") or "0", ""


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    src, col = Path(argv[0]), argv[1]
    out = Path(argv[2]) if len(argv) > 2 else src.with_name(src.stem + "_joined.csv")
    with open(ROOT / "data/cc-by-4.0/uat.csv", newline="", encoding="utf-8") as f:
        uat = {r["siruta"]: r for r in csv.DictReader(f)}
    parents = {}
    pf = ROOT / "pipeline/reference/siruta_parents_s1_2026.csv"
    if pf.exists():
        with open(pf, newline="", encoding="utf-8") as f:
            parents = {r["SIRUTA"]: r["SIRSUP"] for r in csv.DictReader(f)}
    with open(src, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        if col not in reader.fieldnames:
            sys.exit(f"column {col!r} not found; columns: {reader.fieldnames}")
        rows = list(reader)
    add = ["uat_siruta", "uat_name", "uat_county", "uat_level", "match_note"]
    unmatched = []
    for i, r in enumerate(rows, start=2):  # line numbers as in a spreadsheet (header = line 1)
        code, note = clean(r[col])
        u = uat.get(code) if code else None
        if code == "179132":
            note = "Bucharest as one unit: split into the 6 sectors " + ", ".join(SECTORS)
        elif code and not u and parents.get(code) in uat:
            note = f"locality code; its UAT is {parents[code]}"
        elif code and not u:
            note = "not a UAT code in SIRUTA S1 2026"
        r.update(uat_siruta=u["siruta"] if u else "", uat_name=u["name"] if u else "",
                 uat_county=u["county"] if u else "", uat_level=u["level"] if u else "", match_note=note)
        if not u:
            unmatched.append((i, r[col], note))
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else add)
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} rows, {len(rows) - len(unmatched)} matched, {len(unmatched)} unmatched; written {out}")
    for line, code, note in unmatched:
        print(f"  line {line}: {code!r}: {note}")


if __name__ == "__main__":
    main(sys.argv[1:])
