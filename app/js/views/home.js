import { t, tip } from "../i18n.js";
import { el, fmt, useBox, combobox } from "../ui.js";
import { uat, adjacency, siruta, population, TIP, BUCHAREST } from "../data.js";
import { normalizeSiruta } from "../siruta-normalize.js";

const LIST = ["charts", "county", "bucharest", "changes", "seats", "join", "lookup", "downloads", "credits"];
const ENTRIES = [["lookup", "home.entry.place"], ["join", "home.entry.table"], ["downloads", "home.entry.files"]];

// The overview of the app. It sits below the map on the home page (views/map.js calls it), under its own heading.
export default async function (root) {
  root.append(useBox("home"));
  const [u, a, s, p] = await Promise.all([uat(), adjacency(), siruta(), population()]);

  // The same search as the SIRUTA lookup page: choosing a result opens it there.
  const msg = el("div", { "aria-live": "polite" });
  const countyName = (r) => s.counties.get(r.jud)?.name ?? "";
  const items = s.rows.map((r) => ({ id: r.siruta, label: r.name, hint: `${tip(TIP, r.tip)}, ${countyName(r)}, ${r.siruta}` }));
  const go = (code) => { location.hash = `#/lookup?siruta=${code}`; };
  const box = combobox({ id: "home-pick", label: t("lookup.pick"), placeholder: t("lookup.placeholder"), items,
    onSelect: (it) => go(it.id),
    onNoMatch: (q) => {
      const { code } = normalizeSiruta(q);
      if (code && s.byCode.has(code)) go(code);
      else msg.replaceChildren(el("p", { class: "warn" }, t("lookup.none", { q })));
    } });
  box.querySelector("input").addEventListener("input", () => msg.replaceChildren());

  // Population of the 3,186 units: the Bucharest total row (179132) is the sum of the six sectors, so it is left out.
  const uatCodes = new Set(u.map((r) => r.siruta));
  const popTotal = p.rows.reduce((x, r) => x + (uatCodes.has(r.siruta) && r.siruta !== BUCHAREST ? r.population || 0 : 0), 0);

  root.append(el("div", { class: "controls home-search" }, box), msg,
    el("h2", {}, t("home.counts")),
    el("ul", { class: "stats" },
      el("li", {}, el("strong", {}, fmt(u.length)), t("home.n_uat")),
      el("li", {}, el("strong", {}, fmt(popTotal)), t("home.n_pop", { n: fmt(u.length), year: p.year })),
      el("li", {}, el("strong", {}, fmt(a.length)), t("home.n_pairs")),
      el("li", {}, el("strong", {}, fmt(s.rows.length)), t("home.n_siruta"))),
    el("h2", {}, t("home.views")),
    el("ul", { class: "entries" }, ENTRIES.map(([k, label]) => el("li", {}, el("a", { href: `#/${k}` }, t(label))))),
    el("h3", { class: "pages-title" }, t("home.pages")),
    el("ul", { class: "cards" }, LIST.map((k) => el("li", {},
      el("a", { href: `#/${k}` }, el("strong", {}, t(`nav.${k}`)), el("p", {}, t(`${k}.card`)))))));
}
