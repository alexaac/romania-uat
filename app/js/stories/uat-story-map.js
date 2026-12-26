// The map under a MapTheClouds Map Story of this repository (stories/*.story.json, format @orizont3d/maplibre-story v1).
// One builder for story.html, in its Story and Video and for a video tool (?capture=1): the same layers, so the web
// story and the clip show the same map.
// Layers the stories can name in their steps:
//   st-1500, st-2500, st-3000   communes below each line, one layer per line (stacked; a step fades one in or out)
//   st-sel-casing, st-sel-line   the white casing and the outline of the story's example unit ("x-uat".example), drawn along its length
//   st-nb-labels                 its same-county neighbors, name and population, with "d" = km from the example
// No layer is added or removed after load: a step only changes visibility, opacity, filter (and the motions, paint).
import { adjacency, csv, geo, labelPoints } from "../data.js";
import { addFrame } from "../layers/frame.js";
import { COLORS, circleRadiusExpr, dotExpr, dotStrokeExpr, kindOf } from "../layers/threshold-style.js";
import { foldCredits } from "../map-credits.js";

export const ROMANIA = [[20.2, 43.6], [29.8, 48.3]];
const SERIF = ["Georgia", "Noto Serif", "serif"];
const nf = (lang) => new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US");

// km between two [lng, lat] points (haversine)
function km(a, b) {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Builds the map in `container` and resolves once its layers exist (after "load").
 * options: lang ("en" | "ro"), interactive (false when a video is made), example (a commune's SIRUTA, for a template
 * story). The map's buttons are the story page's (zoom, the whole map, the north), not this map's.
 */
export async function buildStoryMap(container, story, { lang = "en", interactive = true, example = null } = {}) {
  const [g, rows, lbl, adj] = await Promise.all([geo(), csv("cc-by-4.0/reform_package.csv"), labelPoints(), adjacency()]);
  // the inputs are checked before anything is drawn: a table with a row missing or too many stops the story with its
  // message (story.html), rather than a map with wrong counts
  if (rows.length !== g.features.length) throw new Error(`reform_package.csv has ${rows.length} rows, expected ${g.features.length} (one per unit)`);
  const R = new Map(rows.map((r) => [String(r.siruta), r]));
  const ex = String(example ?? story["x-uat"]?.example ?? "");
  const exCounty = R.get(ex)?.county ?? null;
  // groups: communes below 1,500 that touch each other in the same county ; the rest are alone
  const belowSet = new Set(rows.filter((r) => String(r.threshold_applies) === "1" && String(r.below_1500_domicile) === "1").map((r) => String(r.siruta)));
  const gAdj = new Map([...belowSet].map((x) => [x, []]));
  for (const a of adj) { const x = String(a.siruta_a), y = String(a.siruta_b); if (String(a.same_county) === "1" && belowSet.has(x) && belowSet.has(y)) { gAdj.get(x).push(y); gAdj.get(y).push(x); } }
  const seen = new Set(), groups = [];
  for (const x of belowSet) { if (seen.has(x)) continue; const c = [], st = [x]; while (st.length) { const u = st.pop(); if (seen.has(u)) continue; seen.add(u); c.push(u); st.push(...gAdj.get(u)); } groups.push(c); }
  const aloneSet = new Set(groups.filter((c) => c.length === 1).flat());
  const otherNb = adj.filter((a) => (String(a.siruta_a) === ex || String(a.siruta_b) === ex) && String(a.same_county) === "0").length;
  // the kind of each unit for each line, as properties: k1500, k2500, k3000 (0 not assessed, 1 at or above, 2 below)
  const data = { type: "FeatureCollection", features: g.features.map((f) => {
    const r = R.get(String(f.properties.s));
    return { type: "Feature", geometry: f.geometry, properties: { s: f.properties.s,
      k1500: r ? kindOf(r, 1500) : 0, k2500: r ? kindOf(r, 2500) : 0, k3000: r ? kindOf(r, 3000) : 0,
      alone: aloneSet.has(String(f.properties.s)) ? 1 : 0, out: exCounty && r?.county !== exCounty ? 1 : 0 } };
  }) };
  const at = new Map(lbl.features.map((f) => [String(f.properties.s), f]));
  const exPt = at.get(ex)?.geometry.coordinates;
  const nbs = ex ? String(R.get(ex)?.neighbours_same_county ?? "").split(";").filter(Boolean) : [];
  const nbLabels = { type: "FeatureCollection", features: exPt ? nbs.map((s) => {
    const f = at.get(s), r = R.get(s);
    if (!f || !r) return null;
    return { type: "Feature", geometry: f.geometry, properties: { s, label: `${r.name} ${nf(lang).format(+r.pop_domicile_2026)}`, d: km(exPt, f.geometry.coordinates) } };
  }).filter(Boolean) : [] };
  // the population circles: every unit at its label point, area proportional to population
  const circles = { type: "FeatureCollection", features: lbl.features.map((f) => { const r = R.get(String(f.properties.s));
    return r && +r.pop_domicile_2026 > 0 ? { type: "Feature", geometry: f.geometry, properties: { p: +r.pop_domicile_2026, k: kindOf(r, 1500), out: exCounty && r.county !== exCounty ? 1 : 0 } } : null; }).filter(Boolean) };
  const exFeat = g.features.find((f) => String(f.properties.s) === ex);
  const exLine = { type: "FeatureCollection", features: exFeat ? [exFeat] : [] };

  const map = new maplibregl.Map({
    container, interactive,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": COLORS.bg } }] },
    bounds: ROMANIA, fitBoundsOptions: { padding: 24 }, maxBounds: [[13.5, 39.5], [36.5, 52.0]],
    attributionControl: { compact: true, customAttribution: "ANCPI (2026-07-09), INS, Natural Earth; relief: Terrain Tiles (AWS): ETOPO1, GMTED2010, SRTM, EU-DEM (Copernicus, EU-funded)" },
    canvasContextAttributes: { preserveDrawingBuffer: !interactive },
  });
  // listened for at once: the style is inline, so "load" can come before the code below is ready
  const loaded = new Promise((res) => (map.loaded() ? res() : map.once("load", res)));
  await loaded;
  foldCredits(container);

  map.addSource("uat", { type: "geojson", data });
  map.addSource("st-ex", { type: "geojson", data: exLine, lineMetrics: true });
  map.addSource("st-nb", { type: "geojson", data: nbLabels });
  // the base: every unit in its "1,500" colors; the 2,500 and 3,000 layers paint only their extra "below" units
  const fill = (k) => ["match", ["get", k], 2, COLORS.below, 1, COLORS.above, COLORS.na];
  map.addLayer({ id: "uat-fill", type: "fill", source: "uat", paint: { "fill-color": COLORS.na, "fill-antialias": false } });
  map.addLayer({ id: "st-1500", type: "fill", source: "uat", paint: { "fill-color": fill("k1500"), "fill-antialias": false } });
  map.addLayer({ id: "st-2500", type: "fill", source: "uat", filter: ["==", ["get", "k2500"], 2], paint: { "fill-color": COLORS.below, "fill-opacity": 0, "fill-antialias": false } });
  map.addLayer({ id: "st-3000", type: "fill", source: "uat", filter: ["==", ["get", "k3000"], 2], paint: { "fill-color": COLORS.below, "fill-opacity": 0, "fill-antialias": false } });
  map.addSource("st-pop", { type: "geojson", data: circles });
  // the communes below 1,500 with no such neighbor in the county, in green
  map.addLayer({ id: "st-alone", type: "fill", source: "uat", filter: ["==", ["get", "alone"], 1], paint: { "fill-color": COLORS.alone, "fill-opacity": 0, "fill-antialias": false } });
  // the rest of the country dimmed when the story is in one county
  map.addLayer({ id: "st-dim", type: "fill", source: "uat", filter: ["==", ["get", "out"], 1], paint: { "fill-color": "#f6f6f8", "fill-opacity": 0, "fill-antialias": false } });
  // areas off (the step about people): one flat fill over the classes, so only the circles carry the data
  map.addLayer({ id: "st-plain", type: "fill", source: "uat", paint: { "fill-color": COLORS.fill, "fill-opacity": 0, "fill-antialias": false } });
  map.addLayer({ id: "uat-line", type: "line", source: "uat", paint: { "line-color": COLORS.areaLine, "line-width": 0.3, "line-opacity": 0.7 } });
  try {
    await addFrame(map, { bg: COLORS.bg, halo: "#f6f6f8", names: lang === "en" ? "name_en" : "name_ro" });
  } catch (e) { console.warn("geographic frame not loaded", e); }
  // the place names, with the same rules as the explorer map: serif, by rank, communes in italic
  const PHONE = 0.7, wide = matchMedia("(min-width: 700px)").matches;
  const NAMES = [["names-0", 0, 0, 17, ["Bold", ...SERIF]], ["names-1", 1, 0, 15, ["Semibold", ...SERIF]], ["names-2", 2, 7.5, 13.5, SERIF], ["names-3", 3, 8, 12.5, SERIF], ["names-4", 4, 8.5, 12, ["Italic", ...SERIF]]];
  // each name knows its unit's class and county: on the dark areas (below the line) it turns light, as on the explorer map
  const named = { type: "FeatureCollection", features: lbl.features.map((f) => { const r = R.get(String(f.properties.s));
    return { ...f, properties: { ...f.properties, k: r ? kindOf(r, 1500) : 0, out: exCounty && r?.county !== exCounty ? 1 : 0 } }; }) };
  map.addSource("names", { type: "geojson", data: named });
  const darkName = ["==", ["get", "k"], 2];
  for (const [id, rank, z, size, font] of [...NAMES].reverse())
    map.addLayer({ id, type: "symbol", source: "names", minzoom: z ? z + (wide ? 0 : PHONE) : 0, filter: ["==", ["get", "r"], rank],
      layout: { "text-field": ["get", "n"], "text-font": font, "text-size": size, "text-padding": rank === 4 ? 10 : 6, "text-max-width": 30, "text-letter-spacing": 0.01, "symbol-sort-key": ["-", 0, ["get", "p"]],
        "text-variable-anchor": ["top", "bottom", "left", "right"],
        "text-radial-offset": ["+", 0.3, ["/", circleRadiusExpr(["get", "p"]), size]] },
      paint: { "text-color": ["case", darkName, "#f4f6f9", rank === 4 ? "#5a5348" : "#0a0907"], "text-halo-color": ["case", darkName, "rgba(10,30,55,0.55)", "rgba(255,255,255,0.4)"],
        "text-halo-width": ["case", darkName, 0, 0.6] } });
  // the circles, one size at every zoom (circleRadiusExpr, the legend's own sizes): outline only, white on the dark
  // areas, near black elsewhere; off until a step shows them
  // the circles alone (areas off): filled with the class color, small ones drawn over large ones
  map.addLayer({ id: "st-dots", type: "circle", source: "st-pop", layout: { visibility: "none", "circle-sort-key": ["-", 0, ["get", "p"]] }, paint: { "circle-color": dotExpr(["get", "k"]),
    "circle-stroke-color": dotStrokeExpr(["get", "k"]), "circle-stroke-width": ["case", ["==", ["get", "k"], 0], 1.2, 0.5],
    "circle-radius": circleRadiusExpr(["get", "p"]) } });
  map.addLayer({ id: "st-circles", type: "circle", source: "st-pop", layout: { visibility: "none" }, paint: { "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-color": ["case", ["==", ["get", "k"], 2], "#ffffff", "#0a0907"], "circle-stroke-width": 1.2,
    "circle-radius": circleRadiusExpr(["get", "p"]) } });
  // the box around the example and its same-county neighbors (for a story of another commune, ?siruta=)
  const pts = [];
  const walk = (c) => (typeof c[0] === "number" ? pts.push(c) : c.forEach(walk));
  if (exFeat) walk(exFeat.geometry.coordinates);
  for (const f of nbLabels.features) pts.push(f.geometry.coordinates);
  const exBox = pts.length ? [[Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1]))], [Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))]] : null;
  // the county's box, for its step
  const cpts = [];
  const cwalk = (c) => (typeof c[0] === "number" ? cpts.push(c) : c.forEach(cwalk));
  if (exCounty) for (const f of g.features) if (R.get(String(f.properties.s))?.county === exCounty) cwalk(f.geometry.coordinates);
  const box = (p) => (p.length ? [[Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))], [Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]] : null);
  const selPts = []; if (exFeat) { const w = (c) => (typeof c[0] === "number" ? selPts.push(c) : c.forEach(w)); w(exFeat.geometry.coordinates); }
  const tags = nbLabels.features.map((f) => { const el = document.createElement("div"); el.className = "uat-tag"; el.setAttribute("aria-hidden", "true"); el.textContent = f.properties.label; el.hidden = true;
    return new maplibregl.Marker({ element: el, anchor: "top", offset: [0, 6] }).setLngLat(f.geometry.coordinates).addTo(map); });
  const grow = (b, k) => (b ? [[b[0][0] - (b[1][0] - b[0][0]) * k, b[0][1] - (b[1][1] - b[0][1]) * k], [b[1][0] + (b[1][0] - b[0][0]) * k, b[1][1] + (b[1][1] - b[0][1]) * k]] : b);
  const fpts = []; const fset = new Set([ex, ...nbs]);
  for (const f of g.features) if (fset.has(String(f.properties.s))) { const w = (c) => (typeof c[0] === "number" ? fpts.push(c) : c.forEach(w)); w(f.geometry.coordinates); }
  map.__uat = { exBox, nbs, tags, groups, aloneSet, otherNb, county: exCounty, boxes: { ro: ROMANIA, county: box(cpts), focus: box(fpts) || exBox, sel: box(selPts) }, rows: R, example: ex, names: rows.filter((r) => String(r.threshold_applies) === "1").map((r) => ({ s: String(r.siruta), name: r.name, county: r.county || "" })) };
  // the same-county neighbors, outlined in orange (shown with the example, see uat-page.js)
  const nbSet = new Set(nbs);
  // as lines with line metrics, so the outline can draw itself along its length (an x-motion "outline" in the story)
  const ringsOf = (gm) => (gm.type === "Polygon" ? gm.coordinates : gm.type === "MultiPolygon" ? gm.coordinates.flat() : []);
  map.addSource("st-nb-areas", { type: "geojson", lineMetrics: true, data: { type: "FeatureCollection", features: g.features.filter((f) => nbSet.has(String(f.properties.s)))
    .flatMap((f) => ringsOf(f.geometry).map((r) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: r } }))) } });
  map.addLayer({ id: "st-nb-line", type: "line", source: "st-nb-areas", layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": COLORS.nb, "line-width": 4, "line-gradient": ["step", ["line-progress"], COLORS.nb, 1, COLORS.nb] } });
  // the example's outline: one magenta line, no drawing motion
  map.addLayer({ id: "st-sel-plain", type: "line", source: "uat", filter: ["==", ["to-string", ["get", "s"]], ex], layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": COLORS.sel, "line-width": 5 } });
  // the example: a white casing under the outline, so it reads on the dark and the light fills
  map.addLayer({ id: "st-sel-casing", type: "line", source: "st-ex", layout: { visibility: "none", "line-join": "round", "line-cap": "round" }, paint: { "line-width": 6, "line-opacity": 0.9, "line-gradient": ["step", ["line-progress"], "#ffffff", 1, "#ffffff"] } });
  map.addLayer({ id: "st-sel-line", type: "line", source: "st-ex", layout: { visibility: "none", "line-join": "round", "line-cap": "round" },
    paint: { "line-width": 3, "line-gradient": ["step", ["line-progress"], COLORS.sel, 1, COLORS.sel] } });
  map.addLayer({ id: "st-nb-labels", type: "symbol", source: "st-nb",
    layout: { "text-field": ["get", "label"], "text-font": SERIF, "text-size": 15, "text-allow-overlap": true, "text-max-width": 12 },
    paint: { "text-color": "#0a0907", "text-halo-color": "rgba(255,255,255,0.92)", "text-halo-width": 1.6, "text-opacity": 0 } });
  return map;
}
