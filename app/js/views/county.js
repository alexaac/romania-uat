import { t, tip } from "../i18n.js";
import { el, fmt, table, useBox } from "../ui.js";
import { uat, adjacency, population, BUCHAREST, TIP } from "../data.js";

const d3 = window.d3;

export default async function (root, params) {
  root.append(useBox("county"));
  const [u, a, p] = await Promise.all([uat(), adjacency(), population()]);
  const popOf = (code) => p.byCode.get(code)?.population ?? null;
  const Y = { year: p.year };
  const byCode = new Map(u.map((r) => [r.siruta, r]));
  const counties = [...new Set(u.map((r) => r.county))].sort((x, y) => x.localeCompare(y, "ro"));
  const sel = el("select", { id: "county-pick" }, counties.map((c) => el("option", { value: c }, c)));
  sel.value = params.get("county") && counties.includes(params.get("county")) ? params.get("county") : "Cluj";
  const out = el("div");
  root.append(el("div", { class: "controls" }, el("div", {}, el("label", { for: "county-pick" }, t("county.pick")), sel)), out);

  const draw = () => {
    const c = sel.value;
    const inC = (s) => byCode.get(s)?.county === c;
    const pairs = a.filter((p) => inC(p.siruta_a) || inC(p.siruta_b));
    const internal = pairs.filter((p) => inC(p.siruta_a) && inC(p.siruta_b));
    const external = pairs.length - internal.length;
    const nb = d3.rollup(pairs.flatMap((p) => [[p.siruta_a, p], [p.siruta_b, p]]), (v) => v.length, (d) => d[0]);
    const nbOut = d3.rollup(pairs.filter((p) => !(inC(p.siruta_a) && inC(p.siruta_b))).flatMap((p) => [[p.siruta_a], [p.siruta_b]]),
      (v) => v.length, (d) => d[0]);
    const units = u.filter((r) => r.county === c);
    const byType = d3.rollups(units, (v) => v.length, (r) => tip(TIP, r.tip_siruta));
    const isBuc = units.some((r) => r.tip_siruta === "6");
    const popTotal = isBuc ? popOf(BUCHAREST) : d3.sum(units, (r) => popOf(r.siruta));
    out.replaceChildren(
      el("p", { role: "status" }, t("county.summary", { county: c, n: fmt(units.length), internal: fmt(internal.length), external: fmt(external) })),
      el("ul", { class: "stats" }, byType.map(([k, v]) => el("li", {}, el("strong", {}, fmt(v)), k))),
      el("p", {}, t(isBuc ? "county.pop.buc" : "county.pop", { ...Y, n: fmt(popTotal) })),
      isBuc ? el("p", { class: "note" }, t("pop.sector.note", { ...Y, n: fmt(popTotal) })) : "",
      table(`${t("county.pick")}: ${c}`, [
        { key: "name", label: t("col.name"), format: (v, r) => el("a", { href: `#/?siruta=${r.siruta}&step=3` }, v) },
        { key: "siruta", label: t("col.siruta") }, { key: "type", label: t("col.type") },
        { key: "area_km2", label: t("col.area"), num: true, format: (v) => fmt(v, 1) },
        { key: "pop", label: t("col.population", Y), num: true, format: (v) => fmt(v) },
        { key: "nb", label: t("col.neighbors"), num: true }, { key: "out", label: t("col.outside"), num: true }],
      units.map((r) => ({ ...r, type: tip(TIP, r.tip_siruta), pop: popOf(r.siruta),
        nb: nb.get(r.siruta) || 0, out: nbOut.get(r.siruta) || 0 }))));
    history.replaceState(null, "", `#/county?county=${encodeURIComponent(c)}`);
  };
  sel.addEventListener("change", draw);
  draw();
}
