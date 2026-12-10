// Pure checks of the home map logic (no browser, no dependencies beyond the vendored D3):
//   node app/tests/ring.test.mjs          timing, bands on a synthetic square, texts, Bucharest as a whole (179132)
//   node app/tests/ring.test.mjs --all    also builds the ring of all 3,186 units and of Bucharest as six sectors
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildRing, setNeighbors, edgeCounts, ringsOf, outline, labelPoint, stateAt, progressAt, lineUpTo, suggestions, STEPS, BAND_M } from "../js/ring/ring.js";
import { stepText, stepFigure, pointsText, roDe } from "../js/ring/steps.js";

const require = createRequire(import.meta.url);
const d3 = require("../vendor/d3-7.9.0/d3.min.js");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
let fails = 0, n = 0;
const check = (name, ok, detail = "") => { n++; if (!ok) fails++; console.log(ok ? "OK  " : "FAIL", name, detail); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const flat = (st) => JSON.stringify(st);

// ---- timing ----
const bandsPer = [6, 4, 3, 5, 2, 7, 3];
for (const [i, step] of STEPS.entries()) {
  const end = stateAt(step, step.duration, bandsPer), past = stateAt(step, step.duration + 5, bandsPer);
  check(`step ${i} (${step.id}): the state at the end of Play equals the state of a direct entry`, flat(end) === flat(past));
  const all = [end.city, end.hl, end.county, end.fua, ...end.nb, ...end.borders, ...end.bands.flat()];
  check(`step ${i}: every value is a number between 0 and 1`, all.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
}
check("9 steps, about 58 s in all", STEPS.length === 9 && near(STEPS.reduce((a, s) => a + s.duration, 0), 57.5));
check("the functional urban area is drawn only in its own step, the sixth", STEPS.map((s) => stateAt(s, 99, bandsPer).fua).join("") === "000001000" && STEPS[5].id === "fua");
check("step 0 ends with the city lit and no neighbor", stateAt(STEPS[0], 99, bandsPer).city === 1 && stateAt(STEPS[0], 99, bandsPer).nb.every((v) => v === 0));
{
  const s = STEPS[1], mid = stateAt(s, s.delay + s.rise / 2, bandsPer), end = stateAt(s, s.duration, bandsPer);
  check("step 1: only the neighbor with the longest border lights up", mid.nb[0] > 0 && mid.nb.slice(1).every((v) => v === 0) && end.nb[0] === 1);
  check("step 1: it lights from the border (band 0 before the last band)", mid.bands[0][0] > mid.bands[0][5] && end.bands[0].every((v) => v === 1));
  check("step 1: the marker walks the border before the neighbor lights up", stateAt(s, 1.2, bandsPer).trace > 0 && stateAt(s, 1.2, bandsPer).nb[0] === 0 && end.trace === null && end.borders[0] === 1);
}
{
  const s = STEPS[2], rest = bandsPer.length - 1;
  const groupOf = (r) => Math.floor((r * s.groups) / rest);
  let ok = true;
  for (let i = 1; i < bandsPer.length; i++) {
    const t0 = s.delay + groupOf(i - 1) * s.stagger;
    ok &&= progressAt(s, t0 - 0.01, bandsPer.length)[i] === 0 && progressAt(s, t0 + 0.2, bandsPer.length)[i] > 0;
  }
  check("step 2: groups start at delay + g * stagger, the first neighbor stays lit", ok && progressAt(s, 0, bandsPer.length)[0] === 1);
  check("step 2: every neighbor is fully lit at the end", stateAt(s, s.duration, bandsPer).nb.every((v) => v === 1));
}
check("the slow-device mode lights a neighbor as a whole", new Set(stateAt(STEPS[2], 3, bandsPer, true).bands[3]).size === 1);
{
  const line = [[23, 46], [23.1, 46], [23.1, 46.1]];
  check("lineUpTo(1) is the whole line", flat(lineUpTo([line], 1)) === flat(line));
  check("lineUpTo(0) is its first point", flat(lineUpTo([line], 0)) === flat([line[0]]));
  check("lineUpTo(0.25) stops on the first segment", lineUpTo([line], 0.25).length === 2 && lineUpTo([line], 0.25)[1][0] < 23.1);
}

// ---- bands on a synthetic pair of squares: a 4 km city next to a 4 km x 3 km neighbor ----
{
  const ky = 110540, kx = Math.cos((46 * Math.PI) / 180) * 111320, dx = 4000 / kx, dy = 4000 / ky, ex = 3000 / kx;
  const x0 = 23, y0 = 46 - dy / 2, r4 = (v) => +v.toFixed(6);
  const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]].map((p) => p.map(r4));
  const city = sq(x0, y0, x0 + dx, y0 + dy), nb = sq(x0 + dx, y0, x0 + dx + ex, y0 + dy);
  const out = buildRing({ cityRings: [city], neighbors: [{ siruta: "2", km: 4, rings: [nb] }] }, d3.contours);
  const b = out.neighbors[0];
  check("synthetic: the shared border is the common side", b.lines.length === 1 && b.lines[0].length === 2 && near(b.derivedKm, 4, 0.05), `${b.derivedKm.toFixed(3)} km`);
  check(`synthetic: 3 km deep neighbor has ${3000 / BAND_M} bands of 500 m`, b.bands === 6 && out.bandsFC.features.length === 6, `${b.bands}`);
  const shoelace = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + (p[0] * q[1] - q[0] * p[1]) * kx * ky; }, 0)) / 2e6;
  const areas = out.bandsFC.features.map((f) => f.geometry.coordinates.reduce((a, poly) => a + shoelace(poly[0]) - poly.slice(1).reduce((h, r) => h + shoelace(r), 0), 0));
  check("synthetic: every band covers about 4 km x 0.5 km (within the 90 m grid cell)", areas.every((a) => near(a, 2, 0.35)), areas.map((a) => a.toFixed(2)).join(" "));
  check("synthetic: the rest of the city's boundary counts as the edge of the country", near(out.edgeKm, 12, 0.1), out.edgeKm.toFixed(2));
  check("synthetic: the label point is inside the neighbor", b.label[0] > x0 + dx && b.label[0] < x0 + dx + ex);
  check("outline of the two squares drops the common side", outline([city, nb]).reduce((a, l) => a + l.length - 1, 0) === 6);
}
const inside = (pt, rings) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > pt[1]) !== (r[j][1] > pt[1]) && pt[0] < ((r[j][0] - r[i][0]) * (pt[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
{
  const U = [[[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10], [0, 0]]]; // its centroid falls in the gap
  const pt = labelPoint(U);
  check("label point: inside a U shape whose center is outside it", inside(pt, U) && !inside([5, 5], U), pt.join(", "));
}
check("Romanian 'de' rule: 19, 20, 100, 101, 119, 120, 1 000 000", [19, 20, 100, 101, 119, 120, 1000000].map(roDe).join("|") === "| de| de||| de| de");
check("suggestions are the same every time for one code", flat(suggestions("54975", [[1, 2, 3], [4, 5], [6]])) === flat(suggestions("54975", [[1, 2, 3], [4, 5], [6]])));

// ---- Bucharest as a whole (179132): one unit made of the six sectors, from the published tables ----
{
  const csv = (p) => d3.csvParse(fs.readFileSync(`${ROOT}data/${p}`, "utf8"));
  const uat = csv("cc-by-4.0/uat.csv"), adj = csv("cc-by-4.0/adjacency.csv"), popRows = csv("cc-by-4.0/population.csv");
  const urbRows = csv("cc-by-4.0/urbanisation.csv"), status = new Map(csv("cc-by-sa-4.0/border_status.csv").map((r) => [`${r.siruta_a}|${r.siruta_b}`, r]));
  const geo = JSON.parse(fs.readFileSync(`${ROOT}app/data/uat_geo.json`, "utf8"));
  const feat = new Map(geo.features.map((f) => [f.properties.s, ringsOf(f.geometry)]));
  const byCode = new Map(uat.map((r) => [r.siruta, r]));
  const sectors = uat.filter((r) => r.siruta_parent === "179132").map((r) => r.siruta), inSet = new Set(sectors);
  // the same index as data.js neighborIndex
  const idx = new Map();
  for (const p of adj) {
    const st = status.get(`${p.siruta_a}|${p.siruta_b}`) || {};
    const rec = { ...p, border_status: st.border_status || "", geometry_changed_since_status: st.geometry_changed_since_status };
    for (const [a, b] of [[p.siruta_a, p.siruta_b], [p.siruta_b, p.siruta_a]]) { if (!idx.has(a)) idx.set(a, []); idx.get(a).push({ other: b, ...rec }); }
  }
  const all = setNeighbors(sectors, idx), nbs = all.filter((m) => m.line).sort((a, b) => b.km - a.km);
  const officialKm = adj.filter((p) => p.contact === "line" && inSet.has(p.siruta_a) !== inSet.has(p.siruta_b)).reduce((a, p) => a + +p.border_km, 0);
  const sumKm = nbs.reduce((a, m) => a + m.km, 0);
  check("Bucharest: six sectors under 179132", sectors.length === 6, sectors.join(" "));
  check("Bucharest: no sector-sector pair among its neighbors", all.every((m) => !inSet.has(m.other)));
  check("Bucharest: every neighbor is listed once", new Set(all.map((m) => m.other)).size === all.length, `${all.length}`);
  check("Bucharest: all its neighbors along a line are in Ilfov (the county step says so)", nbs.every((m) => byCode.get(m.other).county === "Ilfov"), nbs.map((m) => byCode.get(m.other).county).join(" "));
  const multi = nbs.filter((m) => m.parts > 1);
  const sumOf = (o) => adj.filter((p) => p.contact === "line" && ((p.siruta_a === o && inSet.has(p.siruta_b)) || (p.siruta_b === o && inSet.has(p.siruta_a)))).reduce((a, p) => a + +p.border_km, 0);
  check("Bucharest: a neighbor of several sectors gets the sum of its borders with them", multi.length > 0 && multi.every((m) => near(m.km, sumOf(m.other), 1e-9)),
    multi.map((m) => `${byCode.get(m.other).name} ${m.parts} sectors ${m.km.toFixed(3)} km`).join(", "));
  const pant = all.filter((m) => m.other === "179515");
  check("Bucharest: Pantelimon appears once, with 0.395 + 3.401 = 3.796 km (sectors 2 and 3)", pant.length === 1 && pant[0].parts === 2 && near(pant[0].km, 3.796, 1e-9), pant.map((m) => m.km).join());
  check("Bucharest: the neighbors add up to the official borders between the sectors and the units outside", near(sumKm, officialKm, 1e-6), `${sumKm.toFixed(3)} km, ${nbs.length} neighbors`);
  // the drawn outline: the edges of the six sectors without a pair inside the set
  const cityRings = sectors.flatMap((c) => feat.get(c)), counts = edgeCounts(cityRings);
  const segKm = (l) => l.slice(1).reduce((a, p, i) => { const q = l[i], k = Math.cos(((p[1] + q[1]) / 2) * Math.PI / 180); return a + Math.hypot((p[0] - q[0]) * k, p[1] - q[1]) * 111.32; }, 0);
  const outlineKm = outline(cityRings).reduce((a, l) => a + segKm(l), 0);
  const innerKm = [...counts].filter(([, c]) => c === 2).length;
  const built = buildRing({ cityRings, neighbors: nbs.map((m) => ({ siruta: m.other, km: m.km, rings: feat.get(m.other) })) }, d3.contours);
  const derived = built.neighbors.reduce((a, n) => a + n.derivedKm, 0);
  check("Bucharest: the inner borders of the sectors are left out of the outline", innerKm > 0 && [...counts.values()].every((c) => c <= 2), `${innerKm} inner edges`);
  check("Bucharest: the drawn borders of the neighbors add up to the outline that touches other units", near(derived, outlineKm - built.edgeKm, 1e-6) && built.edgeKm < 0.2,
    `${derived.toFixed(3)} of ${outlineKm.toFixed(3)} km drawn; edge of the country ${built.edgeKm.toFixed(3)} km`);
  check("Bucharest: every neighbor has its shared border as a line and its bands", built.neighbors.every((n) => n.lines.length && n.bandsDrawn), `${built.bandsFC.features.length} bands`);
  const pop = new Map(popRows.map((r) => [r.siruta, r.population === "" ? null : +r.population]));
  check("Bucharest: population of 179132 = 2,108,049 = the sum of the six sectors", pop.get("179132") === 2108049 && sectors.reduce((a, c) => a + pop.get(c), 0) === 2108049);
  const urb = new Map(urbRows.map((r) => [r.siruta, r]));
  check("Bucharest: the class is the one of row 179132 (1, city); the sectors stay empty", urb.get("179132").degurba === "1" && sectors.every((c) => urb.get(c).degurba === ""));
  const area = sectors.reduce((a, c) => a + +byCode.get(c).area_km2, 0);
  check("Bucharest: the area is the sum of the six sectors", near(area, 238.966, 1e-6), area.toFixed(3));
  // the nine steps, in both languages, for 179132
  const { t, setLang } = await import("../js/i18n.js").catch(() => ({}));
  if (t) {
    globalThis.document ??= { documentElement: {} };
    const fmt = (x, d) => (d === undefined ? String(x) : (+x).toFixed(d));
    const named = nbs.map((m) => ({ siruta: m.other, km: m.km, name: byCode.get(m.other).name, pop: pop.get(m.other) }));
    const ring = { name: "București", type: "x", countyName: "x", capital: true, whole: true, n: named.length, top: named[0], sharedKm: sumKm, edge: false, points: [],
      biggest: named.reduce((b, x) => (x.pop > b.pop ? x : b), named[0]), countyUnits: 6, out: named.length, year: 2026, urbYear: 2024,
      fua: { kind: "own", name: "București", units: 255, inRing: named.length, total: 32 } };
    const bad = [];
    for (const l of ["en", "ro"]) {
      setLang(l);
      for (let i = 0; i < STEPS.length; i++) {
        const s = stepText(ring, i, t, fmt), f = stepFigure(ring, i, t, fmt), all2 = `${s.title} ${s.text} ${f ? f.value + f.label : ""}`;
        if (/[{}]|undefined|NaN|null|map\.|  /.test(all2) || !s.title || !s.text) bad.push(`${l} ${i}: ${all2}`);
      }
      const c = stepText(ring, 7, t, fmt).text;
      if (!/Ilfov/.test(c) || !(l === "en" ? /at county level/.test(c) : /la nivel de județ/.test(c))) bad.push(`${l} county: ${c}`);
    }
    check("Bucharest: the nine steps of 179132 are complete in English and Romanian, and the county step says it is at county level", bad.length === 0, bad.slice(0, 2).join(" / "));
    setLang("en");
  }
  console.log(`Bucharest as a whole: ${nbs.length} neighbors along a line, ${all.length - nbs.length} at a point; shared border ${sumKm.toFixed(3)} km (official), drawn ${derived.toFixed(1)} km; longest ${byCode.get(nbs[0].other).name} ${nbs[0].km.toFixed(3)} km; ${multi.length} neighbors touch more than one sector`);
}

// ---- the label points of the names layer: one per unit, inside it ----
{
  const geo = JSON.parse(fs.readFileSync(`${ROOT}app/data/uat_geo.json`, "utf8")), lbl = JSON.parse(fs.readFileSync(`${ROOT}app/data/uat_labels.json`, "utf8"));
  const rings = new Map(geo.features.map((f) => [f.properties.s, ringsOf(f.geometry)]));
  const sectors = ["179141", "179150", "179169", "179178", "179187", "179196"];
  const out = lbl.features.filter((f) => !inside(f.geometry.coordinates, f.properties.s === "179132" ? sectors.flatMap((c) => rings.get(c)) : rings.get(f.properties.s)));
  check("label points: 3,186 units plus Bucharest as a whole, each inside its unit, with a name and a rank", lbl.features.length === 3187 && !out.length && new Set(lbl.features.map((f) => f.properties.s)).size === 3187
    && lbl.features.every((f) => f.properties.n && f.properties.r >= 0 && f.properties.r <= 4), `${lbl.features.length} points, ${out.length} outside`);
}

// ---- every unit ----
if (process.argv.includes("--all")) {
  const geo = JSON.parse(fs.readFileSync(`${ROOT}app/data/uat_geo.json`, "utf8"));
  const csv = (p) => d3.csvParse(fs.readFileSync(`${ROOT}data/cc-by-4.0/${p}`, "utf8"));
  const uat = csv("uat.csv"), adj = csv("adjacency.csv"), pop = new Map(csv("population.csv").map((r) => [r.siruta, +r.population]));
  const urb = new Map(csv("urbanisation.csv").map((r) => [r.siruta, r])), fuaUnits = new Map();
  for (const r of urb.values()) if (r.fua_id) fuaUnits.set(r.fua_id, (fuaUnits.get(r.fua_id) || 0) + 1);
  const feat = new Map(geo.features.map((f) => [f.properties.s, ringsOf(f.geometry)]));
  const byCode = new Map(uat.map((r) => [r.siruta, r]));
  const idx = new Map();
  for (const p of adj) for (const [a, b] of [[p.siruta_a, p.siruta_b], [p.siruta_b, p.siruta_a]]) { if (!idx.has(a)) idx.set(a, []); idx.get(a).push({ other: b, line: p.contact === "line", km: +p.border_km }); }
  const { t, setLang } = await import("../js/i18n.js").catch(() => ({}));
  const sectors = uat.filter((r) => r.siruta_parent === "179132").map((r) => r.siruta);
  const fmt = (x, d) => (d === undefined ? String(x) : (+x).toFixed(d));
  const stat = { fua: { own: 0, member: 0, sector: 0, none: 0 }, built: 0, noLine: 0, noBand: 0, nan: 0, ms: [], bands: 0, edge: 0, pairs: new Set(), texts: 0, badText: [] };
  const run = (code, codes) => {
    const inside = new Set(codes), merged = new Map();
    for (const c of codes) for (const nb of idx.get(c) || []) if (!inside.has(nb.other) && nb.line) merged.set(nb.other, (merged.get(nb.other) || 0) + nb.km);
    const nbs = [...merged].map(([siruta, km]) => ({ siruta, km, rings: feat.get(siruta) })).sort((a, b) => b.km - a.km);
    const out = buildRing({ cityRings: codes.flatMap((c) => feat.get(c)), neighbors: nbs }, d3.contours);
    stat.built++; stat.ms.push(out.ms); stat.bands += out.bandsFC.features.length;
    if (out.edgeKm > 0.2) stat.edge++;
    for (const nb of out.neighbors) {
      if (!nb.lines.length) stat.noLine++;
      if (!nb.bandsDrawn) stat.noBand++;
      if (![nb.label[0], nb.label[1], nb.derivedKm].every(Number.isFinite)) stat.nan++;
      if (codes.length === 1) stat.pairs.add(+code < +nb.siruta ? `${code}|${nb.siruta}` : `${nb.siruta}|${code}`);
    }
    for (const f of out.bandsFC.features) for (const poly of f.geometry.coordinates) for (const ring of poly) for (const p of ring) if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) stat.nan++;
    if (![...out.bounds.flat(), out.edgeKm].every(Number.isFinite)) stat.nan++;
    // the sentences of the nine steps, in both languages, have no hole and no leftover placeholder
    if (t) {
      const row = byCode.get(codes[0]), named = nbs.map((x) => ({ ...x, name: byCode.get(x.siruta).name, pop: pop.get(x.siruta) }));
      const ring = { name: codes.length > 1 ? "București" : row.name, type: "x", countyName: row.county, capital: row.county_code === "40", whole: codes.length > 1,
        n: named.length, top: named[0], sharedKm: named.reduce((a, x) => a + x.km, 0), edge: out.edgeKm > 0.2, points: [],
        biggest: named.reduce((b, x) => (x.pop > b.pop ? x : b), named[0]), countyUnits: uat.filter((r) => r.county_code === row.county_code).length,
        out: named.filter((x) => byCode.get(x.siruta).county_code !== row.county_code).length, year: 2026, urbYear: 2024 };
      // the same rule as the view: own row, or the row of Bucharest as a whole for the capital and its sectors
      const own = urb.get(code), ur = own.fua_id ? own : ring.capital ? urb.get("179132") : own, capitalArea = ur.fua_id === urb.get("179132").fua_id;
      ring.fua = ur.fua_id
        ? { kind: ring.whole || (ur === own && !!own.city_id && own.fua_name === row.name) ? "own" : ur === own ? "member" : "sector", name: ur.fua_name, units: fuaUnits.get(ur.fua_id),
          inRing: named.filter((x) => urb.get(x.siruta).fua_id === ur.fua_id || (capitalArea && sectors.includes(x.siruta))).length, total: fuaUnits.size }
        : { kind: "none", total: fuaUnits.size };
      stat.fua[ring.fua.kind]++;
      for (const l of ["en", "ro"]) {
        setLang(l);
        for (let i = 0; i < STEPS.length; i++) {
          const s = stepText(ring, i, t, fmt), f = stepFigure(ring, i, t, fmt);
          stat.texts++;
          if (/[{}]|undefined|NaN|null|map\.s\.|  /.test(`${s.title} ${s.text} ${f ? f.value + f.label : ""}`) || !s.title || !s.text) stat.badText.push(`${code} ${l} ${i}: ${s.title} ${s.text}`);
        }
      }
    }
  };
  globalThis.document ??= { documentElement: {} }; // i18n.js sets the page language
  for (const r of uat) run(r.siruta, [r.siruta]);
  const lines = new Set(adj.filter((p) => p.contact === "line").map((p) => `${p.siruta_a}|${p.siruta_b}`));
  const same = lines.size === stat.pairs.size && [...lines].every((k) => stat.pairs.has(k));
  run("179132", sectors);
  stat.ms.sort((a, b) => a - b);
  const outsideLabel = uat.filter((r) => !inside(labelPoint(feat.get(r.siruta)), feat.get(r.siruta))).map((r) => r.siruta);
  check("the name point of every unit is inside the unit (3,186 units)", outsideLabel.length === 0, outsideLabel.slice(0, 5).join(" "));
  check("the ring was built for all 3,186 units and for Bucharest as six sectors", stat.built === 3187, `${stat.built}`);
  check("the pairs lit by the map are exactly the line pairs of adjacency.csv", same, `${stat.pairs.size.toLocaleString("en-US")} of ${lines.size.toLocaleString("en-US")}`);
  check("every neighbor has its shared border as a line", stat.noLine === 0, `${stat.noLine}`);
  check("every neighbor has at least one band", stat.noBand === 0, `${stat.noBand}`);
  check("no NaN in bands, labels or bounds", stat.nan === 0, `${stat.nan}`);
  check("functional urban area: 32 centers (31 UATs and Bucharest), 1,368 other members, 6 sectors, the rest in none",
    stat.fua.own === 32 && stat.fua.member === 1368 && stat.fua.sector === 6 && stat.fua.none === 3187 - 32 - 1368 - 6, JSON.stringify(stat.fua));
  check("every step sentence is complete, in English and Romanian", stat.badText.length === 0, `${stat.texts.toLocaleString("en-US")} sentences ${stat.badText.slice(0, 3).join(" / ")}`);
  console.log(`buildRing in node: median ${stat.ms[stat.ms.length >> 1]} ms, p95 ${stat.ms[Math.floor(stat.ms.length * 0.95)]} ms, max ${stat.ms.at(-1)} ms; ${(stat.bands / stat.built).toFixed(0)} bands per ring on average; ${stat.edge} units on the edge of the country`);
}
console.log(`${n} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
