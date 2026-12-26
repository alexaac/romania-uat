// Layer "Communes below the line" of the explorer map: Romania's 2,862 communes by a population line (1,500, 2,500
// or 3,000 inhabitants by registered address, 1 January 2026), with the colors of the map stories (story.html), both
// read from threshold-style.js. Towns, municipalities and Bucharest sectors are gray, not assessed. The card of a
// commune links to its own map story (story.html?id=commune&siruta=).
// Rules: no source or layer of its own; the kinds of the 3,186 units are feature states on the "uat" source, set once
// when the layer is first chosen; a new line only changes the fill color of uat-fill.
import { lang } from "../i18n.js";
import { el, fmt } from "../ui.js";
import { csv } from "../data.js";
import { THRESHOLDS, COLORS, kindOf, fillExpr, areaRows, EN } from "./threshold-style.js";

const TX = {
  en: { label: "Communes below the line", line: "Population line (inhabitants, strictly below)",
    h: (th) => `Communes below ${fmt(th)} inhabitants`, pick: "The unit you chose",
    // short rows for the small map box (the story page keeps the longer EN rows of threshold-style.js)
    legend: { ...EN, below: (th) => `Below ${fmt(th)}`, above: (th) => `${fmt(th)} or more`, na: "Town, city or sector" },
    hint: "Click a unit on the map, or type its name in the box, to see which side of each line it is on.",
    pop: (n) => `${fmt(n)} inhabitants by registered address (domicile), 1 January 2026.`,
    side: (th, below) => `${below ? "Below" : "At or above"} ${fmt(th)}`,
    na: (n) => `<strong>${n}</strong> is a town, a municipality or a Bucharest sector: the population lines apply to communes only.`,
    story: "Open its story", count: (n, all, th) => `${fmt(n)} of Romania's ${fmt(all)} communes have fewer than ${fmt(th)} inhabitants (registered address, 1 January 2026).`,
    lines: (a) => `The other lines: ${a}.`,
    storyLink: "The map story, for any commune:", storyPage: "Below the line",
    limits: "Measurements only, no recommendation. The resident population of the 2021 census is not included: the INS tables state no license.",
    bad: (m) => `Data error: ${m}. Nothing is shown rather than something wrong.` },
  ro: { label: "Comunele sub linie", line: "Linia de populație (locuitori, strict sub)",
    h: (th) => `Comune sub ${fmt(th)} de locuitori`, pick: "Unitatea aleasă",
    legend: { belowGroup: (th) => `Sub ${fmt(th)}, lângă alta sub linie`, belowAlone: (th) => `Sub ${fmt(th)}, fără vecin sub linie`,
      below: (th) => `Sub ${fmt(th)}`, above: (th) => `${fmt(th)} sau mai mult`, na: "Oraș, municipiu sau sector" },
    hint: "Apasă pe o unitate de pe hartă sau scrie-i numele în casetă ca să vezi de ce parte a fiecărei linii este.",
    pop: (n) => `${fmt(n)} locuitori după domiciliu, 1 ianuarie 2026.`,
    side: (th, below) => `${below ? "Sub" : "La sau peste"} ${fmt(th)}`,
    na: (n) => `<strong>${n}</strong> este oraș, municipiu sau sector al Bucureștiului: liniile de populație se aplică doar comunelor.`,
    story: "Deschide povestea ei", count: (n, all, th) => `${fmt(n)} din cele ${fmt(all)} de comune ale României au sub ${fmt(th)} de locuitori (după domiciliu, 1 ianuarie 2026).`,
    lines: (a) => `Celelalte linii: ${a}.`,
    storyLink: "Povestea pe hartă, pentru orice comună:", storyPage: "Sub linie",
    limits: "Doar măsurători, nicio recomandare. Populația rezidentă de la recensământul din 2021 nu e inclusă: tabelele INS nu au o licență declarată.",
    bad: (m) => `Eroare de date: ${m}. Nu arătăm nimic în loc să arătăm ceva greșit.` } };
const kk = (th) => `k${String(th).slice(0, 2)}`;

export default function thresholdLayer(ctx) {
  const { map } = ctx;
  const L = () => TX[lang()] || TX.en;
  const R = new Map();
  let loaded = null, comm = [], bad = null;
  return {
    id: "threshold",
    label: () => L().label,
    selColor: COLORS.sel,
    setup() {},
    load() {
      if (loaded) return loaded;
      loaded = (async () => {
        const rows = await csv("cc-by-4.0/reform_package.csv");
        // the table is checked before it is drawn: one row per unit of the map, else the layer says so and colors nothing
        if (rows.length !== ctx.codes.length) { bad = `reform_package.csv has ${rows.length} rows, expected ${ctx.codes.length}`; return; }
        for (const r of rows) R.set(String(r.siruta), r);
        comm = rows.filter((r) => String(r.threshold_applies) === "1");
        for (const s of ctx.codes) { const r = R.get(s); if (r) map.setFeatureState({ source: "uat", id: s }, Object.fromEntries(THRESHOLDS.map((th) => [kk(th), kindOf(r, th)]))); }
      })();
      return loaded;
    },
    readParams(p) { const t = p.get("t"); const th = +t; return { th: THRESHOLDS.includes(th) ? th : 1500, bad: t !== null && !THRESHOLDS.includes(th) ? t : null }; },
    writeParams(q, o) { if (o.th !== 1500) q.set("t", o.th); },
    show(on, o) {
      if (!on) return;
      map.setPaintProperty("uat-fill", "fill-color", fillExpr(["coalesce", ["feature-state", kk(o.th)], 0]));
      map.setPaintProperty("uat-line", "line-color", COLORS.areaLine);
    },
    pick() { return null; },
    count(th) { return comm.filter((r) => kindOf(r, th) === 2).length; },
    controls(box, o, onChange) {
      const T = L();
      box.append(el("div", { class: "tt-seg", role: "group", "aria-label": T.line },
        ...THRESHOLDS.map((th) => el("button", { type: "button", "aria-pressed": String(th === o.th), "data-th": th, onclick: () => onChange({ ...o, th }) }, fmt(th)))));
    },
    // the units on the dark fill (below the line): their names turn light (see paintNames in views/map.js)
    darkCodes(o) { const out = []; for (const s of ctx.codes) { const r = R.get(s); if (r && kindOf(r, o.th) === 2) out.push(s); } return out; },
    legend(box, o) {
      const T = L(), sw = (r) => el("span", { class: "tt-sw", style: r.outline ? `border:3px solid ${r.outline};background:transparent` : `background:${r.color}` });
      box.append(el("p", { class: "ring-chart-title" }, T.h(o.th)), el("ul", { class: "tt-legend", "aria-label": T.h(o.th) },
        ...[...areaRows(o.th, false, T.legend), { outline: COLORS.sel, text: T.pick }].map((r) => el("li", {}, sw(r), r.text))));
    },
    card(code, o, name) {
      const T = L();
      if (bad) return { title: T.label, html: `<span class="warn" role="alert">${T.bad(bad)}</span>` };
      if (!code) return { title: T.label, html: `${T.count(this.count(o.th), comm.length, o.th)} ${T.hint}` };
      const r = R.get(code), n = r?.name || name || code;
      if (!r || String(r.threshold_applies) !== "1") return { title: n, html: T.na(n) };
      const sides = THRESHOLDS.map((th) => `${th === o.th ? "<strong>" : ""}${T.side(th, kindOf(r, th) === 2)}${th === o.th ? "</strong>" : ""}`).join(", ");
      return { title: `${n}, ${r.county}`, html: `${T.pop(r.pop_domicile_2026)} ${sides}. <a class="ring-storyof" href="story.html?id=commune&lang=${lang()}&siruta=${code}">${T.story}</a>` };
    },
    notes(box, o) {
      const T = L();
      if (bad) return;
      const others = THRESHOLDS.filter((th) => th !== o.th).map((th) => `${fmt(this.count(th))} / ${fmt(th)}`).join(", ");
      box.append(el("p", {}, `${T.count(this.count(o.th), comm.length, o.th)} ${T.lines(others)}`),
        el("p", { class: "note" }, `${T.storyLink} `, el("a", { href: `story.html?id=commune&lang=${lang()}` }, T.storyPage), "."),
        el("p", { class: "note" }, T.limits));
    },
  };
}
