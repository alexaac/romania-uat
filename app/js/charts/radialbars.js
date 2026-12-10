// Radial stacked bars: UATs per county by type. New in 2026, in the style of the 2021 circular charts.
import { keepTextLegible } from "../ui.js";
const d3 = window.d3;

// rows: [{county, ...counts per key}], keys: [{key, label, color}]
export function radialBars(rows, keys) {
  const size = 1000, inner = 140, outer = size / 2 - 90;
  const svg = d3.create("svg").attr("viewBox", [-size / 2, -size / 2, size, size]).attr("role", "img")
    .style("font", "15px sans-serif");
  const x = d3.scaleBand().domain(rows.map((d) => d.county)).range([0, 2 * Math.PI]).align(0);
  const total = (d) => d3.sum(keys, (k) => d[k.key]);
  const y = d3.scaleRadial().domain([0, d3.max(rows, total)]).range([inner, outer]);
  const series = d3.stack().keys(keys.map((k) => k.key))(rows);
  const arc = d3.arc().innerRadius((d) => y(d[0])).outerRadius((d) => y(d[1]))
    .startAngle((d) => x(d.data.county)).endAngle((d) => x(d.data.county) + x.bandwidth()).padAngle(0.01).padRadius(inner);
  svg.append("g").selectAll("g").data(series).join("g").attr("fill", (s) => keys.find((k) => k.key === s.key).color)
    .selectAll("path").data((s) => s.map((p) => ((p.key = s.key), p))).join("path").attr("d", arc)
    .append("title").text((d) => `${d.data.county}: ${d[1] - d[0]} ${keys.find((k) => k.key === d.key).label}`);
  svg.append("g").selectAll("g").data(rows).join("g").attr("text-anchor", "middle")
    .attr("transform", (d) => `rotate(${((x(d.county) + x.bandwidth() / 2) * 180) / Math.PI - 90}) translate(${y(total(d)) + 8},0)`)
    .append("text").attr("transform", (d) => ((x(d.county) + x.bandwidth() / 2 + Math.PI / 2) % (2 * Math.PI) < Math.PI
      ? "rotate(0)" : "rotate(180)"))
    .attr("text-anchor", (d) => ((x(d.county) + x.bandwidth() / 2 + Math.PI / 2) % (2 * Math.PI) < Math.PI ? "start" : "end"))
    .attr("dy", "0.35em").text((d) => `${d.county} ${total(d)}`);
  const ticks = y.ticks(4).slice(1);
  svg.append("g").attr("fill", "none").attr("stroke", "var(--muted)").attr("stroke-opacity", 0.4)
    .selectAll("circle").data(ticks).join("circle").attr("r", y);
  svg.append("g").selectAll("text").data(ticks).join("text").attr("y", (d) => -y(d)).attr("dy", "0.35em")
    .attr("text-anchor", "middle").attr("paint-order", "stroke").attr("stroke", "var(--bg)").attr("stroke-width", 3)
    .text((d) => d);
  keepTextLegible(svg.node(), size);
  return svg.node();
}
