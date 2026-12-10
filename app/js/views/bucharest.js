import { t, tip } from "../i18n.js";
import { el, fmt, table, useBox, downloadCsv } from "../ui.js";
import { uat, siruta, population, BUCHAREST, TIP } from "../data.js";

export default async function (root) {
  root.append(useBox("bucharest"));
  const [u, s, p] = await Promise.all([uat(), siruta(), population()]);
  const Y = { year: p.year };
  const bucPop = p.byCode.get(BUCHAREST)?.population ?? null;
  root.append(el("div", { class: "cols" }, el("p", {}, t("bucharest.p1")), el("p", {}, t("bucharest.p2")),
    el("p", {}, t("bucharest.pop", { ...Y, n: fmt(bucPop) })),
    el("p", { class: "note" }, t("pop.sector.note", { ...Y, n: fmt(bucPop) }))));
  const rows = ["403", "179132", ...u.filter((r) => r.tip_siruta === "6").map((r) => r.siruta)].map((code) => {
    const sr = s.byCode.get(code);
    const ur = u.find((r) => r.siruta === code);
    return { siruta: code, name: sr.name, tip: sr.tip, type: tip(TIP, sr.tip), parent: sr.sirsup,
      uat_6: ur ? code : "", uat_1: code === "403" ? "" : "179132", gisco_id: code === "403" ? "" : (ur ? `RO_${code}` : "RO_179132"),
      lau_published: sr.lau_published, area_km2: ur ? ur.area_km2 : "",
      population: p.byCode.get(code)?.population ?? "", population_year: p.byCode.has(code) ? p.year : "" };
  });
  const sectors = rows.filter((r) => r.uat_6);
  const total = sectors.reduce((x, r) => x + (+r.area_km2 || 0), 0);
  rows.find((r) => r.siruta === "179132").area_km2 = Math.round(total * 1000) / 1000;
  root.append(table(t("bucharest.title"), [
    { key: "siruta", label: t("col.siruta") }, { key: "name", label: t("col.name") }, { key: "type", label: t("col.type") },
    { key: "parent", label: t("col.parent") }, { key: "uat_6", label: t("col.uat6", { n: fmt(3186) }) }, { key: "uat_1", label: t("col.uat1", { n: fmt(3181) }) },
    { key: "gisco_id", label: "GISCO / LAU" }, { key: "area_km2", label: t("col.area"), num: true, format: (v) => fmt(v, 3) },
    { key: "population", label: t("col.population", Y), num: true, format: (v) => fmt(v) }],
  rows, { sortable: false }));
  root.append(el("p", {}, el("button", { type: "button", onclick: () => downloadCsv("bucharest_1_vs_6.csv",
    ["siruta", "name", "tip", "parent", "uat_6", "uat_1", "gisco_id", "area_km2", "population", "population_year"], rows) }, t("bucharest.download"))));
}
