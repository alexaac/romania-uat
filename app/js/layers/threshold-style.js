// One place for the colors and the legend of "Communes below the line", read by the explorer layer (threshold.js)
// and by the map stories (js/stories/uat-story-map.js and uat-legend.js), so both maps show the same values.
// Kind of a unit for a line: 0 not assessed (town, municipality, Bucharest sector), 1 commune at or above the line,
// 2 commune below it, 3 commune below it with no same-county neighbor below (the "groups" step of the story only).
export const THRESHOLDS = [1500, 2500, 3000];
// Contrast (WCAG 1.4.11, 3:1 for graphics): "above" sits between "below" and "na", so it is set to clear both:
// above / below 3.04, above / na 3.04, the above circle on the page background 3.57 (was #6d8cac: 3.35, 2.76, 3.24).
// The gate is in app/tests/layers.mjs.
export const COLORS = {
  below: "#123a5e", alone: "#2f8f83", above: "#6884a7", na: "#e4e4e7",
  sel: "#b3006b", nb: "#d9822b", line: "#d9d8e0", areaLine: "#ffffff", bg: "#f6f6f8", fill: "#eeedf2", dotNa: "#6b6a73",
};
const c = COLORS;
// the kind of a unit for a line, from one row of reform_package.csv
export const kindOf = (row, th) => (String(row.threshold_applies) !== "1" ? 0 : String(row[`below_${th}_domicile`]) === "1" ? 2 : 1);
// MapLibre expressions from an expression that gives the kind (["get", "k15"] or ["feature-state", "k15"])
export const fillExpr = (k) => ["match", k, 3, c.alone, 2, c.below, 1, c.above, c.na];
export const dotExpr = (k) => ["match", k, 3, c.alone, 2, c.below, 1, c.above, "rgba(0,0,0,0)"];
export const dotStrokeExpr = (k) => ["match", k, 0, c.dotNa, "#ffffff"];
// The legend of the areas as rows { color, text, outline }; the texts come from the page (English on the story,
// English or Romanian in the explorer). tx: { belowGroup(th), belowAlone(th), below(th), above(th), na }
export const areaRows = (th, grp, tx) => [
  ...(grp ? [{ color: c.below, text: tx.belowGroup(th) }, { color: c.alone, text: tx.belowAlone(th) }] : [{ color: c.below, text: tx.below(th) }]),
  { color: c.above, text: tx.above(th) }, { color: c.na, text: tx.na }];
export const pickRow = (text) => ({ outline: c.sel, text });
// The population circles of the map stories: one size at every zoom, so their legend is the same on every step. The
// circle's area is proportional to the population: radius = k * sqrt(population) px, never under `min` px (the
// smallest communes). circleRadius gives the pixels (the legend), circleRadiusExpr the same as a MapLibre expression
// (the map); app/tests/stories.mjs checks that both give the same radius.
export const CIRCLE = { k: 0.06, min: 1.5 };
export const circleRadius = (p) => Math.max(CIRCLE.min, CIRCLE.k * Math.sqrt(p));
export const circleRadiusExpr = (p) => ["max", CIRCLE.min, ["*", CIRCLE.k, ["sqrt", p]]];
// English texts of the story page, kept here so the story and the explorer (in English) read the same
const nf = (n) => Number(n).toLocaleString("en-US");
export const EN = {
  belowGroup: (th) => `Below ${nf(th)}, next to another below`, belowAlone: (th) => `Below ${nf(th)}, no neighbor below`,
  below: (th) => `Commune below ${nf(th)}`, above: (th) => `Commune, ${nf(th)} or more`, na: "Not assessed (town, municipality, sector)",
};
