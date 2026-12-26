import { t } from "../i18n.js";
import { el, fmt, table, useBox, chartFrame } from "../ui.js";
import { seats, travel } from "../data.js";

const d3 = window.d3;

// The travel time map of this page moved to the explorer map, as the
// layer Travel times (app/js/layers/travel.js, #/?layer=travel). This page keeps the sources of the seat points and
// the Cluj chart and table, with a link to the layer.
export default async function (root) {
  root.append(useBox("seats"), el("p", { class: "warn" }, t("seats.disclaimer")));
  root.append(el("p", { class: "tt-maplink" }, `${t("seats.maplink")} `, el("a", { href: "#/?layer=travel" }, t("seats.maplink.a")), "."));
  const [s, tt] = await Promise.all([seats(), travel()]);
  const src = d3.rollups(s, (v) => v.length, (r) => r.source).sort((a, b) => b[1] - a[1]);
  root.append(table(t("seats.sources"), [{ key: "source", label: t("col.source") }, { key: "n", label: t("col.count"), num: true }],
    src.map(([source, n]) => ({ source, n })), { sortable: false }));

  const near = tt.filter((r) => r.target_type !== "resedinta_cluj_napoca").sort((a, b) => b.min_freeflow - a.min_freeflow);
  const toCj = new Map(tt.filter((r) => r.target_type === "resedinta_cluj_napoca").map((r) => [r.siruta_from, r]));
  // Horizontal bar chart drawn in real pixels: the viewBox is as wide as the page column, so labels stay at 12 px on
  // every screen (no scaling down) and each bar gets 20 px.
  const w = Math.max(320, Math.round(root.getBoundingClientRect().width) || 1000), small = w < 600;
  const bh = 20, m = { l: small ? 120 : 190, r: small ? 110 : 150, t: 10, b: 30 }, h = m.t + m.b + near.length * bh;
  const x = d3.scaleLinear().domain([0, d3.max(near, (d) => d.min_freeflow)]).nice().range([m.l, w - m.r]);
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("class", "real-px").attr("role", "img")
    .attr("aria-label", `${t("seats.chart")}. ${t("seats.chart.desc")}`).style("font", "12px sans-serif");
  const g = svg.append("g").selectAll("g").data(near).join("g").attr("transform", (d, i) => `translate(0,${m.t + i * bh})`);
  g.append("rect").attr("x", m.l).attr("height", bh - 5).attr("width", (d) => x(d.min_freeflow) - m.l).attr("fill", "var(--nb)");
  g.append("text").attr("x", m.l - 6).attr("y", (bh - 5) / 2).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d.name_from);
  g.append("text").attr("x", (d) => x(d.min_freeflow) + 4).attr("y", (bh - 5) / 2).attr("dy", "0.35em").text((d) => `${fmt(d.min_freeflow, 1)} (${d.name_to})`);
  svg.append("g").attr("transform", `translate(0,${h - m.b + 4})`).call(d3.axisBottom(x).ticks(small ? 4 : 8))
    .call((a) => a.selectAll("text").style("font-size", "12px"));
  const rows = near.map((r) => ({ from: r.name_from, siruta: r.siruta_from, to: r.name_to, target: t(`target.${r.target_type}`),
    min: r.min_freeflow, km: r.km, cj_min: toCj.get(r.siruta_from)?.min_freeflow ?? "", cj_km: toCj.get(r.siruta_from)?.km ?? "" }));
  const tbl = table(t("seats.table"), [
    { key: "from", label: t("col.from") }, { key: "siruta", label: t("col.siruta") }, { key: "to", label: t("col.to") },
    { key: "target", label: t("col.target") }, { key: "min", label: t("col.minutes"), num: true, format: (v) => fmt(v, 1) },
    { key: "km", label: t("col.km"), num: true, format: (v) => fmt(v, 1) },
    { key: "cj_min", label: `Cluj-Napoca: ${t("col.minutes")}`, num: true, format: (v) => fmt(v, 1) },
    { key: "cj_km", label: `Cluj-Napoca: ${t("col.km")}`, num: true, format: (v) => fmt(v, 1) }], rows);
  root.append(el("h2", {}, t("seats.chart")), chartFrame({ title: t("seats.chart"), desc: t("seats.chart.desc"), chart: svg.node(), tableNode: tbl }));
}
