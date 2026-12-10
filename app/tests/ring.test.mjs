// Pure checks of the home map logic (no browser, no dependencies beyond the vendored D3):
//   node app/tests/ring.test.mjs          timing, bands on a synthetic square, texts
//   node app/tests/ring.test.mjs --all    also builds the ring of all 3,186 units and of Bucharest as six sectors
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildRing, ringsOf, outline, labelPoint, stateAt, progressAt, lineUpTo, suggestions, STEPS, BAND_M } from "../js/ring/ring.js";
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
