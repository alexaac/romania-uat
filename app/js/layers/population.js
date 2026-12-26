// Layer "Population" of the explorer map: what the map showed before the layers (14 Dec 2026), the ring of neighbors
// of a unit told in nine steps, with the population, the density and the urban area of each neighbor. The story itself
// (steps, Play, the ring sources and layers, the table) stays in app/js/views/map.js; this module only gives the base
// of the map its colors and keeps the same interface as travel.js and threshold.js.
import { lang } from "../i18n.js";

export default function populationLayer(ctx) {
  const { map } = ctx;
  return {
    id: "population",
    label: () => (lang() === "ro" ? "Populație" : "Population"),
    selColor: null, // the ring draws its own outline (city-line)
    setup() {},
    load() { return Promise.resolve(); },
    readParams() { return {}; },
    writeParams() {},
    show(on) {
      if (!on) return;
      map.setPaintProperty("uat-fill", "fill-color", ctx.T("--ring-paper"));
      map.setPaintProperty("uat-line", "line-color", ctx.T("--ring-mesh"));
    },
    pick() { return null; },
    // controls, legend, card and notes of this layer are the story bar, the step legend, the story text and the
    // neighbors table of map.js
    controls() {}, legend() {}, card() { return null; }, notes() {},
  };
}
