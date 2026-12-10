"""Check every published file against metadata.json (SHA-256 and size). Standard library only.

  python pipeline/scripts/verify_checksums.py
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
meta = json.loads((ROOT / "metadata.json").read_text())
bad = []
for f in meta["files"]:
    p = ROOT / f["file"]
    if not p.exists():
        bad.append(f"{f['file']}: missing")
        continue
    h = hashlib.sha256(p.read_bytes()).hexdigest()
    if h != f["sha256"] or p.stat().st_size != f["bytes"]:
        bad.append(f"{f['file']}: checksum or size differs")
listed = {f["file"] for f in meta["files"]}
extra = [str(p.relative_to(ROOT)) for p in (ROOT / "data").rglob("*")
         if p.is_file() and p.name not in ("LICENSE", "README.md", "qa_report.md")
         and str(p.relative_to(ROOT)) not in listed]
extra += [str(p.relative_to(ROOT)) for p in (ROOT / "data").rglob("qa_report.md") if str(p.relative_to(ROOT)) not in listed]
for b in bad:
    print("FAIL", b)
for e in extra:
    print("FAIL not listed in metadata.json:", e)
print(f"{len(meta['files'])} files checked, {len(bad) + len(extra)} problems")
sys.exit(1 if bad or extra else 0)
