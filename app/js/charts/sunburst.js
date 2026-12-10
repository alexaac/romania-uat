// Zoomable sunburst, D3 v7 version of the 2021 #30DayChartChallenge "Part to whole" chart, with keyboard support
// (one tab stop for the arcs, arrow keys move between them) and reduced motion.
import { reducedMotion, keepTextLegible } from "../ui.js";
const d3 = window.d3;

// tree: {name, children:[...]} with numeric value on leaves; label(d) returns the accessible label.
export function sunburst(tree, { label, zoomOutLabel }) {
  const width = 1000, height = 1000, radius = width / 6;
  const color = ["var(--country)", "var(--region)", "var(--county)", "var(--unit)", "var(--rang)"];
  const root = d3.hierarchy(tree).sum((d) => d.value || 0).sort((a, b) => b.value - a.value);
  d3.partition().size([2 * Math.PI, root.height + 1])(root);
  root.each((d) => (d.current = d));

  const arc = d3.arc().startAngle((d) => d.x0).endAngle((d) => d.x1)
    .padAngle((d) => Math.min((d.x1 - d.x0) / 2, 0.005)).padRadius(radius * 1.5)
    .innerRadius((d) => d.y0 * radius).outerRadius((d) => Math.max(d.y0 * radius, d.y1 * radius - 1));

  const svg = d3.create("svg").attr("viewBox", [-width / 2, -height / 2, width, height])
    .attr("role", "group").attr("class", "sunburst").style("font", "15px sans-serif");
  const g = svg.append("g");

  const path = g.selectAll("path").data(root.descendants().slice(1)).join("path")
    .attr("class", (d) => (d.children ? "arc" : null))
    .attr("fill", (d) => color[Math.min(d.depth, color.length - 1)])
    .attr("fill-opacity", (d) => (arcVisible(d.current) ? opacity(d) : 0))
    .attr("stroke", "var(--fg)").attr("stroke-width", 0.75).attr("stroke-opacity", (d) => +arcVisible(d.current))
    .attr("pointer-events", (d) => (arcVisible(d.current) ? "auto" : "none"))
    .attr("d", (d) => arc(d.current));
  path.append("title").text((d) => label(d));
  path.filter((d) => d.children)
    .attr("role", "button")
    .attr("aria-label", (d) => label(d))
    .on("click", (event, d) => clicked(d))
    .on("focus", (event, d) => { focused = d; })
    .on("keydown", (event, d) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); clicked(d); return; }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      const list = tabbable();
      let i = list.indexOf(d);
      if (step) i = (i + step + list.length) % list.length;
      else if (event.key === "Home") i = 0;
      else if (event.key === "End") i = list.length - 1;
      else return;
      event.preventDefault();
      focused = list[i];
      setFocusable();
      path.filter((x) => x === focused).node()?.focus();
    });
  let focused = null;
  setFocusable();

  const text = g.append("g").attr("pointer-events", "none").attr("text-anchor", "middle").style("user-select", "none")
    .attr("aria-hidden", "true")
    .selectAll("text").data(root.descendants().slice(1)).join("text")
    .attr("dy", "0.35em").attr("fill-opacity", (d) => +labelVisible(d.current))
    .attr("transform", (d) => labelTransform(d.current))
    .attr("paint-order", "stroke").attr("stroke", "var(--bg)").attr("stroke-width", 3)
    .text((d) => d.data.name);

  const center = g.append("circle").datum(root).attr("r", radius).attr("fill", "none").attr("pointer-events", "all")
    .attr("role", "button").attr("tabindex", 0).attr("class", "arc").attr("aria-label", zoomOutLabel)
    .on("click", (event, p) => clicked(p.parent || root))
    .on("keydown", (event, p) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); clicked(p.parent || root); } });
  const centerLabel = g.append("text").attr("text-anchor", "middle").attr("dy", "0.35em").attr("aria-hidden", "true")
    .style("font-weight", 700).text(root.data.name);

  function clicked(p) {
    center.datum(p);
    centerLabel.text(p.data.name);
    root.each((d) => (d.target = {
      x0: Math.max(0, Math.min(1, (d.x0 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
      x1: Math.max(0, Math.min(1, (d.x1 - p.x0) / (p.x1 - p.x0))) * 2 * Math.PI,
      y0: Math.max(0, d.y0 - p.depth), y1: Math.max(0, d.y1 - p.depth),
    }));
    const t = svg.transition().duration(reducedMotion() ? 0 : 750);
    path.transition(t)
      .tween("data", (d) => { const i = d3.interpolate(d.current, d.target); return (tt) => (d.current = i(tt)); })
      .filter(function (d) { return +this.getAttribute("fill-opacity") || arcVisible(d.target); })
      .attr("fill-opacity", (d) => (arcVisible(d.target) ? opacity(d) : 0))
      .attr("stroke-opacity", (d) => +arcVisible(d.target))
      .attr("pointer-events", (d) => (arcVisible(d.target) ? "auto" : "none"))
      .attrTween("d", (d) => () => arc(d.current));
    text.filter(function (d) { return +this.getAttribute("fill-opacity") || labelVisible(d.target); }).transition(t)
      .attr("fill-opacity", (d) => +labelVisible(d.target))
      .attrTween("transform", (d) => () => labelTransform(d.current));
    setTimeout(setFocusable, reducedMotion() ? 0 : 760);
  }
  // Roving tabindex: only one visible arc is in the Tab order (the last one focused, or the first), so the chart costs
  // two Tab presses (arcs, then the center) instead of one per arc.
  function tabbable() {
    return root.descendants().slice(1).filter((d) => d.children && arcVisible(d.target || d.current))
      .sort((a, b) => (a.target || a.current).x0 - (b.target || b.current).x0);
  }
  function setFocusable() {
    const list = tabbable();
    if (!list.includes(focused)) focused = list[0] || null;
    path.filter((d) => d.children).attr("tabindex", (d) => (d === focused ? 0 : -1))
      .attr("aria-hidden", (d) => (arcVisible(d.target || d.current) ? null : "true"));
  }
  // Parent arcs fully opaque, leaves a little lighter; the thin outline keeps every arc at least 3:1 against the page.
  function opacity(d) { return d.children ? 1 : 0.7; }
  function arcVisible(d) { return d.y1 <= 3 && d.y0 >= 1 && d.x1 > d.x0; }
  function labelVisible(d) { return d.y1 <= 3 && d.y0 >= 1 && (d.y1 - d.y0) * (d.x1 - d.x0) > 0.03; }
  function labelTransform(d) {
    const x = (((d.x0 + d.x1) / 2) * 180) / Math.PI, y = ((d.y0 + d.y1) / 2) * radius;
    return `rotate(${x - 90}) translate(${y},0) rotate(${x < 180 ? 0 : 180})`;
  }
  keepTextLegible(svg.node(), width);
  return svg.node();
}
