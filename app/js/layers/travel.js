// Layer "Travel times" of the explorer map (moved here on 14 Dec 2026 from the map of the seats page, sample A).
// Blue-green steps of 10 minutes, darker is farther, from the seat of each unit to the nearest town or to the county
// seat; a click (or the search box, for the keyboard) draws the route of the unit and writes its figures. The four
// Delta units with no road are gray with "No road access", never 0; ferry crossings carry a ring and a note. Main
// roads exist only for Cluj County, so they show only when zoomed in. The warnings of the crosscheck
// (docs/crosscheck/TRAVEL-TIMES.md, "Limits and the warnings shown on the map") and the 25 farthest units are under the map.
//
// Rules: setup() creates every source and layer once, empty and hidden, when the explorer is mounted. load() reads the
// tables the first time the layer is chosen; the routes (2.9 MB) load then too, in the background, and the Cluj
// roads (1.8 MB) only when the reader zooms in. Afterwards only data, feature states, paint, filters and visibility.
import { lang } from "../i18n.js";
import { el, fmt, table } from "../ui.js";
import { seats, travelRo, DATA } from "../data.js";

const d3 = window.d3;
const TX = {
  en: { label: "Travel times", near: "Nearest town", cs: "County seat", dest: "Destination",
    h: "Minutes by road from each unit to a town",
    pick: "Click a unit on the map, or type its name in the box, to see its road and its minutes.",
    leg: ["under 10 min", "10 to 20", "20 to 30", "30 to 40", "40 to 50", "50 min or more"], ramp: ["0", "10", "20", "30", "40", "50+"],
    short: { noroad: "No road (Delta, by water)", notrip: "County seat itself or a sector", ferry: "Via ferry", roads: "Main roads (Cluj, zoom in)" },
    noroad: "No road access (Danube Delta, reached by water)", notrip: "No trip: the county seat itself, or a Bucharest sector",
    ferry: "Via ferry (no waiting time)", roads: "Main roads, Cluj County only (zoom in)", route: "The route of the unit you chose",
    to: (r) => `<strong>${r.name_from}</strong> (${r.county_from}) to ${r.name_to}${r.county_to !== r.county_from ? ` (${r.county_to})` : ""}: <strong>${fmt(r.min_freeflow, 0)} minutes</strong> by road, ${fmt(r.km, 1)} km. The road is ${fmt(r.detour_ratio, 2)} times the straight line (${fmt(r.straight_km, 1)} km).`,
    town: "For a town, the time is to the nearest other town.",
    viaFerry: (m) => `Via ferry: ${fmt(m, 0)} min on the ferry, with no waiting time.`,
    water: "Partly by water: the village itself is across the Sulina arm, and that boat trip is not counted.",
    point: "The seat point is approximate (rounded in OpenStreetMap); the effect is about 1 minute.",
    none: (n) => `<strong>${n}</strong>: no road access. The seat is reached by water (Danube Delta), so there is no road time.`,
    self: (n) => `<strong>${n}</strong> is the county seat, or a Bucharest sector: no trip to show.`,
    notes: "Read the minutes with these limits",
    warn: ["Theoretical car driving times without traffic (OSRM on OpenStreetMap, October 2026). Real trips are usually longer, especially at rush hour and on village roads.",
      "Measured from the seat of each unit to the centre of the town, not from every village.",
      "Ferry crossings count only the crossing, with no waiting time (8 units).",
      "Nearest town = the nearest town or city by law (SIRUTA), in any county, not the nearest one with a given service.",
      "Read 30 and 45 minutes as bands, not exact lines: with trips 20% slower, the units more than 30 minutes from a town go from 661 to 1,043.",
      "© OpenStreetMap contributors, ODbL 1.0."],
    seatsLink: "The seat points, their sources and the Cluj chart are on the page", seatsPage: "Administrative centers and travel times",
    far: "The 25 units farthest from a town by road", col: { from: "Unit", county: "County", to: "Nearest town", min: "Minutes", km: "km", ferry: "Ferry" }, yes: "yes" },
  ro: { label: "Timpi de drum", near: "Cel mai apropiat oraș", cs: "Reședința județului", dest: "Destinația",
    h: "Minute pe drum de la fiecare unitate până la un oraș",
    pick: "Apasă pe o unitate de pe hartă sau scrie-i numele în casetă ca să vezi drumul și minutele ei.",
    leg: ["sub 10 min", "10-20", "20-30", "30-40", "40-50", "50 min sau mai mult"], ramp: ["0", "10", "20", "30", "40", "50+"],
    short: { noroad: "Fără drum (Delta, pe apă)", notrip: "Reședința însăși sau un sector", ferry: "Cu bacul", roads: "Drumuri principale (Cluj, zoom)" },
    noroad: "Fără acces rutier (Delta Dunării, pe apă)", notrip: "Fără drum: reședința județului însăși sau un sector al Bucureștiului",
    ferry: "Cu bacul (fără timp de așteptare)", roads: "Drumuri principale, doar județul Cluj (la zoom mare)", route: "Traseul unității alese",
    to: (r) => `<strong>${r.name_from}</strong> (${r.county_from}) până la ${r.name_to}${r.county_to !== r.county_from ? ` (${r.county_to})` : ""}: <strong>${fmt(r.min_freeflow, 0)} minute</strong> pe drum, ${fmt(r.km, 1)} km. Drumul e de ${fmt(r.detour_ratio, 2)} ori linia dreaptă (${fmt(r.straight_km, 1)} km).`,
    town: "Pentru un oraș, timpul este până la cel mai apropiat alt oraș.",
    viaFerry: (m) => `Cu bacul: ${fmt(m, 0)} min pe bac, fără timp de așteptare.`,
    water: "Parțial pe apă: satul însuși e peste brațul Sulina, iar drumul cu barca nu e socotit.",
    point: "Punctul reședinței e aproximativ (rotunjit în OpenStreetMap); efectul e de circa 1 minut.",
    none: (n) => `<strong>${n}</strong>: fără acces rutier. Reședința se atinge pe apă (Delta Dunării), deci nu are timp pe drum.`,
    self: (n) => `<strong>${n}</strong> este reședința județului sau un sector al Bucureștiului: nu e niciun drum de arătat.`,
    notes: "Citește minutele cu aceste limite",
    warn: ["Timpi teoretici cu mașina, fără trafic (OSRM pe OpenStreetMap, octombrie 2026). Drumurile reale durează de obicei mai mult, mai ales la ore de vârf și pe drumurile din sate.",
      "Măsurați de la reședința fiecărei unități până în centrul orașului, nu de la fiecare sat.",
      "La bac se socotește doar traversarea, fără timp de așteptare (8 unități).",
      "Cel mai apropiat oraș = cel mai apropiat oraș sau municipiu prin lege (SIRUTA), din orice județ, nu cel mai apropiat cu un anumit serviciu.",
      "Citește 30 și 45 de minute ca benzi, nu ca linii exacte: cu drumuri cu 20% mai lente, unitățile la peste 30 de minute de un oraș cresc de la 661 la 1.043.",
      "© contributorii OpenStreetMap, ODbL 1.0."],
    seatsLink: "Punctele reședințelor, sursele lor și graficul Clujului sunt pe pagina", seatsPage: "Reședințe și timpi de deplasare",
    far: "Cele 25 de unități cele mai îndepărtate de un oraș pe drum", col: { from: "Unitatea", county: "Județul", to: "Cel mai apropiat oraș", min: "Minute", km: "km", ferry: "Bac" }, yes: "da" } };
export const PAL = ["#d9f0ea", "#a9dccf", "#6fc1b0", "#3c9c8e", "#1d7670", "#0b4e4b"], BR = [10, 20, 30, 40, 50];
export const NOROAD = "#66666e", NOTRIP = "#e4e4e7";
const INK = "#1c1b22", ROAD = "#5c6170", ROADS_Z = 8;
const EMPTY = { type: "FeatureCollection", features: [] };
const OWN = ["tt-roads", "tt-roads3", "tt-route-case", "tt-route", "tt-seats", "tt-ferry"];
const isNear = (r) => r.target_type !== "resedinta_judetului";
const hasMin = (r) => r && r.min_freeflow !== "" && r.min_freeflow != null;
const ferryOf = (r) => hasMin(r) && String(r.via_ferry) === "True";
// the target in the address: near (default) or cj = the county seat (capitala județului); "cs" and "seat" are read too
const TARGETS = { near: "near", cj: "cs", cs: "cs", seat: "cs" };

export default function travelLayer(ctx) {
  const { map } = ctx;
  const L = () => TX[lang()] || TX.en;
  const near = new Map(), cs = new Map(), seatAt = new Map(), nameOf = new Map();
  let loaded = null, roadsAsked = false, active = false, tt = [];
  const key = (mode) => (mode === "cs" ? "tc" : "tn");
  const color = (mode) => { const v = ["coalesce", ["feature-state", key(mode)], -1];
    return ["case", ["==", v, -2], NOROAD, ["<", v, 0], NOTRIP, ["step", v, PAL[0], BR[0], PAL[1], BR[1], PAL[2], BR[2], PAL[3], BR[3], PAL[4], BR[4], PAL[5]]]; };

  return {
    id: "travel",
    label: () => L().label,
    selColor: INK,
    // ---- once, at mount: every source and layer, empty and hidden ----
    setup(before) {
      const hide = { visibility: "none" }, round = { visibility: "none", "line-join": "round", "line-cap": "round" };
      map.addSource("tt-routes", { type: "geojson", data: EMPTY });
      map.addSource("tt-seats", { type: "geojson", data: EMPTY });
      map.addSource("tt-roads", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "tt-roads", type: "line", source: "tt-roads", minzoom: ROADS_Z, filter: ["<", ["get", "c"], 3], layout: hide, paint: { "line-color": ROAD, "line-opacity": 0.75, "line-width": ["match", ["get", "c"], 0, 2.2, 1, 1.6, 1.1] } }, before);
      map.addLayer({ id: "tt-roads3", type: "line", source: "tt-roads", minzoom: 9.5, filter: ["==", ["get", "c"], 3], layout: hide, paint: { "line-color": ROAD, "line-opacity": 0.5, "line-width": 0.8 } }, before);
      map.addLayer({ id: "tt-route-case", type: "line", source: "tt-routes", filter: ["==", ["get", "siruta_from"], ""], layout: round, paint: { "line-color": "#ffffff", "line-width": 7 } }, before);
      map.addLayer({ id: "tt-route", type: "line", source: "tt-routes", filter: ["==", ["get", "siruta_from"], ""], layout: round, paint: { "line-color": INK, "line-width": 4 } }, before);
      map.addLayer({ id: "tt-seats", type: "circle", source: "tt-seats", minzoom: 8, layout: hide, paint: { "circle-radius": 2.6, "circle-color": INK, "circle-stroke-color": "#fff", "circle-stroke-width": 1 } }, before);
      map.addLayer({ id: "tt-ferry", type: "circle", source: "tt-seats", filter: ["==", ["get", "fnear"], true], layout: hide, paint: { "circle-radius": 6, "circle-color": "#ffffff", "circle-stroke-color": INK, "circle-stroke-width": 2.5 } }, before);
      map.on("zoomend", () => this.roads());
    },
    // ---- the first time the layer is chosen: the tables, then the feature states of the 3,186 units ----
    load() {
      if (loaded) return loaded;
      loaded = (async () => {
        const [rows, st] = await Promise.all([travelRo(), seats()]);
        tt = rows;
        for (const r of rows) (isNear(r) ? near : cs).set(String(r.siruta_from), r);
        for (const r of st) { const s = String(r.siruta_uat); seatAt.set(s, [+r.lon, +r.lat]); nameOf.set(s, r.uat_name); }
        // -2 = no road (Delta), -1 = no trip (the county seat itself, a Bucharest sector)
        const v = (r) => (r ? (hasMin(r) ? +r.min_freeflow : -2) : -1);
        for (const s of ctx.codes) map.setFeatureState({ source: "uat", id: s }, { tn: v(near.get(s)), tc: v(cs.get(s)) });
        map.getSource("tt-seats").setData({ type: "FeatureCollection", features: st.map((r) => { const s = String(r.siruta_uat);
          return { type: "Feature", geometry: { type: "Point", coordinates: seatAt.get(s) }, properties: { s, fnear: ferryOf(near.get(s)), fcs: ferryOf(cs.get(s)) } }; }) });
        // the routes: in the background, the map is usable before they arrive
        d3.json(DATA + "odbl-1.0/travel_routes_ro_web.geojson").then((fc) => { map.getSource("tt-routes").setData(fc); ctx.mapEl.dataset.routes = "1"; })
          .catch((e) => console.error(e));
      })();
      return loaded;
    },
    roads() {
      if (!active || roadsAsked || map.getZoom() < ROADS_Z - 0.5) return;
      roadsAsked = true;
      d3.json(DATA + "odbl-1.0/roads_cluj_main.geojson").then((fc) => map.getSource("tt-roads").setData(fc)).catch((e) => { roadsAsked = false; console.error(e); });
    },
    // the units whose fill is dark (40 min or more, no road): their names turn light (see paintNames in views/map.js)
    darkCodes(o) {
      const m = o && o.mode === "cs" ? cs : near, out = [];
      for (const s of ctx.codes) { const r = m.get(s); if (r && (!hasMin(r) || +r.min_freeflow >= BR[3])) out.push(s); }
      return out;
    },
    readParams(p) { const t = p.get("target"); return { mode: TARGETS[t] || "near", bad: t !== null && !TARGETS[t] ? t : null }; },
    writeParams(q, o) { if (o.mode === "cs") q.set("target", "cj"); },
    // ---- choosing the layer, or a new target: paint, filters and visibility only ----
    show(on, o) {
      active = on;
      for (const id of OWN) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
      if (!on) return;
      map.setPaintProperty("uat-fill", "fill-color", color(o.mode));
      map.setPaintProperty("uat-line", "line-color", "#ffffff");
      map.setFilter("tt-ferry", ["==", ["get", o.mode === "cs" ? "fcs" : "fnear"], true]);
      this.roads();
    },
    row(code, o) { return (o.mode === "cs" ? cs : near).get(code); },
    // the route of one unit; null clears it. Returns the box the camera frames.
    pick(code, o) {
      const r = code ? this.row(code, o) : null;
      const f = hasMin(r) ? ["all", ["==", ["get", "siruta_from"], code], ["==", ["get", "siruta_to"], String(r.siruta_to)]] : ["==", ["get", "siruta_from"], ""];
      map.setFilter("tt-route", f); map.setFilter("tt-route-case", f);
      const pts = code ? [seatAt.get(code), hasMin(r) ? seatAt.get(String(r.siruta_to)) : null].filter(Boolean) : [];
      if (pts.length < 2) return null;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      return [[Math.min(...xs) - 0.08, Math.min(...ys) - 0.06], [Math.max(...xs) + 0.08, Math.max(...ys) + 0.06]];
    },
    controls(box, o, onChange) {
      const btns = ["near", "cs"].map((k) => el("button", { type: "button", "aria-pressed": String(k === o.mode), "data-t": k, onclick: () => onChange({ ...o, mode: k }) }, L()[k]));
      box.append(el("div", { class: "tt-seg", role: "group", "aria-label": L().dest }, ...btns));
    },
    legend(box) {
      const T = L(), sw = (c) => el("span", { class: "tt-sw", style: `background:${c}` });
      // compact, for the small map: the six classes as one ramp (minutes under each swatch), then the short special rows;
      // the full wording stays in the list's accessible name and in the card of each unit
      box.append(el("p", { class: "ring-chart-title" }, T.h),
        el("ul", { class: "tt-ramp", "aria-label": `${T.h}: ${T.leg.join(", ")}` },
          ...PAL.map((c, i) => el("li", { title: T.leg[i] }, sw(c), el("span", {}, T.ramp[i])))),
        el("ul", { class: "tt-legend tt-legend-short", "aria-label": T.h },
          el("li", { title: T.noroad }, sw(NOROAD), T.short.noroad), el("li", { title: T.notrip }, sw(NOTRIP), T.short.notrip),
          el("li", {}, el("span", { class: "tt-ferry" }), T.short.ferry), el("li", {}, el("span", { class: "tt-route" }), T.route), el("li", {}, el("span", { class: "tt-road" }), T.short.roads)));
    },
    // the card of one unit (or the hint when none is chosen), as the HTML of the story zone
    card(code, o, name) {
      const T = L();
      if (!code) return { title: T.label, html: T.pick };
      const r = this.row(code, o), n = nameOf.get(code) || name || code;
      let html = !r ? T.self(n) : !hasMin(r) ? T.none(r.name_from) : T.to(r) + (r.target_type === "alt_oras_sau_municipiu_cel_mai_apropiat" ? ` ${T.town}` : "");
      if (ferryOf(r)) html += ` ${T.viaFerry(+r.ferry_min)}`;
      if (r && String(r.note || "").startsWith("partial by water")) html += ` ${T.water}`;
      if (r && String(r.note || "").startsWith("seat point imprecise")) html += ` ${T.point}`;
      return { title: n, html };
    },
    // under the map: the warnings, the 25 farthest units, the link to the seats page
    notes(box) {
      const T = L();
      const far = tt.filter((r) => isNear(r) && hasMin(r)).sort((a, b) => b.min_freeflow - a.min_freeflow).slice(0, 25)
        .map((r) => ({ from: r.name_from, siruta: String(r.siruta_from), county: r.county_from, to: r.name_to, min: r.min_freeflow, km: r.km, ferry: ferryOf(r) ? T.yes : "" }));
      box.append(el("h3", { class: "tt-notes-h" }, T.notes), el("ul", { class: "tt-notes" }, ...T.warn.map((w) => el("li", {}, w))),
        table(T.far, [{ key: "from", label: T.col.from, format: (v, r) => el("a", { href: `#/?layer=travel&siruta=${r.siruta}` }, v) }, { key: "county", label: T.col.county }, { key: "to", label: T.col.to },
          { key: "min", label: T.col.min, num: true, format: (v) => fmt(v, 1) }, { key: "km", label: T.col.km, num: true, format: (v) => fmt(v, 1) },
          { key: "ferry", label: T.col.ferry }], far),
        el("p", { class: "note" }, `${T.seatsLink} `, el("a", { href: "#/seats" }, T.seatsPage), "."));
    },
    // for app/tests: the tables behind the map
    debug: () => ({ near, cs }),
  };
}
