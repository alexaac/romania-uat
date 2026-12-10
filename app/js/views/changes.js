import { t, has } from "../i18n.js";
import { el, fmt, table, useBox } from "../ui.js";
import { uatChanges, adjChanges } from "../data.js";

// change values are kept in the data as written by the pipeline; translated here for display
const tr = (v) => String(v).split("; ").map((p) => (has(`change.${p}`) ? t(`change.${p}`) : p)).join("; ");

export default async function (root) {
  root.append(useBox("changes"));
  const [uc, ac] = await Promise.all([uatChanges(), adjChanges()]);
  root.append(el("p", { class: "note" }, t("changes.note")));
  root.append(el("h2", {}, `${t("changes.uat")} (${fmt(uc.length)})`), table(t("changes.uat"), [
    { key: "name", label: t("col.name"), format: (v, r) => el("a", { href: `#/?siruta=${r.siruta}&step=3` }, v) },
    { key: "siruta", label: t("col.siruta") }, { key: "county", label: t("col.county") },
    { key: "change", label: t("col.change"), format: tr },
    { key: "area_prev_km2", label: `${t("col.before")} (km²)`, num: true, format: (v) => fmt(v, 4) },
    { key: "area_new_km2", label: `${t("col.after")} (km²)`, num: true, format: (v) => fmt(v, 4) },
    { key: "d_area_m2", label: `${t("col.diff")} (m²)`, num: true, format: (v) => fmt(v, 0) }], uc));
  root.append(el("h2", {}, `${t("changes.pairs")} (${fmt(ac.length)})`), table(t("changes.pairs"), [
    { key: "pair", label: t("col.name") }, { key: "counties", label: t("col.county") },
    { key: "change", label: t("col.change"), format: tr },
    { key: "border_km_prev", label: `${t("col.before")} (km)`, num: true, format: (v) => fmt(v, 3) },
    { key: "border_km_new", label: `${t("col.after")} (km)`, num: true, format: (v) => fmt(v, 3) },
    { key: "d_km", label: `${t("col.diff")} (km)`, num: true, format: (v) => fmt(v, 3) }],
  ac.map((r) => ({ ...r, pair: `${r.name_a} / ${r.name_b}`, counties: r.county_a === r.county_b ? r.county_a : `${r.county_a} / ${r.county_b}` }))));
}
