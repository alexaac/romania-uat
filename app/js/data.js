// Data loading. Published files are read from ../data/<licence>/ (the repository data folder; on GitHub Pages the
// workflow copies it next to the app). App-specific derived files are in data/ inside the app.
const d3 = window.d3;
export const DATA = "../data/";
export const APPDATA = "data/";
const cache = new Map();

// Codes are always read as text (never as numbers).
const KEYS = new Set(["siruta", "natcode", "siruta_a", "siruta_b", "siruta_parent", "county_siruta", "county_code",
  "tip_siruta", "siruta_uat", "siruta_seat", "tip_uat", "siruta_from", "siruta_to", "osm_node_id"]);
const typed = (row) => {
  for (const k of Object.keys(row)) if (!KEYS.has(k) && row[k] !== "" && !Number.isNaN(+row[k]) && !/^(name|county|seat|level|change|contact|status|source|licence|edition|target|profile|osm_date|manual|border_status|gisco|reference_date|definition|note)/.test(k)) row[k] = +row[k];
  return row;
};

function once(key, fn) {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
}

export const csv = (path) => once(path, () => d3.csv(DATA + path, typed));
export const uat = () => csv("cc-by-4.0/uat.csv");
export const adjacency = () => csv("cc-by-4.0/adjacency.csv");
export const borderStatus = () => csv("cc-by-sa-4.0/border_status.csv");
export const uatChanges = () => csv("cc-by-4.0/uat_changes.csv");
export const adjChanges = () => csv("cc-by-4.0/adjacency_changes.csv");
export const seats = () => csv("odbl-1.0/seats.csv");
export const travel = () => csv("odbl-1.0/travel_times_cluj_sample.csv");
// All of Romania (14 Dec 2026): 6,325 rows; the four Delta units have empty minutes (no road), never 0.
export const travelRo = () => csv("odbl-1.0/travel_times_ro.csv");
// Population by domicile on 1 January: siruta -> row. Empty figures stay null, never 0. UATs from INS TEMPO POP107D;
// the six Bucharest sectors from INS DRSMB (official, same definition and date). The Bucharest
// total is the extra row 179132, equal to the sum of the six sectors: never add it to them.
export const BUCHAREST = "179132";
export const population = () => once("pop", async () => {
  const rows = await csv("cc-by-4.0/population.csv");
  for (const r of rows) r.population = r.population === "" ? null : +r.population;
  const byCode = new Map(rows.map((r) => [r.siruta, r]));
  const any = rows.find((r) => r.population !== null) || {};
  return { rows, byCode, year: any.population_year, date: any.reference_date, definition: any.definition };
});
// Eurostat LAU 2024: degree of urbanisation (1 cities, 2 towns and suburbs, 3 rural areas) and functional urban area
// of each UAT. The six Bucharest sectors have no class (Eurostat lists Bucharest only as a whole, row 179132): they
// stay null, the class of the whole city is never copied onto them. fuas: id -> { id, name, units (as Eurostat counts
// them, Bucharest as one), codes (the UATs of uat.csv in it) }.
export const urbanisation = () => once("urb", async () => {
  const rows = await csv("cc-by-4.0/urbanisation.csv");
  const fuas = new Map();
  for (const r of rows) {
    r.degurba = r.degurba === "" ? null : +r.degurba;
    if (!r.fua_id) continue;
    const f = fuas.get(r.fua_id) || { id: r.fua_id, name: r.fua_name, units: 0, codes: [] };
    f.units++;
    if (r.siruta !== BUCHAREST) f.codes.push(r.siruta);
    fuas.set(r.fua_id, f);
  }
  return { rows, byCode: new Map(rows.map((r) => [r.siruta, r])), fuas, year: rows[0]?.source_year };
});
export const geo = () => once("geo", () => d3.json(APPDATA + "uat_geo.json"));
// One point per unit for its name, inside it (app/scripts/build_label_points.mjs), plus Bucharest as a whole.
export const labelPoints = () => once("lbl", () => d3.json(APPDATA + "uat_labels.json"));

export const siruta = () => once("siruta", async () => {
  const j = await d3.json(APPDATA + "siruta.json");
  const rows = j.rows.map((r) => Object.fromEntries(j.columns.map((c, i) => [c, r[i]])));
  const byCode = new Map(rows.map((r) => [r.siruta, r]));
  const counties = new Map(rows.filter((r) => r.tip === "40").map((r) => [r.jud, r]));
  return { rows, byCode, counties };
});

// Neighbor index: siruta -> [{other, ...pair}]
export const neighborIndex = () => once("nidx", async () => {
  const [adj, bs] = await Promise.all([adjacency(), borderStatus()]);
  const st = new Map(bs.map((r) => [`${r.siruta_a}|${r.siruta_b}`, r]));
  const idx = new Map();
  for (const p of adj) {
    const s = st.get(`${p.siruta_a}|${p.siruta_b}`) || {};
    const rec = { ...p, border_status: s.border_status || "", notagreed_km: s.notagreed_km, geometry_changed_since_status: s.geometry_changed_since_status };
    for (const [me, other] of [[p.siruta_a, p.siruta_b], [p.siruta_b, p.siruta_a]]) {
      if (!idx.has(me)) idx.set(me, []);
      idx.get(me).push({ other, ...rec });
    }
  }
  return idx;
});

// SIRUTA TIP labels (official categories, translated).
export const TIP = {
  "40": ["county", "județ"],
  "1": ["municipality, county seat", "municipiu reședință de județ"],
  "2": ["town", "oraș"],
  "3": ["commune", "comună"],
  "4": ["municipality", "municipiu"],
  "6": ["Bucharest sector", "sector al municipiului București"],
  "9": ["component locality, seat of a municipality", "localitate componentă, reședință de municipiu"],
  "10": ["component locality of a municipality", "localitate componentă a municipiului"],
  "11": ["village belonging to a municipality", "sat aparținând de municipiu"],
  "17": ["component locality, seat of a town", "localitate componentă, reședință a orașului"],
  "18": ["component locality of a town", "localitate componentă a orașului"],
  "19": ["village belonging to a town", "sat aparținând de oraș"],
  "22": ["village, seat of a commune", "sat reședință de comună"],
  "23": ["village belonging to a commune", "sat aparținând de comună"],
};
export const UAT_TIPS = new Set(["1", "2", "3", "4", "6"]);
export const REGIONS = { "1": "Nord-Est", "2": "Sud-Est", "3": "Sud-Muntenia", "4": "Sud-Vest Oltenia", "5": "Vest",
  "6": "Nord-Vest", "7": "Centru", "8": "București-Ilfov" };
