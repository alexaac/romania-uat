// Label points of the home map: one point per unit, inside it, for the names layer (app/data/uat_labels.json).
// Run from the repository root after build_app_data.py:  node app/scripts/build_label_points.mjs
//
// Inputs (read only): app/data/uat_geo.json (the simplified polygons the map draws), data/cc-by-4.0/uat.csv (names,
// types) and data/cc-by-4.0/population.csv. Output: app/data/uat_labels.json, a GeoJSON FeatureCollection of points
// with s (SIRUTA), n (name), r (rank: 0 Bucharest, 1 county seat municipality, 2 other municipality, 3 town or
// sector, 4 commune) and p (population, 0 when empty). Bucharest as a whole (179132) gets a point of its own, inside
// the union of the six sectors. Derived from ANCPI, SIRUTA and INS only, so CC BY 4.0.
//
// Method: the pole of inaccessibility (the inside point farthest from the boundary), found by the grid search with a
// priority queue described by Garcia-Castellanos and Lombardo (2007) and popularized as "polylabel"; written here
// from the description, in a local metric plane, to 20 m. A centroid can fall outside a bent unit; this point cannot.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ringsOf, edgeCounts } from "../js/ring/ring.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PRECISION_M = 20;
const RANK = { 1: 1, 4: 2, 2: 3, 6: 3, 3: 4 };

const parseCsv = (text) => {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => {
    const out = [], re = /("([^"]|"")*"|[^,]*)(,|$)/g;
    let m;
    while ((m = re.exec(l)) && out.length < cols.length) out.push(m[1].startsWith('"') ? m[1].slice(1, -1).replace(/""/g, '"') : m[1]);
    return Object.fromEntries(cols.map((c, i) => [c, out[i]]));
  });
};

// rings: every ring of the shape (holes included, even-odd inside test); segs: the boundary that counts for the
// distance (for a set of units, only its outline).
function pole(rings, segs) {
  let lat0 = 0, n = 0;
  for (const r of rings) for (const p of r) { lat0 += p[1]; n++; }
  lat0 /= n;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const R = rings.map((r) => r.map((p) => [p[0] * kx, p[1] * ky]));
  const S = segs.map(([a, b]) => [a[0] * kx, a[1] * ky, b[0] * kx, b[1] * ky]);
  const inside = (x, y) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const dist = (x, y) => {
    let best = Infinity;
    for (const [ax, ay, bx, by] of S) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      best = Math.min(best, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
    }
    return (inside(x, y) ? 1 : -1) * Math.sqrt(best);
  };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of R) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const size = Math.min(x1 - x0, y1 - y0);
  const cell = (x, y, h) => { const d = dist(x, y); return { x, y, h, d, max: d + h * Math.SQRT2 }; };
  const queue = [];
  for (let x = x0; x < x1; x += size) for (let y = y0; y < y1; y += size) queue.push(cell(x + size / 2, y + size / 2, size / 2));
  // start from the inside vertex-free guess: the center of the bounding box, and the best grid cell
  let best = cell((x0 + x1) / 2, (y0 + y1) / 2, 0);
  for (const c of queue) if (c.d > best.d) best = c;
  while (queue.length) {
    let k = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].max > queue[k].max) k = i;
    const c = queue[k]; queue[k] = queue[queue.length - 1]; queue.pop();
    if (c.d > best.d) best = c;
    if (c.max - best.d <= PRECISION_M) continue;
    const h = c.h / 2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) queue.push(cell(c.x + sx * h, c.y + sy * h, h));
  }
  return [+(best.x / kx).toFixed(5), +(best.y / ky).toFixed(5)];
}
const segsOf = (rings) => rings.flatMap((r) => r.slice(1).map((p, i) => [r[i], p]));

const geo = JSON.parse(fs.readFileSync(`${ROOT}app/data/uat_geo.json`, "utf8"));
const uat = parseCsv(fs.readFileSync(`${ROOT}data/cc-by-4.0/uat.csv`, "utf8"));
const pop = new Map(parseCsv(fs.readFileSync(`${ROOT}data/cc-by-4.0/population.csv`, "utf8")).map((r) => [r.siruta, r.population === "" ? 0 : +r.population]));
const feat = new Map(geo.features.map((f) => [f.properties.s, f.geometry]));
const features = [];
for (const r of uat) {
  const g = feat.get(r.siruta);
  if (!g) throw new Error(`no polygon for ${r.siruta}`);
  // the largest part of a unit with exclaves carries its name
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const area = (ring) => Math.abs(ring.reduce((a, p, i) => a + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0));
  const big = polys.reduce((b, p) => (area(p[0]) > area(b[0]) ? p : b));
  features.push({ s: r.siruta, n: r.name, r: RANK[r.tip_siruta], p: pop.get(r.siruta) ?? 0, at: pole(big, segsOf(big)) });
}
// Bucharest as a whole: inside the six sectors, as far as possible from their common outline (not from the lines
// between them)
const sectors = uat.filter((r) => r.siruta_parent === "179132").map((r) => r.siruta);
const bRings = sectors.flatMap((c) => ringsOf(feat.get(c)));
const counts = edgeCounts(bRings), key = (a, b) => (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`);
features.push({ s: "179132", n: "București", r: 0, p: pop.get("179132"), at: pole(bRings, segsOf(bRings).filter(([a, b]) => counts.get(key(a, b)) === 1)) });
const out = { type: "FeatureCollection", features: features.map((f) => ({ type: "Feature", properties: { s: f.s, n: f.n, r: f.r, p: f.p }, geometry: { type: "Point", coordinates: f.at } })) };
fs.writeFileSync(`${ROOT}app/data/uat_labels.json`, JSON.stringify(out));
console.log(`${out.features.length} label points written to app/data/uat_labels.json`);
