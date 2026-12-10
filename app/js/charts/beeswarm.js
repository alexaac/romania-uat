// Beeswarm, D3 v7 version of the 2021 #30DayChartChallenge "Circular" beeswarm, with area or population on a log
// scale and a static layout (no animation).
import { keepTextLegible } from "../ui.js";
const d3 = window.d3;

export function beeswarm(items, { colorOf, axisLabel, fmt, unit = "km²" }) {
  const width = 1000, margin = { top: 20, right: 20, bottom: 58, left: 20 };
  const r = items.length > 500 ? 2.6 : 5;
  const x = d3.scaleLog().domain(d3.extent(items, (d) => d.value)).nice().range([margin.left, width - margin.right]);
  const nodes = items.map((d) => ({ ...d, x: x(d.value), y: 0 }));
  const sim = d3.forceSimulation(nodes).force("x", d3.forceX((d) => x(d.value)).strength(1))
    .force("y", d3.forceY(0).strength(0.05)).force("collide", d3.forceCollide(r + 0.6)).stop();
  for (let i = 0; i < 160; i++) sim.tick();
  const ext = d3.extent(nodes, (d) => d.y);
  const height = ext[1] - ext[0] + margin.top + margin.bottom + 2 * r;
  const svg = d3.create("svg").attr("viewBox", [0, 0, width, height]).attr("role", "img");
  const oy = margin.top + r - ext[0];
  svg.append("g").selectAll("circle").data(nodes).join("circle")
    .attr("cx", (d) => d.x).attr("cy", (d) => d.y + oy).attr("r", r)
    .attr("fill", (d) => colorOf(d)).attr("fill-opacity", 0.85)
    .append("title").text((d) => `${d.name} (${d.county}): ${fmt(d.value)} ${unit}`);
  svg.append("g").attr("transform", `translate(0,${height - margin.bottom + 6})`)
    .call(d3.axisBottom(x).ticks(8, "~s"))
    // tick labels are few and far apart, so on small screens they are scaled up rather than hidden
    .call((g) => g.selectAll("text").style("font-size", "16px").attr("data-legible", "scale"))
    .call((g) => g.append("text").attr("x", width / 2).attr("y", 44).attr("text-anchor", "middle")
      .attr("fill", "currentColor").style("font-size", "16px").text(axisLabel));
  keepTextLegible(svg.node(), width);
  return svg.node();
}
