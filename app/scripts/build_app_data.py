"""Build the small data files used by the static app (app/data/).

Inputs (read only):
  --raw-dir   folder with the pipeline source downloads: ancpi_uat_2026-07-09_p0.geojson, ..._p1.geojson
              (ANCPI, CC BY 4.0, native EPSG:3844) and siruta_s1_2026.csv (INS, CC BY 4.0)
  --data-dir  the repository data/ folder (only uat.csv is read, for the code check)
Outputs:
  app/data/uat_geo.json   UAT polygons, simplified as a coverage (shared borders stay shared), EPSG:4326,
                          4 decimals. Derived from ANCPI only, so CC BY 4.0.
  app/data/siruta.json    every SIRUTA S1 2026 row with normalized names (INS, CC BY 4.0).
  app/data/meta.json      counts, sizes and sources, checked by app/tests/check_data.py.

Run: python build_app_data.py --raw-dir ../../pipeline/raw --data-dir ../../data
Needs geopandas and shapely >= 2.1 (pipeline/requirements.txt)."""
import argparse, csv, datetime, json, re
from pathlib import Path

import geopandas as gpd
import pandas as pd
import shapely

APP = Path(__file__).resolve().parents[1]
TOLERANCE_M = 150  # coverage simplification tolerance in EPSG:3844 meters
DECIMALS = 4  # about 11 m at Romanian latitudes


def load_common(raw_dir):
    """Name normalization comes from pipeline/scripts/common.py, so the app and the published files agree."""
    import importlib, os, sys, tempfile
    tmp = tempfile.mkdtemp(prefix="romania-uat-app-")
    os.environ.setdefault("RAW_DIR", str(raw_dir))
    os.environ.setdefault("WORK_DIR", tmp)
    os.environ.setdefault("OUT_DIR", tmp)
    sys.path.insert(0, str(APP.parent / "pipeline" / "scripts"))
    return importlib.import_module("common")


def round_coords(geom):
    return shapely.set_precision(geom, 10 ** -DECIMALS, mode="pointwise")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", required=True, type=Path)
    ap.add_argument("--data-dir", required=True, type=Path)
    args = ap.parse_args()
    out = APP / "data"
    out.mkdir(exist_ok=True)
    C = load_common(args.raw_dir)
    nice = lambda x: C.nice_name(re.sub(r"^JUDEȚUL\s+", "", C.norm_text(x)))

    # 1. polygons
    parts = sorted(args.raw_dir.glob("ancpi_uat_2026-07-09_p*.geojson"))
    assert parts, f"no ANCPI files in {args.raw_dir}"
    g = pd.concat([gpd.read_file(p) for p in parts], ignore_index=True)
    g = gpd.GeoDataFrame(g, geometry="geometry", crs=gpd.read_file(parts[0], rows=1).crs)
    assert g.crs.to_epsg() == 3844, g.crs
    g["s"] = g.nationalCode.astype(str).str.strip()
    g = g[["s", "geometry"]].copy()
    g["geometry"] = g.geometry.make_valid()
    g["geometry"] = shapely.coverage_simplify(g.geometry.values, TOLERANCE_M)
    g = g.to_crs(4326)
    g["geometry"] = [round_coords(x) for x in g.geometry]
    g = g.sort_values("s", key=lambda x: x.astype(int))
    fc = json.loads(g.to_json(drop_id=True))
    for f in fc["features"]:
        f["properties"] = {"s": f["properties"]["s"]}
    (out / "uat_geo.json").write_text(json.dumps(fc, separators=(",", ":")))

    # 2. SIRUTA lookup (all rows)
    rows = []
    with open(args.raw_dir / "siruta_s1_2026.csv", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f, delimiter=";"):
            code = r["SIRUTA"].strip()
            rows.append([code, nice(r["DENLOC"]), C.norm_text(r["DENLOC"]), r["TIP"].strip(), r["SIRSUP"].strip(),
                         r["JUD"].strip(), r["NIV"].strip(), r["REGIUNE"].strip(), r["NUTS"].strip(),
                         r["LAU"].strip(), r["CODP"].strip()])
    cols = ["siruta", "name", "name_siruta", "tip", "sirsup", "jud", "niv", "region", "nuts", "lau_published", "postal"]
    (out / "siruta.json").write_text(json.dumps({"columns": cols, "rows": rows}, ensure_ascii=False,
                                                separators=(",", ":")))

    # 3. checks and meta
    uat = pd.read_csv(args.data_dir / "cc-by-4.0" / "uat.csv", dtype=str)
    assert set(uat.siruta) == set(g.s), "polygon codes differ from uat.csv"
    meta = dict(
        generated=datetime.date.today().isoformat(),
        uat_polygons=len(g), siruta_rows=len(rows),
        tolerance_m=TOLERANCE_M, decimals=DECIMALS,
        bytes={p.name: p.stat().st_size for p in sorted(out.glob("*.json")) if p.name != "meta.json"},
        sources=dict(
            uat_geo="ANCPI administrative units, edition 2026-07-09 (CC BY 4.0), simplified with "
                    f"shapely.coverage_simplify at {TOLERANCE_M} m",
            siruta="INS SIRUTA S1 2026 (CC BY 4.0), names normalized (comma below, NFC, single spaces)"),
    )
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
