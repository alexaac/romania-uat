"""Step 6: write OUT_DIR/qa_report.md from the QA files, compute the diff against the previous edition
(OUT_DIR/uat_changes.csv, OUT_DIR/adjacency_changes.csv) and check the expected thresholds. Exits with code 1 if a
check fails. Result per check: OK, FAIL (stops the run) or WARNING (written to the report, does not stop).

The diff is recomputed only when the previous edition is available locally (PREV_DIR with adjacency.csv and uat.csv
of the 2025-03-24 edition, plus RAW_DIR/ancpi_uat.zip). Otherwise the published diff files under data/ are reused and
checked against reference/previous_edition_summary.json.

The values of the `change` column are kept in Romanian, as published:
  geometrie = geometry, nume = name, tip = type, cod nou / cod disparut = new / removed code,
  pereche noua / pereche disparuta = new / removed pair, border_km schimbat > 50 m = border_km changed by more than 50 m.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, re, shutil, unicodedata, urllib.parse, urllib.request
import datetime
import pandas as pd
import common as C

A = json.loads((C.WORK / "qa_adjacency.json").read_text())
S = json.loads((C.WORK / "qa_seats.json").read_text())
T = json.loads((C.WORK / "qa_travel.json").read_text()) if (C.WORK / "qa_travel.json").exists() else None
SRC = C.sources()
PREV = json.loads((C.REF / "previous_edition_summary.json").read_text())
STR = lambda cols: {c: str for c in cols}
KEYS = ["siruta", "siruta_a", "siruta_b", "siruta_uat", "siruta_seat", "natcode", "county_siruta", "siruta_parent",
        "county_code", "tip_siruta", "tip_uat", "SIRUTA", "SIRSUP", "TIP", "JUD"]
rd = lambda p: pd.read_csv(p, dtype=STR(KEYS))
adj, bs, uat = rd(C.OUT / "adjacency.csv"), rd(C.OUT / "border_status.csv"), rd(C.OUT / "uat.csv")
miss = rd(C.OUT / "missing_in_gso_line.csv")
seats = rd(C.OUT / "seats.csv")
sir = C.siruta()
anc = C.ancpi_raw().drop(columns="geometry")
nm = dict(zip(uat.siruta, uat.name))
cty = dict(zip(uat.siruta, uat.county))

checks = []  # (name, status, detail)


def check(name, ok, detail="", warn=False):
    checks.append((name, "OK" if ok else ("WARNING" if warn else "FAIL"), detail))
    return ok


def pair_name(a, b):
    ca, cb = cty.get(a, ""), cty.get(b, "")
    return f"{nm.get(a, a)} / {nm.get(b, b)} ({ca}{'' if ca == cb else ' / ' + cb})"


fmt = lambda x: f"{x:,}"

# ---------- 1. ANCPI version ----------
ver = sorted(set(anc.begin_version))
check("ANCPI: single beginLifespanVersion = 2026-07-09 = sources.json",
      ver == [C.ANCPI_VERSION] and SRC["ancpi_uat"]["version"] == C.ANCPI_VERSION and A["ancpi_versions"] == [C.ANCPI_VERSION.replace("-", "")],
      f"file: {', '.join(ver)}; sources.json: {SRC['ancpi_uat']['version']}; inspireId_versionId: {', '.join(A['ancpi_versions'])}")
try:
    q = dict(where="1=1", f="json", outStatistics=json.dumps([
        {"statisticType": t, "onStatisticField": "beginLifespanVersion", "outStatisticFieldName": t} for t in ("min", "max")]
        + [{"statisticType": "count", "onStatisticField": "OBJECTID", "outStatisticFieldName": "n"}]))
    url = SRC["ancpi_uat"]["url"] + "?" + urllib.parse.urlencode(q)
    r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "romania-uat-pipeline/1.0"}), timeout=60))
    a = r["features"][0]["attributes"]
    day = lambda ms: datetime.datetime.fromtimestamp(ms / 1000, datetime.UTC).date().isoformat()
    live = (day(a["min"]), day(a["max"]), a["n"])
    check("ANCPI: the live service has the same version and feature count",
          live == (C.ANCPI_VERSION, C.ANCPI_VERSION, 3186), f"live: {live[0]} .. {live[1]}, {live[2]} features", warn=True)
except Exception as e:  # no network: cannot be checked, and the report says so
    check("ANCPI: the live service has the same version and feature count", False,
          f"the service did not answer ({type(e).__name__}); not checked", warn=True)

# ---------- basic graph checks ----------
check("3,186 UATs", A["n_uat"] == 3186)
check("SIRUTA code set identical to ANCPI", A["siruta_set_equal"])
check("valid geometries", A["invalid_geom"] == 0)
check("no isolated UAT (Rook and Queen)", A["islands_rook"] == 0 and A["islands_queen"] == 0)
check("symmetric graph", A["rook_symmetric"])
check("9,293 pairs sharing a line (Rook)", A["rook_pairs"] == 9293, str(A["rook_pairs"]))
check("9,362 pairs including point contacts (Queen)", A["queen_pairs"] == 9362, str(A["queen_pairs"]))
check("45 pairs only through exclaves", A["via_exclave"] == 45, str(A["via_exclave"]))
check("Cluj: 81 UATs", A["cluj_uat"] == 81)
check("Cluj: 198 internal pairs", A["cluj_internal_pairs_rook"] == 198)
check("Cluj-Napoca: 7 neighbors", len(A["cluj_napoca_neighbours"]) == 7)
check("14 pairs missing from the geo-spatial.org line", A["missing_in_gso_line"] == 14, str(A["missing_in_gso_line"]))
check("an OSM seat point for every UAT (seats.csv has no geo-spatial.org coordinates)",
      S["with_point"] == 3186 and S["with_odbl_point"] == 3186 and not S["gso_fallback"],
      f"{S['with_odbl_point']} OSM points, {len(S['gso_fallback'])} geo-spatial.org only")
check("every seat inside the polygon of its own UAT", not S["not_in_polygon"])

# ---------- 2. diff against the previous edition ----------
if C.has_prev_edition():
    diff_mode = "recomputed from the previous edition"
    prev_adj = rd(C.PREV_OUT / "adjacency.csv")
    prev_uat = rd(C.PREV_OUT / "uat.csv")
    prev_counts = dict(rook=int((prev_adj.contact == "line").sum()), queen=len(prev_adj),
                       point=int((prev_adj.contact == "point").sum()),
                       exclave=int((prev_adj.via_exclave.astype(str) == "1").sum()))
    prev_codes = set(prev_uat.siruta)
    old = C.ancpi_prev().drop(columns="geometry")
    O, N = old.set_index("siruta"), anc.set_index("siruta")
    ratio = (N.Shape__Area / O.Shape__Are).dropna()
    med = float(ratio.median())  # uniform scale factor between editions (different coordinate transformation)
    rows = []
    for c in sorted(set(O.index) | set(N.index), key=int):
        if c not in N.index or c not in O.index:
            rows.append(dict(siruta=c, change="cod nou" if c in N.index else "cod disparut"))
            continue
        o, n = O.loc[c], N.loc[c]
        d_area = n.Shape__Area - o.Shape__Are * med
        d_len = n.Shape__Length - o.Shape__Len * med ** 0.5
        ch = []
        if abs(n.Shape__Area / o.Shape__Are / med - 1) > 2e-6:
            ch.append("geometrie")
        if C.norm_text(n.name_1) != C.norm_text(o.name_1):
            ch.append("nume")
        if C.norm_text(str(n.nationalLevelName_1)) != C.norm_text(str(o.national_2)):
            ch.append("tip")
        if ch:
            rows.append(dict(siruta=c, change="; ".join(ch), name_prev=C.norm_text(o.name_1), name_new=C.norm_text(n.name_1),
                             area_prev_km2=round(o.Shape__Are / 1e6, 4), area_new_km2=round(n.Shape__Area / 1e6, 4),
                             d_area_m2=round(d_area), d_area_rel=round(n.Shape__Area / o.Shape__Are / med - 1, 7),
                             d_perimeter_m=round(d_len, 1)))
    uc = pd.DataFrame(rows, columns=["siruta", "change", "name_prev", "name_new", "area_prev_km2", "area_new_km2",
                                     "d_area_m2", "d_area_rel", "d_perimeter_m"])
    uc.insert(2, "name", uc.siruta.map(nm)); uc.insert(3, "county", uc.siruta.map(cty))
    uc = uc.assign(k=uc.d_area_m2.abs()).sort_values("k", ascending=False).drop(columns="k")
    uc["edition_prev"], uc["edition_new"] = C.PREV_ANCPI_VERSION, C.ANCPI_VERSION
    uc.to_csv(C.OUT / "uat_changes.csv", index=False)

    P = prev_adj.set_index(["siruta_a", "siruta_b"]); Nw = adj.set_index(["siruta_a", "siruta_b"])
    arows = []
    for k in sorted(set(P.index) | set(Nw.index), key=lambda k: (int(k[0]), int(k[1]))):
        p = P.loc[k] if k in P.index else None
        n = Nw.loc[k] if k in Nw.index else None
        ch = []
        if p is None:
            ch.append("pereche noua")
        elif n is None:
            ch.append("pereche disparuta")
        else:
            if p.contact != n.contact:
                ch.append(f"contact {p.contact} -> {n.contact}")
            if abs(float(p.border_km) - float(n.border_km)) > 0.05:
                ch.append("border_km schimbat > 50 m")
            if p.via_exclave != n.via_exclave:
                ch.append(f"via_exclave {p.via_exclave} -> {n.via_exclave}")
        if ch:
            g = lambda r, f: r[f] if r is not None else ""
            arows.append(dict(siruta_a=k[0], siruta_b=k[1], name_a=nm.get(k[0]), name_b=nm.get(k[1]),
                              county_a=cty.get(k[0]), county_b=cty.get(k[1]), change="; ".join(ch),
                              contact_prev=g(p, "contact"), contact_new=g(n, "contact"),
                              border_km_prev=g(p, "border_km"), border_km_new=g(n, "border_km"),
                              d_km=round(float(g(n, "border_km") or 0) - float(g(p, "border_km") or 0), 3),
                              via_exclave_prev=g(p, "via_exclave"), via_exclave_new=g(n, "via_exclave"),
                              edition_prev=C.PREV_ANCPI_VERSION, edition_new=C.ANCPI_VERSION))
    ac = pd.DataFrame(arows)
    chg_uat = set(uc.siruta[uc.change.str.contains("geometrie")])
    ac.insert(7, "uat_geometry_changed", (ac.siruta_a.isin(chg_uat) | ac.siruta_b.isin(chg_uat)).astype(int))
    ac.to_csv(C.OUT / "adjacency_changes.csv", index=False)
else:
    diff_mode = "reused from the published files (previous edition not available locally)"
    for f in ("uat_changes.csv", "adjacency_changes.csv"):
        shutil.copyfile(C.published(f), C.OUT / f)
    uc, ac = rd(C.OUT / "uat_changes.csv").fillna(""), rd(C.OUT / "adjacency_changes.csv").fillna("")
    for col in ("d_area_m2",):
        uc[col] = uc[col].astype(float)
    for col in ("d_km",):
        ac[col] = ac[col].astype(float)
    ac["uat_geometry_changed"] = ac.uat_geometry_changed.astype(int)
    prev_counts = dict(rook=PREV["rook_pairs"], queen=PREV["queen_pairs"], point=PREV["point_only"], exclave=PREV["via_exclave"])
    prev_codes = set(uat.siruta) if not uc.change.str.contains("cod").any() else set()
    med = PREV["area_scale_factor_to_next"]

added = ac[ac.change.str.contains("pereche noua")]
removed = ac[ac.change.str.contains("pereche disparuta")]
p2l = ac[ac.change.str.contains("contact point -> line")]
l2p = ac[ac.change.str.contains("contact line -> point")]
kmch = ac[ac.change.str.contains("border_km")]
exch = ac[ac.change.str.contains("via_exclave")]
FUNDENI = {("103014", "179347"), ("103014", "179515")}  # Fundeni (Călărași) with Glina and Pantelimon (Ilfov)
want_p2l = {tuple(sorted((a, b), key=int)) for a, b in zip(adj.siruta_a, adj.siruta_b)
            if {nm.get(a), nm.get(b)} in ({"Buzescu", "Plosca"}, {"Bosanci", "Horodniceni"})}
check(f"diff: uat_changes.csv and adjacency_changes.csv present ({diff_mode})",
      (C.OUT / "uat_changes.csv").exists() and (C.OUT / "adjacency_changes.csv").exists(),
      f"{len(uc)} UATs changed, {len(ac)} pairs changed")
check("diff: same code set in both editions", not uc.change.str.contains("cod").any())
check("diff: only Fundeni / Glina and Fundeni / Pantelimon are removed, no new pair",
      set(zip(removed.siruta_a, removed.siruta_b)) == FUNDENI and added.empty,
      f"removed {len(removed)}, new {len(added)}")
check("diff: Buzescu / Plosca and Bosanci / Horodniceni become line contacts, no line -> point change",
      set(zip(p2l.siruta_a, p2l.siruta_b)) == want_p2l and len(want_p2l) == 2 and l2p.empty,
      f"point -> line {len(p2l)}, line -> point {len(l2p)}")
check("geo-spatial.org pairs outside the polygons = exactly the pairs removed in ANCPI 2026",
      {tuple(p) for p in A["gso_pairs_not_in_polygons_list"]} == FUNDENI,
      f"{A['gso_pairs_not_in_polygons']} pairs")

# ---------- 3. point contact in polygons vs segment in the line ----------
check("0 pairs with a point contact in the polygons but a shared segment in the geo-spatial.org line",
      len(A["point_but_line_in_gso"]) == 0, f"{len(A['point_but_line_in_gso'])} pairs")

# ---------- 4. types ----------
tip = sir[sir.TIP.isin(C.UAT_TIP)].TIP.value_counts().to_dict()
want = {"1": 40, "2": 216, "3": 2862, "4": 62, "6": 6}
check("SIRUTA types: 40 / 216 / 2,862 / 62 / 6 (TIP 1 / 2 / 3 / 4 / 6)", tip == want,
      ", ".join(f"TIP {k}: {tip.get(k, 0)}" for k in sorted(want)))
LVL = {"Comuna": "3", "Oras": "2", "Municipiu, altul decat resedinta de judet": "4", "Municipiu resedinta de judet": "1",
       "Sectoarele municipiului Bucuresti": "6"}
lv = uat.ancpi_level.map(lambda x: LVL.get(C.norm_text(str(x)), "?"))
check("ANCPI type (nationalLevelName) = SIRUTA TIP for every code", (lv == uat.tip_siruta).all(),
      f"{int((lv != uat.tip_siruta).sum())} differences")
ref = pd.read_csv(C.REF / "towns_reference.csv", dtype=str)
towns = sir[sir.TIP.isin(["1", "2", "4"])]
rank = dict(zip(towns.SIRUTA, towns.TIP.map(lambda t: "oras" if t == "2" else "municipiu")))
rank["179132"] = "municipiu"  # Bucharest (TIP 9 locality above the 6 sectors)
diff_rank = [c for c, r in zip(ref.siruta, ref["rank"]) if rank.get(c) != r]
check("319 towns and municipalities = frozen reference list (103 municipalities + 216 towns)",
      len(ref) == 319 and set(ref.siruta) == set(rank) and not diff_rank,
      f"reference {len(ref)} ({(ref['rank'] == 'municipiu').sum()} municipalities), SIRUTA {len(rank)}, different rank {len(diff_rank)}; "
      f"source: {ref.source.iloc[0]}")

# ---------- 5. codes and parents ----------
snap = pd.read_csv(C.REF / "siruta_parents_s1_2026.csv", dtype=str)
cur = sir[["SIRUTA", "SIRSUP", "TIP", "JUD"]]
mrg = snap.merge(cur, on="SIRUTA", how="outer", suffixes=("_ref", ""), indicator=True)
n_add, n_del = int((mrg._merge == "right_only").sum()), int((mrg._merge == "left_only").sum())
both = mrg[mrg._merge == "both"]
n_sup = int((both.SIRSUP_ref != both.SIRSUP).sum())
n_tip = int((both.TIP_ref != both.TIP).sum())
check("SIRUTA against the frozen snapshot (S1 2026): 0 new / removed codes, 0 SIRSUP changed, 0 TIP changed",
      n_add == n_del == n_sup == n_tip == 0, f"new {n_add}, removed {n_del}, SIRSUP {n_sup}, TIP {n_tip}; {len(cur)} rows")
codes_s = set(sir[sir.TIP.isin(C.UAT_TIP)].SIRUTA)
check("UAT code set: SIRUTA = ANCPI 2026 = previous edition",
      codes_s == set(anc.siruta) == prev_codes == set(uat.siruta))
inspire_cty = anc.inspireId_localId.str.split(".").str[1]
csir = dict(zip(uat.siruta, uat.county_siruta))  # SIRUTA county (TIP 40); for sectors SIRSUP is 179132, county 403
bad_cty = [c for c, j in zip(anc.siruta, inspire_cty) if csir[c] != j]
check("ANCPI county (inspireId_localId) = SIRUTA county", not bad_cty, f"{len(bad_cty)} differences")


# ---------- 6. check digit ----------
def check_digit_ok(n):
    w = [1, 2, 3, 5, 7]; cd = n % 10; n //= 10; cs = 0
    for i in range(5):
        cs += sum(map(int, str((n % 10) * w[i]))); n //= 10
    return (11 - cs % 10) % 10 == cd


fail_now = set(sir.SIRUTA[~sir.SIRUTA.astype(int).map(check_digit_ok)])
frozen = set(pd.read_csv(C.REF / "siruta_checkdigit_exceptions.csv", dtype=str).SIRUTA)
check("check digit: the codes that fail = frozen list (77)", fail_now == frozen and len(frozen) == 77,
      f"failing now {len(fail_now)}, frozen {len(frozen)}, new {sorted(fail_now - frozen, key=int)[:10]}, "
      f"gone {sorted(frozen - fail_now, key=int)[:10]}", warn=True)
n_uat_fail = len(fail_now & codes_s)

# ---------- 7. names ----------
ALLOWED = re.compile(r"^[A-Za-zĂÂÎȘȚăâîșț0-9 .\-]+$")
name_cols = [uat.name, uat.name_siruta, uat.county, adj.name_a, adj.name_b, adj.county_a, adj.county_b, seats.seat_name,
             seats.uat_name]
allv = pd.concat(name_cols, ignore_index=True).dropna()
bad_chars = sorted({x for x in allv if not ALLOWED.match(x)})
ced = sorted({x for x in allv if re.search("[ŞşŢţȂȃȊȋ]", x)})
dbl = sorted({x for x in allv if "  " in x or x != x.strip() or unicodedata.normalize("NFC", x) != x})
numeric = sorted({x for x in sir.DENLOC if re.fullmatch(r"\s*\d+\s*", x)})
check("names: no cedilla, no double / trailing spaces, NFC, allowed characters only",
      not (bad_chars or ced or dbl), f"characters {bad_chars[:5]}, cedilla {ced[:5]}, spaces {dbl[:5]}")
check("names: no numeric DENLOC in SIRUTA (the Excel date bug, 45161)", not numeric, f"{len(numeric)}")
key = lambda s: re.sub(r"[^A-Z]", "", "".join(ch for ch in unicodedata.normalize("NFKD", C.norm_text(s).upper())
                                             if not unicodedata.combining(ch)))
nm_diff = [(c, a, b) for c, a, b in zip(uat.siruta, uat.name_ancpi, uat.name_siruta)
           if key(re.sub(r"^(MUNICIPIUL|ORAȘ)\s+", "", C.norm_text(b))) != key(a)]
check("ANCPI name = SIRUTA name for every code (ignoring diacritics and spaces)", not nm_diff,
      f"{len(nm_diff)} differences: {nm_diff[:5]}", warn=True)
disp_names = pd.concat([uat.name, adj.name_a, adj.name_b, seats.seat_name, seats.uat_name], ignore_index=True).dropna()
bad_case = sorted({x for x in disp_names if re.search(r"\.[a-zăâîșț]|[a-zăâîșț]\.[A-ZĂÂÎȘȚ]", x)
                   or any(w.lower() in C.SMALL and w != w.lower() for w in x.split(" ")[1:])
                   or any(w[:1].islower() and w.lower() not in C.SMALL for w in x.split(" "))})
check("names: correct capitalization (initials with dots uppercase, particles such as 'cel' / 'de' lowercase inside a name)", not bad_case, f"{len(bad_case)} names: {bad_case[:5]}")
raw_sir = pd.read_csv(C.RAW / "siruta_s1_2026.csv", sep=";", encoding="utf-8-sig", dtype=str)
n_ced_src = int(raw_sir.DENLOC.str.contains("[ŞşŢţ]").sum())
n_dbl_src = int(raw_sir.DENLOC.str.contains(r"\s\s").sum())

# ---------- 8. real file types ----------
dl = __import__("00_download")
bad_files = []
for sid, rec in SRC.items():
    for f, meta in rec["files"].items():
        p = (C.ROOT / rec["folder"] if rec.get("folder") else C.RAW) / f  # versioned reference files: pipeline/reference/
        if sid == "ancpi_uat_2025" and not p.exists() and not C.has_prev_edition():
            continue  # previous edition source not needed without PREV_DIR
        t = dl.real_type(p) if p.exists() else "missing"
        if t != rec["filetype"] or t != meta["real_type"] or dl.sha256(p) != meta["sha256"]:
            bad_files.append(f)
check("source files: real type (magic bytes) and SHA-256 = sources.json", not bad_files,
      f"{sum(len(r['files']) for r in SRC.values())} files; problems: {bad_files}")

# ---------- 9. date of the geo-spatial.org line ----------
lm = SRC["gso_lau_line"].get("last_modified", "")
lm_date = datetime.datetime.strptime(lm, "%a, %d %b %Y %H:%M:%S %Z").date().isoformat() if lm else ""
check("border status: date of the geo-spatial.org line recorded and written to border_status.csv",
      bool(lm_date) and bs.status_version.str.contains(C.GSO_LINE_VERSION).all(),
      f"Last-Modified {lm_date or 'unknown'}; ANCPI topology {C.GSO_LINE_VERSION}")
n_geo_changed = int(bs.geometry_changed_since_status.astype(int).sum())
check("border status: the geo-spatial.org line is on the same ANCPI version as the polygons",
      C.GSO_LINE_VERSION == C.ANCPI_VERSION,
      f"line {C.GSO_LINE_VERSION} (file {lm_date}), polygons {C.ANCPI_VERSION}; {n_geo_changed} pairs whose geometry "
      "changed since the status (column geometry_changed_since_status)", warn=True)

# ---------- 10. Bucharest ----------
sec = sir[sir.TIP == "6"]
b = sir.set_index("SIRUTA")
check("Bucharest: 179132 (TIP 9, under 403) is the parent of the 6 sectors; county 403 (TIP 40)",
      len(sec) == 6 and set(sec.SIRSUP) == {"179132"} and b.loc["179132"].TIP == "9" and b.loc["179132"].SIRSUP == "403"
      and b.loc["403"].TIP == "40" and set(uat[uat.tip_siruta == "6"].county_siruta) == {"403"}
      and anc[anc.siruta.isin(sec.SIRUTA)].inspireId_localId.str.startswith("1.403.").all(),
      f"sectors {', '.join(sorted(sec.SIRUTA))}")

# ---------- licence separation ----------
SA_COLS = {"border_status", "notagreed_km", "gso_km", "gso_segments", "in_gso_line", "dist_osm_gso_m", "gso_in_polygon",
           "mean_km_straight", "max_km_straight", "n_ghost_excluded", "n_other_localities", "flag_dist"}
leak = [f for f, d in (("adjacency.csv", adj), ("uat.csv", uat), ("seats.csv", seats)) if SA_COLS & set(d.columns)]
check("licences: geo-spatial.org columns only in the CC BY-SA files (border_status.csv, missing_in_gso_line.csv, "
      "gso_segments_cluj)", not leak and (seats.source != "gso_2020").all(), f"{leak}")
check("keys: siruta as text, natcode = siruta, gisco_id = RO_<siruta>",
      (uat.natcode == uat.siruta).all() and (uat.gisco_id == "RO_" + uat.siruta).all()
      and uat.siruta.str.fullmatch(r"[1-9]\d*").all())

if T:
    check("81 Cluj seats with travel times", T["seats"] == 81)
    check("no 0 minute trip between different seats", T["zero_minutes"] == 0)
    check("plausible average speeds (20 to 90 km/h)", 20 <= T["min_kmh"] and T["max_kmh"] <= 90)
    check("detour ratio against the straight line between 1.0 and 3.0", 1.0 <= T["detour_min"] and T["detour_max"] <= 3.0)

# ---------- report ----------
L = ["# QA report", "",
     f"ANCPI edition {C.ANCPI_VERSION} (previous edition: {C.PREV_ANCPI_VERSION}; its changes are in "
     "`data/cc-by-4.0/uat_changes.csv` and `data/cc-by-4.0/adjacency_changes.csv`). Generated by "
     "`pipeline/scripts/06_qa_report.py`; every figure is recomputed on each run.", "",
     "This report quotes figures from the geo-spatial.org boundary line (border status), so it is distributed under "
     "CC BY-SA 4.0.", "",
     "## Checks", "", "| Check | Result | Detail |", "|---|---|---|"]
L += [f"| {n} | {st} | {d} |" for n, st, d in checks]
L += ["", f"## Changes since the {C.PREV_ANCPI_VERSION} edition", "",
      f"- Pairs sharing a line (Rook): {fmt(prev_counts['rook'])} -> {fmt(A['rook_pairs'])}; including point contacts "
      f"(Queen): {fmt(prev_counts['queen'])} -> {fmt(A['queen_pairs'])}; point only: {prev_counts['point']} -> "
      f"{A['point_only']}; only through exclaves: {prev_counts['exclave']} -> {A['via_exclave']}.",
      f"- UATs with changed geometry (after removing the uniform scale factor {med:.8f}, relative threshold 2e-6): "
      f"{(uc.change.str.contains('geometrie')).sum()}; renamed: {(uc.change.str.contains('nume')).sum()}; "
      f"type changed: {(uc.change.str.contains('tip')).sum()}. List: `uat_changes.csv`.",
      f"- Changed pairs: {len(ac)} (removed {len(removed)}, new {len(added)}, point -> line {len(p2l)}, "
      f"line -> point {len(l2p)}, `border_km` changed by more than 50 m {len(kmch)}, `via_exclave` changed {len(exch)}). "
      "List: `adjacency_changes.csv`.",
      f"- Of the pairs with a changed `border_km`, {int(kmch.uat_geometry_changed.sum())} touch a UAT whose area changed "
      f"(border moved by ANCPI); the other {int((kmch.uat_geometry_changed == 0).sum())} touch no changed UAT and "
      + ("all of them grow" if (kmch[kmch.uat_geometry_changed == 0].d_km > 0).all() else "not all of them grow")
      + ". The difference most likely comes from measurement: the 2025 edition was an EPSG:4326 shapefile reprojected to "
      "EPSG:3844, with small gaps between neighboring polygons (exact cause not confirmed with ANCPI). The 2026 figures "
      "are measured on the native EPSG:3844 coordinates.", ""]
L += ["| Pair | Change | km 2025 | km 2026 |", "|---|---|---|---|"]
L += [f"| {pair_name(r.siruta_a, r.siruta_b)} | {r.change} | {r.border_km_prev} | {r.border_km_new} |"
      for r in ac[~ac.change.eq("border_km schimbat > 50 m")].itertuples()]
big = ac[ac.change.eq("border_km schimbat > 50 m")].assign(k=lambda d: d.d_km.abs()).sort_values("k", ascending=False)
L += ["", f"Borders whose length changed by more than 50 m ({len(big)}), largest 10:", "",
      "| Pair | km 2025 | km 2026 |", "|---|---|---|"]
L += [f"| {pair_name(r.siruta_a, r.siruta_b)} | {r.border_km_prev} | {r.border_km_new} |" for r in big.head(10).itertuples()]
L += ["", "UATs with the largest area change (top 10):", "", "| UAT | County | dS m2 |", "|---|---|---|"]
L += [f"| {r.name} | {r.county} | {fmt(int(r.d_area_m2))} |" for r in uc.head(10).itertuples()]
chg_status = bs[(bs.geometry_changed_since_status.astype(str) == "1") & (bs.border_status.isin(["notAgreed", "mixed"]))]
L += ["", "## Adjacency (whole country)", "",
      f"- Pairs: {A['rook_pairs']} sharing a line, {A['point_only']} touching at a point only, total {A['queen_pairs']}; "
      f"{A['via_exclave']} exist only through exclaves.",
      f"- Degree (number of neighbors): minimum {A['degree_min']}, maximum {A['degree_max']}. Shared border length: "
      f"minimum {A['border_km_min']} km, median {A['border_km_median']} km.",
      f"- Total area: {A['area_total_km2']} km2 (computed in EPSG:3844).",
      f"- geo-spatial.org line (ANCPI topology {C.GSO_LINE_VERSION}, file {lm_date}): {A['lines_segments']} segments, "
      f"{A['lines_inner_pairs']} internal pairs, {A['lines_frontier_segments']} state border segments, "
      f"{A['lines_notagreed_segments']} segments not officially agreed ({A['lines_notagreed_km']} km).",
      "- Status of the pairs sharing a line: " + ", ".join(f"{k} {v}" for k, v in A["status_counts"].items()) + ".",
      f"- {A['lines_inner_pairs']} pairs in the line = {A['rook_pairs'] - A['missing_in_gso_line']} Rook pairs "
      f"+ {A['gso_pairs_not_in_polygons']} pairs that are no longer neighbors in ANCPI {C.ANCPI_VERSION} "
      f"({', '.join(pair_name(*p) for p in A['gso_pairs_not_in_polygons_list'])}).",
      f"- Pairs with status notAgreed / mixed whose geometry changed after the status date: {len(chg_status)} "
      f"({'; '.join(pair_name(r.siruta_a, r.siruta_b) for r in chg_status.itertuples())}). Their status may be outdated.",
      f"- Point contact in the polygons but a shared segment in the line: {len(A['point_but_line_in_gso'])}.", "",
      f"### Neighbors in the polygons that are missing from the geo-spatial.org line ({len(miss)})", "",
      "| SIRUTA a | SIRUTA b | UAT a | UAT b | Counties | Border km |", "|---|---|---|---|---|---|"]
L += [f"| {r.siruta_a} | {r.siruta_b} | {r.name_a} | {r.name_b} | {r.county_a}{'' if r.county_a == r.county_b else ' / ' + r.county_b} | {r.border_km} |"
      for r in miss.itertuples()]
full = adj.merge(bs.drop(columns="contact"), on=["siruta_a", "siruta_b"])
cj = full[((full.county_a == "Cluj") | (full.county_b == "Cluj")) & (full.border_status != "agreed") & (full.contact == "line")]
cj = cj.assign(k=cj.notagreed_km.astype(float)).sort_values("k", ascending=False)
L += ["", "## Codes, types, names", "",
      "- SIRUTA types: " + ", ".join(f"TIP {k} {tip.get(k, 0)}" for k in sorted(want)) + "; the same per code in ANCPI.",
      f"- Towns and municipalities: {len(rank)} in SIRUTA (TIP 1, 2, 4 + Bucharest 179132), {len(ref)} in the reference "
      "list (`pipeline/reference/towns_reference.csv`).",
      f"- SIRUTA check digit: {len(fail_now)} official codes do not pass the INS algorithm ({n_uat_fail} of them are UATs, "
      "the rest are localities); frozen list in `pipeline/reference/siruta_checkdigit_exceptions.csv`; not used as a filter.",
      f"- Names in the SIRUTA source: {n_ced_src} with cedilla, {n_dbl_src} with double spaces; after normalization: 0 and 0.",
      "- Bucharest: county 403, locality 179132 (TIP 9) is the parent of the 6 sectors (TIP 6); the graph uses the sectors.", "",
      "## Cluj County", "",
      f"- {A['cluj_uat']} UATs, {A['cluj_internal_pairs_rook']} internal pairs (all sharing a line), "
      f"{A['cluj_pairs_with_outside']} pairs with UATs of neighboring counties.",
      f"- Neighbors of Cluj-Napoca: {', '.join(A['cluj_napoca_neighbours'])}.",
      f"- Borders not officially agreed that touch the county (status {C.GSO_LINE_VERSION}): {A['cluj_notagreed_segments']} "
      f"segments, {A['cluj_notagreed_km']} km.", "",
      "| UAT a | UAT b | Status | km not agreed |", "|---|---|---|---|"]
L += [f"| {r.name_a}{'' if r.county_a == 'Cluj' else ' (' + r.county_a + ')'} | {r.name_b}{'' if r.county_b == 'Cluj' else ' (' + r.county_b + ')'} | {r.border_status} | {r.notagreed_km} |"
      for r in cj.itertuples()]
L += ["", "## Seats (whole country)", "",
      "- Sources: " + ", ".join(f"{k} {v}" for k, v in S["source"].items()) + ".",
      f"- No OSM node with the siruta:code of the seat (another OSM point used): {', '.join(S['osm_fallback'])}.",
      f"- geo-spatial.org point only: {', '.join(S['gso_fallback']) or 'none'}.",
      f"- Distance between OSM and geo-spatial.org points: median {S['median_dist_osm_gso_m']:.0f} m; over 2 km "
      f"({len(S['flag_dist_gt_2km'])}): " + "; ".join(S["flag_dist_gt_2km"]) + ".",
      f"- geo-spatial.org point in another UAT: {', '.join(S['gso_not_in_polygon']) or 'none'}.",
      f"- Duplicate SIRUTA codes in OSM: {S['osm_duplicate_codes']} (the node inside the right polygon is kept).",
      f"- Villages marked ghost (excluded from dispersion): {S['ghost_total']}. Communes whose mean straight-line distance "
      f"from the seat to the villages exceeds 5 km: {S['communes_mean_gt_5km']} of {S['communes_total']}.", ""]
if T:
    L += ["## Sample travel times, Cluj (OSRM)", "",
          f"- {T['rows']} rows, {T['seats']} seats; zero minute trips: {T['zero_minutes']}.",
          f"- Average speed per route: {T['min_kmh']} to {T['max_kmh']} km/h (median {T['median_kmh']}).",
          f"- Road / straight line ratio: {T['detour_min']} to {T['detour_max']} (median {T['detour_median']}); over 2: "
          + "; ".join(" / ".join(x) for x in T["detour_gt_2"]) + ".",
          f"- To the nearest town: median {T['nearest_town_min_median']} min, maximum {T['nearest_town_min_max']} min.",
          "- Nearest town in another county: " + "; ".join(f"{a} -> {b} ({c}, {d} min)" for a, b, c, d in T["nearest_town_outside_cluj"]) + ".",
          f"- To Cluj-Napoca: median {T['to_cluj_napoca_min_median']} min; largest: "
          + "; ".join(f"{a} {b} min / {c} km" for a, b, c in T["to_cluj_napoca_max"]) + ".",
          f"- Points snapped to a road more than 500 m away: {len(T['snap_gt_500m'])}.", ""]
else:
    L += ["## Sample travel times, Cluj (OSRM)", "", "- Not run in this build (OSRM unavailable).", ""]
(C.OUT / "qa_report.md").write_text("\n".join(L) + "\n")
bad = [n for n, s_, _ in checks if s_ == "FAIL"]
warn = [n for n, s_, _ in checks if s_ == "WARNING"]
print(f"checks {len(checks)}: OK {len(checks) - len(bad) - len(warn)}, WARNING {len(warn)}, FAIL {len(bad)}")
for n in warn:
    print("  warning:", n)
for n in bad:
    print("  FAIL:", n)
sys.exit(1 if bad else 0)
