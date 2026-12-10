// Radial tree, D3 v7 version of the 2021 #30DayChartChallenge "Trees" chart, one county at a time, with zoom
// buttons for keyboard users.
import { reducedMotion, keepTextLegible } from "../ui.js";
const d3 = window.d3;

// radiusOf(node) can return a radius for a node (for example by population); null keeps the default size.
export function radialTree(tree, { colorOf, zoomLabels, radiusOf = () => null }) {
  const size = 1000;
  const root = d3.hierarchy(tree).sort((a, b) => b.height - a.height || d3.ascending(a.data.name, b.data.name));
  const r = size / 2 - 120;
  d3.tree().size([2 * Math.PI, r]).separation((a, b) => (a.parent === b.parent ? 1 : 2) / a.depth)(root);

  const wrap = document.createElement("div");
  const svg = d3.create("svg").attr("viewBox", [-size / 2, -size / 2, size, size]).attr("role", "img")
    .style("font", "9px sans-serif");
  const g = svg.append("g");
  g.append("g").attr("fill", "none").attr("stroke", "var(--muted)").attr("stroke-opacity", 0.5)
    .selectAll("path").data(root.links()).join("path")
    .attr("stroke-width", (d) => (d.target.height + 1) * 0.8)
    .attr("d", d3.linkRadial().angle((d) => d.x).radius((d) => d.y));
  const node = g.append("g").selectAll("g").data(root.descendants()).join("g")
    .attr("transform", (d) => `rotate(${(d.x * 180) / Math.PI - 90}) translate(${d.y},0)`);
  node.append("circle").attr("r", (d) => radiusOf(d) ?? 1.5 + d.height * 1.8).attr("fill", (d) => colorOf(d))
    .append("title").text((d) => d.data.title || d.data.name);
  node.filter((d) => d.depth > 0).append("text")
    .attr("dy", "0.31em").attr("x", (d) => { const o = Math.max(6, (radiusOf(d) ?? 0) + 3); return d.x < Math.PI === !d.children ? o : -o; })
    .attr("text-anchor", (d) => (d.x < Math.PI === !d.children ? "start" : "end"))
    .attr("transform", (d) => (d.x >= Math.PI ? "rotate(180)" : null))
    .attr("paint-order", "stroke").attr("stroke", "var(--bg)").attr("stroke-width", 2.5)
    .style("font-size", (d) => (d.children ? "12px" : "7px"))
    .text((d) => d.data.name);
  node.filter((d) => d.depth === 0).append("text").attr("text-anchor", "middle").attr("dy", "0.31em")
    .style("font-size", "16px").style("font-weight", 700).text((d) => d.data.name);

  // Labels too small to read at the current size and zoom are hidden; the locality names appear as you zoom in.
  const legible = keepTextLegible(svg.node(), size, { zoomK: () => d3.zoomTransform(svg.node()).k });
  const zoom = d3.zoom().scaleExtent([1, 8]).on("zoom", (e) => { g.attr("transform", e.transform); legible(); });
  svg.call(zoom).on("dblclick.zoom", null);
  const tr = () => svg.transition().duration(reducedMotion() ? 0 : 250);
  const bar = document.createElement("div");
  bar.className = "controls";
  for (const [lab, f] of [[zoomLabels[0], () => tr().call(zoom.scaleBy, 1.5)],
    [zoomLabels[1], () => tr().call(zoom.scaleBy, 1 / 1.5)],
    [zoomLabels[2], () => tr().call(zoom.transform, d3.zoomIdentity)]]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = lab; b.addEventListener("click", f);
    bar.append(b);
  }
  wrap.append(bar, svg.node());
  return { node: wrap, svg: svg.node() };
}
