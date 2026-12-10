// The ring of a city: its shared borders, the 500 m bands of every neighbor and the timing of the story steps.
// Pure functions, no DOM and no globals, so the same file runs in the page, in the worker and in the tests
// (app/tests/ring.test.mjs).
//
// Provenance: the timing model (delay, groups, stagger, rise), borderAlpha / bandAlpha (a neighbor lights from the
// shared border, band by band), lineUpTo (the marker that walks the border) and the 500 m bands are ported from the
// author's own map story "Around Cluj-Napoca" (30 Day Map Challenge 2026, day 7; files ring-reveal.ts and
// ring_study.py, same author), published here under the Apache-2.0 license of this repository.
// New here: the shared borders are derived from the coverage-simplified polygons (neighbors have identical edges)
// and the bands are computed on a local grid (distance to the shared border) and contoured with d3.contours.

export const BAND_M = 500;
export const ringsOf = (g) => (g.type === "Polygon" ? g.coordinates : g.coordinates.flat());
const key = (a, b) => (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`);

// How many times each edge is used by a set of rings: 1 = on the outside of the set, 2 = between two of its units.
export function edgeCounts(rings) {
  const m = new Map();
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    if (r[i - 1][0] === r[i][0] && r[i - 1][1] === r[i][1]) continue;
    const k = key(r[i - 1], r[i]);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}
// The runs of consecutive edges of the rings that pass the test, as lines.
function runs(rings, test) {
  const lines = [];
  for (const r of rings) {
    let cur = null;
    for (let i = 1; i < r.length; i++) {
      if (test(key(r[i - 1], r[i]))) { if (!cur) { cur = [r[i - 1]]; lines.push(cur); } cur.push(r[i]); } else cur = null;
    }
  }
  return lines;
}
// The outline of a set of units (a county, Bucharest as six sectors): their edges that have no pair inside the set.
export function outline(rings) {
  const c = edgeCounts(rings);
  return runs(rings, (k) => c.get(k) === 1);
}
// The neighbors of a set of units taken as one (Bucharest as a whole: its six sectors): every unit outside the set
// that touches one of them, listed once, with its border lengths along the units of the set added up. Pairs inside
// the set (sector with sector) are never counted. A single unit is a set of one.
// idx: siruta -> [{ other, contact, border_km, via_exclave, border_status, geometry_changed_since_status }]
export function setNeighbors(codes, idx) {
  const inside = new Set(codes), merged = new Map();
  for (const c of codes) for (const n of idx.get(c) || []) {
    if (inside.has(n.other)) continue;
    const m = merged.get(n.other) || { other: n.other, km: 0, line: false, exclave: true, status: new Set(), changed: false, parts: 0 };
    if (n.contact === "line") { m.km += +n.border_km; m.parts++; }
    m.line ||= n.contact === "line"; m.exclave &&= !!+n.via_exclave;
    if (n.border_status) m.status.add(n.border_status);
    m.changed ||= !!n.geometry_changed_since_status && n.geometry_changed_since_status !== "0";
    merged.set(n.other, m);
  }
  return [...merged.values()];
}
// A point for the name of a unit, always inside it: the middle of the widest stretch of the unit along the
// horizontal line through the center of its largest ring (rings: every ring of the unit, holes included).
export function labelPoint(rings) {
  const area = (r) => Math.abs(r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0));
  const big = rings.reduce((b, r) => (area(r) > area(b) ? r : b), rings[0]);
  let y0 = Infinity, y1 = -Infinity;
  for (const p of big) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  let best = null;
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7]) {
    const y = y0 + (y1 - y0) * f, xs = [];
    for (const r of rings) for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) if (!best || xs[k + 1] - xs[k] > best.w) best = { w: xs[k + 1] - xs[k], at: [(xs[k] + xs[k + 1]) / 2, y] };
    if (best) break;
  }
  return best ? best.at : big[0];
}
const lineKm = (line) => {
  let s = 0;
  for (let i = 1; i < line.length; i++) {
    const k = Math.cos(((line[i][1] + line[i - 1][1]) / 2) * Math.PI / 180);
    s += Math.hypot((line[i][0] - line[i - 1][0]) * k, line[i][1] - line[i - 1][1]) * 111.32;
  }
  return s;
};

// input: { cityRings: [ring], neighbors: [{ siruta, km, rings: [ring] }] }, rings in EPSG:4326 [lon, lat].
// contours: d3.contours (passed in, so this file needs no global). Neighbors keep the order they come in.
export function buildRing(input, contours) {
  const t0 = performance.now();
  const cityCount = edgeCounts(input.cityRings);
  const outer = (k) => cityCount.get(k) === 1;
  // local metric plane around the city
  let cx = 0, cy = 0, cn = 0;
  let cb = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of input.cityRings) for (const p of r) {
    cx += p[0]; cy += p[1]; cn++;
    cb = [Math.min(cb[0], p[0]), Math.min(cb[1], p[1]), Math.max(cb[2], p[0]), Math.max(cb[3], p[1])];
  }
  const lon0 = cx / cn, lat0 = cy / cn, kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const P = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * ky], L = (x, y) => [x / kx + lon0, y / ky + lat0];
  const shared = new Set();
  const neighbors = input.neighbors.map((n) => {
    // the shared border: the neighbor's edges that are also on the outside of the city (identical after the
    // coverage simplification)
    const lines = runs(n.rings, (k) => { if (!outer(k)) return false; shared.add(k); return true; });
    return { siruta: n.siruta, km: n.km, rings: n.rings, lines, derivedKm: lines.reduce((a, l) => a + lineKm(l), 0) };
  });
  // the part of the city's boundary that no neighbor shares: the edge of the country
  const edgeLines = runs(input.cityRings, (k) => outer(k) && !shared.has(k));
  const edgeKm = edgeLines.reduce((a, l) => a + lineKm(l), 0);
  // grid over the neighbors
  let bx = [Infinity, Infinity, -Infinity, -Infinity];
  for (const n of neighbors) for (const r of n.rings) for (const p of r) {
    const [x, y] = P(p);
    bx = [Math.min(bx[0], x), Math.min(bx[1], y), Math.max(bx[2], x), Math.max(bx[3], y)];
  }
  if (!neighbors.length) { const a = P([cb[0], cb[1]]), b = P([cb[2], cb[3]]); bx = [a[0], a[1], b[0], b[1]]; }
  const cell = Math.max(90, Math.max(bx[2] - bx[0], bx[3] - bx[1]) / 380);
  const x0 = bx[0] - 2 * cell, yTop = bx[3] + 2 * cell;
  const W = Math.ceil((bx[2] - bx[0]) / cell) + 4, H = Math.ceil((bx[3] - bx[1]) / cell) + 4;
  const owner = new Int16Array(W * H).fill(-1), dist = new Float32Array(W * H).fill(Infinity);
  const sub = [];
  neighbors.forEach((n, ni) => {
    const rings = n.rings.map((r) => r.map(P));
    let i0 = W, i1 = 0, j0 = H, j1 = 0;
    for (let j = 0; j < H; j++) { // scanline fill, even-odd over all rings (holes, exclaves)
      const y = yTop - (j + 0.5) * cell, xs = [];
      for (const r of rings) for (let k = 1; k < r.length; k++) {
        const [ax, ay] = r[k - 1], [bx2, by] = r[k];
        if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx2 - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), b = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
        for (let i = a; i <= b; i++) owner[j * W + i] = ni;
        if (a <= b) { i0 = Math.min(i0, a); i1 = Math.max(i1, b); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      }
    }
    const segs = [];
    for (const l of n.lines) for (let k = 1; k < l.length; k++) segs.push([...P(l[k - 1]), ...P(l[k])]);
    let maxD = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * W + i;
      if (owner[c] !== ni) continue;
      const px = x0 + (i + 0.5) * cell, py = yTop - (j + 0.5) * cell;
      let best = Infinity;
      for (const [ax, ay, bx2, by] of segs) {
        const dx = bx2 - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
        const ex = ax + t * dx - px, ey = ay + t * dy - py, d2 = ex * ex + ey * ey;
        if (d2 < best) best = d2;
      }
      dist[c] = Math.sqrt(best);
      if (dist[c] > maxD && dist[c] < Infinity) maxD = dist[c];
    }
    sub.push({ i0: Math.max(0, i0 - 1), i1: Math.min(W - 1, Math.max(i1, i0) + 1), j0: Math.max(0, j0 - 1), j1: Math.min(H - 1, Math.max(j1, j0) + 1), maxD, empty: i0 > i1 });
  });
  // bands: band k of neighbor ni = its cells with k * 500 m <= distance < (k + 1) * 500 m, contoured on the field
  const bands = [];
  neighbors.forEach((n, ni) => {
    const s = sub[ni], w = s.i1 - s.i0 + 1, h = s.j1 - s.j0 + 1, nb = Math.max(1, Math.ceil(s.maxD / BAND_M));
    let made = 0;
    if (!s.empty) {
      const v = new Float64Array(w * h);
      for (let k = 0; k < nb; k++) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const c = (j + s.j0) * W + (i + s.i0);
          v[j * w + i] = owner[c] === ni ? Math.min(dist[c] - k * BAND_M + 1, (k + 1) * BAND_M - dist[c]) : -BAND_M;
        }
        const [mp] = contours().size([w, h]).thresholds([0])(v);
        if (!mp.coordinates.length) continue;
        const coords = mp.coordinates.map((poly) => poly.map((ring) => ring.map(([gx, gy]) => L(x0 + (gx + s.i0) * cell, yTop - (gy + s.j0) * cell))));
        bands.push({ type: "Feature", properties: { fid: ni * 1000 + k, b: k }, geometry: { type: "MultiPolygon", coordinates: coords } });
        made++;
      }
    }
    n.bands = nb;
    n.bandsDrawn = made;
    // label point: the neighbor's own cell nearest to the mean of its cells (always inside it)
    let sx = 0, sy = 0, sn = 0;
    for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) if (owner[j * W + i] === ni) { sx += i; sy += j; sn++; }
    if (sn) {
      let bi = 0, bj = 0, bd = Infinity;
      for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) if (owner[j * W + i] === ni) {
        const d = (i - sx / sn) ** 2 + (j - sy / sn) ** 2;
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
      n.label = L(x0 + (bi + 0.5) * cell, yTop - (bj + 0.5) * cell);
    } else n.label = n.rings[0][0];
  });
  const b0 = L(bx[0], bx[1]), b1 = L(bx[2], bx[3]);
  return {
    neighbors: neighbors.map((n) => ({ siruta: n.siruta, km: n.km, lines: n.lines, derivedKm: n.derivedKm, bands: n.bands, bandsDrawn: n.bandsDrawn, label: n.label })),
    bandsFC: { type: "FeatureCollection", features: bands },
    bordersFC: { type: "FeatureCollection", features: neighbors.map((n, ni) => ({ type: "Feature", properties: { fid: ni, km: n.km }, geometry: { type: "MultiLineString", coordinates: n.lines } })) },
    bounds: [[Math.min(b0[0], cb[0]), Math.min(b0[1], cb[1])], [Math.max(b1[0], cb[2]), Math.max(b1[1], cb[3])]],
    center: [lon0, lat0], edgeKm, edgeLines, ms: Math.round(performance.now() - t0), cells: W * H,
  };
}

// ---------- timing ----------
const clamp = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const borderAlpha = (p) => smooth(p / 0.2);
export const bandAlpha = (p, k, n) => smooth(((p - 0.1) / 0.9) * (n + 1) - k);

// The nine steps of this edition. Neighbors are indexed by shared border, longest first (index 0 = "top").
// Durations and the reveal parameters of steps 1 to 3 are the ones of the original story.
export const STEPS = [
  { id: "city", duration: 3.5, none: true, city: [0.3, 1.5], camera: "ring" },
  { id: "border", duration: 6, focus: true, delay: 2.4, rise: 2.6, trace: [0.3, 2.4], figure: "top", camera: "ring" },
  { id: "neighbors", duration: 7, lit: [0], groups: 3, delay: 1.0, stagger: 1.4, rise: 1.8, borders: true, figure: "shared", camera: "ring" },
  { id: "end", duration: 9, all: true, borders: true, figure: "shared", chart: "bars", camera: "ring" },
  { id: "side", duration: 9, all: true, borders: true, chart: "multiples", camera: "ring" },
  { id: "fua", duration: 7, all: true, borders: true, fua: [0.4, 2.2], figure: "fua", camera: "fua" },
  { id: "summary", duration: 6, all: true, borders: true, hl: [0.3, 1.2], figure: "n", camera: "ring" },
  { id: "county", duration: 6, all: true, borders: true, dim: [1, 0.55], county: [0.4, 2.2], figure: "county", camera: "county" },
  { id: "any", duration: 4, all: true, borders: true, dim: [0.55, 0.3], countyOut: 1.2, camera: "country" },
];

// How far each neighbor is into its reveal (0 to 1) at second `into` of the step.
export function progressAt(step, into, count) {
  const rest = [];
  for (let k = 0; k < count; k++) if (!(step.lit || []).includes(k)) rest.push(k);
  return Array.from({ length: count }, (_, i) => {
    if (step.none) return 0;
    if (step.all || (step.lit && step.lit.includes(i))) return 1;
    if (step.focus) return i === 0 ? clamp((into - step.delay) / step.rise) : 0;
    const r = rest.indexOf(i), g = step.groups;
    const t0 = step.delay + (g ? Math.floor((r * g) / Math.max(1, rest.length)) : r) * step.stagger;
    return clamp((into - t0) / step.rise);
  });
}
const span = (range, t) => (range ? smooth((t - range[0]) / (range[1] - range[0])) : 0);

// The whole state of the map at second t of a step, as plain numbers: entering a step directly (t = duration) gives
// exactly the frame Play ends on. bandsPer: the number of bands of each neighbor.
// whole = true lights each neighbor at once instead of band by band (the slow-device mode).
export function stateAt(step, t, bandsPer, whole = false) {
  const tt = Math.min(Math.max(t, 0), step.duration);
  const prog = progressAt(step, tt, bandsPer.length);
  const dim = step.dim ? step.dim[0] + (step.dim[1] - step.dim[0]) * smooth(tt / 1.5) : 1;
  const traceShare = step.trace ? clamp((tt - step.trace[0]) / (step.trace[1] - step.trace[0])) : null;
  return {
    city: step.city ? span(step.city, tt) : 1,
    nb: prog.map((p) => smooth(p) * dim),
    bands: prog.map((p, i) => Array.from({ length: bandsPer[i] }, (_, k) => (whole ? smooth(p) : bandAlpha(p, k, bandsPer[i])) * dim)),
    borders: prog.map((p, i) => {
      if (step.trace && i === 0) return traceShare >= 1 ? 1 : 0;
      return (step.borders || (step.focus && i === 0) ? borderAlpha(p) : 0) * (step.dim ? Math.max(dim, 0.6) : 1);
    }),
    trace: traceShare !== null && traceShare > 0 && traceShare < 1 ? traceShare : null,
    hl: span(step.hl, tt),
    fua: span(step.fua, tt),
    county: step.county ? span(step.county, tt) : step.countyOut ? 1 - smooth(tt / step.countyOut) : 0,
  };
}

// The longest of the lines, up to a share of its length (the marker that walks the shared border).
export function lineUpTo(lines, share) {
  const line = lines.reduce((b, l) => (l.length > b.length ? l : b), []);
  if (line.length < 2) return [];
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const seg = line.slice(1).map((p, i) => Math.hypot((p[0] - line[i][0]) * k, p[1] - line[i][1]));
  let left = clamp(share) * seg.reduce((a, b) => a + b, 0);
  const out = [line[0]];
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const t = seg[i] ? left / seg[i] : 0;
      if (t > 0) out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]);
      return out;
    }
    left -= seg[i];
    out.push(line[i + 1]);
  }
  return out;
}

// Three other units to try, chosen from the code alone, so the last step is the same every time it is opened.
export function suggestions(code, pools) {
  let h = 2166136261;
  for (const ch of String(code)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pools.map((pool, i) => {
    if (!pool.length) return null;
    h = Math.imul(h ^ (i + 1), 16777619) >>> 0;
    return pool[h % pool.length];
  }).filter(Boolean);
}
