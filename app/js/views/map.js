// Home page: "What's around a city?". Pick any unit and its ring of neighbors is told in nine steps (the city, its
// longest shared border, the direct neighbors lighting up from that border in 500 m bands, the shared border as a
// chart of ordered bars, the neighbors side by side, the functional urban area, a summary, the county, any city). The overview of the app follows below.
//
// Rules this view keeps:
// - sources and layers are created once, when the view is mounted. A new city replaces the data of four small
//   sources and six filters; between steps only feature states, paint opacities and the camera change.
// - every step is a pure state (ring.js stateAt): opening a step directly shows the frame Play ends on.
// - the story as text and the table under the map carry the same content without the map or the animation.
import { t, tip, lang } from "../i18n.js";
import { el, fmt, table, combobox, announce, reducedMotion } from "../ui.js";
import { uat, geo, neighborIndex, population, urbanisation, siruta, TIP, BUCHAREST } from "../data.js";
import { normalizeSiruta } from "../siruta-normalize.js";
import { buildRing, setNeighbors, ringsOf, outline, labelPoint, stateAt, lineUpTo, suggestions, STEPS } from "../ring/ring.js";
import { stepText, stepFigure, pointsText } from "../ring/steps.js";
import { borderBars } from "../charts/sharedborder.js";
import { multiples } from "../charts/multiples.js";
import overview from "./home.js";

const maplibregl = window.maplibregl, d3 = window.d3;
// Romanian texts for the MapLibre controls, so the Romanian page has no English labels.
const LOCALE_RO = {
  "NavigationControl.ZoomIn": "Mărește", "NavigationControl.ZoomOut": "Micșorează",
  "NavigationControl.ResetBearing": "Readu nordul în sus", "AttributionControl.ToggleAttribution": "Arată sau ascunde atribuirea",
  "AttributionControl.MapFeedback": "Semnalează o problemă a hărții", "Map.Title": "Hartă",
  "CooperativeGesturesHandler.WindowsHelpText": "Ține apăsat Ctrl și derulează ca să faci zoom pe hartă",
  "CooperativeGesturesHandler.MacHelpText": "Ține apăsat ⌘ și derulează ca să faci zoom pe hartă",
  "CooperativeGesturesHandler.MobileHelpText": "Mută harta cu două degete",
};
const COUNTRY = [[20.2, 43.6], [29.8, 48.3]];
const START = ["54975", "155243", "95060"]; // Cluj-Napoca, Timișoara, Iași
const EMPTY = { type: "FeatureCollection", features: [] };
const LAST = STEPS.length - 1;
const q32 = (a) => Math.round(Math.min(1, Math.max(0, a)) * 32) / 32;

export default async function (root, params) {
  const [u, g, idx, pop, urb] = await Promise.all([uat(), geo(), neighborIndex(), population(), urbanisation()]);
  const byCode = new Map(u.map((r) => [r.siruta, r]));
  const feat = new Map(g.features.map((f) => [f.properties.s, f]));
  const sectors = u.filter((r) => r.siruta_parent === BUCHAREST).map((r) => r.siruta);
  const popOf = (c) => pop.byCode.get(c)?.population ?? null;
  const urbOf = (c) => urb.byCode.get(c) || {};
  const known = (c) => c === BUCHAREST || byCode.has(c);
  const pools = [u.filter((r) => r.tip_siruta === "1" || r.tip_siruta === "4"), u.filter((r) => r.tip_siruta === "2"), u.filter((r) => r.tip_siruta === "3")];
  const wide = () => window.matchMedia("(min-width: 700px)").matches;
  let noAnim = false;
  try { noAnim = localStorage.getItem("uat-noanim") === "1"; } catch (e) { /* storage blocked */ }
  const still = () => noAnim || reducedMotion();

  // ---------- page ----------
  const sect = el("section", { class: "ring", "aria-label": t("map.title") });
  const msg = el("div", { "aria-live": "polite" });
  // Bucharest as a whole comes first, before its six sectors; it is found by "București", "Bucuresti", "Bucharest" or 179132.
  const items = [{ id: BUCHAREST, label: t("map.bucharest"), alias: "București Bucharest", hint: `${t("map.bucharest.county")}, ${BUCHAREST}` },
    ...u.map((r) => ({ id: r.siruta, label: r.name, hint: `${tip(TIP, r.tip_siruta)}, ${r.county}, ${r.siruta}` }))];
  const box = combobox({ id: "map-pick", label: t("map.pick"), placeholder: t("map.placeholder"), items,
    onSelect: (it) => { msg.replaceChildren(); select(it.id, { push: true }).then(() => bPlay.focus()); },
    // Nothing in the list: try the text as a code written by a spreadsheet (054975, 5.4975E+04), else say so.
    onNoMatch: (q) => { const { code } = normalizeSiruta(q); if (code && known(code)) { msg.replaceChildren(); select(code, { push: true }).then(() => bPlay.focus()); } else bad(q, code); } });
  box.querySelector("input").addEventListener("input", () => msg.replaceChildren());

  const btn = (cls, text, label, on) => el("button", { type: "button", class: cls, "aria-label": label, disabled: true, onclick: on }, text);
  const bPrev = btn("ring-prev", "‹", t("map.prev"), () => go(stepIdx - 1));
  const bPlay = btn("ring-play", t("map.play"), null, () => togglePlay());
  const bNext = btn("ring-next", "›", t("map.next"), () => go(stepIdx + 1));
  const bRestart = btn("ring-restart", t("map.restart"), null, () => go(0, { play: true }));
  const dots = STEPS.map((s, i) => el("button", { type: "button", class: "ring-dot", disabled: true, tabindex: "-1",
    "aria-label": t("map.goto", { i: i + 1, name: t(`map.step.${s.id}`) }), onclick: () => go(i) }, el("span", {})));
  const counter = el("span", { class: "ring-counter" });
  const noAnimBox = el("input", { type: "checkbox", id: "ring-noanim", checked: noAnim });
  noAnimBox.addEventListener("change", () => {
    noAnim = noAnimBox.checked;
    try { localStorage.setItem("uat-noanim", noAnim ? "1" : "0"); } catch (e) { /* storage blocked */ }
    if (noAnim && ring) go(stepIdx);
  });
  const bar = el("div", { class: "ring-bar", role: "group", "aria-label": t("map.controls") },
    bPrev, bPlay, bNext, bRestart, el("ol", { class: "ring-dots" }, dots.map((d) => el("li", {}, d))), counter,
    el("label", { class: "ring-noanim", for: "ring-noanim" }, noAnimBox, t("map.noanim")));

  const mapEl = el("div", { id: "map", class: "ring-map", role: "region", "aria-label": t("map.region") });
  const labelsEl = el("div", { class: "ring-labels", "aria-hidden": "true" });
  // A click in Bucharest asks which unit is meant: the whole municipality or the sector under the pointer.
  // A small non-modal dialog next to the pointer: focus on its first button, Tab stays in it, Escape closes it and
  // returns to the map, a click elsewhere closes it; it never closes on a timer.
  const chooser = el("div", { class: "ring-choose", role: "dialog", "aria-label": t("map.choose.label"), hidden: true });
  const title = el("h2", { id: "ring-step-title" }), text = el("p", { id: "ring-step-text" });
  const tryEl = el("p", { class: "ring-try" }), coming = el("p", { class: "ring-coming", hidden: true }, t("map.coming"));
  const story = el("div", { class: "ring-zone ring-story" }, title, text, tryEl, coming);
  const figure = el("p", { class: "ring-zone ring-figure", hidden: true });
  const chart = el("div", { class: "ring-zone ring-chartzone", hidden: true });
  const legend = el("ul", { class: "ring-legend", "aria-label": t("map.legend") });
  const citiesEl = el("div", { class: "ring-labels ring-cities", "aria-hidden": "true" });
  const perfNote = el("p", { class: "note", role: "status" });
  const keys = el("details", { class: "ring-keys" }, el("summary", {}, t("map.keys.title")),
    el("dl", {}, ["story", "anywhere", "ends", "play", "map"].flatMap((k) => [el("dt", {}, t(`map.keys.${k}.k`)), el("dd", {}, t(`map.keys.${k}`))])));
  const altHead = el("h2", { id: "ring-alt-title" }, t("map.alt.title"));
  const altInfo = el("p", { class: "note" }, t("map.alt.none"));
  const altBody = el("div");
  sect.append(el("div", { class: "ring-head" }, el("p", { class: "ring-intro" }, t("map.lead")), el("div", { class: "controls ring-search" }, box)), msg, bar,
    el("div", { class: "ring-wrap" }, el("div", { class: "ring-mapbox" }, mapEl, citiesEl, labelsEl, chooser), story, figure, chart), perfNote, keys);
  const alt = el("section", { class: "ring-alt", "aria-labelledby": "ring-alt-title" }, altHead, altInfo, altBody,
    el("div", { class: "ring-notes" }, el("p", { class: "note" }, t("map.note.names")), el("p", { class: "note" }, t("map.note.length")), el("p", { class: "note" }, t("map.note.pop")),
      el("p", { class: "note" }, t("map.note.urb", { year: urb.year })),
      el("p", { class: "note" }, t("map.status_note")), el("p", { class: "note" }, t("edition"))));
  const over = el("section", { class: "ring-overview", "aria-labelledby": "use-home" });
  root.querySelector("h1")?.classList.add("ring-h1");
  root.append(sect, alt, over);

  // ---------- map: every source and layer is created here, once ----------
  const css = () => { const cs = getComputedStyle(sect); return (v) => cs.getPropertyValue(v).trim(); };
  let T = css();
  const map = new maplibregl.Map({
    container: mapEl, attributionControl: false, bounds: COUNTRY, fitBoundsOptions: { padding: 16 }, maxZoom: 12.5, minZoom: 4,
    fadeDuration: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
    locale: lang() === "ro" ? LOCALE_RO : undefined,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": T("--ring-sea") } }] },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left");
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: t("map.attribution") }), "bottom-right");
  let alive = true;
  await new Promise((res) => map.on("load", res));
  const fs = (k) => ["*", ["coalesce", ["feature-state", "a"], 0], k];
  const none = ["boolean", false];
  const kmWidth = ["interpolate", ["linear"], ["get", "km"], 0, 2.5, 24, 5.5];
  const round = { "line-cap": "round", "line-join": "round" };
  const ramp = () => ["interpolate", ["linear"], ["get", "b"], 0, T("--ring-near"), 16, T("--ring-far")];
  map.addSource("uat", { type: "geojson", data: g, promoteId: "s" });
  map.addSource("ring-bands", { type: "geojson", data: EMPTY, promoteId: "fid" });
  map.addSource("ring-borders", { type: "geojson", data: EMPTY, promoteId: "fid" });
  map.addSource("ring-lines", { type: "geojson", data: EMPTY });
  map.addSource("ring-trace", { type: "geojson", data: EMPTY });
  map.addLayer({ id: "uat-fill", type: "fill", source: "uat", paint: { "fill-color": T("--ring-paper") } });
  map.addLayer({ id: "uat-line", type: "line", source: "uat", paint: { "line-color": T("--ring-mesh"), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.3, 9, 0.8] } });
  map.addLayer({ id: "bands", type: "fill", source: "ring-bands", paint: { "fill-color": ramp(), "fill-opacity": fs(1) } });
  // paper under every ink line that crosses the bands, so the line keeps its contrast on the strong end of the ramp
  map.addLayer({ id: "nb-casing", type: "line", source: "uat", filter: none, layout: { "line-join": "round" }, paint: { "line-color": T("--ring-paper"), "line-width": 3, "line-opacity": fs(0.9) } });
  map.addLayer({ id: "nb-line", type: "line", source: "uat", filter: none, paint: { "line-color": T("--ring-ink"), "line-width": 1, "line-opacity": fs(1) } });
  map.addLayer({ id: "nb-hl", type: "line", source: "uat", filter: none, layout: { "line-join": "round" }, paint: { "line-color": T("--ring-ink"), "line-width": 2.6, "line-opacity": 0 } });
  // the functional urban area: a quiet ink hatch over its units and one thin line around it, both off until its step
  const hatch = () => {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const x = c.getContext("2d");
    x.strokeStyle = T("--ring-ink"); x.lineWidth = 1.6; x.lineCap = "square";
    for (const o of [-16, 0, 16]) { x.beginPath(); x.moveTo(o, 16); x.lineTo(o + 16, 0); x.stroke(); }
    return x.getImageData(0, 0, 16, 16);
  };
  map.addImage("fua-hatch", hatch(), { pixelRatio: 2 });
  map.addLayer({ id: "fua-hatch", type: "fill", source: "uat", filter: none, paint: { "fill-pattern": "fua-hatch", "fill-opacity": 0 } });
  map.addLayer({ id: "fua-line", type: "line", source: "ring-lines", filter: ["==", ["get", "kind"], "fua"], layout: round, paint: { "line-color": T("--ring-ink"), "line-width": 1.3, "line-opacity": 0 } });
  // no antialiasing: on a semi-transparent fill it strokes every polygon edge, so the edges between the six sectors of
  // Bucharest as a whole would show as darker lines; the outline of the selection is drawn by city-line
  map.addLayer({ id: "city-fill", type: "fill", source: "uat", filter: none, paint: { "fill-color": T("--ring-city"), "fill-opacity": 0, "fill-antialias": false } });
  map.addLayer({ id: "county-line", type: "line", source: "ring-lines", filter: ["==", ["get", "kind"], "county"], layout: round, paint: { "line-color": T("--ring-ink"), "line-width": 2, "line-dasharray": [3, 2], "line-opacity": 0 } });
  map.addLayer({ id: "context-line", type: "line", source: "ring-lines", filter: ["==", ["get", "kind"], "context"], layout: round, paint: { "line-color": T("--ring-ink"), "line-width": 1.4, "line-dasharray": [1, 2] } });
  map.addLayer({ id: "borders-casing", type: "line", source: "ring-borders", layout: round, paint: { "line-color": T("--ring-paper"), "line-width": ["+", 2.5, kmWidth], "line-opacity": fs(1) } });
  map.addLayer({ id: "borders", type: "line", source: "ring-borders", layout: round, paint: { "line-color": T("--ring-ink"), "line-width": kmWidth, "line-opacity": fs(1) } });
  map.addLayer({ id: "trace", type: "line", source: "ring-trace", layout: round, paint: { "line-color": T("--ring-ink"), "line-width": 5 } });
  map.addLayer({ id: "city-line", type: "line", source: "ring-lines", filter: ["==", ["get", "kind"], "city"], layout: round, paint: { "line-color": T("--ring-ink"), "line-width": 1.8, "line-opacity": 0 } });
  const repaint = () => {
    T = css();
    map.setPaintProperty("bg", "background-color", T("--ring-sea"));
    map.setPaintProperty("uat-fill", "fill-color", T("--ring-paper"));
    map.setPaintProperty("uat-line", "line-color", T("--ring-mesh"));
    map.setPaintProperty("bands", "fill-color", ramp());
    map.setPaintProperty("city-fill", "fill-color", T("--ring-city"));
    for (const id of ["borders-casing", "nb-casing"]) map.setPaintProperty(id, "line-color", T("--ring-paper"));
    for (const id of ["nb-line", "nb-hl", "fua-line", "county-line", "context-line", "borders", "trace", "city-line"]) map.setPaintProperty(id, "line-color", T("--ring-ink"));
    map.updateImage("fua-hatch", hatch());
  };
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", repaint);
  map.getCanvas().setAttribute("aria-label", t("map.region"));
  map.on("click", "uat-fill", (e) => {
    const s = e.features?.[0]?.properties.s;
    if (!s || !byCode.has(s)) return;
    if (sectors.includes(s)) { openChooser(s, e.lngLat); return; }
    closeChooser();
    if (s !== ring?.code) { msg.replaceChildren(); select(s, { push: true }); }
  });
  map.on("mouseenter", "uat-fill", () => (map.getCanvas().style.cursor = "pointer"));
  map.on("mouseleave", "uat-fill", () => (map.getCanvas().style.cursor = ""));

  // ---------- the choice in Bucharest: the whole municipality or one sector ----------
  let chooserAt = null;
  const placeChooser = () => {
    if (!chooserAt) return;
    const q = map.project(chooserAt), w = chooser.offsetWidth, h = chooser.offsetHeight, W = mapEl.clientWidth, H = mapEl.clientHeight;
    chooser.style.left = `${Math.max(4, Math.min(W - w - 4, q.x + 10))}px`;
    chooser.style.top = `${Math.max(4, Math.min(H - h - 4, q.y + 10))}px`;
  };
  function closeChooser(focusMap = false) {
    if (chooser.hidden) return;
    chooser.hidden = true; chooserAt = null; chooser.replaceChildren();
    if (focusMap) map.getCanvas().focus({ preventScroll: true });
  }
  function openChooser(sector, lngLat) {
    const num = byCode.get(sector).name.replace(/^.*\D(\d+)$/, "$1");
    const option = (code, label) => {
      const current = ring?.code === code;
      return el("button", { type: "button", class: "ring-choose-opt", "data-siruta": code, ...(current ? { "aria-current": "true", "aria-disabled": "true" } : {}),
        onclick: () => { closeChooser(); if (!current) { msg.replaceChildren(); select(code, { push: true }); } } },
        label, current ? el("span", { class: "ring-choose-cur" }, ` (${t("map.choose.current")})`) : null);
    };
    chooser.replaceChildren(option(BUCHAREST, t("map.choose.whole")), option(sector, t("map.choose.sector", { n: num })));
    chooser.hidden = false; chooserAt = lngLat;
    placeChooser();
    chooser.querySelector("button").focus();
  }
  chooser.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeChooser(true); return; }
    if (e.key === "Tab") {
      const b = [...chooser.querySelectorAll("button")], i = b.indexOf(document.activeElement);
      e.preventDefault();
      b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    }
  });
  const outside = (e) => { if (!chooser.hidden && !chooser.contains(e.target) && !mapEl.contains(e.target)) closeChooser(); };
  document.addEventListener("pointerdown", outside);
  map.on("click", (e) => { if (!chooser.hidden && !map.queryRenderedFeatures(e.point, { layers: ["uat-fill"] }).some((f) => sectors.includes(f.properties.s))) closeChooser(); });
  map.on("move", placeChooser);

  // ---------- the ring, built in a worker (main thread when module workers are missing) ----------
  let worker = null, workerOk = !!window.Worker, seq = 0;
  const pending = new Map();
  const local = (input) => buildRing(input, d3.contours);
  const failAll = () => { workerOk = false; for (const [id, p] of pending) { clearTimeout(p.timer); pending.delete(id); p.res(local(p.input)); } };
  if (workerOk) {
    try {
      worker = new Worker(new URL("../ring/ring-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        const p = pending.get(data.id);
        if (!p) return;
        clearTimeout(p.timer); pending.delete(data.id);
        if (data.error) { workerOk = false; p.res(local(p.input)); } else p.res(data.out);
      };
      worker.onerror = failAll;
    } catch (e) { workerOk = false; }
  }
  const build = (input) => (workerOk
    ? new Promise((res) => { const id = ++seq; pending.set(id, { res, input, timer: setTimeout(failAll, 6000) }); worker.postMessage({ id, input }); })
    : Promise.resolve(local(input)));

  // ---------- state ----------
  let ring = null, stepIdx = 0, into = 0, playing = false, raf = 0, last = 0, token = 0, camKey = "", whole = false, slow = 0;
  let labels = [];
  const states = new Map(), paints = new Map();
  const put = (src, id, a) => { const k = `${src}/${id}`, q = q32(a); if (states.get(k) === q) return; states.set(k, q); map.setFeatureState({ source: src, id }, { a: q }); };
  const paint = (layer, prop, a) => { const k = `${layer}/${prop}`, q = q32(a); if (paints.get(k) === q) return; paints.set(k, q); map.setPaintProperty(layer, prop, q); };
  const url = (code, step) => `${location.pathname}${location.search}#/${code ? `?siruta=${code}${step === undefined ? "" : `&step=${step}`}` : ""}`;

  // Everything the texts, the charts and the table need about one city, from the published tables.
  function describe(code) {
    // Bucharest as a whole (179132) is one unit made of the six sectors: its neighbors are the units outside them,
    // each listed once with its borders along all the sectors added up (ring.js setNeighbors).
    const whole6 = code === BUCHAREST, codes = whole6 ? sectors : [code], inside = new Set(codes), row = byCode.get(codes[0]);
    const all = setNeighbors(codes, idx).map((m) => {
      const o = byCode.get(m.other), p = popOf(m.other);
      return { siruta: m.other, name: o.name, county: o.county, county_code: o.county_code, tip: o.tip_siruta, km: Math.round(m.km * 1000) / 1000, line: m.line,
        exclave: m.exclave, status: [...m.status].join(", "), changed: m.changed, pop: p, area: +o.area_km2, density: p === null ? null : p / +o.area_km2,
        degurba: urbOf(m.other).degurba ?? null, fuaId: urbOf(m.other).fua_id || "", fuaName: urbOf(m.other).fua_name || "" };
    });
    const neighbors = all.filter((n) => n.line).sort((a, b) => b.km - a.km || a.siruta.localeCompare(b.siruta));
    const sharedKm = neighbors.reduce((a, n) => a + n.km, 0);
    const withPop = neighbors.filter((n) => n.pop !== null);
    const county = u.filter((r) => r.county_code === row.county_code);
    const area = codes.reduce((a, c) => a + +byCode.get(c).area_km2, 0), p = popOf(code);
    // The functional urban area of the city: its own row, or the row of Bucharest as a whole for the capital and its
    // sectors (a sector has no row of its own, and the text says so). Eurostat counts Bucharest as one unit of its
    // area; on the map that unit is the six sectors.
    const own = urbOf(code), ur = own.fua_id ? own : row.county_code === "40" ? urbOf(BUCHAREST) : own, area0 = urb.fuas.get(ur.fua_id);
    const capitalArea = !!area0 && area0.id === urbOf(BUCHAREST).fua_id;
    const fua = area0
      ? { kind: whole6 || (ur === own && !!own.city_id && own.fua_name === row.name) ? "own" : ur === own ? "member" : "sector", id: area0.id, name: area0.name, units: area0.units,
        codes: [...area0.codes, ...(capitalArea ? sectors : [])].filter((c) => !inside.has(c)),
        inRing: neighbors.filter((n) => n.fuaId === area0.id || (capitalArea && sectors.includes(n.siruta))).length, total: urb.fuas.size }
      : { kind: "none", codes: [], total: urb.fuas.size };
    return {
      code, codes, whole: whole6, capital: row.county_code === "40", name: whole6 ? "București" : row.name, countyName: whole6 ? t("map.bucharest.county") : row.county,
      type: whole6 ? t("map.bucharest") : tip(TIP, row.tip_siruta), pop: p, area, density: p === null ? null : p / area,
      degurba: (whole6 ? urbOf(BUCHAREST) : own).degurba ?? null, fua, urbYear: urb.year,
      neighbors, n: neighbors.length, top: neighbors[0] || null, sharedKm,
      biggest: withPop.length ? withPop.reduce((b, n) => (n.pop > b.pop ? n : b)) : null,
      points: all.filter((n) => !n.line).sort((a, b) => a.name.localeCompare(b.name, "ro")),
      county, countyUnits: county.length, out: neighbors.filter((n) => n.county_code !== row.county_code).length, year: pop.year,
      tries: suggestions(code, pools.map((pool) => pool.filter((r) => r.county_code !== row.county_code && r.siruta !== code))),
    };
  }
  const bboxOf = (codes) => {
    let b = [180, 90, -180, -90];
    for (const c of codes) for (const r of ringsOf(feat.get(c).geometry)) for (const p of r) b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])];
    return [[b[0], b[1]], [b[2], b[3]]];
  };
  const lineFeature = (kind, lines) => ({ type: "Feature", properties: { kind }, geometry: { type: "MultiLineString", coordinates: lines } });

  // A new city: one worker call, then the data of four small sources and six filters. Nothing is created.
  async function select(code, { step, play, push = false } = {}) {
    const my = ++token;
    closeChooser();
    stop();
    const meta = describe(code);
    const cityRings = meta.codes.flatMap((c) => ringsOf(feat.get(c).geometry));
    const built = await build({ cityRings, neighbors: meta.neighbors.map((n) => ({ siruta: n.siruta, km: n.km, rings: ringsOf(feat.get(n.siruta).geometry) })) });
    if (my !== token || !alive) return;
    meta.neighbors.forEach((n, i) => Object.assign(n, { lines: built.neighbors[i].lines, bands: built.neighbors[i].bands, label: built.neighbors[i].label }));
    ring = { ...meta, bandsPer: meta.neighbors.map((n) => n.bands), bounds: built.bounds, edge: built.edgeKm > 0.2, ms: built.ms,
      countyBounds: bboxOf(meta.county.map((r) => r.siruta)), fuaBounds: meta.fua.codes.length ? bboxOf([...meta.fua.codes, ...meta.codes]) : null };
    map.removeFeatureState({ source: "uat" }); map.removeFeatureState({ source: "ring-bands" }); map.removeFeatureState({ source: "ring-borders" });
    states.clear();
    map.getSource("ring-bands").setData(built.bandsFC);
    map.getSource("ring-borders").setData(built.bordersFC);
    map.getSource("ring-trace").setData(EMPTY); traced = false;
    map.getSource("ring-lines").setData({ type: "FeatureCollection", features: [
      lineFeature("city", outline(cityRings)),
      lineFeature("county", outline(ring.county.flatMap((r) => ringsOf(feat.get(r.siruta).geometry)))),
      ...(ring.fua.codes.length ? [lineFeature("fua", outline([...ring.fua.codes, ...ring.codes].flatMap((c) => ringsOf(feat.get(c).geometry))))] : []),
      ...(ring.capital && !ring.whole ? [lineFeature("context", outline(sectors.flatMap((c) => ringsOf(feat.get(c).geometry))))] : [])] });
    const ids = (list) => ["in", ["get", "s"], ["literal", list]];
    for (const l of ["nb-casing", "nb-line"]) map.setFilter(l, ids(ring.neighbors.map((n) => n.siruta)));
    map.setFilter("nb-hl", ids([ring.top, ring.biggest].filter(Boolean).map((n) => n.siruta)));
    map.setFilter("city-fill", ids(ring.codes));
    // Bucharest as a whole: the lines between its sectors are not drawn (its outline comes from city-line and the
    // neighbors' own lines)
    map.setFilter("uat-line", ring.whole ? ["!", ids(ring.codes)] : null);
    map.setFilter("fua-hatch", ids(ring.fua.codes));
    labels.forEach((l) => l.node.remove());
    labels = ring.neighbors.slice(0, 15).map((n, i) => {
      const node = el("span", { class: "ring-name" }, n.name);
      labelsEl.append(node);
      return { node, at: n.label, i, a: -1, w: node.offsetWidth, h: node.offsetHeight, hidden: false };
    });
    for (const b of [bPrev, bPlay, bNext, bRestart, ...dots]) b.disabled = false;
    box.setValue(ring.whole ? t("map.bucharest") : ring.name);
    renderAlt();
    if (push) history.pushState(null, "", url(code, 0));
    announce(t(ring.n === 1 ? "map.selected.one" : "map.selected", { name: ring.name, county: ring.countyName, code, n: ring.n }));
    go(step ?? 0, { play: play ?? step === undefined, selected: true });
  }

  // The whole country, clear of the text zone that sits over the bottom of the map from 700 px up.
  function fitCountry() {
    map.fitBounds(COUNTRY, { padding: wide() ? { top: 16, left: 16, right: 16, bottom: Math.min(story.offsetHeight + 56, mapEl.clientHeight * 0.4) } : 16, duration: 0 });
  }
  function deselect() {
    token++; stop(); closeChooser();
    ring = null; camKey = "";
    map.removeFeatureState({ source: "uat" }); states.clear();
    for (const s of ["ring-bands", "ring-borders", "ring-lines", "ring-trace"]) map.getSource(s).setData(EMPTY);
    for (const l of ["nb-casing", "nb-line", "nb-hl", "city-fill", "fua-hatch"]) map.setFilter(l, none);
    map.setFilter("uat-line", null);
    labels.forEach((l) => l.node.remove()); labels = [];
    for (const b of [bPrev, bPlay, bNext, bRestart, ...dots]) b.disabled = true;
    box.setValue("");
    texts();
    renderAlt();
    fitCountry();
  }

  // ---------- one step ----------
  const tryLinks = (codes) => codes.flatMap((c, i) => [i === 0 ? " " : i === codes.length - 1 ? ` ${t("map.or")} ` : ", ",
    el("a", { href: `#/?siruta=${c}` }, c === BUCHAREST ? "București" : byCode.get(c).name)]);
  function texts() {
    bPlay.textContent = playing ? t("map.pause") : t("map.play");
    if (!ring) {
      title.textContent = t("map.none.title"); text.textContent = t("map.none.text");
      tryEl.replaceChildren(...tryLinks(START).slice(1)); tryEl.hidden = false; coming.hidden = true;
      figure.hidden = true; chart.hidden = true; chart.replaceChildren(); counter.textContent = "";
      showCities(true);
      dots.forEach((d) => d.removeAttribute("aria-current"));
      return;
    }
    const step = STEPS[stepIdx], s = stepText(ring, stepIdx, t, fmt);
    title.textContent = s.title; text.textContent = s.text;
    const lastStep = stepIdx === LAST;
    tryEl.hidden = !lastStep; coming.hidden = !lastStep;
    tryEl.replaceChildren(...(lastStep ? [t("map.try"), ...tryLinks(ring.tries.map((r) => r.siruta)), "."] : []));
    counter.textContent = t("map.counter", { i: stepIdx + 1, n: STEPS.length });
    dots.forEach((d, i) => { if (i === stepIdx) d.setAttribute("aria-current", "step"); else d.removeAttribute("aria-current"); d.tabIndex = i === stepIdx ? 0 : -1; });
    const f = stepFigure(ring, stepIdx, t, fmt);
    figure.hidden = !f;
    figure.replaceChildren(...(f ? [el("strong", {}, f.value), " ", el("span", {}, f.label)] : []));
    showCities(false);
    chart.hidden = false;
    chart.dataset.kind = step.chart || "legend";
    chart.replaceChildren();
    if (step.chart === "bars") {
      const list = ring.neighbors.map((n) => `${n.name} ${fmt(n.km, 1)} km`).join(", ");
      chart.append(el("p", { class: "ring-chart-title" }, t("map.chart.bars", { city: ring.name })),
        el("p", { class: "ring-chart-dek" }, t("map.chart.bars.dek")),
        borderBars(ring.neighbors, { width: wide() ? 340 : sect.clientWidth - 30, fmt, aria: t("map.chart.bars.aria", { list, total: fmt(ring.sharedKm, 1) }) }));
      const pts = pointsText(ring, t, fmt);
      if (pts) chart.append(el("p", { class: "note" }, pts));
    } else if (step.chart === "multiples") {
      chart.style.setProperty("--cols", Math.max(2, Math.min(5, Math.ceil(ring.n / 3))));
      chart.append(el("p", { class: "ring-chart-title" }, t("map.chart.side", { year: ring.year, urb_year: ring.urbYear })),
        multiples(ring.neighbors.map((n) => ({ ...n, rings: ringsOf(feat.get(n.siruta).geometry) })), { fmt, t, label: t("map.s.side.title") }));
    }
    // the legend lists what the final state of this step draws, and nothing else
    const st = stateAt(step, step.duration, ring.bandsPer), lit = st.nb.some((a) => a > 0);
    const rows = [["city", st.city > 0], ["bands", lit], ["border", st.borders.some((a) => a > 0)], ["fua", st.fua > 0 && ring.fua.codes.length > 0],
      ["hl", st.hl > 0 && ring.n > 1], ["county", st.county > 0], ["context", ring.capital && !ring.whole]].filter((r) => r[1]);
    legend.replaceChildren(...rows.map(([k]) => el("li", {}, el("span", { class: `ring-key ring-key-${k}` }), t(`map.legend.${k}`, { year: ring.urbYear }))));
    chart.append(legend);
  }

  function camera(animate) {
    const step = STEPS[stepIdx], over = wide(), w = mapEl.clientWidth;
    const left = !over ? 20 : step.chart === "bars" ? Math.min(370, w * 0.4) : Math.min(chart.offsetWidth + 30, w * 0.5);
    const key = `${ring.code}|${step.camera}|${Math.round(left)}|${over}`;
    if (key === camKey) return;
    camKey = key;
    const bounds = step.camera === "county" ? ring.countyBounds : step.camera === "country" ? COUNTRY : (step.camera === "fua" && ring.fuaBounds) || ring.bounds;
    map.fitBounds(bounds, { padding: over ? { top: 30, bottom: Math.min(story.offsetHeight + 62, mapEl.clientHeight * 0.45), left, right: 50 } : 20,
      duration: animate ? 900 : 0, maxZoom: 11.5 });
  }

  let traced = false;
  function draw() {
    if (!ring) return;
    const st = stateAt(STEPS[stepIdx], into, ring.bandsPer, whole);
    ring.neighbors.forEach((n, i) => {
      put("uat", n.siruta, st.nb[i]);
      for (let k = 0; k < n.bands; k++) put("ring-bands", i * 1000 + k, st.bands[i][k]);
      put("ring-borders", i, st.borders[i]);
    });
    for (const l of labels) { const a = q32(st.nb[l.i] > 0.5 ? 1 : st.nb[l.i] * 2); if (a !== l.a) { l.a = a; l.node.style.opacity = a; } }
    if (st.trace !== null) { traced = true; map.getSource("ring-trace").setData({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: lineUpTo(ring.neighbors[0].lines, st.trace) } }] }); }
    else if (traced) { traced = false; map.getSource("ring-trace").setData(EMPTY); }
    paint("city-fill", "fill-opacity", st.city * 0.62);
    paint("city-line", "line-opacity", st.city);
    paint("county-line", "line-opacity", st.county);
    paint("fua-hatch", "fill-opacity", st.fua * 0.5);
    paint("fua-line", "line-opacity", st.fua);
    paint("nb-hl", "line-opacity", st.hl);
  }

  function go(i, { play = false, selected = false } = {}) {
    if (!ring) return;
    stepIdx = Math.max(0, Math.min(LAST, i));
    playing = play && !still();
    into = playing ? 0 : STEPS[stepIdx].duration;
    texts();
    camera(playing);
    draw();
    place();
    history.replaceState(history.state, "", url(ring.code, stepIdx));
    // a new city is announced by select(); the step follows a moment later so both are read
    const say = `${counter.textContent}. ${title.textContent}. ${text.textContent}`;
    if (selected) setTimeout(() => { if (alive) announce(say); }, 1200); else announce(say);
    if (playing) start(); else stop();
  }
  function togglePlay() {
    if (!ring) return;
    if (still()) { go(stepIdx === LAST ? 0 : stepIdx + 1); return; }
    if (playing) { stop(); texts(); return; }
    if (into >= STEPS[stepIdx].duration) into = 0;
    playing = true; texts(); start();
  }
  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  function frame(ts) {
    raf = 0;
    if (!playing || !alive) return;
    const dt = last ? Math.min(0.25, (ts - last) / 1000) : 0;
    last = ts;
    // a slow device: after a full second of frames over 40 ms, neighbors light up whole instead of band by band
    if (!whole) { slow = dt > 0.04 ? slow + dt : 0; if (slow >= 1) { whole = true; perfNote.textContent = t("map.perf"); } }
    into += dt;
    if (into >= STEPS[stepIdx].duration) {
      if (stepIdx < LAST) { go(stepIdx + 1, { play: true }); return; }
      into = STEPS[stepIdx].duration; draw(); stop(); texts();
      return;
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  // ---------- neighbor names: DOM labels placed over the map (no glyph server, no API key) ----------
  function place() {
    const max = wide() ? 15 : 5, kept = [];
    for (const l of labels) {
      const p = map.project(l.at);
      let hide = l.i >= max;
      if (!hide) for (const k of kept) if (Math.abs(k.x - p.x) < (k.w + l.w) / 2 + 4 && Math.abs(k.y - p.y) < (k.h + l.h) / 2 + 2) { hide = true; break; }
      if (!hide) kept.push({ x: p.x, y: p.y, w: l.w, h: l.h });
      if (hide !== l.hidden) { l.hidden = hide; l.node.style.visibility = hide ? "hidden" : ""; }
      l.node.style.transform = `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
  }
  map.on("move", place);

  // ---------- the country view, before a city is picked: names by rank, then by population ----------
  // Rank 0 Bucharest, 1 county seat municipalities, 2 other municipalities, 3 towns (and the sectors), 4 communes.
  // A rank appears from its own zoom (later on a phone); among the names allowed, the higher rank and then the
  // larger population keep their place, and a name that would touch a kept one is left out. Only the names inside
  // the map view get a DOM node; the others are removed. The layer takes no clicks, so a click on a name picks
  // the unit under it.
  const RANK = { 1: 1, 4: 2, 2: 3, 6: 3, 3: 4 };
  const RANK_ZOOM = [0, 0, 8.5, 8.5, 9.5], PHONE = 0.7, MAX_NAMES = [150, 45];
  const cities = [{ code: BUCHAREST, name: "București", pop: popOf(BUCHAREST) ?? 0, rank: 0, rings: () => sectors.flatMap((c) => ringsOf(feat.get(c).geometry)) },
    ...u.map((r) => ({ code: r.siruta, name: r.name, pop: popOf(r.siruta) ?? 0, rank: RANK[r.tip_siruta], rings: () => ringsOf(feat.get(r.siruta).geometry) }))]
    .sort((a, b) => a.rank - b.rank || b.pop - a.pop || a.code.localeCompare(b.code));
  for (const c of cities) {
    let b = [180, 90, -180, -90];
    for (const r of c.rings()) for (const q of r) b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])];
    c.box = b;
  }
  const seatCount = cities.filter((c) => c.rank <= 1).length;
  let shownCities = new Set(), cityMs = 0;
  function placeCities() {
    if (citiesEl.hidden) return;
    const t0 = performance.now(), z = map.getZoom(), small = !wide(), zz = z - (small ? PHONE : 0);
    // seats: a budget at the country zoom, all of them from zoom 7.5; then one more rank at a time
    const budget = z >= 7.5 ? seatCount : z >= 6.6 ? (small ? 14 : 26) : small ? 6 : 13;
    const maxRank = zz >= RANK_ZOOM[4] ? 4 : zz >= RANK_ZOOM[2] ? 3 : 1;
    const vb = map.getBounds(), w = vb.getWest(), e = vb.getEast(), so = vb.getSouth(), n = vb.getNorth();
    const cand = [];
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      if (c.rank > maxRank) break;
      if (c.rank <= 1 && i >= budget) continue;
      if (c.box[2] < w || c.box[0] > e || c.box[3] < so || c.box[1] > n) continue;
      c.at ||= labelPoint(c.rings());
      if (c.at[0] < w || c.at[0] > e || c.at[1] < so || c.at[1] > n) continue;
      cand.push(c);
    }
    // new nodes first, then one read of their sizes, then the placement, then the writes
    const fresh = cand.filter((c) => !c.node);
    for (const c of fresh) { c.node = el("span", { class: `ring-city ring-city-${c.rank}` }, c.name); citiesEl.append(c.node); }
    for (const c of fresh) { c.w = c.node.offsetWidth; c.h = c.node.offsetHeight; }
    const kept = [], next = new Set(), max = MAX_NAMES[small ? 1 : 0];
    // from 700 px the text zone sits over the bottom of the map: no name goes under it
    const mr = mapEl.getBoundingClientRect(), sr = small ? null : story.getBoundingClientRect();
    for (const c of cand) {
      if (kept.length >= max) break;
      const p = map.project(c.at);
      let hit = !!sr && p.x + mr.left > sr.left - c.w / 2 && p.x + mr.left < sr.right + c.w / 2 && p.y + mr.top > sr.top - c.h / 2 && p.y + mr.top < sr.bottom + c.h / 2;
      if (!hit) for (const k of kept) if (Math.abs(k.x - p.x) < (k.w + c.w) / 2 + 6 && Math.abs(k.y - p.y) < (k.h + c.h) / 2 + 3) { hit = true; break; }
      if (hit) continue;
      kept.push({ x: p.x, y: p.y, w: c.w, h: c.h });
      next.add(c);
      c.node.style.transform = `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      if (!c.node.isConnected) citiesEl.append(c.node);
    }
    for (const c of fresh) if (!next.has(c)) c.node.remove();
    for (const c of shownCities) if (!next.has(c)) c.node.remove();
    shownCities = next;
    cityMs = performance.now() - t0;
  }
  function showCities(on) { if (citiesEl.hidden === !on) return; citiesEl.hidden = !on; if (on) placeCities(); }
  map.on("move", placeCities);
  placeCities();

  // ---------- the same without the map: the story as text and the neighbors table ----------
  function renderAlt() {
    if (!ring) { altInfo.textContent = t("map.alt.none"); altBody.replaceChildren(); return; }
    altInfo.textContent = `${t(ring.n === 1 ? "map.selected.one" : "map.selected", { name: ring.name, county: ring.countyName, code: ring.code, n: ring.n })} ${ring.type}, ${fmt(ring.area, 1)} km²`
      + (ring.pop === null ? "." : `, ${fmt(ring.pop)} ${t("map.people")}, ${fmt(ring.density, 0)} ${t("map.perkm2")}.`)
      + ` ${t("map.alt.urb", { year: ring.urbYear, cls: t(`map.degurba.${ring.degurba ?? "none"}`) })}`
      + (ring.whole ? ` ${t("map.whole.note", { n: fmt(3186), year: ring.year, urb_year: ring.urbYear })}` : "");
    const rows = [...ring.neighbors, ...ring.points].map((n) => ({ name: n.name, siruta: n.siruta, county: n.county, type: tip(TIP, n.tip),
      contact: t(`contact.${n.line ? "line" : "point"}`), km: n.km, share: n.line && ring.sharedKm ? (100 * n.km) / ring.sharedKm : null,
      pop: n.pop, density: n.density, urb: t(`map.degurba.${n.degurba ?? "none"}`), fua: n.fuaName, exclave: n.exclave ? t("yes") : t("no"), status: n.status, changed: n.changed ? t("yes") : t("no") }));
    const pts = pointsText(ring, t, fmt);
    // the same choice as the click in Bucharest, without a mouse: the whole city from a sector, the sectors from the whole
    const bucLinks = ring.whole
      ? [el("p", { class: "ring-buc-links" }, t("map.alt.sectors"), " ", ...sectors.flatMap((c, i) => [i ? ", " : "", el("a", { href: `#/?siruta=${c}` }, byCode.get(c).name)]), ".")]
      : ring.capital ? [el("p", { class: "ring-buc-links" }, el("a", { href: `#/?siruta=${BUCHAREST}` }, t("map.alt.whole.link")), ".")] : [];
    altBody.replaceChildren(...bucLinks,
      table(`${t("col.neighbors")}: ${ring.name}`, [
        { key: "name", label: t("col.name"), format: (v, r) => el("a", { href: `#/?siruta=${r.siruta}` }, v) },
        { key: "siruta", label: t("col.siruta") }, { key: "county", label: t("col.county") }, { key: "type", label: t("col.type") },
        { key: "contact", label: t("col.contact") }, { key: "km", label: t("col.border"), num: true, format: (v) => fmt(v, 3) },
        { key: "share", label: t("map.col.share"), num: true, format: (v) => (v === null ? "" : fmt(v, 1)) },
        { key: "pop", label: t("col.population", { year: ring.year }), num: true, format: (v) => (v === null ? "" : fmt(v)) },
        { key: "density", label: t("map.col.density"), num: true, format: (v) => (v === null ? "" : fmt(v, 0)) },
        { key: "urb", label: t("map.col.urb", { year: ring.urbYear }) }, { key: "fua", label: t("map.col.fua", { year: ring.urbYear }) },
        { key: "exclave", label: t("col.exclave") }, { key: "status", label: `${t("col.status")} (CC BY-SA 4.0)` },
        { key: "changed", label: t("col.statuschanged") }], rows),
      ...(pts ? [el("p", { class: "note" }, pts)] : []),
      el("h3", {}, t("map.alt.story")),
      el("ol", { class: "ring-storytext" }, STEPS.map((_, i) => { const s = stepText(ring, i, t, fmt); return el("li", {}, el("strong", {}, `${s.title} `), s.text); })),
      el("p", { class: "note" }, t("map.coming")));
  }

  // ---------- keyboard ----------
  sect.addEventListener("keydown", (e) => {
    if (!ring || e.altKey || e.ctrlKey || e.metaKey || e.target.closest(".combo") || e.target.closest(".ring-choose")) return;
    const inBar = e.target.closest(".ring-bar") && e.target.type !== "checkbox", onMap = e.target.closest(".maplibregl-canvas");
    const dot = e.target.classList.contains("ring-dot");
    const to = (i) => { e.preventDefault(); go(i); if (dot) dots[stepIdx].focus(); };
    if (e.key === "PageDown" || (inBar && e.key === "ArrowRight")) to(stepIdx + 1);
    else if (e.key === "PageUp" || (inBar && e.key === "ArrowLeft")) to(stepIdx - 1);
    else if (e.key === "Home") to(0);
    else if (e.key === "End") to(LAST);
    else if (e.key === "Escape" && playing) { stop(); texts(); }
    else if (e.key === " " && onMap) { e.preventDefault(); togglePlay(); }
  });

  // ---------- address: #/?siruta=54975&step=3 ----------
  async function bad(q, code) {
    deselect();
    let note = el("p", { class: "warn" }, t("map.badcode", { q }));
    if (code) {
      const row = (await siruta()).byCode.get(code);
      if (row) note = el("p", { class: "warn" }, t("map.notuat", { q: code, name: row.name, type: tip(TIP, row.tip) }), " ",
        el("a", { href: `#/lookup?siruta=${code}` }, t("map.notuat.link")), ".");
    }
    if (alive) msg.replaceChildren(note);
  }
  async function update(p) {
    const raw = p.get("siruta"), rawStep = p.get("step");
    msg.replaceChildren();
    if (raw === null || raw === "") { if (ring) deselect(); else texts(); return; }
    const { code } = normalizeSiruta(raw);
    if (!code || !known(code)) { await bad(raw, code); return; }
    let step;
    if (rawStep !== null) {
      step = /^\d+$/.test(rawStep) && +rawStep <= LAST ? +rawStep : null;
      if (step === null) { msg.replaceChildren(el("p", { class: "warn" }, t("map.badstep", { q: rawStep, max: LAST }))); step = 0; }
    }
    if (ring && ring.code === code) { if (step === undefined) go(0, { play: true }); else if (step !== stepIdx || playing) go(step); return; }
    await select(code, { step });
  }

  // for app/tests (map.mjs, perf.mjs): read-only view of the state, and the ring builder for the all-units run
  window.__uatMap = { map, geo: new Map([...feat].map(([s, f]) => [s, f.geometry])), cities: () => (citiesEl.hidden ? [] : [...shownCities]).map((c) => ({ code: c.code, name: c.name, pop: c.pop, rank: c.rank, at: c.at })), cityMs: () => cityMs,
    state: () => ({ code: ring?.code ?? null, step: stepIdx, playing, into, whole, n: ring?.n ?? 0, ms: ring?.ms ?? null, worker: workerOk }),
    build: (code) => { const m = describe(code); return local({ cityRings: m.codes.flatMap((c) => ringsOf(feat.get(c).geometry)), neighbors: m.neighbors.map((n) => ({ siruta: n.siruta, km: n.km, rings: ringsOf(feat.get(n.siruta).geometry) })) }); } };

  texts();
  if (!params.get("siruta")) fitCountry();
  await update(params);
  // The overview loads after the map is usable; it keeps its own search, counts and list of pages.
  overview(over).catch((e) => { console.error(e); over.append(el("p", { class: "warn", role: "alert" }, t("error.load"))); });

  return {
    update,
    destroy() {
      alive = false; token++; stop();
      scheme.removeEventListener("change", repaint);
      document.removeEventListener("pointerdown", outside);
      worker?.terminate();
      map.remove();
      delete window.__uatMap;
    },
  };
}
