// Home page: "What's around a city?". Pick any unit and its ring of neighbors is told in nine steps (the city, its
// longest shared border, the direct neighbors lighting up from that border in 500 m bands, the shared border as a
// chart of ordered bars, the neighbors side by side, the functional urban area, a summary, the county, any city). The overview of the app follows below.
//
// Rules this view keeps:
// - sources and layers are created once, when the view is mounted. A new city replaces the data of four small
//   sources and six filters; between steps only feature states, paint opacities and the camera change.
// - every step is a pure state (ring.js stateAt): opening a step directly shows the frame Play ends on.
// - the story as text and the table under the map carry the same content without the map or the animation.
// - This is the only interactive map of the app. A layer selector
//   above it switches between Population (the ring story), Travel times and Communes below the line
//   (app/js/layers/*.js, one interface). Every source and layer of every layer is created here, at mount; choosing a
//   layer changes only paint, feature states, filters, visibility, the legend, the card and the notes.
//   Address: #/?layer=travel&target=cj&siruta=X, #/?layer=threshold&t=2500&siruta=X; no layer = Population.
import { t, tip, lang } from "../i18n.js";
import { el, fmt, table, combobox, announce, reducedMotion } from "../ui.js";
import { uat, geo, labelPoints, neighborIndex, population, urbanisation, siruta, TIP, BUCHAREST } from "../data.js";
import { normalizeSiruta } from "../siruta-normalize.js";
import { buildRing, setNeighbors, ringsOf, outline, stateAt, lineUpTo, suggestions, STEPS } from "../ring/ring.js";
import { stepText, stepFigure, pointsText } from "../ring/steps.js";
import { borderBars } from "../charts/sharedborder.js";
import { multiples } from "../charts/multiples.js";
import overview from "./home.js";
import populationLayer from "../layers/population.js";
import { addFrame } from "../layers/frame.js";
import { HomeControl } from "../layers/home-control.js";
import travelLayer from "../layers/travel.js";
import thresholdLayer from "../layers/threshold.js";
import { foldCredits } from "../map-credits.js";

const maplibregl = window.maplibregl, d3 = window.d3;
// Romanian texts for the MapLibre controls, so the Romanian page has no English labels.
const LOCALE_RO = {
  "NavigationControl.ZoomIn": "Mărește", "NavigationControl.ZoomOut": "Micșorează",
  "NavigationControl.ResetBearing": "Readu nordul în sus", "AttributionControl.ToggleAttribution": "Arată sau ascunde atribuirea",
  "AttributionControl.MapFeedback": "Semnalează o problemă a hărții", "Map.Title": "Hartă",
  "FullscreenControl.Enter": "Ecran complet", "FullscreenControl.Exit": "Ieși din ecranul complet",
  "CooperativeGesturesHandler.WindowsHelpText": "Ține apăsat Ctrl și derulează ca să faci zoom pe hartă",
  "CooperativeGesturesHandler.MacHelpText": "Ține apăsat ⌘ și derulează ca să faci zoom pe hartă",
  "CooperativeGesturesHandler.MobileHelpText": "Mută harta cu două degete",
};
const COUNTRY = [[20.2, 43.6], [29.8, 48.3]];
const START = ["54975", "155243", "95060"]; // Cluj-Napoca, Timișoara, Iași
const EMPTY = { type: "FeatureCollection", features: [] };
const LAST = STEPS.length - 1;
const PHONE = 0.7; // on a phone each class of names appears this much later
const q32 = (a) => Math.round(Math.min(1, Math.max(0, a)) * 32) / 32;

export default async function (root, params) {
  const [u, g, idx, pop, urb, lbl] = await Promise.all([uat(), geo(), neighborIndex(), population(), urbanisation(), labelPoints()]);
  const labelAt = new Map(lbl.features.map((f) => [f.properties.s, f.geometry.coordinates]));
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
    onSelect: (it) => { msg.replaceChildren(); if (layerId !== "population") { layerPick(it.id, { push: true, fly: true }); return; } select(it.id, { push: true }).then(() => bPlay.focus()); },
    // Nothing in the list: try the text as a code written by a spreadsheet (054975, 5.4975E+04), else say so.
    onNoMatch: (q) => { const { code } = normalizeSiruta(q); if (code && known(code)) { msg.replaceChildren(); if (layerId !== "population") layerPick(code, { push: true, fly: true }); else select(code, { push: true }).then(() => bPlay.focus()); } else bad(q, code); } });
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
  // the layer selector: native radio buttons (one tab stop, arrow keys move and choose)
  const layerBox = el("fieldset", { class: "ring-layers" }, el("legend", {}, t("map.layer")));
  const layerZone = el("div", { class: "ring-zone ring-layerzone", hidden: true, role: "group", "aria-label": t("map.layer.panel") });
  const layerAlt = el("div", { class: "ring-layeralt", hidden: true });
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
  const perfNote = el("p", { class: "note", role: "status" });
  const keys = el("details", { class: "ring-keys" }, el("summary", {}, t("map.keys.title")),
    el("dl", {}, ["story", "anywhere", "ends", "play", "map"].flatMap((k) => [el("dt", {}, t(`map.keys.${k}.k`)), el("dd", {}, t(`map.keys.${k}`))])));
  const altHead = el("h2", { id: "ring-alt-title" }, t("map.alt.title"));
  const altInfo = el("p", { class: "note" }, t("map.alt.none"));
  const altBody = el("div");
  // the map with its boxes (legend, story, figure, chart): what the fullscreen button enlarges
  const ringWrap = el("div", { class: "ring-wrap" }, el("div", { class: "ring-mapbox" }, mapEl, labelsEl, chooser), story, figure, chart, layerZone);
  sect.append(el("div", { class: "ring-head" }, el("p", { class: "ring-intro" }, t("map.lead")), el("div", { class: "controls ring-search" }, box)), layerBox, msg, bar,
    ringWrap, perfNote, keys);
  const ringNotes = el("div", { class: "ring-notes" }, el("p", { class: "note" }, t("map.note.names")), el("p", { class: "note" }, t("map.note.length")), el("p", { class: "note" }, t("map.note.pop")),
      el("p", { class: "note" }, t("map.note.urb", { year: urb.year })),
      el("p", { class: "note" }, t("map.status_note")), el("p", { class: "note" }, t("edition")));
  const alt = el("section", { class: "ring-alt", "aria-labelledby": "ring-alt-title" }, altHead, altInfo, altBody, layerAlt, ringNotes);
  const over = el("section", { class: "ring-overview", "aria-labelledby": "use-home" });
  root.querySelector("h1")?.classList.add("ring-h1");
  root.append(sect, alt, over);

  // ---------- map: every source and layer is created here, once ----------
  const css = () => { const cs = getComputedStyle(sect); return (v) => cs.getPropertyValue(v).trim(); };
  let T = css();
  const map = new maplibregl.Map({
    container: mapEl, attributionControl: false, bounds: COUNTRY, fitBoundsOptions: { padding: 16 }, maxZoom: 12.5, minZoom: 4,
    maxBounds: [[13.5, 39.5], [36.5, 52.0]],  // the box the geographic frame fills: the map never shows past it
    fadeDuration: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
    locale: lang() === "ro" ? LOCALE_RO : undefined,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": T("--ring-sea") } }] },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new maplibregl.FullscreenControl({ container: ringWrap }), "top-right");
  map.addControl(new HomeControl({ label: lang() === "ro" ? "Toată țara" : "Whole country", onClick: () => fitCountry(true) }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left");
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: t("map.attribution") }), "bottom-right");
  let alive = true;
  await new Promise((res) => map.on("load", res));
  foldCredits(mapEl);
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
  // the same geographic frame as the story page (relief, rivers, borders and names outside the border; rivers and
  // physical names inside from zoom 7): js/layers/frame.js; it follows the theme in repaint()
  const geoFrame = await addFrame(map, { bg: T("--ring-sea"), halo: T("--ring-paper"), names: lang() === "en" ? "name_en" : "name_ro" }).catch(() => null);
  geoFrame?.setColors({ dark: matchMedia("(prefers-color-scheme: dark)").matches }); // names readable on a dark sea from the start
  map.addLayer({ id: "bands", type: "fill", source: "ring-bands", paint: { "fill-color": ramp(), "fill-opacity": fs(1) } });
  // the layers other than Population: their own sources and layers, empty and hidden, under the ring layers; and the
  // outline of the unit chosen on them
  const ctx = { map, mapEl, T: (v) => T(v), codes: [...feat.keys()] };
  const LAYERS = Object.fromEntries([populationLayer(ctx), travelLayer(ctx), thresholdLayer(ctx)].map((l) => [l.id, l]));
  for (const l of Object.values(LAYERS)) l.setup("bands");
  let layerId = "population", layerSel = null, layerToken = 0;
  const layerOpts = Object.fromEntries(Object.values(LAYERS).map((l) => [l.id, l.readParams(new URLSearchParams())]));
  map.addLayer({ id: "lyr-sel", type: "line", source: "uat", filter: none, layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": "#b3006b", "line-width": 3.5 } }, "bands");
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
  // ---------- names of the units: MapLibre symbols with its own collision detection ----------
  // No glyph server: without a "glyphs" URL MapLibre draws every glyph in the page (TinySDF) from the CSS font
  // families of text-font, so the names use the same serif as the rest of the map, with ș and ț as in the data.
  // The first name of each stack only sets the weight or style (MapLibre reads it from there); the browser skips it.
  // Order of the layers = priority at collision, top first: the selected unit, its neighbors (their visible names
  // are the DOM labels of the steps; this layer only keeps their place, at opacity 0), then Bucharest and the county
  // seats, the other municipalities, the towns and sectors, the communes; within a layer the larger population first.
  // Hierarchy after OpenMapTiles / OpenFreeMap place labels: rank decides the zoom a class appears from and its
  // size; within the class, a sort key decides who keeps the place.
  const SERIF = ["Georgia", "Noto Serif", "serif"];
  const NAMES = [ // id, rank, minzoom (desktop), size px, font
    ["names-0", 0, 0, 17, ["Bold", ...SERIF]], ["names-1", 1, 0, 15, ["Semibold", ...SERIF]], ["names-2", 2, 7.5, 13.5, SERIF],
    ["names-3", 3, 8, 12.5, SERIF], ["names-4", 4, 8.5, 11.5, ["Italic", ...SERIF]]];  // communes from 8.5 (was 10), towns from 8 (was 8.5), the same on the reform maps
  const NAME_LAYERS = ["names-sel", ...NAMES.map((n) => n[0])];
  const nameLayout = (size, font, extra = {}) => ({ "text-field": ["get", "n"], "text-font": font, "text-size": size, "text-padding": 6, "text-max-width": 30,
    "text-letter-spacing": 0.01, "symbol-sort-key": ["-", ["get", "p"]], ...extra });
  const halo = () => ({ "text-halo-color": T("--ring-paper"), "text-halo-width": 1.1, "text-halo-blur": 0.2 });
  map.addSource("names", { type: "geojson", data: lbl });
  const nameColor = (rank, picked = false) => T(rank === 4 || picked ? "--ring-muted" : "--ring-ink");
  for (const [id, rank, z, size, font] of [...NAMES].reverse()) {
    map.addLayer({ id, type: "symbol", source: "names", minzoom: z ? z + (wide() ? 0 : PHONE) : 0, filter: ["==", ["get", "r"], rank], layout: nameLayout(size, font, rank === 4 ? { "text-padding": ["interpolate", ["linear"], ["zoom"], 8.5, 44, 9.5, 24, 10.5, 10] } : rank === 3 ? { "text-padding": ["interpolate", ["linear"], ["zoom"], 8, 18, 9.5, 6] } : {}), // 14 Dec: names earlier, but sparse at first (the caps per band stay)
      paint: { "text-color": nameColor(rank), ...halo() } });
  }
  map.addLayer({ id: "names-ring", type: "symbol", source: "names", filter: none, layout: nameLayout(13, ["Italic", ...SERIF]), paint: { "text-opacity": 0 } });
  map.addLayer({ id: "names-sel", type: "symbol", source: "names", filter: none, layout: nameLayout(16, ["Bold", ...SERIF], { "text-padding": 8 }), paint: { "text-color": T("--ring-ink"), ...halo() } });
  // the base stays quiet once a unit is picked (muted, under the ink of the picked unit and of its neighbors)
  const nameFilters = (excluded) => {
    for (const [id, rank] of NAMES) {
      map.setFilter(id, ["all", ["==", ["get", "r"], rank], ["!", ["in", ["get", "s"], ["literal", excluded]]]]);
      map.setPaintProperty(id, "text-color", nameColor(rank, excluded.length > 0));
    }
  };
  const repaint = () => {
    T = css();
    if (layerId !== "population") { layerRepaint(); return; }
    map.setPaintProperty("bg", "background-color", T("--ring-sea")); geoFrame?.setColors({ bg: T("--ring-sea"), halo: T("--ring-paper"), dark: matchMedia("(prefers-color-scheme: dark)").matches });
    map.setPaintProperty("uat-fill", "fill-color", T("--ring-paper"));
    map.setPaintProperty("uat-line", "line-color", T("--ring-mesh"));
    map.setPaintProperty("bands", "fill-color", ramp());
    map.setPaintProperty("city-fill", "fill-color", T("--ring-city"));
    for (const id of ["borders-casing", "nb-casing"]) map.setPaintProperty(id, "line-color", T("--ring-paper"));
    for (const id of ["nb-line", "nb-hl", "fua-line", "county-line", "context-line", "borders", "trace", "city-line"]) map.setPaintProperty(id, "line-color", T("--ring-ink"));
    map.updateImage("fua-hatch", hatch());
    for (const [id, rank] of NAMES) { map.setPaintProperty(id, "text-color", nameColor(rank, !!ring)); map.setPaintProperty(id, "text-halo-color", T("--ring-paper")); map.setPaintProperty(id, "text-halo-width", 1.1); }
    map.setPaintProperty("names-sel", "text-color", T("--ring-ink")); map.setPaintProperty("names-sel", "text-halo-color", T("--ring-paper"));
  };
  // the same colors of the base, the outline, the names, on another layer (its fill comes from the layer)
  // the names on a colored layer, two kinds: on a dark fill near-white with no halo, on a light fill near-black with a thin
  // halo (5:1 or more on every fill of the three layers; the 12 px minimum stays). Population keeps the ink of its theme.
  function paintNames() {
    const L = LAYERS[layerId], dark = L && L.darkCodes ? L.darkCodes(layerOpts[layerId]) : null;
    if (!dark) return;
    const isDark = ["in", ["get", "s"], ["literal", dark]];
    for (const [id] of NAMES) {
      map.setPaintProperty(id, "text-color", ["case", isDark, "#f4f6f9", "#0a0907"]);
      map.setPaintProperty(id, "text-halo-width", ["case", isDark, 0, 0.6]);
    }
  }
  function layerRepaint() {
    map.setPaintProperty("bg", "background-color", T("--ring-sea")); geoFrame?.setColors({ bg: T("--ring-sea"), halo: T("--ring-paper"), dark: matchMedia("(prefers-color-scheme: dark)").matches });
    for (const [id, rank] of NAMES) { map.setPaintProperty(id, "text-color", nameColor(rank, false)); map.setPaintProperty(id, "text-halo-color", T("--ring-paper")); }
    map.setPaintProperty("names-sel", "text-color", T("--ring-ink")); map.setPaintProperty("names-sel", "text-halo-color", T("--ring-paper"));
    LAYERS[layerId].show(true, layerOpts[layerId]); paintNames();
  }
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", repaint);
  map.getCanvas().setAttribute("aria-label", t("map.region"));
  map.on("click", "uat-fill", (e) => {
    const s = e.features?.[0]?.properties.s;
    if (!s || !byCode.has(s)) return;
    if (layerId !== "population") { msg.replaceChildren(); layerPick(s, { push: true }); return; }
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
  // the units keep the values of the other layers as feature states too: only the ring's own key is removed
  const clearRingStates = () => { for (const k of states.keys()) if (k.startsWith("uat/")) map.removeFeatureState({ source: "uat", id: k.slice(4) }, "a"); };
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
    clearRingStates(); map.removeFeatureState({ source: "ring-bands" }); map.removeFeatureState({ source: "ring-borders" });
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
    // the DOM names of the neighbors sit on the same label points as the names layer, which keeps their place
    labels = ring.neighbors.slice(0, 15).map((n, i) => {
      const node = el("span", { class: "ring-name" }, n.name);
      labelsEl.append(node);
      return { node, at: labelAt.get(n.siruta), i, a: -1, w: node.offsetWidth, h: node.offsetHeight, hidden: false };
    });
    const named = labels.map((l) => ring.neighbors[l.i].siruta);
    map.setFilter("names-sel", ids([ring.code]));
    map.setFilter("names-ring", ids(named));
    nameFilters([ring.code, ...ring.codes, ...ring.neighbors.map((n) => n.siruta)]);
    for (const b of [bPrev, bPlay, bNext, bRestart, ...dots]) b.disabled = false;
    box.setValue(ring.whole ? t("map.bucharest") : ring.name);
    renderAlt();
    if (push) history.pushState(null, "", url(code, 0));
    announce(t(ring.n === 1 ? "map.selected.one" : "map.selected", { name: ring.name, county: ring.countyName, code, n: ring.n }));
    go(step ?? 0, { play: play ?? step === undefined, selected: true });
  }

  // The whole country, clear of the text zone that sits over the bottom of the map from 700 px up.
  function fitCountry(animate = false) {
    map.fitBounds(COUNTRY, { padding: wide() ? { top: 16, left: 16, right: 16, bottom: Math.min(story.offsetHeight + 56, mapEl.clientHeight * 0.4) } : 16,
      duration: animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 800 : 0 });
  }
  function deselect() {
    token++; stop(); closeChooser();
    ring = null; camKey = "";
    nameFilters([]);
    clearRingStates(); states.clear();
    for (const s of ["ring-bands", "ring-borders", "ring-lines", "ring-trace"]) map.getSource(s).setData(EMPTY);
    for (const l of ["nb-casing", "nb-line", "nb-hl", "city-fill", "fua-hatch"]) map.setFilter(l, none);
    for (const l of ["names-sel", "names-ring"]) map.setFilter(l, none);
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
    if (layerId !== "population") { layerTexts(); return; }
    bPlay.textContent = playing ? t("map.pause") : t("map.play");
    if (!ring) {
      title.textContent = t("map.none.title"); text.textContent = t("map.none.text");
      tryEl.replaceChildren(...tryLinks(START).slice(1)); tryEl.hidden = false; coming.hidden = true;
      figure.hidden = true; chart.hidden = true; chart.replaceChildren(); counter.textContent = "";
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
    if (layerId !== "population" || !ring || e.altKey || e.ctrlKey || e.metaKey || e.target.closest(".combo") || e.target.closest(".ring-choose")) return;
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
    if (layerId !== "population") layerPick(null); else deselect();
    let note = el("p", { class: "warn" }, t("map.badcode", { q }));
    if (code) {
      const row = (await siruta()).byCode.get(code);
      if (row) note = el("p", { class: "warn" }, t("map.notuat", { q: code, name: row.name, type: tip(TIP, row.tip) }), " ",
        el("a", { href: `#/lookup?siruta=${code}` }, t("map.notuat.link")), ".");
    }
    if (alive) msg.replaceChildren(note);
  }
  let shown = false;  // the first update() opens the page; later ones come from the reader
  async function update(p) {
    const asked = p.get("layer"), want = asked && LAYERS[asked] ? asked : "population";
    const opts = LAYERS[want].readParams(p);
    // changing the layer keeps the view: the chosen unit stays outlined, the map does not zoom to it (only a new unit,
    // or opening the page with a unit in the address, moves the camera)
    const switching = shown && layerId !== want;
    shown = true;
    msg.replaceChildren();
    await useLayer(want, opts);
    if (layerId !== want || !alive) return;
    const warns = [];
    if (asked !== null && !LAYERS[asked]) warns.push(t("map.layer.bad", { q: asked, list: Object.keys(LAYERS).join(", ") }));
    if (opts.bad) warns.push(t(want === "travel" ? "map.layer.badtarget" : "map.layer.badline", { q: opts.bad }));
    const warn = () => { if (warns.length) msg.append(...warns.map((w) => el("p", { class: "warn" }, w))); };
    if (want !== "population") {
      const raw = p.get("siruta");
      if (raw === null || raw === "") { layerPick(null); warn(); return; }
      const { code } = normalizeSiruta(raw);
      if (!code || !known(code)) { await bad(raw, code); warn(); return; }
      layerPick(code, { fly: !switching && layerSel !== code }); warn();
      return;
    }
    warn();
    await updateRing(p);
  }
  async function updateRing(p) {
    const raw = p.get("siruta"), rawStep = p.get("step");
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


  // ---------- layers: Population (the ring), Travel times, Communes below the line ----------
  const RING_ONLY = ["bands", "nb-casing", "nb-line", "nb-hl", "fua-hatch", "fua-line", "city-fill", "county-line", "context-line", "borders-casing", "borders", "trace", "city-line", "names-ring"];
  const layerUrl = (id, o, code) => {
    const q = new URLSearchParams();
    if (id !== "population") { q.set("layer", id); LAYERS[id].writeParams(q, o); }
    if (code) q.set("siruta", code);
    if (id === "population" && code && ring?.code === code) q.set("step", stepIdx);
    return `${location.pathname}${location.search}#/${q.toString() ? `?${q}` : ""}`;
  };
  const radios = Object.values(LAYERS).map((l) => {
    const r = el("input", { type: "radio", name: "ring-layer", value: l.id, id: `ring-layer-${l.id}`, checked: l.id === layerId });
    r.addEventListener("change", () => { if (r.checked) chooseLayer(l.id); });
    layerBox.append(el("label", { class: "ring-layer", for: r.id }, r, l.label()));
    return r;
  });
  // from the selector: the unit chosen stays chosen on the new layer
  function chooseLayer(id) {
    // the unit of the address (on Population the ring may still be building it)
    const asked = normalizeSiruta(new URLSearchParams(location.hash.split("?")[1] || "").get("siruta") || "").code;
    const code = layerId === "population" ? (asked && known(asked) ? asked : ring?.code ?? null) : layerSel;
    const u = layerUrl(id, layerOpts[id], code);
    history.pushState(null, "", u);
    update(new URLSearchParams(u.split("#")[1].split("?")[1] || ""));
  }
  async function useLayer(id, opts) {
    const L = LAYERS[id], same = id === layerId, my = ++layerToken;
    layerOpts[id] = { ...opts, bad: null };
    radios.forEach((r) => { r.checked = r.value === id; });
    if (same && id === "population") return;
    if (!same) {
      const pop = id === "population";
      if (!pop) { stop(); closeChooser(); }
      layerId = id;
      sect.dataset.layer = id;
      for (const l of RING_ONLY) map.setLayoutProperty(l, "visibility", pop ? "visible" : "none");
      map.setLayoutProperty("lyr-sel", "visibility", pop ? "none" : "visible");
      labelsEl.hidden = !pop;
      for (const b of [figure, chart, keys]) b.hidden = !pop;
      // the step bar keeps its place on every layer (hidden, not removed), so the map sits at the same place and height
      bar.hidden = false; bar.style.visibility = pop ? "" : "hidden";
      layerZone.hidden = pop; layerAlt.hidden = pop; altInfo.hidden = !pop; altBody.hidden = !pop; ringNotes.hidden = !pop;
      for (const l of Object.values(LAYERS)) if (l.id !== id) l.show(false);
      if (pop) {
        T = css(); repaint();
        nameFilters(ring ? [ring.code, ...ring.codes, ...ring.neighbors.map((n) => n.siruta)] : []);
        map.setFilter("names-sel", ring ? ["in", ["get", "s"], ["literal", [ring.code]]] : none);
        map.setFilter("uat-line", ring?.whole ? ["!", ["in", ["get", "s"], ["literal", ring.codes]]] : null);
        camKey = "";
        layerSel = null;
        return;
      }
      nameFilters([]);
      map.setFilter("uat-line", null);
      if (L.selColor) map.setPaintProperty("lyr-sel", "line-color", L.selColor);
      title.textContent = L.label(); text.textContent = t("loading"); tryEl.hidden = true; coming.hidden = true;
      layerZone.replaceChildren(); layerAlt.replaceChildren();
    }
    await L.load();
    if (my !== layerToken || !alive) return;
    L.show(true, layerOpts[id]); paintNames();
    layerTexts();
  }
  // the controls and the legend over the map, the card in the story zone, the notes under the map
  function layerTexts() {
    const L = LAYERS[layerId], o = layerOpts[layerId];
    layerZone.replaceChildren();
    L.controls(layerZone, o, (next) => {
      layerOpts[layerId] = next; L.show(true, next); paintNames();
      if (layerSel) L.pick(layerSel, next);
      history.replaceState(history.state, "", layerUrl(layerId, next, layerSel));
      layerTexts();
      layerZone.querySelector('[aria-pressed="true"]')?.focus();
      announce(`${title.textContent}. ${text.textContent}`);
    });
    L.legend(layerZone, o);
    const c = L.card(layerSel, o, layerSel === BUCHAREST ? "București" : byCode.get(layerSel)?.name);
    title.textContent = c.title; text.innerHTML = c.html; tryEl.hidden = true; coming.hidden = true;
    layerAlt.replaceChildren(); L.notes(layerAlt, o);
  }
  // one unit on a layer other than Population: its outline, its route (travel), its card; null clears it
  function layerPick(code, { push = false, fly = false } = {}) {
    const L = LAYERS[layerId], o = layerOpts[layerId];
    layerSel = code;
    const codes = !code ? [] : code === BUCHAREST ? sectors : [code];
    map.setFilter("lyr-sel", codes.length ? ["in", ["get", "s"], ["literal", codes]] : none);
    map.setFilter("names-sel", code ? ["in", ["get", "s"], ["literal", [code]]] : none);
    box.setValue(!code ? "" : code === BUCHAREST ? t("map.bucharest") : byCode.get(code).name);
    const b = L.pick(code, o);
    if (push) history.pushState(null, "", layerUrl(layerId, o, code));
    else history.replaceState(history.state, "", layerUrl(layerId, o, code));
    layerTexts();
    if (code && fly) map.fitBounds(b || bboxOf(codes), { padding: wide() ? { top: 40, bottom: Math.min(story.offsetHeight + 40, mapEl.clientHeight * 0.45), left: Math.min(layerZone.offsetWidth + 40, mapEl.clientWidth * 0.5), right: 50 } : 30,
      maxZoom: 10, duration: still() ? 0 : 800 });
    if (code) announce(`${title.textContent}. ${text.textContent}`);
  }
  // for app/tests (map.mjs, perf.mjs): read-only view of the state, and the ring builder for the all-units run
  window.__uatMap = { map, geo: new Map([...feat].map(([s, f]) => [s, f.geometry])), names: () => { const seen = new Map(); for (const f of map.queryRenderedFeatures({ layers: NAME_LAYERS })) if (!seen.has(f.properties.s)) seen.set(f.properties.s, { code: f.properties.s, name: f.properties.n, rank: f.layer.id === "names-sel" ? -1 : f.properties.r, pop: f.properties.p, layer: f.layer.id }); return [...seen.values()]; }, labelAt: (c) => labelAt.get(c),
    state: () => ({ code: ring?.code ?? null, step: stepIdx, playing, into, whole, n: ring?.n ?? 0, ms: ring?.ms ?? null, worker: workerOk }),
    layer: () => ({ id: layerId, opts: layerOpts[layerId], sel: layerSel }), layers: LAYERS, pick: (code) => layerPick(code),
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
