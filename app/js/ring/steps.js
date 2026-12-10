// The texts of the nine steps for one city, from the same numbers for every unit. No DOM: t() and fmt() are passed
// in, so the sentences can be checked for all 3,186 units without a browser (app/tests/ring.test.mjs).
import { STEPS } from "./ring.js";

// Romanian puts "de" between a numeral and its noun from 20 up, except when the last two digits are 01 to 19.
export const roDe = (n) => (n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? " de" : "");

// ring: { name, type, countyName, capital (Bucharest or one of its sectors), whole (Bucharest as six sectors), n, top,
//         sharedKm, edge, points, biggest, countyUnits, out, year, neighbors,
//         fua: { kind: "own" | "member" | "sector" | "none", name, units, inRing, total }, urbYear }
export function stepText(ring, i, t, fmt) {
  const id = STEPS[i].id, n = ring.n;
  const v = {
    city: ring.name, n: fmt(n), de: roDe(n), top: ring.top?.name ?? "", top_km: ring.top ? fmt(ring.top.km, 1) : "",
    shared_km: fmt(ring.sharedKm, 1), year: ring.year, county: ring.countyName,
    county_units: fmt(ring.countyUnits), county_de: roDe(ring.countyUnits),
    biggest: ring.biggest?.name ?? "", biggest_pop: ring.biggest ? fmt(ring.biggest.pop) : "", pop_de: ring.biggest ? roDe(ring.biggest.pop) : "",
    out: fmt(ring.out), type: ring.type, urb_year: ring.urbYear,
    fua: ring.fua.name ?? "", fua_units: fmt(ring.fua.units ?? 0), fua_de: roDe(ring.fua.units ?? 0),
    fua_in: fmt(ring.fua.inRing ?? 0), in_de: roDe(ring.fua.inRing ?? 0), fua_total: fmt(ring.fua.total), total_de: roDe(ring.fua.total),
  };
  const one = n === 1 ? ".one" : "";
  let title = t(`map.s.${id}.title${id === "neighbors" ? one : ""}`, v), text;
  if (id === "city") text = t(ring.whole ? "map.s.city.whole" : ring.capital ? "map.s.city.sector" : "map.s.city", v);
  else if (id === "border") text = t("map.s.border", v);
  else if (id === "neighbors") text = t(`map.s.neighbors${one}`, v) + (ring.edge ? ` ${t("map.s.neighbors.edge")}` : "");
  else if (id === "end") text = t(`map.s.end${one}`, v);
  else if (id === "side") text = t("map.s.side", v);
  else if (id === "fua") {
    const f = ring.fua;
    text = t(`map.s.fua.${f.kind}`, v);
    if (f.kind !== "none") {
      const k = f.inRing;
      if (n > 0) text += ` ${t(k === n ? `map.s.fua.in.all${one}` : k === 0 ? `map.s.fua.in.none${one}` : k === 1 ? "map.s.fua.in.one" : "map.s.fua.in", v)}`;
      text += ` ${t("map.s.fua.honest", v)}`;
    }
  } else if (id === "summary") text = t(n === 1 ? "map.s.summary.one" : ring.biggest === ring.top ? "map.s.summary.same" : "map.s.summary", v);
  else if (id === "county") {
    // Bucharest as a whole is not in a county: it is the municipality at county level, so it gets its own sentence
    text = t(ring.whole ? "map.s.county.whole" : ring.capital ? "map.s.county.capital" : "map.s.county", v);
    if (ring.out > 0 && !ring.whole) text += ` ${t(ring.out === n ? "map.s.county.out.all" : ring.out === 1 ? "map.s.county.out.one" : "map.s.county.out", v)}`;
  } else text = t("map.s.any", v);
  return { title, text };
}

// The sentence about the units that touch only at a point (they are listed, not lit).
export const pointsText = (ring, t, fmt) => (ring.points.length
  ? t(ring.points.length === 1 ? "map.points.one" : "map.points", { k: fmt(ring.points.length), city: ring.name, names: ring.points.map((p) => p.name).join(", ") })
  : "");

// The figure of a step (value and label), or null.
export function stepFigure(ring, i, t, fmt) {
  const f = STEPS[i].figure;
  if (!f || !ring.n) return null;
  if (f === "top") return { value: `${fmt(ring.top.km, 1)} km`, label: t("map.fig.top", { top: ring.top.name }) };
  if (f === "shared") return { value: fmt(ring.sharedKm, 1), label: t(ring.edge ? "map.fig.shared.edge" : "map.fig.shared") };
  if (f === "n") return { value: fmt(ring.n), label: t(ring.n === 1 ? "map.fig.n.one" : "map.fig.n") };
  if (f === "fua") return ring.fua.kind === "none" ? null : { value: fmt(ring.fua.units), label: t("map.fig.fua", { fua: ring.fua.name }) };
  if (f === "county") return { value: fmt(ring.countyUnits), label: t(ring.whole ? "map.fig.county.whole" : ring.capital ? "map.fig.county.capital" : "map.fig.county", { county: ring.countyName }) };
  return null;
}
