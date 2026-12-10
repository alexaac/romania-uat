import { t, tip, lang } from "../i18n.js";
import { el, fmt, table, useBox, chartFrame } from "../ui.js";
import { uat, siruta, population, BUCHAREST, TIP, REGIONS } from "../data.js";
import { sunburst } from "../charts/sunburst.js";
import { radialTree } from "../charts/tree.js";
import { beeswarm } from "../charts/beeswarm.js";
import { radialBars } from "../charts/radialbars.js";

const d3 = window.d3;
const LOC_TIPS = new Set(["9", "10", "11", "17", "18", "19", "22", "23"]);
const group = (tipCode) => (tipCode === "1" || tipCode === "4" ? "mun" : tipCode === "2" ? "town" : tipCode === "3" ? "com" : "sec");
const COLOR = { mun: "var(--t-mun)", town: "var(--t-town)", com: "var(--t-com)", sec: "var(--t-sec)" };
const GLABEL = () => ({ mun: t("col.municipality"), town: t("col.town"), com: t("col.commune"), sec: t("col.sector") });

function legend() {
  const g = GLABEL();
  return el("ul", { class: "legend", "aria-label": t("col.type") },
    Object.keys(COLOR).map((k) => el("li", {}, el("span", { class: "swatch", style: `background:${COLOR[k]}` }), g[k])));
}

export default async function (root) {
  const [u, s, p] = await Promise.all([uat(), siruta(), population()]);
  const Y = { year: p.year };
  root.append(useBox("charts"), el("p", { class: "note" }, t("charts.popnote", Y)),
    el("details", { class: "alt note" }, el("summary", {}, t("charts.popnote.more")), el("p", {}, t("charts.popnote.src"))));
  const locs = d3.group(s.rows.filter((r) => LOC_TIPS.has(r.tip)), (r) => r.sirsup);
  const popOf = (code) => p.byCode.get(code)?.population ?? null;
  const units = u.map((r) => ({
    siruta: r.siruta, name: r.name, county: r.county, county_code: r.county_code, tip: r.tip_siruta, area: +r.area_km2,
    region: REGIONS[s.byCode.get(r.siruta)?.region] || "", nloc: (locs.get(r.siruta) || []).length, pop: popOf(r.siruta),
  }));
  // Population views: the six sectors are drawn as units with their official INS figures; together they add up to the
  // Bucharest total (179132), which is never drawn as an extra unit.
  const popUnits = units;
  const tipLabel = (d) => tip(TIP, d.tip);
  const counties = [...d3.group(units, (d) => d.county).keys()].sort((a, b) => a.localeCompare(b, "ro"));
  const popCol = { key: "pop", label: t("col.population", Y), num: true, format: (v) => fmt(v) };

  // 1. Sunburst
  const sb = el("div");
  const sizeSel = el("select", { id: "sb-size" },
    el("option", { value: "pop" }, t("charts.size.pop", Y)), el("option", { value: "area" }, t("charts.size.area")),
    el("option", { value: "nloc" }, t("charts.size.loc")));
  const drawSunburst = () => {
    const key = sizeSel.value;
    const list = key === "pop" ? popUnits : units;
    const unitWord = key === "area" ? "km²" : key === "pop" ? t("charts.persons") : t("col.localities").toLowerCase();
    const tree = { name: "România", children: d3.groups(list, (d) => d.region, (d) => d.county).map(([reg, cs]) => ({
      name: reg, children: cs.map(([c, us]) => ({ name: c, children: us.map((d) => ({ name: d.name, value: d[key], d })) })) })) };
    const lab = (n) => `${n.ancestors().map((a) => a.data.name).reverse().slice(1).join(" / ")}: ${fmt(n.value, key === "area" ? 1 : 0)} ${unitWord}`;
    const chart = sunburst(tree, { label: lab, zoomOutLabel: t("charts.zoomout") });
    const rows = d3.groups(units, (d) => d.region, (d) => d.county).flatMap(([reg, cs]) =>
      cs.map(([c, us]) => ({ region: reg, county: c, units: us.length, area: d3.sum(us, (d) => d.area), nloc: d3.sum(us, (d) => d.nloc),
        pop: d3.sum(us, (d) => d.pop) })));
    const tbl = table(t("charts.sunburst"), [
      { key: "county", label: t("col.county") }, { key: "region", label: t("col.region") },
      { key: "units", label: t("col.units"), num: true, format: (v) => fmt(v) },
      { key: "area", label: t("col.area"), num: true, format: (v) => fmt(v, 1) },
      { key: "nloc", label: t("col.localities"), num: true, format: (v) => fmt(v) }, popCol], rows);
    chart.setAttribute("aria-label", `${t("charts.sunburst")}. ${t("charts.sunburst.desc")}`);
    sb.replaceChildren(chartFrame({ title: t("charts.sunburst"), desc: t("charts.sunburst.desc"), chart, tableNode: tbl, openOnSmall: true }));
  };
  sizeSel.addEventListener("change", drawSunburst);
  root.append(el("h2", {}, t("charts.sunburst")),
    el("div", { class: "controls" }, el("div", {}, el("label", { for: "sb-size" }, t("charts.size")), sizeSel)), sb);
  drawSunburst();

  // 2. Radial tree for one county
  const tr = el("div");
  const cSel = el("select", { id: "tree-county" }, counties.map((c) => el("option", { value: c, selected: c === "Cluj" }, c)));
  const tSize = el("select", { id: "tree-size" },
    el("option", { value: "pop" }, t("charts.size.pop", Y)), el("option", { value: "none" }, t("charts.tree.size.none")));
  const drawTree = () => {
    const us = units.filter((d) => d.county === cSel.value);
    const popTxt = (d) => `${t("col.population", Y)}: ${d.pop !== null ? fmt(d.pop) : t("charts.nofigure")}`;
    const tree = { name: cSel.value, children: us.map((d) => ({ name: d.name, pop: d.pop,
      title: `${d.name}, ${tip(TIP, d.tip)}, SIRUTA ${d.siruta}. ${popTxt(d)}`, tip: d.tip,
      children: (locs.get(d.siruta) || []).map((l) => ({ name: l.name, title: `${l.name}, SIRUTA ${l.siruta}, ${tip(TIP, l.tip)}` })) })) };
    const maxPop = d3.max(us, (d) => d.pop) || 1;
    const radiusOf = tSize.value === "pop"
      ? (n) => (n.depth === 1 && n.data.pop !== null ? 2 + 14 * Math.sqrt(n.data.pop / maxPop) : null) : () => null;
    const { node, svg } = radialTree(tree, {
      colorOf: (n) => (n.depth === 1 ? COLOR[group(n.data.tip)] : n.depth === 0 ? "var(--fg)" : "var(--muted)"),
      zoomLabels: ["+", "−", t("charts.reset")], radiusOf });
    svg.setAttribute("aria-label", `${t("charts.tree")}: ${cSel.value}, ${us.length} UAT`);
    node.querySelectorAll("button")[0].setAttribute("aria-label", t("zoom.in"));
    node.querySelectorAll("button")[1].setAttribute("aria-label", t("zoom.out"));
    const rows = us.flatMap((d) => [{ name: d.name, siruta: d.siruta, type: tip(TIP, d.tip), parent: cSel.value, pop: d.pop },
      ...(locs.get(d.siruta) || []).map((l) => ({ name: l.name, siruta: l.siruta, type: tip(TIP, l.tip), parent: d.name, pop: null }))]);
    const tbl = table(`${t("charts.tree")}: ${cSel.value}`, [
      { key: "name", label: t("col.name") }, { key: "siruta", label: t("col.siruta") },
      { key: "type", label: t("col.type") }, { key: "parent", label: t("col.parent") }, popCol], rows, { sortable: false });
    tr.replaceChildren(legend(), chartFrame({ title: t("charts.tree"), desc: t("charts.tree.desc"), chart: node, tableNode: tbl, openOnSmall: true }));
  };
  cSel.addEventListener("change", drawTree);
  tSize.addEventListener("change", drawTree);
  root.append(el("h2", {}, t("charts.tree")),
    el("div", { class: "controls" }, el("div", {}, el("label", { for: "tree-county" }, t("charts.county")), cSel),
      el("div", {}, el("label", { for: "tree-size" }, t("charts.tree.size")), tSize)), tr);
  drawTree();

  // 3. Beeswarm by area or population
  const bw = el("div");
  const bSel = el("select", { id: "bee-county" }, el("option", { value: "" }, t("charts.allcountry")),
    counties.map((c) => el("option", { value: c }, c)));
  const mSel = el("select", { id: "bee-measure" },
    el("option", { value: "pop" }, t("charts.size.pop", Y)), el("option", { value: "area" }, t("charts.size.area")));
  const drawBee = () => {
    const isPop = mSel.value === "pop";
    const us = (isPop ? popUnits : units).filter((d) => !bSel.value || d.county === bSel.value)
      .map((d) => ({ ...d, value: isPop ? d.pop : d.area }));
    const chart = beeswarm(us, { colorOf: (d) => COLOR[group(d.tip)], axisLabel: isPop ? t("col.population", Y) : t("col.area"),
      fmt: (v) => fmt(v, isPop ? 0 : 1), unit: isPop ? t("charts.persons") : "km²" });
    chart.setAttribute("aria-label", `${t("charts.bee")}: ${bSel.value || t("charts.allcountry")}, ${us.length} UAT`);
    const tbl = table(t("charts.bee"), [
      { key: "name", label: t("col.name") }, { key: "siruta", label: t("col.siruta") }, { key: "county", label: t("col.county") },
      { key: "tipl", label: t("col.type") }, { key: "area", label: t("col.area"), num: true, format: (v) => fmt(v, 2) }, popCol],
      us.map((d) => ({ ...d, tipl: tipLabel(d) })).sort((a, b) => b.value - a.value), { limit: bSel.value ? Infinity : 500 });
    bw.replaceChildren(legend(), chartFrame({ title: t("charts.bee"), desc: t("charts.bee.desc"), chart, tableNode: tbl, openOnSmall: true }));
  };
  bSel.addEventListener("change", drawBee);
  mSel.addEventListener("change", drawBee);
  root.append(el("h2", {}, t("charts.bee")),
    el("div", { class: "controls" }, el("div", {}, el("label", { for: "bee-measure" }, t("charts.measure")), mSel),
      el("div", {}, el("label", { for: "bee-county" }, t("charts.county")), bSel)), bw);
  drawBee();

  // 4. Radial bars per county
  const g = GLABEL();
  const keys = Object.keys(COLOR).map((k) => ({ key: k, label: g[k], color: COLOR[k] }));
  const rows = counties.map((c) => {
    const us = units.filter((d) => d.county === c);
    const r = { county: c };
    for (const k of Object.keys(COLOR)) r[k] = us.filter((d) => group(d.tip) === k).length;
    r.total = us.length;
    r.pop = d3.sum(us, (d) => d.pop);
    return r;
  });
  const chart = radialBars(rows, keys);
  chart.setAttribute("aria-label", `${t("charts.radial")}. ${t("charts.radial.desc")}`);
  const tbl = table(t("charts.radial"), [{ key: "county", label: t("col.county") },
    ...keys.map((k) => ({ key: k.key, label: k.label, num: true })), { key: "total", label: t("col.units"), num: true }, popCol], rows);
  root.append(el("h2", {}, t("charts.radial")), legend(),
    chartFrame({ title: t("charts.radial"), desc: t("charts.radial.desc"), chart, tableNode: tbl, openOnSmall: true }));
  void lang;
}
