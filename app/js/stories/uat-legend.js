// "Layers and legend" of the UAT map stories. The box itself is the map stories' own (layout/legend.js of
// @orizont3d/maplibre-story, built by its openStoryPage, as in the examples); this file gives it what to list:
// - the place (`uatPlace`): each module's title and legend items, the colors of threshold-style.js;
// - each step's modules (`stepModules`), read from the story's own layer states (story.json, with the end of its fades
//   and the reader's choice in a card), so the box lists only what the map shows on that step;
// - the sizes of the population circles (`sizeLegend`), drawn with circleRadius, the function the map's circles use.
// The symbol follows the layer's geometry: an area a square, a line a line, a circle a dot.
import { layerStateAt } from "@orizont3d/maplibre-story";
import { COLORS, circleRadius } from "../layers/threshold-style.js";

const T = {
  en: {
    areas: (t) => `Areas: the ${t} line`, groups: "Areas: small communes and their neighbors",
    below: (t) => `Commune below ${t}`, above: (t) => `Commune, ${t} or more`, na: "Not assessed (town, municipality, sector)",
    belowGroup: (t) => `Below ${t}, next to another below`, belowAlone: (t) => `Below ${t}, no neighbor below`,
    circles: "Circles: population of each unit (outline)", dots: "Circles: population, colored by class",
    hl: "Highlights", ex: "Example commune", nb: "Same-county neighbor", chosen: "Outline: the unit you chose",
    size: (v) => `Circle sizes: ${v} people`, sizeNote: "The same sizes on every step. Circle area is proportional to population; the smallest communes are drawn at a minimum size.",
    outline: "White outline on the dark areas.",
  },
  ro: {
    areas: (t) => `Arii: pragul de ${t}`, groups: "Arii: comunele mici și vecinii lor",
    below: (t) => `Comună sub ${t}`, above: (t) => `Comună, ${t} sau mai mult`, na: "Neevaluat (oraș, municipiu, sector)",
    belowGroup: (t) => `Sub ${t}, lângă alta sub linie`, belowAlone: (t) => `Sub ${t}, fără vecin sub linie`,
    circles: "Cercuri: populația fiecărei unități (contur)", dots: "Cercuri: populația, colorate după clasă",
    hl: "Evidențieri", ex: "Comuna exemplu", nb: "Vecin din același județ", chosen: "Contur: unitatea aleasă",
    size: (v) => `Mărimea cercurilor: ${v} locuitori`, sizeNote: "Aceleași mărimi la fiecare pas. Aria cercului e proporțională cu populația; comunele cele mai mici au o mărime minimă.",
    outline: "Contur alb pe ariile închise.",
  },
};
export const SIZES = [1500, 20000, 100000];
const LINES = [1500, 2500, 3000];
// the layers the box reads (uat-story-map.js)
const IDS = ["st-1500", "st-2500", "st-3000", "st-alone", "st-plain", "st-circles", "st-dots", "st-sel-plain", "st-sel-line", "st-nb-line"];
const OPACITY = { fill: "fill-opacity", line: "line-opacity", circle: "circle-stroke-opacity" };

/** The place the box reads (`place` of openStoryPage): each module's title and legend items in `lang`. */
export function uatPlace(lang, bbox) {
  const L = T[lang] ?? T.en, nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US"), f = (n) => nf.format(n);
  const area = (color, label) => ({ kind: "fill", color, label }), point = (color, label) => ({ kind: "point", color, label }), line = (color, label) => ({ kind: "line", color, label });
  const titles = {}, legends = {};
  for (const t of LINES) { titles[`areas-${t}`] = L.areas(f(t)); legends[`areas-${t}`] = [area(COLORS.below, L.below(f(t))), area(COLORS.above, L.above(f(t))), area(COLORS.na, L.na)]; }
  titles.groups = L.groups;
  legends.groups = [area(COLORS.below, L.belowGroup(f(1500))), area(COLORS.alone, L.belowAlone(f(1500))), area(COLORS.above, L.above(f(1500))), area(COLORS.na, L.na)];
  titles.circles = L.circles; legends.circles = [];
  titles.dots = L.dots; legends.dots = [point(COLORS.below, L.below(f(1500))), point(COLORS.above, L.above(f(1500))), point(COLORS.dotNa, L.na)];
  for (const m of ["hl-ex", "hl-ex-nb", "hl-nb", "hl-chosen"]) titles[m] = L.hl;
  legends["hl-ex"] = [line(COLORS.sel, L.ex)];
  legends["hl-ex-nb"] = [line(COLORS.sel, L.ex), line(COLORS.nb, L.nb)];
  legends["hl-nb"] = [line(COLORS.nb, L.nb)];
  legends["hl-chosen"] = [line(COLORS.sel, L.chosen)];
  return { place: { bbox }, layers: {}, legends, titles };
}

/** The layers as the map has them before any step: their visibility and opacity, the base of every step's states. */
export function mapDefaults(map) {
  return Object.fromEntries(IDS.filter((id) => map.getLayer(id)).map((id) => {
    const l = map.getLayer(id), p = OPACITY[l.type], o = p ? map.getPaintProperty(id, p) : 1;
    return [id, { visible: map.getLayoutProperty(id, "visibility") !== "none", opacity: typeof o === "number" ? o : 1 }];
  }));
}

/** The modules step i shows, in the box's order (areas, circles, highlights): its layer states over the map's own
 *  (`base`), each fade at its end, and `chosen` (the layers of the reader's choice in the card, if any). */
export function stepModules(story, i, base, chosen = null) {
  const own = layerStateAt(story, i), st = {};
  for (const id of new Set([...Object.keys(base), ...Object.keys(own)])) st[id] = { ...base[id], ...own[id] };
  for (const m of story.steps[i]["x-motion"] ?? []) if (m.type === "fade" && m.layer && st[m.layer] && /opacity$/.test(m.property ?? "")) st[m.layer] = { ...st[m.layer], opacity: m.to };
  for (const [id, s] of Object.entries(chosen ?? {})) st[id] = { ...st[id], ...s };
  const on = (id) => !!st[id] && st[id].visible !== false && (st[id].opacity ?? 1) > 0;
  const mods = [];
  if (on("st-1500") && !((st["st-plain"]?.opacity ?? 0) >= 0.5)) mods.push(on("st-alone") ? "groups" : `areas-${on("st-3000") ? 3000 : on("st-2500") ? 2500 : 1500}`);
  if (on("st-circles")) mods.push("circles");
  if (on("st-dots")) mods.push("dots");
  const ex = on("st-sel-plain") || on("st-sel-line"), nb = on("st-nb-line");
  if (story.steps[i]["x-explore"]) mods.push("hl-chosen");
  else if (ex || nb) mods.push(ex && nb ? "hl-ex-nb" : ex ? "hl-ex" : "hl-nb");
  return mods;
}

/** The sizes of the population circles, for the circles' part of the box: the radii the map draws (circleRadius). */
export function sizeLegend(lang, { outline = false } = {}) {
  const L = T[lang] ?? T.en, nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US");
  const rs = SIZES.map(circleRadius), base = Math.ceil(Math.max(...rs) * 2) + 2;
  let x = 2;
  const g = SIZES.map((p, i) => {
    const r = rs[i], w = Math.max(2 * r, 48), cx = x + w / 2; x += w + 8;
    return `<circle cx="${cx}" cy="${base - r}" r="${r}" data-pop="${p}" fill="none" stroke="currentColor" stroke-width="1.2"/><text x="${cx}" y="${base + 14}" text-anchor="middle" font-size="12" fill="currentColor">${nf.format(p)}</text>`;
  }).join("");
  const box = document.createElement("div");
  box.className = "lg-size";
  box.innerHTML = `<svg width="${Math.ceil(x)}" height="${base + 20}" role="img" aria-label="${L.size(SIZES.map((p) => nf.format(p)).join(", "))}">${g}</svg>`;
  const note = document.createElement("p");
  note.className = "lg-note";
  note.textContent = outline ? `${L.sizeNote} ${L.outline}` : L.sizeNote;
  box.append(note);
  return box;
}
